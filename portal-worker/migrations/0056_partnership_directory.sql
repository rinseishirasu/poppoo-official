CREATE TABLE partnership_directory (
 id TEXT PRIMARY KEY NOT NULL,
 department_id TEXT NOT NULL REFERENCES organization_departments(id),
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 120),
 kind TEXT NOT NULL CHECK(kind IN ('agency','creator','organization','other')),
 contact TEXT NOT NULL CHECK(length(contact)<=500),
 state TEXT NOT NULL CHECK(state IN ('active','archived')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX partnership_directory_name ON partnership_directory(department_id,lower(trim(name)));
CREATE TABLE partnership_case_links (
 item_id TEXT PRIMARY KEY NOT NULL REFERENCES department_work_items(id),
 partner_id TEXT REFERENCES partnership_directory(id),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL
);
CREATE TRIGGER partnership_directory_insert BEFORE INSERT ON partnership_directory
 WHEN NEW.revision<>1 OR NEW.state<>'active' OR NOT EXISTS(SELECT 1 FROM department_work_access WHERE account_id=NEW.actor_id AND department_id=NEW.department_id AND kind='partnership')
 BEGIN SELECT RAISE(ABORT,'Partner unavailable'); END;
CREATE TRIGGER partnership_directory_update BEFORE UPDATE ON partnership_directory
 WHEN NEW.id<>OLD.id OR NEW.department_id<>OLD.department_id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM department_work_access WHERE account_id=NEW.actor_id AND department_id=NEW.department_id AND kind='partnership')
 BEGIN SELECT RAISE(ABORT,'Partner unavailable'); END;
CREATE TRIGGER partnership_directory_added AFTER INSERT ON partnership_directory BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'partner.create',NEW.id);
END;
CREATE TRIGGER partnership_directory_changed AFTER UPDATE ON partnership_directory BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'partner.'||NEW.state,NEW.id);
END;
CREATE TRIGGER partnership_link_insert BEFORE INSERT ON partnership_case_links
 WHEN NEW.revision<>1 OR NEW.partner_id IS NULL OR NOT EXISTS(SELECT 1 FROM department_work_items w JOIN partnership_directory p ON p.id=NEW.partner_id AND p.department_id=w.department_id AND p.state='active' JOIN department_work_access x ON x.department_id=w.department_id AND x.kind='partnership' AND x.account_id=NEW.actor_id WHERE w.id=NEW.item_id AND w.kind='partnership')
 BEGIN SELECT RAISE(ABORT,'Partner link unavailable'); END;
CREATE TRIGGER partnership_link_update BEFORE UPDATE ON partnership_case_links
 WHEN NEW.item_id<>OLD.item_id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM department_work_items w JOIN department_work_access x ON x.department_id=w.department_id AND x.kind='partnership' AND x.account_id=NEW.actor_id WHERE w.id=NEW.item_id AND w.kind='partnership' AND (NEW.partner_id IS NULL OR EXISTS(SELECT 1 FROM partnership_directory p WHERE p.id=NEW.partner_id AND p.department_id=w.department_id AND p.state='active')))
 BEGIN SELECT RAISE(ABORT,'Partner link unavailable'); END;
CREATE TRIGGER partnership_link_added AFTER INSERT ON partnership_case_links BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'partner.link',NEW.item_id);
END;
CREATE TRIGGER partnership_link_changed AFTER UPDATE ON partnership_case_links BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,CASE WHEN NEW.partner_id IS NULL THEN 'partner.unlink' ELSE 'partner.link' END,NEW.item_id);
END;
