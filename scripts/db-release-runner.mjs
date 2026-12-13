// Trusted main only. Generic apply remains disabled; the frozen domain profile has a bounded first-attempt gate.
import {openSync,closeSync,appendFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {request,git,health,source} from "./release-renewal.mjs";
import {prepareDbRelease,executeIntegratedRelease} from "./db-release-controller.mjs";
import {baselineFromGit,inspectDatabase,assertDbRead} from "./db-release-inspect.mjs";
import {restartControl} from "./db-release-restart.mjs";
import {createControlClient,createRetainedEightControl} from "./db-release-control.mjs";
import {createDbAdapter,makeTransports,reapplyGithubRead,mailGeneralFailedAttempt,reapplyWorkerVersionRead,detachedProbeWorkerRead,detachedProbeGithubRead,verifyDetachedReadOnly,secondMailFailedAttempt,makeThirdAttemptTransports,incidentWorkerRead,releaseInventoryRead,incidentGithubRead,inspectThirdAttemptReadOnly,thirdMailFailedAttempt} from "./db-release-adapter.mjs";
import {verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {assertFifthProfile,assertFifthApplyFrozen,inspectFifthReadOnly,failedFourthAttempt,inspectFifthIntegratedCertification,fifthPlanEvidence,fifthIntegratedPlanEvidence} from "./db-release-fifth.mjs";
const REPO="rinseishirasu/poppoo-official",WP="/workers/scripts/poppoo-member-portal",HEALTH_ORIGIN="https://poppoo-member-portal.rinsei-shirasu.workers.dev";
const SHA=/^[a-f0-9]{40}$/,CFID=/^[a-f0-9]{32}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const demand=(v,c)=>{if(!v)throw Error(c)};
const APPLY_CERTIFIED=false;
// Run #19 consumed r3. Freeze every 0104 write path, irrespective of prior certification.
const THIRD_ATTEMPT_SUSPENDED=true;
// Separate one-shot fourth attempt. Never re-enable the consumed third route.
const FOURTH_ATTEMPT_CERTIFIED=false; // Run 25 consumed r4 and stopped in maintenance; incident recovery only.
// Only the exact application delta that passed PLAN #18 can be applied.
// Controller-only certification is a descendant of the reviewed main;
// the candidate must merge that certification without altering any application blob.
export const thirdAttemptCertificate=Object.freeze({
 base:"bb3ed36ef8cf41315aee911f9961f18c1ea91d68",
 candidate:"66ca7819e4eea5315205a24197513d28a526277c",
 runId:48973907642,runNumber:18,jobId:150630791882,ci:731
});
const thirdCertificationPaths=[".github/workflows/production-db-release.yml","portal-worker/tests/db_release_runner.mjs","scripts/db-release-runner.mjs"];
export function assertThirdAttemptGitScope(base,candidate,readGit=git){
 const c=thirdAttemptCertificate;
 demand(SHA.test(base||"")&&SHA.test(candidate||"")&&base!==c.base&&candidate!==c.candidate,"DB_0104_APPLY_SUSPENDED_AFTER_RUN15");
 // Missing or unreadable Git objects must fail closed with a stable error.
 const read=(...args)=>{
  try{const result=readGit(...args);demand(typeof result==="string","DB_THIRD_CERT_GIT_READ");return result;}
  catch{throw Error("DB_THIRD_CERT_GIT_READ");}
 };
 demand(read("merge-base",c.base,base)===c.base&&read("merge-base",c.candidate,candidate)===c.candidate&&read("merge-base",base,candidate)===base,"DB_THIRD_CERT_ANCESTRY");
 const paths=read("diff","--name-only","--no-renames",c.base,base).split("\n").filter(Boolean).sort();
 demand(JSON.stringify(paths)===JSON.stringify(thirdCertificationPaths),"DB_THIRD_CERT_SCOPE");
 const raw=(x,y)=>read("diff","--raw","--no-abbrev","--no-renames",x,y);
 demand(raw(base,candidate)===raw(c.base,c.candidate),"DB_THIRD_CERT_DELTA");
 return true;
}
export const fourthAttemptCertificate=Object.freeze({base:"ce6ff80ef55bbb1d353474aa43261c26d4a39556",candidate:"580236b92b29945e7c342bf4a474053f1a9ec6e1",runId:48980147966,runNumber:21,jobId:150650844690,ci:743});
const fourthCertificationPaths=[".github/workflows/production-db-release.yml","portal-worker/tests/db_release_adapter.mjs","portal-worker/tests/db_release_runner.mjs","scripts/db-release-adapter.mjs","scripts/db-release-runner.mjs"];
export function assertFourthAttemptGitScope(base,candidate,readGit=git){
 const c=fourthAttemptCertificate;
 demand(SHA.test(base||"")&&SHA.test(candidate||"")&&base!==c.base&&candidate!==c.candidate,"DB_FOURTH_CERT_SCOPE");
 const read=(...args)=>{try{const x=readGit(...args);demand(typeof x==="string","DB_FOURTH_CERT_GIT_READ");return x;}catch{throw Error("DB_FOURTH_CERT_GIT_READ");}};
 demand(read("merge-base",c.base,base)===c.base&&read("merge-base",c.candidate,candidate)===c.candidate&&read("merge-base",base,candidate)===base,"DB_FOURTH_CERT_ANCESTRY");
 const paths=read("diff","--name-only","--no-renames",c.base,base).split("\n").filter(Boolean).sort();
 demand(JSON.stringify(paths)===JSON.stringify(fourthCertificationPaths),"DB_FOURTH_CERT_SCOPE");
 const raw=(x,y)=>read("diff","--raw","--no-abbrev","--no-renames",x,y);
 demand(raw(base,candidate)===raw(c.base,c.candidate),"DB_FOURTH_CERT_DELTA");return true;
}
// PLAN #24 authenticated all three encrypted snapshots with zero live writes.
// The operator approved DR10 certification; each apply still requires explicit fourth-only dispatch.
export const fourthAuditCertificate=Object.freeze({base:"ae4efbe17a84e8a13777f48cc9d32aed1b2c81a6",candidate:"513e19b3669a989a10505b7c1f4a659a5a1fefa3",runId:48990377176,runNumber:24,jobId:150683291082,ci:755});
const fourthAuditPaths=[".github/workflows/production-db-release.yml","portal-worker/tests/db_release_runner.mjs","scripts/db-release-runner.mjs"];
export function assertFourthAuditGitScope(base,candidate,readGit=git){
 const c=fourthAuditCertificate;
 demand(SHA.test(base||"")&&SHA.test(candidate||"")&&base!==c.base&&candidate!==c.candidate,"DB_FOURTH_AUDIT_SCOPE");
 const read=(...args)=>{try{const x=readGit(...args);demand(typeof x==="string","DB_FOURTH_AUDIT_GIT_READ");return x;}catch{throw Error("DB_FOURTH_AUDIT_GIT_READ");}};
 demand(read("merge-base",c.base,base)===c.base&&read("merge-base",c.candidate,candidate)===c.candidate&&read("merge-base",base,candidate)===base,"DB_FOURTH_AUDIT_ANCESTRY");
 const paths=read("diff","--name-only","--no-renames",c.base,base).split("\n").filter(Boolean).sort();
 demand(JSON.stringify(paths)===JSON.stringify(fourthAuditPaths),"DB_FOURTH_AUDIT_SCOPE");
 const raw=(x,y)=>read("diff","--raw","--no-abbrev","--no-renames",x,y);
 demand(raw(base,candidate)===raw(c.base,c.candidate),"DB_FOURTH_AUDIT_DELTA");
 return assertFourthAttemptGitScope(base,candidate,readGit);
}
export async function verifyFourthAuditEvidence(gh){return verifyPinnedPlanEvidence(gh,fourthAuditCertificate);}
const fourthLockRead="/git/ref/tags/poppoo-db-release-attempt/0104-hf22-r4";
export async function assertFourthLockUnused(gh){
 try{await gh(fourthLockRead,{label:"DB_FOURTH_UNUSED_LOCK"});}
 catch(e){if(e?.message==="DB_FOURTH_UNUSED_LOCK_HTTP_404")return true;throw e;}
 throw Error("DB_FOURTH_LOCK_ALREADY_CONSUMED");
}
export async function verifyThirdPlanEvidence(gh){return verifyPinnedPlanEvidence(gh,thirdAttemptCertificate);}
export async function verifyFourthPlanEvidence(gh){return verifyPinnedPlanEvidence(gh,fourthAttemptCertificate);}
async function verifyPinnedPlanEvidence(gh,c){
 const run=await gh("/actions/runs/"+c.runId,{label:"DB_THIRD_PLAN_RUN"});
 demand(run?.id===c.runId&&run.run_number===c.runNumber&&run.workflow_id===448232137&&run.head_sha===c.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success","DB_THIRD_CERT_PLAN_RUN");
 const jobs=(await gh("/actions/runs/"+c.runId+"/jobs",{label:"DB_THIRD_PLAN_JOB"}))?.jobs;
 const j=Array.isArray(jobs)&&jobs.find(j=>j.id===c.jobId&&j.name==="release"&&j.status==="completed"&&j.conclusion==="success");
 const step=(name,conclusion)=>j?.steps?.some(s=>s.name===name&&s.status==="completed"&&s.conclusion===conclusion);
 demand(step("Trusted release tests without credentials","success")&&step("Read-only plan","success")&&step("Apply frozen candidate (explicitly enabled only)","skipped"),"DB_THIRD_CERT_PLAN_JOB");
 return true;
}
// DR16-B03: exclusive fifth admission, separate from historical apply paths.
// The compiled freeze remains independent until the final enablement commit.
export function assertFifthAdmission(e,{candidate,mode,paused}){
 assertFifthProfile(e,{candidate,mode,paused});
 demand(e.DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE===undefined||e.DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE==="false","DB_FIFTH_ADMISSION_CONFLICT");
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&/^[1-9][0-9]{0,19}$/.test(e.GITHUB_RUN_ID||""),"DB_FIFTH_ADMISSION_TRUST");
 return true;
}
export function validateDbInvocation(e,{candidate,mode,paused,thirdCertified=false,fourthCertified=false}){
 if(e.DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE!==undefined&&e.DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE!=="false"){
  demand(e.DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE==="true"&&mode==="plan"&&paused==="false"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true","DB_FIFTH_PROBE_PROFILE");
  for(const k of ["DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY","DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])demand(e[k]===undefined||e[k]==="false","DB_FIFTH_PROBE_CONFLICT");
 }
 // DR14-F: explicitly reject fifth requests at the runner boundary until certified.
 // Never fall through to an earlier attempt or another apply profile.
 if(e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY!==undefined&&e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY!=="false"){
  assertFifthProfile(e,{candidate,mode,paused});
  assertFifthApplyFrozen();
  assertFifthAdmission(e,{candidate,mode,paused});
  return; // Exclusive fifth route; never fall through to r1-r4.
 }
 demand(e.DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY!=="true"||(mode==="apply"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE!=="true"&&e.DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE!=="true"&&e.DB_RELEASE_DOMAIN_MAIL_PLAN!=="true"&&e.DB_RELEASE_DOMAIN_MAIL_APPLY!=="true"),"DB_FOURTH_APPLY_PROFILE_ONLY");
 demand(e.DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE!=="true"||(mode==="plan"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE==="true"&&paused==="false"),"DB_FOURTH_RECOVERY_PROBE_READ_ONLY");
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","DB_RELEASE_TRUSTED_MAIN_ONLY");
 demand(SHA.test(e.GITHUB_SHA||"")&&SHA.test(candidate||"")&&candidate!==e.GITHUB_SHA&&["plan","apply"].includes(mode),"DB_RELEASE_USAGE");
 demand(e.DB_RELEASE_DOMAIN_MAIL_PLAN!=="true"||mode==="plan","DB_DOMAIN_PLAN_READ_ONLY");
 demand(e.DB_RELEASE_DOMAIN_MAIL_APPLY!=="true"||mode==="apply","DB_DOMAIN_APPLY_PROFILE_ONLY");
 demand(e.DB_RELEASE_MAIL_GENERAL_0104!=="true"||(e.DB_RELEASE_DOMAIN_MAIL_PLAN!=="true"&&e.DB_RELEASE_DOMAIN_MAIL_APPLY!=="true"),"DB_DOMAIN_PROFILE_CONFLICT");
 demand(e.DB_RELEASE_MAIL_GENERAL_REAPPLY!=="true"||e.DB_RELEASE_MAIL_GENERAL_0104==="true","DB_REAPPLY_PROFILE_REQUIRED");
 demand(e.DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE!=="true"||(mode==="plan"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"),"DB_DETACHED_PROBE_READ_ONLY");
 if(mode==="apply"){
  demand(e.DB_RELEASE_ENABLED==="true"&&paused==="true","DB_RELEASE_DISABLED_OR_WRITERS_ACTIVE");
  // This exception only reaches the frozen-delta validator, not a generic
  // certification. All live inspections, locks and recovery gates still run.
  demand(APPLY_CERTIFIED||e.DB_RELEASE_DOMAIN_MAIL_APPLY==="true"||e.DB_RELEASE_MAIL_GENERAL_0104==="true","DB_RELEASE_APPLY_NOT_CERTIFIED");
  demand(e.DB_RELEASE_MAIL_GENERAL_0104!=="true"||(THIRD_ATTEMPT_SUSPENDED&&FOURTH_ATTEMPT_CERTIFIED&&fourthCertified===true&&e.DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE!=="true"&&e.DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE!=="true"),"DB_0104_APPLY_SUSPENDED_AFTER_RUN19");
 }
}
// First source/DB deployment must not activate domains or new mail services.
export function assertDomainMailDormant(e,settings){
 demand(!e.POPPOO_PUBLIC_DOMAIN&&!e.POPPOO_PORTAL_DOMAIN,"DB_DOMAIN_CUTOVER_NOT_DORMANT");
 demand(Array.isArray(settings?.bindings),"DB_DOMAIN_BINDINGS_UNAVAILABLE");
 for(const b of settings.bindings){
  if(/^POPPOO_MAIL_[A-Z_]+_ENABLED$/.test(b.name))demand(b.type==="plain_text"&&b.text==="false","DB_DOMAIN_MAIL_FLAGS_NOT_DORMANT");
 }
}
// The active pilot and its existing management/lifecycle bindings must be
// preserved; do not activate any new service through the source/DDL release.
export function assertMailGeneralDormant(settings){
 demand(Array.isArray(settings?.bindings),"DB_MAIL_GENERAL_BINDINGS_UNAVAILABLE");
 const bindings=settings.bindings,activeAllowed=new Set(["POPPOO_MAIL_RESERVATION_ENABLED","POPPOO_MAIL_ROUTING_ENABLED","POPPOO_MAIL_MANAGEMENT_ENABLED","POPPOO_MAIL_SEND_ENABLED","POPPOO_MAIL_LIFECYCLE_ENABLED","POPPOO_MAIL_PILOT_ENABLED","POPPOO_MAIL_PILOT_ACTIVATION_ENABLED","POPPOO_MAIL_RECOVERY_ENABLED","POPPOO_MAIL_MIGRATION_ENABLED"]);
 const required=["POPPOO_MAIL_RESERVATION_ENABLED","POPPOO_MAIL_ROUTING_ENABLED","POPPOO_MAIL_SEND_ENABLED","POPPOO_MAIL_LIFECYCLE_ENABLED","POPPOO_MAIL_PILOT_ENABLED","POPPOO_MAIL_PILOT_ACTIVATION_ENABLED"];
 const flags=bindings.filter(b=>/^POPPOO_MAIL_[A-Z_]+_ENABLED$/.test(b.name));
 demand(new Set(flags.map(b=>b.name)).size===flags.length,"DB_MAIL_GENERAL_FLAG_DUPLICATE");
 for(const b of flags)demand(b.type==="plain_text"&&["true","false"].includes(b.text)&&(b.text==="false"||activeAllowed.has(b.name)),"DB_MAIL_GENERAL_NEW_FLAG_ACTIVE");
 demand(required.every(name=>flags.some(b=>b.name===name&&b.text==="true")),"DB_MAIL_GENERAL_PILOT_FLAGS");
 demand(bindings.filter(b=>b.name==="POPPOO_MAIL_SENDER"&&b.type==="send_email").length===1,"DB_MAIL_GENERAL_SENDER_MISSING");
}
// Validate all final apply credentials before any network calls. Do not log values.
export function validateApplyCredentials(e){
 const tokens=[e.DB_WORKER_TOKEN,e.DB_D1_TOKEN,e.DB_CONTROL_TOKEN,e.RELEASE_GITHUB_TOKEN,e.DB_RECOVERY_TOKEN];
 demand(tokens.every(t=>typeof t==="string"&&t.length>0&&t.trim()===t)&&new Set(tokens).size===tokens.length,"DB_RELEASE_SEPARATE_CREDENTIALS_REQUIRED");
 demand(/^[a-f0-9]{64}$/i.test(e.DB_RECOVERY_KEY||"")&&/^[1-9][0-9]*$/.test(e.DB_RECOVERY_REPOSITORY_ID||"")&&Number.isSafeInteger(Number(e.DB_RECOVERY_REPOSITORY_ID)),"DB_RELEASE_RECOVERY_CREDENTIALS");
}
export async function verifyRemoteCandidate(gh,prepared){
 const {plan,branch,files}=prepared;
 const refs=async()=>demand((await gh("/git/ref/heads/main",{label:"DB_MAIN"})).object?.sha===plan.base&&(await gh("/git/ref/heads/"+branch,{label:"DB_CANDIDATE"})).object?.sha===plan.candidate,"DB_RELEASE_REFS_CHANGED");
 await refs();
 const cmp=await gh("/compare/"+plan.base+"..."+plan.candidate,{label:"DB_COMPARE"});
 demand(cmp.behind_by===0&&cmp.ahead_by>0&&cmp.merge_base_commit?.sha===plan.base&&Array.isArray(cmp.files)&&cmp.files.length===files.length,"DB_RELEASE_REMOTE_ANCESTRY");
 const expected=files.map(f=>[f.path,f.status==="A"?"added":"modified"]).sort((a,b)=>a[0].localeCompare(b[0]));
 const actual=cmp.files.map(f=>[f.filename,f.status]).sort((a,b)=>a[0].localeCompare(b[0]));
 demand(JSON.stringify(actual)===JSON.stringify(expected),"DB_RELEASE_REMOTE_SCOPE");
 const runs=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+plan.candidate+"&event=push",{label:"DB_CI_RUNS"});
 const ci=runs.workflow_runs?.find(r=>r.head_sha===plan.candidate&&r.head_branch===branch&&r.event==="push"&&r.status==="completed"&&r.conclusion==="success"&&Number.isSafeInteger(r.id)&&r.id>0);
 demand(ci,"DB_RELEASE_CI_NOT_GREEN");
 const jobs=(await gh("/actions/runs/"+ci.id+"/jobs",{label:"DB_CI_JOBS"})).jobs;
 demand(Array.isArray(jobs)&&["test","public-browser","cache-build","mobile-media",...(prepared.plan.targetVersion===103?["custom-domain","domain-mail-db-plan"]:prepared.plan.targetVersion===104?["domain-mail-db-plan"]:[])].every(n=>jobs.some(j=>j.name===n&&j.status==="completed"&&j.conclusion==="success")),"DB_RELEASE_CI_JOBS_NOT_GREEN");
 await refs();return ci.run_number;
}
// DR10C: one per-run Cloudflare management API guard shared by Worker,
// application D1 and control D1. Pace starts to <=858 per rolling 300s.
// This is local headroom, not a claim about other account traffic. A 429
// latches the guard closed; there is no automatic request or mutation retry.
export function createCloudflareRequestGuard({now=()=>performance.now(),sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),requestJson=request,send=fetch}={}){
 const gap=350;
 let queue=Promise.resolve(),last=-Infinity,stopped=false,count=0;
 const is429=e=>/(?:^|_)HTTP_429(?:$|_)/.test(e?.message||"");
 const reserve=()=>{
  const turn=queue.then(async()=>{
   demand(!stopped,"DB_CF_RATE_GUARD_STOPPED");
   let current=now();
   demand(Number.isFinite(current),"DB_CF_RATE_CLOCK");
   while(current<last+gap){await sleep(Math.ceil(last+gap-current));current=now();demand(Number.isFinite(current),"DB_CF_RATE_CLOCK");}
   demand(!stopped,"DB_CF_RATE_GUARD_STOPPED");
   last=current;count++;
  });
  queue=turn.catch(()=>{});return turn;
 };
 const guarded=async fn=>{
  await reserve();demand(!stopped,"DB_CF_RATE_GUARD_STOPPED");
  try{const result=await fn();if(result?.status===429){stopped=true;throw Error("DB_CF_RATE_HTTP_429");}return result;}
  catch(e){if(is429(e))stopped=true;throw e;}
 };
 const cfOrigin="https://api.cloudflare.com/client/v4";
 return Object.freeze({
  requestJson:(base,token,path,o)=>base===cfOrigin?guarded(()=>requestJson(base,token,path,o)):requestJson(base,token,path,o),
  send:(url,o)=>{demand(typeof url==="string"&&url.startsWith(cfOrigin+"/accounts/"),"DB_CF_RATE_SEND_SCOPE");return guarded(()=>send(url,o));},
  metrics:()=>({requests:count,stopped,minIntervalMs:gap})
 });
}
// Strict GET-only history transport. No current-attempt file, list, mutation,
// arbitrary repo or untrusted path can be reached with the recovery credential.
export function makeFourthHistoryRecoveryRead({token,requestJson=request,fifth=false}){
 const root="/repos/rinseishirasu/poppoo-release-recovery";
 demand(typeof token==="string"&&token.length>0&&token.trim()===token,"DB_FOURTH_HISTORY_CREDENTIAL");
 const allowed=[root,...[mailGeneralFailedAttempt,secondMailFailedAttempt,thirdMailFailedAttempt,...(fifth?[failedFourthAttempt]:[])].map(p=>root+"/contents/settings/"+p.candidate+"/"+p.runId+".json?ref=main")];
 return (p,o={})=>{
  demand((o.method||"GET")==="GET"&&o.body===undefined&&allowed.includes(p),"DB_FOURTH_HISTORY_READ_ONLY");
  return requestJson("https://api.github.com",token,p,{method:"GET",label:"DB_FOURTH_HISTORY_READ"});
 };
}
export function assertFourthIncidentReport(x){
 demand(x?.optimizedMatchesLegacy===true&&x.inventoryComplete===true&&x.uniqueCorrelatedVersion===true&&x.correlatedVersionActive===false&&x.correlatedVersionReferencedByDeployment===false&&x.liveWrites===0,"DB_FOURTH_INCIDENT_NOT_CLEAR");
}
// PLAN keeps the adapter's write-capable recovery interface disabled. Only
// verifyDetachedReadOnly receives credentials through its dedicated GET reader.
export function adapterRecoveryCredentials(e,mode){
 demand(mode==="plan"||mode==="apply","DB_ADAPTER_RECOVERY_MODE");
 return mode==="apply"?{key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID)}:{};
}
export function selectPlanCredentials(e,historyProbe=false){
 const worker=historyProbe?e.DB_WORKER_TOKEN:e.CLOUDFLARE_API_TOKEN;
 const d1=historyProbe?e.DB_D1_TOKEN:worker,control=historyProbe?e.DB_CONTROL_TOKEN:worker;
 for(const [name,value] of [["WORKER",worker],["D1",d1],["CONTROL",control],["GITHUB",e.GITHUB_TOKEN]])demand(typeof value==="string"&&value.length>0&&value.trim()===value,"DB_PLAN_"+name+"_CREDENTIAL_REQUIRED");
 if(historyProbe){
  demand(typeof e.DB_RECOVERY_TOKEN==="string"&&e.DB_RECOVERY_TOKEN.length>0&&e.DB_RECOVERY_TOKEN.trim()===e.DB_RECOVERY_TOKEN&&new Set([worker,d1,control,e.GITHUB_TOKEN,e.DB_RECOVERY_TOKEN]).size===5,"DB_FOURTH_HISTORY_CREDENTIAL");
  demand(/^[a-f0-9]{64}$/i.test(e.DB_RECOVERY_KEY||"")&&/^[1-9][0-9]*$/.test(e.DB_RECOVERY_REPOSITORY_ID||"")&&Number.isSafeInteger(Number(e.DB_RECOVERY_REPOSITORY_ID)),"DB_FOURTH_HISTORY_RECOVERY_CONFIG");
 }
 return {worker,d1,control,github:e.GITHUB_TOKEN};
}
export function makePlanTransports({account,token,d1Token=token,githubToken,database,base,candidate,branch,reapply=false,detachedProbe=false,historyProbe=false,requestJson=request}){
 demand(CFID.test(account||"")&&token&&d1Token&&githubToken&&UUID.test(database||"")&&SHA.test(base||"")&&SHA.test(candidate||"")&&/^development\/db-release-\d{4}$/.test(branch||""),"DB_PLAN_CREDENTIALS_REQUIRED");
 demand(!detachedProbe||reapply,"DB_DETACHED_PROBE_SCOPE");
 demand(!historyProbe||detachedProbe,"DB_FOURTH_RECOVERY_PROBE_READ_ONLY");
 const cf=(p,o,credential=token)=>requestJson("https://api.cloudflare.com/client/v4",credential,"/accounts/"+account+p,o);
 const readOnly=o=>demand((o?.method||"GET")==="GET"&&o?.body===undefined,"DB_PLAN_WRITE_FORBIDDEN");
 return {
  worker:(p,o)=>{readOnly(o);demand(["/settings","/versions","/deployments","/schedules"].some(s=>p===WP+s)||(reapply&&reapplyWorkerVersionRead(p))||(detachedProbe&&(detachedProbeWorkerRead(p)||incidentWorkerRead(p)||releaseInventoryRead(p))),"DB_PLAN_WORKER_PATH");return cf(p,o);},
  d1:(p,o)=>{const target="/d1/database/"+database,method=o?.method||"GET";const fixed=["SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status","SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'"];if(!(method==="POST"&&p===target+"/query"&&o?.body&&Object.keys(o.body).length===1&&fixed.includes(o.body.sql)))assertDbRead({path:p,method,body:o?.body,id:database});demand(p!==WP+"/settings","DB_PLAN_D1_READ_ONLY");return cf(p,o,d1Token);},
  gh:(p,o)=>{readOnly(o);demand(["/git/ref/heads/main","/git/ref/heads/"+branch,"/compare/"+base+"..."+candidate,"/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push"].includes(p)||(reapply&&reapplyGithubRead(p))||(detachedProbe&&(detachedProbeGithubRead(p)||incidentGithubRead(p)||p==="/actions/runs/"+thirdAttemptCertificate.runId||p==="/actions/runs/"+fourthAttemptCertificate.runId||p==="/actions/runs/"+fourthAuditCertificate.runId))||(historyProbe&&p===fourthLockRead)||/^\/actions\/runs\/[1-9][0-9]*\/jobs$/.test(p),"DB_PLAN_GITHUB_PATH");return requestJson("https://api.github.com",githubToken,"/repos/"+REPO+p,o);},
  recovery:()=>{throw Error("DB_PLAN_RECOVERY_WRITE_FORBIDDEN");}
 };
}
// Single factory: no environment flag alone can authorize the third attempt.
// Even direct calls must pass the pinned Git certification scope.
// Separate fifth factory. No caller may bypass the compiled freeze.
export function selectFifthApplyTransport({prepared,account,database,ledger,e,reviewedModules,rateGuard,proof}){
 assertFifthApplyFrozen();
 assertFifthAdmission(e,{candidate:prepared.plan.candidate,mode:"apply",paused:"true"});
 demand(prepared.reapply===true&&!prepared.restart&&prepared.plan.baselineVersion===103&&prepared.plan.targetVersion===104&&e.GITHUB_SHA===prepared.plan.base,"DB_FIFTH_TRANSPORT_SCOPE");
 validateApplyCredentials(e);
 demand(rateGuard&&typeof rateGuard.send==="function"&&typeof rateGuard.requestJson==="function","DB_FIFTH_RATE_GUARD_REQUIRED");
 consumeFifthPrelock({prepared,e,proof});
 return makeThirdAttemptTransports({account,workerToken:e.DB_WORKER_TOKEN,d1Token:e.DB_D1_TOKEN,githubToken:e.RELEASE_GITHUB_TOKEN,recoveryToken:e.DB_RECOVERY_TOKEN,prepared,database,ledger,runId:e.GITHUB_RUN_ID,fifth:true,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),reviewedModules,send:rateGuard.send,requestJson:rateGuard.requestJson});
}
export function selectApplyTransport({prepared,account,database,ledger,e,reviewedModules,rateGuard,proof}){
 const args={account,workerToken:e.DB_WORKER_TOKEN,d1Token:e.DB_D1_TOKEN,githubToken:e.RELEASE_GITHUB_TOKEN,recoveryToken:e.DB_RECOVERY_TOKEN,prepared,database,ledger,runId:e.GITHUB_RUN_ID};
 // Independent transport boundary: reject any fifth request before constructing
 // a legacy transport. The future certified path needs its own preapply proof.
 if(e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY!==undefined&&e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY!=="false"){
  return selectFifthApplyTransport({prepared,account,database,ledger,e,reviewedModules,rateGuard,proof});
 }
 if(prepared.plan.targetVersion===104){
  demand(THIRD_ATTEMPT_SUSPENDED&&FOURTH_ATTEMPT_CERTIFIED&&e.DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY==="true","DB_0104_APPLY_SUSPENDED_AFTER_RUN19");
  demand(prepared.reapply===true&&!prepared.restart&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE!=="true"&&e.DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE!=="true"&&e.DB_RELEASE_DOMAIN_MAIL_APPLY!=="true"&&e.DB_RELEASE_DOMAIN_MAIL_PLAN!=="true","DB_0104_APPLY_SUSPENDED_AFTER_RUN15");
  assertFourthAuditGitScope(prepared.plan.base,prepared.plan.candidate);
  demand(e.GITHUB_SHA===prepared.plan.base,"DB_FOURTH_CERT_CHECKOUT");
  validateApplyCredentials(e);
  demand(rateGuard&&typeof rateGuard.send==="function"&&typeof rateGuard.requestJson==="function","DB_FOURTH_RATE_GUARD_REQUIRED");
  return makeThirdAttemptTransports({...args,fourth:true,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),reviewedModules,send:rateGuard.send,requestJson:rateGuard.requestJson});
 }
 return makeTransports(args);
}
function loadReviewedModules(base){
 const reviewedModules=git("ls-tree","-r","--name-only",base,"portal-worker").split("\n").filter(p=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(p)).map(p=>({name:p.split("/").pop(),content_type:"application/javascript+module",content_base64:Buffer.from(source(base,p),"utf8").toString("base64")}));
 demand(reviewedModules.length>=20&&reviewedModules.length<=100,"DB_DETACHED_BASE_MODULES");
 return reviewedModules;
}
// Probe only safe unauthenticated GETs; do not POST to an unconfirmed gate.
async function probeBlocked(){
 for(const p of ["/","/admin","/cms/events","/account"]){
  const r=await fetch(HEALTH_ORIGIN+p,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000)});
  if(r.status!==503)return false;
  try{if((await r.json()).dbReleaseGateActive!==true)return false;}catch{return false;}
 }
 return true;
}
// DR16-A04: only the pinned historical PLAN metadata may be read here.
export async function verifyFifthRunnerCertification({prepared,gh,readGit=git}){
 demand(prepared?.reapply===true&&!prepared.restart&&prepared.plan.baselineVersion===103&&prepared.plan.targetVersion===104,"DB_FIFTH_RUNNER_CERT_SCOPE");
 const allowed=new Set([...fifthPlanEvidence.runs,...fifthIntegratedPlanEvidence.runs].flatMap(p=>["/actions/runs/"+p.id,"/actions/runs/"+p.id+"/jobs"]));
 const read=(path,o)=>{
  demand(allowed.has(path)&&o?.method==="GET"&&o.body===undefined,"DB_FIFTH_RUNNER_CERT_READ_ONLY");
  return gh(path,o);
 };
 return inspectFifthIntegratedCertification({base:prepared.plan.base,candidate:prepared.plan.candidate,gh:read,readGit});
}
// Fifth preapply is a read-only audit, not a certification or write permit.
export async function verifyFifthPreapply({prepared,readTransport,gh,controlContext,history,reviewedModules,readHealth}){
 demand(prepared?.reapply===true&&!prepared.restart&&prepared.plan.baselineVersion===103&&prepared.plan.targetVersion===104,"DB_FIFTH_PREAPPLY_SCOPE");
 await verifyRemoteCandidate(readTransport.gh,prepared);
 const before=await inspectFifthReadOnly({gh,controlContext});
 const checked=await verifyDetachedReadOnly({worker:readTransport.worker,gh,readHealth,reviewedModules,history,fifth:true});
 demand(checked.modules===35&&checked.bindings===29&&checked.liveWrites===0&&checked.historicalSettingsAuthenticated===4&&checked.fourthAttemptConfirmed===true,"DB_FIFTH_PREAPPLY_HISTORY");
 const after=await inspectFifthReadOnly({gh,controlContext});
 demand(before.retained.epoch===after.retained.epoch&&before.retained.retained===8&&after.retained.retained===8,"DB_FIFTH_PREAPPLY_CONTROL_DRIFT");
 await verifyRemoteCandidate(readTransport.gh,prepared);
 return Object.freeze({historicalSettingsAuthenticated:4,retained:8,liveWrites:0,applyAuthorized:false});
}
// DR16-A06: a process-local proof binds the exact prepared object and run.
// Separate pure one-use registry for offline tests. The live instance is private.
export function createFifthPrelockRegistry(){
 const entries=new WeakMap();
 return Object.freeze({
  issue(prepared,runId){
   demand(prepared?.plan&&SHA.test(prepared.plan.base||"")&&SHA.test(prepared.plan.candidate||"")&&prepared.plan.base!==prepared.plan.candidate&&/^[1-9][0-9]{0,19}$/.test(runId||""),"DB_FIFTH_PRELOCK_CONTEXT");
   const proof=Object.freeze({base:prepared.plan.base,candidate:prepared.plan.candidate,runId});
   entries.set(proof,prepared);
   return proof;
  },
  consume({prepared,runId,proof}){
   demand(proof&&entries.get(proof)===prepared&&proof.base===prepared.plan.base&&proof.candidate===prepared.plan.candidate&&proof.runId===runId,"DB_FIFTH_PRELOCK_PROOF");
   entries.delete(proof);
  }
 });
}
const fifthPrelockProofs=createFifthPrelockRegistry();
export async function certifyFifthPrelock({prepared,e,gh,readTransport,controlContext,history,reviewedModules,readHealth}){
 assertFifthProfile(e,{candidate:prepared.plan.candidate,mode:"apply",paused:"true"});
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_SHA===prepared.plan.base&&/^[1-9][0-9]{0,19}$/.test(e.GITHUB_RUN_ID||"")&&history?.runId===e.GITHUB_RUN_ID&&controlContext?.runId===e.GITHUB_RUN_ID,"DB_FIFTH_PRELOCK_CONTEXT");
 const certification=await verifyFifthRunnerCertification({prepared,gh});
 const audit=await verifyFifthPreapply({prepared,readTransport,gh,controlContext,history,reviewedModules,readHealth});
 demand(certification.verifiedRuns===3&&certification.applyAuthorized===false&&certification.liveWrites===0&&audit.historicalSettingsAuthenticated===4&&audit.retained===8&&audit.liveWrites===0&&audit.applyAuthorized===false,"DB_FIFTH_PRELOCK_AUDIT");
 return fifthPrelockProofs.issue(prepared,e.GITHUB_RUN_ID);
}
function consumeFifthPrelock({prepared,e,proof}){
 fifthPrelockProofs.consume({prepared,runId:e.GITHUB_RUN_ID,proof});
}
// Control DB operations use a distinct fixed-path client; no general D1 SQL.
async function run(){
 const e=process.env,[candidate,mode,paused]=process.argv.slice(2);
 demand(process.argv.length===5,"DB_RELEASE_USAGE");
 const fourthRequested=mode==="apply"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY==="true";
 const fourthCertified=fourthRequested&&FOURTH_ATTEMPT_CERTIFIED?assertFourthAuditGitScope(e.GITHUB_SHA,candidate):false;
 validateDbInvocation(e,{candidate,mode,paused,fourthCertified});
 if(mode==="apply")validateApplyCredentials(e);
 const base=e.GITHUB_SHA;
 demand(Number(process.versions.node.split(".")[0])>=22&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"DB_RELEASE_CHECKOUT");
 if(e.DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE==="true"){
  const prepared=prepareDbRelease(base,candidate,{mailGeneral0104:true});
  demand(prepared.plan.targetVersion===104&&!prepared.restart,"DB_FIFTH_PROBE_SCOPE");
  prepared.reapply=true;
  const database=e.POPPOO_D1_DATABASE_ID,control=e.POPPOO_RELEASE_CONTROL_DB_ID,account=e.CLOUDFLARE_ACCOUNT_ID;
  demand(UUID.test(database||"")&&UUID.test(control||"")&&database!==control&&CFID.test(account||""),"DB_RELEASE_TARGET_REQUIRED");
  const credentials=selectPlanCredentials(e,true);
  const guard=createCloudflareRequestGuard(),requestJson=guard.requestJson;
  const remote=makePlanTransports({account,token:credentials.worker,d1Token:credentials.d1,githubToken:credentials.github,database,base,candidate,branch:prepared.branch,reapply:true,detachedProbe:true,historyProbe:true,requestJson});
  const gh=(p,o)=>requestJson("https://api.github.com",credentials.github,"/repos/"+REPO+p,o);
  const controlContext={control,database,runId:e.GITHUB_RUN_ID,cf:(p,o)=>requestJson("https://api.cloudflare.com/client/v4",credentials.control,"/accounts/"+account+p,o)};
  const history={plan:prepared.plan,runId:e.GITHUB_RUN_ID,database,controlDatabase:control,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),recovery:makeFourthHistoryRecoveryRead({token:e.DB_RECOVERY_TOKEN,fifth:true,requestJson})};
  const baseline=baselineFromGit(base);
  const inspection=await inspectDatabase({cf:(p,o)=>p===WP+"/settings"?remote.worker(p,o):remote.d1(p,o),baseline,expectedDatabase:database,requireIdle:true,requirePrimary:true});
  demand(inspection.version===103,"DB_RELEASE_BASELINE_CHANGED");
  assertMailGeneralDormant(await remote.worker(WP+"/settings",{label:"DB_MAIL_GENERAL_SETTINGS"}));
  const certification=await verifyFifthRunnerCertification({prepared,gh});
  demand(certification.verifiedRuns===3&&certification.applyAuthorized===false&&certification.liveWrites===0,"DB_FIFTH_RUNNER_CERT_RESULT");
  console.log("DB_FIFTH_CERTIFICATION_READ_ONLY_OK");
  const result=await verifyFifthPreapply({prepared,readTransport:remote,gh,controlContext,history,reviewedModules:loadReviewedModules(base),readHealth:health});
  console.log("DB_FIFTH_READ_ONLY_OK",JSON.stringify({commit:candidate,baseline:inspection.version,...result}));
  return;
 }
 const domainMailPlanOnly=mode==="plan"&&e.DB_RELEASE_DOMAIN_MAIL_PLAN==="true";
 const domainMailApplyProfile=mode==="apply"&&e.DB_RELEASE_DOMAIN_MAIL_APPLY==="true";
 const mailGeneral0104=e.DB_RELEASE_MAIL_GENERAL_0104==="true";
 const prepared=prepareDbRelease(base,candidate,{domainMailPlanOnly,domainMailApplyProfile,mailGeneral0104}),database=e.POPPOO_D1_DATABASE_ID,controlDatabase=e.POPPOO_RELEASE_CONTROL_DB_ID,account=e.CLOUDFLARE_ACCOUNT_ID;
 demand(UUID.test(database||"")&&UUID.test(controlDatabase||"")&&database!==controlDatabase&&CFID.test(account||""),"DB_RELEASE_TARGET_REQUIRED");
 const reapply=e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true",detachedProbe=e.DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE==="true";
 const detachedApply=mode==="apply"&&mailGeneral0104,historyProbe=e.DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE==="true";
 const fifthApply=detachedApply&&e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY==="true";
 if(historyProbe)assertFourthAttemptGitScope(base,candidate);
 const planCredentials=mode==="plan"?selectPlanCredentials(e,historyProbe):null;
 const rateGuard=detachedApply?createCloudflareRequestGuard():null,requestJson=rateGuard?.requestJson??request;
 if(detachedProbe||detachedApply)demand(git("merge-base",secondMailFailedAttempt.base,base)===secondMailFailedAttempt.base,"DB_DETACHED_BASE_ANCESTRY");
 if(reapply)demand(mailGeneral0104&&git("merge-base",mailGeneralFailedAttempt.base,base)===mailGeneralFailedAttempt.base,"DB_REAPPLY_BASE_ANCESTRY");
 prepared.reapply=reapply;
 const reviewedModules=detachedProbe||detachedApply?loadReviewedModules(base):undefined;
 const readTransport=makePlanTransports({account,reapply,detachedProbe:detachedProbe||detachedApply,token:planCredentials?.worker??e.DB_WORKER_TOKEN,d1Token:planCredentials?.d1??e.DB_D1_TOKEN,githubToken:planCredentials?.github??e.RELEASE_GITHUB_TOKEN,database,base,candidate,branch:prepared.branch,requestJson,historyProbe:historyProbe||detachedApply});
 if(historyProbe||(detachedApply&&!fifthApply))await assertFourthLockUnused(readTransport.gh);
 const ci=await verifyRemoteCandidate(readTransport.gh,prepared),baseline=baselineFromGit(base);
 const inspection=await inspectDatabase({cf:(p,o)=>{if(p===WP+"/settings")return readTransport.worker(p,o);if(mode==="plan")return readTransport.d1(p,o);assertDbRead({path:p,method:o.method,body:o.body,id:database});return requestJson("https://api.cloudflare.com/client/v4",e.DB_D1_TOKEN,"/accounts/"+account+p,o);},baseline,expectedDatabase:database,requireIdle:true,requirePrimary:true});
 demand(inspection.version===prepared.plan.baselineVersion,"DB_RELEASE_BASELINE_CHANGED");
 if(detachedProbe&&THIRD_ATTEMPT_SUSPENDED){
  demand(mode==="plan"&&git("merge-base",thirdMailFailedAttempt.base,base)===thirdMailFailedAttempt.base,"DB_INCIDENT_BASE_ANCESTRY");
  const report=await inspectThirdAttemptReadOnly({worker:readTransport.worker,gh:readTransport.gh,readHealth:health});
  if(historyProbe){assertFourthIncidentReport(report);await verifyFourthPlanEvidence(readTransport.gh);}
  console.log("DB_THIRD_INCIDENT_READ_ONLY_OK",JSON.stringify({...report,baseline:inspection.version}));
 }
 if(domainMailApplyProfile)assertDomainMailDormant(e,await readTransport.worker(WP+"/settings",{label:"DB_DOMAIN_DORMANT_SETTINGS"}));
 if(mailGeneral0104)assertMailGeneralDormant(await readTransport.worker(WP+"/settings",{label:"DB_MAIL_GENERAL_SETTINGS"}));
 let fifthProof;
 if(fifthApply){
  const gh=(p,o)=>requestJson("https://api.github.com",e.RELEASE_GITHUB_TOKEN,"/repos/"+REPO+p,o);
  const controlContext={control:controlDatabase,database,runId:e.GITHUB_RUN_ID,cf:(p,o)=>requestJson("https://api.cloudflare.com/client/v4",e.DB_CONTROL_TOKEN,"/accounts/"+account+p,o)};
  const history={plan:prepared.plan,runId:e.GITHUB_RUN_ID,database,controlDatabase,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),recovery:makeFourthHistoryRecoveryRead({token:e.DB_RECOVERY_TOKEN,fifth:true})};
  fifthProof=await certifyFifthPrelock({prepared,e,readTransport,gh,controlContext,history,reviewedModules,readHealth:health});
  console.log("DB_FIFTH_PREAPPLY_READ_ONLY_OK");
 }else if(detachedApply){
  await verifyFourthPlanEvidence(readTransport.gh);await verifyFourthAuditEvidence(readTransport.gh);
  assertFourthIncidentReport(await inspectThirdAttemptReadOnly({worker:readTransport.worker,gh:readTransport.gh,readHealth:health}));
  const history={plan:prepared.plan,runId:e.GITHUB_RUN_ID,database,controlDatabase,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),recovery:makeFourthHistoryRecoveryRead({token:e.DB_RECOVERY_TOKEN})};
  const checked=await verifyDetachedReadOnly({worker:readTransport.worker,gh:readTransport.gh,readHealth:health,reviewedModules,history});
  demand(checked.modules===35&&checked.bindings===29&&checked.liveWrites===0&&checked.secondAttemptConfirmed===true&&checked.thirdAttemptConfirmed===true&&checked.historicalSettingsAuthenticated===3,"DB_FOURTH_CERT_LIVE_PROBE");
  await verifyRemoteCandidate(readTransport.gh,prepared);await assertFourthLockUnused(readTransport.gh);
  console.log("DB_FOURTH_PREAPPLY_READ_ONLY_OK");
 }
 const transport=mode==="plan"?readTransport:selectApplyTransport({prepared,account,database,ledger:inspection.ledger,e,reviewedModules,rateGuard,proof:fifthProof});
 if(mode==="apply")await verifyRecoveryAccess({key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),gh:transport.recovery});
 let log=()=>{throw Error("DB_PLAN_LOG_FORBIDDEN");};
 if(mode==="apply"){
  // Journal includes only allowlisted public metadata. No response bodies, bookmark or keys.
  demand(/^[1-9][0-9]{0,19}$/.test(e.GITHUB_RUN_ID||"")&&e.RUNNER_TEMP,"DB_RELEASE_RUN_CONTEXT");
  const file=join(e.RUNNER_TEMP,"poppoo-db-release-journal.jsonl");closeSync(openSync(file,"wx"));
  log=(step,detail={})=>{demand(/^DB_[A-Z0-9_]+$/.test(step)&&Object.keys(detail).every(k=>["name","runId"].includes(k)),"DB_RELEASE_LOG_POLICY");appendFileSync(file,JSON.stringify({at:new Date().toISOString(),step,...detail})+"\n");console.log(step);};
 }
 const controlToken=planCredentials?.control??e.DB_CONTROL_TOKEN;
 demand(controlToken&&(mode==="plan"||![e.DB_WORKER_TOKEN,e.DB_D1_TOKEN,e.RELEASE_GITHUB_TOKEN,e.DB_RECOVERY_TOKEN].includes(controlToken)),"DB_CONTROL_TOKEN_REQUIRED");
 if(prepared.restart)demand(inspection.ledger==="absent","DB_RESTART_LEDGER");
 const retainedControl=mailGeneral0104;
 const writerBarrier=(prepared.restart?restartControl:retainedControl?createRetainedEightControl:createControlClient)({control:controlDatabase,database,mode,runId:e.GITHUB_RUN_ID,cf:(p,o)=>requestJson("https://api.cloudflare.com/client/v4",controlToken,"/accounts/"+account+p,o)});
 if(retainedControl){const s=await writerBarrier.status();demand(s.owner===null&&s.retained===8&&s.totalActive===s.active+8,"DB_RETAINED_PREFLIGHT");console.log("DB_RETAINED_PREFLIGHT_OK",JSON.stringify({epoch:s.epoch,retained:s.retained,active:s.active}));}
 const io=await createDbAdapter({...prepared,retainedControl,detachedApply,fourth:detachedApply&&!fifthApply,fifth:fifthApply,reviewedModules,ledger:inspection.ledger,database,controlDatabase,runId:e.GITHUB_RUN_ID,...adapterRecoveryCredentials(e,mode),transport,readHealth:health,probeBlocked,writerBarrier,log});
 if(prepared.restart){await writerBarrier.status();console.log("DB_RESTART_EXACT_EIGHT_CONFIRMED");}
 const result=await executeIntegratedRelease({mode,enabled:e.DB_RELEASE_ENABLED==="true",paused:paused==="true",prepared,ledger:inspection.ledger,database,io});
 if(detachedProbe){
  const history=historyProbe?{plan:prepared.plan,runId:e.GITHUB_RUN_ID,database,controlDatabase,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),recovery:makeFourthHistoryRecoveryRead({token:e.DB_RECOVERY_TOKEN})}:undefined;
  const checked=await verifyDetachedReadOnly({worker:readTransport.worker,gh:readTransport.gh,readHealth:health,reviewedModules,history});
  if(historyProbe)demand(checked.historicalSettingsAuthenticated===3&&checked.thirdAttemptConfirmed===true,"DB_FOURTH_HISTORY_UNCONFIRMED");
  await io.assertState({phase:"normal",schema:prepared.plan.baselineSchemaSha256,ledger:inspection.ledger,version:prepared.plan.baselineVersion});await io.assertStrictGateDeployed();await io.assertIdle();
  if(historyProbe){await verifyRemoteCandidate(readTransport.gh,prepared);await assertFourthLockUnused(readTransport.gh);console.log("DB_FOURTH_HISTORY_READ_ONLY_OK",JSON.stringify({historicalSettingsAuthenticated:3,unusedFourthLock:true,liveWrites:0,priorPlan:21}));}
  console.log("DB_DETACHED_READ_ONLY_OK",JSON.stringify(checked));
 }
 if(rateGuard)console.log("DB_CF_RATE_GUARD_COUNTS",JSON.stringify(rateGuard.metrics()));
 console.log(mode==="plan"?"DB_RELEASE_PLAN_OK":"DB_RELEASE_APPLY_OK",JSON.stringify({commit:candidate,ci,baseline:baseline.version,target:prepared.plan.targetVersion,status:result.status}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("DB_RELEASE_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
