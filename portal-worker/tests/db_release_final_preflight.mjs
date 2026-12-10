import test from "node:test";
import assert from "node:assert/strict";
import {validateFinalInvocation,makeFinalCf,verifyFinalAccess} from "../../scripts/db-release-final-preflight.mjs";
const base="a".repeat(40),database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlDatabase="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const env={GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:base,GITHUB_RUN_ID:"123",DB_RELEASE_ENABLED:"false",DB_WORKER_TOKEN:"w",DB_D1_TOKEN:"d",DB_CONTROL_TOKEN:"c",RELEASE_GITHUB_TOKEN:"g",DB_RECOVERY_TOKEN:"r",DB_RECOVERY_KEY:"b".repeat(64),DB_RECOVERY_REPOSITORY_ID:"123"};
test("requires owner main, disabled apply and distinct credentials",()=>{
 assert.doesNotThrow(()=>validateFinalInvocation(env));
 for(const patch of [{DB_RELEASE_ENABLED:"true"},{GITHUB_REF:"refs/heads/dev"},{GITHUB_RUN_ATTEMPT:"2"},{DB_CONTROL_TOKEN:"d"},{DB_RECOVERY_KEY:""}])assert.throws(()=>validateFinalInvocation({...env,...patch}));
});
test("routes each read to its own token, forbids unrelated paths",async()=>{
 const calls=[],cf=makeFinalCf({account:"a".repeat(32),database,controlDatabase,workerToken:"w",d1Token:"d",controlToken:"c",make:({token})=>(p,o)=>{calls.push([token,p]);}});
 await cf("/workers/scripts/poppoo-member-portal/settings");await cf("/d1/database/"+database+"/query");await cf("/d1/database/"+controlDatabase+"/query");
 assert.deepEqual(calls.map(x=>x[0]),["w","d","c"]);
 assert.throws(()=>cf("/workers/scripts/other/settings"),/PATH/);
 const real=makeFinalCf({account:"a".repeat(32),database,controlDatabase,workerToken:"w",d1Token:"d",controlToken:"c"});
 assert.throws(()=>real("/d1/database/"+database+"/query",{method:"POST",body:{sql:"DROP TABLE accounts"}}),/FORBIDDEN/);
 assert.throws(()=>real("/workers/scripts/poppoo-member-portal/settings",{method:"PATCH",body:new FormData()}),/FORBIDDEN/);
});
test("final report distinguishes reported push from actual write proof",async()=>{
 const repo={full_name:"rinseishirasu/poppoo-official",default_branch:"main",archived:false,disabled:false,permissions:{push:true}},recovery={full_name:"rinseishirasu/poppoo-release-recovery",default_branch:"main",private:true,visibility:"private",archived:false,disabled:false,id:123,permissions:{push:true}};
 const args={base,gh:async p=>p.includes("/actions/")?{workflow_runs:[]}:repo,recovery:async()=>recovery,key:"b".repeat(64),repositoryId:123,readiness:async()=>({liveWrites:0,applyCertified:false,controlOpen:true,trackingReady:true})};
 const r=await verifyFinalAccess(args);assert.equal(r.actualWritePermissionVerified,false);assert.equal(r.applyCertified,false);
 await assert.rejects(verifyFinalAccess({...args,recovery:async()=>({...recovery,private:false})}));
 await assert.rejects(verifyFinalAccess({...args,gh:async()=>({...repo,permissions:{push:false}})}));
});
