import test from "node:test";
import assert from "node:assert/strict";
import {createLiveTransitionRehearsal,createLiveProductionAdapter} from "../../scripts/live-worker-transition.mjs";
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
