-- Organization metadata does not confer legacy administrator authority.
CREATE TABLE organization_departments (
 id TEXT PRIMARY KEY, name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 80),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order BETWEEN 0 AND 9999),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), actor_id TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX organization_department_name ON organization_departments(lower(trim(name)));
CREATE TABLE organization_positions (
 id TEXT PRIMARY KEY, department_id TEXT NOT NULL REFERENCES organization_departments(id), title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 80),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), sort_order INTEGER NOT NULL DEFAULT 0 CHECK(sort_order BETWEEN 0 AND 9999),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), actor_id TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX organization_position_name ON organization_positions(department_id,lower(trim(title)));
CREATE TABLE organization_staff (
 account_id TEXT PRIMARY KEY, manager_revision INTEGER NOT NULL CHECK(manager_revision>=1),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), actor_id TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE organization_appointments (
 account_id TEXT NOT NULL, position_id TEXT NOT NULL REFERENCES organization_positions(id), staff_revision INTEGER NOT NULL CHECK(staff_revision>=1),
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1), actor_id TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(account_id,position_id)
);
CREATE TABLE organization_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL CHECK(kind IN ('department','position','staff','appointment')),
 target_id TEXT NOT NULL, related_id TEXT, old_value TEXT, new_value TEXT NOT NULL, actor_id TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW organization_active_staff AS
 SELECT s.account_id,s.revision FROM organization_staff s JOIN management_staff m ON m.account_id=s.account_id AND m.revision=s.manager_revision
 JOIN management_active_staff a ON a.account_id=s.account_id WHERE s.enabled=1;
CREATE VIEW organization_active_appointments AS
 SELECT a.account_id,a.position_id,p.department_id,p.title,d.name AS department_name,p.sort_order,d.sort_order AS department_order
 FROM organization_appointments a JOIN organization_active_staff s ON s.account_id=a.account_id AND s.revision=a.staff_revision
 JOIN organization_positions p ON p.id=a.position_id AND p.enabled=1 JOIN organization_departments d ON d.id=p.department_id AND d.enabled=1 WHERE a.enabled=1;
CREATE TRIGGER organization_departments_insert_guard BEFORE INSERT ON organization_departments BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (0) THEN RAISE(ABORT,'organization insert unavailable') END;
END;
CREATE TRIGGER organization_departments_update_guard BEFORE UPDATE ON organization_departments BEGIN
 SELECT CASE WHEN NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NEW.id<>OLD.id) OR (NEW.enabled=0 AND EXISTS(SELECT 1 FROM organization_positions WHERE department_id=OLD.id AND enabled=1)) THEN RAISE(ABORT,'organization update unavailable') END;
END;
CREATE TRIGGER organization_departments_no_delete BEFORE DELETE ON organization_departments BEGIN SELECT RAISE(ABORT,'organization history retained'); END;
CREATE TRIGGER organization_departments_history_insert AFTER INSERT ON organization_departments BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,new_value,actor_id,revision) VALUES('department',NEW.id,NULL,json_object('name',NEW.name,'enabled',NEW.enabled,'order',NEW.sort_order),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_departments_history_update AFTER UPDATE ON organization_departments BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,old_value,new_value,actor_id,revision) VALUES('department',NEW.id,NULL,json_object('name',OLD.name,'enabled',OLD.enabled,'order',OLD.sort_order),json_object('name',NEW.name,'enabled',NEW.enabled,'order',NEW.sort_order),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_positions_insert_guard BEFORE INSERT ON organization_positions BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NOT EXISTS(SELECT 1 FROM organization_departments WHERE id=NEW.department_id AND enabled=1)) THEN RAISE(ABORT,'organization insert unavailable') END;
END;
CREATE TRIGGER organization_positions_update_guard BEFORE UPDATE ON organization_positions BEGIN
 SELECT CASE WHEN NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NEW.id<>OLD.id OR NEW.department_id<>OLD.department_id) OR ((NEW.enabled=1 AND (NOT EXISTS(SELECT 1 FROM organization_departments WHERE id=NEW.department_id AND enabled=1))) OR (NEW.enabled=0 AND EXISTS(SELECT 1 FROM organization_active_appointments WHERE position_id=OLD.id))) THEN RAISE(ABORT,'organization update unavailable') END;
END;
CREATE TRIGGER organization_positions_no_delete BEFORE DELETE ON organization_positions BEGIN SELECT RAISE(ABORT,'organization history retained'); END;
CREATE TRIGGER organization_positions_history_insert AFTER INSERT ON organization_positions BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,new_value,actor_id,revision) VALUES('position',NEW.id,NEW.department_id,json_object('title',NEW.title,'enabled',NEW.enabled,'order',NEW.sort_order),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_positions_history_update AFTER UPDATE ON organization_positions BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,old_value,new_value,actor_id,revision) VALUES('position',NEW.id,NEW.department_id,json_object('title',OLD.title,'enabled',OLD.enabled,'order',OLD.sort_order),json_object('title',NEW.title,'enabled',NEW.enabled,'order',NEW.sort_order),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_staff_insert_guard BEFORE INSERT ON organization_staff BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NEW.account_id=NEW.actor_id OR NOT EXISTS(SELECT 1 FROM management_active_staff a JOIN management_staff m ON m.account_id=a.account_id WHERE a.account_id=NEW.account_id AND m.revision=NEW.manager_revision)) THEN RAISE(ABORT,'organization insert unavailable') END;
END;
CREATE TRIGGER organization_staff_update_guard BEFORE UPDATE ON organization_staff BEGIN
 SELECT CASE WHEN NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NEW.account_id<>OLD.account_id OR NEW.account_id=NEW.actor_id) OR ((NEW.enabled=1 AND (NOT EXISTS(SELECT 1 FROM management_active_staff a JOIN management_staff m ON m.account_id=a.account_id WHERE a.account_id=NEW.account_id AND m.revision=NEW.manager_revision))) OR (NEW.enabled=0 AND NEW.manager_revision<>OLD.manager_revision) OR (NEW.enabled=OLD.enabled AND NEW.manager_revision=OLD.manager_revision)) THEN RAISE(ABORT,'organization update unavailable') END;
END;
CREATE TRIGGER organization_staff_no_delete BEFORE DELETE ON organization_staff BEGIN SELECT RAISE(ABORT,'organization history retained'); END;
CREATE TRIGGER organization_staff_history_insert AFTER INSERT ON organization_staff BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,new_value,actor_id,revision) VALUES('staff',NEW.account_id,NULL,json_object('enabled',NEW.enabled,'manager_revision',NEW.manager_revision),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_staff_history_update AFTER UPDATE ON organization_staff BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,old_value,new_value,actor_id,revision) VALUES('staff',NEW.account_id,NULL,json_object('enabled',OLD.enabled,'manager_revision',OLD.manager_revision),json_object('enabled',NEW.enabled,'manager_revision',NEW.manager_revision),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_appointments_insert_guard BEFORE INSERT ON organization_appointments BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NOT EXISTS(SELECT 1 FROM organization_active_staff s JOIN organization_positions p ON p.id=NEW.position_id AND p.enabled=1 JOIN organization_departments d ON d.id=p.department_id AND d.enabled=1 WHERE s.account_id=NEW.account_id AND s.revision=NEW.staff_revision)) THEN RAISE(ABORT,'organization insert unavailable') END;
END;
CREATE TRIGGER organization_appointments_update_guard BEFORE UPDATE ON organization_appointments BEGIN
 SELECT CASE WHEN NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NEW.account_id<>OLD.account_id OR NEW.position_id<>OLD.position_id) OR ((NEW.enabled=1 AND (NOT EXISTS(SELECT 1 FROM organization_active_staff s JOIN organization_positions p ON p.id=NEW.position_id AND p.enabled=1 JOIN organization_departments d ON d.id=p.department_id AND d.enabled=1 WHERE s.account_id=NEW.account_id AND s.revision=NEW.staff_revision))) OR (NEW.enabled=0 AND NEW.staff_revision<>OLD.staff_revision) OR (NEW.enabled=OLD.enabled AND NEW.staff_revision=OLD.staff_revision)) THEN RAISE(ABORT,'organization update unavailable') END;
END;
CREATE TRIGGER organization_appointments_no_delete BEFORE DELETE ON organization_appointments BEGIN SELECT RAISE(ABORT,'organization history retained'); END;
CREATE TRIGGER organization_appointments_history_insert AFTER INSERT ON organization_appointments BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,new_value,actor_id,revision) VALUES('appointment',NEW.account_id,NEW.position_id,json_object('enabled',NEW.enabled,'staff_revision',NEW.staff_revision),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_appointments_history_update AFTER UPDATE ON organization_appointments BEGIN
 INSERT INTO organization_history(kind,target_id,related_id,old_value,new_value,actor_id,revision) VALUES('appointment',NEW.account_id,NEW.position_id,json_object('enabled',OLD.enabled,'staff_revision',OLD.staff_revision),json_object('enabled',NEW.enabled,'staff_revision',NEW.staff_revision),NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER organization_history_no_update BEFORE UPDATE ON organization_history BEGIN SELECT RAISE(ABORT,'organization history immutable'); END;
CREATE TRIGGER organization_history_no_delete BEFORE DELETE ON organization_history BEGIN SELECT RAISE(ABORT,'organization history immutable'); END;
