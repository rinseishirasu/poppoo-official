// LR05 independent public polling client; no credentials or persistent rank cache.
const ranks=new Set(["E","D1","D2","D3","C1","C2","C3","B","A"]);
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(Date.parse(v+"T00:00:00Z")).toISOString().slice(0,10)===v;
export function parseRankSnapshot(value,now=Date.now()){
 if(value?.ok!==true||!Number.isSafeInteger(value.generatedAt)||Math.abs(now-value.generatedAt)>120000||!Array.isArray(value.ranks)||value.ranks.length>2000)throw Error("Invalid rank snapshot");
 const result=new Map();
 for(const r of value.ranks){
  if(!id(r?.memberId)||!ranks.has(r.rank)||!date(r.confirmedDate)||r.confirmedDate>new Date(value.generatedAt+9*3600000).toISOString().slice(0,10)||result.has(r.memberId))throw Error("Invalid rank row");
  result.set(r.memberId,{rank:r.rank,confirmedDate:r.confirmedDate});
 }
 return result;
}
export function createRankClient({endpoint,fetcher=globalThis.fetch,doc=globalThis.document,interval=60000,timeout=10000,onUpdate=()=>{},clock=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}){
 let running=false,generation=0,timer=null,active=null;
 const clear=()=>{if(timer!==null)clearTimer(timer);timer=null;};
 const empty=()=>onUpdate(new Map());
 const cancel=()=>{generation++;active?.abort();active=null;clear();};
 const schedule=()=>{clear();if(running&&!doc.hidden)timer=setTimer(refresh,interval);};
 async function refresh(){
  if(!running||doc.hidden||active)return;
  clear();empty(); // do not display an old consent snapshot while refreshing
  const token=++generation,controller=new AbortController();active=controller;
  const deadline=setTimer(()=>{controller.abort();if(token===generation&&running){generation++;active=null;empty();schedule();}},timeout);
  try{
   const response=await fetcher(endpoint,{method:"GET",credentials:"omit",cache:"no-store",redirect:"error",signal:controller.signal});
   if(!response.ok)throw Error("Unavailable");
   const result=parseRankSnapshot(await response.json(),clock());
   if(running&&!doc.hidden&&generation===token)onUpdate(result);
  }catch{if(running&&generation===token)empty();}
  finally{clearTimer(deadline);if(generation===token){active=null;schedule();}}
 }
 function visibility(){cancel();empty();if(running&&!doc.hidden)void refresh();}
 return {start(){if(running)return;running=true;doc.addEventListener("visibilitychange",visibility);if(!doc.hidden)void refresh();},stop(){if(!running)return;running=false;doc.removeEventListener("visibilitychange",visibility);cancel();empty();},refresh};
}
export function createRankBadge(row,doc=globalThis.document,detail=false,language="ja"){
 if(!ranks.has(row?.rank)||!date(row.confirmedDate))return null;
 const ja=language==="ja",tag=doc.createElement("span");
 tag.className="pop-liver-rank rank-"+row.rank.charAt(0).toLowerCase();
 tag.textContent=ja?"ランク "+row.rank:"Rank "+row.rank;
 tag.title=ja?"本人申告・確認日 "+row.confirmedDate:"Self-reported · confirmed "+row.confirmedDate;
 tag.setAttribute("aria-label",tag.title+" / "+tag.textContent);
 if(!detail)return tag;
 const group=doc.createElement("span");group.className="pop-liver-rank-detail";
 const note=doc.createElement("small");note.textContent=tag.title;group.append(tag,note);return group;
}
export function renderRankSlot(slot,rows,{memberId,detail=false,language="ja",doc=slot.ownerDocument}={}){
 slot.replaceChildren();const badge=id(memberId)?createRankBadge(rows.get(memberId),doc,detail,language):null;
 slot.hidden=!badge;if(badge)slot.append(badge);
}
