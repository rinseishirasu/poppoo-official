// DR14-B: isolated fifth-attempt contract. No production wiring in this module.
export const fifthAttemptRef="refs/tags/poppoo-db-release-attempt/0104-hf22-r5";
export const fourthConsumedRef="refs/tags/poppoo-db-release-attempt/0104-hf22-r4";
export const fifthApplyCertified=false;
const sha=/^[a-f0-9]{40}$/;
const demand=(ok,code)=>{if(!ok)throw Error(code);};
export function assertFifthProfile(e,{candidate,mode,paused}){
 demand(mode==="apply"&&paused==="true"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY==="true"&&e.DB_RELEASE_ENABLED==="true","DB_FIFTH_PROFILE");
 for(const k of ["DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])demand(e[k]===undefined||e[k]==="false","DB_FIFTH_PROFILE_CONFLICT");
 demand(e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_RUN_ATTEMPT==="1"&&e.GITHUB_REF==="refs/heads/main","DB_FIFTH_DISPATCH");
 demand(sha.test(candidate||"")&&sha.test(e.GITHUB_SHA||"")&&candidate!==e.GITHUB_SHA,"DB_FIFTH_SCOPE");
 return true;
}
export function assertFifthApplyFrozen(){
 demand(fifthApplyCertified===true,"DB_FIFTH_APPLY_FROZEN");
}
export async function assertFifthLockUnused(gh){
 try{await gh("/git/ref/"+fifthAttemptRef.slice(5),{method:"GET",label:"DB_FIFTH_UNUSED_LOCK"});}
 catch(e){if(e?.message==="DB_FIFTH_UNUSED_LOCK_HTTP_404")return true;throw e;}
 throw Error("DB_FIFTH_LOCK_ALREADY_CONSUMED");
}
// Pure lock descriptor; no mutation capability. Caller must pass later audit gates
// and atomically create the ref before performing any production mutation.
export function fifthLockDescriptor(candidate){
 demand(sha.test(candidate||""),"DB_FIFTH_SCOPE");
 return {ref:fifthAttemptRef,sha:candidate};
}
