// System-admin caller must also revalidate the authenticated session.
import {privateMediaKey,cleanPrivateMedia} from "./private-media.mjs";
import {mediaSha256} from "./media-storage.mjs";
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
export async function recoverLegacyMigration({db,kv,actor,id,operation,reason,sessionValid}){
 if(!uuid(id)||!["cancel-private","cancel-profile","release-private"].includes(operation)||typeof reason!=="string"||reason.trim().length<1||reason.length>300||!await db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").bind(actor).first()||!await sessionValid())return {status:"forbidden"};
 try{
 if(operation==="cancel-profile"){
 const result=await db.prepare("INSERT INTO legacy_profile_migration_cancellations(id,actor_id,reason) VALUES(?,?,?) RETURNING id").bind(id,actor,reason.trim()).first();
 return {status:result?"cancelled":"conflict"};
 }
 if(operation==="release-private"){
 if(!await db.prepare("SELECT object_id FROM legacy_private_migration_abandonments WHERE object_id=?").bind(id).first()||!await sessionValid())return {status:"conflict"};
 return cleanPrivateMedia(db,kv,id,actor);
 }
 const row=await db.prepare("SELECT o.id,o.owner_id AS owner,o.kind,o.target_id AS targetId,o.mime,o.size_bytes AS size,o.sha256,o.state,o.revision FROM private_media_objects o JOIN legacy_private_migration_stale s ON s.object_id=o.id WHERE o.id=? AND o.state IN ('reserved','ready') AND o.updated_at<=unixepoch()-86400 AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=o.id) AND NOT EXISTS(SELECT 1 FROM private_media_domain_live WHERE object_id=o.id)").bind(id).first();
 if(!row)return {status:"not-eligible"};
 const value=await kv.get(privateMediaKey(row),{type:"arrayBuffer",cacheTtl:60});
 if(value===null)return {status:"unconfirmed-put"};
 const bytes=new Uint8Array(value);
 if(bytes.length!==row.size||await mediaSha256(bytes)!==row.sha256)return {status:"integrity-failed"};
 if(!await sessionValid())return {status:"forbidden"};
 const result=await db.prepare("INSERT INTO legacy_private_migration_abandonments(object_id,object_revision,actor_id,reason) VALUES(?,?,?,?) RETURNING object_id").bind(id,row.revision,actor,reason.trim()).first();
 return {status:result?"retired":"conflict"};
 }catch{return {status:"retained"}}
}
