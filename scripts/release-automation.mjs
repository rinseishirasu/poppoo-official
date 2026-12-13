// Hosted code-only releases: trusted main executes; candidate is read as data only.
import {openSync,closeSync,appendFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {request,health,poll,waitPublished,bindingList,bindingDigest,validateReleaseBindings,signature,schemaSql,normalHealth,ensureNotBusy,multipart,source,git} from "./release-renewal.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {baselineFromGit,verifyLedger} from "./db-release-inspect.mjs";
const REPO="rinseishirasu/poppoo-official",WORKER="poppoo-member-portal",SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,CFID=/^[a-f0-9]{32}$/;
const HF5_PIN="4f511f72da6e34e55b491addf341aed37ffcac86",HF5_BASE="07e0d9cd988e5a26af3c6ab439db83bef4de868a",HF5_BRANCH="development/renewal-hotfix5-automation";
const hf5Paths=["portal-worker/RENEWAL-RELEASE-RUNBOOK.md","portal-worker/index.js","portal-worker/media-compression.mjs","portal-worker/tests/hotfix5_runner.mjs","portal-worker/tests/media_compression.mjs","scripts/Release-Hotfix5.ps1","scripts/check-media-compression-browser.mjs","scripts/release-hotfix5.mjs"];
const controls=["PORTAL_MAINTENANCE","PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED","PORTAL_TEST_MODE","PORTAL_RECOVERY_ENABLED","PORTAL_PRODUCTION_ENABLED"];
export function controlSnapshot(bindings){return Object.fromEntries(controls.map(k=>{const b=bindings.find(x=>x.name===k);demand(b?.type==="plain_text"&&["true","false"].includes(b.text),"CONTROL_BINDING_MISSING");return [k,b.text]}));}
export function assertSettingsSame(before,after){demand(before.length===after.length&&bindingDigest(before)===bindingDigest(after)&&JSON.stringify(controlSnapshot(before))===JSON.stringify(controlSnapshot(after)),"HOTFIX_BINDINGS_CHANGED");}
const demand=(c,e)=>{if(!c)throw Error(e)};
export function revision(index){
 const matches=[...index.matchAll(/hotfixRevision:"renewal-hotfix([1-9][0-9]{0,3})"/g)];
 demand(matches.length===1,"RELEASE_REVISION_INVALID");return Number(matches[0][1]);
}
export function gatePresent(index){return index.includes("dbReleaseGateVersion:1")&&index.includes("if(dbGate&&!dbReleaseHealthRequest(request))")&&index.includes("if(dbReleaseGateActive(env))return;");}
export function trackingPresent(index){return index.includes("dbReleaseTrackingVersion:1")&&index.includes("dbReleaseTrack(env,");}
export function gateHealthMatches(h,required){return !required||(h.dbReleaseGateVersion===1&&h.dbReleaseGateActive===false);}
export function trackingHealthMatches(h,bindings,required){
 const tracked=bindings.filter(b=>b.name==="RELEASE_CONTROL_DB");
 // Prior bootstrap with no binding remains supported; a configured binding
 // must be unique, distinct from business D1, and healthy/open.
 if(!tracked.length)return true;
 const db=bindings.filter(b=>b.name==="DB");
 return required&&tracked.length===1&&db.length===1&&tracked[0].type==="d1"&&db[0].type==="d1"&&UUID.test(tracked[0].id||"")&&UUID.test(db[0].id||"")&&tracked[0].id!==db[0].id&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false;
}
export async function verifyCodeOnlySchema({baseline,rows,expectedLedger}){
 demand(Number.isInteger(baseline?.version)&&baseline.version>=96&&baseline.migrations?.length===baseline.version&&typeof baseline.schema==="string","HOTFIX_BASELINE_INVALID");
 demand(signature(await rows(schemaSql))===baseline.schema&&(await rows("PRAGMA foreign_key_check")).length===0&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"HOTFIX_DB_NOT_READY");
 const table=await rows("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'");
 const ledger=verifyLedger(baseline.migrations,table,table.length?await rows("SELECT name FROM d1_migrations ORDER BY name"):null);
 demand(expectedLedger===undefined||ledger===expectedLedger,"HOTFIX_LEDGER_CHANGED");return ledger;
}
export function verifyCandidate(files,oldIndex,newIndex){
 const old=revision(oldIndex),next=revision(newIndex);
 demand(next>old,"RELEASE_REVISION_NOT_ADVANCING");
 demand(!oldIndex.includes("dbReleaseGateVersion:1")||gatePresent(newIndex),"RELEASE_DB_GATE_REMOVED");
 demand(!trackingPresent(oldIndex)||trackingPresent(newIndex),"RELEASE_DB_TRACKING_REMOVED");
 const special=old===2&&next===5;
 if(special){demand(Array.isArray(files)&&files.length===hf5Paths.length&&new Set(files.map(f=>f.filename)).size===hf5Paths.length&&files.every(f=>hf5Paths.includes(f.filename)&&["added","modified"].includes(f.status)),"RELEASE_HF5_SCOPE");return {previous:"renewal-hotfix2",target:"renewal-hotfix5",branch:HF5_BRANCH};}
 const allowed=p=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs|tests\/[a-zA-Z0-9_-]+\.(?:mjs|py)|RENEWAL-RELEASE-RUNBOOK\.md)$/.test(p);
 demand(Array.isArray(files)&&files.length>0&&files.length<=100&&new Set(files.map(f=>f.filename)).size===files.length&&files.every(f=>allowed(f.filename)&&["added","modified"].includes(f.status))&&files.some(f=>f.filename==="portal-worker/index.js"&&f.status==="modified"),"RELEASE_SCOPE_UNEXPECTED");
 return {previous:"renewal-hotfix"+old,target:"renewal-hotfix"+next,branch:"development/renewal-hotfix"+next};
}
export function verifyPinnedHotfix5(base,sha,read=source){
 for(const path of hf5Paths){
  let expected=read(HF5_PIN,path);
  if(path==="scripts/release-hotfix5.mjs")expected=expected.replace('const BASE="'+HF5_BASE+'"','const BASE="'+base+'"').replace('r.head_branch==="development/renewal-hotfix5"','r.head_branch==="'+HF5_BRANCH+'"');
  demand(read(sha,path)===expected,"RELEASE_HF5_PIN_MISMATCH");
 }
}
export function validateInvocation({sha,base,mode,paused,enabled,attempt,ref,actor,trigger,actions,event,repository}){
 demand(actions==="true"&&event==="workflow_dispatch"&&repository===REPO&&ref==="refs/heads/main"&&actor==="rinseishirasu"&&trigger===actor&&attempt==="1","RELEASE_TRUSTED_MANUAL_MAIN_ONLY");
 demand(SHA.test(base||"")&&["verify","plan","apply"].includes(mode)&&(mode==="verify"?sha==="":SHA.test(sha||"")&&sha!==base),"RELEASE_USAGE");
 demand(mode!=="apply"||(paused==="true"&&enabled==="true"),"RELEASE_APPLY_NOT_ENABLED_OR_WRITERS_NOT_PAUSED");
}
// Both environments independently enforce the allowed API operations.
// D1 query is POST even for read-only SELECT/PRAGMA; allow only fixed reads.
const busyQueries=[
 ["publication_jobs","state='processing'"],["collab_publication_jobs","state='processing'"],
 ["event_master_jobs","state IN ('prepared','ready','applying')"],["participation_events","state='publishing'"],
 ["review_notifications","state='sending'"],["message_notifications","state='sending'"],
 ["member_communication_deliveries","state='sending'"],["communication_shared_deliveries","state='sending'"]
].map(([t,w])=>"SELECT COUNT(*) AS n FROM "+t+" WHERE "+w);
const readSql=new Set([schemaSql,"SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'","SELECT name FROM d1_migrations ORDER BY name","PRAGMA foreign_key_check","SELECT stopped FROM media_legacy_write_policy WHERE singleton=1",...busyQueries]);
export function assertRequestPolicy({mode,service,path,method="GET",body,sha,target}){
 demand(["verify","plan","apply"].includes(mode),"RELEASE_API_MODE");
 const worker="/workers/scripts/"+WORKER;
 if(service==="cf"){
  if(method==="GET"&&body===undefined&&target==="renewal-hotfix13"&&
   path.startsWith(worker+"/versions/f7fae51b-")&&UUID.test(path.slice((worker+"/versions/").length)))return;
  if(method==="GET"&&([worker+"/settings",worker+"/versions",worker+"/deployments",worker+"/schedules"].includes(path)||/^\/d1\/database\/[a-f0-9-]{36}$/.test(path)||/^\/storage\/kv\/namespaces\/[a-f0-9]{32}$/.test(path))&&body===undefined)return;
  if(method==="POST"&&/^\/d1\/database\/[a-f0-9-]{36}\/query$/.test(path)&&body&&Object.keys(body).length===1&&readSql.has(body.sql))return;
  if(mode==="apply"&&method==="PUT"&&path===worker&&body instanceof FormData)return;
 }else if(service==="gh"){
  if(method==="GET"&&path.startsWith("/")&&!path.startsWith("//")&&body===undefined)return;
  if(mode==="apply"&&SHA.test(sha||"")&&/^renewal-hotfix[1-9][0-9]{0,3}$/.test(target||"")&&body?.sha===sha){
   if(method==="POST"&&path==="/git/refs"&&Object.keys(body).length===2&&body.ref==="refs/tags/poppoo-release-attempt/"+target)return;
   if(method==="PATCH"&&path==="/git/refs/heads/main"&&Object.keys(body).length===2&&body.force===false)return;
  }
 }
 throw Error("RELEASE_API_OPERATION_FORBIDDEN");
}
// Worker uploads and deployments have independent histories. A rollback
// redeploys an existing version. Only the reviewed RR13 A -> B -> A
// trajectory qualifies, and only before the code upload.
export function versionReader({read,release,onRollback}){
 let baseline,confirmed;
 const single=d=>{
  const parts=d?.versions;
  demand(Array.isArray(parts)&&parts.length===1&&parts[0]?.percentage===100&&UUID.test(parts[0].version_id),"WORKER_VERSION_UNCERTAIN");
  return parts[0].version_id;
 };
 return async (postUpload=false)=>{
  const [v,d]=await read();
  const history=d?.deployments,items=v?.items;
  demand(Array.isArray(history)&&Array.isArray(items)&&UUID.test(items[0]?.id),"WORKER_VERSION_UNCERTAIN");
  const active=single(history[0]),newest=items[0].id;
  const stamp=JSON.stringify([history[0].id,active,newest]);
  if(confirmed){
   demand(stamp===confirmed,"WORKER_DEPLOYMENT_DRIFT");
   return active;
  }
  if(postUpload){
   demand(baseline,"WORKER_BASELINE_REQUIRED");
   if(stamp===baseline.stamp||active!==newest)throw Error("WORKER_PROPAGATING");
   demand(!baseline.seen.has(active)&&history[0].id!==baseline.deployment,"WORKER_UPLOAD_NOT_NEW");
   confirmed=stamp;
   return active;
  }
  if(active!==newest){
   demand(release.previous==="renewal-hotfix11"&&release.target==="renewal-hotfix13"&&
    active.startsWith("f7fae51b-")&&newest.startsWith("3feb645a-"),"WORKER_UNREVIEWED_ROLLBACK");
   demand(items[1]?.id===active&&single(history[1])===newest&&single(history[2])===active,
    "WORKER_ROLLBACK_HISTORY_MISMATCH");
   const recent=history.slice(0,3);
   demand(recent.every(x=>UUID.test(x.id))&&new Set(recent.map(x=>x.id)).size===3&&
    Date.parse(recent[0].created_on)>Date.parse(recent[1].created_on)&&
    Date.parse(recent[1].created_on)>Date.parse(recent[2].created_on),"WORKER_ROLLBACK_ORDER_UNCERTAIN");
   if(!baseline)onRollback?.(active);
  }
  if(!baseline)baseline={stamp,deployment:history[0].id,seen:new Set(items.map(x=>x.id))};
  demand(stamp===baseline.stamp,"WORKER_DEPLOYMENT_DRIFT");
  return active;
 };
}
// /settings can describe the newest upload even when an older version
// serves all traffic. Compare the actual deployed snapshot, including D1,
// KV, non-control variables and secret binding names, before inheriting.
export async function resolveReleaseBindings({stored,rollback,readVersion}){
 const current=controlSnapshot(stored);
 if(!rollback)return {bindings:stored,overrides:{}};
 demand(UUID.test(rollback)&&rollback.startsWith("f7fae51b-"),"ROLLBACK_VERSION_INVALID");
 const detail=await readVersion(rollback);
 const active=detail?.resources?.bindings;
 demand(detail?.id===rollback&&Array.isArray(active),"ROLLBACK_BINDINGS_UNAVAILABLE");
 for(const list of [stored,active]){
  demand(new Set(list.map(b=>b.name)).size===list.length,"ROLLBACK_DUPLICATE_BINDING");
 }
 const deployed=controlSnapshot(active);
 demand(deployed.PORTAL_MAINTENANCE==="false"&&deployed.PORTAL_PRODUCTION_ENABLED==="true"&&
  deployed.PORTAL_PUBLICATION_ENABLED==="true"&&deployed.PORTAL_TEST_MODE==="false"&&
  deployed.PORTAL_RECOVERY_ENABLED==="false"&&["true","false"].includes(deployed.PORTAL_DISCORD_ENABLED),
  "ROLLBACK_DEPLOYED_CONTROLS_INVALID");
 // No blanket acceptance of config drift. Only the exact, reviewed
 // maintenance settings or an exact match are eligible.
 const same=controls.every(k=>current[k]===deployed[k]);
 demand(same||controls.every(k=>current[k]===strictControls[k]),"ROLLBACK_STORED_CONTROLS_DRIFT");
 const bindings=stored.map(b=>controls.includes(b.name)?{...b,text:deployed[b.name]}:b);
 assertSettingsSame(bindings,active);
 return {bindings,overrides:same?{}:deployed};
}
// Only successful uploads may enter this bounded read-only polling phase.
// Never repeat the PUT, a failed read or a split/invalid deployment.
export async function confirmUpload(latest,previous,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 for(let n=0;n<13;n++){
  try{
   const next=await latest(true);
   demand(typeof next==="string"&&next.length>0&&next!==previous,"HOTFIX_VERSION_NOT_CHANGED");
   return next;
  }catch(error){
   if(error?.message!=="WORKER_PROPAGATING"||n===12)throw error;
   await sleep(5000);
  }
 }
}
// The same transaction sequence is used in production and in isolated fault-injection tests.
export async function executeRelease({mode,sha,base,release,version,oldCron,main,candidateHead,latest,checkSettings,ensureIdle,integrity,cron,verifyHealth,createJournal,gh,cf,wp,form,waitPages}){
 demand(["verify","plan","apply"].includes(mode),"RELEASE_API_MODE");
 if(mode!=="apply")return {status:mode==="verify"?"verified":"planned"};
 const unchanged=async code=>{demand(await main()===base&&await candidateHead()===sha&&await latest()===version,code);await checkSettings();await ensureIdle();demand(await cron()===oldCron,"RELEASE_CRON_CHANGED");};
 await unchanged("HOTFIX_CONCURRENT_CHANGE");
 const log=createJournal();
 const lock="refs/tags/poppoo-release-attempt/"+release.target;
 log("RELEASE_LOCK_START",{commit:sha,base,revision:release.target});
 const locked=await gh("/git/refs",{method:"POST",body:{ref:lock,sha},label:"RELEASE_ATTEMPT_LOCK"});
 demand(locked.ref===lock&&locked.object?.sha===sha,"RELEASE_LOCK_UNCONFIRMED");
 log("RELEASE_LOCK_ACQUIRED");
 await unchanged("RELEASE_STATE_CHANGED_AFTER_LOCK");
 log("RELEASE_WORKER_UPLOAD_START",{commit:sha,base});
 await cf(wp,{method:"PUT",body:form,label:"HOTFIX_WORKER_UPLOAD"});
 const deployed=await confirmUpload(latest,version);
 await checkSettings(true);demand(await cron()===oldCron,"HOTFIX_CRON_CHANGED");
 await verifyHealth(true);log("RELEASE_WORKER_HEALTH_OK");
 demand(await main()===base&&await candidateHead()===sha&&await latest()===deployed,"HOTFIX_BEFORE_MAIN_CHANGED");
 await checkSettings(true);await ensureIdle();demand(await cron()===oldCron,"HOTFIX_CRON_CHANGED");
 log("RELEASE_MAIN_FAST_FORWARD_START");
 const pushed=await gh("/git/refs/heads/main",{method:"PATCH",body:{sha,force:false},label:"HOTFIX_MAIN"});
 demand(pushed.object?.sha===sha,"HOTFIX_MAIN_UNCONFIRMED");
 const published=await waitPages();log("RELEASE_PAGES_DEPLOYED",published);
 await checkSettings(true);await integrity();
 demand(await cron()===oldCron&&await latest()===deployed&&await main()===published.head,"HOTFIX_FINAL_STATE_CHANGED");
 await verifyHealth(false);log("RELEASE_SUCCESS");return {status:"applied",published};
}
async function run(){
 const [approved,mode,paused]=process.argv.slice(2),BASE=process.env.GITHUB_SHA,sha=mode==="verify"?BASE:approved;
 const profile=process.env.RELEASE_PROFILE||"hotfix";
 demand(["hotfix","reborn"].includes(profile)&&(mode!=="verify"||profile==="hotfix"),"RELEASE_PROFILE_INVALID");
 const classify=profile==="reborn"?verifyRebornCandidate:verifyCandidate;
 validateInvocation({sha:approved,base:BASE,mode,paused,enabled:process.env.RELEASE_ENABLED,attempt:process.env.GITHUB_RUN_ATTEMPT,ref:process.env.GITHUB_REF,actor:process.env.GITHUB_ACTOR,trigger:process.env.GITHUB_TRIGGERING_ACTOR,actions:process.env.GITHUB_ACTIONS,event:process.env.GITHUB_EVENT_NAME,repository:process.env.GITHUB_REPOSITORY});
 demand(Number(process.versions.node.split(".")[0])>=22&&git("rev-parse","HEAD")===BASE&&!git("status","--porcelain","--untracked-files=no")&&git("merge-base",BASE,sha)===BASE,"CHECKOUT_INVALID");
 let local=[],release;
 if(mode==="verify"){
  const current=revision(source(BASE,"portal-worker/index.js"));
  release={previous:"renewal-hotfix"+current,target:"renewal-hotfix"+current,branch:"main"};
 }else{
  local=git("diff","--name-status","--no-renames",BASE,sha).split("\n").map(line=>{const [status,filename,...rest]=line.split("\t");demand(!rest.length&&["A","M"].includes(status),"RELEASE_LOCAL_SCOPE");return {filename,status:status==="A"?"added":"modified"}});
 release=classify(local,source(BASE,"portal-worker/index.js"),source(sha,"portal-worker/index.js"));
 if(profile==="reborn"){
  const tree=ref=>git("ls-tree","-r",ref,"--","data","portal-worker/migrations","portal-worker/install-v1.sql","portal-worker/wrangler.toml").split("\n").filter(Boolean).map(line=>{const m=/^([0-9]{6}) (blob|commit) ([a-f0-9]{40})\t(.+)$/.exec(line);demand(m,"REBORN_TREE_INVALID");return {mode:m[1],type:m[2],sha:m[3],path:m[4]}});
  verifyRebornProtectedTrees(tree(BASE),tree(sha));
  for(const p of [".github/workflows/integrated-check.yml",".github/workflows/portal-reborn-check.yml"])demand(source(BASE,p)===source(sha,p),"REBORN_CI_DEFINITION_CHANGED");
 }
 if(release.branch===HF5_BRANCH)verifyPinnedHotfix5(BASE,sha);
 for(const f of local){const row=git("ls-tree",sha,"--",f.filename);demand(row.startsWith("100644 blob "),"RELEASE_FILE_MODE_INVALID");}
 }
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,ct=process.env.CLOUDFLARE_API_TOKEN,gt=process.env.RELEASE_GITHUB_TOKEN;
 demand(CFID.test(account||"")&&ct&&gt,"LOCAL_CREDENTIALS_REQUIRED");
 const call=(service,p,o={})=>{assertRequestPolicy({mode,service,path:p,method:o.method,body:o.body,sha,target:release.target});return service==="cf"?request("https://api.cloudflare.com/client/v4",ct,"/accounts/"+account+p,o):request("https://api.github.com",gt,"/repos/"+REPO+p,o)};
 const cf=(p,o)=>call("cf",p,o),gh=(p,o)=>call("gh",p,o),wp="/workers/scripts/"+WORKER;
 const settings=()=>cf(wp+"/settings",{label:"WORKER_SETTINGS"}),main=async()=>(await gh("/git/ref/heads/main",{label:"MAIN_REF"})).object.sha;
 let rollback;
 const latest=versionReader({release,onRollback:id=>{rollback=id;console.log("WORKER_ROLLBACK_HISTORY_CONFIRMED");},read:()=>Promise.all([
  cf(wp+"/versions",{label:"WORKER_VERSIONS"}),cf(wp+"/deployments",{label:"WORKER_DEPLOYMENTS"})
 ])});
 let ci=null;
 const candidateHead=async()=>(await gh("/git/ref/heads/"+release.branch,{label:"CANDIDATE_REF"})).object.sha;
 demand(await main()===BASE,"HOTFIX_MAIN_CHANGED");
 if(mode!=="verify"){
  if(profile==="reborn"){
  const readBundle=async name=>{
   const result=await gh("/actions/workflows/"+name+"/runs?head_sha="+sha+"&event=push&per_page=100",{label:"REBORN_CI_RUNS"});
   demand(result.total_count===result.workflow_runs?.length,"REBORN_CI_RUNS_INCOMPLETE");
   const run=selectRebornRun(result.workflow_runs,sha,".github/workflows/"+name);
   const response=await gh("/actions/runs/"+run.id+"/jobs?per_page=100",{label:"REBORN_CI_JOBS"});
   demand(response.total_count===response.jobs?.length,"REBORN_CI_JOBS_INCOMPLETE");
   return {run,jobs:response.jobs};
  };
  const portal=await readBundle("portal-reborn-check.yml"),integrated=await readBundle("integrated-check.yml");
  verifyRebornRunPair({sha,portal,integrated});ci=integrated.run;
 }else{
 const runs=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+sha+"&event=push",{label:"CI_RUNS"});
 ci=runs.workflow_runs?.find(r=>r.head_sha===sha&&r.head_branch===release.branch&&r.status==="completed"&&r.conclusion==="success");demand(ci,"HOTFIX_CI_NOT_GREEN");
 const jobs=(await gh("/actions/runs/"+ci.id+"/jobs",{label:"CI_JOBS"})).jobs;
 demand(["test","public-browser","cache-build","mobile-media"].every(n=>jobs.some(j=>j.name===n&&j.conclusion==="success")),"HOTFIX_CI_JOBS_NOT_GREEN");
 }
 demand(await main()===BASE&&await candidateHead()===sha,"HOTFIX_MAIN_CHANGED");
 const cmp=await gh("/compare/"+BASE+"..."+sha,{label:"HOTFIX_COMPARE"});demand(cmp.behind_by===0&&cmp.merge_base_commit?.sha===BASE&&cmp.ahead_by>0,"HOTFIX_ANCESTRY");classify(cmp.files,source(BASE,"portal-worker/index.js"),source(sha,"portal-worker/index.js"));demand(JSON.stringify(cmp.files.map(f=>f.filename).sort())===JSON.stringify(local.map(f=>f.filename).sort()),"RELEASE_DIFF_MISMATCH");
 demand(!git("diff","--name-only",BASE,sha,"portal-worker/migrations","portal-worker/install-v1.sql"),"HOTFIX_DB_CHANGE_FORBIDDEN");
 }
 const oldGate=gatePresent(source(BASE,"portal-worker/index.js")),targetGate=gatePresent(source(sha,"portal-worker/index.js"));
 const old=await settings(),version=await latest();
 const {bindings:b,overrides}=await resolveReleaseBindings({stored:old.bindings,rollback,
  readVersion:id=>cf(wp+"/versions/"+id,{label:"READ_ROLLBACK_VERSION"})});
 if(rollback)console.log(Object.keys(overrides).length?"ROLLBACK_MAINTENANCE_SETTINGS_CONFIRMED":"ROLLBACK_SETTINGS_MATCH");
 const h=await health(),normal=controlSnapshot(b);
 demand(normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false","HOTFIX_BASE_CONTROLS");
 demand(normalHealth(h,normal),"HOTFIX_BASE_HEALTH");
 demand(gateHealthMatches(h,oldGate),"HOTFIX_BASE_GATE");
 demand(trackingHealthMatches(h,b,trackingPresent(source(BASE,"portal-worker/index.js"))),"HOTFIX_BASE_TRACKING");
 demand(h.hotfixRevision===release.previous,"HOTFIX_BASE_REVISION");
 demand(b.some(x=>x.name==="PASSWORD_PEPPER"&&x.type==="secret_text")&&b.some(x=>x.name==="GITHUB_PUBLISH_TOKEN"&&x.type==="secret_text"),"HOTFIX_SECRETS_MISSING");
 const db=b.find(x=>x.name==="DB"&&x.type==="d1"),kv=b.find(x=>x.name==="MEDIA_KV"&&x.type==="kv_namespace");
 demand(UUID.test(db?.id||"")&&CFID.test(kv?.namespace_id||""),"HOTFIX_BINDINGS_MISSING");
 demand((await cf("/d1/database/"+db.id,{label:"DB_ID"})).name===WORKER&&(await cf("/storage/kv/namespaces/"+kv.namespace_id,{label:"KV_ID"})).id===kv.namespace_id,"HOTFIX_TARGET_MISMATCH");
 const rows=async sql=>{const r=await cf("/d1/database/"+db.id+"/query",{method:"POST",body:{sql},label:"D1_READ"});demand(Array.isArray(r)&&r.length&&r.every(x=>x.success===true),"D1_READ_FAILED");return r[0].results;};
 // Only trusted main defines the schema; candidate migration history is already required unchanged.
 const baseline=baselineFromGit(BASE),ledger=await verifyCodeOnlySchema({baseline,rows});
 const integrity=()=>verifyCodeOnlySchema({baseline,rows,expectedLedger:ledger});
 await ensureNotBusy(rows);
 const cron=async()=>{const x=(await cf(wp+"/schedules",{label:"CRON_READ"})).schedules;demand(Array.isArray(x)&&x.length>0&&x.every(c=>typeof c.cron==="string"),"HOTFIX_CRON_MISSING");return JSON.stringify(x.map(c=>c.cron).sort())};
 const oldCron=await cron(),planned=bindingList(b,overrides);validateReleaseBindings(b,planned);
 const modules=git("ls-tree","-r","--name-only",sha,"portal-worker").split("\n").filter(p=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(p));demand(modules.length>=20&&modules.includes("portal-worker/index.js"),"HOTFIX_MODULES_INCOMPLETE");
 demand(/^\d{4}-\d{2}-\d{2}$/.test(old.compatibility_date||""),"HOTFIX_METADATA_INVALID");
 const meta={main_module:"index.js",bindings:planned,compatibility_date:old.compatibility_date,compatibility_flags:old.compatibility_flags||[]};
 for(const k of ["usage_model","limits","placement","observability","logpush","tail_consumers","cache_options"])if(old[k]!==undefined&&old[k]!==null)meta[k]=old[k];
 const form=multipart("metadata",meta);for(const p of modules){const n=p.split("/").pop();form.append(n,new Blob([source(sha,p)],{type:"application/javascript+module"}),n);}
 const journal=join(process.env.RUNNER_TEMP||tmpdir(),"poppoo-release-journal.jsonl");demand(!existsSync(journal),"HOTFIX_PRIOR_ATTEMPT_REVIEW");
 demand(await main()===BASE&&await latest()===version,"RELEASE_PRECHECK_STATE_CHANGED");assertSettingsSame(old.bindings,(await settings()).bindings);demand(await cron()===oldCron,"RELEASE_CRON_CHANGED");
 console.log(mode==="verify"?"RELEASE_VERIFY_OK":"RELEASE_PRECHECK_OK",JSON.stringify({commit:sha,revision:release.target,ci:ci?.run_number??null,modules:modules.length,schemaVersion:baseline.version,ledger,migrations:0,settingsWrites:0}));
 await executeRelease({mode,sha,base:BASE,release,version,oldCron,main,candidateHead,latest,cron,integrity,gh,cf,wp,form,
  checkSettings:async uploaded=>assertSettingsSame(uploaded?b:old.bindings,(await settings()).bindings),
  ensureIdle:()=>ensureNotBusy(rows),
  verifyHealth:async retry=>{const check=async()=>{const n=await health();return normalHealth(n,normal)&&gateHealthMatches(n,targetGate)&&trackingHealthMatches(n,b,trackingPresent(source(sha,"portal-worker/index.js")))&&n.hotfixRevision===release.target};if(retry)await poll(check,"HOTFIX_HEALTH_FAILED");else demand(await check(),"HOTFIX_FINAL_HEALTH_FAILED");},
  createJournal:()=>{const fd=openSync(journal,"wx");closeSync(fd);return (step,detail={})=>{appendFileSync(journal,JSON.stringify({at:new Date().toISOString(),step,...detail})+"\n");console.log(step);};},
  waitPages:()=>waitPublished(gh,main,sha)
 });
}


// Reborn is an explicitly selected, exact-scope code release. No generic exception.
export const REBORN_BRANCH="dev/portal-reborn-01";
export const REBORN_PATHS=Object.freeze(["admin.html","assets/js/admin-navigation.js","docs/portal-reborn/01-inventory.md","docs/portal-reborn/02-design.md","docs/portal-reborn/portal-reborn-detail.html","docs/portal-reborn/portal-reborn.html","portal-worker/index.js","portal-worker/media-center.mjs","portal-worker/media-intake.mjs","portal-worker/member-home.mjs","portal-worker/streaming-recurring-ui.mjs","portal-worker/streaming-session-ui.mjs","portal-worker/tests/reborn-shell.mjs","portal-worker/tests/management_integration.mjs","portal-worker/tests/organization_integration.mjs","portal-worker/tests/regression.mjs","scripts/check-reborn-cms-navigation.mjs"]);
export function verifyRebornCandidate(files,oldIndex,newIndex){
 const old=revision(oldIndex),next=revision(newIndex);
 demand(next===old+1,"REBORN_REVISION_INVALID");
 demand(!gatePresent(oldIndex)||gatePresent(newIndex),"RELEASE_DB_GATE_REMOVED");
 demand(!trackingPresent(oldIndex)||trackingPresent(newIndex),"RELEASE_DB_TRACKING_REMOVED");
 demand(Array.isArray(files)&&files.length===REBORN_PATHS.length&&new Set(files.map(f=>f.filename)).size===files.length&&files.every(f=>REBORN_PATHS.includes(f.filename)&&["added","modified"].includes(f.status))&&files.some(f=>f.filename==="portal-worker/index.js"&&f.status==="modified"),"REBORN_SCOPE_UNEXPECTED");
 return {previous:"renewal-hotfix"+old,target:"renewal-hotfix"+next,branch:REBORN_BRANCH};
}
export function verifyRebornCI(runs,jobs,sha){
 demand(SHA.test(sha)&&Array.isArray(runs)&&Array.isArray(jobs)&&runs.some(r=>r.head_sha===sha&&r.head_branch===REBORN_BRANCH&&r.event==="push"&&r.status==="completed"&&r.conclusion==="success"),"REBORN_CI_NOT_GREEN");
 demand(jobs.some(j=>j.name==="shell"&&j.conclusion==="success"),"REBORN_CI_JOBS_NOT_GREEN");
}


export function verifyRebornProtectedTrees(before,after){
 const protect=p=>p.startsWith("data/")||p.startsWith("portal-worker/migrations/")||["portal-worker/install-v1.sql","portal-worker/wrangler.toml"].includes(p);
 const map=entries=>{
  demand(Array.isArray(entries),"REBORN_TREE_INVALID");
  const result=new Map();
  for(const e of entries){
   if(!protect(e.path))continue;
   demand(!result.has(e.path)&&e.type==="blob"&&e.mode==="100644"&&SHA.test(e.sha),"REBORN_TREE_INVALID");
   result.set(e.path,e.sha);
  }
  demand(result.has("data/schedule.json")&&result.has("portal-worker/install-v1.sql")&&result.has("portal-worker/wrangler.toml")&&[...result.keys()].some(p=>p.startsWith("portal-worker/migrations/")),"REBORN_TREE_INCOMPLETE");
  return result;
 };
 const a=map(before),b=map(after);
 demand(a.size===b.size&&[...a].every(([p,sha])=>b.get(p)===sha),"REBORN_PROTECTED_TREE_DRIFT");
}
export function verifyRebornRunPair({sha,portal,integrated}){
 demand(SHA.test(sha),"REBORN_CI_SHA_INVALID");
 const check=(bundle,path,names)=>{
  const {run,jobs}=bundle||{};
  demand(run&&Number.isSafeInteger(run.id)&&run.id>0&&run.path===path&&run.head_sha===sha&&run.head_branch===REBORN_BRANCH&&run.event==="push"&&run.status==="completed"&&run.conclusion==="success"&&Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0,"REBORN_CI_NOT_GREEN");
  demand(Array.isArray(jobs)&&jobs.every(j=>j.run_id===run.id&&j.run_attempt===run.run_attempt&&j.head_sha===sha)&&names.every(n=>jobs.filter(j=>j.name===n&&j.status==="completed"&&j.conclusion==="success").length===1&&jobs.filter(j=>j.name===n).length===1),"REBORN_CI_JOBS_NOT_GREEN");
 };
 check(portal,".github/workflows/portal-reborn-check.yml",["shell"]);
 check(integrated,".github/workflows/integrated-check.yml",["test","public-browser","cache-build","mobile-media","chromium-media","public-browser-render","change-scope"]);
 demand(portal.run.id!==integrated.run.id,"REBORN_CI_RUN_DUPLICATE");
}

export function selectRebornRun(runs,sha,path){
 demand(Array.isArray(runs)&&SHA.test(sha),"REBORN_CI_NOT_GREEN");
 const matches=runs.filter(r=>r.head_sha===sha&&r.head_branch===REBORN_BRANCH&&r.path===path&&r.event==="push");
 demand(matches.length>0&&matches.every(r=>Number.isSafeInteger(r.id)&&Number.isSafeInteger(r.run_number)&&Number.isSafeInteger(r.run_attempt)),"REBORN_CI_NOT_GREEN");
 matches.sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt);
 demand(matches[0].status==="completed"&&matches[0].conclusion==="success","REBORN_CI_NOT_GREEN");
 return matches[0];
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("RELEASE_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
