// Read-only review of the consumed 0113 attempt. Never deploy, unlock or restore.
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {git,health,bindingDigest,isPortalSender} from "./release-renewal.mjs";
import {liveConnection,createLiveReadTransports,loadLiveReviewedModules} from "./live-production-apply.mjs";
import {createCloudflareRequestGuard} from "./db-release-runner.mjs";
import {inspectDatabase,baselineFromGit} from "./db-release-inspect.mjs";
import {createRetainedEightControl,assertControlBinding} from "./db-release-control.mjs";
import {decryptSettings,verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {rankTransitionHealth,assertRankFlagsDormant} from "./liver-rank-worker-transition.mjs";
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const hash=x=>createHash("sha256").update(x).digest("hex");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=b=>bindingDigest(b.filter(x=>!Object.hasOwn(strictControls,x.name)));
const cron=x=>hash(JSON.stringify(x.schedules.map(s=>s.cron).sort()));
const proof=modules=>modules.map(m=>[m.name,m.content_type,m.content_base64]).sort((a,b)=>a[0].localeCompare(b[0]));
export const failedRankAttempt=Object.freeze({base:"07a608b50efa17409858a8ebe654b2da80544cb3",candidate:"1232bc98890181cfc8bb0b2039d5f0d5e54a05b6",runId:"49546569728",number:13,jobId:152549525864,ref:"refs/tags/poppoo-db-release-attempt/0113-liver-rank"});
const allowedReviewPaths=Object.freeze([".github/workflows/production-liver-rank-recovery-review.yml","portal-worker/tests/liver_rank_connected_e2e.mjs","portal-worker/tests/liver_rank_failed_attempt_review.mjs","scripts/liver-rank-connected-apply.mjs","scripts/liver-rank-failed-attempt-review.mjs","scripts/liver-rank-worker-transition.mjs"]);
export function assertFailedRankReviewScope(paths){
 demand(Array.isArray(paths)&&paths.length>0&&new Set(paths).size===paths.length&&paths.every(x=>allowedReviewPaths.includes(x)),"RANK_REVIEW_BASE_SCOPE");
}
export function assertFailedRankEvidence({run,job,lock}){
 const p=failedRankAttempt;
 demand(run?.id===Number(p.runId)&&run.run_number===p.number&&run.head_sha===p.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure"&&run.path===".github/workflows/production-liver-rank-apply.yml","RANK_REVIEW_RUN");
 demand(job?.id===p.jobId&&job.name==="admission"&&job.status==="completed"&&job.conclusion==="failure"&&job.steps?.some(s=>s.name==="Rank production preflight or certified APPLY"&&s.conclusion==="failure"),"RANK_REVIEW_JOB");
 demand(lock?.ref===p.ref&&lock.object?.type==="commit"&&lock.object.sha===p.candidate,"RANK_REVIEW_LOCK");
}
export function compareFailedRankSnapshot({record,snapshot,modules,connection,h}){
 const p=failedRankAttempt;
 demand(record.runId===p.runId&&record.base===p.base&&record.candidate===p.candidate&&record.database===connection.database,"RANK_REVIEW_RECORD");
 demand(snapshot.version===record.workerVersion&&same(proof(snapshot.detail.modules),proof(modules))&&cron(snapshot.cron)===record.cronDigest,"RANK_REVIEW_ACTIVE_VERSION");
 const check=b=>{
  assertControlBinding(b,connection.controlDatabase,connection.database);assertRankFlagsDormant(b);
  demand(new Set(b.map(x=>x.name)).size===b.length&&b.filter(x=>x.type==="send_email"||x.name==="POPPOO_MAIL_SENDER").length===1&&b.some(isPortalSender)&&digest(b)===record.bindingDigest&&Object.keys(strictControls).every(k=>controlSnapshot(b)[k]===record.controls[k]),"RANK_REVIEW_ACTIVE_BINDINGS");
 };
 check(snapshot.detail.bindings);check(snapshot.legacy.resources.bindings);
 demand(rankTransitionHealth(h,{phase:"normal",closed:false,discord:record.controls.PORTAL_DISCORD_ENABLED==="true"}),"RANK_REVIEW_HEALTH");
 // Stored configuration is reported separately; do not infer deployment from it.
 const stored=snapshot.settings.bindings;
 const storedNormal=Object.keys(strictControls).every(k=>controlSnapshot(stored)[k]===record.controls[k]);
 const storedStrict=Object.keys(strictControls).every(k=>controlSnapshot(stored)[k]===strictControls[k]);
 return {originalVersionActive:true,activeBindingsMatch:true,cronMatch:true,storedNormal,storedStrict,storedDigestMatch:digest(stored)===record.bindingDigest,normalHealth:true};
}
export async function readFailedRankSettings({gh,requestJson,connection,key,repositoryId}){
 const p=failedRankAttempt,recovery="/repos/rinseishirasu/poppoo-release-recovery";
 const run=await gh("/actions/runs/"+p.runId),jobs=await gh("/actions/runs/"+p.runId+"/jobs"),lock=await gh("/git/ref/tags/poppoo-db-release-attempt/0113-liver-rank");
 assertFailedRankEvidence({run,job:jobs.jobs.find(j=>j.id===p.jobId),lock});
 const recordPath="settings/"+p.candidate+"/"+p.runId+".json",recordUrl=recovery+"/contents/"+recordPath+"?ref=main";
 const recoveryRead=(path,o={})=>{
  demand((path===recovery||path===recordUrl)&&(o.method||"GET")==="GET"&&o.body===undefined,"RANK_REVIEW_RECOVERY_READ");
  return requestJson("https://api.github.com",connection.recoveryToken,path,{method:"GET",label:"RANK_REVIEW_RECOVERY"});
 };
 await verifyRecoveryAccess({key:key,repositoryId:repositoryId,gh:recoveryRead});
 const f=await recoveryRead(recordUrl);
 demand(f?.type==="file"&&f.path===recordPath&&f.encoding==="base64"&&typeof f.content==="string"&&f.content.length<16000,"RANK_REVIEW_SETTINGS_FILE");
 const record=decryptSettings(JSON.parse(Buffer.from(f.content,"base64").toString("utf8")),key);
 return record;
}
async function run(){
 const e=process.env,p=failedRankAttempt;
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY==="rinseishirasu/poppoo-official"&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1"&&e.GITHUB_WORKFLOW_REF==="rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-recovery-review.yml@refs/heads/main","RANK_REVIEW_TRUSTED_MAIN");
 demand(git("rev-parse","HEAD")===e.GITHUB_SHA&&git("merge-base",p.base,e.GITHUB_SHA)===p.base&&!git("status","--porcelain","--untracked-files=no"),"RANK_REVIEW_CHECKOUT");
 const paths=git("diff","--name-only",p.base,e.GITHUB_SHA).split("\n").filter(Boolean);
 assertFailedRankReviewScope(paths);
 const connection=liveConnection(e),requestJson=createCloudflareRequestGuard().requestJson;
 const read=createLiveReadTransports({...connection,requestJson});
 const root="/repos/rinseishirasu/poppoo-official",recovery="/repos/rinseishirasu/poppoo-release-recovery";
 const gh=path=>requestJson("https://api.github.com",e.GITHUB_TOKEN,root+path,{method:"GET",label:"RANK_REVIEW_GITHUB"});
 const refs=async()=>demand((await gh("/git/ref/heads/main")).object?.sha===e.GITHUB_SHA,"RANK_REVIEW_MAIN_DRIFT");
 await refs();
 const record=await readFailedRankSettings({gh,requestJson,connection,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID)});
 const modules=loadLiveReviewedModules(p.base);
 const control=createRetainedEightControl({control:connection.controlDatabase,database:connection.database,mode:"plan",runId:e.GITHUB_RUN_ID,cf:read.control});
 const before=await control.status();demand(before.owner===null&&before.retained===8,"RANK_REVIEW_BARRIER");
 const result=compareFailedRankSnapshot({record,snapshot:await read.workerSnapshot(),modules,connection,h:await health()});
 const inspection=await inspectDatabase({cf:read.db,baseline:baselineFromGit(p.base),expectedDatabase:connection.database,requireIdle:true,requirePrimary:true});
 const after=await control.status(),again=compareFailedRankSnapshot({record,snapshot:await read.workerSnapshot(),modules,connection,h:await health()});
 demand(after.owner===null&&after.retained===8&&before.epoch===after.epoch&&same(result,again)&&inspection.version===111&&inspection.ledger==="absent","RANK_REVIEW_DRIFT");
 await refs();
 console.log("RANK_FAILED_ATTEMPT_REVIEW_OK",JSON.stringify({failedRun:Number(p.runId),...result,schemaVersion:111,ledger:"absent",retained:8,barrierClosed:false,lockRetained:true,liveWrites:0,applyAuthorized:false}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("RANK_FAILED_ATTEMPT_REVIEW_STOP",/^(RANK|DB|RECOVERY|LIVE)_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
