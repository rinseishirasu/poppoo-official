// LR10-C1: fail-closed admission shell. No live transport or credentials.
import {pathToFileURL} from "node:url";
import {git} from "./release-renewal.mjs";
import {assertInvocation,assertScope,assertGreen} from "./liver-rank-production-plan.mjs";
import {assertRankApplyFrozen,verifyExactRankPlanReceipt} from "./liver-rank-apply-preflight.mjs";
export function assertRankWorkflowInvocation(e,candidate){
 assertInvocation(e,candidate);
 if(e.GITHUB_WORKFLOW_REF!=="rinseishirasu/poppoo-official/.github/workflows/production-liver-rank-apply.yml@refs/heads/main" ) throw Error("RANK_APPLY_EXPLICIT_AUTHORIZATION");
}
export function assertRankApplyInvocation(e,candidate){
 assertRankWorkflowInvocation(e,candidate);
 if(e.DB_RELEASE_ENABLED!=="true"||e.RANK_APPLY_CONFIRMATION!=="APPLY LIVER RANK 0113") throw Error("RANK_APPLY_EXPLICIT_AUTHORIZATION");
}
export function rankApply(e,candidate){
 assertRankApplyInvocation(e,candidate);
 assertRankApplyFrozen();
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
 assertRankWorkflowInvocation(e,candidate);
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

 // Restricted GitHub Actions evidence transport. No write methods, arbitrary
 // destinations, or forwarding of the token to the signed log storage URL.
export function createRankEvidenceReaders({token,fetchImpl=fetch}){
 requireRank(typeof token==="string"&&token.length>0&&token.trim()===token&&typeof fetchImpl==="function","RANK_EVIDENCE_TOKEN");
 const root="https://api.github.com/repos/rinseishirasu/poppoo-official";
 const headers={Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","Cache-Control":"no-cache"};
 const get=(url,h)=>fetchImpl(url,{method:"GET",headers:h,redirect:"manual",signal:AbortSignal.timeout(30000)});
 const read=async path=>{
  requireRank(typeof path==="string"&&(/^(?:\/git\/ref\/heads\/(?:main|feature\/liver-rank-update)|\/actions\/runs\/[1-9]\d*(?:\/jobs)?|\/actions\/workflows\/(?:liver-rank-check|integrated-check)\.yml\/runs\?head_sha=[a-f0-9]{40}&event=push)$/.test(path)),"RANK_EVIDENCE_PATH");
  const r=await get(root+path,headers);requireRank(r.status===200,"RANK_EVIDENCE_HTTP");return r.json();
 };
 const readJobLog=async id=>{
  requireRank(Number.isSafeInteger(id)&&id>0,"RANK_EVIDENCE_JOB");
  let r=await get(root+"/actions/jobs/"+id+"/logs",headers);
  if(r.status===302){
   let u;try{u=new URL(r.headers.get("location"));}catch{throw Error("RANK_LOG_REDIRECT");}
   requireRank(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(/^[a-z0-9]+\.blob\.core\.windows\.net$/.test(u.hostname)||u.hostname==="results-receiver.actions.githubusercontent.com"),"RANK_LOG_REDIRECT");
   r=await get(u.href,{});
  }
  requireRank(r.status===200&&r.body,"RANK_LOG_HTTP");
  const reader=r.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let size=0,out="";
  try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;requireRank(size<=8_000_000,"RANK_PLAN_LOG_SIZE");out+=decoder.decode(value,{stream:true});}return out+decoder.decode();}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 };
 return Object.freeze({read,readJobLog});
}
// Deliberately not reachable from the frozen APPLY CLI.
export async function prepareRankGitHubAdmission({e,candidate,certificate,fetchImpl,readGit,makePlan}){
 const readers=createRankEvidenceReaders({token:e.GITHUB_TOKEN,fetchImpl});
 return prepareRankApplyAdmission({e,candidate,certificate,...readers,readGit,makePlan});
}

export function rankAdmissionCertificate(e,candidate){
 assertRankWorkflowInvocation(e,candidate);
 const number=k=>{const v=e[k];requireRank(/^[1-9][0-9]*$/.test(v||"")&&Number.isSafeInteger(Number(v)),"RANK_ADMISSION_CERT_INPUT");return Number(v);};
 return Object.freeze({base:e.GITHUB_SHA,candidate,runId:number("RANK_PLAN_RUN_ID"),runNumber:number("RANK_PLAN_RUN_NUMBER"),jobId:number("RANK_PLAN_JOB_ID"),baseline:111,target:113,ledger:"absent",retained:8,liveWrites:0,applyAuthorized:false});
}
export async function runRankWorkflow({e,candidate,mode,readGit=git,fetchImpl}){
 if(mode==="apply")return rankApply(e,candidate); // remains unconditionally frozen
 requireRank(mode==="admission","RANK_WORKFLOW_MODE");
 const certificate=rankAdmissionCertificate(e,candidate);
 requireRank(readGit("rev-parse","HEAD")===e.GITHUB_SHA&&!readGit("status","--porcelain","--untracked-files=no"),"RANK_WORKFLOW_CHECKOUT");
 const a=await prepareRankGitHubAdmission({e,candidate,certificate,fetchImpl,readGit});
 return {base:a.base,candidate:a.candidate,ci:a.ci,planRun:certificate.runNumber,baseline:a.plan.baselineVersion,target:a.plan.targetVersion,liveWrites:0,applyAuthorized:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [candidate,mode,...extra]=process.argv.slice(2);
 Promise.resolve().then(()=>{requireRank(extra.length===0,"RANK_WORKFLOW_ARGS");return runRankWorkflow({e:process.env,candidate,mode});}).then(a=>console.log("RANK_ADMISSION_OK",JSON.stringify(a))).catch(e=>{console.error("RANK_APPLY_STOP",/^RANK_[A-Z0-9_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});
}
