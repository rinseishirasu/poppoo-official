// Trusted-main LIVE admission. This is a read-only preparation entrypoint;
// production transport remains frozen until independently certified.
import {assertInvocation,assertGreen} from "./live-production-plan.mjs";
import {livePlanCertificate as planCertificate,verifyLivePlanCertificate,assertLiveApplyFrozen} from "./live-apply-certificate.mjs";
import {planFromGit} from "./db-release-plan.mjs";
import {git,request} from "./release-renewal.mjs";
import {pathToFileURL} from "node:url";
const demand=(v,c)=>{if(!v)throw Error(c)};
export const liveIntegrationCertificate=Object.freeze({head:"364c77bb077e02b2dcf97354a7ec25402f1775b8",runId:49084145230,number:921});
const testedControls=Object.freeze([".github/workflows/integrated-check.yml","scripts/db-release-adapter.mjs","scripts/live-worker-transition.mjs","scripts/live-apply-preflight.mjs","portal-worker/tests/live_worker_transition.mjs"]);
const admissionControls=Object.freeze(["scripts/live-apply-certificate.mjs","scripts/live-production-apply.mjs",".github/workflows/production-live-apply.yml","portal-worker/tests/live_production_apply.mjs"]);
const controls=[...testedControls,...admissionControls];
const branch="development/streaming-experience-update";
export function assertLiveAdmissionScope(base,candidate,readGit=git){
 const sha=/^[a-f0-9]{40}$/;
 demand(sha.test(base||"")&&sha.test(candidate||"")&&base!==candidate,"LIVE_ADMISSION_SHA");
 for(const [ancestor,descendant] of [[planCertificate.base,base],[liveIntegrationCertificate.head,candidate],[base,candidate]])demand(readGit("merge-base",ancestor,descendant)===ancestor,"LIVE_ADMISSION_ANCESTRY");
 const changed=(a,b)=>readGit("diff","--name-only","--no-renames",a,b).split("\n").filter(Boolean);
 demand(changed(planCertificate.base,base).every(p=>controls.includes(p)),"LIVE_ADMISSION_BASE_DRIFT");
 demand(changed(liveIntegrationCertificate.head,candidate).every(p=>admissionControls.includes(p)),"LIVE_ADMISSION_TESTED_DRIFT");
 const raw=(a,b)=>readGit("diff","--raw","--no-abbrev","--no-renames",a,b,"--",".",...controls.map(p=>":(exclude)"+p));
 demand(raw(base,candidate)===raw(planCertificate.base,planCertificate.candidate),"LIVE_ADMISSION_APP_DRIFT");
 const tree=(ref,p)=>readGit("ls-tree",ref,"--",p);
 for(const p of testedControls)demand(tree(base,p)===tree(liveIntegrationCertificate.head,p)&&tree(candidate,p)===tree(base,p)&&tree(base,p).startsWith("100644 blob "),"LIVE_ADMISSION_TESTED_CONTROL_DRIFT");
 for(const p of admissionControls)demand(tree(base,p)===tree(candidate,p),"LIVE_ADMISSION_CONTROL_DRIFT");
 return true;
}
export async function verifyLiveIntegrationCertificate(read){
 const c=liveIntegrationCertificate,r=await read("/actions/runs/"+c.runId);
 demand(r?.id===c.runId&&r.run_number===c.number&&r.head_sha===c.head&&r.run_attempt===1&&r.path===".github/workflows/integrated-check.yml","LIVE_ADMISSION_CI_CERT");
 const jobs=(await read("/actions/runs/"+c.runId+"/jobs")).jobs;
 assertGreen(r,jobs,c.head);
 demand(jobs.some(j=>j.name==="test"&&["LIVE APPLY credential-free transition safety tests","Run node --experimental-sqlite --test portal-worker/tests/db_release_adapter.mjs"].every(n=>j.steps?.some(s=>s.name===n&&s.conclusion==="success"))),"LIVE_ADMISSION_REGRESSION");
 return true;
}
export async function prepareLiveAdmission({base,candidate,read,readGit=git,makePlan=planFromGit}){
 assertLiveAdmissionScope(base,candidate,readGit);
 await verifyLivePlanCertificate(read);
 await verifyLiveIntegrationCertificate(read);
 const refs=async()=>demand((await read("/git/ref/heads/main")).object?.sha===base&&(await read("/git/ref/heads/"+branch)).object?.sha===candidate,"LIVE_ADMISSION_REF_DRIFT");
 await refs();
 const runs=await read("/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push");
 const ci=runs.workflow_runs?.find(r=>r.head_sha===candidate&&r.head_branch===branch&&r.status==="completed"&&r.conclusion==="success");
 demand(Number.isSafeInteger(ci?.id)&&ci.id>0,"LIVE_ADMISSION_FINAL_CI");
 const jobs=(await read("/actions/runs/"+ci.id+"/jobs")).jobs;
 assertGreen(ci,jobs,candidate);
 demand(jobs.some(j=>j.name==="test"&&j.steps?.some(s=>s.name==="LIVE APPLY credential-free transition safety tests"&&s.conclusion==="success")),"LIVE_ADMISSION_FINAL_TEST");
 const plan=makePlan(base,candidate);
 demand(plan.baselineVersion===104&&plan.targetVersion===111&&plan.steps.length===7&&plan.liveWrites===0,"LIVE_ADMISSION_SCHEMA");
 await refs();
 return {base,candidate,ci:ci.run_number,baseline:104,target:111,liveWrites:0,applyAuthorized:false};
}
async function run(){
 const e=process.env,[candidate,mode,...extra]=process.argv.slice(2),base=e.GITHUB_SHA;
 assertInvocation(e,candidate);
 demand(mode==="admission"&&!extra.length,"LIVE_ADMISSION_ONLY");
 demand(git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no")&&e.GITHUB_TOKEN,"LIVE_ADMISSION_CHECKOUT");
 const read=p=>request("https://api.github.com",e.GITHUB_TOKEN,"/repos/rinseishirasu/poppoo-official"+p,{label:"LIVE_ADMISSION_READ"});
 console.log("LIVE_ADMISSION_OK",JSON.stringify(await prepareLiveAdmission({base,candidate,read})));
}
export function applyProduction(){assertLiveApplyFrozen();}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("LIVE_ADMISSION_STOP",/^LIVE_[A-Z_]+$|^DB_[A-Z_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
