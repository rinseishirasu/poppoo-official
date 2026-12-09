-- 0075: participation-event image target bindings; no bytes or arbitrary URLs.
-- Legacy payloads remain readable and writable until the gated route cutover.
CREATE TABLE event_image_bindings (
 object_id TEXT PRIMARY KEY NOT NULL,
 storage TEXT NOT NULL CHECK(storage IN ('temporary','private')),
 event_id TEXT NOT NULL CHECK(length(event_id) BETWEEN 1 AND 100 AND event_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 account_id TEXT NOT NULL,
 uploader_id TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX event_image_bindings_target ON event_image_bindings(event_id,account_id);
CREATE TRIGGER event_image_binding_insert_guard BEFORE INSERT ON event_image_bindings BEGIN
 SELECT CASE WHEN NEW.created_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.uploader_id AND status='active' AND (role='admin' OR (role='member' AND id=NEW.account_id)))
 OR EXISTS(SELECT 1 FROM participation_events WHERE id=NEW.event_id AND (account_id<>NEW.account_id OR state IN ('publishing','cancelled')))
 OR NOT (
  (NEW.storage='temporary' AND EXISTS(SELECT 1 FROM media_requests WHERE id=NEW.object_id AND owner_id=NEW.uploader_id AND kind='event' AND state='reserved' AND expires_at>unixepoch()))
  OR (NEW.storage='private' AND EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.object_id AND owner_id=NEW.uploader_id AND kind='event' AND target_id=NEW.event_id AND state='reserved'))
 ) THEN RAISE(ABORT,'EVENT_IMAGE_BINDING_INVALID') END;
END;
CREATE TRIGGER event_image_binding_no_update BEFORE UPDATE ON event_image_bindings BEGIN SELECT RAISE(ABORT,'EVENT_IMAGE_BINDING_IMMUTABLE'); END;
CREATE TRIGGER event_image_binding_no_delete BEFORE DELETE ON event_image_bindings BEGIN SELECT RAISE(ABORT,'EVENT_IMAGE_BINDING_HISTORY_REQUIRED'); END;
CREATE VIEW event_image_ready AS
 SELECT b.object_id,b.storage,b.event_id,b.account_id,b.uploader_id,m.mime
 FROM event_image_bindings b JOIN media_requests m ON m.id=b.object_id
 WHERE b.storage='temporary' AND m.kind='event' AND m.owner_id=b.uploader_id AND m.state='submitted' AND m.expires_at>unixepoch()
 UNION ALL
 SELECT b.object_id,b.storage,b.event_id,b.account_id,b.uploader_id,p.mime
 FROM event_image_bindings b JOIN private_media_objects p ON p.id=b.object_id
 WHERE b.storage='private' AND p.kind='event' AND p.target_id=b.event_id AND p.owner_id=b.uploader_id AND p.state='ready';
CREATE TRIGGER event_image_payload_insert BEFORE INSERT ON participation_events
WHEN json_type(NEW.payload,'$.imageRef') IS NOT NULL OR json_type(NEW.payload,'$.imageStorage') IS NOT NULL
BEGIN
 SELECT CASE WHEN json_type(NEW.payload,'$.imageRef') IS NOT 'text'
 OR json_type(NEW.payload,'$.imageStorage') IS NOT 'text'
 OR json_type(NEW.payload,'$.imageData') IS NOT NULL
 OR (NEW.state='private' AND json_extract(NEW.payload,'$.imageStorage')<>'private')
 OR NOT EXISTS(SELECT 1 FROM event_image_ready r WHERE r.object_id=json_extract(NEW.payload,'$.imageRef') AND r.storage=json_extract(NEW.payload,'$.imageStorage') AND r.event_id=NEW.id AND r.account_id=NEW.account_id AND r.uploader_id=NEW.actor_id AND r.mime=json_extract(NEW.payload,'$.imageMime'))
 THEN RAISE(ABORT,'EVENT_IMAGE_REFERENCE_INVALID') END;
END;
CREATE TRIGGER event_image_payload_update BEFORE UPDATE OF payload,state,account_id,id ON participation_events
WHEN json_type(NEW.payload,'$.imageRef') IS NOT NULL OR json_type(NEW.payload,'$.imageStorage') IS NOT NULL OR json_type(OLD.payload,'$.imageRef') IS NOT NULL
BEGIN
 SELECT CASE WHEN OLD.state='publishing' AND (json_extract(NEW.payload,'$.imageRef') IS NOT json_extract(OLD.payload,'$.imageRef') OR json_extract(NEW.payload,'$.imageStorage') IS NOT json_extract(OLD.payload,'$.imageStorage')) THEN RAISE(ABORT,'EVENT_IMAGE_PUBLICATION_LOCKED') END;
 SELECT CASE WHEN json_type(NEW.payload,'$.imageRef') IS NOT NULL OR json_type(NEW.payload,'$.imageStorage') IS NOT NULL THEN
 CASE WHEN json_type(NEW.payload,'$.imageRef') IS NOT 'text' OR json_type(NEW.payload,'$.imageStorage') IS NOT 'text'
 OR json_type(NEW.payload,'$.imageData') IS NOT NULL
 OR (NEW.state='private' AND json_extract(NEW.payload,'$.imageStorage')<>'private')
 OR NOT EXISTS(SELECT 1 FROM event_image_bindings b WHERE b.object_id=json_extract(NEW.payload,'$.imageRef') AND b.storage=json_extract(NEW.payload,'$.imageStorage') AND b.event_id=NEW.id AND b.account_id=NEW.account_id)
 OR (json_extract(NEW.payload,'$.imageRef') IS json_extract(OLD.payload,'$.imageRef') AND (json_extract(NEW.payload,'$.imageStorage') IS NOT json_extract(OLD.payload,'$.imageStorage') OR json_extract(NEW.payload,'$.imageMime') IS NOT json_extract(OLD.payload,'$.imageMime')))
 OR (json_extract(NEW.payload,'$.imageRef') IS NOT json_extract(OLD.payload,'$.imageRef') AND NOT EXISTS(SELECT 1 FROM event_image_ready r WHERE r.object_id=json_extract(NEW.payload,'$.imageRef') AND r.storage=json_extract(NEW.payload,'$.imageStorage') AND r.event_id=NEW.id AND r.account_id=NEW.account_id AND r.uploader_id=NEW.actor_id AND r.mime=json_extract(NEW.payload,'$.imageMime')))
 THEN RAISE(ABORT,'EVENT_IMAGE_REFERENCE_INVALID') END
 ELSE CASE WHEN json_type(NEW.payload,'$.imageData') IS NOT NULL THEN RAISE(ABORT,'EVENT_IMAGE_LEGACY_DOWNGRADE') END END;
END;
-- Event and private reference change together in the same SQLite statement.
CREATE TRIGGER event_private_ref_insert AFTER INSERT ON participation_events
WHEN json_extract(NEW.payload,'$.imageStorage')='private'
BEGIN INSERT INTO private_media_refs(object_id,ref_kind,ref_id) VALUES(json_extract(NEW.payload,'$.imageRef'),'event',NEW.id); END;
CREATE TRIGGER event_private_ref_update AFTER UPDATE OF payload ON participation_events
WHEN json_extract(NEW.payload,'$.imageRef') IS NOT json_extract(OLD.payload,'$.imageRef')
BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='event' AND ref_id=OLD.id AND object_id=json_extract(OLD.payload,'$.imageRef');
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id)
 SELECT json_extract(NEW.payload,'$.imageRef'),'event',NEW.id WHERE json_extract(NEW.payload,'$.imageStorage')='private';
END;
CREATE TRIGGER event_private_ref_delete AFTER DELETE ON participation_events
BEGIN DELETE FROM private_media_refs WHERE ref_kind='event' AND ref_id=OLD.id AND object_id=json_extract(OLD.payload,'$.imageRef'); END;
CREATE TRIGGER event_private_ref_detach_guard BEFORE DELETE ON private_media_refs
WHEN OLD.ref_kind='event' AND EXISTS(SELECT 1 FROM participation_events WHERE id=OLD.ref_id AND json_extract(payload,'$.imageStorage')='private' AND json_extract(payload,'$.imageRef')=OLD.object_id)
BEGIN SELECT RAISE(ABORT,'EVENT_IMAGE_STILL_REFERENCED'); END;
