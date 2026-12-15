// LR10-B3: offline-tested orchestration only. No credentialed entrypoint.
// The caller must supply independently reviewed live transports in a future release.
import {rankPlanCertificate,verifyRankPlanEvidence,validateRankBatches} from "./liver-rank-apply-preflight.mjs";
import {approvedBatches,assertExactBatch,executeMigrations,strictControls} from "./db-release-execute.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
const receipt=r=>r?.durable===true&&r.verified===true&&DIGEST.test(r.digest||"");
const names=["assertState","assertStrictGateDeployed","assertIdle","assertIntegrity","acquireLock","captureSettings","persistSettings","enterMaintenance","assertMaintenance","closeBarrier","drainWriters","barrierStatus","getRecoveryPoint","persistRecoveryPoint","writeBatch","uploadCandidateWorker","assertCandidateMaintenance","publishCandidateMain","waitCandidatePages","exitMaintenance","assertFinalHealth","openBarrier","assertRefs","verifyRecoveryAccess"];
export function createRankReleaseRehearsal({plan,migrations,inspection,database,runId,io,readEvidence,enabled=false,writersPaused=false,certificate=rankPlanCertificate,attempt=1}){
 demand(attempt===1||attempt===2,"RANK_ATTEMPT_SCOPE");
 const lockRef="refs/tags/poppoo-db-release-attempt/0113-liver-rank"+(attempt===2?"-r2":"");
 const p=structuredClone(plan),m=structuredClone(migrations),i=structuredClone(inspection),cert=structuredClone(certificate);
 demand(SHA.test(p?.base||"")&&SHA.test(p?.candidate||"")&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&typeof readEvidence==="function"&&names.every(k=>typeof io?.[k]==="function"),"RANK_REHEARSAL_INPUT");
 const approved=approvedBatches(p,m,i.ledger);
 let attempted=false,stage="initial",epoch=null,proof=null,settings=null,checkpoint=null,next=0;
 const status=()=>Object.freeze({stage,attempted,batchesConfirmed:next,productionAuthorized:false});
 const log=(event,detail)=>io.log?.(event,detail);
 const openState=s=>s?.owner===null&&s.retained===8&&Number.isSafeInteger(s.epoch)&&s.epoch>=2&&Number.isSafeInteger(s.active)&&s.active>=0&&s.totalActive===s.active+8;
 const drained=async()=>{const s=await io.barrierStatus();demand(proof&&s.owner===runId&&s.epoch===epoch+1&&s.retained===8&&s.active===0&&s.totalActive===8,"RANK_DRAIN_UNCONFIRMED");};
 const strict=async()=>{await io.assertMaintenance(strictControls);await drained();};
 const once=async()=>{
  demand(!attempted&&enabled===true&&writersPaused===true,"RANK_REHEARSAL_DISABLED_OR_USED");attempted=true;
  try{
   await verifyRankPlanEvidence(readEvidence,cert);
   validateRankBatches(p,m,i,cert);
   await io.assertRefs({main:p.base,candidate:p.candidate});
   await io.verifyRecoveryAccess();
   const before=await io.barrierStatus();demand(openState(before),"RANK_BARRIER_OPEN");epoch=before.epoch;
   stage="preflight";
   const migrationIo={
    log,assertState:io.assertState,assertStrictGateDeployed:io.assertStrictGateDeployed,assertIdle:io.assertIdle,assertIntegrity:io.assertIntegrity,
    acquireLock:async context=>{await io.assertRefs({main:p.base,candidate:p.candidate});await io.acquireLock({...context,ref:lockRef});stage="locked";},
    enterMaintenance:async controls=>{
     const snapshot=await io.captureSettings();
     demand(snapshot?.base===p.base&&snapshot.candidate===p.candidate&&snapshot.database===database,"RANK_SETTINGS_SCOPE");
     settings=await io.persistSettings(snapshot);demand(receipt(settings),"RANK_SETTINGS_NOT_DURABLE");
     stage="maintenance-started";await io.enterMaintenance(controls);
    },
    assertMaintenance:async controls=>{await io.assertMaintenance(controls);if(proof)await drained();},
    drainWriters:async()=>{proof=await io.closeBarrier({runId,expectedEpoch:epoch});demand(proof?.owner===runId&&proof.epoch===epoch+1,"RANK_CLOSE_UNCONFIRMED");await io.drainWriters(proof);await strict();stage="drained";},
    getRecoveryPoint:async()=>{await strict();return io.getRecoveryPoint();},
    persistRecoveryPoint:async point=>{checkpoint=await io.persistRecoveryPoint(point);demand(receipt(checkpoint),"RANK_CHECKPOINT_NOT_DURABLE");stage="checkpoint";return checkpoint;},
    writeBatch:async request=>{
     demand(receipt(settings)&&receipt(checkpoint)&&next<approved.length,"RANK_BATCH_ORDER");
     await strict();await io.assertRefs({main:p.base,candidate:p.candidate});
     assertExactBatch({database,...request,approved:approved[next]});
     stage="migration-"+approved[next].version;
     const result=await io.writeBatch(request);
     // Only count successful receipts. The migration engine independently checks schema/integrity.
     demand(Array.isArray(result)&&result.length===approved[next].body.batch.length&&result.every(x=>x?.success===true),"RANK_BATCH_RECEIPT");next++;return result;
    }
   };
   const result=await executeMigrations({mode:"apply",enabled:true,paused:true,plan:p,migrations:m,ledger:i.ledger,database,io:migrationIo});
   demand(result.status==="migrated-maintenance-held"&&result.target===113&&result.writes===2&&next===2,"RANK_MIGRATIONS_UNCONFIRMED");
   stage="candidate";await strict();await io.assertRefs({main:p.base,candidate:p.candidate});
   await io.uploadCandidateWorker({candidate:p.candidate,featureFlagsOff:true});
   await io.assertCandidateMaintenance();await strict();await io.assertIntegrity();await io.assertIdle();
   stage="publish";await io.assertRefs({main:p.base,candidate:p.candidate});
   await io.publishCandidateMain({sha:p.candidate,force:false});
   const pages=await io.waitCandidatePages(p.candidate);
   demand(pages?.head===p.candidate&&Number.isSafeInteger(pages.runId)&&pages.runId>0,"RANK_PAGES_UNCONFIRMED");
   await io.assertRefs({main:p.candidate,candidate:p.candidate});await io.assertCandidateMaintenance();await strict();
   stage="exit-started";await io.exitMaintenance({featureFlagsOff:true});await io.assertFinalHealth();await drained();
   await io.openBarrier(proof);
   const after=await io.barrierStatus();demand(openState(after)&&after.epoch===proof.epoch,"RANK_REOPEN_UNCONFIRMED");
   await io.assertFinalHealth();stage="complete";
   return {status:"rehearsed",target:113,batches:2,pagesRunId:pages.runId,retained:8,productionAuthorized:false};
  }catch(e){log("RANK_STOP_REVIEW_REQUIRED",{stage});stage="stopped:"+stage;throw e;}
 };
 return Object.freeze({run:once,status});
}
