// Exceptions are append-only, account-owned, and never delete public records.
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const owner=s=>s?.role==="member"&&typeof s.id==="string"&&!!s.id&&typeof s.member_id==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(s.member_id);
const guard="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')='active')";
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+"T00:00:00Z"))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
const day=n=>new Date(n+9*3600000).toISOString().slice(0,10);
export async function recurringExceptionsSchemaReady(db){
 try{await db.prepare("SELECT revision_key,rule_id,occurrence_date,revision,account_id,member_id,skipped,recorded_at FROM streaming_recurring_exceptions LIMIT 0").all();return true;}catch{return false;}
}
export async function listRecurringExceptions(db,session,from){
 if(!owner(session)||!validDate(from))throw Error("Forbidden or invalid date");
 const r=await db.prepare("SELECT e.* FROM streaming_recurring_exceptions e WHERE e.account_id=? AND e.member_id=? AND e.occurrence_date>=? AND "+guard+" AND e.revision=(SELECT MAX(x.revision) FROM streaming_recurring_exceptions x WHERE x.rule_id=e.rule_id AND x.occurrence_date=e.occurrence_date) ORDER BY e.occurrence_date,e.rule_id LIMIT 2001").bind(session.id,session.member_id,from,session.id,session.member_id).all();
 if(r.results.length>2000)throw Error("Exception inventory requires review");
 return r.results.map(e=>{if(!uuid(e.rule_id)||!validDate(e.occurrence_date)||!Number.isSafeInteger(e.revision)||e.revision<1||![0,1].includes(e.skipped))throw Error("Invalid exception record");return {ruleId:e.rule_id,date:e.occurrence_date,revision:e.revision,skipped:e.skipped===1};});
}
export async function saveRecurringException(db,session,{ruleId,date,skipped,expectedRevision},now=Date.now()){
 if(!owner(session)||!uuid(ruleId)||!validDate(date)||!Number.isFinite(now)||date<day(now)||date>day(now+366*86400000)||typeof skipped!=="boolean"||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=Number.MAX_SAFE_INTEGER||(!skipped&&expectedRevision===0))throw Error("Invalid exception");
 const revision=expectedRevision+1;
 const r=await db.prepare("INSERT INTO streaming_recurring_exceptions(revision_key,rule_id,occurrence_date,revision,account_id,member_id,skipped,recorded_at) SELECT ?,?,?,?,?,?,?,unixepoch() WHERE "+guard+" AND EXISTS(SELECT 1 FROM streaming_recurring_rules r WHERE r.rule_id=? AND r.account_id=? AND r.member_id=? AND r.revision=(SELECT MAX(x.revision) FROM streaming_recurring_rules x WHERE x.rule_id=r.rule_id)) AND COALESCE((SELECT MAX(revision) FROM streaming_recurring_exceptions WHERE rule_id=? AND occurrence_date=?),0)=? AND (? > 0 OR (SELECT COUNT(DISTINCT occurrence_date) FROM streaming_recurring_exceptions WHERE rule_id=? AND occurrence_date>=?)<100) RETURNING 1 AS affected").bind(ruleId+":"+date+":"+revision,ruleId,date,revision,session.id,session.member_id,skipped?1:0,session.id,session.member_id,ruleId,session.id,session.member_id,ruleId,date,expectedRevision,expectedRevision,ruleId,day(now)).all();
 if(r.results?.length!==1||r.results[0].affected!==1)throw Error("Exception unavailable or revision conflict");
 return {ruleId,date,revision,skipped};
}
