// SOCIAL release PLAN only. Never execute candidate code with production credentials.
import {pathToFileURL} from "node:url";
import {request,git,health,schemaSql} from "./release-renewal.mjs";
import {planFromGit} from "./db-release-plan.mjs";
import {baselineFromGit,inspectDatabase,assertDbRead,publicResult} from "./db-release-inspect.mjs";
import {assertControlBinding,inspectFifthRetainedEight,retainedControlSql} from "./db-release-control.mjs";
const REPO="rinseishirasu/poppoo-official",BRANCH="development/social-link-update-integrated",WP="/workers/scripts/poppoo-member-portal";
const REVIEW_BASE="47a525d6b44253f70724be7fd5b3d6ef2269ab07",REVIEW_CANDIDATE="2977fd6675a5f162a48672514fdc058e421ac34b";
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const demand=(x,c)=>{if(!x)throw Error(c)};
export function assertInvocation(e,candidate){
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","SOCIAL_TRUSTED_MAIN_ONLY");
 demand(SHA.test(e.GITHUB_SHA||"")&&SHA.test(candidate||"")&&candidate!==e.GITHUB_SHA,"SOCIAL_SHA");
}
export function assertControlRead(p,o,id){
 const root="/d1/database/"+id;
 demand(UUID.test(id||"")&&((p===root&&(o.method||"GET")==="GET"&&o.body===undefined)||(p===root+"/query"&&o.method==="POST"&&o.body&&Object.keys(o.body).length===1&&[schemaSql,retainedControlSql.status].includes(o.body.sql))),"SOCIAL_CONTROL_READ_ONLY");
}
export function assertGreen(run,jobs,candidate){
 demand(run?.head_sha===candidate&&run.head_branch===BRANCH&&run.event==="push"&&run.status==="completed"&&run.conclusion==="success","SOCIAL_CI_NOT_GREEN");
 demand(["test","change-scope","public-browser-render","cache-build","chromium-media","mobile-media"].every(n=>jobs.some(j=>j.name===n&&j.status==="completed"&&j.conclusion==="success")),"SOCIAL_CI_JOBS");
 demand(jobs.some(j=>j.name==="test"&&j.steps?.some(s=>s.name==="SOCIAL LINK offline migration rehearsal 113 to 116"&&s.conclusion==="success")),"SOCIAL_OFFLINE_CI");
}
// The application delta must match the reviewed candidate byte for byte.
export function assertReviewedDelta(base,candidate,read=git){
 demand(SHA.test(base||"")&&SHA.test(candidate||"")&&base!==candidate,"SOCIAL_SCOPE_SHA");
 demand(read("merge-base",REVIEW_BASE,base)===REVIEW_BASE&&read("merge-base",base,candidate)===base,"SOCIAL_ANCESTRY");
 const args=["diff","--raw","--no-abbrev","--no-renames"];
 const delta=(a,b)=>read(...args,a,b).split("\n").filter(Boolean).filter(l=>!l.endsWith("\tscripts/db-release-plan.mjs")).sort().join("\n");
 demand(delta(base,candidate)===delta(REVIEW_BASE,REVIEW_CANDIDATE)&&delta(base,candidate).length>0,"SOCIAL_DELTA_CHANGED");
 demand(read("diff","--name-only",base,candidate,"--","scripts/db-release-plan.mjs")==="","SOCIAL_PLANNER_CHANGED");
 const pins={"0114_social_link_jobs.sql":"0edfd51a00d3a18434658c97bc1ec076d31281ce","0115_social_link_api_budget.sql":"002a1f67859b3f655dc4ef9d72364436ca1e0d1e","0116_social_link_templates.sql":"7cf296ffdc2ae413042ef5f3e0fe56a25a8785ed"};
 for(const [name,blob] of Object.entries(pins))demand(read("rev-parse",candidate+":portal-worker/migrations/"+name)===blob,"SOCIAL_SQL_PIN");
 return true;
}
async function run(){
 const e=process.env,[candidate,...extra]=process.argv.slice(2),base=e.GITHUB_SHA;
 demand(!extra.length,"SOCIAL_PLAN_ONLY");assertInvocation(e,candidate);
 demand(git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"SOCIAL_CHECKOUT");
 const account=e.CLOUDFLARE_ACCOUNT_ID,id=e.POPPOO_D1_DATABASE_ID,control=e.POPPOO_RELEASE_CONTROL_DB_ID;
 demand(/^[a-f0-9]{32}$/.test(account||"")&&UUID.test(id||"")&&UUID.test(control||"")&&id!==control&&e.CLOUDFLARE_API_TOKEN&&e.GITHUB_TOKEN,"SOCIAL_CREDENTIALS");
 const gh=p=>request("https://api.github.com",e.GITHUB_TOKEN,"/repos/"+REPO+p,{label:"SOCIAL_GITHUB_READ"});
 const refs=async()=>demand((await gh("/git/ref/heads/main")).object.sha===base&&(await gh("/git/ref/heads/"+BRANCH)).object.sha===candidate,"SOCIAL_REF_DRIFT");
 await refs();
 assertReviewedDelta(base,candidate);
 const paths=git("diff","--name-only",base,candidate).split("\n");
 demand(!paths.some(p=>p.startsWith("data/")||p==="sitemap.xml"||p.startsWith("share-member-")),"SOCIAL_PUBLIC_DATA_DRIFT");
 const runs=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push");
 const ci=runs.workflow_runs?.filter(r=>r.head_sha===candidate&&r.head_branch===BRANCH&&r.event==="push").sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
 demand(Number.isSafeInteger(ci?.id)&&ci.id>0,"SOCIAL_CI_MISSING");
 assertGreen(ci,(await gh("/actions/runs/"+ci.id+"/jobs")).jobs,candidate);
 const plan=planFromGit(base,candidate);
 demand(plan.baselineVersion===113&&plan.targetVersion===116&&plan.steps.length===3&&plan.liveWrites===0,"SOCIAL_SCOPE");
 const cf=(p,o={})=>request("https://api.cloudflare.com/client/v4",e.CLOUDFLARE_API_TOKEN,"/accounts/"+account+p,o);
 const dbRead=(p,o={})=>{assertDbRead({path:p,method:o.method,body:o.body,id});return cf(p,o)};
 const controlRead=(p,o={})=>{assertControlRead(p,o,control);return cf(p,o)};
 const settings=()=>dbRead(WP+"/settings",{label:"SOCIAL_SETTINGS"});
 const check=async()=>{const s=await settings();assertControlBinding(s.bindings,control,id);demand(s.bindings.filter(b=>b.name==="POPPOO_SOCIAL_LINK_ENABLED").every(b=>b.type==="plain_text"&&b.text==="false"),"SOCIAL_FLAG_NOT_DORMANT");const h=await health();demand(h.ok===true&&h.hotfixRevision==="renewal-hotfix27"&&h.productionEnabled===true&&h.maintenanceEnabled===false&&h.dbReleaseGateActive===false,"SOCIAL_BASE_HEALTH");};
 const retained=()=>inspectFifthRetainedEight({control,database:id,runId:e.GITHUB_RUN_ID,cf:controlRead});
 await check();const before=await retained();
 const inspection=await inspectDatabase({cf:dbRead,baseline:baselineFromGit(base),expectedDatabase:id,requireIdle:true,requirePrimary:true});
 const after=await retained();await check();await refs();
 demand(before.epoch===after.epoch&&inspection.version===113,"SOCIAL_CONTROL_DRIFT");
 console.log("SOCIAL_PRODUCTION_PLAN_OK",JSON.stringify({base,candidate,ci:ci.run_number,...publicResult(inspection),target:116,retained:after.retained,applyAuthorized:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("SOCIAL_PLAN_STOP",/^SOCIAL_[A-Z_]+$|^DB_[A-Z_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
