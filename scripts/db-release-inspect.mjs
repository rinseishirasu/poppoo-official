// V2 Phase 2: read-only database inspection, no restore or D1 writes.
import {pathToFileURL} from "node:url";
import {request,git,source,buildReleaseSchemas,signature,schemaSql,ensureNotBusy} from "./release-renewal.mjs";
import {inventory} from "./db-release-plan.mjs";
const REPO="rinseishirasu/poppoo-official",WORKER="poppoo-member-portal",WP="/workers/scripts/"+WORKER;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{40}$/,CFID=/^[a-f0-9]{32}$/;
const BOOKMARK=/^[a-f0-9]{8}-[a-f0-9]{8}-[a-f0-9]{8}-[a-f0-9]{32}$/i;
const demand=(ok,code)=>{if(!ok)throw Error(code)};
const ledgerTable="SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'";
const ledgerNames="SELECT name FROM d1_migrations ORDER BY name";
const busy=[
 ["publication_jobs","state='processing'"],["collab_publication_jobs","state='processing'"],
 ["event_master_jobs","state IN ('prepared','ready','applying')"],["participation_events","state='publishing'"],
 ["review_notifications","state='sending'"],["message_notifications","state='sending'"],
 ["member_communication_deliveries","state='sending'"],["communication_shared_deliveries","state='sending'"]
].map(([t,w])=>"SELECT COUNT(*) AS n FROM "+t+" WHERE "+w);
const reads=new Set([schemaSql,ledgerTable,ledgerNames,"PRAGMA foreign_key_check","SELECT stopped FROM media_legacy_write_policy WHERE singleton=1",...busy]);
export function assertDbRead({path,method="GET",body,id}){
 if(method==="GET"&&body===undefined&&path===WP+"/settings")return;
 demand(UUID.test(id||""),"DB_TARGET_INVALID");
 const p="/d1/database/"+id;
 if(method==="GET"&&body===undefined&&[p,p+"/time_travel/bookmark"].includes(path))return;
 if(method==="POST"&&path===p+"/query"&&body&&Object.keys(body).length===1&&reads.has(body.sql))return;
 throw Error("DB_READ_OPERATION_FORBIDDEN");
}
export function verifyLedger(migrations,table,rows){
 demand(Array.isArray(table)&&table.length<=1,"DB_LEDGER_TABLE_INVALID");
 if(!table.length){demand(rows===null,"DB_LEDGER_UNEXPECTED");return "absent";}
 demand(table[0]?.name==="d1_migrations"&&Array.isArray(rows),"DB_LEDGER_INVALID");
 const names=rows.map(x=>x.name),unique=new Set(names),known=new Set(migrations.map(x=>x.name));
 demand(unique.size===names.length&&names.every(n=>typeof n==="string"&&known.has(n)),"DB_LEDGER_UNKNOWN_OR_DUPLICATE");
 // The prior renewal release explicitly required the >70 ledger suffix when a ledger exists.
 demand(migrations.filter(m=>m.version>70).every(m=>unique.has(m.name)),"DB_LEDGER_SUFFIX_INCOMPLETE");
 return "verified";
}
export function validateBookmark(result){
 demand(typeof result?.bookmark==="string"&&BOOKMARK.test(result.bookmark),"DB_BOOKMARK_UNAVAILABLE");
 return result.bookmark;
}
export function baselineFromGit(base){
 demand(SHA.test(base||""),"DB_BASE_SHA_INVALID");
 const migrations=inventory(git("ls-tree","-r","--name-only",base,"portal-worker/migrations").split("\n"),p=>{demand(git("ls-tree",base,"--",p).startsWith("100644 blob "),"DB_BASE_FILE_MODE");return source(base,p);});
 demand(git("ls-tree",base,"--","portal-worker/install-v1.sql").startsWith("100644 blob "),"DB_INSTALL_FILE_MODE");
 const version=migrations.at(-1).version,schemas=buildReleaseSchemas(source(base,"portal-worker/install-v1.sql"),migrations),schema=schemas.get(version);
 demand([...schemas.values()].filter(s=>s===schema).length===1,"DB_BASE_SCHEMA_AMBIGUOUS");
 demand(typeof schema==="string","DB_BASE_SCHEMA_UNAVAILABLE");
 return {version,migrations,schema};
}
export async function inspectDatabase({cf,baseline,expectedDatabase,requireIdle=false,requirePrimary=false}){
 demand(UUID.test(expectedDatabase||""),"DB_TARGET_INVALID");
 const call=(path,o={})=>{assertDbRead({path,method:o.method,body:o.body,id:expectedDatabase});return cf(path,o)};
 const settings=()=>call(WP+"/settings",{label:"DB_WORKER_SETTINGS"});
 const checkBinding=async()=>{const b=(await settings()).bindings;demand(Array.isArray(b)&&b.filter(x=>x.name==="DB").length===1&&b.some(x=>x.name==="DB"&&x.type==="d1"&&x.id===expectedDatabase),"DB_BINDING_MISMATCH");};
 await checkBinding();
 const p="/d1/database/"+expectedDatabase,meta=await call(p,{label:"DB_METADATA"});
 demand(meta?.uuid===expectedDatabase&&meta.name===WORKER&&meta.version==="production","DB_TARGET_OR_BACKEND_MISMATCH");
 const rows=async sql=>{const r=await call(p+"/query",{method:"POST",body:{sql},label:"DB_READ"});demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&Array.isArray(r[0].results)&&(!requirePrimary||r[0].meta?.served_by_primary===true),"DB_READ_FAILED");return r[0].results;};
 const checkSchema=async()=>demand(signature(await rows(schemaSql))===baseline.schema,"DB_SCHEMA_MISMATCH");
 await checkSchema();
 demand((await rows("PRAGMA foreign_key_check")).length===0,"DB_FOREIGN_KEY_VIOLATION");
 demand((await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"DB_LEGACY_POLICY_NOT_READY");
 const table=await rows(ledgerTable),ledger=verifyLedger(baseline.migrations,table,table.length?await rows(ledgerNames):null);
 if(requireIdle)await ensureNotBusy(rows);
 const bookmark=validateBookmark(await call(p+"/time_travel/bookmark",{label:"DB_TIME_TRAVEL_BOOKMARK"}));
 await checkBinding();await checkSchema();
 return {version:baseline.version,ledger,bookmark,checkedAt:new Date().toISOString(),liveWrites:0};
}
// Only public-safe status fields are printed; never expose the bookmark or database ID.
export function publicResult(result){return {schemaVersion:result.version,ledger:result.ledger,bookmarkAvailable:!!result.bookmark,checkedAt:result.checkedAt,liveWrites:0};}
async function run(){
 const e=process.env,base=e.GITHUB_SHA;
 demand(process.argv.length===2&&e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1","DB_VERIFY_TRUSTED_MAIN_ONLY");
 demand(SHA.test(base||"")&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"DB_VERIFY_CHECKOUT_INVALID");
 const account=e.CLOUDFLARE_ACCOUNT_ID,token=e.CLOUDFLARE_API_TOKEN,gt=e.GITHUB_TOKEN,id=e.POPPOO_D1_DATABASE_ID;
 demand(CFID.test(account||"")&&UUID.test(id||"")&&token&&gt,"DB_VERIFY_CREDENTIALS_REQUIRED");
 const cf=(p,o)=>request("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+p,o);
 const main=async()=>(await request("https://api.github.com",gt,"/repos/"+REPO+"/git/ref/heads/main",{label:"DB_MAIN_REF"})).object.sha;
 demand(await main()===base,"DB_MAIN_CHANGED");
 const result=await inspectDatabase({cf,baseline:baselineFromGit(base),expectedDatabase:id});
 demand(await main()===base,"DB_MAIN_CHANGED");
 console.log("DB_BASELINE_VERIFY_OK",JSON.stringify(publicResult(result)));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("DB_VERIFY_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
