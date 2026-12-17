import {MAIL_DOMAIN} from "./mail-routing.mjs";
import {generalMailAccountCondition} from "./mail-general-access.mjs";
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
export async function saveCommonAssignment(db,actor,local,memberId,revision,at=Math.floor(Date.now()/1000),enforceRouteGuard=false){
 if(actor?.role!=="admin"||typeof actor.id!=="string"||!commonMailCatalog.some(x=>x.local===local)||typeof memberId!=="string"||! /^[A-Za-z0-9_-]{1,64}$/.test(memberId)||!Number.isSafeInteger(revision)||revision<0)throw Error("common-assignment-invalid");
 const admin="EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=? AND p.level='system' AND a.role='admin' AND a.status='active')";
 const recipient="EXISTS(SELECT 1 FROM mail_member_addresses r JOIN accounts a ON a.member_id=r.member_id AND a.role='member' WHERE r.member_id=? AND r.state='reserved' AND a.status='active' AND a.email=r.address COLLATE NOCASE)";
 const routeGuard=enforceRouteGuard?" AND NOT EXISTS(SELECT 1 FROM mail_common_routes cr WHERE cr.local_part=mail_common_assignments.local_part AND cr.state<>\'stopped\')":"";
 const statement=revision===0?
 db.prepare("INSERT INTO mail_common_assignments(local_part,member_id,revision,updated_by,updated_at) SELECT ?,?,1,?,? WHERE "+admin+" AND "+recipient+" ON CONFLICT DO NOTHING").bind(local,memberId,actor.id,at,actor.id,memberId):
 db.prepare("UPDATE mail_common_assignments SET member_id=?,revision=revision+1,updated_by=?,updated_at=? WHERE local_part=? AND revision=? AND "+admin+" AND "+recipient+routeGuard).bind(memberId,actor.id,at,local,revision,actor.id,memberId);
 const result=await db.batch([statement,db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,'mail.common.assignment.draft',? WHERE changes()=1").bind(crypto.randomUUID(),actor.id,local)]);
 if(Number(result[0]?.meta?.changes??0)!==1)throw Error("common-assignment-conflict");
 return true;
}

// Consent is bound to the authenticated account, assignment and verified route
// revision. It never authorizes a provider write by itself.
export const commonRecipientGuard="EXISTS(SELECT 1 FROM mail_route_attestations x WHERE x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision AND x.provider_destination_id=q.provider_destination_id AND x.proof_verified_at=q.proof_verified_at AND x.proof_verified_at>0) AND a.password_hash IS NOT NULL AND ((a.password_hash<>'linked-secondary-disabled-v1' AND NOT EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=a.id)) OR (a.password_hash='linked-secondary-disabled-v1' AND EXISTS(SELECT 1 FROM account_links_active l WHERE l.member_id=a.id))) AND NOT EXISTS(SELECT 1 FROM accounts other WHERE other.member_id=a.member_id AND other.role='member' AND other.id<>a.id) AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')<>'left'";
// Persistent eligibility is deliberately independent of a browser session.
const consentActorGuard=actor=>generalMailAccountCondition(actor);
const routeStopped="NOT EXISTS(SELECT 1 FROM mail_common_routes cr WHERE cr.local_part=m.local_part AND cr.state<>'stopped')";
const consentJoin=" JOIN accounts a ON a.member_id=m.member_id AND a.role='member' AND a.status='active' JOIN mail_member_addresses r ON r.member_id=m.member_id AND r.state='reserved' AND a.email=r.address COLLATE NOCASE JOIN mail_member_routes t ON t.member_id=m.member_id AND t.state='active' JOIN mail_forwarding_requests q ON q.member_id=m.member_id AND q.state='active' AND q.revision=t.revision AND q.destination=t.destination AND q.proof_verified_at IS NOT NULL AND q.provider_destination_id IS NOT NULL ";
export async function memberCommonConsentOverview(db,actor){
 if(actor?.role!=="member"||typeof actor.id!=="string"||typeof actor.member_id!=="string")throw Error("common-consent-invalid");
 const rows=await db.prepare("SELECT m.local_part,m.revision,t.revision AS route_revision,CASE WHEN c.account_id=a.id AND c.member_id=m.member_id AND c.route_revision=t.revision THEN c.decision ELSE 'pending' END AS decision,CASE WHEN ("+commonRecipientGuard+") AND ("+consentActorGuard(actor)+") AND ("+routeStopped+") THEN 1 ELSE 0 END AS can_accept FROM mail_common_assignments m"+consentJoin+" LEFT JOIN mail_common_consents c ON c.local_part=m.local_part AND c.assignment_revision=m.revision WHERE a.id=? AND m.member_id=? ORDER BY m.local_part").bind(actor.id,actor.member_id).all();
 return (rows.results||[]).filter(r=>commonMailCatalog.some(x=>x.local===r.local_part)).map(r=>({...r}));
}
export async function saveCommonConsent(db,actor,local,revision,routeRevision,decision,at=Math.floor(Date.now()/1000)){
 if(actor?.role!=="member"||typeof actor.id!=="string"||typeof actor.member_id!=="string"||!commonMailCatalog.some(x=>x.local===local)||!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(routeRevision)||routeRevision<1||!["accepted","withdrawn"].includes(decision))throw Error("common-consent-invalid");
 const result=await db.batch([
  db.prepare("INSERT INTO mail_common_consents(local_part,assignment_revision,member_id,account_id,route_revision,decision,decided_at) SELECT m.local_part,m.revision,m.member_id,a.id,t.revision,?,? FROM mail_common_assignments m"+consentJoin+" WHERE m.local_part=? AND m.revision=? AND t.revision=? AND a.id=? AND m.member_id=? AND ("+consentActorGuard(actor)+") AND (?=\'withdrawn\' OR ("+commonRecipientGuard+" AND "+routeStopped+")) ON CONFLICT(local_part,assignment_revision) DO UPDATE SET member_id=excluded.member_id,account_id=excluded.account_id,route_revision=excluded.route_revision,decision=excluded.decision,decided_at=excluded.decided_at WHERE mail_common_consents.account_id=excluded.account_id AND mail_common_consents.member_id=excluded.member_id AND (mail_common_consents.route_revision<>excluded.route_revision OR mail_common_consents.decision<>excluded.decision)").bind(decision,at,local,revision,routeRevision,actor.id,actor.member_id,decision),
  db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),actor.id,"mail.common.consent."+decision,local)
 ]);
 if(Number(result[0]?.meta?.changes??0)!==1){
  // A repeated decision is success only for the same current owner and revisions.
  const existing=await db.prepare("SELECT 1 AS ok FROM mail_common_assignments m"+consentJoin+" JOIN mail_common_consents c ON c.local_part=m.local_part AND c.assignment_revision=m.revision AND c.account_id=a.id AND c.member_id=m.member_id AND c.route_revision=t.revision WHERE m.local_part=? AND m.revision=? AND t.revision=? AND a.id=? AND m.member_id=? AND c.decision=? AND ("+consentActorGuard(actor)+") AND (?='withdrawn' OR ("+commonRecipientGuard+"))").bind(local,revision,routeRevision,actor.id,actor.member_id,decision,decision).first();
  if(!existing)throw Error("common-consent-conflict");
 }
 return true;
}
