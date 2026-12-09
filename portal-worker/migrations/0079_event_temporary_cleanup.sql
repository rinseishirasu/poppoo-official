-- MM-E3d2: a trusted admin route records eligibility before early cleanup.
-- Publication proof is verified externally by the Worker before receipt insertion.
CREATE TABLE event_temporary_cleanup_receipts (
 object_id TEXT PRIMARY KEY REFERENCES media_requests(id),
 request_revision INTEGER NOT NULL,
 reason TEXT NOT NULL CHECK(reason IN ('published','unreferenced')),
 actor_id TEXT NOT NULL,
 verified_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER event_temp_cleanup_receipt_guard BEFORE INSERT ON event_temporary_cleanup_receipts BEGIN
 SELECT CASE WHEN NEW.verified_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM media_requests r JOIN event_image_bindings b ON b.object_id=r.id WHERE r.id=NEW.object_id AND r.kind='event' AND r.state='submitted' AND r.revision=NEW.request_revision AND r.expires_at>unixepoch() AND b.storage='temporary' AND b.uploader_id=r.owner_id)
 OR EXISTS(SELECT 1 FROM participation_events e WHERE json_extract(e.payload,'$.imageRef')=NEW.object_id AND e.state='publishing')
 OR (NEW.reason='unreferenced' AND (EXISTS(SELECT 1 FROM participation_events WHERE json_extract(payload,'$.imageRef')=NEW.object_id) OR NOT EXISTS(SELECT 1 FROM media_requests WHERE id=NEW.object_id AND updated_at<=unixepoch()-86400)))
 OR (NEW.reason='published' AND NOT EXISTS(SELECT 1 FROM media_requests r JOIN event_image_publications p ON p.object_id=r.id JOIN event_image_bindings b ON b.object_id=r.id JOIN accounts a ON a.id=r.owner_id WHERE r.id=NEW.object_id AND a.status='active' AND p.event_id=b.event_id AND p.mime=r.mime AND p.size_bytes=r.size_bytes AND p.sha256=r.sha256))
 THEN RAISE(ABORT,'EVENT_TEMP_CLEANUP_NOT_ELIGIBLE') END;
END;
CREATE TRIGGER event_temp_cleanup_receipt_apply AFTER INSERT ON event_temporary_cleanup_receipts BEGIN
 UPDATE media_requests SET state=CASE NEW.reason WHEN 'published' THEN 'processing' ELSE 'rejected' END, actor_id=NEW.actor_id,revision=revision+1,updated_at=unixepoch(),terminal_at=CASE NEW.reason WHEN 'unreferenced' THEN unixepoch() ELSE NULL END WHERE id=NEW.object_id AND state='submitted' AND revision=NEW.request_revision;
 UPDATE media_requests SET state='published',actor_id=NEW.actor_id,revision=revision+1,updated_at=unixepoch(),terminal_at=unixepoch() WHERE NEW.reason='published' AND id=NEW.object_id AND state='processing' AND revision=NEW.request_revision+1;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM media_requests WHERE id=NEW.object_id AND state=CASE NEW.reason WHEN 'published' THEN 'published' ELSE 'rejected' END AND terminal_at=NEW.verified_at) THEN RAISE(ABORT,'EVENT_TEMP_CLEANUP_CONFLICT') END;
END;
CREATE TRIGGER event_temp_cleanup_receipt_immutable BEFORE UPDATE ON event_temporary_cleanup_receipts BEGIN SELECT RAISE(ABORT,'EVENT_TEMP_CLEANUP_HISTORY_REQUIRED'); END;
CREATE TRIGGER event_temp_cleanup_receipt_no_delete BEFORE DELETE ON event_temporary_cleanup_receipts BEGIN SELECT RAISE(ABORT,'EVENT_TEMP_CLEANUP_HISTORY_REQUIRED'); END;
-- Prevent a generic early retirement of an attached event request without proof.
CREATE TRIGGER event_temp_cleanup_transition_guard BEFORE UPDATE OF state ON media_requests
WHEN OLD.kind='event' AND OLD.state='submitted' AND NEW.state IN ('processing','rejected','withdrawn')
BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM event_temporary_cleanup_receipts WHERE object_id=OLD.id AND request_revision=OLD.revision AND actor_id=NEW.actor_id AND ((NEW.state='processing' AND reason='published') OR (NEW.state='rejected' AND reason='unreferenced')))
 THEN RAISE(ABORT,'EVENT_TEMP_CLEANUP_RECEIPT_REQUIRED') END;
END;
