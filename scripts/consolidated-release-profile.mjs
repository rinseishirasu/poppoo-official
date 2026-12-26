// The trusted caller selects the policy. This module has no deploy command,
// credential access, network client or path for enabling generic APPLY.
import {base,candidate,pinnedPayload} from "./consolidated-offline-plan.mjs";
import {source} from "./release-renewal.mjs";
import {approvedBatches} from "./db-release-execute.mjs";
import {verifyRemoteCandidate} from "./db-release-runner.mjs";
import {createDbAdapter} from "./db-release-adapter.mjs";
import {createRetainedEightControl} from "./db-release-control.mjs";
import {executeIntegratedRelease} from "./db-release-controller.mjs";
import {createHash} from "node:crypto";

export const branch="development/db-release-0123";
const check=(v,c)=>{if(!v)throw Error("RELEASE_0123_"+c)};
function freeze(x){
 if(x&&typeof x==="object"&&!Object.isFrozen(x)){
  for(const value of Object.values(x))freeze(value);
  Object.freeze(x);
 }
 return x;
}
const issued=new WeakSet();
export function prepareConsolidatedRelease(main,target){
 const {plan,history,pending,files,modules:entries}=pinnedPayload(main,target);
 check(entries.length===89,"MODULE_COUNT");
 const modules=entries.map(row=>{
  const [,sha,path]=/^100644 blob ([a-f0-9]{40})\t(portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs))$/.exec(row)||[];
  check(path,"MODULE_MODE");
  const content=source(target,path);
  check(createHash("sha1").update("blob "+Buffer.byteLength(content)+"\0").update(content).digest("hex")===sha,"MODULE_BYTES");
  return {path,content};
 });
 check(modules.some(m=>m.path==="portal-worker/index.js")&&new Set(modules.map(m=>m.path)).size===89,"MODULE_SET");
 for(const ledger of ["absent","verified"])approvedBatches(plan,pending,ledger);
 const prepared=freeze({plan,history,migrations:pending,modules,files,branch,baseRevision:"renewal-hotfix27",targetRevision:"renewal-hotfix29",restart:false,reapply:false,retainedControl:true});
 issued.add(prepared);
 return prepared;
}
export function assertReleaseChecks(run,jobs){
 check(run?.head_sha===candidate&&run.head_branch===branch&&run.event==="push"&&run.status==="completed"&&run.conclusion==="success"&&
  run.workflow_id===440725654&&run.path===".github/workflows/integrated-check.yml"&&Number.isSafeInteger(run.id)&&run.id>0&&Number.isSafeInteger(run.run_number)&&run.run_number>0&&Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0,"CI_RUN");
 for(const name of ["change-scope","test","public-browser-render","chromium-media","mobile-media","cache-build","public-browser"]){
  const found=jobs.filter(j=>j.name===name);
  check(found.length===1&&found[0].run_id===run.id&&found[0].run_attempt===run.run_attempt&&found[0].status==="completed"&&found[0].conclusion==="success","CI_JOBS");
 }
}
// Check the entire remote comparison, including the 15 supplemental files.
// Select the newest dedicated-branch run, never fall back to older green CI.
export async function verifyConsolidatedRemote(gh,prepared){
 check(issued.has(prepared),"UNREVIEWED");
 const runsPath="/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push";
 let selected;
 return verifyRemoteCandidate(async(path,options)=>{
  const reply=await gh(path,options);
  if(path===runsPath){
   const runs=reply.workflow_runs.filter(r=>r.head_sha===candidate&&r.head_branch===branch&&r.event==="push").sort((a,b)=>b.run_number-a.run_number);
   selected=runs[0];check(selected&&runs.filter(r=>r.run_number===selected.run_number).length===1,"CI_MISSING");
   return {workflow_runs:[selected]};
  }
  if(path.startsWith("/actions/runs/")){
   check(selected&&path==="/actions/runs/"+selected.id+"/jobs","CI_ID");
   assertReleaseChecks(selected,reply.jobs);
  }
  return reply;
 },prepared);
}
// A production PLAN must be run from a separately reviewed trusted checkout.
// Both flags are hard-coded to prevent accidental activation in this profile.
export async function planConsolidatedRelease({prepared,transport,controlRead,database,controlDatabase,runId,ledger,readHealth}){
 check(issued.has(prepared),"UNREVIEWED");
 const ci=await verifyConsolidatedRemote(transport.gh,prepared);
 const writerBarrier=createRetainedEightControl({control:controlDatabase,database,mode:"plan",runId,cf:controlRead});
 const io=await createDbAdapter({...prepared,transport,database,controlDatabase,runId,ledger,writerBarrier,readHealth});
 const result=await executeIntegratedRelease({mode:"plan",enabled:false,paused:false,prepared,ledger,database,io});
 check(result.status==="planned"&&result.target===123&&result.writes===0&&result.workerWrites===0&&result.pagesWrites===0,"PLAN");
 check(await verifyConsolidatedRemote(transport.gh,prepared)===ci,"CI_DRIFT");
 return {base,candidate,ci,files:prepared.files.length,modules:prepared.modules.length,...result};
}
