// Prototype cross-isolate admission barrier. Dedicated D1 binding, NOT business DB.
// Provision separately and deploy all writer entrypoints before use.
// No timeout-based lease deletion: an interrupted invocation stays unresolved.
export const barrierSchema=[
 "CREATE TABLE release_barrier (singleton INTEGER PRIMARY KEY CHECK(singleton=1), epoch INTEGER NOT NULL CHECK(epoch>=0), owner TEXT, CHECK(owner IS NULL OR length(owner) BETWEEN 1 AND 20));",
 "INSERT INTO release_barrier(singleton,epoch,owner) VALUES(1,0,NULL);",
 "CREATE TABLE release_invocations (id TEXT PRIMARY KEY NOT NULL, epoch INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('http','cron')));"
];
export const barrierSql=Object.freeze({
 admit:"INSERT INTO release_invocations(id,epoch,kind) SELECT ?,epoch,? FROM release_barrier WHERE singleton=1 AND owner IS NULL RETURNING id,epoch",
 finish:"DELETE FROM release_invocations WHERE id=? AND epoch=? RETURNING id",
 close:"UPDATE release_barrier SET owner=?,epoch=epoch+1 WHERE singleton=1 AND owner IS NULL RETURNING epoch,owner",
 status:"SELECT epoch,owner,(SELECT COUNT(*) FROM release_invocations) AS active FROM release_barrier WHERE singleton=1",
 open:"UPDATE release_barrier SET owner=NULL WHERE singleton=1 AND epoch=? AND owner=? AND NOT EXISTS(SELECT 1 FROM release_invocations) RETURNING epoch,owner"
});
const demand=(v,c)=>{if(!v)throw Error(c)};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ownerValid=x=>typeof x==="string"&&/^[1-9][0-9]{0,19}$/.test(x);
const epochValid=x=>Number.isSafeInteger(x)&&x>=0;
export function barrierClient(query){
 const call=async(sql,params)=>{const rows=await query(sql,params);demand(Array.isArray(rows)&&rows.length<=1,"BARRIER_RESULT");return rows[0]||null;};
 return {
  admit:async(id,kind)=>{demand(uuid.test(id||"")&&["http","cron"].includes(kind),"BARRIER_ADMISSION_CONTEXT");const r=await call(barrierSql.admit,[id,kind]);if(r===null)return null;demand(r.id===id&&epochValid(r.epoch),"BARRIER_ADMISSION_UNCERTAIN");return {id,epoch:r.epoch};},
  finish:async t=>{demand(t&&uuid.test(t.id||"")&&epochValid(t.epoch),"BARRIER_FINISH_CONTEXT");const r=await call(barrierSql.finish,[t.id,t.epoch]);demand(r?.id===t.id,"BARRIER_FINISH_UNCERTAIN");},
  close:async owner=>{demand(ownerValid(owner),"BARRIER_OWNER");const r=await call(barrierSql.close,[owner]);demand(r?.owner===owner&&epochValid(r.epoch)&&r.epoch>0,"BARRIER_CLOSE_UNCERTAIN");return {epoch:r.epoch,owner};},
  status:async()=>{const r=await call(barrierSql.status,[]);demand(r&&epochValid(r.epoch)&&(r.owner===null||ownerValid(r.owner))&&Number.isSafeInteger(r.active)&&r.active>=0,"BARRIER_STATUS_UNCERTAIN");return r;},
  verify:async t=>{demand(t&&ownerValid(t.owner)&&epochValid(t.epoch),"BARRIER_VERIFY_CONTEXT");const r=await call(barrierSql.status,[]);demand(r&&r.owner===t.owner&&r.epoch===t.epoch&&r.active===0,"BARRIER_NOT_DRAINED");return {closed:true,active:0,owner:t.owner,epoch:t.epoch};},
  open:async t=>{demand(t&&ownerValid(t.owner)&&epochValid(t.epoch),"BARRIER_OPEN_CONTEXT");const r=await call(barrierSql.open,[t.epoch,t.owner]);demand(r&&r.epoch===t.epoch&&r.owner===null,"BARRIER_OPEN_UNCERTAIN");}
 };
}
export function workerBarrier(binding){
 demand(binding&&typeof binding.withSession==="function","BARRIER_BINDING_REQUIRED");
 // A new first-primary session for every operation; no stale replica reads.
 return barrierClient(async(sql,params)=>{
  const r=await binding.withSession("first-primary").prepare(sql).bind(...params).all();
  demand(r?.success===true&&Array.isArray(r.results),"BARRIER_D1_UNCONFIRMED");return r.results;
 });
}
// Reference wrapper for future integration. A handler must register every
// background promise synchronously before it returns, including cron tasks.
// No detached streams or work outside this lifetime.
export async function trackedInvocation(client,{id,kind},handler){
 const token=await client.admit(id,kind);
 if(!token)return {admitted:false};
 const pending=[];let registrationOpen=true;
 const defer=p=>{demand(registrationOpen,"BARRIER_LATE_BACKGROUND_TASK");pending.push(Promise.resolve(p).then(()=>null,()=>null));};
 try{return {admitted:true,value:await handler(defer)};}
 finally{
  registrationOpen=false;
  await Promise.all(pending);
  await client.finish(token);
 }
}
