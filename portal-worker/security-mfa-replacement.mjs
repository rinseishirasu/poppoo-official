// Account-bound, two-phase administrator TOTP replacement. Old factor remains
// usable until new TOTP succeeds; DB REPLACE cascades old factor children and
// the pre-existing insert trigger revokes canonical and linked sessions.
import {generateTotpSecret,sealTotpSecret,openTotpSecret,matchTotpStep,generateRecoveryCode,recoveryCodeDigest,mfaCryptoReady} from "./security-mfa-crypto.mjs";
import {claimMfaAdmission,mfaReplacementSchemaReady} from "./security-mfa-store.mjs";
const clock=()=>Math.floor(Date.now()/1000);
const hex64=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
const valid=(session,account)=>session?.role==="admin"&&account?.role==="admin"&&session.id===account.id&&hex64(session.mailContextHash)&&typeof account.email==="string"&&typeof account.password_hash==="string"&&account.password_hash!=="linked-secondary-disabled-v1";
const live=`EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id
 JOIN security_mfa_session_proofs p ON p.token_hash=s.token_hash AND p.account_id=a.id AND p.factor_account_id=a.id
 JOIN security_mfa_factors f ON f.account_id=a.id AND f.factor_id=p.factor_id
 WHERE s.token_hash=? AND a.id=? AND a.email=? AND a.password_hash=? AND a.role='admin' AND a.status='active'
 AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour') AND p.used=1 AND p.verified_at>unixepoch()-3600)`;
const liveArgs=(s,a)=>[s.mailContextHash,a.id,a.email,a.password_hash];
export async function beginAdminMfaReplacement(env,session,account,code){
 if(!valid(session,account)||typeof code!=="string"||!code||code.length>39||!mfaCryptoReady(env)||!await mfaReplacementSchemaReady(env.DB))return null;
 const db=env.DB,args=liveArgs(session,account);
 if(!await db.prepare("SELECT 1 WHERE "+live).bind(...args).first())return null;
 const grant=random(),t=clock(),proof=await claimMfaAdmission(env,account,grant,code,t,"factor-replacement");
 if(proof.status!=="verified"||!["totp","recovery"].includes(proof.method))return null;
 const secret=generateTotpSecret(),sealed=await sealTotpSecret(env,session.id,secret),id=random(),expiresAt=t+600;
 const guard=`EXISTS(SELECT 1 FROM security_mfa_session_proofs g JOIN security_mfa_factors f ON f.account_id=g.factor_account_id AND f.factor_id=g.factor_id
 WHERE g.token_hash=? AND g.account_id=? AND g.factor_account_id=g.account_id AND g.used=0 AND g.method IN('totp','recovery') AND g.admit_until>unixepoch()) AND `+live;
 const guardArgs=[grant,account.id,...args];
 const result=await db.batch([
  db.prepare("DELETE FROM security_mfa_enrollments WHERE account_id=? AND "+guard).bind(account.id,...guardArgs),
  db.prepare("INSERT INTO security_mfa_enrollments(account_id,session_hash,enrollment_id,sealed_secret,expires_at,attempts) SELECT ?,?,?,?,?,0 WHERE "+guard+" RETURNING 1 AS affected").bind(account.id,session.mailContextHash,id,sealed,expiresAt,...guardArgs),
  db.prepare("INSERT INTO security_mfa_replacement_authorizations(account_id,enrollment_id,old_factor_id,stepup_hash) SELECT f.account_id,?,f.factor_id,? FROM security_mfa_factors f WHERE f.account_id=? AND "+guard+" AND EXISTS(SELECT 1 FROM security_mfa_enrollments e WHERE e.account_id=f.account_id AND e.enrollment_id=?) RETURNING 1 AS affected").bind(id,grant,account.id,...guardArgs,id),
  db.prepare("DELETE FROM security_mfa_session_proofs WHERE token_hash=? AND account_id=? AND used=0 RETURNING 1 AS affected").bind(grant,account.id)
 ]);
 return result.length===4&&result[0]?.success===true&&result.slice(1).every(one)?{enrollmentId:id,secret,expiresAt}:null;
}
export async function confirmAdminMfaReplacement(env,session,account,id,code){
 if(!valid(session,account)||!hex64(id)||typeof code!=="string"||!/^\d{6}$/.test(code)||!mfaCryptoReady(env)||!await mfaReplacementSchemaReady(env.DB))return null;
 const db=env.DB,t=clock(),args=liveArgs(session,account);
 const authorized=`EXISTS(SELECT 1 FROM security_mfa_replacement_authorizations r JOIN security_mfa_factors f ON f.account_id=r.account_id AND f.factor_id=r.old_factor_id
 WHERE r.account_id=security_mfa_enrollments.account_id AND r.enrollment_id=security_mfa_enrollments.enrollment_id)`;
 const attempt=await db.prepare("UPDATE security_mfa_enrollments SET attempts=attempts+1 WHERE account_id=? AND enrollment_id=? AND session_hash=? AND expires_at>? AND attempts<5 AND "+authorized+" AND "+live+" RETURNING sealed_secret,attempts").bind(account.id,id,session.mailContextHash,t,...args).all();
 if(attempt?.success!==true||attempt.results?.length!==1)return null;
 const {sealed_secret,attempts}=attempt.results[0],secret=await openTotpSecret(env,account.id,sealed_secret);
 const step=await matchTotpStep(secret,code,t);
 if(step===null)return null;
 const factorId=random(),codes=Array.from({length:8},generateRecoveryCode);
 if(new Set(codes).size!==8)throw Error("MFA recovery generation unavailable");
 const digests=await Promise.all(codes.map(c=>recoveryCodeDigest(env,account.id,c)));
 // Existing FK children are deleted on REPLACE (old recovery, proofs and
 // passkeys). The additive insert guard checks the authorized pending row;
 // ordinary enrollment guard still runs unchanged. The insert revoke trigger
 // revokes every old session; the eight new rows commit in the same D1 batch.
 const replace=db.prepare(`INSERT OR REPLACE INTO security_mfa_factors(account_id,factor_id,enrollment_id,sealed_secret,last_step,consume_nonce,created_at)
 SELECT e.account_id,?,e.enrollment_id,e.sealed_secret,?,NULL,? FROM security_mfa_enrollments e
 JOIN security_mfa_replacement_authorizations r ON r.account_id=e.account_id AND r.enrollment_id=e.enrollment_id
 JOIN security_mfa_factors old ON old.account_id=r.account_id AND old.factor_id=r.old_factor_id
 WHERE e.account_id=? AND e.enrollment_id=? AND e.session_hash=? AND e.sealed_secret=? AND e.attempts=? AND e.expires_at>?
 AND NOT EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.factor_id=? OR f.enrollment_id=e.enrollment_id)
 AND `+live+" RETURNING 1 AS affected").bind(factorId,step,t,account.id,id,session.mailContextHash,sealed_secret,attempts,t,factorId,...args);
 const recovery=digests.map(d=>db.prepare("INSERT INTO security_mfa_recovery_codes(account_id,factor_id,code_digest,created_at) SELECT account_id,factor_id,?,? FROM security_mfa_factors WHERE account_id=? AND factor_id=? RETURNING 1 AS affected").bind(d,t,account.id,factorId));
 const result=await db.batch([replace,...recovery]);
 return result.length===9&&result.every(one)?{recoveryCodes:codes}:null;
}
