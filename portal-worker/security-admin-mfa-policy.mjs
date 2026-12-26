// Staged admin-only enrollment and mandatory session admission.
// No policy flag can exempt an already-enrolled account from baseline MFA.
import {mfaSchemaState} from "./security-mfa-store.mjs";
import {mfaCryptoReady} from "./security-mfa-crypto.mjs";
export const mandatoryAdminMfa=env=>env.POPPOO_SECURITY_ADMIN_MFA_REQUIRED==="true";
export const adminMfaEnrollmentEnabled=env=>env.POPPOO_SECURITY_ADMIN_MFA_ENROLLMENT_ENABLED==="true"&&env.PORTAL_PRODUCTION_ENABLED==="true"&&env.PORTAL_TEST_MODE!=="true"&&env.PORTAL_MAINTENANCE!=="true"&&env.PORTAL_RECOVERY_ENABLED!=="true";
const hashValid=h=>typeof h==="string"&&/^[a-f0-9]{64}$/.test(h);
const available=async env=>mfaCryptoReady(env)&&await mfaSchemaState(env.DB)==="ready";
// Only freshly activated administrator invitations are eligible for password-
// authenticated enrollment after mandatory cutover. Never auto-reset a factor.
const recentInvite="EXISTS(SELECT 1 FROM activation_tokens t WHERE t.account_id=a.id AND t.used_at IS NOT NULL AND t.used_at>=datetime('now','-24 hours') AND t.used_at<=CURRENT_TIMESTAMP)";
export async function adminMfaAdmissionState(env,account,tokenHash){
 if(!mandatoryAdminMfa(env)||account.role!=="admin")return "allow";
 if(!hashValid(tokenHash)||!await available(env))return "unavailable";
 const row=await env.DB.prepare(`SELECT f.factor_id,${recentInvite} AS recent_invite,
 EXISTS(SELECT 1 FROM security_mfa_session_proofs p WHERE p.token_hash=? AND p.account_id=a.id AND p.factor_account_id=a.id AND p.factor_id=f.factor_id AND p.used=0 AND p.issued_at<=unixepoch() AND p.admit_until>unixepoch()) AS proved
 FROM accounts a LEFT JOIN security_mfa_factors f ON f.account_id=a.id WHERE a.id=? AND a.role='admin' AND a.status='active' AND a.password_hash=?`).bind(tokenHash,account.id,account.password_hash).first();
 if(!row)return "deny";
 if(row.factor_id)return row.proved===1?"allow":"deny";
 return row.recent_invite===1&&adminMfaEnrollmentEnabled(env)?"enroll":"deny";
}
export async function adminMfaSessionState(env,tokenHash,expectAdmin=false){
 if(!mandatoryAdminMfa(env)||!hashValid(tokenHash))return "allow";
 const db=env.DB;
 // First scope the live token without consulting MFA schema, so ordinary
 // members remain unaffected even during a security configuration outage.
 const row=await db.prepare(`SELECT a.id,a.role,CASE WHEN a.role='admin' THEN a.id ELSE l.admin_id END AS canonical,
 ${recentInvite} AS recent_invite FROM sessions s JOIN accounts a ON a.id=s.account_id
 LEFT JOIN account_links_active l ON l.member_id=a.id WHERE s.token_hash=? AND s.expires_at>unixepoch()
 AND a.status='active' AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))`).bind(tokenHash).first();
 if(!row?.canonical)return expectAdmin?"deny":"allow";
 if(!await available(env))return "unavailable";
 const state=await db.prepare(`SELECT f.factor_id,EXISTS(SELECT 1 FROM security_mfa_session_proofs p
 WHERE p.token_hash=? AND p.account_id=? AND p.factor_account_id=a.id AND p.factor_id=f.factor_id
 AND p.used=1 AND p.verified_at<=unixepoch() AND p.verified_at>unixepoch()-3600) AS proved
 FROM accounts a LEFT JOIN security_mfa_factors f ON f.account_id=a.id WHERE a.id=? AND a.role='admin' AND a.status='active'`).bind(tokenHash,row.id,row.canonical).first();
 if(!state)return "deny";
 if(state.factor_id)return state.proved===1?"allow":"deny";
 return row.role==="admin"&&row.recent_invite===1&&adminMfaEnrollmentEnabled(env)?"enroll":"deny";
}
