-- 0076: record proven event publication for immutable public image recovery.
-- The existing Worker finishEvent / reconcile path is the trusted proof of
-- publication; DB does not perform external Git ancestry verification.
CREATE TABLE event_image_publications (
 object_id TEXT PRIMARY KEY NOT NULL REFERENCES event_image_bindings(object_id),
 event_id TEXT NOT NULL,
 commit_sha TEXT NOT NULL CHECK(length(commit_sha)=40 AND commit_sha NOT GLOB '*[^a-f0-9]*'),
 path TEXT NOT NULL,
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 24 AND 5242880),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
 published_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TRIGGER event_image_publication_guard BEFORE INSERT ON event_image_publications BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM participation_events e JOIN event_image_bindings b ON b.event_id=e.id AND b.account_id=e.account_id JOIN media_requests m ON m.id=b.object_id WHERE e.id=NEW.event_id AND e.state='published' AND e.was_public=1 AND e.commit_sha=NEW.commit_sha AND b.storage='temporary' AND b.object_id=NEW.object_id AND json_extract(e.payload,'$.imageRef')=b.object_id AND json_extract(e.payload,'$.imageStorage')='temporary' AND m.mime=NEW.mime AND m.sha256=NEW.sha256 AND m.size_bytes=NEW.size_bytes AND NEW.path='assets/images/events/'||e.id||'.'||CASE m.mime WHEN 'image/png' THEN 'png' WHEN 'image/jpeg' THEN 'jpg' ELSE 'webp' END) THEN RAISE(ABORT,'EVENT_IMAGE_PUBLICATION_INVALID') END;
END;
CREATE TRIGGER event_image_publication_after_finish AFTER UPDATE OF state ON participation_events
WHEN OLD.state='publishing' AND NEW.state='published' AND NEW.was_public=1 AND json_extract(NEW.payload,'$.imageStorage')='temporary'
BEGIN
 INSERT INTO event_image_publications(object_id,event_id,commit_sha,path,mime,size_bytes,sha256)
 SELECT b.object_id,NEW.id,NEW.commit_sha,'assets/images/events/'||NEW.id||'.'||CASE m.mime WHEN 'image/png' THEN 'png' WHEN 'image/jpeg' THEN 'jpg' ELSE 'webp' END,m.mime,m.size_bytes,m.sha256
 FROM event_image_bindings b JOIN media_requests m ON m.id=b.object_id
 WHERE b.object_id=json_extract(NEW.payload,'$.imageRef') AND b.event_id=NEW.id AND b.account_id=NEW.account_id AND b.storage='temporary' AND NOT EXISTS(SELECT 1 FROM event_image_publications p WHERE p.object_id=b.object_id);
END;
CREATE TRIGGER event_image_publication_no_update BEFORE UPDATE ON event_image_publications BEGIN SELECT RAISE(ABORT,'EVENT_IMAGE_PUBLICATION_IMMUTABLE'); END;
CREATE TRIGGER event_image_publication_no_delete BEFORE DELETE ON event_image_publications BEGIN SELECT RAISE(ABORT,'EVENT_IMAGE_PUBLICATION_HISTORY_REQUIRED'); END;
