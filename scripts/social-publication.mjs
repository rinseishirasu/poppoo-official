// Isolated publication coordinator. No production credentials or entrypoint.
import {publishedMain} from "./release-renewal.mjs";
import {socialPlanCertificate as cert} from "./social-apply-admission.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
export async function waitSocialPages({gh,main,release=cert,attempts=120,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 demand(typeof gh==="function"&&typeof main==="function"&&Number.isInteger(attempts)&&attempts>0&&attempts<=120,"SOCIAL_PAGES_CONTEXT");
 for(let i=0;i<attempts;i++){
  const r=await publishedMain(gh,main,release.candidate);
  if(r){demand(r.head===release.candidate&&Number.isSafeInteger(r.runId)&&r.runId>0,"SOCIAL_PAGES_HEAD");return Object.freeze({...r,verified:true});}
  if(i+1<attempts)await sleep(5000);
 }
 throw Error("SOCIAL_PAGES_UNCONFIRMED");
}
export function createSocialPublication({worker,maintenance,writer,checks,gh,main,attempts,sleep,release=cert}){
 demand(["transition","status"].every(k=>typeof worker?.[k]==="function")&&["verifyDrained","reopen"].every(k=>typeof maintenance?.[k]==="function")&&["status","publish"].every(k=>typeof writer?.[k]==="function")&&["assertCandidateMaintenance","assertFinalHealth","assertAnalyticsPublication"].every(k=>typeof checks?.[k]==="function"),"SOCIAL_PUBLICATION_CONTEXT");
 let used=false,stage="initial",failed=false;
 return Object.freeze({
  status:()=>({used,stage,failed,productionAuthorized:false}),
  run:async()=>{
   demand(!used,"SOCIAL_PUBLICATION_ALREADY_ATTEMPTED");used=true;
   try{
    demand(writer.status().stage==="migrated"&&worker.status().completed===1,"SOCIAL_PUBLICATION_STAGE");
    demand(await main()===release.base,"SOCIAL_PUBLICATION_BASE_DRIFT");
    await maintenance.verifyDrained(116);await worker.transition("candidate");
    await checks.assertCandidateMaintenance();await maintenance.verifyDrained(116);
    demand(await main()===release.base,"SOCIAL_PUBLICATION_BASE_DRIFT");
    await writer.publish();stage="published";
    const pages=await waitSocialPages({gh,main,attempts,sleep,release});stage="pages-confirmed";
    await checks.assertAnalyticsPublication(pages);await maintenance.verifyDrained(116);await checks.assertCandidateMaintenance();
    demand(await main()===pages.head,"SOCIAL_PUBLICATION_HEAD_DRIFT");
    await worker.transition("exit");stage="worker-normal";
    await maintenance.reopen(pages);await checks.assertFinalHealth();stage="complete";
    return {status:"published",pagesRunId:pages.runId,target:116,productionAuthorized:false};
   }catch(e){failed=true;throw e}
  }
 });
}
