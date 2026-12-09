// Legacy requests have no TTL. Migration requires explicit retention consent.
// The source stays pending until byte verification and atomic cutover.
import {profileSlotKind,profileSlotBase} from "./profile-media.mjs";
import {mediaSha256,mediaKey,putReservedMedia} from "./media-storage.mjs";
const safe=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const source="SELECT a.*,u.member_id FROM avatar_requests a JOIN accounts u ON u.id=a.account_id AND u.role='member' AND u.status='active' WHERE a.id=? AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE request_id=a.id AND state IN ('processing','published'))";
const allowed=async(db,actor,sessionValid)=>safe(actor)&&!!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first()&&await sessionValid();
const rowFor=(db,id)=>db.prepare("SELECT id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,expires_at AS expiresAt,revision FROM media_requests WHERE id=? AND state='reserved'").bind(id).first();
const currentMember=async(load,memberId)=>{const matches=(await load()).filter(m=>m.id===memberId&&m.published===true&&m.isRetired!==true);return matches.length===1?matches[0]:null};
export async function stageLegacyProfile({db,kv,actor,id,imageMime,sessionValid,loadMembers,consent}){
 if(consent!==true||!safe(id)||!await allowed(db,actor,sessionValid))return {status:"forbidden"};
 const src=await db.prepare(source).bind(id).first();if(!src)return {status:"conflict"};
 const member=await currentMember(loadMembers,src.member_id);if(!member)return {status:"conflict"};
 const bytes=new Uint8Array(src.image_data);
 if(bytes.length<24||bytes.length>524288||imageMime(bytes)!==src.mime||!profileSlotKind(src.slot))return {status:"invalid-source"};
 const sha256=await mediaSha256(bytes),base=await profileSlotBase(member,src.slot),newId=crypto.randomUUID();
 if(!await sessionValid())return {status:"forbidden"};
 const receipt=await db.prepare("INSERT INTO legacy_profile_migration(id,old_id,owner_id,member_id,slot,actor_id,source_created_at,mime,size_bytes,sha256,base_sha) VALUES(?,?,?,?,?,?,?,?,?,?,?) RETURNING id").bind(newId,id,src.account_id,src.member_id,src.slot,actor,src.created_at,src.mime,bytes.length,sha256,base).first();
 const row=receipt&&await rowFor(db,newId);if(!row)return {status:"retained"};
 try{await putReservedMedia(kv,row,bytes)}catch{return {status:"put-unconfirmed",id:newId}}
 return {status:"staged",id:newId};
}
export async function finalizeLegacyProfile({db,kv,actor,id,imageMime,sessionValid,loadMembers}){
 if(!safe(id)||!await allowed(db,actor,sessionValid))return {status:"forbidden"};
 const job=await db.prepare("SELECT * FROM legacy_profile_migration WHERE id=? AND state='staged' AND actor_id=?").bind(id,actor).first();
 if(!job)return {status:"conflict"};
 const src=await db.prepare(source).bind(job.old_id).first(),row=await rowFor(db,id);
 if(!src||!row||src.account_id!==job.owner_id||src.member_id!==job.member_id||src.slot!==job.slot||src.mime!==job.mime||src.created_at!==job.source_created_at)return {status:"source-changed"};
 const original=new Uint8Array(src.image_data),member=await currentMember(loadMembers,job.member_id);
 if(!member||await profileSlotBase(member,job.slot)!==job.base_sha||original.length!==job.size_bytes||await mediaSha256(original)!==job.sha256||imageMime(original)!==job.mime)return {status:"source-changed"};
 try{
 const stored=await kv.get(mediaKey(row),{type:"arrayBuffer",cacheTtl:60});if(!stored)return {status:"awaiting-kv"};
 const bytes=new Uint8Array(stored);if(bytes.length!==job.size_bytes||await mediaSha256(bytes)!==job.sha256||imageMime(bytes)!==job.mime)return {status:"integrity-failed"};
 if(!await sessionValid())return {status:"forbidden"};
 const result=await db.prepare("UPDATE legacy_profile_migration SET state='done',completed_at=unixepoch() WHERE id=? AND state='staged' AND actor_id=? RETURNING id").bind(id,actor).first();
 return {status:result?"done":"conflict"};
 }catch{return {status:"retained"}}
}
