// Fresh, one-use factor confirmation for an already password-verified
// sensitive operation. This is not a session issuance or an MFA bypass.
import {mfaSchemaState,claimMfaAdmission} from "./security-mfa-store.mjs";
const tokenValid=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
const live="EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND a.id=? AND a.role=? AND a.status='active' AND a.password_hash=? AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))";
export async function confirmCriticalStepUp(env,session,form,passwordHash){
 if(env.POPPOO_SECURITY_STEP_UP_ENABLED!=="true")return true;
 if(!session||!["admin","member"].includes(session.role)||typeof session.id!=="string"||!tokenValid(session.mailContextHash)||typeof passwordHash!=="string"||!passwordHash||passwordHash==="linked-secondary-disabled-v1"||!form?.getAll)return false;
 if(form.getAll("current").length!==1||form.getAll("mfa").length>1)return false;
 const code=form.get("mfa")||"";
 if(typeof code!=="string"||code.length>39)return false;
 const db=env.DB,args=[session.mailContextHash,session.id,session.role,passwordHash];
 if(await mfaSchemaState(db)!=="ready")return false;
 const account=await db.prepare("SELECT a.id,a.role,a.email,a.password_hash,f.factor_id FROM accounts a LEFT JOIN security_mfa_factors f ON f.account_id=a.id WHERE a.id=? AND a.role=? AND a.status='active' AND a.password_hash=? AND "+live).bind(session.id,session.role,passwordHash,...args).first();
 if(!account)return false;
 // Linked member accounts must act through the canonical administrator
 // context. Unenrolled ordinary members retain password-only confirmation.
 if(!account.factor_id)return account.role==="member"&&!code&&!await db.prepare("SELECT 1 FROM account_links_active WHERE member_id=?").bind(account.id).first();
 if(!code)return false;
 // Reuse the proven TOTP/recovery CAS. Its random grant is never returned
 // to the caller and is removed only if the original session is still live.
 const grant=random(),proof=await claimMfaAdmission(env,account,grant,code,Math.floor(Date.now()/1000),"critical-operation");
 if(proof.status!=="verified"||!["totp","recovery"].includes(proof.method))return false;
 const result=await db.prepare("DELETE FROM security_mfa_session_proofs WHERE token_hash=? AND account_id=? AND factor_account_id=? AND factor_id=? AND used=0 AND admit_until>unixepoch() AND "+live+" RETURNING 1 AS affected").bind(grant,account.id,account.id,account.factor_id,...args).all();
 return one(result);
}

// Password has already been verified against link.ah. Consume a fresh
// canonical factor without extending the original session's assurance.
export async function confirmLinkedSwitch(env,session,link,source,form){
 if(!tokenValid(source)||form.getAll("current").length!==1||form.getAll("mfa").length!==1||form.getAll("target").length!==1||form.getAll("revision").length!==1)return false;
 const code=form.get("mfa"),db=env.DB;
 if(typeof code!=="string"||!code||code.length>39||await mfaSchemaState(db)!=="ready")return false;
 const scope=` FROM account_links_active l JOIN accounts a ON a.id=l.admin_id
 JOIN sessions s ON s.account_id=? AND s.token_hash=?
 JOIN security_mfa_session_proofs p ON p.token_hash=s.token_hash AND p.account_id=s.account_id AND p.factor_account_id=a.id
 JOIN security_mfa_factors f ON f.account_id=a.id AND f.factor_id=p.factor_id
 WHERE l.id=? AND l.revision=? AND l.admin_id=? AND l.member_id=? AND s.account_id IN(l.admin_id,l.member_id)
 AND a.password_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour')
 AND p.used=1 AND p.verified_at BETWEEN unixepoch()-3599 AND unixepoch()`;
 const args=[session.id,source,link.id,link.revision,link.admin_id,link.member_id,link.ah];
 const actor=await db.prepare("SELECT a.id,a.email,a.password_hash,a.role,f.factor_id"+scope).bind(...args).first();
 if(!actor)return false;
 const grant=random(),proof=await claimMfaAdmission(env,actor,grant,code,Math.floor(Date.now()/1000),"critical-operation");
 if(proof.status!=="verified")return false;
 return one(await db.prepare("DELETE FROM security_mfa_session_proofs WHERE token_hash=? AND account_id=? AND factor_account_id=? AND factor_id=? AND used=0 AND admit_until>unixepoch() AND EXISTS(SELECT 1"+scope+") RETURNING 1 AS affected").bind(grant,actor.id,actor.id,actor.factor_id,...args).all());
}
