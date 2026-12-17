import test from "node:test";
import assert from "node:assert/strict";
import {assertInvocation,assertControlRead,assertGreen,assertReviewedDelta} from "../../scripts/social-production-plan.mjs";
import {retainedControlSql} from "../../scripts/db-release-control.mjs";
import {schemaSql} from "../../scripts/release-renewal.mjs";
const candidate="b".repeat(40),id="11111111-2222-3333-4444-555555555555",root="/d1/database/"+id;
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:"a".repeat(40)};
test("trusted main only",()=>{
 assert.doesNotThrow(()=>assertInvocation(env,candidate));
 for(const [k,v] of Object.entries({GITHUB_ACTIONS:"false",GITHUB_EVENT_NAME:"push",GITHUB_REPOSITORY:"other/repo",GITHUB_REF:"refs/heads/dev",GITHUB_ACTOR:"other",GITHUB_TRIGGERING_ACTOR:"other",GITHUB_RUN_ATTEMPT:"2",GITHUB_SHA:"bad"}))assert.throws(()=>assertInvocation({...env,[k]:v},candidate));
 assert.throws(()=>assertInvocation(env,env.GITHUB_SHA));
 assert.throws(()=>assertInvocation(env,"bad"));
});
test("control transport only permits fixed reads",()=>{
 assert.doesNotThrow(()=>assertControlRead(root,{},id));
 for(const sql of [schemaSql,retainedControlSql.status])assert.doesNotThrow(()=>assertControlRead(root+"/query",{method:"POST",body:{sql}},id));
 for(const sql of [retainedControlSql.close,retainedControlSql.open,"DELETE FROM release_invocations","SELECT * FROM accounts",retainedControlSql.status+"; DELETE FROM release_invocations"])assert.throws(()=>assertControlRead(root+"/query",{method:"POST",body:{sql}},id));
 assert.throws(()=>assertControlRead(root,{method:"DELETE"},id));
 assert.throws(()=>assertControlRead(root+"/query",{method:"POST",body:{sql:schemaSql,params:[]}},id));
 assert.throws(()=>assertControlRead(root+"/other",{},id));
});
test("exact successful CI and offline rehearsal required",()=>{
 const run={head_sha:candidate,head_branch:"development/social-link-update-integrated",event:"push",status:"completed",conclusion:"success"};
 const jobs=["test","change-scope","public-browser-render","cache-build","chromium-media","mobile-media"].map(name=>({name,status:"completed",conclusion:"success",steps:name==="test"?[{name:"SOCIAL LINK offline migration rehearsal 113 to 116",conclusion:"success"}]:[]}));
 assert.doesNotThrow(()=>assertGreen(run,jobs,candidate));
 for(const k of Object.keys(run))assert.throws(()=>assertGreen({...run,[k]:"invalid"},jobs,candidate));
 for(let i=0;i<jobs.length;i++)assert.throws(()=>assertGreen(run,jobs.filter((_,j)=>i!==j),candidate));
 assert.throws(()=>assertGreen(run,jobs.map(j=>({...j,steps:[]})),candidate));
});

test("reviewed delta and all migration pins are mandatory",()=>{
 const base=env.GITHUB_SHA,reviewBase="47a525d6b44253f70724be7fd5b3d6ef2269ab07",reviewCandidate="2977fd6675a5f162a48672514fdc058e421ac34b";
 const pins={"0114_social_link_jobs.sql":"0edfd51a00d3a18434658c97bc1ec076d31281ce","0115_social_link_api_budget.sql":"002a1f67859b3f655dc4ef9d72364436ca1e0d1e","0116_social_link_templates.sql":"7cf296ffdc2ae413042ef5f3e0fe56a25a8785ed"};
 const fake=(...a)=>{if(a[0]==="merge-base")return a[1];if(a[0]==="rev-parse")return pins[a[1].split("/").at(-1)];if(a[1]==="--name-only")return "";if(a[0]==="diff")return ":000000 100644 0000000 abcdef0 A\tportal-worker/social-link-store.mjs";throw Error("unexpected");};
 assert.equal(assertReviewedDelta(base,candidate,fake),true);
 for(const altered of [(...a)=>a[0]==="rev-parse"?"wrong":fake(...a),(...a)=>a[1]==="--name-only"?"scripts/db-release-plan.mjs":fake(...a),(...a)=>a[0]==="diff"&&a.includes(reviewCandidate)?"other":fake(...a),(...a)=>a[0]==="merge-base"?"wrong":fake(...a)])assert.throws(()=>assertReviewedDelta(base,candidate,altered));
});
