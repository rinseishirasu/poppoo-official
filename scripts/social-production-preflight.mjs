// Trusted-main read-only preflight. APPLY remains explicitly frozen.
import {pathToFileURL} from "node:url";
import {git,health,request} from "./release-renewal.mjs";
import {planFromGit} from "./db-release-plan.mjs";
import {validateBookmark} from "./db-release-inspect.mjs";
import {makeLiveDetachedMaintenanceTrial} from "./db-release-adapter.mjs";
import {createRetainedEightControl} from "./db-release-control.mjs";
import {verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {liveConnection} from "./live-production-apply.mjs";
import {createCloudflareRequestGuard} from "./db-release-runner.mjs";
import {createSocialReadTransports} from "./social-read-transports.mjs";
import {createSocialStateChecks} from "./social-state-checks.mjs";
import {loadSocialModules} from "./social-worker-transition.mjs";
import {assertReviewedDelta,assertGreen} from "./social-production-plan.mjs";
import {socialPlanCertificate as c,verifySocialPlanCertificate} from "./social-apply-admission.mjs";
const demand=(v,k)=>{if(!v)throw Error(k)};
const files=Object.freeze([".github/workflows/production-social-apply.yml",".github/workflows/social-apply-admission-check.yml",...["apply-admission","maintenance","migration","publication","release-coordinator","worker-transition","write-boundary","read-transports","state-checks","write-transports","analytics-publication","production-preflight","production-execution"].map(n=>"scripts/social-"+n+".mjs"),...["apply_admission","maintenance","migration","publication","release_coordinator","worker_transition","write_boundary","read_transports","state_checks","write_transports","analytics_publication","production_preflight","production_execution"].map(n=>"portal-worker/tests/social_"+n+".mjs")]);
export function assertSocialPreflightInvocation(e,candidate,readGit=git){
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY==="rinseishirasu/poppoo-official"&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1"&&e.GITHUB_WORKFLOW_REF==="rinseishirasu/poppoo-official/.github/workflows/production-social-apply.yml@refs/heads/main"&&/^[a-f0-9]{40}$/.test(candidate||""),"SOCIAL_PREFLIGHT_INVOCATION");
 const head=e.GITHUB_SHA;demand(/^[a-f0-9]{40}$/.test(head||"")&&readGit("rev-parse","HEAD")===head&&!readGit("status","--porcelain","--untracked-files=no")&&readGit("merge-base",c.base,head)===c.base,"SOCIAL_PREFLIGHT_CHECKOUT");
 const changed=readGit("diff","--name-only","--no-renames",c.base,head).split("\n").filter(Boolean);
 demand(changed.every(p=>files.includes(p)),"SOCIAL_PREFLIGHT_MAIN_DRIFT");
 demand(readGit("merge-base",head,candidate)===head&&readGit("merge-base",c.candidate,candidate)===c.candidate,"SOCIAL_PREFLIGHT_CANDIDATE_ANCESTRY");
 return Object.freeze({base:head,candidate});
}
// Construct the exact detached request offline to detect unsupported bindings,
 // mail sender drift and incompatible module metadata before consuming a lock.
export function assertSocialDetachedPreflight(snapshot,reviewedModules){
 const blocked=()=>{throw Error("SOCIAL_PREFLIGHT_WRITE_FORBIDDEN")};
 const io=Object.fromEntries(["readLive","readVersion","createVersion","deployVersion","readHealth","matchesHealth"].map(k=>[k,blocked]));
 const trial=makeLiveDetachedMaintenanceTrial({version:snapshot.version,activeVersion:snapshot.version,stored:snapshot.settings.bindings,legacyDetail:snapshot.legacy,betaDetail:snapshot.detail,reviewedModules,io});
 demand(typeof trial==="function","SOCIAL_PREFLIGHT_DETACHED");return true;
}
export async function prepareSocialPreflight({e,candidate,readGit=git,requestJson=createCloudflareRequestGuard().requestJson,readHealth=health,makePlan=planFromGit,loadModules=loadSocialModules,makeState=createSocialStateChecks}){
 const release=assertSocialPreflightInvocation(e,candidate,readGit);
 const connection=liveConnection(e),read=createSocialReadTransports({...connection,requestJson}),head=e.GITHUB_SHA;
 const refs=async()=>{const r=await read.githubRefs();demand(r.main===head&&r.candidate===candidate,"SOCIAL_PREFLIGHT_REFS")};
 await refs();await verifySocialPlanCertificate(read.certificateRead,c.base,c.candidate);
 assertGreen(await read.certificateRead("/actions/runs/"+c.ciRunId),(await read.certificateRead("/actions/runs/"+c.ciRunId+"/jobs")).jobs,c.candidate);
 assertReviewedDelta(c.base,c.candidate,readGit);assertReviewedDelta(release.base,release.candidate,readGit);
 const gh=(p)=>requestJson("https://api.github.com",connection.githubToken,"/repos/rinseishirasu/poppoo-official"+p,{method:"GET",label:"SOCIAL_PREFLIGHT_CI"});
 const runs=(await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push")).workflow_runs;
 const latest=runs?.filter(r=>r.head_sha===candidate&&r.head_branch==="development/social-link-update-integrated"&&r.event==="push").sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];demand(Number.isSafeInteger(latest?.id)&&latest.id>0,"SOCIAL_PREFLIGHT_CANDIDATE_CI");assertGreen(latest,(await gh("/actions/runs/"+latest.id+"/jobs")).jobs,candidate);
 const plan=makePlan(release.base,release.candidate);
 demand(plan.baselineVersion===113&&plan.targetVersion===116&&plan.steps.length===3&&plan.liveWrites===0,"SOCIAL_PREFLIGHT_PLAN");
 const {database,controlDatabase,recoveryToken}=connection;
 const control=createRetainedEightControl({control:controlDatabase,database,mode:"plan",runId:e.GITHUB_RUN_ID,cf:read.control});
 const before=await control.status();demand(before.owner===null&&before.retained===8,"SOCIAL_PREFLIGHT_CONTROL");
 const modules=loadModules(undefined,undefined,release);
 const state=await makeState({read,database,controlDatabase,plan,readHealth,oldModules:modules.old,newModules:modules.next,readControl:control.status,release,runId:e.GITHUB_RUN_ID,probeGate:async()=>{throw Error("SOCIAL_PREFLIGHT_GATE_PROBE_FORBIDDEN")}});
 assertSocialDetachedPreflight(await read.workerSnapshot(),modules.old);
 const bookmark=validateBookmark(await read.db("/d1/database/"+database+"/time_travel/bookmark",{label:"SOCIAL_PREFLIGHT_BOOKMARK"}));
 await verifyRecoveryAccess({key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),gh:(p,o)=>{demand(p==="/repos/rinseishirasu/poppoo-release-recovery"&&o.method==="GET"&&o.body===undefined,"SOCIAL_PREFLIGHT_RECOVERY_SCOPE");return requestJson("https://api.github.com",recoveryToken,p,o)}});
 await state.assertState({phase:"normal",schema:plan.baselineSchemaSha256,version:113,ledger:"absent"});await state.assertIdle();
 const after=await control.status();demand(after.owner===null&&after.epoch===before.epoch&&after.retained===8,"SOCIAL_PREFLIGHT_CONTROL_DRIFT");await refs();
 return Object.freeze({base:release.base,head,candidate:release.candidate,planRun:c.runId,ciRun:latest.id,baseline:113,target:116,retained:8,bookmarkAvailable:!!bookmark,detachedCompatible:true,liveWrites:0,applyAuthorized:false});
}
// The production APPLY mode is unavailable without independently successful
// preflight evidence from the exact checked-out main and candidate.
export function assertSocialApplyInvocation(e,candidate,readGit=git){
 const release=assertSocialPreflightInvocation(e,candidate,readGit);
 demand(e.DB_RELEASE_ENABLED==="true"&&e.SOCIAL_APPLY_CONFIRMATION==="APPLY SOCIAL LINK 0116"&&/^[1-9][0-9]{0,15}$/.test(e.SOCIAL_PREFLIGHT_RUN_ID||"")&&e.SOCIAL_PREFLIGHT_RUN_ID!==e.GITHUB_RUN_ID,"SOCIAL_APPLY_EXPLICIT_AUTHORIZATION");
 return release;
}
export async function verifySocialExecutionCertificate({read,release,runId}){
 demand(typeof read==="function"&&/^[1-9][0-9]{0,15}$/.test(runId||"")&&Number.isSafeInteger(Number(runId)),"SOCIAL_APPLY_PREFLIGHT_ID");
 const r=await read("/actions/runs/"+runId);
 demand(r?.id===Number(runId)&&r.head_sha===release.base&&r.head_branch==="main"&&r.path===".github/workflows/production-social-apply.yml"&&r.name==="POPPOO SOCIAL LINK production release"&&r.event==="workflow_dispatch"&&r.run_attempt===1&&r.actor?.login==="rinseishirasu"&&r.triggering_actor?.login==="rinseishirasu"&&r.status==="completed"&&r.conclusion==="success","SOCIAL_APPLY_PREFLIGHT_RUN");
 const jobs=(await read("/actions/runs/"+runId+"/jobs"))?.jobs;
 const j=jobs?.find(j=>j.name==="preflight-"+release.candidate&&j.status==="completed"&&j.conclusion==="success");
 demand(["SOCIAL LINK safety tests","SOCIAL LINK production read-only preflight"].every(n=>j?.steps?.some(s=>s.name===n&&s.status==="completed"&&s.conclusion==="success")),"SOCIAL_APPLY_PREFLIGHT_JOB");
 return Object.freeze({verified:true,base:release.base,candidate:release.candidate,runId:Number(runId)});
}
async function run(){
 const [candidate,mode,...extra]=process.argv.slice(2),e=process.env;
 demand(!extra.length&&["preflight","apply"].includes(mode),"SOCIAL_PREFLIGHT_MODE");
 if(mode==="preflight"){console.log("SOCIAL_PREFLIGHT_OK",JSON.stringify(await prepareSocialPreflight({e,candidate})));return}
 const release=assertSocialApplyInvocation(e,candidate),runId=e.SOCIAL_PREFLIGHT_RUN_ID;
 demand(typeof e.GITHUB_TOKEN==="string"&&e.GITHUB_TOKEN.length>0,"SOCIAL_APPLY_CERT_READ_TOKEN");
 const read=p=>{demand(["/actions/runs/"+runId,"/actions/runs/"+runId+"/jobs"].includes(p),"SOCIAL_APPLY_CERT_READ_SCOPE");return request("https://api.github.com",e.GITHUB_TOKEN,"/repos/rinseishirasu/poppoo-official"+p,{method:"GET",label:"SOCIAL_APPLY_PREFLIGHT_CERT"})};
 await verifySocialExecutionCertificate({read,release,runId});
 const {prepareSocialExecution}=await import("./social-production-execution.mjs");
 const coordinator=await prepareSocialExecution({e,candidate});
 const result=await coordinator.run();
 demand(result?.status==="published"&&result.target===116&&result.retained===8,"SOCIAL_APPLY_RESULT");
 console.log("SOCIAL_PRODUCTION_APPLY_OK",JSON.stringify({...result,productionAuthorized:true}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("SOCIAL_PREFLIGHT_STOP",/^[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1});
