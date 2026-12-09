// E6 inventory and single-image private badge migration; never writes Git.
import {mediaSha256} from "./media-storage.mjs";
import {reservePrivateMedia,putPrivateMedia,privateMediaKey,markPrivateMediaReady,readPrivateMedia} from "./private-media.mjs";
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
const admin=async(db,actor)=>!!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first();
const source="SELECT master_id,mime,image_data,revision FROM achievement_badge_images WHERE master_id=? AND mime<>'' AND substr(image_data,1,3)<>X'6b763a'";
export async function legacyInventory(db){
 const specs=[
 ["avatar","SELECT COUNT(*) AS n,COALESCE(SUM(length(image_data)),0) AS bytes FROM avatar_requests"],
 ["event","SELECT COUNT(*) AS n,COALESCE(SUM(length(json_extract(payload,'$.imageData'))),0) AS bytes FROM participation_events WHERE json_type(payload,'$.imageData')='text' AND length(json_extract(payload,'$.imageData'))>0"],
 ["master","SELECT COUNT(*) AS n,COALESCE(SUM(length(data)),0) AS bytes FROM event_master_images WHERE removed=0 AND data NOT LIKE 'kv:%'"],
 ["master-job","SELECT COUNT(*) AS n,COALESCE(SUM(length(json_extract(proposal,'$.imageChange.data'))),0) AS bytes FROM event_master_jobs WHERE state IN ('prepared','ready','applying') AND json_type(proposal,'$.imageChange.data')='text' AND json_extract(proposal,'$.imageChange.data') NOT LIKE 'kv:%'"],
 ["badge","SELECT COUNT(*) AS n,COALESCE(SUM(length(image_data)),0) AS bytes FROM achievement_badge_images WHERE mime<>'' AND substr(image_data,1,3)<>X'6b763a'"]];
 return Promise.all(specs.map(async([kind,q])=>{try{return {kind,...await db.prepare(q).first()}}catch{return {kind,n:null,bytes:null}}}));
}
export async function stageLegacyBadge({db,kv,actor,id,revision,imageMime,sessionValid}){
 if(!uuid(id)||!Number.isSafeInteger(revision)||!await admin(db,actor)||!await sessionValid())return {status:"forbidden"};
 const src=await db.prepare(source).bind(id).first();
 if(!src||src.revision!==revision)return {status:"conflict"};
 const bytes=new Uint8Array(src.image_data);
 if(bytes.length<24||bytes.length>131072||imageMime(bytes)!==src.mime)return {status:"invalid-source"};
 const sha256=await mediaSha256(bytes);
 if(await db.prepare("SELECT id FROM legacy_badge_migration WHERE master_id=? AND source_revision=?").bind(id,revision).first())return {status:"already-staged"};
 const row=await reservePrivateMedia(db,actor,{kind:"badge",targetId:id,mime:src.mime,size:bytes.length,sha256});
 if(!row)return {status:"conflict"};
 const job=await db.prepare("INSERT INTO legacy_badge_migration(id,master_id,source_revision,actor_id,mime,size_bytes,sha256) VALUES(?,?,?,?,?,?,?) RETURNING id").bind(row.id,id,revision,actor,src.mime,bytes.length,sha256).first();
 if(!job||!await sessionValid())return {status:"retained",id:row.id};
 try{await putPrivateMedia(kv,row,bytes)}catch{return {status:"put-unconfirmed",id:row.id}}
 return {status:"staged",id:row.id};
}
export async function finalizeLegacyBadge({db,kv,actor,id,imageMime,sessionValid}){
 if(!uuid(id)||!await admin(db,actor)||!await sessionValid())return {status:"forbidden"};
 const job=await db.prepare("SELECT * FROM legacy_badge_migration WHERE id=? AND actor_id=? AND state='staged'").bind(id,actor).first();
 if(!job)return {status:"conflict"};
 const src=await db.prepare(source).bind(job.master_id).first();
 if(!src||src.revision!==job.source_revision||src.mime!==job.mime)return {status:"source-changed"};
 const original=new Uint8Array(src.image_data);
 if(original.length!==job.size_bytes||await mediaSha256(original)!==job.sha256||imageMime(original)!==job.mime)return {status:"source-changed"};
 let obj=await db.prepare("SELECT id,owner_id AS owner,kind,target_id AS targetId,mime,size_bytes AS size,sha256,state,revision FROM private_media_objects WHERE id=? AND state IN ('reserved','ready')").bind(id).first();
 if(!obj)return {status:"retained"};
 try{
 if(obj.state==="reserved"){
 const stored=await kv.get(privateMediaKey(obj),{type:"arrayBuffer",cacheTtl:60});
 if(!stored)return {status:"awaiting-kv"};
 const bytes=new Uint8Array(stored);
 if(bytes.length!==job.size_bytes||await mediaSha256(bytes)!==job.sha256||imageMime(bytes)!==job.mime)return {status:"integrity-failed"};
 if(!await sessionValid()||!await markPrivateMediaReady(db,obj,actor))return {status:"retained"};
 obj={...obj,state:"ready",revision:obj.revision+1};
 }
 const verified=await readPrivateMedia(kv,obj);
 if(!verified||imageMime(verified)!==job.mime||!await sessionValid())return {status:"retained"};
 const done=await db.prepare("UPDATE legacy_badge_migration SET state='done',completed_at=unixepoch() WHERE id=? AND actor_id=? AND state='staged' RETURNING id").bind(id,actor).first();
 return {status:done?"done":"conflict"};
 }catch{return {status:"retained"}}
}
