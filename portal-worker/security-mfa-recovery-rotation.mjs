// Replace the whole recovery-code set using a freshly consumed factor and a
// still-live canonical administrator session. Never reset the TOTP secret.
import {generateRecoveryCode,recoveryCodeDigest,mfaCryptoReady} from "./security-mfa-crypto.mjs";
import {claimMfaAdmission,mfaSchemaState} from "./security-mfa-store.mjs";
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const validHash=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
export async function rotateAdminRecoveryCodes(env,session,account,submitted){
 if(session?.role!=="admin"||account?.role!=="admin"||session.id!==account.id||!validHash(session.mailContextHash)||typeof submitted!=="string"||!submitted||submitted.length>39||!mfaCryptoReady(env)||await mfaSchemaState(env.DB)!=="ready")return null;
 const db=env.DB,grant=random();
 const live=await db.prepare(`SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id
 JOIN security_mfa_session_proofs p ON p.token_hash=s.token_hash AND p.account_id=a.id AND p.factor_account_id=a.id
 JOIN security_mfa_factors f ON f.factor_id=p.factor_id AND f.account_id=a.id
 WHERE s.token_hash=? AND a.id=? AND a.email=? AND a.password_hash=? AND a.role='admin' AND a.status='active'
 AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour') AND p.used=1 AND p.verified_at>unixepoch()-3600`).bind(session.mailContextHash,account.id,account.email,account.password_hash).first();
 if(!live)return null;
 // The caller has already verified the current password. This proof is
 // generated just for this action and is never returned to the browser.
 const proof=await claimMfaAdmission(env,account,grant,submitted,Math.floor(Date.now()/1000),"recovery-rotation");
 if(proof.status!=="verified"||!["totp","recovery"].includes(proof.method))return null;
 const codes=Array.from({length:8},generateRecoveryCode);
 if(new Set(codes).size!==codes.length)throw Error("Recovery code generation unavailable");
 const digests=await Promise.all(codes.map(c=>recoveryCodeDigest(env,account.id,c)));
 const guard=`EXISTS(SELECT 1 FROM security_mfa_session_proofs p JOIN security_mfa_factors f ON f.account_id=p.factor_account_id AND f.factor_id=p.factor_id
 JOIN accounts a ON a.id=p.account_id JOIN sessions s ON s.account_id=a.id
 JOIN security_mfa_session_proofs old ON old.token_hash=s.token_hash AND old.account_id=a.id AND old.factor_account_id=a.id AND old.factor_id=f.factor_id
 WHERE p.token_hash=? AND p.account_id=? AND p.factor_account_id=a.id AND p.used=0 AND p.admit_until>unixepoch()
 AND a.role='admin' AND a.status='active' AND a.email=? AND a.password_hash=?
 AND s.token_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour') AND old.used=1)`;
 const args=[grant,account.id,account.email,account.password_hash,session.mailContextHash];
 // Batch guard is uncorrelated to the modified rows. Every insert is linked
 // to the exact temporary proof and live source session. Unique insert
 // collisions fail the entire D1 transaction, leaving old codes intact.
 const statements=digests.map(d=>db.prepare("INSERT INTO security_mfa_recovery_codes(account_id,factor_id,code_digest,created_at) SELECT f.account_id,f.factor_id,?,unixepoch() FROM security_mfa_factors f WHERE f.account_id=? AND "+guard+" RETURNING 1 AS affected").bind(d,account.id,...args));
 const placeholders=digests.map(()=>"?").join(",");
 const installed=`(SELECT count(*) FROM security_mfa_recovery_codes r WHERE r.account_id=? AND r.code_digest IN(${placeholders}) AND r.consumed_at IS NULL)=8`;
 // Old codes (including the spent proof code) are invalid only if all new
 // rows exist. Rotation revokes all sessions including linked member mode.
 statements.push(db.prepare("DELETE FROM security_mfa_recovery_codes WHERE account_id=? AND code_digest NOT IN("+placeholders+") AND "+guard+" AND "+installed+" RETURNING 1 AS affected").bind(account.id,...digests,...args,account.id,...digests));
 statements.push(db.prepare("DELETE FROM sessions WHERE (account_id=? OR account_id IN(SELECT member_id FROM account_links_active WHERE admin_id=?)) AND "+guard+" AND "+installed+" RETURNING 1 AS affected").bind(account.id,account.id,...args,account.id,...digests));
 statements.push(db.prepare("DELETE FROM security_mfa_session_proofs WHERE token_hash=? AND account_id=? AND used=0 RETURNING 1 AS affected").bind(grant,account.id));
 const result=await db.batch(statements);
 if(result.length!==11||!result.slice(0,8).every(one)||result[8]?.success!==true||result[9]?.success!==true||!result[9]?.results?.length||!one(result[10]))return null;
 return codes;
}
