CREATE TABLE member_monthly_reflections (
 account_id TEXT NOT NULL REFERENCES accounts(id),
 month TEXT NOT NULL CHECK(length(month)=7 AND date(month||'-01','+0 days') IS (month||'-01')),
 achievements TEXT NOT NULL DEFAULT '' CHECK(length(achievements)<=2000),
 improvements TEXT NOT NULL DEFAULT '' CHECK(length(improvements)<=2000),
 next_steps TEXT NOT NULL DEFAULT '' CHECK(length(next_steps)<=2000),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(account_id,month)
);
CREATE TRIGGER member_reflection_create BEFORE INSERT ON member_monthly_reflections
 WHEN NEW.revision<>1 OR NEW.month>strftime('%Y-%m','now','+9 hours')
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
 BEGIN SELECT RAISE(ABORT,'reflection unavailable'); END;
CREATE TRIGGER member_reflection_update BEFORE UPDATE ON member_monthly_reflections
 WHEN NEW.account_id<>OLD.account_id OR NEW.month<>OLD.month OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
 BEGIN SELECT RAISE(ABORT,'reflection unavailable'); END;
