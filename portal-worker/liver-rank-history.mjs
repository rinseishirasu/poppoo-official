// LR06: private history. Every query rechecks live actor and target scope.
import {RANKS,normalizeRank} from "./liver-rank-model.mjs";
import {notDeleted,sessionConstraint} from "./liver-rank-security.mjs";
const id=v=>typeof v==="string"&&v.length>0&&v.length<=128;
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const lifecycle="COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')";
const current="a.role='member' AND (SELECT COUNT(*) FROM accounts k WHERE k.role='member' AND k.member_id=a.member_id)=1";
const own="(h.account_id=a.id OR h.target_account_id=a.id)";
const actor="EXISTS(SELECT 1 FROM accounts op WHERE op.id=? AND op.role=? AND op.status='active')";
export async function readRankHistory(db,session,scope={mode:"member"}){
 if(!session||!id(session.id)||!scope||!["member","manager","admin"].includes(scope.mode))throw Error("History unavailable");
 const live=sessionConstraint(session);
 let guard,args;
 if(scope.mode==="member"){
  if(session.role!=="member"||!key(session.member_id))throw Error("History unavailable");
  guard="a.id=? AND a.member_id=? AND a.status='active' AND "+lifecycle+"='active'";
  args=[session.id,session.member_id];
 }else if(scope.mode==="manager"){
  if(!["admin","member"].includes(session.role)||!id(scope.targetId)||!["primary","deputy"].includes(scope.slot)||!Number.isSafeInteger(scope.assignmentRevision)||scope.assignmentRevision<1)throw Error("History unavailable");
  guard="a.id=? AND a.status='active' AND "+lifecycle+"='active' AND "+actor+" AND EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=a.id AND x.manager_id=? AND x.slot=? AND x.revision=?)";
  args=[scope.targetId,session.id,session.role,session.id,scope.slot,scope.assignmentRevision];
 }else{
  if(session.role!=="admin"||!id(scope.targetId))throw Error("History unavailable");
  guard="a.id=? AND "+actor+" AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)";
  args=[scope.targetId,session.id,"admin"];
 }
 // LEFT JOIN distinguishes authorized empty history from unauthorized scope, in the same statement.
 // Do not inherit earlier accounts' audit entries if a public member ID is reused.
 const {results:rows}=await db.prepare("SELECT a.id AS target_id,h.revision,h.action,h.rank,h.recorded_at,h.confirmed_at,h.changed_at,"+(scope.mode==="admin"?"h.correction_reason":"NULL AS correction_reason")+" FROM accounts a LEFT JOIN liver_rank_history h ON h.member_id=a.member_id AND "+own+" WHERE "+current+" AND "+notDeleted+" AND "+guard+live.sql+" ORDER BY h.revision DESC LIMIT 1001").bind(...args,...live.args).all();
 if(!rows.length)throw Error("History unavailable");
 const truncated=rows.length>1000;
 const records=rows.slice(0,1000).filter(r=>r.revision!==null).reverse().map(r=>{
  if(!Number.isSafeInteger(r.revision)||r.revision<1||!Number.isSafeInteger(r.recorded_at)||r.recorded_at<0||!["confirm","settings","manager_correction","admin_correction"].includes(r.action))throw Error("Invalid history");
  return {revision:r.revision,action:r.action,rank:normalizeRank(r.rank),recordedAt:r.recorded_at,confirmedAt:r.confirmed_at,changedAt:r.changed_at,reason:r.correction_reason??null};
 });
 return {records,truncated};
}
export function summarizeRankHistory({records,truncated=false}){
 if(!Array.isArray(records))throw Error("Invalid history");
 let previous=null,highest=null,first=true,latestConfirmed=null;
 const events=[],points=[];
 for(const r of records){
  if(r.action==="settings")continue;
  const proxy=r.action!=="confirm",valid=RANKS.includes(r.rank),prior=previous;
  let kind=proxy?"correction":first?(truncated?"confirmation":"registration"):r.rank===prior?"unchanged":!valid?"inactive":!RANKS.includes(prior)?"registration":RANKS.indexOf(r.rank)>RANKS.indexOf(prior)?"promotion":"demotion";
  if(!proxy){
   latestConfirmed=r;
   if(valid&&(highest===null||RANKS.indexOf(r.rank)>RANKS.indexOf(highest)))highest=r.rank;
   // Only member-confirmed observations are plotted; nonparticipation breaks the line.
   points.push({rank:valid?r.rank:null,at:r.recordedAt,revision:r.revision});
  }
  events.push({...r,previous:first?null:prior,kind});
  previous=r.rank;first=false;
 }
 return {events,points,highest,latestConfirmed,truncated};
}
