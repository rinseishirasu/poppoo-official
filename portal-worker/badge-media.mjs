// MM-E4a: private durable badge images. No GitHub publication or arbitrary URLs.
import {mediaSha256} from "./media-storage.mjs";
import {reservePrivateMedia,putPrivateMedia,markPrivateMediaReady,readPrivateMedia,privateMediaForRef} from "./private-media.mjs";
const safe=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const marker=b=>new TextDecoder().decode(new Uint8Array(b));
export async function prepareBadgeMedia({db,kv,actor,id,revision,bytes,mime,imageMime}){
 if(!safe(actor)||!safe(id)||!Number.isSafeInteger(revision)||revision<0||!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>131072||typeof imageMime!=="function"||imageMime(bytes)!==mime)throw Error("BADGE_MEDIA_INVALID");
 const allowed=await db.prepare("SELECT 1 AS ok FROM achievement_badge_master m JOIN accounts a ON a.id=? AND a.role='admin' AND a.status='active' WHERE m.id=? AND COALESCE((SELECT revision FROM achievement_badge_images WHERE master_id=m.id),0)=?").bind(actor,id,revision).first();
 if(!allowed)throw Error("BADGE_MEDIA_FORBIDDEN_OR_STALE");
 const row=await reservePrivateMedia(db,actor,{kind:"badge",targetId:id,mime,size:bytes.length,sha256:await mediaSha256(bytes)});
 if(!row)throw Error("BADGE_MEDIA_RESERVATION_FAILED");
 await putPrivateMedia(kv,row,bytes);
 if(!await markPrivateMediaReady(db,row,actor))throw Error("BADGE_MEDIA_RECONCILIATION_REQUIRED");
 return new TextEncoder().encode("kv:"+row.id);
}
// Caller enforces badge catalog/claim visibility and authenticated session.
export async function readBadgeMedia(db,kv,id,row){
 if(!safe(id)||!Number.isSafeInteger(row?.revision))throw Error("BADGE_MEDIA_INVALID");
 const ref=marker(row.image_data);
 if(!/^kv:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(ref))throw Error("BADGE_MEDIA_REFERENCE_INVALID");
 const media=await privateMediaForRef(db,"badge",id);
 if(!media||"kv:"+media.id!==ref||media.kind!=="badge"||media.targetId!==id||media.mime!==row.mime||media.size>131072)return null;
 const bytes=await readPrivateMedia(kv,media);
 if(!bytes)return null;
 const current=await db.prepare("SELECT master_id FROM achievement_badge_images WHERE master_id=? AND revision=? AND mime=? AND image_data=?").bind(id,row.revision,row.mime,new Uint8Array(row.image_data)).first();
 const bound=await privateMediaForRef(db,"badge",id);
 return current&&bound?.id===media.id?bytes:null;
}
