// Manual recovery is deliberately non-sending. Never unlock by retrying an ambiguous mutation.
const auth="EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id JOIN sessions s ON s.account_id=a.id WHERE p.account_id=? AND p.level='system' AND a.role='admin' AND a.status='active' AND s.token_hash=? AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour'))";
const paused="EXISTS(SELECT 1 FROM social_link_control WHERE singleton=1 AND enabled=0)";
export const SOCIAL_RECOVERY_WAIT=900;
export function socialRecoveryAction(job,paused,now){
 if(!paused||!Number.isSafeInteger(now)||!Number.isSafeInteger(job?.updated_at))return null;
 if(job.state==="queued")return "cancel_job";
 if(["sending","uncertain"].includes(job.state)&&job.updated_at<=now-SOCIAL_RECOVERY_WAIT)return "close_uncertain";
 return null;
}
export async function recoverSocialJob(db,{kind,id,revision,action,actorId,token,now}){
 if(!["news","member"].includes(kind)||typeof id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||!Number.isSafeInteger(revision)||revision<1||typeof actorId!=="string"||!actorId||typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token)||!Number.isSafeInteger(now)||now<900||!["cancel_job","close_uncertain"].includes(action))throw Error("Invalid recovery");
 const eligibility=action==="cancel_job"?"state='queued'":"state IN ('sending','uncertain') AND updated_at<=?-900";
 const args=[now,kind,id,revision,now,...(action==="close_uncertain"?[now]:[]),actorId,token];
 // UPDATE and audit are one D1 batch; audit only when the immediately preceding update changed one row.
 // A stale sender cannot settle after closure because its state/revision CAS fails.
 const update=db.prepare("UPDATE social_link_jobs SET state='cancelled',reason='operator_cancelled',revision=revision+1,updated_at=? WHERE source_kind=? AND source_id=? AND revision=? AND updated_at<=? AND "+eligibility+" AND "+auth+" AND "+paused+" RETURNING source_id").bind(...args);
 const audit=db.prepare("INSERT INTO audit_log(id,actor_id,action,target_id) SELECT ?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),actorId,"social_"+action,kind+":"+id);
 const results=await db.batch([update,audit]);
 return results[0]?.results?.length===1;
}
