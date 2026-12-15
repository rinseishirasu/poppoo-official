// LR04: private admin views; the main Worker authenticates and validates CSRF.
import {readRankHistory} from "./liver-rank-history.mjs";
import {rankHistoryContent,historyUnavailable} from "./liver-rank-history-ui.mjs";
import {RANKS,expectedOccurrence,reminderDue} from "./liver-rank-model.mjs";
import {readAdminRanks,readAdminRank,correctAdminRank,rankStatistics,activeRankMember} from "./liver-rank-admin-store.mjs";
import {rankEnabled} from "./liver-rank-member.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stamp=v=>v===null?"未確認":new Date(v).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false});
const label=v=>v===null?"未登録":v==="inactive"?"ランク機能未参加":v;
const href=id=>"/admin/rank?member="+encodeURIComponent(id);
const back='<p><a href="/admin">ADMIN CENTERへ戻る</a>　<a href="/admin/rank">配信者ランク一覧</a></p>';
const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const one=(f,k)=>{const a=f.getAll(k);if(a.length!==1||typeof a[0]!=="string")throw Error("Invalid rank form");return a[0];};
const status=r=>!activeRankMember(r)?"集計対象外（"+r.accountStatus+" / "+r.lifecycle+"）":"活動中";
const overdue=(r,now)=>{const t=reminderDue({...r.state,reminderEnabled:true});return activeRankMember(r)&&t!==null&&t<=now;};
export function adminCorrectionInput(f){
 const allowed=["member","revision","request_id","rank","reason","confirm","csrf"];
 if([...f.keys()].some(k=>!allowed.includes(k))||f.getAll("csrf").length>1)throw Error("Invalid correction form");
 const targetId=one(f,"member"),requestId=one(f,"request_id"),rank=one(f,"rank"),reason=one(f,"reason").trim(),revision=one(f,"revision");
 if(!uuid(targetId)||!uuid(requestId)||!RANKS.includes(rank)||!reason||reason.length>500||!/^(?:0|[1-9][0-9]{0,14})$/.test(revision)||one(f,"confirm")!=="yes")throw Error("Invalid correction form");
 return {targetId,requestId,rank,reason,expectedRevision:Number(revision)};
}
const metric=(label,n)=>'<div class="portal-metric"><small>'+esc(label)+'</small><strong>'+esc(n)+'名</strong></div>';
const filters=["all","overdue","unregistered","inactive","excluded",...RANKS];
export function adminRankContent(rows,names=new Map(),filter="all",query="",now=Date.now()){
 const stats=rankStatistics(rows,now);
 const matched=rows.filter(r=>{
  const s=r.state;
  const match=filter==="all"||filter==="excluded"&&!activeRankMember(r)||filter==="overdue"&&overdue(r,now)||activeRankMember(r)&&(filter==="unregistered"&&s.rank===null||filter==="inactive"&&s.rank==="inactive"||RANKS.includes(filter)&&s.rank===filter);
  return match&&(!query||[r.publicId,names.get(r.publicId)].some(x=>String(x||"").normalize("NFKC").toLowerCase().includes(query.normalize("NFKC").toLowerCase())));
 });
 const fLabel=v=>({all:"すべて",overdue:"更新確認待ち",unregistered:"未登録",inactive:"未参加",excluded:"集計対象外"})[v]||v+"ランク";
 const list=matched.map(r=>{const next=expectedOccurrence(r.state.schedule);return '<article class="portal-tile"><h3>'+esc(names.get(r.publicId)||r.publicId||"メンバーID未設定")+'</h3><p>'+esc(r.publicId)+' / '+esc(status(r))+'</p><p>登録ランク：<strong>'+esc(label(r.state.rank))+'</strong></p><p>次回：'+esc(next?next.date+" 0:00 JST":"未設定・不定期")+(overdue(r,now)?" ／ 更新確認待ち":"")+'</p><p>本人確認：'+esc(stamp(r.state.confirmedAt))+'</p><a href="'+esc(href(r.targetId))+'">詳細・訂正</a></article>';}).join("");
 return back+'<div class="portal-hero"><small>ADMIN CENTER</small><h2>配信者ランク管理</h2><p>登録済みメンバーの自己申告ランクと個別更新周期を確認します。</p></div><section class="portal-section"><h2>集計</h2><p>活動中かつ有効なアカウントを集計します。退所・休止・停止等は対象外です。未登録・未参加はランク分布から区別します。</p><div class="portal-metrics">'+metric("活動中",stats.active)+metric("ランク登録済み",stats.registered)+metric("未登録",stats.unregistered)+metric("未参加",stats.inactive)+metric("更新確認待ち",stats.overdue)+metric("HP公開許諾あり",stats.consented)+metric("集計対象外",stats.excluded)+'</div><h3>ランク別人数</h3><div class="portal-metrics">'+RANKS.slice().reverse().map(v=>metric(v,stats.counts[v])).join("")+'</div></section><section class="portal-section"><h2>メンバー一覧</h2><form method="get" action="/admin/rank"><label>絞り込み<select name="filter">'+filters.map(v=>'<option value="'+v+'"'+(v===filter?" selected":"")+'>'+esc(fLabel(v))+'</option>').join("")+'</select></label><label>活動名・メンバーID<input name="q" maxlength="100" value="'+esc(query)+'"></label><button>検索</button></form><p>該当 '+matched.length+'件</p><div class="portal-grid">'+(list||"<p>該当なし</p>")+'</div></section>';
}
export function adminRankDetail(r,name,requestId=()=>crypto.randomUUID()){
 const s=r.state,next=expectedOccurrence(s.schedule);
 const form=!activeRankMember(r)||s.rank==="inactive"?'<p>休止・停止・未参加等の状態では訂正できません。</p>':'<form method="post" action="/admin/rank/save">'+hidden("member",r.targetId)+hidden("revision",s.revision)+hidden("request_id",requestId())+'<label>訂正後のランク<select name="rank" required><option value="">選択してください</option>'+RANKS.slice().reverse().filter(v=>v!==s.rank).map(v=>'<option value="'+v+'">'+v+'</option>').join("")+'</select></label><label>訂正理由（必須・500文字以内）<textarea name="reason" required maxlength="500"></textarea></label><label><input type="checkbox" name="confirm" value="yes" required>本人の申告内容を確認し、訂正理由を記録します</label><button>代理訂正を保存</button></form>';
 return back+'<div class="portal-hero"><small>ADMIN CENTER</small><h2>'+esc(name||r.publicId)+'</h2><p>'+esc(status(r))+'</p></div><section class="portal-section"><h2>登録状況</h2><p>登録ランク：'+esc(label(s.rank))+'</p><p>本人の最終確認：'+esc(stamp(s.confirmedAt))+'</p><p>最終変更：'+esc(stamp(s.changedAt))+'</p><p>次回更新：'+esc(next?next.date+" 0:00 JST":"未設定・不定期")+'</p><p>HP公開許諾：'+(s.publicOptIn?"あり":"なし")+'</p><a href="/admin/dossier?member='+encodeURIComponent(r.targetId)+'">メンバーカルテ</a></section><section class="portal-section"><h2>代理訂正</h2><p>本人の確認日時・更新予定・公開許諾は変更しません。訂正後のランクは本人の再確認まで公開対象にしません。</p>'+form+'</section>';
}
export async function adminRankPage(env,session,h,params=new URLSearchParams(),form=null){
 if(!rankEnabled(env)||!h.productionReady(env))return h.json({error:"Not found"},404);
 if(session?.role!=="admin")return h.json({error:"Forbidden"},403);
 const page=(message,status,content)=>h.page("admin",message,status,content,"admin");
 if(form){
  let input;try{input=adminCorrectionInput(form)}catch{return page("入力内容を確認してください。",400,back);}
  try{await correctAdminRank(env.DB,session,input)}catch{return page("訂正できませんでした。最新の情報をご確認ください。",409,back);}
  return h.redirect(href(input.targetId)+"&saved=1");
 }
 const member=params.get("member"),filter=params.get("filter")??"all",query=(params.get("q")??"").trim();
 if(["member","filter","q"].some(k=>params.getAll(k).length>1)||!filters.includes(filter)||query.length>100)return h.json({error:"Invalid rank query"},400);
 const names=new Map();
 try{for(const x of await h.publicPortalDataset("talents"))if(x?.published===true&&typeof x.id==="string"&&typeof x.name==="string")names.set(x.id,x.name);}catch{}
 try{
  if(member!==null){const r=await readAdminRank(env.DB,session,member);const history=rankHistoryContent(await readRankHistory(env.DB,session,{mode:"admin",targetId:r.targetId}));return page(params.get("saved")==="1"?"ランクを訂正しました。":"",200,adminRankDetail(r,names.get(r.publicId))+history);}
  return page("",200,adminRankContent(await readAdminRanks(env.DB,session),names,filter,query));
 }catch{return h.json({error:"Rank unavailable"},member===null?503:404);}
}
