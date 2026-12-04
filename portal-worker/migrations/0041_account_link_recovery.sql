-- A completed unlink removes the working pair. Keep its history on the permanent
-- approval record so the same accounts can later undergo a new two-party proof.
CREATE TABLE account_link_lifecycle_copy AS SELECT * FROM account_link_lifecycle;
DROP TABLE account_link_lifecycle;
CREATE TABLE account_link_lifecycle (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 link_id TEXT NOT NULL REFERENCES account_link_requests(id),
 old_state TEXT, new_state TEXT NOT NULL,
 revision INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO account_link_lifecycle(id,link_id,old_state,new_state,revision,created_at)
 SELECT id,link_id,old_state,new_state,revision,created_at FROM account_link_lifecycle_copy;
DROP TABLE account_link_lifecycle_copy;
CREATE TRIGGER account_link_lifecycle_no_update BEFORE UPDATE ON account_link_lifecycle BEGIN SELECT RAISE(ABORT,'link lifecycle immutable'); END;
CREATE TRIGGER account_link_lifecycle_no_delete BEFORE DELETE ON account_link_lifecycle BEGIN SELECT RAISE(ABORT,'link lifecycle immutable'); END;

CREATE TABLE account_link_recovery_issues (
 id TEXT PRIMARY KEY,
 link_id TEXT NOT NULL REFERENCES account_link_requests(id),
 actor_id TEXT NOT NULL,
 token_hash TEXT UNIQUE CHECK(token_hash IS NULL OR (length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*')),
 expires_at INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX account_link_recovery_by_link ON account_link_recovery_issues(link_id);
CREATE TABLE account_link_releases (
 link_id TEXT PRIMARY KEY REFERENCES account_link_requests(id),
 issue_id TEXT UNIQUE NOT NULL REFERENCES account_link_recovery_issues(id),
 operation_id TEXT UNIQUE NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER account_link_recovery_issue_guard BEFORE INSERT ON account_link_recovery_issues BEGIN
 SELECT CASE WHEN NEW.token_hash IS NULL OR NEW.expires_at<=unixepoch() OR NEW.expires_at>unixepoch()+3600
 OR NOT EXISTS(SELECT 1 FROM account_links l JOIN accounts m ON m.id=l.member_id
 WHERE l.id=NEW.link_id AND NEW.actor_id NOT IN(l.admin_id,l.member_id) AND m.role='member'
 AND m.status IN('active','suspended') AND m.password_hash='linked-secondary-disabled-v1')
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 THEN RAISE(ABORT,'recovery unavailable') END;
END;
CREATE TRIGGER account_link_recovery_issue AFTER INSERT ON account_link_recovery_issues BEGIN
 UPDATE account_link_recovery_issues SET token_hash=NULL WHERE link_id=NEW.link_id AND id<>NEW.id AND token_hash IS NOT NULL;
 UPDATE account_links SET state='blocked',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=NEW.link_id AND state='active';
 DELETE FROM sessions WHERE account_id IN(SELECT admin_id FROM account_links WHERE id=NEW.link_id UNION SELECT member_id FROM account_links WHERE id=NEW.link_id);
END;
CREATE TRIGGER account_link_recovery_issue_update BEFORE UPDATE ON account_link_recovery_issues
 WHEN NOT (NEW.token_hash IS NULL AND OLD.token_hash IS NOT NULL AND NEW.id=OLD.id AND NEW.link_id=OLD.link_id
 AND NEW.actor_id=OLD.actor_id AND NEW.expires_at=OLD.expires_at AND NEW.created_at=OLD.created_at)
 BEGIN SELECT RAISE(ABORT,'recovery history immutable'); END;
CREATE TRIGGER account_link_recovery_issue_no_delete BEFORE DELETE ON account_link_recovery_issues BEGIN SELECT RAISE(ABORT,'recovery history retained'); END;
CREATE TRIGGER account_link_recovery_account_change AFTER UPDATE OF password_hash,email,status,role ON accounts
 WHEN NEW.password_hash IS NOT OLD.password_hash OR NEW.email IS NOT OLD.email OR NEW.status IS NOT OLD.status OR NEW.role IS NOT OLD.role BEGIN
 UPDATE account_link_recovery_issues SET token_hash=NULL WHERE token_hash IS NOT NULL AND
 (actor_id=OLD.id OR link_id IN(SELECT id FROM account_links WHERE OLD.id IN(admin_id,member_id)));
END;
CREATE TRIGGER account_link_recovery_authority_change AFTER UPDATE OF level ON administrator_authority WHEN NEW.level<>OLD.level BEGIN
 UPDATE account_link_recovery_issues SET token_hash=NULL WHERE token_hash IS NOT NULL AND
 (actor_id=OLD.account_id OR link_id IN(SELECT id FROM account_links WHERE admin_id=OLD.account_id));
END;
CREATE TRIGGER account_link_recovery_authority_removed AFTER DELETE ON administrator_authority BEGIN
 UPDATE account_link_recovery_issues SET token_hash=NULL WHERE token_hash IS NOT NULL AND
 (actor_id=OLD.account_id OR link_id IN(SELECT id FROM account_links WHERE admin_id=OLD.account_id));
END;
CREATE VIEW account_link_redeemable_codes AS
 SELECT i.id,i.token_hash,i.link_id,l.member_id FROM account_link_recovery_issues i
 JOIN account_links l ON l.id=i.link_id JOIN accounts m ON m.id=l.member_id
 JOIN management_system_actors actor ON actor.id=i.actor_id
 WHERE l.state='blocked' AND i.token_hash IS NOT NULL AND i.expires_at>unixepoch()
 AND m.role='member' AND m.status IN('active','suspended') AND m.password_hash='linked-secondary-disabled-v1'
 AND NOT EXISTS(SELECT 1 FROM publication_jobs WHERE account_id=m.id AND state='processing')
 AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs WHERE account_id=m.id AND state='processing');
DROP TRIGGER account_links_no_delete;
CREATE TRIGGER account_links_no_delete BEFORE DELETE ON account_links
 WHEN NOT EXISTS(SELECT 1 FROM account_link_releases WHERE link_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'account link retained'); END;
CREATE TRIGGER account_link_release_guard BEFORE INSERT ON account_link_releases
 WHEN NOT EXISTS(SELECT 1 FROM account_link_redeemable_codes WHERE id=NEW.issue_id AND link_id=NEW.link_id)
 BEGIN SELECT RAISE(ABORT,'recovery unavailable'); END;
CREATE TRIGGER account_link_release AFTER INSERT ON account_link_releases BEGIN
 DELETE FROM sessions WHERE account_id IN(SELECT admin_id FROM account_links WHERE id=NEW.link_id UNION SELECT member_id FROM account_links WHERE id=NEW.link_id);
 DELETE FROM activation_tokens WHERE account_id IN(SELECT member_id FROM account_links WHERE id=NEW.link_id);
 DELETE FROM account_link_session_grants WHERE link_id=NEW.link_id;
 INSERT INTO account_link_lifecycle(link_id,old_state,new_state,revision) SELECT id,state,'released',revision+1 FROM account_links WHERE id=NEW.link_id;
 DELETE FROM account_links WHERE id=NEW.link_id;
 UPDATE account_link_recovery_issues SET token_hash=NULL WHERE id=NEW.issue_id;
END;
CREATE TRIGGER account_link_release_no_update BEFORE UPDATE ON account_link_releases BEGIN SELECT RAISE(ABORT,'unlink history immutable'); END;
CREATE TRIGGER account_link_release_no_delete BEFORE DELETE ON account_link_releases BEGIN SELECT RAISE(ABORT,'unlink history retained'); END;
