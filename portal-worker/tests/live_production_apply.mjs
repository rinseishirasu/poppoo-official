import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {approvedBatches} from "../../scripts/db-release-execute.mjs";
import {createLiveWriteBoundary,assertLiveAdmissionScope,verifyLiveIntegrationCertificate,applyProduction,liveIntegrationCertificate as c} from "../../scripts/live-production-apply.mjs";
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
 return {boundary,record,requests,calls,ready,io};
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
