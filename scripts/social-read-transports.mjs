// Read-only transport; injected request function required. No CLI or write credentials.
import {assertDbRead} from "./db-release-inspect.mjs";
import {assertControlRead} from "./social-production-plan.mjs";
import {readReleaseInventory,releaseInventoryRead} from "./db-release-adapter.mjs";
import {socialPlanCertificate as cert} from "./social-apply-admission.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,sha=/^[a-f0-9]{40}$/;
const wp="/workers/scripts/poppoo-member-portal",beta="/workers/workers/poppoo-member-portal";
const root="/repos/rinseishirasu/poppoo-official";
export const socialCountsSql="SELECT role,status,COUNT(*) AS n FROM accounts GROUP BY role,status ORDER BY role,status";
export const socialReservedSql="SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'";
export function createSocialReadTransports({account,database,controlDatabase,workerToken,d1Token,controlToken=d1Token,githubToken,requestJson}){
 demand(/^[a-f0-9]{32}$/.test(account||"")&&uuid.test(database||"")&&uuid.test(controlDatabase||"")&&database!==controlDatabase&&[workerToken,d1Token,controlToken,githubToken].every(t=>typeof t==="string"&&t.length>0)&&typeof requestJson==="function","SOCIAL_READ_CONTEXT");
 const cf=(token,path,o)=>requestJson("https://api.cloudflare.com/client/v4",token,"/accounts/"+account+path,o);
 const get=path=>cf(workerToken,path,{method:"GET",label:"SOCIAL_WORKER_READ"});
 const gh=path=>requestJson("https://api.github.com",githubToken,root+path,{method:"GET",label:"SOCIAL_GITHUB_READ"});
 const inventory=async()=>{
  const snapshot=async()=>{
   const deployments=await get(wp+"/deployments"),ids=await readReleaseInventory(p=>{demand(releaseInventoryRead(p),"SOCIAL_READ_INVENTORY");return get(p)});
   const deployment=deployments?.deployments?.[0],v=deployment?.versions;
   demand(uuid.test(deployment?.id||"")&&v?.length===1&&v[0].percentage===100&&ids.includes(v[0].version_id),"SOCIAL_READ_ACTIVE_VERSION");
   return {deployment,ids,active:v[0].version_id};
  };
  const a=await snapshot(),b=await snapshot();demand(JSON.stringify(a)===JSON.stringify(b),"SOCIAL_READ_INVENTORY_DRIFT");return b;
 };
 return Object.freeze({
  db:(path,o={})=>{
   if(!(path==="/d1/database/"+database+"/query"&&o.method==="POST"&&Object.keys(o.body||{}).join(",")==="sql"&&[socialCountsSql,socialReservedSql].includes(o.body.sql)))assertDbRead({path,method:o.method,body:o.body,id:database});
   return cf(path===wp+"/settings"?workerToken:d1Token,path,structuredClone(o));
  },
  control:(path,o={})=>{assertControlRead(path,o,controlDatabase);return cf(controlToken,path,structuredClone(o))},
  githubRefs:async()=>{
   const a=await gh("/git/ref/heads/main"),b=await gh("/git/ref/heads/development/social-link-update-integrated");
   demand(sha.test(a?.object?.sha||"")&&sha.test(b?.object?.sha||""),"SOCIAL_READ_REF");return {main:a.object.sha,candidate:b.object.sha};
  },
  certificateRead:path=>{
   const allowed=["/actions/runs/"+cert.runId,"/actions/runs/"+cert.runId+"/jobs","/actions/runs/"+cert.ciRunId,"/actions/runs/"+cert.ciRunId+"/jobs"];
   demand(allowed.includes(path),"SOCIAL_READ_CERT_SCOPE");return gh(path);
  },
  workerSnapshot:async()=>{
   const before=await inventory();
   const settings=await get(wp+"/settings"),legacy=await get(wp+"/versions/"+before.active),detail=await get(beta+"/versions/"+before.active+"?include=modules"),cron=await get(wp+"/schedules");
   demand(legacy?.id===before.active&&detail?.id===before.active&&Array.isArray(settings?.bindings)&&Array.isArray(legacy.resources?.bindings)&&Array.isArray(detail.bindings)&&Array.isArray(detail.modules)&&Array.isArray(cron?.schedules)&&cron.schedules.length>0&&cron.schedules.every(s=>typeof s.cron==="string"),"SOCIAL_READ_WORKER_SHAPE");
   demand(JSON.stringify(before)===JSON.stringify(await inventory()),"SOCIAL_READ_WORKER_DRIFT");
   return {version:before.active,settings,legacy,detail,cron};
  }
 });
}
