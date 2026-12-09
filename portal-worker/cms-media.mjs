// MM-E4c1: staged public media library with explicit approval.
// HTTP/CMS integration follows; git adapter must only stage an immutable file
// at the fixed path and use a non-forced ref update.
import {reserveMedia,transitionMedia} from "./media-requests.mjs";
import {mediaSha256,putReservedMedia,readReservedMedia} from "./media-storage.mjs";
import {verifyMediaPublication} from "./media-publication.mjs";
const folders=new Set(["talents","news","home","common"]),ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"};
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const sha=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const admin=async(db,actor)=>typeof actor==="string"&&!!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first();
export function cmsMediaPath(folder,id,mime){return folders.has(folder)&&uuid(id)&&Object.hasOwn(ext,mime)?"assets/images/"+folder+"/"+id+"."+ext[mime]:null}
export async function stageCmsMedia({db,kv,actor,folder,bytes,mime,imageMime,confirmed}){
 if(confirmed!==true||!await admin(db,actor)||!folders.has(folder)||!Object.hasOwn(ext,mime)||!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>5242880||imageMime(bytes,5242880)!==mime)throw Error("CMS_MEDIA_INVALID");
 const row=await reserveMedia(db,actor,{kind:"banner",mime,size:bytes.length,sha256:await mediaSha256(bytes)});
 const path=cmsMediaPath(folder,row.id,mime);
 const binding=await db.prepare("INSERT INTO cms_media_bindings(request_id,folder,actor_id,path) VALUES(?,?,?,?) RETURNING request_id").bind(row.id,folder,actor,path).first();
 if(!binding)throw Error("CMS_MEDIA_BIND_FAILED");
 await putReservedMedia(kv,row,bytes);
 const submitted=await transitionMedia(db,{id:row.id,revision:row.revision,from:"reserved",to:"submitted",actor});
 if(!submitted)throw Error("CMS_MEDIA_RECONCILIATION_REQUIRED");
 return {id:row.id,revision:submitted.revision,path};
}
async function step(db,j,actor,state,base=j.base_sha,commit=j.commit_sha){return db.prepare("UPDATE cms_media_jobs SET state=?,base_sha=?,commit_sha=?,last_actor_id=?,revision=revision+1,updated_at=unixepoch() WHERE id=? AND revision=? AND state=? RETURNING *").bind(state,base,commit,actor,j.id,j.revision,j.state).first()}
export async function recoverCmsMedia(db,actor,id){
 if(!uuid(id)||!await admin(db,actor))return null;
 const j=await db.prepare("SELECT * FROM cms_media_jobs WHERE id=? AND state IN ('preparing','prepared')").bind(id).first();
 return j?step(db,j,actor,"failed"):null;
}
export async function reconcileCmsMedia(db,git,actor,id){
 if(!uuid(id)||!await admin(db,actor))return {status:"forbidden"};
 const j=await db.prepare("SELECT * FROM cms_media_jobs WHERE id=?").bind(id).first();
 if(j?.state==="published"&&sha(j.commit_sha))return {status:"published",jobId:id,commitSha:j.commit_sha};
 if(!j||j.state!=="pushing"||!sha(j.commit_sha))return {status:"conflict"};
 const proof=await verifyMediaPublication(git,j.commit_sha);
 if(!proof.confirmed)return {status:"uncertain",jobId:id,reason:proof.reason};
 const finished=await step(db,j,actor,"published");
 const latest=finished||await db.prepare("SELECT * FROM cms_media_jobs WHERE id=?").bind(id).first();
 return latest?.state==="published"&&latest.commit_sha===j.commit_sha?{status:"published",jobId:id,commitSha:j.commit_sha}:{status:"conflict",jobId:id};
}
export async function publishCmsMedia({db,kv,git,actor,id,revision,imageMime,confirmed}){
 if(confirmed!==true||!uuid(id)||!Number.isSafeInteger(revision)||!await admin(db,actor))return {status:"forbidden"};
 const r=await db.prepare("SELECT r.id,r.owner_id AS owner,r.kind,r.mime,r.size_bytes AS size,r.sha256,r.state,r.expires_at AS expiresAt,r.revision,b.folder,b.path FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id WHERE r.id=? AND r.state='submitted' AND r.revision=? AND r.expires_at>unixepoch()+120").bind(id,revision).first();
 if(!r||cmsMediaPath(r.folder,id,r.mime)!==r.path)return {status:"conflict"};
 const bytes=await readReservedMedia(kv,r);if(!bytes||imageMime(bytes,5242880)!==r.mime)return {status:"unavailable"};
 const jobId=crypto.randomUUID();let j;
 try{j=await db.prepare("INSERT INTO cms_media_jobs(id,request_id,request_revision,actor_id,last_actor_id) VALUES(?,?,?,?,?) RETURNING *").bind(jobId,id,revision,actor,actor).first()}catch{return {status:"conflict"}}
 if(!j)return {status:"conflict"};
 try{
 const s=await git.stage({path:r.path,bytes});
 if(!sha(s?.baseSha)||!sha(s?.commitSha)||s.baseSha===s.commitSha)throw Error("CMS_MEDIA_INVALID_COMMIT");
 j=await step(db,j,actor,"prepared",s.baseSha,s.commitSha);if(!j)return {status:"conflict",jobId};
 if(await git.head()!==j.base_sha)throw Error("CMS_MEDIA_HEAD_CHANGED");
 j=await step(db,j,actor,"pushing");if(!j)return {status:"conflict",jobId};
 }catch{try{await recoverCmsMedia(db,actor,jobId)}catch{}return {status:"preparation-failed",jobId}}
 try{await git.publish({baseSha:j.base_sha,commitSha:j.commit_sha,force:false})}catch{/* read-only reconciliation below */}
 return reconcileCmsMedia(db,git,actor,jobId);
}
