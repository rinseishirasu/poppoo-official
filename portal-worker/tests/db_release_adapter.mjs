import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {assertRecoveryRequest,makeTransports,sameControls,confirmGateTransition,mailGeneralFailedAttempt,releaseAttemptRef,assertPriorMailAttempt,selectWorkerVersion,assertMailRollbackSettings} from "../../scripts/db-release-adapter.mjs";
const candidate="b".repeat(40),runId="123",root="/repos/rinseishirasu/poppoo-release-recovery",url=root+"/contents/checkpoints/"+candidate+"/"+runId+".json";
const env={version:1,algorithm:"AES-256-GCM",candidate,runId,nonce:"1".repeat(24),tag:"2".repeat(32),ciphertext:"YWJj"};
const body={branch:"main",message:"Store encrypted D1 recovery checkpoint",content:Buffer.from(JSON.stringify(env)).toString("base64")};
test("recovery transport only permits encrypted create and exact readback",()=>{
 const req=o=>assertRecoveryRequest({candidate,runId,...o});
 for(const path of [root,url+"?ref=main",url+"?ref="+"a".repeat(40)])assert.doesNotThrow(()=>req({path}));
 assert.doesNotThrow(()=>req({path:url,method:"PUT",body}));
 for(const o of [{path:url,method:"DELETE"},{path:url,method:"PUT",body:{...body,sha:"a".repeat(40)}},{path:url,method:"PUT",body:{...body,content:Buffer.from(JSON.stringify({...env,bookmark:"plaintext"})).toString("base64")}},{path:url+"?ref=other"},{path:root+"/actions/secrets"},{path:url.replace("/123.json","/124.json"),method:"PUT",body}])assert.throws(()=>req(o));
});
test("separate tokens required; constructing transports does not call network",()=>{
 const sql="CREATE TABLE rehearsal_fixture (id INTEGER PRIMARY KEY);",sha256=createHash("sha256").update(sql).digest("hex"),schema="c".repeat(64),name="0097_fixture.sql",base="a".repeat(40);
 const plan={base,candidate,baselineVersion:96,targetVersion:97,baselineSchemaSha256:schema,targetSchemaSha256:schema,steps:[{version:97,name,sha256,schemaSha256:schema}]};
 const prepared={plan,branch:"development/db-release-0097",migrations:[{version:97,name,path:"portal-worker/migrations/"+name,sql,digest:sha256}]};
 const args={account:"a".repeat(32),workerToken:"w",d1Token:"d",githubToken:"g",recoveryToken:"r",prepared,database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",ledger:"absent",runId};
 const x=makeTransports(args);assert.equal(typeof x.d1,"function");
 assert.throws(()=>x.d1("/d1/database/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/query",{method:"POST",body:{sql:"SELECT 1"}}),/PATH/);
 assert.throws(()=>x.d1("/d1/database/"+args.database+"/query",{method:"POST",body:{batch:[{sql}]}}),/STAGE/);
 assert.throws(()=>x.gh("/git/refs/heads/main",{method:"PATCH",body:{sha:candidate,force:false}}),/PUBLISH/);
 assert.throws(()=>x.gh("/actions/secrets",{}),/READ/);
 assert.throws(()=>x.worker("/workers/scripts/other",{method:"PUT",body:new FormData()}),/FORBIDDEN/);assert.throws(()=>makeTransports({...args,d1Token:"w"}),/SEPARATE/);assert.throws(()=>makeTransports({...args,recoveryToken:""}),/SEPARATE/);
});

test("control comparison independent of binding order",()=>{const a={PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};const b=Object.fromEntries(Object.entries(a).reverse());assert.equal(sameControls(a,b),true);assert.equal(sameControls(a,{...b,PORTAL_TEST_MODE:"true"}),false);assert.equal(sameControls(a,{...b,extra:"false"}),false);});

test("settings and bookmark storage paths are distinct",()=>{
 const path=url.replace("/checkpoints/","/settings/"),e={...env,version:2},b={...body,message:"Store encrypted D1 pre-maintenance settings",content:Buffer.from(JSON.stringify(e)).toString("base64")};
 assert.doesNotThrow(()=>assertRecoveryRequest({path,method:"PUT",body:b,candidate,runId}));
 assert.throws(()=>assertRecoveryRequest({path,method:"PUT",body,candidate,runId}));
 assert.throws(()=>assertRecoveryRequest({path:url,method:"PUT",body:b,candidate,runId}));
});

test("gate transition tolerates only the previous healthy state after a successful mutation",async()=>{
 const calls=[];const states=[false,false,true];
 const readHealth=async()=>({ok:true,strict:states.shift()});
 const matches=(h,strict)=>h.ok===true&&h.strict===strict;
 await confirmGateTransition({readHealth,matches,fromStrict:false,toStrict:true,sleep:async ms=>calls.push(ms)});
 assert.deepEqual(calls,[5000,5000]);
 await assert.rejects(confirmGateTransition({readHealth:async()=>({ok:false,strict:false}),matches,fromStrict:false,toStrict:true,sleep:async()=>assert.fail("unexpected retry")}),/GATE_HEALTH/);
 await assert.rejects(confirmGateTransition({readHealth:async()=>({ok:true,strict:false}),matches,fromStrict:false,toStrict:true,attempts:2,sleep:async()=>{}}),/PROPAGATION_TIMEOUT/);
 await assert.rejects(confirmGateTransition({readHealth:async()=>{throw Error("transport")},matches,fromStrict:false,toStrict:true,sleep:async()=>assert.fail("unexpected retry")}),/transport/);
 await confirmGateTransition({readHealth:async()=>({ok:true,strict:false}),matches,fromStrict:true,toStrict:false,sleep:async()=>assert.fail("unnecessary wait")});
});

test("0104 reviewed retry preserves original lock and permits only one distinct tag",()=>{
 const p=mailGeneralFailedAttempt,plan={baselineVersion:103,targetVersion:104};
 assert.equal(releaseAttemptRef(plan,false),p.ref);
 assert.equal(releaseAttemptRef(plan,false,true),p.ref+"-hf22-r2");
 assert.throws(()=>releaseAttemptRef({...plan,targetVersion:105},false,true),/SCOPE/);
 assert.throws(()=>releaseAttemptRef(plan,true,true),/SCOPE/);
 const lock={ref:p.ref,object:{type:"commit",sha:p.candidate}};
 const run={id:Number(p.runId),run_number:12,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
 assert.doesNotThrow(()=>assertPriorMailAttempt(lock,run));
 for(const bad of [{...run,conclusion:"success"},{...run,run_attempt:2},{...run,head_sha:"a".repeat(40)},{...run,status:"in_progress"}])assert.throws(()=>assertPriorMailAttempt(lock,bad),/OLD_RUN/);
 assert.throws(()=>assertPriorMailAttempt({...lock,object:{type:"commit",sha:"a".repeat(40)}},run),/OLD_LOCK/);
});
test("rollback version exception is narrow and old encrypted settings must match exactly",()=>{
 const p=mailGeneralFailedAttempt,version=p.rollbackPrefix+"aaaa-aaaa-aaaa-aaaaaaaaaaaa",other="11111111-aaaa-aaaa-aaaa-aaaaaaaaaaaa",v={items:[{id:other},{id:version}]},d={deployments:[{versions:[{version_id:version,percentage:100}]}]};
 assert.equal(selectWorkerVersion(v,d,{rollback:true}),version);
 assert.throws(()=>selectWorkerVersion(v,d),/UNCERTAIN/);
 assert.throws(()=>selectWorkerVersion({items:[{id:other}]},d,{rollback:true}),/UNCERTAIN/);
 assert.throws(()=>selectWorkerVersion(v,{deployments:[{versions:[{version_id:version,percentage:90}]}]},{rollback:true}),/UNCERTAIN/);
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const ctx={database:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",version,bindingHash:"a".repeat(64),cronHash:"b".repeat(64),normal};
 const saved={database:ctx.database,base:p.base,candidate:p.candidate,runId:p.runId,workerVersion:version,bindingDigest:ctx.bindingHash,cronDigest:ctx.cronHash,controls:normal};
 assert.doesNotThrow(()=>assertMailRollbackSettings(saved,ctx));
 for(const [k,value] of [["workerVersion",other],["base","a".repeat(40)],["runId","1"],["bindingDigest","c".repeat(64)],["cronDigest","c".repeat(64)],["controls",{...normal,PORTAL_DISCORD_ENABLED:"false"}]])assert.throws(()=>assertMailRollbackSettings({...saved,[k]:value},ctx),/SETTINGS_CHANGED/);
});
