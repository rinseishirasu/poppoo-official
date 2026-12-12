const candidateSql="SELECT a.id,a.email,a.role,a.status,a.password_hash,l.id AS link_id,l.revision AS link_revision,m.id AS member_account_id FROM account_links_active l JOIN accounts a ON a.id=l.admin_id AND a.role='admin' AND a.status='active' JOIN accounts m ON m.id=l.member_id AND m.role='member' AND m.status='active' AND m.password_hash='linked-secondary-disabled-v1' JOIN mail_member_addresses r ON r.member_id=m.member_id AND r.state='reserved' AND r.address=m.email COLLATE NOCASE JOIN mail_login_migrations h ON h.account_id=m.id AND h.member_id=m.member_id AND h.official_email=m.email COLLATE NOCASE AND h.legacy_expires_at=h.migrated_at WHERE m.email=? COLLATE NOCASE AND a.password_hash IS NOT NULL AND a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=m.member_id AND other.role='member' AND other.id<>m.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=m.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'";
export async function findLinkedOfficialLogin(db,email){
 if(typeof email!=="string"||! /^[a-z0-9_-]{1,64}@poppoo[.]jp$/i.test(email))return null;
 return db.prepare(candidateSql).bind(email).first();
}
// The verified link revision, recipient reservation and credential must still
// match at the exact statement that creates the privileged session.
export async function claimLinkedOfficialSession(db,email,account,tokenHash,at=Math.floor(Date.now()/1000)){
 if(!account||typeof tokenHash!=="string"||! /^[a-f0-9]{64}$/.test(tokenHash))return false;
 const result=await db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT ?,x.id,? FROM ("+candidateSql+") x WHERE x.id=? AND x.email=? COLLATE NOCASE AND x.password_hash=? AND x.link_id=? AND x.link_revision=? AND x.member_account_id=? RETURNING 1 AS affected").bind(tokenHash,at+3600,email,account.id,account.email,account.password_hash,account.link_id,account.link_revision,account.member_account_id).all();
 return result?.results?.length===1&&result.results[0]?.affected===1;
}
