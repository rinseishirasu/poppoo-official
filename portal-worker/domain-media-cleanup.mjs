// Bounded explicit admin cleanup; current domain rows always win over ledger.
import {retirePrivateMedia,cleanPrivateMedia} from "./private-media.mjs";
const scopes={all:"('event','event-master','badge','resource')",events:"('event','event-master')"};
export async function cleanOneDomainPrivateMedia(db,kv,actor,scope="all"){
 if(!Object.hasOwn(scopes,scope)||typeof actor!=="string"||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first())return {status:"forbidden"};
 if(!kv||typeof kv.delete!=="function")return {status:"retained"};
 const candidates=" FROM private_media_objects o WHERE o.kind IN "+scopes[scope]+" AND NOT EXISTS(SELECT 1 FROM private_media_refs r WHERE r.object_id=o.id) AND NOT EXISTS(SELECT 1 FROM private_media_domain_live l WHERE l.object_id=o.id)";
 const retired=await db.prepare("SELECT o.id"+candidates+" AND o.state='retired' AND o.retired_at<=unixepoch()-120 ORDER BY o.retired_at,o.id LIMIT 1").first();
 if(retired)return cleanPrivateMedia(db,kv,retired.id,actor);
 const ready=await db.prepare("SELECT o.id,o.revision"+candidates+" AND o.state='ready' AND o.updated_at<=unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM private_media_detachments d WHERE d.object_id=o.id AND d.detached_at>unixepoch()-86400) ORDER BY o.updated_at,o.id LIMIT 1").first();
 if(!ready)return {status:"none"};
 // Recheck the detachment grace atomically with retirement: another workflow
 // may have attached/detached since the candidate SELECT.
 try{const result=await db.prepare("UPDATE private_media_objects SET state='retired',retired_at=unixepoch(),updated_at=unixepoch(),revision=revision+1,actor_id=? WHERE id=? AND revision=? AND state='ready' AND updated_at<=unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=?) AND NOT EXISTS(SELECT 1 FROM private_media_domain_live WHERE object_id=?) AND NOT EXISTS(SELECT 1 FROM private_media_detachments WHERE object_id=? AND detached_at>unixepoch()-86400) RETURNING id").bind(actor,ready.id,ready.revision,ready.id,ready.id,ready.id).first();return {status:result?"retired":"conflict"}}catch{return {status:"retained"}}
}
