// MEDIA MANAGEMENT UPDATE / MM-A. No routes or production bindings in this phase.
export const MiB=1048576;
export const MEDIA_POLICY=Object.freeze({
 maxReservedBytes:750*MiB,maxPerMember:10,retentionSeconds:30*86400,
 kinds:Object.freeze({icon:2*MiB,header:5*MiB,lookbook:5*MiB,content:5*MiB,event:5*MiB,project:5*MiB,banner:5*MiB,badge:MiB})
});
const MIME_EXT=Object.freeze({"image/png":"png","image/jpeg":"jpg","image/webp":"webp"});
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const OWNER=/^[A-Za-z0-9_-]{1,100}$/;
const SHA=/^[a-f0-9]{64}$/;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
export function mediaMetadataError(v){
 if(!v||typeof v!=="object"||Array.isArray(v)||!Object.hasOwn(MEDIA_POLICY.kinds,v.kind)||typeof v.owner!=="string"||!OWNER.test(v.owner)||typeof v.id!=="string"||!UUID.test(v.id)||!Object.hasOwn(MIME_EXT,v.mime)||!integer(v.size)||v.size<24||v.size>MEDIA_POLICY.kinds[v.kind]||typeof v.sha256!=="string"||!SHA.test(v.sha256)||!integer(v.expiresAt))return "INVALID_MEDIA_METADATA";
 return "";
}
export function mediaKey(v){
 if(mediaMetadataError(v))throw Error("INVALID_MEDIA_METADATA");
 return "media/v1/"+v.id;
}
export function mediaCapacityError(v,{reservedBytes,memberPendingCount}={}){
 const error=mediaMetadataError(v);if(error)return error;
 if(!integer(reservedBytes)||!integer(memberPendingCount))return "INVALID_CAPACITY_SNAPSHOT";
 if(memberPendingCount>=MEDIA_POLICY.maxPerMember)return "MEMBER_LIMIT";
 if(reservedBytes>MEDIA_POLICY.maxReservedBytes-v.size)return "STORAGE_LIMIT";
 return "";
}
// Capacity snapshots are advisory only. A D1 atomic reservation is mandatory
// before calling this adapter. Never pass client-supplied metadata directly.
export async function mediaSha256(bytes){
 if(!(bytes instanceof Uint8Array))throw Error("INVALID_BYTES");
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
}
function verifyReservation(v,now){
 if(mediaMetadataError(v)||!integer(now)||v.expiresAt<=now||v.expiresAt>now+MEDIA_POLICY.retentionSeconds)throw Error("INVALID_RESERVATION");
}
function verifyBytes(v,bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength!==v.size)throw Error("MEDIA_SIZE_MISMATCH");
}
export async function putReservedMedia(kv,reservation,bytes,now=Math.floor(Date.now()/1000)){
 verifyReservation(reservation,now);
 if(reservation.state!=="reserved"||reservation.expiresAt-now<60)throw Error("INVALID_RESERVATION");
 if(!kv||typeof kv.put!=="function")throw Error("MEDIA_STORAGE_UNAVAILABLE");
 verifyBytes(reservation,bytes);
 if(await mediaSha256(bytes)!==reservation.sha256)throw Error("MEDIA_HASH_MISMATCH");
 // A unique, never-reused reservation ID is assigned in D1. KV itself is not CAS.
 await kv.put(mediaKey(reservation),bytes,{expiration:reservation.expiresAt});
}
export async function readReservedMedia(kv,reservation,now=Math.floor(Date.now()/1000)){
 verifyReservation(reservation,now);
 if(!["submitted","processing"].includes(reservation.state))throw Error("MEDIA_NOT_READABLE");
 if(!kv||typeof kv.get!=="function")throw Error("MEDIA_STORAGE_UNAVAILABLE");
 const value=await kv.get(mediaKey(reservation),{type:"arrayBuffer",cacheTtl:60});
 // A missing value can be propagation lag. Do not approve, retry later.
 if(value===null)return null;
 const bytes=new Uint8Array(value);verifyBytes(reservation,bytes);
 if(await mediaSha256(bytes)!==reservation.sha256)throw Error("MEDIA_HASH_MISMATCH");
 return bytes;
}
export async function deleteTerminalMedia(kv,reservation){
 if(!["published","withdrawn","rejected","expired","abandoned"].includes(reservation?.state))throw Error("MEDIA_NOT_TERMINAL");
 if(!kv||typeof kv.delete!=="function")throw Error("MEDIA_STORAGE_UNAVAILABLE");
 await kv.delete(mediaKey(reservation));
}
