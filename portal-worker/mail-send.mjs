import {generalMailSessionEnabled} from "./mail-general-access.mjs";
import {issueMemberMailProof,memberMailSetupState} from "./mail-registry.mjs";

export const MAIL_SEND_LIMIT=300;
const windowSeconds=31*86400;
const sender="noreply@poppoo.jp";
const now=()=>Math.floor(Date.now()/1000);
export function verificationSendingReady(env){
 return env.POPPOO_MAIL_SEND_ENABLED==="true"&&typeof env.POPPOO_MAIL_SENDER?.send==="function";
}

// Count attempts, including ambiguous delivery failures, before any send.
// A rolling 31-day limit is deliberately below the Workers Paid included quota.
// This is a portal-local limit, not an account-wide Cloudflare billing guarantee.
export async function claimMailSend(db,session,at=now()){
 if(session?.role!=="member"||typeof session.id!=="string")throw Error("mail-send-unavailable");
 const result=await db.prepare("INSERT INTO mail_send_attempts(id,account_id,attempted_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='member' AND status='active') AND (SELECT count(*) FROM mail_send_attempts WHERE attempted_at>?)<? AND (SELECT count(*) FROM mail_send_attempts WHERE account_id=? AND attempted_at>?)<5 AND NOT EXISTS(SELECT 1 FROM mail_send_attempts WHERE account_id=? AND attempted_at>?)").bind(crypto.randomUUID(),session.id,at,session.id,at-windowSeconds,MAIL_SEND_LIMIT,session.id,at-86400,session.id,at-60).run();
 return Number(result?.meta?.changes??0)===1;
}

export async function sendMemberMailProof(env,session,at=now()){
 if(session?.mailGeneral===true&&!generalMailSessionEnabled(env,session))throw Error("mail-general-disabled");
 if(!verificationSendingReady(env))throw Error("mail-send-disabled");
 const state=await memberMailSetupState(env.DB,session);
 if(!state||state.request_state!=="pending"||state.reservation_state!=="reserved"||(session.mailPilot!==true&&session.mailGeneral!==true&&state.address!==state.email.toLowerCase()))throw Error("mail-proof-unavailable");
 if(!await claimMailSend(env.DB,session,at))throw Error("mail-send-limit");
 const proof=await issueMemberMailProof(env.DB,session,at);
 try{
  await env.POPPOO_MAIL_SENDER.send({
   from:sender,to:proof.destination,subject:"【ぽっぽー】メール転送先の本人確認",
   text:"POPPŌ MAILの転送先設定が申請されました。\nポータルの本人確認欄に次のコードを入力してください。\n\n"+proof.code+"\n\n有効期限は15分です。コードは他の人に渡さないでください。\nこの申請に心当たりがない場合は、メールを破棄してください。\nこのメールは送信専用です。"
  });
 }catch{throw Error("mail-send-failed");}
 // No raw code, address or provider response is returned to the UI/logs.
 return true;
}

// System-admin-only delivery test. Never accept a recipient from the request.
export async function sendAdminMailTest(env,session,at=now()){
 if(!verificationSendingReady(env)||env.POPPOO_MAIL_MANAGEMENT_ENABLED!=="true"||session?.role!=="admin"||typeof session.id!=="string")throw Error("mail-test-unavailable");
 const db=env.DB;
 const actor=await db.prepare("SELECT a.email FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=? AND a.role='admin' AND a.status='active' AND p.level='system'").bind(session.id).first();
 if(!actor||typeof actor.email!=="string"||actor.email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(actor.email)||/[\x00-\x1f\x7f]/.test(actor.email)||/@(?:[^@]+\.)?poppoo\.jp$/i.test(actor.email))throw Error("mail-test-unavailable");
 const id=crypto.randomUUID();
 const claim=await db.prepare("INSERT INTO mail_send_attempts(id,account_id,attempted_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=? AND a.email=? AND a.role='admin' AND a.status='active' AND p.level='system') AND (SELECT count(*) FROM mail_send_attempts WHERE attempted_at>?)<? AND (SELECT count(*) FROM mail_send_attempts WHERE account_id=? AND attempted_at>?)<3 AND NOT EXISTS(SELECT 1 FROM mail_send_attempts WHERE account_id=? AND attempted_at>?)").bind(id,session.id,at,session.id,actor.email,at-windowSeconds,MAIL_SEND_LIMIT,session.id,at-86400,session.id,at-60).run();
 if(Number(claim?.meta?.changes??0)!==1)throw Error("mail-test-limit");
 const record=action=>db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(?,?,?,?)").bind(crypto.randomUUID(),session.id,action,id).run();
 await record("mail.test.attempt");
 try{
  await env.POPPOO_MAIL_SENDER.send({from:sender,to:actor.email,subject:"【ぽっぽー】公式メール送信試験",text:"POPPŌ MAILの送信試験です。システム管理者本人の登録アドレス宛てに送信しました。受信できたことを確認してください。このメールは送信専用です。"});
 }catch{
  await record("mail.test.uncertain");
  throw Error("mail-test-send-failed");
 }
 await record("mail.test.accepted");
 return true;
}
