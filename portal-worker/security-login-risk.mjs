// Account-scoped, privacy-minimizing login risk signals on the existing audit
// ledger. Three reported failures within 15 minutes create at most one alert
// per account per 15 minutes. This is a warning, never proof of compromise and
// never an automatic suspension. No external notification is sent here.
const clock=()=>Math.floor(Date.now()/1000);
const validId=v=>typeof v==="string"&&v.length>0&&v.length<=128&&!/[\x00-\x1f\x7f]/.test(v);
const one=r=>r?.success===true&&r.results?.length===1&&r.results[0]?.affected===1;
const activePrimary="EXISTS(SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND a.id=? AND a.role=? AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND s.expires_at>? AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')))";
export async function canonicalRiskAccount(db,accountId){
 if(!validId(accountId))return null;
 // Before account-link installation, keep the existing independent identity.
 const link=await db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='view' AND name='account_links_active'").first();
 if(!link)return accountId;
 const row=await db.prepare("SELECT COALESCE((SELECT admin_id FROM account_links_active WHERE member_id=a.id),a.id) AS id FROM accounts a WHERE a.id=?").bind(accountId).first();
 return validId(row?.id)?row.id:null;
}
export async function recordAuthenticationFailure(db,accountId){
 const target=await canonicalRiskAccount(db,accountId);
 const insert=db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) VALUES (?,NULL,'login.failure',?) RETURNING 1 AS affected").bind(crypto.randomUUID(),target);
 // A single D1 write transaction serializes both the source failure and alert
 // test; concurrent requests cannot produce multiple alerts for the window.
 // The existing actor/action/created index constrains this bounded scan.
 const alert=db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,NULL,'security.login.suspicious',a.id FROM accounts a WHERE a.id=? AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND (SELECT count(*) FROM (SELECT 1 FROM audit_log WHERE actor_id IS NULL AND action='login.failure' AND target_id=a.id AND created_at>datetime('now','-15 minutes') AND created_at<=CURRENT_TIMESTAMP LIMIT 3))>=3 AND NOT EXISTS(SELECT 1 FROM audit_log WHERE actor_id IS NULL AND action='security.login.suspicious' AND target_id=a.id AND created_at>datetime('now','-15 minutes') AND created_at<=CURRENT_TIMESTAMP) RETURNING 1 AS affected").bind(crypto.randomUUID(),target);
 const results=await db.batch([insert,alert]);
 if(results.length!==2||!one(results[0])||results[1]?.success!==true)throw Error("Security audit unavailable");
 return {alerted:one(results[1])};
}
export async function ownLoginAlerts(db,session,t=clock()){
 if(!session||!validId(session.id)||!["member","admin"].includes(session.role)||typeof session.mailContextHash!=="string"||! /^[a-f0-9]{64}$/.test(session.mailContextHash)||!Number.isSafeInteger(t)||t<=0)return [];
 const r=await db.prepare("SELECT created_at FROM audit_log WHERE actor_id IS NULL AND action='security.login.suspicious' AND target_id=? AND created_at>datetime('now','-7 days') AND created_at<=CURRENT_TIMESTAMP AND "+activePrimary+" ORDER BY created_at DESC,id DESC LIMIT 5").bind(session.id,session.mailContextHash,session.id,session.role,t).all();
 return r?.success===true&&Array.isArray(r.results)?r.results.map(x=>x.created_at):[];
}
