import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createLiveIntegratedRehearsal,createLiveTransitionRehearsal,createLiveProductionAdapter} from "../../scripts/live-worker-transition.mjs";
import {executeLiveApply} from "../../scripts/live-apply-preflight.mjs";
import {livePlanCertificate as c,verifyLivePlanCertificate,assertLiveCertifiedDelta} from "../../scripts/live-apply-certificate.mjs";
const run={id:c.runId,run_number:c.runNumber,head_sha:c.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success",path:".github/workflows/production-live-plan.yml"};
const job={id:c.jobId,name:"plan",status:"completed",conclusion:"success",steps:["Credential-free trusted PLAN tests","LIVE production read-only PLAN"].map(name=>({name,status:"completed",conclusion:"success"}))};
const read=(r=run,j=job)=>async p=>p.endsWith("/jobs")?{jobs:[j]}:r;
test("historical PLAN is not APPLY permission",async()=>{
 assert.equal((await verifyLivePlanCertificate(read())).applyAuthorized,false);
 await assert.rejects(verifyLivePlanCertificate(read({...run,run_attempt:2})),/LIVE_CERT_RUN/);
 await assert.rejects(verifyLivePlanCertificate(read(run,{...job,steps:[]})),/LIVE_CERT_JOB/);
 assert.throws(createLiveProductionAdapter,/LIVE_APPLY_NOT_CERTIFIED/);
 assert.throws(executeLiveApply,/LIVE_APPLY_NOT_CERTIFIED/);
});
test("certification rejects changed application delta and non-control baseline",()=>{
 const base="a".repeat(40),candidate="b".repeat(40);
 const git=(drift=false,paths="scripts/live-worker-transition.mjs")=>(cmd,...args)=>{
  if(cmd==="merge-base")return args[0];
  if(args[0]==="--name-only")return paths;
  if(args[0]==="--raw")return drift&&args[3]===base?"modified":"fixed";
  throw Error("unexpected git");
 };
 assert.equal(assertLiveCertifiedDelta(base,candidate,git()),true);
 assert.throws(()=>assertLiveCertifiedDelta(base,candidate,git(true)),/LIVE_CERT_DELTA_DRIFT/);
 assert.throws(()=>assertLiveCertifiedDelta(base,candidate,git(false,"data/talents.json")),/LIVE_CERT_BASE_DRIFT/);
});
const fixture=(overrides={})=>{
 let calls=0;
 const context={plan:{base:c.base,candidate:c.candidate,baselineVersion:104,targetVersion:111,steps:Array(7).fill({})},database:"11111111-2222-3333-4444-555555555555",runId:"123",key:"a".repeat(64),repositoryId:123,recovery:async()=>{calls++;throw Error("unexpected recovery");},control:{status:async()=>({owner:null,retained:8,active:0,totalActive:8,epoch:2})},io:{assertBoundary:async()=>{}},...overrides};
 return {trial:createLiveTransitionRehearsal(context),calls:()=>calls};
};
test("out of order transitions never invoke storage",async()=>{
 const f=fixture();
 await assert.rejects(f.trial.candidate({}),/LIVE_TRANSITION_ORDER/);
 await assert.rejects(f.trial.saveDrainedCheckpoint({}),/LIVE_TRANSITION_ORDER/);
 assert.equal(f.calls(),0);assert.equal(f.trial.status(),"initial");
});
test("retained count drift stops permanently before recovery",async()=>{
 const f=fixture({control:{status:async()=>({owner:null,retained:7,active:0,totalActive:7,epoch:2})}});
 await assert.rejects(f.trial.saveNormalSettings({}),/LIVE_TRANSITION_RETAINED/);
 assert.equal(f.trial.status(),"stopped");assert.equal(f.calls(),0);
 await assert.rejects(f.trial.saveNormalSettings({}),/LIVE_TRANSITION_ORDER/);
});
test("wrong recovery context stops before storage",async()=>{
 const f=fixture();
 await assert.rejects(f.trial.saveNormalSettings({database:"wrong"}),/LIVE_TRANSITION_RECOVERY_SCOPE/);
 assert.equal(f.trial.status(),"stopped");assert.equal(f.calls(),0);
});

function integrationFixture(fault=""){
 const database="11111111-2222-3333-4444-555555555555";
 const migrations=Array.from({length:7},(_,i)=>{
  const version=105+i,name="0"+version+"_fixture.sql",sql="CREATE TABLE fixture_"+version+" (id INTEGER PRIMARY KEY);";
  return {version,name,path:"portal-worker/migrations/"+name,sql,digest:createHash("sha256").update(sql).digest("hex")};
 });
 const steps=migrations.map((m,i)=>({version:m.version,name:m.name,sha256:m.digest,schemaSha256:String(i+1).repeat(64)}));
 const plan={base:c.base,candidate:c.candidate,baselineVersion:104,targetVersion:111,steps,baselineSchemaSha256:"0".repeat(64),targetSchemaSha256:steps.at(-1).schemaSha256};
 const calls=[];
 const track=name=>{calls.push(name);if(name===fault)throw Error("fault:"+name)};
 const context={plan,database,runId:"123",key:"a".repeat(64),repositoryId:123,recovery:async()=>{track("recovery");throw Error("storage unavailable");},control:{status:async()=>({owner:null,retained:8,active:0,totalActive:8,epoch:2})},io:{assertBoundary:async()=>track("boundary")}};
 const io={log:()=>{},assertState:async()=>track("state"),assertStrictGateDeployed:async()=>track("gate"),assertIdle:async()=>track("idle"),acquireLock:async()=>track("lock"),assertNormalControls:async()=>track("controls"),writeBatch:async()=>track("write"),publishAndVerifyPages:async()=>track("publish"),reopenControl:async()=>track("reopen")};
 const fixtures={normalSettings:async()=>({database,base:c.base,candidate:c.candidate,workerVersion:database,bindingDigest:"a".repeat(64),cronDigest:"b".repeat(64),checkedAt:new Date().toISOString(),controls:{PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"}})};
 return {calls,run:createLiveIntegratedRehearsal({context,migrations,ledger:"absent",fixtures,io})};
}
for(const fault of ["gate","lock","controls","boundary","recovery"])test("integrated rehearsal stops before migration on "+fault,async()=>{
 const f=integrationFixture(fault);
 await assert.rejects(f.run());
 assert.ok(f.calls.includes(fault));
 assert.ok(!f.calls.includes("write")&&!f.calls.includes("publish")&&!f.calls.includes("reopen"));
 const snapshot=[...f.calls];
 await assert.rejects(f.run(),/LIVE_INTEGRATED_ALREADY_ATTEMPTED/);
 assert.deepEqual(f.calls,snapshot);
});

test("complete LIVE rehearsal preserves recovery records, exact version inheritance and seven ordered migrations",async()=>{
 const database="11111111-2222-3333-4444-555555555555",runId="123",repositoryId=123;
 const uid=n=>String(n).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const migrations=Array.from({length:7},(_,i)=>{
  const version=105+i,name="0"+version+"_fixture.sql",sql="CREATE TABLE fixture_"+version+" (id INTEGER PRIMARY KEY);";
  return {version,name,path:"portal-worker/migrations/"+name,sql,digest:createHash("sha256").update(sql).digest("hex")};
 });
 const steps=migrations.map((m,i)=>({version:m.version,name:m.name,sha256:m.digest,schemaSha256:String(i+1).repeat(64)}));
 const plan={base:c.base,candidate:c.candidate,baselineVersion:104,targetVersion:111,steps,baselineSchemaSha256:"0".repeat(64),targetSchemaSha256:steps.at(-1).schemaSha256};
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const strict={...normal,PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false"};
 const other=[{name:"DB",type:"d1",id:database},{name:"KV",type:"kv_namespace",namespace_id:"kv"},{name:"SECRET",type:"secret_text"},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
 const list=x=>[...Object.entries(x).map(([name,text])=>({name,type:"plain_text",text})),...other];
 const modules=code=>[{name:"index.js",content_type:"application/javascript+module",content_base64:Buffer.from(code).toString("base64")}];
 const oldModules=modules("export default {}"),newModules=modules("export default {fetch(){}}");
 const metadata={main_module:"index.js",compatibility_date:"2026-01-01",compatibility_flags:["nodejs_compat"]};
 let version=uid(1),deployed=uid(10),phase="normal",schema=104,owner=null,epoch=2,created=1,pages=false,locked=false;
 const details=new Map([[version,{id:version,bindings:list(normal),modules:oldModules,...metadata}]]),records=new Map(),calls=[];
 const recovery=async(path,o)=>{
  const root="/repos/rinseishirasu/poppoo-release-recovery";
  if(path===root)return {id:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};
  const relative=path.slice((root+"/contents/").length).split("?")[0];
  if(o.method==="PUT"){
   assert.ok(!records.has(relative));const envelope=JSON.parse(Buffer.from(o.body.content,"base64").toString());
   assert.equal(envelope.algorithm,"AES-256-GCM");assert.equal(envelope.candidate,c.candidate);assert.equal(envelope.runId,runId);
   assert.ok(!Object.hasOwn(envelope,"bookmark"));assert.ok(!Object.hasOwn(envelope,"controls"));
   records.set(relative,{path:relative,type:"file",sha:"a".repeat(40),encoding:"base64",content:o.body.content});calls.push(relative.split("/")[0]);
   return {content:{path:relative,sha:"a".repeat(40)},commit:{sha:"b".repeat(40)}};
  }
  return records.get(relative);
 };
 const control={status:async()=>({owner,epoch,retained:8,active:0,totalActive:8})};
 const assertBoundary=async(stage,v)=>{
  assert.equal(schema,v);
  if(stage==="normal"){assert.equal(phase,"normal");assert.equal(owner,null);}
  else {assert.equal(phase,"maintenance");assert.equal(owner,runId);}
  if(stage==="pages-confirmed")assert.equal(pages,true);
 };
 const context={plan,database,runId,key:"a".repeat(64),repositoryId,recovery,control,io:{assertBoundary}};
 const transition=(kind)=>{
  const source=structuredClone(details.get(version)),sourceVersion=version,after=kind==="exit"?"normal":"maintenance",target=kind==="maintenance"?oldModules:newModules;
  let pending=null;
  const io={
   readLive:async()=>({deployment:{id:deployed,versions:[{version_id:version,percentage:100}]},versionIds:[...details.keys()]}),
   readVersion:async id=>structuredClone(details.get(id)),
   readHealth:async()=>({version,phase}),
   matchesHealth:(h,s)=>h.phase===(s?"maintenance":"normal"),
   matchesBefore:h=>h.version===sourceVersion&&h.phase==="maintenance",
   matchesAfter:h=>h.version===pending&&h.phase===after,
   sleep:async()=>{},authorize:async()=>{assert.equal(owner,runId);assert.equal(schema,111);},
   createVersion:async(body,opt)=>{
    assert.deepEqual(opt,{deploy:false});assert.equal(version,sourceVersion);
    assert.ok(body.bindings.filter(b=>b.type==="inherit").every(b=>b.version_id===sourceVersion));
    assert.deepEqual(body.modules,target);
    pending=uid(++created);
    details.set(pending,{...metadata,id:pending,modules:target,bindings:list(kind==="exit"?normal:strict)});
    calls.push("create:"+kind);return {id:pending};
   },
   deployVersion:async body=>{assert.deepEqual(body,{strategy:"percentage",versions:[{version_id:pending,percentage:100}]});version=pending;deployed=uid(10+created);phase=after;calls.push("deploy:"+kind);return {id:deployed};}
  };
  if(kind==="maintenance")return {stored:source.bindings,legacyDetail:{id:sourceVersion,resources:{bindings:source.bindings}},betaDetail:source,reviewedModules:oldModules,version:sourceVersion,io};
  return {phase:kind,version:sourceVersion,detail:source,baseline:list(normal),normal,sourceModules:source.modules,targetModules:target,io};
 };
 const fixtures={
  normalSettings:async()=>({database,base:c.base,candidate:c.candidate,workerVersion:version,bindingDigest:"a".repeat(64),cronDigest:"b".repeat(64),checkedAt:new Date().toISOString(),controls:normal}),
  maintenance:async()=>transition("maintenance"),candidate:async()=>transition("candidate"),exit:async()=>transition("exit")
 };
 const io={
  log:()=>{},assertState:async x=>{assert.equal(x.phase,phase);assert.equal(x.version,schema);assert.equal(x.ledger,"absent");assert.equal(x.schema,schema===104?plan.baselineSchemaSha256:steps[schema-105].schemaSha256);},
  assertStrictGateDeployed:async()=>assert.equal(phase,"normal"),assertIdle:async()=>{},acquireLock:async()=>{assert.equal(locked,false);locked=true;calls.push("lock");},
  assertNormalControls:async()=>{assert.equal(locked,true);assert.equal(phase,"normal");},
  assertMaintenance:async()=>assert.equal(phase,"maintenance"),
  drainWriters:async()=>{assert.equal(phase,"maintenance");owner=runId;epoch++;calls.push("drain");},
  getRecoveryPoint:async()=>({bookmark:"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683",checkedAt:new Date().toISOString()}),
  writeBatch:async r=>{assert.equal(owner,runId);assert.equal(records.size,2);schema++;assert.equal(r.body.batch.length,1);assert.match(r.body.batch[0].sql,new RegExp("fixture_"+schema));calls.push("sql:"+schema);return [{success:true}];},
  assertIntegrity:async()=>assert.equal(owner,runId),
  assertCandidateMaintenance:async()=>{assert.equal(phase,"maintenance");assert.equal(schema,111);assert.deepEqual(details.get(version).modules,newModules);},
  publishAndVerifyPages:async()=>{assert.equal(phase,"maintenance");pages=true;calls.push("pages");return {head:c.candidate,runId:456};},
  reopenControl:async()=>{assert.equal(phase,"normal");assert.equal(pages,true);owner=null;calls.push("reopen");},
  assertFinalHealth:async()=>{assert.equal(phase,"normal");assert.equal(owner,null);assert.deepEqual(details.get(version).bindings,list(normal));}
 };
 const run=createLiveIntegratedRehearsal({context,migrations,ledger:"absent",fixtures,io});
 assert.deepEqual(await run(),{status:"rehearsed",target:111,simulatedBatches:7,productionAuthorized:false});
 assert.deepEqual(calls,["lock","settings","create:maintenance","deploy:maintenance","drain","checkpoints",...steps.map(s=>"sql:"+s.version),"create:candidate","deploy:candidate","pages","create:exit","deploy:exit","reopen"]);
 await assert.rejects(run(),/LIVE_INTEGRATED_ALREADY_ATTEMPTED/);
});
