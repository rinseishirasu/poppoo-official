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
