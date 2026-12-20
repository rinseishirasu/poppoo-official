-- Pre-membership consent is private; never put candidate email, token or evidence in GitHub.
CREATE TABLE membership_legacy_members (
 member_id TEXT PRIMARY KEY COLLATE NOCASE
);
-- Baseline from main at preparation. Review additions before production migration.
INSERT INTO membership_legacy_members(member_id) VALUES
 ('itsumin'),('dondoko'),('kakao_choco'),('yu_zi_n_pecorino'),('yu_hinsun'),
 ('yucchi'),('rinsei_shirasu'),('sakurabachi_kamui'),('nanase_neki'),('ezonii'),
 ('thukithan'),('yukichika_solt'),('whitekuma'),('shiki'),('karen'),('rinon');

CREATE TABLE membership_requests (
 id TEXT PRIMARY KEY,
 member_id TEXT NOT NULL COLLATE NOCASE,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120),
 cohort TEXT NOT NULL,
 category TEXT NOT NULL CHECK(category IN ('正式所属','業務提携','研修生')),
 email TEXT NOT NULL COLLATE NOCASE,
 rules_version TEXT NOT NULL,
 rules_body TEXT NOT NULL CHECK(length(trim(rules_body)) BETWEEN 1 AND 6000),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','pending','consented','declined','cancelled','approved','published')),
 token_hash TEXT UNIQUE,
 expires_at INTEGER,
 last_sent_at INTEGER,
 last_activation_sent_at INTEGER,
 consented_at INTEGER,
 decided_at INTEGER,
 approved_at INTEGER,
 published_at INTEGER,
 created_by TEXT NOT NULL REFERENCES accounts(id),
 approved_by TEXT REFERENCES accounts(id),
 created_at INTEGER NOT NULL,
 CHECK(state NOT IN ('pending') OR (token_hash IS NOT NULL AND expires_at IS NOT NULL)),
 CHECK(state='pending' OR token_hash IS NULL),
 CHECK(state NOT IN ('consented','approved','published') OR consented_at IS NOT NULL),
 CHECK(state NOT IN ('approved','published') OR (approved_at IS NOT NULL AND approved_by IS NOT NULL)),
 CHECK(state<>'published' OR published_at IS NOT NULL)
);
CREATE UNIQUE INDEX membership_live_member ON membership_requests(member_id) WHERE state NOT IN ('cancelled','declined');
CREATE UNIQUE INDEX membership_live_email ON membership_requests(email) WHERE state NOT IN ('cancelled','declined');
CREATE INDEX membership_requests_state ON membership_requests(state,created_at);
CREATE TRIGGER membership_snapshot_immutable BEFORE UPDATE OF member_id,name,cohort,category,email,rules_version,rules_body,created_by,created_at ON membership_requests
BEGIN SELECT RAISE(ABORT,'membership snapshot is immutable; cancel and create a new request'); END;
CREATE TRIGGER membership_state_machine BEFORE UPDATE OF state ON membership_requests
WHEN NOT (OLD.state=NEW.state OR
 (OLD.state='draft' AND NEW.state IN ('pending','cancelled')) OR
 (OLD.state='pending' AND NEW.state IN ('consented','declined','cancelled')) OR
 (OLD.state='consented' AND NEW.state IN ('approved','cancelled')) OR
 (OLD.state='approved' AND NEW.state='published'))
BEGIN SELECT RAISE(ABORT,'invalid membership transition'); END;
CREATE TRIGGER membership_consent_immutable BEFORE UPDATE OF consented_at ON membership_requests
WHEN OLD.consented_at IS NOT NULL AND NEW.consented_at IS NOT OLD.consented_at
BEGIN SELECT RAISE(ABORT,'membership consent evidence is immutable'); END;
CREATE TRIGGER membership_audit_created AFTER INSERT ON membership_requests
BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.created_by,'membership.create',NEW.id); END;
CREATE TRIGGER membership_audit_state AFTER UPDATE OF state ON membership_requests
WHEN OLD.state<>NEW.state
BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),CASE WHEN NEW.state IN ('approved','published') THEN NEW.approved_by ELSE NULL END,'membership.'||NEW.state,NEW.id); END;
