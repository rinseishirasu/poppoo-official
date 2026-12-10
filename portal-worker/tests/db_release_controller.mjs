import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {assertCandidateScope,executeIntegratedRelease} from "../../scripts/db-release-controller.mjs";
const base="a".repeat(40),candidate="b".repeat(40),database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",sql="CREATE TABLE fixture (id INTEGER PRIMARY KEY);",digest=createHash("sha256").update(sql).digest("hex"),name="0097_fixture.sql",schema="1".repeat(64),initial="0".repeat(64);
const migration={version:97,name,path:"portal-worker/migrations/"+name,sql,digest},prepared={plan:{base,candidate,baselineVersion:96,targetVersion:97,baselineSchemaSha256:initial,targetSchemaSha256:schema,steps:[{version:97,name,sha256:digest,schemaSha256:schema}]},migrations:[migration]};
test("candidate only changes approved worker and append-only SQL files",()=>{
 const files=[{path:"portal-worker/index.js",status:"M",mode:"100644"},{path:migration.path,status:"A",mode:"100644"}];assert.doesNotThrow(()=>assertCandidateScope(files));
 for(const f of [{path:".github/workflows/release.yml",status:"M",mode:"100644"},{path:"scripts/db-release-controller.mjs",status:"M",mode:"100644"},{path:"data/schedule.json",status:"M",mode:"100644"},{path:"portal-worker/migrations/0001_old.sql",status:"M",mode:"100644"},{path:"portal-worker/module.mjs",status:"A",mode:"120000"}])assert.throws(()=>assertCandidateScope([...files,f]));
});
function fixture(fault=""){
 const calls=[];let maintenance=false,writes=0,revision=96;
 const track=n=>{calls.push(n);if(n===fault)throw Error("fault:"+n)};
 const io={log:n=>calls.push(n),assertState:async x=>{track("state:"+x.phase+":"+x.version);assert.equal(x.version,revision);},assertStrictGateDeployed:async()=>track("gate"),assertIdle:async()=>track("idle"),acquireLock:async()=>track("lock"),
 enterMaintenance:async()=>{track("enter");maintenance=true;},assertMaintenance:async()=>{track("maintenance");assert.equal(maintenance,true);},drainWriters:async()=>track("drain"),getRecoveryPoint:async()=>({bookmark:"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683",checkedAt:new Date().toISOString()}),persistRecoveryPoint:async()=>({durable:true,verified:true,digest:"d".repeat(64)}),
 writeBatch:async r=>{writes++;track("write");assert.equal(maintenance,true);revision=97;return r.body.batch.map(()=>({success:true}));},assertIntegrity:async()=>track("integrity"),
 uploadCandidateWorker:async()=>{track("upload");assert.equal(maintenance,true);},assertCandidateMaintenance:async()=>{track("candidate");assert.equal(maintenance,true);},publishCandidateMain:async()=>track("publish"),waitCandidatePages:async()=>{track("pages");return {head:fault==="bad-pages"?base:candidate,runId:123};},
 exitMaintenance:async()=>{track("exit");maintenance=false;},assertFinalHealth:async()=>track("final")};
 return {calls,get writes(){return writes},get maintenance(){return maintenance},args:{mode:"apply",enabled:true,paused:true,prepared,ledger:"absent",database,io}};
}
test("plan is read only",async()=>{const x=fixture();const r=await executeIntegratedRelease({...x.args,mode:"plan"});assert.equal(r.status,"planned");assert.equal(x.writes,0);assert.deepEqual(x.calls,["state:normal:96","gate","idle"]);});
test("one ordered release, exit only after pages and checks",async()=>{const x=fixture(),r=await executeIntegratedRelease(x.args);assert.equal(r.status,"applied");assert.equal(x.writes,1);assert.equal(x.maintenance,false);for(const [a,b] of [["write","upload"],["upload","publish"],["publish","pages"],["pages","exit"],["exit","final"]])assert.ok(x.calls.indexOf(a)<x.calls.indexOf(b));assert.equal(x.calls.at(-1),"DB_INTEGRATED_RELEASE_SUCCESS");});
for(const f of ["write","upload","candidate","publish","pages","bad-pages","exit","final"])test("stop on "+f,async()=>{const x=fixture(f);await assert.rejects(executeIntegratedRelease(x.args));assert.equal(x.writes,1);assert.equal(x.calls.filter(s=>s==="write").length,1);assert.ok(!x.calls.includes("DB_INTEGRATED_RELEASE_SUCCESS"));if(!["exit","final"].includes(f)){assert.equal(x.maintenance,true);assert.ok(!x.calls.includes("exit"));}if(f==="final")assert.equal(x.maintenance,false);});
