// Scoped write transport; no CLI, credential loading or production invocation.
import {approvedBatches,assertExactBatch} from "./db-release-execute.mjs";
import {assertRecoveryRequest} from "./db-release-adapter.mjs";
import {socialPlanCertificate as c} from "./social-apply-admission.mjs";
const demand=(v,k)=>{if(!v)throw Error(k)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createSocialWriteTransports({connection,plan,migrations,runId,read,requestJson,release=c}){
 const {account,database,controlDatabase,workerToken,d1Token,controlToken,githubToken,recoveryToken}=connection;
 const tokens=[workerToken,d1Token,controlToken,githubToken,recoveryToken];
 demand(tokens.every(t=>typeof t==="string"&&t.length>0&&t.trim()===t)&&new Set(tokens).size===5,"SOCIAL_WRITE_CREDENTIALS");
 demand(/^[a-f0-9]{32}$/.test(account||"")&&[database,controlDatabase].every(x=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x||""))&&database!==controlDatabase&&/^[1-9][0-9]{0,19}$/.test(runId||"")&&plan?.base===release.base&&plan.candidate===release.candidate&&plan.baselineVersion===113&&plan.targetVersion===116&&typeof read?.githubRefs==="function"&&typeof requestJson==="function","SOCIAL_WRITE_TRANSPORT_CONTEXT");
 const approved=approvedBatches(plan,migrations,"absent");
 demand(approved.length===3,"SOCIAL_WRITE_BATCH_COUNT");
 const root="/repos/rinseishirasu/poppoo-official",lock="refs/tags/poppoo-db-release-attempt/0116-social-r1";
 let locked=false,published=false,submitted=0,busy=false,failed=false;
 const once=async fn=>{demand(!busy&&!failed,"SOCIAL_TRANSPORT_STOP");busy=true;try{return await fn()}catch(e){failed=true;throw e}finally{busy=false}};
 const refs=async()=>{const r=await read.githubRefs();demand(r.main===release.base&&r.candidate===release.candidate,"SOCIAL_TRANSPORT_REF_DRIFT")};
 return Object.freeze({
  gh:(path,o)=>{
   const isLock=path==="/git/refs"&&o.method==="POST"&&same(o.body,{ref:lock,sha:release.candidate});
   const isPublish=path==="/git/refs/heads/main"&&o.method==="PATCH"&&same(o.body,{sha:release.candidate,force:false});
   demand(isLock&&!locked&&!published||isPublish&&locked&&!published&&submitted===3,"SOCIAL_TRANSPORT_GITHUB_SCOPE");
   const safe=structuredClone(o);
   return once(async()=>{await refs();if(isLock)locked=true;else published=true;return requestJson("https://api.github.com",githubToken,root+path,safe)});
  },
  recovery:(path,o={})=>{
   assertRecoveryRequest({path,method:o.method,body:o.body,candidate:release.candidate,runId});
   const safe=structuredClone(o);
   if((o.method||"GET")==="GET")return requestJson("https://api.github.com",recoveryToken,path,safe);
   demand(locked&&!published,"SOCIAL_TRANSPORT_RECOVERY_STAGE");
   return once(async()=>{await refs();return requestJson("https://api.github.com",recoveryToken,path,safe)});
  },
  d1:(path,o)=>{
   demand(locked&&!published&&submitted<approved.length,"SOCIAL_TRANSPORT_D1_STAGE");
   assertExactBatch({database,path,method:o.method,body:o.body,approved:approved[submitted]});
   return once(async()=>{await refs();const body=structuredClone(approved[submitted++].body);return requestJson("https://api.cloudflare.com/client/v4",d1Token,"/accounts/"+account+path,{method:"POST",body,label:"SOCIAL_APPROVED_MIGRATION"})});
  }
 });
}
