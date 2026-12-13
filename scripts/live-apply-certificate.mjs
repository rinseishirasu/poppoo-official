// Historical PLAN evidence. Admission only; no production write capability.
export const livePlanCertificate=Object.freeze({
 base:"f993ed88a15abec303dc11060df8f3fbf287a648",
 candidate:"0445e2152ecfe39dbf1ec83671d9304483f1978c",
 runId:49082606610,runNumber:1,jobId:150980796049,ci:909,
 baseline:104,target:111,retained:8,ledger:"absent"
});
const demand=(v,c)=>{if(!v)throw Error(c)};
export async function verifyLivePlanCertificate(read){
 const c=livePlanCertificate;
 const run=await read("/actions/runs/"+c.runId);
 demand(run?.id===c.runId&&run.run_number===c.runNumber&&run.head_sha===c.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success"&&run.path===".github/workflows/production-live-plan.yml","LIVE_CERT_RUN");
 const response=await read("/actions/runs/"+c.runId+"/jobs");
 const job=response?.jobs?.find(j=>j.id===c.jobId&&j.name==="plan"&&j.status==="completed"&&j.conclusion==="success");
 demand(["Credential-free trusted PLAN tests","LIVE production read-only PLAN"].every(name=>job?.steps?.some(s=>s.name===name&&s.status==="completed"&&s.conclusion==="success")),"LIVE_CERT_JOB");
 return Object.freeze({verified:true,applyAuthorized:false,liveWrites:0});
}
// A successful historical PLAN is not permission to write, even for its exact SHA.
export function assertLiveApplyFrozen(){throw Error("LIVE_APPLY_NOT_CERTIFIED");}

// Only control-plane additions may follow the planned pair. Application delta
// must remain byte-identical, including modes, deleted files and old blobs.
const certificationPaths=new Set([
 "scripts/live-apply-certificate.mjs",
 "scripts/live-apply-preflight.mjs",
 "scripts/live-worker-transition.mjs",
 "portal-worker/tests/live_worker_transition.mjs",
 "portal-worker/tests/live_apply_certificate.mjs",
 "portal-worker/tests/live_apply_preflight.mjs",
 ".github/workflows/production-live-apply.yml"
]);
export function assertLiveCertifiedDelta(base,candidate,git){
 const c=livePlanCertificate,sha=/^[a-f0-9]{40}$/;
 demand(sha.test(base||"")&&sha.test(candidate||"")&&base!==candidate,"LIVE_CERT_SHA");
 demand(git("merge-base",c.base,base)===c.base&&git("merge-base",c.candidate,candidate)===c.candidate&&git("merge-base",base,candidate)===base,"LIVE_CERT_ANCESTRY");
 const paths=git("diff","--name-only","--no-renames",c.base,base).split("\n").filter(Boolean);
 demand(paths.every(p=>certificationPaths.has(p)),"LIVE_CERT_BASE_DRIFT");
 const raw=(a,b)=>git("diff","--raw","--no-abbrev","--no-renames",a,b);
 demand(raw(base,candidate)===raw(c.base,c.candidate),"LIVE_CERT_DELTA_DRIFT");
 return true;
}
