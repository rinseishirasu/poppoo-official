import {claimMailSend,verificationSendingReady} from "./mail-send.mjs";
import {verifyCurrentMemberDelivery} from "./mail-provider.mjs";
const now=()=>Math.floor(Date.now()/1000);
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const digest=async value=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
const eligible=" FROM accounts a JOIN mail_member_addresses r ON r.member_id=a.member_id AND r.state='reserved' AND r.address=a.email COLLATE NOCASE JOIN mail_member_routes t ON t.member_id=a.member_id AND t.state='active' JOIN mail_forwarding_requests q ON q.member_id=a.member_id AND q.state='active' AND q.revision=t.revision AND q.destination=t.destination AND q.proof_verified_at IS NOT NULL AND q.provider_destination_id IS NOT NULL JOIN mail_route_attestations x ON x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision AND x.provider_destination_id=q.provider_destination_id AND x.proof_verified_at=q.proof_verified_at AND x.proof_verified_at>0 WHERE a.role='member' AND a.status='active' AND a.password_hash IS NOT NULL AND a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=a.id) AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'";
const enabled=env=>env.POPPOO_MAIL_ACCOUNT_RECOVERY_ENABLED==="true";
const changed=r=>r?.results?.length===1&&r.results[0]?.affected===1;
export async function sendAccountRecoveryMail(env,email,at=now(),client){
 if(!enabled(env)||!verificationSendingReady(env))throw Error("recovery-disabled");
 if(typeof email!=="string"||! /^[a-z0-9_-]{1,64}@poppoo[.]jp$/i.test(email))return false;
 const db=env.DB;
 const row=await db.prepare("SELECT a.id,a.password_hash,t.revision,t.destination,t.provider_rule_id,q.provider_destination_id,r.address"+eligible+" AND a.email=? COLLATE NOCASE").bind(email).first();
 if(!row||!await claimMailSend(db,{id:row.id,role:"member"},at)||!await verifyCurrentMemberDelivery(env,row,client))return false;
 const code=hex(crypto.getRandomValues(new Uint8Array(32))),hash=await digest(code);
 const result=await db.prepare("INSERT INTO mail_account_recovery(token_hash,account_id,route_revision,destination,credential_hash,expires_at,created_at) SELECT ?,a.id,t.revision,t.destination,a.password_hash,?,?"+eligible+" AND a.id=? AND a.password_hash=? AND t.revision=? AND t.destination=? RETURNING 1 AS affected").bind(hash,at+900,at,row.id,row.password_hash,row.revision,row.destination).all();
 if(!changed(result))return false;
 try{
  await env.POPPOO_MAIL_SENDER.send({from:"noreply@poppoo.jp",to:row.destination,subject:"【ぽっぽー】パスワード復旧コード",text:"パスワード再設定の申請がありました。ポータルの復旧画面に次のコードを入力してください。\n\n"+code+"\n\n有効期限は15分です。コードは他人に渡さないでください。心当たりがなければ破棄してください。"});
 }catch{throw Error("recovery-delivery-unknown");}
 return true;
}
export async function redeemMailAccountRecovery(env,code,password,hashPassword,at=now(),client){
 if(!enabled(env)||typeof code!=="string"||! /^[a-f0-9]{64}$/.test(code)||typeof password!=="string"||password.length<20||new TextEncoder().encode(password).length>1024)return false;
 const db=env.DB,hash=await digest(code),operation=crypto.randomUUID();
 const valid=" EXISTS(SELECT 1"+eligible+" AND a.id=mail_account_recovery.account_id AND a.password_hash=mail_account_recovery.credential_hash AND t.revision=mail_account_recovery.route_revision AND t.destination=mail_account_recovery.destination)";
 const row=await db.prepare("SELECT account_id FROM mail_account_recovery WHERE token_hash=? AND redeemed_operation IS NULL AND expires_at>? AND"+valid).bind(hash,at).first();
 if(!row)return false;
 const delivery=await db.prepare("SELECT t.provider_rule_id,q.provider_destination_id,t.destination,r.address"+eligible+" AND a.id=?").bind(row.account_id).first();
 if(!delivery||!await verifyCurrentMemberDelivery(env,delivery,client))return false;
 const newHash=await hashPassword(password,env);
 const claimed="EXISTS(SELECT 1 FROM mail_account_recovery WHERE token_hash=? AND redeemed_operation=? AND account_id=?)";
 const result=await db.batch([
  db.prepare("UPDATE mail_account_recovery SET redeemed_operation=? WHERE token_hash=? AND redeemed_operation IS NULL AND expires_at>? AND"+valid+" RETURNING 1 AS affected").bind(operation,hash,now()),
  db.prepare("UPDATE accounts SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND "+claimed+" RETURNING 1 AS affected").bind(newHash,row.account_id,hash,operation,row.account_id),
  db.prepare("DELETE FROM sessions WHERE account_id=? AND "+claimed).bind(row.account_id,hash,operation,row.account_id),
  db.prepare("DELETE FROM activation_tokens WHERE account_id=? AND "+claimed).bind(row.account_id,hash,operation,row.account_id),
  db.prepare("DELETE FROM mail_account_recovery WHERE account_id=? AND token_hash<>? AND "+claimed).bind(row.account_id,hash,hash,operation,row.account_id),
  db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,'mail.account.recovered',? WHERE "+claimed).bind(crypto.randomUUID(),row.account_id,row.account_id,hash,operation,row.account_id)
 ]);
 return changed(result[0])&&changed(result[1]);
}
