import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {bindingDigest,buildSchemas,identifySchema,groupedBindings,validateReleaseBindings,migrationQuery,normalizeSchemaSQL,maintenancePlan,variableCount,isAllowedSEOCommit,successfulMainRun,deployJobSucceeded,recoverableCheckpoint,isStaleAncestorRead,publishedMain} from "../../scripts/release-renewal.mjs";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
const migrations=readdirSync(new URL("migrations/",root)).filter(x=>/^\d{4}_.+\.sql$/.test(x)).sort().map(name=>({version:Number(name.slice(0,4)),sql:read("migrations/"+name)})).filter(m=>m.version<=96);
const schemas=buildSchemas(read("install-v1.sql"),migrations);
assert.equal(schemas.size,27);assert.equal(new Set(schemas.values()).size,27);
const db=new DatabaseSync(":memory:");db.exec(read("install-v1.sql"));db.exec("PRAGMA foreign_keys=ON");
const rows=()=>db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name<>'d1_migrations' AND tbl_name<>'d1_migrations' ORDER BY type,name").all();
// Reproduce the six formatting-only differences reported by the read-only
// production schema diagnostic. Every other object must still match.
const productionFormatting=new Map([["index:member_activity_owner","CREATE INDEX member_activity_owner\nON member_activity(account_id, event_date)"],["index:member_applications_owner","CREATE INDEX member_applications_owner\nON member_applications(account_id, status)"],["index:publication_jobs_owner","CREATE INDEX publication_jobs_owner\nON publication_jobs(account_id, state)"],["trigger:audit_collab_start","CREATE TRIGGER audit_collab_start\nAFTER INSERT ON collab_publication_jobs BEGIN\n INSERT INTO audit_log(id,actor_id,action,target_id)\n VALUES(lower(hex(randomblob(16))),NEW.actor_id,\n 'collab.'||NEW.state,NEW.request_id);\nEND"],["trigger:audit_collab_status","CREATE TRIGGER audit_collab_status\nAFTER UPDATE OF state ON collab_publication_jobs\nWHEN OLD.state<>NEW.state BEGIN\n INSERT INTO audit_log(id,actor_id,action,target_id)\n VALUES(lower(hex(randomblob(16))),NEW.actor_id,\n 'collab.'||NEW.state,NEW.request_id);\nEND"],["trigger:collab_finish_application","CREATE TRIGGER collab_finish_application\nAFTER UPDATE OF state ON collab_publication_jobs\nWHEN OLD.state='processing' AND NEW.state='published' BEGIN\n UPDATE member_applications\n SET status='accepted',\n review_note=NEW.note,\n reviewed_by=NEW.actor_id,\n updated_at=CURRENT_TIMESTAMP\n WHERE id=NEW.request_id\n AND account_id=NEW.account_id\n AND status='pending';\n SELECT CASE WHEN changes()<>1\n THEN RAISE(ABORT,'collab application changed') END;\nEND"]]);
for(const m of migrations.filter(x=>x.version>=10)){
 db.exec(m.sql);
 if(m.version>=70){
  assert.equal(identifySchema(schemas,rows()),m.version);
  const altered=rows().map(r=>({...r,sql:productionFormatting.get(r.type+":"+r.name)||r.sql}));
  assert.equal(altered.filter(r=>productionFormatting.has(r.type+":"+r.name)).length,6);
  assert.equal(identifySchema(schemas,altered),m.version);
  const modified=altered.map(r=>r.name==="collab_finish_application"?{...r,sql:r.sql.replace("status='accepted'","status='rejected'")}:r);
  assert.throws(()=>identifySchema(schemas,modified),/SCHEMA_UNKNOWN/);
  assert.throws(()=>identifySchema(schemas,altered.filter(r=>r.name!=="member_activity_owner")),/SCHEMA_UNKNOWN/);
 }
}
assert.equal(normalizeSchemaSQL("SELECT a, b , c"),normalizeSchemaSQL("SELECT a,b,c"));
assert.notEqual(normalizeSchemaSQL("SELECT 'a, b'"),normalizeSchemaSQL("SELECT 'a,b'"));
assert.notEqual(normalizeSchemaSQL("SELECT 'a  b'"),normalizeSchemaSQL("SELECT 'a b'"));
assert.notEqual(normalizeSchemaSQL('SELECT "a, b"'),normalizeSchemaSQL('SELECT "a,b"'));
assert.notEqual(normalizeSchemaSQL("SELECT [a, b]"),normalizeSchemaSQL("SELECT [a,b]"));
assert.notEqual(normalizeSchemaSQL("SELECT 'a'' , b'"),normalizeSchemaSQL("SELECT 'a'',b'"));
assert.notEqual(normalizeSchemaSQL("SELECT 1 - -2"),normalizeSchemaSQL("SELECT 1 --2"));
assert.notEqual(normalizeSchemaSQL("SELECT a < > b"),normalizeSchemaSQL("SELECT a <> b"));
assert.notEqual(normalizeSchemaSQL("SELECT 1 . 2"),normalizeSchemaSQL("SELECT 1.2"));
assert.notEqual(normalizeSchemaSQL("SELECT /* a, b */ 1"),normalizeSchemaSQL("SELECT /* a,b */ 1"));
db.exec("CREATE TABLE unexpected_fixture(id TEXT)");assert.throws(()=>identifySchema(schemas,rows()),/SCHEMA_UNKNOWN/);db.close();
const keys=["PORTAL_MEDIA_INTAKE_ENABLED","PORTAL_MEDIA_PUBLICATION_ENABLED","PORTAL_SCHEDULED_PUBLICATION_ENABLED","PORTAL_OFFICIAL_PROJECTS_ENABLED","PORTAL_OTHER_ENABLED"];
const b=[{name:"PORTAL_FEATURE_FLAGS",type:"plain_text",text:JSON.stringify({version:1,flags:{PORTAL_OTHER_ENABLED:true}})},{name:"PORTAL_OTHER_ENABLED",type:"plain_text",text:"false"},{name:"PASSWORD_PEPPER",type:"secret_text"}];
const g=groupedBindings(b,keys);assert.equal(g.flags.PORTAL_OTHER_ENABLED,false);assert.equal(g.flags.PORTAL_MEDIA_INTAKE_ENABLED,true);assert.equal(g.flags.PASSWORD_PEPPER,undefined);
assert.throws(()=>groupedBindings([...b,{name:"PORTAL_OTHER_ENABLED",type:"plain_text",text:"true"}],keys),/DUPLICATE/);
assert.throws(()=>groupedBindings([{name:"PORTAL_FEATURE_FLAGS",type:"plain_text",text:'{"version":1,"flags":{"PORTAL_MAINTENANCE":true}}'}],keys),/INVALID_GROUPED_KEY/);
const existing=[{name:"DB",type:"d1"},{name:"MEDIA_KV",type:"kv_namespace"},{name:"PASSWORD_PEPPER",type:"secret_text"}];
const inherited=existing.map(({name})=>({name,type:"inherit"}));
const vars=Array.from({length:63},(_,i)=>({name:"V"+i,type:"plain_text"}));
assert.doesNotThrow(()=>validateReleaseBindings(existing,[...inherited,...vars]));
assert.throws(()=>validateReleaseBindings(existing,[...inherited,...vars,{name:"overflow",type:"plain_text"}]),/VARIABLE_COUNT_LIMIT/);
assert.throws(()=>validateReleaseBindings(existing,[{name:"missing",type:"inherit"}]),/PLANNED_BINDING_TYPE_UNKNOWN/);
assert.equal(migrationQuery({sql:"SELECT 1;",name:"0071_fixture.sql"},false),"SELECT 1;");
assert.match(migrationQuery({sql:"SELECT 1;",name:"0071_fixture.sql"},true),/INSERT INTO d1_migrations/);
assert.throws(()=>migrationQuery({sql:"x".repeat(95001),name:"0071_fixture.sql"},false),/MIGRATION_TOO_LARGE/);
// The old Worker is at the free limit; adding missing maintenance controls
// must first compact only known production-gated feature switches.
const safeKeys=["PORTAL_CALENDAR_ENABLED","PORTAL_CALENDAR_ICS_ENABLED","PORTAL_ACTIVITY_ANALYTICS_ENABLED","PORTAL_ACTIVITY_EXPORT_ENABLED","PORTAL_EXTENDED_EXPORT_ENABLED","PORTAL_BUSINESS_NAVIGATION_ENABLED","PORTAL_MEMBER_CARDS_ENABLED"];
const authKey="PORTAL_ACCOUNT_LINK_AUTH_ENABLED";
const safeBindings=safeKeys.map((name,i)=>({name,type:"plain_text",text:i%2?"false":"true"}));
const controls=["PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED"].map(name=>({name,type:"plain_text",text:"true"}));
const crowded=[...existing,...safeBindings,...controls,{name:authKey,type:"plain_text",text:"true"},...Array.from({length:53},(_,i)=>({name:"UNRELATED"+i,type:"plain_text",text:"v"}))];
const allKeys=[...keys,...safeKeys,authKey];
assert.equal(variableCount(crowded,crowded),64);
const stop=maintenancePlan(crowded,allKeys,true);
assert.equal(stop.count,64);
assert.equal(stop.remove.size,4);
assert.ok(!stop.remove.has(authKey));
const snapshot=JSON.parse(stop.overrides.PORTAL_FEATURE_FLAGS);
for(const b of safeBindings)assert.equal(snapshot.flags[b.name],b.text==="true");
assert.equal(snapshot.flags[authKey],true);
assert.equal(snapshot.flags.PORTAL_MEDIA_INTAKE_ENABLED,undefined);
assert.throws(()=>maintenancePlan(crowded,allKeys,false),/MAINTENANCE_COMPACTION_BASE_UNVERIFIED/);
assert.throws(()=>maintenancePlan(crowded.filter(b=>!safeKeys.includes(b.name)).concat(safeKeys.map((_,i)=>({name:"N"+i,type:"plain_text",text:"v"}))),allKeys,true),/MAINTENANCE_VARIABLE_COUNT_LIMIT/);
assert.equal(maintenancePlan(existing,allKeys,false).remove.size,0);
// HF06-HF08: successful main deployment vs legacy build status, bot-only
// generated language commit, and strict resume eligibility.
const releaseSha="a".repeat(40),seoSha="b".repeat(40);
const seoFiles=[{filename:"lang-en.html",status:"modified"}];
const compare={ahead_by:1,behind_by:0,merge_base_commit:{sha:releaseSha},files:seoFiles};
const bot={sha:seoSha,parents:[{sha:releaseSha}],author:{login:"github-actions[bot]"},committer:{login:"github-actions[bot]"},commit:{message:"Refresh SEO metadata"},files:seoFiles};
assert.ok(isAllowedSEOCommit(releaseSha,seoSha,compare,bot));
const sitemapOnly=[{filename:"sitemap.xml",status:"modified"}];
assert.ok(isAllowedSEOCommit(releaseSha,seoSha,{...compare,files:sitemapOnly},{...bot,files:sitemapOnly}));
assert.ok(!isAllowedSEOCommit(releaseSha,seoSha,{...compare,ahead_by:2},bot));
assert.ok(!isAllowedSEOCommit(releaseSha,seoSha,compare,{...bot,author:{login:"other"}}));
assert.ok(!isAllowedSEOCommit(releaseSha,seoSha,compare,{...bot,files:[{filename:"data/talents.json",status:"modified"}]}));
const deployRun={workflow_id:426837622,name:"Deploy static site to GitHub Pages",head_sha:releaseSha,head_branch:"main",event:"push",status:"completed",conclusion:"success"};
assert.ok(successfulMainRun(deployRun,releaseSha,426837622,deployRun.name));
assert.ok(!successfulMainRun({...deployRun,head_branch:"development/renewal-hotfix1"},releaseSha,426837622,deployRun.name));
assert.ok(!successfulMainRun({...deployRun,conclusion:"failure"},releaseSha,426837622,deployRun.name));
const deployJob={name:"deploy",status:"completed",conclusion:"success",steps:[{name:"Deploy",status:"completed",conclusion:"success"}]};
assert.ok(deployJobSucceeded([deployJob]));
const stale={status:"behind",ahead_by:0,behind_by:1,merge_base_commit:{sha:seoSha},base_commit:{sha:releaseSha}};
assert.ok(isStaleAncestorRead(releaseSha,seoSha,stale));
assert.ok(!isStaleAncestorRead(releaseSha,seoSha,{...stale,status:"diverged"}));
assert.equal(await publishedMain(async p=>{assert.ok(p.startsWith("/compare/"));return stale},async()=>seoSha,releaseSha),null);assert.ok(!deployJobSucceeded([{...deployJob,steps:[]}]));
const checkpoint={step:"RESUME_CHECKPOINT",commit:releaseSha,normal:{PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"true",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"},database:"00000000-0000-0000-0000-000000000001",kv:"a".repeat(32),digest:"b".repeat(64),counts:"[]",cron:["*/5 * * * *"]};
const stopEntry={step:"STOP_MAINTENANCE_CONFIRMED",version:"00000000-0000-0000-0000-000000000002"};
const namedMigrations=readdirSync(new URL("migrations/",root)).filter(x=>/^\d{4}_.+\.sql$/.test(x)).sort().map(name=>({name,version:Number(name.slice(0,4))})).filter(m=>m.version<=96);
const resumeEntries=[{step:"START_WRITE"},{step:"MAINTENANCE_CONFIRMED"},...namedMigrations.filter(m=>m.version>70).flatMap(m=>[{step:"MIGRATION_START_"+m.name},{step:"MIGRATION_OK_"+m.name}]),{step:"WORKER_UPLOAD_START"},{step:"WORKER_HEALTH_OK"},checkpoint,{step:"MAIN_FAST_FORWARD_START"},stopEntry];
assert.equal(recoverableCheckpoint(resumeEntries,namedMigrations,releaseSha).version,stopEntry.version);
assert.throws(()=>recoverableCheckpoint(resumeEntries.slice(1),namedMigrations,releaseSha),/RESUME_STAGE_UNSAFE/);
assert.throws(()=>recoverableCheckpoint([...resumeEntries.slice(0,-1),{step:"LEGACY_CUTOFF_START"},stopEntry],namedMigrations,releaseSha),/RESUME_STAGE_UNSAFE/);
assert.throws(()=>recoverableCheckpoint(resumeEntries,namedMigrations,seoSha),/RESUME_CHECKPOINT_INVALID/);
console.log("PASS release runner schema signatures 0070-0096 and grouped config compatibility; no production calls");

const sender={name:"POPPOO_MAIL_SENDER",type:"send_email",allowed_sender_addresses:["noreply@poppoo.jp"]};
const keepSender={name:sender.name,type:"inherit"};
assert.equal(validateReleaseBindings(existing,[...inherited,...vars,sender]),64);
assert.equal(validateReleaseBindings([...existing,sender],[...inherited,...vars,keepSender]),64);
for(const bad of [{allowed_sender_addresses:[]},{allowed_sender_addresses:["admin@poppoo.jp"]},{allowed_sender_addresses:["noreply@poppoo.jp","another@poppoo.jp"]},{destination_address:"someone@example.invalid"},{name:"OTHER"},{allowed_sender_addresses:null}]){
 const other={...sender,...bad};
 assert.throws(()=>validateReleaseBindings(existing,[...inherited,other]),/MAIL_SENDER/);
 assert.throws(()=>validateReleaseBindings([other],[{name:other.name,type:"inherit"}]),/MAIL_SENDER/);
 assert.notEqual(bindingDigest([sender]),bindingDigest([other]));
}
assert.throws(()=>validateReleaseBindings([sender],[]),/MAIL_SENDER/);
assert.throws(()=>validateReleaseBindings([sender],[sender]),/MAIL_SENDER/);
assert.throws(()=>validateReleaseBindings([sender],[keepSender,keepSender]),/MAIL_SENDER/);
assert.throws(()=>validateReleaseBindings([],[{name:"UNSUPPORTED",type:"unknown"}]),/PLANNED_BINDING_TYPE_UNKNOWN/);

// A release can only carry an existing limiter and switch forward, never create
// or reconfigure them. The limiter is a resource, the switch is a variable.
const limiter={name:"POPPOO_PUBLIC_API_LIMITER",type:"ratelimit",namespace_id:"1001",simple:{period:60,limit:120}};
const enabled={name:"POPPOO_SECURITY_PUBLIC_LIMIT_ENABLED",type:"plain_text",text:"true"};
const inherit=b=>({name:b.name,type:"inherit"});
const publicPlan=[limiter,enabled].map(inherit);
assert.equal(validateReleaseBindings([limiter,enabled],[...publicPlan,...vars]),64);
assert.equal(validateReleaseBindings([limiter],[inherit(limiter)]),0);
assert.equal(validateReleaseBindings([{...enabled,text:"false"}],[inherit(enabled)]),1);
assert.equal(bindingDigest([limiter]),bindingDigest([{...limiter,simple:{limit:120,period:60,mitigation_timeout:0}}]));
for(const item of [{...limiter,namespace_id:"1002"},{...limiter,simple:{period:60,limit:121}}]){
 assert.notEqual(bindingDigest([limiter]),bindingDigest([item]));
}
for(const bad of [[enabled],[limiter,limiter],[enabled,enabled,limiter],[{...enabled,text:"1"}],
 [{...limiter,name:"OTHER"}],[{...limiter,type:"plain_text"}],[{...limiter,namespace_id:"0"}],
 [{...limiter,namespace_id:1001}],[{...limiter,simple:null}],
 ...[{period:10},{limit:0},{limit:1.5},{limit:"120"},{mitigation_timeout:120},{unknown:true}].map(delta=>[{...limiter,simple:{...limiter.simple,...delta}}])]){
 assert.throws(()=>validateReleaseBindings(bad,bad.map(inherit)),/PUBLIC_LIMIT/);
}
for(const plan of [[inherit(enabled)],[inherit(limiter)],publicPlan.concat(inherit(limiter)),
 [limiter,inherit(enabled)],[inherit(limiter),{...enabled,text:"false"}],[{...inherit(limiter),version_id:"other"},inherit(enabled)]]){
 assert.throws(()=>validateReleaseBindings([limiter,enabled],plan),/PUBLIC_LIMIT_INHERIT/);
}
assert.throws(()=>validateReleaseBindings([], [limiter]),/PUBLIC_LIMIT_INHERIT/);
assert.throws(()=>validateReleaseBindings([], [inherit(limiter)]),/PUBLIC_LIMIT_INHERIT/);
console.log("PASS public limiter inheritance, count and drift checks");
