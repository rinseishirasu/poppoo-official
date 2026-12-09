// MM-D1: durable approval protocol; isolated dependency-injected Git adapter.
// No HTTP routes, real Git credentials, or production publication enabled here.
import {mediaForReviewer,transitionMedia,releaseMedia} from "./media-requests.mjs";
import {readReservedMedia,deleteTerminalMedia,MEDIA_POLICY} from "./media-storage.mjs";
import {profileSlotKind,profileMediaPath} from "./profile-media.mjs";
const sha=v=>typeof v==="string"&&/^[0-9a-f]{40}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const profileKind=k=>["header","icon","lookbook"].includes(k);
const owner=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const activeAdmin=async(db,id)=>owner(id)&&!!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(id).first();
const jobSelect="SELECT * FROM media_publication_jobs WHERE id=?";
export async function mediaPublicationJob(db,actor,id){
 if(!uuid(id)||!await activeAdmin(db,actor))return null;
 return db.prepare(jobSelect).bind(id).first();
}
async function step(db,job,actor,to,base=job.base_sha,commit=job.commit_sha){
 return await db.prepare("UPDATE media_publication_jobs SET state=?,base_sha=?,commit_sha=?,last_actor_id=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state=? RETURNING *").bind(to,base,commit,actor,job.id,job.revision,job.state).first()||null;
}
export async function abandonUnpushedJob(db,actor,id){
 const j=await mediaPublicationJob(db,actor,id);
 if(!j||!["preparing","prepared"].includes(j.state))return null;
 // CAS makes an abandon race with prepare/push safe: only one transition wins.
 return step(db,j,actor,"failed");
}
// HF10-HF13: retries are read-only; never repeat the ref update.
export async function verifyMediaPublication(git,commit,attempts=3){
 if(!sha(commit))return {confirmed:false,reason:"invalid-commit"};
 let reason="not-on-main";
 for(let i=0;i<attempts;i++){
  try{
   const c=await git.compare(commit);
   if(c?.behind_by===0&&["ahead","identical"].includes(c.status)&&c.merge_base_commit?.sha===commit)return {confirmed:true};
   reason="not-on-main";
  }catch(e){
   reason=["timeout","transport","http","invalid-json","redirect","cache-option","header-format","invalid-response"].includes(e?.reason)?e.reason:"comparison-unavailable";
  }
  if(i+1<attempts)await new Promise(r=>setTimeout(r,i===0?150:400));
 }
 return {confirmed:false,reason};
}
export async function reconcileMediaPublication(db,git,actor,id){
 const j=await mediaPublicationJob(db,actor,id);
 if(j?.state==="published"&&sha(j.commit_sha))return {status:"published",jobId:id,commitSha:j.commit_sha};
 if(!j||j.state!=="pushing"||!sha(j.commit_sha))return {status:"not-reconcilable"};
 const proof=await verifyMediaPublication(git,j.commit_sha);
 if(!proof.confirmed)return {status:"uncertain",jobId:id,reason:proof.reason};
 const finished=await step(db,j,actor,"published");
 const latest=finished||await mediaPublicationJob(db,actor,id);
 return latest?.state==="published"&&latest.commit_sha===j.commit_sha?{status:"published",jobId:id,commitSha:j.commit_sha}:{status:"conflict",jobId:id};
}
export async function approveMediaHeader({db,kv,git,imageMime,actor,id,revision,datasetSha,confirmed}){
 if(confirmed!==true||!uuid(id)||!Number.isSafeInteger(revision)||revision<1||!sha(datasetSha)||!await activeAdmin(db,actor))return {status:"forbidden"};
 const row=await mediaForReviewer(db,actor,id);
 if(!row||!profileKind(row.kind)||row.state!=="submitted"||row.revision!==revision||row.expiresAt<=Math.floor(Date.now()/1000)+120)return {status:"conflict"};
 const member=await db.prepare("SELECT member_id FROM accounts WHERE id=? AND status='active' AND role='member'").bind(row.owner).first();
 if(!owner(member?.member_id)||row.memberId&&row.memberId!==member.member_id||row.slot&&profileSlotKind(row.slot)!==row.kind||!row.slot&&row.kind!=="header")return {status:"conflict"};
 const bytes=await readReservedMedia(kv,row);
 if(!bytes)return {status:"unavailable"};
 const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[row.mime];
 if(!ext||imageMime(bytes,MEDIA_POLICY.kinds[row.kind])!==row.mime)return {status:"invalid-image"};
 const slot=row.slot||"header",path=profileMediaPath(member.member_id,slot,id,row.mime);
 const profile=row.slot?{slot,requestId:id,mime:row.mime,baseSha:row.baseSha}:null;
 const jobId=crypto.randomUUID();
 let job;
 try{job=await db.prepare("INSERT INTO media_publication_jobs(id,request_id,request_revision,member_id,actor_id,last_actor_id,dataset_sha) VALUES(?,?,?,?,?,?,?) RETURNING *").bind(jobId,id,revision,member.member_id,actor,actor,datasetSha).first()}catch(e){if(/MEDIA_APPROVAL_CONFLICT|UNIQUE constraint/.test(String(e?.message)))return {status:"conflict"};throw e}
 if(!job)return {status:"conflict"};
 try{
  // Stage must validate datasetSha against a fresh registry, current member
  // visibility, the expected branch head and the deterministic path.
  const staged=await git.stage({memberId:member.member_id,path,bytes,datasetSha,...(profile?{profile}:{})});
  if(!sha(staged?.baseSha)||!sha(staged?.commitSha)||staged.baseSha===staged.commitSha)throw Error("MEDIA_INVALID_COMMIT");
  const prepared=await step(db,job,actor,"prepared",staged.baseSha,staged.commitSha);
  if(!prepared)return {status:"conflict",jobId};
  job=prepared;
  if(await git.head()!==job.base_sha)throw Error("MEDIA_HEAD_CHANGED");
  // Durable attempt marker BEFORE external ref write. No forced updates.
  const pushing=await step(db,job,actor,"pushing");
  if(!pushing)return {status:"conflict",jobId};
  job=pushing;
 }catch{
  // No external ref write has been attempted here. A possibly committed
  // "pushing" marker is deliberately never reset by this recovery path.
  try{await abandonUnpushedJob(db,actor,jobId)}catch{}
  return {status:"preparation-failed",jobId};
 }
 try{await git.publish({baseSha:job.base_sha,commitSha:job.commit_sha,force:false})}catch{/* outcome unknown: prove ancestry, never resend */}
 // Even HTTP success is not enough: require ancestry proof.
 return reconcileMediaPublication(db,git,actor,jobId);
}
export async function rejectMediaHeader(db,actor,id,revision,confirmed){
 if(confirmed!==true||!await activeAdmin(db,actor))return null;
 const row=await mediaForReviewer(db,actor,id);
 if(!row||!profileKind(row.kind)||row.state!=="submitted"||row.revision!==revision)return null;
 return transitionMedia(db,{id,revision,from:"submitted",to:"rejected",actor});
}
// At most one terminal object per invocation. No early cleanup of abandoned
// or expired reservations: an uncertain upload could still be in flight.
export async function cleanTerminalMedia(db,kv,id){
 if(!uuid(id))return {status:"invalid"};
 const row=await db.prepare("SELECT id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,expires_at AS expiresAt,terminal_at AS terminalAt,revision FROM media_requests WHERE id=? AND terminal_at IS NOT NULL AND released_at IS NULL").bind(id).first();
 if(!row)return {status:"none"};
 const now=Math.floor(Date.now()/1000);
 if(now>=row.expiresAt+120){
  const result=await releaseMedia(db,{id,revision:row.revision,method:"ttl",actor:null});
  return {status:result?"released":"conflict"};
 }
 if(now<row.terminalAt+120||!["published","rejected","withdrawn"].includes(row.state))return {status:"retained"};
 // Only a submitted upload can be cleaned early. A withdrawn reservation
 // could have an unresolved write, so retain it until TTL.
 if(row.state==="withdrawn"&&!await db.prepare("SELECT 1 AS ok FROM media_request_history WHERE request_id=? AND state='submitted'").bind(id).first())return {status:"retained"};
 try{await deleteTerminalMedia(kv,row)}catch{return {status:"retained"}}
 const result=await releaseMedia(db,{id,revision:row.revision,method:"deleted",actor:null});
 return {status:result?"released":"conflict"};
}
