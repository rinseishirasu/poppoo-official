CREATE TABLE member_support_goals (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=2000),
 category TEXT NOT NULL CHECK(category IN ('stream','event','creative','learning','other')),
 unit TEXT NOT NULL CHECK(length(unit) BETWEEN 1 AND 30),
 target_value INTEGER NOT NULL CHECK(target_value BETWEEN 1 AND 1000000000),
 current_value INTEGER NOT NULL DEFAULT 0 CHECK(current_value BETWEEN 0 AND 1000000000),
 deadline TEXT CHECK(deadline IS NULL OR (length(deadline)=10 AND date(deadline) IS NOT NULL AND date(deadline)=deadline)),
 state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','completed','archived')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(state<>'completed' OR current_value>=target_value)
);
CREATE INDEX member_support_goals_owner ON member_support_goals(account_id,state,deadline);
CREATE TRIGGER member_support_goal_insert_guard BEFORE INSERT ON member_support_goals
WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
BEGIN SELECT RAISE(ABORT,'Goal owner inactive'); END;
CREATE TRIGGER member_support_goal_update_guard BEFORE UPDATE ON member_support_goals
WHEN NEW.account_id<>OLD.account_id OR NEW.id<>OLD.id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=OLD.account_id AND role='member' AND status='active')
BEGIN SELECT RAISE(ABORT,'Goal update unavailable'); END;
