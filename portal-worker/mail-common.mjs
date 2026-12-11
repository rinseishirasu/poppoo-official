import {MAIL_DOMAIN} from "./mail-routing.mjs";
const groups=[
 ["公式窓口",[["info","総合案内"],["contact","外部問い合わせ"],["recruit","所属募集"],["business","業務・提携"],["press","報道対応"],["event","企画・イベント"],["support","サポート"],["report","通報"],["privacy","個人情報"]]],
 ["運営・部署",[["office","運営事務局"],["president","代表"],["vice-president","副代表"],["pr","広報"],["sales","営業"],["management","マネジメント"],["member-support","メンバー支援"],["planning","企画"],["creative","制作"],["system","システム"],["accounting","会計"]]],
 ["技術・管理",[["admin","管理"],["webmaster","サイト管理"],["postmaster","メール管理"],["hostmaster","DNS管理"],["abuse","不正利用報告"],["security","セキュリティ"],["billing","請求"],["alerts","監視通知"],["dmarc","DMARC報告"]]]
];
const initial=new Set("info office recruit business pr event support report privacy postmaster security billing".split(" "));
export const commonMailCatalog=Object.freeze(groups.flatMap(([group,entries])=>entries.map(([local,label])=>Object.freeze({local,address:local+"@"+MAIL_DOMAIN,group,label,initial:initial.has(local)}))));
export function inspectCommonMail(rules=null){
 if(rules!==null&&!Array.isArray(rules))throw Error("common-mail-inventory-invalid");
 return commonMailCatalog.map(item=>{
  let state="unverified";
  if(rules!==null){
   const matches=rules.filter(r=>Array.isArray(r?.matchers)&&r.matchers.some(m=>m?.type==="literal"&&m.field==="to"&&typeof m.value==="string"&&m.value.toLowerCase()===item.address));
   if(!matches.length)state="unconfigured";
   else if(matches.length!==1)state="duplicate";
   else{
    const r=matches[0];
    if(r.enabled===false)state="disabled";
    else if(r.enabled===true&&r.matchers.length===1&&r.actions?.length===1&&r.actions[0].type==="forward"&&r.actions[0].value?.length===1&&typeof r.actions[0].value[0]==="string")state="forward-configured";
    else state="review";
   }
  }
  // Inventory only: never return private targets, rule IDs, or credentials.
  return {...item,state};
 });
}

// Draft assignments identify a member, never a personal address. They do not
// authorize forwarding, create a provider rule, or imply recipient consent.
export async function commonAssignmentOverview(db){
 const [assigned,eligible]=await Promise.all([
  db.prepare("SELECT local_part,member_id,revision FROM mail_common_assignments ORDER BY local_part").all(),
  db.prepare("SELECT r.member_id FROM mail_member_addresses r JOIN accounts a ON a.member_id=r.member_id AND a.role='member' WHERE r.state='reserved' AND a.status='active' AND a.email=r.address COLLATE NOCASE ORDER BY r.member_id").all()
 ]);
 return {assignments:assigned.results||[],eligible:(eligible.results||[]).map(r=>r.member_id)};
}
export async function saveCommonAssignment(db,actor,local,memberId,revision,at=Math.floor(Date.now()/1000)){
 if(actor?.role!=="admin"||typeof actor.id!=="string"||!commonMailCatalog.some(x=>x.local===local)||typeof memberId!=="string"||! /^[A-Za-z0-9_-]{1,64}$/.test(memberId)||!Number.isSafeInteger(revision)||revision<0)throw Error("common-assignment-invalid");
 const admin="EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.level='system' AND a.role='admin' AND a.status='active')";
 const recipient="EXISTS(SELECT 1 FROM mail_member_addresses r JOIN accounts a ON a.member_id=r.member_id AND a.role='member' WHERE r.member_id=? AND r.state='reserved' AND a.status='active' AND a.email=r.address COLLATE NOCASE)";
 const statement=revision===0?
 db.prepare("INSERT INTO mail_common_assignments(local_part,member_id,revision,updated_by,updated_at) SELECT ?,?,1,?,? WHERE "+admin+" AND "+recipient+" ON CONFLICT DO NOTHING").bind(local,memberId,actor.id,at,actor.id,memberId):
 db.prepare("UPDATE mail_common_assignments SET member_id=?,revision=revision+1,updated_by=?,updated_at=? WHERE local_part=? AND revision=? AND "+admin+" AND "+recipient).bind(memberId,actor.id,at,local,revision,actor.id,memberId);
 const result=await db.batch([statement,db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,'mail.common.assignment.draft',? WHERE changes()=1").bind(crypto.randomUUID(),actor.id,local)]);
 if(Number(result[0]?.meta?.changes??0)!==1)throw Error("common-assignment-conflict");
 return true;
}
