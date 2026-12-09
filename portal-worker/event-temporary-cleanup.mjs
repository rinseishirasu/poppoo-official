// MM-E3d2: one bounded administrative step; no Git writes.
// Only submitted, bound temporary event images are candidates. Existing
// terminal cleanup enforces 120s quiescence and successful KV delete.
import {cleanTerminalMedia} from "./media-publication.mjs";
import {readEventPublicImage} from "./event-media.mjs";
import {mediaSha256} from "./media-storage.mjs";
const candidate=" FROM media_requests r JOIN event_image_bindings b ON b.object_id=r.id WHERE r.kind='event' AND r.state='submitted' AND r.expires_at>unixepoch() AND b.storage='temporary' AND b.uploader_id=r.owner_id AND NOT EXISTS(SELECT 1 FROM participation_events e WHERE json_extract(e.payload,'$.imageRef')=r.id AND e.state='publishing')";
export async function cleanOneEventTemporaryMedia(db,kv,actor,readPublic=readEventPublicImage){
 if(typeof actor!=="string"||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first())return {status:"forbidden"};
 if(!kv||typeof kv.delete!=="function")return {status:"retained"};
 const terminal=await db.prepare("SELECT r.id FROM media_requests r JOIN event_temporary_cleanup_receipts c ON c.object_id=r.id WHERE r.released_at IS NULL AND r.terminal_at<=unixepoch()-120 ORDER BY r.terminal_at,r.id LIMIT 1").first();
 if(terminal)return cleanTerminalMedia(db,kv,terminal.id);
 const orphan=await db.prepare("SELECT r.id,r.revision"+candidate+" AND r.updated_at<=unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM participation_events e WHERE json_extract(e.payload,'$.imageRef')=r.id) ORDER BY r.updated_at,r.id LIMIT 1").first();
 let row=orphan,reason="unreferenced";
 if(!row){
  reason="published";
  row=await db.prepare("SELECT r.id,r.revision"+candidate+" AND EXISTS(SELECT 1 FROM event_image_publications p WHERE p.object_id=r.id AND p.event_id=b.event_id AND p.mime=r.mime AND p.size_bytes=r.size_bytes AND p.sha256=r.sha256) AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=r.owner_id AND a.status='active') ORDER BY r.updated_at,r.id LIMIT 1").first();
  if(!row)return {status:"none"};
  const proof=await db.prepare("SELECT * FROM event_image_publications WHERE object_id=?").bind(row.id).first();
  try{const bytes=proof&&await readPublic(proof);if(!(bytes instanceof Uint8Array)||bytes.length!==proof.size_bytes||await mediaSha256(bytes)!==proof.sha256)return {status:"retained"}}catch{return {status:"retained"}}
 }
 try{const receipt=await db.prepare("INSERT INTO event_temporary_cleanup_receipts(object_id,request_revision,reason,actor_id) VALUES(?,?,?,?) RETURNING object_id").bind(row.id,row.revision,reason,actor).first();return {status:receipt?"retired":"conflict"}}catch{return {status:"retained"}}
}
