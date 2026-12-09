// MM-E2a: profile target and path-bound metadata contract. No route activation.
import {mediaMetadataError,mediaSha256,MEDIA_POLICY} from "./media-storage.mjs";
const slots=Object.freeze({icon:"icon",header:"header",avatar1:"lookbook",avatar2:"lookbook",avatar3:"lookbook"});
const idOk=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const imagePath=v=>typeof v==="string"&&/^assets\/images\/talents\/[A-Za-z0-9_-]+\.(png|jpe?g|webp|gif)$/i.test(v);
const ext=Object.freeze({"image/png":"png","image/jpeg":"jpg","image/webp":"webp"});
const isMember=m=>m&&idOk(m.id)&&m.published===true&&m.isRetired!==true;
export const profileSlotKind=s=>typeof s==="string"&&Object.hasOwn(slots,s)?slots[s]:null;
function gallery(member){
 const source=Array.isArray(member.avatarImages)&&member.avatarImages.length?member.avatarImages:member.profileFormat===2?[]:member.avatarImage?[member.avatarImage]:[];
 if(!source.every(imagePath)||new Set(source).size!==source.length)throw Error("MEDIA_LEGACY_GALLERY_REVIEW");
 return [...source];
}
export function profileSlotSnapshot(member,slot){
 const kind=profileSlotKind(slot);
 if(!kind||!isMember(member))throw Error("MEDIA_PROFILE_UNAVAILABLE");
 if(kind!=="lookbook"){
  const path=member[kind==="header"?"headerImage":"iconImage"]??"";
  if(path!==""&&!imagePath(path))throw Error("MEDIA_LEGACY_IMAGE_REVIEW");
  return {version:1,memberId:member.id,slot,paths:[path]};
 }
 const paths=gallery(member),index=Number(slot.slice(-1))-1;
 if(index>paths.length)throw Error("MEDIA_LOOKBOOK_SLOT_GAP");
 return {version:1,memberId:member.id,slot,paths};
}
export async function profileSlotBase(member,slot){
 return mediaSha256(new TextEncoder().encode(JSON.stringify(profileSlotSnapshot(member,slot))));
}
export function profileMediaPath(memberId,slot,id,mime){
 const kind=profileSlotKind(slot);
 if(!idOk(memberId)||!kind||!uuid(id)||!Object.hasOwn(ext,mime))throw Error("MEDIA_INVALID_PROFILE_PATH");
 return "assets/images/talents/"+memberId+"-"+(kind==="header"?"header":slot)+"-"+id+"."+ext[mime];
}
export async function applyProfileMedia(member,{slot,requestId,mime,baseSha}){
 const snapshot=profileSlotSnapshot(member,slot);
 if(await profileSlotBase(member,slot)!==baseSha)throw Error("MEDIA_PROFILE_BASE_CHANGED");
 const path=profileMediaPath(member.id,slot,requestId,mime),kind=profileSlotKind(slot);
 if(kind==="icon")return {...member,iconImage:path};
 if(kind==="header")return {...member,headerImage:path};
 const paths=snapshot.paths,index=Number(slot.slice(-1))-1,previous=paths[index];
 if(paths.includes(path))throw Error("MEDIA_DUPLICATE_IMAGE");
 paths[index]=path;
 const updated={...member,avatarImages:paths,avatarImage:paths[0]||""};
 // Captions are path-bound. A same-slot replacement inherits its current
 // caption and extra metadata; all other images/captions/order remain intact.
 if(Array.isArray(member.lookbook))updated.lookbook=member.lookbook.map(x=>previous&&x?.src===previous?{...x,src:path}:x);
 return updated;
}
export async function reserveProfileMedia(db,actor,member,{slot,mime,size,sha256}){
 if(!idOk(actor)||!isMember(member))throw Error("MEDIA_FORBIDDEN");
 const kind=profileSlotKind(slot),id=crypto.randomUUID();
 const v={id,owner:actor,kind,mime,size,sha256,expiresAt:Math.floor(Date.now()/1000)+MEDIA_POLICY.retentionSeconds};
 if(mediaMetadataError(v))throw Error("INVALID_MEDIA_METADATA");
 const base=await profileSlotBase(member,slot);
 const row=await db.prepare("INSERT INTO media_requests(id,owner_id,kind,mime,size_bytes,sha256,created_at,expires_at,updated_at,actor_id,profile_slot,profile_member_id,profile_base_sha) VALUES(?,?,?,?,?,?,unixepoch(),unixepoch()+2592000,unixepoch(),?,?,?,?) RETURNING id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,expires_at AS expiresAt,revision,profile_slot AS slot,profile_member_id AS memberId,profile_base_sha AS baseSha").bind(id,actor,kind,mime,size,sha256,actor,slot,member.id,base).first();
 if(!row)throw Error("MEDIA_RESERVATION_FAILED");
 return row;
}

// Proxy reservation records the true administrator actor; owner remains member.
export async function reserveProxyProfileMedia(db,actor,owner,member,{slot,mime,size,sha256,reason}){
 if(!idOk(actor)||!idOk(owner)||actor===owner||!isMember(member)||typeof reason!=="string"||reason.trim().length<1||reason.length>300)throw Error("MEDIA_PROXY_INVALID");
 const kind=profileSlotKind(slot),id=crypto.randomUUID(),v={id,owner,kind,mime,size,sha256,expiresAt:Math.floor(Date.now()/1000)+MEDIA_POLICY.retentionSeconds};
 if(mediaMetadataError(v))throw Error("INVALID_MEDIA_METADATA");
 const base=await profileSlotBase(member,slot);
 const row=await db.prepare("INSERT INTO media_requests(id,owner_id,kind,mime,size_bytes,sha256,created_at,expires_at,updated_at,actor_id,profile_slot,profile_member_id,profile_base_sha,profile_proxy_actor,profile_proxy_reason) VALUES(?,?,?,?,?,?,unixepoch(),unixepoch()+2592000,unixepoch(),?,?,?,?,?,?) RETURNING id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,expires_at AS expiresAt,revision").bind(id,owner,kind,mime,size,sha256,actor,slot,member.id,base,actor,reason.trim()).first();
 if(!row)throw Error("MEDIA_PROXY_RESERVATION_FAILED");
 return row;
}
