// Read-only exit recovery assessment for consumed rank attempt #19.
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {git,health,bindingDigest,isPortalSender} from "./release-renewal.mjs";
import {liveConnection,createLiveReadTransports,loadLiveReviewedModules} from "./live-production-apply.mjs";
import {createCloudflareRequestGuard} from "./db-release-runner.mjs";
import {inspectDatabase,baselineFromGit} from "./db-release-inspect.mjs";
import {createRetainedEightControl,assertControlBinding} from "./db-release-control.mjs";
import {decryptSettings,decryptCheckpoint,verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {rankTransitionHealth,assertRankFlagsDormant} from "./liver-rank-worker-transition.mjs";
import {failedRankAttempt} from "./liver-rank-failed-attempt-review.mjs";
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const hash=x=>createHash("sha256").update(x).digest("hex"),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=b=>bindingDigest(b.filter(x=>!Object.hasOwn(strictControls,x.name)));
const proof=modules=>modules.map(m=>[m.name,m.content_type,m.content_base64]).sort((a,b)=>a[0].localeCompare(b[0]));
export const interrupted=Object.freeze({runId:"49552461880",jobId:152570390824,base:"c6a810ef210e89d6f9e6a440c7ab48f8ad5c51fd",candidate:"bea978dc8430f25150ed822c284c886a72afb357",ref:"refs/tags/poppoo-db-release-attempt/0113-liver-rank-r2"});
export function classifyExit({normal,strict,owner,active,retained,healthMatches}){
 demand(normal!==strict&&retained===8&&Number.isSafeInteger(active)&&active>=0,"RANK_EXIT_STATE");
 demand(owner===null||owner===interrupted.runId,"RANK_EXIT_OWNER");
 demand(owner===null?normal:active===0,"RANK_EXIT_DRAIN");
 if(!healthMatches)return "health-mismatch";
 return owner===null?"already-open":normal?"barrier-open-only":"worker-exit-and-barrier";
}
export function inspectExitBindings({record,snapshot,modules,connection}){
 const p=interrupted;
 demand(record.runId===p.runId&&record.base===p.base&&record.candidate===p.candidate&&record.database===connection.database,"RANK_EXIT_RECORD");
 demand(same(proof(snapshot.detail.modules),proof(modules))&&hash(JSON.stringify(snapshot.cron.schedules.map(s=>s.cron).sort()))===record.cronDigest,"RANK_EXIT_CODE_CRON");
 const controls=b=>Object.keys(strictControls).every(k=>controlSnapshot(b)[k]===record.controls[k])?"normal":Object.keys(strictControls).every(k=>controlSnapshot(b)[k]===strictControls[k])?"strict":"other";
 const check=b=>{
  assertControlBinding(b,connection.controlDatabase,connection.database);assertRankFlagsDormant(b);
  demand(b.length===snapshot.detail.bindings.length&&new Set(b.map(x=>x.name)).size===b.length&&b.filter(x=>x.type==="send_email"||x.name==="POPPOO_MAIL_SENDER").length===1&&b.some(isPortalSender)&&digest(b)===record.bindingDigest,"RANK_EXIT_BINDINGS");
  return controls(b);
 };
 const active=check(snapshot.detail.bindings),legacy=check(snapshot.legacy.resources.bindings),stored=check(snapshot.settings.bindings);
 demand(active===legacy&&["normal","strict"].includes(active)&&["normal","strict"].includes(stored),"RANK_EXIT_CONTROL_DRIFT");
 return {active,stored};
}
export function inspectExitSnapshot({record,snapshot,modules,connection,barrier,h}){
 const {active,stored}=inspectExitBindings({record,snapshot,modules,connection});
 const closed=barrier.owner!==null,healthMatches=rankTransitionHealth(h,{phase:active==="normal"?"exit":"candidate",closed,discord:record.controls.PORTAL_DISCORD_ENABLED==="true"});
 const action=classifyExit({normal:active==="normal",strict:active==="strict",owner:barrier.owner,active:barrier.active,retained:barrier.retained,healthMatches});
 return {activeControls:active,storedControls:stored,healthMatches,barrierClosed:closed,barrierEpoch:barrier.epoch,activeWriters:barrier.active,retained:barrier.retained,action,health:Object.fromEntries(["ok","schemaReady","dbReleaseGateActive","dbReleaseTrackingClosed","maintenanceEnabled","productionEnabled","publicationEnabled","discordEnabled","liverRankSchemaReady","liverRankEnabled","liverRankPublicEnabled","liverRankRemindersEnabled","liverRankNewsEnabled"].map(k=>[k,typeof h[k]==="boolean"?h[k]:null]))};
}
export async function prepareExitReview({execute=false}={}){
 const e=process.env,p=interrupted,root="/repos/rinseishirasu/poppoo-official",recovery="/repos/rinseishirasu/poppoo-release-recovery";
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY==="rinseishirasu/poppoo-official"&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1"&&e.GITHUB_WORKFLOW_REF==="rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-exit-"+(execute?"recover":"review")+".yml@refs/heads/main","RANK_EXIT_TRUSTED_MAIN");
 demand(git("rev-parse","HEAD")===e.GITHUB_SHA&&git("merge-base",p.candidate,e.GITHUB_SHA)===p.candidate&&!git("status","--porcelain","--untracked-files=no"),"RANK_EXIT_CHECKOUT");
 const paths=git("diff","--name-only",p.candidate,e.GITHUB_SHA).split("\n").filter(Boolean);
 const allowed=[".github/workflows/production-liver-rank-exit-review.yml","scripts/liver-rank-exit-review.mjs","portal-worker/tests/liver_rank_exit_review.mjs",...(execute?[".github/workflows/production-liver-rank-exit-recover.yml","scripts/liver-rank-exit-recover.mjs","portal-worker/tests/liver_rank_exit_recover.mjs"]:[])];
 demand(paths.length===allowed.length&&paths.every(x=>allowed.includes(x)),"RANK_EXIT_SCOPE");
 const connection=liveConnection(e),requestJson=createCloudflareRequestGuard().requestJson,read=createLiveReadTransports({...connection,requestJson});
 const gh=path=>requestJson("https://api.github.com",e.GITHUB_TOKEN,root+path,{method:"GET",label:"RANK_EXIT_GITHUB"});
 const refs=async()=>{demand((await gh("/git/ref/heads/main")).object?.sha===e.GITHUB_SHA&&(await gh("/git/ref/heads/feature/liver-rank-update")).object?.sha===p.candidate,"RANK_EXIT_REF_DRIFT");for(const lock of [failedRankAttempt,p]){const r=await gh("/git/ref/"+lock.ref.slice(5));demand(r.ref===lock.ref&&r.object?.type==="commit"&&r.object.sha===lock.candidate,"RANK_EXIT_LOCK");}};
 await refs();
 const failed=await gh("/actions/runs/"+p.runId),jobs=await gh("/actions/runs/"+p.runId+"/jobs");
 demand(failed.id===Number(p.runId)&&failed.run_number===19&&failed.head_sha===p.base&&failed.head_branch==="main"&&failed.event==="workflow_dispatch"&&failed.run_attempt===1&&failed.status==="completed"&&failed.conclusion==="failure"&&failed.path===".github/workflows/production-liver-rank-apply.yml"&&jobs.jobs.some(j=>j.id===p.jobId&&j.name==="admission"&&j.conclusion==="failure"),"RANK_EXIT_FAILED_RUN");
 const pages=await gh("/actions/runs/49555140913");
 demand(pages.head_sha===p.candidate&&pages.head_branch==="main"&&pages.conclusion==="success"&&pages.status==="completed","RANK_EXIT_PAGES");
 const recoveryRead=(path,o={})=>{demand((path===recovery||["settings","checkpoints"].some(k=>path===recovery+"/contents/"+k+"/"+p.candidate+"/"+p.runId+".json?ref=main"))&&(o.method||"GET")==="GET"&&o.body===undefined,"RANK_EXIT_RECOVERY_READ");return requestJson("https://api.github.com",connection.recoveryToken,path,{method:"GET",label:"RANK_EXIT_RECOVERY"});};
 await verifyRecoveryAccess({key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),gh:recoveryRead});
 const getRecord=async(k,decode)=>{const path=k+"/"+p.candidate+"/"+p.runId+".json",f=await recoveryRead(recovery+"/contents/"+path+"?ref=main");demand(f?.type==="file"&&f.path===path&&f.encoding==="base64"&&typeof f.content==="string"&&f.content.length<16000,"RANK_EXIT_RECOVERY_FILE");const r=decode(JSON.parse(Buffer.from(f.content,"base64").toString("utf8")),e.DB_RECOVERY_KEY);demand(r.runId===p.runId&&r.base===p.base&&r.candidate===p.candidate&&r.database===connection.database,"RANK_EXIT_RECOVERY_SCOPE");return r;};
 const record=await getRecord("settings",decryptSettings);await getRecord("checkpoints",decryptCheckpoint);
 const modules=loadLiveReviewedModules(p.candidate),control=createRetainedEightControl({control:connection.controlDatabase,database:connection.database,mode:"plan",runId:e.GITHUB_RUN_ID,cf:read.control});
 const snapshot=async()=>{const barrier=await control.status(),worker=await read.workerSnapshot(),h=await health();return {version:worker.version,result:inspectExitSnapshot({record,snapshot:worker,modules,connection,barrier,h})};};
 const before=await snapshot(),inspection=await inspectDatabase({cf:read.db,baseline:baselineFromGit(p.candidate),expectedDatabase:connection.database,requireIdle:true,requirePrimary:true}),after=await snapshot();
 demand(same(before,after)&&inspection.version===113&&inspection.ledger==="absent","RANK_EXIT_DRIFT");
 await refs();
 const result={failedRun:Number(p.runId),...after.result,schemaVersion:113,ledger:"absent",checkpointVerified:true,locksRetained:true,liveWrites:0,applyAuthorized:false};
 return {result,version:after.version,connection,requestJson,read,control,record,modules,refs,gh,snapshot};
}
async function run(){
 const {result}=await prepareExitReview();
 console.log("RANK_EXIT_REVIEW_OK",JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("RANK_EXIT_REVIEW_STOP",/^(RANK|DB|RECOVERY|LIVE)_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
