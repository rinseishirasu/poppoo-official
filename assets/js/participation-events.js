/* Public participation events: only approved records for published members. */
(async function(){
 const root=document.getElementById("participation-events");if(!root)return;
 const id=new URL(location.href).searchParams.get("id"),home=root.dataset.scope==="home";
 const get=async p=>{const r=await fetch(p,{cache:"no-cache"});if(!r.ok)throw Error("dataset unavailable");const v=await r.json();if(!Array.isArray(v))throw Error("invalid dataset");return v;};
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 try{
 const [events,members]=await Promise.all([get("data/events.json"),get("data/talents.json")]);
 const registry=new Map(members.filter(m=>m.published===true).map(m=>[m.id,m]));
 const now=Date.now(),style={serious:"ガチ走り",normal:"通常参加",casual:"ゆる参加"};
 const valid=events.filter(e=>e.published===true&&registry.has(e.memberId)&&typeof e.title==="string"&&Object.hasOwn(style,e.style)&&Number.isFinite(Date.parse(e.start))&&Number.isFinite(Date.parse(e.end))&&Date.parse(e.start)<Date.parse(e.end)&&!e.cancelled);
 const rows=valid.filter(e=>home?e.style==="serious"&&Date.parse(e.end)>now:e.memberId===id).sort((a,b)=>{const rank=e=>Date.parse(e.end)<=now?2:Date.parse(e.start)>now?1:0;return rank(a)-rank(b)||Date.parse(a.start)-Date.parse(b.start);}).slice(0,home?6:50);
 if(!rows.length)return;
 const wrap=node("div","","container"),heading=node("div","","pop-heading");
 heading.append(node("h2",home?"注目の参加イベント":"参加イベント・活動実績"));wrap.append(heading);
 const grid=node("div","","participation-grid");
 const fmt=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 for(const e of rows){
 const card=node("article","","participation-card"),status=Date.parse(e.end)<=now?"終了":Date.parse(e.start)>now?"参加予定":"参加中";
 card.append(node("p",status+" ｜ "+style[e.style],"participation-status"),node("h3",e.title),node("p",fmt.format(new Date(e.start))+" ～ "+fmt.format(new Date(e.end))+" JST","participation-date"));
 const m=registry.get(e.memberId),a=node("a",m.name);a.href="talent.html?id="+encodeURIComponent(m.id);card.append(a);
 if(e.goal)card.append(node("p","目標： "+e.goal));if(e.message)card.append(node("p",e.message));
 if(e.result&&status==="終了")card.append(node("p","結果： "+e.result));
 if(e.newsId&&/^[A-Za-z0-9_-]+$/.test(e.newsId)){const l=node("a","お知らせを見る →");l.href="news-detail.html?id="+encodeURIComponent(e.newsId);card.append(l);}
 grid.append(card);}
 wrap.append(grid);root.append(wrap);root.hidden=false;
 }catch{/* Fail closed: never render incomplete or unapproved records. */}
})();
