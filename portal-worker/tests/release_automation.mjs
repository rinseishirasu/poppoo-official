import test from "node:test";
import assert from "node:assert/strict";
import {revision,verifyCandidate,validateInvocation,assertRequestPolicy,executeRelease,verifyPinnedHotfix5,verifyCodeOnlySchema,gatePresent,gateHealthMatches,trackingHealthMatches,confirmUploadedVersion} from "../../scripts/release-automation.mjs";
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
  wp:"/workers/scripts/poppoo-member-portal",form:new FormData(),versionSleep:async()=>{},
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

test("post-upload propagation permits only read checks, then confirms a different full version",async()=>{
 let reads=0,waits=0;const v=await confirmUploadedVersion({previous:"old",latest:async()=>{reads++;if(reads===1)throw Error("WORKER_VERSION_UNCERTAIN");return reads===2?"old":"new";},sleep:async()=>{waits++;}});
 assert.equal(v,"new");assert.equal(reads,3);assert.equal(waits,2);
});
test("bounded propagation checks stop on uncertainty, unchanged version or unrelated error",async()=>{
 for(const issue of ["WORKER_VERSION_UNCERTAIN","HOTFIX_VERSION_NOT_CHANGED","AUTH_FAILURE"]){
  let reads=0,waits=0;
  await assert.rejects(confirmUploadedVersion({previous:"old",latest:async()=>{reads++;if(issue==="HOTFIX_VERSION_NOT_CHANGED")return "old";throw Error(issue);},maxChecks:3,intervalMs:0,sleep:async()=>{waits++;}}),e=>e.message===issue);
  assert.equal(reads,issue==="AUTH_FAILURE"?1:3);assert.equal(waits,issue==="AUTH_FAILURE"?0:2);
 }
});
test("propagation delay never resubmits upload or advances main on persistent uncertainty",async()=>{
 for(const persistent of [false,true]){
  const x=fixture(),original=x.f.latest;let afterUpload=0;
  x.f.latest=async()=>{if(x.writes.includes(upload)&& (persistent||afterUpload++<2))throw Error("WORKER_VERSION_UNCERTAIN");return original();};
  if(persistent){await assert.rejects(executeRelease(x.f),/WORKER_VERSION_UNCERTAIN/);assert.deepEqual(x.writes,[tag,upload]);}
  else{assert.equal((await executeRelease(x.f)).status,"applied");assert.deepEqual(x.writes,[tag,upload,mainWrite]);}
 }
});
