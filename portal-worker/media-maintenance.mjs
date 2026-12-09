// Bounded maintenance; no public writes, no reset of processing jobs.
// Only called by the existing scheduled handler after feature gating.
import {transitionMedia} from "./media-requests.mjs";
import {cleanTerminalMedia} from "./media-publication.mjs";
export async function runMediaMaintenance(db,kv){
 const result={expired:0,abandoned:0,released:0};
 const exp=await db.prepare("SELECT id,state,revision FROM media_requests WHERE state IN ('reserved','submitted') AND expires_at<=unixepoch() ORDER BY expires_at,id LIMIT 1").first();
 if(exp){const row=await transitionMedia(db,{id:exp.id,revision:exp.revision,from:exp.state,to:"expired",actor:null});if(row)result.expired++}
 // Stop long-stalled uploads, but hold their storage reservation to TTL.
 const stale=await db.prepare("SELECT id,revision FROM media_requests WHERE state='reserved' AND created_at<=unixepoch()-900 AND expires_at>unixepoch() ORDER BY created_at,id LIMIT 1").first();
 if(stale){const row=await transitionMedia(db,{id:stale.id,revision:stale.revision,from:"reserved",to:"abandoned",actor:null});if(row)result.abandoned++}
 const terminal=await db.prepare("SELECT r.id FROM media_requests r WHERE r.terminal_at IS NOT NULL AND r.released_at IS NULL AND (r.expires_at<=unixepoch()-120 OR (r.terminal_at<=unixepoch()-120 AND (r.state IN ('published','rejected') OR (r.state='withdrawn' AND EXISTS(SELECT 1 FROM media_request_history h WHERE h.request_id=r.id AND h.state='submitted'))))) ORDER BY r.expires_at,r.id LIMIT 1").first();
 if(terminal&&(await cleanTerminalMedia(db,kv,terminal.id)).status==="released")result.released++;
 return result;
}
