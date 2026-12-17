// SOCIAL LINK wrapper around the reviewed detached Worker transition primitive.
// No CLI or credentials are loaded here. Production wiring remains frozen.
import {createLiveWorkerApi,loadLiveReviewedModules} from "./live-production-apply.mjs";
import {socialPlanCertificate as cert} from "./social-apply-admission.mjs";
import {strictControls} from "./db-release-execute.mjs";
import {assertControlBinding} from "./db-release-control.mjs";
import {createHash} from "node:crypto";
import {bindingDigest} from "./release-renewal.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const flag="POPPOO_SOCIAL_LINK_ENABLED";
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const digest=x=>createHash("sha256").update(JSON.stringify(canonical(x))).digest("hex");
const sorted=x=>[...x].sort((a,b)=>a.name.localeCompare(b.name));
export function assertSocialDormant(bindings){
 demand(Array.isArray(bindings)&&new Set(bindings.map(b=>b.name)).size===bindings.length,"SOCIAL_WORKER_BINDINGS");
 demand(bindings.filter(b=>b.name===flag).every(b=>b.type==="plain_text"&&b.text==="false"),"SOCIAL_WORKER_FLAG_ACTIVE");
}
export function socialBindingProof(bindings){
 assertSocialDormant(bindings);
 return bindingDigest(bindings.filter(b=>!Object.hasOwn(strictControls,b.name)));
}
export function socialCronProof(cron){
 demand(Array.isArray(cron?.schedules)&&cron.schedules.every(s=>typeof s.cron==="string"),"SOCIAL_WORKER_CRON");
 return digest(cron.schedules.map(s=>s.cron).sort());
}
export function assertSocialWorkerSnapshot({snapshot,baseline,database,controlDatabase,controls}){
 const b=snapshot?.detail?.bindings;
 for(const list of [b,snapshot?.settings?.bindings,snapshot?.legacy?.resources?.bindings]){
  assertControlBinding(list,controlDatabase,database);
  demand(socialBindingProof(list)===baseline.bindings,"SOCIAL_WORKER_BINDING_DRIFT");
  for(const [name,text] of Object.entries(controls))demand(list.some(x=>x.name===name&&x.type==="plain_text"&&x.text===text),"SOCIAL_WORKER_CONTROL_DRIFT");
 }
 demand(socialCronProof(snapshot.cron)===baseline.cron,"SOCIAL_WORKER_CRON_DRIFT");
}
export function socialHealthMatches(h,phase){
 const strict=phase!=="exit",revision=phase==="maintenance"?"renewal-hotfix27":"renewal-hotfix28";
 return h?.ok===true&&h.hotfixRevision===revision&&h.schemaReady===true&&h.featureConfigurationValid===true&&h.maintenanceEnabled===strict&&h.productionEnabled===!strict&&h.dbReleaseGateActive===strict&&(!strict||h.publicationEnabled===false&&h.discordEnabled===false)&&(phase==="maintenance"||h.socialLinkConfigured===false);
}
// Candidate modules are loaded from the exact PLAN-certified git refs.
export function loadSocialModules(readGit,readSource,release=cert){
 return {old:loadLiveReviewedModules(release.base,readGit,readSource),next:loadLiveReviewedModules(release.candidate,readGit,readSource)};
}
export function createSocialWorkerTransition({api,readSnapshot,readHealth,database,controlDatabase,normal,baseline,authorize,inputs}){
 demand(["transition","status"].every(k=>typeof api?.[k]==="function")&&[readSnapshot,readHealth,authorize,inputs].every(x=>typeof x==="function"),"SOCIAL_WORKER_CONTEXT");
 const order=["maintenance","candidate","exit"];let next=0,failed=false,busy=false;
 return Object.freeze({
  status:()=>({completed:next,failed,busy,productionAuthorized:false}),
  transition:async phase=>{
   demand(!failed&&!busy&&order[next]===phase,"SOCIAL_WORKER_ORDER");busy=true;
   try{
    demand(await authorize(phase)===true,"SOCIAL_WORKER_AUTHORIZATION");
    const before=await readSnapshot();assertSocialWorkerSnapshot({snapshot:before,baseline,database,controlDatabase,controls:next===0?normal:strictControls});
    const result=await api.transition(phase,await inputs(phase,before));
    const after=await readSnapshot();demand(after.version===result.version,"SOCIAL_WORKER_VERSION_DRIFT");
    assertSocialWorkerSnapshot({snapshot:after,baseline,database,controlDatabase,controls:phase==="exit"?normal:strictControls});
    demand(socialHealthMatches(await readHealth(),phase),"SOCIAL_WORKER_HEALTH");
    next++;return result;
   }catch(e){failed=true;throw e}finally{busy=false}
  }
 });
}
export const createSocialDetachedApi=createLiveWorkerApi;
