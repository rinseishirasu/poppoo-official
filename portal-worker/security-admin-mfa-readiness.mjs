// Read-only readiness inventory. Deliberately does not enable mandatory MFA
// or expose account identifiers, code values, credentials or session hashes.
import {mfaSchemaState} from "./security-mfa-store.mjs";
import {mfaCryptoReady} from "./security-mfa-crypto.mjs";
const valid=n=>Number.isSafeInteger(n)&&n>=0;
export async function adminMfaReadiness(env){
 const db=env.DB,state=await mfaSchemaState(db);
 if(state!=="ready")return {available:false,schema:state,enrollmentReady:false,enforcementReady:false};
 const a=await db.prepare(`WITH admins AS(
   SELECT a.id,f.factor_id,p.level,
     (SELECT count(*) FROM security_mfa_recovery_codes r WHERE r.account_id=a.id AND r.factor_id=f.factor_id AND r.consumed_at IS NULL) recovery
   FROM accounts a LEFT JOIN security_mfa_factors f ON f.account_id=a.id LEFT JOIN administrator_authority p ON p.account_id=a.id
   WHERE a.role='admin' AND a.status='active'
 ) SELECT count(*) AS total,
   COALESCE(sum(factor_id IS NOT NULL),0) AS enrolled,
   COALESCE(sum(factor_id IS NOT NULL AND recovery>=2),0) AS recoveryReady,
   COALESCE(sum(level='system' AND factor_id IS NOT NULL AND recovery>=2),0) AS systemReady,
   COALESCE(sum(level IS NULL OR level NOT IN('system','operations')),0) AS authorityMissing
 FROM admins`).first();
 const b=await db.prepare(`WITH scoped AS(
   SELECT s.token_hash,s.account_id,
     CASE WHEN a.role='admin' THEN a.id ELSE l.admin_id END AS canonical
   FROM sessions s JOIN accounts a ON a.id=s.account_id
   LEFT JOIN account_links_active l ON l.member_id=a.id
   JOIN accounts c ON c.id=CASE WHEN a.role='admin' THEN a.id ELSE l.admin_id END
   WHERE a.status='active' AND c.role='admin' AND c.status='active'
     AND s.expires_at>unixepoch() AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))
 ) SELECT count(*) AS unproved FROM scoped s
 WHERE NOT EXISTS(SELECT 1 FROM security_mfa_session_proofs p JOIN security_mfa_factors f ON f.account_id=p.factor_account_id AND f.factor_id=p.factor_id
   WHERE p.token_hash=s.token_hash AND p.account_id=s.account_id AND p.factor_account_id=s.canonical AND p.used=1)`).first();
 if(!a||!b||![a.total,a.enrolled,a.recoveryReady,a.systemReady,a.authorityMissing,b.unproved].every(valid)||a.enrolled>a.total||a.recoveryReady>a.enrolled||a.systemReady>a.recoveryReady||a.authorityMissing>a.total)return {available:false,schema:state,enrollmentReady:false,enforcementReady:false};
 const keyReady=mfaCryptoReady(env);
 return {available:true,schema:state,keyReady,...a,unproved:b.unproved,enrollmentReady:keyReady&&a.total>0&&a.total===a.enrolled&&a.total===a.recoveryReady&&a.systemReady>0&&a.authorityMissing===0&&b.unproved===0,
 // Actual enforcement still requires the reviewed enrollment and recovery
 // flow plus all session, direct CMS and linked-mode admission gates.
 enforcementReady:false};
}
