// LR04: admin-only private rank overview and audited correction. Never enables public consent.
import {RANKS,initialRankState,normalizeRank,normalizeSchedule,reminderDue} from "./liver-rank-model.mjs";
import {uniqueMember,notDeleted,rankAccountState,sessionConstraint} from "./liver-rank-security.mjs";
const id=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const admin=s=>s?.role==="admin"&&id(s.id);
const authority="EXISTS(SELECT 1 FROM accounts op WHERE op.id=? AND op.role='admin' AND op.status='active')";
const life="COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')";
const base=" FROM accounts a LEFT JOIN liver_rank_history h ON h.member_id=a.member_id AND h.revision=(SELECT MAX(z.revision) FROM liver_rank_history z WHERE z.member_id=a.member_id) WHERE a.role='member' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) AND "+uniqueMember+" AND "+authority;
const select="SELECT a.id AS target_id,a.member_id AS public_id,a.status AS account_status,"+life+" AS lifecycle,h.account_id,h.target_account_id,h.revision,h.rank,h.public_opt_in,h.news_opt_in,h.reminder_enabled,h.schedule_json,h.recorded_at,h.confirmed_at,h.changed_at";
const key=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const unpack=r=>({targetId:r.target_id,publicId:r.public_id,accountStatus:r.account_status,lifecycle:r.lifecycle,state:rankAccountState(r,r.target_id)});
export const activeRankMember=r=>r.accountStatus==="active"&&r.lifecycle==="active";
export async function readAdminRanks(db,session){
 if(!admin(session))throw Error("Rank unavailable");
 const auth=await db.prepare("SELECT 1 AS allowed WHERE "+authority).bind(session.id).all();
 if(auth.results?.length!==1)throw Error("Rank unavailable");
 const live=sessionConstraint(session);
 const r=await db.prepare(select+base+live.sql+" ORDER BY a.member_id,a.id LIMIT 1001").bind(session.id,...live.args).all();
 if(r.results.length>1000)throw Error("Rank capacity exceeded");
 return r.results.map(unpack);
}
export async function readAdminRank(db,session,targetId){
 if(!admin(session)||!id(targetId))throw Error("Rank unavailable");
 const live=sessionConstraint(session);
 const r=await db.prepare(select+base+live.sql+" AND a.id=? LIMIT 2").bind(session.id,...live.args,targetId).all();
 if(r.results?.length!==1)throw Error("Rank unavailable");
 return unpack(r.results[0]);
}
export function rankStatistics(rows,now=Date.now()){
 const counts=Object.fromEntries(RANKS.map(r=>[r,0]));
 let unregistered=0,inactive=0,excluded=0,overdue=0,consented=0;
 for(const r of rows){
  if(!activeRankMember(r)){excluded++;continue;}
  const s=r.state;
  if(s.rank===null)unregistered++;else if(s.rank==="inactive")inactive++;else counts[s.rank]++;
  // Operational due status is independent of notification opt-out.
  const due=reminderDue({...s,reminderEnabled:true});
  if(due!==null&&due<=now)overdue++;
  if(RANKS.includes(s.rank)&&s.publicOptIn)consented++;
 }
 return {counts,registered:Object.values(counts).reduce((a,b)=>a+b,0),unregistered,inactive,excluded,overdue,consented,active:rows.length-excluded};
}
export async function correctAdminRank(db,session,input,now=Date.now()){
 if(!admin(session)||!input||!id(input.targetId)||!id(input.requestId)||!RANKS.includes(input.rank)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=Number.MAX_SAFE_INTEGER||typeof input.reason!=="string"||!input.reason.trim()||input.reason.trim().length>500||!Number.isSafeInteger(now)||now<0||now>Date.UTC(9999,0,1))throw Error("Invalid correction");
 const current=await readAdminRank(db,session,input.targetId),s=current.state;
 if(!key(current.publicId)||!activeRankMember(current)||s.revision!==input.expectedRevision||s.rank===input.rank||s.rank==="inactive"||s.recordedAt!==null&&now<s.recordedAt)throw Error("Rank conflict");
 const live=sessionConstraint(session);
 const target="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND "+life+"='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id) AND (SELECT COUNT(*) FROM accounts z WHERE z.role='member' AND z.member_id=a.member_id)=1)";
 const result=await db.prepare("INSERT INTO liver_rank_history(member_id,revision,account_id,request_id,action,rank,public_opt_in,news_opt_in,reminder_enabled,schedule_json,recorded_at,confirmed_at,changed_at,correction_reason,target_account_id) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+authority+live.sql+" AND "+target+" AND COALESCE((SELECT MAX(revision) FROM liver_rank_history WHERE member_id=?),0)=? ON CONFLICT DO NOTHING RETURNING revision").bind(current.publicId,s.revision+1,session.id,input.requestId,"admin_correction",input.rank,Number(s.publicOptIn),Number(s.newsOptIn),Number(s.reminderEnabled),JSON.stringify(s.schedule),now,s.confirmedAt,now,input.reason.trim(),current.targetId,session.id,...live.args,current.targetId,current.publicId,current.publicId,s.revision).all();
 if(result.results?.length!==1)throw Error("Rank conflict");
 return {revision:result.results[0].revision};
}
