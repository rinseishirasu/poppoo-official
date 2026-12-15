// LR07-A: private in-portal reminders and deterministic achievement candidate selection.
import {RANKS,normalizeSchedule,reminderDue} from "./liver-rank-model.mjs";
const DAY=86400000;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const eligible="a.role='member' AND a.status='active' AND COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) AND (SELECT COUNT(*) FROM accounts x WHERE x.role='member' AND x.member_id=a.member_id)=1";
const latest="h.revision=(SELECT MAX(z.revision) FROM liver_rank_history z WHERE z.member_id=a.member_id)";
const created=t=>new Date(t).toISOString().replace("T"," ").slice(0,19);
export function rankReminderEvents(row,now=Date.now()){
 if(!row||!key(row.member_id)||row.reminder_enabled!==1||row.rank==="inactive"||!Number.isSafeInteger(now))return [];
 const state={rank:row.rank,reminderEnabled:true,schedule:normalizeSchedule(JSON.parse(row.schedule_json)),confirmedAt:row.confirmed_at};
 // No fabricated activation timestamp or retroactive reminders for untouched accounts.
 const due=reminderDue(state,row.first_recorded_at??null);
 if(!Number.isSafeInteger(due)||due>now)return [];
 const cycle=due+":"+(row.confirmed_at??"new");
 const make=(n,t)=>({key:"liver_rank_reminder:"+cycle+":"+n,kind:"liver_rank_reminder",category:"liver_rank_internal_only",path:"/member/rank",title:n===1?"配信者ランクの更新を確認してください":"配信者ランクが未確認です。現在のランクをご確認ください",created:created(t),seen:false});
 return [make(1,due),...(now>=due+DAY?[make(2,due+DAY)]:[])];
}
export async function readRankReminderEvents(db,accountId,now=Date.now()){
 const {results:rows}=await db.prepare("SELECT h.member_id,h.rank,h.reminder_enabled,h.schedule_json,h.confirmed_at,(SELECT MIN(z.recorded_at) FROM liver_rank_history z WHERE z.member_id=a.member_id AND z.account_id=a.id) AS first_recorded_at FROM accounts a JOIN liver_rank_history h ON h.member_id=a.member_id WHERE a.id=? AND "+eligible+" AND "+latest+" AND (h.account_id=a.id OR h.target_account_id=a.id) LIMIT 2").bind(accountId).all();
 return rows.length===1?rankReminderEvents(rows[0],now):[];
}
// Evaluate chronological, account-scoped audit history. A first A or repeated A is never a promotion.
export function achievementCandidate(records,accountId){
 let previous=null,pending=null,publicConsent=false,newsConsent=false;
 for(const r of records){
  if(r.account_id!==accountId&&r.target_account_id!==accountId)continue;
  const owner=r.account_id===accountId&&["confirm","settings"].includes(r.action);
  if(owner){
   if(r.public_opt_in!==1){publicConsent=false;pending=null;}
   if(r.news_opt_in!==1){newsConsent=false;pending=null;}
   // Require an explicit transition for this account, not inherited flags.
   if(r.public_opt_in===1&&r.prior_public_opt_in!==1)publicConsent=true;
   if(r.news_opt_in===1&&r.prior_news_opt_in!==1)newsConsent=true;
  }
  if(r.action==="confirm"&&owner){
   if(r.rank!=="A")pending=null;
   else if(previous!=="A"&&RANKS.includes(previous)&&publicConsent&&newsConsent&&r.public_opt_in===1&&r.news_opt_in===1)pending={memberId:r.member_id,accountId,revision:r.revision,confirmedAt:r.confirmed_at};
   previous=r.rank;
  }else if(["manager_correction","admin_correction"].includes(r.action)){
   // Do not infer a promotion from proxy changes. Pending publication is cancelled.
   pending=null;
  }
 }
 return pending;
}
export async function readAchievementCandidate(db,accountId){
 const {results:rows}=await db.prepare("SELECT h.member_id,h.revision,h.account_id,h.target_account_id,h.action,h.rank,h.public_opt_in,h.news_opt_in,h.confirmed_at,COALESCE(p.public_opt_in,0) AS prior_public_opt_in,COALESCE(p.news_opt_in,0) AS prior_news_opt_in FROM accounts a JOIN liver_rank_history h ON h.member_id=a.member_id LEFT JOIN liver_rank_history p ON p.member_id=h.member_id AND p.revision=h.revision-1 WHERE a.id=? AND "+eligible+" AND (h.account_id=a.id OR h.target_account_id=a.id) AND EXISTS(SELECT 1 FROM liver_rank_history last WHERE last.member_id=a.member_id AND last.revision=(SELECT MAX(z.revision) FROM liver_rank_history z WHERE z.member_id=a.member_id) AND last.rank='A' AND last.public_opt_in=1 AND last.news_opt_in=1) ORDER BY h.revision DESC LIMIT 10001").bind(accountId).all();
 // Fail closed rather than invent an initial observation when history exceeds the limit.
 if(rows.length>10000)return null;
 return achievementCandidate(rows.reverse(),accountId);
}
