-- Explicit per-assignment goal sharing, revoked on assignment change by scope revision.
CREATE TABLE management_goal_shares (
 goal_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 manager_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 assignment_revision INTEGER NOT NULL,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(goal_id,member_id,manager_id,slot,assignment_revision)
);
CREATE TRIGGER management_goal_share_insert_guard BEFORE INSERT ON management_goal_shares BEGIN
 SELECT CASE WHEN NEW.enabled<>1 OR NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM member_support_goals g WHERE g.id=NEW.goal_id AND g.account_id=NEW.member_id AND g.state<>'archived') OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision) THEN RAISE(ABORT,'goal share unavailable') END;
END;
CREATE TRIGGER management_goal_share_update_guard BEFORE UPDATE ON management_goal_shares BEGIN
 SELECT CASE WHEN NEW.goal_id<>OLD.goal_id OR NEW.member_id<>OLD.member_id OR NEW.manager_id<>OLD.manager_id OR NEW.slot<>OLD.slot OR NEW.assignment_revision<>OLD.assignment_revision OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision) OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM member_support_goals g WHERE g.id=NEW.goal_id AND g.account_id=NEW.member_id AND g.state<>'archived')) THEN RAISE(ABORT,'goal share unavailable') END;
END;
CREATE VIEW management_shared_goals AS
 SELECT s.member_id,s.manager_id,s.slot,s.assignment_revision,g.id AS goal_id,g.title,g.category,g.unit,g.target_value,g.current_value,g.deadline,g.state
 FROM management_goal_shares s JOIN management_active_assignments x ON x.member_id=s.member_id AND x.manager_id=s.manager_id AND x.slot=s.slot AND x.revision=s.assignment_revision
 JOIN member_support_goals g ON g.id=s.goal_id AND g.account_id=s.member_id
 WHERE s.enabled=1 AND g.state<>'archived';

-- Archiving withdraws current sharing consent; reopening never silently re-shares.
CREATE TRIGGER management_goal_archive_unshare AFTER UPDATE OF state ON member_support_goals
 WHEN NEW.state='archived' AND OLD.state<>'archived' BEGIN
 UPDATE management_goal_shares SET enabled=0,revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE goal_id=NEW.id AND member_id=NEW.account_id AND enabled=1
 AND EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=management_goal_shares.member_id AND x.manager_id=management_goal_shares.manager_id AND x.slot=management_goal_shares.slot AND x.revision=management_goal_shares.assignment_revision);
END;
