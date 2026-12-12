import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync,cpSync,writeFileSync,readFileSync,mkdirSync,readdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {prepareDbRelease,executeIntegratedRelease} from "../../scripts/db-release-controller.mjs";
import {createDbAdapter} from "../../scripts/db-release-adapter.mjs";
import {decryptCheckpoint,decryptSettings} from "../../scripts/db-release-recovery.mjs";
import {verifyCodeOnlySchema} from "../../scripts/release-automation.mjs";
import {baselineFromGit} from "../../scripts/db-release-inspect.mjs";
import {schemaSql,signature} from "../../scripts/release-renewal.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlId="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",wp="/workers/scripts/poppoo-member-portal",dp="/d1/database/"+id,runId="123",key="ab".repeat(32),repoId=123;
const bookmark="00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683";
const normal={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
const sha=n=>String(n).repeat(40);
function gitFixture(){
 const dir=mkdtempSync(join(tmpdir(),"poppoo-db-fixture-")),prior=process.cwd();
 const g=(...args)=>execFileSync("git",args,{cwd:dir,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 try{
  mkdirSync(join(dir,"portal-worker"));
  const p=join(dir,"portal-worker");
  cpSync(join(root,"migrations"),join(p,"migrations"),{recursive:true});
  cpSync(join(root,"install-v1.sql"),join(p,"install-v1.sql"));
  for(const f of readdirSync(root).filter(f=>/^(?:index\.js|[a-z0-9-]+\.mjs)$/.test(f)))cpSync(join(root,f),join(p,f));
  g("init","-q","-b","main");g("config","user.name","Fixture");g("config","user.email","fixture@example.invalid");
  g("add",".");g("commit","-qm","trusted baseline");const base=g("rev-parse","HEAD");
  const files=readdirSync(join(p,"migrations")).filter(f=>/^\d{4}_.*\.sql$/.test(f)),version=Math.max(...files.map(f=>Number(f.slice(0,4))))+1;
  const name=String(version).padStart(4,"0")+"_release_fixture.sql";
  writeFileSync(join(p,"migrations",name),"CREATE TABLE release_fixture_"+version+" (id INTEGER PRIMARY KEY, label TEXT NOT NULL); CREATE INDEX release_fixture_"+version+"_label ON release_fixture_"+version+" (label);\n");
  const index=readFileSync(join(p,"index.js"),"utf8");writeFileSync(join(p,"index.js"),index.replace(/hotfixRevision:"renewal-hotfix(\d+)"/,(_,n)=>'hotfixRevision:"renewal-hotfix'+(Number(n)+1)+'"'));
  g("add",".");g("commit","-qm","synthetic additive candidate");const candidate=g("rev-parse","HEAD");
  process.chdir(dir);const prepared=prepareDbRelease(base,candidate),baseline=baselineFromGit(base),target=baselineFromGit(candidate);
  assert.equal(prepared.plan.targetVersion,version);assert.equal(target.version,version);
  return {prepared,baseline,target,install:readFileSync(join(p,"install-v1.sql"),"utf8")};
 }finally{process.chdir(prior);rmSync(dir,{recursive:true,force:true});}
}
const spec=gitFixture();
function fixture(fault="",ledger="verified"){
 const {prepared,baseline,target,install}=spec,{plan,history}=prepared,db=new DatabaseSync(":memory:");
 db.exec(install);db.exec("PRAGMA foreign_keys=ON");for(const m of history)if(m.version>=10)db.exec(m.sql);
 // Historical schema may leave the cutover policy at zero. Simulate a completed cutover.
 db.exec("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1");
 if(ledger==="verified"){db.exec("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE,applied_at TEXT DEFAULT CURRENT_TIMESTAMP)");for(const m of history.filter(m=>m.version>70))db.prepare("INSERT INTO d1_migrations(name) VALUES (?)").run(m.name);}
 const rows=sql=>db.prepare(sql).all(),writes=[],logs=[];let head=plan.base,revision=prepared.baseRevision,ver=1,locked=false,content,settingsContent,maintenance=false;
 let bindings=[...Object.entries(normal).map(([name,text])=>({name,type:"plain_text",text})),{name:"DB",type:"d1",id},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlId},{name:"MEDIA_KV",type:"kv_namespace",namespace_id:"a".repeat(32)},{name:"PASSWORD_PEPPER",type:"secret_text"},{name:"GITHUB_PUBLISH_TOKEN",type:"secret_text"}];
 const version=()=>String(ver).repeat(8)+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const touch=s=>{writes.push(s);if(fault===s)throw Error("fixture:"+s);};
 const readHealth=async()=>({ok:true,revision:"renewal-update-rc1",hotfixRevision:revision,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:barrierClosed,dbReleaseGateActive:maintenance,schemaReady:true,featureConfigurationValid:true,productionEnabled:!maintenance,publicationEnabled:!maintenance,maintenanceEnabled:maintenance,scheduledPublicationEnabled:!maintenance,auditDiffSchemaReady:true,passwordKdfConfigValid:true,discordEnabled:!maintenance});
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
   touch("upload");assert.equal(maintenance,true);const meta=JSON.parse(await o.body.get("metadata").text());assert.ok(meta.bindings.every(b=>b.type==="inherit"));assert.ok((await o.body.get("index.js").text()).includes('hotfixRevision:"'+prepared.targetRevision+'"'));revision=prepared.targetRevision;ver++;return {};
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
   if(fault==="sql-timeout-after-commit")throw Error("ambiguous commit");
   return o.body.batch.map(()=>({success:true}));
  }
  assert.ok(o.body.sql);return [{success:true,results:rows(o.body.sql),meta:{served_by_primary:true}}];
 };
 const gh=async(p,o={})=>{
  if(p==="/git/ref/heads/main")return {object:{sha:head}};
  if(p==="/git/ref/heads/"+prepared.branch)return {object:{sha:plan.candidate}};
  if(p==="/git/refs"){touch("lock");assert.equal(o.body.sha,plan.candidate);locked=true;return {ref:o.body.ref,object:{sha:plan.candidate}};}
  if(p==="/git/refs/heads/main"){touch("publish");assert.equal(maintenance,true);assert.equal(o.body.force,false);head=plan.candidate;return {object:{sha:head}};}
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
 let barrierClosed=false,checks=0;
 const writerBarrier={
  status:async()=>{
   checks++;
   const late=fault==="before-patch"&&settingsContent;
   const active=fault==="outstanding"?7:late||fault==="before-tag"&&checks===2||fault==="writer-active"&&barrierClosed?1:0;
   return {owner:barrierClosed?runId:null,epoch:barrierClosed||fault==="epoch-drift"&&checks>1?1:0,active};
  },
  close:async owner=>{assert.equal(maintenance,true);barrierClosed=true;return {owner,epoch:1};},
  verify:async t=>{assert.equal(barrierClosed,true);return {closed:true,active:fault==="writer-active"?1:0,owner:t.owner,epoch:t.epoch};},
  open:async()=>{assert.equal(maintenance,false);barrierClosed=false;}
 };
 const getIo=()=>createDbAdapter({...prepared,ledger,database:id,controlDatabase:controlId,runId,key,repositoryId:repoId,transport:{worker,d1,gh,recovery},readHealth,probeBlocked:async()=>fault!=="probe",drainOptions:{maxChecks:2,intervalMs:0,sleep:async()=>{}},writerBarrier,log:s=>logs.push(s)});
 return {db,rows,writes,logs,getIo,get maintenance(){return maintenance},get head(){return head},ledger};
}
async function run(x,mode="apply"){return executeIntegratedRelease({mode,enabled:true,paused:true,prepared:spec.prepared,ledger:x.ledger,database:id,io:await x.getIo()});}
test("actual Git fixture and real schema replay, read-only PLAN",async()=>{const x=fixture();try{const r=await run(x,"plan");assert.equal(r.status,"planned");assert.deepEqual(x.writes,[]);assert.equal(signature(x.rows(schemaSql)),spec.baseline.schema);}finally{x.db.close();}});
for(const ledger of ["verified","absent"])test("full actual SQLite migration and API adapter: "+ledger,async()=>{const x=fixture("",ledger);try{
 const r=await run(x);assert.equal(r.status,"applied");assert.deepEqual(x.writes,["lock","settings","enter","checkpoint","sql","upload","publish","exit"]);assert.equal(x.maintenance,false);assert.equal(x.head,spec.prepared.plan.candidate);
 assert.equal(signature(x.rows(schemaSql)),spec.target.schema);assert.equal(await verifyCodeOnlySchema({baseline:spec.target,rows:async s=>x.rows(s)}),ledger);assert.equal(x.logs.at(-1),"DB_INTEGRATED_RELEASE_SUCCESS");
 }finally{x.db.close();}});
for(const [fault,expected] of [["lock",["lock"]],["settings",["lock","settings"]],["settings-readback",["lock","settings"]],["enter",["lock","settings","enter"]],["probe",["lock","settings","enter"]],["writer-active",["lock","settings","enter"]],["bookmark",["lock","settings","enter"]],["checkpoint",["lock","settings","enter","checkpoint"]],["checkpoint-readback",["lock","settings","enter","checkpoint"]],["sql",["lock","settings","enter","checkpoint","sql"]],["sql-timeout-after-commit",["lock","settings","enter","checkpoint","sql"]],["upload",["lock","settings","enter","checkpoint","sql","upload"]],["publish",["lock","settings","enter","checkpoint","sql","upload","publish"]],["pages",["lock","settings","enter","checkpoint","sql","upload","publish"]],["exit",["lock","settings","enter","checkpoint","sql","upload","publish","exit"]]])test("full adapter stops: "+fault,async()=>{const x=fixture(fault);try{
 await assert.rejects(run(x));assert.deepEqual(x.writes,expected);assert.ok(!x.logs.includes("DB_INTEGRATED_RELEASE_SUCCESS"));
 if(!["lock","settings","settings-readback","enter"].includes(fault))assert.equal(x.maintenance,true);
 assert.equal(signature(x.rows(schemaSql)),["sql-timeout-after-commit","upload","publish","pages","exit"].includes(fault)?spec.target.schema:spec.baseline.schema);
 }finally{x.db.close();}});

for(const [fault,mode,expected] of [
 ["outstanding","plan",[]],["outstanding","apply",[]],["before-tag","apply",[]],
 ["before-patch","apply",["lock","settings"]],["epoch-drift","apply",[]]
])test("before maintenance: "+fault+" / "+mode,async()=>{
 const x=fixture(fault);
 try{
  await assert.rejects(run(x,mode),fault==="epoch-drift"?/PREFLIGHT_EPOCH_DRIFT/:/OUTSTANDING_BEFORE_MAINTENANCE/);
  assert.deepEqual(x.writes,expected);
  assert.equal(x.maintenance,false);
  assert.ok(!x.logs.includes("DB_MAINTENANCE_PATCH_START"));
  assert.equal(x.logs.includes("DB_STOP_BEFORE_MAINTENANCE_PATCH"),fault==="before-patch");
  assert.equal(signature(x.rows(schemaSql)),spec.baseline.schema);
 }finally{x.db.close();}
});
test("late drain timeout identifies pre-migration stop and keeps the barrier closed",async()=>{
 const x=fixture("writer-active");
 try{
  await assert.rejects(run(x),/DB_CONTROL_DRAIN_TIMEOUT/);
  assert.deepEqual(x.writes,["lock","settings","enter"]);
  assert.deepEqual(x.logs.slice(-4),["DB_CONTROL_CLOSE_START","DB_CONTROL_CLOSE_CONFIRMED",
   "DB_CONTROL_DRAIN_TIMEOUT_BEFORE_MIGRATION","DB_RELEASE_STOP_MAINTENANCE_REVIEW_REQUIRED"]);
  assert.equal(x.maintenance,true);
 }finally{x.db.close();}
});
