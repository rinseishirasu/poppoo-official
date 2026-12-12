// Dedicated control D1 REST client. No arbitrary SQL, no schema initialization.
import {DatabaseSync} from "node:sqlite";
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
// Normal service may be open while an earlier epoch still has unresolved work.
// Preflight is read-only. It cannot replace the post-close drain proof.
export function assertOpenAndIdle(status,expectedEpoch){
 demand(status?.owner===null&&Number.isSafeInteger(status.epoch)&&status.epoch>=0,"DB_CONTROL_ALREADY_CLOSED");
 demand(expectedEpoch===undefined||status.epoch===expectedEpoch,"DB_CONTROL_PREFLIGHT_EPOCH_DRIFT");
 demand(status.active===0,"DB_CONTROL_OUTSTANDING_BEFORE_MAINTENANCE");
 return status.epoch;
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
