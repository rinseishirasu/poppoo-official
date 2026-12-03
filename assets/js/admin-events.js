(()=>{"use strict";
const BASE="https://poppoo-member-portal.rinsei-shirasu.workers.dev",origin=new URL(BASE).origin;
const $=id=>document.getElementById(id),status=$("cms-events-status"),workspace=$("cms-events-workspace"),select=$("cms-events-select"),connect=$("cms-events-connect"),disconnect=$("cms-events-disconnect"),search=$("cms-events-search");
let token="",expires=0,popup=null,challenge="",generation=0,busy=false,dataset=null;
const stateLabels={private:"運営のみ",pending:"承認待ち",returned:"差し戻し",published:"掲載済み",publishing:"公開処理中",cancelled:"辞退・掲載終了"},styles={normal:"通常参加",serious:"ガチ走り",casual:"ゆる参加"},kinds={app:"アプリ内イベント",agency:"外部所属事務所イベント",other:"その他"};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};
const btn=(text,type="submit")=>{const b=el("button",text);b.type=type;b.className="btn";return b;};
const hidden=(k,v)=>{const n=el("input");n.type="hidden";n.name=k;n.value=String(v??"");return n;};
function field(k,label,value="",type="text",required=false,max){const l=el("label",label),n=el(type==="textarea"?"textarea":"input");if(type!=="textarea")n.type=type;n.name=k;if(type!=="file")n.value=value??"";n.required=required;if(max)n.maxLength=max;if(type==="file")n.accept="image/png,image/jpeg,image/webp";l.append(n);return l;}
function choose(k,label,options,value,required=true){const l=el("label",label),n=el("select");n.name=k;n.required=required;for(const [v,t] of options){const o=el("option",t);o.value=v;n.append(o);}if(value!==undefined)n.value=value;l.append(n);return l;}
function check(k,label,required=false,checked=false,value="yes"){const l=el("label"),n=el("input");n.type="checkbox";n.name=k;n.value=value;n.required=required;n.checked=checked;l.append(n,document.createTextNode(label));return l;}
function details(title,...children){const d=el("details");d.append(el("summary",title),...children);return d;}
const local=s=>s?new Date(Date.parse(s)+32400000).toISOString().slice(0,16):"";
const current=()=>dataset?.masters.find(m=>m.id===select.value);
function clear(message){generation++;token="";expires=0;dataset=null;busy=false;workspace.hidden=true;disconnect.disabled=true;connect.disabled=false;status.textContent=message;}
async function api(path,options={}){if(!token||Date.now()>=expires*1000){clear("接続の有効期限が切れました。再接続してください。");throw Error("未接続");}
 const g=generation,r=await fetch(BASE+"/cms/events"+path,{...options,headers:{Authorization:"Bearer "+token},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"});
 if(g!==generation)throw Error("接続が変更されました");
 let result;try{result=await r.json()}catch{throw Error("応答を読み込めませんでした");}
 if(r.status===401){clear("認証期限切れです。再接続してください。");throw Error("認証期限切れ");}
 if(!r.ok)throw Error(result.error||"操作に失敗しました");return result;
}
function actionForm(op,title,...children){const f=el("form");f.dataset.op=op;f.append(...children,btn(title));f.addEventListener("submit",async e=>{e.preventDefault();if(busy||!token)return;const body=new FormData(f);busy=true;const g=generation;for(const b of f.querySelectorAll("button"))b.disabled=true;status.textContent="登録内容を確認しています。";
 try{await api("/"+op,{method:"POST",body});if(g!==generation)return;status.textContent="操作を受け付けました。";await load();}
 catch(err){if(g===generation)status.textContent="操作を停止しました："+err.message;}
 finally{if(g===generation){busy=false;for(const b of f.querySelectorAll("button"))b.disabled=false;}}});return f;}
function commonFields(m={}){return [field("title","イベント名",m.title,"text",true,150),choose("kind","種別",Object.entries(kinds),m.kind||"app"),field("organizer","主催者（外部事務所は必須）",m.organizer,"text",false,150),field("start","開始日時（JST）",local(m.starts_at),"datetime-local",true),field("end","終了日時（JST）",local(m.ends_at),"datetime-local",true),field("url","公式URL（HTTPS）",m.url,"url",false,500)];}
function masterHidden(m){return [hidden("masterId",m.id),hidden("masterRevision",m.revision)];}
function participationFields(m,p={}){return [choose("style","参加スタイル",Object.entries(styles),p.style||"normal"),field("goal","目標",p.goal,"text",false,200),field("message","意気込み",p.message,"textarea",false,1000),field("result","結果（終了後）",p.result,"text",false,300),field("image","個別告知画像（512KiB以下）","","file"),...(p.hasImage?[check("removeImage","個別画像を削除する")]:[]),choose("visibility","公開設定",[["private","運営のみ"],["public","公式HP掲載を申請"]],p.state&&p.state!=="private"?"public":"private"),check("externalPermission","外部事務所イベントの掲載許諾を確認した",false,p.externalPermission),check("adminConfirm","本人の参加意思・掲載許諾を確認した",true)];}
function render(){const data=dataset,m=current(),create=$("cms-events-create"),master=$("cms-events-master"),participants=$("cms-events-participants");
 create.replaceChildren(details("新規イベントマスタ登録",actionForm("master-create","共通イベントを登録",...commonFields(),check("confirm","共通情報を全メンバーに提示できることを確認した",true),check("distinctConfirm","類似候補を確認して別イベントであると判断した（該当時のみ）"))));
 master.replaceChildren();participants.replaceChildren(el("h3",m?"参加メンバー一覧":"未紐付けの登録・申請"));
 if(m){const existing=new Set(data.participants.filter(p=>p.state!=="cancelled").map(p=>p.member_id)),available=data.members.filter(a=>!existing.has(a.member_id)),heading=el("h3",m.title);master.append(heading,el("p",kinds[m.kind]+" / "+(m.organizer||"主催者未設定")+" / "+local(m.starts_at)+" ～ "+local(m.ends_at)+" JST"));
 if(available.length){master.append(details("参加メンバーを追加",actionForm("add","参加登録",...masterHidden(m),choose("accountId","メンバー",[["","選択してください"],...available.map(a=>[a.id,a.name])],""),...participationFields(m))),details("参加メンバー一括追加",actionForm("bulk-add","一括登録（最大30名）",...masterHidden(m),...available.map(a=>check("accountIds",a.name,false,false,a.id)),choose("style","参加スタイル",Object.entries(styles),"normal"),choose("visibility","公開設定",[["private","運営のみ"],["public","掲載申請"]],"private"),check("externalPermission","外部事務所の掲載許諾を全員分確認した"),check("adminConfirm","全員の参加意思・掲載許諾を確認した",true))));}
 else master.append(el("p","追加可能な公開・有効メンバーはいません。"));
 master.append(details("共通イベント情報の編集",actionForm("master-edit","イベント情報を変更",...masterHidden(m),...commonFields(m),check("confirm","変更内容を確認した",true),check("publicConfirm","公開済みの場合、全員の掲載許諾・関連NEWS更新を確認した"))));
 const targets=data.masters.filter(x=>x.id!==m.id);
 if(targets.length)master.append(details("イベント統合",actionForm("master-merge","統合を実行",...masterHidden(m),choose("targetId","統合先",[["","選択してください"],...targets.map(x=>[x.id,x.title+" / "+local(x.starts_at)])],""),check("confirm","統合内容を確認した",true),check("publicConfirm","公開済みの場合、全員の掲載許諾・関連NEWS更新を確認した"))));
 master.append(details("共通告知画像",el("p",m.has_image?"登録済み":"未登録"),actionForm("master-image-save","共通画像を保存",...masterHidden(m),hidden("imageRevision",m.image_revision),field("image","共通画像（512KiB以下）","","file"),check("removeImage","共通画像を削除する"),check("confirm","画像の掲載許諾および変更内容を確認した",true))));}
 for(const p of data.participants){const a=el("article");a.append(el("h3",p.memberName),el("p",p.title+" / "+(styles[p.style]||p.style)+" / "+(stateLabels[p.state]||p.state)));if(p.note)a.append(el("p","運営コメント："+p.note));const ids=()=>[hidden("id",p.id),hidden("revision",p.revision)];
 if(!p.master_id&&["pending","published","returned"].includes(p.state)&&!p.remove_requested)a.append(details("共通イベントへ紐付け",actionForm("master-link","マスタへ登録・紐付け",...ids(),check("confirm","共通情報の全メンバーへの提示を確認した",true))));
 if(m&&!["publishing","cancelled"].includes(p.state))a.append(details("参加情報編集",actionForm("edit","参加情報を保存",...ids(),...masterHidden(m),hidden("accountId",p.account_id),...participationFields(m,p))));
 if(p.state==="pending"&&(p.master_id||p.remove_requested))a.append(details("承認・公開",actionForm("publish","承認・公開",...ids(),field("note","運営コメント","","textarea",false,500),check("confirm","公開内容・主催者・掲載許諾を確認した",true))));
 if(p.state==="pending")a.append(details("差し戻し",actionForm("return","差し戻す",...ids(),field("note","差し戻し理由","","textarea",true,500))));
 if(p.was_public&&!["publishing","cancelled"].includes(p.state))a.append(details("掲載取り消し",actionForm("remove","掲載取り消し",...ids(),check("confirm","公開イベントと関連NEWSの取り下げを確認した",true))));
 participants.append(a);}
 if(!data.participants.length)participants.append(el("p","登録はありません。"));
}
async function load(){const g=generation,old=select.value,q=new FormData(search).get("q")||"",p=new URLSearchParams({q,master:old});const d=await api("?"+p);if(g!==generation)return;dataset=d;select.replaceChildren(el("option","新規登録申請・未紐付け"));select.options[0].value="";for(const m of d.masters){const o=el("option",m.title+" / "+local(m.starts_at));o.value=m.id;select.append(o);}select.value=d.masters.some(m=>m.id===old)?old:"";workspace.hidden=false;render();status.textContent=d.publicationEnabled?"接続中：D1・公開操作が有効です。":"接続中：公開操作は停止中です。";}
async function refresh(){if(busy)return;const g=generation;busy=true;try{await load()}catch(e){if(g===generation)status.textContent="読み込み失敗："+e.message}finally{if(g===generation)busy=false;}}
connect.addEventListener("click",()=>{if(popup&&!popup.closed)popup.close();challenge=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");popup=window.open(BASE+"/admin/events/connect?challenge="+challenge,"poppoo-event-auth","popup,width=520,height=720");status.textContent=popup?"ポータルの認証画面で接続を許可してください。":"ポップアップを許可して再試行してください。";});
window.addEventListener("message",e=>{const p=e.data;if(e.origin!==origin||e.source!==popup||!p||p.type!=="POPPOO_EVENT_AUTH"||p.challenge!==challenge||!/^[a-f0-9]{64}$/.test(p.token||"")||!Number.isFinite(p.expires)||p.expires*1000<=Date.now())return;generation++;busy=false;token=p.token;expires=p.expires;challenge="";popup=null;connect.disabled=true;disconnect.disabled=false;refresh();});
disconnect.addEventListener("click",async()=>{const t=token;clear("接続を解除しました。");if(t)try{await fetch(BASE+"/cms/events/disconnect",{method:"POST",headers:{Authorization:"Bearer "+t},credentials:"omit",cache:"no-store",redirect:"error"})}catch{}});
search.addEventListener("submit",e=>{e.preventDefault();refresh();});select.addEventListener("change",refresh);
$("logout-button").addEventListener("click",()=>disconnect.click());
document.addEventListener("visibilitychange",()=>{if(token&&Date.now()>=expires*1000)clear("接続期限が切れました。再接続してください。");});
})();