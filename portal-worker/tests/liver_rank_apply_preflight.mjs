import test from "node:test";
import assert from "node:assert/strict";
import {assertRankApplyFrozen,rankPlanCertificate,verifyRankPlanEvidence,validateRankBatches,inspectRankRecovery} from "../../scripts/liver-rank-apply-preflight.mjs";
const base="a".repeat(40),candidate="b".repeat(40);
const cert={base,candidate,runId:11,runNumber:2,jobId:22,baseline:111,target:113,ledger:"absent",retained:8,liveWrites:0,applyAuthorized:false};
const run={id:11,run_number:2,head_sha:base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success",path:".github/workflows/production-liver-rank-plan.yml"};
const jobs=[{name:"safety-test",status:"completed",conclusion:"success"},{id:22,name:"plan",status:"completed",conclusion:"success",steps:[{name:"Read-only production PLAN for exact rank candidate",status:"completed",conclusion:"success"}]}];
const read=(r=run,j=jobs)=>async p=>p.endsWith("/jobs")?{jobs:j}:r;
test("unreviewed production evidence cannot enable APPLY",async()=>{
 assert.throws(assertRankApplyFrozen,/NOT_CERTIFIED/);
 await assert.rejects(verifyRankPlanEvidence(read(),null),/CERT_MISSING/);
 await assert.rejects(verifyRankPlanEvidence(read()),/CERT_RUN/);
 assert.equal(rankPlanCertificate.runId,49526255698);
 assert.equal(rankPlanCertificate.applyAuthorized,false);
 const pinned=rankPlanCertificate;
 const pinnedRun={...run,id:pinned.runId,run_number:pinned.runNumber,head_sha:pinned.base};
 const pinnedJobs=[jobs[0],{...jobs[1],id:pinned.jobId}];
 assert.deepEqual(await verifyRankPlanEvidence(read(pinnedRun,pinnedJobs)),{verified:true,liveWrites:0,applyAuthorized:false});
 assert.deepEqual(await verifyRankPlanEvidence(read(),cert),{verified:true,liveWrites:0,applyAuthorized:false});
 await assert.rejects(verifyRankPlanEvidence(read({...run,run_attempt:2}),cert),/CERT_RUN/);
 await assert.rejects(verifyRankPlanEvidence(read(run,jobs.slice(0,1)),cert),/CERT_JOB/);
 await assert.rejects(verifyRankPlanEvidence(read(),{...cert,applyAuthorized:true}),/CERT_MISSING/);
});
test("migration preparation rejects wrong baseline, ledger, candidate or digest before writes",()=>{
 const inspection={version:111,ledger:"absent",liveWrites:0};
 const plan={base,candidate,baselineVersion:111,targetVersion:113,liveWrites:0};
 assert.throws(()=>validateRankBatches({...plan,candidate:base},[],inspection,cert),/SCOPE/);
 assert.throws(()=>validateRankBatches(plan,[],{...inspection,ledger:"verified"},cert),/SCOPE/);
 assert.throws(()=>validateRankBatches(plan,[],inspection,cert),/PINS/);
});
test("recovery inspection stops before accessing private repository if barrier is closed",async()=>{
 let calls=0;
 await assert.rejects(inspectRankRecovery({control:{status:async()=>({owner:"other",retained:8,active:0,totalActive:8,epoch:2})},recovery:{gh:async()=>{calls++;}}}),/CONTROL/);
 assert.equal(calls,0);
});

test("final PLAN receipt must match exact candidate, baseline and CI",async()=>{
 const {verifyExactRankPlanReceipt}=await import("../../scripts/liver-rank-apply-preflight.mjs");
 const ci={rank:91,integrated:969};
 const receipt={base,candidate,ci,schemaVersion:111,target:113,ledger:"absent",retained:8,liveWrites:0,applyAuthorized:false,bookmarkAvailable:true,checkedAt:"2026-12-15T00:00:00Z"};
 const opts={read:read(),readReceipt:async id=>{assert.equal(id,cert.jobId);return receipt;},certificate:cert,base,candidate,ci};
 assert.deepEqual(await verifyExactRankPlanReceipt(opts),cert);
 for(const patch of [{candidate:base},{base:candidate},{ci:{rank:90,integrated:969}},{retained:7},{liveWrites:1},{applyAuthorized:true},{bookmarkAvailable:false},{schemaVersion:112}]){
  await assert.rejects(verifyExactRankPlanReceipt({...opts,readReceipt:async()=>({...receipt,...patch})}),/FINAL_PLAN_RECEIPT/);
 }
 await assert.rejects(verifyExactRankPlanReceipt({...opts,candidate:base}),/FINAL_PLAN_SCOPE/);
});
