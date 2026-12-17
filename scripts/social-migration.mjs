// Isolated migration orchestration. No production credentials or CLI.
import {executeMigrations} from "./db-release-execute.mjs";
import {persistSettings,persistCheckpoint,verifyRecoveryAccess} from "./db-release-recovery.mjs";
import {createSocialWriteBoundary} from "./social-write-boundary.mjs";
import {socialPlanCertificate as cert} from "./social-apply-admission.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const receipt=r=>r?.durable===true&&r.verified===true&&/^[a-f0-9]{64}$/.test(r.digest||"");
export function createSocialMigration({plan,migrations,database,runId,key,repositoryId,maintenance,checks,transport,release=cert}){
 const pinned=structuredClone(plan),pending=structuredClone(migrations),ledger="absent";
 demand(pinned.base===release.base&&pinned.candidate===release.candidate&&pinned.baselineVersion===113&&pinned.targetVersion===116,"SOCIAL_MIGRATION_SCOPE");
 demand(["assertState","assertIdle","assertIntegrity","assertStrictGateDeployed","normalSettings","enterMaintenance","assertMaintenance","getRecoveryPoint"].every(k=>typeof checks?.[k]==="function"),"SOCIAL_MIGRATION_CHECKS");
 demand(["prepare","closeAndDrain","verifyDrained"].every(k=>typeof maintenance?.[k]==="function"),"SOCIAL_MIGRATION_MAINTENANCE");
 let used=false,settingsReceipt,checkpointReceipt;
 const schemaFor=v=>v===113?pinned.baselineSchemaSha256:pinned.steps.find(s=>s.version===v)?.schemaSha256;
 const state=async(phase,version)=>{const schema=schemaFor(version);demand(typeof schema==="string","SOCIAL_MIGRATION_SCHEMA");await checks.assertState({phase,schema,ledger,version})};
 const boundary=async(stage,version)=>{
  if(stage==="normal"){await state("normal",version);return;}
  if(stage==="settings-readback-and-drained")demand(receipt(settingsReceipt),"SOCIAL_SETTINGS_UNVERIFIED");
  if(["checkpoint-readback-and-drained","migration-before","migration-after","candidate-maintenance"].includes(stage))demand(receipt(checkpointReceipt),"SOCIAL_CHECKPOINT_UNVERIFIED");
  await maintenance.verifyDrained(version);await state("maintenance",version);await checks.assertIdle();await checks.assertIntegrity();
 };
 const writer=createSocialWriteBoundary({plan:pinned,migrations:pending,ledger,database,runId,release,io:{...transport,assertBoundary:boundary}});
 const recovery={runId,key,repositoryId,gh:(p,o)=>writer.recovery(p,o)};
 return Object.freeze({
  status:()=>({used,writer:writer.status(),productionAuthorized:false}),
  assertWorkerAdmission:async phase=>{const s=writer.status();demand(!s.failed&&!s.busy&&!(!used),"SOCIAL_WORKER_ADMISSION");if(phase==="maintenance"){demand(s.stage==="settings-created"&&receipt(settingsReceipt),"SOCIAL_WORKER_SETTINGS");await state("normal",113)}else{demand(["candidate","exit"].includes(phase)&&s.stage===(phase==="candidate"?"migrated":"published")&&receipt(checkpointReceipt),"SOCIAL_WORKER_CHECKPOINT");await maintenance.verifyDrained(116);await state("maintenance",116)}return true},
  publicationWriter:()=>{demand(used&&writer.status().stage==="migrated"&&!writer.status().failed,"SOCIAL_MIGRATION_NOT_COMPLETE");return Object.freeze({status:writer.status,publish:writer.publish})},
  run:async()=>{
   demand(!used,"SOCIAL_MIGRATION_ALREADY_ATTEMPTED");used=true;
   await verifyRecoveryAccess(recovery);await maintenance.prepare();
   const io={
    log:(...a)=>checks.log?.(...a),
    assertState:async s=>{demand(s.schema===schemaFor(s.version)&&s.ledger===ledger,"SOCIAL_MIGRATION_STATE");await state(s.phase,s.version)},
    assertStrictGateDeployed:checks.assertStrictGateDeployed,assertIdle:checks.assertIdle,
    acquireLock:()=>writer.lock(),
    enterMaintenance:async controls=>{
     const point=await checks.normalSettings();
     demand(point?.database===database&&point.base===pinned.base&&point.candidate===pinned.candidate,"SOCIAL_SETTINGS_SCOPE");
     settingsReceipt=await persistSettings({...recovery,point});demand(receipt(settingsReceipt),"SOCIAL_SETTINGS_UNVERIFIED");
     await checks.enterMaintenance(controls);
    },
    assertMaintenance:checks.assertMaintenance,
    drainWriters:async()=>{await maintenance.closeAndDrain(settingsReceipt);await writer.confirmMaintenance()},
    getRecoveryPoint:async()=>{await maintenance.verifyDrained(113);return checks.getRecoveryPoint()},
    persistRecoveryPoint:async point=>{checkpointReceipt=await persistCheckpoint({...recovery,point});demand(receipt(checkpointReceipt),"SOCIAL_CHECKPOINT_UNVERIFIED");await writer.confirmCheckpoint();return checkpointReceipt},
    writeBatch:r=>writer.writeBatch(r),assertIntegrity:checks.assertIntegrity
   };
   const result=await executeMigrations({mode:"apply",enabled:true,paused:true,plan:pinned,migrations:pending,ledger,database,io});
   demand(result.status==="migrated-maintenance-held"&&result.target===116&&result.writes===3,"SOCIAL_MIGRATION_RESULT");
   await maintenance.verifyDrained(116);return {...result,productionAuthorized:false};
  }
 });
}
