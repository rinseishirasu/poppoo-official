-- Assignments retain the exact text the member was asked to read.
CREATE TABLE member_onboarding_items (
 member_id TEXT NOT NULL REFERENCES accounts(id),
 kind TEXT NOT NULL CHECK(kind IN ('guidance','rules')),
 version INTEGER NOT NULL CHECK(version>=1),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 3000),
 actor_id TEXT NOT NULL REFERENCES accounts(id),
 assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 acknowledged_at TEXT,
 PRIMARY KEY(member_id,kind,version)
);
-- The latest revision is the internal activity status. Never infer it from login status.
CREATE TABLE member_lifecycle_history (
 member_id TEXT NOT NULL REFERENCES accounts(id),
 revision INTEGER NOT NULL CHECK(revision>=1),
 state TEXT NOT NULL CHECK(state IN ('active','paused','left')),
 application_id TEXT UNIQUE REFERENCES member_applications(id),
 actor_id TEXT NOT NULL REFERENCES accounts(id),
 recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(member_id,revision)
);
CREATE TABLE member_offboarding_checks (
 member_id TEXT NOT NULL REFERENCES accounts(id),
 kind TEXT NOT NULL CHECK(kind IN ('handover','public_review')),
 actor_id TEXT NOT NULL REFERENCES accounts(id),
 recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(member_id,kind)
);
CREATE TRIGGER member_onboarding_assigned AFTER INSERT ON member_onboarding_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'onboarding.assign.'||NEW.kind,NEW.member_id);
END;
CREATE TRIGGER member_onboarding_acknowledged AFTER UPDATE OF acknowledged_at ON member_onboarding_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.member_id,'onboarding.ack.'||NEW.kind,NEW.member_id);
END;
CREATE TRIGGER member_lifecycle_recorded AFTER INSERT ON member_lifecycle_history BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'lifecycle.record.'||NEW.state,NEW.member_id);
END;
CREATE TRIGGER member_offboarding_checked AFTER INSERT ON member_offboarding_checks BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'offboarding.check.'||NEW.kind,NEW.member_id);
END;
