// LR02 server-rendered member UI. The main Worker supplies authentication and CSRF.
import {RANKS,normalizeRank,normalizeSchedule,expectedOccurrence} from "./liver-rank-model.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dayNames=["日","月","火","水","木","金","土"];
const rankLabel=r=>r===null?"未登録":r==="inactive"?"ランク機能未参加":normalizeRank(r);
const stamp=v=>v===null?"未確認":new Date(v).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false});
const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
const field=(name,type,value)=>'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'">';
const options=(items,value)=>items.map(([v,label])=>'<option value="'+esc(v)+'"'+(String(value??"")===String(v)?' selected':'')+'>'+esc(label)+'</option>').join("");
const select=(name,items,value)=>'<select name="'+name+'">'+options(items,value)+'</select>';
const boolOptions=[["0","いいえ"],["1","はい"]];
const one=(f,k)=>{const a=f.getAll(k);if(a.length!==1||typeof a[0]!=="string")throw Error("Invalid rank form");return a[0];};
const boolean=(f,k)=>{const v=one(f,k);if(!["0","1"].includes(v))throw Error("Invalid rank form");return v==="1";};
export function rankFormInput(f){
 const kind=one(f,"kind"),revision=one(f,"revision"),requestId=one(f,"request_id");
 if(!/^(?:0|[1-9][0-9]{0,14})$/.test(revision)||!/^[a-f0-9-]{36}$/.test(requestId)||one(f,"confirm")!=="yes"||f.getAll("csrf").length>1)throw Error("Invalid rank form");
 const common=["kind","revision","request_id","confirm","csrf"];
 const allowed={rank:["rank"],unchanged:["rank"],schedule:["weekday","time","next_date","next_time","date_reminder_time"],preferences:["public_opt_in","reminder_enabled"]};
 if(!Object.hasOwn(allowed,kind)||[...f.keys()].some(k=>!common.includes(k)&&!allowed[kind].includes(k)))throw Error("Invalid rank form");
 const base={requestId,expectedRevision:Number(revision)};
 if(kind==="rank"||kind==="unchanged"){
  const rank=normalizeRank(one(f,"rank"));
  if(rank===null)throw Error("Invalid rank form");
  return {...base,action:"confirm",rank,...(kind==="unchanged"?{requireSameRank:true}:{})};
 }
 if(kind==="preferences")return {...base,action:"settings",publicOptIn:boolean(f,"public_opt_in"),reminderEnabled:boolean(f,"reminder_enabled")};
 const weekday=one(f,"weekday");
 if(weekday!==""&&!/^[0-6]$/.test(weekday))throw Error("Invalid rank form");
 return {...base,action:"settings",schedule:normalizeSchedule({weekday:weekday===""?null:Number(weekday),time:one(f,"time")||null,nextDate:one(f,"next_date")||null,nextTime:one(f,"next_time")||null,dateReminderTime:one(f,"date_reminder_time")})};
}
export function rankSummaryContent(state){
 const s=normalizeSchedule(state.schedule),expected=expectedOccurrence(s);
 const next=expected?expected.date+(expected.time?" "+expected.time:"（時刻未指定）"):"未設定・不定期";
 return '<section class="portal-section" id="liver-rank-summary"><h2>配信者ランク</h2><div class="portal-metrics"><div class="portal-metric"><small>現在の登録ランク</small><strong>'+esc(rankLabel(state.rank))+'</strong></div><div class="portal-metric"><small>次回更新予定（JST）</small><strong>'+esc(next)+'</strong></div></div><p><a href="/member/rank">ランクを確認・更新する ›</a></p></section>';
}
export function rankPageContent(state,requestId=()=>crypto.randomUUID()){
 const s=normalizeSchedule(state.schedule);
 const form=(kind,body,label)=>'<form method="post" action="/member/rank/save">'+hidden("kind",kind)+hidden("revision",state.revision)+hidden("request_id",requestId())+body+hidden("confirm","yes")+'<button type="submit">'+esc(label)+'</button></form>';
 const rankItems=[["","選択してください"],...RANKS.slice().reverse().map(r=>[r,r]),["inactive","ランク機能未参加"]];
 const rankForm=form("rank",'<label>REALITYで確認したランク'+select("rank",rankItems,state.rank)+'</label>',"ランクを登録・確認する");
 const unchanged=state.rank===null?"":form("unchanged",hidden("rank",state.rank),"変更なし・確認済みにする");
 const schedule=form("schedule",'<label>毎週の更新曜日'+select("weekday",[["","不定期・曜日未設定"],...dayNames.map((d,i)=>[i,d+"曜日"])],s.weekday)+'</label><label>通常の更新時刻（任意）'+field("time","time",s.time)+'</label><p>曜日を設定しなくても次回日付だけ指定できます。下の日付は毎週設定より優先されます。空欄にすると毎週設定から計算します。</p><label>次回更新予定日（任意）'+field("next_date","date",s.nextDate)+'</label><label>次回更新予定時刻（任意）'+field("next_time","time",s.nextTime)+'</label><label>時刻未指定の場合の確認通知時刻'+field("date_reminder_time","time",s.dateReminderTime)+'</label>',"更新予定を保存");
 const prefs=form("preferences",'<label>公式HPにランクを表示する'+select("public_opt_in",boolOptions,Number(state.publicOptIn))+'</label><p>公開対象は本人が確認したランクのみ。更新予定や確認履歴は公開しません。未登録・未参加の場合は公開されません。</p><label>更新確認リマインダーを受け取る'+select("reminder_enabled",boolOptions,Number(state.reminderEnabled))+'</label>',"公開・通知設定を保存");
 return '<p><a href="/">ダッシュボード</a>　<a href="/activity">活動記録</a></p>'+rankSummaryContent(state).replace('<p><a href="/member/rank">ランクを確認・更新する ›</a></p>',"")+
 '<div class="portal-grid"><section class="portal-section"><h2>ランクの確認・更新</h2><p>最終確認：'+esc(stamp(state.confirmedAt))+'</p><p>最終変更：'+esc(stamp(state.changedAt))+'</p>'+rankForm+unchanged+'<p>早期ランクアップ時は更新後に次回予定もご確認ください。</p></section><section class="portal-section"><h2>更新サイクル</h2><p>すべて日本時間です。月曜日固定ではありません。</p>'+schedule+'</section><section class="portal-section"><h2>公開・通知設定</h2><p>公式HPへの表示と通知は対応機能の有効化後に反映されます。</p>'+prefs+'</section></div>';
}
