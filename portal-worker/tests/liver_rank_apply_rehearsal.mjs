import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createRankReleaseRehearsal} from "../../scripts/liver-rank-apply-rehearsal.mjs";
import {rankPlanCertificate as cert} from "../../scripts/liver-rank-apply-preflight.mjs";
const sqls=[
`CREATE TABLE liver_rank_history (
 member_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 account_id TEXT NOT NULL,
 request_id TEXT NOT NULL,
 action TEXT NOT NULL,
 rank TEXT,
 public_opt_in INTEGER NOT NULL DEFAULT 0,
 news_opt_in INTEGER NOT NULL DEFAULT 0,
 reminder_enabled INTEGER NOT NULL DEFAULT 1,
 schedule_json TEXT NOT NULL,
 recorded_at INTEGER NOT NULL,
 confirmed_at INTEGER,
 changed_at INTEGER,
 correction_reason TEXT,
 target_account_id TEXT,
 assignment_slot TEXT,
 assignment_revision INTEGER
);
CREATE UNIQUE INDEX liver_rank_member_revision ON liver_rank_history(member_id,revision);
CREATE UNIQUE INDEX liver_rank_request ON liver_rank_history(account_id,request_id);
`,
`CREATE TABLE liver_rank_news_jobs (
 id TEXT PRIMARY KEY,
 member_id TEXT NOT NULL,
 account_id TEXT NOT NULL,
 confirmation_revision INTEGER NOT NULL,
 confirmed_at INTEGER NOT NULL,
 state TEXT NOT NULL,
 candidate_sha TEXT,
 reason TEXT,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX liver_rank_news_event ON liver_rank_news_jobs(account_id,confirmation_revision);
CREATE INDEX liver_rank_news_state ON liver_rank_news_jobs(state,created_at);
`];
const names=["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"];
const migrations=sqls.map((sql,i)=>({sql,version:112+i,name:names[i],path:"portal-worker/migrations/"+names[i],digest:createHash("sha256").update(sql).digest("hex")}));
const schemas=["6f04df068a52004bf5b6810b23b260b82d010a017664193c26b1d04c53a26b6f","317d9a6e55022ac769911c6c21f5f3050be0e34cc4ca48e8c9272e5e19fd9564","23747734c23846a69b38f51dd040949e48d9eff36bc5a21e660958fff7d7e182"];
const plan={base:cert.base,candidate:cert.candidate,baselineVersion:111,targetVersion:113,baselineSchemaSha256:schemas[0],targetSchemaSha256:schemas[2],steps:migrations.map((m,i)=>({name:m.name,version:m.version,sha256:m.digest,schemaSha256:schemas[i+1],objectsAdded:3})),liveWrites:0};
const inspection={version:111,ledger:"absent",liveWrites:0},database="11111111-1111-4111-8111-111111111111",runId="555";
const readEvidence=async p=>p.endsWith("/jobs")?{jobs:[{name:"safety-test",status:"completed",conclusion:"success"},{id:cert.jobId,name:"plan",status:"completed",conclusion:"success",steps:[{name:"Read-only production PLAN for exact rank candidate",status:"completed",conclusion:"success"}]}]}:{id:cert.runId,run_number:cert.runNumber,head_sha:cert.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success",path:".github/workflows/production-liver-rank-plan.yml"};
function fixture(fail="",flags={}){
 let version=111,maintenance=false,owner=null,epoch=2,main=cert.base;const calls=[];
 const step=(name,f=()=>{})=>async(...args)=>{calls.push(name);if(name===fail)throw Error("injected:"+name);return f(...args);};
 const receipt={durable:true,verified:true,digest:"a".repeat(64)};
 const io={
 assertState:step("state",s=>{assert.equal(s.version,version);assert.equal(s.phase,maintenance?"maintenance":"normal");assert.equal(s.schema,schemas[version-111]);}),
 assertStrictGateDeployed:step("gate"),assertIdle:step("idle"),assertIntegrity:step("integrity"),assertRefs:step("refs",s=>{assert.equal(s.main,main);assert.equal(s.candidate,cert.candidate);}),verifyRecoveryAccess:step("recoveryAccess"),
 acquireLock:step("lock",s=>assert.equal(s.ref,"refs/tags/poppoo-db-release-attempt/0113-liver-rank")),
 captureSettings:step("captureSettings",()=>({base:cert.base,candidate:cert.candidate,database})),persistSettings:step("settings",()=>receipt),
 enterMaintenance:step("maintenance",()=>{maintenance=true;}),assertMaintenance:step("strict",()=>assert.equal(maintenance,true)),
 closeBarrier:step("close",()=>{owner=runId;epoch++;return {owner,epoch};}),drainWriters:step("drain"),barrierStatus:step("barrier",()=>({owner,epoch,retained:8,active:0,totalActive:8})),
 getRecoveryPoint:step("bookmark",()=>({bookmark:"00000000-00000000-00000000-00000000000000000000000000000000",checkedAt:new Date().toISOString()})),persistRecoveryPoint:step("checkpoint",()=>receipt),
 writeBatch:async r=>{const name="batch"+(version+1);calls.push(name);assert.equal(owner,runId);assert.equal(maintenance,true);assert.equal(r.body.batch.length,3);if(fail===name)throw Error("injected:"+name);version++;return r.body.batch.map(()=>({success:true}));},
 uploadCandidateWorker:step("worker",s=>{assert.equal(version,113);assert.equal(s.featureFlagsOff,true);}),assertCandidateMaintenance:step("candidate",()=>assert.equal(maintenance,true)),
 publishCandidateMain:step("publish",s=>{assert.equal(s.force,false);main=s.sha;}),waitCandidatePages:step("pages",()=>({head:main,runId:123})),
 exitMaintenance:step("exit",()=>{maintenance=false;}),assertFinalHealth:step("health",()=>assert.equal(maintenance,false)),openBarrier:step("open",()=>{owner=null;}),log:()=>{}
 };
 const runner=createRankReleaseRehearsal({plan,migrations,inspection,database,runId,io,readEvidence,enabled:true,writersPaused:true,...flags});
 return {runner,calls,state:()=>({version,maintenance,owner,epoch,main})};
}
test("exact two batches, durable checkpoint, Worker, Pages and barrier reopen in order",async()=>{
 const f=fixture();assert.deepEqual(await f.runner.run(),{status:"rehearsed",target:113,batches:2,pagesRunId:123,retained:8,productionAuthorized:false});
 const order=["lock","settings","maintenance","close","drain","checkpoint","batch112","batch113","worker","publish","pages","exit","open"];
 assert.deepEqual(f.calls.filter(c=>order.includes(c)),order);
 assert.deepEqual(f.state(),{version:113,maintenance:false,owner:null,epoch:3,main:cert.candidate});
 await assert.rejects(f.runner.run(),/DISABLED_OR_USED/);
});
for(const fault of ["settings","close","checkpoint","batch112","batch113","worker","publish","pages","exit","open"]){
 test("fault at "+fault+" stops without retry, rollback or reopening",async()=>{
  const f=fixture(fault);await assert.rejects(f.runner.run(),/injected/);assert.match(f.runner.status().stage,/^stopped:/);
  assert.equal(f.calls.filter(x=>x===fault).length,1);
  if(fault!=="open")assert.ok(!f.calls.includes("open"));
  if(["checkpoint","batch112","batch113","worker","publish","pages"].includes(fault)){assert.equal(f.state().maintenance,true);assert.equal(f.state().owner,runId);}
  if(fault==="batch112")assert.ok(!f.calls.includes("batch113"));
  await assert.rejects(f.runner.run(),/DISABLED_OR_USED/);
 });
}
test("no actions without both explicit rehearsal gates",async()=>{
 for(const flag of [{enabled:false},{writersPaused:false}]){const f=fixture("",flag);await assert.rejects(f.runner.run(),/DISABLED_OR_USED/);assert.deepEqual(f.calls,[]);}
});

test("scoped production transport restricts credentials, target, SQL order and retries",async()=>{
 const {createRankScopedTransport}=await import("../../scripts/liver-rank-scoped-transport.mjs");
 const {approvedBatches}=await import("../../scripts/db-release-execute.mjs");
 const {retainedControlSql}=await import("../../scripts/db-release-control.mjs");
 const connection={account:"a".repeat(32),database,controlDatabase:"22222222-2222-4222-8222-222222222222",workerToken:"worker",d1Token:"d1",controlToken:"control",githubToken:"github",recoveryToken:"recovery"};
 const batches=approvedBatches(plan,migrations,"absent"),lockRef="refs/tags/poppoo-db-release-attempt/0113-liver-rank",calls=[];
 const requestJson=async(host,token,path,o)=>{
  calls.push({host,token,path,o});
  if(o.label==="RANK_LOCK")return {ref:lockRef,object:{type:"commit",sha:cert.candidate}};
  if(o.label==="RANK_CONTROL_CLOSE")return [{success:true,meta:{served_by_primary:true},results:[{owner:runId,epoch:3}]}];
  if(o.label==="RANK_CONTROL_OPEN")return [{success:true,meta:{served_by_primary:true},results:[{owner:null,epoch:3}]}];
  if(o.label==="RANK_MAIN_PUBLISH")return {object:{sha:cert.candidate}};
  if(o.label==="RANK_APPROVED_MIGRATION")return o.body.batch.map(()=>({success:true}));
  throw Error("unexpected");
 };
 const opts={connection,plan,migrations,inspection,runId,authorize:async()=>true,requestJson};
 const args=b=>({path:"/d1/database/"+database+"/query",method:"POST",body:b.body});
 const close={sql:retainedControlSql.close,params:[runId,"2","fixture"]},open={sql:retainedControlSql.open,params:["3",runId,"fixture"]};
 assert.throws(()=>createRankScopedTransport({...opts,connection:{...connection,controlToken:"d1"}}),/CONTEXT/);
 const a=createRankScopedTransport(opts);await a.lock();await a.close(close);
 await assert.rejects(a.writeBatch(args(batches[1])),/FORBIDDEN/);
 assert.equal(a.status().stopped,true);await assert.rejects(a.writeBatch(args(batches[0])),/STAGE/);
 assert.equal(calls.filter(c=>c.token==="d1").length,0);
 const b=createRankScopedTransport(opts);await b.lock();await b.close(close);
 await b.writeBatch(args(batches[0]));await b.writeBatch(args(batches[1]));await b.publish();await b.open(open);
 assert.equal(b.status().stage,"complete");
 assert.deepEqual(calls.slice(-6).map(c=>c.token),["github","control","d1","d1","github","control"]);
 const denied=createRankScopedTransport({...opts,authorize:async()=>false});const count=calls.length;await assert.rejects(denied.lock(),/AUTH/);assert.equal(calls.length,count);
});
