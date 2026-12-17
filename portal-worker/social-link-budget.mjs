// All callers share one durable budget; conservative ceilings below Free limits.
export const SOCIAL_BUDGET=Object.freeze({quarterHour:120,day:500,month:900});
export async function reserveSocialRequest(db,now,id=crypto.randomUUID()){
 if(!Number.isSafeInteger(now)||now<2592000||typeof id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(id))return false;
 // Atomic admission, including concurrent invocations and clock rollback.
 const r=await db.prepare("INSERT INTO social_link_api_permits(id,reserved_at) SELECT ?,? WHERE EXISTS(SELECT 1 FROM social_link_control WHERE singleton=1 AND enabled=1) AND NOT EXISTS(SELECT 1 FROM social_link_api_permits WHERE reserved_at>?) AND (SELECT COUNT(*) FROM social_link_api_permits WHERE reserved_at>?)<? AND (SELECT COUNT(*) FROM social_link_api_permits WHERE reserved_at>?)<? AND (SELECT COUNT(*) FROM social_link_api_permits WHERE reserved_at>?)<? ON CONFLICT(id) DO NOTHING RETURNING id").bind(id,now,now,now-900,SOCIAL_BUDGET.quarterHour,now-86400,SOCIAL_BUDGET.day,now-2592000,SOCIAL_BUDGET.month).all();
 return r.results?.length===1;
}
export async function pruneSocialPermits(db,now){
 if(!Number.isSafeInteger(now)||now<2678400)return;
 // Keep more than 30 days; bounded cleanup, never refund an attempted permit.
 await db.prepare("DELETE FROM social_link_api_permits WHERE id IN (SELECT id FROM social_link_api_permits WHERE reserved_at<=? ORDER BY reserved_at LIMIT 100)").bind(now-2678400).run();
}

export async function socialBudgetReady(db){
 try{return (await db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE (type='table' AND name='social_link_api_permits') OR (type='index' AND name='social_link_api_permits_time')").first())?.n===2;}catch{return false;}
}
