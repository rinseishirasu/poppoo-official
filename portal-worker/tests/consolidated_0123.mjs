import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createDbAdapter} from "../../scripts/db-release-adapter.mjs";
import {decryptCheckpoint,decryptSettings} from "../../scripts/db-release-recovery.mjs";
import {schemaSql} from "../../scripts/release-renewal.mjs";
import {B,R,prepare97,apply97,checkOverlay,verifyAssets} from "../../scripts/consolidated-0123-apply.mjs";
const id="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",controlId="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",wp="/workers/scripts/poppoo-member-portal",dp="/d1/database/"+id,runId="123",key="ab".repeat(32),repoId=123;
const bookmark="00000085-0000024c-00004c6d-8e61117bf38d7adb71b934ebbf891683";
const normal={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
const sha=n=>String(n).repeat(40);
const spec={prepared:prepare97(B,R),install:readFileSync("portal-worker/install-v1.sql","utf8")};
function fixture(fault="",ledger="absent"){
 const {prepared,install}=spec,{plan,history}=prepared,db=new DatabaseSync(":memory:");
 db.exec(install);db.exec("PRAGMA foreign_keys=ON");for(const m of history)if(m.version>=10)db.exec(m.sql);
 // Historical schema may leave the cutover policy at zero. Simulate a completed cutover.
 db.exec("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1");
 if(ledger==="verified"){db.exec("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE,applied_at TEXT DEFAULT CURRENT_TIMESTAMP)");for(const m of history.filter(m=>m.version>70))db.prepare("INSERT INTO d1_migrations(name) VALUES (?)").run(m.name);}
 const rows=sql=>db.prepare(sql).all(),writes=[],logs=[];let head=plan.base,revision=prepared.baseRevision,ver=1,locked=false,content,settingsContent,maintenance=false;
 let bindings=[...Object.entries(normal).map(([name,text])=>({name,type:"plain_text",text})),{name:"DB",type:"d1",id},{name:"RELEASE_CONTROL_DB",type:"d1",id:controlId},{name:"MEDIA_KV",type:"kv_namespace",namespace_id:"a".repeat(32)},{name:"PASSWORD_PEPPER",type:"secret_text"},{name:"GITHUB_PUBLISH_TOKEN",type:"secret_text"}];
 const withLimit=fault.startsWith("limit-");
 if(withLimit){
  bindings.push({name:"POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED",type:"plain_text",text:"true"});
  if(fault!=="limit-missing")bindings.push({name:"POPPOO_PUBLIC_API_LIMITER",type:"ratelimit",namespace_id:"1010",simple:{limit:120,period:60}});
 }
 const version=()=>String(ver).repeat(8)+"-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
 const touch=s=>{writes.push(s);if(fault===s)throw Error("fixture:"+s);};
 const readHealth=async()=>({ok:true,stage:maintenance?"release-validation":"production",socialLinkSchemaReady:true,socialLinkConfigured:false,authenticationEnabled:true,testModeEnabled:false,revision:"renewal-update-rc1",hotfixRevision:revision,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,dbReleaseTrackingReady:true,dbReleaseTrackingClosed:barrierClosed,dbReleaseGateActive:maintenance,schemaReady:true,featureConfigurationValid:true,productionEnabled:!maintenance,publicationEnabled:!maintenance,maintenanceEnabled:maintenance,scheduledPublicationEnabled:!maintenance,auditDiffSchemaReady:true,passwordKdfConfigValid:true,discordEnabled:!maintenance});
 const worker=async(p,o={})=>{
  if(p===wp+"/settings"&&!o.method)return {bindings:structuredClone(bindings),compatibility_date:"2026-01-01",compatibility_flags:[]};
  if(p===wp+"/versions")return {items:[{id:version()}]};
  if(p===wp+"/deployments")return {deployments:[{versions:[{version_id:version(),percentage:100}]}]};
  if(p===wp+"/schedules")return {schedules:[{cron:"*/5 * * * *"}]};
  if(p===wp+"/settings"&&o.method==="PATCH"){
   const next=JSON.parse(await o.body.get("settings").text()).bindings;
   const stage=maintenance?"exit":"enter";if(stage==="enter")assert.ok(settingsContent);touch(stage);
   bindings=next.map(b=>b.type==="inherit"?bindings.find(x=>x.name===b.name):b);
   if(fault==="limit-enter"&&stage==="enter")bindings.find(b=>b.type==="ratelimit").namespace_id="1011";
   maintenance=bindings.find(b=>b.name==="PORTAL_MAINTENANCE").text==="true";ver++;return {};
  }
  if(p===wp&&o.method==="PUT"){
   touch("upload");assert.equal(maintenance,true);const meta=JSON.parse(await o.body.get("metadata").text());assert.ok(meta.bindings.every(b=>b.type==="inherit"));if(withLimit)assert.deepEqual(meta.bindings.find(b=>b.name==="POPPOO_PUBLIC_API_LIMITER"),{name:"POPPOO_PUBLIC_API_LIMITER",type:"inherit"});
   if(fault==="limit-upload")bindings.find(b=>b.type==="ratelimit").simple.limit++;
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
   if(fault==="commit-"+writes.filter(s=>s==="sql").length)throw Error("ambiguous commit");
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
 let barrierClosed=false;const writerBarrier={status:async()=>({owner:barrierClosed?runId:null,epoch:barrierClosed?3:2,retained:8,totalActive:8,active:fault==="writer-active"?1:0}),close:async owner=>{assert.equal(maintenance,true);barrierClosed=true;return {owner,epoch:3};},verify:async t=>{assert.equal(barrierClosed,true);return {closed:true,retained:8,totalActive:8,active:fault==="writer-active"?1:0,owner:t.owner,epoch:t.epoch};},open:async()=>{assert.equal(maintenance,false);touch("open");barrierClosed=false;}};
 const getIo=()=>createDbAdapter({...prepared,retainedControl:true,ledger,database:id,controlDatabase:controlId,runId,key,repositoryId:repoId,transport:{worker,d1,gh,recovery},readHealth,probeBlocked:async()=>fault!=="probe",drainOptions:{maxChecks:2,intervalMs:0,sleep:async()=>{}},writerBarrier,log:s=>logs.push(s)});
 return {worker,d1,gh,recovery,readHealth,writerBarrier,records:()=>({key,runId,settings:JSON.parse(Buffer.from(settingsContent,"base64")),checkpoint:content?JSON.parse(Buffer.from(content,"base64")):undefined}),db,rows,writes,logs,getIo,get maintenance(){return maintenance},get head(){return head},ledger};
}

const prepared=spec.prepared,ci={ci:1072,run:4567,attempt:1};
const plan=()=>({...ci,base:B,candidate:R,files:97,modules:89,migrations:10,schemaVersion:113,targetVersion:123,
 ledger:"absent",retained:8,bookmarkAvailable:true,liveWrites:0,workerWrites:0,pagesWrites:0,applyAuthorized:false,checkedAt:new Date().toISOString()});
async function run(x,overrides={}){
 return apply97({prepared,database:id,io:await x.getIo(),plan:plan(),certify:async()=>ci,authorize:async()=>{},
  verifyPages:async()=>{assert.equal(x.head,R);assert.ok(x.maintenance)},...overrides});
}
test("97 manifest, ten reviewed D1 batches, HOTFIX29, Pages then reopen",async t=>{
 const x=fixture();t.after(()=>x.db.close());
 assert.equal(prepared.modules.length,89);
 assert.equal((await run(x)).status,"applied");
 assert.deepEqual(x.writes,["lock","settings","enter","checkpoint",...Array(10).fill("sql"),"upload","publish","exit","open"]);
 assert.equal((await x.writerBarrier.status()).owner,null);
 assert.equal(x.rows("PRAGMA integrity_check")[0].integrity_check,"ok");
});
for(const fault of ["settings-readback","probe","writer-active","checkpoint-readback","upload","publish","pages","exit","open"]){
 test("stop without retry at "+fault,async t=>{
  const x=fixture(fault);t.after(()=>x.db.close());
  await assert.rejects(run(x));
  const late=["upload","publish","pages","exit","open"].includes(fault);
  assert.equal(x.writes.filter(s=>s==="sql").length,late?10:0);
  assert.equal(x.writes.includes("open"),fault==="open");
  assert.equal(x.writes.includes("exit"),["exit","open"].includes(fault));
  if(late)assert.equal((await x.writerBarrier.status()).owner,runId);
 });
}
test("stale PLAN, wrong manifest or CI, no proof, unverified public content",async t=>{
 for(const overrides of [{plan:{...plan(),files:96}},{plan:{...plan(),checkedAt:"2020-01-01"}},{certify:async()=>({...ci,attempt:2})},
  {authorize:async()=>{throw Error("proof")}}]){
  const x=fixture();t.after(()=>x.db.close());
  await assert.rejects(run(x,overrides));assert.deepEqual(x.writes,[]);
 }
 const x=fixture();t.after(()=>x.db.close());await assert.rejects(run(x,{verifyPages:async()=>{throw Error("CDN")}}),/CDN/);
 assert.equal(x.writes.at(-1),"publish");assert.equal(x.maintenance,true);
});

import {review97,identify97,recover97,held97,authenticate97} from "../../scripts/consolidated-0123-recovery.mjs";
function incident(x){
 return {prepared,database:id,control:controlId,records:x.records(),worker:x.worker,d1:x.d1,readHealth:x.readHealth,
  refs:async()=>x.head,probeBlocked:async()=>x.maintenance,verifyPages:async()=>assert.equal(x.head,R),
  barrier:{held:async()=>{const s=await x.writerBarrier.status();assert.equal(s.owner,runId);return {owner:runId,epoch:s.epoch,items:"pinned"};},
   open:proof=>x.writerBarrier.open(proof)}};
}
for(let i=1;i<=10;i++){
 test("ambiguous response after "+(113+i)+" is classified without replay",async t=>{
  const x=fixture("commit-"+i);t.after(()=>x.db.close());
  await assert.rejects(run(x),/ambiguous commit/);
  const before=[...x.writes],ctx=incident(x);
  assert.equal(before.filter(s=>s==="sql").length,i);
  assert.equal(before.at(-1),"sql");
  const {summary}=await review97(ctx);
  assert.equal(summary.schema,113+i);assert.equal(summary.action,"hold");
  assert.equal(JSON.stringify(summary).includes(bookmark),false);
  await assert.rejects(recover97(ctx,{fingerprint:summary.fingerprint}),/REVIEW_REQUIRED/);
  assert.deepEqual(x.writes,before);
  assert.ok(x.maintenance);
 });
}
test("mismatched run, bad key, corrupted checkpoint, unknown schema, wrong owner and unpinned retained rows",async t=>{
 const x=fixture("upload");t.after(()=>x.db.close());await assert.rejects(run(x));
 const r=x.records();
 for(const change of [{key:"de".repeat(32)},{runId:"234"},{checkpoint:{...r.checkpoint,tag:"0".repeat(32)}}]){
  assert.throws(()=>authenticate97({...r,...change},prepared.plan,id));
 }
 x.db.exec("CREATE TABLE unrelated(id INTEGER)");
 assert.throws(()=>identify97(prepared.plan,x.rows(schemaSql)),/UNKNOWN_SCHEMA/);
 assert.throws(()=>held97({owner:"222"},runId),/NOT_DRAINED/);
 assert.throws(()=>held97({owner:runId,epoch:3,retained:8,total:8,items:"[]"},runId),/RETAINED/);
});
test("post-publication incident requires fresh evidence and explicit exit",async t=>{
 const x=fixture("pages");t.after(()=>x.db.close());await assert.rejects(run(x),/pages failure/);
 const ctx=incident(x),{summary}=await review97(ctx);
 assert.equal(summary.action,"restore-controls-and-open");
 const restore=body=>x.worker(wp+"/settings",{method:"PATCH",body});
 const options={restore,fingerprint:summary.fingerprint,authorize:async()=>{}};
 await assert.rejects(recover97(ctx,{...options,fingerprint:"stale"}),/REVIEW_REQUIRED/);
 await assert.rejects(recover97(ctx,{...options,authorize:async()=>{throw Error("not approved")}}),/not approved/);
 await assert.rejects(recover97({...ctx,verifyPages:async()=>{throw Error("not published")}},options),/not published/);
 assert.equal(x.writes.at(-1),"publish");
 assert.equal((await recover97(ctx,options)).status,"reopened");
 assert.deepEqual(x.writes.slice(-2),["exit","open"]);assert.equal(x.maintenance,false);
 await assert.rejects(recover97(ctx,options));assert.equal(x.writes.filter(s=>s==="open").length,1);
});
test("failure before first DDL can restore only confirmed HOTFIX27 on 0113",async t=>{
 const x=fixture("sql");t.after(()=>x.db.close());await assert.rejects(run(x));
 const ctx=incident(x),{summary}=await review97(ctx);
 assert.equal(summary.schema,113);assert.equal(summary.main,B);
 const result=await recover97(ctx,{fingerprint:summary.fingerprint,authorize:async()=>{},restore:body=>x.worker(wp+"/settings",{method:"PATCH",body})});
 assert.equal(result.revision,"renewal-hotfix27");assert.equal(x.head,B);
 assert.deepEqual(x.writes.slice(-2),["exit","open"]);
});
test("old assets, missing version and unrelated overlay rejected",async()=>{
 const v="a".repeat(24);
 const read=async p=>p==="/"?"assets/js/pages.js?v="+v:p.endsWith(v)&&p.includes("pages.js")?'import("./streaming.mjs?v='+v+'")':"style";
 const source=(_,p)=>p.endsWith(".js")?'import("./streaming.mjs")':"style";
 await verifyAssets(read,source);
 await assert.rejects(verifyAssets(async()=>"old",source),/PAGES_STAMP/);
 await assert.rejects(verifyAssets(read,()=>"wrong"),/PAGES_CONTENT/);
 assert.throws(()=>checkOverlay(sha(1),sha(2),sha(3),()=>"wrong"),/PARENTS/);
});

import {admission,evidence} from "../../scripts/consolidated-0123-runner.mjs";
import {workflow} from "../../scripts/consolidated-0123-apply.mjs";
const owner="rinseishirasu",repo=owner+"/poppoo-official";
const env={PHASE:"apply",BASE:sha(1),CANDIDATE:sha(2),SOURCE:"4567.1",GITHUB_SHA:sha(1),RUNNER_SHA:sha(3),
 GITHUB_ACTIONS:"true",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",GITHUB_REPOSITORY:repo,
 GITHUB_REPOSITORY_ID:"1467589467",GITHUB_RUN_ATTEMPT:"1",GITHUB_WORKFLOW_REF:repo+"/"+workflow+"@refs/heads/main",
 GITHUB_ACTOR:owner,GITHUB_TRIGGERING_ACTOR:owner,GITHUB_RUN_ID:"111",DB_RELEASE_ENABLED:"true",PAUSED:"true",
 PROOF:"222",CONFIRM:"apply 0123 "+sha(2)};
test("main dispatch, fresh proof and explicit approval required",()=>{
 admission(env);
 for(const change of [{GITHUB_TRIGGERING_ACTOR:"other"},{GITHUB_REF:"refs/heads/dev"},{GITHUB_RUN_ATTEMPT:"2"},
  {GITHUB_SHA:sha(2)},{GITHUB_EVENT_NAME:"push"},{CANDIDATE:R},{PAUSED:"false"},{DB_RELEASE_ENABLED:"false"},
  {PROOF:"111"},{PHASE:"preflight"},{SOURCE:"4567"},{CONFIRM:"apply"},{PHASE:"recovery-exit",SOURCE:"333"}]){
  assert.throws(()=>admission({...env,...change}));
 }
 admission({...env,PHASE:"preflight",DB_RELEASE_ENABLED:""});
 admission({...env,PHASE:"recovery-exit",SOURCE:"333",GITHUB_SHA:sha(2),REVIEW:"a".repeat(64),CONFIRM:"recovery-exit 0123 "+sha(2)});
});
test("a run from another candidate, rerun, missing step or old approval is refused",async()=>{
 const actor={login:owner};
 const run={id:222,path:workflow,repository:{full_name:repo},event:"workflow_dispatch",head_sha:sha(1),head_branch:"main",
  run_attempt:1,actor,triggering_actor:actor,status:"completed",conclusion:"success",updated_at:new Date().toISOString()};
 const job={run_id:222,run_attempt:1,name:"preflight / "+sha(2)+" / 4567.1",status:"completed",conclusion:"success",
  steps:[{name:"Run fixed profile",conclusion:"success"}]};
 const check=(r={},j={})=>evidence(async p=>p.endsWith("/jobs")?{jobs:[{...job,...j}]}:{...run,...r},"222","preflight",sha(1),sha(2),"4567.1");
 await check();
 for(const change of [{head_sha:R},{run_attempt:2},{actor:{login:"other"}},{updated_at:"2020-01-01"},{conclusion:"failure"}])
  await assert.rejects(check(change));
 await assert.rejects(check({},{steps:[]}));await assert.rejects(check({},{name:"preflight / "+R+" / 4567.1"}));
});
test("open-only recovery never repeats a completed Worker transition",async t=>{
 const x=fixture("open");t.after(()=>x.db.close());await assert.rejects(run(x),/fixture:open/);
 const ctx=incident(x),{summary}=await review97(ctx);
 assert.equal(summary.action,"open-only");
 await assert.rejects(recover97(ctx,{fingerprint:summary.fingerprint,authorize:async()=>{},restore:()=>assert.fail()}),/fixture:open/);
 assert.equal(x.writes.filter(s=>s==="exit").length,1);
});
test("missing recovery checkpoint or altered database cannot release a held barrier",async t=>{
 const x=fixture("sql");t.after(()=>x.db.close());await assert.rejects(run(x));
 const ctx=incident(x);delete ctx.records.checkpoint;
 assert.equal((await review97(ctx)).summary.action,"hold");
 await assert.rejects(review97({...ctx,database:controlId}),/RECORD_CONTEXT/);
 assert.equal(x.writes.at(-1),"sql");
});

import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {barrierSchema} from "../db-release-barrier.mjs";
import {strictControls} from "../../scripts/db-release-execute.mjs";
import {healthy} from "../../scripts/consolidated-0123-recovery.mjs";
import {source} from "../../scripts/release-renewal.mjs";

// Run real /health and gate handlers only in this offline test process.
function binding(db){
 const wrap={withSession:mode=>{assert.equal(mode,"first-primary");return wrap},prepare(sql){
  const q=db.prepare(sql);
  let args=[];
  return {bind(...a){args=a;return this},all:async()=>({success:true,results:q.all(...args)}),first:async()=>q.get(...args)};
 }};
 return wrap;
}
for(const [ref,revision] of [[B,prepared.baseRevision],[R,prepared.targetRevision]]){
 test("actual "+revision+" health with writer gate held, both control states",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"release97-")),x=fixture(),control=new DatabaseSync(":memory:");
  t.after(()=>{control.close();x.db.close();rmSync(dir,{recursive:true,force:true})});
  for(const sql of barrierSchema)control.exec(sql);
  control.exec("UPDATE release_barrier SET owner='123',epoch=3");
  if(ref===R)for(const m of prepared.migrations)x.db.exec(m.sql);
  writeFileSync(join(dir,"package.json"),'{"type":"module"}');
  for(const name of ["index.js","db-release-barrier.mjs"])writeFileSync(join(dir,name),source(ref,"portal-worker/"+name));
  const {default:worker}=await import(pathToFileURL(join(dir,"index.js")).href);
  const environment={DB:binding(x.db),RELEASE_CONTROL_DB:binding(control),PASSWORD_PEPPER:"b".repeat(64),
   PORTAL_OFFICIAL_PROJECTS_ENABLED:"true",PORTAL_SCHEDULED_PUBLICATION_ENABLED:"true",GITHUB_PUBLISH_TOKEN:"fixture"};
  const controls={...normal,PORTAL_DISCORD_ENABLED:"false"};
  const get=(path,mode)=>worker.fetch(new Request("https://test.invalid"+path),{...environment,...mode},{});
  for(const path of ["/","/admin","/cms/events","/account"]){
   const response=await get(path,strictControls);
   assert.equal(response.status,503);assert.equal((await response.json()).dbReleaseGateActive,true);
  }
  for(const strict of [true,false]){
   const response=await get("/health",strict?strictControls:controls),h=await response.json();
   assert.equal(response.status,200);
   assert.equal(h.hotfixRevision,revision);assert.equal(h.dbReleaseTrackingClosed,true);
   assert.equal(h.stage,strict?"release-validation":"production");
   assert.equal(healthy(h,revision,strict,controls),true);
   assert.equal(healthy({...h,stage:"unknown"},revision,strict,controls),false);
   if(ref===R)assert.equal(healthy({...h,socialLinkConfigured:true},revision,strict,controls),false);
  }
 });
}

import {makeTransports} from "../../scripts/db-release-adapter.mjs";
import {verifyRecoveryAccess} from "../../scripts/db-release-recovery.mjs";
import {recoveryBarrier} from "../../scripts/consolidated-0123-recovery.mjs";
import {retainedControlSql} from "../../scripts/db-release-control.mjs";

test("wire protocol uses separate credentials and only the ordered 35 SQL statements",async t=>{
 const x=fixture("limit-valid");t.after(()=>x.db.close());
 const account="a".repeat(32),prefix="/client/v4/accounts/"+account,requests=[];
 let count=0;
 t.mock.method(globalThis,"fetch",async(url,o)=>{
  const {origin,pathname,search}=new URL(url),p=pathname+search,token=o.headers.Authorization;
  const body=typeof o.body==="string"?JSON.parse(o.body):o.body;
  const options={body,method:o.method==="GET"?undefined:o.method};
  if(o.method!=="GET"&&(o.method!=="POST"||body?.batch||p.endsWith("/git/refs")))requests.push(o.method+" "+pathname);
  if(origin==="https://api.github.com"){
   if(p.startsWith("/repos/"+repo+"/")){
    assert.equal(token,"Bearer repository");
    return Response.json(await x.gh(p.slice(("/repos/"+repo).length),options));
   }
   assert.equal(token,"Bearer recovery");assert.ok(p.startsWith("/repos/rinseishirasu/poppoo-release-recovery"));
   const r=await x.recovery(p,options);
   if(r.id===repoId)r.permissions={push:true};
   return Response.json(r);
  }
  assert.equal(origin,"https://api.cloudflare.com");assert.ok(p.startsWith(prefix));
  const path=p.slice(prefix.length);
  assert.equal(token,path.startsWith(wp)?"Bearer worker":"Bearer database");
  if(body?.batch)count+=body.batch.length;
  const result=await (path.startsWith(wp)?x.worker:x.d1)(path,options);
  return Response.json({success:true,result});
 });
 const transport=makeTransports({account,workerToken:"worker",d1Token:"database",githubToken:"repository",recoveryToken:"recovery",
  prepared,database:id,runId,ledger:"absent"});
 await verifyRecoveryAccess({key,repositoryId:repoId,gh:transport.recovery});
 const io=await createDbAdapter({...prepared,retainedControl:true,ledger:"absent",database:id,controlDatabase:controlId,runId,key,
  repositoryId:repoId,transport,readHealth:x.readHealth,probeBlocked:async()=>x.maintenance,writerBarrier:x.writerBarrier,log:()=>{}});
 assert.equal((await run(x,{io})).status,"applied");
 assert.equal(count,35);
 assert.equal(requests.filter(s=>s.startsWith("PATCH ")).length,3);
 assert.equal(requests.filter(s=>s.startsWith("PUT ")).length,3);
 assert.throws(()=>transport.gh("/git/refs/heads/main",{method:"PATCH",body:{sha:R,force:false}}),/PUBLISH/);
 assert.throws(()=>transport.d1(dp+"/query",{method:"POST",body:{batch:[]}}),/BATCH_STAGE/);
});
test("recovery cannot issue a control UPDATE without a primary pinned eight-row proof",async()=>{
 for(const [owner,total,primary] of [["999",8,true],[runId,9,true],[runId,8,false],[runId,8,true]]){
  const calls=[];
  const b=recoveryBarrier({checkTarget:async()=>{},control:controlId,owner:runId,cf:async(p,o)=>{
   calls.push(o.body.sql);
   return [{success:true,meta:{served_by_primary:primary},results:[{epoch:3,owner,retained:8,total,items:"[]"}]}];
  }});
  await assert.rejects(b.open({owner:runId,epoch:3,items:"[]"}));
  assert.deepEqual(calls,[retainedControlSql.status]);
 }
});
