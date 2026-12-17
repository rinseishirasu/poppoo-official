// Social outbox storage only. No outbound HTTP and no production entry points.
const kinds=new Set(["news","member"]);
const validKey=(kind,id)=>kinds.has(kind)&&typeof id==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const validSha=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const validTime=t=>Number.isSafeInteger(t)&&t>0;
const validRevision=r=>Number.isSafeInteger(r)&&r>=1;
const validText=s=>typeof s==="string"&&s.trim().length>0&&[...s].length<=1000;
const validProvider=s=>typeof s==="string"&&s.length>=1&&s.length<=256&&!/[\x00-\x1f\x7f]/.test(s);
const rows=r=>r.results??[];
export async function socialSchemaReady(db){
 try{return (await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name IN ('social_link_control','social_link_jobs')) OR (type='index' AND name='social_link_jobs_queue')").first())?.n===3;}catch{return false;}
}
export async function initializeSocialBaseline(db,sha,keys,now){
 if(!validSha(sha)||!validTime(now)||!Array.isArray(keys)||keys.length>1000||!keys.every(k=>validKey(k?.kind,k?.id))||new Set(keys.map(k=>k.kind+":"+k.id)).size!==keys.length)throw Error("Invalid baseline");
 // A single atomic batch: a repeated or conflicting initialization rolls back.
 // Caller must supply the verified public snapshot, never private drafts.
 const statements=[db.prepare("INSERT INTO social_link_control(singleton,baseline_sha,initialized_at) VALUES(1,?,?)").bind(sha,now)];
 for(const k of keys)statements.push(db.prepare("INSERT INTO social_link_jobs(source_kind,source_id,state,source_sha,created_at,updated_at) VALUES(?,?,'baseline',?,?,?)").bind(k.kind,k.id,sha,now,now));
 await db.batch(statements);
}
export async function enqueueSocialJob(db,job,now){
 if(!validKey(job?.kind,job?.id)||!validSha(job.sha)||!validText(job.text)||!Number.isSafeInteger(job.templateRevision??0)||(job.templateRevision??0)<0||!validTime(now))throw Error("Invalid social job");
 // The caller must verify live publication before enqueue and recheck before sending.
 const result=await db.prepare("INSERT INTO social_link_jobs(source_kind,source_id,state,post_text,template_revision,source_sha,created_at,updated_at) SELECT ?,?,'queued',?,?,?,?,? WHERE EXISTS(SELECT 1 FROM social_link_control WHERE singleton=1 AND enabled=1 AND initialized_at<=?) ON CONFLICT(source_kind,source_id) DO NOTHING RETURNING source_id").bind(job.kind,job.id,job.text,job.templateRevision??0,job.sha,now,now,now).all();
 return rows(result).length===1;
}
export async function claimSocialJob(db,now){
 if(!validTime(now))throw Error("Invalid time");
 // One outbound mutation at a time; an ambiguous result stops new sends.
 // Atomic UPDATE with CAS and global lock predicates; no stale lease auto-retry.
 const result=await db.prepare("UPDATE social_link_jobs SET state='sending',revision=revision+1,updated_at=? WHERE (source_kind,source_id)=(SELECT source_kind,source_id FROM social_link_jobs WHERE state='queued' AND updated_at<=? AND (revision=1 OR updated_at<=?-900) ORDER BY created_at,source_kind,source_id LIMIT 1) AND state='queued' AND EXISTS(SELECT 1 FROM social_link_control WHERE singleton=1 AND enabled=1) AND NOT EXISTS(SELECT 1 FROM social_link_jobs WHERE state IN ('sending','uncertain')) RETURNING *").bind(now,now,now).all();
 return rows(result)[0]??null;
}
export async function settleSocialSend(db,job,outcome,now){
 if(!validKey(job?.source_kind,job?.source_id)||!validRevision(job.revision)||!validTime(now))throw Error("Invalid send settlement");
 let state=outcome?.state,provider=null,reason=null;
 if(state==="accepted"&&validProvider(outcome.providerId))provider=outcome.providerId;
 else if(state==="uncertain"&&["ambiguous","stale"].includes(outcome.reason))reason=outcome.reason;
 else if(state==="rejected"&&outcome.reason==="provider_rejected")reason=outcome.reason;
 else if(state==="cancelled"&&outcome.reason==="not_public")reason=outcome.reason;
 else throw Error("Invalid send outcome");
 const result=await db.prepare("UPDATE social_link_jobs SET state=?,provider_id=?,reason=?,revision=revision+1,updated_at=? WHERE source_kind=? AND source_id=? AND state='sending' AND revision=? AND updated_at<=? RETURNING *").bind(state,provider,reason,now,job.source_kind,job.source_id,job.revision,now).all();
 return rows(result)[0]??null;
}
export async function confirmSocialPublished(db,job,providerId,now){
 if(!validKey(job?.source_kind,job?.source_id)||!validRevision(job.revision)||!validProvider(providerId)||!validTime(now))throw Error("Invalid publication confirmation");
 const result=await db.prepare("UPDATE social_link_jobs SET state='published',revision=revision+1,updated_at=? WHERE source_kind=? AND source_id=? AND state='accepted' AND revision=? AND provider_id=? AND updated_at<=? RETURNING *").bind(now,job.source_kind,job.source_id,job.revision,providerId,now).all();
 return rows(result)[0]??null;
}

export async function socialEnabled(db){
 return (await db.prepare("SELECT enabled FROM social_link_control WHERE singleton=1").first())?.enabled===1;
}
export async function deferUnattemptedSocialJob(db,job,now){
 if(!validKey(job?.source_kind,job?.source_id)||!validRevision(job.revision)||!validTime(now))throw Error("Invalid deferral");
 // Call ONLY when no create mutation was attempted. The next claim waits 15 minutes.
 const r=await db.prepare("UPDATE social_link_jobs SET state='queued',revision=revision+1,updated_at=? WHERE source_kind=? AND source_id=? AND state='sending' AND revision=? AND updated_at<=? RETURNING source_id").bind(now,job.source_kind,job.source_id,job.revision,now).all();
 return rows(r).length===1;
}
export async function claimSocialStatusCheck(db,now){
 if(!validTime(now))throw Error("Invalid time");
 // No periodic status reads once a post has been accepted for over 24h.
 // An operator must review older accepted entries. Claim records check time atomically.
 const r=await db.prepare("UPDATE social_link_jobs SET revision=revision+1,updated_at=? WHERE (source_kind,source_id)=(SELECT source_kind,source_id FROM social_link_jobs WHERE state='accepted' AND updated_at<=?-1800 AND created_at>? -86400 ORDER BY updated_at,source_kind,source_id LIMIT 1) AND state='accepted' AND updated_at<=?-1800 AND EXISTS(SELECT 1 FROM social_link_control WHERE singleton=1 AND enabled=1) RETURNING *").bind(now,now,now,now).all();
 return rows(r)[0]??null;
}
