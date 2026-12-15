// LR03: scope uses account IDs and the current assignment revision; rank keys use public member ID.
import {RANKS,initialRankState,normalizeRank,normalizeSchedule} from "./liver-rank-model.mjs";
import {uniqueMember,notDeleted,rankAccountState,sessionConstraint} from "./liver-rank-security.mjs";
const id=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const slot=v=>["primary","deputy"].includes(v);
const actor=s=>s&&id(s.id)&&["member","admin"].includes(s.role);
const scope=(s,m,k)=>actor(s)&&id(m)&&s.id!==m&&slot(k);
const eligible="a.role='member' AND a.status='active' AND COALESCE((SELECT l.state FROM member_lifecycle_history l WHERE l.member_id=a.id ORDER BY l.revision DESC LIMIT 1),'active')='active' AND "+uniqueMember+" AND "+notDeleted;
const base=" FROM management_active_assignments x JOIN accounts a ON a.id=x.member_id JOIN accounts op ON op.id=x.manager_id WHERE x.manager_id=? AND op.role=? AND op.status='active' AND "+eligible;
const rankKey=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const latest=" LEFT JOIN liver_rank_history h ON h.member_id=a.member_id AND h.revision=(SELECT MAX(z.revision) FROM liver_rank_history z WHERE z.member_id=a.member_id)";
const select="SELECT a.id AS target_id,a.member_id AS public_id,x.slot,x.revision AS assignment_revision,h.account_id,h.target_account_id,h.revision,h.rank,h.public_opt_in,h.news_opt_in,h.reminder_enabled,h.schedule_json,h.recorded_at,h.confirmed_at,h.changed_at";
const joinBase=base.replace(" WHERE ",latest+" WHERE ");
const row=r=>{if(!rankKey(r.public_id))throw Error("Rank unavailable");return {targetId:r.target_id,publicId:r.public_id,slot:r.slot,assignmentRevision:r.assignment_revision,state:rankAccountState(r,r.target_id)};};
export async function readManagerRanks(db,session){
 if(!actor(session))throw Error("Rank unavailable");
 const staff=await db.prepare("SELECT 1 AS allowed FROM management_active_staff s JOIN accounts a ON a.id=s.account_id WHERE a.id=? AND a.role=? AND a.status='active'").bind(session.id,session.role).all();
 if(staff.results?.length!==1)throw Error("Rank unavailable");
 const live=sessionConstraint(session);
 const r=await db.prepare(select+joinBase+live.sql+" AND a.id<>op.id ORDER BY a.member_id,x.slot LIMIT 501").bind(session.id,session.role,...live.args).all();
 if(r.results.length>500)throw Error("Rank capacity exceeded");
 return r.results.map(row);
}
export async function readManagerRank(db,session,targetId,assignmentSlot){
 if(!scope(session,targetId,assignmentSlot))throw Error("Rank unavailable");
 const live=sessionConstraint(session);
 const r=await db.prepare(select+joinBase+live.sql+" AND x.member_id=? AND x.slot=? LIMIT 2").bind(session.id,session.role,...live.args,targetId,assignmentSlot).all();
 if(r.results?.length!==1)throw Error("Rank unavailable");
 return row(r.results[0]);
}
export async function correctManagerRank(db,session,input,now=Date.now()){
 if(!input||!scope(session,input.targetId,input.slot)||!id(input.requestId)||!RANKS.includes(input.rank)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||input.expectedRevision>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(input.assignmentRevision)||input.assignmentRevision<1||typeof input.reason!=="string"||input.reason.trim().length<1||input.reason.trim().length>500||!Number.isSafeInteger(now)||now<0||now>Date.UTC(9999,0,1))throw Error("Invalid correction");
 const current=await readManagerRank(db,session,input.targetId,input.slot),s=current.state;
 if(current.assignmentRevision!==input.assignmentRevision||s.revision!==input.expectedRevision||s.rank===input.rank||s.rank==="inactive"||s.recordedAt!==null&&now<s.recordedAt)throw Error("Rank conflict");
 // A proxy correction is NOT member confirmation and never consumes an expected occurrence.
 // The public projection must withhold a corrected rank until member reconfirmation.
 const live=sessionConstraint(session);
 const guard="EXISTS(SELECT 1"+base+live.sql+" AND x.member_id=? AND x.slot=? AND x.revision=? AND a.member_id=?)";
 const r=await db.prepare("INSERT INTO liver_rank_history(member_id,revision,account_id,request_id,action,rank,public_opt_in,news_opt_in,reminder_enabled,schedule_json,recorded_at,confirmed_at,changed_at,correction_reason,target_account_id,assignment_slot,assignment_revision) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE "+guard+" AND COALESCE((SELECT MAX(revision) FROM liver_rank_history WHERE member_id=?),0)=? ON CONFLICT DO NOTHING RETURNING revision").bind(current.publicId,s.revision+1,session.id,input.requestId,"manager_correction",input.rank,Number(s.publicOptIn),Number(s.newsOptIn),Number(s.reminderEnabled),JSON.stringify(s.schedule),now,s.confirmedAt,now,input.reason.trim(),current.targetId,current.slot,current.assignmentRevision,session.id,session.role,...live.args,current.targetId,current.slot,current.assignmentRevision,current.publicId,current.publicId,s.revision).all();
 if(r.results?.length!==1)throw Error("Rank conflict");
 return {revision:r.results[0].revision};
}
