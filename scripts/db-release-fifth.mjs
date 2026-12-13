// DR14-B: isolated fifth-attempt contract. No production wiring in this module.
export const fifthAttemptRef="refs/tags/poppoo-db-release-attempt/0104-hf22-r5";
export const fourthConsumedRef="refs/tags/poppoo-db-release-attempt/0104-hf22-r4";
// DR17-E: fifth-only certification. Live runner still requires exact Git scope, PLAN 26, fresh audit and r5 lock.
export const fifthApplyCertified=true;
const sha=/^[a-f0-9]{40}$/;
const demand=(ok,code)=>{if(!ok)throw Error(code);};
export function assertFifthProfile(e,{candidate,mode,paused}){
 demand(mode==="apply"&&paused==="true"&&e.DB_RELEASE_MAIL_GENERAL_0104==="true"&&e.DB_RELEASE_MAIL_GENERAL_REAPPLY==="true"&&e.DB_RELEASE_MAIL_GENERAL_FIFTH_APPLY==="true"&&e.DB_RELEASE_ENABLED==="true","DB_FIFTH_PROFILE");
 for(const k of ["DB_RELEASE_MAIL_GENERAL_FIFTH_PROBE","DB_RELEASE_MAIL_GENERAL_FOURTH_APPLY","DB_RELEASE_MAIL_GENERAL_DETACHED_PROBE","DB_RELEASE_MAIL_GENERAL_RECOVERY_PROBE","DB_RELEASE_DOMAIN_MAIL_PLAN","DB_RELEASE_DOMAIN_MAIL_APPLY"])demand(e[k]===undefined||e[k]==="false","DB_FIFTH_PROFILE_CONFLICT");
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

// DR14-C: pin the exact offline DR12 evidence, not a mutable branch or latest run.
export const dr12Evidence=Object.freeze({
 head:"58334fc1fd962ead9f647e5df91b3ec8a4861eab",
 branch:"development/db-release-0104-certification",
 runs:Object.freeze([
 Object.freeze({id:49040133615,number:43,name:"Mail general 0104 trusted controller rehearsal (offline)",jobs:Object.freeze(["rehearsal"])}),
 Object.freeze({id:49040133597,number:761,name:"Integrated update isolated validation",jobs:Object.freeze(["test","mobile-media","cache-build","public-browser"])})
 ])
});
export async function verifyDr12Evidence(gh){
 for(const pin of dr12Evidence.runs){
  const run=await gh("/actions/runs/"+pin.id,{method:"GET",label:"DB_FIFTH_DR12_RUN"});
  demand(run?.id===pin.id&&run.run_number===pin.number&&run.name===pin.name&&run.head_sha===dr12Evidence.head&&run.head_branch===dr12Evidence.branch&&run.event==="push"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success","DB_FIFTH_DR12_RUN");
  const result=await gh("/actions/runs/"+pin.id+"/jobs",{method:"GET",label:"DB_FIFTH_DR12_JOBS"});
  const jobs=result?.jobs;
  demand(Array.isArray(jobs)&&result.total_count===jobs.length,"DB_FIFTH_DR12_JOBS");
  for(const name of pin.jobs){
   const matches=jobs.filter(j=>j.name===name);
   demand(matches.length===1&&matches[0].status==="completed"&&matches[0].conclusion==="success","DB_FIFTH_DR12_JOB");
  }
  demand(jobs.every(j=>j.status==="completed"&&(j.conclusion==="success"||(!pin.jobs.includes(j.name)&&j.conclusion==="skipped"))),"DB_FIFTH_DR12_JOB");
 }
 return true;
}

// DR14-E: read-only checks, not an apply authorization or lock acquisition.
// Explicit endpoint allowlist; no GitHub mutation or arbitrary control SQL.
export async function inspectFifthReadOnly({gh,controlContext}){
 const {inspectFifthRetainedEight}=await import("./db-release-control.mjs");
 demand(typeof gh==="function"&&typeof controlContext?.cf==="function","DB_FIFTH_PREFLIGHT_CONTEXT");
 const allowed=new Set([fourthConsumedRef,fifthAttemptRef].map(ref=>"/git/ref/"+ref.slice(5)));
 allowed.add("/actions/runs/"+failedFourthAttempt.runId);
 for(const pin of dr12Evidence.runs){allowed.add("/actions/runs/"+pin.id);allowed.add("/actions/runs/"+pin.id+"/jobs");}
 const read=async(p,o)=>{
  demand(allowed.has(p)&&o?.method==="GET"&&o.body===undefined,"DB_FIFTH_PREFLIGHT_GITHUB_READ_ONLY");
  return gh(p,o);
 };
 await verifyDr12Evidence(read);
 const old=await read("/git/ref/"+fourthConsumedRef.slice(5),{method:"GET",label:"DB_FIFTH_PRIOR_LOCK"});
 assertFailedFourthAttempt(old,await read("/actions/runs/"+failedFourthAttempt.runId,{method:"GET",label:"DB_FIFTH_PRIOR_RUN"}));
 await assertFifthLockUnused(read);
 const retained=await inspectFifthRetainedEight(controlContext);
 await assertFifthLockUnused(read);
 return Object.freeze({status:"read-only-verified",dr12Verified:true,priorLockPresent:true,fifthLockUnused:true,retained,applyAuthorized:false,liveWrites:0});
}

// DR14-G4: offline contract for an atomic create-only r5 lock. No retry,
// delete, update, or fallback. The live wrapper remains hard-frozen.
export function createFifthLockAcquirer({candidate,gh}){
 const descriptor=Object.freeze(fifthLockDescriptor(candidate));
 demand(typeof gh==="function","DB_FIFTH_LOCK_CONTEXT");
 let attempted=false;
 return async()=>{
  demand(!attempted,"DB_FIFTH_LOCK_ATTEMPTED");
  attempted=true;
  await assertFifthLockUnused(gh);
  const r=await gh("/git/refs",{method:"POST",body:{...descriptor},label:"DB_FIFTH_LOCK_CREATE"});
  demand(r?.ref===descriptor.ref&&r.object?.type==="commit"&&r.object.sha===descriptor.sha,"DB_FIFTH_LOCK_UNCONFIRMED");
  const actual=await gh("/git/ref/"+descriptor.ref.slice(5),{method:"GET",label:"DB_FIFTH_LOCK_CONFIRM"});
  demand(actual?.ref===descriptor.ref&&actual.object?.type==="commit"&&actual.object.sha===descriptor.sha,"DB_FIFTH_LOCK_UNCONFIRMED");
  return Object.freeze({...descriptor});
 };
}
export function createLiveFifthLockAcquirer(){
 throw Error("DB_FIFTH_DIRECT_LOCK_FORBIDDEN");
}

 // DR14-G4: fixed identity from production run 25 and its approved commit.
export const failedFourthAttempt=Object.freeze({
 runId:"48992782094",runNumber:25,workflowId:448232137,
 base:"a810a5a85a8eb060badc85b3642a998f6e208e28",
 candidate:"31408e077b72f3b04503891f4dbd49f25efc82d2",ref:fourthConsumedRef
});
export function assertFailedFourthAttempt(lock,run){
 const p=failedFourthAttempt;
 demand(lock?.ref===p.ref&&lock.object?.type==="commit"&&lock.object.sha===p.candidate,"DB_FIFTH_PRIOR_LOCK_UNCONFIRMED");
 demand(run?.id===Number(p.runId)&&run.run_number===p.runNumber&&run.workflow_id===p.workflowId&&run.head_sha===p.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure","DB_FIFTH_PRIOR_RUN_UNCONFIRMED");
 return true;
}

// Read only the exact fourth encrypted settings record; never expose plaintext
// in logs or accept a caller-supplied decrypted record.
export async function verifyFourthRecoveryRecord(context){return verifyExactRecoveryRecord(context,failedFourthAttempt);}
async function verifyExactRecoveryRecord({recovery,repositoryId,key,database,version,bindingHash,cronHash,normal},p){
 const {decryptSettings}=await import("./db-release-recovery.mjs");
 const root="/repos/rinseishirasu/poppoo-release-recovery";
 demand(typeof recovery==="function"&&Number.isSafeInteger(repositoryId)&&repositoryId>0&&/^[a-f0-9]{64}$/i.test(key||""),"DB_FIFTH_RECOVERY_CONTEXT");
 const check=async()=>{
  const r=await recovery(root,{method:"GET",label:"DB_FIFTH_RECOVERY_REPO"});
  demand(r?.id===repositoryId&&r.full_name==="rinseishirasu/poppoo-release-recovery"&&r.private===true&&r.visibility==="private"&&r.default_branch==="main"&&r.archived===false&&r.disabled===false,"DB_FIFTH_RECOVERY_REPO");
 };
 await check();
 const path="settings/"+p.candidate+"/"+p.runId+".json";
 const file=await recovery(root+"/contents/"+path+"?ref=main",{method:"GET",label:"DB_FIFTH_RECOVERY_READ"});
 demand(file?.type==="file"&&file.path===path&&sha.test(file.sha||"")&&file.encoding==="base64"&&typeof file.content==="string"&&file.content.length>0&&file.content.length<16000,"DB_FIFTH_RECOVERY_FILE");
 let envelope;try{envelope=JSON.parse(Buffer.from(file.content,"base64").toString("utf8"));}catch{throw Error("DB_FIFTH_RECOVERY_ENVELOPE");}
 demand(envelope?.runId===p.runId&&envelope.candidate===p.candidate,"DB_FIFTH_RECOVERY_IDENTITY");
 const record=decryptSettings(envelope,key);
 demand(record.runId===p.runId&&record.base===p.base&&record.candidate===p.candidate&&record.database===database&&record.workerVersion===version&&record.bindingDigest===bindingHash&&record.cronDigest===cronHash,"DB_FIFTH_RECOVERY_DRIFT");
 demand(normal&&Object.keys(normal).length===Object.keys(record.controls).length&&Object.keys(record.controls).every(k=>Object.hasOwn(normal,k)&&normal[k]===record.controls[k]),"DB_FIFTH_RECOVERY_CONTROLS");
 await check();
 return true;
}

// G4: authenticate the four consumed attempts against one baseline. The old
// reader is used in historical-only mode and cannot authorize an r4 write.
export async function verifyFifthHistoricalAuthorization({plan,runId,key,repositoryId,gh,recovery,database,version,bindingHash,cronHash,normal}){
 const {mailGeneralFailedAttempt,secondMailFailedAttempt,thirdMailFailedAttempt,readThirdMailAuthorization,assertFourthHistoricalAuthorization}=await import("./db-release-adapter.mjs");
 const p=failedFourthAttempt;
 const prior=[mailGeneralFailedAttempt,secondMailFailedAttempt,thirdMailFailedAttempt,p];
 demand(plan?.baselineVersion===103&&plan.targetVersion===104&&sha.test(plan.base||"")&&sha.test(plan.candidate||"")&&plan.base!==plan.candidate&&prior.every(x=>x.base!==plan.base&&x.candidate!==plan.candidate&&x.runId!==runId)&&/^[1-9][0-9]{0,19}$/.test(runId||""),"DB_FIFTH_HISTORY_SCOPE");
 demand(typeof gh==="function"&&typeof recovery==="function","DB_FIFTH_HISTORY_CONTEXT");
 const allowed=new Set(prior.flatMap(x=>["/git/ref/"+x.ref.slice(5),"/actions/runs/"+x.runId]));
 const root="/repos/rinseishirasu/poppoo-release-recovery";
 const records=new Set([root,...prior.map(x=>root+"/contents/settings/"+x.candidate+"/"+x.runId+".json?ref=main")]);
 const read=(path,o)=>{demand(allowed.has(path)&&o?.method==="GET"&&o.body===undefined,"DB_FIFTH_HISTORY_READ_ONLY");return gh(path,o);};
 const readRecovery=(path,o)=>{demand(records.has(path)&&o?.method==="GET"&&o.body===undefined,"DB_FIFTH_RECOVERY_READ_ONLY");return recovery(path,o);};
 const context={plan,runId,key,repositoryId,gh:read,recovery:readRecovery,database,version,bindingHash,cronHash,normal};
 const proof=await readThirdMailAuthorization({...context,historicalOnly:true,fourth:true});
 assertFourthHistoricalAuthorization({...context,proof});
 assertFailedFourthAttempt(await read("/git/ref/"+p.ref.slice(5),{method:"GET",label:"DB_FIFTH_PRIOR_LOCK"}),await read("/actions/runs/"+p.runId,{method:"GET",label:"DB_FIFTH_PRIOR_RUN"}));
 await verifyFourthRecoveryRecord(context);
 return Object.freeze({historicalSettingsAuthenticated:4,applyAuthorized:false,liveWrites:0});
}

export async function verifyFifthCurrentAuthorization(context){
 const {plan,runId,gh}=context;
 await verifyFifthHistoricalAuthorization(context);
 const lock=await gh("/git/ref/"+fifthAttemptRef.slice(5),{method:"GET",label:"DB_FIFTH_CURRENT_LOCK"});
 demand(lock?.ref===fifthAttemptRef&&lock.object?.type==="commit"&&lock.object.sha===plan.candidate,"DB_FIFTH_CURRENT_LOCK");
 await verifyExactRecoveryRecord(context,{base:plan.base,candidate:plan.candidate,runId});
 return true;
}

// DR17-A: exact successful read-only PLAN 26; never a write authorization by itself.
export const fifthPlanCertificate=Object.freeze({
 base:"b24ca7d57f6123a4b373745e82f5e40a47f2b495",
 candidate:"0c92e5efbc16ff0420042ce5c4148483a5c87cf3",
 runId:49050870273,runNumber:26,jobId:150879382096,workflowId:448232137,
 baseline:103,retained:8,historicalSettingsAuthenticated:4,liveWrites:0,applyAuthorized:false
});
export async function verifyFifthPlanEvidence(gh){
 const c=fifthPlanCertificate,root="/actions/runs/"+c.runId;
 const run=await gh(root,{method:"GET",label:"DB_FIFTH_PLAN_RUN"});
 demand(run?.id===c.runId&&run.run_number===c.runNumber&&run.workflow_id===c.workflowId&&run.head_sha===c.base&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success","DB_FIFTH_PLAN_RUN");
 const result=await gh(root+"/jobs",{method:"GET",label:"DB_FIFTH_PLAN_JOB"});
 const jobs=result?.jobs;
 demand(Array.isArray(jobs)&&jobs.length===1&&result.total_count===1,"DB_FIFTH_PLAN_JOB");
 const j=jobs[0],step=(name,conclusion)=>Array.isArray(j.steps)&&j.steps.filter(s=>s.name===name).length===1&&j.steps.some(s=>s.name===name&&s.status==="completed"&&s.conclusion===conclusion);
 demand(j.id===c.jobId&&j.name==="release"&&j.status==="completed"&&j.conclusion==="success"&&step("Trusted release tests without credentials","success")&&step("Read-only plan","success")&&step("Apply frozen candidate (explicitly enabled only)","skipped"),"DB_FIFTH_PLAN_JOB");
 return true;
}
