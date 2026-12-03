CREATE TRIGGER guard_scheduled_notice_legacy_publish BEFORE UPDATE OF published ON portal_notices
WHEN NEW.published=1 AND EXISTS(SELECT 1 FROM notice_metadata WHERE notice_id=NEW.id AND window_published IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'Scheduled notice requires communication editor'); END;
CREATE TABLE notice_deletion_requests (
 id TEXT PRIMARY KEY,
 notice_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('global','targeted')),
 actor_id TEXT NOT NULL REFERENCES accounts(id),
 revision INTEGER NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER execute_notice_deletion AFTER INSERT ON notice_deletion_requests BEGIN
 DELETE FROM portal_notices WHERE NEW.kind='global' AND id=NEW.notice_id AND COALESCE((SELECT revision FROM notice_metadata WHERE notice_id=NEW.notice_id),0)=NEW.revision AND published=0 AND COALESCE((SELECT window_published FROM notice_metadata WHERE notice_id=NEW.notice_id),0)=0;
 DELETE FROM targeted_notices WHERE NEW.kind='targeted' AND id=NEW.notice_id AND revision=NEW.revision AND published=0;
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'notice.delete',NEW.notice_id);
END;
CREATE TRIGGER guard_notice_deletion BEFORE INSERT ON notice_deletion_requests BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') THEN RAISE(ABORT,'Unauthorized') END;
 SELECT CASE WHEN NEW.kind='global' AND NOT EXISTS(SELECT 1 FROM portal_notices n LEFT JOIN notice_metadata m ON m.notice_id=n.id WHERE n.id=NEW.notice_id AND COALESCE(m.revision,0)=NEW.revision AND n.published=0 AND COALESCE(m.window_published,0)=0) THEN RAISE(ABORT,'Notice unavailable') END;
 SELECT CASE WHEN NEW.kind='targeted' AND NOT EXISTS(SELECT 1 FROM targeted_notices WHERE id=NEW.notice_id AND revision=NEW.revision AND published=0) THEN RAISE(ABORT,'Notice unavailable') END;
END;
