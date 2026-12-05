-- Retention policy decisions only. No deletion, scheduling, or enforcement.
CREATE TABLE data_retention_policies (
 category TEXT PRIMARY KEY NOT NULL CHECK(category IN ('activity','plans','events','support','messages','applications','audit','credentials')),
 policy TEXT NOT NULL CHECK(policy IN ('review_after_days','retain_until_review')),
 review_days INTEGER CHECK(review_days IS NULL OR (typeof(review_days)='integer' AND review_days BETWEEN 1 AND 3650)),
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((policy='review_after_days' AND review_days IS NOT NULL) OR (policy='retain_until_review' AND review_days IS NULL))
);
CREATE TABLE data_retention_policy_history (
 category TEXT NOT NULL REFERENCES data_retention_policies(category),
 revision INTEGER NOT NULL,
 policy TEXT NOT NULL,
 review_days INTEGER,
 reason TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(category,revision)
);
CREATE TRIGGER retention_policy_insert_guard BEFORE INSERT ON data_retention_policies
 WHEN NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=NEW.actor_id AND a.role='admin' AND a.status='active' AND p.level='system')
 BEGIN SELECT RAISE(ABORT,'Retention policy unavailable'); END;
CREATE TRIGGER retention_policy_update_guard BEFORE UPDATE ON data_retention_policies
 WHEN NEW.category<>OLD.category OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=NEW.actor_id AND a.role='admin' AND a.status='active' AND p.level='system')
 BEGIN SELECT RAISE(ABORT,'Retention policy unavailable'); END;
CREATE TRIGGER retention_policy_insert_history AFTER INSERT ON data_retention_policies BEGIN
 INSERT INTO data_retention_policy_history(category,revision,policy,review_days,reason,actor_id) VALUES(NEW.category,NEW.revision,NEW.policy,NEW.review_days,NEW.reason,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'retention.policy.create',NEW.category);
END;
CREATE TRIGGER retention_policy_update_history AFTER UPDATE ON data_retention_policies BEGIN
 INSERT INTO data_retention_policy_history(category,revision,policy,review_days,reason,actor_id) VALUES(NEW.category,NEW.revision,NEW.policy,NEW.review_days,NEW.reason,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'retention.policy.update',NEW.category);
END;
CREATE TRIGGER retention_policy_no_delete BEFORE DELETE ON data_retention_policies BEGIN SELECT RAISE(ABORT,'Retention policy history required'); END;
CREATE TRIGGER retention_history_no_update BEFORE UPDATE ON data_retention_policy_history BEGIN SELECT RAISE(ABORT,'Retention history immutable'); END;
CREATE TRIGGER retention_history_no_delete BEFORE DELETE ON data_retention_policy_history BEGIN SELECT RAISE(ABORT,'Retention history immutable'); END;
