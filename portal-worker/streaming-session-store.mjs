// LIVE P3b/c: internal command boundary. HTTP callers must authenticate,
// enforce CSRF and provide an authoritative published schedule, not request data.
const owner=s=>s?.role==="member"&&typeof s.id==="string"&&!!s.id&&typeof s.member_id==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(s.member_id);
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const guard="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')='active')";
const MAX_SESSION_MS=12*3600000;
export async function changeStreamingSession(db,session,schedule,input,now=Date.now()){
 if(!owner(session)||!schedule||schedule.memberId!==session.member_id||schedule.published!==true||schedule.cancelled===true||schedule.recurrenceCancelled===true||!key(schedule.id)||!input||!key(input.requestId)||!["started","ended","extend"].includes(input.state)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-MAX_SESSION_MS)throw Error("Invalid streaming command");
 const {state,requestId,expectedRevision}=input;
 if(state==="extend"){
  if(!Number.isInteger(input.minutes)||input.minutes<15||input.minutes>120||expectedRevision<1)throw Error("Invalid extension");
  const delta=input.minutes*60000;
  const result=await db.prepare("INSERT INTO streaming_session_history(member_id,schedule_id,revision,account_id,request_id,state,recorded_at,expires_at) SELECT h.member_id,h.schedule_id,h.revision+1,?,?,'started',?,h.expires_at+? FROM streaming_session_history h WHERE h.member_id=? AND h.schedule_id=? AND h.revision=? AND h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id) AND h.state='started' AND h.recorded_at<=? AND h.expires_at>? AND h.expires_at+? <= (SELECT MIN(x.recorded_at)+? FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id) AND "+guard+" ON CONFLICT DO NOTHING RETURNING revision,state,recorded_at,expires_at").bind(session.id,requestId,now,delta,session.member_id,schedule.id,expectedRevision,now,now,delta,24*3600000,session.id,session.member_id).all();
  if(result.results?.length!==1)throw Error("Streaming command unavailable or conflict");
  const row=result.results[0];return {memberId:session.member_id,scheduleId:schedule.id,revision:row.revision,state:row.state,recordedAt:row.recorded_at,expiresAt:row.expires_at};
 }
 const expiresAt=state==="started"?now+MAX_SESSION_MS:null;
 // Optimistic revision and account eligibility checked in the same SQL write.
 // A start cannot replace an active start or revive a terminated occurrence.
 // An end may suppress an estimate even before a manual start.
 const result=await db.prepare("INSERT INTO streaming_session_history(member_id,schedule_id,revision,account_id,request_id,state,recorded_at,expires_at) SELECT ?,?,?,?,?,?,?,? WHERE "+guard+" AND COALESCE((SELECT MAX(revision) FROM streaming_session_history WHERE member_id=? AND schedule_id=?),0)=? AND (?='ended' OR (?='started' AND ?=0)) AND (?='ended' OR NOT EXISTS(SELECT 1 FROM streaming_session_history h WHERE h.member_id=? AND h.state='started' AND h.expires_at>? AND h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id))) AND NOT EXISTS(SELECT 1 FROM streaming_session_history WHERE member_id=? AND schedule_id=? AND state='ended') ON CONFLICT DO NOTHING RETURNING revision,state,recorded_at,expires_at").bind(session.member_id,schedule.id,expectedRevision+1,session.id,requestId,state,now,expiresAt,session.id,session.member_id,session.member_id,schedule.id,expectedRevision,state,state,expectedRevision,state,session.member_id,now,session.member_id,schedule.id).all();
 if(result.results?.length!==1)throw Error("Streaming command unavailable or conflict");
 const row=result.results[0];
 return {memberId:session.member_id,scheduleId:schedule.id,revision:row.revision,state:row.state,recordedAt:row.recorded_at,expiresAt:row.expires_at};
}

// Reserved internal identifiers cannot be supplied by a scheduled-start caller.
// The HTTP adapter must establish current membership/publication eligibility.
export async function startAdHocStreaming(db,session,requestId,now=Date.now()){
 if(!owner(session)||!key(requestId))throw Error("Invalid ad hoc command");
 const schedule={id:"adhoc-"+crypto.randomUUID(),memberId:session.member_id,published:true};
 return changeStreamingSession(db,session,schedule,{state:"started",requestId,expectedRevision:0},now);
}
export async function readActiveStreamingSession(db,session,now=Date.now()){
 if(!owner(session)||!Number.isSafeInteger(now))throw Error("Invalid session query");
 const result=await db.prepare("SELECT h.schedule_id,h.revision,h.state,h.recorded_at,h.expires_at FROM streaming_session_history h WHERE h.member_id=? AND h.state='started' AND h.expires_at>? AND h.recorded_at<=? AND h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id) AND "+guard+" LIMIT 2").bind(session.member_id,now,now,session.id,session.member_id).all();
 if(result.results.length>1)throw Error("Conflicting active sessions");
 const row=result.results[0];
 return row?{memberId:session.member_id,scheduleId:row.schedule_id,revision:row.revision,state:row.state,recordedAt:row.recorded_at,expiresAt:row.expires_at}:null;
}
