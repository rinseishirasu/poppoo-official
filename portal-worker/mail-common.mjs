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
