import {normalizeRealityStreamUrl} from "./reality-stream-url.mjs";
// Server-rendered forms; the Worker page wrapper supplies CSRF tokens.
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hidden=(name,value)=>'<input type="hidden" name="'+esc(name)+'" value="'+esc(value)+'">';
export function streamingControlContent({active,candidates,revision,requestId,now,viewing=null,home=false,headline=""}){
 const form=(action,fields,label,extra="")=>'<form method="post" action="/schedule/live/'+action+'">'+Object.entries({...fields,requestId:requestId(),returnTo:home?"home":"schedule"}).map(([k,v])=>hidden(k,v)).join("")+extra+'<button>'+esc(label)+'</button></form>';
 let body="";
 if(active){
  const fields={id:active.scheduleId,expectedRevision:active.revision,revision};
  body=(home?'<strong class="mh-onair" role="status">配信中 · Now Streaming（本人申告）</strong>'+headline:'<p role="status"><strong>Now Streaming（本人申告）</strong></p>'+headline)+'<p>状態の有効期限：'+esc(new Date(active.expiresAt).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo"}))+' JST</p>'+form("extend",fields,"配信状態を延長する",'<label>延長時間<select name="minutes"><option value="30">30分</option><option value="60">1時間</option><option value="120">2時間</option></select></label>')+form("end",fields,"配信を終了する",'<label><input type="checkbox" name="confirm" value="yes" required>配信終了を確認しました</label>');
  if(viewing){
   viewing={...viewing,url:normalizeRealityStreamUrl(viewing.url)};
   const linkFields={id:active.scheduleId,sessionRevision:active.revision,urlRevision:viewing.revision};
   const input='<label>REALITY配信視聴URL<input type="url" name="url" maxlength="500" placeholder="https://reality.app/viewer/..." value="'+esc(viewing.url||"")+'" required></label>';
   body+='<h3>視聴URL管理</h3>'+(viewing.url?'<a class="mh-watch" href="'+esc(viewing.url)+'" target="_blank" rel="noopener noreferrer">REALITYで視聴する ↗</a>':'<p>REALITYの配信共有URLを登録すると、視聴リンクが有効になります。</p>')+form("url",linkFields,"視聴URLを保存する",input)+(viewing.url?form("url",{...linkFields,url:""},"視聴URLを削除する"):"");
  }else body+='<p>視聴URL管理は現在利用できません。</p>';
 }else{
  body=(home?headline:'<p>開始予定の60分前から、終了予定時刻まで配信を開始できます。</p>')+candidates.map(s=>'<article>'+(home&&s===candidates[0]?"":'<strong>'+esc(s.date+" "+s.time+" "+s.title)+'</strong>')+form("start",{id:s.id,expectedRevision:0,revision},"配信を開始する")+'</article>').join("")+form("adhoc",{},"ゲリラ配信を開始する");
 }
 if(home)return body+'<small>配信開始は本人申告です。REALITYの配信状況とは連動しません。</small>';
 return '<section id="live-control" class="portal-section mh-stream"><h2>配信操作</h2>'+body+'<p>配信中の表示は本人申告です。REALITYの配信状況とは連動しません。</p></section>';
}
