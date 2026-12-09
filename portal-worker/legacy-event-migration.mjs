import {mediaSha256} from "./media-storage.mjs";
import {reservePrivateMedia,putPrivateMedia,privateMediaKey,markPrivateMediaReady,readPrivateMedia} from "./private-media.mjs";
const safe=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const allowed=async(db,actor,sessionValid)=>safe(actor)&&!!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first()&&await sessionValid();
const read=(db,kind,id)=>db.prepare("SELECT * FROM legacy_event_media_sources WHERE kind=? AND target_id=?").bind(kind,id).first();
function decode(data){
 if(typeof data!=="string"||data.length>699052||data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))return null;
 try{const raw=atob(data);if(btoa(raw)!==data||raw.length<24||raw.length>524288)return null;return Uint8Array.from(raw,c=>c.charCodeAt(0));}catch{return null;}
}
export async function stageLegacyEvent({db,kv,actor,id,kind,revision,masterRevision,imageMime,sessionValid}){
 if(!["event","event-master"].includes(kind)||!safe(id)||!Number.isSafeInteger(revision)||!Number.isSafeInteger(masterRevision)||!await allowed(db,actor,sessionValid))return {status:"forbidden"};
 const src=await read(db,kind,id);
 if(!src||src.source_revision!==revision||src.master_revision!==masterRevision)return {status:"conflict"};
 const bytes=decode(src.data);if(!bytes||imageMime(bytes)!==src.mime)return {status:"invalid-source"};
 if(await db.prepare("SELECT id FROM legacy_event_media_migration WHERE kind=? AND target_id=? AND source_revision=? AND master_revision=?").bind(kind,id,revision,masterRevision).first())return {status:"already-staged"};
 const sha256=await mediaSha256(bytes),row=await reservePrivateMedia(db,actor,{kind,targetId:id,mime:src.mime,size:bytes.length,sha256});
 if(!row)return {status:"conflict"};
 if(kind==="event"){
 const bound=await db.prepare("INSERT INTO event_image_bindings(object_id,storage,event_id,account_id,uploader_id) VALUES(?,'private',?,?,?) RETURNING object_id").bind(row.id,id,src.account_id,actor).first();
 if(!bound)return {status:"retained",id:row.id};
 }
 const job=await db.prepare("INSERT INTO legacy_event_media_migration(id,kind,target_id,source_revision,master_revision,actor_id,mime,size_bytes,sha256) VALUES(?,?,?,?,?,?,?,?,?) RETURNING id").bind(row.id,kind,id,revision,masterRevision,actor,src.mime,bytes.length,sha256).first();
 if(!job||!await sessionValid())return {status:"retained",id:row.id};
 try{await putPrivateMedia(kv,row,bytes)}catch{return {status:"put-unconfirmed",id:row.id}}
 return {status:"staged",id:row.id};
}
export async function finalizeLegacyEvent({db,kv,actor,id,imageMime,sessionValid}){
 if(!safe(id)||!await allowed(db,actor,sessionValid))return {status:"forbidden"};
 const job=await db.prepare("SELECT * FROM legacy_event_media_migration WHERE id=? AND actor_id=? AND state='staged'").bind(id,actor).first();
 if(!job)return {status:"conflict"};
 const src=await read(db,job.kind,job.target_id),original=decode(src?.data);
 if(!src||src.source_revision!==job.source_revision||src.master_revision!==job.master_revision||src.mime!==job.mime||!original||original.length!==job.size_bytes||await mediaSha256(original)!==job.sha256||imageMime(original)!==job.mime)return {status:"source-changed"};
 let row=await db.prepare("SELECT id,owner_id AS owner,kind,target_id AS targetId,mime,size_bytes AS size,sha256,state,revision FROM private_media_objects WHERE id=? AND state IN ('reserved','ready')").bind(id).first();
 if(!row)return {status:"retained"};
 try{
 if(row.state==="reserved"){
 const stored=await kv.get(privateMediaKey(row),{type:"arrayBuffer",cacheTtl:60});if(!stored)return {status:"awaiting-kv"};
 const bytes=new Uint8Array(stored);if(bytes.length!==job.size_bytes||await mediaSha256(bytes)!==job.sha256||imageMime(bytes)!==job.mime)return {status:"integrity-failed"};
 if(!await sessionValid()||!await markPrivateMediaReady(db,row,actor))return {status:"retained"};
 row={...row,state:"ready",revision:row.revision+1};
 }
 const verified=await readPrivateMedia(kv,row);
 if(!verified||imageMime(verified)!==job.mime||!await sessionValid())return {status:"retained"};
 const done=await db.prepare("UPDATE legacy_event_media_migration SET state='done',completed_at=unixepoch() WHERE id=? AND actor_id=? AND state='staged' RETURNING id").bind(id,actor).first();
 return {status:done?"done":"conflict"};
 }catch{return {status:"retained"}}
}
