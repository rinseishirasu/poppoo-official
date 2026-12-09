// MM-E3d1: bounded, explicit admin operation. No public Git writes.
// An unattached ready object can belong to an in-flight save; wait 24 hours
// and rely on the ready-state/target guards to reject a stale attach atomically.
import {retirePrivateMedia,cleanPrivateMedia} from "./private-media.mjs";
const candidates=" FROM private_media_objects o WHERE o.kind IN ('event','event-master') AND NOT EXISTS(SELECT 1 FROM private_media_refs r WHERE r.object_id=o.id) AND NOT EXISTS(SELECT 1 FROM event_private_media_live l WHERE l.object_id=o.id)";
export async function cleanOneEventPrivateMedia(db,kv,actor){
 if(typeof actor!=="string"||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first())return {status:"forbidden"};
 if(!kv||typeof kv.delete!=="function")return {status:"retained"};
 const retired=await db.prepare("SELECT o.id"+candidates+" AND o.state='retired' AND o.retired_at<=unixepoch()-120 ORDER BY o.retired_at,o.id LIMIT 1").first();
 if(retired)return cleanPrivateMedia(db,kv,retired.id,actor);
 const ready=await db.prepare("SELECT o.id,o.revision"+candidates+" AND o.state='ready' AND o.updated_at<=unixepoch()-86400 ORDER BY o.updated_at,o.id LIMIT 1").first();
 if(!ready)return {status:"none"};
 try{const result=await retirePrivateMedia(db,ready.id,ready.revision,actor);return {status:result?"retired":"conflict"}}catch{return {status:"retained"}}
}
