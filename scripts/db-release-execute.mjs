// Phase 3 core: injected production adapters are intentionally NOT wired yet.
import {createHash} from "node:crypto";
import {classifyReviewedMigration} from "./db-release-plan.mjs";
import {validateBookmark} from "./db-release-inspect.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hash=s=>createHash("sha256").update(s).digest("hex");
export const strictControls=Object.freeze({PORTAL_MAINTENANCE:"true",PORTAL_PRODUCTION_ENABLED:"false",PORTAL_PUBLICATION_ENABLED:"false",PORTAL_DISCORD_ENABLED:"false",PORTAL_TEST_MODE:"false",PORTAL_RECOVERY_ENABLED:"false"});
// Derive all SQL from reviewed git blobs and the offline rehearsal. Never accept raw user SQL.
export function approvedBatches(plan,migrations,ledger){
 demand(["verified","absent"].includes(ledger)&&SHA.test(plan?.base||"")&&SHA.test(plan?.candidate||"")&&plan.base!==plan.candidate&&DIGEST.test(plan?.baselineSchemaSha256||"")&&DIGEST.test(plan?.targetSchemaSha256||""),"DB_EXEC_PLAN_INVALID");
 demand(Number.isInteger(plan.baselineVersion)&&plan.baselineVersion>=96&&Array.isArray(plan.steps)&&Array.isArray(migrations)&&plan.steps.length===migrations.length&&migrations.length>=1&&migrations.length<=10,"DB_EXEC_SEQUENCE_INVALID");
 const out=migrations.map((m,i)=>{
  const s=plan.steps[i],v=plan.baselineVersion+i+1;
  demand(m.version===v&&s.version===v&&m.name===s.name&&new RegExp("^"+String(v).padStart(4,"0")+"_[a-z0-9]+(?:_[a-z0-9]+)*\\.sql$").test(m.name)&&m.path==="portal-worker/migrations/"+m.name&&hash(m.sql)===m.digest&&m.digest===s.sha256&&DIGEST.test(s.schemaSha256||""),"DB_EXEC_MIGRATION_MISMATCH");
  const statements=classifyReviewedMigration(m).map(x=>({sql:x.statement}));
  // Existing ledger only; never silently create one or invent historical rows.
  if(ledger==="verified")statements.push({sql:"INSERT INTO d1_migrations(name) VALUES (?)",params:[m.name]});
  return {version:v,name:m.name,digest:m.digest,schemaSha256:s.schemaSha256,body:{batch:statements}};
 });
 demand(out.at(-1).version===plan.targetVersion&&out.at(-1).schemaSha256===plan.targetSchemaSha256,"DB_EXEC_TARGET_INVALID");
 return out;
}
export function assertExactBatch({database,path,method,body,approved}){
 demand(UUID.test(database||"")&&path==="/d1/database/"+database+"/query"&&method==="POST"&&approved&&JSON.stringify(body)===JSON.stringify(approved.body),"DB_EXEC_WRITE_FORBIDDEN");
}
export function assertBatchResults(result,batch){
 demand(Array.isArray(result)&&result.length===batch.body.batch.length&&result.every(r=>r?.success===true),"DB_EXEC_BATCH_UNCONFIRMED");
}
// The adapter must enforce these checks on live state; tests use an isolated fake.
// Do not invoke from an untrusted candidate or with real credentials in Phase 3.
export async function executeMigrations({mode,enabled,paused,plan,migrations,ledger,database,io}){
 demand(["plan","apply"].includes(mode),"DB_EXEC_MODE");
 const batches=approvedBatches(plan,migrations,ledger);
 demand(UUID.test(database||""),"DB_EXEC_DATABASE");
 if(mode==="plan")return {status:"planned",target:plan.targetVersion,writes:0};
 demand(enabled===true&&paused===true,"DB_EXEC_DISABLED_OR_WRITERS_ACTIVE");
 // No retries. Once maintenance starts, all failures require operator review.
 const log=io.log;
 await io.assertState({phase:"normal",schema:plan.baselineSchemaSha256,ledger,version:plan.baselineVersion});
 await io.assertStrictGateDeployed();
 await io.assertIdle();
 await io.acquireLock({base:plan.base,candidate:plan.candidate,target:plan.targetVersion});
 log("DB_RELEASE_LOCK_ACQUIRED");
 let touched=false;
 try{
  await io.assertState({phase:"normal",schema:plan.baselineSchemaSha256,ledger,version:plan.baselineVersion});
  await io.assertIdle();
  touched=true;log("DB_MAINTENANCE_START");
  await io.enterMaintenance(strictControls);
  await io.assertMaintenance(strictControls);
  await io.drainWriters(); // adapter must implement a bounded drain and explicit writer checks
  await io.assertMaintenance(strictControls);
  await io.assertIdle();
  await io.assertState({phase:"maintenance",schema:plan.baselineSchemaSha256,ledger,version:plan.baselineVersion});
  log("DB_MAINTENANCE_CONFIRMED");
  const point=await io.getRecoveryPoint();
  validateBookmark(point);
  demand(Number.isFinite(Date.parse(point.checkedAt))&&Math.abs(Date.now()-Date.parse(point.checkedAt))<=60000,"DB_RECOVERY_POINT_STALE");
  const receipt=await io.persistRecoveryPoint({database,base:plan.base,candidate:plan.candidate,bookmark:point.bookmark,checkedAt:point.checkedAt});
  demand(receipt?.durable===true&&receipt?.verified===true&&DIGEST.test(receipt.digest||""),"DB_RECOVERY_POINT_NOT_DURABLE");
  log("DB_RECOVERY_POINT_CONFIRMED");
  let schema=plan.baselineSchemaSha256,version=plan.baselineVersion;
  for(const batch of batches){
   await io.assertMaintenance(strictControls);await io.assertIdle();
   await io.assertState({phase:"maintenance",schema,ledger,version});
   log("DB_MIGRATION_START",{name:batch.name});
   const path="/d1/database/"+database+"/query",method="POST",body=batch.body;
   assertExactBatch({database,path,method,body,approved:batch});
   // If the network fails or a result is ambiguous, STOP; do not submit again.
   assertBatchResults(await io.writeBatch({path,method,body}),batch);
   await io.assertState({phase:"maintenance",schema:batch.schemaSha256,ledger,version:batch.version});
   await io.assertIntegrity();
   schema=batch.schemaSha256;version=batch.version;
   log("DB_MIGRATION_OK",{name:batch.name});
  }
  await io.assertMaintenance(strictControls);
  await io.assertIntegrity();
  log("DB_MIGRATIONS_COMPLETE_MAINTENANCE_HELD");
  return {status:"migrated-maintenance-held",target:plan.targetVersion,writes:batches.length};
 }catch(e){
  if(touched)log("DB_RELEASE_STOP_MAINTENANCE_REVIEW_REQUIRED");
  // No automatic rollback, unlock, or maintenance exit, even on timeout.
  throw e;
 }
}
