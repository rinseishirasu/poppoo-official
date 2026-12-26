// One-pass release. No production calls on import or without an exact approved SHA.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {appendFileSync,openSync,closeSync,existsSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {DatabaseSync} from "node:sqlite";
const REPO="rinseishirasu/poppoo-official",WORKER="poppoo-member-portal",HEALTH="https://poppoo-member-portal.rinsei-shirasu.workers.dev/health",REV="renewal-update-rc1";
const SHA=/^[0-9a-f]{40}$/,CFID=/^[a-f0-9]{32}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const critical={PORTAL_MAINTENANCE:"true",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"};
const demand=(condition,code)=>{if(!condition)throw Error(code);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const git=(...args)=>execFileSync("git",args,{encoding:"utf8",maxBuffer:32*1024*1024,stdio:["ignore","pipe","ignore"]}).trimEnd();
const source=(sha,path)=>execFileSync("git",["show",sha+":"+path],{encoding:"utf8",maxBuffer:32*1024*1024,stdio:["ignore","pipe","ignore"]});
const schemaSql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name<>'d1_migrations' AND tbl_name<>'d1_migrations' ORDER BY type,name";
// Normalize only SQL formatting, not literal contents or token boundaries.
// Keep comments and quoted identifiers verbatim. A comma outside those
// regions is a delimiter; spacing around it cannot change the SQL meaning.
export function normalizeSchemaSQL(sql){
 const token=/(?:--[^\r\n]*(?:\r\n|\r|\n|$)|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:[^"]|"")*"|`(?:[^`]|``)*`|\[[^\]]*\]|[ \t\r\n\f]+|,|[\s\S])/gy;
 let result="",pending=false,comma=false,i=0;
 while(i<sql.length){
  token.lastIndex=i;
  const match=token.exec(sql);
  demand(match&&match.index===i,"SCHEMA_SQL_TOKEN_INVALID");
  const t=match[0];i=token.lastIndex;
  if(/^[ \t\r\n\f]+$/.test(t)){pending=true;continue;}
  if(t===","){result+=",";pending=false;comma=true;continue;}
  // sqlite_master contains valid SQL; fail closed on unterminated quotes.
  demand(!["'","\"","`","["].includes(t),"SCHEMA_SQL_QUOTE_INVALID");
  if(pending&&!comma&&result.length)result+=" ";
  result+=t;pending=false;comma=false;
 }
 return result;
}
export function signature(rows){return JSON.stringify(rows.map(({type,name,tbl_name,sql})=>[type,name,tbl_name,normalizeSchemaSQL(sql)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));}
export function buildSchemas(install,migrations){
 const db=new DatabaseSync(":memory:");try{
 db.exec(install);db.exec("PRAGMA foreign_keys=ON");
 const results=new Map();
 for(const {version,sql} of migrations){if(version<10)continue;db.exec(sql);if(version>=70)results.set(version,signature(db.prepare(schemaSql).all()));}
 return results;
 }finally{db.close();}
}
export function identifySchema(schemas,rows){
 const actual=signature(rows),matches=[...schemas].filter(([,sig])=>sig===actual).map(([v])=>v);
 demand(matches.length===1,"SCHEMA_UNKNOWN_OR_AMBIGUOUS");return matches[0];
}
export function groupedBindings(bindings,keys,enableRelease=true){
 const names=new Set(bindings.map(b=>b.name));demand(names.size===bindings.length,"DUPLICATE_BINDINGS");
 const map=new Map(bindings.map(b=>[b.name,b])),group=map.get("PORTAL_FEATURE_FLAGS");
 let flags={};
 if(group){const raw=group.type==="json"?group.json:group.type==="plain_text"?JSON.parse(group.text):null;
 demand(raw?.version===1&&Object.keys(raw).length===2&&raw.flags&&typeof raw.flags==="object"&&!Array.isArray(raw.flags),"INVALID_GROUPED_FLAGS");
 flags={...raw.flags};}
 for(const [key,value] of Object.entries(flags))demand(keys.includes(key)&&typeof value==="boolean","INVALID_GROUPED_KEY");
 for(const key of keys){const value=map.get(key);if(value){demand(value.type==="plain_text"&&["true","false"].includes(value.text),"INVALID_LEGACY_FLAG");flags[key]=value.text==="true";}}
 // The four explicit new release features; preserve all other existing values.
 if(enableRelease)for(const key of ["PORTAL_MEDIA_INTAKE_ENABLED","PORTAL_MEDIA_PUBLICATION_ENABLED","PORTAL_SCHEDULED_PUBLICATION_ENABLED","PORTAL_OFFICIAL_PROJECTS_ENABLED"])demand(keys.includes(key),"RELEASE_FLAG_MISSING"),flags[key]=true;
 return {version:1,flags};
}
function bindingList(existing,overrides={},remove=new Set(),extra=[]){
 const out=existing.filter(b=>!remove.has(b.name)&&!Object.hasOwn(overrides,b.name)).map(b=>({name:b.name,type:"inherit"}));
 for(const [name,text] of Object.entries(overrides))out.push({name,type:"plain_text",text});
 out.push(...extra);
 demand(new Set(out.map(x=>x.name)).size===out.length,"BINDING_COLLISION");return out;
}
// Keep the production sender scoped across configuration and code releases.
export function isPortalSender(b){
 return b?.type==="send_email" && b.name==="POPPOO_MAIL_SENDER"
   && Array.isArray(b.allowed_sender_addresses) && b.allowed_sender_addresses.length===1
   && b.allowed_sender_addresses[0]==="noreply@poppoo.jp"
   && b.destination_address==null && b.allowed_destination_addresses==null;
}
// Only a preconfigured public read limiter may be inherited. Its fixed window
// matches the Worker's Retry-After. The site chooses its own tested threshold.
const limiterName="POPPOO_PUBLIC_API_LIMITER",limiterFlag="POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED";
export function publicLimitSnapshot(bindings){
 const flags=bindings.filter(b=>b.name===limiterFlag);
 const limits=bindings.filter(b=>b.name===limiterName||b.type==="ratelimit");
 demand(flags.length<=1&&flags.every(b=>b.type==="plain_text"&&["true","false"].includes(b.text)),"PUBLIC_LIMIT_FLAG_INVALID");
 demand(limits.length<=1&&(!flags.length||flags[0].text!=="true"||limits.length===1),"PUBLIC_LIMIT_BINDING_REQUIRED");
 if(!limits.length)return null;
 const b=limits[0],s=b.simple;
 demand(b.name===limiterName&&b.type==="ratelimit"&&typeof b.namespace_id==="string"&&/^[1-9][0-9]*$/.test(b.namespace_id)
  &&Object.keys(b).every(k=>["name","type","namespace_id","simple"].includes(k))
  &&s&&Number.isSafeInteger(s.limit)&&s.limit>0&&s.period===60
  &&Object.keys(s).every(k=>["limit","period","mitigation_timeout"].includes(k))
  &&(!Object.hasOwn(s,"mitigation_timeout")||s.mitigation_timeout===0),"PUBLIC_LIMIT_BINDING_INVALID");
 return [b.namespace_id,s.limit,s.period];
}
function assertLimitInheritance(existing,planned){
 publicLimitSnapshot(existing);
 demand(!planned.some(b=>b.type==="ratelimit"),"PUBLIC_LIMIT_INHERIT_REQUIRED");
 for(const name of [limiterName,limiterFlag]){
  const entries=planned.filter(b=>b.name===name);
  demand(entries.length===existing.filter(b=>b.name===name).length&&entries.every(b=>b.type==="inherit"&&Object.keys(b).length===2),"PUBLIC_LIMIT_INHERIT_REQUIRED");
 }
}
// Resolve inherited types against the settings snapshot before any mutation.
export function variableCount(existing,planned){
 assertLimitInheritance(existing,planned);
 const prior=new Map(existing.map(x=>[x.name,x]));
 const sender="POPPOO_MAIL_SENDER";
 if(existing.some(b=>b.type==="send_email"||b.name===sender)){
  demand(existing.filter(b=>b.type==="send_email"||b.name===sender).length===1 && isPortalSender(prior.get(sender)) &&
    planned.filter(b=>b.name===sender).length===1 && planned.some(b=>b.name===sender&&b.type==="inherit"),"MAIL_SENDER_INHERIT_REQUIRED");
 }
 const resolved=planned.map(x=>{
  const b=x.type==="inherit"?prior.get(x.name):x;
  if(b?.type==="send_email"||x.name===sender)demand(isPortalSender(b),"MAIL_SENDER_SCOPE");
  return b?.type;
 });
 demand(resolved.every(t=>["plain_text","json","secret_text","d1","kv_namespace","send_email","ratelimit"].includes(t)),"PLANNED_BINDING_TYPE_UNKNOWN");
 return resolved.filter(t=>["plain_text","json","secret_text"].includes(t)).length;
}
export function validateReleaseBindings(existing,planned,label="VARIABLE_COUNT_LIMIT"){
 const count=variableCount(existing,planned);
 demand(count<=64,label+" COUNT "+count);
 return count;
}
// These RC4 hotfix1 flags are gated by productionReady (directly or
// via the calendar/export gate). Authentication, deletion, recovery,
// notifications and other operational controls are never compacted here.
const MAINTENANCE_SAFE_FLAGS=Object.freeze([
 "PORTAL_CALENDAR_ENABLED","PORTAL_CALENDAR_ICS_ENABLED","PORTAL_ACTIVITY_ANALYTICS_ENABLED",
 "PORTAL_ACTIVITY_EXPORT_ENABLED","PORTAL_EXTENDED_EXPORT_ENABLED","PORTAL_BUSINESS_NAVIGATION_ENABLED",
 "PORTAL_MEMBER_CARDS_ENABLED","PORTAL_MEMBER_REFLECTIONS_ENABLED","PORTAL_UNIFIED_SEARCH_ENABLED",
 "PORTAL_STAFF_NOTICES_ENABLED","PORTAL_MONTHLY_PLAN_ENABLED","PORTAL_CREATIVE_ASSETS_ENABLED",
 "PORTAL_KNOWLEDGE_CENTER_ENABLED"
]);
export function maintenancePlan(existing,keys,allowCompaction){
 const direct=bindingList(existing,critical);
 if(variableCount(existing,direct)<=64)return {overrides:{...critical},remove:new Set(),count:variableCount(existing,direct)};
 demand(allowCompaction,"MAINTENANCE_COMPACTION_BASE_UNVERIFIED");
 const snapshot=groupedBindings(existing,keys,false);
 const overrides={...critical,PORTAL_FEATURE_FLAGS:JSON.stringify(snapshot)};
 demand(Buffer.byteLength(overrides.PORTAL_FEATURE_FLAGS)<=5120,"GROUPED_CONFIG_TOO_LARGE");
 const remove=new Set();
 for(const name of MAINTENANCE_SAFE_FLAGS){
  if(!existing.some(x=>x.name===name&&x.type==="plain_text")||!keys.includes(name))continue;
  remove.add(name);
  const planned=bindingList(existing,overrides,remove);
  const count=variableCount(existing,planned);
  if(count<=64)return {overrides,remove,count};
 }
 throw Error("MAINTENANCE_VARIABLE_COUNT_LIMIT COUNT "+variableCount(existing,bindingList(existing,overrides,remove)));
}
export function migrationQuery(m,ledger){
 const sql=m.sql+(ledger?"\nINSERT INTO d1_migrations(name) VALUES ('"+m.name+"');":"");
 demand(Buffer.byteLength(sql)<=95000,"MIGRATION_TOO_LARGE_FOR_QUERY");
 return sql;
}
const multipart=(name,value)=>{const f=new FormData();f.append(name,new Blob([JSON.stringify(value)],{type:"application/json"}));return f;};
async function request(base,token,path,{method="GET",body,label="API"}={}){
 const headers={Authorization:"Bearer "+token,Accept:"application/json"};
 if(base.includes("github.com")){headers["X-GitHub-Api-Version"]="2022-11-28";headers.Accept="application/vnd.github+json";if(method==="GET")headers["Cache-Control"]="no-cache";}
 if(body!==undefined&&!(body instanceof FormData)){headers["Content-Type"]="application/json";body=JSON.stringify(body);}
 let response;try{response=await fetch(base+path,{method,headers,body,redirect:"error",signal:AbortSignal.timeout(120000)});}catch{throw Error(label+"_NETWORK_OR_TIMEOUT");}
 // Never log response bodies; they may contain settings or credentials.
 demand(response.ok,label+"_HTTP_"+response.status);
 let json;try{json=await response.json();}catch{throw Error(label+"_RESPONSE_INVALID");}
 if(base.includes("api.cloudflare.com")){demand(json.success===true,label+"_UNSUCCESSFUL");return json.result;}
 return json;
}
async function health(){const r=await fetch(HEALTH,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});demand(r.ok,"HEALTH_HTTP_"+r.status);return r.json();}
async function poll(check,code,attempts=36){for(let i=0;i<attempts;i++){try{if(await check())return;}catch{}await wait(5000);}throw Error(code);}
const bool=(b,name)=>{const r=b.find(x=>x.name===name);if(!r)return "false";demand(r.type==="plain_text"&&["true","false"].includes(r.text),"CRITICAL_FLAG_INVALID");return r.text;};
// HF06/HF08: the deployed artifact is produced by the repository Pages workflow.
// A single allowlisted generated-language commit is permitted only with matching
// bot identity, parent and successful SEO workflow. Other drift fails closed.
const PAGES_WORKFLOW=426837622,SEO_WORKFLOW=430399236;
const SEO_FILES=new Set(["sitemap.xml","lang-en.html","lang-id.html","lang-ko.html","lang-th.html","lang-zh-Hans.html","lang-zh-Hant.html"]);
export function isAllowedSEOCommit(sha,head,comparison,commit){
 return SHA.test(head)&&comparison.ahead_by===1&&comparison.behind_by===0&&comparison.merge_base_commit?.sha===sha
  &&commit.sha===head&&commit.parents?.length===1&&commit.parents[0].sha===sha
  &&commit.author?.login==="github-actions[bot]"&&commit.committer?.login==="github-actions[bot]"
  &&commit.commit?.message==="Refresh SEO metadata"&&Array.isArray(commit.files)&&commit.files.length>0
  &&new Set(commit.files.map(f=>f.filename)).size===commit.files.length
  &&commit.files.every(f=>SEO_FILES.has(f.filename)&&f.status==="modified")
  &&comparison.files?.length===commit.files.length
  &&comparison.files.every(f=>commit.files.some(c=>c.filename===f.filename&&c.status===f.status));
}
export function successfulMainRun(r,sha,id,name){
 return r?.workflow_id===id&&r.name===name&&r.head_sha===sha&&r.head_branch==="main"&&r.event==="push"&&r.status==="completed"&&r.conclusion==="success";
}
export function deployJobSucceeded(jobs){
 return Array.isArray(jobs)&&jobs.some(j=>j.name==="deploy"&&j.status==="completed"&&j.conclusion==="success"&&j.steps?.some(s=>s.name==="Deploy"&&s.status==="completed"&&s.conclusion==="success"));
}
export function isStaleAncestorRead(sha,head,c){return SHA.test(head)&&head!==sha&&c.status==="behind"&&c.ahead_by===0&&c.behind_by>0&&c.merge_base_commit?.sha===head&&c.base_commit?.sha===sha;}
export async function publishedMain(gh,main,sha){
 const head=await main();demand(SHA.test(head),"MAIN_HEAD_INVALID");
 if(head!==sha){
  const comparison=await gh("/compare/"+sha+"..."+head,{label:"SEO_COMPARE"});
  if(isStaleAncestorRead(sha,head,comparison))return null;
  const commit=await gh("/commits/"+head,{label:"SEO_COMMIT"});
  demand(isAllowedSEOCommit(sha,head,comparison,commit),"MAIN_CHANGED_UNEXPECTEDLY");
  const seo=await gh("/actions/workflows/"+SEO_WORKFLOW+"/runs?head_sha="+sha+"&branch=main&event=push",{label:"SEO_RUNS"});
  if(!seo.workflow_runs?.some(r=>successfulMainRun(r,sha,SEO_WORKFLOW,"Generate SEO metadata")))return null;
 }
 const pages=await gh("/actions/workflows/"+PAGES_WORKFLOW+"/runs?head_sha="+sha+"&branch=main&event=push",{label:"PAGES_RUNS"});
 const run=pages.workflow_runs?.find(r=>successfulMainRun(r,sha,PAGES_WORKFLOW,"Deploy static site to GitHub Pages"));
 if(!run)return null;
 const jobs=(await gh("/actions/runs/"+run.id+"/jobs",{label:"PAGES_JOBS"})).jobs;
 if(!deployJobSucceeded(jobs))return null;
 return await main()===head?{head,runId:run.id}:null;
}
async function waitPublished(gh,main,sha){
 for(let i=0;i<120;i++){const result=await publishedMain(gh,main,sha);if(result)return result;await wait(5000);}
 throw Error("PAGES_WORKFLOW_UNCONFIRMED");
}
const controlsValid=o=>o&&Object.keys(o).sort().join(",")===Object.keys(critical).sort().join(",")&&Object.values(o).every(v=>v==="true"||v==="false");
function maintenanceHealth(h){return h.ok===true&&h.revision===REV&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.maintenanceEnabled===true&&h.productionEnabled===false&&h.publicationEnabled===false&&h.discordEnabled===false&&h.scheduledProjectSchemaReady===true&&h.scheduledNewsSchemaReady===true&&h.auditDiffSchemaReady===true&&h.passwordKdfConfigValid===true;}
function normalHealth(h,normal){return h.ok===true&&h.revision===REV&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.productionEnabled===true&&h.publicationEnabled===true&&h.maintenanceEnabled===false&&h.scheduledPublicationEnabled===true&&h.auditDiffSchemaReady===true&&h.passwordKdfConfigValid===true&&h.discordEnabled===(normal.PORTAL_DISCORD_ENABLED==="true");}
// Only non-secret settings are hashed; no credentials are persisted.
function bindingDigest(bindings){
 const limit=publicLimitSnapshot(bindings);
 return createHash("sha256").update(JSON.stringify(bindings.filter(b=>!Object.hasOwn(critical,b.name)).map(b=>[b.name,b.type,b.type==="plain_text"?b.text:b.type==="json"?b.json:b.type==="d1"?b.id:b.type==="kv_namespace"?b.namespace_id:b.type==="ratelimit"?limit:b.type==="send_email"?[b.allowed_sender_addresses,b.destination_address,b.allowed_destination_addresses]:null]).sort((a,b)=>a[0].localeCompare(b[0])))).digest("hex");
}
function loadMigrations(sha){
 const m=git("ls-tree","-r","--name-only",sha,"portal-worker/migrations").split("\n").filter(x=>/\/\d{4}_.+\.sql$/.test(x)).map(path=>({path,name:path.split("/").pop(),version:Number(path.split("/").pop().slice(0,4)),sql:source(sha,path)})).sort((a,b)=>a.version-b.version);
 demand(m.length===96&&m.every((x,i)=>x.version===i+1),"MIGRATION_SEQUENCE_INVALID");return m;
}
export function recoverableCheckpoint(entries,migrations,sha){
 const steps=entries.map(x=>x.step);
 const ordered=["START_WRITE","MAINTENANCE_CONFIRMED",...migrations.filter(m=>m.version>70).flatMap(m=>["MIGRATION_START_"+m.name,"MIGRATION_OK_"+m.name]),"WORKER_UPLOAD_START","WORKER_HEALTH_OK","RESUME_CHECKPOINT","MAIN_FAST_FORWARD_START"];
 const allowed=["KV_CREATED","CRON_CONFIGURED","PAGES_DEPLOYED"];
 const fixed=steps.filter(s=>!allowed.includes(s));
 demand(JSON.stringify(fixed)===JSON.stringify([...ordered,"STOP_MAINTENANCE_CONFIRMED"]),"RESUME_STAGE_UNSAFE");
 const c=entries.find(x=>x.step==="RESUME_CHECKPOINT"),stop=entries.at(-1);
 demand(c?.commit===sha&&controlsValid(c.normal)&&c.normal.PORTAL_MAINTENANCE==="false"&&c.normal.PORTAL_PUBLICATION_ENABLED==="true"&&c.normal.PORTAL_TEST_MODE==="false"&&c.normal.PORTAL_RECOVERY_ENABLED==="false"&&UUID.test(c.database||"")&&CFID.test(c.kv||"")&&/^[a-f0-9]{64}$/.test(c.digest||"")&&typeof c.counts==="string"&&Array.isArray(c.cron)&&c.cron.length>0&&c.cron.every(x=>typeof x==="string")&&UUID.test(stop.version||""),"RESUME_CHECKPOINT_INVALID");
 return {...c,version:stop.version};
}
async function ensureNoLegacyPending(rows){
 const pending=await rows("SELECT COUNT(*) AS n FROM legacy_private_migration_pending j JOIN private_media_objects o ON o.id=j.id WHERE o.state IN ('reserved','ready') AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments a WHERE a.object_id=j.id)");
 const reserved=await rows("SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'");
 const copies=await rows("SELECT COUNT(*) AS n FROM legacy_media_remaining WHERE reason='copy-pending'");
 demand(pending[0]?.n===0&&reserved[0]?.n===0&&copies[0]?.n===0,"LEGACY_COPY_PENDING_REVIEW_REQUIRED");
}
async function ensureNotBusy(rows){
 const q=[["publication_jobs","state='processing'"],["collab_publication_jobs","state='processing'"],["event_master_jobs","state IN ('prepared','ready','applying')"],["participation_events","state='publishing'"],["review_notifications","state='sending'"],["message_notifications","state='sending'"],["member_communication_deliveries","state='sending'"],["communication_shared_deliveries","state='sending'"]];
 for(const [t,where] of q){const r=await rows("SELECT COUNT(*) AS n FROM "+t+" WHERE "+where);demand(r[0]?.n===0,"IN_FLIGHT_"+t.toUpperCase());}
}
// Resume is deliberately limited to the post-main / pre-cutoff checkpoint.
// No SQL migration, Worker upload, KV creation, or main mutation in this path.
async function resumeRelease({sha,cf,gh,wp,settings,main,latest}){
 const journal=join(tmpdir(),"poppoo-renewal-"+sha+".jsonl"),resumeJournal=join(tmpdir(),"poppoo-renewal-resume-"+sha+".jsonl");
 demand(existsSync(journal)&&!existsSync(resumeJournal),"RESUME_JOURNAL_UNAVAILABLE");
 const migrations=loadMigrations(sha),entries=readFileSync(journal,"utf8").trim().split(/\r?\n/).map(JSON.parse),c=recoverableCheckpoint(entries,migrations,sha);
 const schemas=buildSchemas(source(sha,"portal-worker/install-v1.sql"),migrations);
 const original=await settings(),bindings=original.bindings;
 demand(Array.isArray(bindings)&&bindingDigest(bindings)===c.digest&&Object.entries(critical).every(([k,v])=>bool(bindings,k)===v),"RESUME_BINDINGS_CHANGED");
 demand(await latest()===c.version&&maintenanceHealth(await health()),"RESUME_WORKER_NOT_VERIFIED");
 demand(bindings.some(b=>b.name==="DB"&&b.type==="d1"&&b.id===c.database)&&bindings.some(b=>b.name==="MEDIA_KV"&&b.type==="kv_namespace"&&b.namespace_id===c.kv),"RESUME_TARGET_MISMATCH");
 demand((await cf("/d1/database/"+c.database,{label:"D1_IDENTITY"})).name===WORKER,"D1_TARGET_MISMATCH");
 demand((await cf("/storage/kv/namespaces/"+c.kv,{label:"KV_IDENTITY"})).id===c.kv,"KV_TARGET_MISMATCH");
 const actualCron=(await cf(wp+"/schedules",{label:"CRON_VERIFY"})).schedules;
 demand(Array.isArray(actualCron)&&JSON.stringify(actualCron.map(x=>x.cron).sort())===JSON.stringify([...c.cron].sort()),"RESUME_CRON_CHANGED");
 const rows=async(sql)=>{const r=await cf("/d1/database/"+c.database+"/query",{method:"POST",body:{sql},label:"D1_QUERY"});demand(Array.isArray(r)&&r.length&&r.every(x=>x.success===true),"D1_STATEMENT_FAILED");return r[0].results;};
 const counts=()=>rows("SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status");
 const policy=()=>rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1");
 const integrity=async()=>{demand(identifySchema(schemas,await rows(schemaSql))===96,"FINAL_SCHEMA_FAILED");demand((await rows("PRAGMA foreign_key_check")).length===0&&JSON.stringify(await counts())===c.counts,"FINAL_INTEGRITY_FAILED");};
 await integrity();await ensureNotBusy(rows);await ensureNoLegacyPending(rows);
 const ledger=(await rows("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")).length===1;
 if(ledger){const applied=new Set((await rows("SELECT name FROM d1_migrations")).map(x=>x.name));demand(migrations.filter(m=>m.version>70).every(m=>applied.has(m.name)),"MIGRATION_LEDGER_MISMATCH");}
 demand((await policy())[0]?.stopped===0,"RESUME_CUTOFF_ALREADY_CHANGED");
 validateReleaseBindings(bindings,bindingList(bindings,c.normal));
 const published=await waitPublished(gh,main,sha);
 demand(await main()===published.head&&await latest()===c.version&&maintenanceHealth(await health())&&bindingDigest((await settings()).bindings)===c.digest,"RESUME_STATE_CHANGED");
 await ensureNotBusy(rows);await ensureNoLegacyPending(rows);
 const fd=openSync(resumeJournal,"wx");closeSync(fd);
 const log=step=>{appendFileSync(resumeJournal,JSON.stringify({at:new Date().toISOString(),step})+"\n");console.log(step);};
 const patch=async overrides=>{
  const b=(await settings()).bindings;demand(bindingDigest(b)===c.digest,"RESUME_BINDINGS_CHANGED");
  const planned=bindingList(b,overrides);validateReleaseBindings(b,planned);
  await cf(wp+"/settings",{method:"PATCH",body:multipart("settings",{bindings:planned}),label:"WORKER_SETTINGS_PATCH"});
  const after=(await settings()).bindings;demand(bindingDigest(after)===c.digest&&after.length===planned.length&&Object.entries(overrides).every(([k,v])=>bool(after,k)===v),"SETTINGS_READBACK_MISMATCH");
 };
 let restore=false;
 try{
  log("RECOVERY_PRECHECK_OK");log("LEGACY_CUTOFF_START");
  await rows("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1 AND stopped=0");
  demand((await policy())[0]?.stopped===1,"CUTOFF_UNCONFIRMED");log("LEGACY_CUTOFF_CONFIRMED");
  demand(await main()===published.head&&await latest()===c.version,"RESUME_STATE_CHANGED");
  restore=true;log("NORMAL_MODE_RESTORE_START");await patch(c.normal);
  await poll(async()=>normalHealth(await health(),c.normal),"FINAL_HEALTH_FAILED");
  await integrity();demand((await policy())[0]?.stopped===1,"FINAL_CUTOFF_HEALTH_FAILED");
  log("NORMAL_MODE_HEALTH_OK");log("RELEASE_SUCCESS");
 }catch(e){
  if(restore){try{await patch(critical);await poll(async()=>maintenanceHealth(await health()),"STOP_HEALTH_FAILED",12);}catch{log("STOP_MAINTENANCE_UNCONFIRMED");throw e;}}
  try{log(maintenanceHealth(await health())?"STOP_MAINTENANCE_CONFIRMED":"STOP_MAINTENANCE_UNCONFIRMED");}catch{log("STOP_MAINTENANCE_UNCONFIRMED");}throw e;
 }
}
async function release(){
 const sha=process.argv[2],apply=process.argv[3]==="--apply",resume=process.argv[3]==="--resume",paused=process.argv[4]==="--writers-paused";
 demand(SHA.test(sha||"")&&["--plan","--apply","--resume"].includes(process.argv[3])&&(!(apply||resume)||paused),"USAGE: node scripts/release-renewal.mjs APPROVED_SHA --apply --writers-paused (or --resume --writers-paused or --plan)");
 demand(Number(process.versions.node.split(".")[0])>=22,"NODE_22_REQUIRED");
 demand(git("rev-parse","HEAD")===sha&&!git("status","--porcelain","--untracked-files=no"),"CHECKOUT_MISMATCH_OR_DIRTY");
 const account=process.env.CLOUDFLARE_ACCOUNT_ID,cfToken=process.env.CLOUDFLARE_API_TOKEN,ghToken=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;
 demand(CFID.test(account||"")&&cfToken&&ghToken,"LOCAL_CREDENTIALS_REQUIRED");
 const cf=(path,options)=>request("https://api.cloudflare.com/client/v4",cfToken,"/accounts/"+account+path,options);
 const gh=(path,options)=>request("https://api.github.com",ghToken,"/repos/"+REPO+path,options);
 const wp="/workers/scripts/"+WORKER;
 const settings=()=>cf(wp+"/settings",{label:"WORKER_SETTINGS"});
 const main=async()=>(await gh("/git/ref/heads/main",{label:"GITHUB_MAIN"})).object.sha;
 const latest=async()=>{const [v,d]=await Promise.all([cf(wp+"/versions",{label:"WORKER_VERSIONS"}),cf(wp+"/deployments",{label:"WORKER_DEPLOYMENTS"})]);const versions=d.deployments?.[0]?.versions;demand(versions?.length===1&&versions[0].percentage===100&&versions[0].version_id===v.items?.[0]?.id,"WORKER_VERSION_NOT_SINGLE_LATEST");return versions[0].version_id;};
 const runList=await gh("/actions/workflows/integrated-check.yml/runs?head_sha="+sha+"&event=push",{label:"CI_RUNS"});
 const run=runList.workflow_runs.find(r=>r.head_sha===sha&&r.conclusion==="success");
 demand(run,"EXACT_CI_NOT_GREEN");const jobs=(await gh("/actions/runs/"+run.id+"/jobs",{label:"CI_JOBS"})).jobs;
 demand(["test","public-browser"].every(n=>jobs.some(j=>j.name===n&&j.conclusion==="success")),"CI_JOBS_NOT_GREEN");
 if(resume)return resumeRelease({sha,cf,gh,wp,settings,main,latest});
 const oldMain=await main();demand(oldMain!==sha,"ALREADY_MAIN_REQUIRES_RECOVERY_REVIEW");
 const comparison=await gh("/compare/"+oldMain+"..."+sha,{label:"MAIN_COMPARE"});
 demand(comparison.behind_by===0&&comparison.merge_base_commit?.sha===oldMain&&comparison.ahead_by>0,"MAIN_CHANGED_RECONCILE_FIRST");
 const pages=await gh("/pages",{label:"PAGES_SETTINGS"});
 demand(["legacy","workflow"].includes(pages.build_type)&&(!pages.source?.branch||pages.source.branch==="main"),"PAGES_CONFIGURATION_UNSUPPORTED");
 const pagesWorkflow=await gh("/actions/workflows/"+PAGES_WORKFLOW,{label:"PAGES_WORKFLOW_ACCESS"});
 demand(pagesWorkflow.id===PAGES_WORKFLOW&&pagesWorkflow.name==="Deploy static site to GitHub Pages"&&pagesWorkflow.state==="active","PAGES_WORKFLOW_UNVERIFIED");
 const seoWorkflow=await gh("/actions/workflows/"+SEO_WORKFLOW,{label:"SEO_WORKFLOW_ACCESS"});
 demand(seoWorkflow.id===SEO_WORKFLOW&&seoWorkflow.name==="Generate SEO metadata"&&seoWorkflow.state==="active","SEO_WORKFLOW_UNVERIFIED");
 const oldVersion=await latest(),original=await settings(),oldHealth=await health(),bindings=original.bindings;
 demand(oldHealth.ok===true&&oldHealth.schemaReady===true&&oldHealth.productionEnabled===true&&oldHealth.publicationEnabled===true&&!oldHealth.maintenanceEnabled,"CURRENT_HEALTH_NOT_READY");
 demand(Array.isArray(bindings)&&/^\d{4}-\d{2}-\d{2}$/.test(original.compatibility_date||""),"WORKER_SETTINGS_UNSUPPORTED");
 demand(bindings.every(b=>["plain_text","json","secret_text","d1","kv_namespace"].includes(b.type)),"UNSUPPORTED_EXISTING_BINDING_TYPE");
 const database=bindings.find(b=>b.name==="DB"&&b.type==="d1");demand(UUID.test(database?.id||""),"DB_BINDING_UNVERIFIED");
 for(const secret of ["PASSWORD_PEPPER","GITHUB_PUBLISH_TOKEN"])demand(bindings.some(b=>b.name===secret&&b.type==="secret_text"),"REQUIRED_SECRET_NOT_SECRET_BINDING");
 const dbPath="/d1/database/"+database.id;
 demand((await cf(dbPath,{label:"D1_IDENTITY"})).name===WORKER,"D1_TARGET_MISMATCH");
 const query=async(sql,params)=>{const res=await cf(dbPath+"/query",{method:"POST",body:{sql,...(params?{params}: {})},label:"D1_QUERY"});demand(Array.isArray(res)&&res.length>0&&res.every(r=>r.success===true),"D1_STATEMENT_FAILED");return res;};
 const rows=async(sql,params)=>(await query(sql,params))[0].results;
 const migrations=git("ls-tree","-r","--name-only",sha,"portal-worker/migrations").split("\n").filter(x=>/\/\d{4}_.+\.sql$/.test(x)).map(path=>({path,name:path.split("/").pop(),version:Number(path.split("/").pop().slice(0,4)),sql:source(sha,path)})).sort((a,b)=>a.version-b.version);
 demand(migrations.length===96&&migrations.every((m,i)=>m.version===i+1),"MIGRATION_SEQUENCE_INVALID");
 const schemas=buildSchemas(source(sha,"portal-worker/install-v1.sql"),migrations),current=identifySchema(schemas,await rows(schemaSql));
 const ledger=(await rows("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")).length===1;
 if(ledger){const applied=new Set((await rows("SELECT name FROM d1_migrations")).map(x=>x.name));demand(migrations.filter(m=>m.version>=71).every(m=>applied.has(m.name)===(m.version<=current)),"MIGRATION_LEDGER_MISMATCH");}
 // Complete schema equality is necessary even when older migrations were applied manually.
 // Refuse reruns of an interrupted release; the journal and live state require review.
 demand(current===70,"BASELINE_NOT_0070_REVIEW_REQUIRED");
 demand((await rows("PRAGMA foreign_key_check")).length===0,"D1_FK_PRECHECK");
 const counts=()=>rows("SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status");
 const before=JSON.stringify(await counts());
 const busy=async()=>{const q=[["publication_jobs","state='processing'"],["collab_publication_jobs","state='processing'"],["event_master_jobs","state IN ('prepared','ready','applying')"],["participation_events","state='publishing'"],["review_notifications","state='sending'"],["message_notifications","state='sending'"],["member_communication_deliveries","state='sending'"],["communication_shared_deliveries","state='sending'"]];for(const [t,where] of q){const r=await rows("SELECT COUNT(*) AS n FROM "+t+" WHERE "+where);demand(r[0]?.n===0,"IN_FLIGHT_"+t.toUpperCase());}};
 await busy();
 const workerSource=source(sha,"portal-worker/index.js"),segment=workerSource.match(/const GROUPED_FEATURE_KEYS=Object\.freeze\(\[([\s\S]*?)\]\);/);
 demand(workerSource.includes('const PORTAL_REVISION="'+REV+'"')&&segment,"CANDIDATE_REVISION_INVALID");
 const keys=[...segment[1].matchAll(/"(PORTAL_[A-Z0-9_]+)"/g)].map(m=>m[1]);demand(keys.length===58,"GROUPED_KEYS_INVALID");
 const grouped=groupedBindings(bindings,keys),remove=new Set([...keys,"PORTAL_FEATURE_FLAGS"]);
 const existingKV=bindings.find(b=>b.name==="MEDIA_KV");demand(!existingKV||existingKV.type==="kv_namespace"&&CFID.test(existingKV.namespace_id),"MEDIA_KV_BINDING_INVALID");
 const requested=process.env.MEDIA_KV_NAMESPACE_ID;demand(!requested||CFID.test(requested),"MEDIA_KV_ID_INVALID");
 demand(!existingKV||!requested||existingKV.namespace_id===requested,"MEDIA_KV_MISMATCH");
 let kv=existingKV?.namespace_id||requested||null;
 const nsTitle="poppoo-member-portal-media";
 if(!kv){const namespaces=await cf("/storage/kv/namespaces?per_page=1000",{label:"KV_LIST"});demand(Array.isArray(namespaces)&&namespaces.length<1000,"KV_LIST_UNCERTAIN");const matches=namespaces.filter(n=>n.title===nsTitle);demand(matches.length<=1,"KV_NAMESPACE_AMBIGUOUS");if(matches.length)kv=matches[0].id;}
 if(kv){const ns=await cf("/storage/kv/namespaces/"+kv,{label:"KV_IDENTITY"});demand(ns.id===kv,"KV_TARGET_MISMATCH");}
 const cron=(await cf(wp+"/schedules",{label:"CRON_READ"})).schedules;demand(Array.isArray(cron)&&cron.every(c=>typeof c.cron==="string"),"CRON_UNKNOWN");
 const modules=git("ls-tree","-r","--name-only",sha,"portal-worker").split("\n").filter(x=>/^portal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(x));
 demand(modules.includes("portal-worker/index.js")&&modules.length>=20,"WORKER_MODULES_INCOMPLETE");
 const normal=Object.fromEntries(Object.keys(critical).map(k=>[k,bool(bindings,k)]));
 demand(normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false","CURRENT_CONTROL_STATE_UNSUPPORTED");
 // Complete deterministic validation before maintenance, KV creation or SQL writes.
 const planMigrations=migrations.filter(m=>m.version>current).map(m=>({...m,query:migrationQuery(m,ledger)}));
 const projected=existingKV?[]:[{type:"kv_namespace",name:"MEDIA_KV",namespace_id:kv}];
 const projectedOverrides={...critical,PORTAL_FEATURE_FLAGS:JSON.stringify(grouped)};
 demand(Buffer.byteLength(projectedOverrides.PORTAL_FEATURE_FLAGS)<=5120,"GROUPED_CONFIG_TOO_LARGE");
 const allowCompaction=oldMain==="5000a282fef63d590ec0a9392d6e3e6ce00e9f5f"&&oldHealth.revision==="integrated-update-rc4-hotfix1";
 const maintenance=maintenancePlan(bindings,keys,allowCompaction);
 const finalCount=validateReleaseBindings(bindings,bindingList(bindings,projectedOverrides,remove,projected),"FINAL_VARIABLE_COUNT_LIMIT");
 console.log("VARIABLE_PLAN",JSON.stringify({current:variableCount(bindings,bindingList(bindings)),maintenance:maintenance.count,final:finalCount,temporarilyGrouped:maintenance.remove.size}));
 for(const previous of ["49a017496458e69773d2daa8fd2b139ec0d76d83","d205ea544a5eb63081790b8fca4644f58470129d"]){
  demand(!existsSync(join(tmpdir(),"poppoo-renewal-"+previous+".jsonl")),"PRIOR_ATTEMPT_JOURNAL_REVIEW_REQUIRED");
 }
 const journal=join(tmpdir(),"poppoo-renewal-"+sha+".jsonl");
 const log=(step,detail={})=>{const entry={at:new Date().toISOString(),step,...detail};console.log(step);if(apply&&existsSync(journal))appendFileSync(journal,JSON.stringify(entry)+"\n");};
 console.log("PRECHECK_OK",JSON.stringify({commit:sha,ci:run.run_number,baseline:current,migrations:96-current,modules:modules.length,kv:kv?"existing":"create",cron:cron.length?"preserve":"add",backup:"waived",liveMeasurements:"waived",acceptance:"waived"}));
 if(!apply)return;
 demand(!existsSync(journal),"PRIOR_ATTEMPT_JOURNAL_REVIEW_REQUIRED");
 const lock=openSync(journal,"wx");closeSync(lock);
 let touched=false,maintenanceKnown=false;
 const patch=async(existing,overrides,removed=new Set(),extras=[])=>{
  await latest();const newBindings=bindingList(existing,overrides,removed,extras);
  await cf(wp+"/settings",{method:"PATCH",body:multipart("settings",{bindings:newBindings}),label:"WORKER_SETTINGS_PATCH"});
  const after=await settings();for(const [name,text] of Object.entries(overrides))demand(after.bindings.some(b=>b.name===name&&b.type==="plain_text"&&b.text===text),"SETTINGS_READBACK_MISMATCH");
  for(const item of newBindings)demand(after.bindings.some(b=>b.name===item.name),"BINDING_MISSING_AFTER_PATCH");
  demand(after.bindings.length===newBindings.length&&[...removed].every(name=>!after.bindings.some(b=>b.name===name)),"BINDING_COUNT_MISMATCH");
  demand(after.bindings.some(b=>b.name==="DB"&&b.id===database.id),"DB_BINDING_CHANGED");
  return after;
 };
 try{
  demand(await main()===oldMain&&await latest()===oldVersion,"CONCURRENT_CHANGE_BEFORE_WRITE");log("START_WRITE");touched=true;
  await patch(bindings,maintenance.overrides,maintenance.remove);
  await poll(async()=>{const h=await health();return h.maintenanceEnabled===true&&h.productionEnabled===false&&h.publicationEnabled===false&&h.discordEnabled===false;},"QUIESCE_HEALTH_FAILED");
  maintenanceKnown=true;log("MAINTENANCE_CONFIRMED");
  // Allow old in-flight requests to settle; independently check tracked jobs again.
  await wait(30000);await busy();demand(await main()===oldMain,"MAIN_CHANGED_DURING_QUIESCE");
  if(!kv){const n=await cf("/storage/kv/namespaces",{method:"POST",body:{title:nsTitle},label:"KV_CREATE"});demand(CFID.test(n.id||""),"KV_CREATE_ID_UNCERTAIN");kv=n.id;log("KV_CREATED");}
  for(const m of planMigrations){
   log("MIGRATION_START_"+m.name);
   await query(m.query);demand(identifySchema(schemas,await rows(schemaSql))===m.version,"SCHEMA_AFTER_MIGRATION_MISMATCH");log("MIGRATION_OK_"+m.name);
  }
  demand((await rows("PRAGMA foreign_key_check")).length===0&&JSON.stringify(await counts())===before,"POST_MIGRATION_INTEGRITY");
  demand((await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===0,"LEGACY_CUTOFF_NOT_INACTIVE");
  const stoppedSettings=await settings();await latest();
  const overrides={...critical,PORTAL_FEATURE_FLAGS:JSON.stringify(grouped)},extras=existingKV?[]:[{type:"kv_namespace",name:"MEDIA_KV",namespace_id:kv}];
  const newBindings=bindingList(stoppedSettings.bindings,overrides,remove,extras);
  validateReleaseBindings(stoppedSettings.bindings,newBindings);
  const metadata={main_module:"index.js",bindings:newBindings,compatibility_date:original.compatibility_date,compatibility_flags:original.compatibility_flags||[]};
  for(const k of ["usage_model","limits","placement","observability","logpush","tail_consumers","cache_options"])if(original[k]!==undefined&&original[k]!==null)metadata[k]=original[k];
  const form=multipart("metadata",metadata);for(const path of modules){const name=path.split("/").pop();form.append(name,new Blob([source(sha,path)],{type:"application/javascript+module"}),name);}
  log("WORKER_UPLOAD_START");await cf(wp,{method:"PUT",body:form,label:"WORKER_UPLOAD"});
  const deployed=await settings();demand(deployed.bindings.some(b=>b.name==="MEDIA_KV"&&b.namespace_id===kv)&&deployed.bindings.some(b=>b.name==="DB"&&b.id===database.id),"DEPLOYED_BINDINGS_MISMATCH");
  demand(deployed.bindings.length===newBindings.length&&newBindings.every(x=>deployed.bindings.some(b=>b.name===x.name)),"DEPLOYED_BINDINGS_LOST");
  for(const [name,text] of Object.entries(overrides))demand(deployed.bindings.some(b=>b.name===name&&b.type==="plain_text"&&b.text===text),"DEPLOYED_SETTING_MISMATCH");
  const maintenanceHealth=h=>h.revision===REV&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.maintenanceEnabled===true&&h.productionEnabled===false&&h.publicationEnabled===false&&h.scheduledProjectSchemaReady===true&&h.scheduledNewsSchemaReady===true&&h.auditDiffSchemaReady===true&&h.passwordKdfConfigValid===true;
  await poll(async()=>maintenanceHealth(await health()),"CANDIDATE_MAINTENANCE_HEALTH_FAILED");log("WORKER_HEALTH_OK");
  if(cron.length===0){await cf(wp+"/schedules",{method:"PUT",body:[{cron:"*/5 * * * *"}],label:"CRON_CREATE"});log("CRON_CONFIGURED");}
  const actualCron=(await cf(wp+"/schedules",{label:"CRON_VERIFY"})).schedules;
  demand(actualCron?.length&&(!cron.length?actualCron.some(c=>c.cron==="*/5 * * * *"):cron.every(c=>actualCron.some(a=>a.cron===c.cron))),"CRON_READBACK_FAILED");
  demand(await main()===oldMain,"MAIN_CHANGED_BEFORE_PUBLISH");
  log("RESUME_CHECKPOINT",{commit:sha,normal,database:database.id,kv,digest:bindingDigest(deployed.bindings),counts:before,cron:actualCron.map(x=>x.cron)});
  log("MAIN_FAST_FORWARD_START");const pushed=await gh("/git/refs/heads/main",{method:"PATCH",body:{sha,force:false},label:"MAIN_FAST_FORWARD"});demand(pushed.object?.sha===sha,"MAIN_REF_UNCONFIRMED");
  const published=await waitPublished(gh,main,sha);
  log("PAGES_DEPLOYED",{head:published.head,runId:published.runId});
  // Keep writers quiesced through the irreversible cutover. Retained legacy
  // reads are permitted, but unresolved copy work or reservations block it.
  demand(maintenanceHealth(await health()),"CUTOFF_MAINTENANCE_NOT_READY");
  await busy();
  demand((await rows("PRAGMA foreign_key_check")).length===0&&JSON.stringify(await counts())===before,"FINAL_INTEGRITY_FAILED");
  demand(identifySchema(schemas,await rows(schemaSql))===96,"FINAL_SCHEMA_FAILED");
  const pending=await rows("SELECT COUNT(*) AS n FROM legacy_private_migration_pending j JOIN private_media_objects o ON o.id=j.id WHERE o.state IN ('reserved','ready') AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments a WHERE a.object_id=j.id)");
  const reserved=await rows("SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'");
  const copies=await rows("SELECT COUNT(*) AS n FROM legacy_media_remaining WHERE reason='copy-pending'");
  demand(pending[0]?.n===0&&reserved[0]?.n===0&&copies[0]?.n===0,"LEGACY_COPY_PENDING_REVIEW_REQUIRED");
  const confirmed=await waitPublished(gh,main,sha);
  demand(await main()===confirmed.head,"MAIN_CHANGED_BEFORE_CUTOFF");
  log("LEGACY_CUTOFF_START");await query("UPDATE media_legacy_write_policy SET stopped=1,activated_at=unixepoch() WHERE singleton=1 AND stopped=0");
  demand((await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"CUTOFF_UNCONFIRMED");
  log("LEGACY_CUTOFF_CONFIRMED");
  demand(await main()===confirmed.head,"MAIN_CHANGED_BEFORE_RESTORE");
  const latestSettings=await settings();await patch(latestSettings.bindings,normal);
  await poll(async()=>{const h=await health();return h.revision===REV&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.productionEnabled===true&&h.publicationEnabled===true&&h.maintenanceEnabled===false&&h.scheduledPublicationEnabled===true&&h.auditDiffSchemaReady===true&&h.passwordKdfConfigValid===true&&h.discordEnabled===(normal.PORTAL_DISCORD_ENABLED==="true");},"FINAL_HEALTH_FAILED");
  maintenanceKnown=false;log("NORMAL_MODE_HEALTH_OK");
  demand((await rows("PRAGMA foreign_key_check")).length===0&&(await health()).productionEnabled===true,"FINAL_CUTOFF_HEALTH_FAILED");log("RELEASE_SUCCESS");
 }catch(e){
  if(touched){try{const current=await settings();const stopPlan=maintenancePlan(current.bindings,keys,allowCompaction);await patch(current.bindings,stopPlan.overrides,stopPlan.remove);await poll(async()=>{const h=await health();return h.maintenanceEnabled===true&&h.publicationEnabled===false;},"STOP_HEALTH_FAILED",12);maintenanceKnown=true;}catch{maintenanceKnown=false;}}
  let stopVersion=null;if(maintenanceKnown){try{stopVersion=await latest();}catch{maintenanceKnown=false;}}
  log(maintenanceKnown?"STOP_MAINTENANCE_CONFIRMED":"STOP_MAINTENANCE_UNCONFIRMED",{version:stopVersion});throw e;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)release().catch(e=>{console.error("RELEASE_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});

// Shared verified deployment primitives; importing has no production side effects.
export {request,health,poll,waitPublished,bindingList,bindingDigest,buildSchemas as buildReleaseSchemas,loadMigrations,schemaSql,normalHealth,ensureNotBusy,multipart,source,git};
