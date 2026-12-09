// Read-only, system-admin caller. No image bytes, KV writes or release activation.
const labels={eligible:"移行可能", "copy-pending":"コピー照合待ち","publication-lock":"公開処理・履歴保護","inactive-account":"停止・削除アカウント","cancelled-or-removal":"取消・削除申請","consent-or-review":"本人了承または旧審査待ち","domain-lock":"業務制約による保留"};
export async function mediaCutoverStatus(db){
 const policy=await db.prepare("SELECT stopped,activated_at FROM media_legacy_write_policy WHERE singleton=1").first();
 if(!policy||![0,1].includes(policy.stopped))throw Error("MEDIA_CUTOVER_POLICY_UNKNOWN");
 const groups=(await db.prepare("SELECT kind,reason,COUNT(*) AS n,COALESCE(SUM(stored_bytes),0) AS bytes FROM legacy_media_remaining GROUP BY kind,reason ORDER BY kind,reason").all()).results;
 const rows=(await db.prepare("SELECT kind,target_id,reason,stored_bytes FROM legacy_media_remaining ORDER BY kind,reason,target_id LIMIT 100").all()).results;
 const pending=await db.prepare("SELECT COUNT(*) AS n FROM legacy_private_migration_pending j JOIN private_media_objects o ON o.id=j.id WHERE o.state IN ('reserved','ready') AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments a WHERE a.object_id=j.id)").first();
 const unknown=await db.prepare("SELECT COUNT(*) AS n FROM private_media_objects WHERE state='reserved'").first();
 return {stopped:policy.stopped===1,activatedAt:policy.activated_at,groups:groups.map(r=>({...r,label:labels[r.reason]||r.reason})),rows:rows.map(r=>({...r,label:labels[r.reason]||r.reason})),remaining:groups.reduce((n,r)=>n+r.n,0),pending:pending.n,reserved:unknown.n};
}
