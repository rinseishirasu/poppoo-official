// Published recurrence occurrences have their own identity. A cancellation
// keeps a non-public tombstone so that a later cron cannot regenerate it.
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const time=v=>typeof v==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const at=(d,t)=>date(d)&&time(t)?Date.parse(d+"T"+t+":00+09:00"):NaN;
const jst=n=>new Date(n+9*3600000).toISOString();
const related=(s,m)=>s.memberId===m.id||(Array.isArray(s.memberIds)&&s.memberIds.includes(m.id))||(!s.memberId&&!Array.isArray(s.memberIds)&&s.talent===m.name);
export function ownRecurringOccurrence(s,memberId,rules){
 return s?.scheduleSource==="recurring"&&s.published===true&&s.memberId===memberId&&uuid(s.id)&&typeof s.recurrenceKey==="string"&&Array.isArray(rules)&&rules.some(r=>r.memberId===memberId&&s.recurrenceKey.startsWith(r.id+":")&&date(s.recurrenceKey.slice(r.id.length+1)))&&(s.format===undefined||s.format==="solo")&&(s.memberIds===undefined||Array.isArray(s.memberIds)&&s.memberIds.length===1&&s.memberIds[0]===memberId)&&(s.guests===undefined||Array.isArray(s.guests)&&!s.guests.length);
}
export function changeRecurringOccurrence({data,member,rules,id,action,values,now}){
 if(!Array.isArray(data)||!member||!Number.isFinite(now)||!uuid(id)||!["edit","cancel"].includes(action))throw Error("Invalid occurrence request");
 const matches=data.filter(s=>s.id===id),s=matches[0];
 if(matches.length!==1||!ownRecurringOccurrence(s,member.id,rules)||!Number.isFinite(at(s.date,s.time))||at(s.date,s.time)<=now)throw Error("Occurrence unavailable");
 if(action==="cancel")return data.map(x=>x.id===id?{...x,published:false,recurrenceCancelled:true}:x);
 const v=values||{},start=at(v.date,v.time);
 if(!Number.isFinite(start)||start<=now||!Number.isInteger(v.durationMinutes)||v.durationMinutes<15||v.durationMinutes>1440||typeof v.title!=="string"||!v.title.trim()||v.title.length>150||/[\x00-\x1f\x7f]/.test(v.title))throw Error("Invalid occurrence fields");
 const end=start+v.durationMinutes*60000;
 if(data.some(x=>{
  if(x.id===id||x.published!==true||!related(x,member))return false;
  const a=at(x.date,x.time),b=at(x.endDate,x.endTime);
  if(!Number.isFinite(a))return x.date===v.date||x.date===jst(end-1).slice(0,10);
  return Number.isFinite(b)&&b>a?start<b&&a<end:a>=start&&a<end;
 }))throw Error("Occurrence conflict");
 const item={...s,date:v.date,time:v.time,title:v.title.trim(),endDate:jst(end).slice(0,10),endTime:jst(end).slice(11,16),url:"",recurrenceEdited:true};
 return data.map(x=>x.id===id?item:x);
}
