// Phase 3-D: production API adapter; no CLI or secret-bearing workflow yet.
import {attemptRef} from "./db-release-restart.mjs";
import {createHash} from "node:crypto";
import {request,bindingList,validateReleaseBindings,multipart,signature,schemaSql,ensureNotBusy,normalHealth,waitPublished,poll,bindingDigest,isPortalSender,publicLimitSnapshot} from "./release-renewal.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {assertDbRead,verifyLedger,validateBookmark} from "./db-release-inspect.mjs";
import {approvedBatches,assertExactBatch,strictControls} from "./db-release-execute.mjs";
import {assertControlBinding,waitForDrain} from "./db-release-control.mjs";
import {persistCheckpoint,persistSettings,decryptSettings} from "./db-release-recovery.mjs";
import {fifthAttemptRef,failedFourthAttempt,createFifthLockAcquirer,verifyFifthHistoricalAuthorization,verifyFifthCurrentAuthorization} from "./db-release-fifth.mjs";
const REPO="rinseishirasu/poppoo-official",RECOVERY="/repos/rinseishirasu/poppoo-release-recovery",WP="/workers/scripts/poppoo-member-portal";
const priorRun="48916716378",priorCandidate="1f0f8268e4deb0f60960fe89c802728b4a76bb01",priorMain="82135f7ec2cfdc1f4c825f919cc7142a23a78dad";
const priorPath=RECOVERY+"/contents/settings/"+priorCandidate+"/"+priorRun+".json";
// Reviewed failure #12 stopped before writer closure, bookmark and DDL.
// Keep original attempt tag; permit one distinct create-only tag.
export const mailGeneralFailedAttempt=Object.freeze({
 runId:"48959746006",base:"1b87c97e09c97b3624a9fc2a77d5804a68a21a94",
 candidate:"05dfbc07e23ba0196c73287d3b70010aa737e526",
 rollbackPrefix:"baeb88b9-",ref:"refs/tags/poppoo-db-release-attempt/0104"
});
const mailGeneralLockRead="/git/ref/tags/poppoo-db-release-attempt/0104";
const mailGeneralRunRead="/actions/runs/"+mailGeneralFailedAttempt.runId;
const mailGeneralSettingsPath=RECOVERY+"/contents/settings/"+mailGeneralFailedAttempt.candidate+"/"+mailGeneralFailedAttempt.runId+".json";
export const reapplyGithubRead=p=>[mailGeneralLockRead,mailGeneralRunRead].includes(p);
export function reapplyWorkerVersionRead(path){
 const prefix=WP+"/versions/",id=path.startsWith(prefix)?path.slice(prefix.length):"";
 return UUID.test(id)&&id.startsWith(mailGeneralFailedAttempt.rollbackPrefix);
}
function assertReapplyScope(plan,restart){
 demand(!restart&&plan?.baselineVersion===103&&plan.targetVersion===104,"DB_REAPPLY_SCOPE");
}
export function releaseAttemptRef(plan,restart,reapply=false){
 if(!reapply)return attemptRef(plan,restart);
 assertReapplyScope(plan,restart);
 return mailGeneralFailedAttempt.ref+"-hf22-r2";
}
export function assertPriorMailAttempt(lock,run){
 const p=mailGeneralFailedAttempt;
 demand(lock?.ref===p.ref&&lock.object?.type==="commit"&&lock.object.sha===p.candidate,"DB_REAPPLY_OLD_LOCK");
 demand(run?.id===Number(p.runId)&&run.run_number===12&&run.workflow_id===448232137&&run.head_sha===p.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure","DB_REAPPLY_OLD_RUN");
}
export function selectWorkerVersion(v,d,{rollback=false}={}){
 const a=d?.deployments?.[0]?.versions,id=a?.[0]?.version_id;
 demand(a?.length===1&&a[0].percentage===100&&UUID.test(id||"")&&Array.isArray(v?.items)&&(rollback?(id.startsWith(mailGeneralFailedAttempt.rollbackPrefix)&&v.items.some(x=>x.id===id)):id===v.items[0]?.id),"DB_ADAPTER_VERSION_UNCERTAIN");
 return id;
}
export function assertMailRollbackSettings(saved,{database,version,bindingHash,cronHash,normal}){
 const p=mailGeneralFailedAttempt;
 demand(saved?.database===database&&saved.base===p.base&&saved.candidate===p.candidate&&saved.runId===p.runId&&saved.workerVersion===version&&version.startsWith(p.rollbackPrefix)&&saved.bindingDigest===bindingHash&&saved.cronDigest===cronHash&&sameControls(saved.controls,normal),"DB_REAPPLY_SETTINGS_CHANGED");
}
const priorNormal=Object.freeze({...strictControls,PORTAL_MAINTENANCE:"false",PORTAL_PRODUCTION_ENABLED:"true",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true"});
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,CFID=/^[a-f0-9]{32}$/;
const demand=(v,c)=>{if(!v)throw Error(c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const sameControls=(a,b)=>!!a&&!!b&&Object.keys(a).length===6&&Object.keys(b).length===6&&Object.keys(strictControls).every(k=>Object.hasOwn(a,k)&&Object.hasOwn(b,k)&&a[k]===b[k]);
const digest=s=>createHash("sha256").update(s).digest("hex");
// After a successful settings PATCH, allow only the known previous healthy
// state while propagation finishes. Never retry a mutation or accept drift.
export async function confirmGateTransition({readHealth,matches,fromStrict,toStrict,attempts=13,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 demand(fromStrict!==toStrict&&Number.isInteger(attempts)&&attempts>0&&attempts<=13,"DB_GATE_TRANSITION_CONTEXT");
 for(let i=0;i<attempts;i++){
  const h=await readHealth();
  if(matches(h,toStrict))return;
  demand(matches(h,fromStrict),"DB_ADAPTER_GATE_HEALTH");
  if(i+1<attempts)await sleep(5000);
 }
 throw Error("DB_ADAPTER_GATE_PROPAGATION_TIMEOUT");
}
const countsSql="SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status";
const tableSql="SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'",ledgerSql="SELECT name FROM d1_migrations ORDER BY name";
const busyExtra="SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'";
const normalControls=c=>c.PORTAL_MAINTENANCE==="false"&&c.PORTAL_PRODUCTION_ENABLED==="true"&&c.PORTAL_PUBLICATION_ENABLED==="true"&&c.PORTAL_TEST_MODE==="false"&&c.PORTAL_RECOVERY_ENABLED==="false";
// Preserve prior checkpoint hashes for all environments without a limiter.
export const frozenBindings=b=>{
 const limit=publicLimitSnapshot(b);
 return digest(JSON.stringify(b.filter(x=>!Object.hasOwn(strictControls,x.name)).map(x=>[x.name,x.type,x.type==="plain_text"?x.text:x.type==="json"?x.json:x.type==="d1"?x.id:x.type==="kv_namespace"?x.namespace_id:x.type==="ratelimit"?limit:null]).sort((a,b)=>a[0].localeCompare(b[0]))));
};
// /settings may describe the failed newest upload instead of the deployed
// rollback. Never accept differences outside the six reviewed controls.
// Preserve the legacy frozenBindings digest for the encrypted old snapshot.
export function resolveMailRollbackBindings(stored,detail,version){
 demand(reapplyWorkerVersionRead(WP+"/versions/"+version),"DB_REAPPLY_VERSION_BINDINGS");
 return resolveExactVersionBindings(stored,detail,version);
}
function resolveExactVersionBindings(stored,detail,version){
 demand(UUID.test(version||"")&&detail?.id===version&&Array.isArray(stored)&&Array.isArray(detail.resources?.bindings),"DB_REAPPLY_VERSION_BINDINGS");
 const active=detail.resources.bindings;
 for(const list of [stored,active]){
  demand(list.every(b=>typeof b?.name==="string"&&["plain_text","json","d1","kv_namespace","secret_text","send_email"].includes(b.type))&&new Set(list.map(b=>b.name)).size===list.length,"DB_REAPPLY_BINDING_SHAPE");
  demand(list.filter(b=>b.type==="send_email"||b.name==="POPPOO_MAIL_SENDER").length===1&&list.some(isPortalSender),"DB_REAPPLY_SENDER_SCOPE");
 }
 const current=controlSnapshot(stored),normal=controlSnapshot(active);
 demand(normalControls(normal),"DB_REAPPLY_ACTIVE_NOT_NORMAL");
 demand(sameControls(current,normal)||sameControls(current,strictControls),"DB_REAPPLY_STORED_CONTROL_DRIFT");
 const bindings=stored.map(b=>Object.hasOwn(strictControls,b.name)?{...b,text:normal[b.name]}:b);
 demand(bindings.length===active.length&&frozenBindings(bindings)===frozenBindings(active)&&bindingDigest(bindings)===bindingDigest(active)&&sameControls(controlSnapshot(bindings),normal),"DB_REAPPLY_NONCONTROL_DRIFT");
 return {bindings,storedControls:current};
}
// DR01: bounded diagnostics, numeric top-level Cloudflare codes only.
// Never surface messages, pointers, URLs, headers, binding names or raw bodies.
export async function workerErrorCodes(response){
 const max=65536;
 let reader;
 try{
  if(!response.body||Number(response.headers.get("content-length")||0)>max)return [];
  reader=response.body.getReader();
  const chunks=[];let size=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>max){void reader.cancel().catch(()=>{});return [];}
   chunks.push(Buffer.from(value));
  }
  const payload=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!Array.isArray(payload?.errors))return [];
  return [...new Set(payload.errors.slice(0,32).map(e=>e?.code).filter(n=>Number.isSafeInteger(n)&&n>=1000&&n<=999999999))].sort((a,b)=>a-b).slice(0,8);
 }catch{return [];}finally{try{reader?.releaseLock();}catch{}}
}
export async function requestWorkerMutation(account,token,path,{method,body,label},send=fetch){
 const allowed=path===WP+"/settings"&&method==="PATCH"&&["DB_STRICT_MAINTENANCE","DB_EXIT_MAINTENANCE"].includes(label)||path===WP&&method==="PUT"&&label==="DB_CANDIDATE_WORKER_UPLOAD";
 demand(CFID.test(account||"")&&typeof token==="string"&&token.length>0&&allowed&&body instanceof FormData,"DB_WORKER_MUTATION_CONTEXT");
 let response;try{response=await send("https://api.cloudflare.com/client/v4/accounts/"+account+path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/json"},body,redirect:"error",signal:AbortSignal.timeout(120000)});}catch{throw Error(label+"_NETWORK_OR_TIMEOUT");}
 if(!response.ok){
  const codes=await workerErrorCodes(response);
  throw Error(label+"_HTTP_"+response.status+(codes.length?"_CF_CODES_"+codes.join("_"):"_CF_CODE_UNAVAILABLE"));
 }
 let json;try{json=await response.json();}catch{throw Error(label+"_RESPONSE_INVALID");}
 if(json?.success!==true){
  const codes=Array.isArray(json?.errors)?[...new Set(json.errors.slice(0,32).map(e=>e?.code).filter(n=>Number.isSafeInteger(n)&&n>=1000&&n<=999999999))].sort((a,b)=>a-b).slice(0,8):[];
  throw Error(label+"_UNSUCCESSFUL"+(codes.length?"_CF_CODES_"+codes.join("_"):"_CF_CODE_UNAVAILABLE"));
 }
 return json.result;
}
// DR02 offline-only planning primitive. The new Workers version API supports
// explicit version_id on inherit bindings; the legacy settings PATCH does not.
// Do not connect this to a network transport until the version creation,
// module/metadata provenance, detached readback, and deploy stages are reviewed.
export function planPinnedMaintenanceBindings(stored,detail,version){
 const resolved=resolveMailRollbackBindings(stored,detail,version);
 return pinnedMaintenanceBindings(resolved,version);
}
function pinnedMaintenanceBindings(resolved,version){
 const planned=bindingList(resolved.bindings,strictControls).map(b=>b.type==="inherit"?{...b,version_id:version}:b);
 validateReleaseBindings(resolved.bindings,planned);
 demand(planned.length===resolved.bindings.length&&planned.every(b=>b.type==="inherit"?b.version_id===version:Object.hasOwn(strictControls,b.name)&&b.type==="plain_text"&&b.text===strictControls[b.name]),"DB_PINNED_BINDING_PLAN");
 return planned;
}
// DR03 isolated transaction. No production transport is wired to these
// callbacks. The beta API has top-level bindings/modules, unlike legacy detail.
const moduleType="application/javascript+module";
const metadataKeys=["main_module","compatibility_date","compatibility_flags","limits","placement","usage_model","cache_options"];
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equalCanonical=(a,b)=>same(canonical(a),canonical(b));
function moduleProof(modules){
 demand(Array.isArray(modules)&&modules.length>0&&modules.length<=100,"DB_DETACHED_MODULES");
 const rows=modules.map(m=>{
  demand(m&&/^(?:index\.js|[a-z0-9-]+\.mjs)$/.test(m.name)&&m.content_type===moduleType&&typeof m.content_base64==="string"&&m.content_base64.length<=16000000,"DB_DETACHED_MODULE_SHAPE");
  const bytes=Buffer.from(m.content_base64,"base64");
  demand(bytes.length>0&&bytes.toString("base64")===m.content_base64,"DB_DETACHED_MODULE_ENCODING");
  const sha=digest(bytes);
  demand(m.content_sha256===undefined||m.content_sha256===sha,"DB_DETACHED_MODULE_DIGEST");
  return [m.name,sha];
 }).sort((a,b)=>a[0].localeCompare(b[0]));
 demand(new Set(rows.map(r=>r[0])).size===rows.length&&rows.some(r=>r[0]==="index.js"),"DB_DETACHED_MODULE_INVENTORY");
 return rows;
}
function versionMetadata(v){
 demand(v?.main_module==="index.js"&&/^\d{4}-\d{2}-\d{2}$/.test(v.compatibility_date||"")&&Array.isArray(v.compatibility_flags??[])&&(v.compatibility_flags??[]).every(x=>typeof x==="string"),"DB_DETACHED_METADATA");
 // No assets, DO migrations, containers or exports reconciliation in this
 // profile. Unknown nonempty configuration must be reviewed, not copied.
 const allowed=new Set([...metadataKeys,"id","bindings","env","modules","annotations","author_email","author_id","created_on","number","source","startup_time_ms","urls"]);
 demand(Object.keys(v).every(k=>allowed.has(k)||v[k]==null||(Array.isArray(v[k])&&v[k].length===0)),"DB_DETACHED_UNREVIEWED_METADATA");
 const out=Object.fromEntries(metadataKeys.filter(k=>v[k]!=null).map(k=>[k,structuredClone(v[k])]));
 out.compatibility_flags=[...(out.compatibility_flags??[])].sort();
 return out;
}
// The legacy release digest excludes five controls, whereas the DB gate
// controls six. Compare non-control bindings explicitly, including sender
// constraints; compare all six control values independently.
function checkDetachedBindings(actual,baseline,controls){
 const noncontrols=list=>list.filter(b=>!Object.hasOwn(strictControls,b.name));
 demand(Array.isArray(actual)&&actual.length===baseline.length&&new Set(actual.map(b=>b.name)).size===actual.length&&sameControls(controlSnapshot(actual),controls)&&frozenBindings(actual)===frozenBindings(baseline)&&bindingDigest(noncontrols(actual))===bindingDigest(noncontrols(baseline))&&actual.filter(b=>b.type==="send_email"||b.name==="POPPOO_MAIL_SENDER").length===1&&actual.some(isPortalSender),"DB_DETACHED_BINDING_DRIFT");
}
function deployedIdentity(live){
 const d=live?.deployment,a=d?.versions;
 demand(UUID.test(d?.id||"")&&a?.length===1&&a[0].percentage===100&&UUID.test(a[0].version_id||"")&&Array.isArray(live.versionIds)&&live.versionIds.every(x=>UUID.test(x))&&new Set(live.versionIds).size===live.versionIds.length&&live.versionIds.includes(a[0].version_id),"DB_DETACHED_DEPLOYMENT_STATE");
 return {deployment:d.id,version:a[0].version_id,versionIds:[...live.versionIds].sort()};
}
export function prepareDetachedMaintenance(args){
 return prepareExactMaintenance(args,resolveMailRollbackBindings(args.stored,args.legacyDetail,args.version));
}
function prepareExactMaintenance({betaDetail,reviewedModules,version},resolved){
 demand(betaDetail?.id===version,"DB_DETACHED_SOURCE_VERSION");
 const normal=controlSnapshot(resolved.bindings);
 checkDetachedBindings(betaDetail.bindings,resolved.bindings,normal);
 const proof=moduleProof(reviewedModules),actual=moduleProof(betaDetail.modules);
 demand(same(proof,actual),"DB_DETACHED_SOURCE_CODE_DRIFT");
 const metadata=versionMetadata(betaDetail),bindings=pinnedMaintenanceBindings(resolved,version);
 const body={...metadata,bindings,modules:reviewedModules.map(m=>({name:m.name,content_type:m.content_type,content_base64:m.content_base64}))};
 return {body,proof,metadata,normal,baseline:structuredClone(resolved.bindings)};
}
// One-shot simulated version creation and deployment. All writes are explicit
// callbacks, no default network implementation and no automatic rollback/retry.
export function makeDetachedMaintenanceTrial({stored,legacyDetail,betaDetail,reviewedModules,version,io}){
 return exactMaintenanceTrial({version,io},prepareDetachedMaintenance({stored,legacyDetail,betaDetail,reviewedModules,version}));
}
// LIVE offline-only: require independently observed active version, never a historical mail prefix.
export function makeLiveDetachedMaintenanceTrial(args){
 demand(UUID.test(args.version||"")&&args.activeVersion===args.version,"LIVE_MAINTENANCE_ACTIVE_VERSION");
 const resolved=resolveExactVersionBindings(args.stored,args.legacyDetail,args.version);
 demand(sameControls(resolved.storedControls,controlSnapshot(resolved.bindings)),"LIVE_MAINTENANCE_STORED_DRIFT");
 return exactMaintenanceTrial(args,prepareExactMaintenance(args,resolved));
}
function exactMaintenanceTrial({version,io},p){
 demand(["readLive","readVersion","createVersion","deployVersion","readHealth","matchesHealth"].every(k=>typeof io?.[k]==="function"),"DB_DETACHED_IO");
 let used=false;
 return async()=>{
  demand(!used,"DB_DETACHED_ALREADY_ATTEMPTED");used=true;
  const before=deployedIdentity(await io.readLive());
  demand(before.version===version&&io.matchesHealth(await io.readHealth(),false)===true,"DB_DETACHED_BASELINE");
  const source=await io.readVersion(version);
  demand(source?.id===version&&same(moduleProof(source.modules),p.proof)&&equalCanonical(versionMetadata(source),p.metadata),"DB_DETACHED_SOURCE_DRIFT");
  checkDetachedBindings(source.bindings,p.baseline,p.normal);
  demand(same(deployedIdentity(await io.readLive()),before),"DB_DETACHED_PRECREATE_DRIFT");
  const created=await io.createVersion(structuredClone(p.body),{deploy:false});
  const id=created?.id;
  demand(UUID.test(id||"")&&!before.versionIds.includes(id),"DB_DETACHED_NEW_VERSION");
  const expectedVersions=[...before.versionIds,id].sort();
  const detached=deployedIdentity(await io.readLive());
  demand(detached.deployment===before.deployment&&detached.version===version&&same(detached.versionIds,expectedVersions),"DB_DETACHED_UNEXPECTED_DEPLOYMENT");
  const detail=await io.readVersion(id);
  demand(detail?.id===id&&same(moduleProof(detail.modules),p.proof)&&equalCanonical(versionMetadata(detail),p.metadata),"DB_DETACHED_READBACK_DRIFT");
  checkDetachedBindings(detail.bindings,p.baseline,strictControls);
  demand(io.matchesHealth(await io.readHealth(),false)===true&&same(deployedIdentity(await io.readLive()),detached),"DB_DETACHED_PREDEPLOY_DRIFT");
  const deployed=await io.deployVersion({strategy:"percentage",versions:[{version_id:id,percentage:100}]});
  demand(UUID.test(deployed?.id||"")&&deployed.id!==before.deployment,"DB_DETACHED_DEPLOY_RESPONSE");
  const after=deployedIdentity(await io.readLive());
  demand(after.deployment===deployed.id&&after.version===id&&same(after.versionIds,expectedVersions),"DB_DETACHED_DEPLOY_UNCONFIRMED");
  await confirmGateTransition({readHealth:io.readHealth,matches:io.matchesHealth,fromStrict:false,toStrict:true,sleep:io.sleep});
  demand(same(deployedIdentity(await io.readLive()),after),"DB_DETACHED_FINAL_DRIFT");
  return {version:id,deployment:after.deployment};
 };
}
// DR06: later transitions use the exact currently deployed version as the
// inheritance source, never "latest". Keep code and metadata proof independent
// of the six controls. The old normal controls are recovered from the snapshot.
export function prepareDetachedFollowup({phase,version,detail,baseline,normal,sourceModules,targetModules}){
 demand(["candidate","exit"].includes(phase)&&UUID.test(version||"")&&detail?.id===version&&normalControls(normal)&&sameControls(normal,normal),"DB_DETACHED_FOLLOWUP_CONTEXT");
 const sourceProof=moduleProof(sourceModules),proof=moduleProof(targetModules);
 demand(same(moduleProof(detail.modules),sourceProof),"DB_DETACHED_FOLLOWUP_SOURCE");
 if(phase==="exit")demand(same(sourceProof,proof),"DB_DETACHED_EXIT_CODE_CHANGE");
 else demand(!same(sourceProof,proof),"DB_DETACHED_CANDIDATE_CODE_UNCHANGED");
 checkDetachedBindings(detail.bindings,baseline,strictControls);
 const controls=phase==="candidate"?strictControls:normal,metadata=versionMetadata(detail);
 const bindings=bindingList(detail.bindings,controls).map(b=>b.type==="inherit"?{...b,version_id:version}:b);
 validateReleaseBindings(detail.bindings,bindings);
 demand(bindings.length===baseline.length&&bindings.every(b=>b.type==="inherit"?b.version_id===version:Object.hasOwn(strictControls,b.name)&&b.type==="plain_text"&&b.text===controls[b.name]),"DB_DETACHED_FOLLOWUP_BINDINGS");
 return {body:{...metadata,bindings,modules:targetModules.map(m=>({name:m.name,content_type:m.content_type,content_base64:m.content_base64}))},sourceProof,proof,metadata,controls};
}
// Offline/injected transition. The caller must bind its authorization checks to
// the exact lock, writer barrier, schema, recovery checkpoint and Pages stage.
// No write transport is enabled by this primitive.
export function makeDetachedFollowupTrial({phase,version,detail,baseline,normal,sourceModules,targetModules,io}){
 const p=prepareDetachedFollowup({phase,version,detail,baseline,normal,sourceModules,targetModules});
 const original=structuredClone(baseline);
 demand(["readLive","readVersion","createVersion","deployVersion","readHealth","matchesBefore","matchesAfter","authorize"].every(k=>typeof io?.[k]==="function"),"DB_DETACHED_FOLLOWUP_IO");
 let used=false;
 const checkSource=async()=>{const source=await io.readVersion(version);demand(source?.id===version&&same(moduleProof(source.modules),p.sourceProof)&&equalCanonical(versionMetadata(source),p.metadata),"DB_DETACHED_FOLLOWUP_SOURCE_DRIFT");checkDetachedBindings(source.bindings,original,strictControls);};
 return async()=>{
  demand(!used,"DB_DETACHED_ALREADY_ATTEMPTED");used=true;
  const before=deployedIdentity(await io.readLive());
  demand(before.version===version&&io.matchesBefore(await io.readHealth())===true,"DB_DETACHED_FOLLOWUP_BASELINE");
  await checkSource();
  await io.authorize({phase,step:"create",version});
  demand(io.matchesBefore(await io.readHealth())===true&&same(deployedIdentity(await io.readLive()),before),"DB_DETACHED_FOLLOWUP_PRECREATE_DRIFT");
  const created=await io.createVersion(structuredClone(p.body),{deploy:false}),id=created?.id;
  demand(UUID.test(id||"")&&!before.versionIds.includes(id),"DB_DETACHED_NEW_VERSION");
  const expectedVersions=[...before.versionIds,id].sort(),detached=deployedIdentity(await io.readLive());
  demand(detached.deployment===before.deployment&&detached.version===version&&same(detached.versionIds,expectedVersions),"DB_DETACHED_UNEXPECTED_DEPLOYMENT");
  const checkNew=async()=>{const read=await io.readVersion(id);demand(read?.id===id&&same(moduleProof(read.modules),p.proof)&&equalCanonical(versionMetadata(read),p.metadata),"DB_DETACHED_FOLLOWUP_READBACK_DRIFT");checkDetachedBindings(read.bindings,original,p.controls);};
  await checkNew();
  await io.authorize({phase,step:"deploy",version,newVersion:id});
  await checkSource();await checkNew();
  demand(io.matchesBefore(await io.readHealth())===true&&same(deployedIdentity(await io.readLive()),detached),"DB_DETACHED_FOLLOWUP_PREDEPLOY_DRIFT");
  const deployed=await io.deployVersion({strategy:"percentage",versions:[{version_id:id,percentage:100}]});
  demand(UUID.test(deployed?.id||"")&&deployed.id!==before.deployment,"DB_DETACHED_DEPLOY_RESPONSE");
  const after=deployedIdentity(await io.readLive());
  demand(after.deployment===deployed.id&&after.version===id&&same(after.versionIds,expectedVersions),"DB_DETACHED_DEPLOY_UNCONFIRMED");
  // Distinguish revisions for the strict -> strict candidate switch, and
  // controls for the strict -> normal exit. Reject any third health state.
  await confirmGateTransition({readHealth:io.readHealth,matches:(h,to)=>to?io.matchesAfter(h):io.matchesBefore(h),fromStrict:false,toStrict:true,sleep:io.sleep});
  await checkNew();
  demand(same(deployedIdentity(await io.readLive()),after),"DB_DETACHED_FINAL_DRIFT");
  return {version:id,deployment:after.deployment};
 };
}
// DR04 read-only compatibility probe after the reviewed HTTP 400 stop.
// The consumed second lock is evidence, never deleted or reused.
export const secondMailFailedAttempt=Object.freeze({
 runId:"48963185319",base:"2430f2fe91f4117aa6b81bf4f62be059b42d965d",
 candidate:"7dda5624a6456fac87b4fc57eccd83469bdc6cec",ref:mailGeneralFailedAttempt.ref+"-hf22-r2"
});
const secondMailLockRead="/git/ref/tags/poppoo-db-release-attempt/0104-hf22-r2",secondMailRunRead="/actions/runs/"+secondMailFailedAttempt.runId;
export const detachedProbeGithubRead=p=>[secondMailLockRead,secondMailRunRead].includes(p);
const betaWP="/workers/workers/poppoo-member-portal";
export function detachedProbeWorkerRead(p){
 const prefix=betaWP+"/versions/",suffix="?include=modules";
 const id=p.startsWith(prefix)&&p.endsWith(suffix)?p.slice(prefix.length,-suffix.length):"";
 return UUID.test(id)&&id.startsWith(mailGeneralFailedAttempt.rollbackPrefix);
}
export function assertSecondMailAttempt(lock,run){
 const p=secondMailFailedAttempt;
 demand(lock?.ref===p.ref&&lock.object?.type==="commit"&&lock.object.sha===p.candidate,"DB_DETACHED_SECOND_LOCK");
 demand(run?.id===Number(p.runId)&&run.run_number===15&&run.workflow_id===448232137&&run.head_sha===p.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure","DB_DETACHED_SECOND_RUN");
}
export async function verifyDetachedReadOnly({worker,gh,readHealth,reviewedModules,history,fifth=false}){
 demand(!fifth||history,"DB_FIFTH_HISTORY_REQUIRED");
 assertSecondMailAttempt(await gh(secondMailLockRead,{label:"DB_DETACHED_SECOND_LOCK"}),await gh(secondMailRunRead,{label:"DB_DETACHED_SECOND_RUN"}));
 const read=async()=>{const [v,d]=await Promise.all([worker(WP+"/versions",{label:"DB_DETACHED_VERSIONS"}),worker(WP+"/deployments",{label:"DB_DETACHED_DEPLOYMENTS"})]);
  const version=selectWorkerVersion(v,d,{rollback:true});
  const deployment=d.deployments[0];
  demand(UUID.test(deployment.id||"")&&v.items.every(x=>UUID.test(x.id||""))&&new Set(v.items.map(x=>x.id)).size===v.items.length,"DB_DETACHED_LIVE_IDENTITY");
  return {version,deployment:deployment.id,versionIds:v.items.map(x=>x.id).sort()};
 };
 const before=await read(),version=before.version;
 const stored=await worker(WP+"/settings",{label:"DB_DETACHED_SETTINGS"});
 const legacyDetail=await worker(WP+"/versions/"+version,{label:"DB_DETACHED_LEGACY"});
 const betaDetail=await worker(betaWP+"/versions/"+version+"?include=modules",{label:"DB_DETACHED_BETA_READ"});
 const p=prepareDetachedMaintenance({stored:stored.bindings,legacyDetail,betaDetail,reviewedModules,version});
 const h=await readHealth();
 demand(normalHealth(h,p.normal)&&h.hotfixRevision==="renewal-hotfix21"&&h.dbReleaseGateVersion===1&&h.dbReleaseGateActive===false&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false,"DB_DETACHED_HEALTH");
 if(history){
  const {plan,runId,database,controlDatabase,key,repositoryId,recovery}=history;
  const cron=async()=>{const s=(await worker(WP+"/schedules",{label:"DB_FOURTH_HISTORY_CRON"})).schedules;demand(Array.isArray(s)&&s.length>0&&s.every(x=>typeof x.cron==="string"),"DB_FOURTH_HISTORY_CRON");return digest(JSON.stringify(s.map(x=>x.cron).sort()));};
  const cronHash=await cron(),bindingHash=frozenBindings(p.baseline);
  assertControlBinding(p.baseline,controlDatabase,database);
  if(fifth)await verifyFifthHistoricalAuthorization({plan,runId,key,repositoryId,gh,recovery,database,version,bindingHash,cronHash,normal:p.normal});
  else {const proof=await readThirdMailAuthorization({plan,runId,key,repositoryId,gh,recovery,historicalOnly:true,fourth:true});
  assertFourthHistoricalAuthorization({plan,runId,database,version,bindingHash,cronHash,normal:p.normal,proof});}
  demand(await cron()===cronHash,"DB_FOURTH_HISTORY_CRON_DRIFT");
  const after=await worker(WP+"/settings",{label:"DB_FOURTH_HISTORY_SETTINGS"});
  const detail=await worker(WP+"/versions/"+version,{label:"DB_FOURTH_HISTORY_LEGACY"});
  const beta=await worker(betaWP+"/versions/"+version+"?include=modules",{label:"DB_FOURTH_HISTORY_BETA"});
  const q=prepareDetachedMaintenance({stored:after.bindings,legacyDetail:detail,betaDetail:beta,reviewedModules,version});
  const afterHealth=await readHealth();
  demand(frozenBindings(q.baseline)===bindingHash&&sameControls(q.normal,p.normal)&&equalCanonical(q.metadata,p.metadata)&&normalHealth(afterHealth,q.normal)&&afterHealth.hotfixRevision==="renewal-hotfix21"&&afterHealth.dbReleaseGateVersion===1&&afterHealth.dbReleaseGateActive===false&&afterHealth.dbReleaseTrackingReady===true&&afterHealth.dbReleaseTrackingClosed===false,"DB_FOURTH_HISTORY_DRIFT");
 }
 demand(same(await read(),before),"DB_DETACHED_LIVE_DRIFT");
 // No body, module text, binding name or identifier in the diagnostic output.
 return {modules:p.proof.length,bindings:p.baseline.length,liveWrites:0,secondAttemptConfirmed:true,...(history?{historicalSettingsAuthenticated:fifth?4:3,thirdAttemptConfirmed:true,...(fifth?{fourthAttemptConfirmed:true}:{})}:{})};
}
// DR07: incident investigation only; no version creation, deployment or deletion.
// Legacy and beta inventories are separate API shapes. Never assume a default
// page is the full inventory, or infer historical state from a current page.
export const thirdMailFailedAttempt=Object.freeze({
 runId:"48976440577",base:"e4cfcff6e0c1aa450ea3e033304df832407c4fd9",
 candidate:"bd679d18ea9e51cfbaee49dbe2d7fa80cccae267",ref:mailGeneralFailedAttempt.ref+"-hf22-r3",
 windowStart:"2026-12-12T12:53:17Z",windowEnd:"2026-12-12T12:53:38Z"
});
const thirdFailedLockRead="/git/ref/"+thirdMailFailedAttempt.ref.slice(5),thirdFailedRunRead="/actions/runs/"+thirdMailFailedAttempt.runId;
export const incidentGithubRead=p=>[thirdFailedLockRead,thirdFailedRunRead].includes(p);
const incidentPageLimit=50,incidentPageSize=10;
const incidentCollections=[WP+"/versions",betaWP+"/versions",WP+"/deployments"];
export function incidentWorkerRead(p){
 return incidentCollections.some(prefix=>{
  if(!p.startsWith(prefix+"?page="))return false;
  const tail=p.slice(prefix.length+6),m=/^([1-9][0-9]?)&per_page=10$/.exec(tail);
  return !!m&&Number(m[1])<=incidentPageLimit;
 });
}
const releasePageSize=100,releasePageLimit=5;
export function releaseInventoryRead(path){
 const prefix=WP+"/versions?page=";
 return path.startsWith(prefix)&&/^[1-5]&per_page=100$/.test(path.slice(prefix.length));
}
export async function readReleaseInventory(get){
 const ids=[],seen=new Set();
 for(let page=1;page<=releasePageLimit;page++){
  const response=await get(WP+"/versions?page="+page+"&per_page="+releasePageSize),items=response?.items;
  demand(Array.isArray(items)&&items.length<=releasePageSize,"DB_RELEASE_INVENTORY_SHAPE");
  for(const item of items){
   demand(UUID.test(item?.id||"")&&!seen.has(item.id),"DB_RELEASE_INVENTORY_OVERLAP");
   seen.add(item.id);ids.push(item.id);
  }
  if(items.length<releasePageSize){
   const first=await get(WP+"/versions?page=1&per_page="+releasePageSize);
   demand(Array.isArray(first?.items)&&same(first.items.map(x=>x?.id),ids.slice(0,releasePageSize)),"DB_RELEASE_INVENTORY_DRIFT");
   return ids;
  }
 }
 throw Error("DB_RELEASE_INVENTORY_INCOMPLETE");
}
async function detachedFullLive(get){
 // Two complete traversals with the same ordered inventory and active
 // deployment. Never continue on truncation or an unstable snapshot.
 const snapshot=async()=>{
  const d=await get(WP+"/deployments");
  const versionIds=await readReleaseInventory(get);
  demand(Array.isArray(d?.deployments)&&d.deployments.length>0,"DB_DETACHED_HTTP_LIVE");
  const deployment=d.deployments[0];
  deployedIdentity({deployment,versionIds});
  return {deployment,versionIds};
 };
 const before=await snapshot(),after=await snapshot();
 demand(same(deployedIdentity(before),deployedIdentity(after))&&same(before.versionIds,after.versionIds),"DB_RELEASE_INVENTORY_DRIFT");
 return after;
}
export function assertFailedThirdAttempt(lock,run){
 const p=thirdMailFailedAttempt;
 demand(lock?.ref===p.ref&&lock.object?.type==="commit"&&lock.object.sha===p.candidate,"DB_INCIDENT_THIRD_LOCK");
 demand(run?.id===Number(p.runId)&&run.run_number===19&&run.workflow_id===448232137&&run.head_sha===p.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure","DB_INCIDENT_THIRD_RUN");
}
export async function inspectThirdAttemptReadOnly({worker,gh,readHealth}){
 const p=thirdMailFailedAttempt;
 const [lock,run]=await Promise.all([gh(thirdFailedLockRead,{label:"DB_INCIDENT_LOCK"}),gh(thirdFailedRunRead,{label:"DB_INCIDENT_RUN"})]);
 assertFailedThirdAttempt(lock,run);
 const get=path=>worker(path,{label:"DB_INCIDENT_READ"});
 const readPage=(value,kind)=>kind==="beta"?value:kind==="deploy"?value?.deployments:value?.items;
 const collect=async(prefix,kind)=>{
  const all=[],seen=new Set();
  for(let i=1;i<=incidentPageLimit;i++){
   const items=readPage(await get(prefix+"?page="+i+"&per_page="+incidentPageSize),kind);
   demand(Array.isArray(items)&&items.length<=incidentPageSize,"DB_INCIDENT_PAGE_SHAPE");
   for(const item of items){
    demand(UUID.test(item?.id||"")&&!seen.has(item.id),"DB_INCIDENT_PAGE_OVERLAP");
    seen.add(item.id);all.push(item);
   }
   if(items.length<incidentPageSize)return {all,pages:i,complete:true};
  }
  return {all,pages:incidentPageLimit,complete:false};
 };
 const snapshot=async()=>{
  const [legacy,beta,deploy,first,active,optimized]=await Promise.all([collect(incidentCollections[0],"legacy"),collect(incidentCollections[1],"beta"),collect(incidentCollections[2],"deploy"),get(WP+"/versions"),get(WP+"/deployments"),readReleaseInventory(get)]);
  demand(Array.isArray(first?.items)&&Array.isArray(active?.deployments)&&active.deployments.length>0&&deploy.all.length>0,"DB_INCIDENT_DEFAULT_SHAPE");
  const ids=x=>x.map(y=>y.id);
  demand(legacy.complete&&same(optimized,ids(legacy.all)),"DB_RELEASE_INVENTORY_PAGE_SIZE_MISMATCH");
  demand(same(ids(first.items),ids(legacy.all.slice(0,first.items.length)))&&active.deployments[0].id===deploy.all[0].id,"DB_INCIDENT_PAGE_DRIFT");
  const live=deployedIdentity({deployment:active.deployments[0],versionIds:ids(legacy.all)});
  demand(live.version.startsWith(mailGeneralFailedAttempt.rollbackPrefix),"DB_INCIDENT_ACTIVE_DRIFT");
  const inWindow=x=>{const ms=Date.parse(x);return Number.isFinite(ms)&&ms>=Date.parse(p.windowStart)&&ms<=Date.parse(p.windowEnd);};
  const legacyMatches=legacy.all.filter(x=>inWindow(x.metadata?.created_on)),betaMatches=beta.all.filter(x=>inWindow(x.created_on));
  const matched=legacyMatches.length===1&&betaMatches.length===1&&legacyMatches[0].id===betaMatches[0].id?legacyMatches[0].id:null;
  const referenced=matched===null?null:deploy.all.some(d=>Array.isArray(d.versions)&&d.versions.some(v=>v.version_id===matched));
  return {identity:{live,legacy:ids(legacy.all),beta:ids(beta.all),deploy:ids(deploy.all),matched,referenced},
   report:{optimizedPageSize:releasePageSize,optimizedCount:optimized.length,optimizedMatchesLegacy:true,legacyCount:legacy.all.length,betaCount:beta.all.length,deploymentCount:deploy.all.length,legacyPages:legacy.pages,betaPages:beta.pages,deploymentPages:deploy.pages,inventoryComplete:legacy.complete&&beta.complete&&deploy.complete,defaultCount:first.items.length,activeInDefault:first.items.some(x=>x.id===live.version),legacyWindowMatches:legacyMatches.length,betaWindowMatches:betaMatches.length,uniqueCorrelatedVersion:matched!==null,correlatedVersionActive:matched===null?null:live.version===matched,correlatedVersionInDefault:matched===null?null:first.items.some(x=>x.id===matched),correlatedVersionReferencedByDeployment:referenced,liveWrites:0}};
 };
 const before=await snapshot(),h=await readHealth();
 demand(h?.ok===true&&h.hotfixRevision==="renewal-hotfix21"&&h.stage==="production"&&h.productionEnabled===true&&h.maintenanceEnabled===false&&h.dbReleaseGateActive===false&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false&&h.schemaReady===true,"DB_INCIDENT_HEALTH");
 const after=await snapshot();
 demand(same(before.identity,after.identity)&&same(before.report,after.report),"DB_INCIDENT_LIVE_DRIFT");
 return before.report;
}
// DR05: the next attempt uses a new create-only ref. Existing two attempts
// and their authenticated recovery records must agree with current live state.
// Not wired to the production workflow; 0104 apply remains suspended.
export function thirdMailAttemptRef(plan){
 assertReapplyScope(plan,false);
 demand(SHA.test(plan.base||"")&&SHA.test(plan.candidate||"")&&plan.base!==plan.candidate,"DB_DETACHED_THIRD_CONTEXT");
 return mailGeneralFailedAttempt.ref+"-hf22-r3";
}
export function assertHistoricalMailAuthorization({plan,runId,database,version,bindingHash,cronHash,normal,proof}){
 const ref=thirdMailAttemptRef(plan);
 demand(UUID.test(database||"")&&UUID.test(version||"")&&version.startsWith(mailGeneralFailedAttempt.rollbackPrefix)&&/^[a-f0-9]{64}$/.test(bindingHash||"")&&/^[a-f0-9]{64}$/.test(cronHash||"")&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&![mailGeneralFailedAttempt.runId,secondMailFailedAttempt.runId].includes(runId)&&normalControls(normal),"DB_DETACHED_THIRD_CONTEXT");
 assertPriorMailAttempt(proof?.firstLock,proof?.firstRun);
 assertSecondMailAttempt(proof?.secondLock,proof?.secondRun);
 assertMailRollbackSettings(proof.firstSettings,{database,version,bindingHash,cronHash,normal});
 const check=(saved,p)=>demand(saved?.version===2&&saved.runId===p.runId&&saved.database===database&&saved.base===p.base&&saved.candidate===p.candidate&&saved.workerVersion===version&&saved.bindingDigest===bindingHash&&saved.cronDigest===cronHash&&sameControls(saved.controls,normal),"DB_DETACHED_RECOVERY_DRIFT");
 check(proof.secondSettings,secondMailFailedAttempt);
 demand(proof.firstSettings.version===2,"DB_DETACHED_RECOVERY_VERSION");
 return ref;
}
// DR10A: fourth attempt authorization is deliberately not wired to any write
// transport or runner. All previous consumed locks and records are mandatory.
export function fifthMailAttemptRef(plan){
 fourthMailAttemptRef(plan);
 demand(plan.base!==failedFourthAttempt.base&&plan.candidate!==failedFourthAttempt.candidate,"DB_FIFTH_NEW_SCOPE_REQUIRED");
 return fifthAttemptRef;
}
export function fourthMailAttemptRef(plan){
 thirdMailAttemptRef(plan);
 demand(plan.base!==thirdMailFailedAttempt.base&&plan.candidate!==thirdMailFailedAttempt.candidate,"DB_FOURTH_NEW_SCOPE_REQUIRED");
 return mailGeneralFailedAttempt.ref+"-hf22-r4";
}
export function assertFourthHistoricalAuthorization(ctx){
 const ref=fourthMailAttemptRef(ctx.plan),{proof,runId,database,version,bindingHash,cronHash,normal}=ctx,p=thirdMailFailedAttempt;
 assertHistoricalMailAuthorization(ctx);
 demand(runId!==p.runId,"DB_FOURTH_NEW_RUN_REQUIRED");
 assertFailedThirdAttempt(proof?.failedThirdLock,proof?.failedThirdRun);
 const saved=proof?.failedThirdSettings;
 demand(saved?.version===2&&saved.runId===p.runId&&saved.database===database&&saved.base===p.base&&saved.candidate===p.candidate&&saved.workerVersion===version&&saved.bindingDigest===bindingHash&&saved.cronDigest===cronHash&&sameControls(saved.controls,normal),"DB_FOURTH_THIRD_RECOVERY_DRIFT");
 return ref;
}
export function assertFourthMailAuthorization(ctx){
 const ref=assertFourthHistoricalAuthorization(ctx),{plan,runId,database,version,bindingHash,cronHash,normal,proof}=ctx;
 demand(proof?.fourthLock?.ref===ref&&proof.fourthLock.object?.type==="commit"&&proof.fourthLock.object.sha===plan.candidate,"DB_FOURTH_LOCK");
 const saved=proof.currentSettings;
 demand(saved?.version===2&&saved.runId===runId&&saved.database===database&&saved.base===plan.base&&saved.candidate===plan.candidate&&saved.workerVersion===version&&saved.bindingDigest===bindingHash&&saved.cronDigest===cronHash&&sameControls(saved.controls,normal),"DB_FOURTH_CURRENT_RECOVERY_DRIFT");
 return ref;
}
export function assertThirdMailAuthorization(ctx){
 const ref=assertHistoricalMailAuthorization(ctx),{plan,runId,database,version,bindingHash,cronHash,normal,proof}=ctx;
 demand(proof?.thirdLock?.ref===ref&&proof.thirdLock.object?.type==="commit"&&proof.thirdLock.object.sha===plan.candidate,"DB_DETACHED_THIRD_LOCK");
 const saved=proof.currentSettings;
 demand(saved?.version===2&&saved.runId===runId&&saved.database===database&&saved.base===plan.base&&saved.candidate===plan.candidate&&saved.workerVersion===version&&saved.bindingDigest===bindingHash&&saved.cronDigest===cronHash&&sameControls(saved.controls,normal),"DB_DETACHED_RECOVERY_DRIFT");
 return ref;
}
// Fixed read-only acquisition of the two historical and the current encrypted
// records. Never accept caller-supplied decrypted snapshots in the live wrapper.
export async function readThirdMailAuthorization({plan,runId,key,repositoryId,gh,recovery,historicalOnly=false,fourth=false}){
 const ref=fourth?fourthMailAttemptRef(plan):thirdMailAttemptRef(plan);
 if(fourth)demand(runId!==thirdMailFailedAttempt.runId,"DB_FOURTH_NEW_RUN_REQUIRED");
 demand(/^[a-f0-9]{64}$/i.test(key||"")&&Number.isSafeInteger(repositoryId)&&repositoryId>0&&typeof gh==="function"&&typeof recovery==="function"&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&![mailGeneralFailedAttempt.runId,secondMailFailedAttempt.runId].includes(runId),"DB_DETACHED_AUTH_READ_CONTEXT");
 const checkRepo=async()=>{
  const r=await recovery(RECOVERY,{method:"GET",label:"DB_DETACHED_RECOVERY_REPO"});
  demand(r?.id===repositoryId&&r.full_name==="rinseishirasu/poppoo-release-recovery"&&r.private===true&&r.visibility==="private"&&r.default_branch==="main"&&r.archived===false&&r.disabled===false,"DB_DETACHED_RECOVERY_REPO");
 };
 const read=async p=>{
  const path="settings/"+p.candidate+"/"+p.runId+".json";
  const file=await recovery(RECOVERY+"/contents/"+path+"?ref=main",{method:"GET",label:"DB_DETACHED_RECOVERY_READ"});
  demand(file?.type==="file"&&file.path===path&&file.encoding==="base64"&&SHA.test(file.sha||"")&&typeof file.content==="string"&&file.content.length>0&&file.content.length<16000,"DB_DETACHED_RECOVERY_FILE");
  let envelope;try{envelope=JSON.parse(Buffer.from(file.content,"base64").toString("utf8"));}catch{throw Error("DB_DETACHED_RECOVERY_ENVELOPE");}
  demand(envelope?.candidate===p.candidate&&envelope.runId===p.runId,"DB_DETACHED_RECOVERY_IDENTITY");
  const record=decryptSettings(envelope,key);
  demand(record.candidate===p.candidate&&record.runId===p.runId&&record.base===p.base,"DB_DETACHED_RECOVERY_IDENTITY");
  return record;
 };
 const get=p=>gh(p,{method:"GET",label:"DB_DETACHED_AUTH_READ"});
 await checkRepo();
 const firstLock=await get(mailGeneralLockRead),firstRun=await get(mailGeneralRunRead);
 assertPriorMailAttempt(firstLock,firstRun);
 const secondLock=await get(secondMailLockRead),secondRun=await get(secondMailRunRead);
 assertSecondMailAttempt(secondLock,secondRun);
 if(fourth){
  const failedThirdLock=await get(thirdFailedLockRead),failedThirdRun=await get(thirdFailedRunRead);
  assertFailedThirdAttempt(failedThirdLock,failedThirdRun);
  const firstSettings=await read(mailGeneralFailedAttempt),secondSettings=await read(secondMailFailedAttempt),failedThirdSettings=await read(thirdMailFailedAttempt);
  const evidence={firstLock,firstRun,secondLock,secondRun,firstSettings,secondSettings,failedThirdLock,failedThirdRun,failedThirdSettings};
  if(!historicalOnly){
   const fourthLock=await get("/git/ref/"+ref.slice(5));
   demand(fourthLock?.ref===ref&&fourthLock.object?.type==="commit"&&fourthLock.object.sha===plan.candidate,"DB_FOURTH_LOCK");
   evidence.fourthLock=fourthLock;evidence.currentSettings=await read({...plan,runId});
  }
  await checkRepo();return evidence;
 }
 if(historicalOnly){const firstSettings=await read(mailGeneralFailedAttempt),secondSettings=await read(secondMailFailedAttempt);await checkRepo();return {firstLock,firstRun,secondLock,secondRun,firstSettings,secondSettings};}
 const thirdLock=await get("/git/ref/"+ref.slice("refs/".length));
 demand(thirdLock?.ref===ref&&thirdLock.object?.type==="commit"&&thirdLock.object.sha===plan.candidate,"DB_DETACHED_THIRD_LOCK");
 const firstSettings=await read(mailGeneralFailedAttempt),secondSettings=await read(secondMailFailedAttempt),currentSettings=await read({...plan,runId});
 await checkRepo();
 return {firstLock,firstRun,secondLock,secondRun,thirdLock,firstSettings,secondSettings,currentSettings};
}
// Only this wrapper is intended for future live integration. It reacquires
// authenticated evidence at both POST boundaries; it is not yet connected
// to the production workflow and cannot lift the runner's apply suspension.
export function makeAuthenticatedDetachedMaintenanceWrite({key,repositoryId,gh,recovery,...args}){
 return makeDetachedMaintenanceWrite({...args,readAuthorization:async context=>{
  const proof=args.fifth===true?await verifyFifthCurrentAuthorization({...context,key,repositoryId,gh,recovery}):await readThirdMailAuthorization({plan:args.plan,runId:args.runId,key,repositoryId,gh,recovery,fourth:args.fourth===true});
  const main=await gh("/git/ref/heads/main",{method:"GET",label:"DB_DETACHED_AUTH_MAIN"}),candidate=await gh("/git/ref/heads/development/db-release-0104",{method:"GET",label:"DB_DETACHED_AUTH_CANDIDATE"});
  demand(main?.object?.sha===args.plan.base&&candidate?.object?.sha===args.plan.candidate,"DB_DETACHED_AUTH_REF_DRIFT");
  return proof;
 }});
}
// Explicit JSON HTTP boundary for the new API. No automatic retries and no
// response messages or payloads in logs. The only POST routes are the exact
// version-create (deploy=false) and 100% deployment of the returned version.
function detachedHttpRequest(account,token,send){
 const endpoint="https://api.cloudflare.com/client/v4/accounts/"+account;
 const requestExact=async(path,method,body,label)=>{
  let res;try{res=await send(endpoint+path,{method,headers:{Authorization:"Bearer "+token,Accept:"application/json",...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"error",signal:AbortSignal.timeout(120000)});}catch{throw Error(label+"_NETWORK_OR_TIMEOUT");}
  if(!res.ok){const codes=await workerErrorCodes(res);throw Error(label+"_HTTP_"+res.status+(codes.length?"_CF_CODES_"+codes.join("_"):"_CF_CODE_UNAVAILABLE"));}
  let json;try{json=await res.json();}catch{throw Error(label+"_RESPONSE_INVALID");}
  if(json?.success!==true){const codes=Array.isArray(json?.errors)?[...new Set(json.errors.slice(0,32).map(e=>e?.code).filter(n=>Number.isSafeInteger(n)&&n>=1000&&n<=999999999))].sort((a,b)=>a-b).slice(0,8):[];throw Error(label+"_UNSUCCESSFUL"+(codes.length?"_CF_CODES_"+codes.join("_"):"_CF_CODE_UNAVAILABLE"));}
  return json.result;
 };
 return requestExact;
}
export function makeDetachedMaintenanceWrite({account,token,plan,runId,database,stored,legacyDetail,betaDetail,reviewedModules,version,readAuthorization,readHealth,matchesHealth,send,sleep,fourth=false,fifth=false}){
 demand(CFID.test(account||"")&&typeof token==="string"&&token.length>0&&typeof send==="function"&&typeof readAuthorization==="function","DB_DETACHED_HTTP_CONTEXT");
 demand(!(fourth&&fifth),"DB_FIFTH_PROFILE_CONFLICT");
 (fifth?fifthMailAttemptRef:fourth?fourthMailAttemptRef:thirdMailAttemptRef)(plan);
 const prepared=prepareDetachedMaintenance({stored,legacyDetail,betaDetail,reviewedModules,version});
 demand(prepared.baseline.some(b=>b.name==="DB"&&b.type==="d1"&&b.id===database),"DB_DETACHED_DATABASE_TARGET");
 let createdId=null,stage=0;
 const requestExact=detachedHttpRequest(account,token,send);
 const get=path=>{
  demand([WP+"/versions",WP+"/deployments",WP+"/schedules"].includes(path)||releaseInventoryRead(path)||path===betaWP+"/versions/"+version+"?include=modules"||(createdId!==null&&path===betaWP+"/versions/"+createdId+"?include=modules"),"DB_DETACHED_HTTP_READ_SCOPE");
  return requestExact(path,"GET",undefined,"DB_DETACHED_HTTP_READ");
 };
 const authorize=async()=>{
  const schedules=(await get(WP+"/schedules"))?.schedules;
  demand(Array.isArray(schedules)&&schedules.length>0&&schedules.every(x=>typeof x.cron==="string"),"DB_DETACHED_CRON");
  const cronHash=digest(JSON.stringify(schedules.map(x=>x.cron).sort()));
  const context={plan,runId,database,version,bindingHash:frozenBindings(prepared.baseline),cronHash,normal:prepared.normal};
  const proof=await readAuthorization(context);
  if(fifth)demand(proof===true,"DB_FIFTH_CURRENT_AUTHORIZATION");else (fourth?assertFourthMailAuthorization:assertThirdMailAuthorization)({...context,proof});
 };
 let lastLive=null;
 const readLive=async()=>{
  const live=await detachedFullLive(get);
  lastLive=deployedIdentity(live);return live;
 };
 const beforePost=async()=>{
  const expected=lastLive;demand(expected,"DB_DETACHED_HTTP_LIVE_REQUIRED");
  await authorize();
  demand(matchesHealth(await readHealth(),false)===true&&same(deployedIdentity(await readLive()),expected),"DB_DETACHED_HTTP_PREPOST_DRIFT");
 };
 const io={
  readLive,readVersion:id=>get(betaWP+"/versions/"+id+"?include=modules"),readHealth,matchesHealth,sleep,
  createVersion:async(body,opt)=>{
   demand(stage===0&&same(opt,{deploy:false})&&equalCanonical(body,prepared.body),"DB_DETACHED_HTTP_CREATE_SCOPE");
   stage=1;await beforePost();
   const result=await requestExact(betaWP+"/versions?deploy=false","POST",body,"DB_DETACHED_CREATE");
   demand(UUID.test(result?.id||"")&&result.id!==version,"DB_DETACHED_HTTP_CREATE_RESULT");
   createdId=result.id;return result;
  },
  deployVersion:async body=>{
   demand(stage===1&&createdId&&same(body,{strategy:"percentage",versions:[{version_id:createdId,percentage:100}]}),"DB_DETACHED_HTTP_DEPLOY_SCOPE");
   stage=2;await beforePost();
   return requestExact(WP+"/deployments","POST",body,"DB_DETACHED_DEPLOY");
  }
 };
 return makeDetachedMaintenanceTrial({stored,legacyDetail,betaDetail,reviewedModules,version,io});
}
// Exact HTTP counterpart of the two follow-up transitions. Only the active
// version and the just-created version may be read; no implicit deploy.
export function makeDetachedFollowupWrite({account,token,send,authorize,readHealth,matchesBefore,matchesAfter,sleep,...args}){
 demand(CFID.test(account||"")&&typeof token==="string"&&token.length>0&&typeof send==="function"&&typeof authorize==="function","DB_DETACHED_HTTP_CONTEXT");
 const p=prepareDetachedFollowup(args),requestExact=detachedHttpRequest(account,token,send);
 let createdId=null,stage=0;
 const get=path=>{
  demand([WP+"/versions",WP+"/deployments"].includes(path)||releaseInventoryRead(path)||path===betaWP+"/versions/"+args.version+"?include=modules"||(createdId!==null&&path===betaWP+"/versions/"+createdId+"?include=modules"),"DB_DETACHED_FOLLOWUP_HTTP_READ_SCOPE");
  return requestExact(path,"GET",undefined,"DB_DETACHED_HTTP_READ");
 };
 const io={authorize,readHealth,matchesBefore,matchesAfter,sleep,
  readLive:()=>detachedFullLive(get),
  readVersion:id=>get(betaWP+"/versions/"+id+"?include=modules"),
  createVersion:async(body,opt)=>{
   demand(stage===0&&same(opt,{deploy:false})&&equalCanonical(body,p.body),"DB_DETACHED_HTTP_CREATE_SCOPE");
   stage=1;const result=await requestExact(betaWP+"/versions?deploy=false","POST",body,"DB_DETACHED_CREATE");
   demand(UUID.test(result?.id||"")&&result.id!==args.version,"DB_DETACHED_HTTP_CREATE_RESULT");createdId=result.id;return result;
  },
  deployVersion:async body=>{
   demand(stage===1&&createdId&&same(body,{strategy:"percentage",versions:[{version_id:createdId,percentage:100}]}),"DB_DETACHED_HTTP_DEPLOY_SCOPE");
   stage=2;return requestExact(WP+"/deployments","POST",body,"DB_DETACHED_DEPLOY");
  }
 };
 return makeDetachedFollowupTrial({...args,io});
}
export function assertRecoveryRequest({path,method="GET",body,candidate,runId}){
 demand(SHA.test(candidate||"")&&/^[1-9][0-9]{0,19}$/.test(runId||""),"DB_RECOVERY_CONTEXT");
 const urls=["checkpoints","settings"].map(k=>RECOVERY+"/contents/"+k+"/"+candidate+"/"+runId+".json");
 const url=urls.find(u=>path===u||path.startsWith(u+"?ref="));
 if(method==="GET"&&body===undefined&&path===RECOVERY)return;
 demand(url,"DB_RECOVERY_REQUEST_FORBIDDEN");const settings=url.includes("/contents/settings/");
 if(method==="GET"&&body===undefined&&(path===RECOVERY||path===url+"?ref=main"||path.startsWith(url+"?ref=")&&SHA.test(path.slice((url+"?ref=").length))))return;
 if(method==="PUT"&&path===url&&body&&same(Object.keys(body).sort(),["branch","content","message"])&&body.branch==="main"&&body.message===(settings?"Store encrypted D1 pre-maintenance settings":"Store encrypted D1 recovery checkpoint")&&typeof body.content==="string"&&body.content.length<16000){
  let e;try{e=JSON.parse(Buffer.from(body.content,"base64").toString("utf8"));}catch{}
  demand(e?.version===(settings?2:1)&&e.algorithm==="AES-256-GCM"&&e.candidate===candidate&&e.runId===runId&&same(Object.keys(e).sort(),["algorithm","candidate","ciphertext","nonce","runId","tag","version"])&&/^[a-f0-9]{24}$/.test(e.nonce||"")&&/^[a-f0-9]{32}$/.test(e.tag||"")&&typeof e.ciphertext==="string"&&/^[A-Za-z0-9+/]+={0,2}$/.test(e.ciphertext),"DB_RECOVERY_CIPHERTEXT_REQUIRED");return;
 }
 throw Error("DB_RECOVERY_REQUEST_FORBIDDEN");
}
// Transport boundary: exact target, fixed reads, ordered approved batch writes.
// Adapter independently validates live state, metadata and reviewed modules.
export function makeTransports({account,workerToken,d1Token,githubToken,recoveryToken,prepared,database,runId,ledger,requestJson=request,send=fetch}){
 const {plan,migrations,branch}=prepared||{},base=plan?.base,candidate=plan?.candidate;
 // A partially connected third-attempt adapter must never fall back to the old
 // Worker PATCH or enable live DDL. Remove only after all three transitions are certified.
 demand(plan?.targetVersion!==104,"DB_0104_TRANSPORT_SUSPENDED_PENDING_DETACHED_FLOW");
 demand(CFID.test(account||"")&&[workerToken,d1Token,githubToken,recoveryToken].every(t=>typeof t==="string"&&t.length>0)&&new Set([workerToken,d1Token,githubToken,recoveryToken]).size===4,"DB_RELEASE_SEPARATE_CREDENTIALS_REQUIRED");
 demand(UUID.test(database||"")&&SHA.test(base||"")&&SHA.test(candidate||"")&&branch==="development/db-release-"+String(plan.targetVersion).padStart(4,"0")&&/^[1-9][0-9]{0,19}$/.test(runId||""),"DB_TRANSPORT_CONTEXT");
 const batches=approvedBatches(plan,migrations,ledger),dp="/d1/database/"+database;
 let next=0,workerStage=prepared.restart?1:0,locked=false,published=false;
 const cf=(token,p,o)=>requestJson("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+p,o);
 const read=o=>(o?.method||"GET")==="GET"&&o?.body===undefined;
 return {
  worker:(p,o={})=>{
   if(read(o)&&(["/settings","/versions","/deployments","/schedules"].some(s=>p===WP+s)||(prepared.reapply&&reapplyWorkerVersionRead(p))))return cf(workerToken,p,o);
   demand(locked&&o.body instanceof FormData&&((workerStage===0&&p===WP+"/settings"&&o.method==="PATCH")||(workerStage===1&&next===batches.length&&p===WP&&o.method==="PUT")||(workerStage===2&&published&&p===WP+"/settings"&&o.method==="PATCH")),"DB_TRANSPORT_WORKER_WRITE_FORBIDDEN");
   workerStage++;return requestWorkerMutation(account,workerToken,p,o,send);
  },
  d1:(p,o={})=>{
   if(o.method==="POST"&&p===dp+"/query"&&o.body?.batch){
    demand(locked&&workerStage===1&&next<batches.length,"DB_TRANSPORT_BATCH_STAGE");
    assertExactBatch({database,path:p,method:o.method,body:o.body,approved:batches[next]});next++;return cf(d1Token,p,o);
   }
   demand(p===dp||p===dp+"/query"||p===dp+"/time_travel/bookmark","DB_TRANSPORT_D1_PATH");
   if(!(p===dp+"/query"&&o.method==="POST"&&same(Object.keys(o.body||{}),["sql"])&&[countsSql,busyExtra].includes(o.body.sql)))assertDbRead({path:p,method:o.method,body:o.body,id:database});
   return cf(d1Token,p,o);
  },
  gh:(p,o={})=>{
   const ref=releaseAttemptRef(plan,prepared.restart,prepared.reapply);
   if(read(o))demand(["/git/ref/heads/main","/git/ref/heads/"+branch,"/compare/"+base+"..."+candidate,"/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push","/actions/workflows/426837622/runs?head_sha="+candidate+"&branch=main&event=push"].includes(p)||(prepared.reapply&&reapplyGithubRead(p))||/^\/actions\/runs\/[1-9][0-9]*\/jobs$/.test(p),"DB_TRANSPORT_GITHUB_READ");
   else if(p==="/git/refs"&&o.method==="POST"){demand(!locked&&same(o.body,{ref,sha:candidate}),"DB_TRANSPORT_LOCK");locked=true;}
   else if(p==="/git/refs/heads/main"&&o.method==="PATCH"){demand(locked&&!published&&workerStage===2&&same(o.body,{sha:candidate,force:false}),"DB_TRANSPORT_PUBLISH");published=true;}
   else throw Error("DB_TRANSPORT_GITHUB_WRITE");
   return request("https://api.github.com",githubToken,"/repos/"+REPO+p,o);
  },
  recovery:(p,o)=>{if(read(o)&&((prepared.restart&&p===priorPath+"?ref=main")||(prepared.reapply&&p===mailGeneralSettingsPath+"?ref=main")))return request("https://api.github.com",recoveryToken,p,o);assertRecoveryRequest({path:p,method:o?.method,body:o?.body,candidate,runId});return request("https://api.github.com",recoveryToken,p,o);}
 };
}
// Third-attempt transport, exercised with injected HTTP in offline tests.
// Deliberately separate from the legacy transport. The trusted runner still
// rejects 0104 apply and does not construct this transport.
export function makeThirdAttemptTransports({account,workerToken,d1Token,githubToken,recoveryToken,prepared,database,runId,ledger,key,repositoryId,reviewedModules,send,requestJson,fourth=false,fifth=false}){
 demand(!(fourth&&fifth),"DB_FIFTH_PROFILE_CONFLICT");
 const {plan,migrations,branch,modules}=prepared||{},ref=(fifth?fifthMailAttemptRef:fourth?fourthMailAttemptRef:thirdMailAttemptRef)(plan);
 demand(prepared.reapply===true&&!prepared.restart&&branch==="development/db-release-0104"&&CFID.test(account||"")&&UUID.test(database||"")&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&/^[a-f0-9]{64}$/i.test(key||"")&&Number.isSafeInteger(repositoryId)&&repositoryId>0&&typeof send==="function"&&typeof requestJson==="function","DB_THIRD_TRANSPORT_CONTEXT");
 demand([workerToken,d1Token,githubToken,recoveryToken].every(t=>typeof t==="string"&&t.length>0)&&new Set([workerToken,d1Token,githubToken,recoveryToken]).size===4,"DB_RELEASE_SEPARATE_CREDENTIALS_REQUIRED");
 const batches=approvedBatches(plan,migrations,ledger),dp="/d1/database/"+database;
 demand(Array.isArray(modules)&&modules.every(m=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(m.path)&&typeof m.content==="string"),"DB_THIRD_TRANSPORT_MODULES");
 const oldProof=moduleProof(reviewedModules),newProof=moduleProof(modules.map(m=>({name:m.path.split("/").pop(),content_type:moduleType,content_base64:Buffer.from(m.content,"utf8").toString("base64")})));
 const base=plan.base,candidate=plan.candidate;
 let stage=0,next=0,lockAttempted=false,locked=false,publishAttempted=false,published=false,checkpointStored=false,settingsStored=false,failed=false,transitionBusy=false,active=null;
 const cf=(token,p,o)=>requestJson("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+p,o);
 const git=(p,o)=>requestJson("https://api.github.com",githubToken,"/repos/"+REPO+p,o);
 const rec=(p,o)=>requestJson("https://api.github.com",recoveryToken,p,o);
 const read=o=>(o?.method||"GET")==="GET"&&o?.body===undefined;
 const ready=()=>demand(!failed&&!transitionBusy,"DB_THIRD_TRANSPORT_STOPPED");
 const once=async fn=>{try{return await fn();}catch(e){failed=true;throw e;}};
 const knownVersion=p=>detachedProbeWorkerRead(p)||(active!==null&&p===betaWP+"/versions/"+active+"?include=modules");
 const currentSettings=RECOVERY+"/contents/settings/"+candidate+"/"+runId+".json";
 const currentCheckpoint=RECOVERY+"/contents/checkpoints/"+candidate+"/"+runId+".json";
 const secondSettings=RECOVERY+"/contents/settings/"+secondMailFailedAttempt.candidate+"/"+secondMailFailedAttempt.runId+".json";
 const failedThirdSettings=RECOVERY+"/contents/settings/"+thirdMailFailedAttempt.candidate+"/"+thirdMailFailedAttempt.runId+".json";
 const failedFourthSettings=RECOVERY+"/contents/settings/"+failedFourthAttempt.candidate+"/"+failedFourthAttempt.runId+".json";
 const acquireFifth=fifth?createFifthLockAcquirer({candidate,gh:git}):null;
 const transport={
  worker:(p,o={})=>{
   demand(read(o)&&(["/settings","/versions","/deployments","/schedules"].some(s=>p===WP+s)||reapplyWorkerVersionRead(p)||knownVersion(p)),"DB_THIRD_WORKER_READ_ONLY");
   return cf(workerToken,p,o);
  },
  d1:(p,o={})=>{
   if(o.method==="POST"&&p===dp+"/query"&&o.body?.batch){
    ready();demand(locked&&stage===1&&checkpointStored&&next<batches.length,"DB_THIRD_BATCH_STAGE");
    assertExactBatch({database,path:p,method:o.method,body:o.body,approved:batches[next]});
    const batch=batches[next++];return once(async()=>{const r=await cf(d1Token,p,o);demand(Array.isArray(r)&&r.length===batch.body.batch.length&&r.every(x=>x?.success===true),"DB_THIRD_BATCH_UNCONFIRMED");return r;});
   }
   demand(p===dp||p===dp+"/query"||p===dp+"/time_travel/bookmark","DB_THIRD_D1_PATH");
   if(p===dp+"/time_travel/bookmark")demand(locked&&stage===1&&!checkpointStored,"DB_THIRD_BOOKMARK_STAGE");
   if(!(p===dp+"/query"&&o.method==="POST"&&same(Object.keys(o.body||{}),["sql"])&&[countsSql,busyExtra].includes(o.body.sql)))assertDbRead({path:p,method:o.method,body:o.body,id:database});
   return cf(d1Token,p,o);
  },
  gh:(p,o={})=>{
   if(read(o)){
    demand(["/git/ref/heads/main","/git/ref/heads/"+branch,"/compare/"+base+"..."+candidate,"/actions/workflows/integrated-check.yml/runs?head_sha="+candidate+"&event=push","/actions/workflows/426837622/runs?head_sha="+candidate+"&branch=main&event=push","/git/ref/"+ref.slice(5)].includes(p)||reapplyGithubRead(p)||detachedProbeGithubRead(p)||((fourth||fifth)&&incidentGithubRead(p))||(fifth&&["/git/ref/"+failedFourthAttempt.ref.slice(5),"/actions/runs/"+failedFourthAttempt.runId].includes(p))||/^\/actions\/runs\/[1-9][0-9]*\/jobs$/.test(p),"DB_THIRD_GITHUB_READ");
    return git(p,o);
   }
   ready();
   if(p==="/git/refs"&&o.method==="POST"){
    demand(!lockAttempted&&stage===0&&same(o.body,{ref,sha:candidate}),"DB_THIRD_LOCK_SCOPE");lockAttempted=true;
    return once(async()=>{const r=fifth?(await acquireFifth(),{ref,object:{type:"commit",sha:candidate}}):await git(p,o);demand(r?.ref===ref&&r.object?.type==="commit"&&r.object.sha===candidate,"DB_THIRD_LOCK_UNCONFIRMED");locked=true;return r;});
   }
   if(p==="/git/refs/heads/main"&&o.method==="PATCH"){
    demand(locked&&stage===2&&!publishAttempted&&same(o.body,{sha:candidate,force:false}),"DB_THIRD_PUBLISH_STAGE");publishAttempted=true;
    return once(async()=>{const r=await git(p,o);demand(r?.object?.sha===candidate,"DB_THIRD_PUBLISH_UNCONFIRMED");published=true;return r;});
   }
   throw Error("DB_THIRD_GITHUB_WRITE");
  },
  recovery:(p,o={})=>{
   if(read(o)&&([mailGeneralSettingsPath+"?ref=main",secondSettings+"?ref=main"].includes(p)||((fourth||fifth)&&p===failedThirdSettings+"?ref=main")||(fifth&&p===failedFourthSettings+"?ref=main")))return rec(p,o);
   assertRecoveryRequest({path:p,method:o.method,body:o.body,candidate,runId});
   if(read(o))return rec(p,o);
   ready();
   const isSettings=p===currentSettings;
   demand(locked&&(isSettings?stage===0&&!settingsStored:p===currentCheckpoint&&stage===1&&!checkpointStored),"DB_THIRD_RECOVERY_STAGE");
   // Mark only after the create response is confirmed. The adapter additionally
   // requires immutable-commit and main readbacks before any mutation.
   return once(async()=>{const r=await rec(p,o);demand(r?.content?.path===p.slice((RECOVERY+"/contents/").length)&&SHA.test(r.content.sha||"")&&SHA.test(r.commit?.sha||""),"DB_THIRD_RECOVERY_UNCONFIRMED");if(isSettings)settingsStored=true;else checkpointStored=true;return r;});
  },
  enterDetached:async args=>{
   ready();demand(locked&&stage===0&&settingsStored&&detachedProbeWorkerRead(betaWP+"/versions/"+args.version+"?include=modules")&&same(moduleProof(args.reviewedModules),oldProof),"DB_THIRD_ENTER_STAGE");
   transitionBusy=true;
   return once(async()=>{const run=makeAuthenticatedDetachedMaintenanceWrite({...args,account,token:workerToken,plan,runId,database,key,repositoryId,gh:transport.gh,recovery:transport.recovery,send,fourth,fifth});const r=await run();active=r.version;stage=1;transitionBusy=false;return r;});
  },
  followupDetached:async args=>{
   ready();const exit=args.phase==="exit";
   demand(locked&&active===args.version&&next===batches.length&&checkpointStored&&(exit?stage===2&&published:args.phase==="candidate"&&stage===1&&!publishAttempted)&&same(moduleProof(args.sourceModules),exit?newProof:oldProof)&&same(moduleProof(args.targetModules),newProof),"DB_THIRD_FOLLOWUP_STAGE");
   transitionBusy=true;
   return once(async()=>{const run=makeDetachedFollowupWrite({...args,account,token:workerToken,send});const r=await run();active=r.version;stage=exit?3:2;transitionBusy=false;return r;});
  }
 };
 return transport;
}
// API-shaped adapter. Caller must verify trusted workflow, green exact SHA and scope
// before construction. No direct invocation from a workflow in this phase.
export async function createDbAdapter({restart=false,reapply=false,detachedApply=false,fourth=false,fifth=false,retainedControl=false,reviewedModules,plan,migrations,history,ledger,database,controlDatabase,branch,baseRevision,targetRevision,modules,runId,key,repositoryId,transport,readHealth,probeBlocked,writerBarrier,drainOptions,log}){
 demand(UUID.test(database||"")&&/^development\/db-release-[0-9]{4}$/.test(branch||"")&&branch==="development/db-release-"+String(plan.targetVersion).padStart(4,"0")&&/^renewal-hotfix[1-9][0-9]{0,3}$/.test(baseRevision||""),"DB_ADAPTER_CONTEXT");
 if(reapply){assertReapplyScope(plan,restart);demand(baseRevision==="renewal-hotfix21"&&targetRevision==="renewal-hotfix22","DB_REAPPLY_REVISION");}
 const batches=approvedBatches(plan,migrations,ledger),p="/d1/database/"+database;
 const all=[...history,...migrations];
 demand(history.length===plan.baselineVersion&&all.every((m,i)=>m.version===i+1),"DB_ADAPTER_HISTORY");
 const {worker,d1,gh,recovery}=transport;
 if(detachedApply){
  assertReapplyScope(plan,restart);
  demand(reapply&&key&&Number.isSafeInteger(repositoryId)&&repositoryId>0&&typeof transport.enterDetached==="function"&&typeof transport.followupDetached==="function"&&Array.isArray(reviewedModules)&&reviewedModules.length>=20&&reviewedModules.length<=100,"DB_DETACHED_ADAPTER_CONTEXT");
  moduleProof(reviewedModules);
 }
 const workerRead=(suffix)=>{demand(["/settings","/versions","/deployments","/schedules"].includes(suffix)||(reapply&&reapplyWorkerVersionRead(WP+suffix)),"DB_WORKER_READ_FORBIDDEN");return worker(WP+suffix,{label:"DB_WORKER_READ"});};
 const d1Read=(path,o={})=>{if(!(path===p+"/query"&&o.method==="POST"&&same(Object.keys(o.body||{}),["sql"])&&[countsSql,busyExtra].includes(o.body.sql)))assertDbRead({path,method:o.method,body:o.body,id:database});return d1(path,o)};
 const rows=async sql=>{const r=await d1Read(p+"/query",{method:"POST",body:{sql},label:"DB_READ"});demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&Array.isArray(r[0].results)&&r[0].meta?.served_by_primary===true,"DB_ADAPTER_READ_FAILED");return r[0].results;};
 demand(!fourth||(detachedApply&&reapply&&!restart),"DB_FOURTH_ADAPTER_SCOPE");
 demand(!fifth||(!fourth&&detachedApply&&reapply&&!restart&&retainedControl),"DB_FIFTH_ADAPTER_SCOPE");
 let allowRecoveredVersion=reapply,rollbackStoredControls=null,rollbackVersion=null;
 // During a detached follow-up, the newest uploaded version is deliberately
 // not active yet. Permit precisely the one read-back-verified pending version
 // only inside its pre-deploy authorization, never a general latest exception.
 let pendingAuthorization=null;
 const latest=async()=>{
  const [v,d]=await Promise.all([workerRead("/versions"),workerRead("/deployments")]);
  if(pendingAuthorization!==null){
   const {source,pending}=pendingAuthorization;
   const live=deployedIdentity({deployment:d?.deployments?.[0],versionIds:v?.items?.map(x=>x.id)});
   demand(detachedApply&&!allowRecoveredVersion&&live.version===source&&source===version&&v.items[0]?.id===pending&&v.items[1]?.id===source&&live.versionIds.includes(pending),"DB_DETACHED_AUTH_PENDING_DRIFT");
   return source;
  }
  return selectWorkerVersion(v,d,{rollback:allowRecoveredVersion});
 };
 const settings=async()=>{
  const stored=await workerRead("/settings");
  if(!allowRecoveredVersion){
   if(!detachedApply)return stored;
   const active=await latest();
   const detail=await worker(betaWP+"/versions/"+active+"?include=modules",{label:"DB_DETACHED_ACTIVE_SETTINGS"});
   demand(detail?.id===active&&Array.isArray(detail.bindings)&&await latest()===active,"DB_DETACHED_ACTIVE_SETTINGS");
   return {...stored,bindings:detail.bindings};
  }
  const active=await latest();
  demand(rollbackVersion===null||rollbackVersion===active,"DB_REAPPLY_VERSION_DRIFT");
  const resolved=resolveMailRollbackBindings(stored.bindings,await workerRead("/versions/"+active),active);
  demand(await latest()===active&&(rollbackStoredControls===null||sameControls(rollbackStoredControls,resolved.storedControls)),"DB_REAPPLY_SETTINGS_DRIFT");
  rollbackVersion=active;rollbackStoredControls=resolved.storedControls;
  return {...stored,bindings:resolved.bindings};
 };
 const cron=async()=>{const s=(await workerRead("/schedules")).schedules;demand(Array.isArray(s)&&s.length>0&&s.every(x=>typeof x.cron==="string"),"DB_ADAPTER_CRON_INVALID");return JSON.stringify(s.map(x=>x.cron).sort());};
 const refs=async()=>{demand((await gh("/git/ref/heads/main",{label:"DB_MAIN"})).object?.sha===expectedMain&&(await gh("/git/ref/heads/"+branch,{label:"DB_CANDIDATE"})).object?.sha===plan.candidate,"DB_ADAPTER_REF_CHANGED");};
 const target=async()=>{const m=await d1Read(p,{label:"DB_TARGET"});demand(m?.uuid===database&&m.name==="poppoo-member-portal"&&m.version==="production","DB_ADAPTER_TARGET");};
 const first=await settings(),bindings=first.bindings,initial=controlSnapshot(bindings),normal=restart?priorNormal:initial,bindingHash=frozenBindings(bindings),oldCron=await cron();
 demand(normalControls(normal)&&(!restart||sameControls(initial,strictControls)),"DB_ADAPTER_NOT_NORMAL");assertControlBinding(bindings,controlDatabase,database);
 let version=await latest(),next=0,locked=false,maintenance=false,recoverySaved=false,entered=false,expectedMain=plan.base,activeRevision=baseRevision,uploadAttempted=false,publishAttempted=false,pagesConfirmed=false,exitAttempted=false;
 if(reapply)demand(version===rollbackVersion,"DB_REAPPLY_VERSION_DRIFT");
 if(restart)demand(version.startsWith("490dd8c7-")&&ledger==="absent"&&baseRevision==="renewal-hotfix13"&&targetRevision==="renewal-hotfix14"&&batches.length===7,"DB_RESTART_CONTEXT");
 if(restart&&key){
  const f=await recovery(priorPath+"?ref=main",{method:"GET",label:"DB_PRIOR_SETTINGS"});
  demand(f.type==="file"&&f.encoding==="base64"&&f.path==="settings/"+priorCandidate+"/"+priorRun+".json"&&typeof f.content==="string"&&f.content.length<16000,"DB_PRIOR_FILE");
  const saved=decryptSettings(JSON.parse(Buffer.from(f.content,"base64").toString()),key);
  demand(saved.database===database&&saved.candidate===priorCandidate&&saved.base===priorMain&&saved.runId===priorRun&&saved.workerVersion.startsWith("4914df14-")&&saved.bindingDigest===bindingHash&&saved.cronDigest===digest(oldCron)&&sameControls(saved.controls,normal),"DB_PRIOR_SETTINGS_CHANGED");
  log("DB_PRIOR_SETTINGS_CONFIRMED");
 }
 const verifyReapply=async(requireSnapshot=false)=>{
  if(!reapply)return;
  assertPriorMailAttempt(await gh(mailGeneralLockRead,{label:"DB_REAPPLY_OLD_LOCK"}),await gh(mailGeneralRunRead,{label:"DB_REAPPLY_OLD_RUN"}));
  if(detachedApply){
   if(fifth){await verifyFifthHistoricalAuthorization({plan,runId,key,repositoryId,gh,recovery,database,version,bindingHash,cronHash:digest(oldCron),normal});return;}
   const proof=await readThirdMailAuthorization({plan,runId,key,repositoryId,gh,recovery,historicalOnly:true,fourth});
   (fourth?assertFourthHistoricalAuthorization:assertHistoricalMailAuthorization)({plan,runId,database,version,bindingHash,cronHash:digest(oldCron),normal,proof});
   return;
  }
  if(requireSnapshot){
   demand(key&&repositoryId&&runId!==mailGeneralFailedAttempt.runId,"DB_REAPPLY_NEW_RUN_REQUIRED");
   const f=await recovery(mailGeneralSettingsPath+"?ref=main",{method:"GET",label:"DB_REAPPLY_SETTINGS"});
   demand(f?.type==="file"&&f.encoding==="base64"&&f.path==="settings/"+mailGeneralFailedAttempt.candidate+"/"+mailGeneralFailedAttempt.runId+".json"&&typeof f.content==="string"&&f.content.length<16000,"DB_REAPPLY_SETTINGS_FILE");
   assertMailRollbackSettings(decryptSettings(JSON.parse(Buffer.from(f.content,"base64").toString()),key),{database,version,bindingHash,cronHash:digest(oldCron),normal});
  }
 };
 const checkBinding=async expected=>{const s=await settings(),b=s.bindings;assertControlBinding(b,controlDatabase,database);if(detachedApply)checkDetachedBindings(b,bindings,expected);demand(Array.isArray(b)&&b.length===bindings.length&&frozenBindings(b)===bindingHash&&sameControls(controlSnapshot(b),expected)&&b.filter(x=>x.name==="DB").length===1&&b.some(x=>x.name==="DB"&&x.type==="d1"&&x.id===database),"DB_ADAPTER_BINDING_CHANGED");return s;};
 const checkRemote=async expected=>{await refs();await target();await checkBinding(expected);demand(await latest()===version&&await cron()===oldCron,"DB_ADAPTER_WORKER_DRIFT");};
 const matchesRevisionHealth=(h,strict,revision)=>h?.dbReleaseGateVersion===1&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseGateActive===strict&&h.hotfixRevision===revision&&h.schemaReady===true&&h.featureConfigurationValid===true&&(strict?(h.maintenanceEnabled===true&&h.productionEnabled===false&&h.publicationEnabled===false&&h.discordEnabled===false):normalHealth(h,normal));
 const matchesHealth=(h,strict)=>matchesRevisionHealth(h,strict,activeRevision);
 const checkHealth=async strict=>demand(matchesHealth(await readHealth(),strict),"DB_ADAPTER_GATE_HEALTH");
 const confirmGate=async strict=>confirmGateTransition({readHealth,matches:matchesHealth,fromStrict:!strict,toStrict:strict});
 const idle=async()=>{await ensureNotBusy(rows);demand((await rows(busyExtra))[0]?.n===0,"DB_ADAPTER_MEDIA_BUSY");};
 const counts=await rows(countsSql);
 const integrity=async()=>{demand((await rows("PRAGMA foreign_key_check")).length===0&&same(await rows(countsSql),counts)&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"DB_ADAPTER_INTEGRITY");};
 const checkLedger=async v=>{const t=await rows(tableSql),l=verifyLedger(all.slice(0,v),t,t.length?await rows(ledgerSql):null);demand(l===ledger,"DB_ADAPTER_LEDGER_DRIFT");};
 const checkSchema=async schema=>demand(digest(signature(await rows(schemaSql)))===schema,"DB_ADAPTER_SCHEMA_CHANGED");
 const assertMaintenance=async()=>{demand(maintenance&&locked&&!exitAttempted,"DB_ADAPTER_MAINTENANCE_REQUIRED");await checkRemote(strictControls);await checkHealth(true);};
 let writerProof=null;
 demand(!retainedControl||(!restart&&plan.baselineVersion>=103),"DB_RETAINED_ADAPTER_CONTEXT");
 const assertControlOpen=async()=>{
  const s=await writerBarrier.status();
  demand(s.owner===null,"DB_REAPPLY_CONTROL_CLOSED");
  if(retainedControl)demand(s.retained===8&&Number.isSafeInteger(s.active)&&s.active>=0&&s.totalActive===s.active+8&&Number.isSafeInteger(s.epoch)&&s.epoch>=2,"DB_RETAINED_ADAPTER_PREFLIGHT");
  return s;
 };
 const assertDrained=async()=>{demand(writerProof&&writerBarrier,"DB_ADAPTER_WRITER_PROOF_REQUIRED");const h=await readHealth();demand(h?.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===true,"DB_ADAPTER_CONTROL_HEALTH_MISMATCH");const p=await writerBarrier.verify(writerProof);demand(p?.closed===true&&(restart?p.active===8&&p.retained===8&&p.epoch===2:retainedControl?p.active===0&&p.retained===8&&p.totalActive===8:p.active===0)&&p.owner===runId&&p.epoch===writerProof.epoch,"DB_ADAPTER_WRITER_PROOF_INVALID");};
 const completeDb=async()=>{demand(next===batches.length&&recoverySaved,"DB_ADAPTER_MIGRATIONS_INCOMPLETE");await checkSchema(plan.targetSchemaSha256);await checkLedger(plan.targetVersion);await integrity();};
 const candidateMaintenance=async()=>{demand(uploadAttempted&&activeRevision===targetRevision,"DB_ADAPTER_CANDIDATE_REQUIRED");await assertMaintenance();await assertDrained();await completeDb();};
 const targetModules=()=>modules.map(m=>({name:m.path.split("/").pop(),content_type:moduleType,content_base64:Buffer.from(m.content,"utf8").toString("base64")}));
 const followup=async phase=>{
  const exit=phase==="exit",prior=version,revision=exit?targetRevision:baseRevision;
  const target=targetModules(),detail=await worker(betaWP+"/versions/"+prior+"?include=modules",{label:"DB_DETACHED_FOLLOWUP_SOURCE"});
  const authorize=async context=>{
   demand(context?.phase===phase&&context.version===prior&&["create","deploy"].includes(context.step)&&pendingAuthorization===null,"DB_DETACHED_AUTH_CONTEXT");
   if(context.step==="deploy"){
    demand(UUID.test(context.newVersion||"")&&context.newVersion!==prior,"DB_DETACHED_AUTH_PENDING");
    pendingAuthorization={source:prior,pending:context.newVersion};
   }else demand(context.newVersion===undefined,"DB_DETACHED_AUTH_CONTEXT");
   try{
   // Snapshot verification still refers to the original rollback version,
   // not the newly created maintenance or candidate version.
   if(fifth)await verifyFifthCurrentAuthorization({plan,runId,key,repositoryId,gh,recovery,database,version:rollbackVersion,bindingHash,cronHash:digest(oldCron),normal});
   else {const proof=await readThirdMailAuthorization({plan,runId,key,repositoryId,gh,recovery,fourth});
   (fourth?assertFourthMailAuthorization:assertThirdMailAuthorization)({plan,runId,database,version:rollbackVersion,bindingHash,cronHash:digest(oldCron),normal,proof});}
   demand(locked&&maintenance&&uploadAttempted&&activeRevision===revision&&(exit?pagesConfirmed&&publishAttempted&&expectedMain===plan.candidate&&exitAttempted:!publishAttempted&&!exitAttempted&&expectedMain===plan.base),"DB_DETACHED_FOLLOWUP_STAGE");
   await checkRemote(strictControls);await checkHealth(true);await assertDrained();await completeDb();await idle();
   demand(await probeBlocked()===true,"DB_DETACHED_FOLLOWUP_GATE");
   if(exit){const main=async()=>(await gh("/git/ref/heads/main",{label:"DB_MAIN"})).object?.sha;demand((await waitPublished(gh,main,plan.candidate)).head===plan.candidate,"DB_DETACHED_FOLLOWUP_PAGES");}
   }finally{pendingAuthorization=null;}
  };
  const changed=await transport.followupDetached({phase,version:prior,detail,baseline:bindings,normal,sourceModules:exit?target:reviewedModules,targetModules:target,authorize,readHealth,matchesBefore:h=>matchesRevisionHealth(h,true,revision)&&h.dbReleaseTrackingClosed===true,matchesAfter:h=>matchesRevisionHealth(h,!exit,targetRevision)&&h.dbReleaseTrackingClosed===true});
  demand(UUID.test(changed?.version||"")&&changed.version!==prior&&UUID.test(changed?.deployment||""),"DB_DETACHED_ADAPTER_RESULT");
  version=changed.version;activeRevision=targetRevision;
  demand((await workerRead("/deployments"))?.deployments?.[0]?.id===changed.deployment,"DB_DETACHED_ADAPTER_DEPLOYMENT");
  await checkRemote(exit?normal:strictControls);await checkHealth(!exit);await assertDrained();
 };
 return {
  log,
  assertState:async x=>{demand(x.ledger===ledger&&x.version===plan.baselineVersion+next&&x.schema===(next?batches[next-1].schemaSha256:plan.baselineSchemaSha256),"DB_ADAPTER_STAGE_INVALID");await checkRemote(x.phase==="maintenance"?strictControls:initial);await checkSchema(x.schema);await checkLedger(x.version);await integrity();},
  assertStrictGateDeployed:async()=>{await checkHealth(restart);demand(writerBarrier&&typeof writerBarrier.status==="function","DB_CONTROL_NOT_PROVISIONED");const s=await assertControlOpen(),h=await readHealth();demand(s.owner===null&&h.dbReleaseTrackingClosed===false,"DB_CONTROL_ALREADY_CLOSED");await verifyReapply(Boolean(key));},
  assertIdle:idle,
  acquireLock:async x=>{demand(!locked&&x.base===plan.base&&x.candidate===plan.candidate&&x.target===plan.targetVersion,"DB_ADAPTER_LOCK_CONTEXT");if(restart)await writerBarrier.status();if(reapply){await checkRemote(normal);await checkHealth(false);await verifyReapply(true);await assertControlOpen();}const ref=detachedApply?(fifth?fifthMailAttemptRef:fourth?fourthMailAttemptRef:thirdMailAttemptRef)(plan):releaseAttemptRef(plan,restart,reapply),r=await gh("/git/refs",{method:"POST",body:{ref,sha:plan.candidate},label:"DB_ATTEMPT_LOCK"});demand(r.ref===ref&&r.object?.sha===plan.candidate,"DB_ADAPTER_LOCK_UNCONFIRMED");locked=true;},
  enterMaintenance:async controls=>{
   demand(locked&&!entered&&sameControls(controls,strictControls)&&writerBarrier&&["close","verify","open"].every(k=>typeof writerBarrier[k]==="function"),"DB_ADAPTER_ENTER_FORBIDDEN");entered=true;
   if(restart){
    demand(key&&repositoryId,"DB_PRIOR_SETTINGS_REQUIRED");
    await checkRemote(strictControls);await checkHealth(true);await writerBarrier.status();await idle();
    demand(await probeBlocked()===true,"DB_RESTART_GATE_PROBE");
    maintenance=true;log("DB_MAINTENANCE_RESUMED");return;
   }
   await checkRemote(normal);await checkHealth(false);await idle();
   const snapshot=await persistSettings({point:{database,base:plan.base,candidate:plan.candidate,workerVersion:version,bindingDigest:bindingHash,cronDigest:digest(oldCron),controls:normal,checkedAt:new Date().toISOString()},runId,key,repositoryId,gh:(path,o)=>{assertRecoveryRequest({path,method:o.method,body:o.body,candidate:plan.candidate,runId});return recovery(path,o);}});
   demand(snapshot.durable===true&&snapshot.verified===true,"DB_ADAPTER_SETTINGS_NOT_DURABLE");log("DB_PREMAINTENANCE_SETTINGS_CONFIRMED");
   await checkRemote(normal);await checkHealth(false);await idle();
   if(detachedApply){
    const raw=await workerRead("/settings"),legacyDetail=await workerRead("/versions/"+version),betaDetail=await worker(betaWP+"/versions/"+version+"?include=modules",{label:"DB_DETACHED_SOURCE"});
    if(fifth)await verifyFifthCurrentAuthorization({plan,runId,key,repositoryId,gh,recovery,database,version,bindingHash,cronHash:digest(oldCron),normal});
    else {const proof=await readThirdMailAuthorization({plan,runId,key,repositoryId,gh,recovery,fourth});
    (fourth?assertFourthMailAuthorization:assertThirdMailAuthorization)({plan,runId,database,version,bindingHash,cronHash:digest(oldCron),normal,proof});}
    await checkRemote(normal);await checkHealth(false);await idle();
    const changed=await transport.enterDetached({stored:raw.bindings,legacyDetail,betaDetail,reviewedModules,version,readHealth,matchesHealth});
    demand(UUID.test(changed?.version||"")&&changed.version!==version&&UUID.test(changed?.deployment||""),"DB_DETACHED_ADAPTER_RESULT");
    allowRecoveredVersion=false;version=changed.version;
    const live=await workerRead("/deployments");demand(live?.deployments?.[0]?.id===changed.deployment,"DB_DETACHED_ADAPTER_DEPLOYMENT");
    await checkRemote(strictControls);await checkHealth(true);maintenance=true;
    log("DB_DETACHED_MAINTENANCE_CONFIRMED");return;
   }
   const b=(await checkBinding(normal)).bindings,planned=bindingList(b,strictControls);validateReleaseBindings(b,planned);
   if(restart)await writerBarrier.status();
   await worker(WP+"/settings",{method:"PATCH",body:multipart("settings",{bindings:planned}),label:"DB_STRICT_MAINTENANCE"});
   allowRecoveredVersion=false;const previous=version;version=await latest();demand(version!==previous,"DB_ADAPTER_MAINTENANCE_VERSION_UNCHANGED");await checkBinding(strictControls);
   await confirmGate(true);await checkRemote(strictControls);await checkHealth(true);maintenance=true;
  },
  assertMaintenance,
  drainWriters:async()=>{await assertMaintenance();demand(!writerProof,"DB_ADAPTER_WRITER_PROOF_ALREADY_SET");writerProof=await writerBarrier.close(runId);demand(writerProof?.owner===runId&&Number.isSafeInteger(writerProof.epoch)&&writerProof.epoch>0,"DB_ADAPTER_WRITER_LOCK_INVALID");if(restart)await writerBarrier.verify(writerProof);else await waitForDrain({barrier:writerBarrier,proof:writerProof,...drainOptions});await assertMaintenance();demand(await probeBlocked()===true,"DB_ADAPTER_GATE_PROBE");await assertDrained();await idle();log(restart||retainedControl?"DB_EXACT_EIGHT_RETAINED":"DB_WRITER_DRAIN_CONFIRMED");},
  getRecoveryPoint:async()=>{await assertMaintenance();await assertDrained();const result=await d1Read(p+"/time_travel/bookmark",{label:"DB_BOOKMARK"});return {bookmark:validateBookmark(result),checkedAt:new Date().toISOString()};},
  persistRecoveryPoint:async point=>{await assertMaintenance();await assertDrained();demand(!recoverySaved&&point.database===database&&point.base===plan.base&&point.candidate===plan.candidate,"DB_ADAPTER_RECOVERY_CONTEXT");const r=await persistCheckpoint({point,runId,key,repositoryId,gh:(path,o)=>{assertRecoveryRequest({path,method:o.method,body:o.body,candidate:plan.candidate,runId});return recovery(path,o);}});recoverySaved=r.verified===true&&r.durable===true;return r;},
  writeBatch:async r=>{
   demand(maintenance&&locked&&recoverySaved&&next<batches.length,"DB_ADAPTER_WRITE_NOT_READY");const approved=batches[next];assertExactBatch({database,...r,approved});await assertMaintenance();await assertDrained();await idle();await checkSchema(next?batches[next-1].schemaSha256:plan.baselineSchemaSha256);await checkLedger(plan.baselineVersion+next);
   // Consume the attempt before network I/O; even an ambiguous failure cannot retry.
   next++;return d1(r.path,{method:r.method,body:r.body,label:"DB_APPROVED_MIGRATION"});
  },
  assertIntegrity:integrity,
  uploadCandidateWorker:async()=>{
   demand(!uploadAttempted&&expectedMain===plan.base&&/^renewal-hotfix[1-9][0-9]{0,3}$/.test(targetRevision||"")&&Number(targetRevision.replace('renewal-hotfix',''))>Number(baseRevision.replace('renewal-hotfix','')),"DB_ADAPTER_UPLOAD_CONTEXT");
   await assertMaintenance();await assertDrained();await completeDb();await idle();
   demand(Array.isArray(modules)&&modules.length>=20&&modules.length<=100&&new Set(modules.map(m=>m.path)).size===modules.length&&modules.every(m=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(m.path)&&typeof m.content==="string")&&modules.some(m=>m.path==="portal-worker/index.js"&&m.content.includes('hotfixRevision:"'+targetRevision+'"')&&m.content.includes("dbReleaseGateVersion:1")),"DB_ADAPTER_MODULES_INVALID");
   if(detachedApply){uploadAttempted=true;await followup("candidate");await candidateMaintenance();log("DB_DETACHED_CANDIDATE_CONFIRMED");return;}
   const current=await checkBinding(strictControls),planned=bindingList(current.bindings);validateReleaseBindings(current.bindings,planned);
   demand(/^\d{4}-\d{2}-\d{2}$/.test(current.compatibility_date||""),"DB_ADAPTER_METADATA_INVALID");
   const meta={main_module:"index.js",bindings:planned,compatibility_date:current.compatibility_date,compatibility_flags:current.compatibility_flags||[]};
   for(const k of ["usage_model","limits","placement","observability","logpush","tail_consumers","cache_options"])if(current[k]!==undefined&&current[k]!==null)meta[k]=current[k];
   const form=multipart("metadata",meta);for(const m of modules){const n=m.path.split("/").pop();form.append(n,new Blob([m.content],{type:"application/javascript+module"}),n);}
   uploadAttempted=true;const old=version;
   await worker(WP,{method:"PUT",body:form,label:"DB_CANDIDATE_WORKER_UPLOAD"});
   if(restart)await poll(async()=>{const v=await latest();if(v===old)return false;version=v;return true;},"DB_ADAPTER_WORKER_UNCHANGED");
   else {const deployed=await latest();demand(deployed!==old,"DB_ADAPTER_WORKER_UNCHANGED");version=deployed;}activeRevision=targetRevision;
   await poll(async()=>{await checkHealth(true);return true;},"DB_ADAPTER_CANDIDATE_HEALTH");
   await candidateMaintenance();
  },
  assertCandidateMaintenance:candidateMaintenance,
  publishCandidateMain:async()=>{
   demand(!publishAttempted&&expectedMain===plan.base,"DB_ADAPTER_MAIN_WRITE_FORBIDDEN");await candidateMaintenance();await idle();publishAttempted=true;
   const r=await gh("/git/refs/heads/main",{method:"PATCH",body:{sha:plan.candidate,force:false},label:"DB_MAIN_FAST_FORWARD"});
   demand(r.object?.sha===plan.candidate,"DB_ADAPTER_MAIN_UNCONFIRMED");expectedMain=plan.candidate;
  },
  waitCandidatePages:async()=>{
   demand(publishAttempted&&expectedMain===plan.candidate&&!pagesConfirmed,"DB_ADAPTER_PAGES_CONTEXT");
   const main=async()=>(await gh("/git/ref/heads/main",{label:"DB_MAIN"})).object?.sha;
   const r=await waitPublished(gh,main,plan.candidate);
   demand(r.head===plan.candidate,"DB_ADAPTER_PAGES_HEAD_DRIFT");
   await candidateMaintenance();pagesConfirmed=true;return r;
  },
  exitMaintenance:async()=>{
   demand(pagesConfirmed&&!exitAttempted,"DB_ADAPTER_EXIT_FORBIDDEN");await candidateMaintenance();await idle();
   if(detachedApply){exitAttempted=true;await followup("exit");maintenance=false;log("DB_DETACHED_EXIT_CONFIRMED");return;}
   const b=(await checkBinding(strictControls)).bindings,planned=bindingList(b,normal);validateReleaseBindings(b,planned);
   exitAttempted=true;
   await worker(WP+"/settings",{method:"PATCH",body:multipart("settings",{bindings:planned}),label:"DB_EXIT_MAINTENANCE"});
   if(restart)await poll(async()=>{const v=await latest();if(v===version)return false;await checkBinding(normal);version=v;return true;},"DB_EXIT_SETTINGS");
   else {const previous=version;version=await latest();demand(version!==previous,"DB_ADAPTER_EXIT_VERSION_UNCHANGED");await checkBinding(normal);}
   await confirmGate(false);await checkRemote(normal);await checkHealth(false);maintenance=false;
  },
  assertFinalHealth:async()=>{
   demand(exitAttempted&&!maintenance&&pagesConfirmed,"DB_ADAPTER_FINAL_STATE");await checkRemote(normal);await checkHealth(false);
   // Once normal operation resumes, account counts may legitimately change.
   await checkSchema(plan.targetSchemaSha256);await checkLedger(plan.targetVersion);
   demand((await rows("PRAGMA foreign_key_check")).length===0,"DB_ADAPTER_FINAL_FOREIGN_KEYS");
   await assertDrained();await writerBarrier.open(writerProof);const h=await readHealth();demand(h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===false,"DB_CONTROL_HEALTH_REOPEN_UNCONFIRMED");
  }
 };
}
