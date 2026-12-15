// LR03: scoped manager routes. The main Worker authenticates and enforces CSRF before POST.
import {readRankHistory} from "./liver-rank-history.mjs";
import {rankHistoryContent,historyUnavailable} from "./liver-rank-history-ui.mjs";
import {RANKS,expectedOccurrence} from "./liver-rank-model.mjs";
import {readManagerRanks,readManagerRank,correctManagerRank} from "./liver-rank-manager-store.mjs";
import {rankEnabled} from "./liver-rank-member.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stamp=v=>v===null?"未確認":new Date(v).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false});
const label=v=>v===null?"未登録":v==="inactive"?"ランク機能未参加":v;
const url=(m,s)=>"/manager/rank?member="+encodeURIComponent(m)+"&slot="+encodeURIComponent(s);
const back='<p><a href="/manager/rank">担当ランク一覧へ戻る</a>　<a href="/manager#manager-contacts">担当メンバー一覧へ戻る</a></p>';
const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const one=(f,k)=>{const a=f.getAll(k);if(a.length!==1||typeof a[0]!=="string")throw Error("Invalid correction form");return a[0];};
const rev=(v,min)=>{if(!/^(?:0|[1-9][0-9]{0,14})$/.test(v)||Number(v)<min)throw Error("Invalid revision");return Number(v);};
export function managerCorrectionInput(f){
 const allowed=["member","slot","assignment_revision","revision","request_id","rank","reason","confirm","csrf"];
 if([...f.keys()].some(k=>!allowed.includes(k))||f.getAll("csrf").length>1)throw Error("Invalid correction form");
 const targetId=one(f,"member"),slot=one(f,"slot"),requestId=one(f,"request_id"),rank=one(f,"rank"),reason=one(f,"reason").trim();
 if(!uuid(targetId)||!uuid(requestId)||!["primary","deputy"].includes(slot)||!RANKS.includes(rank)||!reason||reason.length>500||one(f,"confirm")!=="yes")throw Error("Invalid correction form");
 return {targetId,slot,requestId,rank,reason,assignmentRevision:rev(one(f,"assignment_revision"),1),expectedRevision:rev(one(f,"revision"),0)};
}
function rankFacts(s){
 const next=expectedOccurrence(s.schedule);
 return '<p>登録ランク：<strong>'+esc(label(s.rank))+'</strong></p><p>次回更新予定：'+esc(next?next.date+" 0:00 JST":"未設定・不定期")+'</p><p>本人の最終確認：'+esc(stamp(s.confirmedAt))+'</p><p>HP公開許諾：'+(s.publicOptIn?"あり":"なし")+'</p>';
}
export function managerRankContent(rows,names=new Map()){
 return back+'<div class="portal-hero"><small>MANAGER CENTER</small><h2>担当ライバーの配信者ランク</h2><p>現在の主担当・副担当の範囲内のみ表示します。</p></div><div class="portal-grid">'+(rows.map(r=>'<article class="portal-tile"><h3>'+esc(names.get(r.publicId)||r.publicId)+'</h3><p>'+esc(r.publicId)+' ／ '+(r.slot==="primary"?"主担当":"副担当")+'</p>'+rankFacts(r.state)+'<p><a href="'+esc(url(r.targetId,r.slot))+'">ランク詳細・訂正</a></p></article>').join("")||"<p>対象の担当ライバーはいません。</p>")+'</div>';
}
export function managerRankDetail(r,name,requestId=()=>crypto.randomUUID()){
 const s=r.state;
 const form=s.rank==="inactive"?'<p>ランク機能未参加の状態は本人が変更します。</p>':'<form method="post" action="/manager/rank/save">'+hidden("member",r.targetId)+hidden("slot",r.slot)+hidden("assignment_revision",r.assignmentRevision)+hidden("revision",s.revision)+hidden("request_id",requestId())+'<label>訂正後のランク<select name="rank" required><option value="">選択してください</option>'+RANKS.slice().reverse().filter(v=>v!==s.rank).map(v=>'<option value="'+v+'">'+v+'</option>').join("")+'</select></label><label>訂正理由（必須・500文字以内）<textarea name="reason" required maxlength="500"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>本人の申告内容を確認し、訂正理由を記録します</label><button>代理訂正を保存</button></form>';
 return back+'<div class="portal-hero"><small>MANAGER CENTER</small><h2>'+esc(name||r.publicId)+'</h2><p>'+esc(r.publicId)+' ／ '+(r.slot==="primary"?"主担当":"副担当")+'</p></div><section class="portal-section"><h2>登録状況</h2>'+rankFacts(s)+'</section><section class="portal-section"><h2>代理訂正</h2><p>本人の確認日時・更新予定・公開許諾は変更しません。訂正後のランクは本人が再確認するまでHPに表示しない方針です。</p>'+form+'</section>';
}
export async function managerRankPage(env,session,h,params=new URLSearchParams(),form=null){
 if(!rankEnabled(env)||!h.managementEnabled(env)||!h.productionReady(env))return h.json({error:"Not found"},404);
 if(!session||!["admin","member"].includes(session.role))return h.json({error:"Forbidden"},403);
 const page=(message,status,content)=>h.page("managerCenter",message,status,content,session.role,"manager");
 const db=env.DB;
 if(form){
  let input;try{input=managerCorrectionInput(form)}catch{return page("入力内容を確認してください。",400,back);}
  try{await correctManagerRank(db,session,input)}catch{return page("訂正できませんでした。担当範囲と最新の登録情報をご確認ください。",409,back);}
  return h.redirect(url(input.targetId,input.slot)+"&saved=1");
 }
 const member=params.get("member"),slot=params.get("slot");
 if((member===null)!==(slot===null)||params.getAll("member").length>1||params.getAll("slot").length>1)return h.json({error:"Invalid rank scope"},400);
 let names=new Map();
 try{for(const x of await h.publicPortalDataset("talents"))if(x?.published===true&&typeof x.id==="string"&&typeof x.name==="string")names.set(x.id,x.name);}catch{}
 try{
  if(member!==null){const r=await readManagerRank(db,session,member,slot);const history=rankHistoryContent(await readRankHistory(db,session,{mode:"manager",targetId:r.targetId,slot:r.slot,assignmentRevision:r.assignmentRevision}));return page(params.get("saved")==="1"?"ランクを訂正しました。":"",200,managerRankDetail(r,names.get(r.publicId))+history);}
  return page("",200,managerRankContent(await readManagerRanks(db,session),names));
 }catch{return h.json({error:"Rank unavailable"},member===null?403:404);}
}
