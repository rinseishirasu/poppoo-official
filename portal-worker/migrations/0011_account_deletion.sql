-- RC10 admin3. Retain audit and referenced history; never cascade-delete history.
CREATE TABLE IF NOT EXISTS account_deletions (
 account_id TEXT PRIMARY KEY,
 mode TEXT NOT NULL CHECK(mode IN ('purge','archive')),
 actor_id TEXT NOT NULL,
 deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE VIEW IF NOT EXISTS account_deletion_candidates AS
 SELECT a.id,a.email,a.role,a.member_id,
 CASE WHEN
 EXISTS(SELECT 1 FROM profile_requests x WHERE x.account_id=a.id OR x.reviewed_by=a.id)
 OR EXISTS(SELECT 1 FROM audit_log x WHERE x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM avatar_requests x WHERE x.account_id=a.id)
 OR EXISTS(SELECT 1 FROM member_activity x WHERE x.account_id=a.id)
 OR EXISTS(SELECT 1 FROM portal_notices x WHERE x.author_id=a.id)
 OR EXISTS(SELECT 1 FROM notice_reads x WHERE x.account_id=a.id)
 OR EXISTS(SELECT 1 FROM member_applications x WHERE x.account_id=a.id OR x.reviewed_by=a.id)
 OR EXISTS(SELECT 1 FROM publication_jobs x WHERE x.account_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM collab_publication_jobs x WHERE x.account_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM direct_messages x WHERE x.member_account_id=a.id OR x.sender_id=a.id)
 OR EXISTS(SELECT 1 FROM operations_tasks x WHERE x.member_account_id=a.id OR x.assignee_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM review_notifications x WHERE x.member_id=a.member_id)
 OR EXISTS(SELECT 1 FROM message_notifications x WHERE x.member_id=a.member_id)
 THEN 'archive' ELSE 'purge' END AS mode
 FROM accounts a WHERE a.status='suspended'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)
 AND NOT EXISTS(SELECT 1 FROM publication_jobs j WHERE (j.account_id=a.id OR j.actor_id=a.id) AND j.state='processing')
 AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs j WHERE (j.account_id=a.id OR j.actor_id=a.id) AND j.state='processing');
CREATE TRIGGER IF NOT EXISTS account_delete_execute BEFORE INSERT ON account_deletions
 BEGIN
 SELECT CASE WHEN NEW.account_id=NEW.actor_id
 OR NOT EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.account_id=NEW.actor_id AND p.level='system' AND a.role='admin' AND a.status='active')
 OR NOT EXISTS(SELECT 1 FROM account_deletion_candidates c WHERE c.id=NEW.account_id AND c.mode=NEW.mode)
 THEN RAISE(ABORT,'account deletion unavailable') END;
 DELETE FROM sessions WHERE account_id=NEW.account_id;
 DELETE FROM activation_tokens WHERE account_id=NEW.account_id;
 UPDATE accounts SET email='deleted:'||id,password_hash=NULL,updated_at=CURRENT_TIMESTAMP
 WHERE id=NEW.account_id AND NEW.mode='archive';
 DELETE FROM administrator_authority WHERE account_id=NEW.account_id AND NEW.mode='purge';
 DELETE FROM accounts WHERE id=NEW.account_id AND NEW.mode='purge';
 END;
CREATE TRIGGER IF NOT EXISTS account_delete_audit AFTER INSERT ON account_deletions
 BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'account.delete.'||NEW.mode,NEW.account_id);
 END;
CREATE TRIGGER IF NOT EXISTS account_archive_no_update BEFORE UPDATE ON accounts
 WHEN EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'deleted account is immutable'); END;
CREATE TRIGGER IF NOT EXISTS account_archive_no_delete BEFORE DELETE ON accounts
 WHEN EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'deleted account history is retained'); END;
CREATE TRIGGER IF NOT EXISTS account_deleted_no_reinsert BEFORE INSERT ON accounts
 WHEN EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'deleted account id cannot be reused'); END;
CREATE TRIGGER IF NOT EXISTS account_deletion_no_update BEFORE UPDATE ON account_deletions
 BEGIN SELECT RAISE(ABORT,'deletion history is immutable'); END;
CREATE TRIGGER IF NOT EXISTS account_deletion_no_delete BEFORE DELETE ON account_deletions
 BEGIN SELECT RAISE(ABORT,'deletion history is immutable'); END;
