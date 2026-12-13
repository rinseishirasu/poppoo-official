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
export function recurringRulePageContent(rules,today){
 return '<p><a href="/schedule">配信予定に戻る</a></p><div class="portal-hero"><small>REGULAR STREAMING</small><h2>定時配信管理</h2><p>日本時間で設定します。現段階では設定の保存のみで、配信予定の公開は行いません。</p></div><h2>登録済みの定時配信</h2>'+(rules.map(r=>'<article><strong>'+esc(r.title)+'</strong><p>'+esc(r.weekdays.map(d=>dayNames[d]).join("・"))+'曜 '+esc(r.startTime)+' / '+esc(r.durationMinutes)+'分 / '+(r.enabled?"有効":"無効")+'</p><details><summary>設定変更</summary>'+formHtml(r,today)+'</details></article>').join("")||"<p>登録はありません。</p>")+'<h2>新規設定</h2>'+(rules.length<20?formHtml({},today):'<p>登録上限（20件）です。既存設定を編集してください。</p>');
}
