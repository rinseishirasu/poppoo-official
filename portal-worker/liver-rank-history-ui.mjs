// LR06: server-rendered accessible ordinal rank chart and history; no public or external chart service.
import {RANKS} from "./liver-rank-model.mjs";
import {summarizeRankHistory} from "./liver-rank-history.mjs";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=t=>new Date(t).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false});
const date=t=>new Date(t+9*3600000).toISOString().slice(0,10);
const label=r=>r===null?"未登録":r==="inactive"?"未参加":r;
const kinds={registration:"初回・参加登録",confirmation:"本人確認",promotion:"ランクアップ",demotion:"ランクダウン",unchanged:"変更なし",inactive:"未参加へ変更",correction:"代理訂正"};
function chart(points){
 // Ordinal axis, equal spacing by observation (not elapsed time). Break line across inactive periods.
 const recent=points.slice(-20);
 if(!recent.some(p=>p.rank!==null))return "<p>本人確認済みのランクが登録されると推移を表示します。</p>";
 const x=i=>60+i*500/Math.max(1,recent.length-1),y=r=>20+(8-RANKS.indexOf(r))*24;
 const axes=RANKS.slice().reverse().map(r=>'<text x="10" y="'+(y(r)+4)+'" fill="currentColor" font-size="12">'+r+'</text><path d="M40 '+y(r)+' H575" stroke="currentColor" opacity=".13" fill="none"/>').join("");
 let path="",marks="",previous=null;
 recent.forEach((p,i)=>{
  if(p.rank===null){previous=null;return;}
  const a=x(i),b=y(p.rank);
  if(previous)path+="M"+previous[0]+" "+previous[1]+" H"+a+" V"+b+" ";
  marks+='<circle cx="'+a+'" cy="'+b+'" r="4" fill="#337fc4" stroke="currentColor" stroke-width=".5"><title>'+esc(date(p.at)+" "+p.rank)+'</title></circle>';
  previous=[a,b];
 });
 const first=recent[0],last=recent[recent.length-1];
 return '<figure style="margin:0"><svg role="img" aria-label="本人確認済みランクの推移。詳細は下の履歴を参照" viewBox="0 0 590 245" width="100%" xmlns="http://www.w3.org/2000/svg">'+axes+'<path d="'+path+'" fill="none" stroke="#337fc4" stroke-width="2.5"/>'+marks+'<text x="60" y="236" fill="currentColor" font-size="11">'+esc(date(first.at))+'</text>'+(recent.length>1?'<text x="560" y="236" text-anchor="end" fill="currentColor" font-size="11">'+esc(date(last.at))+'</text>':"")+'</svg><figcaption>直近'+recent.length+'件の本人確認記録（確認順・等間隔）。代理訂正は本人確認までグラフに反映しません。ランク未参加の期間は線をつなぎません。</figcaption></figure>';
}
export function rankHistoryContent(history){
 const s=summarizeRankHistory(history);
 const render=r=>'<li><strong>'+esc(kinds[r.kind])+'：'+esc(r.kind==="promotion"||r.kind==="demotion"||r.kind==="correction"?label(r.previous)+" → "+label(r.rank):label(r.rank))+'</strong><p><small>'+esc(fmt(r.recordedAt))+' JST'+(r.action==="manager_correction"?" ／ 担当マネージャー":r.action==="admin_correction"?" ／ 管理者":" ／ 本人")+'</small></p>'+(r.reason?'<p>訂正理由：'+esc(r.reason)+'</p>':"")+'</li>';
 const changes=s.events.filter(r=>r.kind!=="unchanged").reverse();
 const unchanged=s.events.filter(r=>r.kind==="unchanged").reverse();
 const list=(rows,empty)=>rows.length?'<ol>'+rows.slice(0,50).map(render).join("")+'</ol>'+(rows.length>50?'<p>最新50件を表示しています。</p>':""):'<p>'+empty+'</p>';
 return '<section class="portal-section" id="rank-history"><h2>ランク推移・確認履歴</h2><div class="portal-metrics"><div class="portal-metric"><small>記録上の最高ランク（本人確認）</small><strong>'+esc(s.highest??"未登録")+'</strong></div><div class="portal-metric"><small>最新の本人確認ランク</small><strong>'+esc(label(s.latestConfirmed?.rank??null))+'</strong></div></div>'+(s.truncated?'<p>直近1000記録内の集計です。過去の全期間を保証しません。</p>':"")+chart(s.points)+'<h3>ランク変更・訂正履歴</h3>'+list(changes,"変更履歴はありません。")+'<details><summary>変更なしの確認履歴（'+unchanged.length+'件）</summary>'+list(unchanged,"確認履歴はありません。")+'</details><p><small>ポータルへの記録日時を表示しています。REALITY上の実際の変動日時を示すものではありません。</small></p></section>';
}
export const historyUnavailable='<section class="portal-section" id="rank-history"><h2>ランク推移・確認履歴</h2><p>履歴を取得できませんでした。</p></section>';
