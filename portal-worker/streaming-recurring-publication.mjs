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
 const cleanup=planRecurringLifecycleCleanup({schedules:snapshot.schedules,inactiveRules:snapshot.inactiveRules??[],epochs:snapshot.epochs??[],now});
 const rows=recurringPublicationPlan({...snapshot,schedules:cleanup.schedules,now}).slice(0,MAX_BATCH-cleanup.cancelled.length);
 if(!rows.length&&!cleanup.cancelled.length)return {status:"empty",count:0};
 const epochs=new Map((snapshot.epochs??[]).map(r=>[r.ruleId,r.epoch]));
 const candidate=await io.prepare(snapshot.head,[...cleanup.schedules,...rows.map(r=>({...r,id:crypto.randomUUID(),recurrenceAuthorityEpoch:epochs.get(r.recurrenceKey.split(":")[0])??0}))]);
 if(!await io.enabled())return {status:"stale",count:0};
 const latest=await io.readSnapshot();
 if(latest.head.sha!==snapshot.head.sha||JSON.stringify(latest.owners)!==JSON.stringify(snapshot.owners)||JSON.stringify(latest.inactiveRules??[])!==JSON.stringify(snapshot.inactiveRules??[])||JSON.stringify(latest.epochs??[])!==JSON.stringify(snapshot.epochs??[])||JSON.stringify(latest.registry)!==JSON.stringify(snapshot.registry)||JSON.stringify(latest.schedules)!==JSON.stringify(snapshot.schedules))return {status:"stale",count:0};
 if([...rows,...cleanup.cancelled].some(r=>Date.parse(r.date+"T"+r.time+":00+09:00")<=io.clock()))return {status:"stale",count:0};
 try{if(!await io.publish(candidate,snapshot.head.sha))return {status:"uncertain",count:0};}
 catch{return {status:"uncertain",count:0};}
 return {status:"published",count:rows.length+cleanup.cancelled.length};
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

const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
// Only positively identified recurring solo occurrences can be withdrawn.
// Never delete rows, alter manual/collab schedules or reopen tombstones.
export function planRecurringLifecycleCleanup({schedules,inactiveRules,epochs=[],now}){
 if(!Array.isArray(schedules)||!Array.isArray(inactiveRules)||!Number.isFinite(now))throw Error("Invalid lifecycle cleanup input");
 const inactive=new Set(inactiveRules.map(r=>{if(!uuid(r.ruleId)||!eligibleId(r.memberId))throw Error("Invalid inactive rule");return r.memberId+"/"+r.ruleId;}));
 const epochMap=new Map(epochs.map(r=>{if(!uuid(r.ruleId)||!eligibleId(r.memberId)||!Number.isSafeInteger(r.epoch)||r.epoch<0)throw Error("Invalid authority epoch");return [r.memberId+"/"+r.ruleId,r.epoch];}));
 const cancelled=[];
 const candidates=schedules.filter(s=>{
  if(s?.scheduleSource!=="recurring"||s.published!==true||!uuid(s.id)||!eligibleId(s.memberId)||typeof s.recurrenceKey!=="string"||!day(s.date)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s.time||""))return false;
  const [rule,date,...extra]=s.recurrenceKey.split(":");
  return uuid(rule)&&day(date)&&!extra.length&&(inactive.has(s.memberId+"/"+rule)||(epochMap.get(s.memberId+"/"+rule)??0)>(s.recurrenceAuthorityEpoch??0))&&Date.parse(s.date+"T"+s.time+":00+09:00")>now&&(s.format===undefined||s.format==="solo")&&(s.memberIds===undefined||Array.isArray(s.memberIds)&&s.memberIds.length===1&&s.memberIds[0]===s.memberId)&&(s.guests===undefined||Array.isArray(s.guests)&&!s.guests.length);
 }).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||a.id.localeCompare(b.id)).slice(0,MAX_BATCH);
 const ids=new Set(candidates.map(s=>s.id));
 return {schedules:schedules.map(s=>{if(!ids.has(s.id))return s;cancelled.push(s);return {...s,published:false,recurrenceCancelled:true,recurrenceLifecycleCancelled:true};}),cancelled};
}
export async function readInactiveRecurringRules(db,registry){
 if(!Array.isArray(registry))throw Error("Invalid registry");
 const {results}=await db.prepare("SELECT r.rule_id,r.member_id,CASE WHEN a.id IS NOT NULL AND a.role='member' AND a.member_id=r.member_id AND a.status='active' AND COALESCE((SELECT state FROM member_lifecycle_history WHERE member_id=a.id ORDER BY revision DESC LIMIT 1),'active')='active' THEN 1 ELSE 0 END AS active FROM streaming_recurring_rules r LEFT JOIN accounts a ON a.id=r.account_id WHERE r.revision=(SELECT MAX(x.revision) FROM streaming_recurring_rules x WHERE x.rule_id=r.rule_id) ORDER BY r.rule_id LIMIT 4001").all();
 if(!Array.isArray(results)||results.length>4000)throw Error("Recurring rule inventory requires review");
 return results.filter(r=>{const matches=registry.filter(t=>t?.id===r.member_id);return r.active!==1||matches.length===1&&(matches[0].isRetired===true||matches[0].published!==true);}).map(r=>({ruleId:r.rule_id,memberId:r.member_id}));
}

export async function readRecurringEpochs(db){
 const {results}=await db.prepare("SELECT r.rule_id AS ruleId,r.member_id AS memberId,COALESCE(e.epoch,0) AS epoch FROM streaming_recurring_rules r LEFT JOIN streaming_recurring_authority_epochs e ON e.account_id=r.account_id WHERE r.revision=(SELECT MAX(x.revision) FROM streaming_recurring_rules x WHERE x.rule_id=r.rule_id) ORDER BY r.rule_id LIMIT 4001").all();
 if(!Array.isArray(results)||results.length>4000)throw Error("Recurring epoch inventory requires review");
 return results.map(r=>({ruleId:r.ruleId,memberId:r.memberId,epoch:r.epoch}));
}

 // A lifecycle epoch mismatch is a withdrawal even before Git publication.
export function recurringOccurrenceAuthorityCurrent(schedule,epochs){
 if(schedule?.scheduleSource!=="recurring")return true;
 if(typeof schedule.recurrenceKey!=="string"||!Array.isArray(epochs))return false;
 const [rule,date,...extra]=schedule.recurrenceKey.split(":");
 if(!uuid(rule)||!day(date)||extra.length)return false;
 const rows=epochs.filter(e=>e.ruleId===rule&&e.memberId===schedule.memberId);
 const epoch=schedule.recurrenceAuthorityEpoch??0;
 return rows.length===1&&Number.isSafeInteger(epoch)&&epoch>=0&&rows[0].epoch===epoch;
}
