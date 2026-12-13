import test from "node:test";
import assert from "node:assert/strict";
import {assertLiveAdmissionScope,verifyLiveIntegrationCertificate,applyProduction,liveIntegrationCertificate as c} from "../../scripts/live-production-apply.mjs";
import {livePlanCertificate as p} from "../../scripts/live-apply-certificate.mjs";
const base="a".repeat(40),candidate="b".repeat(40);
function gitFixture(fault=""){
 return (cmd,...args)=>{
  if(cmd==="merge-base")return fault==="ancestry"?"0".repeat(40):args[0];
  if(cmd==="ls-tree"){
   const [ref,,path]=args;
   if(fault==="control"&&ref===candidate)return "100644 blob "+"f".repeat(40)+"\t"+path;
   return "100644 blob "+"d".repeat(40)+"\t"+path;
  }
  if(cmd==="diff"&&args[0]==="--name-only"){
   if(fault==="base"&&args[2]===p.base)return "data/talents.json";
   if(fault==="candidate"&&args[2]===c.head)return "portal-worker/index.js";
   return "";
  }
  if(cmd==="diff"&&args[0]==="--raw")return fault==="application"&&args[3]===base?"changed":"fixed";
  throw Error("unexpected git call");
 };
}
test("trusted LIVE admission scope rejects drift without opening APPLY",()=>{
 assert.equal(assertLiveAdmissionScope(base,candidate,gitFixture()),true);
 for(const [fault,error] of [["ancestry","ANCESTRY"],["base","BASE_DRIFT"],["candidate","TESTED_DRIFT"],["application","APP_DRIFT"],["control","CONTROL_DRIFT"]]){
  assert.throws(()=>assertLiveAdmissionScope(base,candidate,gitFixture(fault)),new RegExp(error));
 }
 assert.throws(applyProduction,/LIVE_APPLY_NOT_CERTIFIED/);
});
const run={id:c.runId,run_number:c.number,head_sha:c.head,run_attempt:1,path:".github/workflows/integrated-check.yml",head_branch:"development/streaming-experience-update",event:"push",status:"completed",conclusion:"success"};
const names=["LIVE offline release plan from reviewed production baseline","LIVE APPLY credential-free transition safety tests","Run node --experimental-sqlite --test portal-worker/tests/db_release_adapter.mjs"];
const jobs=["test","change-scope","public-browser-render","cache-build","chromium-media","mobile-media"].map(name=>({name,status:"completed",conclusion:"success",steps:name==="test"?names.map(name=>({name,conclusion:"success"})):[]}));
test("CI 921 certificate requires exact first run and regression checks",async()=>{
 const read=(r=run,j=jobs)=>async path=>{
  assert.ok(path==="/actions/runs/"+c.runId||path==="/actions/runs/"+c.runId+"/jobs");
  return path.endsWith("/jobs")?{jobs:j}:r;
 };
 assert.equal(await verifyLiveIntegrationCertificate(read()),true);
 await assert.rejects(verifyLiveIntegrationCertificate(read({...run,run_attempt:2})),/CI_CERT/);
 await assert.rejects(verifyLiveIntegrationCertificate(read({...run,conclusion:"failure"})),/CI_NOT_GREEN/);
 await assert.rejects(verifyLiveIntegrationCertificate(read(run,jobs.map(j=>({...j,steps:j.steps.filter(s=>s.name!==names[2])})))),/REGRESSION/);
});
