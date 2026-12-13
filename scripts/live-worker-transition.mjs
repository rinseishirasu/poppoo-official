// Offline LIVE transition rehearsal. No network transport, CLI or credentials
// are loaded by this module. Production admission remains independently frozen.
import {makeLiveDetachedMaintenanceTrial,makeDetachedFollowupTrial,assertRecoveryRequest} from "./db-release-adapter.mjs";
import {executeMigrations,approvedBatches,assertExactBatch} from "./db-release-execute.mjs";
import {persistSettings,persistCheckpoint} from "./db-release-recovery.mjs";
import {assertLiveApplyFrozen} from "./live-apply-certificate.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
export function createLiveTransitionRehearsal({plan,database,runId,key,repositoryId,recovery,control,io}){
 demand(plan?.baselineVersion===104&&plan.targetVersion===111&&plan.steps?.length===7,"LIVE_TRANSITION_SCOPE");
 demand(typeof recovery==="function"&&typeof control?.status==="function"&&typeof io?.assertBoundary==="function","LIVE_TRANSITION_CONTEXT");
 let stage="initial",epoch=null;
 const requireStage=s=>demand(stage===s,"LIVE_TRANSITION_ORDER");
 const readControl=async closed=>{
  const s=await control.status();
  demand(s?.retained===8&&Number.isSafeInteger(s.active)&&s.active>=0&&s.totalActive===s.active+8&&Number.isSafeInteger(s.epoch)&&s.epoch>=2,"LIVE_TRANSITION_RETAINED");
  if(closed)demand(s.owner===runId&&s.active===0&&s.epoch===epoch+1,"LIVE_TRANSITION_DRAIN");
  else demand(s.owner===null,"LIVE_TRANSITION_CONTROL_OPEN");
  return s;
 };
 const gh=(path,o)=>{assertRecoveryRequest({path,method:o.method,body:o.body,candidate:plan.candidate,runId});return recovery(path,o);};
 const save=async(fn,point)=>{
  demand(point?.database===database&&point.base===plan.base&&point.candidate===plan.candidate,"LIVE_TRANSITION_RECOVERY_SCOPE");
  const receipt=await fn({point,runId,key,repositoryId,gh});
  demand(receipt?.durable===true&&receipt.verified===true,"LIVE_TRANSITION_RECOVERY_RECEIPT");
  return receipt;
 };
 // Every attempt consumes its stage before invoking an injected operation.
 // A thrown or ambiguous result leaves the rehearsal stopped, never retryable.
 const step=async(from,to,fn)=>{requireStage(from);stage="stopped";const r=await fn();stage=to;return r;};
 return Object.freeze({
  status:()=>stage,
  saveNormalSettings:point=>step("initial","settings-saved",async()=>{
   epoch=(await readControl(false)).epoch;
   await io.assertBoundary("normal",104);
   await save(persistSettings,point);
  }),
  maintenance:args=>step("settings-saved","maintenance",async()=>{
   demand((await readControl(false)).epoch===epoch,"LIVE_TRANSITION_EPOCH_DRIFT");
   await io.assertBoundary("normal",104);
   const live=await args.io.readLive();
   const versions=live?.deployment?.versions;
   demand(versions?.length===1&&versions[0].percentage===100&&versions[0].version_id===args.version&&live.versionIds?.includes(args.version),"LIVE_TRANSITION_ACTIVE_VERSION");
   return makeLiveDetachedMaintenanceTrial({...args,activeVersion:versions[0].version_id})();
  }),
  saveDrainedCheckpoint:point=>step("maintenance","checkpoint-saved",async()=>{
   await readControl(true);await io.assertBoundary("maintenance",104);
   return save(persistCheckpoint,point);
  }),
  candidate:args=>step("checkpoint-saved","candidate",async()=>{
   await readControl(true);await io.assertBoundary("migrated",111);
   demand(args.phase==="candidate","LIVE_TRANSITION_PHASE");
   const authorize=args.io.authorize;
   const trial=makeDetachedFollowupTrial({...args,io:{...args.io,authorize:async ctx=>{
    await readControl(true);await io.assertBoundary("migrated",111);await authorize(ctx);
   }}});
   return trial();
  }),
  exit:args=>step("candidate","exit",async()=>{
   await readControl(true);await io.assertBoundary("pages-confirmed",111);
   demand(args.phase==="exit","LIVE_TRANSITION_PHASE");
   const authorize=args.io.authorize;
   return makeDetachedFollowupTrial({...args,io:{...args.io,authorize:async ctx=>{
    await readControl(true);await io.assertBoundary("pages-confirmed",111);await authorize(ctx);
   }}})();
  })
 });
}
export function createLiveProductionAdapter(){assertLiveApplyFrozen();}

// Credential-free integration harness. Callbacks must be test doubles; no CLI
// or production admission is provided. A fresh harness is required per test.
export function createLiveIntegratedRehearsal({context,migrations,ledger,fixtures,io}){
 const {plan,database}=context;
 demand(ledger==="absent"&&plan?.baselineVersion===104&&plan.targetVersion===111,"LIVE_INTEGRATED_SCOPE");
 const batches=approvedBatches(plan,migrations,ledger);
 demand(batches.length===7,"LIVE_INTEGRATED_BATCHES");
 const trial=createLiveTransitionRehearsal(context);
 let used=false,next=0;
 return async()=>{
  demand(!used,"LIVE_INTEGRATED_ALREADY_ATTEMPTED");used=true;
  const adapter={...io,
   enterMaintenance:async controls=>{
    await io.assertNormalControls(controls);
    await trial.saveNormalSettings(await fixtures.normalSettings());
    await trial.maintenance(await fixtures.maintenance());
   },
   persistRecoveryPoint:point=>trial.saveDrainedCheckpoint(point),
   writeBatch:async r=>{
    demand(trial.status()==="checkpoint-saved"&&next<batches.length,"LIVE_INTEGRATED_WRITE_ORDER");
    assertExactBatch({database,...r,approved:batches[next]});
    await context.io.assertBoundary("migration-"+batches[next].version,batches[next].version-1);
    next++;
    return io.writeBatch(r);
   }
  };
  const result=await executeMigrations({mode:"apply",enabled:true,paused:true,plan,migrations,ledger,database,io:adapter});
  demand(result.status==="migrated-maintenance-held"&&result.target===111&&next===7,"LIVE_INTEGRATED_MIGRATIONS");
  await trial.candidate(await fixtures.candidate());
  await io.assertCandidateMaintenance();
  const pages=await io.publishAndVerifyPages();
  demand(pages?.head===plan.candidate&&Number.isSafeInteger(pages.runId)&&pages.runId>0,"LIVE_INTEGRATED_PAGES");
  await trial.exit(await fixtures.exit());
  await io.reopenControl();
  await io.assertFinalHealth();
  return {status:"rehearsed",target:111,simulatedBatches:next,productionAuthorized:false};
 };
}
