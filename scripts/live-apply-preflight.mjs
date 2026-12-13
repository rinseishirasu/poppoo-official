// LIVE preflight: no production transport or CLI. All mutations remain frozen.
import {assertLiveCertifiedDelta,verifyLivePlanCertificate,assertLiveApplyFrozen} from "./live-apply-certificate.mjs";
import {verifyRecoveryAccess,settingsRecord,checkpointRecord} from "./db-release-recovery.mjs";
import {approvedBatches} from "./db-release-execute.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
export async function inspectLiveApplyPreflight({base,candidate,git,read,plan,migrations,inspection,control,recovery}){
 assertLiveCertifiedDelta(base,candidate,git);
 await verifyLivePlanCertificate(read);
 demand(plan?.base===base&&plan.candidate===candidate&&plan.baselineVersion===104&&plan.targetVersion===111&&plan.liveWrites===0&&inspection?.version===104&&inspection.ledger==="absent"&&inspection.liveWrites===0,"LIVE_PREFLIGHT_SCOPE");
 const batches=approvedBatches(plan,migrations,inspection.ledger);
 demand(batches.length===7&&batches.every((b,i)=>b.version===105+i),"LIVE_PREFLIGHT_BATCHES");
 const before=await control.status();
 demand(before?.owner===null&&before.retained===8&&Number.isSafeInteger(before.active)&&before.active>=0&&Number.isSafeInteger(before.epoch)&&before.epoch>=2&&before.totalActive===before.active+8,"LIVE_PREFLIGHT_CONTROL");
 // Restrict the repository capability probe to the existing private recovery repo.
 const access=await verifyRecoveryAccess({...recovery,gh:(path,o)=>{
 demand(path==="/repos/rinseishirasu/poppoo-release-recovery"&&o?.method==="GET"&&o.body===undefined,"LIVE_PREFLIGHT_RECOVERY_READ_ONLY");
 return recovery.gh(path,o);
 }});
 const after=await control.status();
 demand(after.owner===null&&after.epoch===before.epoch&&after.retained===8&&Number.isSafeInteger(after.active)&&after.active>=0&&after.totalActive===after.active+8,"LIVE_PREFLIGHT_CONTROL_DRIFT");
 return Object.freeze({baseline:104,target:111,retained:8,batches:7,recoveryAccess:access,liveWrites:0,applyAuthorized:false});
}
// Validate recovery record shapes offline; persistence is not exposed here.
export function validateLiveRecoveryRecords({settings,checkpoint,runId,base,candidate,database}){
 const s=settingsRecord(settings,runId),c=checkpointRecord(checkpoint,runId);
 demand([s,c].every(r=>r.base===base&&r.candidate===candidate&&r.database===database),"LIVE_RECOVERY_CONTEXT");
 return Object.freeze({settingsReady:true,checkpointReady:true,persisted:false});
}
export function executeLiveApply(){assertLiveApplyFrozen();}
