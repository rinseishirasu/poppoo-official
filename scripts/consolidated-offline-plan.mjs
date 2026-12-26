// Offline only. No production adapter, credentials, deployment or ref updates.
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {git,source,signature,schemaSql} from "./release-renewal.mjs";
import {assertCandidateScope} from "./db-release-controller.mjs";
import {revision,gatePresent,trackingPresent} from "./release-automation.mjs";
import {planFromGit,inventory,pendingMigrations} from "./db-release-plan.mjs";
import {approvedBatches} from "./db-release-execute.mjs";
import {verifyLedger} from "./db-release-inspect.mjs";

export const base="f8102b05e796ac6b45bea055f460699042b4c901",candidate="c4074bf98981ef26609c6b6eaa57f2ee0662d882";
const schedule="1cab48f1f004e06e769bd7f8450eded8fc295b3f";
const check=(ok,reason)=>{if(!ok)throw Error("CONSOLIDATED_"+reason)};
const sha=/^[a-f0-9]{40}$/;
// All other production scopes remain unchanged. This manifest is exclusive
// to the pinned candidate above, and only for read-only rehearsal.
const supplemental={
 ".github/workflows/integrated-check.yml":["M","7b2cc098862ad8dae2877331bd85a87092a1fcff"],
 ".github/workflows/pages.yml":["M","a005ca9e7b15bea77127543181f65f4e726faa5e"],
 "assets/js/analytics-consent.js":["A","c02a4930b6932891ea01285450129b9f0632bc42"],
 "docs/poppoo-security-admin-mfa-policy.md":["A","e7a6f435bc83dc18af06a6ce8dee888d4afbbba5"],
 "docs/poppoo-security-admin-mfa-readiness.md":["A","88e3b2a29e01b0b9a55866b32448a95237b9b1f7"],
 "docs/poppoo-security-discord-notifications.md":["A","a45c55609e06aa5bb9f8172528cdc0554315a164"],
 "docs/poppoo-security-passkey-risk.md":["A","1acfee71ab59f25bebbc7bff00ae7dfcc328a01a"],
 "docs/poppoo-security-step-up.md":["A","70539b85710d027d66a57e8b000e82387cec8398"],
 "docs/poppoo-security-turnstile.md":["A","01d8bbad1c0822d468d781abd2eb1bc0bbfa2c0b"],
 "scripts/check-passkey-browser.mjs":["A","664a2f5ca3973f2cce39d403e3a6c1ca659ee12b"],
 "scripts/check-public-analytics.mjs":["A","4f416e997368f52a0744c3e60df0778226345f27"],
 "scripts/db-release-adapter.mjs":["M","1083f12ba34683ddd4e766723802a244a4409f33"],
 "scripts/db-release-plan.mjs":["M","0e7516fb72df53c2052972b5a2863c17da79f001"],
 "scripts/inject-public-analytics.py":["A","3babd4de8e7c44244232ed5c6ac8e1151bebbc8f"],
 "scripts/release-renewal.mjs":["M","d2d4396a357ce78009c4a1c822d032c7997bf0b9"]
};
export function changes(from,to){
 check(sha.test(from)&&sha.test(to),"SHA");
 const raw=git("diff","--raw","--no-abbrev","--no-renames",from,to);
 return raw?raw.split("\n").map(row=>{
  const m=/^:(\d{6}) (\d{6}) ([a-f0-9]{40}) ([a-f0-9]{40}) ([AM])\t([A-Za-z0-9_./-]+)$/.exec(row);
  check(m&&m[2]==="100644"&&m[1]===(m[5]==="A"?"000000":"100644"),"ENTRY");
  return {mode:m[2],status:m[5],path:m[6],sha:m[4]};
 }):[];
}
export function checkScope(files){
 check(files.length===82&&new Set(files.map(f=>f.path)).size===82,"COUNT");
 const worker=files.filter(f=>f.path.startsWith("portal-worker/"));
 const extra=files.filter(f=>!f.path.startsWith("portal-worker/"));
 check(worker.length===67&&extra.length===Object.keys(supplemental).length,"SPLIT");
 for(const f of extra){
  const pin=supplemental[f.path];
  check(Array.isArray(pin)&&f.mode==="100644"&&f.status===pin[0]&&f.sha===pin[1],"SUPPLEMENTAL_DRIFT");
 }
 check(!worker.some(f=>/membership[-_]consent/.test(f.path)),"MEMBERSHIP");
 assertCandidateScope(worker);
 const migrations=worker.filter(f=>f.path.startsWith("portal-worker/migrations/"));
 check(migrations.length===10&&migrations.every((f,i)=>Number(f.path.split("/").at(-1).slice(0,4))===114+i),"MIGRATIONS");
 return {changed:files.length,worker:worker.length,supplemental:extra.length};
}
export function checkReferences(main,target,parents,baseSchedule,targetSchedule){
 check(main===base&&target===candidate,"REFRESH_REQUIRED");
 check(parents.length===2&&parents[0]==="ddd693d097c906c96e25d0d72cb02ac6ce78c7e6"&&parents[1]===base,"PARENTS");
 check(baseSchedule===schedule&&targetSchedule===schedule,"SCHEDULE");
}
const loadSql=ref=>inventory(git("ls-tree","-r","--name-only",ref,"portal-worker/migrations").split("\n"),path=>source(ref,path));
const hashSchema=db=>createHash("sha256").update(signature(db.prepare(schemaSql).all())).digest("hex");
function replay(install,history,pending,plan,ledger){
 const batches=approvedBatches(plan,pending,ledger);
 const db=new DatabaseSync(":memory:",{allowExtension:false});
 try{
  db.exec(install);db.exec("PRAGMA foreign_keys=ON");
  for(const m of history)if(m.version>=10)db.exec(m.sql);
  check(hashSchema(db)===plan.baselineSchemaSha256,"START_SCHEMA");
  if(ledger==="verified"){
   db.exec("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL)");
   const add=db.prepare("INSERT INTO d1_migrations(name) VALUES (?)");
   for(const m of history)if(m.version>70)add.run(m.name);
  }
  const migrations=history.slice();
  const verify=()=>{
   const table=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'").all();
   const names=table.length?db.prepare("SELECT name FROM d1_migrations ORDER BY name").all():null;
   check(verifyLedger(migrations,table,names)===ledger,"LEDGER");
  };
  verify();
  for(const [i,batch] of batches.entries()){
   db.exec("BEGIN");
   for(const query of batch.body.batch)db.prepare(query.sql).run(...(query.params||[]));
   check(hashSchema(db)===batch.schemaSha256,"STEP_SCHEMA");
   check(db.prepare("PRAGMA foreign_key_check").all().length===0,"FOREIGN_KEYS");
   migrations.push(pending[i]);verify();db.exec("COMMIT");
  }
  check(db.prepare("PRAGMA integrity_check").get().integrity_check==="ok","INTEGRITY");
  return {ledger,batches:batches.length,statements:batches.reduce((n,b)=>n+b.body.batch.length,0)};
 }finally{db.close();}
}
// Independent anchors from completed CI #1059 for the pinned pair.
export function checkSchema(plan){
 check(plan.baselineVersion===113&&plan.targetVersion===123&&plan.steps.length===10&&plan.liveWrites===0,"PLAN");
 check(plan.baselineSchemaSha256==="23747734c23846a69b38f51dd040949e48d9eff36bc5a21e660958fff7d7e182"&&
  plan.targetSchemaSha256==="15eeafb791d9a33eabf1744e10edb3daf1fa02d46fa8ea87526d7cf2616edbe3"&&
  plan.steps.reduce((n,s)=>n+s.objectsAdded,0)===35,"SCHEMA_DRIFT");
}
function inspectPayload(from,to){
 const files=changes(from,to),scope=checkScope(files);
 const index=ref=>source(ref,"portal-worker/index.js");
 const old=index(from),next=index(to);
 check(revision(old)===27&&revision(next)===29&&[old,next].every(s=>gatePresent(s)&&trackingPresent(s)),"WORKER_GATE");
 const modules=git("ls-tree","-r",to,"portal-worker").split("\n").filter(row=>/\tportal-worker\/(?:index\.js|[a-z0-9-]+\.mjs)$/.test(row));
 check(modules.length>=20&&modules.length<=100&&modules.every(row=>row.startsWith("100644 blob ")),"MODULES");
 const plan=planFromGit(from,to);
 checkSchema(plan);
 const history=loadSql(from),pending=pendingMigrations(history,loadSql(to));
 return {history,pending,plan,scope,files,modules};
}
export function pinnedPayload(main,target){
 check(main===base&&target===candidate,"REFRESH_REQUIRED");
 const file=ref=>git("rev-parse",ref+":data/schedule.json");
 checkReferences(main,target,git("show","-s","--format=%P",target).split(" "),file(main),file(target));
 return inspectPayload(main,target);
}
export function offlinePlan(main,target){
 const {history,pending,plan,scope,modules}=pinnedPayload(main,target);
 const ledgerChecks=["verified","absent"].map(ledger=>replay(source(main,"portal-worker/install-v1.sql"),history,pending,plan,ledger));
 return {base,candidate,liveWrites:0,productionAuthorized:false,scope,modules:modules.length,from:113,to:123,objectsAdded:plan.steps.reduce((n,s)=>n+s.objectsAdded,0),schema:plan.targetSchemaSha256,ledgerChecks};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  check(process.argv.length===4,"USAGE");
  console.log("CONSOLIDATED_OFFLINE_OK",JSON.stringify(offlinePlan(...process.argv.slice(2))));
 }catch(e){
  console.error("CONSOLIDATED_OFFLINE_STOP",/^[A-Z0-9_]+$/.test(e.message)?e.message:"CHECK_FAILED");
  process.exitCode=1;
 }
}
