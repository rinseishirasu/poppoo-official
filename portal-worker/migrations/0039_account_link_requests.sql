-- A1: approval ledger only. No login/credential changes, no active links.
CREATE TABLE account_link_requests (
 id TEXT PRIMARY KEY,
 admin_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','cancelled','invalidated')),
 approved_by TEXT NOT NULL,
 actor_id TEXT,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(admin_id<>member_id AND approved_by<>admin_id)
);
CREATE UNIQUE INDEX account_link_pending_admin ON account_link_requests(admin_id) WHERE state='pending';
CREATE UNIQUE INDEX account_link_pending_member ON account_link_requests(member_id) WHERE state='pending';
CREATE TABLE account_link_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL REFERENCES account_link_requests(id),
 admin_id TEXT NOT NULL, member_id TEXT NOT NULL,
 old_state TEXT, new_state TEXT NOT NULL, actor_id TEXT, revision INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW account_link_pending AS
 SELECT q.id,q.admin_id,q.member_id,q.approved_by,q.revision,q.expires_at
 FROM account_link_requests q JOIN accounts a ON a.id=q.admin_id
 JOIN administrator_authority p ON p.account_id=a.id
 JOIN accounts m ON m.id=q.member_id
 WHERE q.state='pending' AND q.expires_at>CAST(strftime('%s','now') AS INTEGER)
 AND a.status='active' AND a.role='admin' AND m.status='active' AND m.role='member'
 AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=q.approved_by)
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id IN(q.admin_id,q.member_id,q.approved_by));
CREATE TRIGGER account_link_request_insert_guard BEFORE INSERT ON account_link_requests BEGIN
 SELECT CASE WHEN NEW.state<>'pending' OR NEW.revision<>1 OR NEW.actor_id IS NOT NEW.approved_by
 OR NEW.expires_at<=CAST(strftime('%s','now') AS INTEGER)
 OR NEW.expires_at>CAST(strftime('%s','now') AS INTEGER)+86400
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.approved_by)
 OR NOT EXISTS(SELECT 1 FROM accounts a JOIN administrator_authority p ON p.account_id=a.id WHERE a.id=NEW.admin_id AND a.status='active' AND a.role='admin')
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.member_id AND role='member' AND status='active')
 OR EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id IN(NEW.admin_id,NEW.member_id,NEW.approved_by))
 THEN RAISE(ABORT,'account link approval unavailable') END;
END;
CREATE TRIGGER account_link_request_update_guard BEFORE UPDATE ON account_link_requests BEGIN
 SELECT CASE WHEN NEW.id<>OLD.id OR NEW.admin_id<>OLD.admin_id OR NEW.member_id<>OLD.member_id
 OR NEW.approved_by<>OLD.approved_by OR NEW.expires_at<>OLD.expires_at OR NEW.created_at<>OLD.created_at
 OR NEW.revision<>OLD.revision+1 OR OLD.state<>'pending'
 OR NOT ((NEW.state='cancelled' AND NEW.actor_id IS NOT NULL AND EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id))
 OR (NEW.state='invalidated' AND NEW.actor_id IS NULL))
 THEN RAISE(ABORT,'account link transition unavailable') END;
END;
CREATE TRIGGER account_link_request_no_delete BEFORE DELETE ON account_link_requests BEGIN
 SELECT RAISE(ABORT,'account link history retained');
END;
CREATE TRIGGER account_link_request_history_insert AFTER INSERT ON account_link_requests BEGIN
 INSERT INTO account_link_history(request_id,admin_id,member_id,new_state,actor_id,revision)
 VALUES(NEW.id,NEW.admin_id,NEW.member_id,NEW.state,NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER account_link_request_history_update AFTER UPDATE ON account_link_requests BEGIN
 INSERT INTO account_link_history(request_id,admin_id,member_id,old_state,new_state,actor_id,revision)
 VALUES(NEW.id,NEW.admin_id,NEW.member_id,OLD.state,NEW.state,NEW.actor_id,NEW.revision);
END;
CREATE TRIGGER account_link_history_no_update BEFORE UPDATE ON account_link_history BEGIN SELECT RAISE(ABORT,'account link history immutable'); END;
CREATE TRIGGER account_link_history_no_delete BEFORE DELETE ON account_link_history BEGIN SELECT RAISE(ABORT,'account link history immutable'); END;
-- Cancel stale preauthorizations upon credential, email, status, role or authority changes.
CREATE TRIGGER account_link_account_change AFTER UPDATE OF email,password_hash,status,role ON accounts
 WHEN NEW.email IS NOT OLD.email OR NEW.password_hash IS NOT OLD.password_hash OR NEW.status IS NOT OLD.status OR NEW.role IS NOT OLD.role
 BEGIN
 UPDATE account_link_requests SET state='invalidated',actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE state='pending' AND OLD.id IN(admin_id,member_id,approved_by);
END;
CREATE TRIGGER account_link_account_removed AFTER DELETE ON accounts BEGIN
 UPDATE account_link_requests SET state='invalidated',actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE state='pending' AND OLD.id IN(admin_id,member_id,approved_by);
END;
CREATE TRIGGER account_link_authority_change AFTER UPDATE OF level ON administrator_authority WHEN NEW.level<>OLD.level BEGIN
 UPDATE account_link_requests SET state='invalidated',actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE state='pending' AND OLD.account_id IN(admin_id,approved_by);
END;
CREATE TRIGGER account_link_authority_removed AFTER DELETE ON administrator_authority BEGIN
 UPDATE account_link_requests SET state='invalidated',actor_id=NULL,revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE state='pending' AND OLD.account_id IN(admin_id,approved_by);
END;
