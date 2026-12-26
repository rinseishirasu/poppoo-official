import test from "node:test";
import assert from "node:assert/strict";
import {revision,verifyCandidate,validateInvocation,assertRequestPolicy,executeRelease,verifyPinnedHotfix5,verifyCodeOnlySchema,gatePresent,gateHealthMatches,trackingHealthMatches} from "../../scripts/release-automation.mjs";
const idx=n=>'return {hotfixRevision:"renewal-hotfix'+n+'"}';
const change=(filename,status="modified")=>({filename,status});
test("code-only candidate and branch are derived from revision",()=>{
 assert.deepEqual(verifyCandidate([change("portal-worker/index.js"),change("portal-worker/media-compression.mjs")],idx(5),idx(7)),{previous:"renewal-hotfix5",target:"renewal-hotfix7",branch:"development/renewal-hotfix7"});
 for(const p of ["portal-worker/migrations/0097_x.sql","portal-worker/install-v1.sql","data/talents.json",".github/workflows/integrated-check.yml","scripts/release-automation.mjs","assets/js/site.js","portal-worker/../index.js"])assert.throws(()=>verifyCandidate([change("portal-worker/index.js"),change(p)],idx(5),idx(7)),/SCOPE/);
 assert.throws(()=>verifyCandidate([change("portal-worker/index.js","removed")],idx(5),idx(7)),/SCOPE/);
 assert.throws(()=>verifyCandidate([change("portal-worker/index.js")],idx(5),idx(5)),/ADVANCING/);
 assert.throws(()=>revision(idx(5)+idx(7)),/INVALID/);
});
test("manual trusted main only; plan default; apply requires explicit enable and pause",()=>{
 const valid={sha:"a".repeat(40),base:"b".repeat(40),mode:"plan",paused:"false",enabled:"false",attempt:"1",ref:"refs/heads/main",actor:"rinseishirasu",trigger:"rinseishirasu",actions:"true",event:"workflow_dispatch",repository:"rinseishirasu/poppoo-official"};
 assert.doesNotThrow(()=>validateInvocation(valid));
 assert.doesNotThrow(()=>validateInvocation({...valid,mode:"apply",paused:"true",enabled:"true"}));
 for(const o of [{ref:"refs/heads/development/test"},{actor:"other",trigger:"other"},{trigger:"other"},{attempt:"2"},{actions:"false"},{event:"push"},{repository:"another/project"},{sha:"main"},{sha:valid.base},{mode:"apply"},{mode:"apply",enabled:"true"},{mode:"apply",paused:"true"}])assert.throws(()=>validateInvocation({...valid,...o}));
});

test("plan can never write and apply permits only exact code upload and release refs",()=>{
 const sha="a".repeat(40),target="renewal-hotfix7",worker="/workers/scripts/poppoo-member-portal",db="/d1/database/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/query";
 const req=(o)=>assertRequestPolicy({mode:"plan",service:"cf",sha,target,...o});
 const post={service:"gh",method:"POST",path:"/git/refs",body:{sha,ref:"refs/tags/poppoo-release-attempt/"+target}};
 const patch={service:"gh",method:"PATCH",path:"/git/refs/heads/main",body:{sha,force:false}};
 assert.doesNotThrow(()=>req({path:worker+"/settings"}));
 assert.doesNotThrow(()=>req({path:db,method:"POST",body:{sql:"PRAGMA foreign_key_check"}}));
 assert.doesNotThrow(()=>req({path:db,method:"POST",body:{sql:"SELECT COUNT(*) AS n FROM publication_jobs WHERE state='processing'"}}));
 for(const o of [{path:worker,method:"PUT",body:new FormData()},post,patch,{path:db,method:"POST",body:{sql:"DELETE FROM members"}},{path:db,method:"POST",body:{sql:"PRAGMA foreign_key_check",params:[]}},{path:worker+"/settings",method:"PATCH",body:{}}])assert.throws(()=>req(o),/FORBIDDEN/);
 for(const o of [post,patch,{path:worker,method:"PUT",body:new FormData()}])assert.doesNotThrow(()=>req({...o,mode:"apply"}));
 for(const o of [{...patch,body:{sha,force:true}},{...patch,body:{sha:"b".repeat(40),force:false}},{...post,body:{sha,ref:"refs/tags/other"}},{path:worker+"/settings",method:"PATCH",body:{}},{path:db,method:"POST",body:{sql:"UPDATE members SET x=1"}},{path:"/storage/kv/namespaces/abc/values/x",method:"PUT",body:"x"}])assert.throws(()=>req({...o,mode:"apply"}),/FORBIDDEN/);
});

function fixture(fault=""){
 const base="b".repeat(40),sha="a".repeat(40),version="old-version",oldCron="cron",writes=[],logs=[],calls=[];
 let head=base,worker=version,locked=false,checks=0,idle=0,cronCalls=0;
 const f={mode:"apply",sha,base,release:{target:"renewal-hotfix7"},version,oldCron,
  main:async()=>fault==="main-before"||fault==="main-after-worker"&&worker!==version?"other":head,
  candidateHead:async()=>fault==="candidate-after-lock"&&locked||fault==="candidate-after-worker"&&worker!==version?"other":sha,
  latest:async()=>worker,
  checkSettings:async()=>{calls.push("settings");if(fault==="settings-after-worker"&&worker!==version||fault==="settings-final"&&head===sha)throw Error("settings");checks++},
  ensureIdle:async()=>{calls.push("idle");if(fault==="busy-before"||fault==="busy-after-lock"&&locked||fault==="busy-after-worker"&&worker!==version)throw Error("busy");idle++},
  integrity:async()=>{calls.push("integrity");if(fault==="integrity-final")throw Error("integrity")},
  cron:async()=>{cronCalls++;return fault==="cron-before"||fault==="cron-after-worker"&&worker!==version?"changed":oldCron},
  verifyHealth:async retry=>{calls.push(retry?"health-worker":"health-final");if(fault==="health-worker"&&retry||fault==="health-final"&&!retry)throw Error("health")},
  createJournal:()=>{if(fault==="journal")throw Error("journal");return (step)=>logs.push(step)},
  gh:async(path,o)=>{writes.push(o.method+" "+path);if(path==="/git/refs"){if(fault==="duplicate")throw Error("duplicate");locked=true;return {ref:fault==="lock-unconfirmed"?"wrong":o.body.ref,object:{sha}}}
   if(path==="/git/refs/heads/main"){assert.equal(o.body.force,false);if(fault==="main-write")throw Error("main-write");head=sha;return {object:{sha:fault==="main-unconfirmed"?"wrong":sha}}}throw Error("unexpected path")},
  cf:async(path,o)=>{writes.push(o.method+" "+path);if(fault==="upload")throw Error("upload");if(fault!=="version-unchanged")worker="new-version"},
  wp:"/workers/scripts/poppoo-member-portal",form:new FormData(),
  waitPages:async()=>{calls.push("pages");if(fault==="pages")throw Error("pages");return {head:sha,runId:123}}
 };
 return {f,writes,logs,calls};
}
const tag="POST /git/refs",upload="PUT /workers/scripts/poppoo-member-portal",mainWrite="PATCH /git/refs/heads/main";
test("plan never creates a journal or writes; successful apply orders all operations",async()=>{
 let x=fixture("journal");assert.deepEqual(await executeRelease({...x.f,mode:"plan"}),{status:"planned"});assert.deepEqual(x.writes,[]);assert.deepEqual(x.logs,[]);
 x=fixture();assert.equal((await executeRelease(x.f)).status,"applied");assert.deepEqual(x.writes,[tag,upload,mainWrite]);
 assert.deepEqual(x.logs,["RELEASE_LOCK_START","RELEASE_LOCK_ACQUIRED","RELEASE_WORKER_UPLOAD_START","RELEASE_WORKER_HEALTH_OK","RELEASE_MAIN_FAST_FORWARD_START","RELEASE_PAGES_DEPLOYED","RELEASE_SUCCESS"]);
 assert.ok(x.calls.indexOf("health-worker")<x.calls.indexOf("pages"));assert.ok(x.calls.indexOf("pages")<x.calls.indexOf("health-final"));
});
for(const [fault,expected] of [
 ["main-before",[]],["busy-before",[]],["cron-before",[]],["journal",[]],
 ["duplicate",[tag]],["lock-unconfirmed",[tag]],["candidate-after-lock",[tag]],["busy-after-lock",[tag]],
 ["upload",[tag,upload]],["version-unchanged",[tag,upload]],["settings-after-worker",[tag,upload]],["cron-after-worker",[tag,upload]],["health-worker",[tag,upload]],["main-after-worker",[tag,upload]],["candidate-after-worker",[tag,upload]],["busy-after-worker",[tag,upload]],
 ["main-write",[tag,upload,mainWrite]],["main-unconfirmed",[tag,upload,mainWrite]],["pages",[tag,upload,mainWrite]],["settings-final",[tag,upload,mainWrite]],["integrity-final",[tag,upload,mainWrite]],["health-final",[tag,upload,mainWrite]]
])test("stops safely: "+fault,async()=>{const x=fixture(fault);await assert.rejects(executeRelease(x.f));assert.deepEqual(x.writes,expected);assert.ok(!x.logs.includes("RELEASE_SUCCESS"));});

test("verify requires empty candidate and never mutates even with apply enabled",async()=>{
 const valid={sha:"",base:"b".repeat(40),mode:"verify",paused:"false",enabled:"true",attempt:"1",ref:"refs/heads/main",actor:"rinseishirasu",trigger:"rinseishirasu",actions:"true",event:"workflow_dispatch",repository:"rinseishirasu/poppoo-official"};
 assert.doesNotThrow(()=>validateInvocation(valid));
 assert.throws(()=>validateInvocation({...valid,sha:"a".repeat(40)}),/USAGE/);
 const x=fixture("journal");assert.deepEqual(await executeRelease({...x.f,mode:"verify"}),{status:"verified"});assert.deepEqual(x.writes,[]);assert.deepEqual(x.logs,[]);
 assert.throws(()=>assertRequestPolicy({mode:"verify",service:"cf",path:"/workers/scripts/poppoo-member-portal",method:"PUT",body:new FormData()}),/FORBIDDEN/);
 assert.throws(()=>assertRequestPolicy({mode:"verify",service:"gh",path:"/git/refs/heads/main",method:"PATCH",body:{sha:valid.base,force:false}}),/FORBIDDEN/);
});

test("HF5 bootstrap is restricted to exact approved file set and pinned bytes",()=>{
 const paths=["portal-worker/RENEWAL-RELEASE-RUNBOOK.md","portal-worker/index.js","portal-worker/media-compression.mjs","portal-worker/tests/hotfix5_runner.mjs","portal-worker/tests/media_compression.mjs","scripts/Release-Hotfix5.ps1","scripts/check-media-compression-browser.mjs","scripts/release-hotfix5.mjs"], files=paths.map(p=>change(p));
 assert.equal(verifyCandidate(files,idx(2),idx(5)).branch,"development/renewal-hotfix5-automation");
 assert.throws(()=>verifyCandidate(files.slice(1),idx(2),idx(5)),/HF5_SCOPE/);
 assert.throws(()=>verifyCandidate([...files,change("assets/js/site.js")],idx(2),idx(5)),/HF5_SCOPE/);
 const base="b".repeat(40),sha="a".repeat(40),original="07e0d9cd988e5a26af3c6ab439db83bef4de868a",pin="4f511f72da6e34e55b491addf341aed37ffcac86";
 const read=(ref,p)=>p==="scripts/release-hotfix5.mjs"?'const BASE="'+(ref===pin?original:base)+'"; r.head_branch==="development/renewal-hotfix5'+(ref===pin?"":"-automation")+'"':p;
 assert.doesNotThrow(()=>verifyPinnedHotfix5(base,sha,read));
 assert.throws(()=>verifyPinnedHotfix5(base,sha,(ref,p)=>ref===sha&&p==="portal-worker/index.js"?"tampered":read(ref,p)),/PIN_MISMATCH/);
});

test("newer baseline is verified exactly and no DB writes are allowed",async()=>{
 const {DatabaseSync}=await import("node:sqlite"),{signature,schemaSql}=await import("../../scripts/release-renewal.mjs");
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE accounts(id INTEGER PRIMARY KEY); CREATE TABLE media_legacy_write_policy(singleton INTEGER PRIMARY KEY, stopped INTEGER); INSERT INTO media_legacy_write_policy VALUES(1,1);");
  const oldSchema=signature(db.prepare(schemaSql).all());
  db.exec("CREATE TABLE new_fixture(id INTEGER PRIMARY KEY); CREATE TABLE d1_migrations(name TEXT PRIMARY KEY);");
  const migrations=Array.from({length:97},(_,i)=>({version:i+1,name:String(i+1).padStart(4,"0")+"_fixture.sql"}));
  for(const m of migrations.filter(m=>m.version>70))db.prepare("INSERT INTO d1_migrations VALUES(?)").run(m.name);
  const baseline={version:97,migrations,schema:signature(db.prepare(schemaSql).all())};
  const seen=[],rows=async sql=>{assertRequestPolicy({mode:"apply",service:"cf",path:"/d1/database/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/query",method:"POST",body:{sql}});seen.push(sql);return db.prepare(sql).all();};
  assert.equal(await verifyCodeOnlySchema({baseline,rows}),"verified");
  await assert.rejects(verifyCodeOnlySchema({baseline:{...baseline,version:96,migrations:migrations.slice(0,96),schema:oldSchema},rows}),/NOT_READY/);
  db.prepare("DELETE FROM d1_migrations WHERE name=?").run(migrations.at(-1).name);
  await assert.rejects(verifyCodeOnlySchema({baseline,rows}),/LEDGER/);
  db.exec("DROP TABLE d1_migrations");
  assert.equal(await verifyCodeOnlySchema({baseline,rows}),"absent");
  await assert.rejects(verifyCodeOnlySchema({baseline,rows,expectedLedger:"verified"}),/LEDGER_CHANGED/);
  db.exec("CREATE TABLE unexpected(id INTEGER)");
  await assert.rejects(verifyCodeOnlySchema({baseline,rows}),/NOT_READY/);
  assert.ok(seen.every(s=>/^(SELECT|PRAGMA) /.test(s)));
 }finally{db.close();}
});
test("code-only candidate cannot remove an already deployed strict gate",()=>{
 const markers=' dbReleaseGateVersion:1; if(dbGate&&!dbReleaseHealthRequest(request)); if(dbReleaseGateActive(env))return;';
 assert.ok(gatePresent(markers));assert.ok(gateHealthMatches({dbReleaseGateVersion:1,dbReleaseGateActive:false},true));
 assert.equal(gateHealthMatches({dbReleaseGateVersion:1,dbReleaseGateActive:true},true),false);
 assert.equal(gateHealthMatches({},true),false);assert.equal(gateHealthMatches({},false),true);
 assert.throws(()=>verifyCandidate([change("portal-worker/index.js")],idx(7)+markers,idx(8)),/GATE_REMOVED/);
 assert.doesNotThrow(()=>verifyCandidate([change("portal-worker/index.js")],idx(7)+markers,idx(8)+markers));
});

test("configured control DB requires healthy open tracking during code release",()=>{
 const db={name:"DB",type:"d1",id:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"},control={name:"RELEASE_CONTROL_DB",type:"d1",id:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"},h={dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:false};
 assert.equal(trackingHealthMatches(h,[db,control],true),true);
 assert.equal(trackingHealthMatches({},[db],false),true);
 for(const x of [{...h,dbReleaseTrackingReady:false},{...h,dbReleaseTrackingClosed:true},{}])assert.equal(trackingHealthMatches(x,[db,control],true),false);
 for(const b of [[db,{...control,id:db.id}],[db,{...control,type:"plain_text"}],[db,control,control]])assert.equal(trackingHealthMatches(h,b,true),false);
 assert.equal(trackingHealthMatches(h,[db,control],false),false);
});

import {versionReader,confirmUpload} from "../../scripts/release-automation.mjs";
const vid=n=>n+"-1234-4321-9876-123456789abc";
const normal=vid("f7fae51b"),maintenance=vid("3feb645a"),fresh=vid("c1234567");
function historyFixture(){
 const release={previous:"renewal-hotfix11",target:"renewal-hotfix13"};
 const deploy=(version_id,n)=>({id:vid(String(n).repeat(8)),created_on:"2026-12-12T00:0"+n+":00.000Z",versions:[{version_id,percentage:100}]});
 const items=[{id:maintenance},{id:normal}];
 const deployments=[deploy(normal,3),deploy(maintenance,2),deploy(normal,1)];
 let reads=0;
 const latest=versionReader({release,read:async()=>{reads++;return [{items},{deployments}];}});
 return {latest,deployments,items,release,deploy,reads:()=>reads};
}
test("reviewed rollback: stable preflight, propagation, verified new version and later drift",async()=>{
 const x=historyFixture();
 assert.equal(await x.latest(),normal);assert.equal(await x.latest(),normal);
 let waits=0;
 assert.equal(await confirmUpload(x.latest,normal,async()=>{
  if(++waits===1)x.items.unshift({id:fresh});
  else x.deployments.unshift(x.deploy(fresh,4));
 }),fresh);
 assert.equal(waits,2);assert.equal(await x.latest(),fresh);
 x.deployments[0].id=vid("11111111");
 await assert.rejects(x.latest(),/DRIFT/);
});
test("reject split, unfamiliar rollback, wrong scope, missing history or ambiguous order",async()=>{
 for(const change of [
  x=>x.deployments[0].versions.push({version_id:fresh,percentage:0}),
  x=>x.deployments[0].versions[0].percentage=50,
  x=>x.items[0].id=fresh,x=>x.items.pop(),x=>x.deployments.pop(),
  x=>x.deployments[2].versions[0].version_id=fresh,
  x=>x.deployments[0].created_on=x.deployments[1].created_on,
  x=>x.deployments[0].id=x.deployments[1].id,
  x=>x.release.previous="renewal-hotfix10",x=>x.release.target="renewal-hotfix14"
 ]){
  const x=historyFixture();change(x);await assert.rejects(x.latest(),/WORKER_/);
 }
});
test("rollback cannot accept an earlier maintenance version or an unrelated pre-upload change",async()=>{
 const x=historyFixture();await x.latest();x.deployments.unshift(x.deploy(maintenance,4));
 await assert.rejects(x.latest(),/DRIFT/);
 await assert.rejects(confirmUpload(x.latest,normal),/NOT_NEW/);
});
test("bounded read checks never retry failures or touch a split deployment",async()=>{
 const x=historyFixture();await x.latest();
 await assert.rejects(confirmUpload(x.latest,normal,async()=>{}),/PROPAGATING/);
 assert.equal(x.reads(),14);
 x.deployments[0].versions[0].percentage=99;
 await assert.rejects(confirmUpload(x.latest,normal),/UNCERTAIN/);assert.equal(x.reads(),15);
 let n=0;await assert.rejects(confirmUpload(async()=>{n++;throw Error("network");},normal),/network/);assert.equal(n,1);
});
test("standard deployment requires a stable baseline and a new version",async()=>{
 const x=historyFixture();x.deployments.shift();x.release.target="renewal-hotfix19";
 assert.equal(await x.latest(),maintenance);
 x.items.unshift({id:fresh});x.deployments.unshift(x.deploy(fresh,3));
 assert.equal(await confirmUpload(x.latest,maintenance),fresh);
 assert.equal(await x.latest(),fresh);
});

import {resolveReleaseBindings} from "../../scripts/release-automation.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
import {bindingList} from "../../scripts/release-renewal.mjs";
const liveControls={...strictControls,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true"};
const bindingsOf=c=>[...Object.entries(c).map(([name,text])=>({name,type:"plain_text",text})),
 {name:"DB",type:"d1",id:normal},{name:"MEDIA_KV",type:"kv_namespace",namespace_id:"1".repeat(32)},
 {name:"SECRET",type:"secret_text"},{name:"OTHER",type:"plain_text",text:"unchanged"}];
const resolveFixture=(stored,active,id=normal)=>resolveReleaseBindings({stored,rollback:normal,readVersion:async requested=>{
 assert.equal(requested,normal);return {id,resources:{bindings:active}};
}});
test("restore only verified live controls in the upload and inherit all other bindings",async()=>{
 const stored=bindingsOf(strictControls),active=bindingsOf(liveControls);
 const {bindings,overrides}=await resolveFixture(stored,active);
 assert.deepEqual(bindings,active);assert.deepEqual(overrides,liveControls);
 assert.deepEqual(stored,bindingsOf(strictControls));
 const upload=bindingList(bindings,overrides);
 assert.equal(upload.filter(x=>x.type==="plain_text").length,6);
 assert.ok(upload.filter(x=>!Object.hasOwn(liveControls,x.name)).every(x=>x.type==="inherit"));
 assert.deepEqual((await resolveFixture(active,active)).overrides,{});
 assert.deepEqual(await resolveReleaseBindings({stored}),{bindings:stored,overrides:{}});
});
test("wrong version, unexpected bindings and control drift stop before upload",async()=>{
 const stored=bindingsOf(strictControls),active=bindingsOf(liveControls);
 await assert.rejects(resolveFixture(stored,active,fresh),/BINDINGS_UNAVAILABLE/);
 await assert.rejects(resolveFixture(stored,stored),/DEPLOYED_CONTROLS/);
 await assert.rejects(resolveFixture(bindingsOf({...strictControls,PORTAL_DISCORD_ENABLED:"true"}),active),/STORED_CONTROLS/);
 for(const [name,patch] of [["OTHER",{text:"changed"}],["DB",{id:fresh}],["MEDIA_KV",{namespace_id:"0".repeat(32)}],["SECRET",{name:"DIFFERENT"}]]){
  await assert.rejects(resolveFixture(stored,active.map(b=>b.name===name?{...b,...patch}:b)),/BINDINGS_CHANGED/);
 }
 await assert.rejects(resolveFixture(stored,[...active,active[0]]),/DUPLICATE/);
});
test("rollback version read is scoped to RR13 and the reviewed worker",()=>{
 const p={mode:"plan",target:"renewal-hotfix13",service:"cf",path:"/workers/scripts/poppoo-member-portal/versions/"+normal};
 assert.doesNotThrow(()=>assertRequestPolicy(p));
 for(const patch of [{target:"renewal-hotfix14"},{path:p.path.replace(normal,fresh)},{method:"PUT"},{path:p.path+"/settings"},{body:{}}]){
  assert.throws(()=>assertRequestPolicy({...p,...patch}),/FORBIDDEN/);
 }
});
test("compare stored settings before upload, deployed settings after it",async()=>{
 const {f}=fixture(),checks=[];
 await executeRelease({...f,checkSettings:async after=>{checks.push(!!after);}});
 assert.deepEqual(checks,[false,false,true,true,true]);
});


import {verifyRebornCandidate,verifyRebornCI,REBORN_PATHS,REBORN_BRANCH} from "../../scripts/release-automation.mjs";
test("Reborn exact scope is isolated from HOTFIX and rejects public data and migration changes",()=>{
 const files=REBORN_PATHS.map(p=>change(p));
 assert.equal(verifyRebornCandidate(files,idx(23),idx(24)).branch,REBORN_BRANCH);
 assert.throws(()=>verifyCandidate(files,idx(23),idx(24)),/SCOPE/);
 for(const p of ["data/schedule.json","portal-worker/migrations/0112_x.sql","scripts/release-automation.mjs",".github/workflows/production-code-release.yml"])
 assert.throws(()=>verifyRebornCandidate([...files.slice(0,-1),change(p)],idx(23),idx(24)),/SCOPE/);
 assert.throws(()=>verifyRebornCandidate(files.slice(1),idx(23),idx(24)),/SCOPE/);
 assert.throws(()=>verifyRebornCandidate(files,idx(23),idx(25)),/REVISION/);
});
test("Reborn CI requires exact SHA, branch, push, completed success and shell job",()=>{
 const sha="a".repeat(40),run={head_sha:sha,head_branch:REBORN_BRANCH,event:"push",status:"completed",conclusion:"success"},jobs=[{name:"shell",conclusion:"success"}];
 assert.doesNotThrow(()=>verifyRebornCI([run],jobs,sha));
 for(const patch of [{head_sha:"b".repeat(40)},{head_branch:"main"},{event:"workflow_dispatch"},{status:"in_progress"},{conclusion:"cancelled"}])assert.throws(()=>verifyRebornCI([{...run,...patch}],jobs,sha),/NOT_GREEN/);
 assert.throws(()=>verifyRebornCI([run],[],sha),/JOBS/);
});


import {verifyRebornProtectedTrees,verifyRebornRunPair} from "../../scripts/release-automation.mjs";
test("Reborn protected tree equality rejects additions removals and blob or mode drift",()=>{
 const before=["data/schedule.json","data/talents.json","portal-worker/install-v1.sql","portal-worker/wrangler.toml","portal-worker/migrations/0111_streaming_recurring_authority.sql"].map(path=>({path,type:"blob",mode:"100644",sha:"a".repeat(40)}));
 assert.doesNotThrow(()=>verifyRebornProtectedTrees(before,[...before].reverse()));
 for(const after of [before.slice(1),[...before,{...before[0],path:"data/new.json"}],before.map((e,i)=>i?e:{...e,sha:"b".repeat(40)}),[...before,before[0]],before.map((e,i)=>i?e:{...e,mode:"120000"})])assert.throws(()=>verifyRebornProtectedTrees(before,after),/REBORN_TREE_|REBORN_PROTECTED/);
});
test("Reborn dual CI rejects unrelated jobs attempts workflow paths and incomplete checks",()=>{
 const sha="a".repeat(40);
 const bundle=(id,path,names)=>({run:{id,path,head_sha:sha,head_branch:REBORN_BRANCH,event:"push",status:"completed",conclusion:"success",run_attempt:1},jobs:names.map(name=>({name,run_id:id,run_attempt:1,head_sha:sha,status:"completed",conclusion:"success"}))});
 const portal=bundle(1,".github/workflows/portal-reborn-check.yml",["shell"]),integrated=bundle(2,".github/workflows/integrated-check.yml",["test","public-browser","cache-build","mobile-media","chromium-media","public-browser-render","change-scope"]);
 assert.doesNotThrow(()=>verifyRebornRunPair({sha,portal,integrated}));
 for(const patch of [{run:{...integrated.run,path:portal.run.path}},{jobs:integrated.jobs.slice(1)},{jobs:integrated.jobs.map(j=>({...j,run_id:1}))},{jobs:integrated.jobs.map(j=>({...j,run_attempt:2}))},{jobs:integrated.jobs.map(j=>({...j,head_sha:"b".repeat(40)}))},{jobs:[...integrated.jobs,integrated.jobs[0]]}])assert.throws(()=>verifyRebornRunPair({sha,portal,integrated:{...integrated,...patch}}),/REBORN_CI_/);
});

import {selectRebornRun} from "../../scripts/release-automation.mjs";
test("Reborn newest exact run must succeed, no fallback to older green run",()=>{
 const sha="a".repeat(40),path=".github/workflows/portal-reborn-check.yml",run={id:1,run_number:1,run_attempt:1,head_sha:sha,head_branch:REBORN_BRANCH,path,event:"push",status:"completed",conclusion:"success"};
 assert.equal(selectRebornRun([run],sha,path).id,1);
 assert.throws(()=>selectRebornRun([run,{...run,id:2,run_number:2,status:"in_progress",conclusion:null}],sha,path),/NOT_GREEN/);
 assert.throws(()=>selectRebornRun([{...run,path:"other"}],sha,path),/NOT_GREEN/);
});

import {spawnSync,execFileSync} from "node:child_process";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
test("Reborn direct CLI initializes its exact scope before preflight; no credentials or network",()=>{
 const cwd=mkdtempSync(join(tmpdir(),"poppoo-reborn-cli-"));
 const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 const write=(p,v)=>{const f=join(cwd,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,v);};
 try{
  git("init","-q");git("config","user.name","fixture");git("config","user.email","fixture@example.invalid");git("config","commit.gpgsign","false");
  for(const p of ["data/schedule.json","portal-worker/install-v1.sql","portal-worker/wrangler.toml","portal-worker/migrations/0111_fixture.sql",".github/workflows/integrated-check.yml",".github/workflows/portal-reborn-check.yml"])write(p,"fixture");
  write("portal-worker/index.js",idx(23));git("add",".");git("commit","-qm","baseline");const base=git("rev-parse","HEAD");
  for(const p of REBORN_PATHS)write(p,p==="portal-worker/index.js"?idx(24):"candidate");
  git("add",".");git("commit","-qm","candidate");const sha=git("rev-parse","HEAD");git("checkout","--detach",base);
  const env={...process.env,RELEASE_PROFILE:"reborn",GITHUB_SHA:base,GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"rinseishirasu/poppoo-official",GITHUB_REF:"refs/heads/main",GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",RELEASE_ENABLED:"false",CLOUDFLARE_ACCOUNT_ID:"",CLOUDFLARE_API_TOKEN:"",RELEASE_GITHUB_TOKEN:""};
  const r=spawnSync(process.execPath,["--experimental-sqlite",fileURLToPath(new URL("../../scripts/release-automation.mjs",import.meta.url)),sha,"plan","false"],{cwd,env,encoding:"utf8",timeout:15000});
  assert.equal(r.status,1,r.stderr);assert.match(r.stderr,/RELEASE_STOP: LOCAL_CREDENTIALS_REQUIRED/);
 }finally{rmSync(cwd,{recursive:true,force:true});}
});
test("code-only settings comparison preserves the public read limit across control changes",async()=>{
 const rate={name:"POPPOO_PUBLIC_API_LIMITER",type:"ratelimit",namespace_id:"1001",simple:{limit:75,period:60}};
 const flag={name:"POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED",type:"plain_text",text:"true"};
 const stored=[...bindingsOf(strictControls),flag,rate],active=[...bindingsOf(liveControls),flag];
 const {bindings,overrides}=await resolveFixture(stored,[...active,structuredClone(rate)]);
 assert.deepEqual(bindingList(bindings,overrides).find(b=>b.name===rate.name),{name:rate.name,type:"inherit"});
 for(const change of [{namespace_id:"1002"},{simple:{limit:80,period:60}}]){
  await assert.rejects(resolveFixture(stored,[...active,{...rate,...change}]),/BINDINGS_CHANGED/);
 }
 await assert.rejects(resolveFixture(stored,[...active,{...rate,simple:{limit:75,period:10}}]),/PUBLIC_LIMIT_BINDING_INVALID/);
 await assert.rejects(resolveFixture(stored,active),/BINDINGS_CHANGED|PUBLIC_LIMIT_BINDING_REQUIRED/);
});
