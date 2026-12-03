/* Approved public participation events; no private portal data. */
(async function(){
 const root=document.getElementById("participation-events");if(!root)return;
 const params=new URL(location.href).searchParams,id=params.get("id"),scope=root.dataset.scope,home=scope==="home",schedule=scope==="schedule";
 const dictionaries={
 ja:["注目の参加イベント","参加イベント・活動実績","開催中・開催予定の参加イベント","ガチ走り","通常参加","ゆる参加","終了","参加予定","参加中","目標","結果","参加のお知らせ","結果のお知らせ","開催期間内の配信予定（イベント配信とは限りません）","イベント詳細"],
 en:["Featured events","Events & achievements","Current & upcoming events","Competitive","Regular","Casual","Ended","Upcoming","In progress","Goal","Result","Participation news","Results news","Streams during the event period (not necessarily event streams)","Event details"],
 ko:["주목할 참가 이벤트","참가 이벤트 및 활동 실적","진행 중 및 예정 이벤트","집중 참가","일반 참가","가벼운 참가","종료","참가 예정","참가 중","목표","결과","참가 소식","결과 소식","이벤트 기간 내 방송 일정 (이벤트 방송이 아닐 수도 있음)","이벤트 상세"],
 "zh-Hant":["焦點參加活動","參加活動與成果","進行中及即將舉行的活動","全力參加","一般參加","輕鬆參加","已結束","預計參加","參加中","目標","結果","參加公告","結果公告","活動期間的直播（不一定為活動直播）","活動詳情"],
 "zh-Hans":["焦点参加活动","参加活动与成果","进行中及即将举行的活动","全力参加","一般参加","轻松参加","已结束","预计参加","参加中","目标","结果","参加公告","结果公告","活动期间的直播（不一定为活动直播）","活动详情"],
 id:["Acara unggulan","Acara & pencapaian","Acara berlangsung & mendatang","Kompetitif","Reguler","Santai","Berakhir","Akan datang","Berlangsung","Target","Hasil","Berita partisipasi","Berita hasil","Jadwal siaran selama acara (belum tentu siaran acara)","Detail acara"],
 th:["กิจกรรมเด่น","กิจกรรมและผลงาน","กิจกรรมที่กำลังจัดและกำลังจะมาถึง","แข่งขันเต็มที่","เข้าร่วมปกติ","เข้าร่วมสบาย ๆ","สิ้นสุด","กำลังจะเข้าร่วม","กำลังเข้าร่วม","เป้าหมาย","ผลลัพธ์","ข่าวการเข้าร่วม","ข่าวผลลัพธ์","ตารางไลฟ์ในช่วงกิจกรรม (อาจไม่ใช่ไลฟ์กิจกรรม)","รายละเอียดกิจกรรม"]};
 const lang=typeof publicLanguage==="string"&&Object.hasOwn(dictionaries,publicLanguage)?publicLanguage:Object.hasOwn(dictionaries,params.get("lang"))?params.get("lang"):"ja";
 const t=dictionaries[lang],style={serious:t[3],normal:t[4],casual:t[5]};
 const organizerLabels={ja:["アプリ内イベント","外部事務所主催","その他のイベント","主催","外部事務所の主催イベントです。ぽっぽーはメンバーの参加情報をご案内しています。"],en:["In-app event","External agency event","Other event","Organizer","Organized by an external agency; Poppoo is sharing member participation information."],ko:["앱 내 이벤트","외부 소속사 주최","기타 이벤트","주최","외부 소속사가 주최하는 이벤트이며, Poppoo는 멤버의 참가 정보를 안내합니다."],"zh-Hant":["應用程式內活動","外部事務所主辦","其他活動","主辦","此活動由外部事務所主辦，Poppoo 僅提供成員參加資訊。"],"zh-Hans":["应用内活动","外部事务所主办","其他活动","主办","此活动由外部事务所主办，Poppoo 仅提供成员参加信息。"],id:["Acara dalam aplikasi","Acara agensi eksternal","Acara lainnya","Penyelenggara","Acara diselenggarakan oleh agensi eksternal; Poppoo membagikan informasi partisipasi anggota."],th:["กิจกรรมในแอป","กิจกรรมของต้นสังกัดภายนอก","กิจกรรมอื่น ๆ","ผู้จัด","กิจกรรมจัดโดยต้นสังกัดภายนอก Poppoo เพียงแจ้งข้อมูลการเข้าร่วมของสมาชิก"]};
 const ol=organizerLabels[lang],kinds={app:ol[0],agency:ol[1],other:ol[2]};
 const get=async p=>{const r=await fetch(p,{cache:"no-cache"});if(!r.ok)throw Error("dataset unavailable");const v=await r.json();if(!Array.isArray(v))throw Error("invalid dataset");return v;};
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const localLink=(path,key,val)=>{const p=new URLSearchParams();if(key)p.set(key,val);if(lang!=="ja")p.set("lang",lang);return path+(p.size?"?"+p.toString():"");};
 const safeHttps=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}};
 const scheduleMatches=(s,e)=>{if(s?.published!==true||typeof s.title!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||!/^\d{2}:\d{2}$/.test(s.time))return false;
 const ids=Array.isArray(s.memberIds)?s.memberIds:[s.memberId];const time=Date.parse(s.date+"T"+s.time+":00+09:00");
 return ids.includes(e.memberId)&&Number.isFinite(time)&&time>=Date.parse(e.start)&&time<Date.parse(e.end);};
 try{
 const [events,members,streams]=await Promise.all([get("data/events.json"),get("data/talents.json"),get("data/schedule.json").catch(()=>[])]);
 const registry=new Map(members.filter(m=>m.published===true).map(m=>[m.id,m]));
 const now=Date.now();
 const valid=events.filter(e=>e.published===true&&registry.has(e.memberId)&&typeof e.title==="string"&&Object.hasOwn(style,e.style)&&Number.isFinite(Date.parse(e.start))&&Number.isFinite(Date.parse(e.end))&&Date.parse(e.start)<Date.parse(e.end)&&!e.cancelled);
 const rank=e=>Date.parse(e.end)<=now?6:(e.style==="serious"?0:e.style==="normal"?2:4)+(Date.parse(e.start)>now?1:0);
 const order=(a,b)=>rank(a)-rank(b)||(rank(a)===6?Date.parse(b.end)-Date.parse(a.end):Date.parse(a.start)-Date.parse(b.start));
 const norm=v=>String(v||"").normalize("NFKC").trim().toLowerCase().replace(/\s+/gu,"");
 const key=e=>JSON.stringify([norm(e.title),e.kind,norm(e.organizer||(e.kind==="app"?"REALITY":"")),new Date(e.start).toISOString(),new Date(e.end).toISOString()]);
 const groups=new Map();
 for(const e of valid.filter(e=>scope==="member"?e.memberId===id:Date.parse(e.end)>now).sort(order)){
 const k=scope==="member"?e.id:key(e);
 if(!groups.has(k))groups.set(k,[]);
 const g=groups.get(k);if(!g.some(x=>x.memberId===e.memberId))g.push(e);
 }
 const rows=[...groups.values()].filter(g=>!home||g.some(e=>e.style==="serious")).sort((a,b)=>order(a[0],b[0])).slice(0,home?6:50);
 if(!rows.length)return;
 const wrap=node("div","",scope==="member"?"participation-profile-inner":"container"),heading=node("div","","pop-heading");heading.append(node("h2",home?t[0]:schedule?t[2]:t[1]));wrap.append(heading);
 const grid=node("div","","participation-grid"),history=node("div","","participation-grid");
 const historyLabel={ja:"終了済みイベント・活動実績",en:"Past events & results",ko:"종료된 이벤트 및 결과","zh-Hant":"已結束活動與成果","zh-Hans":"已结束活动与成果",id:"Acara selesai & hasil",th:"กิจกรรมที่ผ่านมาและผลลัพธ์"};
 const memberLabel={ja:"参加メンバー",en:"Participants",ko:"참가 멤버","zh-Hant":"參加成員","zh-Hans":"参加成员",id:"Peserta",th:"สมาชิกที่เข้าร่วม"};
 const fmt=new Intl.DateTimeFormat(lang==="ja"?"ja-JP":lang,{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 for(const group of rows){
 const e=group.find(x=>typeof x.masterId==="string"&&/^[a-f0-9-]{36}$/.test(x.masterId))||group[0],card=node("article","","participation-card"),ended=Date.parse(e.end)<=now,status=ended?t[6]:Date.parse(e.start)>now?t[7]:t[8];
 card.dataset.status=ended?"ended":Date.parse(e.start)>now?"upcoming":"live";card.dataset.style=group[0].style;
 card.append(node("p",status+(scope==="member"?" ｜ "+style[e.style]:""),"participation-status"),node("h3",e.title),node("p",fmt.format(new Date(e.start))+" ～ "+fmt.format(new Date(e.end))+" JST","participation-date"));
 if(Object.hasOwn(kinds,e.kind))card.append(node("p",kinds[e.kind],"participation-kind"));
 if(typeof e.organizer==="string"&&e.organizer.trim())card.append(node("p",ol[3]+"： "+e.organizer));
 if(e.kind==="agency")card.append(node("p",ol[4],"participation-date"));
 const url=safeHttps(e.url);if(url){const link=node("a",t[14]+" ↗");link.href=url;link.rel="noopener noreferrer";link.target="_blank";card.append(link);}
 const shared=group.find(p=>typeof p.masterImage==="string"&&typeof p.masterId==="string"&&/^[a-f0-9-]{36}$/.test(p.masterId)&&["png","jpg","webp"].some(ext=>p.masterImage==="assets/images/event-masters/"+p.masterId+"."+ext));
 if(shared){const img=node("img","","participation-image");img.src=shared.masterImage;img.alt=e.title;img.loading="lazy";img.addEventListener("error",()=>img.remove());card.append(img);}
 if(scope!=="member")card.append(node("p",memberLabel[lang]+" ("+group.length+")","participation-member-count"));
 for(const p of group){
 const participant=node("div","","participation-person"),m=registry.get(p.memberId),link=node("a",m.name);link.href=localLink("talent.html","id",m.id);participant.append(link);
 if(scope!=="member")participant.append(node("p",style[p.style],"participation-status"));
 if(typeof p.image==="string"&&/^[a-f0-9-]{36}$/.test(p.id)&&["png","jpg","webp"].some(ext=>p.image==="assets/images/events/"+p.id+"."+ext)){const img=node("img","","participation-image");img.src=p.image;img.alt=p.title;img.loading="lazy";img.addEventListener("error",()=>img.remove());participant.append(img);}
 if(p.goal)participant.append(node("p",t[9]+"： "+p.goal));if(p.message)participant.append(node("p",p.message));
 if(p.result&&ended)participant.append(node("p",t[10]+"： "+p.result));
 for(const [k,label] of [["newsId",t[11]],["resultNewsId",t[12]]])if(typeof p[k]==="string"&&/^[A-Za-z0-9_-]+$/.test(p[k])){const l=node("a",label+" →");l.href=localLink("news-detail.html","id",p[k]);participant.append(l);}
 const related=streams.filter(s=>scheduleMatches(s,p)&&Date.parse(s.date+"T"+s.time+":00+09:00")>=now).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,5);
 if(related.length){const detail=node("details","","participation-streams"),summary=node("summary",t[13]+" ("+related.length+")"),list=node("ul");for(const s of related)list.append(node("li",fmt.format(new Date(s.date+"T"+s.time+":00+09:00"))+" "+s.title));detail.append(summary,list);participant.append(detail);}
 card.append(participant);}
 (ended?history:grid).append(card);}
 if(grid.childElementCount)wrap.append(grid);
 if(history.childElementCount){if(grid.childElementCount)wrap.append(node("h3",historyLabel[lang],"participation-history-title"));wrap.append(history);}
 root.append(wrap);root.hidden=false;
 root.dispatchEvent(new Event("participation-events:ready"));
 }catch{/* Fail closed on missing public registry/event data. */}
})();
