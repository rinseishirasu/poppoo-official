// One reviewed incident at a time. No migration replay, D1 restore, code upload,
// branch movement, lock deletion or changes to release_invocations.
import {createHash} from "node:crypto";
import {isDeepStrictEqual as same} from "node:util";
import {normalHealth,signature,schemaSql,ensureNotBusy,bindingList,validateReleaseBindings,multipart} from "./release-renewal.mjs";
import {selectWorkerVersion,frozenBindings,sameControls,confirmGateTransition} from "./db-release-adapter.mjs";
import {retainedControlSql,retainedFingerprint,retainedEightFingerprint} from "./db-release-control.mjs";
import {decryptSettings,decryptCheckpoint} from "./db-release-recovery.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {checkSettings} from "./consolidated-production-plan.mjs";
import {require97 as ok,numeric} from "./consolidated-0123-apply.mjs";

const digest=s=>createHash("sha256").update(s).digest("hex");
const wp="/workers/scripts/poppoo-member-portal";
export function identify97(plan,rows){
 const hashes=[plan.baselineSchemaSha256,...plan.steps.map(s=>s.schemaSha256)];
 const i=hashes.indexOf(digest(signature(rows)));
 ok(i>=0&&hashes.length===11&&new Set(hashes).size===11,"UNKNOWN_SCHEMA");
 return 113+i;
}

export function authenticate97({settings,checkpoint,key,runId},plan,database){
 const saved=decryptSettings(settings,key);
 const point=checkpoint&&decryptCheckpoint(checkpoint,key);
 for(const x of [saved,...(point?[point]:[])])
  ok(numeric(runId)&&x.runId===runId&&x.base===plan.base&&x.candidate===plan.candidate&&x.database===database,"RECORD_CONTEXT");
 ok(!point||Date.parse(point.checkedAt)>=Date.parse(saved.checkedAt),"RECORD_ORDER");
 return {saved,hasCheckpoint:!!point};
}

export function held97(state,owner){
 ok(numeric(owner)&&state.owner===owner&&Number.isSafeInteger(state.epoch)&&state.epoch>=3&&
  state.retained===8&&state.total===8&&retainedFingerprint(state.items)===retainedEightFingerprint,"NOT_DRAINED");
 return {owner,epoch:state.epoch,items:state.items};
}
export function recoveryBarrier({checkTarget,cf,control,owner}){
 const query=async(sql,params)=>{
  const r=await cf("/d1/database/"+control+"/query",{method:"POST",body:{sql,...(params?{params}:{})},label:"C97_CONTROL"});
  ok(r.length===1&&r[0].success===true&&r[0].meta?.served_by_primary===true&&r[0].results?.length===1,"CONTROL_RECEIPT");
  return r[0].results[0];
 };
 const read=async()=>{await checkTarget();return query(retainedControlSql.status)};
 const held=async()=>held97(await read(),owner);
 let attempted=false;
 return {held,open:async proof=>{
  ok(!attempted&&same(await held(),proof),"CONTROL_CHANGED");
  attempted=true;
  const {epoch,items}=proof;
  const result=await query(retainedControlSql.open,[String(epoch),owner,items]);
  ok(result.epoch===epoch&&result.owner===null,"OPEN_RECEIPT");
  const end=await read();
  ok(end.owner===null&&end.epoch===epoch&&end.retained===8&&end.items===items,"OPEN_UNCONFIRMED");
 }};
}

// Both pinned Workers derive stage from productionReady(), which is false
// while strict maintenance is in effect. The live DB identity is checked separately.
export const healthy=(h,revision,strict,controls,closed=true)=>h?.ok===true&&h.stage===(strict?"release-validation":"production")&&
 (revision!=="renewal-hotfix29"||(h.socialLinkSchemaReady===true&&h.socialLinkConfigured===false))&&
 h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===closed&&
 h.dbReleaseGateVersion===1&&h.dbReleaseGateActive===strict&&h.hotfixRevision===revision&&
 h.featureConfigurationValid===true&&h.schemaReady===true&&h.authenticationEnabled===true&&h.testModeEnabled===false&&
 (strict?h.maintenanceEnabled===true&&h.productionEnabled===false&&h.publicationEnabled===false&&h.discordEnabled===false:normalHealth(h,controls));

export async function review97(ctx){
 const {prepared:{plan},database,control,records,barrier,refs,worker,d1,readHealth,verifyPages,probeBlocked}=ctx;
 const {saved,hasCheckpoint}=authenticate97(records,plan,database);
 const main=await refs(),proof=await barrier.held();
 ok(proof.owner===records.runId&&[plan.base,plan.candidate].includes(main),"INCIDENT");
 const db="/d1/database/"+database,meta=await d1(db);
 ok(meta.uuid===database&&meta.name==="poppoo-member-portal"&&meta.version==="production","DATABASE");
 const rows=async sql=>{
  const result=await d1(db+"/query",{method:"POST",body:{sql},label:"C97_READ"});
  ok(result.length===1&&result[0].success===true&&result[0].meta?.served_by_primary===true&&Array.isArray(result[0].results),"READ");
  return result[0].results;
 };
 const schema=identify97(plan,await rows(schemaSql));
 ok(!(await rows("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")).length&&
  !(await rows("PRAGMA foreign_key_check")).length&&
  (await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"INTEGRITY");
 await ensureNotBusy(rows);
 ok((await rows("SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'"))[0]?.n===0,"MEDIA_BUSY");
 const counts=await rows("SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status");
 const version=async()=>selectWorkerVersion(await worker(wp+"/versions"),await worker(wp+"/deployments"));
 const versionId=await version(),{bindings}=await worker(wp+"/settings");
 const current=controlSnapshot(bindings),strict=sameControls(current,strictControls);
 ok(strict||sameControls(current,saved.controls),"CONTROLS");
 const normal=bindings.map(b=>Object.hasOwn(saved.controls,b.name)?{...b,text:saved.controls[b.name]}:b);
 ok(sameControls(checkSettings(normal,control,database),saved.controls)&&frozenBindings(bindings)===saved.bindingDigest,"BINDINGS");
 const cron=(await worker(wp+"/schedules")).schedules.map(s=>s.cron).sort();
 ok(cron.length&&digest(JSON.stringify(cron))===saved.cronDigest,"CRON");
 const h=await readHealth(),revision=h.hotfixRevision;
 ok([ctx.prepared.baseRevision,ctx.prepared.targetRevision].includes(revision)&&
  healthy(h,revision,strict,saved.controls)&&(!strict||await probeBlocked()===true),"HEALTH");
 const old=schema===113&&revision===ctx.prepared.baseRevision&&main===plan.base;
 const published=schema===123&&revision===ctx.prepared.targetRevision&&main===plan.candidate;
 if(published)await verifyPages();
 const ready=hasCheckpoint&&(published||old);
 ok(main===await refs()&&versionId===await version()&&same(proof,await barrier.held()),"REVIEW_DRIFT");
 const summary={schema,revision,strict,main,epoch:proof.epoch,hasCheckpoint,action:ready?(strict?"restore-controls-and-open":"open-only"):"hold"};
 const fingerprint=digest(JSON.stringify([summary,versionId,proof,counts,records.runId,records.settings,records.checkpoint]));
 return {summary:{...summary,fingerprint},proof,bindings,saved,versionId,counts};
}

// Requires independent review plus a matching fresh observation. No catch/finally
// block may reopen the barrier after an ambiguous response.
export async function recover97(ctx,{fingerprint,restore,authorize}){
 const read=()=>review97(ctx);
 const first=await read(),{summary:s,proof,saved,bindings}=first;
 ok(s.action!=="hold"&&s.fingerprint===fingerprint,"REVIEW_REQUIRED");
 await authorize();
 const again=await read();
 ok(same(first,again),"STALE_REVIEW");
 if(s.strict){
  const planned=bindingList(bindings,saved.controls);
  validateReleaseBindings(bindings,planned);
  await restore(multipart("settings",{bindings:planned}));
  await confirmGateTransition({readHealth:ctx.readHealth,fromStrict:true,toStrict:false,
   matches:(h,strict)=>healthy(h,s.revision,strict,saved.controls)});
  const after=await read();
  ok(after.summary.action==="open-only"&&after.summary.schema===s.schema&&after.summary.main===s.main&&
   after.versionId!==first.versionId&&same(after.counts,first.counts)&&same(after.proof,proof)&&same(after.saved,saved),"EXIT_DRIFT");
 }
 await ctx.barrier.open(proof);
 ok(healthy(await ctx.readHealth(),s.revision,false,saved.controls,false),"REOPEN_HEALTH");
 return {status:"reopened",schema:s.schema,revision:s.revision};
}
