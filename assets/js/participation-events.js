/* Approved public participation events; no private portal data. */
// Public events use only the approved static dataset, never private D1 master rows.
function publicEventKey(e){const safe=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);return safe(e?.masterId)?"master-"+e.masterId:safe(e?.id)?"entry-"+e.id:"";}
function publicEventImage(e){const safe=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);const valid=(p,folder,id)=>safe(id)&&["png","jpg","webp"].some(ext=>p==="assets/images/"+folder+"/"+id+"."+ext);return valid(e?.image,"events",e?.id)?e.image:valid(e?.masterImage,"event-masters",e?.masterId)?e.masterImage:"";}
function publicEventRemaining(end,now){const delta=Date.parse(end)-now;return Number.isFinite(delta)?Math.max(0,Math.ceil(delta/60000)):0;}
function publicActiveEvents(events,members,now){
 const ids=new Set(members.filter(m=>m?.published===true&&m.isRetired!==true).map(m=>m.id));
 const instant=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)?Date.parse(v):NaN;
 return events.filter(e=>e?.published===true&&ids.has(e.memberId)&&typeof e.title==="string"&&e.title.trim()&&["serious","normal","casual"].includes(e.style)&&publicEventKey(e)&&!e.cancelled&&instant(e.start)<instant(e.end)&&instant(e.end)>now);
}
(async function(){
 const root=document.getElementById("participation-events");if(!root)return;
 const params=new URL(location.href).searchParams,id=params.get("id"),scope=root.dataset.scope,home=scope==="home",schedule=scope==="schedule",eventsPage=scope==="events",selectedEvent=params.get("event")||"";
 const dictionaries={
 ja:["注目の参加イベント","参加イベント・活動実績","開催中・開催予定の参加イベント","ガチ走り","通常参加","ゆる参加","終了","参加予定","参加中","目標","結果","参加のお知らせ","結果のお知らせ","開催期間内の配信予定（イベント配信とは限りません）","イベント詳細"],
 en:["Featured events","Events & achievements","Current & upcoming events","Competitive","Regular","Casual","Ended","Upcoming","In progress","Goal","Result","Participation news","Results news","Streams during the event period (not necessarily event streams)","Event details"],
 ko:["주목할 참가 이벤트","참가 이벤트 및 활동 실적","진행 중 및 예정 이벤트","집중 참가","일반 참가","가벼운 참가","종료","참가 예정","참가 중","목표","결과","참가 소식","결과 소식","이벤트 기간 내 방송 일정 (이벤트 방송이 아닐 수도 있음)","이벤트 상세"],
 "zh-Hant":["焦點參加活動","參加活動與成果","進行中及即將舉行的活動","全力參加","一般參加","輕鬆參加","已結束","預計參加","參加中","目標","結果","參加公告","結果公告","活動期間的直播（不一定為活動直播）","活動詳情"],
 "zh-Hans":["焦点参加活动","参加活动与成果","进行中及即将举行的活动","全力参加","一般参加","轻松参加","已结束","预计参加","参加中","目标","结果","参加公告","结果公告","活动期间的直播（不一定为活动直播）","活动详情"],
 id:["Acara unggulan","Acara & pencapaian","Acara berlangsung & mendatang","Kompetitif","Reguler","Santai","Berakhir","Akan datang","Berlangsung","Target","Hasil","Berita partisipasi","Berita hasil","Jadwal siaran selama acara (belum tentu siaran acara)","Detail acara"],
 th:["กิจกรรมเด่น","กิจกรรมและผลงาน","กิจกรรมที่กำลังจัดและกำลังจะมาถึง","แข่งขันเต็มที่","เข้าร่วมปกติ","เข้าร่วมสบาย ๆ","สิ้นสุด","กำลังจะเข้าร่วม","กำลังเข้าร่วม","เป้าหมาย","ผลลัพธ์","ข่าวการเข้าร่วม","ข่าวผลลัพธ์","ตารางไลฟ์ในช่วงกิจกรรม (อาจไม่ใช่ไลฟ์กิจกรรม)","รายละเอียดกิจกรรม"]};
 const lang=typeof publicLanguage==="string"&&Object.hasOwn(dictionaries,publicLanguage)?publicLanguage:Object.hasOwn(dictionaries,params.get("lang"))?params.get("lang"):"ja";
 const extra={ja:["イベント一覧","イベントを読み込み中…","掲載中のイベントはありません。","イベントを取得できませんでした。","開催終了まで","開催開始まで","日","時間","分","イベント一覧へ戻る","ぽっぽー参加メンバー","公式イベント情報"],en:["Events","Loading events…","No current or upcoming events.","Could not load events.","Ends in","Starts in","d","h","min","Back to events","Poppoo participants","Official event information"],ko:["이벤트 목록","이벤트 불러오는 중…","진행 중이거나 예정된 이벤트가 없습니다.","이벤트를 불러올 수 없습니다.","종료까지","시작까지","일","시간","분","이벤트 목록으로","Poppoo 참가 멤버","공식 이벤트 정보"],"zh-Hant":["活動列表","載入活動中…","目前沒有進行中或即將舉行的活動。","無法載入活動。","距結束","距開始","天","小時","分鐘","返回活動列表","Poppoo 參與成員","官方活動資訊"],"zh-Hans":["活动列表","加载活动中…","目前没有进行中或即将举行的活动。","无法加载活动。","距结束","距开始","天","小时","分钟","返回活动列表","Poppoo 参与成员","官方活动信息"],id:["Acara","Memuat acara…","Tidak ada acara berlangsung atau mendatang.","Gagal memuat acara.","Berakhir dalam","Dimulai dalam","hari","jam","mnt","Kembali ke acara","Peserta Poppoo","Informasi acara resmi"],th:["กิจกรรม","กำลังโหลดกิจกรรม…","ไม่มีกิจกรรมปัจจุบันหรือที่กำลังจะมาถึง","โหลดกิจกรรมไม่ได้","สิ้นสุดใน","เริ่มใน","วัน","ชม.","นาที","กลับไปยังกิจกรรม","สมาชิก Poppoo ที่เข้าร่วม","ข้อมูลกิจกรรมทางการ"]}[lang];
 const pageTitle=document.getElementById("events-page-title"),pageStatus=document.getElementById("events-page-status");
 if(eventsPage){pageTitle.textContent=extra[0];pageStatus.textContent=extra[1];}
 const t=dictionaries[lang],style={serious:t[3],normal:t[4],casual:t[5]};
 const organizerLabels={ja:["アプリ内イベント","外部事務所主催","その他のイベント","主催","外部事務所の主催イベントです。ぽっぽーはメンバーの参加情報をご案内しています。"],en:["In-app event","External agency event","Other event","Organizer","Organized by an external agency; Poppoo is sharing member participation information."],ko:["앱 내 이벤트","외부 소속사 주최","기타 이벤트","주최","외부 소속사가 주최하는 이벤트이며, Poppoo는 멤버의 참가 정보를 안내합니다."],"zh-Hant":["應用程式內活動","外部事務所主辦","其他活動","主辦","此活動由外部事務所主辦，Poppoo 僅提供成員參加資訊。"],"zh-Hans":["应用内活动","外部事务所主办","其他活动","主办","此活动由外部事务所主办，Poppoo 仅提供成员参加信息。"],id:["Acara dalam aplikasi","Acara agensi eksternal","Acara lainnya","Penyelenggara","Acara diselenggarakan oleh agensi eksternal; Poppoo membagikan informasi partisipasi anggota."],th:["กิจกรรมในแอป","กิจกรรมของต้นสังกัดภายนอก","กิจกรรมอื่น ๆ","ผู้จัด","กิจกรรมจัดโดยต้นสังกัดภายนอก Poppoo เพียงแจ้งข้อมูลการเข้าร่วมของสมาชิก"]};
 const ol=organizerLabels[lang],kinds={app:ol[0],agency:ol[1],other:ol[2]};
 const get=async p=>{const r=await fetch(p,{cache:"no-cache"});if(!r.ok)throw Error("dataset unavailable");const v=await r.json();if(!Array.isArray(v))throw Error("invalid dataset");return v;};
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const localLink=(path,key,val)=>{const p=new URLSearchParams();if(key)p.set(key,val);if(lang!=="ja")p.set("lang",lang);return path+(p.size?"?"+p.toString():"");};
 const safeHttps=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return "";}};
 let membersForSchedule=[];
 const scheduleMatches=(s,e)=>{if(s?.published!==true||typeof s.title!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||!/^\d{2}:\d{2}$/.test(s.time))return false;
 const ids=scheduleParticipants(s,membersForSchedule).filter(p=>!p.guest).map(p=>p.id);const time=Date.parse(s.date+"T"+s.time+":00+09:00");
 return ids.includes(e.memberId)&&Number.isFinite(time)&&time>=Date.parse(e.start)&&time<Date.parse(e.end);};
 try{
 const [events,members,streams]=await Promise.all([get("data/events.json"),get("data/talents.json"),get("data/schedule.json").catch(()=>[])]);
 membersForSchedule=members;
 const registry=new Map(members.filter(m=>m?.published===true&&m.isRetired!==true).map(m=>[m.id,m]));
 const now=Date.now();
 const valid=publicActiveEvents(events,members,now);
 const rank=e=>schedule?(Date.parse(e.start)>now?3:0)+(e.style==="serious"?0:e.style==="normal"?1:2):(e.style==="serious"?0:e.style==="normal"?2:4)+(Date.parse(e.start)>now?1:0);
 const rows=valid.filter(e=>Date.parse(e.end)>now&&(home?e.style==="serious":eventsPage?(!selectedEvent||publicEventKey(e)===selectedEvent):schedule?true:e.memberId===id)).sort((a,b)=>rank(a)-rank(b)||Date.parse(a.start)-Date.parse(b.start)).slice(0,home?6:eventsPage?undefined:50);
 if(!rows.length){if(eventsPage)pageStatus.textContent=extra[2];return;}
 const wrap=node("div","",scope==="member"?"participation-profile-inner":"container"),heading=node("div","","pop-heading");heading.append(node("h2",home?t[0]:t[2]));if(!eventsPage||selectedEvent){const link=node("a",eventsPage?extra[9]:extra[0]+" →","text-link");link.href=localLink("events.html");heading.append(link);}wrap.append(heading);if(eventsPage){pageStatus.textContent="";if(selectedEvent)pageTitle.textContent=rows[0].title;}
 const grid=node("div","","participation-grid");
 const fmt=new Intl.DateTimeFormat(lang==="ja"?"ja-JP":lang,{timeZone:"Asia/Tokyo",year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const clocks=[];const grouped=new Map();
 for(const e of rows){
 const card=node("article","","participation-card"),status=Date.parse(e.start)>now?t[7]:t[8];
 card.dataset.status=Date.parse(e.start)>now?"upcoming":"live";card.dataset.style=e.style;
 const image=publicEventImage(e);if(image){const img=node("img","","participation-image");img.src=image;img.alt=e.title;img.loading="lazy";img.addEventListener("error",()=>img.remove());card.append(img);}
 card.append(node("p",status+" ｜ "+style[e.style],"participation-status"),node("h3",e.title),node("p",fmt.format(new Date(e.start))+" ～ "+fmt.format(new Date(e.end))+" JST","participation-date"));
 const countdown=node("p","","participation-countdown");countdown.setAttribute("aria-live","off");card.append(countdown);clocks.push({e,card,countdown});
 if(!eventsPage||!selectedEvent){const detail=node("a",t[14]+" →","text-link");detail.href=localLink("events.html","event",publicEventKey(e));card.append(detail);}
 if(Object.hasOwn(kinds,e.kind))card.append(node("p",kinds[e.kind],"participation-kind"));
 if(typeof e.organizer==="string"&&e.organizer.trim())card.append(node("p",ol[3]+"： "+e.organizer));
 if(e.kind==="agency")card.append(node("p",ol[4],"participation-date"));
 const m=registry.get(e.memberId),a=node("a",m.name);a.href=localLink("talent.html","id",m.id);card.append(a);
 if(e.goal)card.append(node("p",t[9]+"： "+e.goal));if(e.message)card.append(node("p",e.message));
 for(const [k,label] of [["newsId",t[11]],["resultNewsId",t[12]]])if(typeof e[k]==="string"&&/^[A-Za-z0-9_-]+$/.test(e[k])){const l=node("a",label+" →");l.href=localLink("news-detail.html","id",e[k]);card.append(l);}
 const url=safeHttps(e.url);if(url){const link=node("a",extra[11]+" ↗");link.href=url;link.rel="noopener noreferrer";link.target="_blank";card.append(link);}
 const related=streams.filter(s=>scheduleMatches(s,e)&&Date.parse(s.date+"T"+s.time+":00+09:00")>=now).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 if(related.length){const detail=node("details","","participation-streams"),summary=node("summary",t[13]+" ("+related.length+")"),list=node("ul");for(const s of related.slice(0,5)){const li=node("li"),link=node("a",fmt.format(new Date(s.date+"T"+s.time+":00+09:00"))+" "+s.title);const query=new URLSearchParams({member:e.memberId,day:s.date});if(lang!=="ja")query.set("lang",lang);link.href="schedule.html?"+query.toString()+"#schedule-list";li.append(link);list.append(li);}if(related.length>5){const more=node("a",publicText("配信予定を見る")+" →");more.href=localLink("schedule.html","member",e.memberId)+"#schedule-list";const li=node("li");li.append(more);list.append(li);}detail.append(summary,list);card.append(detail);}
 if(eventsPage&&!selectedEvent){
 const key=publicEventKey(e);let group=grouped.get(key);
 if(!group){group=node("section","","participation-event-group");group.append(node("h3",e.title));const link=node("a",t[14]+" →","text-link");link.href=localLink("events.html","event",key);group.append(link);const membersGrid=node("div","","participation-grid");group.append(membersGrid);grouped.set(key,group);grid.append(group);}
 group.lastElementChild.append(card);
 }else grid.append(card);}
 if(grid.childElementCount)wrap.append(grid);
 root.append(wrap);root.hidden=false;
 const updateClocks=()=>{const current=Date.now();for(const {e,card,countdown} of clocks){if(Date.parse(e.end)<=current){card.remove();continue;}const upcoming=Date.parse(e.start)>current;card.dataset.status=upcoming?"upcoming":"live";card.querySelector(".participation-status").textContent=(upcoming?t[7]:t[8])+" ｜ "+style[e.style];const mins=publicEventRemaining(upcoming?e.start:e.end,current),d=Math.floor(mins/1440),h=Math.floor(mins%1440/60),m=mins%60;countdown.textContent=(upcoming?extra[5]:extra[4])+": "+(d?d+extra[6]+" ":"")+(h?h+extra[7]+" ":"")+m+extra[8];}
 for(const group of grouped.values())if(!group.lastElementChild.childElementCount)group.remove();
 if(!grid.childElementCount){root.hidden=true;if(eventsPage)pageStatus.textContent=extra[2];return false;}return true;};
 if(updateClocks()){const timer=setInterval(()=>{if(!updateClocks())clearInterval(timer);},15000);window.addEventListener("pagehide",()=>clearInterval(timer),{once:true});}
 if(schedule){const jump=document.getElementById("participation-jump");if(jump){jump.querySelector("a").textContent=t[2]+" ↓";jump.hidden=false;}}
 root.dispatchEvent(new Event("participation-events:ready"));
 }catch{if(eventsPage)pageStatus.textContent=extra[3];/* Fail closed on missing public registry/event data. */}
})();
