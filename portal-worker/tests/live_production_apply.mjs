import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {approvedBatches} from "../../scripts/db-release-execute.mjs";
import {createLiveWorkerApi,createLiveScopedWriteApi,createLiveReadTransports,createLiveWriteBoundary,assertLiveAdmissionScope,verifyLiveIntegrationCertificate,applyProduction,liveIntegrationCertificate as c} from "../../scripts/live-production-apply.mjs";
import {livePlanCertificate as p} from "../../scripts/live-apply-certificate.mjs";
const base="a".repeat(40),candidate="b".repeat(40);
function gitFixture(fault=""){
 return (cmd,...args)=>{
  if(cmd==="merge-base")return fault==="ancestry"?"0".repeat(40):args[0];
  if(cmd==="ls-tree"){
   const [ref,,path]=args;
   if(fault==="control"&&ref===candidate)return "100644 blob "+"f".repeat(40)+"\t"+path;
   return "100644 blob "+"d".repeat(40)+"\t"+path;
  }
  if(cmd==="diff"&&args[0]==="--name-only"){
   if(fault==="base"&&args[2]===p.base)return "data/talents.json";
   if(fault==="candidate"&&args[2]===c.head)return "portal-worker/index.js";
   return "";
  }
  if(cmd==="diff"&&args[0]==="--raw")return fault==="application"&&args[3]===base?"changed":"fixed";
  throw Error("unexpected git call");
 };
}
test("trusted LIVE admission scope rejects drift without opening APPLY",()=>{
 assert.equal(assertLiveAdmissionScope(base,candidate,gitFixture()),true);
 for(const [fault,error] of [["ancestry","ANCESTRY"],["base","BASE_DRIFT"],["candidate","TESTED_DRIFT"],["application","APP_DRIFT"],["control","CONTROL_DRIFT"]]){
  assert.throws(()=>assertLiveAdmissionScope(base,candidate,gitFixture(fault)),new RegExp(error));
 }
 assert.throws(applyProduction,/LIVE_APPLY_NOT_CERTIFIED/);
});
const run={id:c.runId,run_number:c.number,head_sha:c.head,run_attempt:1,path:".github/workflows/integrated-check.yml",head_branch:"development/streaming-experience-update",event:"push",status:"completed",conclusion:"success"};
const names=["LIVE offline release plan from reviewed production baseline","LIVE APPLY credential-free transition safety tests","Run node --experimental-sqlite --test portal-worker/tests/db_release_adapter.mjs"];
const jobs=["test","change-scope","public-browser-render","cache-build","chromium-media","mobile-media"].map(name=>({name,status:"completed",conclusion:"success",steps:name==="test"?names.map(name=>({name,conclusion:"success"})):[]}));
test("CI 921 certificate requires exact first run and regression checks",async()=>{
 const read=(r=run,j=jobs)=>async path=>{
  assert.ok(path==="/actions/runs/"+c.runId||path==="/actions/runs/"+c.runId+"/jobs");
  return path.endsWith("/jobs")?{jobs:j}:r;
 };
 assert.equal(await verifyLiveIntegrationCertificate(read()),true);
 await assert.rejects(verifyLiveIntegrationCertificate(read({...run,run_attempt:2})),/CI_CERT/);
 await assert.rejects(verifyLiveIntegrationCertificate(read({...run,conclusion:"failure"})),/CI_NOT_GREEN/);
 await assert.rejects(verifyLiveIntegrationCertificate(read(run,jobs.map(j=>({...j,steps:j.steps.filter(s=>s.name!==names[2])})))),/REGRESSION/);
});

function writeFixture(fault=""){
 const database="11111111-2222-3333-4444-555555555555",runId="123",root="/repos/rinseishirasu/poppoo-release-recovery/contents/";
 const migrations=Array.from({length:7},(_,i)=>{
  const version=105+i,name="0"+version+"_fixture.sql",sql="CREATE TABLE fixture_"+version+" (id INTEGER PRIMARY KEY);";
  return {version,name,path:"portal-worker/migrations/"+name,sql,digest:createHash("sha256").update(sql).digest("hex")};
 });
 const steps=migrations.map((m,i)=>({version:m.version,name:m.name,sha256:m.digest,schemaSha256:String(i+1).repeat(64)}));
 const plan={base,candidate,baselineVersion:104,targetVersion:111,steps,baselineSchemaSha256:"0".repeat(64),targetSchemaSha256:steps.at(-1).schemaSha256};
 const calls=[],requests=approvedBatches(plan,migrations,"absent").map(b=>({path:"/d1/database/"+database+"/query",method:"POST",body:b.body}));
 const io={
  assertBoundary:async(stage,v)=>{calls.push(stage+":"+v);if(fault===stage)throw Error("boundary fault");},
  gh:async(path,o)=>{calls.push("gh:"+path);if(fault==="lock"&&path==="/git/refs")throw Error("lock fault");return {ref:o.body.ref,object:{type:"commit",sha:o.body.sha}};},
  recovery:async(path,o)=>{calls.push("recovery:"+path);if(fault==="recovery")throw Error("storage fault");return {content:{path:path.slice(root.length),sha:"a".repeat(40)},commit:{sha:"b".repeat(40)}};},
  d1:async(path,o)=>{calls.push("d1");assert.equal(path,requests[0].path);return o.body.batch.map(()=>({success:fault!=="ambiguous"}));}
 };
 const boundary=createLiveWriteBoundary({plan,migrations,ledger:"absent",database,runId,io});
 const record=settings=>{
  const kind=settings?"settings":"checkpoints";
  const envelope={version:settings?2:1,algorithm:"AES-256-GCM",runId,candidate,nonce:"1".repeat(24),tag:"2".repeat(32),ciphertext:"YWJj"};
  return boundary.recovery(root+kind+"/"+candidate+"/"+runId+".json",{method:"PUT",body:{branch:"main",message:settings?"Store encrypted D1 pre-maintenance settings":"Store encrypted D1 recovery checkpoint",content:Buffer.from(JSON.stringify(envelope)).toString("base64")}});
 };
 const ready=async()=>{await boundary.lock();await record(true);await boundary.confirmMaintenance();await record(false);await boundary.confirmCheckpoint();};
 return {boundary,record,requests,calls,ready,io,plan,migrations,database,runId};
}
test("LIVE write boundary permits only ordered batches and confirmed checkpoint before publication",async()=>{
 const f=writeFixture();
 assert.throws(()=>f.boundary.writeBatch(f.requests[0]),/STAGE/);
 assert.throws(()=>f.boundary.publish(),/STAGE/);
 await f.ready();
 assert.throws(()=>f.boundary.writeBatch(f.requests[1]),/FORBIDDEN/);
 assert.throws(()=>f.boundary.writeBatch({...f.requests[0],database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}),/BATCH_SHAPE/);
 assert.throws(()=>f.boundary.writeBatch({...f.requests[0],path:"/d1/database/other/query"}),/FORBIDDEN/);
 for(const req of f.requests)await f.boundary.writeBatch(req);
 assert.throws(()=>f.boundary.writeBatch(f.requests[0]),/STAGE/);
 await f.boundary.publish();
 assert.equal(f.boundary.status().stage,"published");assert.equal(f.boundary.status().next,7);
 assert.equal(f.calls.filter(x=>x==="d1").length,7);
 assert.throws(()=>f.boundary.publish(),/STAGE/);
});
test("LIVE write boundary reconstructs the approved SQL after async checks",async()=>{
 const f=writeFixture();await f.ready();
 const input=structuredClone(f.requests[0]);
 f.io.assertBoundary=async stage=>{if(stage==="migration-before")input.body.batch[0].sql="DROP TABLE accounts;";};
 f.io.d1=async(path,o)=>{assert.equal(path,f.requests[0].path);assert.deepEqual(o.body,f.requests[0].body);return [{success:true}];};
 await f.boundary.writeBatch(input);
 assert.equal(f.boundary.status().next,1);
});
for(const fault of ["lock","recovery","settings-readback-and-drained","checkpoint-readback-and-drained","migration-before","ambiguous","migration-after"])test("LIVE write boundary stops without retry on "+fault,async()=>{
 const f=writeFixture(fault);
 await assert.rejects(async()=>{await f.ready();await f.boundary.writeBatch(f.requests[0]);});
 assert.equal(f.boundary.status().failed,true);
 assert.equal(f.calls.filter(x=>x==="d1").length,["ambiguous","migration-after"].includes(fault)?1:0);
 const snapshot=[...f.calls];
 assert.throws(()=>f.boundary.writeBatch(f.requests[0]),/STAGE/);
 assert.throws(()=>f.boundary.publish(),/STAGE/);
 assert.deepEqual(f.calls,snapshot);
});

test("scoped LIVE API uses separate credentials and refuses ref drift before writes",async()=>{
 const f=writeFixture(),calls=[],account="a".repeat(32),controlDatabase="22222222-3333-4444-5555-666666666666";
 let main=base;
 const requestJson=async(host,token,path,o)=>{
  calls.push({host,token,path,method:o.method||"GET"});
  if(path.endsWith("/git/ref/heads/main"))return {object:{sha:main}};
  if(path.endsWith("/git/ref/heads/development/streaming-experience-update"))return {object:{sha:candidate}};
  if(path.endsWith("/git/refs")&&o.method==="POST")return {ref:o.body.ref,object:{type:"commit",sha:o.body.sha}};
  if(path.includes("/contents/")&&o.method==="PUT")return {content:{path:path.split("/contents/")[1],sha:"a".repeat(40)},commit:{sha:"b".repeat(40)}};
  if(path==="/accounts/"+account+"/d1/database/"+f.database+"/query")return o.body.batch.map(()=>({success:true}));
  if(path.endsWith("/git/refs/heads/main")&&o.method==="PATCH")return {object:{sha:o.body.sha}};
  throw Error("unexpected API");
 };
 const args={account,controlDatabase,database:f.database,runId:f.runId,plan:f.plan,migrations:f.migrations,ledger:"absent",workerToken:"worker",d1Token:"d1",githubToken:"github",recoveryToken:"recovery",assertBoundary:async()=>{},requestJson};
 assert.throws(()=>createLiveScopedWriteApi({...args,recoveryToken:"github"}),/SEPARATE_CREDENTIALS/);
 const api=createLiveScopedWriteApi(args);
 await api.lock();
 const record=kind=>{
  const settings=kind==="settings",env={version:settings?2:1,algorithm:"AES-256-GCM",runId:f.runId,candidate,nonce:"1".repeat(24),tag:"2".repeat(32),ciphertext:"YWJj"};
  return api.recovery("/repos/rinseishirasu/poppoo-release-recovery/contents/"+kind+"/"+candidate+"/"+f.runId+".json",{method:"PUT",body:{branch:"main",message:settings?"Store encrypted D1 pre-maintenance settings":"Store encrypted D1 recovery checkpoint",content:Buffer.from(JSON.stringify(env)).toString("base64")}});
 };
 await record("settings");await api.confirmMaintenance();await record("checkpoints");await api.confirmCheckpoint();
 for(const req of f.requests)await api.writeBatch(req);
 await api.publish();
 const writes=calls.filter(x=>x.method!=="GET");
 assert.equal(writes.length,11);
 assert.deepEqual(writes.map(x=>x.token),["github","recovery","recovery",...Array(7).fill("d1"),"github"]);
 const drift=createLiveScopedWriteApi(args);
 main="c".repeat(40);
 const n=writes.length;
 await assert.rejects(drift.lock(),/REF_DRIFT/);
 assert.equal(calls.filter(x=>x.method!=="GET").length,n);
});
test("LIVE read API rejects writes to D1 or retained-control database",()=>{
 const f=writeFixture();
 const read=createLiveReadTransports({account:"a".repeat(32),database:f.database,controlDatabase:"22222222-3333-4444-5555-666666666666",workerToken:"worker",d1Token:"d1",githubToken:"github",requestJson:()=>{throw Error("unexpected API");}});
 assert.throws(()=>read.db(f.requests[0].path,{method:"POST",body:f.requests[0].body}),/FORBIDDEN/);
 assert.throws(()=>read.control("/d1/database/22222222-3333-4444-5555-666666666666/query",{method:"POST",body:{sql:"DELETE FROM release_invocations"}}),/READ_ONLY/);
});

function workerApiFixture(fault=""){
 const uid=n=>String(n).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const database="11111111-2222-3333-4444-555555555555",account="a".repeat(32);
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const strict={...normal,PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false"};
 const other=[{name:"DB",type:"d1",id:database},{name:"KV",type:"kv_namespace",namespace_id:"kv"},{name:"SECRET",type:"secret_text"},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
 const list=x=>[...Object.entries(x).map(([name,text])=>({name,type:"plain_text",text})),...other];
 const modules=code=>[{name:"index.js",content_type:"application/javascript+module",content_base64:Buffer.from(code).toString("base64")}];
 const oldModules=modules("export default {}"),newModules=modules("export default {fetch(){}}");
 const metadata={main_module:"index.js",compatibility_date:"2026-01-01",compatibility_flags:["nodejs_compat"]};
 const wp="/accounts/"+account+"/workers/scripts/poppoo-member-portal",beta="/accounts/"+account+"/workers/workers/poppoo-member-portal";
 let version=uid(1),deployment=uid(10),created=1,pending=null;
 const details=new Map([[version,{id:version,bindings:list(normal),modules:oldModules,...metadata}]]),calls=[];
 const requestJson=async(host,token,path,o)=>{
  assert.equal(host,"https://api.cloudflare.com/client/v4");assert.equal(token,"worker");
  if(o.method==="GET"){
   if(path===wp+"/deployments")return {deployments:[{id:deployment,versions:[{version_id:version,percentage:100}]}]};
   if(path===wp+"/versions?page=1&per_page=100")return {items:[...details.keys()].reverse().map(id=>({id}))};
   const prefix=beta+"/versions/",suffix="?include=modules";
   if(path.startsWith(prefix)&&path.endsWith(suffix)){
    const id=path.slice(prefix.length,-suffix.length),detail=structuredClone(details.get(id));
    if(fault==="readback"&&id===pending)detail.modules=modules("export default {bad:true}");
    return detail;
   }
  }
  if(o.method==="POST"&&path===beta+"/versions?deploy=false"){
   calls.push("create");
   assert.ok(o.body.bindings.filter(b=>b.type==="inherit").every(b=>b.version_id===version));
   pending=uid(++created);
   const bindings=o.body.bindings.map(b=>b.type==="inherit"?structuredClone(details.get(version).bindings.find(x=>x.name===b.name)):b);
   details.set(pending,{...metadata,id:pending,bindings,modules:o.body.modules});
   if(fault==="create-ambiguous")throw Error("ambiguous create");
   return {id:pending};
  }
  if(o.method==="POST"&&path===wp+"/deployments"){
   calls.push("deploy");
   assert.deepEqual(o.body,{strategy:"percentage",versions:[{version_id:pending,percentage:100}]});
   version=pending;deployment=uid(10+created);
   if(fault==="deploy-ambiguous")throw Error("ambiguous deploy");
   return {id:deployment};
  }
  throw Error("unexpected worker API");
 };
 const api=createLiveWorkerApi({account,workerToken:"worker",requestJson,authorize:async ctx=>{
  calls.push("authorize:"+ctx.phase+":"+ctx.step);
  return fault!==ctx.step+"-denied";
 },readHealth:async()=>({version,maintenance:details.get(version).bindings.find(b=>b.name==="PORTAL_MAINTENANCE").text==="true"})});
 const input=phase=>{
  const source=structuredClone(details.get(version)),sourceVersion=version;
  const matches={sleep:async()=>{},matchesHealth:(h,strict)=>h.maintenance===strict,matchesBefore:h=>h.version===sourceVersion&&h.maintenance,matchesAfter:h=>h.version===pending&&h.maintenance===(phase==="candidate")};
  if(phase==="maintenance")return {...matches,version:sourceVersion,stored:source.bindings,legacyDetail:{id:sourceVersion,resources:{bindings:source.bindings}},betaDetail:source,reviewedModules:oldModules};
  return {...matches,version:sourceVersion,detail:source,baseline:list(normal),normal,sourceModules:source.modules,targetModules:newModules};
 };
 return {api,input,calls,details,version:()=>version,normal,strict,list};
}
test("LIVE Worker API runs exact three detached transitions in order",async()=>{
 const f=workerApiFixture();
 await assert.rejects(f.api.transition("candidate",{}),/PHASE_ORDER/);
 for(const phase of ["maintenance","candidate","exit"])await f.api.transition(phase,f.input(phase));
 assert.equal(f.api.status().completed,3);
 assert.equal(f.api.status().productionAuthorized,false);
 assert.deepEqual(f.calls,["authorize:maintenance:create","create","authorize:maintenance:deploy","deploy","authorize:candidate:create","create","authorize:candidate:deploy","deploy","authorize:exit:create","create","authorize:exit:deploy","deploy"]);
 assert.deepEqual(f.details.get(f.version()).bindings.sort((a,b)=>a.name.localeCompare(b.name)),f.list(f.normal).sort((a,b)=>a.name.localeCompare(b.name)));
 await assert.rejects(f.api.transition("exit",{}),/PHASE_ORDER/);
});
for(const [fault,writes] of [["create-denied",[]],["create-ambiguous",["create"]],["readback",["create"]],["deploy-denied",["create"]],["deploy-ambiguous",["create","deploy"]]])test("LIVE Worker API stops permanently on "+fault,async()=>{
 const f=workerApiFixture(fault);
 await assert.rejects(f.api.transition("maintenance",f.input("maintenance")));
 assert.equal(f.api.status().stopped,true);
 assert.deepEqual(f.calls.filter(s=>s==="create"||s==="deploy"),writes);
 const before=[...f.calls];
 await assert.rejects(f.api.transition("maintenance",f.input("maintenance")),/PHASE_ORDER/);
 assert.deepEqual(f.calls,before);
});
