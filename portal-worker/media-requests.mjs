// MM-B isolated metadata adapter. No routes: caller must authenticate, authorize,
// validate image bytes, and verify external operations before invoking transitions.
import {mediaMetadataError,MEDIA_POLICY} from "./media-storage.mjs";
const selection="SELECT id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,created_at AS createdAt,expires_at AS expiresAt,updated_at AS updatedAt,terminal_at AS terminalAt,released_at AS releasedAt,revision,profile_slot AS slot,profile_member_id AS memberId,profile_base_sha AS baseSha FROM media_requests";
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const ownerPattern=/^[A-Za-z0-9_-]{1,100}$/;
const terminal=new Set(["published","withdrawn","rejected","expired","abandoned"]);
const states=new Set(["reserved","submitted","processing",...terminal]);
const validId=id=>typeof id==="string"&&UUID.test(id);
const validActor=id=>typeof id==="string"&&ownerPattern.test(id);
export async function reserveMedia(db,actor,{kind,mime,size,sha256}){
 if(!validActor(actor))throw Error("MEDIA_FORBIDDEN");
 const id=crypto.randomUUID(),v={id,owner:actor,kind,mime,size,sha256,expiresAt:Math.floor(Date.now()/1000)+MEDIA_POLICY.retentionSeconds};
 if(mediaMetadataError(v))throw Error("INVALID_MEDIA_METADATA");
 // Trigger enforces capacity and active account atomically, not advisory snapshots.
 const row=await db.prepare("INSERT INTO media_requests(id,owner_id,kind,mime,size_bytes,sha256,created_at,expires_at,updated_at,actor_id) SELECT ?,?,?,?,?,?,unixepoch(),unixepoch()+2592000,unixepoch(),? WHERE ?<>'header' OR NOT EXISTS(SELECT 1 FROM media_requests WHERE owner_id=? AND kind='header' AND state IN ('reserved','submitted','processing')) RETURNING id,owner_id AS owner,kind,mime,size_bytes AS size,sha256,state,expires_at AS expiresAt,revision").bind(id,actor,kind,mime,size,sha256,actor,kind,actor).first();
 if(!row)throw Error("MEDIA_ACTIVE_REQUEST_EXISTS");
 return row;
}
export async function mediaForOwner(db,actor,id){
 if(!validActor(actor)||!validId(id))return null;
 return db.prepare(selection+" WHERE id=? AND owner_id=? AND state IN ('reserved','submitted','processing') AND expires_at>unixepoch() AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND (media_requests.profile_member_id IS NULL OR (role='member' AND member_id=media_requests.profile_member_id)))").bind(id,actor,actor).first();
}
export async function mediaForReviewer(db,actor,id){
 if(!validActor(actor)||!validId(id))return null;
 return db.prepare(selection+" WHERE id=? AND state IN ('submitted','processing') AND expires_at>unixepoch() AND EXISTS(SELECT 1 FROM accounts WHERE id=? AND status='active' AND role='admin')").bind(id,actor).first();
}
export async function transitionMedia(db,{id,revision,from,to,actor}){
 if(!validId(id)||!Number.isSafeInteger(revision)||revision<1||!states.has(from)||!states.has(to)||from===to||actor!==null&&!validActor(actor))throw Error("INVALID_MEDIA_TRANSITION");
 const row=await db.prepare("UPDATE media_requests SET state=?,revision=revision+1,actor_id=?,updated_at=unixepoch(),terminal_at=CASE WHEN ? IN ('published','withdrawn','rejected','expired','abandoned') THEN unixepoch() ELSE NULL END WHERE id=? AND revision=? AND state=? RETURNING id,state,revision").bind(to,actor,to,id,revision,from).first();
 return row||null;
}
export async function releaseMedia(db,{id,revision,method,actor}){
 if(!validId(id)||!Number.isSafeInteger(revision)||revision<1||!["deleted","ttl"].includes(method)||actor!==null&&!validActor(actor))throw Error("INVALID_MEDIA_RELEASE");
 // MM-D must only call "deleted" after verified KV delete success and quiescence.
 return await db.prepare("UPDATE media_requests SET released_at=unixepoch(),release_method=?,actor_id=?,updated_at=unixepoch(),revision=revision+1 WHERE id=? AND revision=? AND terminal_at IS NOT NULL AND released_at IS NULL RETURNING id,revision").bind(method,actor,id,revision).first()||null;
}
