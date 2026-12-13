// LIVE P1d: prepare a bounded, append-only recurring publication batch.
import {planRecurringSchedules} from "./streaming-recurrence.mjs";
const MAX_BATCH=100;
const eligibleId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
export function recurringPublicationPlan({registry,schedules,owners,now}){
 if(!Array.isArray(registry)||!Array.isArray(schedules)||!Array.isArray(owners)||!Number.isFinite(now))throw Error("Invalid publication input");
 const ids=new Set(),keys=new Set();
 for(const s of schedules){
  if(!s||typeof s.id!=="string"||!s.id||ids.has(s.id))throw Error("Schedule identifier conflict");
  ids.add(s.id);
  if(s.recurrenceKey!==undefined){if(typeof s.recurrenceKey!=="string"||keys.has(s.recurrenceKey))throw Error("Recurrence identifier conflict");keys.add(s.recurrenceKey);}
 }
 const seen=new Set(),create=[];
 for(const o of [...owners].sort((a,b)=>String(a.memberId).localeCompare(String(b.memberId)))){
  if(!o||!eligibleId(o.memberId)||seen.has(o.memberId))throw Error("Owner conflict");
  seen.add(o.memberId);
  const matches=registry.filter(x=>x?.id===o.memberId);
  if(matches.length!==1||matches[0].published!==true||matches[0].isRetired===true||o.eligible!==true)continue;
  const plan=planRecurringSchedules({rules:o.rules,exceptions:o.exceptions,existing:[...schedules,...create],member:{id:o.memberId,name:matches[0].name,eligible:true},now});
  create.push(...plan.create);
 }
 // Earliest dates first so repeated runs can fill the horizon without
 // exceeding one bounded dataset update. Rule order breaks ties.
 create.sort((a,b)=>(a.date+" "+a.time).localeCompare(b.date+" "+b.time)||a.recurrenceKey.localeCompare(b.recurrenceKey));
 return create.slice(0,MAX_BATCH);
}
// The adapter is supplied by the existing Git publication boundary.
// No force update, automatic retry, or second ref write on an ambiguous result.
// D1/registry checks before the final ref update are best effort across stores;
// the caller must implement lifecycle exclusion/cleanup before enabling cron.
export async function publishRecurringBatch(io,now=Date.now()){
 if(!await io.enabled())return {status:"disabled",count:0};
 const snapshot=await io.readSnapshot();
 const rows=recurringPublicationPlan({...snapshot,now});
 if(!rows.length)return {status:"empty",count:0};
 const candidate=await io.prepare(snapshot.head,[...snapshot.schedules,...rows.map(r=>({...r,id:crypto.randomUUID()}))]);
 if(!await io.enabled())return {status:"stale",count:0};
 const latest=await io.readSnapshot();
 if(latest.head.sha!==snapshot.head.sha||JSON.stringify(latest.owners)!==JSON.stringify(snapshot.owners)||JSON.stringify(latest.registry)!==JSON.stringify(snapshot.registry)||JSON.stringify(latest.schedules)!==JSON.stringify(snapshot.schedules))return {status:"stale",count:0};
 if(rows.some(r=>Date.parse(r.date+"T"+r.time+":00+09:00")<io.clock()))return {status:"stale",count:0};
 try{if(!await io.publish(candidate,snapshot.head.sha))return {status:"uncertain",count:0};}
 catch{return {status:"uncertain",count:0};}
 return {status:"published",count:rows.length};
}

// The lifecycle history is keyed by account ID, not the public member ID.
// Read current authority each time; leave all recurrence rules/history intact.
export async function readRecurringEligibleOwners(db){
 const result=await db.prepare("SELECT DISTINCT a.id,a.member_id,a.role FROM accounts a JOIN streaming_recurring_rules r ON r.account_id=a.id AND r.member_id=a.member_id WHERE a.role='member' AND a.status='active' AND COALESCE((SELECT state FROM member_lifecycle_history WHERE member_id=a.id ORDER BY revision DESC LIMIT 1),'active')='active' ORDER BY a.member_id,a.id LIMIT 201").all();
 if(!Array.isArray(result?.results)||result.results.length>200)throw Error("Recurring owner inventory requires review");
 const seen=new Set();
 for(const owner of result.results){
  if(!eligibleId(owner.member_id)||seen.has(owner.member_id))throw Error("Recurring owner conflict");
  seen.add(owner.member_id);
 }
 return result.results;
}
