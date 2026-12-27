// No network, GitHub token, production DB, secrets or writes in this suite.
import {test,mock} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {schemaSql} from "./release-renewal.mjs";
import {original,reviewed,refreshFrom,siteBase,priorRelease,previousCandidate,siteReviewed,sitePaths,reviewedFiles,published,branch,controls,assertBootstrap,applicationScope,requireGreen,certify} from "./consolidated-0123-scope.mjs";
import * as real from "./db-release-control.mjs";
globalThis.fetch=async()=>{throw Error("Unexpected connection")};
// Only the isolated test process substitutes a synthetic retention result.
// The live module has no pin override. Its real SQL gate is tested below.
mock.module("./db-release-control.mjs",{namedExports:{...real,inspectFifthRetainedEight:async({cf})=>cf("synthetic")}});
const {assertInvocation,makeReaders,inspectZone,checkSettings,inspectPlan}=await import("./consolidated-production-plan.mjs");
const base="1".repeat(40),candidate="2".repeat(40),account="3".repeat(32),zoneId="4".repeat(32);
const database="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",control="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const repo="rinseishirasu/poppoo-official";
const env={GITHUB_ACTIONS:"true",GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:"1467589467",GITHUB_REF:"refs/heads/main",
 GITHUB_WORKFLOW_REF:repo+"/.github/workflows/production-consolidated-plan.yml@refs/heads/main",
 GITHUB_ACTOR:"rinseishirasu",GITHUB_TRIGGERING_ACTOR:"rinseishirasu",GITHUB_RUN_ATTEMPT:"1",GITHUB_RUN_ID:"123",
 GITHUB_EVENT_NAME:"push",PLAN_BEFORE:refreshFrom,PLAN_CANDIDATE:candidate,GITHUB_SHA:base,
 GITHUB_TOKEN:"github-test",CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:"cloudflare-test",POPPOO_D1_DATABASE_ID:database,POPPOO_RELEASE_CONTROL_DB_ID:control};
const controlFiles=controls.map(p=>":100644 100644 "+"3".repeat(40)+" "+base+" M\t"+p).join("\n");
test("only trusted main, its single bootstrap push or a fresh manual PLAN",()=>{
 assertInvocation(env);assertInvocation({...env,GITHUB_EVENT_NAME:"workflow_dispatch",PLAN_BEFORE:undefined});
 for(const patch of [{PLAN_CANDIDATE:priorRelease},{GITHUB_SHA:siteBase},{PLAN_CANDIDATE:siteReviewed},{PLAN_CANDIDATE:previousCandidate},{GITHUB_RUN_ATTEMPT:"2"},{GITHUB_EVENT_NAME:"pull_request"},{PLAN_BEFORE:original},{PLAN_BEFORE:reviewed},{GITHUB_REF:"refs/heads/"+branch},
  {GITHUB_SHA:original},{GITHUB_SHA:refreshFrom},{GITHUB_REPOSITORY_ID:"1"},{GITHUB_WORKFLOW_REF:"another.yml"},{GITHUB_ACTOR:"other"},
  {GITHUB_TRIGGERING_ACTOR:"other"},{PLAN_CANDIDATE:"HEAD"},{DB_RELEASE_ENABLED:"true"},{DB_D1_TOKEN:"example"}])
  assert.throws(()=>assertInvocation({...env,...patch}),/C123_/);
});
function fixtureRead(fault=""){
 return (cmd,...args)=>{
  if(cmd==="show")return args.at(-1)===base?(fault==="stale"?original:refreshFrom):
   (fault==="old-parent"?previousCandidate:priorRelease)+" "+base+(fault==="missing-site"?"":" "+siteReviewed);
  if(cmd==="merge-base")return args[0];
  if(cmd==="ls-tree"){
   const path=args.at(-1),sha=fault===args[0]+":"+path?"0".repeat(40):published[path];
   return "100644 blob "+sha+"\t"+path;
  }
  if(cmd==="diff"&&args.at(-1)===base)return fault==="extra"?controlFiles.replace(controls[0],"data/schedule.json"):
   fault==="mode"?controlFiles.replace("100644","100755"):controlFiles;
  if(cmd==="diff")return args.at(-1)===siteReviewed?"before":"changed";
  throw Error("Unexpected read");
 };
}
test("only the five PLAN files on the pinned main, with the reviewed application unchanged",()=>{
 assertBootstrap(base,fixtureRead());
 for(const [fault,error] of [["stale",/C123_BASE/],["extra",/CONTROL_FILES/],["mode",/CONTROL_MODE/]])
  assert.throws(()=>assertBootstrap(base,fixtureRead(fault)),error);
 assert.throws(()=>applicationScope(base,candidate,fixtureRead()),/APPLICATION_DRIFT/);
 for(const fault of ["old-parent","missing-site"])assert.throws(()=>applicationScope(base,candidate,fixtureRead(fault)),/PARENTS/);
 assert.throws(()=>applicationScope(refreshFrom,siteReviewed,fixtureRead()),/C123_BASE/);
});
test("neither side may replace the current schedules, member data, share pages or sitemap",()=>{
 assert.equal(Object.keys(published).length,5);
 for(const ref of [base,candidate])for(const path of Object.keys(published)){
  assert.throws(()=>applicationScope(base,candidate,fixtureRead(ref+":"+path)),/C123_PUBLISHED_DATA/);
 }
});
test("combined scope fixes the original 82 and exactly 15 public site changes, including the empty catalogue",()=>{
 const row=(path,sha="3".repeat(40),add=false)=>":"+(add?"000000":"100644")+" 100644 "+
  (add?"0":"1").repeat(40)+" "+sha+" "+(add?"A":"M")+"\t"+path;
 const core=Array.from({length:82},(_,i)=>row((i<67?"portal-worker/":"scripts/")+i+".mjs"));
 const hp=sitePaths.map(p=>p==="data/showcase.json"?row(p,"fe51488c7066f6687ef680d6bfaa4f7768ef205c",true):row(p));
 const list=arr=>[...arr].sort((a,b)=>a.split("\t")[1].localeCompare(b.split("\t")[1])).join("\n");
 const check=(a=core,b=hp,expected=hp)=>reviewedFiles(list([...a,...b]),list(core),list(expected));
 assert.equal(check().length,97);
 const addedPaths=["assets/js/admin.js","scripts/check-renewal-responsive.mjs"];
 const previousSite=hp.filter(line=>!addedPaths.includes(line.split("\t")[1]));
 assert.equal(previousSite.length,13);
 assert.throws(()=>check(core,previousSite),/SCOPE/);
 for(const path of [...addedPaths,"assets/js/pages.js","assets/css/appearance.css","docs/public-hp-catalog.md","scripts/check-renewal-browser.mjs"]){
  const changed=hp.map(s=>s.endsWith("\t"+path)?s.replace("3".repeat(40),"9".repeat(40)):s);
  assert.throws(()=>check(core,changed),/SITE_DRIFT/);
 }
 assert.throws(()=>check(core,[]),/SCOPE/);
 assert.throws(()=>check([...core,core[0]]),/SCOPE/);
 assert.throws(()=>check(core,hp.map(s=>s.replace("about.html","unexpected.html"))),/SCOPE/);
 assert.throws(()=>check(core.map(s=>s.replace("3".repeat(40),"4".repeat(40)))),/APPLICATION_DRIFT/);
 assert.throws(()=>check(core,hp.map(s=>s.replace("1".repeat(40),"2".repeat(40)))),/SITE_DRIFT/);
 assert.throws(()=>check(core,hp.map(s=>s.replace("100644","100755"))),/FILE_MODE/);
 const filled=hp.map(s=>s.replace("fe51488c7066f6687ef680d6bfaa4f7768ef205c","9".repeat(40)));
 assert.throws(()=>check(core,filled,filled),/CATALOG/);
 assert.throws(()=>applicationScope(siteBase,previousCandidate,fixtureRead()),/REVIEW/);
});
test("only fixed D1 reads, inventory and refs are reachable",async()=>{
 const calls=[],r=makeReaders(env,base,candidate,(...args)=>calls.push(args));
 const root="/d1/database/"+database,cp="/d1/database/"+control,worker="/workers/scripts/poppoo-member-portal/settings";
 const post=sql=>({method:"POST",body:{sql}});
 r.db(root+"/query",post(schemaSql));r.controlRead(cp+"/query",post(real.retainedControlSql.status));r.worker(worker);r.gh("/git/ref/heads/main");
 for(const f of [()=>r.db(root+"/query",post("SELECT 1")),()=>r.db(cp+"/query",post(schemaSql)),
  ()=>r.db(root+"/query",{method:"POST",body:{batch:[]}}),()=>r.db(worker,{method:"PATCH"}),
  ()=>r.controlRead(cp+"/query",post(real.retainedControlSql.open)),()=>r.controlRead(cp+"/query",post(real.retainedControlSql.close)),
  ()=>r.controlRead(root+"/query",post(schemaSql)),()=>r.controlRead(cp+"/query",{method:"POST",body:{sql:schemaSql,params:[]}}),
  ()=>r.worker(worker,{method:"PUT"}),()=>r.worker("/other"),()=>r.gh("/git/ref/heads/main",{method:"POST"}),()=>r.gh("/issues")])
  assert.throws(f,/DB_|C123_/);
 assert.equal(calls.length,4);
 assert.throws(()=>makeReaders({...env,POPPOO_RELEASE_CONTROL_DB_ID:database},base,candidate,()=>{}),/CREDENTIALS/);
 assert.equal(r.recovery,undefined);
});
const run={id:10,run_number:1061,run_attempt:1,workflow_id:440725654,path:".github/workflows/integrated-check.yml",head_sha:candidate,head_branch:branch,event:"push",status:"completed",conclusion:"success"};
const jobs=["test","mobile-media","change-scope","public-browser","cache-build","public-browser-render","chromium-media"].map(name=>({name,run_id:10,run_attempt:1,conclusion:"success",status:"completed"}));
const scope={plan:{base,candidate,baselineVersion:113,targetVersion:123},branch,files:[{path:"file",status:"A"}],migrations:[]};
function remote(fault){
 return async p=>{
  if(p==="/git/ref/heads/main")return {object:{sha:fault==="drift"?original:base}};
  if(p==="/git/ref/heads/"+branch)return {object:{sha:candidate}};
  if(p==="/compare/"+base+"..."+candidate)return {ahead_by:2,behind_by:0,merge_base_commit:{sha:base},files:[{filename:"file",status:"added"}]};
  if(p.startsWith("/actions/workflows/integrated-check.yml/"))return {workflow_runs:[run,{...run,run_number:1064,head_branch:"other"},
   ...(fault==="newer"?[{...run,run_number:1063,conclusion:null,status:"in_progress"}]:[])]};
  if(p==="/actions/runs/10/jobs")return {jobs};
  throw Error("unrecognized GitHub read");
 };
}
test("latest dedicated push needs the same run attempt and all seven successful jobs",async()=>{
 assert.deepEqual(await certify(remote(),scope),{ci:1061,run:10,attempt:1});
 await assert.rejects(certify(remote("newer"),scope),/CI_NOT_GREEN/);
 await assert.rejects(certify(remote("drift"),scope),/REFS_CHANGED/);
 for(const bad of [jobs.slice(1),[...jobs,jobs[0]],jobs.map(x=>({...x,run_attempt:2})),jobs.map(x=>({...x,run_id:20}))])
  assert.throws(()=>requireGreen(run,bad,candidate),/CI_JOBS/);
});
const z={name:"poppoo.jp",id:zoneId,status:"active",account:{id:account},paused:false};
test("zone observations are scoped, redacted and separate from the workers.dev host",async()=>{
 const calls=[];
 const result=await inspectZone(account,async path=>{
  calls.push(path);
  if(path.startsWith("/zones?"))return [z];
  assert.ok(path.startsWith("/zones/"+zoneId+"/"));
  if(path.includes("/dns_records?"))return [{type:"A",name:z.name,proxied:false,content:"never-print"}];
  if(path.endsWith("bot_management"))return {fight_mode:false};
  if(path.includes("custom"))throw Error("C123_ZONE_HTTP_403");
  if(path.includes("ratelimit"))throw Error("C123_ZONE_HTTP_404");
  return {phase:"http_request_firewall_managed",rules:[{action:"execute",enabled:true,expression:"never-print"}]};
 });
 assert.deepEqual(result,{zone:"active",managed:"enabled-rules",custom:"unreadable",rate:"unknown",proxy:"dns-only",bot:"fight-mode-off"});
 assert.equal(calls.length,6);
 const wrong=await inspectZone(account,async()=>[{...z,name:"other"}]);assert.equal(wrong.zone,"unknown");
 await assert.rejects(inspectZone(account,async()=>{throw Error("C123_ZONE_HTTP_429")}),/429/);
});
const bindings=[{name:"DB",type:"d1",id:database},{name:"RELEASE_CONTROL_DB",type:"d1",id:control},
 ...["MAINTENANCE","TEST_MODE","RECOVERY_ENABLED","PUBLICATION_ENABLED","PRODUCTION_ENABLED","DISCORD_ENABLED"].map((k,i)=>({name:"PORTAL_"+k,type:"plain_text",text:String(i>2)}))];
test("worker settings prevent accidental activation and broken rate-limit inheritance",()=>{
 const flag=name=>({type:"plain_text",name,text:"true"});
 const enabled=flag("POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED");
 const limit={type:"ratelimit",name:"POPPOO_PUBLIC_API_LIMITER",namespace_id:"10",simple:{limit:10,period:60}};
 checkSettings(bindings,control,database);checkSettings([...bindings,enabled,limit],control,database);
 for(const b of [enabled,{...limit,simple:{limit:1,period:10}},flag("POPPOO_SOCIAL_LINK_ENABLED"),flag("POPPOO_SECURITY_ADMIN_MFA_REQUIRED"),flag("POPPOO_SECURITY_TURNSTILE_ENABLED"),bindings[0]])
  assert.throws(()=>checkSettings([...bindings,b],control,database),/C123_|DB_CONTROL_/);
});
const health={stage:"production",hotfixRevision:"renewal-hotfix27",ok:true,revision:"renewal-update-rc1",schemaReady:true,featureConfigurationValid:true,
 productionEnabled:true,publicationEnabled:true,maintenanceEnabled:false,scheduledPublicationEnabled:true,auditDiffSchemaReady:true,
 passwordKdfConfigValid:true,discordEnabled:true,testModeEnabled:false,authenticationEnabled:true,dbReleaseGateVersion:1,dbReleaseTrackingVersion:1,
 dbReleaseTrackingReady:true,dbReleaseTrackingClosed:false,dbReleaseGateActive:false};
function scenario(fault){
 let epoch=2,seen=0;
 const worker=async path=>{
  if(path.endsWith("/settings"))return {bindings,compatibility_date:fault==="drift"?String(++seen):"2026-01-01"};
  if(path.endsWith("/schedules"))return {schedules:[{cron:"*/5 * * * *"}]};
  if(path.endsWith("/versions"))return {items:[{id:database}]};
  if(path.endsWith("/deployments"))return {deployments:[{versions:[{version_id:database,percentage:100}]}]};
  throw Error("unexpected path");
 };
 const db=async(path,o={})=>{
  if(path.endsWith("/settings"))return worker(path);
  if(path.endsWith("/time_travel/bookmark"))return {bookmark:fault==="bookmark"?"":"00000001-00000002-00000003-"+"1".repeat(32)};
  if(path==="/d1/database/"+database)return {uuid:database,name:"poppoo-member-portal",version:"production"};
  assert.equal(path,"/d1/database/"+database+"/query");assert.equal(o.method,"POST");
  const q=o.body.sql;assert.match(q,/^(SELECT |PRAGMA foreign_key_check$)/);
  return [{success:true,meta:{served_by_primary:fault!=="replica"},results:q.startsWith("SELECT COUNT")?[{n:fault==="reserved"&&q.includes("private_media_objects")?1:0}]:
   q.startsWith("SELECT stopped")?[{stopped:1}]:[]}];
 };
 return {scope,baseline:{version:113,schema:"[]",migrations:[]},runId:"123",readHealth:async()=>({...health,testModeEnabled:fault==="mode"}),
  read:{database,control,gh:remote(),worker,db,controlRead:async p=>{assert.equal(p,"synthetic");return {epoch:fault==="epoch"?++epoch:2,retained:8}}}};
}
test("simulated database PLAN discloses no raw records, IDs, bindings or bookmark",async()=>{
 const res=await inspectPlan(scenario());assert.equal(res.liveWrites,0);assert.equal(res.retained,8);
 assert.equal(res.bookmarkAvailable,true);assert.equal(res.applyAuthorized,false);
 for(const s of [database,control,"00000001-","bindings","PORTAL_"])assert.ok(!JSON.stringify(res).includes(s));
 for(const [f,reason] of [["epoch",/BARRIER_DRIFT/],["drift",/WORKER_DRIFT/],["replica",/COUNTS/],["bookmark",/BOOKMARK/],["mode",/HEALTH/],["reserved",/MEDIA_BUSY/]])
  await assert.rejects(inspectPlan(scenario(f)),reason);
});
test("no production credentials in safety and no deployment interface",()=>{
 const wf=readFileSync(".github/workflows/production-consolidated-plan.yml","utf8");
 const [safety,read]=wf.split("\n  read:\n");
 assert.ok(read);assert.doesNotMatch(safety,/secrets\.|environment:|write/);
 assert.match(read,/refs\/heads\/main/);assert.match(read,/production-release-plan/);
 assert.match(read,/github\.event\.before == '76606e0c165e7364843707f397998c16328b97f9'/);
 assert.doesNotMatch(wf,/production-db-release|RELEASE_GITHUB_TOKEN|DB_(?:WORKER|CONTROL|D1)_TOKEN|DB_RECOVERY|DB_RELEASE_ENABLED|: write|pull_request_target/);
 assert.equal((wf.match(/persist-credentials: false/g)||[]).length,2);
});
