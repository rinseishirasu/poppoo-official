import {readRecurringEpochs,recurringOccurrenceAuthorityCurrent} from "./streaming-recurring-publication.mjs";
import {projectStreamingStatus} from "./streaming-public-projection.mjs";
const origins=new Set(["https://poppoo.jp","https://www.poppoo.jp","https://rinseishirasu.github.io"]);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export async function streamingPublicResponse(request,{enabled,load}){
 const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Vary":"Origin"};
 const origin=request.headers.get("Origin");
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return reply({ok:false},403);
 if(origin)headers["Access-Control-Allow-Origin"]=origin;
 if(request.method!=="GET"){headers.Allow="GET";return reply({ok:false},405);}
 if(!enabled)return reply({ok:false},404);
 try{return reply(await load());}catch{return reply({ok:false},503);}
}
export async function readPublicStreaming(db,{schedules,talents,now,watchEnabled=false,sessionEnabled=false}){
 if(!Array.isArray(schedules)||!Array.isArray(talents)||!Number.isSafeInteger(now)||now<0||schedules.length>20000||talents.length>2000)throw Error("Unavailable dataset");
 const {results:accounts}=await db.prepare("SELECT a.member_id FROM accounts a WHERE a.role='member' AND a.status='active' AND COALESCE((SELECT state FROM member_lifecycle_history WHERE member_id=a.id ORDER BY revision DESC LIMIT 1),'active')='active'").all();
 const counts=new Map();for(const t of talents)if(key(t.id))counts.set(t.id,(counts.get(t.id)||0)+1);
 const accountCounts=new Map();for(const a of accounts)accountCounts.set(a.member_id,(accountCounts.get(a.member_id)||0)+1);
 const eligible=new Set(talents.filter(t=>key(t.id)&&counts.get(t.id)===1&&t.published===true&&t.isRetired!==true&&accountCounts.get(t.id)===1).map(t=>t.id));
 const operations=new Map(),viewing=new Map(),pair=(m,s)=>m+"\u0000"+s;
 if(sessionEnabled){
  const {results:rows}=await db.prepare("SELECT h.member_id,h.schedule_id,h.revision,h.state,h.recorded_at,h.expires_at,u.revision AS url_revision,u.session_revision,u.recorded_at AS url_recorded_at,u.url FROM streaming_session_history h LEFT JOIN streaming_session_urls u ON u.member_id=h.member_id AND u.schedule_id=h.schedule_id AND u.revision=(SELECT MAX(v.revision) FROM streaming_session_urls v WHERE v.member_id=h.member_id AND v.schedule_id=h.schedule_id) WHERE h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id) AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=h.account_id AND a.member_id=h.member_id AND a.role='member' AND a.status='active' AND COALESCE((SELECT state FROM member_lifecycle_history WHERE member_id=a.id ORDER BY revision DESC LIMIT 1),'active')='active') LIMIT 20001").all();
  if(rows.length>20000)throw Error("Unavailable history");
  for(const h of rows){if(!eligible.has(h.member_id)||!key(h.schedule_id))continue;const k=pair(h.member_id,h.schedule_id);operations.set(k,{memberId:h.member_id,scheduleId:h.schedule_id,revision:h.revision,state:h.state,recordedAt:h.recorded_at,expiresAt:h.expires_at});if(h.url_revision!==null)viewing.set(k,{memberId:h.member_id,scheduleId:h.schedule_id,revision:h.url_revision,sessionRevision:h.session_revision,recordedAt:h.url_recorded_at,url:h.url});}
 }
 const epochs=schedules.some(s=>s.scheduleSource==="recurring"&&s.published===true)?await readRecurringEpochs(db):[];
 const ids=new Map();for(const s of schedules)if(key(s.id))ids.set(s.id,(ids.get(s.id)||0)+1);
 const list=[];
 const add=s=>{const k=pair(s.memberId,s.id),p=projectStreamingStatus({schedule:s,now,eligible:eligible.has(s.memberId),operation:operations.get(k)||null,viewing:viewing.get(k)||null,watchEnabled});if(p.nowStreaming)list.push({memberId:s.memberId,scheduleId:s.id,state:p.state,watchUrl:p.watchUrl});};
 for(const s of schedules)if(key(s.id)&&ids.get(s.id)===1&&!s.id.startsWith("adhoc-")&&eligible.has(s.memberId)&&recurringOccurrenceAuthorityCurrent(s,epochs))add(s);
 for(const o of operations.values())if(/^adhoc-[a-f0-9-]{36}$/.test(o.scheduleId)&&!ids.has(o.scheduleId))add({id:o.scheduleId,memberId:o.memberId,published:true});
 return {ok:true,generatedAt:now,streams:list};
}

// Cache only the public registry/schedule, never DB session or eligibility state.
// Bounded isolate-local cache, single-flight refresh, no stale-on-error fallback.
export function createStreamingDatasetLoader({ttl=15000,clock=Date.now}={}){
 let value=null,expires=0,pending=null;
 return async load=>{
  if(value&&clock()<expires)return value;
  if(pending)return pending;
  value=null;
  pending=Promise.resolve().then(load).then(next=>{
   if(!Array.isArray(next?.schedules)||!Array.isArray(next?.talents))throw Error("Invalid datasets");
   value=next;expires=clock()+ttl;return next;
  }).finally(()=>{pending=null;});
  return pending;
 };
}
export const loadStreamingDatasets=createStreamingDatasetLoader();
