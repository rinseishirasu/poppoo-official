// Pure schedule estimate. No external live verification or watch URL.
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const time=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const at=(d,t)=>date(d)&&time(t)?Date.parse(d+"T"+t+":00+09:00"):NaN;
export function estimateStreamingStatus(schedule,now){
 if(!Number.isFinite(now)||!schedule||schedule.published!==true||schedule.recurrenceCancelled===true||schedule.cancelled===true)return "unavailable";
 const start=at(schedule.date,schedule.time),end=at(schedule.endDate,schedule.endTime);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return "unknown";
 if(now<start)return "scheduled";
 if(now>=end)return "ended";
 return "estimated";
}

// Caller supplies only authenticated, authoritative current operation records.
// Unknown eligibility fails closed. A recorded end or expired start never
// falls back to the estimate for the same occurrence.
export function resolveStreamingStatus({schedule,now,eligible,operation=null}={}){
 if(eligible!==true||!Number.isFinite(now)||!schedule||schedule.published!==true||schedule.recurrenceCancelled===true||schedule.cancelled===true)return "unavailable";
 if(operation===null)return estimateStreamingStatus(schedule,now);
 if(!operation||typeof schedule.id!=="string"||!schedule.id||typeof schedule.memberId!=="string"||!schedule.memberId||operation.scheduleId!==schedule.id||operation.memberId!==schedule.memberId||!Number.isSafeInteger(operation.recordedAt)||operation.recordedAt>now)return "unknown";
 if(operation.state==="ended")return "ended";
 if(operation.state!=="started"||!Number.isSafeInteger(operation.expiresAt)||operation.expiresAt<=operation.recordedAt)return "unknown";
 return now>=operation.expiresAt?"ended":"self-reported";
}
