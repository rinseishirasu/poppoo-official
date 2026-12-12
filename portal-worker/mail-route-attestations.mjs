// Backfill only matching, previously confirmed active routes. No provider writes.
// Existing attestations are never overwritten by the backfill.
export async function backfillMailRouteAttestations(db,at=Math.floor(Date.now()/1000)){
 if(!Number.isSafeInteger(at)||at<=0)throw Error("mail-attestation-time-invalid");
 const result=await db.prepare("INSERT INTO mail_route_attestations(member_id,provider_rule_id,route_revision,provider_destination_id,proof_verified_at,recorded_at) SELECT t.member_id,t.provider_rule_id,t.revision,q.provider_destination_id,q.proof_verified_at,? FROM mail_member_routes t JOIN mail_member_addresses r ON r.member_id=t.member_id JOIN mail_forwarding_requests q ON q.member_id=t.member_id WHERE t.state='active' AND r.state='reserved' AND r.address=lower(t.member_id)||'@poppoo.jp' AND q.state='active' AND q.revision=t.revision AND q.destination=t.destination AND q.proof_verified_at IS NOT NULL AND q.proof_verified_at>0 AND length(q.provider_destination_id)=32 AND lower(q.provider_destination_id) NOT GLOB '*[^0-9a-f]*' AND length(t.provider_rule_id)=32 AND lower(t.provider_rule_id) NOT GLOB '*[^0-9a-f]*' AND EXISTS(SELECT 1 FROM accounts a WHERE a.member_id=t.member_id AND a.role='member' AND a.status='active') AND (SELECT count(*) FROM accounts a WHERE a.member_id=t.member_id AND a.role='member')=1 AND NOT EXISTS(SELECT 1 FROM mail_route_attestations x WHERE x.member_id=t.member_id OR x.provider_rule_id=t.provider_rule_id) ON CONFLICT DO NOTHING").bind(at).run();
 const counts=await db.prepare("SELECT count(*) AS n FROM mail_member_routes t WHERE t.state='active' AND NOT EXISTS(SELECT 1 FROM mail_route_attestations x WHERE x.member_id=t.member_id AND x.provider_rule_id=t.provider_rule_id AND x.route_revision=t.revision)").first();
 return {inserted:Number(result?.meta?.changes??0),review:Number(counts?.n??0)};
}


// A route attestation is bound to the exact managed rule and revision.
// Do not accept a pending request as evidence for an existing active route.
export async function hasCurrentMailRouteAttestation(db,memberId){
 const row=await db.prepare("SELECT 1 AS ok FROM mail_route_attestations x JOIN mail_member_routes t ON t.member_id=x.member_id AND t.provider_rule_id=x.provider_rule_id AND t.revision=x.route_revision JOIN mail_member_addresses r ON r.member_id=t.member_id WHERE x.member_id=? AND t.state='active' AND r.state='reserved' AND x.proof_verified_at>0").bind(memberId).first();
 return row?.ok===1;
}
export async function mailRouteAttestationsAvailable(db){
 return !!await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mail_route_attestations'").first();
}
// Guarded local upsert after provider read-back and a matching active DB commit.
// Callers must not use this to adopt untracked provider rules.
export function recordConfirmedMailRouteStatement(db,memberId,ruleId,revision,at,requirePriorChange=false){
 return db.prepare("INSERT INTO mail_route_attestations(member_id,provider_rule_id,route_revision,provider_destination_id,proof_verified_at,recorded_at) SELECT t.member_id,t.provider_rule_id,t.revision,q.provider_destination_id,q.proof_verified_at,? FROM mail_member_routes t JOIN mail_forwarding_requests q ON q.member_id=t.member_id JOIN mail_member_addresses r ON r.member_id=t.member_id WHERE t.member_id=? AND t.provider_rule_id=? AND t.revision=? AND t.state='active' AND r.state='reserved' AND q.state='active' AND q.revision=t.revision AND q.destination=t.destination AND q.proof_verified_at>0 AND length(q.provider_destination_id)=32 AND lower(q.provider_destination_id) NOT GLOB '*[^0-9a-f]*'"+(requirePriorChange?" AND changes()=1":"")+" ON CONFLICT(member_id) DO UPDATE SET route_revision=excluded.route_revision,provider_destination_id=excluded.provider_destination_id,proof_verified_at=excluded.proof_verified_at,recorded_at=excluded.recorded_at WHERE mail_route_attestations.provider_rule_id=excluded.provider_rule_id AND mail_route_attestations.route_revision<excluded.route_revision").bind(at,memberId,ruleId,revision);
}
