// Rank-specific Worker transition adapter. Reuse the reviewed detached-version
// connector without changing the existing LIVE/Automation releasers.
import {createLiveWorkerApi,loadLiveReviewedModules} from "./live-production-apply.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {controlSnapshot} from "./release-automation.mjs";
import {assertControlBinding} from "./db-release-control.mjs";
import {bindingDigest,isPortalSender} from "./release-renewal.mjs";
import {createHash} from "node:crypto";
const demand=(v,c)=>{if(!v)throw Error(c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const rankFlags=["POPPOO_LIVER_RANK_ENABLED","POPPOO_LIVER_RANK_PUBLIC_ENABLED","POPPOO_LIVER_RANK_REMINDERS_ENABLED","POPPOO_LIVER_RANK_NEWS_ENABLED"];
const healthFlags=["liverRankEnabled","liverRankPublicEnabled","liverRankRemindersEnabled","liverRankNewsEnabled"];
export function rankTransitionHealth(h,{phase,closed,discord}){
 const strict=phase!=="normal"&&phase!=="exit",rank=phase==="candidate"||phase==="exit";
 return h?.ok===true&&h.hotfixRevision==="renewal-hotfix25"&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.dbReleaseGateVersion===1&&h.dbReleaseTrackingVersion===1&&h.dbReleaseTrackingReady===true&&h.dbReleaseTrackingClosed===closed&&h.dbReleaseGateActive===strict&&h.maintenanceEnabled===strict&&h.productionEnabled===!strict&&h.publicationEnabled===!strict&&h.discordEnabled===(strict?false:discord)&&(rank?h.liverRankRevision==="liver-rank-update-rc1"&&h.liverRankSchemaReady===true&&healthFlags.every(k=>h[k]===false):h.liverRankRevision===undefined);
}
const moduleProof=modules=>{
 demand(Array.isArray(modules)&&modules.length>=1&&modules.length<=100,"RANK_WORKER_MODULES");
 const list=modules.map(m=>{
  demand(/^(?:index\.js|[a-z0-9-]+\.mjs)$/.test(m.name||"")&&m.content_type==="application/javascript+module"&&typeof m.content_base64==="string","RANK_WORKER_MODULE_SHAPE");
  const b=Buffer.from(m.content_base64,"base64");demand(b.length>0&&b.toString("base64")===m.content_base64,"RANK_WORKER_MODULE_ENCODING");
  return [m.name,createHash("sha256").update(b).digest("hex")];
 }).sort((a,b)=>a[0].localeCompare(b[0]));
 demand(new Set(list.map(x=>x[0])).size===list.length&&list.some(x=>x[0]==="index.js"),"RANK_WORKER_MODULE_INVENTORY");return list;
};
const digest=b=>bindingDigest(b.filter(x=>!Object.hasOwn(strictControls,x.name)));
export function assertRankFlagsDormant(bindings){
 for(const k of rankFlags){
  const b=bindings.find(x=>x.name===k);demand(!b||b.type==="plain_text"&&b.text==="false","RANK_WORKER_FLAG_ACTIVE");
 }
 const g=bindings.find(x=>x.name==="PORTAL_FEATURE_FLAGS");
 if(g){
  let value;try{value=g.type==="json"?g.json:g.type==="plain_text"?JSON.parse(g.text):null;}catch{}
  demand(value?.version===1&&value.flags&&typeof value.flags==="object"&&rankFlags.every(k=>value.flags[k]===undefined||value.flags[k]===false),"RANK_WORKER_GROUPED_FLAGS");
 }
}
export function createRankWorkerTransition({connection,plan,readSnapshot,readHealth,authorize,requestJson,readGit,readSource,workerFactory=createLiveWorkerApi,priorRecord=null}){
 const {database,controlDatabase,account,workerToken}=connection;
 const oldModules=loadLiveReviewedModules(plan.base,readGit,readSource),newModules=loadLiveReviewedModules(plan.candidate,readGit,readSource);
 demand(plan.baselineVersion===111&&plan.targetVersion===113&&!same(moduleProof(oldModules),moduleProof(newModules)),"RANK_WORKER_SCOPE");
 let initial=null,normal=null,active=null,phaseIndex=0,stopped=false,busy=false;
 const order=["maintenance","candidate","exit"];
 const checkBindings=(b,controls)=>{
  assertControlBinding(b,controlDatabase,database);assertRankFlagsDormant(b);
  demand(b.length===initial.detail.bindings.length&&new Set(b.map(x=>x.name)).size===b.length&&b.filter(x=>x.type==="send_email"||x.name==="POPPOO_MAIL_SENDER").length===1&&b.some(isPortalSender)&&digest(b)===digest(initial.detail.bindings)&&Object.keys(strictControls).every(k=>controlSnapshot(b)[k]===controls[k]),"RANK_WORKER_BINDINGS");
 };
 const cron=s=>JSON.stringify(s.cron.schedules.map(x=>x.cron).sort());
 const worker=workerFactory({account,workerToken,authorize,readHealth,requestJson});
 const snapshot=async(controls,modules)=>{
  const x=await readSnapshot();
  demand(x.version===active&&same(moduleProof(x.detail.modules),moduleProof(modules))&&cron(x)===cron(initial),"RANK_WORKER_DRIFT");
  checkBindings(x.legacy.resources.bindings,controls);checkBindings(x.detail.bindings,controls);return x;
 };
 const transition=async phase=>{
  demand(!stopped&&!busy&&phase===order[phaseIndex],"RANK_WORKER_PHASE");busy=true;
  try{
   if(phase==="maintenance"){
    initial=await readSnapshot();active=initial.version;normal=controlSnapshot(initial.detail.bindings);
    demand(Object.keys(strictControls).every(k=>["true","false"].includes(normal[k]))&&normal.PORTAL_MAINTENANCE==="false"&&normal.PORTAL_PRODUCTION_ENABLED==="true"&&normal.PORTAL_PUBLICATION_ENABLED==="true"&&normal.PORTAL_TEST_MODE==="false"&&normal.PORTAL_RECOVERY_ENABLED==="false","RANK_WORKER_NORMAL");
   }
   const discord=normal.PORTAL_DISCORD_ENABLED==="true",source=phase==="exit"?newModules:oldModules;
   const x=await snapshot(phase==="maintenance"?normal:strictControls,source);
   let stored=x.settings.bindings;
   if(phase==="maintenance"){
    if(priorRecord){
     demand(x.version===priorRecord.workerVersion&&digest(x.detail.bindings)===priorRecord.bindingDigest&&Object.keys(strictControls).every(k=>normal[k]===priorRecord.controls[k]),"RANK_WORKER_PRIOR_RECORD");
     checkBindings(stored,strictControls);
     // Normalize only the six already-verified stored controls for the
     // existing LIVE primitive. Every non-control binding remains exact.
     stored=stored.map(b=>Object.hasOwn(strictControls,b.name)?{...b,text:normal[b.name]}:b);
    }
    checkBindings(stored,normal);
   }
   const matches=(h,p,closed)=>rankTransitionHealth(h,{phase:p,closed,discord});
   const input=phase==="maintenance"?{version:x.version,stored,legacyDetail:x.legacy,betaDetail:x.detail,reviewedModules:oldModules,matchesHealth:(h,strict)=>matches(h,strict?"maintenance":"normal",false)}:{version:x.version,detail:x.detail,baseline:initial.detail.bindings,normal,sourceModules:source,targetModules:newModules,matchesBefore:h=>matches(h,phase==="candidate"?"maintenance":"candidate",true),matchesAfter:h=>matches(h,phase,true)};
   const result=await worker.transition(phase,input);
   demand(typeof result?.version==="string"&&result.version!==active,"RANK_WORKER_RECEIPT");active=result.version;
   await snapshot(phase==="exit"?normal:strictControls,phase==="maintenance"?oldModules:newModules);
   phaseIndex++;return result;
  }catch(e){stopped=true;throw e;}finally{busy=false;}
 };
 return Object.freeze({transition,status:()=>({phaseIndex,stopped,busy,productionAuthorized:false})});
}
