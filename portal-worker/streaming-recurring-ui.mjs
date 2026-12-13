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
function formHtml(r,today){
 const input=(name,type,value,extra="")=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'>';
 return '<form method="post" action="/schedule/recurring/save">'+input("id","hidden",r.id||"")+input("revision","hidden",r.revision||0)+'<label>配信タイトル'+input("title","text",r.title||"定時配信",'maxlength="150" required')+'</label><fieldset><legend>配信曜日（複数選択）</legend>'+[1,2,3,4,5,6,0].map(d=>'<label><input type="checkbox" name="weekday" value="'+d+'"'+((r.weekdays||[]).includes(d)?" checked":"")+'> '+dayNames[d]+'曜</label>').join("")+'</fieldset><label>開始時刻（JST）'+input("start_time","time",r.startTime||"23:00","required")+'</label><label>配信時間（分）'+input("duration","number",r.durationMinutes||60,'min="15" max="1440" step="1" required')+'</label><label>適用開始日'+input("valid_from","date",r.validFrom||today,"required")+'</label><label>適用終了日（任意）'+input("valid_until","date",r.validUntil||"")+'</label><label>自動生成設定<select name="enabled"><option value="1"'+(r.enabled!==false?" selected":"")+'>有効</option><option value="0"'+(r.enabled===false?" selected":"")+'>無効</option></select></label><label><input type="checkbox" name="confirm" value="yes" required>設定内容を確認しました</label><button>定時配信設定を保存</button></form>';
}
export function recurringExceptionFormInput(form){
 const ruleId=single(form,"rule_id"),date=single(form,"date"),revision=single(form,"exception_revision"),action=single(form,"exception_action");
 if(!/^(?:0|[1-9][0-9]{0,14})$/.test(revision)||!["skip","restore"].includes(action)||single(form,"confirm")!=="yes")throw Error("Invalid exception form");
 return {ruleId,date,expectedRevision:Number(revision),skipped:action==="skip"};
}
function exceptionHtml(rule,exceptions,today){
 const fields=(date,revision,action)=>'<input type="hidden" name="rule_id" value="'+esc(rule.id)+'"><input type="hidden" name="exception_revision" value="'+revision+'"><input type="hidden" name="exception_action" value="'+action+'">'+(date?'<input type="hidden" name="date" value="'+esc(date)+'">':'<label>除外日<input type="date" name="date" min="'+esc(today)+'" required></label>')+'<label><input type="checkbox" name="confirm" value="yes" required>自動生成の設定変更を確認しました</label><button>'+(action==="skip"?"この日を除外":"除外を解除")+'</button>';
 const wrap=body=>'<form method="post" action="/schedule/recurring/exception">'+body+'</form>';
 return '<details><summary>例外日を管理</summary><p>今後の自動生成のみを変更します。公開済み予定は自動で変更・削除しません。</p>'+wrap(fields("",0,"skip"))+exceptions.filter(e=>e.ruleId===rule.id).map(e=>'<p>'+esc(e.date)+' / '+(e.skipped?"除外中":"生成可能")+'</p>'+wrap(fields(e.date,e.revision,e.skipped?"restore":"skip"))).join("")+'</details>';
}
export function recurringRulePageContent(rules,today,exceptions=[]){
 return '<p><a href="/schedule">配信予定に戻る</a></p><div class="portal-hero"><small>REGULAR STREAMING</small><h2>定時配信管理</h2><p>日本時間で設定します。現段階では設定の保存のみで、配信予定の公開は行いません。</p></div><h2>登録済みの定時配信</h2>'+(rules.map(r=>'<article><strong>'+esc(r.title)+'</strong><p>'+esc(r.weekdays.map(d=>dayNames[d]).join("・"))+'曜 '+esc(r.startTime)+' / '+esc(r.durationMinutes)+'分 / '+(r.enabled?"有効":"無効")+'</p><details><summary>設定変更</summary>'+formHtml(r,today)+'</details>'+(exceptions===null?"":exceptionHtml(r,exceptions,today))+'</article>').join("")||"<p>登録はありません。</p>")+'<h2>新規設定</h2>'+(rules.length<20?formHtml({},today):'<p>登録上限（20件）です。既存設定を編集してください。</p>');
}

export function recurringOccurrencePageContent(rows,revision){
 const field=(name,type,v,attrs="")=>'<input name="'+name+'" type="'+type+'" value="'+esc(v)+'" '+attrs+'>';
 const wrap=(r,action,body)=>'<form method="post" action="/schedule/recurring/occurrence">'+field("id","hidden",r.id)+field("revision","hidden",revision)+field("action","hidden",action)+body+'<label><input type="checkbox" name="confirm" value="yes" required>変更内容を確認しました</label><button>'+(action==="cancel"?"この予定を取り消す":"変更を公開")+'</button></form>';
 return '<h2>自動生成された配信予定</h2><p>個別変更は定時配信の元設定に影響しません。取り消した予定は再生成されません。</p>'+(rows.map(r=>{
  const duration=(Date.parse(r.endDate+"T"+r.endTime+":00+09:00")-Date.parse(r.date+"T"+r.time+":00+09:00"))/60000;
  const body='<label>配信日'+field("date","date",r.date,"required")+'</label><label>開始時刻'+field("time","time",r.time,"required")+'</label><label>配信時間（分）'+field("duration","number",Number.isInteger(duration)&&duration>=15&&duration<=1440?duration:"",'min="15" max="1440" required')+'</label><label>配信タイトル'+field("title","text",r.title,'maxlength="150" required')+'</label>';
  return '<article><strong>'+esc(r.date+" "+r.time+" "+r.title)+'</strong><details><summary>この予定だけ編集</summary>'+wrap(r,"edit",body)+'</details>'+wrap(r,"cancel","")+'</article>';
 }).join("")||"<p>自動生成された今後の予定はありません。</p>");
}
