import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {barrierSchema,barrierSql} from "../db-release-barrier.mjs";
import {createControlClient,assertControlBinding,waitForDrain,controlSignature} from "../../scripts/db-release-control.mjs";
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

test("dashboard multiline initialization has same exact control tokens",()=>{
 const a=new DatabaseSync(":memory:"),b=new DatabaseSync(":memory:");
 try{
  for(const s of barrierSchema)a.exec(s);
  b.exec("CREATE TABLE release_barrier (\n singleton INTEGER PRIMARY KEY CHECK(singleton=1),\n epoch INTEGER NOT NULL CHECK(epoch>=0),\n owner TEXT,\n CHECK(owner IS NULL OR length(owner) BETWEEN 1 AND 20)\n);\nINSERT INTO release_barrier(singleton,epoch,owner) VALUES(1,0,NULL);\nCREATE TABLE release_invocations (\n id TEXT PRIMARY KEY NOT NULL,\n epoch INTEGER NOT NULL,\n kind TEXT NOT NULL CHECK(kind IN ('http','cron'))\n);");
  const sql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type,name";
  const rows=a.prepare(sql).all(),actual=b.prepare(sql).all();
  assert.equal(controlSignature(rows),controlSignature(actual));
  for(const change of [s=>s.replace("epoch>=0","epoch>0"),s=>s.replace("'cron'","'cron '"),s=>s.replace("NOT NULL","NULL"),s=>s.replace("BETWEEN 1 AND 20","BETWEEN 1 AND 21")]){
   const changed=rows.map(r=>({...r,sql:change(r.sql)}));
   assert.notEqual(controlSignature(rows),controlSignature(changed));
  }
  assert.notEqual(controlSignature(rows),controlSignature(rows.slice(1)));
  assert.throws(()=>controlSignature(rows.map(r=>({...r,sql:r.sql+" -- comment"}))),/TOKEN/);
 }finally{a.close();b.close();}
});

import {readFileSync} from 'node:fs';
import {attemptRef,digestItems,restartControl} from '../../scripts/db-release-restart.mjs';
test('retry tag is unique and cannot be used on another baseline',()=>{
 const p={baselineVersion:96,targetVersion:103};
 assert.equal(attemptRef(p,true),'refs/tags/poppoo-db-release-attempt/0103-hf14-r3');
 assert.equal(attemptRef(p,false),'refs/tags/poppoo-db-release-attempt/0103');
 assert.throws(()=>attemptRef({...p,targetVersion:104},true));
});
for(const fault of ['none','plan','unknown','extra','lost','changed','race-close','race-open','owner','reused']){
 test('retained rows: '+fault,async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  for(const sql of barrierSchema)db.exec(sql);
  db.exec('UPDATE release_barrier SET epoch=1');
  const items=Array.from({length:8},(_,i)=>[i===7?1:0,i===0?'cron':'http','synthetic-'+i]);
  for(const row of items)db.prepare('INSERT INTO release_invocations(epoch,kind,id) VALUES (?,?,?)').run(...row);
  const list=()=>db.prepare('SELECT epoch,kind,id FROM release_invocations ORDER BY epoch,kind,id').all().map(r=>Object.values(r));
  const src=new URL('../../scripts/db-release-restart.mjs',import.meta.url);
  // Test a synthetic, separately compiled pin. No runtime override in the trusted runner.
  const js=readFileSync(src,'utf8').replace(/const fingerprint='[a-f0-9]{64}'/,"const fingerprint='"+digestItems(JSON.stringify(items))+"'").replaceAll(/from '(\.\/[^']+)'/g,(_,p)=>"from '"+new URL(p,src).href+"'");
  const sim=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
  const change=()=>db.exec("UPDATE release_invocations SET id='swapped' WHERE id='synthetic-1'");
  const context={control,database,runId,mode:fault==='plan'?'plan':'apply',cf:async(p,o)=>{
   if(p===path)return {uuid:control,name:'poppoo-release-control',version:'production'};
   assert.equal(p,path+'/query');
   const {sql,params=[]}=o.body;
   assert.match(sql,/^(SELECT |UPDATE release_barrier )/);
   if((fault==='race-close'&&sql.startsWith('UPDATE release_barrier SET owner=?'))||(fault==='race-open'&&sql.startsWith('UPDATE release_barrier SET owner=NULL')))change();
   return [{success:true,meta:{served_by_primary:true},results:db.prepare(sql).all(...params)}];
  }};
  await assert.rejects(restartControl(context).status(),/ROWS_CHANGED/);
  const client=sim.restartControl(context);
  assert.equal((await client.status()).retained,8);
  if(fault==='plan'||fault==='race-close'||fault==='unknown'){
   await assert.rejects(client.close(fault==='unknown'?'444':runId));
   assert.equal(db.prepare(barrierSql.status).get().owner,null);return;
  }
  const proof=await client.close(runId);
  assert.equal((await client.verify(proof)).retained,8);
  if(fault==='extra')db.exec("INSERT INTO release_invocations VALUES('new',1,'http')");
  if(fault==='lost')db.exec("DELETE FROM release_invocations WHERE id='synthetic-6'");
  if(fault==='changed')change();
  if(fault==='owner')db.exec("UPDATE release_barrier SET owner='555'");
  if(!['none','reused'].includes(fault)){
   await assert.rejects(client.open(proof));
   assert.notEqual(db.prepare(barrierSql.status).get().owner,null);return;
  }
  await client.open(proof);
  assert.deepEqual(list(),items);
  assert.equal(db.prepare(barrierSql.status).get().owner,null);
  await assert.rejects(client.open(proof));
  if(fault==='reused')await assert.rejects(sim.restartControl(context).close(runId));
 });
}

import {createPinnedRetainedControl,createRetainedEightControl,retainedFingerprint,retainedControlSql} from "../../scripts/db-release-control.mjs";
function retainedFixture(fault="",mode="apply"){
 const db=new DatabaseSync(":memory:");for(const sql of barrierSchema)db.exec(sql);
 db.exec("UPDATE release_barrier SET epoch=3");
 const items=Array.from({length:8},(_,i)=>[i===7?1:0,i===0?"cron":"http","0000000"+i+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]);
 for(const row of items)db.prepare("INSERT INTO release_invocations(epoch,kind,id) VALUES(?,?,?)").run(...row);
 const calls=[],rows=()=>db.prepare("SELECT epoch,kind,id FROM release_invocations ORDER BY epoch,kind,id").all().map(r=>Object.values(r));
 const swap=()=>db.exec("UPDATE release_invocations SET id='99999999-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE id='00000001-aaaa-aaaa-aaaa-aaaaaaaaaaaa'");
 const context={control,database,mode,runId,cf:async(p,o)=>{
  calls.push(o.body?.sql);
  if(p===path)return {uuid:control,name:"poppoo-release-control",version:"production"};
  assert.equal(p,path+"/query");
  const {sql,params=[]}=o.body;
  assert.match(sql,/^(SELECT |UPDATE release_barrier )/);
  if((fault==="race-close"&&sql===retainedControlSql.close)||(fault==="race-open"&&sql===retainedControlSql.open))swap();
  return [{success:true,meta:{served_by_primary:true},results:db.prepare(sql).all(...params)}];
 }};
 return {db,items,rows,calls,swap,context,client:createPinnedRetainedControl(context,retainedFingerprint(JSON.stringify(items)))};
}
test("DR12 retained eight: ordinary current-epoch work drains and retained rows survive reopening",async t=>{
 const f=retainedFixture();t.after(()=>f.db.close());
 await assert.rejects(createRetainedEightControl(f.context).status(),/DRIFT/); // synthetic rows are not the production pin
 assert.deepEqual(await f.client.status(),{epoch:3,owner:null,active:0,totalActive:8,retained:8});
 f.db.exec("INSERT INTO release_invocations VALUES('live',3,'http')");
 const proof=await f.client.close(runId);assert.equal(proof.epoch,4);
 assert.equal((await f.client.status()).active,1);
 await assert.rejects(f.client.open(proof),/NOT_DRAINED/);
 let sleeps=0;
 await waitForDrain({barrier:f.client,proof,maxChecks:2,intervalMs:0,sleep:async()=>{sleeps++;f.db.exec("DELETE FROM release_invocations WHERE id='live'");}});
 assert.equal(sleeps,1);await f.client.open(proof);
 assert.deepEqual(f.rows(),f.items);assert.equal((await f.client.status()).owner,null);
 await assert.rejects(f.client.open(proof),/OWNER/);
});
for(const fault of ["changed","lost","extra-old","race-close","race-open","owner","epoch","plan"]){
 test("DR12 retained eight rejects "+fault,async t=>{
  const f=retainedFixture(fault,fault==="plan"?"plan":"apply");t.after(()=>f.db.close());
  if(fault==="changed")f.swap();
  if(fault==="lost")f.db.exec("DELETE FROM release_invocations WHERE id='00000001-aaaa-aaaa-aaaa-aaaaaaaaaaaa'");
  if(fault==="extra-old")f.db.exec("INSERT INTO release_invocations VALUES('extra',0,'http')");
  if(["changed","lost","extra-old","race-close","plan"].includes(fault)){
   await assert.rejects(f.client.close(runId));assert.equal(f.db.prepare(barrierSql.status).get().owner,null);return;
  }
  const proof=await f.client.close(runId);
  if(fault==="owner")f.db.exec("UPDATE release_barrier SET owner='999'");
  if(fault==="epoch")f.db.exec("UPDATE release_barrier SET epoch=5");
  await assert.rejects(f.client.open(proof));
  assert.notEqual(f.db.prepare(barrierSql.status).get().owner,null);
 });
}

import {inspectFifthRetainedEight} from "../../scripts/db-release-control.mjs";
test("DR14-D fifth preflight rejects synthetic eight and ignores caller pin overrides without writes",async t=>{
 const f=retainedFixture();t.after(()=>f.db.close());
 const before=f.rows();
 await assert.rejects(inspectFifthRetainedEight({...f.context,pin:retainedFingerprint(JSON.stringify(f.items))}),/DB_RETAINED_STATE_DRIFT/);
 assert.deepEqual(f.rows(),before);
 assert.equal(f.db.prepare(barrierSql.status).get().owner,null);
 assert.ok(f.calls.filter(Boolean).every(sql=>sql.startsWith("SELECT ")));
});
for(const fault of ["lost","changed","extra-old"]){
 test("DR14-D fifth preflight fails closed on "+fault,async t=>{
  const f=retainedFixture();t.after(()=>f.db.close());
  if(fault==="lost")f.db.exec("DELETE FROM release_invocations WHERE epoch=1");
  if(fault==="changed")f.swap();
  if(fault==="extra-old")f.db.exec("INSERT INTO release_invocations VALUES('extra',0,'http')");
  const before=f.rows();
  await assert.rejects(inspectFifthRetainedEight(f.context),/DB_RETAINED_/);
  assert.deepEqual(f.rows(),before);
  assert.ok(f.calls.filter(Boolean).every(sql=>sql.startsWith("SELECT ")));
 });
}

import {inspectFifthReadOnly,dr12Evidence,fourthConsumedRef,fifthAttemptRef,failedFourthAttempt} from "../../scripts/db-release-fifth.mjs";
test("DR14-E integrated preflight rejects unapproved retained rows before any write",async t=>{
 const f=retainedFixture();t.after(()=>f.db.close());const calls=[];
 const gh=async(p,o)=>{
  calls.push(p);assert.equal(o.method,"GET");assert.equal(o.body,undefined);
  if(p==="/git/ref/"+fourthConsumedRef.slice(5))return {ref:fourthConsumedRef,object:{type:"commit",sha:failedFourthAttempt.candidate}};
  if(p==="/actions/runs/"+failedFourthAttempt.runId)return {id:Number(failedFourthAttempt.runId),run_number:25,workflow_id:448232137,head_sha:failedFourthAttempt.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
  if(p==="/git/ref/"+fifthAttemptRef.slice(5))throw Error("DB_FIFTH_UNUSED_LOCK_HTTP_404");
  const pin=dr12Evidence.runs.find(x=>p==="/actions/runs/"+x.id||p==="/actions/runs/"+x.id+"/jobs");assert.ok(pin);
  if(p.endsWith("/jobs"))return {total_count:pin.jobs.length,jobs:pin.jobs.map(name=>({name,status:"completed",conclusion:"success"}))};
  return {id:pin.id,run_number:pin.number,name:pin.name,head_sha:dr12Evidence.head,head_branch:dr12Evidence.branch,event:"push",run_attempt:1,status:"completed",conclusion:"success"};
 };
 const before=f.rows();
 await assert.rejects(inspectFifthReadOnly({gh,controlContext:f.context}),/DB_RETAINED_STATE_DRIFT/);
 assert.equal(calls.length,7);
 assert.deepEqual(f.rows(),before);assert.ok(f.calls.filter(Boolean).every(sql=>sql.startsWith("SELECT ")));
 for(const fault of ["old-missing","fifth-used","fifth-uncertain","ci-failed"]){
  const n=f.calls.length;
  const read=async(p,o)=>{
   if(fault==="old-missing"&&p==="/git/ref/"+fourthConsumedRef.slice(5))throw Error("HTTP_404");
   if(fault==="fifth-used"&&p==="/git/ref/"+fifthAttemptRef.slice(5))return {};
   if(fault==="fifth-uncertain"&&p==="/git/ref/"+fifthAttemptRef.slice(5))throw Error("HTTP_403");
   if(fault==="ci-failed"&&p==="/actions/runs/"+dr12Evidence.runs[0].id)return {};
   return gh(p,o);
  };
  await assert.rejects(inspectFifthReadOnly({gh:read,controlContext:f.context}));
  assert.equal(f.calls.length,n);
 }
});
