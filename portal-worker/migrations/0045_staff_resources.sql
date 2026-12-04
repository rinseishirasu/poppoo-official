CREATE TABLE staff_resource_permissions (
 position_id TEXT NOT NULL REFERENCES organization_positions(id),
 kind TEXT NOT NULL CHECK(kind IN ('read','manage')),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL CHECK(revision>0),
 actor_id TEXT NOT NULL,
 PRIMARY KEY(position_id,kind)
);
CREATE VIEW staff_resource_access AS
 SELECT DISTINCT a.account_id,a.department_id,p.kind FROM organization_active_appointments a
 JOIN staff_resource_permissions p ON p.position_id=a.position_id AND p.enabled=1;
CREATE TABLE staff_resources (
 id TEXT PRIMARY KEY,
 department_id TEXT NOT NULL REFERENCES organization_departments(id),
 category TEXT NOT NULL CHECK(category IN ('manual','procedure','reference')),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 8000),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX staff_resource_scope ON staff_resources(department_id,enabled,updated_at,id);
CREATE TRIGGER staff_resource_permission_create BEFORE INSERT ON staff_resource_permissions
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1)
 BEGIN SELECT RAISE(ABORT,'resource permission unavailable'); END;
CREATE TRIGGER staff_resource_permission_update BEFORE UPDATE ON staff_resource_permissions
 WHEN NEW.position_id<>OLD.position_id OR NEW.kind<>OLD.kind OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1))
 BEGIN SELECT RAISE(ABORT,'resource permission unavailable'); END;
CREATE TRIGGER staff_resource_permission_no_delete BEFORE DELETE ON staff_resource_permissions BEGIN SELECT RAISE(ABORT,'permission retained'); END;
CREATE TRIGGER staff_resource_permission_audit_create AFTER INSERT ON staff_resource_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.resource.permission.'||NEW.kind||'.grant',NEW.position_id);
END;
CREATE TRIGGER staff_resource_permission_audit_update AFTER UPDATE ON staff_resource_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.resource.permission.'||NEW.kind||CASE NEW.enabled WHEN 1 THEN '.grant' ELSE '.revoke' END,NEW.position_id);
END;
CREATE TRIGGER staff_resource_create BEFORE INSERT ON staff_resources
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM staff_resource_access WHERE department_id=NEW.department_id AND account_id=NEW.actor_id AND kind='manage')
 BEGIN SELECT RAISE(ABORT,'resource unavailable'); END;
CREATE TRIGGER staff_resource_update BEFORE UPDATE ON staff_resources
 WHEN NEW.id<>OLD.id OR NEW.department_id<>OLD.department_id OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM staff_resource_access WHERE department_id=NEW.department_id AND account_id=NEW.actor_id AND kind='manage')
 BEGIN SELECT RAISE(ABORT,'resource unavailable'); END;
CREATE TRIGGER staff_resource_no_delete BEFORE DELETE ON staff_resources BEGIN SELECT RAISE(ABORT,'resource retained'); END;
CREATE TRIGGER staff_resource_audit_create AFTER INSERT ON staff_resources BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.resource.create',NEW.id);
END;
CREATE TRIGGER staff_resource_audit_update AFTER UPDATE ON staff_resources BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.resource.update',NEW.id);
END;
