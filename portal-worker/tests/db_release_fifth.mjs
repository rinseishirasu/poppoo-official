import test from "node:test";
import assert from "node:assert/strict";
import {fifthApplyCertified,assertFifthProfile,assertFifthApplyFrozen,assertFifthLockUnused,fifthLockDescriptor,fifthAttemptRef,fourthConsumedRef} from "../../scripts/db-release-fifth.mjs";
const candidate="b".repeat(40);
const env={DB_RELEASE_MAIL_GENERAL_0104:"true",DB_RELEASE_MAIL_GENERAL_REAPPLY:"true",DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY:"true",DB_RELEASE_ENABLED:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_RUN_ATTEMPT:"1",GITHUB_REF:"refs/heads/main",GITHUB_SHA:"a".repeat(40)};
const args={candidate,mode:"apply",paused:"true"};
test("DR14-B fifth profile is explicit and exclusive in either certification state",()=>{
 assert.equal(assertFifthProfile(env,args),true);
 if(fifthApplyCertified)assert.doesNotThrow(assertFifthApplyFrozen);
 else assert.throws(assertFifthApplyFrozen,/DB_FIFTH_APPLY_FROZEN/);
 for(const k of ["DB_RELEASE_MAIL_GENERAL_0104","DB_RELEASE_MAIL_GENERAL_REAPPLY","DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY","DB_RELEASE_ENABLED"])assert.throws(()=>assertFifthProfile({...env,[k]:"false"},args),/DB_FIFTH_PROFILE/);
 for(const k of ["DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])assert.throws(()=>assertFifthProfile({...env,[k]:"true"},args),/DB_FIFTH_PROFILE_CONFLICT/);
 for(const [k,v] of [["GITHUB_RUN_ATTEMPT","2"],["GITHUB_EVENT_NAME","push"],["GITHUB_REF","refs/heads/dev"]])assert.throws(()=>assertFifthProfile({...env,[k]:v},args),/DB_FIFTH_DISPATCH/);
 assert.throws(()=>assertFifthProfile(env,{...args,paused:"false"}),/DB_FIFTH_PROFILE/);
 assert.throws(()=>assertFifthProfile(env,{...args,mode:"plan"}),/DB_FIFTH_PROFILE/);
 assert.throws(()=>assertFifthProfile(env,{...args,candidate:env.GITHUB_SHA}),/DB_FIFTH_SCOPE/);
});
test("DR14-B independent fifth lock accepts only exact not-found evidence",async()=>{
 assert.notEqual(fifthAttemptRef,fourthConsumedRef);
 assert.deepEqual(fifthLockDescriptor(candidate),{ref:fifthAttemptRef,sha:candidate});
 assert.throws(()=>fifthLockDescriptor("bad"),/DB_FIFTH_SCOPE/);
 const calls=[];
 assert.equal(await assertFifthLockUnused(async(p,o)=>{calls.push([p,o]);throw Error("DB_FIFTH_UNUSED_LOCK_HTTP_404");}),true);
 assert.deepEqual(calls,[["/git/ref/tags/poppoo-db-release-attempt/0104-hf22-r5",{method:"GET",label:"DB_FIFTH_UNUSED_LOCK"}]]);
 await assert.rejects(assertFifthLockUnused(async()=>({})),/ALREADY_CONSUMED/);
 for(const status of [403,429,500])await assert.rejects(assertFifthLockUnused(async()=>{throw Error("DB_FIFTH_UNUSED_LOCK_HTTP_"+status);}),new RegExp("HTTP_"+status));
});

import {dr12Evidence,verifyDr12Evidence} from "../../scripts/db-release-fifth.mjs";
test("DR14-C verifies pinned DR12 evidence and fails closed on mismatches",async()=>{
 const calls=[];
 const read=(mutate=(x)=>x)=>async(p,o)=>{
  assert.equal(o.method,"GET");calls.push(p);
  const pin=dr12Evidence.runs.find(x=>p==="/actions/runs/"+x.id||p==="/actions/runs/"+x.id+"/jobs");
  assert.ok(pin);
  if(p.endsWith("/jobs")){
   const jobs=pin.jobs.map(name=>({name,status:"completed",conclusion:"success"}));
   return mutate({jobs,total_count:jobs.length});
  }
  return mutate({id:pin.id,run_number:pin.number,name:pin.name,head_sha:dr12Evidence.head,head_branch:dr12Evidence.branch,event:"push",run_attempt:1,status:"completed",conclusion:"success"});
 };
 assert.equal(await verifyDr12Evidence(read()),true);
 assert.equal(calls.length,4);
 for(const patch of [{run_attempt:2},{head_sha:candidate},{event:"workflow_dispatch"},{conclusion:"failure"},{status:"in_progress"},{run_number:42},{id:1}])
  await assert.rejects(verifyDr12Evidence(read(x=>x.jobs?x:{...x,...patch})),/DB_FIFTH_DR12_RUN/);
 for(const mutate of [x=>({...x,total_count:x.total_count+1}),x=>({...x,jobs:[] ,total_count:0}),x=>({...x,jobs:x.jobs.map(j=>({...j,conclusion:"skipped"}))})])
  await assert.rejects(verifyDr12Evidence(read(x=>x.jobs?mutate(x):x)),/DB_FIFTH_DR12_JOB/);
 await assert.rejects(verifyDr12Evidence(async()=>{throw Error("HTTP_403");}),/HTTP_403/);
});

import {createFifthLockAcquirer,createLiveFifthLockAcquirer} from "../../scripts/db-release-fifth.mjs";
test("DR14-G4 atomic fifth lock requires exact receipt and readback; no retry",async()=>{
 const desc=fifthLockDescriptor(candidate);
 const receipt={ref:desc.ref,object:{type:"commit",sha:candidate}};
 for(const fault of ["","used","conflict","timeout","receipt","readback"]){
  const calls=[];
  const gh=async(p,o)=>{
   calls.push([p,o]);
   if(o.label==="DB_FIFTH_UNUSED_LOCK"){
    if(fault==="used")return receipt;
    throw Error("DB_FIFTH_UNUSED_LOCK_HTTP_404");
   }
   if(o.label==="DB_FIFTH_LOCK_CREATE"){
    assert.equal(p,"/git/refs");assert.equal(o.method,"POST");assert.deepEqual(o.body,desc);
    if(fault==="conflict")throw Error("HTTP_422");
    if(fault==="timeout")throw Error("NETWORK_TIMEOUT");
    if(fault==="receipt")return {...receipt,object:{type:"commit",sha:env.GITHUB_SHA}};
    return receipt;
   }
   assert.equal(o.label,"DB_FIFTH_LOCK_CONFIRM");assert.equal(o.method,"GET");
   assert.equal(p,"/git/ref/"+desc.ref.slice(5));
   return fault==="readback"?{}:receipt;
  };
  const acquire=createFifthLockAcquirer({candidate,gh});
  if(fault)await assert.rejects(acquire());else assert.deepEqual(await acquire(),desc);
  const n=calls.length;await assert.rejects(acquire(),/DB_FIFTH_LOCK_ATTEMPTED/);assert.equal(calls.length,n);
  assert.equal(calls.filter(([,o])=>o.method==="POST").length,fault==="used"?0:1);
  assert.ok(calls.every(([,o])=>["GET","POST"].includes(o.method)));
 }
 let calls=0;
 assert.throws(()=>createLiveFifthLockAcquirer({candidate,gh:async()=>{calls++;}}),/DB_FIFTH_APPLY_FROZEN/);
 assert.equal(calls,0);
});

import {failedFourthAttempt,assertFailedFourthAttempt,verifyFourthRecoveryRecord} from "../../scripts/db-release-fifth.mjs";
import {encryptSettings} from "../../scripts/db-release-recovery.mjs";
test("DR14-G4 pins exact consumed fourth lock and failed run",()=>{
 const p=failedFourthAttempt,lock={ref:p.ref,object:{type:"commit",sha:p.candidate}},run={id:Number(p.runId),run_number:25,workflow_id:p.workflowId,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
 assert.equal(assertFailedFourthAttempt(lock,run),true);
 assert.throws(()=>assertFailedFourthAttempt({...lock,object:{type:"commit",sha:candidate}},run),/PRIOR_LOCK/);
 for(const patch of [{id:1},{run_attempt:2},{head_sha:candidate},{conclusion:"success"},{workflow_id:1}])assert.throws(()=>assertFailedFourthAttempt(lock,{...run,...patch}),/PRIOR_RUN/);
});
test("DR14-G4 authenticates fourth encrypted settings and rejects drift without writes",async()=>{
 const p=failedFourthAttempt,key="ab".repeat(32),repositoryId=42,database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",version="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",bindingHash="c".repeat(64),cronHash="d".repeat(64);
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
 const envelope=encryptSettings({database,base:p.base,candidate:p.candidate,workerVersion:version,bindingDigest:bindingHash,cronDigest:cronHash,controls:normal,checkedAt:"2026-12-12T15:42:20.000Z"},p.runId,key);
 const root="/repos/rinseishirasu/poppoo-release-recovery",path="settings/"+p.candidate+"/"+p.runId+".json";
 const calls=[];
 const read=async(url,o)=>{
  calls.push(url);assert.equal(o.method,"GET");assert.equal(o.body,undefined);
  if(url===root)return {id:repositoryId,full_name:root.slice(7),private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};
  assert.equal(url,root+"/contents/"+path+"?ref=main");
  return {type:"file",path,sha:"e".repeat(40),encoding:"base64",content:Buffer.from(JSON.stringify(envelope)).toString("base64")};
 };
 const ctx={recovery:read,repositoryId,key,database,version,bindingHash,cronHash,normal};
 assert.equal(await verifyFourthRecoveryRecord(ctx),true);
 assert.deepEqual(calls,[root,root+"/contents/"+path+"?ref=main",root]);
 for(const patch of [{database:version},{version:database},{bindingHash:cronHash},{cronHash:bindingHash},{normal:{...normal,PORTAL_DISCORD_ENABLED:"false"}},{key:"12".repeat(32)},{repositoryId:43}])await assert.rejects(verifyFourthRecoveryRecord({...ctx,...patch}));
});

import {verifyFifthHistoricalAuthorization} from "../../scripts/db-release-fifth.mjs";
import {mailGeneralFailedAttempt,secondMailFailedAttempt,thirdMailFailedAttempt} from "../../scripts/db-release-adapter.mjs";
test("DR14-G4 verifies four exact historical records and rejects every missing or changed record",async()=>{
 const prior=[mailGeneralFailedAttempt,secondMailFailedAttempt,thirdMailFailedAttempt,failedFourthAttempt],numbers=[12,15,19,25];
 const key="ab".repeat(32),repositoryId=42,database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",version="baeb88b9-bbbb-bbbb-bbbb-bbbbbbbbbbbb",bindingHash="c".repeat(64),cronHash="d".repeat(64);
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
 const root="/repos/rinseishirasu/poppoo-release-recovery",plan={base:env.GITHUB_SHA,candidate,baselineVersion:103,targetVersion:104},runId="999";
 const make=(fault="",index=-1)=>{
  const calls=[];
  const gh=async(url,o)=>{
   calls.push([url,o.method]);assert.equal(o.method,"GET");assert.equal(o.body,undefined);
   const i=prior.findIndex(p=>url==="/git/ref/"+p.ref.slice(5)||url==="/actions/runs/"+p.runId);assert.ok(i>=0);
   const p=prior[i];
   if(url.startsWith("/git/ref/"))return {ref:p.ref,object:{type:"commit",sha:fault==="lock"&&index===i?candidate:p.candidate}};
   return {id:Number(p.runId),run_number:numbers[i],workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:fault==="rerun"&&index===i?2:1,status:"completed",conclusion:"failure"};
  };
  const recovery=async(url,o)=>{
   calls.push([url,o.method]);assert.equal(o.method,"GET");assert.equal(o.body,undefined);
   if(url===root)return {id:repositoryId,full_name:root.slice(7),private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};
   const i=prior.findIndex(p=>url===root+"/contents/settings/"+p.candidate+"/"+p.runId+".json?ref=main");assert.ok(i>=0);
   if(fault==="missing"&&index===i)throw Error("HTTP_404");
   const p=prior[i],path="settings/"+p.candidate+"/"+p.runId+".json";
   const envelope=encryptSettings({database,base:p.base,candidate:p.candidate,workerVersion:version,bindingDigest:fault==="drift"&&index===i?cronHash:bindingHash,cronDigest:cronHash,controls:normal,checkedAt:"2026-12-12T15:42:20.000Z"},p.runId,key);
   if(fault==="cipher"&&index===i)envelope.tag=(envelope.tag[0]==="a"?"b":"a")+envelope.tag.slice(1);
   return {type:"file",path,sha:"e".repeat(40),encoding:"base64",content:Buffer.from(JSON.stringify(envelope)).toString("base64")};
  };
  return {calls,ctx:{plan,runId,key,repositoryId,gh,recovery,database,version,bindingHash,cronHash,normal}};
 };
 const f=make();
 assert.deepEqual(await verifyFifthHistoricalAuthorization(f.ctx),{historicalSettingsAuthenticated:4,applyAuthorized:false,liveWrites:0});
 assert.ok(f.calls.every(([,method])=>method==="GET"));
 for(let i=0;i<4;i++)for(const fault of ["lock","rerun","missing","drift","cipher"])await assert.rejects(verifyFifthHistoricalAuthorization(make(fault,i).ctx));
 for(const p of prior)await assert.rejects(verifyFifthHistoricalAuthorization({...f.ctx,runId:p.runId}),/HISTORY_SCOPE/);
});

import {fifthPlanEvidence,verifyFifthPlanEvidence} from "../../scripts/db-release-fifth.mjs";
test("DR16-A03 verifies two pinned read-only runs and rejects altered evidence",async()=>{
 const p=fifthPlanEvidence,calls=[];
 const fixture=(fault="",index=0)=>async(url,o)=>{
  assert.equal(o.method,"GET");assert.equal(o.body,undefined);calls.push(url);
  const i=p.runs.findIndex(pin=>url==="/actions/runs/"+pin.id||url==="/actions/runs/"+pin.id+"/jobs");assert.ok(i>=0);
  const pin=p.runs[i],f=i===index?fault:"";
  if(url.endsWith("/jobs")){
   const steps=[["Trusted release tests without credentials","success"],["Read-only plan","success"],["Apply frozen candidate (explicitly enabled only)","skipped"],["Retain non-secret DB attempt journal","skipped"]].map(([name,conclusion])=>({name,conclusion,status:"completed"}));
   if(f==="apply")steps[2].conclusion="success";
   if(f==="plan")steps[1].conclusion="skipped";
   if(f==="duplicate")steps.push({...steps[1]});
   if(f==="missing")steps.pop();
   return {total_count:f==="count"?2:1,jobs:[{id:f==="job"?1:pin.job,run_id:pin.id,name:"release",status:"completed",conclusion:"success",steps}]};
  }
  return {id:pin.id,run_number:pin.number,workflow_id:f==="workflow"?1:p.workflowId,name:"POPPOO production DB release",head_sha:f==="base"?candidate:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:f==="rerun"?2:1,status:"completed",conclusion:f==="failure"?"failure":"success",actor:{login:f==="actor"?"other":"rinseishirasu"},triggering_actor:{login:f==="trigger"?"other":"rinseishirasu"}};
 };
 assert.deepEqual(await verifyFifthPlanEvidence(fixture()),{verifiedRuns:2,base:p.base,candidate:p.candidate,applyAuthorized:false,liveWrites:0});
 assert.equal(calls.length,4);
 for(let i=0;i<2;i++)for(const fault of ["apply","plan","duplicate","missing","count","job","workflow","base","rerun","failure","actor","trigger"])await assert.rejects(verifyFifthPlanEvidence(fixture(fault,i)),/DB_FIFTH_PLAN_EVIDENCE_/);
 if(fifthApplyCertified)assert.doesNotThrow(assertFifthApplyFrozen);
 else assert.throws(assertFifthApplyFrozen,/DB_FIFTH_APPLY_FROZEN/);
});

import {assertFifthCertificationScope,inspectFifthCertification} from "../../scripts/db-release-fifth.mjs";
test("DR16-A04 certification permits only controller descendants with identical application delta",async()=>{
 const p=fifthPlanEvidence,base="c".repeat(40),candidate="d".repeat(40);
 const fixture=(fault="")=>(...args)=>{
  const [cmd,...a]=args;
  if(cmd==="merge-base")return fault==="ancestry"&&a[0]===p.candidate?"e".repeat(40):a[0];
  if(cmd==="diff"&&a[0]==="--name-only")return fault==="extra"?"data/talents.json":"scripts/db-release-fifth.mjs\nportal-worker/tests/db_release_fifth.mjs";
  if(cmd==="diff"&&a[0]==="--raw")return fault==="delta"&&a.includes(candidate)?"changed":"exact";
  throw Error("unexpected git read");
 };
 assert.equal(assertFifthCertificationScope(base,candidate,fixture()),true);
 for(const [fault,code] of [["ancestry","ANCESTRY"],["extra","BASE_DRIFT"],["delta","DELTA"]])assert.throws(()=>assertFifthCertificationScope(base,candidate,fixture(fault)),new RegExp("DB_FIFTH_CERT_"+code));
 assert.throws(()=>assertFifthCertificationScope(base,base,fixture()),/DB_FIFTH_CERT_SCOPE/);
 let calls=0;
 await assert.rejects(inspectFifthCertification({base,candidate,readGit:fixture("delta"),gh:async()=>{calls++;}}),/DB_FIFTH_CERT_DELTA/);
 assert.equal(calls,0);
});
