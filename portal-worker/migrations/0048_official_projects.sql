CREATE TABLE official_projects (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 3000),
 deadline INTEGER NOT NULL CHECK(deadline>0),
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','closed','cancelled')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE official_project_entries (
 project_id TEXT NOT NULL REFERENCES official_projects(id),
 account_id TEXT NOT NULL REFERENCES accounts(id),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined','withdrawn')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(project_id,account_id)
);
CREATE INDEX official_project_entry_owner ON official_project_entries(account_id,project_id);
CREATE TRIGGER official_project_create BEFORE INSERT ON official_projects
 WHEN NEW.revision<>1 OR NEW.state<>'open' OR NEW.deadline<=unixepoch()
 OR NOT EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=NEW.actor_id AND p.level='system' AND a.status='active' AND a.role='admin')
 BEGIN SELECT RAISE(ABORT,'project unavailable'); END;
CREATE TRIGGER official_project_update BEFORE UPDATE ON official_projects
 WHEN NEW.id<>OLD.id OR NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.deadline<>OLD.deadline OR NEW.created_at<>OLD.created_at OR NEW.revision<>OLD.revision+1
 OR NOT ((OLD.state='open' AND NEW.state IN ('closed','cancelled')) OR (OLD.state='closed' AND NEW.state='cancelled'))
 OR NOT EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=NEW.actor_id AND p.level='system' AND a.status='active' AND a.role='admin')
 BEGIN SELECT RAISE(ABORT,'project unavailable'); END;
CREATE TRIGGER official_project_no_delete BEFORE DELETE ON official_projects BEGIN SELECT RAISE(ABORT,'project retained'); END;
CREATE TRIGGER official_project_entry_create BEFORE INSERT ON official_project_entries
 WHEN NEW.state<>'pending' OR NEW.revision<>1 OR NEW.actor_id<>NEW.account_id
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM official_projects WHERE id=NEW.project_id AND state='open' AND deadline>unixepoch())
 BEGIN SELECT RAISE(ABORT,'project entry unavailable'); END;
CREATE TRIGGER official_project_entry_update BEFORE UPDATE ON official_project_entries
 WHEN NEW.project_id<>OLD.project_id OR NEW.account_id<>OLD.account_id OR NEW.created_at<>OLD.created_at OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM official_projects WHERE id=NEW.project_id AND state<>'cancelled')
 OR NOT ((NEW.state='withdrawn' AND OLD.state IN ('pending','accepted') AND NEW.actor_id=NEW.account_id
 AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active'))
 OR (OLD.state='pending' AND NEW.state IN ('accepted','declined')
 AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
 AND EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=NEW.actor_id AND p.level='system' AND a.status='active' AND a.role='admin')))
 BEGIN SELECT RAISE(ABORT,'project entry unavailable'); END;
CREATE TRIGGER official_project_entry_no_delete BEFORE DELETE ON official_project_entries BEGIN SELECT RAISE(ABORT,'project entry retained'); END;
CREATE TRIGGER official_project_audit_create AFTER INSERT ON official_projects BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'official.project.create',NEW.id); END;
CREATE TRIGGER official_project_audit_update AFTER UPDATE ON official_projects BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'official.project.'||NEW.state,NEW.id); END;
CREATE TRIGGER official_project_entry_audit_create AFTER INSERT ON official_project_entries BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'official.project.entry.submit',NEW.project_id); END;
CREATE TRIGGER official_project_entry_audit_update AFTER UPDATE ON official_project_entries BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'official.project.entry.'||NEW.state,NEW.project_id); END;
