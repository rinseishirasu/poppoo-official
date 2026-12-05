CREATE TABLE achievement_badge_master (
 id TEXT PRIMARY KEY NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 100),
 criteria TEXT NOT NULL CHECK(length(trim(criteria)) BETWEEN 1 AND 500),
 evidence_kind TEXT NOT NULL CHECK(evidence_kind IN ('activity','anniversary','goal')),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL
);
CREATE UNIQUE INDEX achievement_badge_name ON achievement_badge_master(lower(trim(title)));
CREATE TABLE achievement_badge_claims (
 id TEXT PRIMARY KEY NOT NULL,
 master_id TEXT NOT NULL REFERENCES achievement_badge_master(id),
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 source_id TEXT NOT NULL,
 source_title TEXT NOT NULL CHECK(length(trim(source_title)) BETWEEN 1 AND 150),
 state TEXT NOT NULL CHECK(state IN ('pending','awarded','declined','withdrawn')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 decision TEXT NOT NULL DEFAULT '' CHECK(length(decision)<=500),
 awarded_date TEXT NOT NULL DEFAULT '' CHECK(awarded_date='' OR date(awarded_date,'+0 days') IS awarded_date),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(master_id,account_id)
);
CREATE INDEX achievement_badge_claim_account ON achievement_badge_claims(account_id,state);
CREATE VIEW achievement_badge_evidence AS
 SELECT id,account_id,kind,title FROM member_activity WHERE kind IN ('activity','anniversary') AND event_date<=date('now','+9 hours')
 UNION ALL SELECT id,account_id,'goal',title FROM member_support_goals WHERE state='completed' AND current_value>=target_value;
CREATE TRIGGER achievement_master_insert BEFORE INSERT ON achievement_badge_master
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 BEGIN SELECT RAISE(ABORT,'Badge master unavailable'); END;
CREATE TRIGGER achievement_master_update BEFORE UPDATE ON achievement_badge_master
 WHEN NEW.id<>OLD.id OR NEW.title<>OLD.title OR NEW.criteria<>OLD.criteria OR NEW.evidence_kind<>OLD.evidence_kind OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 BEGIN SELECT RAISE(ABORT,'Badge master unavailable'); END;
CREATE TRIGGER achievement_claim_insert BEFORE INSERT ON achievement_badge_claims
 WHEN NEW.revision<>1 OR NEW.state<>'pending' OR NEW.decision<>'' OR NEW.awarded_date<>'' OR NEW.actor_id<>NEW.account_id
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM achievement_badge_master m JOIN achievement_badge_evidence e ON e.kind=m.evidence_kind WHERE m.id=NEW.master_id AND m.enabled=1 AND e.id=NEW.source_id AND e.account_id=NEW.account_id AND e.title=NEW.source_title)
 BEGIN SELECT RAISE(ABORT,'Badge claim unavailable'); END;
CREATE TRIGGER achievement_claim_update BEFORE UPDATE ON achievement_badge_claims
 WHEN NEW.id<>OLD.id OR NEW.master_id<>OLD.master_id OR NEW.account_id<>OLD.account_id OR NEW.source_id<>OLD.source_id OR NEW.source_title<>OLD.source_title OR NEW.revision<>OLD.revision+1 OR OLD.state<>'pending'
 OR NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.actor_id AND a.status='active' AND (
 (a.role='member' AND a.id=OLD.account_id AND NEW.state='withdrawn' AND NEW.decision='' AND NEW.awarded_date='') OR
 (a.role='admin' AND NEW.state IN ('awarded','declined') AND length(trim(NEW.decision))>0 AND ((NEW.state='declined' AND NEW.awarded_date='') OR (NEW.state='awarded' AND NEW.awarded_date=date('now','+9 hours') AND EXISTS(SELECT 1 FROM accounts b WHERE b.id=OLD.account_id AND b.role='member' AND b.status='active')))))))
 BEGIN SELECT RAISE(ABORT,'Badge decision unavailable'); END;
CREATE TRIGGER achievement_master_added AFTER INSERT ON achievement_badge_master BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'badge.master.create',NEW.id);
END;
CREATE TRIGGER achievement_master_changed AFTER UPDATE ON achievement_badge_master BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'badge.master.'||NEW.enabled,NEW.id);
END;
CREATE TRIGGER achievement_claim_added AFTER INSERT ON achievement_badge_claims BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'badge.claim',NEW.id);
END;
CREATE TRIGGER achievement_claim_changed AFTER UPDATE ON achievement_badge_claims BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'badge.'||NEW.state,NEW.id);
END;
