(async()=>{
 "use strict";
 const byId=id=>document.getElementById("works-"+id);
 const [grid,status,more,q,category,member,sort,reset]=["grid","status","more","search","category","member","sort","reset"].map(byId);
 const [members,releases]=await Promise.all([loadPublicData("data/talents.json"),loadData("data/showcase.json")]);
 if(datasetFailed("data/talents.json")){
  status.textContent=publicText("作品を取得できませんでした。");
  const retry=document.createElement("button");retry.type="button";retry.className="btn secondary";retry.textContent=publicText("再読み込み");retry.onclick=()=>location.reload();grid.append(retry);return;
 }
 const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 const all=publicCatalog(members,releases,today);
 const keys=[...Object.keys(MEMBER_WORK_CATEGORIES),"goods","special"];
 for(const key of keys)category.append(new Option(catalogLabel(key),key));
 for(const [id,name] of new Map(all.filter(w=>w.memberId).map(w=>[w.memberId,w.memberName])))member.append(new Option(name,id));
 const params=new URLSearchParams(location.search);
 q.value=(params.get("q")||"").slice(0,160);
 category.value=keys.includes(params.get("category"))?params.get("category"):"";
 member.value=all.some(w=>w.memberId===params.get("member"))?params.get("member"):"";
 sort.value=params.get("sort")==="old"?"old":"new";
 const normalize=v=>String(v).normalize("NFKC").toLocaleLowerCase("ja-JP").trim();
 const heading=document.querySelector("main h1"),sub=document.querySelector(".page-heading .eyebrow"),intro=document.querySelector(".page-heading p");
 const baseTitle=heading.textContent,baseIntro=intro.textContent;
 const tabs=document.createElement("div");tabs.className="air-tabs";
 for(const [title,key] of [[catalogText(9),""],...catalogLinks()]){
  const b=document.createElement("button");b.type="button";b.textContent=title;
  b.dataset.key=key;if(key){b.lang="en";b.title=catalogLabel(key)}
  b.onclick=()=>{category.value=key;refresh()};tabs.append(b);
 }
 document.querySelector(".works-filters").before(tabs);
 const dialog=document.createElement("dialog");dialog.className="air-detail";dialog.setAttribute("aria-labelledby","air-detail-title");document.body.append(dialog);
 let limit=12,active=null;
 function urlFor(item){
  const url=new URL(location.href);
  for(const [key,value] of [["q",q.value.trim()],["category",category.value],["member",member.value],["sort",sort.value==="old"?"old":""],["item",item?catalogId(item):""]]){
   if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);
  }
  return url;
 }
 function sync(){try{history.replaceState(null,"",urlFor(active))}catch{}}
 function show(item){
  active=item;
  const card=catalogCard(item,true),btn=card.querySelector("a.btn");card.querySelector("h3").id="air-detail-title";
  btn.href=item.url;btn.target="_blank";btn.rel="noopener noreferrer";btn.referrerPolicy="no-referrer";
  btn.textContent=(item.category==="goods"?catalogText(4):item.category==="special"?catalogText(5):publicText("作品を見る（外部サイト）"))+" ↗";
  if(item.until)card.querySelector("time").append(" – "+publicDateLabel(item.until));
  const close=document.createElement("button");close.type="button";close.textContent=catalogText(3)+" ×";close.className="btn secondary";close.onclick=()=>dialog.close();
  const copy=document.createElement("button");copy.type="button";copy.textContent=catalogText(11);copy.className="btn secondary";
  copy.onclick=async()=>{
   const url=new URL(catalogUrl(item),location.href);url.searchParams.set("lang",publicLanguage);
   try{await navigator.clipboard.writeText(url.href);copy.textContent=catalogText(12)}
   catch{const field=document.createElement("input");field.readOnly=true;field.value=url.href;field.setAttribute("aria-label",copy.textContent);copy.replaceWith(field);field.select()}
  };
  dialog.replaceChildren(close,card,copy);dialog.showModal();sync();
 }
 dialog.addEventListener("close",()=>{active=null;sync()});
 dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close()});
 // Keep real, public channel and project links available before the first release.
 const related=document.createElement("aside");related.className="air-tabs";grid.after(related);
 function showRelated(key){
  related.replaceChildren();
  if(q.value.trim()||member.value)return;
  const add=(title,url,external=false)=>{
   const a=document.createElement("a");a.href=url;a.textContent=title;a.className="btn secondary";
   if(external){a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer"}
   related.append(a);
  };
  if(key==="special"){
   for(const [label,path] of [["projects","projects.html"],["events","events.html"],["anniversary","anniversary.html"]])add(publicUiText(label,publicLanguage)+" →",path);
  }
  if(key!=="video")return;
  const seen=new Set();
  for(const m of members){
   if(m?.published!==true||m.isRetired||!m.name||!Array.isArray(m.links)||m.hiddenSections?.some?.(s=>s==="links"||s==="works"))continue;
   for(const l of m.links){
    if(typeof l?.url!=="string")continue;
    let u;try{u=new URL(l.url)}catch{continue}
    if(u.protocol!=="https:"||u.username||u.password||u.port||seen.has(u.href))continue;
    const youtube=["www.youtube.com","youtube.com"].includes(u.hostname)&&/^\/(@[^/]+|channel\/[A-Za-z0-9_-]+)\/?$/.test(u.pathname);
    const tiktok=["www.tiktok.com","tiktok.com"].includes(u.hostname)&&/^\/@[\w.-]+\/?$/.test(u.pathname);
    if(youtube||tiktok){seen.add(u.href);add(m.name+" · "+(youtube?"YouTube":"TikTok")+" ↗",u.href,true)}
   }
  }
 }
 function render(){
  const key=category.value,section=catalogLinks().find(([,code])=>key===code);
  heading.textContent=key?catalogLabel(key):baseTitle;
  sub.textContent=section?.[0]||"CONTENTS";
  intro.textContent=section?"POPPŌ  /  "+section[0]:baseIntro;intro.hidden=!!section;
  document.title=heading.textContent+" | POPPŌ";
  for(const b of tabs.children)b.setAttribute("aria-pressed",String(b.dataset.key===key));
  for(const a of document.querySelectorAll(".air-top a,.air-channels a")){
   if(new URL(a.href).searchParams.get("category")===key)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
  }
  const terms=normalize(q.value).split(/\s+/).filter(Boolean);
  const rows=all.filter(w=>(!key||w.category===key)&&(!member.value||w.memberId===member.value)&&terms.every(term=>normalize([w.title,w.description,w.memberName,MEMBER_WORK_CATEGORIES[w.category],catalogLabel(w.category),w.price].join(" ")).includes(term)));
  if(sort.value==="old")rows.reverse();
  grid.replaceChildren(...rows.slice(0,limit).map(w=>{
   const card=catalogCard(w);
   card.querySelector("a.btn").onclick=e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();show(w)};
   return card;
  }));
  status.textContent=rows.length?String(Math.min(limit,rows.length))+" / "+rows.length:key&&!q.value&&!member.value?catalogText(6):publicText(all.length?"条件に一致する作品はありません。":"作品はまだありません。");
  if(datasetFailed("data/showcase.json"))status.append(" "+catalogText(10));
  showRelated(key);more.hidden=limit>=rows.length;sync();
 }
 function refresh(){limit=12;render()}
 for(const control of [q,category,member,sort])control.addEventListener(control===q?"input":"change",refresh);
 reset.onclick=()=>{q.value="";category.value="";member.value="";sort.value="new";refresh()};
 more.onclick=()=>{limit+=12;render()};
 render();
 const item=all.find(w=>catalogId(w)===params.get("item"));
 if(item)show(item);
})().catch(()=>{const status=document.getElementById("works-status");if(status)status.textContent=publicText("作品を取得できませんでした。")});
