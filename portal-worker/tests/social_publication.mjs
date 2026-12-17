import test from "node:test";
import assert from "node:assert/strict";
import {createSocialPublication,waitSocialPages} from "../../scripts/social-publication.mjs";
import {socialPlanCertificate as c} from "../../scripts/social-apply-admission.mjs";
function fixture({failedPages=false,analyticsFailure=false,drift=false}={}){
 let head=c.base,stage="migrated",completed=1;const calls=[];
 const main=async()=>head;
 const gh=async p=>p.includes("/runs?")?{workflow_runs:failedPages?[]:[{id:123,workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:c.candidate,head_branch:"main",event:"push",status:"completed",conclusion:"success"}]}:{jobs:[{name:"deploy",status:"completed",conclusion:"success",steps:[{name:"Deploy",status:"completed",conclusion:"success"}]}]};
 const worker={status:()=>({completed}),transition:async p=>{calls.push(p);completed++}};
 const writer={status:()=>({stage}),publish:async()=>{calls.push("publish");head=c.candidate;stage="published"}};
 const maintenance={verifyDrained:async v=>assert.equal(v,116),reopen:async p=>{assert.equal(p.verified,true);calls.push("reopen")}};
 const checks={assertCandidateMaintenance:async()=>{},assertAnalyticsPublication:async()=>{calls.push("analytics");if(analyticsFailure)throw Error("analytics");if(drift)head="a".repeat(40)},assertFinalHealth:async()=>calls.push("health")};
 return {calls,p:createSocialPublication({worker,writer,maintenance,checks,gh,main,attempts:1,sleep:async()=>{}})};
}
test("publication checks precede exit and barrier reopening",async()=>{const {p,calls}=fixture();assert.deepEqual(await p.run(),{status:"published",pagesRunId:123,target:116,productionAuthorized:false});assert.deepEqual(calls,["candidate","publish","analytics","exit","reopen","health"]);await assert.rejects(p.run())});
test("failed Pages, analytics, or changed main hold maintenance",async()=>{for(const opts of [{failedPages:true},{analyticsFailure:true},{drift:true}]){const {p,calls}=fixture(opts);await assert.rejects(p.run());assert.equal(p.status().failed,true);assert.equal(calls.includes("exit"),false);assert.equal(calls.includes("reopen"),false);await assert.rejects(p.run())}});
test("incorrect Pages job cannot be accepted",async()=>{await assert.rejects(waitSocialPages({main:async()=>c.candidate,gh:async p=>p.includes("/runs?")?{workflow_runs:[{id:123,workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:c.candidate,head_branch:"main",event:"push",status:"completed",conclusion:"success"}]}:{jobs:[]},attempts:1}),/UNCONFIRMED/)});
