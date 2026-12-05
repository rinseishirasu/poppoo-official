CREATE TABLE member_monthly_plans (
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 month TEXT NOT NULL CHECK(length(month)=7 AND date(month||'-01','+0 days') IS month||'-01'),
 body TEXT NOT NULL CHECK(length(body)<=2000),
 target_days INTEGER NOT NULL CHECK(target_days BETWEEN 0 AND 31),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(account_id,month)
);
CREATE TABLE member_plan_shares (
 account_id TEXT NOT NULL, month TEXT NOT NULL, manager_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 assignment_revision INTEGER NOT NULL CHECK(assignment_revision>0),
 plan_revision INTEGER NOT NULL CHECK(plan_revision>0),
 enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(account_id,month,manager_id,slot),
 FOREIGN KEY(account_id,month) REFERENCES member_monthly_plans(account_id,month) ON DELETE CASCADE
);
CREATE VIEW member_plan_current_shares AS SELECT s.account_id,s.month,s.manager_id,s.slot,s.assignment_revision,p.body,p.target_days,p.revision AS plan_revision
 FROM member_plan_shares s JOIN member_monthly_plans p ON p.account_id=s.account_id AND p.month=s.month AND p.revision=s.plan_revision
 JOIN management_active_assignments x ON x.member_id=s.account_id AND x.manager_id=s.manager_id AND x.slot=s.slot AND x.revision=s.assignment_revision
 WHERE s.enabled=1;
CREATE TRIGGER member_plan_insert BEFORE INSERT ON member_monthly_plans WHEN NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active') BEGIN SELECT RAISE(ABORT,'Plan unavailable'); END;
CREATE TRIGGER member_plan_update BEFORE UPDATE ON member_monthly_plans WHEN NEW.account_id<>OLD.account_id OR NEW.month<>OLD.month OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active') BEGIN SELECT RAISE(ABORT,'Plan unavailable'); END;
CREATE TRIGGER member_plan_share_insert BEFORE INSERT ON member_plan_shares WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM member_monthly_plans p JOIN management_active_assignments x ON x.member_id=p.account_id WHERE p.account_id=NEW.account_id AND p.month=NEW.month AND p.revision=NEW.plan_revision AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision) BEGIN SELECT RAISE(ABORT,'Plan share unavailable'); END;
CREATE TRIGGER member_plan_share_update BEFORE UPDATE ON member_plan_shares WHEN NEW.account_id<>OLD.account_id OR NEW.month<>OLD.month OR NEW.manager_id<>OLD.manager_id OR NEW.slot<>OLD.slot OR NEW.revision<>OLD.revision+1 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM member_monthly_plans p JOIN management_active_assignments x ON x.member_id=p.account_id WHERE p.account_id=NEW.account_id AND p.month=NEW.month AND p.revision=NEW.plan_revision AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)) BEGIN SELECT RAISE(ABORT,'Plan share unavailable'); END;
