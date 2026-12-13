// Pure JST recurrence planner; no DB, network or publication writes.
const DAY=86400000, MINUTE=60000, JST=9*3600000;
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const memberId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const time=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const minutes=v=>Number(v.slice(0,2))*60+Number(v.slice(3));
const timestamp=(d,t)=>Date.parse(d+"T"+t+":00+09:00");
const dayLabel=n=>new Date(n+JST).toISOString().slice(0,10);
const clockLabel=n=>new Date(n+JST).toISOString().slice(11,16);
export function normalizeRecurringRule(r){
 if(!r||!uuid(r.id)||!memberId(r.memberId)||!Array.isArray(r.weekdays)||!r.weekdays.length||r.weekdays.length>7||r.weekdays.some(d=>!Number.isInteger(d)||d<0||d>6)||new Set(r.weekdays).size!==r.weekdays.length||!time(r.startTime)||!Number.isInteger(r.durationMinutes)||r.durationMinutes<15||r.durationMinutes>1440||typeof r.title!=="string"||!r.title.trim()||r.title.length>150||/[\x00-\x1f\x7f]/.test(r.title)||typeof r.enabled!=="boolean"||!Number.isSafeInteger(r.revision)||r.revision<1||!date(r.validFrom)||!(r.validUntil===null||date(r.validUntil)&&r.validUntil>=r.validFrom))throw Error("Invalid recurring schedule");
 return {id:r.id,memberId:r.memberId,weekdays:[...r.weekdays].sort((a,b)=>a-b),startTime:r.startTime,durationMinutes:r.durationMinutes,title:r.title.trim(),enabled:r.enabled,revision:r.revision,validFrom:r.validFrom,validUntil:r.validUntil};
}
export function planRecurringSchedules({rules,existing,exceptions,member,now}){
 if(!Array.isArray(rules)||rules.length>20||!Array.isArray(existing)||!Array.isArray(exceptions)||!Number.isFinite(now)||!member||!memberId(member.id)||typeof member.name!=="string"||!member.name.trim())throw Error("Invalid planning input");
 const normalized=rules.map(normalizeRecurringRule);
 if(normalized.some(r=>r.memberId!==member.id)||new Set(normalized.map(r=>r.id)).size!==normalized.length)throw Error("Rule ownership or duplicate ID");
 const ownedRules=new Set(normalized.map(r=>r.id));
 if(exceptions.some(x=>!x||!ownedRules.has(x.ruleId)||!date(x.date)))throw Error("Invalid recurrence exception");
 const result={create:[],skipped:[]};
 // Caller must establish explicit active status, rather than guessing from
 // free-text activityStatus. Unknown, paused, retired or unpublished: no writes.
 if(member.eligible!==true)return result;
 const omitted=new Set(exceptions.map(x=>x.ruleId+":"+x.date));
 const occupied=[];
 for(const s of existing){
  if(!s||s.published!==true||!(s.memberId===member.id||(Array.isArray(s.memberIds)&&s.memberIds.includes(member.id))||(!s.memberId&&!Array.isArray(s.memberIds)&&s.talent===member.name))||!date(s.date))continue;
  // Unknown start or duration: conservative conflict for that day / exact
  // start respectively; do not invent an end time for historical records.
  if(!time(s.time)){occupied.push({date:s.date,start:null,end:null});continue;}
  const start=timestamp(s.date,s.time);
  const end=date(s.endDate)&&time(s.endTime)?timestamp(s.endDate,s.endTime):null;
  occupied.push({date:s.date,start,end:end!==null&&end>start?end:null});
 }
 const today=dayLabel(now),base=Date.parse(today+"T00:00:00+09:00");
 const candidates=[];
 for(let offset=0;offset<14;offset++){
  const d=dayLabel(base+offset*DAY),weekday=new Date(d+"T00:00:00Z").getUTCDay();
  for(const r of normalized){
   if(!r.enabled||d<r.validFrom||(r.validUntil!==null&&d>r.validUntil)||!r.weekdays.includes(weekday))continue;
   const start=timestamp(d,r.startTime),end=start+r.durationMinutes*MINUTE;
   if(start<now)continue;
   candidates.push({r,d,start,end,key:r.id+":"+d});
  }
 }
 candidates.sort((a,b)=>a.start-b.start||a.key.localeCompare(b.key));
 for(const c of candidates){
  const {r,d,start,end,key}=c;
  if(omitted.has(key)){result.skipped.push({key,reason:"exception"});continue;}
  // Keep already-published recurrence instances immutable, even after rule edits.
  // The key also protects retries against a previously published occurrence.
  if(existing.some(s=>s?.recurrenceKey===key)){result.skipped.push({key,reason:"existing-occurrence"});continue;}
  if(occupied.some(o=>o.start===null?(o.date===d||o.date===dayLabel(end-1)):o.end===null?(o.start>=start&&o.start<end):start<o.end&&o.start<end)){result.skipped.push({key,reason:"conflict"});continue;}
  result.create.push({date:d,time:r.startTime,endDate:dayLabel(end),endTime:clockLabel(end),title:r.title,platform:"REALITY",url:"",memberId:member.id,talent:member.name,published:true,scheduleSource:"recurring",recurrenceKey:key,recurrenceRuleRevision:r.revision});
  occupied.push({date:d,start,end});
 }
 return result;
}
