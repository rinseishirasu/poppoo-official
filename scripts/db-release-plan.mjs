// V2 phase 1: offline-only planner; no network, credentials, or deployment.
import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {pathToFileURL} from "node:url";
import {git,source,schemaSql,signature} from "./release-renewal.mjs";
const SHA=/^[a-f0-9]{40}$/;
const migrationPath=/^portal-worker\/migrations\/(\d{4})_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const hash=s=>createHash("sha256").update(s).digest("hex");
export function inventory(paths,read){
 const out=paths.map(path=>{
  const m=migrationPath.exec(path);demand(m,"DB_MIGRATION_PATH_INVALID");
  const sql=read(path);demand(typeof sql==="string"&&sql.trim().length>0,"DB_MIGRATION_EMPTY");
  return {path,name:path.split("/").pop(),version:Number(m[1]),sql,digest:hash(sql)};
 }).sort((a,b)=>a.version-b.version);
 demand(out.length>=96&&out.length<=9999&&out.every((x,i)=>x.version===i+1),"DB_MIGRATION_SEQUENCE_INVALID");
 return out;
}
export function pendingMigrations(old,next){
 demand(next.length>old.length&&next.length-old.length<=10,"DB_MIGRATION_COUNT_INVALID");
 for(let i=0;i<old.length;i++)demand(old[i].path===next[i].path&&old[i].digest===next[i].digest,"DB_MIGRATION_HISTORY_CHANGED");
 return next.slice(old.length);
}
// Deliberately narrow grammar in phase 1: new tables and indexes, simple column
// types/constraints only. No general SQL parser, data mutations or destructive DDL.
const id="[A-Za-z][A-Za-z0-9_]{0,62}";
const column=id+"\\s+(?:INTEGER|TEXT|REAL|BLOB|NUMERIC)(?:\\s+(?:PRIMARY\\s+KEY|NOT\\s+NULL|UNIQUE|DEFAULT\\s+(?:NULL|[0-9]{1,15})))*";
const table=new RegExp("^CREATE\\s+TABLE\\s+("+id+")\\s*\\(\\s*"+column+"(?:\\s*,\\s*"+column+")*\\s*\\)$","i");
const index=new RegExp("^CREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+("+id+")\\s+ON\\s+("+id+")\\s*\\(\\s*"+id+"(?:\\s*,\\s*"+id+")*\\s*\\)$","i");
const reserved=s=>/^(?:sqlite_|_cf_|d1_migrations$)/i.test(s);
export function classifyAdditive(sql){
 demand(Buffer.byteLength(sql)<=95000&&/^[\x09\x0a\x0d\x20-\x7e]+$/.test(sql),"DB_MIGRATION_CONTENT_INVALID");
 const parts=sql.split(";");demand(parts.pop().trim()===""&&parts.length>0&&parts.length<=30,"DB_MIGRATION_STATEMENTS_INVALID");
 return parts.map(s=>{
  const statement=s.trim(),t=table.exec(statement),i=index.exec(statement);
  demand((t&&!reserved(t[1]))||(i&&!reserved(i[1])&&!reserved(i[2])),"DB_MIGRATION_UNSUPPORTED_SQL");
  return {statement:statement+";",kind:t?"table":"index",name:(t||i)[1]};
 });
}
// Exact reviewed LIVE migration exception. Never widen the generic grammar.
// The Git blob pin includes every byte, including comments and trigger bodies.
const liveMigrationPins=Object.freeze({
  "0105_streaming_recurring_rules.sql": "032810d603b462acb73c2e825f9ac30c53d1abbe",
  "0106_streaming_recurring_exceptions.sql": "909c12c2fa496dba7f4a66de0512662b0ad8dc2f",
  "0107_streaming_session_history.sql": "83e0aa163d7e157b2cbdef96fc915cd8a065a02e",
  "0108_streaming_session_urls.sql": "01764c7dceebb19c1d67f2f05397f6f9c108ebfb",
  "0109_streaming_session_lifecycle.sql": "0c6fab2e2d8d8da3386192c1abca7e7d0f31d3b6",
  "0110_streaming_session_account.sql": "4b9f89007c339138373ec9dacf0f0b6471a6ab6f",
  "0111_streaming_recurring_authority.sql": "49aaaa1db18f991815d2392d808e667adfb1ef42",
  "0114_social_link_jobs.sql": "0edfd51a00d3a18434658c97bc1ec076d31281ce",
  "0117_security_mfa_state.sql": "3ba30e5287233b01c3f120f42570dc72b3e5d5a4",
  "0118_security_mfa_admission.sql": "70d44e682184dbd475b13adc0f1903abc4943487",
  "0119_security_mfa_revocation.sql": "b657415b69c06b43dd2344d77ce26c0c94a485f8",
  "0120_security_mfa_integrity.sql": "1a9bd4beb5d34aefd0f0bc450d9a7974eb973026",
  "0121_security_passkey_state.sql": "ca4c76e5d4e0a7999375c8df75fb992a35c18ec1",
  "0122_security_passkey_integrity.sql": "c17d53b47185eefdef83118337ba0f94c12befa7",
  "0123_security_mfa_replacement.sql": "28af5d5ab407bd090dc8282a9dbe353dfe434844"
});
export function classifyReviewedMigration(m){
 if(!Object.hasOwn(liveMigrationPins,m.name))return classifyAdditive(m.sql);
 const raw=Buffer.from(m.sql,"utf8");
 const blob=createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");
 demand(m.path==="portal-worker/migrations/"+m.name&&m.version===Number(m.name.slice(0,4))&&blob===liveMigrationPins[m.name],"DB_LIVE_MIGRATION_PIN_CHANGED");
 const statements=[];let lines=[],trigger=false;
 for(const line of m.sql.split("\n")){
  if(!lines.length&&(!line.trim()||line.trimStart().startsWith("--")))continue;
  if(!lines.length)trigger=/^CREATE TRIGGER /i.test(line);
  lines.push(line);
  if(trigger?line.trim()==="END;":line.trimEnd().endsWith(";")){
   const statement=lines.join("\n").trim(),match=/^CREATE\s+(?:UNIQUE\s+)?(TABLE|INDEX|TRIGGER)\s+([A-Za-z][A-Za-z0-9_]{0,62})\b/i.exec(statement);
   demand(match&&!reserved(match[2]),"DB_LIVE_STATEMENT_INVALID");
   statements.push({statement,kind:match[1].toLowerCase(),name:match[2]});lines=[];trigger=false;
  }
 }
 demand(!lines.length&&statements.length>0&&statements.length<=4,"DB_LIVE_STATEMENT_BOUNDARY");
 return statements;
}
export function rehearse(install,old,pending){
 // Validate all new SQL before executing any of it.
 const classified=pending.map(m=>({m,statements:classifyReviewedMigration(m)}));
 const db=new DatabaseSync(":memory:",{allowExtension:false});
 try{
  db.exec(install);db.exec("PRAGMA foreign_keys=ON");
  for(const m of old)if(m.version>=10)db.exec(m.sql);
  const rows=()=>db.prepare(schemaSql).all(),initial=rows(),initialHash=hash(signature(initial)),steps=[];
  demand(db.prepare("PRAGMA foreign_key_check").all().length===0,"DB_BASELINE_FOREIGN_KEYS");
  let prev=initial;
  for(const {m,statements} of classified){
   db.exec("BEGIN");
   try{
    for(const s of statements)db.exec(s.statement);
    const after=rows(),prior=new Map(prev.map(o=>[o.type+":"+o.name,signature([o])]));
    for(const o of after)if(prior.has(o.type+":"+o.name)){demand(prior.get(o.type+":"+o.name)===signature([o]),"DB_EXISTING_SCHEMA_CHANGED");prior.delete(o.type+":"+o.name);}
    demand(prior.size===0&&after.length>prev.length,"DB_SCHEMA_NOT_ADDITIVE");
    demand(db.prepare("PRAGMA foreign_key_check").all().length===0,"DB_FOREIGN_KEYS");
    db.exec("COMMIT");
    steps.push({version:m.version,name:m.name,sha256:m.digest,objectsAdded:after.length-prev.length,schemaSha256:hash(signature(after))});
    prev=after;
   }catch(e){db.exec("ROLLBACK");throw e;}
  }
  return {baselineVersion:old.at(-1).version,targetVersion:pending.at(-1).version,baselineSchemaSha256:initialHash,targetSchemaSha256:hash(signature(prev)),steps,liveWrites:0};
 }finally{db.close();}
}
export function planFromGit(base,candidate){
 demand(SHA.test(base||"")&&SHA.test(candidate||"")&&base!==candidate,"DB_PLAN_SHA_INVALID");
 demand(git("merge-base",base,candidate)===base,"DB_PLAN_ANCESTRY");
 const install="portal-worker/install-v1.sql";
 demand(source(base,install)===source(candidate,install),"DB_INSTALL_HISTORY_CHANGED");
 const load=sha=>inventory(git("ls-tree","-r","--name-only",sha,"portal-worker/migrations").split("\n"),p=>{
  demand(git("ls-tree",sha,"--",p).startsWith("100644 blob "),"DB_MIGRATION_FILE_MODE_INVALID");
  return source(sha,p);
 });
 const old=load(base),next=load(candidate),pending=pendingMigrations(old,next);
 return {base,candidate,...rehearse(source(base,install),old,pending)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const args=process.argv.slice(2);demand(args.length===2,"DB_PLAN_USAGE");console.log("DB_OFFLINE_PLAN_OK",JSON.stringify(planFromGit(...args)));}
 catch{console.error("DB_OFFLINE_PLAN_STOP: invalid migration or rehearsal failure; inspect reviewed SQL locally");process.exitCode=1;}
}
