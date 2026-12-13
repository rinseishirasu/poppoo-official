// Shared public-page polling client. No cookies, local storage or fallback to stale data.
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const watch=v=>typeof v==="string"&&/^https:\/\/reality\.app\/viewer\/[1-9][0-9]{0,19}$/.test(v)?v:null;
export function parseStreamingSnapshot(value,now=Date.now()){
 if(value?.ok!==true||!Number.isSafeInteger(value.generatedAt)||Math.abs(now-value.generatedAt)>120000||!Array.isArray(value.streams)||value.streams.length>2000)throw Error("Invalid snapshot");
 const result=[],seen=new Set();
 for(const row of value.streams){
  if(!id(row?.memberId)||!id(row.scheduleId)||!["estimated","self-reported"].includes(row.state))throw Error("Invalid stream");
  const k=row.memberId+"/"+row.scheduleId;if(seen.has(k))throw Error("Duplicate stream");seen.add(k);
  result.push({memberId:row.memberId,scheduleId:row.scheduleId,state:row.state,watchUrl:row.state==="self-reported"?watch(row.watchUrl):null});
 }
 return result;
}
export function createStreamingClient({endpoint,fetcher=globalThis.fetch,doc=globalThis.document,interval=60000,timeout=10000,onUpdate=()=>{},clock=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}){
 let running=false,generation=0,timer=null,active=null;
 const clear=()=>{if(timer!==null)clearTimer(timer);timer=null;};
 const cancel=()=>{generation++;active?.abort();active=null;clear();};
 const publish=rows=>onUpdate(rows);
 const schedule=()=>{clear();if(running&&!doc.hidden)timer=setTimer(refresh,interval);};
 async function refresh(){
  if(!running||doc.hidden||active)return;
  clear();const token=++generation,controller=new AbortController();active=controller;
  const deadline=setTimer(()=>{controller.abort();if(token===generation&&running){generation++;active=null;publish([]);schedule();}},timeout);
  try{
   const response=await fetcher(endpoint,{method:"GET",credentials:"omit",cache:"no-store",redirect:"error",signal:controller.signal});
   if(!response.ok)throw Error("Unavailable");
   const rows=parseStreamingSnapshot(await response.json(),clock());
   if(running&&!doc.hidden&&generation===token)publish(rows);
  }catch{if(running&&generation===token)publish([]);}
  finally{clearTimer(deadline);if(generation===token){active=null;schedule();}}
 }
 function visibility(){cancel();publish([]);if(running&&!doc.hidden)void refresh();}
 return {start(){if(running)return;running=true;doc.addEventListener("visibilitychange",visibility);if(!doc.hidden)void refresh();},stop(){if(!running)return;running=false;doc.removeEventListener("visibilitychange",visibility);cancel();publish([]);},refresh};
}

// Only a dedicated non-link slot should be used; never nest watch anchors
// inside an existing member-card navigation anchor.
export function selectStreamingRow(rows,memberId,scheduleId=null){
 if(!id(memberId)||(scheduleId!==null&&!id(scheduleId))||!Array.isArray(rows))return null;
 const matches=rows.filter(r=>r?.memberId===memberId&&(scheduleId===null||r.scheduleId===scheduleId));
 const self=matches.filter(r=>r.state==="self-reported");
 if(self.length===1)return {...self[0],watchUrl:watch(self[0].watchUrl)};
 if(self.length>1)return {...self[0],watchUrl:null};
 const estimated=matches.find(r=>r.state==="estimated");
 return estimated?{...estimated,watchUrl:null}:null;
}
export function renderStreamingSlot(slot,rows,{memberId,scheduleId=null,allowWatch=true,doc=slot.ownerDocument}={}){
 slot.replaceChildren();
 const row=selectStreamingRow(rows,memberId,scheduleId);
 slot.hidden=!row;
 if(!row)return;
 const tag=doc.createElement("span");
 tag.className="pop-streaming-tag "+(row.state==="self-reported"?"is-reported":"is-estimated");
 tag.textContent="Now Streaming";
 const note=doc.createElement("span");note.className="pop-streaming-note";
 note.textContent=row.state==="self-reported"?"本人申告による配信中":"配信予定に基づく推定";
 slot.append(tag,note);
 if(allowWatch===true&&row.state==="self-reported"&&row.watchUrl){
  const link=doc.createElement("a");link.className="pop-streaming-watch";
  link.href=row.watchUrl;link.target="_blank";link.rel="noopener noreferrer";
  link.textContent="REALITYで視聴する";slot.append(link);
 }
}
