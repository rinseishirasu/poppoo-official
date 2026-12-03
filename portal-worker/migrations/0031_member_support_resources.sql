CREATE TABLE member_support_resources (
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=2000),
 category TEXT NOT NULL CHECK(category IN ('guide','template','asset','event','other')),
 url TEXT NOT NULL CHECK(length(url) BETWEEN 9 AND 1000 AND substr(url,1,8)='https://'),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','published','archived')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by TEXT NOT NULL REFERENCES accounts(id),
 updated_by TEXT NOT NULL REFERENCES accounts(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX member_support_resources_visibility ON member_support_resources(state,category,updated_at);
CREATE TRIGGER member_support_resource_insert_guard BEFORE INSERT ON member_support_resources
WHEN NEW.state<>'draft' OR NEW.created_by<>NEW.updated_by OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.created_by AND role='admin' AND status='active')
BEGIN SELECT RAISE(ABORT,'Resource creation unavailable'); END;
CREATE TRIGGER member_support_resource_update_guard BEFORE UPDATE ON member_support_resources
WHEN NEW.id<>OLD.id OR NEW.created_by<>OLD.created_by OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.updated_by AND role='admin' AND status='active')
BEGIN SELECT RAISE(ABORT,'Resource update unavailable'); END;
CREATE TRIGGER member_support_resource_audit_insert AFTER INSERT ON member_support_resources
BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.created_by,'support.resource.create',NEW.id); END;
CREATE TRIGGER member_support_resource_audit_update AFTER UPDATE ON member_support_resources
BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.updated_by,'support.resource.'||NEW.state,NEW.id); END;
