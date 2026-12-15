// Credential-free integration test with exact reviewed SQL and real SQLite.
// Only the historical retention pin is substituted in a test-only module.
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {schemaSql} from "../../scripts/release-renewal.mjs";
import {inventory,rehearse} from "../../scripts/db-release-plan.mjs";
import {rankPlanCertificate as cert} from "../../scripts/liver-rank-apply-preflight.mjs";
import {bindingDigest} from "../../scripts/release-renewal.mjs";
import {failedRankAttempt} from "../../scripts/liver-rank-failed-attempt-review.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
import {retainedFingerprint,retainedControlSql} from "../../scripts/db-release-control.mjs";
import {barrierSchema} from "../db-release-barrier.mjs";
const names=["0112_liver_rank_history.sql","0113_liver_rank_news_jobs.sql"],sqls=["CREATE TABLE liver_rank_history (\n member_id TEXT NOT NULL,\n revision INTEGER NOT NULL,\n account_id TEXT NOT NULL,\n request_id TEXT NOT NULL,\n action TEXT NOT NULL,\n rank TEXT,\n public_opt_in INTEGER NOT NULL DEFAULT 0,\n news_opt_in INTEGER NOT NULL DEFAULT 0,\n reminder_enabled INTEGER NOT NULL DEFAULT 1,\n schedule_json TEXT NOT NULL,\n recorded_at INTEGER NOT NULL,\n confirmed_at INTEGER,\n changed_at INTEGER,\n correction_reason TEXT,\n target_account_id TEXT,\n assignment_slot TEXT,\n assignment_revision INTEGER\n);\nCREATE UNIQUE INDEX liver_rank_member_revision ON liver_rank_history(member_id,revision);\nCREATE UNIQUE INDEX liver_rank_request ON liver_rank_history(account_id,request_id);\n","CREATE TABLE liver_rank_news_jobs (\n id TEXT PRIMARY KEY,\n member_id TEXT NOT NULL,\n account_id TEXT NOT NULL,\n confirmation_revision INTEGER NOT NULL,\n confirmed_at INTEGER NOT NULL,\n state TEXT NOT NULL,\n candidate_sha TEXT,\n reason TEXT,\n created_at INTEGER NOT NULL,\n updated_at INTEGER NOT NULL\n);\nCREATE UNIQUE INDEX liver_rank_news_event ON liver_rank_news_jobs(account_id,confirmation_revision);\nCREATE INDEX liver_rank_news_state ON liver_rank_news_jobs(state,created_at);\n"];
const local=p=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const old=inventory(readdirSync(new URL("../migrations/",import.meta.url)).filter(n=>/^\d{4}_.*\.sql$/.test(n)&&Number(n.slice(0,4))<=111).map(n=>"portal-worker/migrations/"+n),local);
const install=local("portal-worker/install-v1.sql");
const migrations=names.map((name,i)=>({name,version:112+i,path:"portal-worker/migrations/"+name,sql:sqls[i],digest:createHash("sha256").update(sqls[i]).digest("hex")}));
const plan={base:cert.base,candidate:cert.candidate,...rehearse(install,old,migrations)};
const inspection={version:111,ledger:"absent",liveWrites:0};
const uid=n=>String(n).padStart(8,"0")+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const connection={account:"a".repeat(32),database:uid(1),controlDatabase:uid(2),workerToken:"worker",d1Token:"d1",controlToken:"control",githubToken:"github",recoveryToken:"recovery"};
const runId="555",repositoryId=123,key="a".repeat(64);
const items=Array.from({length:8},(_,i)=>[i===7?1:0,i===0?"cron":"http",uid(100+i)]);
const src=new URL("../../scripts/liver-rank-connected-apply.mjs",import.meta.url);
const pin=retainedFingerprint(JSON.stringify(items));
const compiled=readFileSync(src,"utf8").replace("import {createRetainedEightControl,","import {createPinnedRetainedControl,").replace("const control=createRetainedEightControl(","const control=createPinnedRetainedControl(").replace("return read.control(path,o);\n }});","return read.control(path,o);\n }},\""+pin+"\");").replace(/from "(\.\/[^"]+)"/g,(_,p)=>"from "+JSON.stringify(new URL(p,src).href));
const {createRankConnectedApply}=await import("data:text/javascript;base64,"+Buffer.from(compiled).toString("base64"));
const moduleNames=["index.js",...Array.from({length:19},(_,i)=>"module-"+i+".mjs")];
const readGit=(cmd,...a)=>cmd==="ls-tree"&&a[0]==="-r"?moduleNames.map(n=>"portal-worker/"+n).join("\n"):"100644 blob "+"a".repeat(40);
const readSource=(ref,path)=>"// "+ref+" "+path;
const modules=ref=>moduleNames.map(name=>({name,content_type:"application/javascript+module",content_base64:Buffer.from(readSource(ref,"portal-worker/"+name)).toString("base64")}));
const normal={...strictControls,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true"};
const bindings=[...Object.entries(normal).map(([name,text])=>({name,text,type:"plain_text"})),{name:"DB",type:"d1",id:connection.database},{name:"RELEASE_CONTROL_DB",type:"d1",id:connection.controlDatabase},{name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]}];
const metadata={main_module:"index.js",compatibility_date:"2026-01-01",compatibility_flags:["nodejs_compat"]};
const readEvidence=async p=>p.endsWith("/jobs")?{jobs:[{name:"safety-test",status:"completed",conclusion:"success"},{id:cert.jobId,name:"plan",status:"completed",conclusion:"success",steps:[{name:"Read-only production PLAN for exact rank candidate",status:"completed",conclusion:"success"}]}]}:{id:cert.runId,run_number:cert.runNumber,head_sha:cert.base,head_branch:"main",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"success",path:".github/workflows/production-liver-rank-plan.yml"};
function fixture(t,fault="",storedMode="active",attempt=1){
 const db=new DatabaseSync(":memory:"),control=new DatabaseSync(":memory:");
 t.after(()=>{db.close();control.close();});
 db.exec(install);db.exec("PRAGMA foreign_keys=ON");for(const m of old)if(m.version>=10)db.exec(m.sql);
 for(const sql of barrierSchema)control.exec(sql);
 control.exec("UPDATE release_barrier SET epoch=3");
 for(const row of items)control.prepare("INSERT INTO release_invocations(epoch,kind,id) VALUES (?,?,?)").run(...row);
 let active=uid(10),deployment=uid(20),main=cert.base,version=111,phase="normal";
 const details=new Map([[active,{id:active,bindings:structuredClone(bindings),modules:modules(cert.base),...metadata}]]),records=new Map(),writes=[];
 const status=()=>control.prepare(retainedControlSql.status).get();
 const record=x=>{writes.push(x);if(x===fault)throw Error("fault:"+x);};
 const result=results=>[{success:true,meta:{served_by_primary:true},results}];
 const readHealth=async()=>{const strict=["maintenance","candidate"].includes(phase),rank=["candidate","exit"].includes(phase);return {ok:true,hotfixRevision:"renewal-hotfix25",schemaReady:true,featureConfigurationValid:true,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:status().owner!==null,dbReleaseGateActive:strict,maintenanceEnabled:strict,productionEnabled:!strict,publicationEnabled:!strict,discordEnabled:!strict,...(rank?{liverRankRevision:"liver-rank-update-rc1",liverRankSchemaReady:true,liverRankEnabled:false,liverRankPublicEnabled:false,liverRankRemindersEnabled:false,liverRankNewsEnabled:false}:{})};};
 const requestJson=async(host,token,path,o={})=>{
  if(host==="https://api.github.com"){
   const rr="/repos/rinseishirasu/poppoo-release-recovery",root="/repos/rinseishirasu/poppoo-official",method=o.method||"GET";
   if(path===rr){assert.equal(token,"recovery");return {id:repositoryId,full_name:"rinseishirasu/poppoo-release-recovery",private:true,visibility:"private",default_branch:"main",archived:false,disabled:false,permissions:{push:true}};}
   if(path.startsWith(rr+"/contents/")){assert.equal(token,"recovery");const relative=path.slice((rr+"/contents/").length).split("?")[0];if(method==="PUT"){record(relative.startsWith("settings/")?"settings":"checkpoint");assert.ok(!records.has(relative));const data={type:"file",path:relative,sha:"c".repeat(40),encoding:"base64",content:o.body.content};records.set(relative,data);return {content:data,commit:{sha:"d".repeat(40)}};}return records.get(relative);}
   assert.equal(token,"github");
   if(path===root+"/git/ref/heads/main")return {object:{sha:main}};
   if(path===root+"/git/ref/heads/feature/liver-rank-update")return {object:{sha:cert.candidate}};
   if(path===root+"/git/refs"&&method==="POST"){record("lock");assert.equal(o.body.ref,"refs/tags/poppoo-db-release-attempt/0113-liver-rank"+(attempt===2?"-r2":""));return {ref:o.body.ref,object:{type:"commit",sha:o.body.sha}};}
   if(path===root+"/git/refs/heads/main"&&method==="PATCH"){record("publish");assert.equal(o.body.force,false);main=o.body.sha;return {object:{sha:main}};}
   if(path.includes("/actions/workflows/426837622/runs?")){if(fault==="pages")throw Error("fault:pages");return {workflow_runs:[{id:987,workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:cert.candidate,head_branch:"main",event:"push",status:"completed",conclusion:"success"}]};}
   if(path===root+"/actions/runs/987/jobs")return {jobs:[{name:"deploy",status:"completed",conclusion:"success",steps:[{name:"Deploy",status:"completed",conclusion:"success"}]}]};
   throw Error("unexpected GitHub path "+path);
  }
  assert.equal(host,"https://api.cloudflare.com/client/v4");
  const prefix="/accounts/"+connection.account;assert.ok(path.startsWith(prefix));const p=path.slice(prefix.length),wp="/workers/scripts/poppoo-member-portal",beta="/workers/workers/poppoo-member-portal",d="/d1/database/"+connection.database,c="/d1/database/"+connection.controlDatabase;
  if(p===c){assert.equal(token,"control");return {uuid:connection.controlDatabase,name:"poppoo-release-control",version:"production"};}
  if(p===c+"/query"){assert.equal(token,"control");if(o.body.sql===retainedControlSql.close)record("close");if(o.body.sql===retainedControlSql.open)record("open");return result(control.prepare(o.body.sql).all(...(o.body.params||[])));}
  if(p===d){assert.equal(token,"d1");return {uuid:connection.database,name:"poppoo-member-portal",version:"production"};}
  if(p===d+"/time_travel/bookmark"){assert.equal(token,"d1");return {bookmark:"00000000-00000000-00000000-00000000000000000000000000000000"};}
  if(p===d+"/query"){assert.equal(token,"d1");if(o.body.batch){record("batch"+(version+1));assert.ok(status().owner===runId&&phase==="maintenance");for(const s of o.body.batch)db.exec(s.sql);version++;return o.body.batch.map(()=>({success:true}));}
   const s=o.body.sql;if(s===schemaSql||s.startsWith("SELECT name FROM sqlite_master")||s==="PRAGMA foreign_key_check")return result(db.prepare(s).all());
   if(s.includes("media_legacy_write_policy"))return result([{stopped:1}]);
   if(s.includes("GROUP BY role"))return result([{role:"member",status:"active",n:2}]);
   if(s.startsWith("SELECT COUNT(*)"))return result([{n:0}]);
   throw Error("unexpected D1 SQL "+s);}
  assert.equal(token,"worker");
  if(p===wp+"/deployments"){if(o.method==="POST"){const next=o.body.versions[0].version_id;const stage=phase==="normal"?"maintenance":phase==="maintenance"?"candidate":"exit";record("deploy:"+stage);active=next;phase=stage;deployment=uid(20+details.size);return {id:deployment};}return {deployments:[{id:deployment,versions:[{version_id:active,percentage:100}]}]};}
  if(p.startsWith(wp+"/versions?page="))return {items:[...details.keys()].map(id=>({id}))};
  if(p===wp+"/settings"&&storedMode==="failed"&&phase==="normal")return {bindings:bindings.map(b=>Object.hasOwn(strictControls,b.name)?{...b,text:strictControls[b.name]}:b)};
  if(p===wp+"/settings")return {bindings:details.get(storedMode==="latest"?[...details.keys()].at(-1):storedMode==="initial"?uid(10):active).bindings};
  if(p===wp+"/schedules")return {schedules:[{cron:"* * * * *"}]};
  if(p.startsWith(wp+"/versions/")){const x=details.get(p.split("/").at(-1));return {id:x.id,resources:{bindings:x.bindings}};}
  if(p===beta+"/versions?deploy=false"){const stage=phase==="normal"?"maintenance":phase==="maintenance"?"candidate":"exit";record("create:"+stage);const id=uid(10+details.size);const b=o.body.bindings.map(x=>x.type==="inherit"?details.get(x.version_id).bindings.find(y=>y.name===x.name):x);details.set(id,{...o.body,id,bindings:b});return {id};}
  if(p.startsWith(beta+"/versions/"))return details.get(p.split("/").at(-1).split("?")[0]);
  throw Error("unexpected Cloudflare path "+p);
 };
 const priorRecord=attempt===2?{runId:failedRankAttempt.runId,base:failedRankAttempt.base,candidate:failedRankAttempt.candidate,database:connection.database,workerVersion:uid(10),bindingDigest:bindingDigest(bindings.filter(b=>!Object.hasOwn(strictControls,b.name))),cronDigest:createHash("sha256").update(JSON.stringify(["* * * * *"])).digest("hex"),controls:normal}:null;
 const admission={base:cert.base,candidate:cert.candidate,plan,certificate:cert,liveWrites:0,applyAuthorized:false};
 return {writes,records,state:()=>({version,phase,main,owner:status().owner,retained:status().retained}),make:()=>createRankConnectedApply({attempt,priorRecord,admission,connection,migrations,inspection,runId,key,repositoryId,requestJson,readHealth,probeGate:async()=>true,readEvidence,readGit,readSource})};
}
test("connected adapters: exact migrations, three Worker transitions, encrypted recovery and barrier reopen",async t=>{
 const f=fixture(t),runner=await f.make();assert.equal(f.writes.length,0);
 const result=await runner.run();assert.equal(result.target,113);assert.equal(result.retained,8);
 assert.deepEqual(f.writes,["lock","settings","create:maintenance","deploy:maintenance","close","checkpoint","batch112","batch113","create:candidate","deploy:candidate","publish","create:exit","deploy:exit","open"]);
 assert.deepEqual(f.state(),{version:113,phase:"exit",main:cert.candidate,owner:null,retained:8});
 assert.equal(f.records.size,2);await assert.rejects(runner.run(),/DISABLED_OR_USED/);
});
for(const fault of ["batch113","pages","deploy:exit"])test("connected failure at "+fault+" never reopens or retries",async t=>{
 const f=fixture(t,fault),runner=await f.make();await assert.rejects(runner.run(),/fault:/);
 assert.equal(f.state().owner,runId);assert.ok(!f.writes.includes("open"));const before=[...f.writes];await assert.rejects(runner.run(),/DISABLED_OR_USED/);assert.deepEqual(f.writes,before);
});

for(const storedMode of ["latest","initial"])test("detached version transitions tolerate non-active script settings: "+storedMode,async t=>{
 const f=fixture(t,"",storedMode),runner=await f.make();
 const result=await runner.run();assert.equal(result.target,113);assert.equal(f.state().owner,null);
 assert.deepEqual(f.writes,["lock","settings","create:maintenance","deploy:maintenance","close","checkpoint","batch112","batch113","create:candidate","deploy:candidate","publish","create:exit","deploy:exit","open"]);
});

test("second attempt preserves old lock and uses verified strict stored settings with original live version",async t=>{
 const f=fixture(t,"","failed",2),runner=await f.make();assert.equal(f.writes.length,0);
 const result=await runner.run();assert.equal(result.target,113);assert.equal(f.state().owner,null);assert.equal(f.state().retained,8);
});
test("unapproved stored strict state cannot start first attempt",async t=>{
 const f=fixture(t,"","failed");await assert.rejects(f.make(),/INITIAL_STORED_BINDINGS/);assert.equal(f.writes.length,0);
});
