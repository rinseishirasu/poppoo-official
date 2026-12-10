// Explicit, one-use, isolated D1 REST rehearsal. No production writes or deletion.
import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {pathToFileURL} from "node:url";
import {request,git,schemaSql,signature} from "./release-renewal.mjs";
import {barrierSchema,barrierSql,barrierClient} from "../portal-worker/db-release-barrier.mjs";
import {assertControlBinding,controlSignature} from "./db-release-control.mjs";
import {approvedBatches,assertExactBatch,assertBatchResults} from "./db-release-execute.mjs";
import {persistCheckpoint,persistSettings} from "./db-release-recovery.mjs";
import {assertRecoveryRequest} from "./db-release-adapter.mjs";
import {validateBookmark} from "./db-release-inspect.mjs";
const REPO="rinseishirasu/poppoo-official",WP="/workers/scripts/poppoo-member-portal";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{40}$/,RUN=/^[1-9][0-9]{0,19}$/;
const demand=(v,c)=>{if(!v)throw Error(c)};
const hash=s=>createHash("sha256").update(s).digest("hex");
const lease="11111111-1111-4111-8111-111111111111",second="22222222-2222-4222-8222-222222222222";
const migrationSql="CREATE TABLE rehearsal_fixture (id INTEGER PRIMARY KEY, label TEXT NOT NULL);\nCREATE INDEX rehearsal_fixture_label ON rehearsal_fixture(label);";
const migrationName="0097_rehearsal_fixture.sql";
const insertSql="INSERT INTO rehearsal_fixture(id,label) VALUES (?,?) RETURNING id,label";
const selectSql="SELECT id,label FROM rehearsal_fixture ORDER BY id";
const fkSql="PRAGMA foreign_key_check";
const faults=[
 {body:{batch:[{sql:"CREATE TABLE rehearsal_rollback_probe (id INTEGER PRIMARY KEY)"},{sql:"CREATE TABLE rehearsal_fixture (id INTEGER PRIMARY KEY)"}]},kind:"ddl",message:/table rehearsal_fixture already exists/i},
 {body:{batch:[{sql:insertSql,params:["2","rollback-probe"]},{sql:insertSql,params:["1","duplicate"]}]},kind:"dml",message:/UNIQUE constraint failed: rehearsal_fixture\.id/i}
];
// Only a specific expected SQLite error counts as a fault test.
export function confirmExpectedFailure(result,kind){
 const f=faults.find(x=>x.kind===kind);
 demand(f&&result&&[200,400].includes(result.status)&&result.json?.success===false&&Array.isArray(result.json.errors)&&result.json.errors.length===1&&result.json.errors[0].code===7500&&typeof result.json.errors[0].message==="string"&&f.message.test(result.json.errors[0].message),"REHEARSAL_EXPECTED_SQL_ERROR_UNCONFIRMED");
}
export function makeFaultTransport({account,token,rehearsalDatabase}){
 demand(/^[a-f0-9]{32}$/.test(account||"")&&typeof token==="string"&&token.length>0&&UUID.test(rehearsalDatabase||""),"REHEARSAL_FAULT_CONTEXT");
 const path="/d1/database/"+rehearsalDatabase+"/query";
 const used=new Set();
 return async(p,body)=>{
  const f=faults.find(x=>same(x.body,body));
  demand(p===path&&f&&!used.has(f.kind),"REHEARSAL_FAULT_WRITE_FORBIDDEN");
  used.add(f.kind);
  let response;try{response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+p,{method:"POST",headers:{Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(120000)});}catch{throw Error("REHEARSAL_FAULT_NETWORK_OR_TIMEOUT");}
  let json;try{json=await response.json();}catch{throw Error("REHEARSAL_FAULT_RESPONSE_INVALID");}
  return {status:response.status,json};
 };
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function fixturePlan(base,runId){
 demand(SHA.test(base||"")&&RUN.test(runId||""),"REHEARSAL_CONTEXT");
 // Synthetic candidate, never a deployable git ref. No production migration history.
 const candidate=hash("poppoo-rehearsal:"+base+":"+runId).slice(0,40);
 const db=new DatabaseSync(":memory:");
 try{
  for(const s of barrierSchema)db.exec(s);
  const baseline=signature(db.prepare(schemaSql).all()),digest=hash(migrationSql);
  db.exec(migrationSql);
  const target=signature(db.prepare(schemaSql).all());
  const m={version:97,name:migrationName,path:"portal-worker/migrations/"+migrationName,sql:migrationSql,digest};
  const plan={base,candidate,baselineVersion:96,targetVersion:97,baselineSchemaSha256:hash(baseline),targetSchemaSha256:hash(target),steps:[{version:97,name:migrationName,sha256:digest,schemaSha256:hash(target)}]};
  return {candidate,baseline,target,batch:approvedBatches(plan,[m],"absent")[0]};
 }finally{db.close();}
}
export async function rehearseD1({base,runId,database,controlDatabase,rehearsalDatabase,readWorker,cf,ghMain,faultQuery}){
 demand([database,controlDatabase,rehearsalDatabase].every(id=>UUID.test(id||""))&&new Set([database,controlDatabase,rehearsalDatabase]).size===3,"REHEARSAL_DATABASE_IDENTITY");
 const f=fixturePlan(base,runId),path="/d1/database/"+rehearsalDatabase;
 const check=async()=>{
  demand(await ghMain()===base,"REHEARSAL_MAIN_CHANGED");
  const b=(await readWorker()).bindings;assertControlBinding(b,controlDatabase,database);
  demand(!b.some(x=>x.type==="d1"&&x.id===rehearsalDatabase),"REHEARSAL_DB_BOUND_TO_PRODUCTION");
  const m=await cf(path,{label:"REHEARSAL_METADATA"});
  demand(m?.uuid===rehearsalDatabase&&m.name==="poppoo-release-rehearsal"&&m.version==="production","REHEARSAL_TARGET_MISMATCH");
 };
 const allowed=new Set([schemaSql,fkSql,barrierSql.status,selectSql]);
 const writes=[{batch:barrierSchema.map(sql=>({sql}))},f.batch.body,{sql:barrierSql.admit,params:[lease,"http"]},{sql:barrierSql.admit,params:[second,"cron"]},{sql:barrierSql.close,params:[runId]},{sql:barrierSql.finish,params:[lease,"0"]},{sql:barrierSql.open,params:["1",runId]},{sql:insertSql,params:["1","synthetic"]}];
 const used=new Set();
 const query=async body=>{
  const read=Object.keys(body).length===1&&allowed.has(body.sql);
  if(!read){const i=writes.findIndex(w=>same(w,body));demand(i>=0&&!used.has(i),"REHEARSAL_WRITE_FORBIDDEN");await check();used.add(i);}
  const res=await cf(path+"/query",{method:"POST",body,label:"REHEARSAL_QUERY"});
  const n=body.batch?.length||1;
  demand(Array.isArray(res)&&res.length===n&&res.every(x=>x?.success===true&&x.meta?.served_by_primary===true&&Array.isArray(x.results)),"REHEARSAL_QUERY_UNCONFIRMED");
  return res;
 };
 const rows=async(sql,params=[])=>{const r=await query({sql,...(params.length?{params:params.map(String)}:{})});return r[0].results;};
 await check();demand((await rows(schemaSql)).length===0,"REHEARSAL_DATABASE_NOT_EMPTY");
 await query(writes[0]);
 const expected=new DatabaseSync(":memory:");try{for(const s of barrierSchema)expected.exec(s);demand(controlSignature(await rows(schemaSql))===controlSignature(expected.prepare(schemaSql).all()),"REHEARSAL_CONTROL_SCHEMA");}finally{expected.close();}
 const b=barrierClient(rows);
 const initial=await b.status();demand(initial.epoch===0&&initial.owner===null&&initial.active===0,"REHEARSAL_INITIAL_STATE");
 const token=await b.admit(lease,"http");demand(token?.epoch===0,"REHEARSAL_ADMIT");
 const proof=await b.close(runId);demand(proof.epoch===1,"REHEARSAL_CLOSE");
 demand(await b.admit(second,"cron")===null,"REHEARSAL_CLOSED_ADMIT");
 const active=await b.status();demand(active.epoch===1&&active.owner===runId&&active.active===1,"REHEARSAL_ACTIVE_COUNT");
 let blocked=false;try{await b.verify(proof);}catch(e){if(e.message==="BARRIER_NOT_DRAINED")blocked=true;else throw e;}demand(blocked,"REHEARSAL_DRAIN_UNSAFE");
 await b.finish(token);await b.verify(proof);await b.open(proof);
 const open=await b.status();demand(open.epoch===1&&open.owner===null&&open.active===0,"REHEARSAL_REOPEN");
 assertExactBatch({database:rehearsalDatabase,path:path+"/query",method:"POST",body:f.batch.body,approved:f.batch});
 assertBatchResults(await query(f.batch.body),f.batch);
 // Compare actual resulting schema and test parameter binding/RETURNING.
 demand(signature(await rows(schemaSql))===f.target,"REHEARSAL_TARGET_SCHEMA");
 demand(same(await rows(insertSql,["1","synthetic"]),[{id:1,label:"synthetic"}])&&same(await rows(selectSql),[{id:1,label:"synthetic"}]),"REHEARSAL_PARAM_READBACK");
 demand((await rows(fkSql)).length===0,"REHEARSAL_INTEGRITY");
 demand(typeof faultQuery==="function","REHEARSAL_FAULT_TRANSPORT_REQUIRED");
 for(const f of faults){
  await check();
  const beforeSchema=signature(await rows(schemaSql)),beforeRows=await rows(selectSql),beforeBarrier=await b.status();
  confirmExpectedFailure(await faultQuery(path+"/query",f.body),f.kind);
  // Independently confirm no earlier statement survived.
  await check();
  demand(signature(await rows(schemaSql))===beforeSchema&&same(await rows(selectSql),beforeRows)&&same(await b.status(),beforeBarrier)&&(await rows(fkSql)).length===0,"REHEARSAL_BATCH_ROLLBACK_FAILED");
 }
 const bookmark=validateBookmark(await cf(path+"/time_travel/bookmark",{label:"REHEARSAL_BOOKMARK"}));
 await check();
 return {candidate:f.candidate,bookmark,checkedAt:new Date().toISOString(),database:rehearsalDatabase,base,runId,report:{isolatedD1:true,controlBarrier:true,batch:true,parameterBinding:true,failedDdlBatchAtomic:true,failedDmlBatchAtomic:true,bookmarkAvailable:true,productionWrites:0,applyCertified:false}};
}
export async function rehearseRecovery({point,key,repositoryId,gh}){
 const {base,candidate,database,bookmark,runId}=point;
 demand(SHA.test(base||"")&&candidate===fixturePlan(base,runId).candidate&&UUID.test(database||""),"REHEARSAL_RECOVERY_CONTEXT");
 const guarded=(path,o={})=>{assertRecoveryRequest({path,method:o.method,body:o.body,candidate,runId});return gh(path,o);};
 const controls={PORTAL_MAINTENANCE:"false",PORTAL_PUBLICATION_ENABLED:"true",PORTAL_DISCORD_ENABLED:"false",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false",PORTAL_PRODUCTION_ENABLED:"true"};
 const a=await persistSettings({point:{base,candidate,database,workerVersion:"00000000-0000-4000-8000-000000000001",bindingDigest:hash("synthetic bindings"),cronDigest:hash("synthetic cron"),controls,checkedAt:new Date().toISOString()},runId,key,repositoryId,gh:guarded});
 // Only disposable database bookmark, not the production DB recovery point.
 const b=await persistCheckpoint({point:{base,candidate,database,bookmark,checkedAt:point.checkedAt},runId,key,repositoryId,gh:guarded});
 demand(a.durable&&a.verified&&b.durable&&b.verified,"REHEARSAL_RECOVERY_UNCONFIRMED");
 return {encryptedSettings:true,encryptedCheckpoint:true,privateReadback:true};
}
export function validateRehearsalInvocation(e){
 demand(e.GITHUB_ACTIONS==="true"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="rinseishirasu"&&e.GITHUB_TRIGGERING_ACTOR===e.GITHUB_ACTOR&&e.GITHUB_RUN_ATTEMPT==="1"&&e.REHEARSAL_CONFIRMED==="true"&&SHA.test(e.GITHUB_SHA||"")&&RUN.test(e.GITHUB_RUN_ID||""),"REHEARSAL_TRUSTED_MAIN_ONLY");
}
async function run(){
 const e=process.env;validateRehearsalInvocation(e);
 const base=e.GITHUB_SHA;
 demand(process.argv.length===2&&git("rev-parse","HEAD")===base&&!git("status","--porcelain","--untracked-files=no"),"REHEARSAL_CHECKOUT");
 const account=e.CLOUDFLARE_ACCOUNT_ID,readToken=e.DB_WORKER_READ_TOKEN,d1Token=e.DB_REHEARSAL_TOKEN,gt=e.GITHUB_TOKEN,recovery=e.DB_RECOVERY_TOKEN,key=e.DB_RECOVERY_KEY,repositoryId=Number(e.DB_RECOVERY_REPOSITORY_ID);
 demand(/^[a-f0-9]{32}$/.test(account||"")&&[readToken,d1Token,gt,recovery].every(t=>typeof t==="string"&&t.length>0)&&new Set([readToken,d1Token,gt,recovery]).size===4&&/^[a-f0-9]{64}$/i.test(key||"")&&Number.isSafeInteger(repositoryId)&&repositoryId>0,"REHEARSAL_CREDENTIALS");
 const database=e.POPPOO_D1_DATABASE_ID,controlDatabase=e.POPPOO_RELEASE_CONTROL_DB_ID,rehearsalDatabase=e.DB_REHEARSAL_DATABASE_ID;
 const cf=(p,o)=>request("https://api.cloudflare.com/client/v4",d1Token,"/accounts/"+account+p,o);
 const readWorker=()=>request("https://api.cloudflare.com/client/v4",readToken,"/accounts/"+account+WP+"/settings",{label:"REHEARSAL_WORKER_READ"});
 const ghMain=async()=>(await request("https://api.github.com",gt,"/repos/"+REPO+"/git/ref/heads/main",{label:"REHEARSAL_MAIN_READ"})).object?.sha;
 const point=await rehearseD1({base,runId:e.GITHUB_RUN_ID,database,controlDatabase,rehearsalDatabase,readWorker,cf,ghMain,faultQuery:makeFaultTransport({account,token:d1Token,rehearsalDatabase})});
 console.log("DB_REHEARSAL_D1_OK",JSON.stringify(point.report));
 const gh=(p,o)=>request("https://api.github.com",recovery,p,o);
 const result=await rehearseRecovery({point,key,repositoryId,gh});
 console.log("DB_REHEARSAL_RECOVERY_OK",JSON.stringify(result));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(e=>{console.error("DB_REHEARSAL_STOP:",/^[A-Z0-9_ :()./-]+$/.test(e.message)?e.message:"UNEXPECTED_ERROR_REVIEW_WITHOUT_SECRETS");process.exitCode=1;});
