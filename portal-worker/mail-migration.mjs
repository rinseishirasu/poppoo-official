import {memberMailAddress} from "./mail-routing.mjs";
import {verifyCurrentMemberDelivery} from "./mail-provider.mjs";

const migrationDeliveryGuard="EXISTS(SELECT 1 FROM mail_member_routes t JOIN mail_route_attestations x ON x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision JOIN mail_forwarding_requests q ON q.member_id=t.member_id AND q.revision=t.revision AND q.destination=t.destination AND q.provider_destination_id=x.provider_destination_id AND q.proof_verified_at=x.proof_verified_at WHERE t.member_id=MEMBER_ALIAS.member_id AND t.state='active' AND q.state='active' AND x.proof_verified_at>0)";
export async function verifyMigrationDelivery(env,memberId,client){
 const address=memberMailAddress(memberId);
 const row=await env.DB.prepare("SELECT r.address,t.destination,t.provider_rule_id,x.provider_destination_id FROM mail_member_routes t JOIN mail_member_addresses r ON r.member_id=t.member_id AND r.state='reserved' JOIN mail_route_attestations x ON x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision JOIN mail_forwarding_requests q ON q.member_id=t.member_id AND q.revision=t.revision AND q.destination=t.destination AND q.provider_destination_id=x.provider_destination_id AND q.proof_verified_at=x.proof_verified_at WHERE t.member_id=? AND r.address=? AND t.state='active' AND q.state='active' AND x.proof_verified_at>0").bind(memberId,address).first();
 return !!row&&await verifyCurrentMemberDelivery(env,row,client);
}

// Read-only migration planning. Account IDs and linked credentials are never
// replaced here; legacy login identifiers and password hashes are not returned.
export async function planExistingMailMigration(db){
 const result=await db.prepare("SELECT a.member_id,a.email,a.status,CASE WHEN a.password_hash='linked-secondary-disabled-v1' THEN 1 ELSE 0 END AS linked_secondary,r.address,r.state AS reservation_state,t.state AS route_state,CASE WHEN EXISTS(SELECT 1 FROM accounts other WHERE other.email=r.address COLLATE NOCASE AND other.id<>a.id) THEN 1 ELSE 0 END AS conflict FROM accounts a LEFT JOIN mail_member_addresses r ON r.member_id=a.member_id LEFT JOIN mail_member_routes t ON t.member_id=a.member_id WHERE a.role='member' ORDER BY a.member_id").all();
 return (result.results||[]).map(row=>{
  let official=null,state;
  try{official=memberMailAddress(row.member_id);}catch{state="invalid-member-id";}
  if(!state){
   if(row.reservation_state==="retired")state="retired";
   else if(row.conflict)state="conflict";
   else if(row.linked_secondary)state="linked-review";
   else if(row.status!=="active")state="inactive-review";
   else if(row.address!==official||row.reservation_state!=="reserved")state="reservation-required";
   else if(row.email.toLowerCase()===official)state=row.route_state==="active"?"official-active":"official-setup";
   else state="legacy-review";
  }
  return {memberId:row.member_id,officialAddress:official,state};
 });
}

export const LEGACY_LOGIN_GRACE_SECONDS=30*86400;
const clock=()=>Math.floor(Date.now()/1000);
const one=r=>r?.results?.length===1&&r.results[0]?.affected===1;
// Migration is opt-in, preserves the account row and never adopts a linked credential.
export async function migrateExistingMemberLogin(env,actor,memberId,registry,at=clock()){
 if(env.POPPOO_MAIL_MIGRATION_ENABLED!=="true"||env.POPPOO_MAIL_MIGRATION_WRITE_ENABLED!=="true"||env.POPPOO_MAIL_LOGIN_ENABLED!=="true"||env.POPPOO_MAIL_LEGACY_LOGIN_ENABLED!=="true"||actor?.role!=="admin"||typeof actor.id!=="string")throw Error("mail-migration-disabled");
 const official=memberMailAddress(memberId),db=env.DB;
 const matches=Array.isArray(registry)?registry.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===memberId.toLowerCase()):[];
 if(matches.length!==1||matches[0].id!==memberId||matches[0].isRetired===true||matches[0].published!==true)throw Error("mail-migration-member-ineligible");
 const current=await db.prepare("SELECT id,email,password_hash FROM accounts WHERE member_id=? AND role='member' AND status='active'").bind(memberId).first();
 if(!current||!current.password_hash||current.email.toLowerCase()===official||current.email.toLowerCase().endsWith("@poppoo.jp"))throw Error("mail-migration-ineligible");
 const operation=crypto.randomUUID();
 const guard="EXISTS(SELECT 1 FROM accounts actor JOIN administrator_authority p ON p.account_id=actor.id WHERE actor.id=? AND actor.role='admin' AND actor.status='active' AND p.level='system')";
 const claim="EXISTS(SELECT 1 FROM mail_login_migrations m WHERE m.account_id=accounts.id AND m.operation_id=? AND m.official_email=?)";
 const results=await db.batch([
  db.prepare("INSERT INTO mail_login_migrations(account_id,member_id,legacy_email,official_email,operation_id,migrated_at,legacy_expires_at,actor_id) SELECT a.id,a.member_id,lower(a.email),lower(r.address),?,?,?,? FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id AND r.state='reserved' AND r.address=? WHERE a.id=? AND a.email=? AND a.password_hash=? AND a.role='member' AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=a.id) AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left' AND "+migrationDeliveryGuard.replace("MEMBER_ALIAS","a")+" AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.email=r.address COLLATE NOCASE AND other.id<>a.id) AND NOT EXISTS(SELECT 1 FROM mail_login_migrations m WHERE m.legacy_email COLLATE NOCASE IN(a.email,r.address) OR m.official_email=r.address COLLATE NOCASE) AND "+guard+" RETURNING 1 AS affected").bind(operation,at,at+LEGACY_LOGIN_GRACE_SECONDS,actor.id,official,current.id,current.email,current.password_hash,actor.id),
  db.prepare("UPDATE accounts SET email=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND "+claim+" RETURNING 1 AS affected").bind(official,current.id,operation,official),
  db.prepare("DELETE FROM sessions WHERE account_id=? AND EXISTS(SELECT 1 FROM mail_login_migrations WHERE account_id=? AND operation_id=?)").bind(current.id,current.id,operation),
  db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND EXISTS(SELECT 1 FROM mail_login_migrations WHERE account_id=? AND operation_id=?)").bind(current.id,current.id,operation),
  db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,'mail.login.migrated',? WHERE EXISTS(SELECT 1 FROM mail_login_migrations WHERE account_id=? AND operation_id=?)").bind(crypto.randomUUID(),actor.id,current.id,current.id,operation)
 ]);
 if(!one(results[0])||!one(results[1]))throw Error("mail-migration-conflict");
 return {memberId,officialAddress:official,legacyExpiresAt:at+LEGACY_LOGIN_GRACE_SECONDS};
}

const legacyCandidateSql="SELECT a.id,a.status,a.password_hash,a.role,a.email FROM mail_login_migrations m JOIN accounts a ON a.id=m.account_id AND a.member_id=m.member_id AND a.email=m.official_email COLLATE NOCASE JOIN mail_member_addresses r ON r.member_id=a.member_id AND r.address=a.email COLLATE NOCASE AND r.state='reserved' WHERE m.legacy_email=? COLLATE NOCASE AND m.legacy_expires_at>? AND a.role='member' AND a.status='active' AND a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=a.id) AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.email=m.legacy_email COLLATE NOCASE) AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'";
export async function findLegacyLoginAccount(db,email,at=clock()){
 if(typeof email!=="string")return null;
 return db.prepare(legacyCandidateSql).bind(email,at).first();
}

export async function isReservedLegacyLogin(db,email){
 if(typeof email!=="string")return false;
 return !!await db.prepare("SELECT 1 AS reserved FROM mail_login_migrations WHERE legacy_email=? COLLATE NOCASE LIMIT 1").bind(email.trim().toLowerCase()).first();
}

export async function migrateLinkedMemberLogin(env,actor,memberId,registry,at=clock()){
 if(env.POPPOO_MAIL_MIGRATION_ENABLED!=="true"||env.POPPOO_MAIL_MIGRATION_WRITE_ENABLED!=="true"||env.POPPOO_MAIL_LOGIN_ENABLED!=="true"||env.POPPOO_MAIL_LINKED_LOGIN_ENABLED!=="true"||actor?.role!=="admin"||typeof actor.id!=="string")throw Error("mail-linked-migration-disabled");
 const db=env.DB,official=memberMailAddress(memberId);
 const matches=Array.isArray(registry)?registry.filter(m=>typeof m?.id==="string"&&m.id.toLowerCase()===memberId.toLowerCase()):[];
 if(matches.length!==1||matches[0].id!==memberId||matches[0].isRetired===true||matches[0].published!==true)throw Error("mail-linked-migration-ineligible");
 const current=await db.prepare("SELECT m.id,m.email,l.admin_id,l.id AS link_id,l.revision FROM accounts m JOIN account_links_active l ON l.member_id=m.id WHERE m.member_id=? AND m.role='member' AND m.status='active' AND m.password_hash='linked-secondary-disabled-v1'").bind(memberId).first();
 if(!current||current.email.toLowerCase().endsWith("@poppoo.jp"))throw Error("mail-linked-migration-ineligible");
 const op=crypto.randomUUID(),guard="EXISTS(SELECT 1 FROM accounts actor JOIN administrator_authority p ON p.account_id=actor.id WHERE actor.id=? AND actor.role='admin' AND actor.status='active' AND p.level='system')";
 const claim="EXISTS(SELECT 1 FROM mail_login_migrations m WHERE m.account_id=? AND m.operation_id=?)";
 const result=await db.batch([
  db.prepare("INSERT INTO mail_login_migrations(account_id,member_id,legacy_email,official_email,operation_id,migrated_at,legacy_expires_at,actor_id) SELECT m.id,m.member_id,lower(m.email),r.address,?,?,?,? FROM accounts m JOIN account_links_active l ON l.member_id=m.id JOIN mail_member_addresses r ON r.member_id=m.member_id AND r.state='reserved' AND r.address=? JOIN accounts a ON a.id=l.admin_id AND a.role='admin' AND a.status='active' WHERE m.id=? AND m.email=? AND m.role='member' AND m.status='active' AND m.password_hash='linked-secondary-disabled-v1' AND l.id=? AND l.revision=? AND l.admin_id=? AND "+migrationDeliveryGuard.replace("MEMBER_ALIAS","m")+" AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=m.member_id AND other.role='member' AND other.id<>m.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=m.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left' AND a.password_hash IS NOT NULL AND a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.email=r.address COLLATE NOCASE AND other.id<>m.id) AND NOT EXISTS(SELECT 1 FROM mail_login_migrations h WHERE h.legacy_email COLLATE NOCASE IN(m.email,r.address) OR h.official_email=r.address COLLATE NOCASE) AND "+guard+" RETURNING 1 AS affected").bind(op,at,at,actor.id,official,current.id,current.email,current.link_id,current.revision,current.admin_id,actor.id),
  db.prepare("UPDATE accounts SET email=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND "+claim+" RETURNING 1 AS affected").bind(official,current.id,current.id,op),
  db.prepare("DELETE FROM sessions WHERE account_id IN (?,?) AND "+claim).bind(current.id,current.admin_id,current.id,op),
  db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND "+claim).bind(current.id,current.id,op),
  db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,'mail.linked.login.migrated',? WHERE "+claim).bind(crypto.randomUUID(),actor.id,current.id,current.id,op)
 ]);
 if(!one(result[0])||!one(result[1]))throw Error("mail-linked-migration-conflict");
 return {memberId,officialAddress:official};
}

export async function claimLegacyLoginSession(db,email,account,tokenHash,at=clock()){
 if(!account||typeof email!=="string"||typeof tokenHash!=="string"||! /^[a-f0-9]{64}$/.test(tokenHash))return false;
 const result=await db.prepare("INSERT INTO sessions(token_hash,account_id,expires_at) SELECT ?,x.id,? FROM ("+legacyCandidateSql+") x WHERE x.id=? AND x.email=? AND x.password_hash=? RETURNING 1 AS affected").bind(tokenHash,at+28800,email,at,account.id,account.email,account.password_hash).all();
 return one(result);
}
