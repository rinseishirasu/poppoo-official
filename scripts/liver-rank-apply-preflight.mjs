// LR10-B: preparation only. No CLI, live write transport, or APPLY entrypoint.
import {approvedBatches} from "./db-release-execute.mjs";
import {verifyRecoveryAccess} from "./db-release-recovery.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const SHA=/^[a-f0-9]{40}$/;
const names=["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"];
const digests=["c4288562a8f15ddeff44ab4887236be5019bf440c8474bfbf72b5c431131325e","87286768bbde9289e92d53af0b47312d7d8aa71ed0e9ed1fd1d351659b938636"];
const schemas=["6f04df068a52004bf5b6810b23b260b82d010a017664193c26b1d04c53a26b6f","317d9a6e55022ac769911c6c21f5f3050be0e34cc4ca48e8c9272e5e19fd9564","23747734c23846a69b38f51dd040949e48d9eff36bc5a21e660958fff7d7e182"];
// Verified read-only production PLAN #5 receipt. Exact historical evidence only.
// A successful test run is never an authorization to deploy.
export const rankPlanCertificate=Object.freeze({base:"d5e42f9a392ec7599e9079a83ad0c7e0da00b47f",candidate:"ac1d1424f414e2fd3af4ffe3c113d3f09aaba9c9",runId:49526255698,runNumber:5,jobId:152478651686,baseline:111,target:113,ledger:"absent",retained:8,liveWrites:0,applyAuthorized:false});
export function assertRankApplyFrozen(){throw Error("RANK_APPLY_NOT_CERTIFIED");}
export async function verifyRankPlanEvidence(read,c=rankPlanCertificate){
 demand(c&&SHA.test(c.base||"")&&SHA.test(c.candidate||"")&&c.base!==c.candidate&&[c.runId,c.runNumber,c.jobId].every(n=>Number.isSafeInteger(n)&&n>0)&&c.baseline===111&&c.target===113&&c.ledger==="absent"&&c.retained===8&&c.liveWrites===0&&c.applyAuthorized===false,"RANK_PLAN_CERT_MISSING");
 const r=await read("/actions/runs/"+c.runId);
 demand(r?.id===c.runId&&r.run_number===c.runNumber&&r.head_sha===c.base&&r.head_branch==="main"&&r.event==="workflow_dispatch"&&r.run_attempt===1&&r.status==="completed"&&r.conclusion==="success"&&r.path===".github/workflows/production-liver-rank-plan.yml","RANK_PLAN_CERT_RUN");
 const jobs=(await read("/actions/runs/"+c.runId+"/jobs")).jobs;
 demand(Array.isArray(jobs)&&jobs.some(j=>j.name==="safety-test"&&j.status==="completed"&&j.conclusion==="success")&&jobs.some(j=>j.id===c.jobId&&j.name==="plan"&&j.status==="completed"&&j.conclusion==="success"&&j.steps?.some(s=>s.name==="Read-only production PLAN for exact rank candidate"&&s.status==="completed"&&s.conclusion==="success")),"RANK_PLAN_CERT_JOB");
 return {verified:true,liveWrites:0,applyAuthorized:false};
}
export function validateRankBatches(plan,migrations,inspection,certificate){
 demand(certificate&&plan?.base===certificate.base&&plan.candidate===certificate.candidate&&plan.baselineVersion===111&&plan.targetVersion===113&&plan.liveWrites===0&&inspection?.version===111&&inspection.ledger==="absent"&&inspection.liveWrites===0,"RANK_PREFLIGHT_SCOPE");
 demand(plan.baselineSchemaSha256===schemas[0]&&plan.targetSchemaSha256===schemas[2]&&plan.steps?.length===2&&plan.steps.every((s,i)=>s.version===112+i&&s.name===names[i]&&s.sha256===digests[i]&&s.schemaSha256===schemas[i+1]&&s.objectsAdded===3),"RANK_PREFLIGHT_PINS");
 const batches=approvedBatches(plan,migrations,inspection.ledger);
 demand(batches.length===2&&batches.every((b,i)=>b.version===112+i&&b.name===names[i]&&b.body.batch.length===3),"RANK_PREFLIGHT_BATCHES");
 return {baseline:111,target:113,batches:2,statements:6,liveWrites:0,applyAuthorized:false};
}
export async function inspectRankRecovery({control,recovery}){
 const check=s=>demand(s?.owner===null&&s.retained===8&&Number.isSafeInteger(s.active)&&s.active>=0&&s.totalActive===s.active+8&&Number.isSafeInteger(s.epoch)&&s.epoch>=2,"RANK_PREFLIGHT_CONTROL");
 const before=await control.status();check(before);
 const access=await verifyRecoveryAccess({...recovery,gh:(path,o)=>{
  demand(path==="/repos/rinseishirasu/poppoo-release-recovery"&&o?.method==="GET"&&o.body===undefined,"RANK_RECOVERY_READ_ONLY");
  return recovery.gh(path,o);
 }});
 const after=await control.status();check(after);demand(before.epoch===after.epoch,"RANK_PREFLIGHT_CONTROL_DRIFT");
 return {retained:8,recoveryAccess:access,liveWrites:0,applyAuthorized:false};
}

 // The receipt must be extracted from the exact verified PLAN job log by the trusted caller.
 // Historical run metadata alone cannot certify a different candidate.
export async function verifyExactRankPlanReceipt({read,readReceipt,certificate,base,candidate,ci}){
 const c=structuredClone(certificate);
 demand(c?.base===base&&c.candidate===candidate&&typeof readReceipt==="function"&&Number.isSafeInteger(ci?.rank)&&ci.rank>0&&Number.isSafeInteger(ci?.integrated)&&ci.integrated>0,"RANK_FINAL_PLAN_SCOPE");
 await verifyRankPlanEvidence(read,c);
 const r=await readReceipt(c.jobId);
 demand(r?.base===base&&r.candidate===candidate&&r.ci?.rank===ci.rank&&r.ci?.integrated===ci.integrated&&r.schemaVersion===111&&r.target===113&&r.ledger==="absent"&&r.retained===8&&r.liveWrites===0&&r.applyAuthorized===false&&r.bookmarkAvailable===true&&Number.isFinite(Date.parse(r.checkedAt)),"RANK_FINAL_PLAN_RECEIPT");
 return Object.freeze({...c});
}
