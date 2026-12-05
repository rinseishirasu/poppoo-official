-- RC4: additive, private lifecycle records; no public dataset mutation.
CREATE TABLE achievement_badge_revocations (
 claim_id TEXT PRIMARY KEY NOT NULL REFERENCES achievement_badge_claims(id) ON DELETE CASCADE,
 claim_revision INTEGER NOT NULL CHECK(claim_revision>0),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER achievement_revocation_insert BEFORE INSERT ON achievement_badge_revocations
WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM achievement_badge_claims c WHERE c.id=NEW.claim_id AND c.state='awarded' AND c.revision=NEW.claim_revision)
 OR EXISTS(SELECT 1 FROM achievement_badge_claims c JOIN profile_requests p ON p.account_id=c.account_id WHERE c.id=NEW.claim_id AND p.status IN ('draft','pending'))
 OR EXISTS(SELECT 1 FROM achievement_badge_claims c JOIN publication_jobs j ON j.account_id=c.account_id WHERE c.id=NEW.claim_id AND j.state='processing')
BEGIN SELECT RAISE(ABORT,'Badge revocation unavailable'); END;
CREATE TRIGGER achievement_revocation_immutable BEFORE UPDATE ON achievement_badge_revocations
BEGIN SELECT RAISE(ABORT,'Badge revocation immutable'); END;
CREATE TRIGGER achievement_revocation_audit AFTER INSERT ON achievement_badge_revocations
BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'badge.revoke',NEW.claim_id); END;
CREATE VIEW achievement_badge_effective AS
 SELECT c.*,CASE WHEN r.claim_id IS NULL THEN c.state ELSE 'revoked' END AS effective_state
 FROM achievement_badge_claims c LEFT JOIN achievement_badge_revocations r ON r.claim_id=c.id;
