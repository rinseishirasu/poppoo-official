CREATE TABLE department_work_permissions (
 position_id TEXT NOT NULL REFERENCES organization_positions(id),
 kind TEXT NOT NULL CHECK(kind IN ('task','partnership')),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL CHECK(revision>0),
 actor_id TEXT NOT NULL,
 PRIMARY KEY(position_id,kind)
);
CREATE VIEW department_work_access AS
 SELECT DISTINCT a.account_id,a.department_id,g.kind
 FROM organization_active_appointments a JOIN department_work_permissions g
 ON g.position_id=a.position_id AND g.enabled=1;
CREATE TABLE department_work_items (
 id TEXT PRIMARY KEY,
 department_id TEXT NOT NULL REFERENCES organization_departments(id),
 kind TEXT NOT NULL CHECK(kind IN ('task','partnership')),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 partner TEXT NOT NULL CHECK(length(partner)<=120 AND ((kind='task' AND partner='') OR (kind='partnership' AND length(trim(partner))>0))),
 next_action TEXT NOT NULL CHECK(length(next_action)<=1000),
 due_date TEXT NOT NULL CHECK(due_date='' OR (length(due_date)=10 AND date(due_date,'+0 days') IS due_date)),
 state TEXT NOT NULL CHECK((kind='task' AND state IN ('open','doing','done','cancelled')) OR (kind='partnership' AND state IN ('inquiry','negotiating','agreed','closed','declined'))),
 assignee_id TEXT,
 revision INTEGER NOT NULL CHECK(revision>0),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX department_work_scope ON department_work_items(department_id,kind,state,due_date);
CREATE TRIGGER department_permission_create BEFORE INSERT ON department_work_permissions
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1)
 BEGIN SELECT RAISE(ABORT,'permission unavailable'); END;
CREATE TRIGGER department_permission_update BEFORE UPDATE ON department_work_permissions
 WHEN NEW.position_id<>OLD.position_id OR NEW.kind<>OLD.kind OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1))
 BEGIN SELECT RAISE(ABORT,'permission unavailable'); END;
CREATE TRIGGER department_permission_no_delete BEFORE DELETE ON department_work_permissions BEGIN SELECT RAISE(ABORT,'permission retained'); END;
CREATE TRIGGER department_permission_audit_create AFTER INSERT ON department_work_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'department.permission.'||NEW.kind||'.grant',NEW.position_id);
END;
CREATE TRIGGER department_permission_audit_update AFTER UPDATE ON department_work_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'department.permission.'||NEW.kind||CASE NEW.enabled WHEN 1 THEN '.grant' ELSE '.revoke' END,NEW.position_id);
END;
CREATE TRIGGER department_work_create BEFORE INSERT ON department_work_items
 WHEN NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM department_work_access WHERE department_id=NEW.department_id AND kind=NEW.kind AND account_id=NEW.actor_id)
 OR (NEW.assignee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM department_work_access WHERE department_id=NEW.department_id AND kind=NEW.kind AND account_id=NEW.assignee_id))
 BEGIN SELECT RAISE(ABORT,'work item unavailable'); END;
CREATE TRIGGER department_work_update BEFORE UPDATE ON department_work_items
 WHEN NEW.id<>OLD.id OR NEW.department_id<>OLD.department_id OR NEW.kind<>OLD.kind OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM department_work_access WHERE department_id=NEW.department_id AND kind=NEW.kind AND account_id=NEW.actor_id)
 OR (NEW.assignee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM department_work_access WHERE department_id=NEW.department_id AND kind=NEW.kind AND account_id=NEW.assignee_id))
 BEGIN SELECT RAISE(ABORT,'work item unavailable'); END;
CREATE TRIGGER department_work_no_delete BEFORE DELETE ON department_work_items BEGIN SELECT RAISE(ABORT,'work item retained'); END;
CREATE TRIGGER department_work_audit_create AFTER INSERT ON department_work_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'department.work.'||NEW.kind||'.create',NEW.id);
END;
CREATE TRIGGER department_work_audit_update AFTER UPDATE ON department_work_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'department.work.'||NEW.kind||'.'||NEW.state,NEW.id);
END;

CREATE TABLE department_work_notes (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 id TEXT NOT NULL UNIQUE,
 item_id TEXT NOT NULL REFERENCES department_work_items(id),
 item_revision INTEGER NOT NULL,
 actor_id TEXT NOT NULL,
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 1500),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX department_work_notes_item ON department_work_notes(item_id,seq);
CREATE TRIGGER department_work_note_create BEFORE INSERT ON department_work_notes
 WHEN NOT EXISTS(SELECT 1 FROM department_work_items w JOIN department_work_access x ON x.department_id=w.department_id AND x.kind=w.kind
 WHERE w.id=NEW.item_id AND w.revision=NEW.item_revision AND x.account_id=NEW.actor_id)
 BEGIN SELECT RAISE(ABORT,'work note unavailable'); END;
CREATE TRIGGER department_work_note_no_update BEFORE UPDATE ON department_work_notes BEGIN SELECT RAISE(ABORT,'work note immutable'); END;
CREATE TRIGGER department_work_note_no_delete BEFORE DELETE ON department_work_notes BEGIN SELECT RAISE(ABORT,'work note retained'); END;
