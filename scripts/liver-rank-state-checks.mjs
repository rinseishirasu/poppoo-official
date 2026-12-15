// LR10-C2d: rank-specific read-only D1 state checks. Never performs writes.
import {createHash} from "node:crypto";
import {signature,schemaSql,ensureNotBusy} from "./release-renewal.mjs";
import {rankTransitionHealth} from "./liver-rank-worker-transition.mjs";
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const hash=s=>createHash("sha256").update(s).digest("hex");
const ledgerSql="SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'";
const countsSql="SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status";
const reservedSql="SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'";
export function createRankStateChecks({plan,database,readDb,readHealth,readBarrier,discord,probeGate}){
 demand(plan?.baselineVersion===111&&plan.targetVersion===113&&plan.steps?.length===2&&plan.steps.every((s,i)=>s.version===112+i)&&plan.steps[1].schemaSha256===plan.targetSchemaSha256&&[plan.baselineSchemaSha256,...plan.steps.map(s=>s.schemaSha256)].every(x=>/^[a-f0-9]{64}$/.test(x)),"RANK_STATE_PLAN");
 demand(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(database||"")&&[readDb,readHealth,readBarrier,probeGate].every(x=>typeof x==="function")&&typeof discord==="boolean","RANK_STATE_CONTEXT");
 const schemas=[plan.baselineSchemaSha256,...plan.steps.map(s=>s.schemaSha256)],path="/d1/database/"+database;
 let accounts=null;
 const rows=async sql=>{const r=await readDb(path+"/query",{method:"POST",body:{sql},label:"RANK_STATE_READ"});demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&Array.isArray(r[0].results),"RANK_STATE_PRIMARY");return r[0].results;};
 const assertIntegrity=async()=>{
  demand((await rows("PRAGMA foreign_key_check")).length===0&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"RANK_STATE_INTEGRITY");
  const current=JSON.stringify(await rows(countsSql));
  if(accounts===null)accounts=current;
  demand(accounts===current,"RANK_STATE_ACCOUNT_DRIFT");
 };
 const assertIdle=async()=>{await ensureNotBusy(rows);demand((await rows(reservedSql))[0]?.n===0,"RANK_STATE_MEDIA_BUSY");};
 const assertState=async({phase,version,ledger,closed,runId})=>{
  demand(["normal","maintenance","candidate","exit"].includes(phase)&&Number.isInteger(version)&&version>=111&&version<=113&&ledger==="absent"&&typeof closed==="boolean"&&(phase!=="normal"||version===111&&!closed)&&(!["candidate","exit"].includes(phase)||version===113)&&(!closed||/^[1-9][0-9]{0,19}$/.test(runId||"")),"RANK_STATE_PHASE");
  const meta=await readDb(path,{method:"GET",label:"RANK_STATE_TARGET"});
  demand(meta?.uuid===database&&meta.name==="poppoo-member-portal"&&meta.version==="production","RANK_STATE_TARGET");
  const barrier=await readBarrier();
  demand(barrier?.retained===8&&Number.isSafeInteger(barrier.epoch)&&barrier.epoch>=2&&Number.isSafeInteger(barrier.active)&&barrier.active>=0&&barrier.totalActive===barrier.active+8&&(closed?barrier.owner===runId&&barrier.active===0:barrier.owner===null),"RANK_STATE_BARRIER");
  demand(rankTransitionHealth(await readHealth(),{phase,closed,discord}),"RANK_STATE_HEALTH");
  if(["maintenance","candidate"].includes(phase))demand(await probeGate()===true,"RANK_STATE_GATE");
  demand(hash(signature(await rows(schemaSql)))===schemas[version-111]&&(await rows(ledgerSql)).length===0,"RANK_STATE_SCHEMA");
  await assertIntegrity();
 };
 return Object.freeze({assertState,assertIntegrity,assertIdle});
}
