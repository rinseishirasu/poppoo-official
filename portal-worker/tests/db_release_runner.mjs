import test from "node:test";
import assert from "node:assert/strict";
import {assertMailGeneralDormant,assertDomainMailDormant,validateDbInvocation,verifyRemoteCandidate,makePlanTransports,validateApplyCredentials,selectApplyTransport,thirdAttemptCertificate,assertThirdAttemptGitScope,verifyThirdPlanEvidence,fourthAttemptCertificate,verifyFourthPlanEvidence,createCloudflareRequestGuard,makeFourthHistoryRecoveryRead,assertFourthIncidentReport,assertFourthAttemptGitScope,assertFourthLockUnused,selectPlanCredentials,adapterRecoveryCredentials,fourthAuditCertificate,assertFourthAuditGitScope,verifyFourthAuditEvidence} from "../../scripts/db-release-runner.mjs";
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

test("0104 profile is explicit, exclusive and retains production write guards",()=>{
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true"},args={candidate,mode:"apply",paused:"true"};
 assert.throws(()=>validateDbInvocation(e,args),/APPLY_SUSPENDED/);
 assert.throws(()=>validateDbInvocation(e,{...args,paused:"false"}),/DISABLED_OR_WRITERS_ACTIVE/);
 assert.throws(()=>validateDbInvocation({...e,DB_RELEASE_ENABLED:"false"},args),/DISABLED_OR_WRITERS_ACTIVE/);
 assert.throws(()=>validateDbInvocation({...e,DB_RELEASE_DOMAIN_MAIL_APPLY:"true"},args),/PROFILE_CONFLICT/);
 assert.throws(()=>validateDbInvocation({...e,GITHUB_REF:"refs/heads/dev"},args),/TRUSTED/);
 assert.doesNotThrow(()=>validateDbInvocation(e,{candidate,mode:"plan",paused:"false"}));
});
test("0104 candidate requires the DB rehearsal job and all ordinary jobs",async()=>{
 const x=remote();x.prepared.plan.targetVersion=104;
 await assert.rejects(verifyRemoteCandidate(x.gh,x.prepared),/CI_JOBS_NOT_GREEN/);
 const gh=async p=>{const result=await x.gh(p);if(p.endsWith("/jobs"))result.jobs.push({name:"domain-mail-db-plan",status:"completed",conclusion:"success"});return result;};
 assert.equal(await verifyRemoteCandidate(gh,x.prepared),9);
});
test("0104 permits only existing pilot service flags; rejects new rollout flags",()=>{
 const bindings=["RESERVATION","ROUTING","SEND","LIFECYCLE","PILOT","PILOT_ACTIVATION"].map(x=>({name:"POPPOO_MAIL_"+x+"_ENABLED",type:"plain_text",text:"true"}));
 bindings.push({name:"POPPOO_MAIL_SENDER",type:"send_email"});
 assert.doesNotThrow(()=>assertMailGeneralDormant({bindings}));
 for(const n of ["GENERAL_SETUP","LINKED_SETUP","LOGIN","ACTIVATION","ACCOUNT_RECOVERY","COMMON_ROUTING","MIGRATION_WRITE"])assert.throws(()=>assertMailGeneralDormant({bindings:[...bindings,{name:"POPPOO_MAIL_"+n+"_ENABLED",type:"plain_text",text:"true"}]}),/NEW_FLAG_ACTIVE/);
 assert.throws(()=>assertMailGeneralDormant({bindings:bindings.slice(1)}),/PILOT_FLAGS/);
 assert.throws(()=>assertMailGeneralDormant({bindings:bindings.slice(0,-1)}),/SENDER_MISSING/);
});

test("0104 reapply requires explicit frozen profile, never a rerun",()=>{
 const args={candidate,mode:"apply",paused:"true"},retry={...env,DB_RELEASE_MAIL_GENERAL_REAPPLY:"true"};
 assert.throws(()=>validateDbInvocation(retry,args),/REAPPLY_PROFILE_REQUIRED/);
 assert.throws(()=>validateDbInvocation({...retry,DB_RELEASE_MAIL_GENERAL_0104:"true"},args),/APPLY_SUSPENDED/);
 assert.throws(()=>validateDbInvocation({...retry,DB_RELEASE_MAIL_GENERAL_0104:"true",GITHUB_RUN_ATTEMPT:"2"},args),/TRUSTED/);
 assert.throws(()=>validateDbInvocation({...retry,DB_RELEASE_MAIL_GENERAL_0104:"true"},{...args,paused:"false"}),/WRITERS_ACTIVE/);
});

test("rollback detail route remains read-only and unavailable to ordinary plans",()=>{
 const database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",args={account:"a".repeat(32),token:"fixture",githubToken:"fixture",database,base,candidate,branch};
 const path="/workers/scripts/poppoo-member-portal/versions/baeb88b9-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 assert.throws(()=>makePlanTransports(args).worker(path,{}),/WORKER_PATH/);
 const x=makePlanTransports({...args,reapply:true});
 assert.throws(()=>x.worker(path,{method:"PATCH",body:{}}),/WRITE_FORBIDDEN/);
 assert.throws(()=>x.worker(path+"?extra=1",{}),/WORKER_PATH/);
});

test("DR04 probe is plan-only and exact path scoped",()=>{
 const p={candidate,mode:"plan",paused:"false"},e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE:"true"};
 assert.doesNotThrow(()=>validateDbInvocation(e,p));
 assert.throws(()=>validateDbInvocation(e,{...p,mode:"apply",paused:"true"}),/PROBE_READ_ONLY/);
 assert.throws(()=>validateDbInvocation({...e,DB_RELEASE_MAIL_GENERAL_REAPPLY:"false"},p),/PROBE_READ_ONLY/);
 const args={account:"a".repeat(32),token:"fixture",githubToken:"fixture",database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",base,candidate,branch};
 const path="/workers/workers/poppoo-member-portal/versions/baeb88b9-aaaa-aaaa-aaaa-aaaaaaaaaaaa?include=modules";
 assert.throws(()=>makePlanTransports({...args,reapply:true}).worker(path,{}),/WORKER_PATH/);
 assert.throws(()=>makePlanTransports({...args,detachedProbe:true}),/PROBE_SCOPE/);
 const x=makePlanTransports({...args,reapply:true,detachedProbe:true});
 for(const method of ["POST","PATCH","PUT","DELETE"])assert.throws(()=>x.worker(path,{method}),/WRITE_FORBIDDEN/);
 for(const p of [path.split("?")[0],path+"/content",path+"&extra=1",path.replace("include=modules","include=modules,sourcemaps"),path.replace("baeb88b9","11111111"),path.replace("poppoo-member-portal","other"),"/workers/workers/poppoo-member-portal/versions"])assert.throws(()=>x.worker(p,{}),/WORKER_PATH/);
 assert.throws(()=>x.gh("/git/refs",{method:"POST",body:{}}),/WRITE_FORBIDDEN/);
 assert.throws(()=>x.recovery(),/FORBIDDEN/);
});

test("third-attempt production factory stays suspended regardless of runtime flags",()=>{
 const prepared={plan:{base,candidate,baselineVersion:103,targetVersion:104},branch:"development/db-release-0104",reapply:true};
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",THIRD_ATTEMPT_CERTIFIED:"true",DB_RELEASE_ENABLED:"true"};
 assert.throws(()=>selectApplyTransport({prepared,e}),/DB_0104_APPLY_SUSPENDED_AFTER_RUN19/);
 for(const patch of [{reapply:false},{restart:true}])assert.throws(()=>selectApplyTransport({prepared:{...prepared,...patch},e}),/DB_0104_APPLY_SUSPENDED/);
 assert.throws(()=>validateDbInvocation(e,{candidate,mode:"apply",paused:"true"}),/DB_0104_APPLY_SUSPENDED/);
 assert.throws(()=>selectApplyTransport({prepared,e:{...e,DB_RELEASE_MAIL_GENERAL_0104:"false"}}),/DB_0104_APPLY_SUSPENDED/);
});

test("third attempt certification pins the reviewed delta, scope and ancestry",()=>{
 const c=thirdAttemptCertificate,b="c".repeat(40),n="d".repeat(40),paths=[".github/workflows/production-db-release.yml","portal-worker/tests/db_release_runner.mjs","scripts/db-release-runner.mjs"].join("\n");
 const read=fault=>(...args)=>{
  if(args[0]==="merge-base")return fault==="ancestry"?"0".repeat(40):args[1];
  if(args[1]==="--name-only")return fault==="scope"?paths+"\nportal-worker/index.js":paths;
  if(args[1]==="--raw")return fault==="delta"&&args[4]===b?"different":"frozen";
  assert.fail(args.join(" "));
 };
 assert.equal(assertThirdAttemptGitScope(b,n,read("")),true);
 assert.throws(()=>assertThirdAttemptGitScope(b,n,()=>{throw Error("fixture raw git failure");}),e=>e.message==="DB_THIRD_CERT_GIT_READ");
 assert.throws(()=>assertThirdAttemptGitScope(b,n,()=>null),/DB_THIRD_CERT_GIT_READ/);
 for(const fault of ["ancestry","scope","delta"])assert.throws(()=>assertThirdAttemptGitScope(b,n,read(fault)),/DB_THIRD_CERT_/);
 assert.throws(()=>assertThirdAttemptGitScope(c.base,c.candidate,read("")),/APPLY_SUSPENDED/);
 const e={...env,GITHUB_SHA:b,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true"};
 assert.throws(()=>validateDbInvocation(e,{candidate:n,mode:"apply",paused:"true",thirdCertified:true}),/DB_0104_APPLY_SUSPENDED_AFTER_RUN19/);
 assert.throws(()=>validateDbInvocation(e,{candidate:n,mode:"apply",paused:"false",thirdCertified:true}),/WRITERS_ACTIVE/);
 assert.throws(()=>validateDbInvocation({...e,GITHUB_RUN_ATTEMPT:"2"},{candidate:n,mode:"apply",paused:"true",thirdCertified:true}),/TRUSTED/);
});
test("third attempt verifies exact historical read-only PLAN and rejects wrong run or skipped checks",async()=>{
 const c=thirdAttemptCertificate,run={id:c.runId,run_number:c.runNumber,workflow_id:448232137,head_sha:c.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success"};
 const steps=[["Trusted release tests without credentials","success"],["Read-only plan","success"],["Apply frozen candidate (explicitly enabled only)","skipped"]].map(([name,conclusion])=>({name,conclusion,status:"completed"}));
 const gh=(run,steps)=>async path=>{if(path==="/actions/runs/"+c.runId)return run;assert.equal(path,"/actions/runs/"+c.runId+"/jobs");return {jobs:[{id:c.jobId,name:"release",status:"completed",conclusion:"success",steps}]};};
 assert.equal(await verifyThirdPlanEvidence(gh(run,steps)),true);
 for(const bad of [{...run,run_attempt:2},{...run,head_sha:"0".repeat(40)},{...run,conclusion:"failure"}])await assert.rejects(verifyThirdPlanEvidence(gh(bad,steps)),/PLAN_RUN/);
 for(const bad of [steps.slice(1),steps.map(s=>s.name==="Read-only plan"?{...s,conclusion:"skipped"}:s),steps.map(s=>s.name.startsWith("Apply")?{...s,conclusion:"success"}:s)])await assert.rejects(verifyThirdPlanEvidence(gh(run,bad)),/PLAN_JOB/);
});

test("incident pagination is limited to detached read-only PLAN",()=>{
 const args={account:"a".repeat(32),token:"fixture",githubToken:"fixture",database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",base,candidate,branch};
 const path="/workers/scripts/poppoo-member-portal/versions?page=1&per_page=10";
 assert.throws(()=>makePlanTransports(args).worker(path,{}),/WORKER_PATH/);
 const x=makePlanTransports({...args,reapply:true,detachedProbe:true});
 for(const method of ["POST","PUT","PATCH","DELETE"])assert.throws(()=>x.worker(path,{method}),/WRITE_FORBIDDEN/);
 assert.throws(()=>x.worker(path+"&extra=1",{}),/WORKER_PATH/);
});

test("DR10A pin PLAN 21 exactly and reject rerun or apply step",async()=>{
 const c=fourthAttemptCertificate,run={id:c.runId,run_number:c.runNumber,workflow_id:448232137,head_sha:c.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success"};
 const steps=[["Trusted release tests without credentials","success"],["Read-only plan","success"],["Apply frozen candidate (explicitly enabled only)","skipped"]].map(([name,conclusion])=>({name,conclusion,status:"completed"}));
 const gh=(r,s)=>async path=>{if(path==="/actions/runs/"+c.runId)return r;assert.equal(path,"/actions/runs/"+c.runId+"/jobs");return {jobs:[{id:c.jobId,name:"release",status:"completed",conclusion:"success",steps:s}]};};
 assert.equal(await verifyFourthPlanEvidence(gh(run,steps)),true);
 await assert.rejects(verifyFourthPlanEvidence(gh({...run,run_attempt:2},steps)),/PLAN_RUN/);
 await assert.rejects(verifyFourthPlanEvidence(gh({...run,id:thirdAttemptCertificate.runId},steps)),/PLAN_RUN/);
 await assert.rejects(verifyFourthPlanEvidence(gh(run,steps.map(s=>s.name.startsWith("Apply")?{...s,conclusion:"success"}:s))),/PLAN_JOB/);
});

test("DR10C single Cloudflare guard paces mixed transports and leaves GitHub unthrottled",async()=>{
 let time=0;const starts=[];
 const cf="https://api.cloudflare.com/client/v4",gh="https://api.github.com";
 const guard=createCloudflareRequestGuard({now:()=>time,sleep:async ms=>{time+=ms;},requestJson:async(origin,token,path)=>{starts.push({origin,token,time});return {};},send:async()=>{starts.push({origin:cf,token:"worker-raw",time});return {status:200};}});
 await Promise.all([guard.requestJson(cf,"worker","/accounts/a"),guard.requestJson(cf,"d1","/accounts/a"),guard.send(cf+"/accounts/a",{}),guard.requestJson(cf,"control","/accounts/a")]);
 assert.deepEqual(starts.map(x=>x.time),[0,350,700,1050]);
 await guard.requestJson(gh,"github","/repos/example");
 assert.equal(guard.metrics().requests,4);assert.equal(time,1050);
 for(let i=0;i<900;i++)await guard.requestJson(cf,"worker","/accounts/a");
 const paced=starts.filter(x=>x.origin===cf);
 assert.equal(paced.length,904);
 assert.ok(paced.every((x,i)=>i===0||x.time-paced[i-1].time>=350));
 assert.ok(paced[858].time-paced[0].time>=300000);
});
test("DR10C 429 from either API path permanently stops Cloudflare calls without retry",async()=>{
 const cf="https://api.cloudflare.com/client/v4";
 for(const raw of [false,true]){
  let time=0,attempts=0;
  const g=createCloudflareRequestGuard({now:()=>time,sleep:async ms=>{time+=ms;},requestJson:async()=>{attempts++;throw Error("DB_CONTROL_QUERY_HTTP_429");},send:async()=>{attempts++;return {status:429};}});
  await assert.rejects(raw?g.send(cf+"/accounts/a",{}):g.requestJson(cf,"control","/accounts/a"),/HTTP_429/);
  await assert.rejects(g.requestJson(cf,"worker","/accounts/a"),/STOPPED/);
  await assert.rejects(g.send(cf+"/accounts/a",{}),/STOPPED/);
  assert.equal(attempts,1);assert.equal(g.metrics().stopped,true);
 }
});

test("DR10E history probe only permits exact historical reads, never writes",async()=>{
 const calls=[],read=makeFourthHistoryRecoveryRead({token:"fixture",requestJson:async(...args)=>{calls.push(args);return {};}}),root="/repos/rinseishirasu/poppoo-release-recovery";
 await read(root);
 await read(root+"/contents/settings/bd679d18ea9e51cfbaee49dbe2d7fa80cccae267/48976440577.json?ref=main");
 for(const method of ["POST","PATCH","PUT","DELETE"])assert.throws(()=>read(root,{method}),/READ_ONLY/);
 for(const path of [root+"/contents",root+"/actions/secrets",root+"/contents/settings/bd679d18ea9e51cfbaee49dbe2d7fa80cccae267/48976440577.json?ref=other"])assert.throws(()=>read(path),/READ_ONLY/);
 assert.equal(calls.length,2);
 const args={candidate,mode:"plan",paused:"false"},e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE:"true",DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE:"true"};
 assert.doesNotThrow(()=>validateDbInvocation(e,args));
 assert.throws(()=>validateDbInvocation({...e,DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE:"false"},args),/RECOVERY_PROBE_READ_ONLY/);
 assert.throws(()=>validateDbInvocation(e,{...args,mode:"apply"}),/RECOVERY_PROBE_READ_ONLY/);
 const ok={optimizedMatchesLegacy:true,inventoryComplete:true,uniqueCorrelatedVersion:true,correlatedVersionActive:false,correlatedVersionReferencedByDeployment:false,liveWrites:0};
 assert.doesNotThrow(()=>assertFourthIncidentReport(ok));
 for(const k of Object.keys(ok))assert.throws(()=>assertFourthIncidentReport({...ok,[k]:undefined}),/INCIDENT_NOT_CLEAR/);
});

test("DR10E exact frozen application delta and controller paths",()=>{
 const c=fourthAttemptCertificate,paths=[".github/workflows/production-db-release.yml","portal-worker/tests/db_release_adapter.mjs","portal-worker/tests/db_release_runner.mjs","scripts/db-release-adapter.mjs","scripts/db-release-runner.mjs"];
 const git=(cmd,...args)=>cmd==="merge-base"?args[0]:args[0]==="--name-only"?paths.join("\n"):"exact delta";
 assert.equal(assertFourthAttemptGitScope(base,candidate,git),true);
 assert.throws(()=>assertFourthAttemptGitScope(base,candidate,(cmd,...args)=>args[0]==="--name-only"?paths.concat("extra").join("\n"):git(cmd,...args)),/CERT_SCOPE/);
 assert.throws(()=>assertFourthAttemptGitScope(base,candidate,(cmd,...args)=>args[0]==="--raw"&&args.at(-1)===candidate?"changed":git(cmd,...args)),/CERT_DELTA/);
});
test("DR10E unused fourth lock needs exact 404 and rejects any existing ref or uncertain response",async()=>{
 const path="/git/ref/tags/poppoo-db-release-attempt/0104-hf22-r4";
 const reader=async(p,o)=>{assert.equal(p,path);assert.equal(o.label,"DB_FOURTH_UNUSED_LOCK");throw Error(o.label+"_HTTP_404");};
 assert.equal(await assertFourthLockUnused(reader),true);
 await assert.rejects(assertFourthLockUnused(async()=>({ref:path})),/ALREADY_CONSUMED/);
 await assert.rejects(assertFourthLockUnused(async()=>{throw Error("DB_FOURTH_UNUSED_LOCK_HTTP_403");}),/HTTP_403/);
 const args={account:"a".repeat(32),token:"cf",githubToken:"gh",database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",base,candidate,branch,reapply:true,detachedProbe:true,requestJson:async(origin,token,p,o)=>reader(p.slice("/repos/rinseishirasu/poppoo-official".length),o)};
 assert.throws(()=>makePlanTransports(args).gh(path,{}),/GITHUB_PATH/);
 assert.equal(await assertFourthLockUnused(makePlanTransports({...args,historyProbe:true}).gh),true);
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE:"true",DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE:"true"};
 assert.throws(()=>validateDbInvocation(e,{candidate,mode:"plan",paused:"true"}),/RECOVERY_PROBE_READ_ONLY/);
});

test("DR10E protected recovery PLAN uses dedicated credentials without generic token",async()=>{
 const e={DB_WORKER_TOKEN:"w",DB_D1_TOKEN:"d",DB_CONTROL_TOKEN:"c",GITHUB_TOKEN:"g",DB_RECOVERY_TOKEN:"r",DB_RECOVERY_KEY:"7".repeat(64),DB_RECOVERY_REPOSITORY_ID:"1234"};
 assert.deepEqual(selectPlanCredentials(e,true),{worker:"w",d1:"d",control:"c",github:"g"});
 assert.deepEqual(selectPlanCredentials({...e,CLOUDFLARE_API_TOKEN:"generic"}),{worker:"generic",d1:"generic",control:"generic",github:"g"});
 for(const k of ["DB_WORKER_TOKEN","DB_D1_TOKEN","DB_CONTROL_TOKEN","GITHUB_TOKEN","DB_RECOVERY_TOKEN","DB_RECOVERY_KEY","DB_RECOVERY_REPOSITORY_ID"])assert.throws(()=>selectPlanCredentials({...e,[k]:""},true),/CREDENTIAL|CONFIG/);
 assert.throws(()=>selectPlanCredentials({...e,DB_D1_TOKEN:"w"},true),/HISTORY_CREDENTIAL/);
 const calls=[],database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",x=makePlanTransports({account:"a".repeat(32),token:"w",d1Token:"d",githubToken:"g",database,base,candidate,branch,reapply:true,detachedProbe:true,historyProbe:true,requestJson:async(...args)=>{calls.push(args);return {};}});
 await x.worker("/workers/scripts/poppoo-member-portal/settings",{});await x.d1("/d1/database/"+database,{});
 assert.deepEqual(calls.map(x=>x[1]),["w","d"]);
 assert.throws(()=>x.worker("/workers/scripts/poppoo-member-portal/settings",{method:"PATCH",body:{}}),/WRITE_FORBIDDEN/);
 assert.throws(()=>x.d1("/d1/database/"+database+"/query",{method:"POST",body:{sql:"DROP TABLE accounts"}}));
 assert.equal(calls.length,2);
});

test("DR10E protected PLAN never hands recovery credentials to generic adapter after run 23",()=>{
 const e={DB_RECOVERY_KEY:"7".repeat(64),DB_RECOVERY_REPOSITORY_ID:"1234"};
 assert.deepEqual(adapterRecoveryCredentials(e,"plan"),{});
 assert.deepEqual(adapterRecoveryCredentials(e,"apply"),{key:e.DB_RECOVERY_KEY,repositoryId:1234});
 assert.throws(()=>adapterRecoveryCredentials(e,"unknown"),/RECOVERY_MODE/);
 const transport=makePlanTransports({account:"a".repeat(32),token:"w",d1Token:"d",githubToken:"g",database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",base,candidate,branch,reapply:true,detachedProbe:true,historyProbe:true});
 for(const method of ["GET","POST","PUT","PATCH","DELETE"])assert.throws(()=>transport.recovery("/anything",{method}),/PLAN_RECOVERY_WRITE_FORBIDDEN/);
});

test("DR10F pins PLAN 24; third and implicit fourth writes remain suspended",async()=>{
 const c=fourthAuditCertificate,run={id:c.runId,run_number:c.runNumber,workflow_id:448232137,head_sha:c.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success"};
 const steps=["Trusted release tests without credentials","Read-only plan","Apply frozen candidate (explicitly enabled only)"].map((name,i)=>({name,status:"completed",conclusion:i===2?"skipped":"success"}));
 const gh=(r,s)=>async p=>p.endsWith("/jobs")?{jobs:[{id:c.jobId,name:"release",status:"completed",conclusion:"success",steps:s}]}:r;
 assert.equal(await verifyFourthAuditEvidence(gh(run,steps)),true);
 await assert.rejects(verifyFourthAuditEvidence(gh({...run,run_attempt:2},steps)),/PLAN_RUN/);
 await assert.rejects(verifyFourthAuditEvidence(gh(run,steps.slice(1))),/PLAN_JOB/);
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true"};
 assert.throws(()=>validateDbInvocation(e,{candidate,mode:"apply",paused:"true",thirdCertified:true,fourthCertified:true}),/APPLY_SUSPENDED/);
});
test("DR10F requires exact application delta across both certified ancestors",()=>{
 const c=fourthAuditCertificate,old=fourthAttemptCertificate,paths=[".github/workflows/production-db-release.yml","portal-worker/tests/db_release_runner.mjs","scripts/db-release-runner.mjs"];
 const git=(cmd,...args)=>cmd==="merge-base"?args[0]:args[0]==="--name-only"?(args[2]===c.base?paths:paths.concat(["portal-worker/tests/db_release_adapter.mjs","scripts/db-release-adapter.mjs"])).sort().join("\n"):"exact delta";
 assert.equal(assertFourthAuditGitScope(base,candidate,git),true);
 assert.throws(()=>assertFourthAuditGitScope(base,candidate,(cmd,...args)=>args[0]==="--raw"&&args.at(-1)===candidate?"changed":git(cmd,...args)),/AUDIT_DELTA/);
});

test("DR10F explicit fourth-only authorization requires pinned scope, first dispatch and paused writers",()=>{
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY:"true"},args={candidate,mode:"apply",paused:"true",fourthCertified:true};
 assert.throws(()=>validateDbInvocation(e,args),/APPLY_SUSPENDED/); // Run 25 consumed r4.
 assert.throws(()=>validateDbInvocation(e,{...args,fourthCertified:false,thirdCertified:true}),/APPLY_SUSPENDED/);
 for(const k of ["DB_RELEASE_MAIL_GENERAL_0104","DB_RELEASE_MAIL_GENERAL_REAPPLY","DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_ENABLED"])assert.throws(()=>validateDbInvocation({...e,[k]:"false"},args));
 for(const k of ["DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])assert.throws(()=>validateDbInvocation({...e,[k]:"true"},args),/FOURTH_APPLY_PROFILE_ONLY/);
 assert.throws(()=>validateDbInvocation(e,{...args,mode:"plan",paused:"false"}),/FOURTH_APPLY_PROFILE_ONLY/);
 assert.throws(()=>validateDbInvocation(e,{...args,paused:"false"}),/WRITERS_ACTIVE/);
 assert.throws(()=>validateDbInvocation({...e,GITHUB_RUN_ATTEMPT:"2"},args),/TRUSTED/);
 const c=fourthAuditCertificate;
 assert.throws(()=>selectApplyTransport({prepared:{plan:{base:c.base,candidate:c.candidate,targetVersion:104},reapply:true},e:{...e,GITHUB_SHA:c.base}}),/APPLY_SUSPENDED/);
});

test("DR17-E fifth request cannot fall through to any existing runner path without certification",()=>{
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"true"};
 const args={candidate,mode:"apply",paused:"true",thirdCertified:true,fourthCertified:true};
 assert.throws(()=>validateDbInvocation(e,args),/DB_FIFTH_CERT_SCOPE/);
 assert.doesNotThrow(()=>validateDbInvocation(e,{...args,fifthCertified:true}));
 for(const patch of [{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_EVENT_NAME:"push"},{GITHUB_REF:"refs/heads/dev"},{DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"yes"},{DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY:"true"},{DB_RELEASE_DOMAIN_MAIL_APPLY:"true"},{DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE:"true"}]){
  assert.throws(()=>validateDbInvocation({...e,...patch},args),/DB_FIFTH_/);
 }
 assert.throws(()=>validateDbInvocation(e,{...args,mode:"plan"}),/DB_FIFTH_PROFILE/);
 assert.throws(()=>validateDbInvocation(e,{...args,paused:"false"}),/DB_FIFTH_PROFILE/);
 assert.throws(()=>validateDbInvocation({...e,DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"false"},args),/APPLY_SUSPENDED/);
 assert.doesNotThrow(()=>validateDbInvocation({...env,DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"false"},{candidate,mode:"plan",paused:"false"}));
});

test("DR14-G3 fifth probe is exclusive, trusted and read only",()=>{
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE:"true"};
 const args={candidate,mode:"plan",paused:"false"};
 assert.doesNotThrow(()=>validateDbInvocation(e,args));
 for(const patch of [{DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE:"yes"},{DB_RELEASE_MAIL_GENERAL_0104:"false"},{DB_RELEASE_MAIL_GENERAL_REAPPLY:"false"}])
  assert.throws(()=>validateDbInvocation({...e,...patch},args),/DB_FIFTH_PROBE_PROFILE/);
 for(const k of ["DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY","DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])
  assert.throws(()=>validateDbInvocation({...e,[k]:"true"},args),/DB_FIFTH_PROBE_CONFLICT/);
 for(const patch of [{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_ACTOR:"other"},{GITHUB_REF:"refs/heads/dev"},{GITHUB_TRIGGERING_ACTOR:"other"}])
  assert.throws(()=>validateDbInvocation({...e,...patch},args),/TRUSTED/);
 assert.throws(()=>validateDbInvocation(e,{...args,mode:"apply",paused:"true"}),/DB_FIFTH_PROBE_PROFILE/);
 assert.throws(()=>validateDbInvocation(e,{...args,paused:"true"}),/DB_FIFTH_PROBE_PROFILE/);
});

// Keep fifth tests in the existing trusted CI entrypoint; preserve frozen workflow blob.
import "./db_release_fifth.mjs";

import {assertFifthAttemptGitScope} from "../../scripts/db-release-runner.mjs";
test("DR17-B exact PLAN 26 ancestry and certification-only paths; no business delta drift",()=>{
 const paths=[".github/workflows/production-db-release.yml","scripts/db-release-fifth.mjs","scripts/db-release-runner.mjs","portal-worker/tests/db_release_fifth.mjs","portal-worker/tests/db_release_runner.mjs"];
 const fixture=(fault="")=>(cmd,...a)=>{if(cmd==="merge-base")return fault==="ancestry"?"0".repeat(40):a[0];if(cmd==="diff"&&a[0]==="--name-only")return (fault==="missing"?paths.slice(1):fault==="extra"?[...paths,"portal-worker/index.js"]:paths).join("\n");if(cmd==="diff"&&a[0]==="--raw")return fault==="delta"&&a.at(-1)===candidate?"changed":"frozen";throw Error("unexpected git");};
 assert.equal(assertFifthAttemptGitScope(base,candidate,fixture()),true);
 for(const fault of ["ancestry","missing","extra","delta"])assert.throws(()=>assertFifthAttemptGitScope(base,candidate,fixture(fault)),/DB_FIFTH_CERT_/);
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"true"};
 assert.doesNotThrow(()=>validateDbInvocation(e,{candidate,mode:"apply",paused:"true",fifthCertified:true}));
 assert.throws(()=>validateDbInvocation(e,{candidate,mode:"apply",paused:"true",fifthCertified:false}),/DB_FIFTH_CERT_SCOPE/);
});

// DR17-C: verify the exact pre-secret workflow gate and the independent runner freeze.
import {readFileSync as readReleaseWorkflow} from "node:fs";
test("DR17-C workflow exposes only explicit fifth profile and keeps consumed attempts blocked",()=>{
 const workflow=readReleaseWorkflow(new URL("../../.github/workflows/production-db-release.yml",import.meta.url),"utf8");
 const gate="      - name: Reject all consumed fourth attempts\n        if: inputs.mail_general_fourth_apply\n        run: exit 1\n      - name: Suspend all 0104 apply except explicit fifth profile\n        if: inputs.mode == 'apply' && inputs.mail_general_0104 && !inputs.mail_general_fifth_apply\n        run: exit 1\n      - name: Reject fifth apply outside exclusive certified profile\n        if: inputs.mail_general_fifth_apply && (inputs.mode != 'apply' || !inputs.mail_general_0104 || !inputs.mail_general_reapply || !inputs.writers_paused || inputs.mail_general_fourth_apply || inputs.mail_general_fifth_probe || inputs.mail_general_detached_probe || inputs.mail_general_recovery_probe || inputs.domain_mail_plan || inputs.domain_mail_apply || vars.POPPOO_DB_RELEASE_ENABLED != 'true')\n        run: exit 1";
 assert.ok(workflow.includes(gate));
 const apply=workflow.indexOf("      - name: Apply frozen candidate (explicitly enabled only)");
 assert.ok(apply>workflow.indexOf(gate)&&workflow.indexOf(gate)>0);
 assert.ok(workflow.includes("github.ref == 'refs/heads/main' && github.actor == 'rinseishirasu' && github.triggering_actor == github.actor && github.run_attempt == 1"));
 assert.ok(workflow.includes("cancel-in-progress: false"));
 assert.ok(workflow.slice(apply).includes('DB_RELEASE_DOMAIN_MAIL_PLAN: ${{ inputs.domain_mail_plan }}'));
 assert.ok(workflow.slice(apply).includes('DB_RELEASE_ENABLED: ${{ vars.POPPOO_DB_RELEASE_ENABLED }}'));
 const fifth={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"true"};
 assert.doesNotThrow(()=>validateDbInvocation(fifth,{candidate,mode:"apply",paused:"true",fifthCertified:true}));
 assert.throws(()=>validateDbInvocation(fifth,{candidate,mode:"apply",paused:"true"}),/DB_FIFTH_CERT_SCOPE/);
 assert.throws(()=>validateDbInvocation({...fifth,DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"false",DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY:"true"},{candidate,mode:"apply",paused:"true",fourthCertified:true}),/APPLY_SUSPENDED/);
});

import {validateFifthCertifiedInvocation,selectFifthApplyTransport} from "../../scripts/db-release-runner.mjs";
test("DR17-D fifth certified predicate permits only exact first trusted paused dispatch",()=>{
 const e={...env,DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"true"},args={candidate,mode:"apply",paused:"true",fifthCertified:true};
 assert.equal(validateFifthCertifiedInvocation(e,args),true);
 for(const k of ["DB_RELEASE_MAIL_GENERAL_0104","DB_RELEASE_MAIL_GENERAL_REAPPLY","DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY","DB_RELEASE_ENABLED","GITHUB_ACTIONS"])assert.throws(()=>validateFifthCertifiedInvocation({...e,[k]:"false"},args),/DB_FIFTH_/);
 for(const k of ["DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE","DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])for(const v of ["true","yes"])assert.throws(()=>validateFifthCertifiedInvocation({...e,[k]:v},args),/DB_FIFTH_PROFILE_CONFLICT/);
 for(const patch of [{GITHUB_ACTOR:"other"},{GITHUB_TRIGGERING_ACTOR:"other"},{GITHUB_REPOSITORY:"other/repo"},{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_REF:"refs/heads/dev"},{GITHUB_EVENT_NAME:"push"}])assert.throws(()=>validateFifthCertifiedInvocation({...e,...patch},args),/DB_FIFTH_/);
 for(const patch of [{mode:"plan"},{paused:"false"},{fifthCertified:false},{candidate:base}])assert.throws(()=>validateFifthCertifiedInvocation(e,{...args,...patch}),/DB_FIFTH_/);
 let calls=0;const rateGuard={send:()=>{calls++;},requestJson:()=>{calls++;}};
 assert.throws(()=>selectFifthApplyTransport({prepared:{plan:{base,candidate,baselineVersion:103,targetVersion:104},reapply:true},e,rateGuard}),/DB_FIFTH_PREAPPLY_PROOF_REQUIRED/);
 assert.equal(calls,0);
});
test("DR17-D live transport requires single-use private preapply proof and exact git scope",()=>{
 const code=readReleaseWorkflow(new URL("../../scripts/db-release-runner.mjs",import.meta.url),"utf8");
 const factory=code.slice(code.indexOf("export function selectFifthApplyTransport("),code.indexOf("export function selectApplyTransport("));
 for(const s of ["assertFifthApplyFrozen()","assertFifthAttemptGitScope(prepared.plan.base,prepared.plan.candidate)","fifthPreapplyVerified.has(prepared)","fifthPreapplyVerified.delete(prepared)","makeThirdAttemptTransports("])assert.ok(factory.includes(s));
 assert.ok(factory.indexOf("fifthPreapplyVerified.delete(prepared)")<factory.indexOf("makeThirdAttemptTransports("));
 const live=code.slice(code.indexOf(" if(fifthApply){"),code.indexOf(" }else if(detachedApply){"));
 assert.ok(live.indexOf("await verifyFifthPlanEvidence(gh)")>=0);
 assert.ok(live.indexOf("await verifyFifthPreapply(")>live.indexOf("await verifyFifthPlanEvidence(gh)"));
 assert.ok(live.indexOf("fifthPreapplyVerified.add(prepared)")>live.indexOf("await verifyFifthPreapply("));
 assert.equal(code.split("fifthPreapplyVerified.add(prepared)").length,2);
});
