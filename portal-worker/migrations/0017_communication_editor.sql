ALTER TABLE notice_metadata ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0);
ALTER TABLE notice_metadata ADD COLUMN editor_id TEXT REFERENCES accounts(id);
ALTER TABLE targeted_notices ADD COLUMN editor_id TEXT REFERENCES accounts(id);
DROP TRIGGER IF EXISTS audit_targeted_notice_update;
CREATE TRIGGER audit_targeted_notice_update AFTER UPDATE ON targeted_notices BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.editor_id,'notice.targeted.update',NEW.id);
END;
CREATE TRIGGER audit_notice_metadata_insert AFTER INSERT ON notice_metadata BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.editor_id,'notice.settings.create',NEW.notice_id);
END;
CREATE TRIGGER audit_notice_metadata_update AFTER UPDATE ON notice_metadata BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.editor_id,'notice.settings.update',NEW.notice_id);
END;
