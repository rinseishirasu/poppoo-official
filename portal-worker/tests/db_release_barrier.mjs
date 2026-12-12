import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {barrierSchema,barrierSql,barrierClient,trackedInvocation,workerBarrier} from "../db-release-barrier.mjs";
const id=n=>String(n).repeat(8)+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
function fixture(){
 const db=new DatabaseSync(":memory:");for(const sql of barrierSchema)db.exec(sql);
 const client=()=>barrierClient(async(sql,params)=>db.prepare(sql).all(...params));
 return {db,a:client(),b:client()};
}
test("atomic admission and closed epoch; old invocation must finish",async()=>{
 const x=fixture();try{
 const t=await x.a.admit(id(1),"http"),lock=await x.b.close("123");
 assert.equal(t.epoch,0);assert.equal(lock.epoch,1);assert.equal(await x.a.admit(id(2),"cron"),null);
 await assert.rejects(x.b.verify(lock),/NOT_DRAINED/);await assert.rejects(x.b.open(lock),/OPEN_UNCERTAIN/);
 await assert.rejects(x.a.finish({...t,epoch:1}),/FINISH_UNCERTAIN/);await x.a.finish(t);
 assert.deepEqual(await x.b.verify(lock),{closed:true,active:0,owner:"123",epoch:1});
 await assert.rejects(x.b.open({...lock,owner:"124"}),/OPEN_UNCERTAIN/);await x.b.open(lock);
 const next=await x.a.admit(id(2),"cron");assert.equal(next.epoch,1);await x.a.finish(next);
 const lock2=await x.b.close("125");await assert.rejects(x.b.verify(lock),/NOT_DRAINED/);await x.b.open(lock2);
 }finally{x.db.close();}
});
test("background work stays tracked until settled",async()=>{
 const x=fixture();try{
 let start,finish;const started=new Promise(r=>start=r),background=new Promise(r=>finish=r);
 const work=trackedInvocation(x.a,{id:id(1),kind:"http"},async defer=>{defer(background);start();return "ok";});
 await started;const lock=await x.b.close("123");await assert.rejects(x.b.verify(lock),/NOT_DRAINED/);
 finish();assert.deepEqual(await work,{admitted:true,value:"ok"});await x.b.verify(lock);
 assert.deepEqual(await trackedInvocation(x.a,{id:id(2),kind:"http"},()=>assert.fail("closed")),{admitted:false});
 }finally{x.db.close();}
});
test("ambiguous admission leaves durable outstanding row; no expiration",async()=>{
 const x=fixture();try{
 const lost=barrierClient(async(sql,params)=>{const r=x.db.prepare(sql).all(...params);if(sql===barrierSql.admit)throw Error("timeout after commit");return r;});
 await assert.rejects(lost.admit(id(1),"http"));const lock=await x.b.close("123");await assert.rejects(x.b.verify(lock),/NOT_DRAINED/);assert.equal((await x.b.status()).active,1);
 }finally{x.db.close();}
});
test("worker binding uses first-primary and fails closed on missing binding",async()=>{
 assert.throws(()=>workerBarrier({}),/BINDING_REQUIRED/);const seen=[];
 const c=workerBarrier({withSession(mode){seen.push(mode);return {prepare(sql){return {bind(...params){return {all:async()=>({success:true,results:sql===barrierSql.status?[{epoch:0,owner:null,active:0}]:[]})};}};}};}});
 assert.equal((await c.status()).active,0);assert.equal(await c.admit(id(1),"http"),null);assert.deepEqual(seen,["first-primary","first-primary"]);
});

function interrupted(fault){
 const {db}=fixture(),calls=[];
 const client=workerBarrier({withSession(mode){
  assert.equal(mode,"first-primary");
  return {prepare:sql=>({bind:(...params)=>({all:async()=>{
   calls.push(sql);
   const first=sql===barrierSql.finish&&calls.filter(s=>s===sql).length===1;
   if(fault==="permanent"&&sql===barrierSql.finish)throw Error("unavailable");
   if(first&&fault==="drift")db.prepare("UPDATE release_invocations SET epoch=2 WHERE id=?").run(params[0]);
   if(first&&fault!=="after")throw Error("disconnect");
   const results=db.prepare(sql).all(...params);
   if(first||fault==="admit"&&sql===barrierSql.admit)throw Error("lost response");
   return {success:true,results};
  }})})};
 }});
 return {db,calls,client};
}
for(const kind of ["http","cron"])for(const fault of ["before","after","drift","permanent","admit"]){
 test(kind+" interruption: "+fault,async()=>{
  const {db,calls,client}=interrupted(fault);
  try{
   db.prepare(barrierSql.admit).all(id(9),"http");
   let runs=0;
   const task=trackedInvocation(client,{id:id(1),kind},async()=>++runs);
   const recovered=["before","after"].includes(fault);
   if(recovered)assert.deepEqual(await task,{admitted:true,value:1});
   else await assert.rejects(task);
   assert.equal(runs,fault==="admit"?0:1);
   assert.equal(calls.filter(s=>s===barrierSql.admit).length,1);
   assert.equal(calls.filter(s=>s===barrierSql.finish).length,({before:2,after:1,permanent:2,drift:1,admit:0})[fault]);
   assert.equal(db.prepare(barrierSql.lookup).all(id(9)).length,1);
   assert.equal(db.prepare(barrierSql.lookup).all(id(1)).length,recovered?0:1);
  }finally{db.close();}
 });
}
test("handler rejection waits for deferred work and does not strand the row",async()=>{
 const {db,a}=fixture();
 try{
  let release;
  const pending=new Promise(r=>{release=r;});
  const task=trackedInvocation(a,{id:id(1),kind:"http"},defer=>{defer(pending);throw Error("handler");});
  assert.equal((await a.status()).active,1);
  release();await assert.rejects(task,/handler/);
  assert.equal((await a.status()).active,0);
 }finally{db.close();}
});
