// The full live connection is assembled only after a fresh trusted-main preflight.
// No CLI calls this function until the APPLY certification gate is separately opened.
import {prepareSocialPreflight} from "./social-production-preflight.mjs";
import {createSocialReadTransports} from "./social-read-transports.mjs";
import {createSocialWriteTransports} from "./social-write-transports.mjs";
import {createSocialStateChecks,assertSocialStageHealth} from "./social-state-checks.mjs";
import {createSocialWorkerTransition,createSocialDetachedApi,loadSocialModules} from "./social-worker-transition.mjs";
import {createSocialMaintenance} from "./social-maintenance.mjs";
import {createSocialMigration} from "./social-migration.mjs";
import {createSocialReleaseCoordinator} from "./social-release-coordinator.mjs";
import {verifySocialAnalytics} from "./social-analytics-publication.mjs";
import {createRetainedEightControl} from "./db-release-control.mjs";
import {liveConnection} from "./live-production-apply.mjs";
import {createCloudflareRequestGuard} from "./db-release-runner.mjs";
import {git,source,health} from "./release-renewal.mjs";
import {planFromGit,inventory,pendingMigrations} from "./db-release-plan.mjs";
import {strictControls} from "./db-release-execute.mjs";
const demand=(v,k)=>{if(!v)throw Error(k)};
export function socialWorkerInputs({phase,snapshot,baseline,normal,oldModules,newModules,match}){
 demand(["maintenance","candidate","exit"].includes(phase),"SOCIAL_EXEC_PHASE");
 const version=snapshot.version;
 if(phase==="maintenance")return {version,stored:snapshot.settings.bindings,legacyDetail:snapshot.legacy,betaDetail:snapshot.detail,reviewedModules:oldModules,matchesHealth:(h,strict)=>match(h,"renewal-hotfix27",strict,false)};
 return {version,detail:snapshot.detail,baseline,normal,sourceModules:phase==="candidate"?oldModules:newModules,targetModules:newModules,matchesBefore:h=>match(h,phase==="candidate"?"renewal-hotfix27":"renewal-hotfix28",true,true),matchesAfter:h=>match(h,"renewal-hotfix28",phase!=="exit",true)};
}
export async function prepareSocialExecution({e,candidate,requestJson=createCloudflareRequestGuard().requestJson,readHealth=health,readText=async url=>{const r=await fetch(url,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});demand(r.ok,"SOCIAL_EXEC_PUBLIC_HTTP");return r.text()},probeGate=async()=>{for(const p of ["/","/admin","/cms/events","/account"]){const r=await fetch("https://poppoo-member-portal.rinsei-shirasu.workers.dev"+p,{cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(15000)});if(r.status!==503||(await r.json()).dbReleaseGateActive!==true)return false}return true}}){
 const checked=await prepareSocialPreflight({e,candidate,requestJson,readHealth});
 const release=Object.freeze({base:checked.base,candidate:checked.candidate}),connection=liveConnection(e),runId=e.GITHUB_RUN_ID;
 const {account,database,controlDatabase,workerToken,controlToken,githubToken}=connection;
 const plan=planFromGit(release.base,release.candidate);
 const load=ref=>inventory(git("ls-tree","-r","--name-only",ref,"portal-worker/migrations").split("\n"),p=>{demand(git("ls-tree",ref,"--",p).startsWith("100644 blob "),"SOCIAL_EXEC_MIGRATION_MODE");return source(ref,p)});
 const migrations=pendingMigrations(load(release.base),load(release.candidate)),read=createSocialReadTransports({...connection,requestJson});
 const control=createRetainedEightControl({control:controlDatabase,database,mode:"plan",runId,cf:read.control});
 const {old:oldModules,next:newModules}=loadSocialModules(undefined,undefined,release);
 const state=await createSocialStateChecks({read,database,controlDatabase,plan,readHealth,oldModules,newModules,readControl:control.status,probeGate,release,runId});
 const initial=await read.workerSnapshot(),baseline=initial.detail.bindings,normal=state.normal;
 const schemaFor=v=>v===113?plan.baselineSchemaSha256:plan.steps.find(s=>s.version===v)?.schemaSha256;
 const check=(phase,version)=>state.assertState({phase,schema:schemaFor(version),version,ledger:"absent"});
 const main=async()=>(await read.githubRefs()).main;
 let migration,pages=null;
 const refs=async phase=>{const r=await read.githubRefs();demand(r.candidate===release.candidate&&r.main===(phase==="exit"?release.candidate:release.base),"SOCIAL_EXEC_REF_DRIFT")};
 const authorize=async phase=>{await refs(phase);if(phase==="exit")demand(pages?.head===release.candidate&&pages.verified===true,"SOCIAL_EXEC_PAGES");return migration.assertWorkerAdmission(phase)};
 const match=(h,revision,strict,closed)=>{try{assertSocialStageHealth(h,{revision,strict,closed,normal});return true}catch{return false}};
 const api=createSocialDetachedApi({account,workerToken,requestJson,readHealth,authorize:({phase})=>authorize(phase)});
 const rawWorker=createSocialWorkerTransition({api,readSnapshot:read.workerSnapshot,readHealth,database,controlDatabase,normal,baseline:state.baseline,authorize,inputs:(phase,snapshot)=>socialWorkerInputs({phase,snapshot,baseline,normal,oldModules,newModules,match})});
 const worker={status:rawWorker.status,transition:async phase=>{const result=await rawWorker.transition(phase);await state.transitionConfirmed(phase,result);return result}};
 const maintenance=createSocialMaintenance({control:controlDatabase,database,runId,send:(p,o)=>requestJson("https://api.cloudflare.com/client/v4",controlToken,"/accounts/"+account+p,o),checks:{assertNormal:v=>check("normal",v),assertMaintenance:v=>check("maintenance",v),assertIdle:state.assertIdle,assertIntegrity:state.assertIntegrity,assertFinalNormal:async v=>{demand(await main()===release.candidate,"SOCIAL_EXEC_PAGES_DRIFT");await check("normal",v)}}});
 const transport=createSocialWriteTransports({connection,plan,migrations,runId,read,requestJson,release});
 migration=createSocialMigration({plan,migrations,database,runId,key:e.DB_RECOVERY_KEY,repositoryId:Number(e.DB_RECOVERY_REPOSITORY_ID),maintenance,transport,release,checks:{assertState:state.assertState,assertIdle:state.assertIdle,assertIntegrity:state.assertIntegrity,assertStrictGateDeployed:()=>check("normal",113),normalSettings:state.normalSettings,enterMaintenance:()=>worker.transition("maintenance"),assertMaintenance:async()=>{demand(state.stage()==="maintenance","SOCIAL_EXEC_MAINTENANCE");await state.assertStage()},getRecoveryPoint:state.getRecoveryPoint,log:(event,data)=>console.log(event,data?JSON.stringify(data):"")}});
 const gh=(p,o={})=>{demand((o.method||"GET")==="GET"&&o.body===undefined&&[ "/actions/workflows/426837622/runs?head_sha="+release.candidate+"&branch=main&event=push","/compare/"+release.candidate+"..."+release.base].includes(p)||((o.method||"GET")==="GET"&&o.body===undefined&&/^\/actions\/runs\/[1-9][0-9]*\/jobs$/.test(p)),"SOCIAL_EXEC_PAGES_READ");return requestJson("https://api.github.com",githubToken,"/repos/rinseishirasu/poppoo-official"+p,{method:"GET",label:"SOCIAL_EXEC_PAGES_READ"})};
 const publicationChecks={assertCandidateMaintenance:()=>check("maintenance",116),assertAnalyticsPublication:async p=>{demand(p?.verified===true&&p.head===release.candidate,"SOCIAL_EXEC_PAGES");await verifySocialAnalytics({readText,expectedScript:source(release.candidate,"assets/js/analytics-consent.js")});pages=p},assertFinalHealth:async()=>{await check("normal",116);demand((await control.status()).owner===null&&await main()===release.candidate,"SOCIAL_EXEC_FINAL")}};
 return createSocialReleaseCoordinator({migration,worker,maintenance,publicationChecks,gh,main,release});
}
