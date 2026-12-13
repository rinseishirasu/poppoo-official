// Dedicated control D1 REST client. No arbitrary SQL, no schema initialization.
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {barrierSchema,barrierSql,barrierClient} from "../portal-worker/db-release-barrier.mjs";
import {schemaSql} from "./release-renewal.mjs";
const demand=(ok,c)=>{if(!ok)throw Error(c)};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ownerOk=x=>typeof x==="string"&&/^[1-9][0-9]{0,19}$/.test(x);
const epochOk=x=>Number.isSafeInteger(x)&&x>0;
// Control schema is deliberately tiny. Compare exact token sequences, allowing
// only whitespace between tokens, including after '(' and before ')'.
// Reject unrecognized syntax/comments rather than weaken the business schema check.
export function controlSignature(rows){
 demand(Array.isArray(rows),"DB_CONTROL_SCHEMA_ROWS");
 const tokenize=sql=>{
  demand(typeof sql==="string","DB_CONTROL_SCHEMA_SQL");
  const re=/(?:[ \t\r\n\f]+|'(?:''|[^'])*'|[A-Za-z_][A-Za-z_0-9]*|[0-9]+|>=|<=|<>|!=|[(),=<>;])/gy;
  const tokens=[];let i=0;
  while(i<sql.length){re.lastIndex=i;const m=re.exec(sql);demand(m&&m.index===i,"DB_CONTROL_SCHEMA_TOKEN");i=re.lastIndex;if(!/^[ \t\r\n\f]+$/.test(m[0]))tokens.push(m[0]);}
  return tokens;
 };
 return JSON.stringify(rows.map(r=>[r.type,r.name,r.tbl_name,tokenize(r.sql)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
const expectedSchema=()=>{const db=new DatabaseSync(":memory:");try{for(const sql of barrierSchema)db.exec(sql);return controlSignature(db.prepare(schemaSql).all());}finally{db.close();}};
export function assertControlBinding(bindings,control,database){
 demand(UUID.test(control||"")&&UUID.test(database||"")&&control!==database&&Array.isArray(bindings),"DB_CONTROL_TARGET_INVALID");
 const c=bindings.filter(b=>b.name==="RELEASE_CONTROL_DB"),d=bindings.filter(b=>b.name==="DB");
 demand(c.length===1&&c[0].type==="d1"&&c[0].id===control&&d.length===1&&d[0].type==="d1"&&d[0].id===database,"DB_CONTROL_BINDING_MISMATCH");
}
export function createControlClient({control,database,mode,runId,cf}){
 demand(UUID.test(control||"")&&UUID.test(database||"")&&control!==database&&["plan","apply"].includes(mode)&&ownerOk(runId)&&typeof cf==="function","DB_CONTROL_CONTEXT");
 const path="/d1/database/"+control;
 let owned=null,closeAttempted=false,openAttempted=false;
 const query=async(sql,params)=>{
  demand(Array.isArray(params),"DB_CONTROL_PARAMS");
  const read=(sql===barrierSql.status||sql===schemaSql)&&params.length===0;
  const close=sql===barrierSql.close&&params.length===1&&params[0]===runId&&closeAttempted&&!owned&&!openAttempted;
  const open=sql===barrierSql.open&&params.length===2&&owned&&params[0]===owned.epoch&&params[1]===runId&&openAttempted;
  demand(read||(mode==="apply"&&(close||open)),"DB_CONTROL_QUERY_FORBIDDEN");
  const r=await cf(path+"/query",{method:"POST",body:{sql,...(params.length?{params:params.map(String)}:{})},label:"DB_CONTROL_QUERY"});
  demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&Array.isArray(r[0].results),"DB_CONTROL_PRIMARY_UNCONFIRMED");
  return r[0].results;
 };
 const client=barrierClient(query);
 const checkTarget=async()=>{const m=await cf(path,{label:"DB_CONTROL_METADATA"});demand(m?.uuid===control&&m.name==="poppoo-release-control"&&m.version==="production","DB_CONTROL_TARGET_MISMATCH");demand(controlSignature(await query(schemaSql,[]))===expectedSchema(),"DB_CONTROL_SCHEMA_MISMATCH");};
 const matches=t=>owned&&t?.owner===runId&&t.epoch===owned.epoch;
 return {
  checkTarget,
  status:async()=>{await checkTarget();return client.status();},
  close:async owner=>{demand(mode==="apply"&&owner===runId&&!closeAttempted,"DB_CONTROL_CLOSE_FORBIDDEN");await checkTarget();closeAttempted=true;owned=await client.close(runId);return owned;},
  verify:async t=>{demand(matches(t)&&!openAttempted,"DB_CONTROL_OWNER_MISMATCH");await checkTarget();return client.verify(t);},
  open:async t=>{demand(matches(t)&&!openAttempted,"DB_CONTROL_OPEN_FORBIDDEN");await checkTarget();await client.verify(t);openAttempted=true;await client.open(t);const s=await client.status();demand(s.owner===null&&s.epoch===t.epoch,"DB_CONTROL_REOPEN_UNCONFIRMED");}
 };
}
// Read-only polling. A failed read or changed owner is terminal, not retried.
export async function waitForDrain({barrier,proof,maxChecks=90,intervalMs=5000,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 demand(proof&&ownerOk(proof.owner)&&epochOk(proof.epoch)&&Number.isInteger(maxChecks)&&maxChecks>=1&&maxChecks<=180&&Number.isInteger(intervalMs)&&intervalMs>=0&&intervalMs<=10000,"DB_CONTROL_DRAIN_CONTEXT");
 for(let i=0;i<maxChecks;i++){
  const s=await barrier.status();
  demand(s?.owner===proof.owner&&s.epoch===proof.epoch&&Number.isSafeInteger(s.active)&&s.active>=0,"DB_CONTROL_DRAIN_DRIFT");
  if(s.active===0){const p=await barrier.verify(proof);demand(p?.closed===true&&p.active===0&&p.owner===proof.owner&&p.epoch===proof.epoch,"DB_CONTROL_DRAIN_UNCONFIRMED");return p;}
  if(i+1<maxChecks)await sleep(intervalMs);
 }
 throw Error("DB_CONTROL_DRAIN_TIMEOUT");
}

// DR12: retained rows are immutable evidence, not active work. Only the
// independently approved historical set is excluded. All other rows drain.
// The production wrapper has no environment/runtime override for the pin.
export const retainedEightFingerprint="afe708d9f8d2d6ea1caf0e67b6e5d67f58b9775cf64dd9c29868f309274e9f5d";
const retainedList="(SELECT json_group_array(json_array(epoch,kind,id)) FROM (SELECT epoch,kind,id FROM release_invocations WHERE epoch IN (0,1) ORDER BY epoch,kind,id LIMIT 9))";
const retainedCount="(SELECT COUNT(*) FROM release_invocations WHERE epoch IN (0,1))";
const totalCount="(SELECT COUNT(*) FROM release_invocations)";
export const retainedControlSql=Object.freeze({
 status:"SELECT epoch,owner,"+totalCount+" AS total,"+retainedCount+" AS retained,"+retainedList+" AS items FROM release_barrier WHERE singleton=1",
 close:"UPDATE release_barrier SET owner=?,epoch=epoch+1 WHERE singleton=1 AND owner IS NULL AND epoch=? AND "+retainedCount+"=8 AND "+retainedList+"=? RETURNING epoch,owner",
 open:"UPDATE release_barrier SET owner=NULL WHERE singleton=1 AND epoch=? AND owner=? AND "+totalCount+"=8 AND "+retainedCount+"=8 AND "+retainedList+"=? RETURNING epoch,owner"
});
export function retainedFingerprint(items){
 const rows=JSON.parse(items);
 demand(Array.isArray(rows)&&rows.length===8&&rows.every(r=>Array.isArray(r)&&r.length===3&&[0,1].includes(r[0])&&["http","cron"].includes(r[1])&&UUID.test(r[2]||""))&&new Set(rows.map(r=>r[2])).size===8,"DB_RETAINED_ROWS_INVALID");
 demand(rows.filter(r=>r[0]===0&&r[1]==="cron").length===1&&rows.filter(r=>r[0]===0&&r[1]==="http").length===6&&rows.filter(r=>r[0]===1&&r[1]==="http").length===1,"DB_RETAINED_SHAPE");
 return createHash("sha256").update(JSON.stringify(rows.map(r=>JSON.stringify(r)).sort())).digest("hex");
}
// Internal reusable constructor; only a reviewed compile-time pin may be
// passed by a trusted release profile. No SQL touching invocation rows.
export function createPinnedRetainedControl({control,database,mode,runId,cf},pin){
 const standard=createControlClient({control,database,mode,runId,cf});
 demand(/^[a-f0-9]{64}$/.test(pin||""),"DB_RETAINED_PIN");
 const path="/d1/database/"+control+"/query";
 let owned=null,closeAttempted=false,openAttempted=false;
 const query=async(sql,params=[])=>{
  const r=await cf(path,{method:"POST",body:{sql,...(params.length?{params:params.map(String)}:{})},label:"DB_RETAINED_CONTROL"});
  demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&Array.isArray(r[0].results)&&r[0].results.length===1,"DB_RETAINED_PRIMARY_OR_RECEIPT");
  return r[0].results[0];
 };
 const inspect=async()=>{
  await standard.checkTarget();const r=await query(retainedControlSql.status);
  demand(Number.isSafeInteger(r.epoch)&&r.epoch>=2&&(r.owner===null||ownerOk(r.owner))&&Number.isSafeInteger(r.total)&&r.total>=8&&r.retained===8&&retainedFingerprint(r.items)===pin,"DB_RETAINED_STATE_DRIFT");
  return {epoch:r.epoch,owner:r.owner,active:r.total-8,totalActive:r.total,retained:8,items:r.items};
 };
 const summary=({items,...r})=>r;
 const matches=t=>owned&&t?.owner===runId&&t.epoch===owned.epoch;
 const verify=async t=>{
  demand(matches(t)&&!openAttempted,"DB_RETAINED_OWNER");
  const r=await inspect();demand(r.owner===runId&&r.epoch===t.epoch&&r.active===0&&r.items===owned.items,"DB_RETAINED_NOT_DRAINED");
  return {...summary(r),closed:true};
 };
 return {
  checkTarget:standard.checkTarget,
  status:async()=>summary(await inspect()),
  close:async owner=>{
   demand(mode==="apply"&&owner===runId&&!closeAttempted,"DB_RETAINED_CLOSE_FORBIDDEN");
   const r=await inspect();demand(r.owner===null&&r.epoch<Number.MAX_SAFE_INTEGER,"DB_RETAINED_ALREADY_CLOSED");
   closeAttempted=true;
   const x=await query(retainedControlSql.close,[runId,r.epoch,r.items]);
   demand(x.owner===runId&&x.epoch===r.epoch+1,"DB_RETAINED_CLOSE_UNCONFIRMED");
   owned={owner:runId,epoch:x.epoch,items:r.items};
   const after=await inspect();demand(after.owner===runId&&after.epoch===x.epoch&&after.items===r.items,"DB_RETAINED_CLOSE_DRIFT");
   return {owner:runId,epoch:x.epoch};
  },
  verify,
  open:async t=>{
   await verify(t);openAttempted=true;
   const x=await query(retainedControlSql.open,[t.epoch,runId,owned.items]);
   demand(x.owner===null&&x.epoch===t.epoch,"DB_RETAINED_OPEN_UNCONFIRMED");
   const after=await inspect();demand(after.owner===null&&after.epoch===t.epoch&&after.items===owned.items,"DB_RETAINED_REOPEN_UNCONFIRMED");
  }
 };
}
export function createRetainedEightControl(context){return createPinnedRetainedControl(context,retainedEightFingerprint);}

// DR14-D: fifth-attempt preflight uses the immutable production pin, never
// a caller-supplied fingerprint. No close/open capability escapes this check.
export async function inspectFifthRetainedEight(context){
 const client=createRetainedEightControl({...context,mode:"plan"});
 const s=await client.status();
 demand(s.owner===null&&Number.isSafeInteger(s.epoch)&&s.epoch>=2&&s.retained===8&&Number.isSafeInteger(s.active)&&s.active>=0&&s.totalActive===s.active+8,"DB_FIFTH_RETAINED_PREFLIGHT");
 return Object.freeze({...s});
}
