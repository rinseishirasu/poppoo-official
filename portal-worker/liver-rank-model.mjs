// LR01: self-reported state, no external rank calculation. All calendar inputs are JST.
export const RANKS=Object.freeze(["E","D1","D2","D3","C1","C2","C3","B","A"]);
const DAY=86400000,HOUR=3600000,JST=9*HOUR;
const fail=()=>{throw Error("Invalid rank state");};
const instant=x=>Number.isSafeInteger(x)&&x>=0&&x<=Date.UTC(9999,0,1)-14*DAY;
const dateOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>="1970-01-01"&&x<="9998-12-31"&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x;
const timeOK=x=>typeof x==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
const bool=x=>typeof x==="boolean";
const localDay=ms=>new Date(ms+JST).toISOString().slice(0,10);
const at=(date,time)=>Date.parse(date+"T"+(time??"00:00")+":00+09:00");
const plusDays=(date,days)=>new Date(Date.parse(date+"T00:00:00Z")+days*DAY).toISOString().slice(0,10);
export function normalizeRank(rank){if(rank===null||rank==="inactive"||RANKS.includes(rank))return rank;return fail();}
export function normalizeSchedule(s={}){
 if(!s||typeof s!=="object"||Array.isArray(s))return fail();
 const {weekday=null,time=null,nextDate=null,nextTime=null,dateReminderTime="18:00"}=s;
 if(weekday!==null&&(!Number.isInteger(weekday)||weekday<0||weekday>6)||time!==null&&(!timeOK(time)||weekday===null)||nextDate!==null&&!dateOK(nextDate)||nextTime!==null&&(!timeOK(nextTime)||nextDate===null)||!timeOK(dateReminderTime))return fail();
 return {weekday,time,nextDate,nextTime,dateReminderTime};
}
// Strictly following a previous expected occurrence, or the first occurrence at/after a settings edit.
export function nextWeekly(s,reference,{strict=false}={}){
 s=normalizeSchedule(s);if(!instant(reference))return fail();if(s.weekday===null)return null;
 const d=localDay(reference),wd=new Date(d+"T00:00:00Z").getUTCDay();
 let date=plusDays(d,(s.weekday-wd+7)%7);
 const point=at(date,s.time);
 // A date-only setting includes the whole local day; a consumed date advances by seven days.
 if(s.time===null?(strict&&date===d):(point<reference||(strict&&point===reference)))date=plusDays(date,7);
 return date;
}
export function expectedOccurrence(s){
 s=normalizeSchedule(s);if(s.nextDate===null)return null;
 return {date:s.nextDate,time:s.nextTime,startsAt:at(s.nextDate,s.nextTime),remindAt:s.nextTime===null?at(s.nextDate,s.dateReminderTime):at(s.nextDate,s.nextTime)+HOUR};
}
export function reminderDue(state,activationAt=null){
 if(!state||state.reminderEnabled!==true||state.rank==="inactive")return null;
 const expected=expectedOccurrence(state.schedule);
 if(expected)return expected.remindAt;
 const base=state.confirmedAt??activationAt;
 return instant(base)?base+7*DAY:null;
}
export function initialRankState(){return {revision:0,rank:null,publicOptIn:false,reminderEnabled:true,schedule:normalizeSchedule(),recordedAt:null,confirmedAt:null,changedAt:null};}
export function applyRankCommand(previous,input,now){
 if(!instant(now)||!previous||!input||!["confirm","settings"].includes(input.action)||!Number.isSafeInteger(previous.revision)||previous.revision<0||previous.revision>=Number.MAX_SAFE_INTEGER||previous.recordedAt!==null&&now<previous.recordedAt)return fail();
 const state={...previous,revision:previous.revision+1,recordedAt:now};
 if(input.action==="confirm"){
  const rank=normalizeRank(input.rank);if(rank===null)return fail();
  state.rank=rank;state.confirmedAt=now;
  if(rank!==previous.rank)state.changedAt=now;
 }
 if(Object.hasOwn(input,"publicOptIn")){if(!bool(input.publicOptIn))return fail();state.publicOptIn=input.publicOptIn;}
 if(Object.hasOwn(input,"reminderEnabled")){if(!bool(input.reminderEnabled))return fail();state.reminderEnabled=input.reminderEnabled;}
 if(state.rank===null||state.rank==="inactive")state.publicOptIn=false;
 if(Object.hasOwn(input,"schedule")){
  const s=normalizeSchedule(input.schedule);
  // An explicit date can be today, but cannot precede today. No automatic external date inference.
  if(s.nextDate!==null&&s.nextDate<localDay(now))return fail();
  if(s.nextDate===null&&s.weekday!==null){s.nextDate=nextWeekly(s,now);s.nextTime=s.time;}
  state.schedule=s;
 }else if(input.action==="confirm"){
  const s=normalizeSchedule(previous.schedule),expected=expectedOccurrence(s);
  if(expected&&now>=expected.startsAt){
   s.nextDate=s.weekday===null?null:nextWeekly(s,now,{strict:true});
   s.nextTime=s.nextDate===null?null:s.time;
   // A late confirmation on a later date can be followed by today's future scheduled time.
   state.schedule=s;
  }
 }
 return state;
}
