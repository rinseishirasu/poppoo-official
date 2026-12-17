import test from "node:test";
import assert from "node:assert/strict";
import {createSocialReleaseCoordinator,socialRecoveryDisposition} from "../../scripts/social-release-coordinator.mjs";
import {socialPlanCertificate as c} from "../../scripts/social-apply-admission.mjs";
function fixture(fail){
 const calls=[];let head=c.base,stage="initial",completed=0,gate="initial";
 const migration={status:()=>({writer:{stage}}),run:async()=>{calls.push("migration");stage="locked";if(fail==="migration")throw Error("ambiguous");stage="migrated";completed=1;gate="drained";return {status:"migrated-maintenance-held",target:116,writes:3}},publicationWriter:()=>({status:()=>({stage}),publish:async()=>{calls.push("publish");stage="published";head=c.candidate}})};
 const worker={status:()=>({completed}),transition:async p=>{calls.push(p);completed++}};
 const maintenance={status:()=>({stage:gate}),verifyDrained:async()=>assert.equal(gate,"drained"),reopen:async()=>{calls.push("reopen");gate="reopened"}};
 const gh=async p=>p.includes("/runs?")?{workflow_runs:fail==="pages"?[]:[{id:123,workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:c.candidate,head_branch:"main",event:"push",status:"completed",conclusion:"success"}]}:{jobs:[{name:"deploy",status:"completed",conclusion:"success",steps:[{name:"Deploy",status:"completed",conclusion:"success"}]}]};
 const publicationChecks={assertCandidateMaintenance:async()=>{},assertAnalyticsPublication:async()=>{if(fail==="analytics")throw Error("analytics")},assertFinalHealth:async()=>{}};
 return {calls,r:createSocialReleaseCoordinator({migration,worker,maintenance,publicationChecks,gh,main:async()=>head,attempts:1})};
}
test("migration and publication share one attempt",async()=>{const {r,calls}=fixture();assert.equal((await r.run()).status,"published");assert.deepEqual(calls,["migration","candidate","publish","exit","reopen"]);await assert.rejects(r.run());});
test("failures never retry or reopen automatically",async()=>{for(const fail of ["migration","pages","analytics"]){const {r,calls}=fixture(fail);await assert.rejects(r.run());assert.equal(r.status().failed,true);assert.equal(calls.includes("reopen"),false);assert.equal(r.recoveryDisposition().automaticRetry,false);assert.equal(r.recoveryDisposition().status,"operator-review-required");await assert.rejects(r.run());assert.equal(calls.filter(x=>x==="migration").length,1)}});
test("unknown or partial state always needs review",()=>{for(const stage of ["migration","publication","unknown"]){const r=socialRecoveryDisposition({stage});assert.equal(r.status,"operator-review-required");assert.equal(r.automaticRollback,false);assert.equal(r.automaticUnlock,false)}});
