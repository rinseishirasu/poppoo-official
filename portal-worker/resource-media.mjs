// MM-E4b private resource files; never upload to the public Git repository.
import {mediaSha256} from "./media-storage.mjs";
import {reservePrivateMedia,putPrivateMedia,markPrivateMediaReady,readPrivateMedia,privateMediaForRef} from "./private-media.mjs";
const safe=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
export async function prepareResourceMedia({db,kv,actor,id,revision,bytes,mime,imageMime}){
 if(!safe(actor)||!safe(id)||!Number.isSafeInteger(revision)||revision<0||!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>5242880||typeof imageMime!=="function"||imageMime(bytes,5242880)!==mime)throw Error("RESOURCE_MEDIA_INVALID");
 const authorized=await db.prepare("SELECT 1 AS ok FROM accounts a WHERE a.id=? AND a.role='admin' AND a.status='active' AND ((?=0 AND NOT EXISTS(SELECT 1 FROM member_support_resources WHERE id=?)) OR EXISTS(SELECT 1 FROM member_support_resources WHERE id=? AND revision=? AND category='asset'))").bind(actor,revision,id,id,revision).first();
 if(!authorized)throw Error("RESOURCE_MEDIA_FORBIDDEN_OR_STALE");
 const row=await reservePrivateMedia(db,actor,{kind:"resource",targetId:id,mime,size:bytes.length,sha256:await mediaSha256(bytes)});
 if(!row)throw Error("RESOURCE_MEDIA_RESERVATION_FAILED");
 await putPrivateMedia(kv,row,bytes);
 if(!await markPrivateMediaReady(db,row,actor))throw Error("RESOURCE_MEDIA_RECONCILIATION_REQUIRED");
 return row.id;
}
// Caller must verify session and publication state. Recheck revision/state after KV.
export async function readResourceMedia(db,kv,row){
 if(!safe(row?.id)||!Number.isSafeInteger(row.revision)||!row.image_ref)return null;
 const media=await privateMediaForRef(db,"resource",row.id);
 if(!media||media.id!==row.image_ref||media.kind!=="resource"||media.targetId!==row.id)return null;
 const bytes=await readPrivateMedia(kv,media);
 if(!bytes)return null;
 const current=await db.prepare("SELECT id FROM member_support_resources WHERE id=? AND revision=? AND state=? AND category='asset' AND image_ref=?").bind(row.id,row.revision,row.state,row.image_ref).first();
 return current?{bytes,mime:media.mime}:null;
}
