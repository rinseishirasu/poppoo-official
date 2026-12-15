// LR10-C1: fail-closed admission shell. No live transport or credentials.
import {pathToFileURL} from "node:url";
import {assertInvocation,assertScope,assertGreen} from "./liver-rank-production-plan.mjs";
import {assertRankApplyFrozen,verifyExactRankPlanReceipt} from "./liver-rank-apply-preflight.mjs";
export function assertRankApplyInvocation(e,candidate){
 assertInvocation(e,candidate);
 if(e.GITHUB_WORKFLOW_REF!=="rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-apply.yml@refs/heads/main"||e.DB_RELEASE_ENABLED!=="true"||e.RANK_APPLY_CONFIRMATION!=="APPLY LIVER RANK 0113") throw Error("RANK_APPLY_EXPLICIT_AUTHORIZATION");
}
export function rankApply(e,candidate){
 assertRankApplyInvocation(e,candidate);
 assertRankApplyFrozen();
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{rankApply(process.env,process.argv[2]);}catch(e){console.error("RANK_APPLY_STOP",/^RANK_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;}
}

const requireRank=(ok,code)=>{if(!ok)throw Error(code)};
// GitHub job logs prefix stdout with a UTC timestamp. Reject multiple receipts.
export function parseRankPlanLog(log){
 requireRank(typeof log==="string"&&log.length<=8_000_000,"RANK_PLAN_LOG_SIZE");
 const rows=log.split(/\r?\n/).filter(l=>/^(?:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z )?RANK_PRODUCTION_PLAN_OK(?: |$)/.test(l));
 requireRank(rows.length===1,"RANK_PLAN_LOG_COUNT");
 try{return JSON.parse(rows[0].slice(rows[0].indexOf("RANK_PRODUCTION_PLAN_OK")+ "RANK_PRODUCTION_PLAN_OK".length).trim());}
 catch{throw Error("RANK_PLAN_LOG_JSON");}
}
// Read-only admission. The caller must provide trusted GitHub GET and job-log
// adapters; no credentialed CLI or write adapter is enabled by this function.
export async function prepareRankApplyAdmission({e,candidate,certificate,read,readJobLog,readGit,makePlan}){
 assertRankApplyInvocation(e,candidate);
 const base=e.GITHUB_SHA;
 requireRank(typeof read==="function"&&typeof readJobLog==="function","RANK_ADMISSION_READERS");
 const checkRefs=async()=>requireRank((await read("/git/ref/heads/main")).object?.sha===base&&(await read("/git/ref/heads/feature/liver-rank-update")).object?.sha===candidate,"RANK_ADMISSION_REF_DRIFT");
 await checkRefs();
 const plan=assertScope(base,candidate,readGit,makePlan),ci={};
 for(const [kind,workflow] of [["rank","liver-rank-check.yml"],["integrated","integrated-check.yml"]]){
  const runs=await read("/actions/workflows/"+workflow+"/runs?head_sha="+candidate+"&event=push");
  const r=runs.workflow_runs?.find(x=>x.head_sha===candidate&&x.head_branch==="feature/liver-rank-update"&&x.run_attempt===1&&x.conclusion==="success");
  requireRank(Number.isSafeInteger(r?.id)&&r.id>0&&Number.isSafeInteger(r.run_number)&&r.run_number>0,"RANK_ADMISSION_CI");
  assertGreen(r,(await read("/actions/runs/"+r.id+"/jobs")).jobs,candidate,kind);
  ci[kind]=r.run_number;
 }
 const verified=await verifyExactRankPlanReceipt({read,readReceipt:async id=>parseRankPlanLog(await readJobLog(id)),certificate,base,candidate,ci});
 await checkRefs();
 return Object.freeze({base,candidate,plan,certificate:verified,ci,liveWrites:0,applyAuthorized:false});
}
