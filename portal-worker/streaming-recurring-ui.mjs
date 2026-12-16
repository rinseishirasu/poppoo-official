// LIVE P1c: pure form decoding and rendering, with no publication side effects.
import {normalizeRecurringRule} from "./streaming-recurrence.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const dayNames=["日","月","火","水","木","金","土"];
const single=(form,key)=>{const a=form.getAll(key);if(a.length!==1||typeof a[0]!=="string")throw Error("Invalid form");return a[0];};
export function recurringRuleFormInput(form,memberId){
 const id=single(form,"id"),revision=single(form,"revision"),duration=single(form,"duration"),enabled=single(form,"enabled");
 if(!/^(?:0|[1-9][0-9]{0,14})$/.test(revision)||!/^\d{1,4}$/.test(duration)||!["0","1"].includes(enabled)||single(form,"confirm")!=="yes")throw Error("Invalid form");
 const days=form.getAll("weekday");
 if(days.some(d=>typeof d!=="string"||!/^[0-6]$/.test(d)))throw Error("Invalid weekdays");
 const expectedRevision=Number(revision);
 if(expectedRevision===0&&id!=="")throw Error("Invalid new rule ID");
 const validated=normalizeRecurringRule({id:expectedRevision===0?"00000000-0000-4000-8000-000000000000":id,memberId,weekdays:days.map(Number),startTime:single(form,"start_time"),durationMinutes:Number(duration),title:single(form,"title"),enabled:enabled==="1",revision:expectedRevision+1,validFrom:single(form,"valid_from"),validUntil:single(form,"valid_until")||null});
 return {expectedRevision,input:{...validated,id:expectedRevision===0?"":validated.id}};
}
const returnField=inline=>inline?'<input type="hidden" name="returnTo" value="schedule">':"";
function formHtml(r,today,inline){
 const input=(name,type,value,extra="")=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
 return '<form method="post" action="/schedule/recurring/save">'+returnField(inline)+input("id","hidden",r.id||"")+input("revision","hidden",r.revision||0)+'<label>配信タイトル'+input("title","text",r.title||"定時配信",'maxlength="150" required')+'</label><fieldset><legend>配信曜日（複数選択可）</legend><div class="sc-week">'+[1,2,3,4,5,6,0].map(d=>'<label><input type="checkbox" name="weekday" value="'+d+'"'+((r.weekdays||[]).includes(d)?" checked":"")+'> '+dayNames[d]+'曜</label>').join("")+'</div></fieldset><div class="sc-pair"><label>開始時刻（日本時間）'+input("start_time","time",r.startTime||"23:00","required")+'</label><label>配信時間（分）'+input("duration","number",r.durationMinutes||60,'min="15" max="1440" step="1" required')+'</label></div><output class="sc-preview" aria-live="polite"></output><div class="sc-pair"><label>適用開始日'+input("valid_from","date",r.validFrom||today,"required")+'</label><label>適用終了日（任意）'+input("valid_until","date",r.validUntil||"")+'</label></div><label>自動生成設定<select name="enabled"><option value="1"'+(r.enabled!==false?" selected":"")+'>有効（予定を自動生成）</option><option value="0"'+(r.enabled===false?" selected":"")+'>休止（自動生成を停止）</option></select></label><label><input type="checkbox" name="confirm" value="yes" required>設定内容を確認しました</label><button>定時配信設定を保存</button></form>';
}
export function recurringExceptionFormInput(form){
 const ruleId=single(form,"rule_id"),date=single(form,"date"),revision=single(form,"exception_revision"),action=single(form,"exception_action");
 if(!/^(?:0|[1-9][0-9]{0,14})$/.test(revision)||!["skip","restore"].includes(action)||single(form,"confirm")!=="yes")throw Error("Invalid exception form");
 return {ruleId,date,expectedRevision:Number(revision),skipped:action==="skip"};
}
function exceptionHtml(rule,exceptions,today,inline){
 const fields=(date,revision,action)=>'<input type="hidden" name="rule_id" value="'+esc(rule.id)+'"><input type="hidden" name="exception_revision" value="'+revision+'"><input type="hidden" name="exception_action" value="'+action+'">'+(date?'<input type="hidden" name="date" value="'+esc(date)+'">':'<label>除外日<input type="date" name="date" min="'+esc(today)+'" required></label>')+'<label><input type="checkbox" name="confirm" value="yes" required>自動生成の設定変更を確認しました</label><button>'+(action==="skip"?"この日を除外":"除外を解除")+'</button>';
 const wrap=body=>'<form method="post" action="/schedule/recurring/exception">'+returnField(inline)+body+'</form>';
 return '<details><summary>例外日を管理 · お休みの設定</summary><p>指定した日の自動生成をスキップします。公開済みの枠は<a href="/schedule#mx-schedule-list">配信予定</a>で個別に取り消してください。</p>'+wrap(fields("",0,"skip"))+exceptions.filter(e=>e.ruleId===rule.id).map(e=>'<p>'+esc(e.date)+' / '+(e.skipped?"除外中":"生成可能")+'</p>'+wrap(fields(e.date,e.revision,e.skipped?"restore":"skip"))).join("")+'</details>';
}
export function recurringRulePageContent(rules,today,exceptions=[],auto=false,inline=false){
 const count=rules.length;
 const nav='<nav class="sc-nav" aria-label="定時設定の操作">'+(inline?'<a href="/schedule/recurring">定時設定だけを開く</a>':'<a href="/schedule#mx-schedule-list">配信予定</a>')+'<a href="#sc-rules">登録済み '+count+'件</a>'+(count<20?'<a href="#sc-new">＋ 定時枠を追加</a>':"")+'</nav>';
 const info=auto?"自動公開は有効です。条件を満たす今後14日分の予定を定期処理で作成します。":"自動公開は停止中です。設定を保存しても配信予定は公開されません。";
 const cards=rules.map(r=>{
  const state=!r.enabled?"休止中":r.validUntil&&r.validUntil<today?"期間終了":r.validFrom>today?"開始前":"有効";
  const days=[1,2,3,4,5,6,0].filter(d=>r.weekdays.includes(d)).map(d=>dayNames[d]).join("・");
  const minutes=Number(r.startTime.slice(0,2))*60+Number(r.startTime.slice(3))+r.durationMinutes;
  const end=(minutes>=1440?"翌日 ":"")+String(Math.floor(minutes/60)%24).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
  return '<article class="sc-card"><span class="portal-tag">'+state+'</span> <strong>毎週 '+esc(days)+'</strong><p class="sc-clock">'+esc(r.startTime)+' 〜 '+esc(end)+'</p><h3>'+esc(r.title)+'</h3><p>'+esc(r.validFrom)+' 〜 '+esc(r.validUntil||"期限なし")+'</p><details><summary>設定変更・休止</summary>'+formHtml(r,today,inline)+'</details>'+(exceptions===null?"":exceptionHtml(r,exceptions,today,inline))+'</article>';
 }).join("");
 return '<div class="sc-work">'+nav+'<h2>定時配信管理</h2><p class="portal-notice">'+info+' 時刻はすべて日本時間です。</p><p>曜日や時刻の変更は次の生成分から適用されます。公開済みの予定を変更する場合は、配信予定で対象の枠を開いてください。</p><div class="'+(inline?"sc-inline-grid":"sc-grid")+'"><section id="sc-rules"><h2>登録済みの定時配信 <small>'+count+' / 20</small></h2>'+(cards||'<p>定時枠はまだありません。曜日と開始時刻を指定して登録できます。</p>')+'</section><section id="sc-new" class="portal-section"><h2>新規設定</h2>'+(count<20?formHtml({},today,inline):'<p>登録上限（20件）です。既存設定を編集してください。</p>')+'</section></div></div>';
}

export function recurringOccurrencePageContent(rows,revision,compact=false){
 const field=(name,type,v,attrs="")=>'<input name="'+name+'" type="'+type+'" value="'+esc(v)+'" '+attrs+'>';
 const wrap=(r,action,body)=>'<form method="post" action="/schedule/recurring/occurrence">'+field("id","hidden",r.id)+field("revision","hidden",revision)+field("action","hidden",action)+body+'<label><input type="checkbox" name="confirm" value="yes" required>変更内容を確認しました</label><button>'+(action==="cancel"?"この予定を取り消す":"変更を公開")+'</button></form>';
 return (compact?"":'<h2>自動生成された配信予定</h2><p>個別変更は定時配信の元設定に影響しません。取り消した予定は再生成されません。</p>')+(rows.map(r=>{
  const duration=(Date.parse(r.endDate+"T"+r.endTime+":00+09:00")-Date.parse(r.date+"T"+r.time+":00+09:00"))/60000;
  const body='<label>配信日'+field("date","date",r.date,"required")+'</label><div class="sc-pair"><label>開始時刻'+field("time","time",r.time,"required")+'</label><label>配信時間（分）'+field("duration","number",Number.isInteger(duration)&&duration>=15&&duration<=1440?duration:"",'min="15" max="1440" required')+'</label></div><output class="sc-preview" aria-live="polite"></output><label>配信タイトル'+field("title","text",r.title,'maxlength="150" required')+'</label>';
  const actions='<details><summary>この予定だけ編集</summary><p>ほかの定時枠には影響しません。</p>'+wrap(r,"edit",body)+'</details><details class="sc-danger"><summary>この予定だけ取り消す</summary><p>取り消した予定は再生成されません。</p>'+wrap(r,"cancel","")+'</details>';
  return compact?actions:'<article><strong>'+esc(r.date+" "+r.time+" "+r.title)+'</strong>'+actions+'</article>';
 }).join("")||"<p>自動生成された今後の予定はありません。</p>");
}
