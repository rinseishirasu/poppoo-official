import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {approvedBatches} from "../../scripts/db-release-execute.mjs";
import {prepareLiveStateChecks,createLiveReleaseCoordinator,createLiveWorkerApi,createLiveScopedWriteApi,createLiveReadTransports,createLiveWriteBoundary,assertLiveAdmissionScope,verifyLiveIntegrationCertificate,applyProduction,liveIntegrationCertificate as c} from "../../scripts/live-production-apply.mjs";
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

import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {barrierSchema} from "../db-release-barrier.mjs";
import {retainedFingerprint,retainedControlSql} from "../../scripts/db-release-control.mjs";
// Compile a separate synthetic-only copy. Never expose a runtime pin override
// in the trusted coordinator or replace the production module on disk.
async function coordinatorFixture(t,fault=""){
 const f=writeFixture(),w=workerApiFixture(),account="a".repeat(32),controlDatabase="22222222-3333-4444-5555-666666666666",repositoryId=123;
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 for(const sql of barrierSchema)db.exec(sql);
 db.exec("UPDATE release_barrier SET epoch=3");
 const items=Array.from({length:8},(_,i)=>[i===7?1:0,i===0?"cron":"http","0000000"+i+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]);
 for(const row of items)db.prepare("INSERT INTO release_invocations(epoch,kind,id) VALUES(?,?,?)").run(...row);
 const root=new URL("../../scripts/live-production-apply.mjs",import.meta.url);
 const src=readFileSync(root,"utf8").replace('import {createRetainedEightControl,', 'import {createPinnedRetainedControl,').replace('const control=createRetainedEightControl({','const control=createPinnedRetainedControl({').replace('return read.control(path,o);\n }});','return read.control(path,o);\n }},"'+retainedFingerprint(JSON.stringify(items))+'");').replaceAll(/from "(\.\/[^"]+)"/g,(_,p)=>'from "'+new URL(p,root).href+'"');
 const synthetic=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
 let main=base,schema=104,phase="normal",workerVersion="00000001-aaaa-aaaa-aaaa-aaaaaaaaaaaa",deployment="00000010-aaaa-aaaa-aaaa-aaaaaaaaaaaa",counter=1,pending=null,pages=false;
 const calls=[],records=new Map(),details=new Map();
 const first=w.input("maintenance");details.set(workerVersion,first.betaDetail);
 const normal=w.normal,strict=w.strict,oldModules=first.reviewedModules,newModules=[{name:"index.js",content_type:"application/javascript+module",content_base64:Buffer.from("export default {fetch(){}}").toString("base64")}];
 const wp="/accounts/"+account+"/workers/scripts/poppoo-member-portal",beta="/accounts/"+account+"/workers/workers/poppoo-member-portal",control="/accounts/"+account+"/d1/database/"+controlDatabase,business="/accounts/"+account+"/d1/database/"+f.database;
 const repo="/repos/rinseishirasu/poppoo-release-recovery",uid=n=>String(n).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const requestJson=async(host,token,path,o={})=>{
  const method=o.method||"GET";
  if(path===repo)return {id:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false,permissions:{push:true}};
  if(path.startsWith(repo+"/contents/")){
   const relative=path.slice((repo+"/contents/").length).split("?")[0];
   if(method==="PUT"){
    assert.ok(!records.has(relative));const envelope=JSON.parse(Buffer.from(o.body.content,"base64").toString());
    assert.equal(envelope.algorithm,"AES-256-GCM");
    if(fault==="checkpoint"&&relative.startsWith("checkpoints/"))throw Error("checkpoint fault");
    records.set(relative,{path:relative,type:"file",sha:"a".repeat(40),encoding:"base64",content:o.body.content});
    calls.push(relative.split("/")[0]);return {content:{path:relative,sha:"a".repeat(40)},commit:{sha:"b".repeat(40)}};
   }
   return records.get(relative);
  }
  if(path.endsWith("/git/ref/heads/main"))return {object:{sha:main}};
  if(path.endsWith("/git/ref/heads/development/streaming-experience-update"))return {object:{sha:candidate}};
  if(path.endsWith("/git/refs")&&method==="POST"){calls.push("lock");return {ref:o.body.ref,object:{type:"commit",sha:candidate}};}
  if(path.endsWith("/git/refs/heads/main")&&method==="PATCH"){assert.equal(schema,111);assert.equal(phase,"maintenance");calls.push("publish");main=candidate;return {object:{sha:main}};}
  if(path===control)return {uuid:controlDatabase,name:"poppoo-release-control",version:"production"};
  if(path===control+"/query"){
   const {sql,params=[]}=o.body;
   if(sql===retainedControlSql.close)calls.push("close");
   if(sql===retainedControlSql.open)calls.push("open");
   return [{success:true,meta:{served_by_primary:true},results:db.prepare(sql).all(...params)}];
  }
  if(path===business+"/time_travel/bookmark")return {bookmark:"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683"};
  if(path===business+"/query"){
   assert.equal(token,"d1");assert.equal(records.size,2);assert.equal(db.prepare("SELECT owner FROM release_barrier").get().owner,f.runId);
   if(fault==="migration"&&schema===107)throw Error("migration fault");
   schema++;calls.push("sql:"+schema);return o.body.batch.map(()=>({success:true}));
  }
  if(path===wp+"/deployments"&&method==="GET")return {deployments:[{id:deployment,versions:[{version_id:workerVersion,percentage:100}]}]};
  if(path===wp+"/versions?page=1&per_page=100")return {items:[...details.keys()].reverse().map(id=>({id}))};
  if(path.startsWith(beta+"/versions/")&&path.endsWith("?include=modules"))return structuredClone(details.get(path.slice((beta+"/versions/").length,-"?include=modules".length)));
  if(path===beta+"/versions?deploy=false"&&method==="POST"){
   pending=uid(++counter);calls.push("create");
   const source=details.get(workerVersion);
   details.set(pending,{...source,id:pending,modules:o.body.modules,bindings:o.body.bindings.map(b=>b.type==="inherit"?structuredClone(source.bindings.find(x=>x.name===b.name)):b)});
   return {id:pending};
  }
  if(path===wp+"/deployments"&&method==="POST"){
   calls.push("deploy");workerVersion=pending;deployment=uid(counter+10);
   phase=details.get(workerVersion).bindings.find(b=>b.name==="PORTAL_MAINTENANCE").text==="true"?"maintenance":"normal";return {id:deployment};
  }
  throw Error("unexpected API "+method+" "+path);
 };
 const checks={
  assertState:async s=>{assert.equal(s.phase,phase);assert.equal(s.version,schema);assert.equal(s.ledger,"absent");},
  assertStrictGateDeployed:async()=>{},assertIdle:async()=>{},assertIntegrity:async()=>{},
  normalSettings:async()=>({database:f.database,base,candidate,workerVersion,bindingDigest:"a".repeat(64),cronDigest:"b".repeat(64),checkedAt:new Date().toISOString(),controls:normal}),
  readHealth:async()=>({version:workerVersion,phase}),
  workerInput:async kind=>{
   const source=structuredClone(details.get(workerVersion)),version=workerVersion,matches={sleep:async()=>{},matchesHealth:(h,s)=>h.phase===(s?"maintenance":"normal"),matchesBefore:h=>h.version===version&&h.phase==="maintenance",matchesAfter:h=>h.version===pending&&h.phase===(kind==="exit"?"normal":"maintenance")};
   if(kind==="maintenance")return {...matches,version,stored:source.bindings,legacyDetail:{id:version,resources:{bindings:source.bindings}},betaDetail:source,reviewedModules:oldModules};
   return {...matches,version,detail:source,baseline:w.list(normal),normal,sourceModules:source.modules,targetModules:newModules};
  },
  waitPages:async()=>{if(fault==="pages")throw Error("pages fault");pages=true;calls.push("pages");return {head:candidate,runId:456};},
  assertFinalHealth:async()=>{assert.equal(phase,"normal");assert.equal(pages,true);assert.equal(db.prepare("SELECT owner FROM release_barrier").get().owner,null);}
 };
 const run=synthetic.createLiveReleaseCoordinator({connection:{account,database:f.database,controlDatabase,workerToken:"worker",d1Token:"d1",githubToken:"github",recoveryToken:"recovery"},plan:f.plan,migrations:f.migrations,ledger:"absent",runId:f.runId,key:"a".repeat(64),repositoryId,checks,requestJson});
 return {run,calls,db,items};
}
test("LIVE API coordinator preserves all eight retained rows and executes one complete sequence",async t=>{
 const f=await coordinatorFixture(t);
 assert.deepEqual(await f.run(),{status:"coordinated",target:111,batches:7,pagesRunId:456,retained:8});
 assert.deepEqual(f.calls,["lock","settings","create","deploy","close","checkpoints",...Array.from({length:7},(_,i)=>"sql:"+(105+i)),"create","deploy","publish","pages","create","deploy","open"]);
 assert.deepEqual(f.db.prepare("SELECT epoch,kind,id FROM release_invocations ORDER BY epoch,kind,id").all().map(r=>Object.values(r)),f.items);
 await assert.rejects(f.run(),/ALREADY_ATTEMPTED/);
});
for(const fault of ["checkpoint","migration","pages"])test("LIVE API coordinator holds barrier and stops on "+fault,async t=>{
 const f=await coordinatorFixture(t,fault);await assert.rejects(f.run(),new RegExp(fault+" fault"));
 assert.ok(!f.calls.includes("open"));assert.equal(f.db.prepare("SELECT owner FROM release_barrier").get().owner,"123");
 const before=[...f.calls];await assert.rejects(f.run(),/ALREADY_ATTEMPTED/);assert.deepEqual(f.calls,before);
 if(fault==="checkpoint")assert.ok(!f.calls.some(x=>x.startsWith("sql:")));
 if(fault==="migration")assert.ok(!f.calls.includes("publish"));
});

import {schemaSql,signature} from "../../scripts/release-renewal.mjs";
function stateFixture(fault=""){
 const database="11111111-2222-3333-4444-555555555555",controlDatabase="22222222-3333-4444-5555-666666666666",account="a".repeat(32);
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const strict={...normal,PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false"};
 const other=[{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlDatabase},{name:"SECRET",type:"secret_text"},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
 const paths=["portal-worker/index.js",...Array.from({length:19},(_,i)=>"portal-worker/module-"+i+".mjs")];
 const readGit=(cmd,...args)=>cmd==="ls-tree"&&args[0]==="-r"?paths.join("\n"):"100644 blob "+"a".repeat(40)+"\t"+args.at(-1);
 const readSource=(ref,p)=>p===paths[0]&&ref===candidate?"export default {fetch(){}}":"export default {}";
 const modules=ref=>paths.map(p=>({name:p.split("/").pop(),content_type:"application/javascript+module",content_base64:Buffer.from(readSource(ref,p)).toString("base64")}));
 const baseRows=[{type:"table",name:"accounts",tbl_name:"accounts",sql:"CREATE TABLE accounts (id TEXT PRIMARY KEY)"}];
 const targetRows=[...baseRows,{type:"table",name:"fixture",tbl_name:"fixture",sql:"CREATE TABLE fixture (id TEXT PRIMARY KEY)"}];
 const digest=rows=>createHash("sha256").update(signature(rows)).digest("hex");
 const plan={base,candidate,baselineVersion:104,targetVersion:111,baselineSchemaSha256:digest(baseRows),targetSchemaSha256:digest(targetRows)};
 let controls=normal,ref=base,version="00000001-aaaa-aaaa-aaaa-aaaaaaaaaaaa",closed=false,rows=baseRows,cron="* * * * *",count=2,gate=true,primary=true,mail=true;
 const calls=[],wp="/accounts/"+account+"/workers/scripts/poppoo-member-portal",beta="/accounts/"+account+"/workers/workers/poppoo-member-portal",dp="/accounts/"+account+"/d1/database/"+database;
 const bindings=()=>[...Object.entries(controls).map(([name,text])=>({name,type:"plain_text",text})),...other.map(b=>!mail&&b.type==="send_email"?{...b,allowed_sender_addresses:["wrong@example.com"]}:b)];
 const requestJson=async(host,token,path,o={})=>{
  calls.push({path,method:o.method||"GET",body:o.body});
  if(path===wp+"/deployments")return {deployments:[{id:"00000010-aaaa-aaaa-aaaa-aaaaaaaaaaaa",versions:[{version_id:version,percentage:100}]}]};
  if(path===wp+"/versions?page=1&per_page=100")return {items:[{id:version}]};
  if(path===wp+"/settings")return {bindings:bindings()};
  if(path===wp+"/versions/"+version)return {id:version,resources:{bindings:bindings()}};
  if(path===beta+"/versions/"+version+"?include=modules")return {id:version,bindings:bindings(),modules:modules(ref),main_module:"index.js",compatibility_date:"2026-01-01"};
  if(path===wp+"/schedules")return {schedules:[{cron}]};
  if(path===dp)return {uuid:database,name:"poppoo-member-portal",version:"production"};
  if(path===dp+"/query"){
   const sql=o.body.sql;let result;
   if(sql===schemaSql)result=rows;
   else if(sql==="SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status")result=[{role:"member",status:"active",n:count}];
   else if(sql==="SELECT stopped FROM media_legacy_write_policy WHERE singleton=1")result=[{stopped:1}];
   else if(sql==="PRAGMA foreign_key_check"||sql==="SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")result=[];
   else if(sql.startsWith("SELECT COUNT(*) AS n FROM "))result=[{n:0}];
   else throw Error("unexpected SQL");
   return [{success:true,meta:{served_by_primary:primary},results:result}];
  }
  throw Error("unexpected API");
 };
 const readHealth=async()=>({ok:true,revision:"renewal-update-rc1",hotfixRevision:ref===base?"renewal-hotfix22":"renewal-hotfix23",schemaReady:true,featureConfigurationValid:true,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseGateActive:controls===strict,dbReleaseTrackingClosed:closed,maintenanceEnabled:controls===strict,productionEnabled:controls===normal,publicationEnabled:controls===normal,discordEnabled:controls===normal,scheduledPublicationEnabled:true,auditDiffSchemaReady:true,passwordKdfConfigValid:true});
 if(fault==="primary")primary=false;
 if(fault==="mail")mail=false;
 if(fault==="schema")rows=targetRows;
 const init=()=>prepareLiveStateChecks({connection:{account,database,controlDatabase,workerToken:"worker",d1Token:"d1",githubToken:"github"},plan,readHealth,requestJson,readGit,readSource,probeGate:async()=>gate});
 const move=phase=>{
  version=phase==="maintenance"?"00000002-aaaa-aaaa-aaaa-aaaaaaaaaaaa":phase==="candidate"?"00000003-aaaa-aaaa-aaaa-aaaaaaaaaaaa":"00000004-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  controls=phase==="exit"?normal:strict;ref=phase==="maintenance"?base:candidate;closed=phase!=="maintenance";if(phase!=="maintenance")rows=targetRows;
  return {version};
 };
 return {init,move,plan,calls,close:()=>{closed=true},open:()=>{closed=false},setCron:()=>{cron="*/2 * * * *"},setCount:()=>{count++},setGate:()=>{gate=false}};
}
test("LIVE state verification distinguishes all six controls and closed barrier through three Worker phases",async()=>{
 const f=stateFixture(),c=await f.init();
 await c.assertStrictGateDeployed();
 const normal=await c.normalSettings();assert.equal(normal.controls.PORTAL_PRODUCTION_ENABLED,"true");
 const input=await c.workerInput("maintenance");assert.equal(input.reviewedModules.length,20);
 await c.transitionConfirmed("maintenance",f.move("maintenance"));f.close();
 await c.assertState({phase:"maintenance",schema:f.plan.baselineSchemaSha256,version:104,ledger:"absent"});
 await c.workerInput("candidate");await c.transitionConfirmed("candidate",f.move("candidate"));
 await c.assertState({phase:"maintenance",schema:f.plan.targetSchemaSha256,version:111,ledger:"absent"});
 await c.workerInput("exit");await c.transitionConfirmed("exit",f.move("exit"));
 await c.assertState({phase:"normal",schema:f.plan.targetSchemaSha256,version:111,ledger:"absent"});
 f.open();await c.assertFinalHealth();
 assert.ok(f.calls.every(x=>x.method==="GET"||x.method==="POST"&&x.body?.sql&&/^(SELECT |PRAGMA foreign_key_check)/.test(x.body.sql)));
});
for(const [fault,error] of [["primary","PRIMARY"],["mail","BINDINGS"],["schema","SCHEMA_LEDGER"]])test("LIVE state preflight rejects "+fault,async()=>{
 const f=stateFixture(fault);await assert.rejects(f.init(),new RegExp(error));
});
test("LIVE state verification rejects cron, account-count and gate drift",async()=>{
 const s=f=>({phase:"normal",schema:f.plan.baselineSchemaSha256,version:104,ledger:"absent"});
 let f=stateFixture(),c=await f.init();f.setCron();await assert.rejects(c.assertState(s(f)),/WORKER_DRIFT/);
 f=stateFixture();c=await f.init();f.setCount();await assert.rejects(c.assertState(s(f)),/INTEGRITY/);
 f=stateFixture();c=await f.init();await c.transitionConfirmed("maintenance",f.move("maintenance"));f.close();f.setGate();
 await assert.rejects(c.assertState({...s(f),phase:"maintenance"}),/GATE_PROBE/);
});

import {assertLiveApplyInvocation,verifyLivePreflightCertificate,livePreflightCertificate,liveConnection} from "../../scripts/live-production-apply.mjs";
test("LIVE production APPLY requires trusted main, owner, first attempt, release enablement and exact typed approval",()=>{
 const e={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:base,GITHUB_WORKFLOW_REF:"rinseishirasu/poppoo-official/.github/workflows/production-live-apply.yml@refs/heads/main",DB_RELEASE_ENABLED:"true",LIVE_APPLY_CONFIRMATION:"APPLY LIVE 0111"};
 assert.doesNotThrow(()=>assertLiveApplyInvocation(e,candidate));
 for(const [k,v] of Object.entries({GITHUB_ACTIONS:"false",GITHUB_EVENT_NAME:"push",GITHUB_REPOSITORY:"other/repo",GITHUB_REF:"refs/heads/development/streaming-experience-update",GITHUB_ACTOR:"other",GITHUB_TRIGGERING_ACTOR:"other",GITHUB_RUN_ATTEMPT:"2",GITHUB_SHA:candidate,GITHUB_WORKFLOW_REF:"other/workflow",DB_RELEASE_ENABLED:"false",LIVE_APPLY_CONFIRMATION:"apply"})){
  assert.throws(()=>assertLiveApplyInvocation({...e,[k]:v},candidate));
 }
});
test("LIVE production preflight certificate pins exact completed first attempt, scope and successful test steps",async()=>{
 const p=livePreflightCertificate,r={id:p.runId,run_number:p.number,head_sha:p.base,head_branch:"main",path:".github/workflows/production-live-apply.yml",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success"};
 const j={id:p.jobId,name:"admission",status:"completed",conclusion:"success",steps:["LIVE admission safety tests","LIVE full production read-only preflight"].map(name=>({name,status:"completed",conclusion:"success"}))};
 const read=(run=r,job=j)=>async path=>{assert.ok(path==="/actions/runs/"+p.runId||path==="/actions/runs/"+p.runId+"/jobs");return path.endsWith("/jobs")?{jobs:[job]}:run;};
 const g=(cmd,...args)=>cmd==="merge-base"?args[0]:"";
 assert.equal(await verifyLivePreflightCertificate(read(),base,candidate,g),true);
 for(const patch of [{run_attempt:2},{conclusion:"failure"},{head_sha:base},{event:"push"},{status:"in_progress"}])await assert.rejects(verifyLivePreflightCertificate(read({...r,...patch}),base,candidate,g),/PREFLIGHT_RUN/);
 await assert.rejects(verifyLivePreflightCertificate(read(r,{...j,steps:j.steps.slice(0,1)}),base,candidate,g),/PREFLIGHT_JOB/);
 await assert.rejects(verifyLivePreflightCertificate(read(),base,candidate,(cmd,...args)=>cmd==="merge-base"?args[0]:"portal-worker/index.js"),/PREFLIGHT_DRIFT/);
 await assert.rejects(verifyLivePreflightCertificate(read(),base,candidate,()=>""),/PREFLIGHT_ANCESTRY/);
});
test("LIVE trusted execution requires five distinct credentials and a valid recovery key and repository ID",()=>{
 const e={DB_WORKER_TOKEN:"worker",DB_D1_TOKEN:"database",DB_CONTROL_TOKEN:"control",RELEASE_GITHUB_TOKEN:"github",DB_RECOVERY_TOKEN:"recovery",DB_RECOVERY_KEY:"a".repeat(64),DB_RECOVERY_REPOSITORY_ID:"123"};
 assert.equal(liveConnection(e).controlToken,"control");
 for(const patch of [{DB_CONTROL_TOKEN:"database"},{DB_WORKER_TOKEN:""},{DB_RECOVERY_TOKEN:" recovery"},{DB_RECOVERY_KEY:"abc"},{DB_RECOVERY_REPOSITORY_ID:"0"}])assert.throws(()=>liveConnection({...e,...patch}));
});
