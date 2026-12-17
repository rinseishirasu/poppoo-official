// SOCIAL LINK admission only. No network writes, credential loading or APPLY entrypoint.
export const socialPlanCertificate=Object.freeze({base:"209ca6d16458a47bce99a10cdfcfab0ea48e33ef",candidate:"ca00c8348e32467dd1f54f144067465f764c5131",runId:50092994495,number:3,workflowId:458113987,safetyJobId:154443939365,planJobId:154444113483,ciRunId:50090424861,ci:1029,baseline:113,target:116});
const demand=(v,c)=>{if(!v)throw Error(c)};
export function assertSocialApplyFrozen(){throw Error("SOCIAL_APPLY_NOT_CERTIFIED");}
export async function verifySocialPlanCertificate(read,base,candidate){
 const c=socialPlanCertificate;
 demand(base===c.base&&candidate===c.candidate,"SOCIAL_PLAN_CERT_REF");
 const r=await read("/actions/runs/"+c.runId);
 demand(r?.id===c.runId&&r.workflow_id===c.workflowId&&r.run_number===c.number&&r.head_sha===c.base&&r.head_branch==="main"&&r.path===".github/workflows/production-social-plan.yml"&&r.event==="workflow_dispatch"&&r.run_attempt===1&&r.actor?.login==="rinseishirasu"&&r.triggering_actor?.login==="rinseishirasu"&&r.status==="completed"&&r.conclusion==="success","SOCIAL_PLAN_CERT_RUN");
 const jobs=(await read("/actions/runs/"+c.runId+"/jobs"))?.jobs;
 const job=(id,name,step)=>jobs?.some(j=>j.id===id&&j.name===name&&j.status==="completed"&&j.conclusion==="success"&&j.steps?.some(s=>s.name===step&&s.status==="completed"&&s.conclusion==="success"));
 demand(job(c.safetyJobId,"safety","Run node --experimental-sqlite --test portal-worker/tests/social_production_plan.mjs portal-worker/tests/live_production_plan.mjs portal-worker/tests/db_release_plan.mjs portal-worker/tests/release_automation.mjs")&&job(c.planJobId,"plan","SOCIAL LINK production read-only PLAN"),"SOCIAL_PLAN_CERT_JOBS");
 const ci=await read("/actions/runs/"+c.ciRunId);
 demand(ci?.id===c.ciRunId&&ci.run_number===c.ci&&ci.head_sha===candidate&&ci.head_branch==="development/social-link-update-integrated"&&ci.event==="push"&&ci.status==="completed"&&ci.conclusion==="success","SOCIAL_PLAN_CERT_CI");
 return Object.freeze({planVerified:true,baseline:c.baseline,target:c.target,applyAuthorized:false});
}
