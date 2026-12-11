import test from "node:test";
import assert from "node:assert/strict";
import {assertDomainMailDormant,validateDbInvocation,verifyRemoteCandidate,makePlanTransports,validateApplyCredentials} from "../../scripts/db-release-runner.mjs";
const base="a".repeat(40),candidate="b".repeat(40),branch="development/db-release-0097";
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:base,DB_RELEASE_ENABLED:"true"};
test("trusted plan invocation, apply hard-disabled even with authorization",()=>{
 const args={candidate,mode:"plan",paused:"false"};assert.doesNotThrow(()=>validateDbInvocation(env,args));
 assert.throws(()=>validateDbInvocation(env,{...args,mode:"apply",paused:"true"}),/NOT_CERTIFIED/);
 for(const e of [{GITHUB_REF:"refs/heads/dev"},{GITHUB_ACTOR:"other"},{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_EVENT_NAME:"push"}])assert.throws(()=>validateDbInvocation({...env,...e},args),/TRUSTED/);
 assert.throws(()=>validateDbInvocation(env,{...args,candidate:base}),/USAGE/);
});
function remote(fault="",domain=false){
 const files=[{path:"portal-worker/index.js",status:"M"},{path:"portal-worker/migrations/0097_fixture.sql",status:"A"}],prepared={plan:{base,candidate,...(domain?{targetVersion:103}:{})},branch,files};
 let reads=0;
 const gh=async p=>{
  if(p==="/git/ref/heads/main"){reads++;return {object:{sha:fault==="drift"&&reads>1?candidate:base}};}
  if(p==="/git/ref/heads/"+branch)return {object:{sha:candidate}};
  if(p.startsWith("/compare/"))return {behind_by:fault==="diverged"?1:0,ahead_by:1,merge_base_commit:{sha:base},files:files.map(f=>({filename:f.path,status:fault==="scope"?"removed":f.status==="A"?"added":"modified"}))};
  if(p.includes("/workflows/"))return {workflow_runs:[{id:123,run_number:9,head_sha:fault==="wrong-sha"?base:candidate,head_branch:branch,event:"push",status:"completed",conclusion:"success"}]};
  return {jobs:["test","public-browser","cache-build","mobile-media",...(domain?["custom-domain","domain-mail-db-plan"]:[])].filter(name=>!(fault==="missing-domain"&&name==="custom-domain")).map(name=>({name,status:"completed",conclusion:(fault==="job"&&name==="mobile-media")||(fault==="db-plan"&&name==="domain-mail-db-plan")?"skipped":"success"}))};
 };return {gh,prepared};
}
test("exact remote scope and all four CI jobs",async()=>{const x=remote();assert.equal(await verifyRemoteCandidate(x.gh,x.prepared),9);for(const fault of ["drift","diverged","scope","wrong-sha","job"]){const y=remote(fault);await assert.rejects(verifyRemoteCandidate(y.gh,y.prepared));}});
test("plan transport denies all writes before network",()=>{
 const database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",x=makePlanTransports({account:"a".repeat(32),token:"fixture",githubToken:"fixture",database,base,candidate,branch}),p="/d1/database/"+database;
 assert.throws(()=>x.worker("/workers/scripts/poppoo-member-portal",{method:"PUT",body:new FormData()}),/FORBIDDEN/);
 assert.throws(()=>x.d1(p+"/query",{method:"POST",body:{batch:[{sql:"CREATE TABLE x(a)"}]}}),/FORBIDDEN|READ_ONLY/);
 assert.throws(()=>x.d1(p+"/query",{method:"POST",body:{sql:"DELETE FROM accounts"}}),/FORBIDDEN|READ_ONLY/);
 assert.throws(()=>x.d1(p+"/query",{method:"POST",body:{sql:"SELECT 1; DELETE FROM accounts"}}),/FORBIDDEN|READ_ONLY/);
 assert.throws(()=>x.d1(p+"/query",{method:"POST",body:{sql:"SELECT * FROM accounts"}}),/FORBIDDEN/);
 assert.throws(()=>x.gh("/git/refs",{method:"POST",body:{}}),/FORBIDDEN/);
 assert.throws(()=>x.recovery(),/FORBIDDEN/);
});

test("final credentials must be present, distinct and syntactically valid before network",()=>{
 const e={DB_WORKER_TOKEN:"worker",DB_D1_TOKEN:"business",DB_CONTROL_TOKEN:"control",RELEASE_GITHUB_TOKEN:"github",DB_RECOVERY_TOKEN:"recovery",DB_RECOVERY_KEY:"a".repeat(64),DB_RECOVERY_REPOSITORY_ID:"1491232812"};
 assert.doesNotThrow(()=>validateApplyCredentials(e));
 for(const patch of [{DB_CONTROL_TOKEN:"business"},{DB_WORKER_TOKEN:""},{DB_RECOVERY_KEY:"invalid"},{DB_RECOVERY_REPOSITORY_ID:"0"},{DB_RECOVERY_REPOSITORY_ID:"999999999999999999999999"}])assert.throws(()=>validateApplyCredentials({...e,...patch}));
});

test("domain-mail profile cannot invoke apply and requires both additional CI jobs",async()=>{
 const e={...env,DB_RELEASE_DOMAIN_MAIL_PLAN:"true"};
 assert.doesNotThrow(()=>validateDbInvocation(e,{candidate,mode:"plan",paused:"false"}));
 assert.throws(()=>validateDbInvocation(e,{candidate,mode:"apply",paused:"true"}),/DB_DOMAIN_PLAN_READ_ONLY/);
 const x=remote("",true);assert.equal(await verifyRemoteCandidate(x.gh,x.prepared),9);
 for(const fault of ["missing-domain","db-plan","job"]){const y=remote(fault,true);await assert.rejects(verifyRemoteCandidate(y.gh,y.prepared),/CI_JOBS_NOT_GREEN/);}
});

test("initial domain mail source deployment refuses active domain or mail flags",()=>{
 const settings={bindings:[{name:"DB",type:"d1"},{name:"POPPOO_MAIL_ROUTING_ENABLED",type:"plain_text",text:"false"}]};
 assert.doesNotThrow(()=>assertDomainMailDormant({},settings));
 assert.doesNotThrow(()=>assertDomainMailDormant({POPPOO_PUBLIC_DOMAIN:"",POPPOO_PORTAL_DOMAIN:""},{bindings:[]}));
 for(const e of [{POPPOO_PUBLIC_DOMAIN:"poppoo.jp"},{POPPOO_PORTAL_DOMAIN:"portal.poppoo.jp"}])assert.throws(()=>assertDomainMailDormant(e,settings),/CUTOVER_NOT_DORMANT/);
 for(const b of [{name:"POPPOO_MAIL_ROUTING_ENABLED",type:"plain_text",text:"true"},{name:"POPPOO_MAIL_SEND_ENABLED",type:"secret_text"},{name:"POPPOO_MAIL_ACCOUNT_RECOVERY_ENABLED",type:"plain_text",text:"invalid"}])assert.throws(()=>assertDomainMailDormant({},{bindings:[b]}),/FLAGS_NOT_DORMANT/);
 assert.throws(()=>assertDomainMailDormant({},null),/BINDINGS_UNAVAILABLE/);
});
