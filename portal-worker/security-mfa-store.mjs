// Enrollment and single-use authentication state for the reviewed MFA schema.
// Login and linked mode switching use the common admission decision. Enrollment
// remains disabled pending integration of the recovery and management paths.
import {generateTotpSecret,sealTotpSecret,openTotpSecret,matchTotpStep,generateRecoveryCode,recoveryCodeDigest,mfaCryptoReady} from "./security-mfa-crypto.mjs";
const names=Object.freeze({
 security_mfa_factors:"table",security_mfa_enrollments:"table",security_mfa_recovery_codes:"table",security_mfa_session_proofs:"table",
 security_mfa_factor_enrollment_guard:"trigger",security_mfa_factor_insert_revoke:"trigger",security_mfa_session_admission:"trigger",security_mfa_session_mark:"trigger",
 security_mfa_session_remove:"trigger",security_mfa_factor_remove_revoke:"trigger",security_mfa_link_insert_guard:"trigger",security_mfa_link_reactivate_guard:"trigger",
 security_mfa_factor_update_guard:"trigger",security_mfa_recovery_update_guard:"trigger",security_mfa_proof_update_guard:"trigger",security_mfa_session_update_guard:"trigger"
});
const replacementNames=Object.freeze({security_mfa_replacement_authorizations:"table",security_mfa_replacement_authorize_guard:"trigger",security_mfa_factor_replacement_guard:"trigger",security_mfa_replacement_authorization_immutable:"trigger"});
const matchesSchema=(r,expected)=>r.length===Object.keys(expected).length&&r.every(x=>Object.hasOwn(expected,x.name)&&expected[x.name]===x.type);
const extendedNames=Object.freeze({...names,...replacementNames});
export async function mfaReplacementSchemaReady(db){
 const r=await db.prepare("SELECT name,type FROM sqlite_master WHERE name GLOB 'security_mfa_*'").all();
 return r?.success===true&&Array.isArray(r.results)&&matchesSchema(r.results,extendedNames);
}
const clock=()=>Math.floor(Date.now()/1000);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hex64=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const idValid=v=>typeof v==="string"&&v.length>0&&v.length<=128&&!/[\x00-\x1f\x7f]/.test(v);
const roleValid=v=>v==="member"||v==="admin";
const hashValid=v=>typeof v==="string"&&v.length>0&&v.length<=512&&v!=="linked-secondary-disabled-v1";
const validTime=v=>Number.isSafeInteger(v)&&v>0;
const principalValid=s=>s&&idValid(s.id)&&roleValid(s.role)&&hex64(s.mailContextHash);
const accountValid=a=>a&&idValid(a.id)&&roleValid(a.role)&&typeof a.email==="string"&&a.email.length>0&&a.email.length<=254&&hashValid(a.password_hash);
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0].affected===1;
const verifiedAccount="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.role=? AND a.email=? AND a.status='active' AND a.password_hash=?)";
const accountArgs=a=>[a.id,a.role,a.email,a.password_hash];
const livePrimary="EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE a.id=? AND a.role=? AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND s.token_hash=? AND s.expires_at>? AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))";
const principalArgs=(s,t)=>[s.id,s.role,s.mailContextHash,t];
export async function mfaSchemaState(db){
 const r=await db.prepare("SELECT name,type FROM sqlite_master WHERE name GLOB 'security_mfa_*'").all();
 if(r?.success!==true||!Array.isArray(r.results))return "invalid";
 if(!r.results.length)return "absent";
 return matchesSchema(r.results,names)||matchesSchema(r.results,extendedNames)?"ready":"invalid";
}
export async function beginMfaEnrollment(env,session,verifiedPasswordHash,t=clock()){
 if(!principalValid(session)||!hashValid(verifiedPasswordHash)||!validTime(t)||!mfaCryptoReady(env))return null;
 const secret=generateTotpSecret(),sealed=await sealTotpSecret(env,session.id,secret),enrollmentId=random(),expiresAt=t+600;
 const r=await env.DB.prepare("INSERT INTO security_mfa_enrollments(account_id,session_hash,enrollment_id,sealed_secret,expires_at,attempts) SELECT a.id,s.token_hash,?,?,?,0 FROM accounts a JOIN sessions s ON s.account_id=a.id WHERE a.id=? AND a.role=? AND a.status='active' AND a.password_hash=? AND s.token_hash=? AND s.expires_at>? AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')) AND NOT EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id=a.id) ON CONFLICT(account_id) DO UPDATE SET session_hash=excluded.session_hash,enrollment_id=excluded.enrollment_id,sealed_secret=excluded.sealed_secret,expires_at=excluded.expires_at,attempts=0 RETURNING 1 AS affected").bind(enrollmentId,sealed,expiresAt,session.id,session.role,verifiedPasswordHash,session.mailContextHash,t).all();
 return one(r)?{enrollmentId,secret,expiresAt}:null;
}
export async function confirmMfaEnrollment(env,session,enrollmentId,submitted,t=clock()){
 if(!principalValid(session)||!hex64(enrollmentId)||typeof submitted!=="string"||!/^\d{6}$/.test(submitted)||!validTime(t)||!mfaCryptoReady(env))return null;
 const db=env.DB;
 // Spend one of five attempts before decrypting or checking any code.
 const attempt=await db.prepare("UPDATE security_mfa_enrollments SET attempts=attempts+1 WHERE account_id=? AND enrollment_id=? AND session_hash=? AND expires_at>? AND attempts<5 AND "+livePrimary+" AND NOT EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id=security_mfa_enrollments.account_id) RETURNING sealed_secret,attempts").bind(session.id,enrollmentId,session.mailContextHash,t,...principalArgs(session,t)).all();
 if(attempt?.success!==true||attempt.results?.length!==1)return null;
 const {sealed_secret,attempts}=attempt.results[0];
 const secret=await openTotpSecret(env,session.id,sealed_secret),step=await matchTotpStep(secret,submitted,t);
 if(step===null)return null;
 const factorId=random(),codes=Array.from({length:8},generateRecoveryCode);
 if(new Set(codes).size!==codes.length)throw Error("MFA recovery generation unavailable");
 const digests=await Promise.all(codes.map(code=>recoveryCodeDigest(env,session.id,code)));
 // Compare the exact pending session, enrollment, ciphertext and attempt.
 // Factor insertion revokes all old sessions (including an active linked mode).
 // Code rows and the factor are committed together, or all are rolled back.
 const insert=db.prepare("INSERT INTO security_mfa_factors(account_id,factor_id,enrollment_id,sealed_secret,last_step,consume_nonce,created_at) SELECT e.account_id,?,e.enrollment_id,e.sealed_secret,?,NULL,? FROM security_mfa_enrollments e WHERE e.account_id=? AND e.enrollment_id=? AND e.session_hash=? AND e.sealed_secret=? AND e.attempts=? AND e.expires_at>? AND "+livePrimary+" AND NOT EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id=e.account_id) RETURNING 1 AS affected").bind(factorId,step,t,session.id,enrollmentId,session.mailContextHash,sealed_secret,attempts,t,...principalArgs(session,t));
 const recovery=digests.map(d=>db.prepare("INSERT INTO security_mfa_recovery_codes(account_id,factor_id,code_digest,created_at) SELECT f.account_id,f.factor_id,?,? FROM security_mfa_factors f WHERE f.account_id=? AND f.factor_id=? RETURNING 1 AS affected").bind(d,t,session.id,factorId));
 const results=await db.batch([insert,...recovery]);
 if(results.length!==1+digests.length||!results.every(one))return null;
 return {recoveryCodes:codes};
}
async function spendMfaAttempt(db,accountId,t,purpose="login"){
 const bucket=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode((purpose==="recovery-rotation"?"poppoo-mfa-recovery-rotation:":purpose==="factor-replacement"?"poppoo-mfa-factor-replacement:":purpose==="critical-operation"?"poppoo-mfa-critical-operation:":"poppoo-mfa-login:")+accountId)));
 const r=await db.prepare("INSERT INTO login_limits(bucket_hash,attempts,window_until) VALUES (?,1,?) ON CONFLICT(bucket_hash) DO UPDATE SET attempts=CASE WHEN window_until<=? THEN 1 ELSE MIN(attempts+1,1000000) END,window_until=CASE WHEN window_until<=? THEN excluded.window_until ELSE window_until END RETURNING attempts,window_until").bind(bucket,t+900,t,t).first();
 return !!r&&Number.isSafeInteger(r.attempts)&&r.attempts>=1&&r.attempts<=5&&Number.isSafeInteger(r.window_until)&&r.window_until>t&&r.window_until<=t+900;
}
export async function claimMfaAdmission(env,account,tokenHash,submitted,t=clock(),purpose="login"){
 // The upstream route must have verified the current password before calling.
 if(!accountValid(account)||!hex64(tokenHash)||!validTime(t)||!["login","recovery-rotation","factor-replacement","critical-operation"].includes(purpose))return {status:"denied"};
 const db=env.DB,row=await db.prepare("SELECT a.id,f.factor_id,f.sealed_secret,f.last_step FROM accounts a LEFT JOIN security_mfa_factors f ON f.account_id=a.id WHERE a.id=? AND a.role=? AND a.email=? AND a.status='active' AND a.password_hash=?").bind(...accountArgs(account)).first();
 if(!row)return {status:"denied"};
 if(!row.factor_id)return {status:"not-required"};
 if(!mfaCryptoReady(env)||!await spendMfaAttempt(db,account.id,t,purpose))return {status:"denied"};
 const op=random();
 let update,grant;
 if(typeof submitted==="string"&&/^\d{6}$/.test(submitted)){
  const secret=await openTotpSecret(env,account.id,row.sealed_secret),step=await matchTotpStep(secret,submitted,t,row.last_step);
  if(step===null)return {status:"denied"};
  update=db.prepare("UPDATE security_mfa_factors SET last_step=?,consume_nonce=? WHERE account_id=? AND factor_id=? AND last_step<? AND "+verifiedAccount+" RETURNING 1 AS affected").bind(step,op,account.id,row.factor_id,step,...accountArgs(account));
  grant=db.prepare("INSERT INTO security_mfa_session_proofs(token_hash,account_id,factor_account_id,factor_id,method,verified_at,issued_at,admit_until,used) SELECT ?,f.account_id,f.account_id,f.factor_id,'totp',?,?,?,0 FROM security_mfa_factors f WHERE f.account_id=? AND f.factor_id=? AND f.last_step=? AND f.consume_nonce=? AND "+verifiedAccount+" RETURNING 1 AS affected").bind(tokenHash,t,t,t+60,account.id,row.factor_id,step,op,...accountArgs(account));
 }else{
  const digest=await recoveryCodeDigest(env,account.id,submitted);
  if(!digest)return {status:"denied"};
  update=db.prepare("UPDATE security_mfa_recovery_codes SET consumed_at=?,consume_nonce=? WHERE account_id=? AND factor_id=? AND code_digest=? AND consumed_at IS NULL AND "+verifiedAccount+" RETURNING 1 AS affected").bind(t,op,account.id,row.factor_id,digest,...accountArgs(account));
  grant=db.prepare("INSERT INTO security_mfa_session_proofs(token_hash,account_id,factor_account_id,factor_id,method,verified_at,issued_at,admit_until,used) SELECT ?,r.account_id,r.account_id,r.factor_id,'recovery',?,?,?,0 FROM security_mfa_recovery_codes r JOIN security_mfa_factors f ON f.account_id=r.account_id AND f.factor_id=r.factor_id WHERE r.account_id=? AND r.factor_id=? AND r.code_digest=? AND r.consumed_at=? AND r.consume_nonce=? AND "+verifiedAccount+" RETURNING 1 AS affected").bind(tokenHash,t,t,t+60,account.id,row.factor_id,digest,t,op,...accountArgs(account));
 }
 // A unique operation nonce connects the conditional one-time consumption to
 // the specific admission grant; no grant is produced by a stale or lost CAS.
 const results=await db.batch([update,grant]);
 return results.length===2&&results.every(one)?{status:"verified",method:/^\d{6}$/.test(submitted)?"totp":"recovery"}:{status:"denied"};
}
// Prepare this in the same group as the existing linked-account mode switch;
// the SQL verifies a still-live source proof and transfers the original
// factor verification time, never extending the assurance window.
export function transferMfaProofStatement(db,sourceId,sourceHash,targetId,targetHash,t=clock()){
 if(!idValid(sourceId)||!idValid(targetId)||sourceId===targetId||!hex64(sourceHash)||!hex64(targetHash)||sourceHash===targetHash||!validTime(t))throw Error("MFA transfer unavailable");
 return db.prepare("INSERT INTO security_mfa_session_proofs(token_hash,account_id,factor_account_id,factor_id,method,verified_at,issued_at,admit_until,used) SELECT ?,?,p.factor_account_id,p.factor_id,p.method,p.verified_at,?,?,0 FROM security_mfa_session_proofs p JOIN sessions s ON s.token_hash=p.token_hash AND s.account_id=p.account_id JOIN accounts a ON a.id=s.account_id JOIN security_mfa_factors f ON f.account_id=p.factor_account_id AND f.factor_id=p.factor_id JOIN account_links_active l ON l.admin_id=f.account_id WHERE p.token_hash=? AND p.account_id=? AND p.used=1 AND s.expires_at>? AND a.status='active' AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')) AND p.verified_at>? AND ((l.admin_id=? AND l.member_id=?) OR (l.member_id=? AND l.admin_id=?)) RETURNING 1 AS affected").bind(targetHash,targetId,t,t+60,sourceHash,sourceId,t,t-3600,sourceId,targetId,sourceId,targetId);
}
export async function clearExpiredMfaState(db,t=clock()){
 if(!validTime(t))throw Error("Invalid MFA time");
 return db.batch([
  db.prepare("DELETE FROM security_mfa_enrollments WHERE expires_at<=?").bind(t),
  db.prepare("DELETE FROM security_mfa_session_proofs WHERE used=0 AND admit_until<=?").bind(t)
 ]);
}

// Runtime entry points: an absent schema remains compatible only during the
// explicitly unconfigured pre-migration period. Incomplete schema fails closed.
// This check is independent of any enrollment UI/feature switch.
export async function prepareMfaLogin(env,account,tokenHash,submitted,t=clock()){
 if(!Array.isArray(submitted)||submitted.length>1||submitted.some(v=>typeof v!=="string"||v.length>39))return {status:"denied"};
 const state=await mfaSchemaState(env.DB);
 if(state==="absent"&&env.SECURITY_MFA_MASTER_KEY===undefined)return {status:"not-required"};
 if(state!=="ready")return {status:"unavailable"};
 return claimMfaAdmission(env,account,tokenHash,submitted[0]||"",t);
}
export async function prepareMfaModeTransfer(env,sourceId,sourceHash,targetId,targetHash,t,sourceExpiry){
 if(!validTime(t)||!validTime(sourceExpiry)||sourceExpiry<=t)return null;
 const db=env.DB,state=await mfaSchemaState(db);
 if(state==="absent"&&env.SECURITY_MFA_MASTER_KEY===undefined)return {statements:[],expiresAt:Number.MAX_SAFE_INTEGER};
 if(state!=="ready")return null;
 const source=await db.prepare("SELECT verified_at FROM security_mfa_session_proofs WHERE token_hash=? AND account_id=? AND used=1").bind(sourceHash,sourceId).first();
 // Preserve legacy lifetime rules for unenrolled accounts. A protected source
 // never extends its original factor assurance or existing session lifetime.
 const expiresAt=source?Math.min(sourceExpiry,source.verified_at+3600):Number.MAX_SAFE_INTEGER;
 if(!Number.isSafeInteger(expiresAt)||expiresAt<=t)return null;
 return {statements:[transferMfaProofStatement(db,sourceId,sourceHash,targetId,targetHash,t)],expiresAt};
}
