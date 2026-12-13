import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {createCloudflareRequestGuard} from "../../scripts/db-release-runner.mjs";
import {createControlClient,createPinnedRetainedControl,retainedFingerprint,retainedControlSql} from "../../scripts/db-release-control.mjs";
import {barrierSchema,barrierSql} from "../db-release-barrier.mjs";
import {encryptSettings} from "../../scripts/db-release-recovery.mjs";
import {failedFourthAttempt,fifthAttemptRef} from "../../scripts/db-release-fifth.mjs";
import {executeIntegratedRelease} from "../../scripts/db-release-controller.mjs";
import {schemaSql,signature} from "../../scripts/release-renewal.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
import {assertRecoveryRequest,makeTransports,sameControls,confirmGateTransition,mailGeneralFailedAttempt,releaseAttemptRef,assertPriorMailAttempt,selectWorkerVersion,assertMailRollbackSettings,resolveMailRollbackBindings,reapplyWorkerVersionRead,workerErrorCodes,requestWorkerMutation,planPinnedMaintenanceBindings,prepareDetachedMaintenance,makeDetachedMaintenanceTrial,secondMailFailedAttempt,assertSecondMailAttempt,verifyDetachedReadOnly,detachedProbeWorkerRead,detachedProbeGithubRead,thirdMailAttemptRef,assertThirdMailAuthorization,makeDetachedMaintenanceWrite,readThirdMailAuthorization,makeAuthenticatedDetachedMaintenanceWrite,assertHistoricalMailAuthorization,createDbAdapter,prepareDetachedFollowup,makeDetachedFollowupTrial,makeDetachedFollowupWrite,makeThirdAttemptTransports,incidentWorkerRead,incidentGithubRead,inspectThirdAttemptReadOnly,thirdMailFailedAttempt,readReleaseInventory,releaseInventoryRead,fourthMailAttemptRef,assertFourthHistoricalAuthorization,assertFourthMailAuthorization} from "../../scripts/db-release-adapter.mjs";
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

test("0104 rollback reconciles only exact strict or normal controls against actual version",()=>{
 const id=mailGeneralFailedAttempt.rollbackPrefix+"aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const strict={...normal,PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false"};
 const other=[{name:"DB",type:"d1",id:"db"},{name:"KV",type:"kv_namespace",namespace_id:"kv"},{name:"SECRET",type:"secret_text"},{name:"FLAG",type:"plain_text",text:"true"},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
 const list=c=>[...Object.entries(c).map(([name,text])=>({name,type:"plain_text",text})),...other];
 const active=list(normal),stored=list(strict),detail={id,resources:{bindings:active}};
 assert.deepEqual(resolveMailRollbackBindings(stored,detail,id).bindings,active);
 assert.deepEqual(resolveMailRollbackBindings(active,detail,id).bindings,active);
 assert.deepEqual(resolveMailRollbackBindings(stored,{id,resources:{bindings:[...active].reverse()}},id).bindings,active);
 assert.equal(stored[0].text,"true");
 assert.throws(()=>resolveMailRollbackBindings(list({...strict,PORTAL_DISCORD_ENABLED:"true"}),detail,id),/CONTROL_DRIFT/);
 assert.throws(()=>resolveMailRollbackBindings(stored,{id,resources:{bindings:stored}},id),/ACTIVE_NOT_NORMAL/);
 assert.throws(()=>resolveMailRollbackBindings(stored,{...detail,id:"wrong"},id),/VERSION_BINDINGS/);
 assert.throws(()=>resolveMailRollbackBindings([...stored,stored[0]],detail,id),/SHAPE/);
 assert.throws(()=>resolveMailRollbackBindings(stored,{id,resources:{bindings:active.map(b=>b.name==="DB"?{...b,id:"other"}:b)}},id),/NONCONTROL_DRIFT/);
 assert.throws(()=>resolveMailRollbackBindings(stored,{id,resources:{bindings:active.map(b=>b.name==="FLAG"?{...b,text:"false"}:b)}},id),/NONCONTROL_DRIFT/);
 assert.throws(()=>resolveMailRollbackBindings(stored,{id,resources:{bindings:active.map(b=>b.type==="send_email"?{...b,allowed_sender_addresses:["other@example.com"]}:b)}},id),/SENDER_SCOPE/);
 assert.throws(()=>resolveMailRollbackBindings(stored,{id,resources:{bindings:active.filter(b=>b.name!=="SECRET")}},id),/NONCONTROL_DRIFT/);
 const path="/workers/scripts/poppoo-member-portal/versions/"+id;
 assert.equal(reapplyWorkerVersionRead(path),true);
 for(const p of [path+"/settings",path+"?x=1",path.replace(id,"11111111-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),path.replace("poppoo-member-portal","other")])assert.equal(reapplyWorkerVersionRead(p),false);
});

test("DR01 extracts only bounded numeric provider codes and never error text",async()=>{
 const fixture={errors:[{code:10057,message:"PRIVATE_TOKEN",source:{pointer:"SECRET_NAME"}},{code:10021},{code:10057},{code:"10099"},{code:1},{code:1000.5},{code:1000000000}],result:{token:"SECRET_VALUE"}};
 assert.deepEqual(await workerErrorCodes(new Response(JSON.stringify(fixture),{status:400})),[10021,10057]);
 for(const body of ["<html>PRIVATE_TOKEN</html>",JSON.stringify({errors:"PRIVATE_TOKEN"}),JSON.stringify({errors:[{code:"PRIVATE_TOKEN"}]}),"x".repeat(65537)])assert.deepEqual(await workerErrorCodes(new Response(body,{status:400})),[]);
 const opts={method:"PATCH",label:"DB_STRICT_MAINTENANCE",body:new FormData()},account="a".repeat(32),path="/workers/scripts/poppoo-member-portal/settings";
 let calls=0;
 await assert.rejects(requestWorkerMutation(account,"PRIVATE_TOKEN",path,opts,async()=>{calls++;return new Response(JSON.stringify(fixture),{status:400});}),e=>e.message==="DB_STRICT_MAINTENANCE_HTTP_400_CF_CODES_10021_10057");
 assert.equal(calls,1);
 await assert.rejects(requestWorkerMutation(account,"PRIVATE_TOKEN",path,opts,async()=>new Response(JSON.stringify({success:false,errors:[{code:10057,message:"PRIVATE_TOKEN"}]}))),e=>e.message==="DB_STRICT_MAINTENANCE_UNSUCCESSFUL_CF_CODES_10057");
 await assert.rejects(requestWorkerMutation(account,"PRIVATE_TOKEN",path,opts,async()=>{throw Error("PRIVATE_TOKEN");}),e=>e.message==="DB_STRICT_MAINTENANCE_NETWORK_OR_TIMEOUT");
 await assert.rejects(requestWorkerMutation(account,"PRIVATE_TOKEN",path,{...opts,label:"PRIVATE_TOKEN"},async()=>assert.fail("unexpected network")),/MUTATION_CONTEXT/);
 await assert.rejects(requestWorkerMutation(account,"PRIVATE_TOKEN",path.replace("poppoo-member-portal","other"),opts,async()=>assert.fail("unexpected network")),/MUTATION_CONTEXT/);
 assert.deepEqual(await requestWorkerMutation(account,"PRIVATE_TOKEN",path,opts,async()=>new Response(JSON.stringify({success:true,result:{id:"fixture"}}))),{id:"fixture"});
});
test("DR02 detached version binding plan pins all inherited bindings and changes only reviewed controls",()=>{
 const id=mailGeneralFailedAttempt.rollbackPrefix+"aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const strict={...normal,PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false"};
 const other=[{name:"DB",type:"d1",id:"db"},{name:"KV",type:"kv_namespace",namespace_id:"kv"},{name:"SECRET",type:"secret_text"},{name:"FLAG",type:"plain_text",text:"true"},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
 const list=c=>[...Object.entries(c).map(([name,text])=>({name,type:"plain_text",text})),...other];
 const stored=list(strict),detail={id,resources:{bindings:list(normal)}},planned=planPinnedMaintenanceBindings(stored,detail,id);
 assert.deepEqual(planned.filter(b=>b.type==="inherit"),other.map(b=>({name:b.name,type:"inherit",version_id:id})));
 assert.deepEqual(Object.fromEntries(planned.filter(b=>b.type==="plain_text").map(b=>[b.name,b.text])),strict);
 assert.equal(planned.length,stored.length);
 assert.throws(()=>planPinnedMaintenanceBindings(stored,detail,"latest"),/VERSION_BINDINGS/);
 assert.throws(()=>planPinnedMaintenanceBindings(stored,{...detail,resources:{bindings:list(normal).filter(b=>b.name!=="SECRET")}},id),/NONCONTROL_DRIFT/);
});

function detachedFixture(fault=""){
 const version=mailGeneralFailedAttempt.rollbackPrefix+"aaaa-aaaa-aaaa-aaaaaaaaaaaa",newId="22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa",oldDeploy="33333333-aaaa-aaaa-aaaa-aaaaaaaaaaaa",newDeploy="44444444-aaaa-aaaa-aaaa-aaaaaaaaaaaa",otherId="55555555-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const normal={PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
 const strict={...normal,PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false"};
 const other=[{name:"DB",type:"d1",id:"db"},{name:"KV",type:"kv_namespace",namespace_id:"kv"},{name:"SECRET",type:"secret_text"},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
 const list=c=>[...Object.entries(c).map(([name,text])=>({name,type:"plain_text",text})),...other];
 const reviewedModules=[{name:"index.js",content_type:"application/javascript+module",content_base64:Buffer.from("export default {}").toString("base64")}];
 const metadata={main_module:"index.js",compatibility_date:"2026-01-01",compatibility_flags:["nodejs_compat"]};
 const betaDetail={id:version,bindings:list(normal),modules:reviewedModules,...metadata};
 const args={stored:list(strict),legacyDetail:{id:version,resources:{bindings:list(normal)}},betaDetail,reviewedModules,version};
 let ids=[version,otherId],deployment={id:oldDeploy,versions:[{version_id:version,percentage:100}]},created=false,switched=false;
 const calls=[];
 const io={
  readLive:async()=>structuredClone({deployment,versionIds:ids}),
  readHealth:async()=>({ok:true,strict:switched&&fault!=="bad-health"}),
  matchesHealth:(h,s)=>h?.ok===true&&h.strict===s,
  sleep:async()=>{},
  readVersion:async id=>{
   if(id===version)return structuredClone({...betaDetail,...(fault==="source-code"?{modules:[{...reviewedModules[0],content_base64:"YWJj"}]}:{})});
   const detail={id:newId,bindings:list(strict),modules:reviewedModules,...metadata};
   if(fault==="binding-drift")detail.bindings=detail.bindings.filter(b=>b.name!=="SECRET");
   if(fault==="production-control-drift")detail.bindings=detail.bindings.map(b=>b.name==="PORTAL_PRODUCTION_ENABLED"?{...b,text:"true"}:b);
   if(fault==="database-drift")detail.bindings=detail.bindings.map(b=>b.name==="DB"?{...b,id:"other"}:b);
   if(fault==="sender-drift")detail.bindings=detail.bindings.map(b=>b.type==="send_email"?{...b,allowed_sender_addresses:["other@example.com"]}:b);
   if(fault==="metadata-drift")detail.compatibility_date="2026-02-01";
   if(fault==="code-drift")detail.modules=[{...reviewedModules[0],content_base64:"YWJj"}];
   if(fault==="predeploy-drift")ids.push("66666666-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
   return structuredClone(detail);
  },
  createVersion:async(body,opt)=>{
   calls.push("create");assert.deepEqual(opt,{deploy:false});
   assert.equal(body.bindings.filter(b=>b.type==="inherit").every(b=>b.version_id===version),true);
   assert.equal(Object.hasOwn(body,"env"),false);
   if(fault==="create-error")throw Error("create failed");
   created=true;ids.push(newId);
   if(fault==="implicit-deploy")deployment={id:newDeploy,versions:[{version_id:newId,percentage:100}]};
   return {id:fault==="old-id"?version:newId};
  },
  deployVersion:async body=>{
   calls.push("deploy");assert.equal(created,true);
   assert.deepEqual(body,{strategy:"percentage",versions:[{version_id:newId,percentage:100}]});
   if(fault==="deploy-error")throw Error("deploy failed");
   switched=true;
   if(fault!=="unconfirmed")deployment={id:newDeploy,versions:[{version_id:newId,percentage:100}]};
   return {id:newDeploy};
  }
 };
 return {args,io,calls,newId,newDeploy};
}
test("DR03 detached create/readback/deploy transaction is explicit and one-shot",async()=>{
 const f=detachedFixture(),run=makeDetachedMaintenanceTrial({...f.args,io:f.io});
 assert.deepEqual(await run(),{version:f.newId,deployment:f.newDeploy});
 assert.deepEqual(f.calls,["create","deploy"]);
 await assert.rejects(run(),/ALREADY_ATTEMPTED/);
 assert.deepEqual(f.calls,["create","deploy"]);
});
test("DR03 unexpected code, config, version, deployment or health stops without retry",async()=>{
 for(const [fault,expected,calls] of [
  ["source-code",/SOURCE_DRIFT/,[]],["create-error",/create failed/,["create"]],["old-id",/NEW_VERSION/,["create"]],["implicit-deploy",/UNEXPECTED_DEPLOYMENT/,["create"]],["binding-drift",/BINDING_DRIFT/,["create"]],["production-control-drift",/BINDING_DRIFT/,["create"]],["database-drift",/BINDING_DRIFT/,["create"]],["sender-drift",/BINDING_DRIFT/,["create"]],["metadata-drift",/READBACK_DRIFT/,["create"]],["code-drift",/READBACK_DRIFT/,["create"]],["predeploy-drift",/PREDEPLOY_DRIFT/,["create"]],["deploy-error",/deploy failed/,["create","deploy"]],["unconfirmed",/DEPLOY_UNCONFIRMED/,["create","deploy"]],["bad-health",/PROPAGATION_TIMEOUT/,["create","deploy"]]
 ]){
  const f=detachedFixture(fault),run=makeDetachedMaintenanceTrial({...f.args,io:f.io});
  await assert.rejects(run(),expected,fault);assert.deepEqual(f.calls,calls,fault);
  await assert.rejects(run(),/ALREADY_ATTEMPTED/);assert.deepEqual(f.calls,calls,fault);
 }
});
test("DR03 beta snapshot rejects unreviewed settings, duplicate modules, and unverified source",()=>{
 const {args}=detachedFixture();
 assert.throws(()=>prepareDetachedMaintenance({...args,betaDetail:{...args.betaDetail,migrations:{new_classes:["Unknown"]}}}),/UNREVIEWED_METADATA/);
 assert.throws(()=>prepareDetachedMaintenance({...args,reviewedModules:[...args.reviewedModules,...args.reviewedModules]}),/MODULE_INVENTORY/);
 assert.throws(()=>prepareDetachedMaintenance({...args,betaDetail:{...args.betaDetail,modules:[{...args.reviewedModules[0],content_base64:"YWJj"}]}}),/SOURCE_CODE_DRIFT/);
 assert.throws(()=>prepareDetachedMaintenance({...args,betaDetail:{...args.betaDetail,bindings:args.betaDetail.bindings.filter(b=>b.name!=="SECRET")}}),/BINDING_DRIFT/);
});

test("DR04 second failed attempt has immutable lock and exact run identity",()=>{
 const p=secondMailFailedAttempt,lock={ref:p.ref,object:{type:"commit",sha:p.candidate}},run={id:Number(p.runId),run_number:15,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
 assert.doesNotThrow(()=>assertSecondMailAttempt(lock,run));
 for(const patch of [{run_attempt:2},{conclusion:"success"},{head_sha:"a".repeat(40)},{status:"in_progress"}])assert.throws(()=>assertSecondMailAttempt(lock,{...run,...patch}),/SECOND_RUN/);
 assert.throws(()=>assertSecondMailAttempt({...lock,object:{type:"commit",sha:"a".repeat(40)}},run),/SECOND_LOCK/);
 assert.equal(detachedProbeGithubRead("/actions/runs/"+p.runId),true);
 assert.equal(detachedProbeGithubRead("/actions/runs/1"),false);
});
test("DR04 compatibility probe only reads and returns counts, fails on live drift",async()=>{
 const {args}=detachedFixture(),p=secondMailFailedAttempt,version=args.version,id="33333333-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const calls=[];
 const gh=async path=>{calls.push(path);if(path.includes("/git/ref/"))return {ref:p.ref,object:{type:"commit",sha:p.candidate}};return {id:Number(p.runId),run_number:15,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};};
 const health=async()=>({ok:true,revision:"renewal-update-rc1",hotfixRevision:"renewal-hotfix21",schemaReady:true,featureConfigurationValid:true,productionEnabled:true,publicationEnabled:true,maintenanceEnabled:false,scheduledPublicationEnabled:true,auditDiffSchemaReady:true,passwordKdfConfigValid:true,discordEnabled:true,dbReleaseGateVersion:1,dbReleaseGateActive:false,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:false});
 for(const drift of [false,true]){
  let reads=0;
  const worker=async(path,o)=>{assert.equal(o.method,undefined);calls.push(path);if(path.endsWith("/versions"))return {items:[{id:version}]};if(path.endsWith("/deployments"))return {deployments:[{id:drift&&++reads>1?"44444444-aaaa-aaaa-aaaa-aaaaaaaaaaaa":id,versions:[{version_id:version,percentage:100}]}]};if(path.endsWith("/settings"))return {bindings:args.stored};if(detachedProbeWorkerRead(path)){assert.equal(path,"/workers/workers/poppoo-member-portal/versions/"+version+"?include=modules");return args.betaDetail;}if(path.endsWith("/"+version))return args.legacyDetail;assert.fail("unexpected read");};
  const promise=verifyDetachedReadOnly({worker,gh,readHealth:health,reviewedModules:args.reviewedModules});
  if(drift)await assert.rejects(promise,/LIVE_DRIFT/);else assert.deepEqual(await promise,{modules:1,bindings:args.stored.length,liveWrites:0,secondAttemptConfirmed:true});
 }
 assert.equal(calls.some(x=>x.includes("/deployments")),true);
});

test("DR04 source-inclusive version GET allows only the documented exact query",()=>{
 const path="/workers/workers/poppoo-member-portal/versions/baeb88b9-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 assert.equal(detachedProbeWorkerRead(path+"?include=modules"),true);
 for(const p of [path,path+"?include=modules,sourcemaps",path+"?include=modules&extra=1",path+"?include=modules?include=modules",path+"?include=other",path+"?include=modules#fragment",path.replace("baeb88b9","11111111")+"?include=modules"])assert.equal(detachedProbeWorkerRead(p),false);
});

function thirdFixture(){
 const f=detachedFixture(),database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 for(const list of [f.args.stored,f.args.legacyDetail.resources.bindings,f.args.betaDetail.bindings])list.find(b=>b.name==="DB").id=database;
 const plan={base:"c".repeat(40),candidate:"d".repeat(40),baselineVersion:103,targetVersion:104},runId="48999999999",normal=Object.fromEntries(f.args.betaDetail.bindings.filter(b=>["PORTAL_MAINTENANCE","PORTAL_PRODUCTION_ENABLED","PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED","PORTAL_TEST_MODE","PORTAL_RECOVERY_ENABLED"].includes(b.name)).map(b=>[b.name,b.text]));
 const bindingHash=createHash("sha256").update(JSON.stringify([["DB","d1",database],["KV","kv_namespace","kv"],["POPPOO_MAIL_SENDER","send_email",null],["SECRET","secret_text",null]])).digest("hex");
 const cronHash=createHash("sha256").update(JSON.stringify(["0 * * * *"])).digest("hex");
 const first=mailGeneralFailedAttempt,second=secondMailFailedAttempt;
 const lock=p=>({ref:p.ref,object:{type:"commit",sha:p.candidate}}),run=(p,n)=>({id:Number(p.runId),run_number:n,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"});
 const settings=p=>({version:2,runId:p.runId,database,base:p.base,candidate:p.candidate,workerVersion:f.args.version,bindingDigest:bindingHash,cronDigest:cronHash,controls:normal});
 const proof={firstLock:lock(first),firstRun:run(first,12),secondLock:lock(second),secondRun:run(second,15),thirdLock:lock({...plan,ref:thirdMailAttemptRef(plan)}),firstSettings:settings(first),secondSettings:settings(second),currentSettings:settings({...plan,runId})};
 return {...f,ctx:{plan,runId,database,version:f.args.version,bindingHash,cronHash,normal,proof}};
}
test("DR05 third lock never reuses previous attempts and all recovery records must match",()=>{
 const {ctx}=thirdFixture();
 assert.equal(thirdMailAttemptRef(ctx.plan),"refs/tags/poppoo-db-release-attempt/0104-hf22-r3");
 assert.equal(assertThirdMailAuthorization(ctx),thirdMailAttemptRef(ctx.plan));
 assert.throws(()=>thirdMailAttemptRef({...ctx.plan,targetVersion:105}),/SCOPE/);
 for(const key of ["firstSettings","secondSettings","currentSettings"]){
  for(const field of ["database","base","candidate","runId","workerVersion","bindingDigest","cronDigest"])assert.throws(()=>assertThirdMailAuthorization({...ctx,proof:{...ctx.proof,[key]:{...ctx.proof[key],[field]:"wrong"}}}));
 }
 for(const key of ["firstLock","secondLock","thirdLock"])assert.throws(()=>assertThirdMailAuthorization({...ctx,proof:{...ctx.proof,[key]:{...ctx.proof[key],ref:"wrong"}}}));
 assert.throws(()=>assertThirdMailAuthorization({...ctx,runId:secondMailFailedAttempt.runId}),/CONTEXT/);
});
test("DR05 exact HTTP create and deploy require current authorization twice; no unsafe retries",async()=>{
 for(const fault of ["","auth-create","auth-deploy","create-http","deploy-http","binding-drift"]){
  const f=thirdFixture(),calls=[];let auth=0;
  const response=result=>new Response(JSON.stringify({success:true,result}));
  const rejected=()=>new Response(JSON.stringify({success:false,errors:[{code:10057,message:"PRIVATE_VALUE"}]}),{status:400});
  const send=async(url,opt)=>{
   assert.equal(url.startsWith("https://api.cloudflare.com/client/v4/accounts/"+"a".repeat(32)+"/"),true);
   assert.equal(opt.redirect,"error");const path=url.split("client/v4/accounts/"+"a".repeat(32))[1];
   if(opt.method==="GET"){
    assert.equal(opt.body,undefined);
    if(path.endsWith("/versions")||/\/versions\?page=\d+&per_page=(10|100)$/.test(path)){const page=Number(/page=(\d+)/.exec(path)?.[1]||1),size=Number(/per_page=(\d+)/.exec(path)?.[1]||10);return response({items:(await f.io.readLive()).versionIds.slice((page-1)*size,page*size).map(id=>({id}))});}
    if(path.endsWith("/deployments"))return response({deployments:[(await f.io.readLive()).deployment]});
    if(path.endsWith("/schedules"))return response({schedules:[{cron:"0 * * * *"}]});
    const id=path.split("/").pop().split("?")[0];assert.equal(path.endsWith("?include=modules"),true);
    const detail=await f.io.readVersion(id);detail.bindings.find(b=>b.name==="DB").id=f.ctx.database;
    if(fault==="binding-drift"&&id===f.newId)detail.bindings=detail.bindings.filter(b=>b.name!=="SECRET");
    return response(detail);
   }
   assert.equal(opt.method,"POST");const body=JSON.parse(opt.body);
   if(path.endsWith("/versions?deploy=false")){
    calls.push("create");assert.equal(Object.hasOwn(body,"deploy"),false);
    if(fault==="create-http")return rejected();
    return response(await f.io.createVersion(body,{deploy:false}));
   }
   assert.equal(path,"/workers/scripts/poppoo-member-portal/deployments");calls.push("deploy");
   if(fault==="deploy-http")return rejected();
   return response(await f.io.deployVersion(body));
  };
  const run=makeDetachedMaintenanceWrite({...f.args,account:"a".repeat(32),token:"fixture",plan:f.ctx.plan,runId:f.ctx.runId,database:f.ctx.database,send,readHealth:f.io.readHealth,matchesHealth:f.io.matchesHealth,sleep:async()=>{},readAuthorization:async()=>{auth++;return (fault==="auth-create"||fault==="auth-deploy"&&auth===2)?{...f.ctx.proof,thirdLock:null}:f.ctx.proof;}});
  if(!fault){assert.deepEqual(await run(),{version:f.newId,deployment:f.newDeploy});assert.equal(auth,2);assert.deepEqual(calls,["create","deploy"]);}
  else{
   const expected={"auth-create":[/THIRD_LOCK/,[]],"auth-deploy":[/THIRD_LOCK/,["create"]],"create-http":[/CREATE_HTTP_400_CF_CODES_10057/,["create"]],"deploy-http":[/DEPLOY_HTTP_400_CF_CODES_10057/,["create","deploy"]],"binding-drift":[/BINDING_DRIFT/,["create"]]}[fault];
   await assert.rejects(run(),expected[0],fault);assert.deepEqual(calls,expected[1],fault);
  }
  await assert.rejects(run(),/ALREADY_ATTEMPTED/);
 }
});

test("DR05 authorization reader authenticates only exact private recovery files and immutable attempt refs",async()=>{
 const {ctx}=thirdFixture(),key="7".repeat(64),repositoryId=1234;
 const records=[ctx.proof.firstSettings,ctx.proof.secondSettings,ctx.proof.currentSettings].map(r=>({...r,checkedAt:"2026-12-12T11:00:00.000Z"}));
 const files=new Map(records.map(r=>{
  const path="settings/"+r.candidate+"/"+r.runId+".json";
  return [root+"/contents/"+path+"?ref=main",{type:"file",path,encoding:"base64",sha:"a".repeat(40),content:Buffer.from(JSON.stringify(encryptSettings(r,r.runId,key))).toString("base64")}];
 }));
 const refs=new Map([["/git/ref/tags/poppoo-db-release-attempt/0104",ctx.proof.firstLock],["/actions/runs/"+mailGeneralFailedAttempt.runId,ctx.proof.firstRun],["/git/ref/tags/poppoo-db-release-attempt/0104-hf22-r2",ctx.proof.secondLock],["/actions/runs/"+secondMailFailedAttempt.runId,ctx.proof.secondRun],["/git/ref/tags/poppoo-db-release-attempt/0104-hf22-r3",ctx.proof.thirdLock]]);
 for(const fault of ["","public","bad-id","bad-file","swapped","bad-cipher","wrong-key","bad-lock"]){
  const calls=[];
  const gh=async(p,o)=>{assert.equal(o.method,"GET");assert.equal(o.body,undefined);calls.push(p);assert.ok(refs.has(p));return fault==="bad-lock"&&p.endsWith("-r3")?null:refs.get(p);};
  const recovery=async(p,o)=>{
   assert.equal(o.method,"GET");assert.equal(o.body,undefined);calls.push(p);
   if(p===root)return {id:fault==="bad-id"?999:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:fault!=="public",visibility:"private",default_branch:"main",archived:false,disabled:false};
   assert.ok(files.has(p));const f=files.get(p);
   if(fault==="bad-file")return {...f,path:"wrong"};
   if(fault==="swapped")return {...f,content:[...files.values()].find(x=>x.path!==f.path).content};
   if(fault==="bad-cipher"){const e=JSON.parse(Buffer.from(f.content,"base64"));e.tag="0".repeat(32);return {...f,content:Buffer.from(JSON.stringify(e)).toString("base64")};}
   return f;
  };
  const args={plan:ctx.plan,runId:ctx.runId,key:fault==="wrong-key"?"8".repeat(64):key,repositoryId,gh,recovery};
  if(!fault){
   const proof=await readThirdMailAuthorization(args);
   assert.equal(assertThirdMailAuthorization({...ctx,proof}),thirdMailAttemptRef(ctx.plan));
   assert.equal(calls.length,10);assert.equal(calls.filter(x=>x===root).length,2);
   assert.equal(typeof makeAuthenticatedDetachedMaintenanceWrite,"function");
  }else await assert.rejects(readThirdMailAuthorization(args),/DB_DETACHED_|RECOVERY_SETTINGS_AUTHENTICATION_FAILED/,fault);
 }
});

test("DR05 historical evidence can be checked before consuming a third lock",()=>{
 const {ctx}=thirdFixture(),{thirdLock,currentSettings,...proof}=ctx.proof;
 assert.equal(assertHistoricalMailAuthorization({...ctx,proof}),thirdMailAttemptRef(ctx.plan));
 assert.throws(()=>assertHistoricalMailAuthorization({...ctx,proof:{...proof,secondSettings:{...proof.secondSettings,base:"0".repeat(40)}}}),/RECOVERY_DRIFT/);
 assert.throws(()=>assertThirdMailAuthorization({...ctx,proof}),/THIRD_LOCK/);
});
test("DR06 partial third-attempt adapter never creates production transport or uses legacy PATCH",async()=>{
 const {ctx}=thirdFixture(),prepared={plan:ctx.plan,branch:"development/db-release-0104",reapply:true,detachedApply:true};
 for(const detachedApply of [false,true])assert.throws(()=>makeTransports({prepared:{...prepared,detachedApply}}),/0104_TRANSPORT_SUSPENDED/);
 // A caller cannot accidentally use the old adapter for a detached profile.
 const sql="CREATE TABLE rehearsal_fixture (id INTEGER PRIMARY KEY);",sha256=createHash("sha256").update(sql).digest("hex"),schema="c".repeat(64),name="0104_fixture.sql";
 const plan={...ctx.plan,baselineSchemaSha256:schema,targetSchemaSha256:schema,steps:[{version:104,name,sha256,schemaSha256:schema}]};
 const migration={version:104,name,path:"portal-worker/migrations/"+name,sql,digest:sha256};
 const history=Array.from({length:103},(_,i)=>({version:i+1}));
 await assert.rejects(createDbAdapter({detachedApply:true,reapply:true,plan,migrations:[migration],history,ledger:"absent",database:ctx.database,branch:prepared.branch,baseRevision:"renewal-hotfix21",targetRevision:"renewal-hotfix22",transport:{},key:"7".repeat(64),repositoryId:1}),/DETACHED_ADAPTER_CONTEXT/);
});

function followupFixture(phase,fault=""){
 const {args}=detachedFixture(),version="22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa",id="33333333-aaaa-aaaa-aaaa-aaaaaaaaaaaa",oldDeployment="44444444-aaaa-aaaa-aaaa-aaaaaaaaaaaa",newDeployment="55555555-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const baseline=args.legacyDetail.resources.bindings,normal=Object.fromEntries(baseline.filter(b=>b.name.startsWith("PORTAL_")&&b.name!=="POPPOO_MAIL_SENDER").map(b=>[b.name,b.text]));
 const sourceModules=args.reviewedModules,targetModules=phase==="exit"?sourceModules:[{...sourceModules[0],content_base64:Buffer.from("export default {fetch(){}}").toString("base64")}];
 const detail={...args.betaDetail,id:version,bindings:args.stored,modules:sourceModules};
 const calls=[];let versionIds=[version],deployment={id:oldDeployment,versions:[{version_id:version,percentage:100}]},switched=false;
 const io={
  readLive:async()=>structuredClone({versionIds,deployment}),readHealth:async()=>({stage:switched?fault==="bad-health"?"other":"after":"before"}),matchesBefore:h=>h.stage==="before",matchesAfter:h=>h.stage==="after",sleep:async()=>{},
  readVersion:async v=>{
   if(v===version)return structuredClone(detail);
   const d={...detail,id,bindings:phase==="exit"?baseline:args.stored,modules:targetModules};
   if(fault==="readback")d.modules=[{...targetModules[0],content_base64:"YWJj"}];
   if(fault==="binding")d.bindings=d.bindings.filter(b=>b.name!=="SECRET");
   return structuredClone(d);
  },
  authorize:async ({step})=>{calls.push("auth-"+step);if(fault==="auth-"+step)throw Error("AUTH");if(fault==="drift"&&step==="deploy")versionIds.push("66666666-aaaa-aaaa-aaaa-aaaaaaaaaaaa");},
  createVersion:async(body,opt)=>{calls.push("create");assert.deepEqual(opt,{deploy:false});assert.equal(body.bindings.filter(b=>b.type==="inherit").every(b=>b.version_id===version),true);assert.deepEqual(body.modules,targetModules);versionIds.push(id);if(fault==="implicit")deployment={id:newDeployment,versions:[{version_id:id,percentage:100}]};return {id};},
  deployVersion:async body=>{calls.push("deploy");assert.deepEqual(body,{strategy:"percentage",versions:[{version_id:id,percentage:100}]});if(fault==="deploy")throw Error("DEPLOY");deployment={id:newDeployment,versions:body.versions};switched=true;return {id:newDeployment};}
 };
 return {args:{phase,version,detail,baseline,normal,sourceModules,targetModules,io},calls,id,newDeployment};
}
test("DR06 candidate and exit transitions inherit from current exact version and verify code, controls and health",async()=>{
 for(const phase of ["candidate","exit"]){
  const f=followupFixture(phase),p=prepareDetachedFollowup(f.args),run=makeDetachedFollowupTrial(f.args);
  assert.equal(p.controls.PORTAL_MAINTENANCE,phase==="candidate"?"true":"false");
  assert.deepEqual(await run(),{version:f.id,deployment:f.newDeployment});
  assert.deepEqual(f.calls,["auth-create","create","auth-deploy","deploy"]);
  await assert.rejects(run(),/ALREADY_ATTEMPTED/);
 }
});
test("DR06 later transition fails closed on authorization, readback, live state or health mismatch",async()=>{
 for(const phase of ["candidate","exit"])for(const [fault,error,expected] of [
  ["auth-create",/AUTH/,["auth-create"]],["implicit",/UNEXPECTED_DEPLOYMENT/,["auth-create","create"]],["readback",/READBACK_DRIFT/,["auth-create","create"]],["binding",/BINDING_DRIFT/,["auth-create","create"]],["auth-deploy",/AUTH/,["auth-create","create","auth-deploy"]],["drift",/PREDEPLOY_DRIFT/,["auth-create","create","auth-deploy"]],["deploy",/DEPLOY/,["auth-create","create","auth-deploy","deploy"]],["bad-health",/GATE_HEALTH/,["auth-create","create","auth-deploy","deploy"]]
 ]){
  const f=followupFixture(phase,fault),run=makeDetachedFollowupTrial(f.args);
  await assert.rejects(run(),error,phase+":"+fault);assert.deepEqual(f.calls,expected);
  await assert.rejects(run(),/ALREADY_ATTEMPTED/);
 }
 const f=followupFixture("exit");
 assert.throws(()=>prepareDetachedFollowup({...f.args,targetModules:[{...f.args.targetModules[0],content_base64:"YWJj"}]}),/EXIT_CODE_CHANGE/);
});

test("DR06 follow-up HTTP boundary permits only exact detached create and confirmed version deploy",async()=>{
 for(const phase of ["candidate","exit"])for(const fault of ["","create-http","deploy-http"]){
  const f=followupFixture(phase),{io,...args}=f.args,calls=[];
  const reply=result=>new Response(JSON.stringify({success:true,result}));
  const fail=()=>new Response(JSON.stringify({success:false,errors:[{code:10057,message:"DO_NOT_LOG"}]}),{status:400});
  const send=async(url,opt)=>{
   const path=url.split("/accounts/"+"a".repeat(32))[1];assert.ok(path);assert.equal(opt.redirect,"error");
   if(opt.method==="GET"){
    assert.equal(opt.body,undefined);
    if(path.endsWith("/versions")||/\/versions\?page=\d+&per_page=(10|100)$/.test(path)){const page=Number(/page=(\d+)/.exec(path)?.[1]||1),size=Number(/per_page=(\d+)/.exec(path)?.[1]||10);return reply({items:(await io.readLive()).versionIds.slice((page-1)*size,page*size).map(id=>({id}))});}
    if(path.endsWith("/deployments"))return reply({deployments:[(await io.readLive()).deployment]});
    const versionId=path.split("/").pop().split("?")[0];assert.ok(/^[a-f0-9-]+$/.test(versionId));assert.equal(path,"/workers/workers/poppoo-member-portal/versions/"+versionId+"?include=modules");
    return reply(await io.readVersion(path.split("/").pop().split("?")[0]));
   }
   assert.equal(opt.method,"POST");const body=JSON.parse(opt.body);calls.push(path);
   if(path==="/workers/workers/poppoo-member-portal/versions?deploy=false"){assert.equal(Object.hasOwn(body,"deploy"),false);return fault==="create-http"?fail():reply(await io.createVersion(body,{deploy:false}));}
   assert.equal(path,"/workers/scripts/poppoo-member-portal/deployments");return fault==="deploy-http"?fail():reply(await io.deployVersion(body));
  };
  const run=makeDetachedFollowupWrite({...args,account:"a".repeat(32),token:"fixture",send,authorize:io.authorize,readHealth:io.readHealth,matchesBefore:io.matchesBefore,matchesAfter:io.matchesAfter,sleep:io.sleep});
  if(!fault)assert.deepEqual(await run(),{version:f.id,deployment:f.newDeployment});
  else await assert.rejects(run(),fault==="create-http"?/CREATE_HTTP_400_CF_CODES_10057/:/DEPLOY_HTTP_400_CF_CODES_10057/);
  assert.equal(calls.length,fault==="create-http"?1:2);
  await assert.rejects(run(),/ALREADY_ATTEMPTED/);
 }
});

test("DR06 third transport denies legacy writes, early migration, publication and out-of-scope recovery access",async()=>{
 const f=thirdFixture(),sql="CREATE TABLE rehearsal_fixture (id INTEGER PRIMARY KEY);",sha256=createHash("sha256").update(sql).digest("hex"),schema="c".repeat(64),name="0104_fixture.sql";
 const plan={...f.ctx.plan,baselineSchemaSha256:schema,targetSchemaSha256:schema,steps:[{version:104,name,sha256,schemaSha256:schema}]};
 const migration={version:104,name,path:"portal-worker/migrations/"+name,sql,digest:sha256};
 const prepared={plan,branch:"development/db-release-0104",reapply:true,migrations:[migration],modules:[{path:"portal-worker/index.js",content:"export default {fetch(){}}"}]};
 const calls=[],args={account:"a".repeat(32),workerToken:"worker",d1Token:"d1",githubToken:"git",recoveryToken:"recovery",prepared,database:f.ctx.database,runId:f.ctx.runId,ledger:"absent",key:"7".repeat(64),repositoryId:1,reviewedModules:f.args.reviewedModules,send:async()=>{assert.fail("unexpected worker request");},requestJson:async(origin,token,p,o)=>{calls.push(p);return {ref:thirdMailAttemptRef(plan),object:{type:"commit",sha:plan.candidate}};}};
 const x=makeThirdAttemptTransports(args),p="/d1/database/"+f.ctx.database;
 assert.throws(()=>x.worker("/workers/scripts/poppoo-member-portal/settings",{method:"PATCH",body:new FormData()}),/READ_ONLY/);
 assert.throws(()=>x.worker("/workers/workers/poppoo-member-portal/versions/11111111-aaaa-aaaa-aaaa-aaaaaaaaaaaa?include=modules",{}),/READ_ONLY/);
 assert.throws(()=>x.d1(p+"/query",{method:"POST",body:{batch:[{sql}]}}),/BATCH_STAGE/);
 assert.throws(()=>x.d1(p+"/time_travel/bookmark",{}),/BOOKMARK_STAGE/);
 assert.throws(()=>x.gh("/git/refs/heads/main",{method:"PATCH",body:{sha:plan.candidate,force:false}}),/PUBLISH_STAGE/);
 assert.throws(()=>x.gh("/git/refs",{method:"POST",body:{ref:mailGeneralFailedAttempt.ref,sha:plan.candidate}}),/LOCK_SCOPE/);
 assert.throws(()=>x.recovery(root+"/contents/settings/"+"f".repeat(40)+"/123.json?ref=main",{}),/FORBIDDEN/);
 assert.equal(calls.length,0);
 await x.gh("/git/refs",{method:"POST",body:{ref:thirdMailAttemptRef(plan),sha:plan.candidate}});
 assert.throws(()=>x.gh("/git/refs",{method:"POST",body:{ref:thirdMailAttemptRef(plan),sha:plan.candidate}}),/LOCK_SCOPE/);
 await assert.rejects(x.enterDetached(f.args),/ENTER_STAGE/);
 await assert.rejects(x.followupDetached({phase:"candidate"}),/FOLLOWUP_STAGE/);
 assert.throws(()=>x.d1(p+"/query",{method:"POST",body:{batch:[{sql}]}}),/BATCH_STAGE/);
 assert.deepEqual(calls,["/repos/rinseishirasu/poppoo-official/git/refs"]);
});

function fullThirdFixture(fault="",inventorySize=1,fourth=false,paced=false,retained=false,fifth=false){
 const f=thirdFixture(),{ctx}=f,database=ctx.database,controlDatabase="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",key="7".repeat(64),repositoryId=1234;
 const hash=x=>createHash("sha256").update(x).digest("hex"),sql="CREATE TABLE rehearsal_fixture (id INTEGER PRIMARY KEY);",digest=hash(sql),name="0104_fixture.sql";
 const targetRows=[{type:"table",name:"rehearsal_fixture",tbl_name:"rehearsal_fixture",sql:sql.slice(0,-1)}];
 const plan={...ctx.plan,baselineSchemaSha256:hash(signature([])),targetSchemaSha256:hash(signature(targetRows)),steps:[{version:104,name,sha256:digest,schemaSha256:hash(signature(targetRows))}]};
 const migration={version:104,name,path:"portal-worker/migrations/"+name,sql,digest};
 const history=Array.from({length:103},(_,i)=>({version:i+1}));
 const source=Array.from({length:20},(_,i)=>({path:"portal-worker/"+(i===0?"index.js":"module-"+i+".mjs"),content:i===0?'export default {}; const h={hotfixRevision:"renewal-hotfix21",dbReleaseGateVersion:1};':"export default "+i+";"}));
 const modules=source.map(m=>({...m,content:m.content.replace("renewal-hotfix21","renewal-hotfix22")}));
 const encode=ms=>ms.map(m=>({name:m.path.split("/").pop(),content_type:"application/javascript+module",content_base64:Buffer.from(m.content).toString("base64")}));
 const reviewedModules=encode(source),prepared={plan,migrations:[migration],history,modules,branch:"development/db-release-0104",baseRevision:"renewal-hotfix21",targetRevision:"renewal-hotfix22",reapply:true};
 const baseline=[...f.args.legacyDetail.resources.bindings,{name:"RELEASE_CONTROL_DB",type:"d1",id:controlDatabase}],strict=baseline.map(b=>Object.hasOwn(strictControls,b.name)?{...b,text:strictControls[b.name]}:b);
 const bindingHash=hash(JSON.stringify(baseline.filter(b=>!Object.hasOwn(strictControls,b.name)).map(b=>[b.name,b.type,b.type==="d1"?b.id:b.type==="kv_namespace"?b.namespace_id:b.type==="plain_text"?b.text:null]).sort((a,b)=>a[0].localeCompare(b[0]))));
 const files=new Map(),refs=new Map(),runs=new Map(),calls=[],logs=[],initial=ctx.version;
 const historical=[[mailGeneralFailedAttempt,ctx.proof.firstLock,ctx.proof.firstRun],[secondMailFailedAttempt,ctx.proof.secondLock,ctx.proof.secondRun]];
 if(fourth||fifth){const p=thirdMailFailedAttempt;historical.push([p,{ref:p.ref,object:{type:"commit",sha:p.candidate}},{id:Number(p.runId),run_number:19,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"}]);}
 if(fifth){const p=failedFourthAttempt;historical.push([p,{ref:p.ref,object:{type:"commit",sha:p.candidate}},{id:Number(p.runId),run_number:25,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"}]);}
 for(const [p,lock,run] of historical){
  refs.set("/git/ref/"+p.ref.slice(5),lock);runs.set("/actions/runs/"+p.runId,run);
  const path="settings/"+p.candidate+"/"+p.runId+".json";
  const record={...ctx.proof.firstSettings,base:p.base,candidate:p.candidate,runId:p.runId,bindingDigest:bindingHash,checkedAt:"2026-12-12T11:00:00.000Z"};
  if(!(fault==="missing-third-history"&&p===thirdMailFailedAttempt)&&!(fault==="missing-fourth-history"&&p===failedFourthAttempt))files.set(root+"/contents/"+path,{path,type:"file",sha:"a".repeat(40),encoding:"base64",content:Buffer.from(JSON.stringify(encryptSettings(record,p.runId,key))).toString("base64")});
 }
 const versions=new Map([[initial,{...f.args.betaDetail,id:initial,bindings:baseline,modules:reviewedModules}]]);
 const uid=n=>String(n).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 for(let i=1;i<inventorySize;i++)versions.set(uid(1000+i),{id:uid(1000+i)});
 // Preserve the rollback version as the newest version before the transition.
 const first=versions.get(initial);versions.delete(initial);versions.set(initial,first);
 let active=initial,deployment=uid(100),main=plan.base,closed=false,migrated=false,created=0,deployed=0;
 const metrics={workerGet:0,workerPost:0,inventoryPages:0,d1Get:0,d1Post:0,github:0,recovery:0,health:0,barrier:0};
 const getWorker=p=>{
  metrics.workerGet++;if(p.includes("/versions?page="))metrics.inventoryPages++;
  if(p.endsWith("/settings"))return {bindings:strict};
  if(p.endsWith("/versions")||/\/versions\?page=\d+&per_page=(10|100)$/.test(p)){const page=Number(/page=(\d+)/.exec(p)?.[1]||1),size=Number(/per_page=(\d+)/.exec(p)?.[1]||10);return {items:[...versions.keys()].reverse().slice((page-1)*size,page*size).map(id=>({id}))};}
  if(p.endsWith("/deployments"))return {deployments:[{id:deployment,versions:[{version_id:active,percentage:100}]}]};
  if(p.endsWith("/schedules"))return {schedules:[{cron:"0 * * * *"}]};
  const id=p.split("/").pop().split("?")[0],d=versions.get(id);assert.ok(d,p);
  return p.includes("?include=modules")?structuredClone(d):{id,resources:{bindings:d.bindings}};
 };
 const controlDb=paced?new DatabaseSync(":memory:"):null;
 if(controlDb)for(const sql of barrierSchema)controlDb.exec(sql);
 // DR11: reproduce the incident with synthetic retained epoch 0/1 tokens.
 if(fault==="retained-eight"||retained){
  assert.ok(controlDb);
  controlDb.exec("UPDATE release_barrier SET epoch=2 WHERE singleton=1");
  const insert=controlDb.prepare("INSERT INTO release_invocations(id,epoch,kind) VALUES(?,?,?)");
  for(let i=0;i<8;i++)insert.run(uid(9000+i),i===7?1:0,i===0?"cron":"http");
 }
 const retainedPin=retained?retainedFingerprint(controlDb.prepare(retainedControlSql.status).get().items):null;
 if(retained&&fault==="retained-drift")controlDb.exec("UPDATE release_invocations SET id='swapped' WHERE id=(SELECT id FROM release_invocations LIMIT 1)");
 const response=result=>new Response(JSON.stringify({success:true,result}));
 const send=async(url,opt)=>{
  const p=url.split("/accounts/"+"a".repeat(32))[1];assert.ok(p);
  if(opt.method==="GET")return response(getWorker(p));
  metrics.workerPost++;const body=JSON.parse(opt.body);assert.equal(opt.method,"POST");
  if(p.endsWith("/versions?deploy=false")){
   created++;calls.push("create"+created);assert.equal(Object.hasOwn(body,"deploy"),false);
   if(fault==="rate-create"+created)return new Response("",{status:429});
   if(fault==="create"+created)throw Error("injected");
   const id=uid(created),bindings=body.bindings.map(b=>{if(b.type!=="inherit")return b;assert.equal(b.version_id,active);return versions.get(active).bindings.find(x=>x.name===b.name);});
   versions.set(id,{...body,id,bindings});
   if(fault==="readback"+created)versions.get(id).modules=versions.get(id).modules.slice(1);
   if(fault==="pending-drift"+created)versions.set(uid(50+created),{...versions.get(id),id:uid(50+created)});
   return response({id});
  }
  assert.equal(p,"/workers/scripts/poppoo-member-portal/deployments");
  deployed++;calls.push("deploy"+deployed);if(fault==="deploy"+deployed)throw Error("injected");
  assert.deepEqual(body,{strategy:"percentage",versions:[{version_id:uid(created),percentage:100}]});
  active=uid(created);deployment=uid(100+deployed);return response({id:deployment});
 };
 const requestJson=async(origin,token,p,o={})=>{
  if(token==="worker"){assert.equal(o.method??"GET","GET");return getWorker(p.split("/accounts/"+"a".repeat(32))[1]);}
  if(token==="git"){
   metrics.github++;p=p.slice("/repos/rinseishirasu/poppoo-official".length);
   if(p==="/git/ref/heads/main")return {object:{sha:main}};
   if(p==="/git/ref/heads/"+prepared.branch)return {object:{sha:plan.candidate}};
   if(p==="/git/refs"){calls.push("lock");assert.equal(o.method,"POST");assert.deepEqual(o.body,{ref:fifth?fifthAttemptRef:(fourth?fourthMailAttemptRef:thirdMailAttemptRef)(plan),sha:plan.candidate});const lock={ref:o.body.ref,object:{type:"commit",sha:plan.candidate}};refs.set("/git/ref/"+o.body.ref.slice(5),lock);return lock;}
   if(p==="/git/refs/heads/main"){calls.push("publish");assert.equal(deployed,2);assert.equal(closed,true);main=o.body.sha;return {object:{sha:main}};}
   if(refs.has(p))return refs.get(p);if(runs.has(p))return runs.get(p);
   if(fifth&&p==="/git/ref/"+fifthAttemptRef.slice(5)&&o.label==="DB_FIFTH_UNUSED_LOCK"){if(fault==="fifth-lock-used")return {ref:fifthAttemptRef};throw Error("DB_FIFTH_UNUSED_LOCK_HTTP_404");}
   if(p.includes("/workflows/426837622/runs?")){if(fault==="pages")throw Error("INJECTED_PAGES");return {workflow_runs:[{id:123,workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:plan.candidate,head_branch:"main",event:"push",status:"completed",conclusion:"success"}]};}
   if(p==="/actions/runs/123/jobs")return {jobs:[{name:"deploy",status:"completed",conclusion:"success",steps:[{name:"Deploy",status:"completed",conclusion:"success"}]}]};
  }
  if(token==="recovery"){
   metrics.recovery++;if(p===root)return {id:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};
   const filePath=p.split("?")[0];
   if(o.method==="PUT"){
    assert.ok(!files.has(filePath));const name=p.includes("/settings/")?"settings":"checkpoint";calls.push(name);if(fault===name)throw Error("INJECTED_"+name);
    const path=p.slice((root+"/contents/").length),file={type:"file",path,sha:"b".repeat(40),encoding:"base64",content:o.body.content};files.set(filePath,file);return {content:file,commit:{sha:"a".repeat(40)}};
   }
   assert.ok(files.has(filePath),p);return files.get(filePath);
  }
  if(token==="control"){
   assert.ok(controlDb);metrics.barrier++;
   const dp="/accounts/"+"a".repeat(32)+"/d1/database/"+controlDatabase;
   if(p===dp){assert.equal(o.method??"GET","GET");return {uuid:controlDatabase,name:"poppoo-release-control",version:"production"};}
   assert.equal(p,dp+"/query");assert.equal(o.method,"POST");const {sql,params=[]}=o.body;
   assert.ok([schemaSql,barrierSql.status,barrierSql.close,barrierSql.open,...(retained?Object.values(retainedControlSql):[])].includes(sql));
   if(sql===barrierSql.close||sql===retainedControlSql.close){calls.push("close");assert.equal(deployed,1);if(fault==="rate-close")throw Error("DB_CONTROL_QUERY_HTTP_429");}
   if(sql===barrierSql.open||sql===retainedControlSql.open){calls.push("open");assert.equal(deployed,3);}
   const rows=controlDb.prepare(sql).all(...params);closed=controlDb.prepare("SELECT owner FROM release_barrier").get().owner!==null;
   return [{success:true,results:rows,meta:{served_by_primary:true}}];
  }
  if(token==="d1"){
   if((o.method??"GET")==="GET")metrics.d1Get++;else metrics.d1Post++;
   const dp="/accounts/"+"a".repeat(32)+"/d1/database/"+database;
   if(p===dp)return {uuid:database,name:"poppoo-member-portal",version:"production"};
   if(p===dp+"/time_travel/bookmark"){calls.push("bookmark");assert.equal(closed,true);return {bookmark:"00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683"};}
   assert.equal(p,dp+"/query");
   if(o.body.batch){calls.push("ddl");assert.equal(closed,true);assert.equal(deployed,1);if(fault==="ddl")throw Error("INJECTED_DDL");migrated=true;return o.body.batch.map(()=>({success:true}));}
   const q=o.body.sql;let rows;
   if(q===schemaSql)rows=migrated?targetRows:[];
   else if(q.startsWith("SELECT name FROM sqlite_master")||q==="PRAGMA foreign_key_check")rows=[];
   else if(q.startsWith("SELECT COUNT(*)"))rows=[{n:0}];
   else if(q.startsWith("SELECT role,status"))rows=[{role:"admin",status:"active",n:1}];
   else if(q.startsWith("SELECT stopped"))rows=[{stopped:1}];
   else assert.fail(q);
   return [{success:true,results:rows,meta:{served_by_primary:true}}];
  }
  assert.fail("unexpected path "+p);
 };
 const mockBarrier={status:async()=>{metrics.barrier++;return {owner:closed?ctx.runId:null,epoch:1,active:0};},close:async owner=>{metrics.barrier++;calls.push("close");assert.equal(deployed,1);assert.equal(owner,ctx.runId);closed=true;return {owner,epoch:1};},verify:async proof=>{metrics.barrier++;assert.equal(closed,true);assert.equal(proof.owner,ctx.runId);return {...proof,closed:true,active:0};},open:async()=>{metrics.barrier++;calls.push("open");assert.equal(deployed,3);closed=false;}};
 const readHealth=async()=>{metrics.health++;const b=versions.get(active).bindings,maintenance=b.find(x=>x.name==="PORTAL_MAINTENANCE").text==="true";return {ok:true,revision:"renewal-update-rc1",hotfixRevision:deployed>=2?"renewal-hotfix22":"renewal-hotfix21",schemaReady:true,featureConfigurationValid:true,productionEnabled:!maintenance,publicationEnabled:!maintenance,maintenanceEnabled:maintenance,scheduledPublicationEnabled:true,auditDiffSchemaReady:true,passwordKdfConfigValid:true,discordEnabled:!maintenance,dbReleaseGateVersion:1,dbReleaseGateActive:maintenance,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:closed};};
 let virtualTime=0;const starts=[];
 const guard=paced?createCloudflareRequestGuard({now:()=>virtualTime,sleep:async ms=>{virtualTime+=ms;},requestJson:async(...args)=>{if(args[0]==="https://api.cloudflare.com/client/v4")starts.push(virtualTime);return requestJson(...args);},send:async(...args)=>{starts.push(virtualTime);return send(...args);}}):null;
 const barrier=paced?(retained?createPinnedRetainedControl:createControlClient)({control:controlDatabase,database,mode:"apply",runId:ctx.runId,cf:(p,o)=>guard.requestJson("https://api.cloudflare.com/client/v4","control","/accounts/"+"a".repeat(32)+p,o)},retainedPin):mockBarrier;
 const transport=makeThirdAttemptTransports({account:"a".repeat(32),workerToken:"worker",d1Token:"d1",githubToken:"git",recoveryToken:"recovery",prepared,database,runId:ctx.runId,ledger:"absent",key,repositoryId,reviewedModules,send:guard?.send??send,requestJson:guard?.requestJson??requestJson,fourth,fifth});
 const execute=async()=>{const io=await createDbAdapter({...prepared,detachedApply:true,fourth,fifth,retainedControl:retained,reviewedModules,ledger:"absent",database,controlDatabase,runId:ctx.runId,key,repositoryId,transport,readHealth,probeBlocked:async()=>{assert.equal((await readHealth()).maintenanceEnabled,true);return true;},writerBarrier:barrier,drainOptions:fault==="retained-eight"?{maxChecks:3,intervalMs:0,sleep:async()=>{}}:undefined,log:n=>logs.push(n)});return executeIntegratedRelease({mode:"apply",enabled:true,paused:true,prepared,ledger:"absent",database,io});};
 return {execute,calls,logs,readHealth,metrics,starts,guard,controlState:()=>controlDb.prepare(barrierSql.status).get(),retainedRows:()=>controlDb.prepare("SELECT id,epoch,kind FROM release_invocations ORDER BY id").all(),dispose:()=>controlDb?.close()};
}
test("DR06 complete third-attempt controller, adapter and HTTP rehearsal runs in exact order",async()=>{
 const f=fullThirdFixture();assert.equal((await f.execute()).status,"applied");
 assert.deepEqual(f.calls,["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"]);
 assert.equal(f.logs.at(-1),"DB_INTEGRATED_RELEASE_SUCCESS");assert.equal((await f.readHealth()).productionEnabled,true);assert.equal((await f.readHealth()).dbReleaseTrackingClosed,false);
});
test("DR06 complete third-attempt rehearsal stops at every injected mutation failure without retry",async()=>{
 const order=["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"];
 for(const fault of ["settings","create1","readback1","deploy1","checkpoint","ddl","create2","readback2","pending-drift2","deploy2","pages","create3","readback3","pending-drift3","deploy3"]){
  const f=fullThirdFixture(fault);await assert.rejects(f.execute(),undefined,fault);
  const last=fault==="pages"?"publish":fault.startsWith("readback")?fault.replace("readback","create"):fault.startsWith("pending-drift")?fault.replace("pending-drift","create"):fault;
  assert.deepEqual(f.calls,order.slice(0,order.indexOf(last)+1),fault);
  assert.ok(!f.logs.includes("DB_INTEGRATED_RELEASE_SUCCESS"),fault);
 }
});

test("DR07 incident reads paginated inventories, correlates timestamp and rejects drift",async()=>{
 const p=thirdMailFailedAttempt,active="baeb88b9-aaaa-aaaa-aaaa-aaaaaaaaaaaa",created="11111111-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const ids=[created,...Array.from({length:12},(_,i)=>String(i+20).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),active];
 const deploy={id:"22222222-aaaa-aaaa-aaaa-aaaaaaaaaaaa",versions:[{version_id:active,percentage:100}]};
 const lock={ref:p.ref,object:{type:"commit",sha:p.candidate}},run={id:Number(p.runId),run_number:19,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
 const health={ok:true,hotfixRevision:"renewal-hotfix21",stage:"production",productionEnabled:true,maintenanceEnabled:false,dbReleaseGateActive:false,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:false,schemaReady:true};
 function fixture(fault=""){
  let defaults=0;
  const worker=async(path,o)=>{
   assert.equal(o.method,undefined);
   const beta=path.includes("/workers/workers/"),d=path.includes("/deployments"),m=/\?page=(\d+)&per_page=(10|100)$/.exec(path),page=m?Number(m[1]):1,size=m?Number(m[2]):10;
   if(!m&&path.endsWith("/versions"))defaults++;
   if(d)return {deployments:page===1?[deploy]:[]};
   let list=ids.slice((page-1)*size,page*size);
   if(fault==="clamped"&&size===100)list=list.slice(0,10);
   if(fault==="overlap"&&page===2)list=[ids[0],...list.slice(1)];
   if(fault==="drift"&&defaults>1&&!m)list=list.slice(1);
   const rows=list.map(id=>({id,...(beta?{created_on:id===created?p.windowStart:"2026-12-01T00:00:00Z"}:{metadata:{created_on:id===created?p.windowStart:"2026-12-01T00:00:00Z"}})}));
   return beta?rows:{items:rows};
  };
  const gh=async path=>{assert.equal(incidentGithubRead(path),true);return path.includes("/git/ref/")?lock:run;};
  return {worker,gh,readHealth:async()=>health};
 }
 const out=await inspectThirdAttemptReadOnly(fixture());
 assert.equal(out.optimizedMatchesLegacy,true);assert.equal(out.optimizedCount,14);assert.equal(out.legacyCount,14);assert.equal(out.legacyPages,2);assert.equal(out.activeInDefault,false);assert.equal(out.uniqueCorrelatedVersion,true);assert.equal(out.correlatedVersionReferencedByDeployment,false);assert.equal(out.liveWrites,0);
 await assert.rejects(inspectThirdAttemptReadOnly(fixture("overlap")),/PAGE_OVERLAP/);
 await assert.rejects(inspectThirdAttemptReadOnly(fixture("clamped")),/PAGE_SIZE_MISMATCH/);
 await assert.rejects(inspectThirdAttemptReadOnly(fixture("drift")),/PAGE_DRIFT|LIVE_DRIFT/);
 for(const path of ["/workers/scripts/poppoo-member-portal/versions?page=1&per_page=10","/workers/workers/poppoo-member-portal/versions?page=50&per_page=10","/workers/scripts/poppoo-member-portal/deployments?page=2&per_page=10"])assert.equal(incidentWorkerRead(path),true);
 for(const path of ["/workers/scripts/poppoo-member-portal/versions?page=51&per_page=10","/workers/scripts/poppoo-member-portal/versions?page=0&per_page=10","/workers/scripts/poppoo-member-portal/versions?page=01&per_page=10","/workers/scripts/poppoo-member-portal/versions?page=1&per_page=10&extra=1"])assert.equal(incidentWorkerRead(path),false);
});

test("DR08 146-version complete release rehearsal keeps all old versions through three transitions",async()=>{
 const f=fullThirdFixture("",146);
 assert.equal((await f.execute()).status,"applied");
 assert.deepEqual(f.calls,["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"]);
});
test("DR08 complete version list rejects duplicates, incomplete pages and changed head",async()=>{
 const ids=Array.from({length:146},(_,i)=>String(i+1000).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
 const fixture=(fault="")=>{let headReads=0;return async path=>{
  assert.equal(releaseInventoryRead(path),true);
  const p=Number(/page=(\d+)/.exec(path)[1]);
  let list=ids.slice((p-1)*100,p*100);
  if(fault==="duplicate"&&p===2)list=[ids[0],...list.slice(1)];
  if(fault==="head"&&p===1&&++headReads>1)list=list.slice(1);
  if(fault==="full")list=Array.from({length:100},(_,i)=>String(p*100+i).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
  return {items:list.map(id=>({id}))};
 };};
 assert.deepEqual(await readReleaseInventory(fixture()),ids);
 for(const [fault,code] of [["duplicate",/OVERLAP/],["head",/DRIFT/],["full",/INCOMPLETE/]])await assert.rejects(readReleaseInventory(fixture(fault)),code);
 assert.equal(releaseInventoryRead("/workers/workers/poppoo-member-portal/versions?page=1&per_page=100"),false);
 assert.equal(releaseInventoryRead("/workers/scripts/poppoo-member-portal/versions?page=6&per_page=100"),false);
 assert.equal(releaseInventoryRead("/workers/scripts/poppoo-member-portal/deployments?page=1&per_page=10"),false);
});

test("DR09 measure offline Cloudflare request volume at 146 and 149 versions",async()=>{
 for(const n of [146,149]){
  const f=fullThirdFixture("",n);
  assert.equal((await f.execute()).status,"applied");
  const m=f.metrics;
  assert.equal(m.workerPost,6);
  assert.ok(m.inventoryPages>0&&m.workerGet>=m.inventoryPages&&m.d1Post>0);
  assert.ok(m.workerGet+m.workerPost+m.d1Get+m.d1Post<=900,"DR09 fixture API budget exceeded");
  console.log("DB_DR09_OFFLINE_REQUEST_COUNTS "+JSON.stringify({initialVersions:n,...m,cloudflareApiInFixture:m.workerGet+m.workerPost+m.d1Get+m.d1Post,excludesRunnerPreflight:true,barrierIsMock:true,liveWrites:0}));
 }
});

test("DR10A fourth attempt requires third consumed lock and authenticated third snapshot",async()=>{
 const {ctx}=thirdFixture(),p=thirdMailFailedAttempt;
 const failedThirdLock={ref:p.ref,object:{type:"commit",sha:p.candidate}};
 const failedThirdRun={id:Number(p.runId),run_number:19,workflow_id:448232137,head_sha:p.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
 const failedThirdSettings={...ctx.proof.firstSettings,base:p.base,candidate:p.candidate,runId:p.runId};
 const fourthLock={ref:fourthMailAttemptRef(ctx.plan),object:{type:"commit",sha:ctx.plan.candidate}};
 const proof={...ctx.proof,failedThirdLock,failedThirdRun,failedThirdSettings,fourthLock};
 assert.equal(fourthLock.ref,"refs/tags/poppoo-db-release-attempt/0104-hf22-r4");
 assert.equal(assertFourthHistoricalAuthorization({...ctx,proof}),fourthLock.ref);
 assert.equal(assertFourthMailAuthorization({...ctx,proof}),fourthLock.ref);
 for(const k of ["failedThirdLock","failedThirdRun","failedThirdSettings","fourthLock","currentSettings"])assert.throws(()=>assertFourthMailAuthorization({...ctx,proof:{...proof,[k]:null}}));
 for(const k of ["runId","database","base","candidate","workerVersion","bindingDigest","cronDigest"])assert.throws(()=>assertFourthHistoricalAuthorization({...ctx,proof:{...proof,failedThirdSettings:{...failedThirdSettings,[k]:"wrong"}}}),/THIRD_RECOVERY_DRIFT/);
 assert.throws(()=>assertFourthHistoricalAuthorization({...ctx,runId:p.runId,proof}),/NEW_RUN/);
 assert.throws(()=>fourthMailAttemptRef({...ctx.plan,candidate:p.candidate}),/NEW_SCOPE/);
 const key="7".repeat(64),repositoryId=1234,records=[proof.firstSettings,proof.secondSettings,failedThirdSettings,proof.currentSettings].map(x=>({...x,checkedAt:"2026-12-12T13:00:00.000Z"}));
 const refs=new Map();
 for(const [attempt,lock,run] of [[mailGeneralFailedAttempt,proof.firstLock,proof.firstRun],[secondMailFailedAttempt,proof.secondLock,proof.secondRun],[p,failedThirdLock,failedThirdRun]]){refs.set("/git/ref/"+attempt.ref.slice(5),lock);refs.set("/actions/runs/"+attempt.runId,run);}
 refs.set("/git/ref/"+fourthLock.ref.slice(5),fourthLock);
 const gh=async(path,o)=>{assert.equal(o.method,"GET");assert.ok(refs.has(path));return refs.get(path);};
 const recovery=async(path,o)=>{
  assert.equal(o.method,"GET");
  if(path===root)return {id:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};
  const x=records.find(x=>path===root+"/contents/settings/"+x.candidate+"/"+x.runId+".json?ref=main");assert.ok(x);
  return {type:"file",path:"settings/"+x.candidate+"/"+x.runId+".json",encoding:"base64",sha:"a".repeat(40),content:Buffer.from(JSON.stringify(encryptSettings(x,x.runId,key))).toString("base64")};
 };
 const args={plan:ctx.plan,runId:ctx.runId,key,repositoryId,gh,recovery,fourth:true};
 const historical=await readThirdMailAuthorization({...args,historicalOnly:true});
 assert.equal(assertFourthHistoricalAuthorization({...ctx,proof:historical}),fourthLock.ref);
 assert.equal(historical.fourthLock,undefined);
 assert.equal(assertFourthMailAuthorization({...ctx,proof:await readThirdMailAuthorization(args)}),fourthLock.ref);
 await assert.rejects(readThirdMailAuthorization({...args,recovery:async(path,o)=>path.includes(p.runId)?{type:"file"}:recovery(path,o)}),/RECOVERY_FILE/);
});

test("DR10B fourth full detached route uses r4 and authenticates all three historical records before lock",async()=>{
 const f=fullThirdFixture("",146,true);
 assert.equal((await f.execute()).status,"applied");
 assert.deepEqual(f.calls,["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"]);
 const missing=fullThirdFixture("missing-third-history",146,true);
 await assert.rejects(missing.execute());
 assert.deepEqual(missing.calls,[]);
});

test("DR10D paced fourth route with actual control SQL and 146/149 versions",async()=>{
 const order=["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"];
 for(const n of [146,149]){
  const f=fullThirdFixture("",n,true,true);
  try{
   assert.equal((await f.execute()).status,"applied");assert.deepEqual(f.calls,order);
   const m=f.metrics,g=f.guard.metrics(),h=await f.readHealth();
   assert.equal(g.requests,m.workerGet+m.workerPost+m.d1Get+m.d1Post+m.barrier);
   assert.equal(g.requests,f.starts.length);assert.equal(g.stopped,false);
   assert.ok(f.starts.every((x,i)=>i===0||x-f.starts[i-1]>=350));
   assert.ok(g.requests<=1000);
   assert.equal(h.productionEnabled,true);assert.equal(h.dbReleaseTrackingClosed,false);
   console.log("DB_DR10D_PACED_FIXTURE "+JSON.stringify({initialVersions:n,...m,cloudflareRequests:g.requests,virtualPacingMs:f.starts.at(-1)-f.starts[0],controlSql:"sqlite",excludesRunnerPreflight:true,liveWrites:0}));
  }finally{f.dispose();}
 }
});
test("DR10D paced fourth route halts at 429 before or during maintenance without replay",async()=>{
 const order=["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"];
 for(const fault of ["rate-create1","rate-close","rate-create2","rate-create3"]){
  const f=fullThirdFixture(fault,146,true,true);
  try{
   await assert.rejects(f.execute());
   assert.deepEqual(f.calls,order.slice(0,order.indexOf(fault.slice(5))+1));
   assert.equal(f.guard.metrics().stopped,true);
   assert.ok(!f.logs.includes("DB_INTEGRATED_RELEASE_SUCCESS"));
   assert.equal((await f.readHealth()).maintenanceEnabled,fault!=="rate-create1");
   const count=f.guard.metrics().requests;
   await assert.rejects(f.guard.requestJson("https://api.cloudflare.com/client/v4","worker","/accounts/a"),/STOPPED/);
   assert.equal(f.guard.metrics().requests,count);
  }finally{f.dispose();}
 }
});

test("DR11 run 25 regression: exact retained-eight shape stops before bookmark or DDL",async()=>{
 const f=fullThirdFixture("retained-eight",146,true,true);
 try{
  const before=f.retainedRows();assert.equal(before.length,8);
  assert.deepEqual({...f.controlState()},{epoch:2,owner:null,active:8});
  await assert.rejects(f.execute(),/DB_CONTROL_DRAIN_TIMEOUT/);
  assert.deepEqual(f.calls,["lock","settings","create1","deploy1","close"]);
  assert.equal(f.controlState().epoch,3);
  assert.notEqual(f.controlState().owner,null);
  assert.equal(f.controlState().active,8);
  assert.deepEqual(f.retainedRows(),before);
  assert.equal((await f.readHealth()).maintenanceEnabled,true);
  assert.ok(f.logs.includes("DB_RELEASE_STOP_MAINTENANCE_REVIEW_REQUIRED"));
 }finally{f.dispose();}
});

test("DR12 integrated retained control completes frozen migration while preserving eight rows",async()=>{
 const f=fullThirdFixture("",146,true,true,true);
 try{
  const before=f.retainedRows();assert.equal(before.length,8);
  assert.equal((await f.execute()).status,"applied");
  assert.deepEqual(f.calls,["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"]);
  assert.deepEqual(f.retainedRows(),before);
  assert.deepEqual({...f.controlState()},{epoch:3,owner:null,active:8});
  assert.ok(f.logs.includes("DB_EXACT_EIGHT_RETAINED"));
  assert.equal((await f.readHealth()).dbReleaseTrackingClosed,false);
 }finally{f.dispose();}
});
test("DR12 retained drift stops before lock, maintenance or any business write",async()=>{
 const f=fullThirdFixture("retained-drift",146,true,true,true);
 try{
  await assert.rejects(f.execute(),/DB_RETAINED_/);
  assert.deepEqual(f.calls,[]);
  assert.equal((await f.readHealth()).maintenanceEnabled,false);
  assert.equal(f.controlState().owner,null);
 }finally{f.dispose();}
});

test("DR14-G4 fifth adapter rehearsal authenticates all four attempts and retains eight",async()=>{
 const f=fullThirdFixture("",146,false,true,true,true);
 try{
  const before=f.retainedRows();assert.equal(before.length,8);
  assert.equal((await f.execute()).status,"applied");
  assert.deepEqual(f.calls,["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"]);
  assert.deepEqual(f.retainedRows(),before);
  assert.deepEqual({...f.controlState()},{epoch:3,owner:null,active:8});
  assert.equal((await f.readHealth()).dbReleaseTrackingClosed,false);
 }finally{f.dispose();}
});
test("DR14-G4 fifth adapter fails before writes on missing fourth history or retained drift",async()=>{
 for(const fault of ["missing-fourth-history","retained-drift"]){
  const f=fullThirdFixture(fault,146,false,true,true,true);
  try{const before=f.retainedRows();await assert.rejects(f.execute());assert.deepEqual(f.calls,[]);assert.deepEqual(f.retainedRows(),before);assert.equal(f.controlState().owner,null);}finally{f.dispose();}
 }
});

test("DR14-G5 fifth full rehearsal preserves eight across every injected mutation failure",async()=>{
 const order=["lock","settings","create1","deploy1","close","bookmark","checkpoint","ddl","create2","deploy2","publish","create3","deploy3","open"];
 for(const fault of ["settings","create1","readback1","deploy1","rate-close","checkpoint","ddl","create2","readback2","pending-drift2","deploy2","pages","create3","readback3","pending-drift3","deploy3","rate-create1","rate-create2","rate-create3"]){
  const f=fullThirdFixture(fault,146,false,true,true,true);
  try{
   const before=f.retainedRows();assert.equal(before.length,8);
   await assert.rejects(f.execute(),undefined,fault);
   const last=fault==="pages"?"publish":fault==="rate-close"?"close":fault.replace(/^(readback|pending-drift|rate-create)([123])$/,"create$2");
   assert.deepEqual(f.calls,order.slice(0,order.indexOf(last)+1),fault);
   assert.deepEqual(f.retainedRows(),before,fault);
   assert.ok(!f.logs.includes("DB_INTEGRATED_RELEASE_SUCCESS"),fault);
   assert.ok(!f.calls.includes("open"),fault);
  }finally{f.dispose();}
 }
});
test("DR14-G5 previously consumed fifth lock stops before any mutation",async()=>{
 const f=fullThirdFixture("fifth-lock-used",146,false,true,true,true);
 try{const before=f.retainedRows();await assert.rejects(f.execute(),/DB_FIFTH_LOCK_ALREADY_CONSUMED/);assert.deepEqual(f.calls,[]);assert.deepEqual(f.retainedRows(),before);assert.equal(f.controlState().owner,null);}finally{f.dispose();}
});
