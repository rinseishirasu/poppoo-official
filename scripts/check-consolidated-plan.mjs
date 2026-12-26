import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {git} from "./release-renewal.mjs";
import {assertCandidateScope} from "./db-release-controller.mjs";
import {base,candidate,changes,checkScope,checkReferences,checkSchema} from "./consolidated-offline-plan.mjs";
const list=changes(base,candidate);
const others=list.filter(f=>!f.path.startsWith("portal-worker/"));
const parents=git("show","-s","--format=%P",candidate).split(" ");
const schedule=git("rev-parse",base+":data/schedule.json"),changed="1".repeat(40);
test("pinned payload is isolated from production authorization",()=>{
 assert.deepEqual(checkScope(list),{changed:82,worker:67,supplemental:15});
 assert.throws(()=>assertCandidateScope(list),/DB_RELEASE_SCOPE_FORBIDDEN/);
 const path=fileURLToPath(new URL("./consolidated-offline-plan.mjs",import.meta.url));
 const result=spawnSync(process.execPath,["--experimental-sqlite",path,base,candidate,"--apply"],{encoding:"utf8"});
 assert.equal(result.status,1);assert.match(result.stderr,/CONSOLIDATED_USAGE/);
});
test("every supplemental blob, status, path and mode is pinned",()=>{
 for(const file of others){
  for(const delta of [{sha:changed},{mode:"120000"},{status:"D"},{path:"scripts/other.mjs"}]){
   assert.throws(()=>checkScope(list.map(f=>f===file?{...f,...delta}:f)),/SUPPLEMENTAL_DRIFT/);
  }
 }
 assert.throws(()=>checkScope(list.slice(1)),/COUNT/);
 assert.throws(()=>checkScope([...list,list[0]]),/COUNT/);
});
test("unexpected data, consent, migration order and file modes stop the plan",()=>{
 const entry=list.find(f=>f.path==="portal-worker/index.js");
 const migration=list.find(f=>f.path.startsWith("portal-worker/migrations/0114_"));
 for(const path of ["data/schedule.json","portal-worker/membership-consent.mjs","portal-worker/tests/membership_consent.mjs","portal-worker/migrations/0114_membership_consent.sql"]){
  assert.throws(()=>checkScope(list.map(f=>f===entry?{...f,path}:f)),/SPLIT|MEMBERSHIP/);
 }
 assert.throws(()=>checkScope(list.map(f=>f===migration?{...f,path:"portal-worker/migrations/0124_unreviewed.sql"}:f)),/MIGRATIONS/);
 assert.throws(()=>checkScope(list.map(f=>f===entry?{...f,mode:"100755"}:f)),/MODE_OR_STATUS/);
});
test("stale main, changed candidate, swapped parents and lost schedule are rejected",()=>{
 checkReferences(base,candidate,parents,schedule,git("rev-parse",candidate+":data/schedule.json"));
 for(const args of [[changed,candidate,parents,schedule,schedule],[base,changed,parents,schedule,schedule],[base,candidate,[...parents].reverse(),schedule,schedule],[base,candidate,parents,schedule,changed],[base,candidate,parents,changed,changed]]){
  assert.throws(()=>checkReferences(...args),/REFRESH_REQUIRED|PARENTS|SCHEDULE/);
 }
});
test("CI #1059 expected schemas, additive object count and zero live writes stay fixed",()=>{
 const plan={baselineVersion:113,targetVersion:123,liveWrites:0,
  baselineSchemaSha256:"23747734c23846a69b38f51dd040949e48d9eff36bc5a21e660958fff7d7e182",
  targetSchemaSha256:"15eeafb791d9a33eabf1744e10edb3daf1fa02d46fa8ea87526d7cf2616edbe3",
  steps:[3,2,2,4,4,4,4,4,4,4].map(objectsAdded=>({objectsAdded}))};
 checkSchema(plan);
 for(const delta of [{liveWrites:1},{baselineVersion:112},{targetVersion:124},{baselineSchemaSha256:""},{targetSchemaSha256:""},
  {steps:plan.steps.slice(1)},{steps:plan.steps.map(x=>({objectsAdded:x.objectsAdded+1}))}]){
  assert.throws(()=>checkSchema({...plan,...delta}),/PLAN|SCHEMA_DRIFT/);
 }
});
