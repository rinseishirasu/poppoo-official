// Use final operating credentials only for read-only checks; never perform a write.
import {pathToFileURL} from "node:url";
import {request,git,source,health} from "./release-renewal.mjs";
import {baselineFromGit} from "./db-release-inspect.mjs";
import {verifyReadiness,makeReadinessTransport} from "./db-release-readiness.mjs";
import {verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {validateApplyCredentials} from "./db-release-runner.mjs";
import {revision} from "./release-automation.mjs";
const REPO="rinseishirasu/poppoo-official",ROOT="/repos/"+REPO,RECOVERY="/repos/rinseishirasu/poppoo-release-recovery";
const demand=(x,c)=>{if(!x)throw Error(c)};
export function validateFinalInvocation(e){
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1"&&/^[a-f0-9]{40}$/.test(e.GITHUB_SHA||"")&&/^[1-9][0-9]*$/.test(e.GITHUB_RUN_ID||""),"DB_FINAL_TRUSTED_MAIN_ONLY");
 demand(e.DB_RELEASE_ENABLED==="false","DB_FINAL_APPLY_MUST_BE_DISABLED");
 validateApplyCredentials(e);
}
export function makeFinalCf({account,database,controlDatabase,workerToken,d1Token,controlToken,make=makeReadinessTransport}){
 const common={account,database,controlDatabase};
 const worker=make({...common,token:workerToken}),business=make({...common,token:d1Token}),control=make({...common,token:controlToken});
 const bp="/d1/database/"+database,cp="/d1/database/"+controlDatabase;
 return (p,o={})=>{
  if(["/settings","/versions","/deployments"].some(s=>p==="/workers/scripts/poppoo-member-portal"+s))return worker(p,o);
  if([bp,bp+"/query",bp+"/time_travel/bookmark"].includes(p))return business(p,o);
  if([cp,cp+"/query"].includes(p))return control(p,o);
  throw Error("DB_FINAL_CF_PATH");
 };
}
export async function verifyFinalAccess({base,gh,recovery,key,repositoryId,readiness}){
 const repo=await gh(ROOT,{label:"DB_FINAL_GH_REPO"});
 demand(repo?.full_name===REPO&&repo.default_branch==="main"&&repo.archived===false&&repo.disabled===false&&repo.permissions?.push===true,"DB_FINAL_GH_ACCESS");
 const runs=await gh(ROOT+"/actions/workflows/integrated-check.yml/runs?per_page=1",{label:"DB_FINAL_GH_ACTIONS"});
 demand(Array.isArray(runs?.workflow_runs),"DB_FINAL_ACTIONS_ACCESS");
 const rec=await verifyRecoveryAccess({key,repositoryId,gh:recovery});
 const report=await readiness();
 demand(report?.liveWrites===0&&report.applyCertified===false&&report.controlOpen===true&&report.trackingReady===true,"DB_FINAL_READINESS");
 return {...report,githubRead:true,githubActionsRead:true,recoveryPrivate:rec.privateRepository,recoveryWritePermissionReported:rec.writePermissionReported,keyFormatValid:rec.keyFormatValid,credentialChecks:"read-only",actualWritePermissionVerified:false};
}
async function run(){
 const e=process.env;validateFinalInvocation(e);const base=e.GITHUB_SHA;
 demand(process.argv.length===2&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"DB_FINAL_CHECKOUT");
 const database=e.POPPOO_D1_DATABASE_ID,controlDatabase=e.POPPOO_RELEASE_CONTROL_DB_ID;
 const cf=makeFinalCf({account:e.CLOUDFLARE_ACCOUNT_ID,database,controlDatabase,workerToken:e.DB_WORKER_TOKEN,d1Token:e.DB_D1_TOKEN,controlToken:e.DB_CONTROL_TOKEN});
 const gh=(p,o={})=>{demand((o.method||"GET")==="GET"&&o.body===undefined&&[ROOT,ROOT+"/git/ref/heads/main",ROOT+"/actions/workflows/integrated-check.yml/runs?per_page=1"].includes(p),"DB_FINAL_GH_PATH");return request("https://api.github.com",e.RELEASE_GITHUB_TOKEN,p,o);};
 const recovery=(p,o={})=>{demand(p===RECOVERY&&(o.method||"GET")==="GET"&&o.body===undefined,"DB_FINAL_RECOVERY_PATH");return request("https://api.github.com",e.DB_RECOVERY_TOKEN,p,o);};
 const ghMain=async()=>(await gh(ROOT+"/git/ref/heads/main",{label:"DB_FINAL_MAIN"})).object?.sha;
 const result=await verifyFinalAccess({base,gh,recovery,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),readiness:()=>verifyReadiness({base,baseline:baselineFromGit(base),expectedRevision:"renewal-hotfix"+revision(source(base,"portal-worker/index.js")),database,controlDatabase,cf,ghMain,readHealth:health,runId:e.GITHUB_RUN_ID})});
 console.log("DB_FINAL_PREFLIGHT_OK",JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("DB_FINAL_PREFLIGHT_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
