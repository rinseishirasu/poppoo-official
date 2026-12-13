// LIVE release PLAN only. Never execute candidate code with production credentials.
import {pathToFileURL} from "node:url";
import {request,git,health,schemaSql} from "./release-renewal.mjs";
import {planFromGit} from "./db-release-plan.mjs";
import {baselineFromGit,inspectDatabase,assertDbRead,publicResult} from "./db-release-inspect.mjs";
import {assertControlBinding,inspectFifthRetainedEight,retainedControlSql} from "./db-release-control.mjs";
const REPO="rinseishirasu/poppoo-official",BRANCH="development/streaming-experience-update",WP="/workers/scripts/poppoo-member-portal";
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const demand=(x,c)=>{if(!x)throw Error(c)};
export function assertInvocation(e,candidate){
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","LIVE_TRUSTED_MAIN_ONLY");
 demand(SHA.test(e.GITHUB_SHA||"")&&SHA.test(candidate||"")&&candidate!==e.GITHUB_SHA,"LIVE_SHA");
}
export function assertControlRead(p,o,id){
 const root="/d1/database/"+id;
 demand(UUID.test(id||"")&&((p===root&&(o.method||"GET")==="GET"&&o.body===undefined)||(p===root+"/query"&&o.method==="POST"&&o.body&&Object.keys(o.body).length===1&&[schemaSql,retainedControlSql.status].includes(o.body.sql))),"LIVE_CONTROL_READ_ONLY");
}
export function assertGreen(run,jobs,candidate){
 demand(run?.head_sha===candidate&&run.head_branch===BRANCH&&run.event==="push"&&run.status==="completed"&&run.conclusion==="success","LIVE_CI_NOT_GREEN");
 demand(["test","change-scope","public-browser-render","cache-build","chromium-media","mobile-media"].every(n=>jobs.some(j=>j.name===n&&j.status==="completed"&&j.conclusion==="success")),"LIVE_CI_JOBS");
 demand(jobs.some(j=>j.name==="test"&&j.steps?.some(s=>s.name==="LIVE offline release plan from reviewed production baseline"&&s.conclusion==="success")),"LIVE_OFFLINE_CI");
}
async function run(){
 const e=process.env,[candidate,...extra]=process.argv.slice(2),base=e.GITHUB_SHA;
 demand(!extra.length,"LIVE_PLAN_ONLY");assertInvocation(e,candidate);
 demand(git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"LIVE_CHECKOUT");
 const account=e.CLOUDFLARE_ACCOUNT_ID,id=e.POPPOO_D1_DATABASE_ID,control=e.POPPOO_RELEASE_CONTROL_DB_ID;
 demand(/^[a-f0-9]{32}$/.test(account||"")&&UUID.test(id||"")&&UUID.test(control||"")&&id!==control&&e.CLOUDFLARE_API_TOKEN&&e.GITHUB_TOKEN,"LIVE_CREDENTIALS");
 const gh=p=>request("https://api.github.com",e.GITHUB_TOKEN,"/repos/"+REPO+p,{label:"LIVE_GITHUB_READ"});
 const refs=async()=>demand((await gh("/git/ref/heads/main")).object.sha===base&&(await gh("/git/ref/heads/"+BRANCH)).object.sha===candidate,"LIVE_REF_DRIFT");
 await refs();
 demand(git("merge-base",base,candidate)===base,"LIVE_ANCESTRY");
 const paths=git("diff","--name-only",base,candidate).split("\n");
 demand(!paths.some(p=>p.startsWith("data/")||p==="sitemap.xml"||p.startsWith("share-member-")),"LIVE_PUBLIC_DATA_DRIFT");
 const runs=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push");
 const ci=runs.workflow_runs?.find(r=>r.head_sha===candidate&&r.head_branch===BRANCH&&r.conclusion==="success");
 demand(Number.isSafeInteger(ci?.id)&&ci.id>0,"LIVE_CI_MISSING");
 assertGreen(ci,(await gh("/actions/runs/"+ci.id+"/jobs")).jobs,candidate);
 const plan=planFromGit(base,candidate);
 demand(plan.baselineVersion===104&&plan.targetVersion===111&&plan.steps.length===7&&plan.liveWrites===0,"LIVE_SCOPE");
 const cf=(p,o={})=>request("https://api.cloudflare.com/client/v4",e.CLOUDFLARE_API_TOKEN,"/accounts/"+account+p,o);
 const dbRead=(p,o={})=>{assertDbRead({path:p,method:o.method,body:o.body,id});return cf(p,o)};
 const controlRead=(p,o={})=>{assertControlRead(p,o,control);return cf(p,o)};
 const settings=()=>dbRead(WP+"/settings",{label:"LIVE_SETTINGS"});
 const check=async()=>{const s=await settings();assertControlBinding(s.bindings,control,id);const h=await health();demand(h.ok===true&&h.hotfixRevision==="renewal-hotfix22"&&h.productionEnabled===true&&h.maintenanceEnabled===false&&h.dbReleaseGateActive===false,"LIVE_BASE_HEALTH");};
 const retained=()=>inspectFifthRetainedEight({control,database:id,runId:e.GITHUB_RUN_ID,cf:controlRead});
 await check();const before=await retained();
 const inspection=await inspectDatabase({cf:dbRead,baseline:baselineFromGit(base),expectedDatabase:id,requireIdle:true,requirePrimary:true});
 const after=await retained();await check();await refs();
 demand(before.epoch===after.epoch&&inspection.version===104,"LIVE_CONTROL_DRIFT");
 console.log("LIVE_PRODUCTION_PLAN_OK",JSON.stringify({base,candidate,ci:ci.run_number,...publicResult(inspection),target:111,retained:after.retained,applyAuthorized:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("LIVE_PLAN_STOP",/^LIVE_[A-Z_]+$|^DB_[A-Z_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
