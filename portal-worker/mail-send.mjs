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
 if(!verificationSendingReady(env))throw Error("mail-send-disabled");
 const state=await memberMailSetupState(env.DB,session);
 if(!state||state.request_state!=="pending"||state.reservation_state!=="reserved"||state.address!==state.email.toLowerCase())throw Error("mail-proof-unavailable");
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
