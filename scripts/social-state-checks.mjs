// Read-only state checks for the exact SOCIAL migration stages.
import {createHash} from "node:crypto";
import {schemaSql,signature,ensureNotBusy} from "./release-renewal.mjs";
import {socialCountsSql,socialReservedSql} from "./social-read-transports.mjs";
import {assertSocialWorkerSnapshot,socialBindingProof,socialCronProof} from "./social-worker-transition.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {socialPlanCertificate as c} from "./social-apply-admission.mjs";
const demand=(v,k)=>{if(!v)throw Error(k)};
const hash=s=>createHash("sha256").update(s).digest("hex");
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function assertSocialStageHealth(h,{revision,strict,closed,normal}){
 demand(["renewal-hotfix27","renewal-hotfix28"].includes(revision)&&typeof strict==="boolean"&&typeof closed==="boolean","SOCIAL_STATE_HEALTH_CONTEXT");
 demand(h?.ok===true&&h.hotfixRevision===revision&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.dbReleaseGateVersion===1&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===closed&&h.dbReleaseGateActive===strict&&h.maintenanceEnabled===strict&&h.productionEnabled===!strict&&h.publicationEnabled===!strict&&h.discordEnabled===(strict?false:normal.PORTAL_DISCORD_ENABLED==="true")&&h.testModeEnabled===false,"SOCIAL_STATE_HEALTH");
 if(revision==="renewal-hotfix28")demand(h.socialLinkRevision==="social-link-update-rc1"&&h.socialLinkSchemaReady===true&&h.socialLinkConfigured===false,"SOCIAL_STATE_SOCIAL_HEALTH");
}
export function socialModuleProof(modules){
 demand(Array.isArray(modules)&&modules.length>0&&modules.length<=100,"SOCIAL_STATE_MODULES");
 const a=modules.map(m=>{demand(/^(?:index\.js|[a-z0-9-]+\.mjs)$/.test(m.name||"")&&m.content_type==="application/javascript+module"&&typeof m.content_base64==="string","SOCIAL_STATE_MODULE");const b=Buffer.from(m.content_base64,"base64");demand(b.length>0&&b.toString("base64")===m.content_base64,"SOCIAL_STATE_MODULE_ENCODING");return [m.name,hash(b)]}).sort((a,b)=>a[0].localeCompare(b[0]));
 demand(new Set(a.map(x=>x[0])).size===a.length&&a.some(x=>x[0]==="index.js"),"SOCIAL_STATE_MODULE_INVENTORY");return a;
}
export async function createSocialStateChecks({read,database,controlDatabase,plan,readHealth,oldModules,newModules,readControl,probeGate,release=c,runId}){
 demand(plan?.base===release.base&&plan.candidate===release.candidate&&plan.baselineVersion===113&&plan.targetVersion===116&&plan.steps?.length===3&&plan.steps.every((s,i)=>s.version===114+i),"SOCIAL_STATE_PLAN");
 const p=structuredClone(plan);
 const path="/d1/database/"+database;
 const rows=async sql=>{const r=await read.db(path+"/query",{method:"POST",body:{sql},label:"SOCIAL_STATE_READ"});demand(Array.isArray(r)&&r.length===1&&r[0]?.success===true&&r[0].meta?.served_by_primary===true&&Array.isArray(r[0].results),"SOCIAL_STATE_PRIMARY");return r[0].results};
 const first=await read.workerSnapshot(),bindings=first.detail.bindings;
 const normal=Object.fromEntries(Object.keys(strictControls).map(k=>[k,bindings.find(b=>b.name===k&&b.type==="plain_text")?.text]));
 demand(Object.keys(strictControls).every(k=>["true","false"].includes(normal[k]))&&normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false","SOCIAL_STATE_NORMAL");
 const baseline={bindings:socialBindingProof(bindings),cron:socialCronProof(first.cron)};
 const oldProof=socialModuleProof(oldModules),nextProof=socialModuleProof(newModules);demand(!equal(oldProof,nextProof),"SOCIAL_STATE_MODULE_UNCHANGED");
 const counts=await rows(socialCountsSql);
 let active=first.version,stage="initial";
 const snapshot=async(strict,revision)=>{const s=await read.workerSnapshot();demand(s.version===active&&equal(socialModuleProof(s.detail.modules),revision==="renewal-hotfix27"?oldProof:nextProof),"SOCIAL_STATE_WORKER_DRIFT");assertSocialWorkerSnapshot({snapshot:s,baseline,database,controlDatabase,controls:strict?strictControls:normal});return s};
 const assertIntegrity=async()=>{demand((await rows("PRAGMA foreign_key_check")).length===0&&equal(await rows(socialCountsSql),counts)&&(await rows("SELECT stopped FROM media_legacy_write_policy WHERE singleton=1"))[0]?.stopped===1,"SOCIAL_STATE_INTEGRITY")};
 const assertIdle=async()=>{await ensureNotBusy(rows);demand((await rows(socialReservedSql))[0]?.n===0,"SOCIAL_STATE_MEDIA_BUSY")};
 const assertStage=async()=>{const strict=stage==="maintenance"||stage==="candidate",revision=["candidate","exit"].includes(stage)?"renewal-hotfix28":"renewal-hotfix27";await snapshot(strict,revision);const control=await readControl();demand(control?.retained===8&&Number.isSafeInteger(control.active)&&control.active>=0&&(control.owner===null||control.owner===runId)&&(stage!=="initial"||control.owner===null),"SOCIAL_STATE_CONTROL");assertSocialStageHealth(await readHealth(),{revision,strict,closed:control.owner!==null,normal});if(strict)demand(await probeGate()===true,"SOCIAL_STATE_GATE");return control};
 const assertState=async({phase,schema,version,ledger})=>{
  const strict=phase==="maintenance",revision=["candidate","exit"].includes(stage)?"renewal-hotfix28":"renewal-hotfix27";
  demand(["normal","maintenance"].includes(phase)&&ledger==="absent"&&[113,114,115,116].includes(version)&&schema===(version===113?p.baselineSchemaSha256:p.steps.find(s=>s.version===version)?.schemaSha256),"SOCIAL_STATE_SCOPE");
  demand(strict?(stage==="maintenance"||stage==="candidate"):(stage==="initial"&&version===113||stage==="exit"&&version===116),"SOCIAL_STATE_STAGE");
  if(revision==="renewal-hotfix28")demand(version===116,"SOCIAL_STATE_TARGET");
  const meta=await read.db(path,{label:"SOCIAL_STATE_DB"});demand(meta?.uuid===database&&meta.name==="poppoo-member-portal"&&meta.version==="production","SOCIAL_STATE_DB");
  await assertStage();
  demand(hash(signature(await rows(schemaSql)))===schema&&(await rows("SELECT name FROM sqlite_master WHERE type='table' AND name='d1_migrations'")).length===0,"SOCIAL_STATE_SCHEMA");
  await assertIntegrity();
 };
 const result=Object.freeze({normal:Object.freeze(normal),baseline:Object.freeze(baseline),assertState,assertStage,assertIntegrity,assertIdle,stage:()=>stage,
  transitionConfirmed:async(phase,r)=>{const order=["initial","maintenance","candidate","exit"];demand(order[order.indexOf(stage)+1]===phase&&typeof r?.version==="string","SOCIAL_STATE_TRANSITION");active=r.version;stage=phase;await snapshot(phase!=="exit",phase==="maintenance"?"renewal-hotfix27":"renewal-hotfix28")},
  normalSettings:async()=>{demand(stage==="initial","SOCIAL_STATE_STAGE");await snapshot(false,"renewal-hotfix27");return {database,base:p.base,candidate:p.candidate,workerVersion:active,bindingDigest:baseline.bindings,cronDigest:baseline.cron,controls:{...normal},checkedAt:new Date().toISOString()}},
  getRecoveryPoint:async()=>{demand(stage==="maintenance","SOCIAL_STATE_STAGE");const b=await read.db(path+"/time_travel/bookmark",{label:"SOCIAL_STATE_BOOKMARK"});return {bookmark:b?.bookmark,checkedAt:new Date().toISOString()}}
 });
 await assertState({phase:"normal",schema:p.baselineSchemaSha256,version:113,ledger:"absent"});await assertIdle();return result;
}
