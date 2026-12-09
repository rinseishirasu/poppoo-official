(async()=>{
 const grid=document.getElementById("works-grid"),status=document.getElementById("works-status"),more=document.getElementById("works-more");
 const q=document.getElementById("works-search"),category=document.getElementById("works-category"),member=document.getElementById("works-member"),sort=document.getElementById("works-sort"),reset=document.getElementById("works-reset");
 const members=await loadPublicData("data/talents.json");
 if(datasetFailed("data/talents.json")){status.textContent=publicText("作品を取得できませんでした。");const retry=document.createElement("button");retry.type="button";retry.className="btn secondary";retry.textContent=publicText("再読み込み");retry.onclick=()=>location.reload();grid.append(retry);return;}
 const all=publicMemberWorks(members,new Date(Date.now()+9*3600000).toISOString().slice(0,10));
 for(const [key,label] of Object.entries(MEMBER_WORK_CATEGORIES))category.append(new Option(publicText(label),key));
 for(const [id,name] of new Map(all.map(w=>[w.memberId,w.memberName])))member.append(new Option(name,id));
 const params=new URLSearchParams(location.search);
 q.value=(params.get("q")||"").slice(0,160);
 category.value=Object.hasOwn(MEMBER_WORK_CATEGORIES,params.get("category"))?params.get("category"):"";
 member.value=all.some(w=>w.memberId===params.get("member"))?params.get("member"):"";
 sort.value=params.get("sort")==="old"?"old":"new";
 const normalize=v=>String(v).normalize("NFKC").toLocaleLowerCase("ja-JP").trim();
 let limit=12;
 function render(){
  const terms=normalize(q.value).split(/\s+/).filter(Boolean);
  const rows=all.filter(w=>(!category.value||w.category===category.value)&&(!member.value||w.memberId===member.value)&&terms.every(term=>normalize([w.title,w.description,w.memberName,MEMBER_WORK_CATEGORIES[w.category],publicText(MEMBER_WORK_CATEGORIES[w.category])].join(" ")).includes(term)));
  if(sort.value==="old")rows.reverse();
  grid.replaceChildren(...rows.slice(0,limit).map(publicWorkCard));
  status.textContent=rows.length?String(Math.min(limit,rows.length))+" / "+rows.length:publicText(all.length?"条件に一致する作品はありません。":"作品はまだありません。");
  more.hidden=limit>=rows.length;
  const url=new URL(location.href);for(const [key,value] of [["q",q.value.trim()],["category",category.value],["member",member.value],["sort",sort.value==="old"?"old":""]]){if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);}try{history.replaceState(null,"",url);}catch{}
 }
 for(const control of [q,category,member,sort])control.addEventListener(control===q?"input":"change",()=>{limit=12;render()});
 reset.onclick=()=>{q.value="";category.value="";member.value="";sort.value="new";limit=12;render()};
 more.onclick=()=>{limit+=12;render()};
 render();
})().catch(()=>{const status=document.getElementById("works-status");if(status)status.textContent=publicText("作品を取得できませんでした。")});
