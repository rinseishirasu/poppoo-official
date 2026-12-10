// Phase 3-C: encrypted recovery checkpoint, create-only private GitHub storage.
// No CLI, live token loading, or automatic restore.
import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {validateBookmark} from "./db-release-inspect.mjs";
const demand=(v,c)=>{if(!v)throw Error(c)};
const SHA=/^[0-9a-f]{40}$/,UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const REPO="rinseishirasu/poppoo-release-recovery",ROOT="/repos/"+REPO;
const hash=b=>createHash("sha256").update(b).digest("hex");
const keyBytes=key=>{demand(typeof key==="string"&&/^[a-f0-9]{64}$/i.test(key),"RECOVERY_KEY_INVALID");return Buffer.from(key,"hex");};
const validRun=r=>typeof r==="string"&&/^[1-9][0-9]{0,19}$/.test(r);
export function checkpointRecord(point,runId){
 demand(point&&UUID.test(point.database||"")&&SHA.test(point.base||"")&&SHA.test(point.candidate||"")&&point.base!==point.candidate&&validRun(runId),"RECOVERY_RECORD_INVALID");
 validateBookmark(point);
 demand(typeof point.checkedAt==="string"&&Number.isFinite(Date.parse(point.checkedAt))&&new Date(point.checkedAt).toISOString()===point.checkedAt,"RECOVERY_TIME_INVALID");
 return {version:1,runId,database:point.database,base:point.base,candidate:point.candidate,bookmark:point.bookmark,checkedAt:point.checkedAt};
}
const aad=(runId,candidate)=>Buffer.from("poppoo-d1-recovery:v1:"+runId+":"+candidate);
export function encryptCheckpoint(point,runId,key){
 const record=checkpointRecord(point,runId),nonce=randomBytes(12);
 const cipher=createCipheriv("aes-256-gcm",keyBytes(key),nonce);cipher.setAAD(aad(runId,record.candidate));
 const ciphertext=Buffer.concat([cipher.update(JSON.stringify(record),"utf8"),cipher.final()]);
 return {version:1,algorithm:"AES-256-GCM",runId,candidate:record.candidate,nonce:nonce.toString("hex"),tag:cipher.getAuthTag().toString("hex"),ciphertext:ciphertext.toString("base64")};
}
export function decryptCheckpoint(envelope,key){
 demand(envelope?.version===1&&envelope.algorithm==="AES-256-GCM"&&validRun(envelope.runId)&&SHA.test(envelope.candidate||"")&&/^[a-f0-9]{24}$/.test(envelope.nonce||"")&&/^[a-f0-9]{32}$/.test(envelope.tag||"")&&typeof envelope.ciphertext==="string"&&envelope.ciphertext.length>0&&envelope.ciphertext.length<8192,"RECOVERY_ENVELOPE_INVALID");
 try{
  const decipher=createDecipheriv("aes-256-gcm",keyBytes(key),Buffer.from(envelope.nonce,"hex"));
  decipher.setAAD(aad(envelope.runId,envelope.candidate));decipher.setAuthTag(Buffer.from(envelope.tag,"hex"));
  const clear=JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext,"base64")),decipher.final()]).toString("utf8"));
  const record=checkpointRecord(clear,envelope.runId);
  demand(clear.version===1&&clear.runId===envelope.runId&&record.candidate===envelope.candidate,"RECOVERY_RECORD_MISMATCH");
  return record;
 }catch{throw Error("RECOVERY_AUTHENTICATION_FAILED");}
}
const controlNames=["PORTAL_MAINTENANCE","PORTAL_PUBLICATION_ENABLED","PORTAL_DISCORD_ENABLED","PORTAL_TEST_MODE","PORTAL_RECOVERY_ENABLED","PORTAL_PRODUCTION_ENABLED"];
const DIGEST=/^[a-f0-9]{64}$/;
export function settingsRecord(point,runId){
 demand(point&&UUID.test(point.database||"")&&UUID.test(point.workerVersion||"")&&SHA.test(point.base||"")&&SHA.test(point.candidate||"")&&point.base!==point.candidate&&validRun(runId)&&DIGEST.test(point.bindingDigest||"")&&DIGEST.test(point.cronDigest||""),"RECOVERY_SETTINGS_CONTEXT");
 demand(typeof point.checkedAt==="string"&&Number.isFinite(Date.parse(point.checkedAt))&&new Date(point.checkedAt).toISOString()===point.checkedAt,"RECOVERY_TIME_INVALID");
 const c=point.controls;
 demand(c&&Object.keys(c).length===6&&controlNames.every(k=>Object.hasOwn(c,k)&&["true","false"].includes(c[k]))&&c.PORTAL_MAINTENANCE==="false"&&c.PORTAL_PRODUCTION_ENABLED==="true"&&c.PORTAL_PUBLICATION_ENABLED==="true"&&c.PORTAL_TEST_MODE==="false"&&c.PORTAL_RECOVERY_ENABLED==="false","RECOVERY_SETTINGS_CONTROLS");
 return {version:2,runId,database:point.database,base:point.base,candidate:point.candidate,workerVersion:point.workerVersion,bindingDigest:point.bindingDigest,cronDigest:point.cronDigest,controls:Object.fromEntries(controlNames.map(k=>[k,c[k]])),checkedAt:point.checkedAt};
}
const settingsAAD=(runId,candidate)=>Buffer.from("poppoo-d1-settings:v2:"+runId+":"+candidate);
export function encryptSettings(point,runId,key){
 const record=settingsRecord(point,runId),nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",keyBytes(key),nonce);
 cipher.setAAD(settingsAAD(runId,record.candidate));const ciphertext=Buffer.concat([cipher.update(JSON.stringify(record),"utf8"),cipher.final()]);
 return {version:2,algorithm:"AES-256-GCM",runId,candidate:record.candidate,nonce:nonce.toString("hex"),tag:cipher.getAuthTag().toString("hex"),ciphertext:ciphertext.toString("base64")};
}
export function decryptSettings(e,key){
 demand(e?.version===2&&e.algorithm==="AES-256-GCM"&&validRun(e.runId)&&SHA.test(e.candidate||"")&&/^[a-f0-9]{24}$/.test(e.nonce||"")&&/^[a-f0-9]{32}$/.test(e.tag||"")&&typeof e.ciphertext==="string"&&e.ciphertext.length>0&&e.ciphertext.length<8192,"RECOVERY_SETTINGS_ENVELOPE");
 try{
  const d=createDecipheriv("aes-256-gcm",keyBytes(key),Buffer.from(e.nonce,"hex"));d.setAAD(settingsAAD(e.runId,e.candidate));d.setAuthTag(Buffer.from(e.tag,"hex"));
  const clear=JSON.parse(Buffer.concat([d.update(Buffer.from(e.ciphertext,"base64")),d.final()]).toString("utf8")),record=settingsRecord(clear,e.runId);
  demand(clear.version===2&&clear.runId===e.runId&&record.candidate===e.candidate,"RECOVERY_SETTINGS_MISMATCH");return record;
 }catch{throw Error("RECOVERY_SETTINGS_AUTHENTICATION_FAILED");}
}
function assertRepo(r,id){
 demand(Number.isSafeInteger(id)&&id>0&&r?.id===id&&r.full_name===REPO&&r.private===true&&r.visibility==="private"&&r.default_branch==="main"&&r.archived===false&&r.disabled===false,"RECOVERY_PRIVATE_REPO_REQUIRED");
}
// Read-only recovery credential/target check before any production mutation.
export async function verifyRecoveryAccess({key,repositoryId,gh}){
 keyBytes(key);
 demand(Number.isSafeInteger(repositoryId)&&repositoryId>0&&typeof gh==="function","RECOVERY_PREFLIGHT_CONTEXT");
 const r=await gh(ROOT,{method:"GET",label:"RECOVERY_PREFLIGHT"});assertRepo(r,repositoryId);
 demand(r.permissions?.push===true,"RECOVERY_WRITE_PERMISSION_UNCONFIRMED");
 return {privateRepository:true,writePermissionReported:true,keyFormatValid:true};
}
async function persistRecord({point,runId,key,repositoryId,gh,settings=false}){
 const record=settings?settingsRecord(point,runId):checkpointRecord(point,runId);
 demand(Math.abs(Date.now()-Date.parse(record.checkedAt))<=60000,"RECOVERY_POINT_STALE");
 const envelope=settings?encryptSettings(point,runId,key):encryptCheckpoint(point,runId,key),bytes=Buffer.from(JSON.stringify(envelope)+"\n");
 // Verify that the key can decrypt before trusting storage.
 demand(JSON.stringify(settings?decryptSettings(envelope,key):decryptCheckpoint(envelope,key))===JSON.stringify(record),"RECOVERY_LOCAL_READBACK_FAILED");
 await gh(ROOT,{method:"GET",label:"RECOVERY_REPO"}).then(r=>assertRepo(r,repositoryId));
 const path=(settings?"settings":"checkpoints")+"/"+record.candidate+"/"+runId+".json",url=ROOT+"/contents/"+path;
 // Omit sha: GitHub rejects overwriting an existing file. No retries.
 const put=await gh(url,{method:"PUT",body:{message:settings?"Store encrypted D1 pre-maintenance settings":"Store encrypted D1 recovery checkpoint",content:bytes.toString("base64"),branch:"main"},label:"RECOVERY_CREATE_ONLY"});
 demand(put?.content?.path===path&&SHA.test(put.content.sha||"")&&SHA.test(put.commit?.sha||""),"RECOVERY_CREATE_UNCONFIRMED");
 const check=await gh(url+"?ref="+put.commit.sha,{method:"GET",label:"RECOVERY_READBACK"});
 demand(check?.type==="file"&&check.path===path&&check.sha===put.content.sha&&check.encoding==="base64"&&typeof check.content==="string","RECOVERY_READBACK_INVALID");
 const actual=Buffer.from(check.content,"base64");
 demand(actual.length===bytes.length&&timingSafeEqual(actual,bytes),"RECOVERY_READBACK_MISMATCH");
 await gh(ROOT,{method:"GET",label:"RECOVERY_REPO_RECHECK"}).then(r=>assertRepo(r,repositoryId));
 // Prove the checkpoint remains accessible from the live main branch as well.
 const current=await gh(url+"?ref=main",{method:"GET",label:"RECOVERY_CURRENT_READBACK"});
 demand(current?.type==="file"&&current.path===path&&current.sha===put.content.sha&&current.encoding==="base64"&&typeof current.content==="string"&&Buffer.from(current.content,"base64").equals(bytes),"RECOVERY_CURRENT_MISMATCH");
 return {durable:true,verified:true,digest:hash(bytes)};
}

export const persistCheckpoint=args=>persistRecord({...args,settings:false});
export const persistSettings=args=>persistRecord({...args,settings:true});
