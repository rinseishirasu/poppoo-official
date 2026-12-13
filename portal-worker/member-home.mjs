// Read-only, server-rendered member view. POSTs still recheck current authority.
import {estimateStreamingStatus} from "./streaming-status.mjs";
import {readRecurringEpochs,recurringOccurrenceAuthorityCurrent} from "./streaming-recurring-publication.mjs";
import {readActiveStreamingSession} from "./streaming-session-store.mjs";
import {readStreamingUrl} from "./streaming-session-url-store.mjs";
import {streamingControlContent} from "./streaming-session-ui.mjs";

const startOf=s=>Date.parse(s.date+"T"+s.time+":00+09:00");
const jstDay=now=>new Date(now+9*3600000).toISOString().slice(0,10);
function validStart(s){
 return /^\d{4}-\d{2}-\d{2}$/.test(s.date)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time)&&Number.isFinite(startOf(s))&&jstDay(startOf(s))===s.date;
}
export async function memberScheduleState({db,session,member,uniqueName,data,revision,canRepeat,live,now=Date.now(),scheduleRelated,soloOwner}){
 const counts=new Map();
 for(const s of data)if(s?.id)counts.set(s.id,1+(counts.get(s.id)||0));
 let rows=data.filter(s=>scheduleRelated(s,member,uniqueName)&&s.cancelled!==true&&s.recurrenceCancelled!==true);
 let warning="",active=null,viewing=null;
 if(rows.some(s=>s.scheduleSource==="recurring")){
  let epochs=[];
  try{epochs=await readRecurringEpochs(db)}catch{warning="定時枠の最新情報を取得できませんでした。"}
  rows=rows.filter(s=>recurringOccurrenceAuthorityCurrent(s,epochs));
 }
 const owned=s=>counts.get(s.id)===1&&soloOwner(s,session);
 const status=s=>estimateStreamingStatus(s,now);
 const available=s=>status(s)==="estimated"||startOf(s)>=now;
 let upcoming=rows.filter(s=>validStart(s)&&available(s)).sort((a,b)=>startOf(a)-startOf(b));
 let controlling=live&&canRepeat&&!!revision&&member.id===session.member_id;
 if(controlling){
  try{
   active=await readActiveStreamingSession(db,session,now);
   if(active){
    const current=rows.find(s=>s.id===active.scheduleId&&owned(s));
    if(!current&&!/^adhoc-[a-f0-9-]{36}$/.test(active.scheduleId))throw Error("Schedule changed");
    try{viewing=await readStreamingUrl(db,session,active.scheduleId,now)}catch{}
   }
   // A completed or expired occurrence cannot be started a second time.
   const ids=upcoming.filter(owned).map(s=>s.id);
   if(ids.length){
    const {results}=await db.prepare("SELECT DISTINCT schedule_id FROM streaming_session_history WHERE member_id=? AND schedule_id IN (SELECT value FROM json_each(?))").bind(session.member_id,JSON.stringify(ids)).all();
    const used=new Set(results.map(r=>r.schedule_id));
    upcoming=upcoming.filter(s=>!used.has(s.id)&&s.id!==active?.scheduleId);
   }
  }catch{
   controlling=false;active=null;
   warning="配信状態を確認できません。配信管理で最新の状態を確認してください。";
  }
 }
 const candidates=controlling&&!active?upcoming.filter(s=>owned(s)&&startOf(s)<=now+3600000&&["scheduled","estimated"].includes(status(s))):[];
 return {rows,owned,upcoming,candidates,warning,controlling,active,viewing};
}
export async function memberHomeSchedule(options){
 const {revision,canPublish,canRepeat,esc,scheduleIsCollab,now=Date.now()}=options;
 const {rows,owned,upcoming,candidates,warning,controlling,active,viewing}=await memberScheduleState({...options,now});
 const status=s=>estimateStreamingStatus(s,now);
 const first=active?rows.find(s=>s.id===active.scheduleId&&owned(s)):candidates[0]||upcoming[0];
 const label=s=>s.scheduleSource==="recurring"?"定時配信":scheduleIsCollab(s)?"コラボ":"配信予定";
 const title=s=>esc(typeof s.title==="string"&&s.title.trim()||label(s));
 const time=s=>esc((s.date===jstDay(now)?"今日":s.date.replaceAll("-","/"))+" "+s.time+(!["estimated","scheduled","ended"].includes(status(s))?"":" 〜 "+(s.endDate!==s.date?s.endDate.replaceAll("-","/")+" ":"")+s.endTime));
 let headline=active?'<h3>'+ (first?title(first):"ゲリラ配信")+'</h3>':first?
  '<span class="portal-tag">'+(status(first)==="estimated"?"配信予定時間内":first.date===jstDay(now)?"本日":"次回")+'</span> '+label(first)+'<strong class="mh-time">'+time(first)+'</strong><h3>'+title(first)+'</h3>':
  '<p>'+(warning?"予定の一覧をご確認ください。":"今後の公開予定はありません。")+'</p>';
 const body=controlling?streamingControlContent({home:true,headline,active,candidates,revision,now,viewing,requestId:()=>crypto.randomUUID()}):headline;
 const later=upcoming.filter(s=>s!==first&&!candidates.includes(s)).slice(0,3);
 return '<section class="portal-section mh-stream" id="live-control"><h2>配信スケジュール <small>日本時間</small></h2>'+
  (warning?'<p role="status">'+esc(warning)+'</p>':"")+body+
  '<div class="mh-links">'+(canPublish?'<a href="/schedule#mx-schedule-new">＋ 予定を登録</a>':"")+(canRepeat?'<a href="/schedule/recurring">定時設定</a>':"")+'<a href="/schedule">配信管理 ›</a></div>'+
  (later.length?'<h3>このあとの予定</h3><ul>'+later.map(s=>'<li><strong>'+time(s)+'</strong> · '+label(s)+'<br>'+title(s)+'</li>').join("")+'</ul>':"")+'</section>';
}
