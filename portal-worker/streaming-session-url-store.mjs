import {normalizeRealityStreamUrl} from "./reality-stream-url.mjs";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const owner=s=>s?.role==="member"&&key(s.id)&&key(s.member_id);
const guard="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND COALESCE((SELECT state FROM member_lifecycle_history WHERE member_id=a.id ORDER BY revision DESC LIMIT 1),'active')='active')";
const latest="h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id)";
export async function changeStreamingUrl(db,session,input,now=Date.now()){
 if(!owner(session)||!input||!key(input.scheduleId)||!key(input.requestId)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(input.sessionRevision)||input.sessionRevision<1||!Number.isSafeInteger(now)||now<0||typeof input.url!=="string")throw Error("Invalid URL command");
 const url=input.url.trim()===""?null:normalizeRealityStreamUrl(input.url);
 if(url===null&&input.url.trim()!=="")throw Error("Invalid REALITY URL");
 const q="INSERT INTO streaming_session_urls(member_id,schedule_id,revision,account_id,request_id,session_revision,recorded_at,url) SELECT h.member_id,h.schedule_id,?, ?, ?,h.revision,?,? FROM streaming_session_history h WHERE h.member_id=? AND h.schedule_id=? AND h.revision=? AND "+latest+" AND h.state='started' AND h.recorded_at<=? AND h.expires_at>? AND "+guard+" AND COALESCE((SELECT MAX(u.revision) FROM streaming_session_urls u WHERE u.member_id=h.member_id AND u.schedule_id=h.schedule_id),0)=? ON CONFLICT DO NOTHING RETURNING revision,url";
 const result=await db.prepare(q).bind(input.expectedRevision+1,session.id,input.requestId,now,url,session.member_id,input.scheduleId,input.sessionRevision,now,now,session.id,session.member_id,input.expectedRevision).all();
 if(result.results?.length!==1)throw Error("URL command unavailable or conflict");
 const row=result.results[0];return {revision:row.revision,url:row.url};
}
export async function readStreamingUrl(db,session,scheduleId,now=Date.now()){
 if(!owner(session)||!key(scheduleId)||!Number.isSafeInteger(now)||now<0)throw Error("Invalid URL query");
 const q="SELECT u.revision,u.url FROM streaming_session_history h JOIN streaming_session_urls u ON u.member_id=h.member_id AND u.schedule_id=h.schedule_id WHERE h.member_id=? AND h.schedule_id=? AND "+latest+" AND h.state='started' AND h.recorded_at<=? AND h.expires_at>? AND "+guard+" ORDER BY u.revision DESC LIMIT 1";
 const result=await db.prepare(q).bind(session.member_id,scheduleId,now,now,session.id,session.member_id).all();
 const row=result.results?.[0];return row?{revision:row.revision,url:normalizeRealityStreamUrl(row.url)}:{revision:0,url:null};
}
