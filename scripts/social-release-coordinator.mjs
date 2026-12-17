// Isolated coordinator. No live credentials, HTTP clients, or automatic recovery.
import {socialPlanCertificate as cert} from "./social-apply-admission.mjs";
import {createSocialMigration} from "./social-migration.mjs";
import {createSocialPublication} from "./social-publication.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
export function socialRecoveryDisposition({stage,writer,worker,maintenance}){
 const safeInitial=stage==="initial"&&writer?.stage==="initial"&&worker?.completed===0&&maintenance?.stage==="initial";
 return Object.freeze({status:safeInitial?"not-started":"operator-review-required",stage,automaticRetry:false,automaticRollback:false,automaticUnlock:false,automaticReopen:false,productionAuthorized:false});
}
export function createSocialReleaseCoordinator({migration,worker,maintenance,publicationChecks,gh,main,attempts,sleep,release=cert}){
 demand(["run","status","publicationWriter"].every(k=>typeof migration?.[k]==="function")&&["transition","status"].every(k=>typeof worker?.[k]==="function")&&["verifyDrained","reopen","status"].every(k=>typeof maintenance?.[k]==="function"),"SOCIAL_COORDINATOR_CONTEXT");
 let used=false,stage="initial",failed=false,publication;
 const snapshot=()=>({stage,writer:migration.status().writer,worker:worker.status(),maintenance:maintenance.status()});
 return Object.freeze({
  status:()=>({used,stage,failed,publication:publication?.status()??null,productionAuthorized:false}),
  recoveryDisposition:()=>socialRecoveryDisposition(snapshot()),
  run:async()=>{
   demand(!used,"SOCIAL_COORDINATOR_ALREADY_ATTEMPTED");used=true;
   try{
    stage="migration";
    const result=await migration.run();
    demand(result?.status==="migrated-maintenance-held"&&result.target===116&&result.writes===3,"SOCIAL_COORDINATOR_MIGRATIONS");
    stage="publication";
    publication=createSocialPublication({worker,maintenance,writer:migration.publicationWriter(),checks:publicationChecks,gh,main,attempts,sleep,release});
    const p=await publication.run();
    demand(p?.status==="published"&&p.target===116,"SOCIAL_COORDINATOR_PUBLICATION");
    stage="complete";return {...p,retained:8,productionAuthorized:false};
   }catch(e){failed=true;throw e}
  }
 });
}
// The same Worker and maintenance instances must span migration and publication.
export function assembleSocialRelease({migrationOptions,worker,maintenance,publicationChecks,gh,main,attempts,sleep,release=cert}){
 const checks={...migrationOptions.checks,enterMaintenance:async()=>worker.transition("maintenance")};
 const migration=createSocialMigration({...migrationOptions,maintenance,checks,release});
 return createSocialReleaseCoordinator({migration,worker,maintenance,publicationChecks,gh,main,attempts,sleep,release});
}
