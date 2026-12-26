// Full candidate, in-memory application and control databases, mock services only.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {base,candidate} from "./consolidated-offline-plan.mjs";
import {prepareConsolidatedRelease,branch,verifyConsolidatedRemote,planConsolidatedRelease} from "./consolidated-release-profile.mjs";
import {executeIntegratedRelease} from "./db-release-controller.mjs";
import {createDbAdapter} from "./db-release-adapter.mjs";
import {decryptCheckpoint,decryptSettings} from "./db-release-recovery.mjs";
import {schemaSql,source,git} from "./release-renewal.mjs";
import {barrierSchema} from "../portal-worker/db-release-barrier.mjs";
import {createPinnedRetainedControl,retainedFingerprint} from "./db-release-control.mjs";
globalThis.fetch=async()=>{throw Error("Live network disabled in rehearsal")};
const prepared=prepareConsolidatedRelease(base,candidate),install=source(base,"portal-worker/install-v1.sql");
const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlId="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",wp="/workers/scripts/poppoo-member-portal",dp="/d1/database/"+id,runId="123",key="ab".repeat(32),repoId=123;
const bookmark="00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683";
const normal={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
const sha=n=>String(n).repeat(40);
const control=controlId,database=id,path="/d1/database/"+control;
function retainedFixture(){
 const db=new DatabaseSync(":memory:");for(const sql of barrierSchema)db.exec(sql);
 db.exec("UPDATE release_barrier SET epoch=3");
 const items=Array.from({length:8},(_,i)=>[i===7?1:0,i===0?"cron":"http","0000000"+i+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa"]);
 for(const row of items)db.prepare("INSERT INTO release_invocations(epoch,kind,id) VALUES(?,?,?)").run(...row);
 const calls=[],rows=()=>db.prepare("SELECT epoch,kind,id FROM release_invocations ORDER BY epoch,kind,id").all().map(r=>Object.values(r));
 const swap=()=>db.exec("UPDATE release_invocations SET id='99999999-aaaa-aaaa-aaaa-aaaaaaaaaaaa' WHERE id='00000001-aaaa-aaaa-aaaa-aaaaaaaaaaaa'");
 const context={control,database,mode:"apply",runId,cf:async(p,o)=>{
  calls.push(o.body?.sql);
  if(p===path)return {uuid:control,name:"poppoo-release-control",version:"production"};
  assert.equal(p,path+"/query");
  const {sql,params=[]}=o.body;
  assert.match(sql,/^(SELECT |UPDATE release_barrier )/);
  return [{success:true,meta:{served_by_primary:true},results:db.prepare(sql).all(...params)}];
 }};
 return {db,items,rows,calls,swap,context,client:createPinnedRetainedControl(context,retainedFingerprint(JSON.stringify(items)))};
}
const run={workflow_id:440725654,head_sha:candidate,head_branch:branch,event:"push",path:".github/workflows/integrated-check.yml",id:19,run_number:12,run_attempt:1,status:"completed",conclusion:"success"};
const checks=["change-scope","test","public-browser-render","chromium-media","mobile-media","cache-build","public-browser"].map(name=>({name,status:"completed",conclusion:"success",run_id:19,run_attempt:1}));
function remote(fault=""){
 return async p=>{
  if(p==="/git/ref/heads/main")return {object:{sha:fault==="main"?candidate:base}};
  if(p==="/git/ref/heads/"+branch)return {object:{sha:fault==="candidate"?base:candidate}};
  if(p==="/compare/"+base+"..."+candidate){
   const files=prepared.files.map(f=>({filename:f.path,status:f.status==="A"?"added":"modified"}));
   if(fault==="scope")files.splice(files.findIndex(f=>f.filename==="scripts/db-release-plan.mjs"),1);
   return {behind_by:0,ahead_by:1,merge_base_commit:{sha:base},files};
  }
  if(p==="/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push"){
   const other={...run,head_branch:"development/consolidated-update-20261226",run_number:15};
   const newer={...run,run_number:13,status:"in_progress",conclusion:null};
   return {workflow_runs:[other,...(fault==="newer"?[newer]:[]),...(fault==="wrong-branch"?[]:[run])]};
  }
  if(p==="/actions/runs/19/jobs")return {jobs:fault==="jobs"?checks.slice(1):fault==="attempt"?checks.map(j=>({...j,run_attempt:2})):checks};
  throw Error("Unexpected read");
 };
}
test("all 82 files travel together and only exact dedicated-branch CI is accepted",async()=>{
 assert.equal(prepared.files.length,82);assert.equal(prepared.modules.length,89);assert.equal(prepared.migrations.length,10);
 assert.throws(()=>prepareConsolidatedRelease(candidate,base),/REFRESH/);
 assert.throws(()=>{prepared.files[0].path="substitution"},TypeError);
 assert.equal(await verifyConsolidatedRemote(remote(),prepared),12);
 await assert.rejects(verifyConsolidatedRemote(remote(),{...prepared}),/UNREVIEWED/);
 for(const f of ["main","candidate","scope","newer","wrong-branch","jobs","attempt"])await assert.rejects(verifyConsolidatedRemote(remote(f),prepared),/DB_RELEASE_|RELEASE_0123_/);
});
function fixture(fault="",ledger="verified"){
 const controlFixture=retainedFixture(),{plan,history}=prepared,db=new DatabaseSync(":memory:");
 db.exec(install);db.exec("PRAGMA foreign_keys=ON");for(const m of history)if(m.version>=10)db.exec(m.sql);
 // Historical schema may leave the cutover policy at zero. Simulate a completed cutover.
 db.exec("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1");
 if(ledger==="verified"){db.exec("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE,applied_at TEXT DEFAULT CURRENT_TIMESTAMP)");for(const m of history.filter(m=>m.version>70))db.prepare("INSERT INTO d1_migrations(name) VALUES (?)").run(m.name);}
 const rows=sql=>db.prepare(sql).all(),writes=[],logs=[];let head=plan.base,revision=prepared.baseRevision,ver=1,locked=false,content,settingsContent,maintenance=false;
 let bindings=[...Object.entries(normal).map(([name,text])=>({name,type:"plain_text",text})),{name:"DB",type:"d1",id},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlId},{name:"MEDIA_KV",type:"kv_namespace",namespace_id:"a".repeat(32)},{name:"PASSWORD_PEPPER",type:"secret_text"},{name:"GITHUB_PUBLISH_TOKEN",type:"secret_text"}];
 {
  bindings.push({name:"POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED",type:"plain_text",text:"true"});
  bindings.push({name:"POPPOO_PUBLIC_API_LIMITER",type:"ratelimit",namespace_id:"1010",simple:{limit:120,period:60}});
 }
 const version=()=>String(ver).repeat(8)+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const touch=s=>{writes.push(s);if(fault===s)throw Error("fixture:"+s);};
 const readHealth=async()=>({ok:true,revision:"renewal-update-rc1",hotfixRevision:revision,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:controlFixture.db.prepare("SELECT owner FROM release_barrier").get().owner!==null,dbReleaseGateActive:maintenance,schemaReady:true,featureConfigurationValid:true,productionEnabled:!maintenance,publicationEnabled:!maintenance,maintenanceEnabled:maintenance,scheduledPublicationEnabled:!maintenance,auditDiffSchemaReady:true,passwordKdfConfigValid:true,discordEnabled:!maintenance});
 const worker=async(p,o={})=>{
  if(p===wp+"/settings"&&!o.method)return {bindings:structuredClone(bindings),compatibility_date:"2026-01-01",compatibility_flags:[]};
  if(p===wp+"/versions")return {items:[{id:version()}]};
  if(p===wp+"/deployments")return {deployments:[{versions:[{version_id:version(),percentage:100}]}]};
  if(p===wp+"/schedules")return {schedules:[{cron:"*/5 * * * *"}]};
  if(p===wp+"/settings"&&o.method==="PATCH"){
   const next=JSON.parse(await o.body.get("settings").text()).bindings;
   const stage=maintenance?"exit":"enter";if(stage==="enter")assert.ok(settingsContent);touch(stage);
   bindings=next.map(b=>b.type==="inherit"?bindings.find(x=>x.name===b.name):b);

   maintenance=bindings.find(b=>b.name==="PORTAL_MAINTENANCE").text==="true";ver++;return {};
  }
  if(p===wp&&o.method==="PUT"){
   touch("upload");assert.equal(maintenance,true);const meta=JSON.parse(await o.body.get("metadata").text());assert.ok(meta.bindings.every(b=>b.type==="inherit"));assert.deepEqual(meta.bindings.find(b=>b.name==="POPPOO_PUBLIC_API_LIMITER"),{name:"POPPOO_PUBLIC_API_LIMITER",type:"inherit"});
   if(fault==="limit-upload")bindings.find(b=>b.type==="ratelimit").simple.limit++;
   assert.equal([...o.body.keys()].length,prepared.modules.length+1);
   for(const m of prepared.modules)assert.equal(await o.body.get(m.path.split("/").pop()).text(),m.content);
   assert.ok((await o.body.get("index.js").text()).includes('hotfixRevision:"'+prepared.targetRevision+'"'));revision=prepared.targetRevision;ver++;return {};
  }
  throw Error("unexpected worker path");
 };
 const d1=async(p,o={})=>{
  if(p===dp)return {uuid:id,name:"poppoo-member-portal",version:"production"};
  if(p===dp+"/time_travel/bookmark"){if(fault==="bookmark")throw Error("bookmark");assert.equal(maintenance,true);return {bookmark};}
  assert.equal(p,dp+"/query");
  if(o.body.batch){
   touch("sql");assert.ok(maintenance&&content&&locked);
   db.exec("BEGIN");try{for(const x of o.body.batch)db.prepare(x.sql).run(...(x.params||[]));db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}
   if(fault==="post-commit"&&writes.filter(x=>x==="sql").length===4)throw Error("ambiguous commit");
   return o.body.batch.map(()=>({success:true}));
  }
  assert.ok(o.body.sql);return [{success:true,results:rows(o.body.sql),meta:{served_by_primary:true}}];
 };
 const gh=async(p,o={})=>{
  if(p==="/git/ref/heads/main")return {object:{sha:head}};
  if(p==="/git/ref/heads/"+prepared.branch)return {object:{sha:plan.candidate}};
  if(p==="/git/refs"){touch("lock");assert.equal(o.body.sha,plan.candidate);locked=true;return {ref:o.body.ref,object:{sha:plan.candidate}};}
  if(p==="/git/refs/heads/main"){touch("publish");assert.equal(maintenance,true);assert.deepEqual(o.body,{sha:candidate,force:false});
   assert.equal(git("diff","--name-only","--no-renames",base,candidate).split("\n").length,82);
   head=plan.candidate;return {object:{sha:head}};}
  if(p.startsWith("/actions/workflows/426837622/")){if(fault==="pages")throw Error("pages failure");return {workflow_runs:[{id:456,workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:plan.candidate,head_branch:"main",event:"push",status:"completed",conclusion:"success"}]};}
  if(p==="/actions/runs/456/jobs")return {jobs:[{name:"deploy",status:"completed",conclusion:"success",steps:[{name:"Deploy",status:"completed",conclusion:"success"}]}]};
  throw Error("unexpected github path");
 };
 const recovery=async(p,o={})=>{
  if(p==="/repos/rinseishirasu/poppoo-release-recovery")return {id:repoId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false};
  const settings=p.includes("/contents/settings/"),path=(settings?"settings":"checkpoints")+"/"+plan.candidate+"/"+runId+".json";
  if(o.method==="PUT"){
   touch(settings?"settings":"checkpoint");
   if(settings){settingsContent=o.body.content;const s=decryptSettings(JSON.parse(Buffer.from(settingsContent,"base64").toString()),key);assert.deepEqual(s.controls,normal);assert.equal(maintenance,false);}
   else{content=o.body.content;assert.equal(decryptCheckpoint(JSON.parse(Buffer.from(content,"base64").toString()),key).bookmark,bookmark);}
   return {content:{path,sha:sha(3)},commit:{sha:sha(4)}};
  }
  return {type:"file",path,sha:sha(3),encoding:"base64",content:fault===(settings?"settings-readback":"checkpoint-readback")?"AAAA":settings?settingsContent:content};
 };
 const transport={worker,d1,gh,recovery};
 const getIo=()=>createDbAdapter({...prepared,ledger,database:id,controlDatabase:controlId,runId,key,repositoryId:repoId,transport,readHealth,probeBlocked:async()=>true,drainOptions:{maxChecks:2,intervalMs:0,sleep:async()=>{}},writerBarrier:controlFixture.client,log:s=>logs.push(s)});
 return {writes,logs,transport,controlFixture,readHealth,getIo,get maintenance(){return maintenance},get head(){return head},ledger,
  close(){db.close();controlFixture.db.close()}};
}
async function runFixture(x,mode="apply"){
 return executeIntegratedRelease({mode,enabled:mode==="apply",paused:mode==="apply",prepared,ledger:x.ledger,database:id,io:await x.getIo()});
}
test("PLAN leaves both databases untouched and rejects mismatched production retention identity",async t=>{
 const x=fixture();t.after(()=>x.close());
 assert.equal((await runFixture(x,"plan")).writes,0);
 await assert.rejects(planConsolidatedRelease({prepared,transport:{...x.transport,gh:remote()},controlRead:x.controlFixture.context.cf,database:id,controlDatabase:controlId,runId,ledger:x.ledger,readHealth:x.readHealth}),/DB_RETAINED_STATE_DRIFT/);
 assert.deepEqual(x.writes,[]);assert.deepEqual(x.controlFixture.rows(),x.controlFixture.items);
});
test("retained row substitution stops before acquiring a lock",async t=>{
 const x=fixture();t.after(()=>x.close());x.controlFixture.swap();
 await assert.rejects(runFixture(x),/RETAINED_STATE_DRIFT/);assert.deepEqual(x.writes,[]);
});
for(const ledger of ["verified","absent"])test("single release, all modules and 82 files, 8 retained rows: "+ledger,async t=>{
 const x=fixture("",ledger);t.after(()=>x.close());
 assert.equal((await runFixture(x)).status,"applied");
 assert.deepEqual(x.writes,["lock","settings","enter","checkpoint",...Array(10).fill("sql"),"upload","publish","exit"]);
 assert.equal(x.maintenance,false);assert.equal(x.head,candidate);assert.deepEqual(x.controlFixture.rows(),x.controlFixture.items);
 assert.equal((await x.controlFixture.client.status()).owner,null);
});
for(const [fault,sql,publish] of [["checkpoint-readback",0,false],["post-commit",4,false],["limit-upload",10,false],["pages",10,true]]){
 test("stop without replay or premature reopening on "+fault,async t=>{
  const x=fixture(fault);t.after(()=>x.close());
  await assert.rejects(runFixture(x));
  assert.equal(x.writes.filter(s=>s==="sql").length,sql);assert.equal(x.writes.includes("publish"),publish);
  assert.equal(x.maintenance,true);assert.ok(!x.writes.includes("exit"));
  assert.deepEqual(x.controlFixture.rows(),x.controlFixture.items);
  assert.equal((await x.controlFixture.client.status()).owner,runId);
 });
}
