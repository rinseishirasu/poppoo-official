import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {barrierSchema,barrierSql} from "../db-release-barrier.mjs";
import {createControlClient,assertControlBinding,waitForDrain} from "../../scripts/db-release-control.mjs";
const database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",control="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",runId="123",path="/d1/database/"+control;
const bindings=[{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:control}];
function fixture(fault="",mode="apply"){
 const db=new DatabaseSync(":memory:");for(const s of barrierSchema)db.exec(s);
 if(fault==="schema")db.exec("CREATE TABLE unexpected(id INTEGER)");
 const calls=[];
 const client=createControlClient({control,database,mode,runId,cf:async(p,o={})=>{
  assert.ok([path,path+"/query"].includes(p));calls.push({p,...o});
  if(p===path)return {uuid:fault==="target"?database:control,name:"poppoo-release-control",version:"production"};
  const rows=db.prepare(o.body.sql).all(...(o.body.params||[]));
  if(fault==="ambiguous"&&o.body.sql===barrierSql.close)throw Error("network timeout");
  return [{success:true,results:rows,meta:{served_by_primary:fault==="replica"?false:fault==="unknown"?undefined:true}}];
 }});
 return {db,client,calls};
}
test("exact separate control binding required",()=>{
 assert.doesNotThrow(()=>assertControlBinding(bindings,control,database));
 for(const b of [[],[bindings[0]], [...bindings,bindings[1]], [bindings[0],{...bindings[1],id:database}]])assert.throws(()=>assertControlBinding(b,control,database));
 assert.throws(()=>assertControlBinding(bindings,database,database));
});
test("plan is read-only and control client closes/drains/reopens only its own epoch",async()=>{
 const x=fixture("","plan");try{assert.equal((await x.client.status()).owner,null);await assert.rejects(x.client.close(runId),/FORBIDDEN/);assert.ok(x.calls.every(c=>c.body?.sql!==barrierSql.close));}finally{x.db.close();}
 const y=fixture();try{
  y.db.prepare(barrierSql.admit).all("lease","http");const t=await y.client.close(runId);
  await assert.rejects(y.client.open(t),/NOT_DRAINED/);
  let sleeps=0;await waitForDrain({barrier:y.client,proof:t,maxChecks:3,intervalMs:0,sleep:async()=>{sleeps++;y.db.prepare(barrierSql.finish).all("lease",0);}});
  assert.equal(sleeps,1);await assert.rejects(y.client.open({...t,epoch:99}),/FORBIDDEN/);await y.client.open(t);assert.equal((await y.client.status()).owner,null);
 }finally{y.db.close();}
});
for(const fault of ["target","schema","replica","unknown"])test("fails closed on "+fault,async()=>{const x=fixture(fault);try{await assert.rejects(x.client.close(runId));assert.ok(x.calls.every(c=>c.body?.sql!==barrierSql.close));}finally{x.db.close();}});
test("ambiguous close consumes the single write attempt",async()=>{const x=fixture("ambiguous");try{await assert.rejects(x.client.close(runId));await assert.rejects(x.client.close(runId),/FORBIDDEN/);assert.equal(x.calls.filter(c=>c.body?.sql===barrierSql.close).length,1);}finally{x.db.close();}});
test("bounded drain refuses active, drift and unconfirmed reads",async()=>{
 const proof={owner:runId,epoch:1};let n=0;
 const barrier={status:async()=>{n++;return {...proof,active:1};},verify:async()=>assert.fail("not drained")};
 await assert.rejects(waitForDrain({barrier,proof,maxChecks:2,intervalMs:0,sleep:async()=>{}}),/TIMEOUT/);assert.equal(n,2);
 await assert.rejects(waitForDrain({barrier:{...barrier,status:async()=>({...proof,owner:"124",active:0})},proof}),/DRIFT/);
});
