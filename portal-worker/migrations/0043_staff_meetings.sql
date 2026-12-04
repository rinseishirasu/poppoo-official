CREATE TABLE staff_meeting_permissions (
 position_id TEXT PRIMARY KEY REFERENCES organization_positions(id),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL CHECK(revision>0),
 actor_id TEXT NOT NULL
);
CREATE VIEW staff_meeting_access AS
 SELECT DISTINCT a.account_id,a.department_id FROM organization_active_appointments a
 JOIN staff_meeting_permissions p ON p.position_id=a.position_id AND p.enabled=1;
CREATE TABLE staff_meeting_records (
 id TEXT PRIMARY KEY,
 department_id TEXT NOT NULL REFERENCES organization_departments(id),
 kind TEXT NOT NULL CHECK(kind IN ('agenda','minutes')),
 meeting_date TEXT NOT NULL CHECK(length(meeting_date)=10 AND date(meeting_date,'+0 days') IS meeting_date),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 4000),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX staff_meeting_scope ON staff_meeting_records(department_id,meeting_date DESC,created_at DESC,id DESC);
CREATE TRIGGER staff_meeting_permission_create BEFORE INSERT ON staff_meeting_permissions
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1)
 BEGIN SELECT RAISE(ABORT,'meeting permission unavailable'); END;
CREATE TRIGGER staff_meeting_permission_update BEFORE UPDATE ON staff_meeting_permissions
 WHEN NEW.position_id<>OLD.position_id OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1))
 BEGIN SELECT RAISE(ABORT,'meeting permission unavailable'); END;
CREATE TRIGGER staff_meeting_permission_no_delete BEFORE DELETE ON staff_meeting_permissions BEGIN SELECT RAISE(ABORT,'meeting permission retained'); END;
CREATE TRIGGER staff_meeting_permission_audit_create AFTER INSERT ON staff_meeting_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.meeting.permission.grant',NEW.position_id);
END;
CREATE TRIGGER staff_meeting_permission_audit_update AFTER UPDATE ON staff_meeting_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.meeting.permission.'||CASE NEW.enabled WHEN 1 THEN 'grant' ELSE 'revoke' END,NEW.position_id);
END;
CREATE TRIGGER staff_meeting_record_create BEFORE INSERT ON staff_meeting_records
 WHEN NOT EXISTS(SELECT 1 FROM staff_meeting_access WHERE department_id=NEW.department_id AND account_id=NEW.actor_id)
 BEGIN SELECT RAISE(ABORT,'meeting record unavailable'); END;
CREATE TRIGGER staff_meeting_record_no_update BEFORE UPDATE ON staff_meeting_records BEGIN SELECT RAISE(ABORT,'meeting record immutable'); END;
CREATE TRIGGER staff_meeting_record_no_delete BEFORE DELETE ON staff_meeting_records BEGIN SELECT RAISE(ABORT,'meeting record retained'); END;
CREATE TRIGGER staff_meeting_record_audit AFTER INSERT ON staff_meeting_records BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.meeting.'||NEW.kind,NEW.id);
END;
