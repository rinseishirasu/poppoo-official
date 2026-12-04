-- 0034 MANAGEMENT CORE. Historical opaque account IDs intentionally have no FK:
-- legacy physical deletion must not destroy management history or be blocked by it.
CREATE TABLE management_staff (
 account_id TEXT PRIMARY KEY,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 actor_id TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE management_assignments (
 member_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 manager_id TEXT,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 actor_id TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(member_id,slot),
 CHECK(manager_id IS NULL OR manager_id<>member_id)
);
CREATE INDEX management_assignments_manager ON management_assignments(manager_id,member_id);
CREATE TABLE management_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kind TEXT NOT NULL CHECK(kind IN ('staff','assignment','supervisor')),
 target_id TEXT NOT NULL,
 slot TEXT,
 old_value TEXT,
 new_value TEXT,
 actor_id TEXT,
 revision INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW management_system_actors AS
 SELECT a.id FROM accounts a JOIN administrator_authority p ON p.account_id=a.id
 WHERE a.role='admin' AND a.status='active' AND p.level='system'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id);
CREATE TABLE management_supervisors (
 account_id TEXT PRIMARY KEY,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 actor_id TEXT,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW management_assignment_actors AS
 SELECT id FROM management_system_actors
 UNION SELECT a.id FROM management_supervisors s JOIN accounts a ON a.id=s.account_id JOIN administrator_authority p ON p.account_id=a.id
 WHERE s.enabled=1 AND a.status='active' AND a.role='admin' AND p.level='operations'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id);
CREATE TRIGGER management_supervisor_insert_guard BEFORE INSERT ON management_supervisors BEGIN
 SELECT CASE WHEN NEW.enabled<>1 OR NEW.revision<>1 OR NEW.actor_id IS NULL OR NEW.actor_id=NEW.account_id
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=NEW.account_id AND a.status='active' AND a.role='admin' AND p.level='operations')
 THEN RAISE(ABORT,'supervisor unavailable') END;
END;
CREATE TRIGGER management_supervisor_update_guard BEFORE UPDATE ON management_supervisors BEGIN
 SELECT CASE WHEN NEW.account_id<>OLD.account_id OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled
 OR (NEW.actor_id IS NOT NULL AND (NEW.actor_id=NEW.account_id OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)))
 OR (NEW.actor_id IS NULL AND (NEW.enabled<>0 OR EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=NEW.account_id AND a.status='active' AND a.role='admin' AND p.level='operations')))
 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=NEW.account_id AND a.status='active' AND a.role='admin' AND p.level='operations'))
 THEN RAISE(ABORT,'supervisor unavailable') END;
END;
CREATE TRIGGER management_supervisor_no_delete BEFORE DELETE ON management_supervisors BEGIN SELECT RAISE(ABORT,'supervisor history retained'); END;
CREATE TRIGGER management_supervisor_history_insert AFTER INSERT ON management_supervisors BEGIN
 INSERT INTO management_history(kind,target_id,new_value,actor_id,revision) VALUES('supervisor',NEW.account_id,CAST(NEW.enabled AS TEXT),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER management_supervisor_history_update AFTER UPDATE ON management_supervisors BEGIN
 INSERT INTO management_history(kind,target_id,old_value,new_value,actor_id,revision) VALUES('supervisor',NEW.account_id,CAST(OLD.enabled AS TEXT),CAST(NEW.enabled AS TEXT),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER management_supervisor_level_change AFTER UPDATE OF level ON administrator_authority WHEN NEW.level<>'operations' BEGIN
 UPDATE management_supervisors SET enabled=0,revision=revision+1,actor_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE account_id=NEW.account_id AND enabled=1;
END;
CREATE TRIGGER management_supervisor_authority_removed AFTER DELETE ON administrator_authority BEGIN
 UPDATE management_supervisors SET enabled=0,revision=revision+1,actor_id=NULL,updated_at=CURRENT_TIMESTAMP WHERE account_id=OLD.account_id AND enabled=1;
END;
CREATE VIEW management_active_staff AS
 SELECT s.account_id FROM management_staff s JOIN accounts a ON a.id=s.account_id
 WHERE s.enabled=1 AND a.status='active'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id);
CREATE VIEW management_active_assignments AS
 SELECT x.member_id,x.slot,x.manager_id,x.revision FROM management_assignments x
 JOIN accounts a ON a.id=x.member_id JOIN management_active_staff s ON s.account_id=x.manager_id
 WHERE a.role='member' AND a.status='active'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id);
CREATE TRIGGER management_staff_insert_guard BEFORE INSERT ON management_staff
 BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NEW.actor_id IS NULL
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.account_id AND a.status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id))
 THEN RAISE(ABORT,'management staff unavailable') END;
 END;
CREATE TRIGGER management_staff_update_guard BEFORE UPDATE ON management_staff
 BEGIN
 SELECT CASE WHEN NEW.account_id<>OLD.account_id OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled
 OR (NEW.actor_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id))
 OR (NEW.actor_id IS NULL AND (NEW.enabled<>0 OR EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND status='active')))
 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.account_id AND a.status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)))
 THEN RAISE(ABORT,'management staff unavailable') END;
 END;
CREATE TRIGGER management_staff_no_delete BEFORE DELETE ON management_staff BEGIN SELECT RAISE(ABORT,'management staff retained'); END;
CREATE TRIGGER management_assignment_insert_guard BEFORE INSERT ON management_assignments
 BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.manager_id IS NULL OR NEW.actor_id IS NULL
 OR NOT EXISTS(SELECT 1 FROM management_assignment_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.member_id AND a.role='member' AND a.status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id))
 OR (NEW.manager_id=NEW.actor_id AND NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id))
 OR NOT EXISTS(SELECT 1 FROM management_active_staff WHERE account_id=NEW.manager_id)
 OR EXISTS(SELECT 1 FROM management_assignments x WHERE x.member_id=NEW.member_id AND x.slot<>NEW.slot AND x.manager_id=NEW.manager_id)
 THEN RAISE(ABORT,'management assignment unavailable') END;
 END;
CREATE TRIGGER management_assignment_update_guard BEFORE UPDATE ON management_assignments
 BEGIN
 SELECT CASE WHEN NEW.member_id<>OLD.member_id OR NEW.slot<>OLD.slot OR NEW.revision<>OLD.revision+1 OR NEW.manager_id IS OLD.manager_id
 OR (NEW.actor_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM management_assignment_actors WHERE id=NEW.actor_id))
 OR (NEW.actor_id IS NULL AND (NEW.manager_id IS NOT NULL OR (EXISTS(SELECT 1 FROM management_active_staff WHERE account_id=OLD.manager_id) AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.member_id AND status='active' AND role='member'))))
 OR (NEW.manager_id=NEW.actor_id AND NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id))
 OR (NEW.manager_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM management_active_staff WHERE account_id=NEW.manager_id)
 OR NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.member_id AND a.role='member' AND a.status='active' AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id))
 OR EXISTS(SELECT 1 FROM management_assignments x WHERE x.member_id=NEW.member_id AND x.slot<>NEW.slot AND x.manager_id=NEW.manager_id)))
 THEN RAISE(ABORT,'management assignment unavailable') END;
 END;
CREATE TRIGGER management_assignment_no_delete BEFORE DELETE ON management_assignments BEGIN SELECT RAISE(ABORT,'management assignment retained'); END;
CREATE TRIGGER management_history_no_update BEFORE UPDATE ON management_history BEGIN SELECT RAISE(ABORT,'management history immutable'); END;
CREATE TRIGGER management_history_no_delete BEFORE DELETE ON management_history BEGIN SELECT RAISE(ABORT,'management history immutable'); END;
CREATE TRIGGER management_staff_history_insert AFTER INSERT ON management_staff BEGIN
 INSERT INTO management_history(kind,target_id,new_value,actor_id,revision) VALUES('staff',NEW.account_id,CAST(NEW.enabled AS TEXT),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER management_staff_history_update AFTER UPDATE ON management_staff BEGIN
 INSERT INTO management_history(kind,target_id,old_value,new_value,actor_id,revision) VALUES('staff',NEW.account_id,CAST(OLD.enabled AS TEXT),CAST(NEW.enabled AS TEXT),NEW.actor_id,NEW.revision);
 UPDATE management_assignments SET manager_id=NULL,actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE manager_id=NEW.account_id AND NEW.enabled=0;
END;
CREATE TRIGGER management_assignment_history_insert AFTER INSERT ON management_assignments BEGIN
 INSERT INTO management_history(kind,target_id,slot,new_value,actor_id,revision) VALUES('assignment',NEW.member_id,NEW.slot,NEW.manager_id,NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER management_assignment_history_update AFTER UPDATE ON management_assignments BEGIN
 INSERT INTO management_history(kind,target_id,slot,old_value,new_value,actor_id,revision) VALUES('assignment',NEW.member_id,NEW.slot,OLD.manager_id,NEW.manager_id,NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER management_account_inactive AFTER UPDATE OF status,role ON accounts
 WHEN NEW.status<>'active' OR NEW.role<>OLD.role
 BEGIN
 UPDATE management_supervisors SET enabled=0,actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=NEW.id AND enabled=1 AND (NEW.status<>'active' OR NEW.role<>'admin');
 UPDATE management_staff SET enabled=0,actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=NEW.id AND enabled=1 AND NEW.status<>'active';
 UPDATE management_assignments SET manager_id=NULL,actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE member_id=NEW.id AND manager_id IS NOT NULL AND (NEW.status<>'active' OR NEW.role<>'member');
 END;
