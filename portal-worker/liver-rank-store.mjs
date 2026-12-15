// LR01 internal member-only command boundary. HTTP adapter must authenticate and enforce CSRF.
import {initialRankState,applyRankCommand,normalizeSchedule,normalizeRank} from "./liver-rank-model.mjs";
const key=(v,n=128)=>typeof v==="string"&&v.length>=1&&v.length<=n&&/^[A-Za-z0-9_-]+$/.test(v);
const owner=s=>s?.role==="member"&&typeof s.id==="string"&&s.id.length>0&&key(s.member_id,64);
const guard="EXISTS(SELECT 1 FROM accounts a WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND COALESCE((SELECT h.state FROM member_lifecycle_history h WHERE h.member_id=a.id ORDER BY h.revision DESC LIMIT 1),'active')='active')";
const unpack=r=>({revision:r.revision,rank:normalizeRank(r.rank),publicOptIn:r.public_opt_in===1,newsOptIn:r.news_opt_in===1,reminderEnabled:r.reminder_enabled===1,schedule:normalizeSchedule(JSON.parse(r.schedule_json)),recordedAt:r.recorded_at,confirmedAt:r.confirmed_at,changedAt:r.changed_at});
export async function readMemberRank(db,session){
 if(!owner(session))throw Error("Invalid rank owner");
 const result=await db.prepare("SELECT h.* FROM accounts a LEFT JOIN liver_rank_history h ON h.member_id=a.member_id WHERE a.id=? AND a.member_id=? AND a.role='member' AND a.status='active' AND COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')='active' ORDER BY h.revision DESC LIMIT 1").bind(session.id,session.member_id).all();
 if(result.results?.length!==1)throw Error("Rank unavailable");
 const row=result.results[0];return row.revision===null?initialRankState():unpack(row);
}
export async function changeMemberRank(db,session,input,now=Date.now()){
 if(!owner(session)||!input||!key(input.requestId)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)throw Error("Invalid rank command");
 const previous=await readMemberRank(db,session);
 if(previous.revision!==input.expectedRevision||input.requireSameRank===true&&previous.rank!==input.rank)throw Error("Rank conflict");
 const next=applyRankCommand(previous,input,now);
 const result=await db.prepare("INSERT INTO liver_rank_history(member_id,revision,account_id,request_id,action,rank,public_opt_in,news_opt_in,reminder_enabled,schedule_json,recorded_at,confirmed_at,changed_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+guard+" AND COALESCE((SELECT MAX(revision) FROM liver_rank_history WHERE member_id=?),0)=? ON CONFLICT DO NOTHING RETURNING *").bind(session.member_id,next.revision,session.id,input.requestId,input.action,next.rank,Number(next.publicOptIn),Number(next.newsOptIn),Number(next.reminderEnabled),JSON.stringify(next.schedule),now,next.confirmedAt,next.changedAt,session.id,session.member_id,session.member_id,input.expectedRevision).all();
 if(result.results?.length!==1)throw Error("Rank unavailable or conflict");
 return unpack(result.results[0]);
}
