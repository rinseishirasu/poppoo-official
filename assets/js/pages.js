(async()=>{
 const [talents,news,schedule]=await Promise.all([
  loadPublicData("data/talents.json"),loadPublicData("data/news.json"),loadPublicData("data/schedule.json")
 ]);
 const unavailable=(el,label,back="")=>{
 if(!el)return;el.replaceChildren();
 const box=document.createElement("div");box.className="empty-state";box.setAttribute("role","status");
 const title=document.createElement("strong");title.textContent=publicFormat("loadFail",publicText(label))??(publicEnglish?"Could not load "+publicText(label)+".":label+"を取得できませんでした。");
 const message=document.createElement("p");message.textContent=publicText("通信状況をご確認のうえ、もう一度お試しください。");
 const retry=document.createElement("button");retry.type="button";retry.className="btn secondary";retry.textContent=publicText("再読み込み");retry.addEventListener("click",()=>location.reload());
 box.append(title,message,retry);
 if(back){const link=document.createElement("a");link.className="text-link";link.href=back;link.textContent=publicText("一覧へ戻る →");const p=document.createElement("p");p.append(link);box.append(p)}
 el.append(box);
 };
 const markUnavailable=(target,kind,label,back="")=>{
 if(!target||!datasetFailed("data/"+kind+".json"))return false;
 unavailable(target,label,back);
 return true;
 };
 const published=a=>(Array.isArray(a)?a:[]).filter(x=>x&&x.published===true);
function validFavoriteIds(value){return [...new Set((Array.isArray(value)?value:[]).filter(id=>typeof id==="string"&&/^[A-Za-z0-9_-]+$/.test(id)))];}
function toggleFavoriteId(ids,id){const clean=validFavoriteIds(ids);if(typeof id!=="string"||!/^[A-Za-z0-9_-]+$/.test(id))return clean;return clean.includes(id)?clean.filter(x=>x!==id):[...clean,id];}
function publicFavoriteMembers(members,ids){const selected=new Set(validFavoriteIds(ids));return orderedMembers(members.filter(t=>t?.published===true&&selected.has(t.id)));}
 // Local-only favorites; never write on page load or in the admin preview.
 const favoriteKey="poppoo-favorites-v1",favoriteEnabled=window.parent===window&&!new URLSearchParams(location.search).has("cmsPreview");
 let favorites=[],favoriteStorageOK=true;
 function readFavorites(){try{const ids=validFavoriteIds(JSON.parse(localStorage.getItem(favoriteKey)||"[]"));favoriteStorageOK=true;return ids}catch{favoriteStorageOK=false;return []}}
 if(favoriteEnabled)favorites=readFavorites();
 const favoriteButton=t=>favoriteEnabled?'<button type="button" class="member-favorite-button" data-favorite-id="'+escapeHtml(t.id)+'" aria-label="'+escapeHtml(t.name)+'をお気に入りに登録・解除" aria-pressed="'+String(favorites.includes(t.id))+'"><span aria-hidden="true">'+(favorites.includes(t.id)?"♥":"♡")+'</span><span>'+(favorites.includes(t.id)?publicText("登録済み"):publicText("お気に入り"))+'</span></button>':"";
 function syncFavoriteButtons(){for(const button of document.querySelectorAll("[data-favorite-id]")){const on=favorites.includes(button.dataset.favoriteId);button.setAttribute("aria-pressed",String(on));button.children[0].textContent=on?"♥":"♡";button.children[1].textContent=on?publicText("登録済み"):publicText("お気に入り")}}
 let refreshFavorites=()=>{};
 function announceFavorite(message){let el=document.getElementById("favorite-feedback");if(!el){el=document.createElement("div");el.id="favorite-feedback";el.className="favorite-feedback";el.setAttribute("role","status");document.body.append(el)}el.textContent=message;el.hidden=false;clearTimeout(announceFavorite.timer);announceFavorite.timer=setTimeout(()=>{el.hidden=true},3500);}
 if(favoriteEnabled){document.addEventListener("click",e=>{const button=e.target.closest("[data-favorite-id]");if(!button)return;const t=published(talents).find(t=>t.id===button.dataset.favoriteId);if(!t)return;const latest=readFavorites();if(!favoriteStorageOK){announceFavorite(publicText("保存情報を読み込めないため変更を中止しました。ブラウザーの保存設定をご確認ください。"));return}const next=toggleFavoriteId(latest,t.id);try{localStorage.setItem(favoriteKey,JSON.stringify(next));favoriteStorageOK=true;favorites=next;syncFavoriteButtons();refreshFavorites();if(!button.isConnected)document.querySelector("#favorite-members-heading")?.focus();announceFavorite(publicFormat(next.includes(t.id)?"favoriteAdd":"favoriteRemove",t.name)??(publicEnglish?(next.includes(t.id)?"Added ":"Removed ")+t.name+(next.includes(t.id)?" to favorites.":" from favorites."):t.name+(next.includes(t.id)?"をお気に入りに登録しました。":"のお気に入り登録を解除しました。")))}catch{favoriteStorageOK=false;announceFavorite(publicText("ブラウザーに保存できませんでした。保存設定をご確認ください。"))}});window.addEventListener("storage",e=>{if(e.key===favoriteKey||e.key===null){favorites=readFavorites();syncFavoriteButtons();refreshFavorites()}});}
 const dateLabel=d=>escapeHtml(publicDateLabel(d));
 const todayJST=scheduleJstDay();
 const validDay=d=>{if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const parsed=new Date(d+"T00:00:00Z");return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===d};
 const updateSummary=(id,kind,value)=>{
  const el=document.getElementById(id);if(!el)return;
  el.textContent=datasetFailed("data/"+kind+".json")?publicText("取得できません"):value;
 };
 updateSummary("home-summary-members","talents",publicCount(published(talents).length,"members"));
 updateSummary("home-summary-today","schedule",publicCount(published(schedule).filter(s=>validDay(s.date)&&s.date===todayJST).length));
 updateSummary("home-summary-news","news",publicCount(published(news).length));

 const safeExternalLink=value=>{try{if(!value)return "";const u=new URL(value,location.href);return ["http:","https:"].includes(u.protocol)?u.href:""}catch{return ""}};
 const memberCategory=t=>isManagementMember(t)?"management":"liver";
 const memberCategoryLabel=t=>memberCategory(t)==="management"?publicText("運営メンバー兼所属ライバー"):memberCategory(t)==="liver"?publicText("所属ライバー"):"";
 const categoryBadge=t=>memberCategory(t)?'<span class="pill member-category-pill '+(memberCategory(t)==="management"?"is-management":"is-liver")+'">'+escapeHtml(memberCategoryLabel(t))+'</span>':"";
 const cohortBadges=t=>{const values=Array.isArray(t.cohort)?t.cohort:(t.cohort?[t.cohort]:[]);return values.filter(Boolean).map(v=>`<span class="pill cohort-pill">${escapeHtml(publicCohort(v))}</span>`).join("")};
 const roleBadges=t=>{const values=Array.isArray(t.roles)?t.roles:(t.roles?[t.roles]:[]);return values.filter(Boolean).map(v=>`<span class="pill role-pill">${escapeHtml(v)}</span>`).join("")};
 const cohorts=t=>Array.isArray(t.cohort)?t.cohort:t.cohort?[t.cohort]:[];
 const roles=t=>(Array.isArray(t.roles)?t.roles:t.roles?[t.roles]:[]).filter(v=>typeof v==="string"&&v.trim());
 const sectionVisible=(t,key)=>!Array.isArray(t.hiddenSections)||!t.hiddenSections.includes(key);
 const publicStatus=t=>sectionVisible(t,"activity")&&typeof t.activityStatus==="string"?t.activityStatus.trim():"";
 const statusLabel=t=>{const value=publicStatus(t);return value?publicText(value):"";};
 const statusBadge=t=>{const value=statusLabel(t);return value?'<span class="pop-member-status activity-tone-'+memberActivityTone(publicStatus(originalPublicRecord(t)))+'">'+escapeHtml(value)+'</span>':"";};
 const newBadge=t=>isNewPublicMember(t,todayJST)?'<span class="pill member-new-pill" aria-label="'+escapeHtml(publicText("新メンバー"))+'">NEW</span>':"";
 const searchText=v=>String(v??"").normalize("NFKC").toLocaleLowerCase("ja-JP").replace(/[ァ-ヶ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-96)).trim();
 const memberSearch=t=>searchText([t.name,publicRenewalProfile(t).nameEn,t.catchphrase,...originalContentText(t,["name","catchphrase",...(sectionVisible(t,"bio")?["bio"]:[]),...(sectionVisible(t,"facts")?["affiliationAgency"]:[]),...(sectionVisible(t,"personality")?["likes"]:[]),...(sectionVisible(t,"activity")?["activityStatus"]:[])]),...cohorts(t),...roles(t),memberCategoryLabel(t),...(sectionVisible(t,"activity")&&Array.isArray(t.tags)?t.tags:[]),sectionVisible(t,"bio")?t.bio:"",sectionVisible(t,"facts")?t.affiliationAgency:"",sectionVisible(t,"personality")?t.likes:"",publicStatus(t)].join(" "));
 const attachMemberFallback=container=>container.querySelectorAll(".pop-member-art img").forEach(img=>{
 const fallback=()=>{if(!img.isConnected)return;const node=document.createElement("span");node.className="pop-member-placeholder";node.setAttribute("aria-hidden","true");node.textContent=img.alt?.slice(0,1)||"P";img.replaceWith(node)};
 img.addEventListener("error",fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback();
 });
 const memberColor=t=>/^#[0-9a-f]{6}$/i.test(t.imageColor||"")?t.imageColor:"#666666";
 let streamingRows=[],streamingModule=null,rankRows=new Map(),rankModule=null;
 const rankSlot=(t,detail=false)=>typeof t?.id==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(t.id)?'<span class="pop-liver-rank-slot" data-rank-member="'+escapeHtml(t.id)+'"'+(detail?' data-rank-detail="true"':'')+' hidden></span>':"";
 const paintRanks=()=>{
  if(!rankModule)return;
  for(const slot of document.querySelectorAll(".pop-liver-rank-slot[data-rank-member]"))rankModule.renderRankSlot(slot,rankRows,{memberId:slot.dataset.rankMember,detail:slot.dataset.rankDetail==="true",language:publicLanguage});
  for(const slot of document.querySelectorAll(".pop-streaming-slot[data-stream-member]")){
   slot.querySelectorAll(".pop-liver-rank").forEach(tag=>tag.remove());
   if(!slot.hidden&&slot.dataset.streamSchedule){const tag=rankModule.createRankBadge(rankRows.get(slot.dataset.streamMember),document,false,publicLanguage);if(tag)slot.append(tag);}
  }
 };
 const streamSlot=(t,tagOnly=false,scheduleId=null)=>typeof t?.id==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(t.id)&&(scheduleId===null||typeof scheduleId==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(scheduleId))?'<div class="pop-streaming-slot" data-stream-member="'+escapeHtml(t.id)+'"'+(scheduleId!==null?' data-stream-schedule="'+escapeHtml(scheduleId)+'"':'')+(tagOnly?' data-stream-tag-only="true"':'')+' hidden></div>':"";
 const scheduleStreamSlot=s=>typeof s.id==="string"&&typeof s.memberId==="string"?streamSlot({id:s.memberId},false,s.id):"";
 const paintAdHocStreaming=()=>{
  const scheduleRoot=document.querySelector("#schedule-list");
  if(!scheduleRoot||!document.querySelector("#schedule-day"))return;
  let section=document.getElementById("pop-adhoc-streaming");
  const rows=streamingRows.filter(r=>r.state==="self-reported"&&/^adhoc-[a-f0-9-]{36}$/.test(r.scheduleId)).filter(r=>published(talents).some(t=>t.id===r.memberId&&t.isRetired!==true));
  if(!rows.length){section?.remove();return;}
  if(!section){section=document.createElement("section");section.id="pop-adhoc-streaming";section.className="pop-ui-panel";scheduleRoot.before(section);}
  section.replaceChildren();
  const title=document.createElement("h2");title.textContent=publicText("現在のゲリラ配信");section.append(title);
  for(const row of rows){
   const t=published(talents).find(t=>t.id===row.memberId);const article=document.createElement("article"),name=document.createElement("a");
   name.href="talent.html?id="+encodeURIComponent(t.id);name.textContent=t.name;article.append(name);
   const slot=document.createElement("div");slot.className="pop-streaming-slot";slot.dataset.streamMember=row.memberId;slot.dataset.streamSchedule=row.scheduleId;streamingModule.renderStreamingSlot(slot,[row],{memberId:row.memberId,scheduleId:row.scheduleId});article.append(slot);section.append(article);
  }
 };
 const paintStreaming=()=>{if(streamingModule){paintAdHocStreaming();for(const slot of document.querySelectorAll(".pop-streaming-slot[data-stream-member]")){streamingModule.renderStreamingSlot(slot,streamingRows,{memberId:slot.dataset.streamMember,scheduleId:slot.dataset.streamSchedule||null,allowWatch:slot.dataset.streamTagOnly!=="true"&&!slot.closest("a")});}}paintRanks();};
 const talentCard=t=>{const src=safeExternalLink(t.iconImage),badges=newBadge(t)+categoryBadge(t)+cohortBadges(t)+roleBadges(t),status=publicStatus(t);return `<article class="card talent-card pop-member-card" style="--member-color:${memberColor(t)}"><a class="pop-member-link" href="talent.html?id=${encodeURIComponent(t.id)}"><div class="talent-art pop-member-art">${src?`<img src="${escapeHtml(src)}" alt="${escapeHtml(t.name)}" loading="lazy">`:`<span class="pop-member-placeholder" aria-hidden="true">${escapeHtml(t.name?.slice(0,1)||"P")}</span>`}<span class="pop-member-arrow" aria-hidden="true">↗</span></div><div class="card-body"><h3>${escapeHtml(t.name)}</h3>${badges?`<div class="talent-badges">${badges}</div>`:""}${statusBadge(t)}${rankSlot(t)}${t.catchphrase?`<p>${escapeHtml(t.catchphrase)}</p>`:""}<span class="pop-member-more">${publicText("プロフィールを見る →")}</span></div></a>${streamSlot(t)}${favoriteButton(t)}</article>`};
 const newsMemberIds=n=>Array.isArray(n.memberIds)?n.memberIds.filter(id=>typeof id==="string"&&id):[];
 const relatedNews=(items,id)=>published(items).filter(n=>newsMemberIds(n).includes(id)).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
 const newsImage=n=>/^assets\/images\/news\/[A-Za-z0-9_-]+\.(png|jpg|webp|gif)$/.test(n.thumbnailImage||"")?n.thumbnailImage:"";
 const newsCard=n=>`<article class="card article-card news-card">${newsImage(n)?`<a class="pop-news-image" href="news-detail.html?id=${encodeURIComponent(n.id)}" aria-label="${escapeHtml(n.title)}"><img src="${escapeHtml(newsImage(n))}" alt="" loading="lazy"></a>`:""}<div class="card-body"><div class="news-meta"><time class="small" datetime="${escapeHtml(n.date||"")}">${dateLabel(n.date)}</time><span class="pill">${escapeHtml(publicText(newsCategory(n.category)))}</span></div><h3>${escapeHtml(n.title)}</h3>${newsExcerpt(n)?`<p>${escapeHtml(newsExcerpt(n))}</p>`:""}<p class="card-action"><a class="text-link" href="news-detail.html?id=${encodeURIComponent(n.id)}">${publicText("記事を読む →")}</a></p></div></article>`;
 const mosaicPlaceholder=t=>'<span class="home-mosaic-placeholder" aria-hidden="true"><span class="home-mosaic-monogram">'+escapeHtml(Array.from(t.name||"P")[0]||"P")+'</span><span class="home-mosaic-placeholder-label">POPPŌ MEMBER</span></span>';
 const mosaicPortrait=t=>{const src=safeExternalLink(t.iconImage);return '<div class="pop-member-art'+(src?'':' home-mosaic-empty')+'">'+(src?'<img src="'+escapeHtml(src)+'" alt="" loading="eager" decoding="async">':mosaicPlaceholder(t))+'</div>'};
 const attachMosaicFallback=(grid,batch)=>{[...grid.querySelectorAll(".home-mosaic-member")].forEach((card,i)=>{const img=card.querySelector("img");if(!img)return;const fail=()=>{if(!img.isConnected)return;const art=img.parentElement;art.classList.add("home-mosaic-empty");art.innerHTML=mosaicPlaceholder(batch[i])};img.addEventListener("error",fail,{once:true});if(img.complete&&!img.naturalWidth)fail()})};
 const heroColors=document.querySelector("#home-member-colors");
 if(heroColors){const colors=[...new Set(published(talents).map(t=>typeof t.imageColor==="string"&&/^#[0-9a-f]{6}$/i.test(t.imageColor)?t.imageColor.toLowerCase():"").filter(Boolean))];heroColors.replaceChildren(...colors.map(color=>{const span=document.createElement("span");span.style.setProperty("--identity-color",color);return span}));heroColors.hidden=!colors.length;}
 const featured=document.querySelector("#home-featured"),heroMemberIds=new Set();
 const home=featured?(await loadPublicData("data/home.json")).find(x=>x?.published===true):null;
 if(home){const set=(selector,value)=>{const el=document.querySelector(selector);if(el&&typeof value==="string"&&value.trim())el.textContent=value};const h=document.querySelector(".pop-hero-copy h1");if(h&&(home.headline1||home.headline2)){const span=h.querySelector("span");if(home.headline1&&h.firstChild?.nodeType===3)h.firstChild.textContent=home.headline1;if(span&&home.headline2)span.textContent=home.headline2}set(".pop-hero-copy p",home.lead);set(".pop-about-grid p",home.aboutText);set(".pop-join h2",home.joinText);if(home.notice?.trim()){const p=document.createElement("p");p.className="container pop-home-notice";p.textContent=home.notice;document.querySelector(".pop-hero").after(p)}}
 const homeMain=document.querySelector("main.renewal-home");
 const homeSettings=homeMain?await loadPublicData("data/settings.json"):[];
 const homeLayout=homeMain?renewalHomeLayout(homeSettings,home):null;
 if(homeMain&&homeLayout){applyRenewalHomeLayout(homeMain,homeLayout);renderRenewalBanners(homeSettings)}
 const homeProjects=document.getElementById("home-projects");
 if(homeProjects&&!homeLayout?.hidden.includes("projects")){
  const rows=publicOfficialProjects(await loadPublicData("data/projects.json"),todayJST).slice(0,4);
  if(rows.length){homeProjects.classList.add("pop-section","home-renewal-section");const wrap=document.createElement("div");wrap.className="container";const head=document.createElement("div");head.className="pop-heading";const title=document.createElement("h2");title.textContent=publicUiText("projects",publicLanguage);const link=document.createElement("a");link.className="home-section-link";link.href="projects.html";link.textContent=publicText("一覧を見る →");head.append(title,link);const grid=document.createElement("div");grid.className="works-grid";grid.append(...rows.map(publicProjectCard));wrap.append(head,grid);homeProjects.replaceChildren(wrap);homeProjects.hidden=false;}
 }
 const homeWorks=document.getElementById("home-contents");
 if(homeWorks&&!homeLayout?.hidden.includes("contents")&&!datasetFailed("data/talents.json")){
  const rows=publicMemberWorks(talents,todayJST).slice(0,4);
  if(rows.length){homeWorks.classList.add("pop-section","home-renewal-section");const wrap=document.createElement("div");wrap.className="container";const head=document.createElement("div");head.className="pop-heading";const title=document.createElement("h2");title.textContent=publicText("作品一覧");const link=document.createElement("a");link.className="home-section-link";link.href="contents.html";link.textContent=publicText("一覧を見る →");head.append(title,link);const grid=document.createElement("div");grid.className="works-grid";grid.append(...rows.map(publicWorkCard));wrap.append(head,grid);homeWorks.replaceChildren(wrap);homeWorks.hidden=false;}
 }
 const todayList=document.getElementById("home-today-list");
 if(todayList){
  const labels=renewalHomeLabels[publicLanguage]||renewalHomeLabels.ja;
  document.getElementById("home-today-title").textContent=labels[0];
  const todayLink=document.getElementById("home-today-link");todayLink.href="schedule.html?period=today";if(publicLanguage!=="ja")todayLink.href=publicLanguageUrl(new URL(todayLink.href),publicLanguage).href;
  if(!markUnavailable(todayList,"schedule","配信予定")&&!markUnavailable(todayList,"talents","参加メンバー情報")){
   const rows=renewalHomeToday(schedule,talents,todayJST);
   if(!rows.length){const p=document.createElement("p");p.className="empty-state";p.textContent=labels[1];todayList.append(p)}
   else for(const s of rows){const card=document.createElement("article");card.className="pop-ui-panel home-today-card"+(scheduleFormat(s)==="collab"?" schedule-is-collab":"");const when=document.createElement("div");when.className="home-today-time";const time=document.createElement("strong");time.textContent=typeof s.time==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time)?s.time:labels[2];const zone=document.createElement("small");zone.textContent=labels[4];when.append(time,zone);const info=document.createElement("div"),title=document.createElement("h3");title.textContent=s.title||labels[3];const names=document.createElement("p");names.textContent=scheduleParticipants(s,talents).map(p=>p.name).filter(Boolean).join(" / ");info.append(title,names);if(scheduleFormat(s)==="collab"){const tag=document.createElement("span");tag.className="schedule-collab-label";tag.textContent=publicText("コラボ配信");info.append(tag)}if(typeof s.id==="string"&&typeof s.memberId==="string"){const slot=document.createElement("div");slot.className="pop-streaming-slot";slot.dataset.streamMember=s.memberId;slot.dataset.streamSchedule=s.id;slot.hidden=true;info.append(slot)}card.append(when,info);todayList.append(card)}
  }
 }
 const heroImage=home&&/^assets\/images\/home\/[A-Za-z0-9_-]+\.(png|jpg|webp|gif)$/.test(home.heroImage||"")?home.heroImage:"";
 if(featured&&heroImage){const label=document.querySelector(".pop-stage-label");if(label)label.textContent=publicText("メインビジュアル");const img=document.createElement("img");img.src=heroImage;img.alt="ぽっぽー メインビジュアル";img.className="pop-custom-hero";img.addEventListener("error",()=>{img.src="assets/image/poppoo-icon.png";img.alt="ぽっぽー公式アイコン";img.classList.remove("pop-custom-hero");if(label)label.textContent="ぽっぽー"},{once:true});featured.replaceChildren(img)}
 if(featured&&!heroImage){const ids=Array.isArray(home?.featuredIds)?home.featuredIds:[];const list=orderedMembers(published(talents).filter(t=>!ids.length||ids.includes(t.id)));const label=document.querySelector(".pop-stage-label");if(!list.length){if(label)label.textContent="ぽっぽー";}else{list.forEach(t=>heroMemberIds.add(t.id));const stageCount=document.querySelector("#home-featured-count");if(stageCount){stageCount.textContent=publicCount(list.length,"members");stageCount.hidden=false;}featured.classList.add("home-member-mosaic");let index=0;const size=4;featured.innerHTML='<div class="home-mosaic-grid"></div><div class="pop-spotlight-controls"><button type="button" aria-label="'+escapeHtml(publicText("前のメンバーを表示"))+'">←</button><span aria-live="polite"></span><button type="button" aria-label="'+escapeHtml(publicText("次のメンバーを表示"))+'">→</button></div>';const grid=featured.querySelector(".home-mosaic-grid"),controls=featured.querySelector(".pop-spotlight-controls"),counter=controls.querySelector("span"),buttons=controls.querySelectorAll("button");const render=()=>{const batch=list.slice(index,index+size);grid.innerHTML=batch.map(t=>'<a class="home-mosaic-member" style="--member-color:'+memberColor(t)+'" href="talent.html?id='+encodeURIComponent(t.id)+'">'+mosaicPortrait(t)+'<div class="home-mosaic-caption"><strong>'+escapeHtml(t.name)+'</strong>'+newBadge(t)+(cohorts(t).length?'<small>'+escapeHtml(cohorts(t).filter(Boolean).map(publicCohort).join("・"))+'</small>':"")+(memberCategory(t)?'<small class="home-mosaic-category '+(memberCategory(t)==="management"?"is-management":"is-liver")+'">'+escapeHtml(memberCategoryLabel(t))+'</small>':"")+rankSlot(t)+streamSlot(t,true)+'<span class="home-mosaic-arrow" aria-hidden="true">↗</span></div></a>').join("");attachMosaicFallback(grid,batch);paintStreaming();counter.textContent=(index+1)+"〜"+Math.min(index+size,list.length)+" / "+publicCount(list.length,"members");buttons[0].disabled=index===0;buttons[1].disabled=index+size>=list.length};controls.hidden=list.length<=size;buttons[0].onclick=()=>{index=Math.max(0,index-size);render()};buttons[1].onclick=()=>{index=Math.min(Math.floor((list.length-1)/size)*size,index+size);render()};render()}}
 if(datasetFailed("data/talents.json")){const controls=document.querySelector("#home-member-controls");if(controls)controls.hidden=true;}
 const tg=document.querySelector("#talent-grid");
 if(tg&&!markUnavailable(tg,"talents","参加メンバー情報")){
 const q=document.querySelector("#talent-search"),filter=document.querySelector("#cohort-filter"),role=document.querySelector("#role-filter"),category=document.querySelector("#member-category-filter"),activity=document.querySelector("#activity-filter"),genre=document.querySelector("#genre-filter"),sort=document.querySelector("#member-sort"),reset=document.querySelector("#member-reset"),count=document.querySelector("#member-count"),active=document.querySelector("#member-active-filters"),viewButtons=[...document.querySelectorAll("[data-member-view]")],all=orderedMembers(published(talents).filter(t=>t.isRetired!==true));
 const memberTags=t=>(sectionVisible(t,"activity")&&Array.isArray(t.tags)?t.tags:[]).filter(v=>typeof v==="string"&&v.trim());
 const options=(el,values)=>{if(el)[...new Set(values.filter(v=>typeof v==="string"&&v.trim()))].sort((a,b)=>a.localeCompare(b,"ja",{numeric:true})).forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;el.append(o)})};
 options(filter,all.flatMap(cohorts));options(role,all.flatMap(roles));options(activity,all.map(t=>publicStatus(originalPublicRecord(t))));if(activity)for(const option of activity.options){if(!option.value)continue;const member=all.find(t=>publicStatus(originalPublicRecord(t))===option.value);if(member)option.textContent=statusLabel(member)||option.value}options(genre,all.flatMap(memberTags));
 const fields=[["q",q,"検索"],["cohort",filter,"期生"],["role",role,"役職"],["category",category,"メンバー区分"],["status",activity,"活動状況"],["genre",genre,"ジャンル"],["sort",sort,"表示順"]];
 const params=new URLSearchParams(location.search);let view=params.get("view")==="list"?"list":"grid";
 for(const [key,el] of fields){const value=params.get(key);if(!el||value===null)continue;if(el.tagName==="SELECT"){if([...el.options].some(o=>o.value===value))el.value=value}else el.value=value}
 const updateUrl=()=>{try{const url=new URL(location.href);for(const [key,el] of fields){if(!el)continue;const value=el.value.trim();if(value&&value!=="default")url.searchParams.set(key,value);else url.searchParams.delete(key)}if(view==="list")url.searchParams.set("view","list");else url.searchParams.delete("view");if(url.href!==location.href)history.replaceState(history.state,"",url.href)}catch{}};
 const advanced=document.querySelector("#member-advanced");if(advanced&&[filter,role,category,activity,genre,sort].some(el=>el?.value&&el.value!=="default"))advanced.open=true;
 const rank=t=>Math.min(Infinity,...cohorts(t).map(v=>{const m=String(v).match(/^(\d+)期生$/);return m?Number(m[1]):Infinity}));
 const directoryNow=Date.now();
 const nextScheduleLabel=s=>escapeHtml(publicDateLabel(s.date))+" "+escapeHtml(scheduleTimeKey(s.time)==="99:99"?publicText("時間未定"):s.time);
 const directoryCard=t=>{const tags=memberTags(t).slice(0,3),nameEn=publicRenewalProfile(t).nameEn;const card=nameEn?talentCard(t).replace("</h3>","</h3>"+`<p class="member-directory-name-en" lang="en">${escapeHtml(nameEn)}</p>`):talentCard(t);const next=datasetFailed("data/schedule.json")?null:nextPublicMemberSchedule(t,schedule,talents,directoryNow);const withNext=next?card.replace('<span class="pop-member-more">','<div class="member-next-stream"><small>'+escapeHtml(publicText("次回配信予定"))+'</small><span>'+nextScheduleLabel(next)+'</span><strong>'+escapeHtml(next.title||publicText("配信"))+'</strong></div><span class="pop-member-more">'):card;return tags.length?withNext.replace('<span class="pop-member-more">','<div class="member-card-genres">'+tags.map(tag=>'<span>'+escapeHtml(tag)+'</span>').join("")+'</div><span class="pop-member-more">'):withNext};
 const cohortQuick=document.createElement("nav");cohortQuick.className="member-cohort-quick";cohortQuick.setAttribute("aria-label",publicText("期生"));
 if(filter&&filter.options.length>1){
  for(const option of filter.options){const button=document.createElement("button");button.type="button";button.className="btn secondary";button.dataset.cohortQuick=option.value;button.textContent=(option.value?publicCohort(option.value):publicText("すべての期生"))+" ("+(option.value?all.filter(t=>cohorts(t).includes(option.value)).length:all.length)+")";button.onclick=()=>{filter.value=option.value;render()};cohortQuick.append(button)}
  advanced?.before(cohortQuick);
 }
 const render=()=>{
 const terms=searchText(q?.value||"").split(/\s+/).filter(Boolean),group=filter?.value||"",job=role?.value||"",type=category?.value||"",state=activity?.value||"",tag=genre?.value||"";
 const list=all.filter(t=>(!group||cohorts(t).includes(group))&&(!job||roles(t).includes(job))&&(!type||memberCategory(t)===type)&&(!state||publicStatus(originalPublicRecord(t))===state)&&(!tag||memberTags(t).includes(tag))&&terms.every(v=>memberSearch(t).includes(v)));
 if(sort?.value==="name")list.sort((a,b)=>String(a.name||"").localeCompare(String(b.name||""),"ja"));
 if(sort?.value==="cohort")list.sort((a,b)=>rank(a)-rank(b)||0);
 if(sort?.value==="joined")list.sort((a,b)=>(sectionVisible(b,"facts")&&validDay(b.joinDate)?b.joinDate:"").localeCompare(sectionVisible(a,"facts")&&validDay(a.joinDate)?a.joinDate:""));
 if(count)count.textContent=publicFormat("members",list.length,all.length)??(publicEnglish?list.length+" / "+all.length+" public members":list.length+"名 / 公開メンバー "+all.length+"名");
 tg.classList.toggle("member-list-view",view==="list");
 viewButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.memberView===view)));
 for(const button of cohortQuick.querySelectorAll("button"))button.setAttribute("aria-pressed",String(button.dataset.cohortQuick===group));
 if(active){active.replaceChildren();for(const [key,el,label] of fields){if(!el||!el.value.trim()||el.value==="default")continue;const b=document.createElement("button");b.type="button";b.className="member-filter-chip";const value=el.tagName==="SELECT"?el.selectedOptions[0]?.textContent:el.value;b.textContent=publicText(label)+"："+value+" ×";b.setAttribute("aria-label",publicFormat("filterClear",publicText(label))??(publicEnglish?"Clear "+publicText(label)+" filter":label+"の条件を解除"));b.onclick=()=>{el.value=key==="sort"?"default":"";render();if(advanced&&advanced.contains(el))advanced.open=true;el.focus()};active.append(b)}active.hidden=!active.childElementCount}
 tg.innerHTML=list.length?list.map(directoryCard).join(""):'<div class="empty-state">'+(all.length?publicText("条件に一致するメンバーはいません。検索条件を変更してください。"):publicText("参加メンバーの紹介は準備中です。"))+'</div>';
 attachMemberFallback(tg);paintStreaming();updateUrl();
 };
 q?.addEventListener("input",render);[filter,role,category,activity,genre,sort].forEach(el=>el?.addEventListener("change",render));
 viewButtons.forEach(b=>b.addEventListener("click",()=>{view=b.dataset.memberView==="list"?"list":"grid";render()}));
 reset?.addEventListener("click",()=>{if(q)q.value="";[filter,role,category,activity,genre].forEach(el=>{if(el)el.value=""});if(sort)sort.value="default";render();q?.focus()});
 render();
 }
 const homeT=document.querySelector("#home-talents");if(homeT&&!markUnavailable(homeT,"talents","参加メンバー情報")){const all=orderedMembers(published(talents)),remaining=all.filter(t=>!heroMemberIds.has(t.id)),list=remaining.length?remaining:all,limit=4,section=homeT.closest(".pop-members");if(section)section.hidden=false;{homeT.innerHTML=list.length?list.slice(0,limit).map(talentCard).join(""):'<div class="empty-state">'+publicText("参加メンバー情報は準備中です。公開準備が整い次第、こちらでご紹介します。")+'</div>';if(heroMemberIds.size&&remaining.length){const title=section?.querySelector("h2");if(title)title.textContent=publicText("ほかのメンバー")}}}
 if(homeT)homeT.querySelectorAll(".pop-member-art img").forEach(img=>{const fallback=()=>{const node=document.createElement("span");node.className="pop-member-placeholder";node.setAttribute("aria-hidden","true");node.textContent=img.alt?.slice(0,1)||"P";img.replaceWith(node)};img.addEventListener("error",fallback,{once:true});if(img.complete&&!img.naturalWidth)fallback()});
 const rail=document.querySelector("#home-talents");if(rail&&!datasetFailed("data/talents.json")){const controls=document.querySelector("#home-member-controls");if(controls){const buttons=controls.querySelectorAll("button");const move=dir=>rail.scrollBy({left:dir*rail.clientWidth*.8,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});buttons[0].onclick=()=>move(-1);buttons[1].onclick=()=>move(1);const update=()=>{buttons[0].disabled=rail.scrollLeft<2;buttons[1].disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2};rail.addEventListener("scroll",update,{passive:true});window.addEventListener("resize",update);update()}}
 if((homeT||featured||tg||document.querySelector("#talent-profile,#schedule-list"))&&!datasetFailed("data/talents.json")){
  import("./streaming.mjs").then(mod=>{
   streamingModule=mod;
   const client=mod.createStreamingClient({endpoint:new URL("/public/streaming",MEMBER_PORTAL_URL).href,onUpdate:rows=>{streamingRows=rows;paintStreaming();}});
   window.addEventListener("pagehide",()=>client.stop());window.addEventListener("pageshow",()=>client.start());
   client.start();
  }).catch(()=>{});
 }
 if((homeT||featured||tg||document.querySelector("#talent-profile,#schedule-list"))&&!datasetFailed("data/talents.json")&&window.parent===window&&!new URLSearchParams(location.search).has("cmsPreview")){
  import("./liver-rank.mjs").then(mod=>{
   rankModule=mod;
   const client=mod.createRankClient({endpoint:new URL("/public/liver-ranks",MEMBER_PORTAL_URL).href,onUpdate:rows=>{rankRows=rows;paintRanks();}});
   window.addEventListener("pagehide",()=>client.stop());window.addEventListener("pageshow",()=>client.start());client.start();
  }).catch(()=>{});
 }
 const fillOptions=(el,values)=>{if(el)[...new Set(values.filter(v=>typeof v==="string"&&v.trim()))].sort((a,b)=>a.localeCompare(b,"ja")).forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;el.append(o)})};
 const historyNews=document.getElementById("about-history-news");
 if(historyNews){const item=published(news).find(n=>n.id==="poppoo-establishment-20261125");if(item){const a=document.createElement("a");a.className="text-link";a.href="news-detail.html?id="+encodeURIComponent(item.id);if(publicLanguage!=="ja")a.href=publicLanguageUrl(new URL(a.href),publicLanguage).href;a.textContent=item.title;historyNews.append(a)}}
 const nl=document.querySelector("#news-list");
 if(nl&&!markUnavailable(nl,"news","お知らせ")){
 const all=published(news).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))),cat=document.querySelector("#news-category"),q=document.querySelector("#news-search"),year=document.querySelector("#news-year"),sort=document.querySelector("#news-sort"),count=document.querySelector("#news-count"),more=document.querySelector("#news-more"),pagination=document.querySelector("#news-pagination"),reset=document.querySelector("#news-reset");
 const isHome=Boolean(document.querySelector(".renewal-home")),pageSize=9;let limit=isHome?3:pageSize;
 const memberFilter=document.querySelector("#news-member"),params=new URLSearchParams(location.search),requested=params.get("member");
 const linkedMembers=published(talents).filter(t=>all.some(n=>newsMemberIds(n).includes(t.id))||t.id===requested);
 if(memberFilter){for(const t of linkedMembers){const o=document.createElement("option");o.value=t.id;o.textContent=t.name;memberFilter.append(o)}if(linkedMembers.some(t=>t.id===requested)){memberFilter.value=requested;const advanced=document.querySelector("#news-advanced");if(advanced)advanced.open=true;}}
 const yearOf=n=>/^\d{4}-\d{2}-\d{2}$/.test(n.date||"")?n.date.slice(0,4):"";
 fillOptions(cat,all.map(n=>newsCategory(n.category)));fillOptions(year,all.map(yearOf));
 const shortcutRoot=document.getElementById("news-category-shortcuts"),shortcutList=document.getElementById("news-category-buttons");
 if(shortcutRoot&&shortcutList&&cat&&all.length){
  const categories=[...cat.options].map(o=>({value:o.value,label:o.value?publicText(o.value):publicInfoLabel("all")}));
  for(const option of categories){const b=document.createElement("button");b.type="button";b.className="btn secondary";b.dataset.newsShortcut=option.value;b.textContent=option.label+" ("+(option.value?all.filter(n=>newsCategory(n.category)===option.value).length:all.length)+")";b.onclick=()=>{cat.value=option.value;changed()};shortcutList.append(b)}shortcutRoot.hidden=false;
 }
 const advanced=document.querySelector("#news-advanced"),active=document.querySelector("#news-active-filters"),fields=[["q",q,"検索"],["member",memberFilter,"メンバー"],["category",cat,"カテゴリー"],["year",year,"掲載年"],["sort",sort,"表示順"]];
 if(!isHome){for(const [key,el] of fields){const value=params.get(key);if(!el||value===null)continue;if(el.tagName==="SELECT"){if([...el.options].some(o=>o.value===value))el.value=value}else el.value=value;}if(advanced&&fields.slice(1).some(([key,el])=>el?.value&&(key!=="sort"||el.value!=="new")))advanced.open=true;}
 const syncFilters=()=>{if(isHome)return;
 if(active){active.replaceChildren();for(const [key,el,label] of fields){if(!el?.value.trim()||key==="sort"&&el.value==="new")continue;const b=document.createElement("button");b.type="button";b.className="news-filter-chip";b.textContent=publicText(label)+"："+(el.tagName==="SELECT"?el.selectedOptions[0]?.textContent:el.value)+" ×";b.setAttribute("aria-label",publicFormat("filterClear",publicText(label))??(publicEnglish?"Clear "+publicText(label)+" filter":label+"の条件を解除"));b.onclick=()=>{el.value=key==="sort"?"new":"";changed();if(advanced?.contains(el))advanced.open=true;el.focus()};active.append(b)}active.hidden=!active.childElementCount;}
 try{const u=new URL(location.href);for(const [key,el] of fields){const value=el?.value.trim()||"";if(value&&!(key==="sort"&&value==="new"))u.searchParams.set(key,value);else u.searchParams.delete(key);}if(u.href!==location.href)history.replaceState(history.state,"",u.href)}catch{}
 };

 const render=()=>{
 const terms=searchText(q?.value||"").split(/\s+/).filter(Boolean);
 const list=all.filter(n=>(!memberFilter?.value||newsMemberIds(n).includes(memberFilter.value))&&(!cat?.value||newsCategory(n.category)===cat.value)&&(!year?.value||yearOf(n)===year.value)&&terms.every(term=>searchText([n.title,n.summary,n.body,...originalContentText(n,["title","summary","body"]),newsCategory(n.category)].join(" ")).includes(term)));
 if(sort?.value==="old")list.reverse();
 if(count)count.textContent=publicFormat("showing",Math.min(limit,list.length),list.length)??(publicEnglish?"Showing "+Math.min(limit,list.length)+" of "+list.length+" results":list.length+"件中 "+Math.min(limit,list.length)+"件を表示");
 nl.innerHTML=list.length?list.slice(0,limit).map(n=>isHome?'<a class="home-news-row" href="news-detail.html?id='+encodeURIComponent(n.id)+'"><div class="home-news-meta"><time datetime="'+escapeHtml(n.date||"")+'">'+dateLabel(n.date)+'</time><span class="home-news-category">'+escapeHtml(publicText(newsCategory(n.category)))+'</span></div><strong>'+escapeHtml(n.title||publicText("お知らせ"))+'</strong><span aria-hidden="true">→</span></a>':newsCard(n)).join(""):'<div class="empty-state">'+(all.length?publicText("条件に一致するお知らせはありません。"):publicText("現在、お知らせはありません。"))+'</div>';
 if(pagination)pagination.hidden=list.length<=limit;syncFilters();
 if(shortcutList)for(const b of shortcutList.querySelectorAll("[data-news-shortcut]"))b.setAttribute("aria-pressed",String(b.dataset.newsShortcut===(cat?.value||"")));
 };
 const changed=()=>{limit=isHome?3:pageSize;render()};
 [cat,year,sort,memberFilter].forEach(el=>el?.addEventListener("change",changed));q?.addEventListener("input",changed);
 reset?.addEventListener("click",()=>{[cat,q,year,memberFilter].forEach(el=>{if(el)el.value=""});if(sort)sort.value="new";changed();q?.focus()});
 more?.addEventListener("click",()=>{limit+=pageSize;render()});render();
 }
 const sl=document.querySelector("#schedule-list");
 // HF19: keep the protected schedule section useful when the optional today
 // section is hidden, but otherwise divide the two previews at JST midnight.
 const splitHomeSchedule=!!(homeMain&&todayList&&!homeLayout?.hidden.includes("today"));
 const futureHomeCopy={
  ja:["明日以降の配信予定","明日以降の配信予定はありません。"],
  en:["Streams from tomorrow","No streams scheduled from tomorrow."],
  ko:["내일 이후 방송 일정","내일 이후 예정된 방송이 없습니다."],
  "zh-Hant":["明日起的直播預定","明日起沒有直播預定。"],
  "zh-Hans":["明天起的直播预定","明天起没有直播预定。"],
  id:["Jadwal mulai besok","Tidak ada siaran terjadwal mulai besok."],
  th:["ตารางไลฟ์ตั้งแต่พรุ่งนี้","ไม่มีไลฟ์ตามกำหนดการตั้งแต่พรุ่งนี้"]
 }[publicLanguage]||["明日以降の配信予定","明日以降の配信予定はありません。"];
 if(splitHomeSchedule&&sl){const heading=sl.closest('[data-cms-section="schedule"]')?.querySelector("h2");if(heading)heading.textContent=futureHomeCopy[0];}

 const schedulePeople=s=>scheduleParticipants(s,talents);
 const scheduleFavoriteMatch=(s,ids)=>schedulePeople(s).some(p=>p.id&&!p.guest&&ids.includes(p.id));
 const scheduleMember=s=>{const first=schedulePeople(s).find(p=>p.id);return first?talents.find(t=>t.id===first.id):null};
 const scheduleName=s=>schedulePeople(s).map(p=>p.name).join("・")||publicText("参加メンバー");
 const schedulePeopleHtml=s=>schedulePeople(s).map(p=>{const title=escapeHtml(p.name)+(p.guest?' <small class="schedule-guest-label">'+escapeHtml(publicText("外部ゲスト"))+'</small>':"");return '<span class="schedule-person">'+(p.id?'<a href="talent.html?id='+encodeURIComponent(p.id)+'">'+title+'</a>':p.guest&&p.url?'<a href="'+escapeHtml(p.url)+'" target="_blank" rel="noopener noreferrer">'+title+' ↗</a>':title)+'</span>'}).join("");
 const collabLabel=s=>scheduleFormat(s)==="collab"?'<span class="schedule-collab-label">'+publicText("コラボ配信")+'</span>':"";
 if(sl&&!markUnavailable(sl,"schedule","配信予定")){
 const all=published(schedule).filter(s=>scheduleIsPublic(s,talents)&&validDay(s.date)&&s.date>=todayJST&&(!splitHomeSchedule||s.date>todayJST)).sort(comparePublicSchedule);
 const member=document.querySelector("#schedule-member"),day=document.querySelector("#schedule-day"),platform=document.querySelector("#schedule-platform"),q=document.querySelector("#schedule-search"),format=document.querySelector("#schedule-format"),count=document.querySelector("#schedule-count"),reset=document.querySelector("#schedule-reset"),buttons=[...document.querySelectorAll(".schedule-period [data-period]")],weekStrip=document.querySelector("#schedule-week-strip"),active=document.querySelector("#schedule-active-filters");
 const name=s=>scheduleName(s);
 const memberKeys=s=>schedulePeople(s).filter(p=>!p.guest).map(p=>p.id?"id:"+p.id:"name:"+p.name);
 const media=s=>s.platform||"REALITY";
 const options=new Map(all.flatMap(s=>schedulePeople(s).filter(p=>!p.guest).map(p=>[p.id?"id:"+p.id:"name:"+p.name,p.name])));
 for(const t of published(talents))if(t.id&&!options.has("id:"+t.id))options.set("id:"+t.id,t.name||t.id);
 if(member){[...options.entries()].sort((a,b)=>String(a[1]).localeCompare(String(b[1]),"ja")).forEach(([key,label])=>{const o=document.createElement("option");o.value=key;o.textContent=label;member.append(o)});}
 const dateOffset=n=>new Date(Date.parse(todayJST+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
 const tomorrow=dateOffset(1),endDay=dateOffset(6),weekDays=Array.from({length:7},(_,i)=>dateOffset(i));
 fillOptions(day,[...weekDays,...all.map(s=>s.date)]);fillOptions(platform,all.map(media));
 const params=new URLSearchParams(location.search);
 const calendar=document.querySelector("#schedule-calendar"),calendarGrid=document.querySelector("#schedule-calendar-grid"),calendarHeading=document.querySelector("#schedule-calendar-heading"),selectedHeading=document.querySelector("#schedule-selected-heading"),calendarPrev=document.querySelector("#schedule-prev"),calendarNext=document.querySelector("#schedule-next"),calendarToday=document.querySelector("#schedule-today"),viewButtons=[...document.querySelectorAll("[data-schedule-view]")],periodRoot=document.querySelector(".schedule-period"),dayField=document.querySelector("#schedule-day-field");
 let view=calendar&&["list","week","month"].includes(params.get("view"))?params.get("view"):"list";
 let anchor=scheduleCalendarDate(params.get("date"))&&params.get("date")>=todayJST&&params.get("date")<="9999-11-30"?params.get("date"):todayJST;
 let period=day&&["all","today","tomorrow","week"].includes(params.get("period"))?params.get("period"):"all";
 const selected=params.get("member"),memberValue=selected?(selected.startsWith("name:")||selected.startsWith("id:")?selected:"id:"+selected):"";
 if(member&&options.has(memberValue))member.value=memberValue;
 const initialDay=params.get("day")|| (view==="list"?params.get("date"):"");
 if(day&&initialDay&&[...day.options].some(o=>o.value===initialDay)){day.value=initialDay;period="all"}
 if(platform&&[...platform.options].some(o=>o.value===params.get("platform")))platform.value=params.get("platform");
 if(q)q.value=params.get("q")||"";if(format&&["solo","collab"].includes(params.get("format")))format.value=params.get("format");
 if(view!=="list"){if(day)day.value="";period="all";}
 const scheduleAdvanced=document.querySelector("#schedule-advanced");if(scheduleAdvanced&&[member,day,platform,format,q].some(el=>el?.value.trim()))scheduleAdvanced.open=true;

 const updateUrl=()=>{if(!day)return;try{const u=new URL(location.href),m=member?.value||"",values={member:m.startsWith("id:")?m.slice(3):m,day:day.value,platform:platform?.value||"",format:format?.value||"",q:q?.value.trim()||"",period:period==="all"?"":period,view:view==="list"?"":view,date:view==="list"?"":anchor};for(const [key,value] of Object.entries(values)){if(value)u.searchParams.set(key,value);else u.searchParams.delete(key)}if(u.href!==location.href)history.replaceState(history.state,"",u.href)}catch{}};
 const dayTitle=d=>dateLabel(d)+(publicLanguage!=="ja"?" ("+publicWeekday(d)+")":"（"+"日月火水木金土"[new Date(d+"T00:00:00Z").getUTCDay()]+"）");
 const row=s=>{const url=safeExternalLink(s.url||""),t=scheduleMember(s),color=t?memberColor(t):"#666666",time=scheduleTimeKey(s.time)==="99:99"?"":s.time;return '<article class="schedule-item'+(scheduleFormat(s)==="collab"?' schedule-is-collab':'')+'" style="--schedule-member-color:'+color+'"><div class="schedule-date">'+""+'<span class="schedule-time">'+escapeHtml(time||publicText("時間未定"))+'</span></div><div class="schedule-program"><div class="schedule-title">'+escapeHtml(s.title||publicText("配信"))+'</div><div class="schedule-meta">'+schedulePeopleHtml(s)+collabLabel(s)+' <span class="schedule-platform-label">'+escapeHtml(media(s))+'</span></div>'+scheduleStreamSlot(s)+'</div>'+(url?'<a class="schedule-link" href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">'+publicText("配信ページを見る ↗")+'</a>':day?'<span class="schedule-link-pending">'+publicText("配信先リンク未登録")+'</span>':"")+'</article>'};
 const renderCalendar=matching=>{
 const range=scheduleCalendarRange(view,anchor);if(!range)return;
 const counts=scheduleCalendarCounts(matching),byDay=new Map();for(const item of matching){if(!byDay.has(item.date))byDay.set(item.date,[]);byDay.get(item.date).push(item);}const weekdayFmt=new Intl.DateTimeFormat(publicLanguage,{calendar:"gregory",weekday:"short",timeZone:"UTC"}),monthFmt=new Intl.DateTimeFormat(publicLanguage,{calendar:"gregory",year:"numeric",month:"long",timeZone:"UTC"});
 calendarHeading.textContent=view==="month"?monthFmt.format(scheduleCalendarDate(range.start)):publicDateLabel(range.start)+" ～ "+publicDateLabel(range.end);
 calendarPrev.disabled=scheduleCalendarRange(view,todayJST).start>=range.start;calendarNext.disabled=range.end>="9999-11-23";
 calendarGrid.replaceChildren();calendarGrid.dataset.view=view;
 for(let i=0;i<7;i++){const el=document.createElement("span");el.className="schedule-calendar-weekday";el.textContent=weekdayFmt.format(scheduleCalendarDate(scheduleCalendarShift("2026-11-23",i)));calendarGrid.append(el);}
 for(const d of range.days){const b=document.createElement("button"),n=counts.get(d)||0,inside=d>=range.start&&d<=range.end,disabled=!inside||d<todayJST;
 b.type="button";b.className="schedule-calendar-day";b.dataset.date=d;b.disabled=disabled;b.classList.toggle("outside",!inside);b.classList.toggle("has-streams",n>0&&!disabled);b.setAttribute("aria-pressed",String(d===anchor&&!disabled));if(d===todayJST)b.setAttribute("aria-current","date");b.setAttribute("aria-label",dayTitle(d)+" "+publicCount(n));
 const date=document.createElement("strong");date.textContent=String(Number(d.slice(-2)));const total=document.createElement("small");total.textContent=!disabled?publicCount(n):"";b.append(date,total);
 if(view==="week"&&!disabled&&n){const preview=document.createElement("span");preview.className="schedule-calendar-preview";for(const item of byDay.get(d).slice(0,2)){const line=document.createElement("span");line.textContent=(scheduleTimeKey(item.time)==="99:99"?publicText("時間未定"):item.time)+" "+(item.title||publicText("配信"));preview.append(line);}if(n>2){const more=document.createElement("span");more.textContent="+"+(n-2);preview.append(more);}b.append(preview);}
 b.onclick=()=>{anchor=d;render();calendarGrid.querySelector('[data-date="'+d+'"]')?.focus();};calendarGrid.append(b);}
 selectedHeading.textContent=dayTitle(anchor)+" · "+publicText("選択日の配信予定");
 };
 const favoriteControl=document.querySelector("#schedule-favorite-control"),favoriteFilter=document.querySelector("#schedule-favorite-filter");
 let onlyFavorites=false;
 if(favoriteControl&&favoriteFilter&&favoriteEnabled){favoriteControl.hidden=false;favoriteFilter.textContent="♡ "+publicText("お気に入り");favoriteFilter.disabled=!favoriteStorageOK;favoriteFilter.addEventListener("click",()=>{onlyFavorites=!onlyFavorites;render()});refreshFavorites=()=>{favoriteFilter.disabled=!favoriteStorageOK;if(!favoriteStorageOK)onlyFavorites=false;render()};}
 const render=()=>{
 if(favoriteFilter)favoriteFilter.setAttribute("aria-pressed",String(onlyFavorites));
 const terms=searchText(q?.value||"").split(/\s+/).filter(Boolean);
 const matching=all.filter(s=>(!onlyFavorites||scheduleFavoriteMatch(s,favorites))&&(!member?.value||memberKeys(s).includes(member.value))&&(!platform?.value||media(s)===platform.value)&&(!format?.value||scheduleFormat(s)===format.value)&&terms.every(term=>searchText([s.title,...originalContentText(s,["title"]),name(s),...schedulePeople(s).filter(p=>p.id).map(p=>originalPublicRecord(talents.find(t=>t.id===p.id))?.name||""),media(s),scheduleFormat(s)==="collab"?"コラボ配信":"ソロ配信"].join(" ")).includes(term)));
 const calendarMode=!!calendar&&view!=="list";if(calendar){calendar.hidden=!calendarMode;selectedHeading.hidden=!calendarMode;dayField.hidden=calendarMode;periodRoot.hidden=calendarMode;viewButtons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.scheduleView===view)));}
 if(calendarMode)renderCalendar(matching);
 const list=calendarMode?matching.filter(s=>s.date===anchor):matching.filter(s=>(period==="all"||period==="today"&&s.date===todayJST||period==="tomorrow"&&s.date===tomorrow||period==="week"&&s.date<=endDay)&&(!day?.value||s.date===day.value));
 if(count)count.textContent=publicFormat("streams",list.length,all.length)??(publicEnglish?list.length+" / "+all.length+" upcoming streams":list.length+"件 / 今後の公開予定 "+all.length+"件");if(reset)reset.hidden=!onlyFavorites&&period==="all"&&![member,day,platform,format,q].some(el=>el?.value.trim());
 buttons.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.period===period&&!day?.value)));
 if(weekStrip&&calendarMode){weekStrip.hidden=true;weekStrip.replaceChildren();}else if(weekStrip){weekStrip.replaceChildren();weekStrip.hidden=false;for(const d of weekDays){const b=document.createElement("button");b.type="button";b.className="schedule-week-day";const n=matching.filter(s=>s.date===d).length;const label=d===todayJST?publicText("今日"):d===tomorrow?publicText("明日"):publicLanguage!=="ja"?publicWeekday(d):"日月火水木金土"[new Date(d+"T00:00:00Z").getUTCDay()]+"曜";const small=document.createElement("span");small.textContent=label;const date=document.createElement("strong");date.textContent=publicDateLabel(d,true);const total=document.createElement("span");total.textContent=publicCount(n);b.append(small,date,total);b.setAttribute("aria-label",dayTitle(d)+" "+publicCount(n));b.setAttribute("aria-pressed",String(day?.value===d||!day?.value&&(period==="today"&&d===todayJST||period==="tomorrow"&&d===tomorrow)));b.onclick=()=>{period="all";if(day)day.value=d;render();weekStrip.children[weekDays.indexOf(d)]?.focus()};weekStrip.append(b)}}
 if(active){active.replaceChildren();for(const [el,label] of [[member,"メンバー"],[day,"日付"],[platform,"媒体"],[format,"配信形式"],[q,"検索"]]){if(!el?.value.trim())continue;const b=document.createElement("button");b.type="button";b.className="schedule-filter-chip";b.textContent=publicText(label)+"："+(el.tagName==="SELECT"?el.selectedOptions[0]?.textContent:el.value)+" ×";b.setAttribute("aria-label",publicFormat("filterClear",publicText(label))??(publicEnglish?"Clear "+publicText(label)+" filter":label+"の条件を解除"));b.onclick=()=>{el.value="";render();if(scheduleAdvanced?.contains(el))scheduleAdvanced.open=true;el.focus()};active.append(b)}active.hidden=!active.childElementCount}
 updateUrl();
 if(!list.length){sl.innerHTML='<div class="empty-state">'+(splitHomeSchedule?escapeHtml(futureHomeCopy[1]):calendarMode?publicText("選択日に該当する配信予定はありません。"):all.length?publicText("条件に一致する配信予定はありません。"):publicText("現在、掲載中の配信予定はありません。"))+'</div>';return}
 if(!day){const upcoming=list.slice(0,3);sl.innerHTML=[...new Set(upcoming.map(s=>s.date))].map(d=>{const items=upcoming.filter(s=>s.date===d);return '<section class="home-schedule-day"><h3><time datetime="'+escapeHtml(d)+'">'+dayTitle(d)+'</time>'+(d===todayJST?' <span>'+publicText("本日")+'</span>':d===tomorrow?' <span>'+publicText("明日")+'</span>':"")+'</h3>'+items.map(row).join("")+'</section>'}).join("");paintStreaming();return}
 sl.innerHTML=[...new Set(list.map(s=>s.date))].map(d=>{const items=list.filter(s=>s.date===d);return '<section class="pop-day-group"><h3><time datetime="'+escapeHtml(d)+'">'+dayTitle(d)+'</time>'+(d===todayJST?' <span>'+publicText("本日")+'</span>':d===tomorrow?' <span>'+publicText("明日")+'</span>':"")+'<small class="schedule-group-count">'+publicCount(items.length)+'</small></h3>'+items.map(row).join("")+'</section>'}).join("");paintStreaming();
 };
 viewButtons.forEach(b=>b.addEventListener("click",()=>{const next=b.dataset.scheduleView;if(next===view)return;if(view==="list"){if(validDay(day?.value)&&day.value>=todayJST)anchor=day.value;else if(period==="tomorrow")anchor=tomorrow;else if(period==="today")anchor=todayJST;}view=next;period="all";if(day)day.value="";render();}));
 const move=step=>{const next=scheduleCalendarMove(view,anchor,step);if(next){anchor=scheduleCalendarSelection(view,next,todayJST);render();}};
 calendarPrev?.addEventListener("click",()=>move(-1));calendarNext?.addEventListener("click",()=>move(1));calendarToday?.addEventListener("click",()=>{anchor=todayJST;render();});
 buttons.forEach(b=>b.addEventListener("click",()=>{period=b.dataset.period;if(day)day.value="";render()}));
 [member,day,platform,format].forEach(el=>el?.addEventListener("change",()=>{if(el===day&&day.value)period="all";render()}));q?.addEventListener("input",render);
 reset?.addEventListener("click",()=>{onlyFavorites=false;period="all";[member,day,platform,format,q].forEach(el=>{if(el)el.value=""});render();if(scheduleAdvanced) scheduleAdvanced.querySelector("summary")?.focus();else q?.focus()});render();
 }
 const profile=document.querySelector("#talent-profile");
 if(profile&&!markUnavailable(profile,"talents","プロフィール","talents.html")){
  const id=publicDetailId();
  const t=published(talents).find(x=>x.id===id);
  if(t){
   setDetailCanonical("talents",t.id);
   const palette=applyMemberPalette(profile,t.imageColor);profile.classList.add("member-themed");document.title=t.name+" | "+publicText("メンバー")+" | 架空事務所 ぽっぽー";
   const hidden=new Set(Array.isArray(t.hiddenSections)?t.hiddenSections:[]);
   const visible=(key,html)=>hidden.has(key)?"":html;
   const hasProfileValue=value=>typeof value==="string"?value.trim().length>0:Boolean(value);
   const tags=(Array.isArray(t.tags)?t.tags:[]).filter(hasProfileValue);
   const seenLinks=new Set();const links=(Array.isArray(t.links)?t.links:[]).filter(l=>l&&typeof l==="object").map(l=>({label:hasProfileValue(l.label)?l.label:"リンク",url:safeExternalLink(l.url)})).filter(l=>{if(!l.url)return false;let key=l.url;try{key=new URL(l.url,location.href).href}catch{}if(seenLinks.has(key))return false;seenLinks.add(key);return true});
   const icon=safeExternalLink(t.iconImage);
   const facts=[["所属事務所",t.affiliationAgency],["誕生日",t.birthday],["REALITYデビュー日",t.debutDate?dateLabel(t.debutDate):""],["ぽっぽー加入日",t.joinDate?dateLabel(t.joinDate):""],...(Array.isArray(t.anniversaries)?t.anniversaries:t.anniversary?[{date:t.anniversary,title:"活動記念日"}]:[]).filter(x=>x&&x.title&&x.date).map(x=>[x.title,x.date])].filter(x=>hasProfileValue(x[1]));
   const nextAnniversary=t.isRetired===true?null:nextAnniversaryEvents(anniversaryRecords([t],[]).filter(e=>e.id===t.id),todayJST)[0];const anniversarySection=nextAnniversary?'<p class="profile-next-anniversary"><a class="text-link" href="anniversary.html?member='+encodeURIComponent(t.id)+'&amp;month='+nextAnniversary.date.slice(0,7)+'">'+escapeHtml(publicText("次の記念日"))+': '+escapeHtml(publicAnniversaryTitle(nextAnniversary))+'（'+escapeHtml(publicDateLabel(nextAnniversary.date))+'） →</a></p>':"";
   const personality=[["趣味・好きなもの",t.likes]].filter(x=>hasProfileValue(x[1]));
   const fan=publicMemberFanInformation(t);
   const fanSection=fan.length?'<section class="profile-section fan-information" id="profile-fan-information"><span class="eyebrow">FAN INFORMATION</span><h2>'+escapeHtml(publicText("ファン情報"))+'</h2><dl class="profile-fan-grid">'+fan.map(item=>'<div class="profile-fan-item"><dt>'+escapeHtml(publicText(item.label))+'</dt><dd><span class="profile-fan-value">'+escapeHtml(item.value)+'</span><button type="button" class="btn secondary profile-fan-copy" data-fan-copy="'+item.key+'" aria-label="'+escapeHtml(publicText(item.label)+" "+publicText("コピー"))+'">'+escapeHtml(publicText("コピー"))+'</button></dd></div>').join("")+'</dl><p class="profile-fan-status" role="status" aria-live="polite"></p></section>':"";

   const factSection=(eyebrow,title,items,klass="")=>items.length?'<section class="profile-section '+klass+'"><span class="eyebrow">'+eyebrow+'</span><h2>'+escapeHtml(publicText(title))+'</h2><dl class="talent-facts">'+items.map(([label,value])=>'<div class="talent-fact"><dt>'+escapeHtml(publicText(label))+'</dt><dd>'+escapeHtml(value).replace(/\r?\n/g,"<br>")+'</dd></div>').join("")+'</dl></section>':"";
   const textSection=(eyebrow,title,value,klass="")=>hasProfileValue(value)?'<section class="profile-section '+klass+'"><span class="eyebrow">'+eyebrow+'</span><h2>'+escapeHtml(publicText(title))+'</h2><p>'+escapeHtml(value).replace(/\r?\n/g,"<br>")+'</p></section>':"";
   const activity=[["主な配信ジャンル",tags.join("・")],["定期配信",t.regularSchedule]].filter(x=>hasProfileValue(x[1]));
   const achievements=publicActivityRecords([t],await loadPublicData("data/events.json"));
   const achievementSection=achievements.length?'<section class="profile-section" id="activity-achievements"><span class="eyebrow">ACHIEVEMENTS</span><h2>'+publicText("活動実績")+'</h2><div class="profile-achievements">'+achievements.map(x=>'<article class="profile-achievement">'+(x.date?'<time>'+escapeHtml(x.date)+'</time>':"")+'<h3>'+escapeHtml(x.title)+'</h3>'+(x.description?'<p>'+escapeHtml(x.description)+'</p>':"")+'</article>').join("")+'</div><a class="text-link" href="activity.html?member='+encodeURIComponent(t.id)+'">このメンバーの活動実績を見る →</a></section>':"";
   const talentSchedule=published(schedule).filter(s=>scheduleIsPublic(s,talents)&&scheduleParticipantIds(s,talents).includes(t.id)&&validDay(s.date)&&s.date>=todayJST).sort(comparePublicSchedule).slice(0,6);
   const scheduleHref="schedule.html?member="+encodeURIComponent(t.id),newsHref="news.html?member="+encodeURIComponent(t.id);
   const scheduleSection='<section class="profile-section profile-schedule"><span class="eyebrow">SCHEDULE</span><h2>'+publicText("配信予定")+'</h2>'+(datasetFailed("data/schedule.json")?'<p>'+publicText("配信予定を取得できませんでした。")+'</p>':talentSchedule.length?'<div class="profile-schedule-list">'+talentSchedule.map(s=>{const url=safeExternalLink(s.url||"");return '<article class="profile-schedule-item"><time datetime="'+escapeHtml(s.date)+'">'+dateLabel(s.date)+'</time><strong>'+escapeHtml(scheduleTimeKey(s.time)==="99:99"?publicText("時間未定"):s.time)+'</strong><div>'+escapeHtml(s.title||publicText("配信"))+collabLabel(s)+(scheduleFormat(s)==="collab"?'<div class="profile-schedule-people">'+schedulePeopleHtml(s)+'</div>':"")+'<small class="profile-schedule-platform">'+escapeHtml(s.platform||"REALITY")+'</small>'+scheduleStreamSlot(s)+'</div>'+(url?'<a href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer">配信を見る ↗</a>':"")+'</article>'}).join("")+'</div>':'<p class="profile-related-empty">現在、掲載中の配信予定はありません。</p>')+'<a class="text-link" href="'+scheduleHref+'">このメンバーの配信予定をすべて見る →</a></section>';
   const collabHistory=datasetFailed("data/schedule.json")?[]:publicMemberCollaborationHistory(t,schedule,talents,todayJST).slice(0,12);
   const collabHistorySection=collabHistory.length?'<section class="profile-section profile-collab-history" id="profile-collab-history"><span class="eyebrow">COLLABORATION</span><h2>'+escapeHtml(publicText("コラボ実績"))+'</h2><div class="profile-collab-list">'+collabHistory.map(item=>'<article class="profile-collab-item"><time datetime="'+escapeHtml(item.date)+'">'+dateLabel(item.date)+'</time><h3>'+escapeHtml(item.title)+'</h3>'+(item.platform?'<small>'+escapeHtml(item.platform)+'</small>':"")+'<div class="profile-collab-people">'+item.participants.filter(p=>p.id!==t.id).map(p=>p.id?'<a href="talent.html?id='+encodeURIComponent(p.id)+'">'+escapeHtml(p.name)+'</a>':'<span>'+escapeHtml(p.name)+'</span>').join("")+'</div></article>').join("")+'</div></section>':"";
   const memberNews=relatedNews(news,t.id);
   const newsSection='<section class="profile-section profile-news"><span class="eyebrow">NEWS</span><h2>'+publicText("関連するお知らせ")+'</h2>'+(datasetFailed("data/news.json")?'<p>関連するお知らせを取得できませんでした。</p>':memberNews.length?'<div class="profile-related-news-grid">'+memberNews.slice(0,3).map(newsCard).join("")+'</div>':'<p class="profile-related-empty">現在、関連するお知らせはありません。</p>')+'<a class="text-link" href="'+newsHref+'">このメンバーのお知らせをすべて見る →</a></section>';

   const voices=publicMemberVoices(t);
   const voiceSection=voices.length?'<section class="profile-section profile-voices"><span class="eyebrow">VOICE</span><h2>'+publicText("ボイスプロフィール")+'</h2><div class="profile-voice-list">'+voices.map((v,i)=>'<article class="profile-voice-item"><div class="profile-voice-heading"><span class="profile-voice-number" aria-hidden="true">VOICE '+String(i+1).padStart(2,"0")+'</span><h3>'+escapeHtml(publicText(v.label))+'</h3></div><audio controls preload="none" aria-label="'+escapeHtml(publicText(v.label))+'" src="'+escapeHtml(v.path)+'"></audio><div class="profile-voice-meta"><span class="profile-voice-state" role="status">'+escapeHtml(publicText("再生できます"))+'</span><span class="profile-voice-time" aria-hidden="true">--:-- / --:--</span><button type="button" class="profile-voice-restart" disabled>'+escapeHtml(publicText("最初に戻る"))+'</button></div><p class="profile-voice-error" hidden role="status">'+publicText("音声を取得できませんでした。")+'</p>'+(v.text?'<details class="profile-voice-transcript"><summary>'+publicText("文字起こしを見る")+'</summary><p>'+escapeHtml(v.text).replace(/\r?\n/g,"<br>")+'</p></details>':"")+'</article>').join("")+'</div></section>':"";
   const looks = hidden.has("gallery") ? [] : memberLookbook(t)
    .map(entry => ({...entry, src: safeExternalLink(entry.src)})).filter(entry => entry.src);
   const lookCategories=[...new Set(looks.map(entry=>entry.category).filter(Boolean))];
   const lookCards = looks.map((entry, index) => {
    const title = escapeHtml(lookbookLabel(entry, index));
    const description = entry.description.trim();
    return '<a class="avatar-lookbook-item" data-look-index="'+index+'" href="'+escapeHtml(entry.src)+'" target="_blank" rel="noopener noreferrer">'
     + '<img src="'+escapeHtml(entry.src)+'" alt="" loading="lazy">'
     + '<div class="lookbook-caption">'+(entry.category?'<span class="lookbook-category">'+escapeHtml(entry.category)+'</span>':"")+'<strong>'+title+'</strong>'
     + (description ? '<p>'+escapeHtml(description)+'</p>' : '')
     + (entry.publishedDate?'<p class="lookbook-date">'+escapeHtml(publicText("公開日"))+' <time datetime="'+escapeHtml(entry.publishedDate)+'">'+escapeHtml(publicDateLabel(entry.publishedDate))+'</time></p>':"")+'</div></a>';
   }).join("");
   const lookFilter=lookCategories.length?'<div class="lookbook-filter"><label for="lookbook-category-filter">'+escapeHtml(publicText("衣装カテゴリー"))+'</label><select id="lookbook-category-filter"><option value="all">'+escapeHtml(publicText("すべて"))+'</option>'+lookCategories.map((category,index)=>'<option value="'+index+'">'+escapeHtml(category)+'</option>').join("")+(looks.some(entry=>!entry.category)?'<option value="uncategorized">'+escapeHtml(publicText("未分類"))+'</option>':"")+'</select><span class="lookbook-filter-count" role="status" aria-live="polite"></span></div>':"";
   const lookbook = lookCards ? '<section class="profile-section avatar-lookbook"><span class="eyebrow">AVATAR LOOKBOOK</span><h2>'+publicText("アバターギャラリー")+'</h2>'+lookFilter+'<div class="avatar-lookbook-grid">'+lookCards+'</div></section>' : "";
   const publishedMembers=orderedMembers(published(talents)),memberIndex=publishedMembers.findIndex(x=>x.id===t.id);
   const previousMember=memberIndex>0?publishedMembers[memberIndex-1]:null;
   const nextMember=memberIndex>=0&&memberIndex<publishedMembers.length-1?publishedMembers[memberIndex+1]:null;
   const memberNavigation=previousMember||nextMember?'<nav class="profile-member-nav" aria-label="'+escapeHtml(publicText("メンバー切り替え"))+'">'+(previousMember?'<a class="profile-member-link previous" href="talent.html?id='+encodeURIComponent(previousMember.id)+'"><span>'+publicText("← 前のメンバー")+'</span><strong>'+escapeHtml(previousMember.name)+'</strong></a>':'<span></span>')+(nextMember?'<a class="profile-member-link next" href="talent.html?id='+encodeURIComponent(nextMember.id)+'"><span>'+publicText("次のメンバー →")+'</span><strong>'+escapeHtml(nextMember.name)+'</strong></a>':'<span></span>')+'</nav>':"";
   profile.innerHTML='<article class="talent-profile-card"><div class="profile-top profile-top-compact"><div class="profile-avatar profile-avatar-compact">'+(icon?'<button class="profile-image-open" type="button" data-lightbox-src="'+escapeHtml(icon)+'" aria-label="'+escapeHtml(publicText("プロフィール画像を拡大"))+'"><img class="talent-avatar-image" src="'+escapeHtml(icon)+'" alt="'+escapeHtml(t.name)+'のプロフィールアイコン" loading="lazy"><span>'+publicText("画像を拡大")+'</span></button>':'<span class="pop-member-placeholder" aria-hidden="true">'+escapeHtml(t.name?.slice(0,1)||"P")+'</span>')+'</div><div class="profile-intro">'+(newBadge(t)+categoryBadge(t)+cohortBadges(t)+roleBadges(t)?'<div class="talent-badges">'+newBadge(t)+categoryBadge(t)+cohortBadges(t)+roleBadges(t)+'</div>':"")+'<div class="profile-identity-label"><span class="profile-identity-dot" aria-hidden="true"></span>'+publicText("メンバープロフィール")+'</div><h1>'+escapeHtml(t.name)+'</h1>'+favoriteButton(t)+statusBadge(t)+rankSlot(t,true)+streamSlot(t)+(hasProfileValue(t.catchphrase)?'<p class="lead">'+escapeHtml(t.catchphrase)+'</p>':"")+(typeof t.imageColor==="string"&&/^#[0-9a-f]{6}$/i.test(t.imageColor)?'<div class="profile-color-label"><span class="profile-color-swatch" aria-hidden="true"></span><span>イメージカラー <strong>'+escapeHtml(palette.base.toUpperCase())+'</strong></span></div>':"")+''+visible("links",links.length?'<div class="profile-official-links"><h2>'+publicText("本人のSNS・配信先")+'</h2><div class="actions profile-quick-links" aria-label="本人のSNS・配信先">'+links.map(l=>{const membership=l.label===REALITY_MEMBERSHIP_LABEL;if(membership&&!validRealityMembershipUrl(l.url))return "";return '<a class="btn '+(membership?"":"secondary")+'" href="'+escapeHtml(l.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(membership?publicText("REALITYメンバーシップ"):l.label)+' ↗</a>'}).join("")+'</div></div>':"")+'</div></div><div class="profile-details">'+visible("bio",textSection("ABOUT","自己紹介",t.bio))+visible("voice",voiceSection)+visible("facts",factSection("PROFILE","基本プロフィール",facts))+'<div data-participation-slot hidden></div>'+visible("activity",factSection("ACTIVITY","配信活動",activity,"activity-information"))+visible("personality",textSection("PERSONALITY","趣味・好きなもの",t.likes))+visible("fan",fanSection)+visible("gallery",lookbook)+visible("achievements",achievementSection)+visible("collab",collabHistorySection)+visible("schedule",talentSchedule.length||datasetFailed("data/schedule.json")?scheduleSection:"")+visible("news",memberNews.length||datasetFailed("data/news.json")?newsSection:"")+'</div><details class="profile-share-disclosure" id="profile-share-disclosure"><summary>'+publicText("このプロフィールを共有")+'</summary><div id="profile-share"></div></details>'+memberNavigation+'<a class="text-link profile-back" href="talents.html">'+publicText("← 参加メンバー一覧へ戻る")+'</a></article><div class="profile-lightbox" id="profile-lightbox" hidden role="dialog" aria-modal="true" aria-label="画像プレビュー"><button type="button" class="profile-lightbox-close" aria-label="閉じる">×</button><img src="" alt=""></div>';
   // Phase 3-B1: only the approved, member-bound public fields may appear here.
   const approvedProfile=publicRenewalProfile(t);
   const cover=document.createElement("div");
   cover.className="profile-renewal-cover";
   cover.setAttribute("aria-hidden","true");
   if(approvedProfile.headerImage){
    const image=document.createElement("img");
    image.alt="";
    image.decoding="async";
    image.addEventListener("error",()=>{image.remove();cover.classList.remove("has-image")},{once:true});
    cover.classList.add("has-image");
    cover.append(image);
    image.src=approvedProfile.headerImage;
   }
   profile.querySelector(".profile-top").before(cover);
   if(approvedProfile.nameEn){
    const name=document.createElement("p");
    name.className="profile-name-en";
    name.lang="en";
    name.textContent=approvedProfile.nameEn;
    profile.querySelector(".profile-intro h1").after(name);
   }
   // M08/M09: highlight next public scheduled start and annual anniversary without inventing live status.
   const highlights=document.createElement("div");highlights.className="profile-upcoming-highlights";
   const nextStream=datasetFailed("data/schedule.json")?null:nextPublicMemberSchedule(t,schedule,talents);
   if(nextStream){
    const link=document.createElement("a");link.className="profile-upcoming-card profile-next-stream";link.href=scheduleHref+"&day="+encodeURIComponent(nextStream.date);
    const label=document.createElement("small");label.textContent=publicText("次回配信予定");
    const title=document.createElement("strong");title.textContent=nextStream.title||publicText("配信");
    const date=document.createElement("time");date.dateTime=nextStream.date+(nextStream.time?"T"+nextStream.time+":00+09:00":"");date.textContent=publicDateLabel(nextStream.date)+" "+(nextStream.time||publicText("時間未定"))+" (JST)";
    link.append(label,title,date);highlights.append(link);
   }
   if(nextAnniversary){
    const remaining=anniversaryDaysRemaining(nextAnniversary.date,todayJST);
    if(remaining!==null){
     const link=document.createElement("a");link.className="profile-upcoming-card profile-anniversary-countdown";link.href="anniversary.html?member="+encodeURIComponent(t.id)+"&month="+nextAnniversary.date.slice(0,7);
     const label=document.createElement("small");label.textContent=publicText("次の記念日");
     const title=document.createElement("strong");title.textContent=publicAnniversaryTitle(nextAnniversary);
     const date=document.createElement("time");date.dateTime=nextAnniversary.date;date.textContent=publicDateLabel(nextAnniversary.date);
     const count=document.createElement("span");count.className="profile-anniversary-days";count.textContent=publicLanguage==="ja"?(remaining===0?"本日":"あと"+remaining+"日"):(remaining===0?"Today":remaining+" days");link.append(label,title,date,count);highlights.append(link);
    }
   }
   if(highlights.childElementCount)profile.querySelector(".profile-top").after(highlights);paintStreaming();
   // Move the existing event root, preserving any async content already rendered.
   const eventSlot=profile.querySelector("[data-participation-slot]"),eventRoot=document.getElementById("participation-events");
   if(eventSlot&&eventRoot&&eventRoot.dataset.scope==="member"){eventSlot.replaceWith(eventRoot);eventRoot.classList.remove("pop-section");eventRoot.classList.add("profile-section","profile-participation-events");}
   // M06: preserve native controls, without autoplay or eager audio downloads.
   const audioPlayers=[...profile.querySelectorAll(".profile-voice-item audio")];
   const voiceTime=value=>{if(!Number.isFinite(value)||value<0)return "--:--";const n=Math.floor(value);return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")};
   for(const audio of audioPlayers){
    const card=audio.closest(".profile-voice-item"),state=card.querySelector(".profile-voice-state"),time=card.querySelector(".profile-voice-time"),restart=card.querySelector(".profile-voice-restart"),error=card.querySelector(".profile-voice-error");
    const setState=label=>{const text=publicText(label);if(state.textContent!==text)state.textContent=text};
    const updateTime=()=>{time.textContent=voiceTime(audio.currentTime)+" / "+voiceTime(audio.duration);restart.disabled=!!audio.error||!Number.isFinite(audio.duration)||audio.duration<=0||audio.currentTime<=0;};
    const fail=()=>{error.hidden=false;setState("再生できません");restart.disabled=true;};
    audio.addEventListener("play",()=>{for(const other of audioPlayers)if(other!==audio)other.pause();if(audio.closest("[role=tabpanel]")?.hidden){audio.pause();return}setState("再生中")});
    audio.addEventListener("playing",()=>{error.hidden=true;setState("再生中")});
    audio.addEventListener("waiting",()=>{if(!audio.paused)setState("読み込み中")});
    audio.addEventListener("pause",()=>{if(!audio.error)setState(audio.ended?"再生完了":audio.currentTime>0?"一時停止":"再生できます");updateTime()});
    audio.addEventListener("ended",()=>{setState("再生完了");updateTime()});
    for(const event of ["loadedmetadata","durationchange","timeupdate","seeked"])audio.addEventListener(event,updateTime);
    audio.addEventListener("error",fail);if(audio.error)fail();
    restart.addEventListener("click",()=>{if(restart.disabled)return;audio.pause();audio.currentTime=0;setState("再生できます");updateTime()});
   }
   window.addEventListener("pagehide",()=>{for(const audio of audioPlayers)audio.pause()});
   const portrait=profile.querySelector(".profile-avatar"),portraitImage=portrait.querySelector("img");
   if(portraitImage){
    const fail=()=>{const placeholder=document.createElement("span");placeholder.className="pop-member-placeholder";placeholder.setAttribute("aria-hidden","true");placeholder.textContent=Array.from(t.name||"P")[0];portrait.replaceChildren(placeholder)};
    portraitImage.addEventListener("error",fail,{once:true});if(portraitImage.complete&&!portraitImage.naturalWidth)fail();
   }
   for(const link of profile.querySelectorAll("a.avatar-lookbook-item")){
    const image=link.querySelector("img");
    const fail=()=>{
     if(!link.isConnected)return;
     const card=document.createElement("div"),note=document.createElement("p");
     card.className="avatar-lookbook-item avatar-unavailable";card.dataset.lookIndex=link.dataset.lookIndex;card.hidden=link.hidden;note.textContent=publicText("画像を取得できませんでした。");
     card.append(note,link.querySelector(".lookbook-caption"));link.replaceWith(card);
    };
    image.addEventListener("error",fail,{once:true});if(image.complete&&!image.naturalWidth)fail();
   }
   const lookSelect=profile.querySelector("#lookbook-category-filter");
   if(lookSelect){
    const updateLooks=()=>{let count=0;for(const card of profile.querySelectorAll("[data-look-index]")){const entry=looks[Number(card.dataset.lookIndex)];const choice=lookSelect.value;card.hidden=!(choice==="all"||choice==="uncategorized"&&!entry.category||entry.category===lookCategories[Number(choice)]);if(!card.hidden)count++}profile.querySelector(".lookbook-filter-count").textContent=count+" / "+looks.length};
    lookSelect.addEventListener("change",updateLooks);updateLooks();
   }
   if(anniversarySection&&!hidden.has("facts"))profile.querySelector(".profile-details > .profile-section .eyebrow")&&[...profile.querySelectorAll(".profile-details > .profile-section")].find(s=>s.querySelector(".eyebrow")?.textContent==="PROFILE")?.insertAdjacentHTML("beforeend",anniversarySection);
   const works=publicMemberWorks([t],todayJST);
   if(works.length){const section=document.createElement("section");section.className="profile-section profile-works";section.id="profile-works";const eyebrow=document.createElement("span");eyebrow.className="eyebrow";eyebrow.textContent="CONTENTS";const title=document.createElement("h2");title.textContent=publicText("作品一覧");const grid=document.createElement("div");grid.className="works-grid";grid.append(...works.slice(0,6).map(publicWorkCard));const link=document.createElement("a");link.className="text-link";link.href="contents.html?member="+encodeURIComponent(t.id);link.textContent=publicText("一覧を見る →");section.append(eyebrow,title,grid,link);profile.querySelector(".profile-details").append(section);}
   const sections=[...profile.querySelectorAll(".profile-details > .profile-section")];
   const sectionIds=new Map();
   sections.forEach(section=>{if(section.id)return;const key=(section.querySelector(".eyebrow")?.textContent||"section").trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"section";const count=(sectionIds.get(key)||0)+1;sectionIds.set(key,count);section.id="profile-"+key+(count>1?"-"+count:"")});
   const foldKeys=new Set(["PERSONALITY","CREDIT","ACTIVITY GENRE"]);for(const section of sections){if(!foldKeys.has(section.querySelector(".eyebrow")?.textContent?.trim()))continue;const heading=section.querySelector("h2");if(!heading)continue;const details=document.createElement("details");details.className="profile-extra";const summary=document.createElement("summary");summary.append(heading);details.append(summary);for(const child of [...section.childNodes]){if(child.nodeType===1&&child.classList.contains("eyebrow")){child.remove();continue}details.append(child)}section.append(details)}
   // Phase 3-B3: category tabs preserve section IDs and the original event root.
   const visibleSections=()=>sections.filter(section=>!section.hidden&&section.querySelector("h2")?.textContent?.trim());
   const tabGroups=[
    {id:"about",label:"基本プロフィール"},
    {id:"activity",label:"配信活動"},
    {id:"gallery",label:"アバターギャラリー"},
    {id:"voice",label:"ボイスプロフィール"},
    {id:"fan",label:"ファン情報"},
    {id:"works",label:"作品一覧"},
    {id:"news",label:"関連するお知らせ"}
   ];
   const groupForSection=section=>section.matches(".avatar-lookbook")?"gallery":section.matches(".profile-voices")?"voice":section.matches(".fan-information")?"fan":section.matches(".profile-works")?"works":section.matches(".profile-news")?"news":section.matches(".profile-schedule,.profile-participation-events,.activity-information,.profile-collab-history")||section.id==="activity-achievements"?"activity":"about";
   const tabList=document.createElement("div");tabList.className="profile-renewal-tabs";tabList.setAttribute("role","tablist");tabList.setAttribute("aria-label",publicText("プロフィール内メニュー"));
   const detailsRoot=profile.querySelector(".profile-details");detailsRoot.className="profile-tab-panels";
   for(const group of tabGroups){
    const button=document.createElement("button");button.type="button";button.id="profile-tab-"+group.id;button.setAttribute("role","tab");button.setAttribute("aria-controls","profile-panel-"+group.id);button.textContent=publicText(group.label);button.tabIndex=-1;
    const panel=document.createElement("div");panel.id="profile-panel-"+group.id;panel.className="profile-details profile-tab-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",button.id);panel.tabIndex=0;panel.hidden=true;
    group.button=button;group.panel=panel;tabList.append(button);detailsRoot.append(panel);
   }
   for(const section of sections)tabGroups.find(group=>group.id===groupForSection(section)).panel.append(section);
   (highlights.isConnected?highlights:profile.querySelector(".profile-top")).after(tabList);
   let activeGroup=null;
   const availableGroups=()=>tabGroups.filter(group=>visibleSections().some(section=>groupForSection(section)===group.id));
   const activateProfileTab=(id,{focus=false,updateHash=false}={})=>{
    const available=availableGroups();const next=available.find(group=>group.id===id)||available[0]||null;activeGroup=next?.id||null;
    for(const group of tabGroups){
     const selected=group===next;group.button.hidden=!available.includes(group);group.button.tabIndex=selected?0:-1;group.button.setAttribute("aria-selected",String(selected));group.panel.hidden=!selected;
    }
    tabList.hidden=available.length===0;
    for(const audio of audioPlayers)if(audio.closest("[role=tabpanel]")?.hidden)audio.pause();
    if(focus)next?.button.focus();
    if(updateHash&&next&&location.hash!=="#"+next.panel.id){const url=new URL(location.href);url.hash=next.panel.id;history.pushState(null,"",url);}
   };
   for(const group of tabGroups)group.button.addEventListener("click",()=>activateProfileTab(group.id,{updateHash:true}));
   tabList.addEventListener("keydown",event=>{
    const available=availableGroups(),index=available.findIndex(group=>group.button===event.target);if(index<0)return;
    let next=index;
    if(event.key==="ArrowRight")next=(index+1)%available.length;
    else if(event.key==="ArrowLeft")next=(index+available.length-1)%available.length;
    else if(event.key==="Home")next=0;
    else if(event.key==="End")next=available.length-1;
    else return;
    event.preventDefault();activateProfileTab(available[next].id,{focus:true,updateHash:true});
   });
   const refreshProfileMenu=()=>activateProfileTab(activeGroup);
   refreshProfileMenu();
   const lightbox=profile.querySelector("#profile-lightbox"),lightboxImage=lightbox.querySelector("img");
   let lastFocus=null;const openLightbox=(src,alt)=>{lastFocus=document.activeElement;lightboxImage.src=src;lightboxImage.alt=alt;lightbox.hidden=false;document.body.classList.add("lightbox-open");lightbox.querySelector("button").focus()};
   const closeLightbox=()=>{lightbox.hidden=true;lightboxImage.removeAttribute("src");document.body.classList.remove("lightbox-open");lastFocus?.focus();lastFocus=null};
   profile.addEventListener("click",e=>{const trigger=e.target.closest("[data-lightbox-src]");if(trigger)openLightbox(trigger.dataset.lightboxSrc,trigger.querySelector("img").alt);const gallery=e.target.closest("a.avatar-lookbook-item");if(gallery){e.preventDefault();openLightbox(gallery.href,t.name+" · "+gallery.querySelector("strong").textContent)}if(e.target.closest(".profile-lightbox-close")||e.target===lightbox)closeLightbox()});
   document.addEventListener("keydown",e=>{if(lightbox.hidden)return;if(e.key==="Escape"){e.preventDefault();closeLightbox()}else if(e.key==="Tab"){e.preventDefault();lightbox.querySelector("button").focus()}});
   const openHashSection=()=>{
    const key=location.hash.slice(1),legacy=/^profile-section-(\d+)$/.exec(key);
    const group=tabGroups.find(group=>group.panel.id===key||group.button.id===key);
    if(group){if(availableGroups().includes(group))activateProfileTab(group.id);return;}
    const target=legacy?sections.filter(section=>section.id!=="participation-events")[Number(legacy[1])-1]:visibleSections().find(section=>section.id===key);
    if(target&&!target.hidden&&visibleSections().includes(target)){
     activateProfileTab(groupForSection(target));const fold=target.querySelector("details.profile-extra");if(fold)fold.open=true;
     requestAnimationFrame(()=>target.scrollIntoView({block:"start",behavior:"instant"}));
    }else if(!key)activateProfileTab(null);
   };
   if(location.hash)openHashSection();window.addEventListener("hashchange",openHashSection);
   if(eventRoot)eventRoot.addEventListener("participation-events:ready",()=>{refreshProfileMenu();if(location.hash)openHashSection();});
   const fanStatus=profile.querySelector(".profile-fan-status");
   for(const button of profile.querySelectorAll("[data-fan-copy]")){
    if(window.parent!==window||new URLSearchParams(location.search).has("cmsPreview")){button.hidden=true;continue}
    button.addEventListener("click",async()=>{
     const item=fan.find(x=>x.key===button.dataset.fanCopy);if(!item||!fanStatus)return;
     try{if(!navigator.clipboard?.writeText)throw Error("Clipboard unavailable");await navigator.clipboard.writeText(item.value);fanStatus.textContent=publicText("コピーしました。")}
     catch{const value=button.parentElement.querySelector(".profile-fan-value"),selection=window.getSelection();if(value&&selection){const range=document.createRange();range.selectNodeContents(value);selection.removeAllRanges();selection.addRange(range)}fanStatus.textContent=publicText("表示された文字列をコピーしてください。")}
    });
   }
   const shareTarget=profile.querySelector("#profile-share");mountPublicShare(shareTarget,{page:"talent.html",id:t.id,title:t.name+" | 架空事務所 ぽっぽー",label:publicText("共有方法を選ぶ")});if(shareTarget.hidden)profile.querySelector("#profile-share-disclosure").hidden=true;
   if(!shareTarget.hidden)mountDigitalProfileCard(shareTarget,t);

  }else{const robots=document.createElement("meta");robots.name="robots";robots.content="noindex,follow";document.head.append(robots);profile.innerHTML='<div class="empty-state profile-empty"><span class="eyebrow">PROFILE</span><h1>'+publicText("プロフィールは準備中です")+'</h1><p>'+publicText("お探しのプロフィールは、まだ公開されていないか、掲載を終了しています。")+'</p><a class="btn secondary" href="talents.html">'+publicText("参加メンバー一覧へ戻る")+'</a></div>'}
 }
 for(const [kind,ids] of [["talents",["cohort-filter","talent-search","role-filter","member-category-filter","activity-filter","genre-filter","member-sort","member-reset"]],["news",["news-category","news-search","news-year","news-sort","news-reset","news-more","news-member"]],["schedule",["schedule-member","schedule-day","schedule-platform","schedule-format","schedule-search","schedule-reset"]]]){
 if(datasetFailed("data/"+kind+".json")){for(const id of ids){const el=document.getElementById(id);if(el)el.disabled=true;}if(kind==="schedule")document.querySelectorAll(".schedule-period button").forEach(b=>b.disabled=true);}
 }
 const article=document.querySelector("#news-detail");
 if(article&&!markUnavailable(article,"news","記事","news.html")){
 const id=publicDetailId(),all=published(news).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))),n=all.find(x=>x.id===id);
 if(n){
 setDetailCanonical("news",n.id);
 document.title=n.title+" | NEWS | 架空事務所 ぽっぽー";
 const index=all.indexOf(n),newer=all[index-1],older=all[index+1],category=newsCategory(n.category);
 const related=all.filter(x=>x.id!==id&&newsCategory(x.category)===category).slice(0,3);
 const linked=published(talents).filter(t=>newsMemberIds(n).includes(t.id));
 const linkedSection=linked.length?'<section class="news-linked-members"><h2>'+publicText("関連メンバー")+'</h2><div class="news-linked-grid">'+linked.map(t=>'<a href="talent.html?id='+encodeURIComponent(t.id)+'">'+escapeHtml(t.name)+' →</a>').join("")+'</div></section>':"";
 const articleLink=(x,label)=>x?'<a href="news-detail.html?id='+encodeURIComponent(x.id)+'"><small>'+label+'</small><strong>'+escapeHtml(x.title)+'</strong></a>':'<span></span>';
 const body=String(n.body||"").split(/\r?\n/).map(line=>line?"<p>"+escapeHtml(line)+"</p>":"").join("");
 article.innerHTML='<article class="detail-article news-detail-article"><div class="news-detail-heading"><span class="eyebrow">'+escapeHtml(publicText(category))+'</span><time datetime="'+escapeHtml(n.date||"")+'">'+dateLabel(n.date)+'</time></div><h1>'+escapeHtml(n.title)+'</h1>'+(newsImage(n)?'<img class="pop-news-cover" src="'+escapeHtml(newsImage(n))+'" alt="">':"")+(newsLead(n)?'<p class="detail-summary">'+escapeHtml(newsLead(n))+'</p>':"")+'<div class="prose news-prose">'+body+'</div>'+linkedSection+'<div class="news-detail-footer"><details class="pop-page-share-disclosure news-share-disclosure" id="news-share-disclosure"><summary>'+publicText("この記事を共有")+'</summary><div id="news-share"></div></details><a class="text-link" href="news.html">'+publicText("← お知らせ一覧へ戻る")+'</a></div></article>'+(newer||older?'<nav class="news-neighbor-nav" aria-label="'+escapeHtml(publicText("前後の記事"))+'">'+articleLink(newer,publicText("← 新しい記事"))+articleLink(older,publicText("古い記事 →"))+'</nav>':"")+(related.length?'<section class="news-related"><h2>'+publicText("同じカテゴリーのお知らせ")+'</h2><div class="cards news-related-grid">'+related.map(newsCard).join("")+'</div></section>':"");
 const newsShare=article.querySelector("#news-share");mountPublicShare(newsShare,{page:"news-detail.html",id:n.id,title:n.title+" | 架空事務所 ぽっぽー",label:publicText("共有方法を選ぶ")});if(newsShare.hidden)article.querySelector("#news-share-disclosure").hidden=true;
 }else {const robots=document.createElement("meta");robots.name="robots";robots.content="noindex,follow";document.head.append(robots);article.innerHTML='<div class="empty-state news-detail-empty"><span class="eyebrow">NEWS</span><h1>'+publicText("記事が見つかりませんでした")+'</h1><p>'+publicText("記事が公開されていないか、掲載を終了している可能性があります。")+'</p><a class="btn secondary" href="news.html">'+publicText("お知らせ一覧へ戻る")+'</a></div>';}
 }

 const favoriteRoot=document.getElementById("favorite-members");
 if(favoriteRoot){
 const targets={schedule:document.getElementById("favorite-schedule"),anniversary:document.getElementById("favorite-anniversary"),news:document.getElementById("favorite-news")};
 const empty=(el,message)=>{el.innerHTML='<p class="empty-state">'+escapeHtml(message)+'</p>'};
 refreshFavorites=()=>{
 if(!favoriteEnabled||datasetFailed("data/talents.json")){empty(favoriteRoot,publicText("メンバー情報を取得できませんでした。"));Object.values(targets).forEach(el=>empty(el,publicText("メンバー情報を確認できません。")));return}
 if(!favoriteStorageOK){empty(favoriteRoot,publicText("ブラウザーの保存情報を読み込めませんでした。保存設定をご確認ください。"));Object.values(targets).forEach(el=>empty(el,publicText("お気に入り情報を確認できません。")));return}
 const selected=publicFavoriteMembers(talents,favorites),ids=new Set(selected.map(t=>t.id));
 favoriteRoot.innerHTML='<div class="pop-heading"><h2 id="favorite-members-heading" tabindex="-1">'+(publicFormat("saved",selected.length)??(publicEnglish?"Saved members: "+selected.length:"登録メンバー "+selected.length+"名"))+'</h2><a href="talents.html" class="text-link">'+publicText("メンバーを探す →")+'</a></div>'+(selected.length?'<div class="cards favorite-member-grid">'+selected.map(talentCard).join("")+'</div>':'<div class="empty-state">'+publicText("まだお気に入りメンバーがいません。")+'<p><a class="btn secondary" href="talents.html">'+publicText("メンバー一覧から登録する")+'</a></p></div>');
 attachMemberFallback(favoriteRoot);
 if(!selected.length){Object.values(targets).forEach(el=>empty(el,publicText("お気に入りのメンバーを登録すると表示されます。")));return}
 const upcoming=published(schedule).filter(s=>scheduleIsPublic(s,talents)&&validDay(s.date)&&s.date>=todayJST&&scheduleParticipantIds(s,talents).some(id=>ids.has(id))).sort(comparePublicSchedule);
 if(datasetFailed("data/schedule.json"))empty(targets.schedule,publicText("配信予定を取得できませんでした。"));
 else if(!upcoming.length)empty(targets.schedule,publicText("現在、掲載中の配信予定はありません。"));
 else targets.schedule.innerHTML=upcoming.map(s=>'<article class="favorite-event"><time datetime="'+escapeHtml(s.date)+'">'+dateLabel(s.date)+' '+escapeHtml(scheduleTimeKey(s.time)==="99:99"?publicText("時間未定"):s.time)+'</time><div><strong>'+escapeHtml(s.title||publicText("配信"))+'</strong><div class="schedule-meta">'+schedulePeopleHtml(s)+collabLabel(s)+'</div></div><a class="text-link" href="schedule.html?day='+encodeURIComponent(s.date)+'&amp;q='+encodeURIComponent(originalPublicRecord(s).title||"")+'">'+publicText("予定を見る →")+'</a></article>').join("");
 const anniversaries=nextAnniversaryEvents(anniversaryRecords(selected,[]).filter(e=>e.id&&ids.has(e.id)),todayJST);
 if(!anniversaries.length)empty(targets.anniversary,publicText("公開されている記念日はありません。"));
 else targets.anniversary.innerHTML=anniversaries.map(e=>'<article class="favorite-event"><time datetime="'+escapeHtml(e.date)+'">'+dateLabel(e.date)+'</time><strong>'+escapeHtml(publicAnniversaryTitle(e))+'</strong><a class="text-link" href="anniversary.html?member='+encodeURIComponent(e.id)+'&amp;month='+e.date.slice(0,7)+'">'+publicText("記念日を見る →")+'</a></article>').join("");
 const linked=published(news).filter(n=>newsMemberIds(n).some(id=>ids.has(id))).sort((a,b)=>String(b.date||"").localeCompare(String(a.date||"")));
 if(datasetFailed("data/news.json"))empty(targets.news,publicText("お知らせを取得できませんでした。"));
 else if(!linked.length)empty(targets.news,publicText("現在、関連するお知らせはありません。"));
 else targets.news.innerHTML=linked.map(n=>'<article class="favorite-event"><time datetime="'+escapeHtml(n.date||"")+'">'+dateLabel(n.date)+'</time><strong>'+escapeHtml(n.title||publicText("お知らせ"))+'</strong><a class="text-link" href="news-detail.html?id='+encodeURIComponent(n.id)+'">'+publicText("記事を読む →")+'</a></article>').join("");
 };
 refreshFavorites();
 }
})();
