import {pathToFileURL} from "node:url";
import {git,source,health,request,publishedMain} from "./release-renewal.mjs";
import {makeReaders,inspectPlan,checkSettings} from "./consolidated-production-plan.mjs";
import {certify} from "./consolidated-0123-scope.mjs";
import {createCloudflareRequestGuard,validateApplyCredentials} from "./db-release-runner.mjs";
import {createDbAdapter,makeTransports,requestWorkerMutation,assertRecoveryRequest} from "./db-release-adapter.mjs";
import {createRetainedEightControl} from "./db-release-control.mjs";
import {verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {R,workflow,require97 as ok,numeric,sha,prepare97,apply97,verifyPlan,verifyAssets} from "./consolidated-0123-apply.mjs";
import {recoveryBarrier,review97,recover97,healthy} from "./consolidated-0123-recovery.mjs";

const repo="rinseishirasu/poppoo-official",owner="rinseishirasu";
const wp="/workers/scripts/poppoo-member-portal",tag="/git/ref/tags/poppoo-db-release-attempt/0123";
const recoveryRoot="/repos/rinseishirasu/poppoo-release-recovery";
const write=mode=>["apply","recovery-exit"].includes(mode);
const recovery=mode=>["recovery-review","recovery-exit"].includes(mode);
const jobName=(phase,candidate,source)=>[phase,candidate,source].join(" / ");

export function admission(e){
 const {PHASE:mode,BASE:base,CANDIDATE:candidate,SOURCE:origin,GITHUB_SHA:head}=e;
 ok(["preflight","apply","recovery-review","recovery-exit"].includes(mode),"MODE");
 ok(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REF==="refs/heads/main"&&
  e.GITHUB_REPOSITORY===repo&&e.GITHUB_REPOSITORY_ID==="1467589467"&&e.GITHUB_RUN_ATTEMPT==="1"&&
  e.GITHUB_WORKFLOW_REF===repo+"/"+workflow+"@refs/heads/main"&&e.GITHUB_ACTOR===owner&&
  e.GITHUB_TRIGGERING_ACTOR===owner&&numeric(e.GITHUB_RUN_ID),"MAIN_ONLY");
 ok([base,candidate,e.RUNNER_SHA].every(sha)&&base!==candidate&&
  (head===base||(recovery(mode)&&head===candidate)),"REFS");
 ok(recovery(mode)?numeric(origin):/^[1-9]\d*\.[1-9]\d*$/.test(origin||""),"SOURCE");
 if(write(mode)){
  ok(e.DB_RELEASE_ENABLED==="true"&&e.PAUSED==="true"&&numeric(e.PROOF)&&e.PROOF!==e.GITHUB_RUN_ID&&
   e.CONFIRM===mode+" 0123 "+candidate,"APPROVAL");
  if(recovery(mode))ok(/^[a-f0-9]{64}$/.test(e.REVIEW||""),"REVIEW");
 }
 if(mode==="preflight")ok(!e.DB_WORKER_TOKEN&&!e.DB_D1_TOKEN&&!e.DB_CONTROL_TOKEN&&!e.DB_RECOVERY_TOKEN&&
  !e.DB_RECOVERY_KEY&&!e.RELEASE_GITHUB_TOKEN&&!e.DB_RELEASE_ENABLED,"PLAN_SECRETS");
}

export async function evidence(gh,id,phase,head,candidate,origin){
 ok(numeric(id),"RUN");
 const path="/actions/runs/"+id,run=await gh(path);
 const failed=phase==="apply";
 ok(run.id===Number(id)&&run.path===workflow&&run.repository?.full_name===repo&&run.event==="workflow_dispatch"&&
  run.head_branch==="main"&&run.head_sha===head&&run.run_attempt===1&&run.status==="completed"&&
  run.actor?.login===owner&&run.triggering_actor?.login===owner&&
  (failed?["failure","timed_out","cancelled"].includes(run.conclusion):run.conclusion==="success"),"RUN_EVIDENCE");
 if(!failed){
  const age=Date.now()-Date.parse(run.updated_at);
  ok(age>=0&&age<3600000,"EVIDENCE_EXPIRED");
 }
 const {jobs}=await gh(path+"/jobs");
 const selected=jobs.filter(j=>failed?j.name.startsWith("apply / "+candidate+" / "):j.name===jobName(phase,candidate,origin));
 const job=selected[0];
 ok(selected.length===1&&job.run_id===run.id&&job.run_attempt===1&&job.status==="completed"&&
  (failed?["failure","timed_out","cancelled"].includes(job.conclusion):job.conclusion==="success")&&
  job.steps.some(s=>s.name==="Run fixed profile"&&(failed?s.started_at&&s.conclusion!=="skipped":s.conclusion==="success")),"JOB_EVIDENCE");
}

async function probeBlocked(){
 for(const path of ["/","/admin","/cms/events","/account"]){
  const r=await fetch("https://poppoo-member-portal.rinsei-shirasu.workers.dev"+path,
   {cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
  if(r.status!==503||(await r.json()).dbReleaseGateActive!==true)return false;
 }
 return true;
}
const readSite=async path=>{
 const r=await fetch("https://poppoo.jp"+path,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 ok(r.status===200,"PUBLIC_HTTP");
 return r.text();
};
export async function publicSite(read=readSite,src=source){
 await verifyAssets(read,src);
 for(const path of ["data/schedule.json","data/talents.json","data/showcase.json"]){
  ok((await read("/"+path)).trimEnd()===src(R,path).trimEnd(),"PUBLIC_DATA");
 }
 const html=await read("/");
 const stamp=html.match(/assets\/js\/pages\.js\?v=([a-f0-9]{24})/)[1];
 for(const path of ["/","/talents.html","/schedule.html","/policy.html","/contact.html","/audition.html"]){
  const body=path==="/"?html:await read(path),excluded=["/contact.html","/audition.html"].includes(path);
  const tag='<script defer src="assets/js/analytics-consent.js?v='+stamp+'" data-poppoo-analytics="G-Z945P64FF8"></script>';
  ok(!body.includes("googletagmanager.com/gtag/js")&&
   (excluded?!body.includes("data-poppoo-analytics"):body.split(tag).length===2),"PUBLIC_CONSENT");
 }
 const analytics="assets/js/analytics-consent.js";
 ok((await read("/"+analytics+"?v="+stamp)).trimEnd()===src(R,analytics).trimEnd(),"CONSENT_SCRIPT");
 const site=await read("/assets/js/site.js?v="+stamp);
 ok(site.includes("pop-member-portal-link")&&/MEMBER_PORTAL_URL="https:\/\/(?:portal\.poppoo\.jp|poppoo-member-portal\.rinsei-shirasu\.workers\.dev)\/"/.test(site),"LOGIN");
}

async function readRecords({runId,candidate,key,token}){
 const get=async kind=>{
  const file=kind+"/"+candidate+"/"+runId+".json",path=recoveryRoot+"/contents/"+file+"?ref=main";
  assertRecoveryRequest({path,method:"GET",candidate,runId});
  const r=await request("https://api.github.com",token,path,{label:"C97_RECORD"});
  ok(r.type==="file"&&r.path===file&&r.encoding==="base64"&&sha(r.sha)&&typeof r.content==="string"&&r.content.length<16000,"RECORD");
  return JSON.parse(Buffer.from(r.content,"base64").toString("utf8"));
 };
 const settings=await get("settings");
 let checkpoint;
 try{checkpoint=await get("checkpoints")}catch(err){if(err.message!=="C97_RECORD_HTTP_404")throw err}
 return {settings,checkpoint,key,runId};
}

export async function main(e){
 admission(e);
 const {BASE:base,CANDIDATE:candidate,PHASE:mode,SOURCE:origin,GITHUB_RUN_ID:runId}=e;
 ok(git("rev-parse","HEAD")===e.RUNNER_SHA&&!git("status","--porcelain"),"CHECKOUT");
 const prepared=prepare97(base,candidate,e.RUNNER_SHA);
 const scope={...prepared,plan:{base,candidate,baselineVersion:113,targetVersion:123}};
 const guard=createCloudflareRequestGuard(),{requestJson}=guard;
 const account=e.CLOUDFLARE_ACCOUNT_ID,database=e.POPPOO_D1_DATABASE_ID,control=e.POPPOO_RELEASE_CONTROL_DB_ID;
 const inspect=async read=>{
  const p=await inspectPlan({scope,baseline:prepared.baseline,read,runId});
  const ci=verifyPlan(p,prepared);
  ok(origin===ci.run+"."+ci.attempt,"CI_INPUT");
  return p;
 };
 if(mode==="preflight"){
  const read=makeReaders(e,base,candidate,requestJson);
  const plan=await inspect(read);
  return {...plan,zone:await read.zone()};
 }
 validateApplyCredentials(e);
 const key=e.DB_RECOVERY_KEY,repositoryId=Number(e.DB_RECOVERY_REPOSITORY_ID);
 const gh=p=>request("https://api.github.com",e.RELEASE_GITHUB_TOKEN,"/repos/"+repo+p,{label:"C97_GITHUB"});
 const cf=(p,o)=>requestJson("https://api.cloudflare.com/client/v4",e.DB_CONTROL_TOKEN,"/accounts/"+account+p,o);
 const transport=makeTransports({account,database,prepared,runId,ledger:"absent",workerToken:e.DB_WORKER_TOKEN,d1Token:e.DB_D1_TOKEN,
  githubToken:e.RELEASE_GITHUB_TOKEN,recoveryToken:e.DB_RECOVERY_TOKEN,requestJson,send:guard.send});
 const barrier=createRetainedEightControl({control,database,mode:mode==="apply"?"apply":"plan",runId,cf});
 await verifyRecoveryAccess({key,repositoryId,gh:transport.recovery});
 const proof=()=>evidence(gh,e.PROOF,recovery(mode)?"recovery-review":"preflight",e.GITHUB_SHA,candidate,origin);
 if(mode==="apply"){
  await proof();
  const db=(p,o)=>p===wp+"/settings"?transport.worker(p,o):transport.d1(p,o);
  const plan=await inspect({database,control,gh:transport.gh,worker:transport.worker,controlRead:cf,db});
  // Recheck the deployed target at the last reversible point, while the
  // gate still owns every new writer. Do not permit an implicit feature launch.
  const readHealth=async()=>{
   const h=await health();
   if(h.hotfixRevision===prepared.targetRevision)
    ok(h.socialLinkSchemaReady===true&&h.socialLinkConfigured===false,"TARGET_FEATURES");
   return h;
  };
  const writerBarrier={...barrier,open:async proof=>{
   const normal=checkSettings((await transport.worker(wp+"/settings")).bindings,control,database);
   ok(healthy(await readHealth(),prepared.targetRevision,false,normal),"FINAL_HEALTH");
   await barrier.open(proof);
  }};
  const io=await createDbAdapter({...prepared,ledger:"absent",database,controlDatabase:control,runId,key,repositoryId,transport,
   readHealth,probeBlocked,writerBarrier,retainedControl:true,
   log:(step,detail={})=>{ok(/^DB_[A-Z0-9_]+$/.test(step),"LOG");console.log(step,detail.name??"",detail.runId??"")}});
  return apply97({prepared,database,io,plan,certify:()=>certify(transport.gh,scope),verifyPages:()=>publicSite(),authorize:proof});
 }
 await evidence(gh,origin,"apply",base,candidate);
 const refs=async()=>{
  const lock=await gh(tag);
  ok(lock.ref==="refs/tags/poppoo-db-release-attempt/0123"&&lock.object?.type==="commit"&&lock.object.sha===candidate&&
   (await gh("/git/ref/heads/"+prepared.branch)).object.sha===candidate&&
   (await gh("/git/ref/heads/main")).object.sha===e.GITHUB_SHA,"INCIDENT_REFS");
  return e.GITHUB_SHA;
 };
 await refs();
 const records=await readRecords({runId:origin,candidate,key,token:e.DB_RECOVERY_TOKEN});
 const ctx={prepared,database,control,records,refs,readHealth:health,probeBlocked,
  worker:p=>transport.worker(p),d1:(p,o)=>transport.d1(p,o),
  barrier:recoveryBarrier({control,owner:origin,cf,checkTarget:barrier.checkTarget}),
  verifyPages:async()=>{
   ok((await publishedMain(transport.gh,refs,candidate))?.head===candidate,"PAGES");
   await publicSite();
  }};
 if(mode==="recovery-review")return (await review97(ctx)).summary;
 return recover97(ctx,{fingerprint:e.REVIEW,authorize:proof,
  restore:body=>requestWorkerMutation(account,e.DB_WORKER_TOKEN,wp+"/settings",{method:"PATCH",body,label:"DB_EXIT_MAINTENANCE"},guard.send)});
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log("C97_OK",JSON.stringify(await main(process.env)))}
 catch(error){
  const code=String(error?.message||"");
  console.error("C97_STOP",/^(C97|C123|DB|RECOVERY|PAGES)_[A-Z0-9_]{1,96}$/.test(code)?code:"REVIEW_REQUIRED");
  process.exitCode=1;
 }
}
