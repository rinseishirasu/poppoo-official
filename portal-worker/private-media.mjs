// MM-E3a: persistent private image metadata/storage primitives.
// Domain routes must authenticate and enforce target-specific authorization.
// Never expose this adapter as a generic object-ID lookup endpoint.
import {MiB,mediaSha256} from "./media-storage.mjs";
const kinds=Object.freeze({event:5*MiB,"event-master":5*MiB,badge:MiB,resource:5*MiB,project:5*MiB,content:5*MiB});
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const safe=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const meta=x=>!!x&&uuid(x.id)&&safe(x.owner)&&safe(x.targetId)&&Object.hasOwn(kinds,x.kind)&&["image/png","image/jpeg","image/webp"].includes(x.mime)&&Number.isSafeInteger(x.size)&&x.size>=24&&x.size<=kinds[x.kind]&&hash(x.sha256);
const selection="SELECT id,owner_id AS owner,kind,target_id AS targetId,mime,size_bytes AS size,sha256,state,revision,retired_at AS retiredAt FROM private_media_objects";
export function privateMediaKey(row){
 if(!meta(row))throw Error("PRIVATE_MEDIA_INVALID_METADATA");
 return "media/private/v1/"+row.id;
}
async function verify(row,bytes){
 if(!meta(row)||!(bytes instanceof Uint8Array)||bytes.length!==row.size||await mediaSha256(bytes)!==row.sha256)throw Error("PRIVATE_MEDIA_INTEGRITY");
}
export async function reservePrivateMedia(db,actor,{kind,targetId,mime,size,sha256}){
 const row={id:crypto.randomUUID(),owner:actor,kind,targetId,mime,size,sha256};
 if(!meta(row))throw Error("PRIVATE_MEDIA_INVALID_METADATA");
 return db.prepare("INSERT INTO private_media_objects(id,owner_id,kind,target_id,mime,size_bytes,sha256,actor_id) VALUES(?,?,?,?,?,?,?,?) RETURNING id,owner_id AS owner,kind,target_id AS targetId,mime,size_bytes AS size,sha256,state,revision").bind(row.id,actor,kind,targetId,mime,size,sha256,actor).first();
}
export async function putPrivateMedia(kv,row,bytes){
 if(row?.state!=="reserved"||!kv||typeof kv.put!=="function")throw Error("PRIVATE_MEDIA_NOT_WRITABLE");
 await verify(row,bytes);
 // Deliberately no expiration or expirationTtl. Immutable UUID; never reuse
 // an ID or repeat a PUT whose outcome is unknown.
 await kv.put(privateMediaKey(row),bytes);
}
export async function markPrivateMediaReady(db,row,actor){
 if(!meta(row)||row.state!=="reserved"||actor!==row.owner)return null;
 return db.prepare("UPDATE private_media_objects SET state='ready',revision=revision+1,updated_at=unixepoch(),actor_id=? WHERE id=? AND revision=? AND state='reserved' RETURNING id,state,revision").bind(actor,row.id,row.revision).first();
}
export async function readPrivateMedia(kv,row){
 if(row?.state!=="ready"||!kv||typeof kv.get!=="function")throw Error("PRIVATE_MEDIA_NOT_READABLE");
 const data=await kv.get(privateMediaKey(row),{type:"arrayBuffer",cacheTtl:60});
 if(data===null)return null;
 const bytes=new Uint8Array(data);await verify(row,bytes);return bytes;
}
// This lookup is for a domain-authorized caller, not an authorization check.
export async function privateMediaForRef(db,kind,refId){
 if(!safe(kind)||!safe(refId))return null;
 return db.prepare(selection+" WHERE state='ready' AND id=(SELECT object_id FROM private_media_refs WHERE ref_kind=? AND ref_id=?)").bind(kind,refId).first();
}
export async function retirePrivateMedia(db,id,revision,actor){
 if(!uuid(id)||!safe(actor)||!Number.isSafeInteger(revision)||revision<1)return null;
 return db.prepare("UPDATE private_media_objects SET state='retired',retired_at=unixepoch(),updated_at=unixepoch(),revision=revision+1,actor_id=? WHERE id=? AND revision=? AND state='ready' AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=?) RETURNING id,state,revision").bind(actor,id,revision,id).first();
}
export async function cleanPrivateMedia(db,kv,id,actor){
 if(!uuid(id)||!safe(actor))return {status:"invalid"};
 const admin=await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first();
 if(!admin)return {status:"forbidden"};
 const row=await db.prepare(selection+" WHERE id=? AND state='retired' AND retired_at<=unixepoch()-120 AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=?)").bind(id,id).first();
 if(!row)return {status:"retained"};
 if(!kv||typeof kv.delete!=="function")return {status:"retained"};
 try{await kv.delete(privateMediaKey(row))}catch{return {status:"retained"}}
 const result=await db.prepare("UPDATE private_media_objects SET state='released',released_at=unixepoch(),updated_at=unixepoch(),revision=revision+1,actor_id=? WHERE id=? AND revision=? AND state='retired' RETURNING id,state,revision").bind(actor,id,row.revision).first();
 return {status:result?"released":"conflict"};
}
