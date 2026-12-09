// MM-E3c: durable event-master image and immutable publication-job references.
import {mediaSha256} from "./media-storage.mjs";
import {reservePrivateMedia,putPrivateMedia,markPrivateMediaReady,readPrivateMedia,privateMediaForRef} from "./private-media.mjs";
const safe=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const ref=s=>typeof s==="string"&&/^kv:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(s);
export async function prepareMasterMedia({db,kv,actor,masterId,masterRevision,imageRevision,bytes,mime,imageMime}){
 if(!safe(actor)||!safe(masterId)||!Number.isSafeInteger(masterRevision)||!Number.isSafeInteger(imageRevision)||!(bytes instanceof Uint8Array)||bytes.length<24||bytes.length>524288||typeof imageMime!=="function"||imageMime(bytes)!==mime)throw Error("MASTER_MEDIA_INVALID");
 const authorized=await db.prepare("SELECT 1 AS ok FROM event_masters m JOIN accounts a ON a.id=? AND a.role='admin' AND a.status='active' WHERE m.id=? AND m.revision=? AND m.merged_into IS NULL AND COALESCE((SELECT revision FROM event_master_images WHERE master_id=m.id),0)=? AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND m.id IN (j.master_id,j.target_id))").bind(actor,masterId,masterRevision,imageRevision).first();
 if(!authorized)throw Error("MASTER_MEDIA_FORBIDDEN_OR_STALE");
 const row=await reservePrivateMedia(db,actor,{kind:"event-master",targetId:masterId,mime,size:bytes.length,sha256:await mediaSha256(bytes)});
 if(!row)throw Error("MASTER_MEDIA_RESERVATION_FAILED");
 await putPrivateMedia(kv,row,bytes);
 if(!await markPrivateMediaReady(db,row,actor))throw Error("MASTER_MEDIA_RECONCILIATION_REQUIRED");
 return "kv:"+row.id;
}
// Caller must authorize the business route. Reference and target are checked
// again after the KV read. Missing/corrupt bytes never fall back to public Git.
export async function readMasterMedia(db,kv,masterId,row,jobId=null){
 if(!safe(masterId)||!ref(row?.data)||(jobId!==null&&!safe(jobId)))throw Error("MASTER_MEDIA_REFERENCE_INVALID");
 const kind=jobId?"event-master-job":"event-master",id=jobId||masterId;
 const media=await privateMediaForRef(db,kind,id);
 if(!media||"kv:"+media.id!==row.data||media.kind!=="event-master"||media.targetId!==masterId||media.mime!==row.mime)return null;
 const bytes=await readPrivateMedia(kv,media);
 if(!bytes)return null;
 const current=jobId?await db.prepare("SELECT id FROM event_master_jobs WHERE id=? AND master_id=? AND state='prepared' AND json_extract(proposal,'$.imageChange.data')=? AND json_extract(proposal,'$.imageChange.mime')=?").bind(jobId,masterId,row.data,row.mime).first():await db.prepare("SELECT master_id FROM event_master_images WHERE master_id=? AND removed=0 AND revision=? AND data=? AND mime=?").bind(masterId,row.revision,row.data,row.mime).first();
 const bound=await privateMediaForRef(db,kind,id);
 return current&&bound?.id===media.id?bytes:null;
}
