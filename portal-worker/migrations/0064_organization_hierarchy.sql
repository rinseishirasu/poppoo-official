CREATE TABLE organization_department_hierarchy (
 department_id TEXT PRIMARY KEY NOT NULL REFERENCES organization_departments(id),
 parent_id TEXT REFERENCES organization_departments(id),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE organization_hierarchy_history (
 department_id TEXT NOT NULL, revision INTEGER NOT NULL, parent_id TEXT, actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(department_id,revision)
);
CREATE TRIGGER organization_hierarchy_insert BEFORE INSERT ON organization_department_hierarchy
 WHEN NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM organization_departments WHERE id=NEW.department_id AND enabled=1)
 OR (NEW.parent_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM organization_departments WHERE id=NEW.parent_id AND enabled=1)
 OR EXISTS(WITH RECURSIVE ancestors(id) AS (SELECT NEW.parent_id UNION SELECT h.parent_id FROM organization_department_hierarchy h JOIN ancestors a ON h.department_id=a.id WHERE h.parent_id IS NOT NULL) SELECT 1 FROM ancestors WHERE id=NEW.department_id)))
 BEGIN SELECT RAISE(ABORT,'Hierarchy unavailable'); END;
CREATE TRIGGER organization_hierarchy_update BEFORE UPDATE ON organization_department_hierarchy
 WHEN NEW.department_id<>OLD.department_id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM organization_departments WHERE id=NEW.department_id AND enabled=1)
 OR (NEW.parent_id IS NOT NULL AND (NOT EXISTS(SELECT 1 FROM organization_departments WHERE id=NEW.parent_id AND enabled=1)
 OR EXISTS(WITH RECURSIVE ancestors(id) AS (SELECT NEW.parent_id UNION SELECT h.parent_id FROM organization_department_hierarchy h JOIN ancestors a ON h.department_id=a.id WHERE h.parent_id IS NOT NULL) SELECT 1 FROM ancestors WHERE id=NEW.department_id)))
 BEGIN SELECT RAISE(ABORT,'Hierarchy unavailable'); END;
CREATE TRIGGER organization_hierarchy_added AFTER INSERT ON organization_department_hierarchy BEGIN
 INSERT INTO organization_hierarchy_history(department_id,revision,parent_id,actor_id) VALUES(NEW.department_id,NEW.revision,NEW.parent_id,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'organization.hierarchy',NEW.department_id);
END;
CREATE TRIGGER organization_hierarchy_changed AFTER UPDATE ON organization_department_hierarchy BEGIN
 INSERT INTO organization_hierarchy_history(department_id,revision,parent_id,actor_id) VALUES(NEW.department_id,NEW.revision,NEW.parent_id,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'organization.hierarchy',NEW.department_id);
END;
CREATE TRIGGER organization_hierarchy_no_delete BEFORE DELETE ON organization_department_hierarchy BEGIN SELECT RAISE(ABORT,'Hierarchy retained'); END;
