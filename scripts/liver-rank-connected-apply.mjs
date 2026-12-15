// LR10-C2e: connect reviewed adapters; deliberately not wired to the frozen CLI.
// All network access is explicit injection. No environment credential loading.
import {createHash} from "node:crypto";
import {createLiveReadTransports,loadLiveReviewedModules} from "./live-production-apply.mjs";
import {compareFailedRankSnapshot} from "./liver-rank-failed-attempt-review.mjs";
import {createRankScopedTransport} from "./liver-rank-scoped-transport.mjs";
import {createRankWorkerTransition,rankTransitionHealth,assertRankFlagsDormant} from "./liver-rank-worker-transition.mjs";
import {createRankStateChecks} from "./liver-rank-state-checks.mjs";
import {createRankReleaseRehearsal} from "./liver-rank-apply-rehearsal.mjs";
import {createRetainedEightControl,retainedControlSql,waitForDrain,assertControlBinding} from "./db-release-control.mjs";
import {persistSettings,persistCheckpoint,verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {validateBookmark} from "./db-release-inspect.mjs";
import {validateRankBatches} from "./liver-rank-apply-preflight.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {bindingDigest,isPortalSender,waitPublished} from "./release-renewal.mjs";
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const hash=s=>createHash("sha256").update(s).digest("hex");
const digest=b=>bindingDigest(b.filter(x=>!Object.hasOwn(strictControls,x.name)));
const durable=r=>r?.durable===true&&r.verified===true&&/^[a-f0-9]{64}$/.test(r.digest||"");
const repo="/repos/rinseishirasu/poppoo-official",recoveryRepo="/repos/rinseishirasu/poppoo-release-recovery";
export function rankWritePhase({action,phase,version,closed,settings,checkpoint,pages}){
 if(action==="lock")return phase==="normal"&&version===111&&!closed;
 if(action==="recovery")return ["normal","maintenance"].includes(phase);
 if(action==="close")return phase==="maintenance"&&version===111&&!closed&&durable(settings);
 if(action==="batch")return phase==="maintenance"&&[111,112].includes(version)&&closed&&durable(settings)&&durable(checkpoint);
 if(action==="publish")return phase==="candidate"&&version===113&&closed&&durable(checkpoint);
 if(action==="open")return phase==="exit"&&version===113&&closed&&pages===true&&durable(checkpoint);
 return false;
}
export async function createRankConnectedApply({admission,connection,migrations,inspection,runId,key,repositoryId,requestJson,readHealth,probeGate,readEvidence,readGit,readSource,log=()=>{},attempt=1,priorRecord=null}){
 demand(admission?.applyAuthorized===false&&admission.liveWrites===0&&admission.base===admission.plan?.base&&admission.candidate===admission.plan?.candidate&&admission.certificate?.base===admission.base&&admission.certificate?.candidate===admission.candidate,"RANK_CONNECTED_ADMISSION");
 demand([requestJson,readHealth,probeGate,readEvidence].every(f=>typeof f==="function"),"RANK_CONNECTED_EXPLICIT_IO");
 const plan=structuredClone(admission.plan),certificate=structuredClone(admission.certificate),{database,controlDatabase,githubToken,recoveryToken}=connection;
 validateRankBatches(plan,migrations,inspection,certificate);
 const read=createLiveReadTransports({...connection,requestJson});
 const gh=(p,o={})=>requestJson("https://api.github.com",githubToken,repo+p,o);
 const refs=async ({main,candidate})=>{
  demand((await gh("/git/ref/heads/main")).object?.sha===main&&(await gh("/git/ref/heads/feature/liver-rank-update")).object?.sha===candidate,"RANK_CONNECTED_REFS");
 };
 const initial=await read.workerSnapshot(),baseline=initial.detail.bindings,normal=controlSnapshot(baseline);
 const proof=modules=>JSON.stringify(modules.map(m=>[m.name,m.content_type,m.content_base64]).sort((a,b)=>a[0].localeCompare(b[0])));
 demand(proof(initial.detail.modules)===proof(loadLiveReviewedModules(plan.base,readGit,readSource)),"RANK_CONNECTED_INITIAL_MODULES");
 assertControlBinding(baseline,controlDatabase,database);assertRankFlagsDormant(baseline);
 demand(baseline.filter(b=>b.type==="send_email"||b.name==="POPPOO_MAIL_SENDER").length===1&&baseline.some(isPortalSender)&&normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true","RANK_CONNECTED_SETTINGS");
 const cron=x=>hash(JSON.stringify(x.schedules.map(s=>s.cron).sort()));
 let phase="normal",version=111,closed=false,active=initial.version,settings=null,checkpoint=null,pages=false;
 const checkBindings=(b,expected,code)=>{
  assertControlBinding(b,controlDatabase,database);assertRankFlagsDormant(b);
  demand(b.length===baseline.length&&new Set(b.map(i=>i.name)).size===b.length&&digest(b)===digest(baseline)&&Object.keys(strictControls).every(k=>controlSnapshot(b)[k]===expected[k]),code);
 };
 demand((attempt===1&&!priorRecord)||(attempt===2&&priorRecord),"RANK_ATTEMPT_HISTORY_REQUIRED");
 if(attempt===2){
  const historical=compareFailedRankSnapshot({record:priorRecord,snapshot:initial,modules:loadLiveReviewedModules(plan.base,readGit,readSource),connection,h:await readHealth()});
  demand(historical.storedStrict&&historical.storedDigestMatch&&!historical.storedNormal,"RANK_ATTEMPT_STORED_STATE");
  checkBindings(initial.settings.bindings,strictControls,"RANK_CONNECTED_INITIAL_STORED_BINDINGS");
 }else checkBindings(initial.settings.bindings,normal,"RANK_CONNECTED_INITIAL_STORED_BINDINGS");
 const snapshot=async()=>{
  const x=await read.workerSnapshot(),expected=["maintenance","candidate"].includes(phase)?strictControls:normal;
  demand(x.version===active&&cron(x.cron)===cron(initial.cron),"RANK_CONNECTED_WORKER_DRIFT");
  // The script-level settings endpoint can represent a detached or stored
  // configuration, not necessarily the deployed version. Initial stored
  // settings are checked separately; active-version proofs remain mandatory.
  for(const [label,b] of [["DETAIL",x.detail.bindings],["LEGACY",x.legacy.resources.bindings]]){
   checkBindings(b,expected,"RANK_CONNECTED_BINDINGS_"+label);
  }
  return x;
 };
 const assertRefs=()=>refs({main:phase==="exit"||pages?plan.candidate:plan.base,candidate:plan.candidate});
 let state;
 const check=async()=>{await snapshot();await state.assertState({phase,version,ledger:inspection.ledger,closed,runId});};
 const writer=createRankScopedTransport({connection,plan,migrations,inspection,runId,certificate,attempt,requestJson,authorize:async({action})=>{
  demand(rankWritePhase({action,phase,version,closed,settings,checkpoint,pages}),"RANK_CONNECTED_WRITE_PHASE");
  // Barrier close must allow in-flight writers to drain; check() does not
  // require idle before close, but every migration and publication does.
  await assertRefs();await check();
  if(["batch","publish","open"].includes(action))await state.assertIdle();
  return true;
 }});
 const control=createRetainedEightControl({control:controlDatabase,database,mode:"apply",runId,cf:(path,o={})=>{
  if(path==="/d1/database/"+controlDatabase+"/query"&&o.method==="POST"){
   if(o.body?.sql===retainedControlSql.close)return writer.close(o.body);
   if(o.body?.sql===retainedControlSql.open)return writer.open(o.body);
  }
  return read.control(path,o);
 }});
 state=createRankStateChecks({plan,database,readDb:read.db,readHealth,readBarrier:control.status,discord:normal.PORTAL_DISCORD_ENABLED==="true",probeGate});
 const worker=createRankWorkerTransition({connection,plan,priorRecord,readSnapshot:read.workerSnapshot,readHealth,requestJson,readGit,readSource,authorize:async({phase:target})=>{
  demand(target==="maintenance"?phase==="normal"&&durable(settings)&&writer.status().stage==="locked":target==="candidate"?phase==="maintenance"&&version===113&&closed&&durable(checkpoint)&&writer.status().stage==="migrated":target==="exit"&&phase==="candidate"&&closed&&pages&&writer.status().stage==="published","RANK_CONNECTED_WORKER_PHASE");
  await refs({main:target==="exit"?plan.candidate:plan.base,candidate:plan.candidate});await check();
  return true;
 }});
 const transition=async target=>{const result=await worker.transition(target);active=result.version;phase=target;await check();};
 const recovery={runId,key,repositoryId,gh:writer.recovery};
 const recoveryRead={...recovery,gh:(p,o)=>{demand(p===recoveryRepo&&o.method==="GET"&&o.body===undefined,"RANK_CONNECTED_RECOVERY_READ");return requestJson("https://api.github.com",recoveryToken,p,o);}};
 const io={
  log,assertRefs:refs,verifyRecoveryAccess:()=>verifyRecoveryAccess(recoveryRead),
  assertState:async s=>{demand(s.version===version&&s.ledger===inspection.ledger&&s.phase===(phase==="normal"?"normal":"maintenance")&&s.schema===(version===111?plan.baselineSchemaSha256:plan.steps[version-112].schemaSha256),"RANK_CONNECTED_ENGINE_STATE");await check();},
  assertStrictGateDeployed:check,assertIdle:state.assertIdle,assertIntegrity:state.assertIntegrity,
  acquireLock:()=>writer.lock(),
  captureSettings:async()=>{await check();return {database,base:plan.base,candidate:plan.candidate,workerVersion:active,bindingDigest:digest(baseline),cronDigest:cron(initial.cron),controls:normal,checkedAt:new Date().toISOString()};},
  persistSettings:async point=>{settings=await persistSettings({...recovery,point});return settings;},
  enterMaintenance:()=>transition("maintenance"),
  assertMaintenance:async()=>{demand(["maintenance","candidate"].includes(phase),"RANK_CONNECTED_MAINTENANCE");await check();},
  closeBarrier:async({expectedEpoch})=>{const p=await control.close(runId);demand(p.epoch===expectedEpoch+1,"RANK_CONNECTED_EPOCH");return p;},
  drainWriters:async proof=>{await waitForDrain({barrier:control,proof});closed=true;await check();},
  barrierStatus:control.status,
  getRecoveryPoint:async()=>{await check();const p=await read.db("/d1/database/"+database+"/time_travel/bookmark",{label:"RANK_BOOKMARK"});return {bookmark:validateBookmark(p),checkedAt:new Date().toISOString()};},
  persistRecoveryPoint:async point=>{checkpoint=await persistCheckpoint({...recovery,point});return checkpoint;},
  writeBatch:async r=>{const result=await writer.writeBatch(r);version++;await check();return result;},
  uploadCandidateWorker:()=>transition("candidate"),
  assertCandidateMaintenance:async()=>{demand(phase==="candidate"&&version===113&&closed,"RANK_CONNECTED_CANDIDATE");await check();},
  publishCandidateMain:()=>writer.publish(),
  waitCandidatePages:async sha=>{demand(sha===plan.candidate,"RANK_CONNECTED_PAGES_SCOPE");const result=await waitPublished(gh,async()=>(await gh("/git/ref/heads/main")).object?.sha,sha);demand(result.head===sha&&Number.isSafeInteger(result.runId)&&result.runId>0,"RANK_CONNECTED_PAGES");pages=true;return result;},
  exitMaintenance:()=>transition("exit"),
  assertFinalHealth:async()=>{demand(phase==="exit"&&version===113,"RANK_CONNECTED_FINAL");await check();},
  openBarrier:async proof=>{await control.open(proof);closed=false;await check();}
 };
 await check();await state.assertIdle();await assertRefs();await verifyRecoveryAccess(recoveryRead);
 return createRankReleaseRehearsal({plan,migrations,inspection,database,runId,io,readEvidence,certificate,attempt,enabled:true,writersPaused:true});
}
