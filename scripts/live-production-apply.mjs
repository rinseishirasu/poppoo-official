// Trusted-main LIVE admission. This is a read-only preparation entrypoint;
// production transport remains frozen until independently certified.
import {assertInvocation,assertGreen} from "./live-production-plan.mjs";
import {livePlanCertificate as planCertificate,verifyLivePlanCertificate,assertLiveApplyFrozen} from "./live-apply-certificate.mjs";
import {planFromGit,inventory,pendingMigrations} from "./db-release-plan.mjs";
import {createCloudflareRequestGuard} from "./db-release-runner.mjs";
import {approvedBatches,assertExactBatch,assertBatchResults,executeMigrations,strictControls} from "./db-release-execute.mjs";
import {assertRecoveryRequest,readReleaseInventory,releaseInventoryRead,makeLiveDetachedMaintenanceTrial,makeDetachedFollowupTrial} from "./db-release-adapter.mjs";
import {assertDbRead,validateBookmark} from "./db-release-inspect.mjs";
import {persistSettings,persistCheckpoint,verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {createRetainedEightControl,retainedControlSql,waitForDrain,assertControlBinding} from "./db-release-control.mjs";
import {assertControlRead} from "./live-production-plan.mjs";
import {git,request,source,schemaSql,signature,ensureNotBusy,bindingDigest,isPortalSender,normalHealth,health,waitPublished} from "./release-renewal.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
const demand=(v,c)=>{if(!v)throw Error(c)};
export const liveIntegrationCertificate=Object.freeze({head:"364c77bb077e02b2dcf97354a7ec25402f1775b8",runId:49084145230,number:921});
const testedControls=Object.freeze([".github/workflows/integrated-check.yml","scripts/db-release-execute.mjs","scripts/db-release-adapter.mjs","scripts/live-worker-transition.mjs","scripts/live-apply-preflight.mjs","portal-worker/tests/live_worker_transition.mjs"]);
const admissionControls=Object.freeze(["scripts/live-apply-certificate.mjs","scripts/live-production-apply.mjs",".github/workflows/production-live-apply.yml","portal-worker/tests/live_production_apply.mjs"]);
const controls=[...testedControls,...admissionControls];
const branch="development/streaming-experience-update";
export function assertLiveAdmissionScope(base,candidate,readGit=git){
 const sha=/^[a-f0-9]{40}$/;
 demand(sha.test(base||"")&&sha.test(candidate||"")&&base!==candidate,"LIVE_ADMISSION_SHA");
 for(const [ancestor,descendant] of [[planCertificate.base,base],[liveIntegrationCertificate.head,candidate],[base,candidate]])demand(readGit("merge-base",ancestor,descendant)===ancestor,"LIVE_ADMISSION_ANCESTRY");
 const changed=(a,b)=>readGit("diff","--name-only","--no-renames",a,b).split("\n").filter(Boolean);
 demand(changed(planCertificate.base,base).every(p=>controls.includes(p)),"LIVE_ADMISSION_BASE_DRIFT");
 demand(changed(liveIntegrationCertificate.head,candidate).every(p=>admissionControls.includes(p)),"LIVE_ADMISSION_TESTED_DRIFT");
 const raw=(a,b)=>readGit("diff","--raw","--no-abbrev","--no-renames",a,b,"--",".",...controls.map(p=>":(exclude)"+p));
 demand(raw(base,candidate)===raw(planCertificate.base,planCertificate.candidate),"LIVE_ADMISSION_APP_DRIFT");
 const tree=(ref,p)=>readGit("ls-tree",ref,"--",p);
 for(const p of testedControls)demand(tree(base,p)===tree(liveIntegrationCertificate.head,p)&&tree(candidate,p)===tree(base,p)&&tree(base,p).startsWith("100644 blob "),"LIVE_ADMISSION_TESTED_CONTROL_DRIFT");
 for(const p of admissionControls)demand(tree(base,p)===tree(candidate,p),"LIVE_ADMISSION_CONTROL_DRIFT");
 return true;
}
export async function verifyLiveIntegrationCertificate(read){
 const c=liveIntegrationCertificate,r=await read("/actions/runs/"+c.runId);
 demand(r?.id===c.runId&&r.run_number===c.number&&r.head_sha===c.head&&r.run_attempt===1&&r.path===".github/workflows/integrated-check.yml","LIVE_ADMISSION_CI_CERT");
 const jobs=(await read("/actions/runs/"+c.runId+"/jobs")).jobs;
 assertGreen(r,jobs,c.head);
 demand(jobs.some(j=>j.name==="test"&&["LIVE APPLY credential-free transition safety tests","Run node --experimental-sqlite --test portal-worker/tests/db_release_adapter.mjs"].every(n=>j.steps?.some(s=>s.name===n&&s.conclusion==="success"))),"LIVE_ADMISSION_REGRESSION");
 return true;
}
export async function prepareLiveAdmission({base,candidate,read,readGit=git,makePlan=planFromGit}){
 assertLiveAdmissionScope(base,candidate,readGit);
 await verifyLivePlanCertificate(read);
 await verifyLiveIntegrationCertificate(read);
 const refs=async()=>demand((await read("/git/ref/heads/main")).object?.sha===base&&(await read("/git/ref/heads/"+branch)).object?.sha===candidate,"LIVE_ADMISSION_REF_DRIFT");
 await refs();
 const runs=await read("/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push");
 const ci=runs.workflow_runs?.find(r=>r.head_sha===candidate&&r.head_branch===branch&&r.status==="completed"&&r.conclusion==="success");
 demand(Number.isSafeInteger(ci?.id)&&ci.id>0,"LIVE_ADMISSION_FINAL_CI");
 const jobs=(await read("/actions/runs/"+ci.id+"/jobs")).jobs;
 assertGreen(ci,jobs,candidate);
 demand(jobs.some(j=>j.name==="test"&&j.steps?.some(s=>s.name==="LIVE APPLY credential-free transition safety tests"&&s.conclusion==="success")),"LIVE_ADMISSION_FINAL_TEST");
 const safetyRuns=await read("/actions/workflows/production-live-apply.yml/runs?head_sha="+candidate+"&event=push");
 const safety=safetyRuns.workflow_runs?.find(r=>r.head_sha===candidate&&r.head_branch===branch&&r.event==="push"&&r.run_attempt===1&&r.status==="completed"&&r.conclusion==="success");
 demand(Number.isSafeInteger(safety?.id)&&safety.id>0,"LIVE_ADMISSION_SAFETY_CI");
 const sj=(await read("/actions/runs/"+safety.id+"/jobs")).jobs;
 demand(sj?.some(j=>j.name==="admission-test"&&j.status==="completed"&&j.conclusion==="success"&&j.steps?.some(s=>s.name==="LIVE admission safety tests"&&s.conclusion==="success")),"LIVE_ADMISSION_SAFETY_JOB");
 const plan=makePlan(base,candidate);
 demand(plan.baselineVersion===104&&plan.targetVersion===111&&plan.steps.length===7&&plan.liveWrites===0,"LIVE_ADMISSION_SCHEMA");
 await refs();
 return {base,candidate,ci:ci.run_number,baseline:104,target:111,liveWrites:0,applyAuthorized:false};
}
async function run(){
 const e=process.env,[candidate,mode,...extra]=process.argv.slice(2),base=e.GITHUB_SHA;
 assertInvocation(e,candidate);
 demand(["admission","preflight","apply"].includes(mode)&&!extra.length,"LIVE_ADMISSION_MODE");
 demand(git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no")&&e.GITHUB_TOKEN,"LIVE_ADMISSION_CHECKOUT");
 const read=p=>request("https://api.github.com",e.GITHUB_TOKEN,"/repos/rinseishirasu/poppoo-official"+p,{label:"LIVE_ADMISSION_READ"});
 const admission=await prepareLiveAdmission({base,candidate,read});
 console.log("LIVE_ADMISSION_OK",JSON.stringify(admission));
 if(mode==="preflight")console.log("LIVE_PREFLIGHT_OK",JSON.stringify(await prepareTrustedLiveExecution({e,base,candidate,admission})));
 if(mode==="apply")console.log("LIVE_APPLY_OK",JSON.stringify(await executeCertifiedLiveRelease({e,base,candidate,read})));
}
export function applyProduction(){assertLiveApplyFrozen();}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("LIVE_ADMISSION_STOP",/^LIVE_[A-Z_]+$|^DB_[A-Z_]+$/.test(e.message)?e.message:"REVIEW_REQUIRED");process.exitCode=1;});

// Independent LIVE write boundary, exercised with injected test transports.
// No credentials or live HTTP are constructed here. Production invocation
// still fails closed in applyProduction().
export function createLiveWriteBoundary({plan,migrations,ledger,database,runId,io}){
 const sha=/^[a-f0-9]{40}$/,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 demand(ledger==="absent"&&plan?.baselineVersion===104&&plan.targetVersion===111&&sha.test(plan.base||"")&&sha.test(plan.candidate||"")&&uuid.test(database||"")&&/^[1-9][0-9]{0,19}$/.test(runId||""),"LIVE_WRITE_CONTEXT");
 const batches=approvedBatches(plan,migrations,ledger);
 demand(batches.length===7&&["gh","d1","recovery","assertBoundary"].every(k=>typeof io?.[k]==="function"),"LIVE_WRITE_IO");
 const lockRef="refs/tags/poppoo-db-release-attempt/0111-live";
 const root="/repos/rinseishirasu/poppoo-release-recovery/contents/";
 let stage="initial",next=0,busy=false,failed=false;
 const demandStage=s=>demand(!failed&&!busy&&stage===s,"LIVE_WRITE_STAGE");
 const once=async fn=>{demand(!failed&&!busy,"LIVE_WRITE_STOPPED");busy=true;try{return await fn();}catch(e){failed=true;throw e;}finally{busy=false;}};
 return Object.freeze({
  status:()=>({stage,next,failed,busy,productionAuthorized:false}),
  lock:()=>{demandStage("initial");return once(async()=>{
   await io.assertBoundary("normal",104);
   const r=await io.gh("/git/refs",{method:"POST",body:{ref:lockRef,sha:plan.candidate},label:"LIVE_LOCK"});
   demand(r?.ref===lockRef&&r.object?.type==="commit"&&r.object.sha===plan.candidate,"LIVE_LOCK_UNCONFIRMED");
   stage="locked";return r;
  });},
  recovery:(path,o={})=>{
   assertRecoveryRequest({path,method:o.method,body:o.body,candidate:plan.candidate,runId});
   if((o.method||"GET")==="GET")return io.recovery(path,o);
   const settings=path===root+"settings/"+plan.candidate+"/"+runId+".json";
   const approved=structuredClone(o);
   demandStage(settings?"locked":"maintenance-confirmed");
   return once(async()=>{
    await io.assertBoundary(settings?"normal":"drained",104);
    const r=await io.recovery(path,approved);
    demand(r?.content?.path===path.slice(root.length)&&sha.test(r.content.sha||"")&&sha.test(r.commit?.sha||""),"LIVE_RECOVERY_UNCONFIRMED");
    stage=settings?"settings-created":"checkpoint-created";return r;
   });
  },
  confirmMaintenance:()=>{demandStage("settings-created");return once(async()=>{
   await io.assertBoundary("settings-readback-and-drained",104);stage="maintenance-confirmed";
  });},
  confirmCheckpoint:()=>{demandStage("checkpoint-created");return once(async()=>{
   await io.assertBoundary("checkpoint-readback-and-drained",104);stage="migration";
  });},
  writeBatch:r=>{demandStage("migration");demand(next<batches.length,"LIVE_WRITE_BATCH_LIMIT");
   const batch=batches[next];
   demand(r&&Object.keys(r).length===3&&["path","method","body"].every(k=>Object.hasOwn(r,k)),"LIVE_WRITE_BATCH_SHAPE");
   assertExactBatch({database,path:r.path,method:r.method,body:r.body,approved:batch});
   return once(async()=>{
    await io.assertBoundary("migration-before",batch.version-1);
    next++;
    const result=await io.d1("/d1/database/"+database+"/query",{method:"POST",body:structuredClone(batch.body),label:"LIVE_APPROVED_MIGRATION"});
    assertBatchResults(result,batch);
    await io.assertBoundary("migration-after",batch.version);
    if(next===batches.length)stage="migrated";
    return result;
   });
  },
  publish:()=>{demandStage("migrated");return once(async()=>{
   await io.assertBoundary("candidate-maintenance",111);
   const r=await io.gh("/git/refs/heads/main",{method:"PATCH",body:{sha:plan.candidate,force:false},label:"LIVE_MAIN_FAST_FORWARD"});
   demand(r?.object?.sha===plan.candidate,"LIVE_PUBLISH_UNCONFIRMED");
   stage="published";return r;
  });}
 });
}

// Actual API connector for the read-only preflight. Credentials are supplied
// only by a trusted caller; no write methods or arbitrary URL are exposed.
export function createLiveReadTransports({account,database,controlDatabase,workerToken,d1Token,controlToken=d1Token,githubToken,requestJson=request}){
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 demand(/^[a-f0-9]{32}$/.test(account||"")&&uuid.test(database||"")&&uuid.test(controlDatabase||"")&&database!==controlDatabase&&[workerToken,d1Token,githubToken].every(t=>typeof t==="string"&&t.length>0)&&typeof requestJson==="function","LIVE_READ_CONTEXT");
 const wp="/workers/scripts/poppoo-member-portal",beta="/workers/workers/poppoo-member-portal";
 const cf=(token,path,o)=>requestJson("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+path,o);
 const get=path=>cf(workerToken,path,{method:"GET",label:"LIVE_WORKER_READ"});
 const inventory=async()=>{
  const snapshot=async()=>{
   const deployments=await get(wp+"/deployments"),ids=await readReleaseInventory(p=>{demand(releaseInventoryRead(p),"LIVE_READ_INVENTORY");return get(p);});
   const deployment=deployments?.deployments?.[0],v=deployment?.versions;
   demand(uuid.test(deployment?.id||"")&&v?.length===1&&v[0].percentage===100&&ids.includes(v[0].version_id),"LIVE_READ_ACTIVE_VERSION");
   return {deployment,ids,active:v[0].version_id};
  };
  const a=await snapshot(),b=await snapshot();
  demand(JSON.stringify(a)===JSON.stringify(b),"LIVE_READ_INVENTORY_DRIFT");
  return b;
 };
 return Object.freeze({
  db:(path,o={})=>{if(!(path==="/d1/database/"+database+"/query"&&o.method==="POST"&&Object.keys(o.body||{}).join(",")==="sql"&&[liveCountsSql,liveReservedSql].includes(o.body.sql)))assertDbRead({path,method:o.method,body:o.body,id:database});return cf(path===wp+"/settings"?workerToken:d1Token,path,o);},
  control:(path,o={})=>{assertControlRead(path,o,controlDatabase);return cf(controlToken,path,o);},
  workerSnapshot:async()=>{
   const before=await inventory();
   const settings=await get(wp+"/settings"),legacy=await get(wp+"/versions/"+before.active),detail=await get(beta+"/versions/"+before.active+"?include=modules"),cron=await get(wp+"/schedules");
   demand(legacy?.id===before.active&&detail?.id===before.active&&Array.isArray(settings?.bindings)&&Array.isArray(legacy.resources?.bindings)&&Array.isArray(detail.bindings)&&Array.isArray(detail.modules)&&Array.isArray(cron?.schedules)&&cron.schedules.length>0&&cron.schedules.every(s=>typeof s.cron==="string"),"LIVE_READ_WORKER_SHAPE");
   const after=await inventory();demand(JSON.stringify(before)===JSON.stringify(after),"LIVE_READ_WORKER_DRIFT");
   return {version:before.active,settings,legacy,detail,cron};
  },
  githubRefs:async()=>({
   main:(await requestJson("https://api.github.com",githubToken,"/repos/rinseishirasu/poppoo-official/git/ref/heads/main",{method:"GET",label:"LIVE_GITHUB_READ"})).object?.sha,
   candidate:(await requestJson("https://api.github.com",githubToken,"/repos/rinseishirasu/poppoo-official/git/ref/heads/"+branch,{method:"GET",label:"LIVE_GITHUB_READ"})).object?.sha
  })
 });
}

// Scoped API construction only. The trusted CLI still does not call this
// factory; no production write is authorized by importing the module.
export function createLiveScopedWriteApi({account,database,controlDatabase,workerToken,d1Token,githubToken,recoveryToken,plan,migrations,ledger,runId,assertBoundary,requestJson=request}){
 const credentials=[workerToken,d1Token,githubToken,recoveryToken];
 demand(credentials.every(t=>typeof t==="string"&&t.length>0)&&new Set(credentials).size===4&&typeof assertBoundary==="function","LIVE_WRITE_SEPARATE_CREDENTIALS");
 const pinnedPlan=structuredClone(plan),pinnedMigrations=structuredClone(migrations);
 const reads=createLiveReadTransports({account,database,controlDatabase,workerToken,d1Token,githubToken,requestJson});
 const ghRoot="/repos/rinseishirasu/poppoo-official";
 const lockRef="refs/tags/poppoo-db-release-attempt/0111-live";
 const exact=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const cfRoot="/accounts/"+account;
 const approved=approvedBatches(pinnedPlan,pinnedMigrations,ledger);
 let submitted=0;
 const boundary=createLiveWriteBoundary({plan:pinnedPlan,migrations:pinnedMigrations,ledger,database,runId,io:{
  assertBoundary:async(stage,version)=>{
   const refs=await reads.githubRefs();
   demand(refs.main===pinnedPlan.base&&refs.candidate===pinnedPlan.candidate,"LIVE_WRITE_REF_DRIFT");
   await assertBoundary(stage,version);
   const after=await reads.githubRefs();
   demand(after.main===refs.main&&after.candidate===refs.candidate,"LIVE_WRITE_REF_DRIFT");
  },
  gh:(path,o)=>{
   demand((path==="/git/refs"&&o.method==="POST"&&exact(o.body,{ref:lockRef,sha:pinnedPlan.candidate}))||(path==="/git/refs/heads/main"&&o.method==="PATCH"&&exact(o.body,{sha:pinnedPlan.candidate,force:false})),"LIVE_WRITE_GITHUB_SCOPE");
   return requestJson("https://api.github.com",githubToken,ghRoot+path,o);
  },
  recovery:(path,o)=>{
   assertRecoveryRequest({path,method:o.method,body:o.body,candidate:pinnedPlan.candidate,runId});
   return requestJson("https://api.github.com",recoveryToken,path,o);
  },
  d1:(path,o)=>{
   demand(submitted<approved.length,"LIVE_WRITE_API_BATCH_LIMIT");
   assertExactBatch({database,path,method:o.method,body:o.body,approved:approved[submitted]});
   const body=structuredClone(approved[submitted++].body);
   return requestJson("https://api.cloudflare.com/client/v4",d1Token,cfRoot+"/d1/database/"+database+"/query",{method:"POST",body,label:"LIVE_APPROVED_MIGRATION"});
  }
 }});
 return boundary;
}

// Worker transition connector. Only the reviewed detached trial can create
// and deploy a version. No direct PATCH/PUT, delete, retry or rollback path.
export function createLiveWorkerApi({account,workerToken,authorize,readHealth,requestJson=request}){
 demand(/^[a-f0-9]{32}$/.test(account||"")&&typeof workerToken==="string"&&workerToken.length>0&&typeof authorize==="function"&&typeof readHealth==="function"&&typeof requestJson==="function","LIVE_WORKER_API_CONTEXT");
 const wp="/workers/scripts/poppoo-member-portal",beta="/workers/workers/poppoo-member-portal";
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 const call=(path,o)=>requestJson("https://api.cloudflare.com/client/v4",workerToken,"/accounts/"+account+path,o);
 const get=path=>call(path,{method:"GET",label:"LIVE_WORKER_READ"});
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const snapshot=async()=>{
  const deployment=(await get(wp+"/deployments"))?.deployments?.[0];
  const versionIds=await readReleaseInventory(p=>{demand(releaseInventoryRead(p),"LIVE_WORKER_INVENTORY_SCOPE");return get(p);});
  const v=deployment?.versions;
  demand(uuid.test(deployment?.id||"")&&v?.length===1&&v[0].percentage===100&&versionIds.includes(v[0].version_id),"LIVE_WORKER_ACTIVE");
  return {deployment,versionIds};
 };
 const readLive=async()=>{const a=await snapshot(),b=await snapshot();demand(same(a,b),"LIVE_WORKER_LIVE_DRIFT");return b;};
 let phaseIndex=0,active=null,busy=false,stopped=false;
 const order=["maintenance","candidate","exit"];
 const transition=async(phase,input)=>{
  demand(!busy&&!stopped&&order[phaseIndex]===phase,"LIVE_WORKER_PHASE_ORDER");
  busy=true;
  try{
   const {matchesHealth,matchesBefore,matchesAfter,sleep,...raw}=input;
   const args=structuredClone(raw),version=args.version;
   demand(uuid.test(version||"")&&(active===null||active===version),"LIVE_WORKER_SOURCE_VERSION");
   const initial=await readLive();
   demand(initial.deployment.versions[0].version_id===version,"LIVE_WORKER_SOURCE_VERSION");
   let created=null,step=0;
   const check=async action=>{
    demand(await authorize({phase,step:action,version,...(created?{newVersion:created}:{})})===true,"LIVE_WORKER_AUTHORIZATION");
   };
   const io={
    readLive,readHealth,matchesHealth,matchesBefore,matchesAfter,sleep,
    authorize:async()=>{}, // Actual authorization is enforced at the mutation boundary below.
    readVersion:id=>{demand(id===version||id===created,"LIVE_WORKER_VERSION_READ_SCOPE");return get(beta+"/versions/"+id+"?include=modules");},
    createVersion:async(body,options)=>{
     demand(step===0&&same(options,{deploy:false}),"LIVE_WORKER_CREATE_SCOPE");
     await check("create");
     demand(same(await readLive(),initial),"LIVE_WORKER_PRECREATE_DRIFT");
     step=1;
     const result=await call(beta+"/versions?deploy=false",{method:"POST",body,label:"LIVE_WORKER_CREATE"});
     demand(uuid.test(result?.id||"")&&!initial.versionIds.includes(result.id),"LIVE_WORKER_CREATE_UNCONFIRMED");
     created=result.id;return result;
    },
    deployVersion:async body=>{
     demand(step===1&&created&&same(body,{strategy:"percentage",versions:[{version_id:created,percentage:100}]}),"LIVE_WORKER_DEPLOY_SCOPE");
     await check("deploy");
     const now=await readLive();
     demand(same(now.deployment,initial.deployment)&&same([...now.versionIds].sort(),[...initial.versionIds,created].sort()),"LIVE_WORKER_PREDEPLOY_DRIFT");
     step=2;return call(wp+"/deployments",{method:"POST",body,label:"LIVE_WORKER_DEPLOY"});
    }
   };
   const run=phase==="maintenance"?makeLiveDetachedMaintenanceTrial({...args,activeVersion:version,io}):makeDetachedFollowupTrial({...args,phase,io});
   const result=await run();
   demand(step===2&&result.version===created,"LIVE_WORKER_RESULT");
   active=result.version;phaseIndex++;return result;
  }catch(e){stopped=true;throw e;}finally{busy=false;}
 };
 return Object.freeze({transition,status:()=>({completed:phaseIndex,stopped,busy,productionAuthorized:false})});
}

// Integrate the scoped API boundaries, durable recovery and retained-eight
// barrier into one one-shot coordinator. The CLI intentionally remains frozen:
// the caller's live-state proof and the exact bootstrap still require review.
export function createLiveReleaseCoordinator({connection,plan,migrations,ledger,runId,key,repositoryId,checks,requestJson=request}){
 const {account,database,controlDatabase,workerToken,d1Token,controlToken=d1Token,githubToken,recoveryToken}=connection;
 const pinnedPlan=structuredClone(plan),pending=structuredClone(migrations);
 demand(["assertState","assertStrictGateDeployed","assertIdle","assertIntegrity","normalSettings","workerInput","readHealth","waitPages","assertFinalHealth"].every(k=>typeof checks?.[k]==="function"),"LIVE_COORDINATOR_CHECKS");
 const read=createLiveReadTransports({...connection,requestJson});
 const controlPath="/d1/database/"+controlDatabase+"/query";
 const control=createRetainedEightControl({control:controlDatabase,database,mode:"apply",runId,cf:(path,o={})=>{
  if(path===controlPath&&o.method==="POST"&&[retainedControlSql.close,retainedControlSql.open].includes(o.body?.sql)){
   const p=o.body.params;
   demand(Object.keys(o.body).sort().join(",")==="params,sql"&&Array.isArray(p)&&p.length===3&&(o.body.sql===retainedControlSql.close?p[0]===runId:p[1]===runId),"LIVE_COORDINATOR_CONTROL_SCOPE");
   return requestJson("https://api.cloudflare.com/client/v4",controlToken,"/accounts/"+account+path,o);
  }
  return read.control(path,o);
 }});
 let used=false,epoch=null,proof=null,settingsReceipt=null,checkpointReceipt=null,pages=null;
 const schemaFor=v=>v===104?pinnedPlan.baselineSchemaSha256:pinnedPlan.steps.find(s=>s.version===v)?.schemaSha256;
 const state=async(phase,version)=>{
  const schema=schemaFor(version);demand(typeof schema==="string","LIVE_COORDINATOR_SCHEMA");
  await checks.assertState({phase,schema,version,ledger});
 };
 const open=async()=>{
  const s=await control.status();
  demand(s.owner===null&&s.retained===8&&(epoch===null||s.epoch===epoch),"LIVE_COORDINATOR_OPEN_DRIFT");
  return s;
 };
 const drained=async()=>{
  demand(proof&&proof.epoch===epoch+1,"LIVE_COORDINATOR_CONTROL_PROOF");
  const s=await control.verify(proof);
  demand(s.closed===true&&s.active===0&&s.retained===8&&s.owner===runId,"LIVE_COORDINATOR_DRAIN");
 };
 const receipt=r=>r?.durable===true&&r.verified===true&&/^[a-f0-9]{64}$/.test(r.digest||"");
 const assertBoundary=async(stage,version)=>{
  if(stage==="normal"){await open();await state("normal",version);return;}
  if(stage==="settings-readback-and-drained")demand(receipt(settingsReceipt),"LIVE_COORDINATOR_SETTINGS");
  if(["checkpoint-readback-and-drained","migration-before","migration-after","candidate-maintenance"].includes(stage))demand(receipt(checkpointReceipt),"LIVE_COORDINATOR_CHECKPOINT");
  await drained();await state("maintenance",version);await checks.assertIdle();await checks.assertIntegrity();
 };
 const writer=createLiveScopedWriteApi({...connection,plan:pinnedPlan,migrations:pending,ledger,runId,assertBoundary,requestJson});
 const worker=createLiveWorkerApi({account,workerToken,requestJson,readHealth:checks.readHealth,authorize:async({phase})=>{
  const refs=await read.githubRefs();
  demand(refs.candidate===pinnedPlan.candidate&&refs.main===(phase==="exit"?pinnedPlan.candidate:pinnedPlan.base),"LIVE_COORDINATOR_REF_DRIFT");
  if(phase==="maintenance"){
   demand(writer.status().stage==="settings-created"&&receipt(settingsReceipt),"LIVE_COORDINATOR_SETTINGS");
   await open();await state("normal",104);
  }else{
   demand(receipt(checkpointReceipt)&&writer.status().stage===(phase==="candidate"?"migrated":"published"),"LIVE_COORDINATOR_WORKER_STAGE");
   if(phase==="exit")demand(pages?.head===pinnedPlan.candidate&&Number.isSafeInteger(pages.runId),"LIVE_COORDINATOR_PAGES");
   await drained();await state("maintenance",111);await checks.assertIdle();await checks.assertIntegrity();
  }
  return true;
 }});
 const recovery={runId,key,repositoryId,gh:(p,o)=>writer.recovery(p,o)};
 const transition=async phase=>{const result=await worker.transition(phase,await checks.workerInput(phase));await checks.transitionConfirmed?.(phase,result);return result;};
 return async()=>{
  demand(!used,"LIVE_COORDINATOR_ALREADY_ATTEMPTED");used=true;
  await verifyRecoveryAccess(recovery);
  epoch=(await open()).epoch;
  const io={
   log:(...args)=>checks.log?.(...args),
   assertState:async s=>{demand(s.schema===schemaFor(s.version)&&s.ledger===ledger,"LIVE_COORDINATOR_EXEC_STATE");await state(s.phase,s.version);},
   assertStrictGateDeployed:checks.assertStrictGateDeployed,assertIdle:checks.assertIdle,
   acquireLock:()=>writer.lock(),
   enterMaintenance:async()=>{
    const point=await checks.normalSettings();
    demand(point?.database===database&&point.base===pinnedPlan.base&&point.candidate===pinnedPlan.candidate,"LIVE_COORDINATOR_SETTINGS_SCOPE");
    settingsReceipt=await persistSettings({...recovery,point});
    demand(receipt(settingsReceipt),"LIVE_COORDINATOR_SETTINGS");
    await transition("maintenance");
   },
   assertMaintenance:async()=>{demand(worker.status().completed===1,"LIVE_COORDINATOR_MAINTENANCE");},
   drainWriters:async()=>{
    proof=await control.close(runId);demand(proof.epoch===epoch+1,"LIVE_COORDINATOR_EPOCH");
    await waitForDrain({barrier:control,proof});
    await writer.confirmMaintenance();
   },
   getRecoveryPoint:async()=>{
    await drained();
    const point=await read.db("/d1/database/"+database+"/time_travel/bookmark",{label:"LIVE_RECOVERY_BOOKMARK"});
    return {bookmark:validateBookmark(point),checkedAt:new Date().toISOString()};
   },
   persistRecoveryPoint:async point=>{
    checkpointReceipt=await persistCheckpoint({...recovery,point});
    demand(receipt(checkpointReceipt),"LIVE_COORDINATOR_CHECKPOINT");await writer.confirmCheckpoint();return checkpointReceipt;
   },
   writeBatch:r=>writer.writeBatch(r),assertIntegrity:checks.assertIntegrity
  };
  const result=await executeMigrations({mode:"apply",enabled:true,paused:true,plan:pinnedPlan,migrations:pending,ledger,database,io});
  demand(result.status==="migrated-maintenance-held"&&result.writes===7,"LIVE_COORDINATOR_MIGRATIONS");
  await transition("candidate");await state("maintenance",111);await drained();
  await writer.publish();
  pages=await checks.waitPages(pinnedPlan.candidate);
  demand(pages?.head===pinnedPlan.candidate&&Number.isSafeInteger(pages.runId)&&pages.runId>0,"LIVE_COORDINATOR_PAGES");
  await transition("exit");
  await state("normal",111);await drained();
  await control.open(proof);
  const final=await control.status();
  demand(final.owner===null&&final.epoch===proof.epoch&&final.retained===8,"LIVE_COORDINATOR_REOPEN");
  await checks.assertFinalHealth();
  return {status:"coordinated",target:111,batches:7,pagesRunId:pages.runId,retained:8};
 };
}

// Fixed, reviewed SELECTs also used by the existing release adapter.
const liveCountsSql="SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status";
const liveReservedSql="SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'";
const hash=s=>createHash("sha256").update(s).digest("hex");
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// The legacy bindingDigest excludes five flags, not all six release controls.
// Compare non-control bindings independently from the normal/strict snapshot.
const liveBindingDigest=b=>bindingDigest(b.filter(x=>!Object.hasOwn(strictControls,x.name)));
const normalControlSet=c=>c&&Object.keys(c).length===6&&Object.keys(strictControls).every(k=>["true","false"].includes(c[k]))&&c.PORTAL_MAINTENANCE==="false"&&c.PORTAL_PRODUCTION_ENABLED==="true"&&c.PORTAL_PUBLICATION_ENABLED==="true"&&c.PORTAL_TEST_MODE==="false"&&c.PORTAL_RECOVERY_ENABLED==="false";
const sameControlSet=(a,b)=>a&&b&&Object.keys(a).length===6&&Object.keys(b).length===6&&Object.keys(strictControls).every(k=>a[k]===b[k]);
const liveModulesProof=modules=>{
 demand(Array.isArray(modules)&&modules.length>=1&&modules.length<=100,"LIVE_STATE_MODULES");
 const list=modules.map(m=>{
  demand(/^(?:index\.js|[a-z0-9-]+\.mjs)$/.test(m.name||"")&&m.content_type==="application/javascript+module"&&typeof m.content_base64==="string","LIVE_STATE_MODULE_SHAPE");
  const bytes=Buffer.from(m.content_base64,"base64");
  demand(bytes.length>0&&bytes.toString("base64")===m.content_base64,"LIVE_STATE_MODULE_ENCODING");
  return [m.name,hash(bytes)];
 }).sort((a,b)=>a[0].localeCompare(b[0]));
 demand(new Set(list.map(m=>m[0])).size===list.length&&list.some(m=>m[0]==="index.js"),"LIVE_STATE_MODULE_INVENTORY");
 return list;
};
export function loadLiveReviewedModules(ref,readGit=git,readSource=source){
 demand(/^[a-f0-9]{40}$/.test(ref||""),"LIVE_STATE_MODULE_REF");
 const paths=readGit("ls-tree","-r","--name-only",ref,"portal-worker").split("\n").filter(p=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(p));
 demand(paths.length>=20&&paths.length<=100,"LIVE_STATE_REVIEWED_MODULES");
 const modules=paths.map(p=>{
  demand(readGit("ls-tree",ref,"--",p).startsWith("100644 blob "),"LIVE_STATE_MODULE_MODE");
  return {name:p.split("/").pop(),content_type:"application/javascript+module",content_base64:Buffer.from(readSource(ref,p),"utf8").toString("base64")};
 });
 liveModulesProof(modules);return modules;
}
export async function prepareLiveStateChecks({connection,plan,readHealth=health,requestJson=request,readGit=git,readSource=source,probeGate=async()=>{
 for(const p of ["/","/admin","/cms/events","/account"]){
  const r=await fetch("https://poppoo-member-portal.rinsei-shirasu.workers.dev"+p,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000)});
  if(r.status!==503||(await r.json()).dbReleaseGateActive!==true)return false;
 }
 return true;
}}){
 const {database,controlDatabase,githubToken}=connection;
 const read=createLiveReadTransports({...connection,requestJson}),base=plan.base,candidate=plan.candidate;
 demand(plan.baselineVersion===104&&plan.targetVersion===111,"LIVE_STATE_SCOPE");
 const oldModules=loadLiveReviewedModules(base,readGit,readSource),newModules=loadLiveReviewedModules(candidate,readGit,readSource);
 const oldProof=liveModulesProof(oldModules),newProof=liveModulesProof(newModules);
 demand(!eq(oldProof,newProof),"LIVE_STATE_CODE_UNCHANGED");
 const path="/d1/database/"+database;
 const rows=async sql=>{
  const r=await read.db(path+"/query",{method:"POST",body:{sql},label:"LIVE_STATE_SELECT"});
  demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&Array.isArray(r[0].results),"LIVE_STATE_PRIMARY");
  return r[0].results;
 };
 const initial=await read.workerSnapshot(),baseline=initial.detail.bindings,normal=controlSnapshot(baseline);
 const checkBindings=(bindings,expected)=>{
  assertControlBinding(bindings,controlDatabase,database);
  demand(Array.isArray(bindings)&&bindings.length===baseline.length&&new Set(bindings.map(b=>b.name)).size===bindings.length&&bindings.filter(b=>b.type==="send_email"||b.name==="POPPOO_MAIL_SENDER").length===1&&bindings.some(isPortalSender)&&liveBindingDigest(bindings)===liveBindingDigest(baseline)&&sameControlSet(controlSnapshot(bindings),expected),"LIVE_STATE_BINDINGS");
 };
 demand(normalControlSet(normal)&&eq(liveModulesProof(initial.detail.modules),oldProof),"LIVE_STATE_INITIAL_WORKER");
 checkBindings(initial.settings.bindings,normal);checkBindings(initial.legacy.resources.bindings,normal);checkBindings(baseline,normal);
 const cron=x=>hash(JSON.stringify(x.schedules.map(s=>s.cron).sort()));
 const cronDigest=cron(initial.cron),counts=await rows(liveCountsSql);
 let activeVersion=initial.version,activeRevision="renewal-hotfix22",activeModules=oldModules,stage="normal";
 const matches=(h,strict,revision,closed)=>h?.ok===true&&h.hotfixRevision===revision&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.dbReleaseGateVersion===1&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseGateActive===strict&&h.dbReleaseTrackingClosed===closed&&(strict?(h.maintenanceEnabled===true&&h.productionEnabled===false&&h.publicationEnabled===false&&h.discordEnabled===false):normalHealth(h,normal));
 const assertIntegrity=async()=>{
  demand((await rows("PRAGMA foreign_key_check")).length===0&&eq(await rows(liveCountsSql),counts)&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"LIVE_STATE_INTEGRITY");
 };
 const assertIdle=async()=>{await ensureNotBusy(rows);demand((await rows(liveReservedSql))[0]?.n===0,"LIVE_STATE_MEDIA_BUSY");};
 const snapshot=async strict=>{
  const x=await read.workerSnapshot();
  demand(x.version===activeVersion&&cron(x.cron)===cronDigest&&eq(liveModulesProof(x.detail.modules),liveModulesProof(activeModules)),"LIVE_STATE_WORKER_DRIFT");
  checkBindings(x.detail.bindings,strict?strictControls:normal);
  checkBindings(x.legacy.resources.bindings,strict?strictControls:normal);
  return x;
 };
 const assertState=async ({phase,schema,version,ledger})=>{
  demand(["normal","maintenance"].includes(phase)&&ledger==="absent"&&Number.isInteger(version)&&version>=104&&version<=111,"LIVE_STATE_CONTEXT");
  const strict=phase==="maintenance",closed=stage!=="normal";
  const meta=await read.db(path,{label:"LIVE_STATE_DB_TARGET"});
  demand(meta?.uuid===database&&meta.name==="poppoo-member-portal"&&meta.version==="production","LIVE_STATE_DB_TARGET");
  await snapshot(strict);
  demand(matches(await readHealth(),strict,activeRevision,closed),"LIVE_STATE_HEALTH");
  if(strict)demand(await probeGate()===true,"LIVE_STATE_GATE_PROBE");
  demand(hash(signature(await rows(schemaSql)))===schema&&(await rows("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")).length===0,"LIVE_STATE_SCHEMA_LEDGER");
  await assertIntegrity();
 };
 const checks={
  readHealth,assertState,assertIdle,assertIntegrity,
  assertStrictGateDeployed:async()=>{demand(matches(await readHealth(),false,"renewal-hotfix22",false),"LIVE_STATE_BASE_HEALTH");},
  normalSettings:async()=>{
   await snapshot(false);demand(matches(await readHealth(),false,activeRevision,false),"LIVE_STATE_BASE_HEALTH");
   return {database,base,candidate,workerVersion:activeVersion,bindingDigest:liveBindingDigest(baseline),cronDigest,controls:normal,checkedAt:new Date().toISOString()};
  },
  workerInput:async phase=>{
   const x=await snapshot(phase!=="maintenance");
   if(phase==="maintenance"){
    checkBindings(x.settings.bindings,normal);
    return {version:x.version,stored:x.settings.bindings,legacyDetail:x.legacy,betaDetail:x.detail,reviewedModules:oldModules,matchesHealth:(h,strict)=>matches(h,strict,"renewal-hotfix22",false)};
   }
   const revision=phase==="candidate"?"renewal-hotfix22":"renewal-hotfix23";
   return {version:x.version,detail:x.detail,baseline,normal,sourceModules:activeModules,targetModules:newModules,matchesBefore:h=>matches(h,true,revision,true),matchesAfter:h=>matches(h,phase!=="exit","renewal-hotfix23",true)};
  },
  transitionConfirmed:async(phase,result)=>{
   activeVersion=result.version;
   if(phase!=="maintenance"){activeRevision="renewal-hotfix23";activeModules=newModules;}
   stage=phase;
   await snapshot(phase!=="exit");
  },
  waitPages:async sha=>{
   demand(sha===candidate,"LIVE_STATE_PAGES_SCOPE");
   const gh=(p,o)=>requestJson("https://api.github.com",githubToken,"/repos/rinseishirasu/poppoo-official"+p,o);
   const main=async()=>(await read.githubRefs()).main;
   const result=await waitPublished(gh,main,sha);
   demand(result.head===candidate&&await main()===candidate,"LIVE_STATE_PAGES_DRIFT");return result;
  },
  assertFinalHealth:async()=>{
   demand(stage==="exit"&&activeRevision==="renewal-hotfix23","LIVE_STATE_FINAL_STAGE");
   await snapshot(false);
   demand(matches(await readHealth(),false,activeRevision,false),"LIVE_STATE_FINAL_HEALTH");
   demand(hash(signature(await rows(schemaSql)))===plan.targetSchemaSha256,"LIVE_STATE_FINAL_SCHEMA");
   await assertIntegrity();
  }
 };
 await checks.assertState({phase:"normal",schema:plan.baselineSchemaSha256,version:104,ledger:"absent"});await checks.assertIdle();
 return Object.freeze(checks);
}

// Trusted workflow connection: credential validation and live read-only
// preflight. APPLY remains deliberately disabled until exact main bootstrap
// and the complete current candidate are certified.
export function liveConnection(e){
 const tokens=[e.DB_WORKER_TOKEN,e.DB_D1_TOKEN,e.DB_CONTROL_TOKEN,e.RELEASE_GITHUB_TOKEN,e.DB_RECOVERY_TOKEN];
 demand(tokens.every(t=>typeof t==="string"&&t.length>0&&t.trim()===t)&&new Set(tokens).size===5,"LIVE_CREDENTIALS_SEPARATE");
 demand(/^[a-f0-9]{64}$/i.test(e.DB_RECOVERY_KEY||"")&&/^[1-9][0-9]*$/.test(e.DB_RECOVERY_REPOSITORY_ID||"")&&Number.isSafeInteger(Number(e.DB_RECOVERY_REPOSITORY_ID)),"LIVE_CREDENTIALS_RECOVERY");
 return {account:e.CLOUDFLARE_ACCOUNT_ID,database:e.POPPOO_D1_DATABASE_ID,controlDatabase:e.POPPOO_RELEASE_CONTROL_DB_ID,workerToken:tokens[0],d1Token:tokens[1],controlToken:tokens[2],githubToken:tokens[3],recoveryToken:tokens[4]};
}
export async function prepareTrustedLiveExecution({e,base,candidate,admission,requestJson=createCloudflareRequestGuard().requestJson}){
 assertInvocation(e,candidate);
 demand(e.GITHUB_SHA===base&&admission?.base===base&&admission.candidate===candidate&&admission.applyAuthorized===false,"LIVE_TRUSTED_ADMISSION");
 const connection=liveConnection(e),plan=planFromGit(base,candidate);
 const read=createLiveReadTransports({...connection,requestJson});
 const control=createRetainedEightControl({control:connection.controlDatabase,database:connection.database,mode:"plan",runId:e.GITHUB_RUN_ID,cf:read.control});
 const before=await control.status();
 demand(before.owner===null&&before.retained===8,"LIVE_TRUSTED_CONTROL");
 await prepareLiveStateChecks({connection,plan,requestJson});
 await verifyRecoveryAccess({key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),gh:(p,o)=>{
  demand(p==="/repos/rinseishirasu/poppoo-release-recovery"&&o.method==="GET"&&o.body===undefined,"LIVE_TRUSTED_RECOVERY_READ");
  return requestJson("https://api.github.com",connection.recoveryToken,p,o);
 }});
 const after=await control.status(),refs=await read.githubRefs();
 demand(after.owner===null&&after.retained===8&&after.epoch===before.epoch&&refs.main===base&&refs.candidate===candidate,"LIVE_TRUSTED_DRIFT");
 return {base,candidate,baseline:104,target:111,retained:8,liveWrites:0,applyAuthorized:false};
}

// Successful real production preflight, pinned to the exact reviewed main and
// application candidate. It is necessary but not sufficient to authorize APPLY.
export const livePreflightCertificate=Object.freeze({base:"35a301d53fa815c48c97984c5935bfcb29bc06e3",candidate:"67f426ae7d02e62edf6973b42f977b842dffbd44",runId:49086663374,number:22,jobId:150993562319});
export async function verifyLivePreflightCertificate(read,base,candidate,readGit=git){
 const c=livePreflightCertificate;
 demand(readGit("merge-base",c.base,base)===c.base&&readGit("merge-base",c.candidate,candidate)===c.candidate,"LIVE_APPLY_PREFLIGHT_ANCESTRY");
 const allowed=new Set(admissionControls);
 const changed=(a,b)=>readGit("diff","--name-only","--no-renames",a,b).split("\n").filter(Boolean);
 demand(changed(c.base,base).every(p=>allowed.has(p))&&changed(c.candidate,candidate).every(p=>allowed.has(p)),"LIVE_APPLY_PREFLIGHT_DRIFT");
 const r=await read("/actions/runs/"+c.runId);
 demand(r?.id===c.runId&&r.run_number===c.number&&r.head_sha===c.base&&r.head_branch==="main"&&r.path===".github/workflows/production-live-apply.yml"&&r.event==="workflow_dispatch"&&r.run_attempt===1&&r.status==="completed"&&r.conclusion==="success","LIVE_APPLY_PREFLIGHT_RUN");
 const j=(await read("/actions/runs/"+c.runId+"/jobs")).jobs?.find(x=>x.id===c.jobId&&x.name==="admission"&&x.status==="completed"&&x.conclusion==="success");
 demand(["LIVE admission safety tests","LIVE full production read-only preflight"].every(n=>j?.steps?.some(s=>s.name===n&&s.status==="completed"&&s.conclusion==="success")),"LIVE_APPLY_PREFLIGHT_JOB");
 return true;
}
export function assertLiveApplyInvocation(e,candidate){
 assertInvocation(e,candidate);
 demand(e.DB_RELEASE_ENABLED==="true"&&e.LIVE_APPLY_CONFIRMATION==="APPLY LIVE 0111"&&e.GITHUB_WORKFLOW_REF==="rinseishirasu/poppoo-official/.github/workflows/production-live-apply.yml@refs/heads/main","LIVE_APPLY_EXPLICIT_AUTHORIZATION");
}
export async function executeCertifiedLiveRelease({e,base,candidate,read}){
 assertLiveApplyInvocation(e,candidate);
 demand(e.GITHUB_SHA===base&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"LIVE_APPLY_TRUSTED_CHECKOUT");
 // Freshly verify every prerequisite in the same execution, never trust a
 // caller-provided admission object or execute code from the candidate tree.
 const admission=await prepareLiveAdmission({base,candidate,read});
 await verifyLivePreflightCertificate(read,base,candidate);
 const guard=createCloudflareRequestGuard(),requestJson=guard.requestJson;
 await prepareTrustedLiveExecution({e,base,candidate,admission,requestJson});
 const connection=liveConnection(e),plan=planFromGit(base,candidate);
 const load=ref=>inventory(git("ls-tree","-r","--name-only",ref,"portal-worker/migrations").split("\n"),p=>{
  demand(git("ls-tree",ref,"--",p).startsWith("100644 blob "),"LIVE_APPLY_MIGRATION_MODE");
  return source(ref,p);
 });
 const migrations=pendingMigrations(load(base),load(candidate));
 demand(migrations.length===7,"LIVE_APPLY_MIGRATIONS");
 approvedBatches(plan,migrations,"absent");
 const state=await prepareLiveStateChecks({connection,plan,requestJson});
 const checks={...state,log:(event,data)=>console.log(event,data?JSON.stringify(data):"")};
 const run=createLiveReleaseCoordinator({connection,plan,migrations,ledger:"absent",runId:e.GITHUB_RUN_ID,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),checks,requestJson});
 return run();
}
