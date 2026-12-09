// Positive exact read only. No re-upload, owner rewrite, or Git operation.
import {privateMediaKey} from "./private-media.mjs";
import {mediaSha256} from "./media-storage.mjs";
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
function decode(s){if(typeof s!=="string"||s.length>699052||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))return null;try{const r=atob(s);return btoa(r)===s?Uint8Array.from(r,c=>c.charCodeAt(0)):null}catch{return null}}
export async function handoffLegacyPrivate({db,kv,actor,id,reason,imageMime,sessionValid}){
 if(!uuid(id)||typeof reason!=="string"||!reason.trim()||reason.length>300||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first()||!await sessionValid())return {status:"forbidden"};
 try{
 const job=await db.prepare("SELECT * FROM legacy_private_migration_pending WHERE id=? AND actor_id<>?").bind(id,actor).first();
 if(!job)return {status:"conflict"};
 const row=await db.prepare("SELECT id,owner_id AS owner,kind,target_id AS targetId,mime,size_bytes AS size,sha256,state,revision FROM private_media_objects WHERE id=? AND state IN ('reserved','ready') AND updated_at<=unixepoch()-120").bind(id).first();
 if(!row||row.owner!==job.actor_id||row.kind!==job.kind||row.targetId!==job.target_id||row.sha256!==job.sha256||row.mime!==job.mime||row.size!==job.size_bytes)return {status:"retained"};
 let original;
 if(job.kind==="badge"){
 const s=await db.prepare("SELECT image_data FROM achievement_badge_images WHERE master_id=? AND revision=? AND mime=? AND substr(image_data,1,3)<>X'6b763a'").bind(job.target_id,job.source_revision,job.mime).first();
 original=s?new Uint8Array(s.image_data):null;
 }else{
 const s=await db.prepare("SELECT data FROM legacy_event_media_sources WHERE kind=? AND target_id=? AND source_revision=? AND master_revision=? AND mime=?").bind(job.kind,job.target_id,job.source_revision,job.master_revision,job.mime).first();
 original=decode(s?.data);
 }
 if(!original||original.length!==row.size||await mediaSha256(original)!==row.sha256||imageMime(original)!==row.mime)return {status:"source-changed"};
 const stored=await kv.get(privateMediaKey(row),{type:"arrayBuffer",cacheTtl:60});
 if(stored===null)return {status:"awaiting-kv"};
 const bytes=new Uint8Array(stored);
 if(bytes.length!==row.size||await mediaSha256(bytes)!==row.sha256||imageMime(bytes)!==row.mime)return {status:"integrity-failed"};
 if(!await sessionValid())return {status:"forbidden"};
 const receipt=await db.prepare("INSERT INTO legacy_private_migration_handoffs(object_id,original_actor,actor_id,object_revision,reason) VALUES(?,?,?,?,?) RETURNING object_id").bind(id,job.actor_id,actor,row.revision,reason.trim()).first();
 return {status:receipt?"done":"conflict"};
 }catch{return {status:"retained"}}
}
