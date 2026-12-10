import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {approvedBatches,assertExactBatch,executeMigrations,strictControls} from "../../scripts/db-release-execute.mjs";
const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",base="a".repeat(40),candidate="b".repeat(40),baseline="0".repeat(64);
const hash=s=>createHash("sha256").update(s).digest("hex");
const migrations=[97,98].map(version=>{const name=String(version).padStart(4,"0")+"_fixture.sql",sql="CREATE TABLE fixture_"+version+" (id INTEGER PRIMARY KEY);";return {name,path:"portal-worker/migrations/"+name,version,sql,digest:hash(sql)}});
const steps=migrations.map((m,i)=>({name:m.name,version:m.version,sha256:m.digest,schemaSha256:String(i+1).repeat(64)}));
const plan={base,candidate,baselineVersion:96,targetVersion:98,baselineSchemaSha256:baseline,targetSchemaSha256:steps.at(-1).schemaSha256,steps};
function fixture(fault=""){
 const calls=[],args={mode:"apply",enabled:true,paused:true,plan,migrations,ledger:"verified",database:id};
 let phase="normal",schema=baseline,version=96,writes=0;
 const track=s=>{calls.push(s);if(fault===s)throw Error("fault:"+s)};
 const io={
  log:(s)=>calls.push(s),
  assertState:async x=>{track("state:"+x.phase+":"+x.version);assert.equal(x.phase,phase);assert.equal(x.schema,schema);assert.equal(x.version,version);},
  assertStrictGateDeployed:async()=>track("gate"),
  assertIdle:async()=>track("idle"),
  acquireLock:async()=>track("lock"),
  enterMaintenance:async controls=>{assert.deepEqual(controls,strictControls);phase="maintenance";track("enter");},
  assertMaintenance:async()=>{track("maintenance");assert.equal(phase,"maintenance");},
  drainWriters:async()=>track("drain"),
  getRecoveryPoint:async()=>{track("bookmark");return {bookmark:"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683",checkedAt:new Date().toISOString()};},
  persistRecoveryPoint:async()=>{track("persist");return {durable:fault!=="receipt",verified:true,digest:"a".repeat(64)};},
  writeBatch:async r=>{writes++;track("write:"+writes);assert.equal(phase,"maintenance");const s=steps[writes-1];schema=s.schemaSha256;version=s.version;return r.body.batch.map(()=>({success:fault!=="ambiguous"}));},
  assertIntegrity:async()=>track("integrity")
 };
 return {args:{...args,io},calls,get writes(){return writes},get phase(){return phase}};
}
test("exact approved batches and ledger policy",()=>{
 const b=approvedBatches(plan,migrations,"verified");assert.equal(b[0].body.batch.length,2);assert.equal(approvedBatches(plan,migrations,"absent")[0].body.batch.length,1);
 assert.throws(()=>approvedBatches(plan,[{...migrations[0],sql:"DROP TABLE accounts;"},migrations[1]],"verified"),/MISMATCH/);
 const path="/d1/database/"+id+"/query";assert.doesNotThrow(()=>assertExactBatch({database:id,path,method:"POST",body:b[0].body,approved:b[0]}));
 assert.throws(()=>assertExactBatch({database:id,path,method:"POST",body:b[1].body,approved:b[0]}),/FORBIDDEN/);
 assert.throws(()=>assertExactBatch({database:id,path:path.replace("/query","/time_travel/restore"),method:"POST",body:b[0].body,approved:b[0]}),/FORBIDDEN/);
});
test("plan and disabled apply have zero adapter calls",async()=>{
 const x=fixture();assert.equal((await executeMigrations({...x.args,mode:"plan"})).writes,0);
 await assert.rejects(executeMigrations({...x.args,enabled:false}),/DISABLED/);assert.deepEqual(x.calls,[]);
});
test("ordered migration, durable recovery first, maintenance held",async()=>{
 const x=fixture();const r=await executeMigrations(x.args);assert.equal(r.status,"migrated-maintenance-held");assert.equal(x.writes,2);assert.equal(x.phase,"maintenance");
 assert.ok(x.calls.indexOf("persist")<x.calls.indexOf("write:1"));assert.ok(x.calls.indexOf("lock")<x.calls.indexOf("enter"));
 assert.ok(x.calls.indexOf("state:maintenance:97")<x.calls.indexOf("write:2"));assert.equal(x.calls.at(-1),"DB_MIGRATIONS_COMPLETE_MAINTENANCE_HELD");
});
for(const fault of ["gate","idle","lock","enter","drain","bookmark","persist","receipt","state:maintenance:96","write:1","ambiguous","state:maintenance:97","integrity","write:2"])test("stops without retry at "+fault,async()=>{
 const x=fixture(fault);await assert.rejects(executeMigrations(x.args));
 const n=["write:1","ambiguous","state:maintenance:97","integrity"].includes(fault)?1:fault==="write:2"?2:0;
 assert.equal(x.writes,n);if(!["gate","idle","lock"].includes(fault)){assert.equal(x.phase,"maintenance");assert.equal(x.calls.at(-1),"DB_RELEASE_STOP_MAINTENANCE_REVIEW_REQUIRED");}
});
