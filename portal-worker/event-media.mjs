// MM-E3b1: event image storage/target contract, no HTTP route changes.
// Caller must validate event revision, member ownership and publication rights
// before invoking; DB guards bind newly uploaded data to a single event/account.
import {MEDIA_POLICY,mediaSha256,putReservedMedia,readReservedMedia} from "./media-storage.mjs";
import {reserveMedia,transitionMedia} from "./media-requests.mjs";
import {reservePrivateMedia,putPrivateMedia,markPrivateMediaReady,readPrivateMedia,privateMediaForRef} from "./private-media.mjs";
const safe=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const mimeOk=x=>["image/png","image/jpeg","image/webp"].includes(x);
export async function prepareEventImage({db,kv,actor,accountId,eventId,visibility,bytes,mime,imageMime}){
 if(!safe(actor)||!safe(accountId)||!safe(eventId)||!["public","private"].includes(visibility)||!mimeOk(mime)||!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>MEDIA_POLICY.kinds.event||typeof imageMime!=="function"||imageMime(bytes,MEDIA_POLICY.kinds.event)!==mime)throw Error("EVENT_IMAGE_INVALID");
 // Reject unauthorized callers before reserving capacity. SQL repeats checks.
 const ok=await db.prepare("SELECT 1 AS ok FROM accounts a JOIN accounts u ON u.id=? WHERE a.id=? AND a.role='member' AND a.status='active' AND u.status='active' AND (u.role='admin' OR (u.role='member' AND u.id=a.id)) AND NOT EXISTS(SELECT 1 FROM participation_events WHERE id=? AND (account_id<>a.id OR state IN ('publishing','cancelled')))").bind(actor,accountId,eventId).first();
 if(!ok)throw Error("EVENT_IMAGE_FORBIDDEN");
 const sha256=await mediaSha256(bytes),storage=visibility==="private"?"private":"temporary";
 const row=storage==="private"?await reservePrivateMedia(db,actor,{kind:"event",targetId:eventId,mime,size:bytes.length,sha256}):await reserveMedia(db,actor,{kind:"event",mime,size:bytes.length,sha256});
 if(!row)throw Error("EVENT_IMAGE_RESERVATION_FAILED");
 // A failed binding or uncertain upload keeps its reservation for reconciliation.
 const bound=await db.prepare("INSERT INTO event_image_bindings(object_id,storage,event_id,account_id,uploader_id) VALUES(?,?,?,?,?) RETURNING object_id").bind(row.id,storage,eventId,accountId,actor).first();
 if(!bound)throw Error("EVENT_IMAGE_BINDING_FAILED");
 if(storage==="private"){
  await putPrivateMedia(kv,row,bytes);
  if(!await markPrivateMediaReady(db,row,actor))throw Error("EVENT_IMAGE_RECONCILIATION_REQUIRED");
 }else{
  await putReservedMedia(kv,row,bytes);
  if(!await transitionMedia(db,{id:row.id,revision:row.revision,from:"reserved",to:"submitted",actor}))throw Error("EVENT_IMAGE_RECONCILIATION_REQUIRED");
 }
 return {imageRef:row.id,imageStorage:storage,imageMime:mime};
}
// Use only for an already authenticated and authorized event row. Never trust a
// client-supplied imageRef. A missing/expired object fails closed; no public fallback.
export async function readBoundEventImage(db,kv,row,readPublic=null){
 if(!row||!safe(row.id)||!safe(row.account_id)||!Number.isSafeInteger(row.revision))throw Error("EVENT_IMAGE_INVALID_ROW");
 const e=JSON.parse(row.payload);
 if(!uuid(e.imageRef)||!["private","temporary"].includes(e.imageStorage)||!mimeOk(e.imageMime)||Object.hasOwn(e,"imageData"))throw Error("EVENT_IMAGE_REFERENCE_INVALID");
 const binding=await db.prepare("SELECT object_id FROM event_image_bindings WHERE object_id=? AND storage=? AND event_id=? AND account_id=?").bind(e.imageRef,e.imageStorage,row.id,row.account_id).first();
 if(!binding)return null;
 let bytes;
 if(e.imageStorage==="private"){
  const media=await privateMediaForRef(db,"event",row.id);
  if(!media||media.id!==e.imageRef||media.mime!==e.imageMime)return null;
  bytes=await readPrivateMedia(kv,media);
 }else{
  const media=await db.prepare("SELECT id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,expires_at AS expiresAt FROM media_requests WHERE id=? AND state='submitted' AND expires_at>unixepoch()").bind(e.imageRef).first();
  if(media&&media.mime===e.imageMime&&kv)bytes=await readReservedMedia(kv,media);
  if(!bytes&&typeof readPublic==="function"){
   const proof=await db.prepare("SELECT p.* FROM event_image_publications p WHERE object_id=? AND event_id=? AND mime=?").bind(e.imageRef,row.id,e.imageMime).first();
   if(proof){bytes=await readPublic(proof);if(bytes&&(!(bytes instanceof Uint8Array)||bytes.length!==proof.size_bytes||await mediaSha256(bytes)!==proof.sha256))throw Error("EVENT_PUBLIC_IMAGE_INTEGRITY");}
  }
 }
 if(!bytes)return null;
 // Prevent a stale preview after replacement, removal or revision change.
 const current=await db.prepare("SELECT id FROM participation_events WHERE id=? AND account_id=? AND revision=? AND json_extract(payload,'$.imageRef')=? AND json_extract(payload,'$.imageStorage')=? AND json_extract(payload,'$.imageMime')=?").bind(row.id,row.account_id,row.revision,e.imageRef,e.imageStorage,e.imageMime).first();
 return current?{bytes,mime:e.imageMime}:null;
}

// Existing event uploads remain capped at 512KiB until E8 measurements.
// Pinned public commit only; no client-controlled URLs, redirects or credentials.
export async function readEventPublicImage(proof,fetcher=fetch){
 const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[proof?.mime];
 if(!ext||!safe(proof.event_id)||!/^[a-f0-9]{40}$/.test(proof.commit_sha||"")||proof.path!=="assets/images/events/"+proof.event_id+"."+ext||!Number.isSafeInteger(proof.size_bytes)||proof.size_bytes<24||proof.size_bytes>5242880)throw Error("EVENT_PUBLIC_IMAGE_INVALID");
 const res=await fetcher("https://raw.githubusercontent.com/rinseishirasu/poppoo-official/"+proof.commit_sha+"/"+proof.path,{redirect:"error",cache:"no-store"});
 if(!res.ok)return null;
 const reader=res.body?.getReader();if(!reader)return null;
 const bytes=new Uint8Array(proof.size_bytes);let n=0;
 while(true){const {done,value}=await reader.read();if(done)break;if(n+value.length>bytes.length){await reader.cancel();throw Error("EVENT_PUBLIC_IMAGE_SIZE")}bytes.set(value,n);n+=value.length}
 if(n!==bytes.length)throw Error("EVENT_PUBLIC_IMAGE_SIZE");
 return bytes;
}
export async function eventImageForSave({db,kv,actor,accountId,eventId,visibility,old,file,removeImage,enabled,imageMime,bytesBase64,readPublic=readEventPublicImage}){
 const previous=old?JSON.parse(old.payload):{};
 if(removeImage){if(file?.size)throw Error("EVENT_IMAGE_INVALID");return {}}
 if(file?.size){
  if(file.size>524288||typeof file.arrayBuffer!=="function")throw Error("EVENT_IMAGE_INVALID");
  const bytes=new Uint8Array(await file.arrayBuffer()),mime=imageMime(bytes);
  if(!mime||mime!==file.type)throw Error("EVENT_IMAGE_INVALID");
  if(!enabled){if(previous.imageRef)throw Error("EVENT_IMAGE_KV_DISABLED");return {imageData:bytesBase64(bytes),imageMime:mime}}
  return prepareEventImage({db,kv,actor,accountId,eventId,visibility,bytes,mime,imageMime});
 }
 if(previous.imageRef){
  if(visibility==="private"&&previous.imageStorage==="temporary"){
   if(!enabled)throw Error("EVENT_IMAGE_KV_DISABLED");
   const image=await readBoundEventImage(db,kv,old,readPublic);
   if(!image)throw Error("EVENT_IMAGE_UNAVAILABLE");
   return prepareEventImage({db,kv,actor,accountId,eventId,visibility,bytes:image.bytes,mime:image.mime,imageMime});
  }
  return {imageRef:previous.imageRef,imageStorage:previous.imageStorage,imageMime:previous.imageMime};
 }
 // Preserve legacy source when unrelated event fields are edited. E6 migration
 // handles existing bytes, never create new legacy bytes in enabled mode.
 if(previous.imageData&&previous.imageMime)return {imageData:previous.imageData,imageMime:previous.imageMime};
 return {};
}
