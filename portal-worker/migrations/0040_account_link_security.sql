-- A2 foundation only. Worker owner proof and switching endpoints must be implemented
-- and tested before any real link is inserted. Never store credentials or raw tokens.
CREATE TABLE account_links (
 id TEXT PRIMARY KEY REFERENCES account_link_requests(id),
 admin_id TEXT NOT NULL UNIQUE,
 member_id TEXT NOT NULL UNIQUE,
 request_revision INTEGER NOT NULL CHECK(request_revision>=1),
 state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','blocked')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(admin_id<>member_id)
);
CREATE TABLE account_link_lifecycle (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 link_id TEXT NOT NULL REFERENCES account_links(id),
 old_state TEXT, new_state TEXT NOT NULL,
 revision INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW account_links_active AS
 SELECT l.id,l.admin_id,l.member_id,l.revision
 FROM account_links l JOIN accounts a ON a.id=l.admin_id JOIN administrator_authority p ON p.account_id=a.id
 JOIN accounts m ON m.id=l.member_id
 WHERE l.state='active' AND a.role='admin' AND a.status='active' AND m.role='member' AND m.status='active'
 AND m.password_hash='linked-secondary-disabled-v1'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id IN(l.admin_id,l.member_id));
CREATE TABLE account_link_session_grants (
 token_hash TEXT PRIMARY KEY CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 link_id TEXT NOT NULL REFERENCES account_links(id),
 link_revision INTEGER NOT NULL,
 source_hash TEXT NOT NULL CHECK(length(source_hash)=64 AND source_hash NOT GLOB '*[^a-f0-9]*'),
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX account_link_grants_link ON account_link_session_grants(link_id);
CREATE TRIGGER account_links_insert_guard BEFORE INSERT ON account_links BEGIN
 SELECT CASE WHEN NEW.state<>'active' OR NEW.revision<>1
 OR NOT EXISTS(SELECT 1 FROM account_link_pending p WHERE p.id=NEW.id AND p.admin_id=NEW.admin_id AND p.member_id=NEW.member_id AND p.revision=NEW.request_revision)
 OR EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.admin_id)
 OR (EXISTS(SELECT 1 FROM management_active_staff WHERE account_id=NEW.admin_id) AND EXISTS(SELECT 1 FROM management_active_staff WHERE account_id=NEW.member_id))
 THEN RAISE(ABORT,'account link activation unavailable') END;
END;
CREATE TRIGGER account_links_update_guard BEFORE UPDATE ON account_links BEGIN
 SELECT CASE WHEN NEW.id<>OLD.id OR NEW.admin_id<>OLD.admin_id OR NEW.member_id<>OLD.member_id
 OR NEW.request_revision<>OLD.request_revision OR NEW.created_at<>OLD.created_at OR NEW.revision<>OLD.revision+1
 OR OLD.state<>'active' OR NEW.state<>'blocked'
 THEN RAISE(ABORT,'account link transition unavailable') END;
END;
CREATE TRIGGER account_links_no_delete BEFORE DELETE ON account_links BEGIN SELECT RAISE(ABORT,'account link retained'); END;
CREATE TRIGGER account_links_activate AFTER INSERT ON account_links BEGIN
 -- Old worker versions cannot authenticate this sentinel as a password hash.
 UPDATE accounts SET password_hash='linked-secondary-disabled-v1',updated_at=CURRENT_TIMESTAMP WHERE id=NEW.member_id;
 DELETE FROM sessions WHERE account_id IN(NEW.admin_id,NEW.member_id);
 DELETE FROM activation_tokens WHERE account_id=NEW.member_id;
 INSERT INTO account_link_lifecycle(link_id,new_state,revision) VALUES(NEW.id,NEW.state,NEW.revision);
END;
CREATE TRIGGER account_links_block AFTER UPDATE ON account_links BEGIN
 DELETE FROM sessions WHERE account_id IN(NEW.admin_id,NEW.member_id);
 DELETE FROM account_link_session_grants WHERE link_id=NEW.id;
 INSERT INTO account_link_lifecycle(link_id,old_state,new_state,revision) VALUES(NEW.id,OLD.state,NEW.state,NEW.revision);
END;
CREATE TRIGGER account_link_lifecycle_no_update BEFORE UPDATE ON account_link_lifecycle BEGIN SELECT RAISE(ABORT,'link lifecycle immutable'); END;
CREATE TRIGGER account_link_lifecycle_no_delete BEFORE DELETE ON account_link_lifecycle BEGIN SELECT RAISE(ABORT,'link lifecycle immutable'); END;
CREATE TRIGGER account_link_secondary_credential_guard BEFORE UPDATE OF password_hash,role ON accounts
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=OLD.id)
 AND (NEW.password_hash IS NOT 'linked-secondary-disabled-v1' OR NEW.role<>'member')
 BEGIN SELECT RAISE(ABORT,'linked secondary credential disabled'); END;
CREATE TRIGGER account_link_secondary_invite_guard BEFORE INSERT ON activation_tokens
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=NEW.account_id)
 BEGIN SELECT RAISE(ABORT,'linked secondary activation disabled'); END;
CREATE TRIGGER account_link_account_delete_guard BEFORE DELETE ON accounts
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE OLD.id IN(l.admin_id,l.member_id))
 BEGIN SELECT RAISE(ABORT,'linked account recovery required'); END;
CREATE TRIGGER account_link_archive_guard BEFORE INSERT ON account_deletions
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE NEW.account_id IN(l.admin_id,l.member_id))
 BEGIN SELECT RAISE(ABORT,'linked account recovery required'); END;
CREATE TRIGGER account_link_security_change AFTER UPDATE OF password_hash,email,status,role ON accounts
 WHEN (NEW.password_hash IS NOT OLD.password_hash OR NEW.email IS NOT OLD.email OR NEW.status IS NOT OLD.status OR NEW.role IS NOT OLD.role)
 AND EXISTS(SELECT 1 FROM account_links l WHERE OLD.id IN(l.admin_id,l.member_id))
 BEGIN
 UPDATE account_links SET state='blocked',revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE state='active' AND OLD.id IN(admin_id,member_id) AND (NEW.status IS NOT OLD.status OR NEW.role IS NOT OLD.role);
 DELETE FROM sessions WHERE account_id IN(SELECT admin_id FROM account_links WHERE OLD.id IN(admin_id,member_id) UNION SELECT member_id FROM account_links WHERE OLD.id IN(admin_id,member_id));
 DELETE FROM account_link_session_grants WHERE link_id IN(SELECT id FROM account_links WHERE OLD.id IN(admin_id,member_id));
END;
CREATE TRIGGER account_link_admin_authority_change AFTER UPDATE OF level ON administrator_authority WHEN NEW.level<>OLD.level BEGIN
 UPDATE account_links SET state='blocked',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE state='active' AND admin_id=OLD.account_id;
END;
CREATE TRIGGER account_link_admin_authority_removed AFTER DELETE ON administrator_authority BEGIN
 UPDATE account_links SET state='blocked',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE state='active' AND admin_id=OLD.account_id;
END;
CREATE TRIGGER account_link_grant_insert_guard BEFORE INSERT ON account_link_session_grants BEGIN
 SELECT CASE WHEN NEW.expires_at<=CAST(strftime('%s','now') AS INTEGER)
 OR NOT EXISTS(SELECT 1 FROM account_links_active l JOIN sessions s ON s.account_id=l.admin_id
 WHERE l.id=NEW.link_id AND l.revision=NEW.link_revision AND s.token_hash=NEW.source_hash
 AND s.created_at>datetime('now','-1 hour') AND s.expires_at>=NEW.expires_at
 AND s.expires_at>CAST(strftime('%s','now') AS INTEGER))
 OR EXISTS(SELECT 1 FROM sessions WHERE token_hash=NEW.token_hash)
 THEN RAISE(ABORT,'linked context grant unavailable') END;
END;
CREATE TRIGGER account_link_grant_no_update BEFORE UPDATE ON account_link_session_grants BEGIN SELECT RAISE(ABORT,'context grant immutable'); END;
CREATE TRIGGER account_link_session_insert_guard BEFORE INSERT ON sessions
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE l.member_id=NEW.account_id)
 BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM account_link_session_grants g JOIN account_links_active l ON l.id=g.link_id AND l.revision=g.link_revision
 JOIN sessions source ON source.token_hash=g.source_hash AND source.account_id=l.admin_id
 WHERE g.token_hash=NEW.token_hash AND l.member_id=NEW.account_id AND NEW.expires_at=g.expires_at
 AND NEW.expires_at>CAST(strftime('%s','now') AS INTEGER) AND source.expires_at>=NEW.expires_at AND source.created_at>datetime('now','-1 hour'))
 THEN RAISE(ABORT,'linked context session unavailable') END;
END;
CREATE TRIGGER account_link_session_removed AFTER DELETE ON sessions BEGIN
 DELETE FROM account_link_session_grants WHERE token_hash=OLD.token_hash;
END;
CREATE TRIGGER account_link_session_update_guard BEFORE UPDATE ON sessions
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE OLD.account_id IN(l.admin_id,l.member_id) OR NEW.account_id IN(l.admin_id,l.member_id))
 BEGIN SELECT RAISE(ABORT,'linked sessions must rotate'); END;
CREATE TRIGGER account_link_no_self_assignment_insert BEFORE INSERT ON management_assignments
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE l.admin_id=NEW.manager_id AND l.member_id=NEW.member_id)
 BEGIN SELECT RAISE(ABORT,'same person assignment unavailable'); END;
CREATE TRIGGER account_link_no_self_assignment_update BEFORE UPDATE ON management_assignments
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE l.admin_id=NEW.manager_id AND l.member_id=NEW.member_id)
 BEGIN SELECT RAISE(ABORT,'same person assignment unavailable'); END;

-- A person must have only one operational principal. Never silently combine qualifications.
CREATE TRIGGER account_link_staff_insert_guard BEFORE INSERT ON management_staff
 WHEN NEW.enabled=1 AND EXISTS(SELECT 1 FROM account_links l JOIN management_active_staff s ON s.account_id=CASE WHEN l.admin_id=NEW.account_id THEN l.member_id ELSE l.admin_id END WHERE NEW.account_id IN(l.admin_id,l.member_id))
 BEGIN SELECT RAISE(ABORT,'linked person already appointed'); END;
CREATE TRIGGER account_link_staff_update_guard BEFORE UPDATE ON management_staff
 WHEN NEW.enabled=1 AND EXISTS(SELECT 1 FROM account_links l JOIN management_active_staff s ON s.account_id=CASE WHEN l.admin_id=NEW.account_id THEN l.member_id ELSE l.admin_id END WHERE NEW.account_id IN(l.admin_id,l.member_id))
 BEGIN SELECT RAISE(ABORT,'linked person already appointed'); END;
CREATE TRIGGER account_link_duplicate_request_guard BEFORE INSERT ON account_link_requests
 WHEN EXISTS(SELECT 1 FROM account_links l WHERE l.admin_id=NEW.admin_id OR l.member_id=NEW.member_id)
 BEGIN SELECT RAISE(ABORT,'account already linked'); END;
