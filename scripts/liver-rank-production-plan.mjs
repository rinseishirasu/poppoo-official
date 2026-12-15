// LR10-B: trusted-main, READ ONLY. No production deployment or SQL writes.
import {pathToFileURL} from "node:url";
import {git,request,health,schemaSql} from "./release-renewal.mjs";
import {planFromGit} from "./db-release-plan.mjs";
import {baselineFromGit,inspectDatabase,assertDbRead,publicResult} from "./db-release-inspect.mjs";
import {assertControlBinding,inspectFifthRetainedEight,retainedControlSql} from "./db-release-control.mjs";
const REPO="rinseishirasu/poppoo-official",BRANCH="feature/liver-rank-update",WP="/workers/scripts/poppoo-member-portal";
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const pins=Object.freeze({"0112_liver_rank_history.sql":"8f54d336b0761aac2868cefffbb27b4582716597","0113_liver_rank_news_jobs.sql":"0bcadaa82fb7a809b2a7404038bede944f197d72"});
const allowed=p=>[
 ".github/workflows/integrated-check.yml",".github/workflows/liver-rank-check.yml",
 "assets/css/renewal.css","assets/js/pages.js","assets/js/liver-rank.mjs",
 "portal-worker/index.js","portal-worker/tests/reborn-shell.mjs","portal-worker/tests/feature_flags.mjs",
 "scripts/check-liver-rank-browser.mjs","scripts/liver-rank-release-plan.mjs"
].includes(p)||/^docs\/poppoo-liver-rank-[a-z0-9-]+\.md$/.test(p)||/^portal-worker\/liver-rank-[a-z-]+\.mjs$/.test(p)||/^portal-worker\/tests\/liver_rank(?:_[a-z_]+)?\.mjs$/.test(p)||Object.keys(pins).some(name=>p==="portal-worker/migrations/"+name);
export function assertInvocation(e,candidate){
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","RANK_TRUSTED_MAIN_ONLY");
 demand(SHA.test(e.GITHUB_SHA||"")&&SHA.test(candidate||"")&&candidate!==e.GITHUB_SHA,"RANK_SHA");
}
export function assertControlRead(p,o,id){
 const root="/d1/database/"+id;
 demand(UUID.test(id||"")&&((p===root&&(o.method||"GET")==="GET"&&o.body===undefined)||(p===root+"/query"&&o.method==="POST"&&o.body&&Object.keys(o.body).length===1&&[schemaSql,retainedControlSql.status].includes(o.body.sql))),"RANK_CONTROL_READ_ONLY");
}
export function assertScope(base,candidate,readGit=git,makePlan=planFromGit){
 demand(SHA.test(base)&&SHA.test(candidate)&&readGit("merge-base",base,candidate)===base,"RANK_ANCESTRY");
 const paths=readGit("diff","--name-only","--no-renames",base,candidate).split("\n").filter(Boolean);
 demand(paths.length>0&&paths.every(allowed),"RANK_SCOPE");
 for(const [name,blob] of Object.entries(pins)){
  const p="portal-worker/migrations/"+name;
  demand(paths.includes(p)&&readGit("ls-tree",candidate,"--",p)==="100644 blob "+blob+"\t"+p,"RANK_MIGRATION_PIN");
 }
 const plan=makePlan(base,candidate);
 demand(plan.baselineVersion===111&&plan.targetVersion===113&&plan.liveWrites===0&&JSON.stringify(plan.steps.map(s=>s.name))===JSON.stringify(Object.keys(pins)),"RANK_SCHEMA");
 return plan;
}
export function assertGreen(run,jobs,candidate,kind){
 demand(["rank","integrated"].includes(kind)&&run?.head_sha===candidate&&run.head_branch===BRANCH&&run.event==="push"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success","RANK_CI");
 const names=kind==="rank"?["lr01","browser"]:["test","change-scope","public-browser-render","cache-build","chromium-media","mobile-media","public-browser"];
 demand(names.every(n=>jobs.some(j=>j.name===n&&j.status==="completed"&&j.conclusion==="success")),"RANK_CI_JOBS");
 if(kind==="rank")demand(jobs.some(j=>j.name==="lr01"&&j.steps?.some(s=>s.name==="Offline migration rehearsal"&&s.conclusion==="success")),"RANK_OFFLINE_CI");
}
export function assertHealth(h){
 demand(h.ok===true&&h.hotfixRevision==="renewal-hotfix25"&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.productionEnabled===true&&h.publicationEnabled===true&&h.maintenanceEnabled===false&&h.dbReleaseGateVersion===1&&h.dbReleaseGateActive===false&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false,"RANK_BASE_HEALTH");
}
async function run(){
 const e=process.env,[candidate,...extra]=process.argv.slice(2),base=e.GITHUB_SHA;
 demand(!extra.length,"RANK_PLAN_ONLY");assertInvocation(e,candidate);
 demand(git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"RANK_CHECKOUT");
 const account=e.CLOUDFLARE_ACCOUNT_ID,id=e.POPPOO_D1_DATABASE_ID,control=e.POPPOO_RELEASE_CONTROL_DB_ID;
 demand(/^[a-f0-9]{32}$/.test(account||"")&&UUID.test(id||"")&&UUID.test(control||"")&&id!==control&&e.CLOUDFLARE_API_TOKEN&&e.GITHUB_TOKEN,"RANK_CREDENTIALS");
 const gh=p=>request("https://api.github.com",e.GITHUB_TOKEN,"/repos/"+REPO+p,{label:"RANK_GITHUB_READ"});
 const refs=async()=>demand((await gh("/git/ref/heads/main")).object.sha===base&&(await gh("/git/ref/heads/"+BRANCH)).object.sha===candidate,"RANK_REF_DRIFT");
 await refs();const plan=assertScope(base,candidate),ci={};
 for(const [kind,workflow] of [["rank","liver-rank-check.yml"],["integrated","integrated-check.yml"]]){
  const runs=await gh("/actions/workflows/"+workflow+"/runs?head_sha="+candidate+"&event=push");
  const r=runs.workflow_runs?.find(r=>r.head_sha===candidate&&r.head_branch===BRANCH&&r.run_attempt===1&&r.conclusion==="success");
  demand(Number.isSafeInteger(r?.id)&&r.id>0,"RANK_CI_MISSING");
  assertGreen(r,(await gh("/actions/runs/"+r.id+"/jobs")).jobs,candidate,kind);ci[kind]=r.run_number;
 }
 const cf=(p,o={})=>request("https://api.cloudflare.com/client/v4",e.CLOUDFLARE_API_TOKEN,"/accounts/"+account+p,o);
 const dbRead=(p,o={})=>{assertDbRead({path:p,method:o.method,body:o.body,id});return cf(p,o)};
 const controlRead=(p,o={})=>{assertControlRead(p,o,control);return cf(p,o)};
 const check=async()=>{const s=await dbRead(WP+"/settings",{label:"RANK_SETTINGS"});assertControlBinding(s.bindings,control,id);assertHealth(await health());};
 const retained=()=>inspectFifthRetainedEight({control,database:id,runId:e.GITHUB_RUN_ID,cf:controlRead});
 await check();const before=await retained();
 const inspection=await inspectDatabase({cf:dbRead,baseline:baselineFromGit(base),expectedDatabase:id,requireIdle:true,requirePrimary:true});
 const after=await retained();await check();await refs();
 demand(before.epoch===after.epoch&&inspection.version===111&&inspection.ledger==="absent","RANK_CONTROL_OR_LEDGER_DRIFT");
 console.log("RANK_PRODUCTION_PLAN_OK",JSON.stringify({base,candidate,ci,...publicResult(inspection),target:plan.targetVersion,retained:after.retained,applyAuthorized:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("RANK_PLAN_STOP",/^(RANK|DB)_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
