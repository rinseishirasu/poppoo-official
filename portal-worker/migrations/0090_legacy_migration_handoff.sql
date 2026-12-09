-- MM-E6d2: atomic, verified administrator handoff. Original uploader is immutable.
CREATE VIEW legacy_private_migration_pending AS
 SELECT id,actor_id,master_id AS target_id,'badge' AS kind,source_revision,0 AS master_revision,mime,size_bytes,sha256 FROM legacy_badge_migration WHERE state='staged'
 UNION ALL SELECT id,actor_id,target_id,kind,source_revision,master_revision,mime,size_bytes,sha256 FROM legacy_event_media_migration WHERE state='staged';
CREATE TABLE legacy_private_migration_handoffs (
 object_id TEXT PRIMARY KEY REFERENCES private_media_objects(id),
 original_actor TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 object_revision INTEGER NOT NULL,
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 300),
 verified_at INTEGER NOT NULL DEFAULT(unixepoch()),
 CHECK(original_actor<>actor_id)
);
CREATE TRIGGER legacy_private_handoff_guard BEFORE INSERT ON legacy_private_migration_handoffs BEGIN
 SELECT CASE WHEN NEW.verified_at<>unixepoch() OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM legacy_private_migration_pending j JOIN private_media_objects o ON o.id=j.id WHERE j.id=NEW.object_id AND j.actor_id=NEW.original_actor AND o.owner_id=j.actor_id AND o.revision=NEW.object_revision AND o.state IN ('reserved','ready') AND o.kind=j.kind AND o.target_id=j.target_id AND o.mime=j.mime AND o.sha256=j.sha256 AND o.size_bytes=j.size_bytes AND o.updated_at<=unixepoch()-120)
 OR EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=NEW.object_id)
 THEN RAISE(ABORT,'LEGACY_HANDOFF_CONFLICT') END;
END;
CREATE TRIGGER legacy_private_handoff_no_update BEFORE UPDATE ON legacy_private_migration_handoffs BEGIN SELECT RAISE(ABORT,'LEGACY_HANDOFF_HISTORY'); END;
CREATE TRIGGER legacy_private_handoff_no_delete BEFORE DELETE ON legacy_private_migration_handoffs BEGIN SELECT RAISE(ABORT,'LEGACY_HANDOFF_HISTORY'); END;
DROP TRIGGER private_media_update_guard;
CREATE TRIGGER private_media_update_guard BEFORE UPDATE ON private_media_objects BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.owner_id IS NOT OLD.owner_id OR NEW.kind IS NOT OLD.kind OR NEW.target_id IS NOT OLD.target_id OR NEW.mime IS NOT OLD.mime OR NEW.size_bytes IS NOT OLD.size_bytes OR NEW.sha256 IS NOT OLD.sha256 OR NEW.created_at IS NOT OLD.created_at OR NEW.revision<>OLD.revision+1 OR NEW.updated_at<>unixepoch() OR NEW.updated_at<OLD.updated_at THEN RAISE(ABORT,'PRIVATE_MEDIA_IMMUTABLE_OR_STALE') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND (role='admin' OR (role='member' AND id=OLD.owner_id AND OLD.kind IN ('event','content')))) THEN RAISE(ABORT,'PRIVATE_MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN NOT (
  (OLD.state='reserved' AND NEW.state='ready' AND (NEW.actor_id=OLD.owner_id OR EXISTS(SELECT 1 FROM legacy_private_migration_handoffs h WHERE h.object_id=OLD.id AND h.object_revision=OLD.revision AND h.actor_id=NEW.actor_id AND h.original_actor=OLD.owner_id)) AND NEW.retired_at IS NULL AND NEW.released_at IS NULL)
  OR (OLD.state='reserved' AND NEW.state='retired' AND NEW.retired_at=NEW.updated_at AND NEW.released_at IS NULL AND EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=OLD.id AND object_revision=OLD.revision AND actor_id=NEW.actor_id) AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
  OR (OLD.state='ready' AND NEW.state='retired' AND NEW.retired_at=NEW.updated_at AND NEW.released_at IS NULL AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
  OR (OLD.state='retired' AND NEW.state='released' AND NEW.retired_at IS OLD.retired_at AND NEW.released_at=NEW.updated_at AND NEW.updated_at>=OLD.retired_at+120 AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
 ) THEN RAISE(ABORT,'PRIVATE_MEDIA_TRANSITION') END;
END;
DROP TRIGGER legacy_badge_migration_update;
CREATE TRIGGER legacy_badge_migration_update BEFORE UPDATE ON legacy_badge_migration BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.master_id IS NOT OLD.master_id OR NEW.source_revision<>OLD.source_revision OR NEW.actor_id<>OLD.actor_id OR NEW.mime<>OLD.mime OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.created_at<>OLD.created_at OR OLD.state<>'staged' OR NEW.state<>'done' OR NEW.completed_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=COALESCE((SELECT actor_id FROM legacy_private_migration_handoffs WHERE object_id=NEW.id),NEW.actor_id) AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM achievement_badge_images WHERE master_id=NEW.master_id AND revision=NEW.source_revision AND mime=NEW.mime AND length(image_data)=NEW.size_bytes AND substr(image_data,1,3)<>X'6b763a')
 OR NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.id AND state='ready')
 THEN RAISE(ABORT,'LEGACY_BADGE_MIGRATION_CONFLICT') END;
END;
DROP TRIGGER legacy_badge_migration_apply;
CREATE TRIGGER legacy_badge_migration_apply AFTER UPDATE OF state ON legacy_badge_migration WHEN NEW.state='done' BEGIN
 UPDATE achievement_badge_images SET image_data=CAST('kv:'||NEW.id AS BLOB),revision=revision+1,actor_id=COALESCE((SELECT actor_id FROM legacy_private_migration_handoffs WHERE object_id=NEW.id),NEW.actor_id),updated_at=CURRENT_TIMESTAMP WHERE master_id=NEW.master_id AND revision=NEW.source_revision;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM achievement_badge_images WHERE master_id=NEW.master_id AND revision=NEW.source_revision+1 AND image_data=CAST('kv:'||NEW.id AS BLOB)) THEN RAISE(ABORT,'LEGACY_BADGE_MIGRATION_CONFLICT') END;
END;
DROP TRIGGER legacy_event_migration_update;
CREATE TRIGGER legacy_event_migration_update BEFORE UPDATE ON legacy_event_media_migration BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.kind<>OLD.kind OR NEW.target_id<>OLD.target_id OR NEW.source_revision<>OLD.source_revision OR NEW.master_revision<>OLD.master_revision OR NEW.actor_id<>OLD.actor_id OR NEW.mime<>OLD.mime OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.created_at<>OLD.created_at OR OLD.state<>'staged' OR NEW.state<>'done' OR NEW.completed_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=COALESCE((SELECT actor_id FROM legacy_private_migration_handoffs WHERE object_id=NEW.id),NEW.actor_id) AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM legacy_event_media_sources s WHERE s.kind=NEW.kind AND s.target_id=NEW.target_id AND s.source_revision=NEW.source_revision AND s.master_revision=NEW.master_revision AND s.mime=NEW.mime)
 OR NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.id AND state='ready')
 THEN RAISE(ABORT,'LEGACY_EVENT_MIGRATION_CONFLICT') END;
END;
DROP TRIGGER legacy_event_migration_apply;
CREATE TRIGGER legacy_event_migration_apply AFTER UPDATE OF state ON legacy_event_media_migration WHEN NEW.state='done' BEGIN
 UPDATE participation_events SET payload=json_set(json_remove(payload,'$.imageData'),'$.imageRef',NEW.id,'$.imageStorage','private'),revision=revision+1,actor_id=COALESCE((SELECT actor_id FROM legacy_private_migration_handoffs WHERE object_id=NEW.id),NEW.actor_id),updated_at=CURRENT_TIMESTAMP
 WHERE NEW.kind='event' AND id=NEW.target_id AND revision=NEW.source_revision;
 UPDATE event_master_images SET data='kv:'||NEW.id,revision=revision+1,actor_id=COALESCE((SELECT actor_id FROM legacy_private_migration_handoffs WHERE object_id=NEW.id),NEW.actor_id),master_revision=NEW.master_revision,updated_at=CURRENT_TIMESTAMP
 WHERE NEW.kind='event-master' AND master_id=NEW.target_id AND revision=NEW.source_revision;
 SELECT CASE WHEN (NEW.kind='event' AND NOT EXISTS(SELECT 1 FROM participation_events WHERE id=NEW.target_id AND revision=NEW.source_revision+1 AND json_extract(payload,'$.imageRef')=NEW.id AND json_extract(payload,'$.imageStorage')='private'))
 OR (NEW.kind='event-master' AND NOT EXISTS(SELECT 1 FROM event_master_images WHERE master_id=NEW.target_id AND revision=NEW.source_revision+1 AND data='kv:'||NEW.id))
 THEN RAISE(ABORT,'LEGACY_EVENT_MIGRATION_CONFLICT') END;
END;
DROP TRIGGER badge_media_guard_update;
CREATE TRIGGER badge_media_guard_update BEFORE UPDATE ON achievement_badge_images
WHEN substr(NEW.image_data,1,3)=X'6b763a' BEGIN
 SELECT CASE WHEN length(NEW.image_data)<>39 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE o.id=CAST(substr(NEW.image_data,4) AS TEXT) AND o.kind='badge' AND o.target_id=NEW.master_id AND (o.owner_id=NEW.actor_id OR EXISTS(SELECT 1 FROM legacy_private_migration_handoffs h WHERE h.object_id=o.id AND h.actor_id=NEW.actor_id AND h.original_actor=o.owner_id AND EXISTS(SELECT 1 FROM legacy_badge_migration b WHERE b.id=h.object_id AND b.state='done' AND b.master_id=NEW.master_id AND b.source_revision=OLD.revision) AND substr(OLD.image_data,1,3)<>X'6b763a')) AND o.mime=NEW.mime AND o.state='ready' AND o.size_bytes<=131072) THEN RAISE(ABORT,'BADGE_MEDIA_REFERENCE_INVALID') END;
END;
DROP TRIGGER master_media_guard_update;
CREATE TRIGGER master_media_guard_update BEFORE UPDATE ON event_master_images
WHEN substr(NEW.data,1,3)='kv:' BEGIN
 SELECT CASE WHEN NEW.removed<>0 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE 'kv:'||o.id=NEW.data AND o.kind='event-master' AND o.target_id=NEW.master_id AND (o.owner_id=NEW.actor_id OR EXISTS(SELECT 1 FROM legacy_private_migration_handoffs h WHERE h.object_id=o.id AND h.actor_id=NEW.actor_id AND h.original_actor=o.owner_id AND EXISTS(SELECT 1 FROM legacy_event_media_migration b WHERE b.id=h.object_id AND b.state='done' AND b.kind='event-master' AND b.target_id=NEW.master_id AND b.source_revision=OLD.revision) AND substr(OLD.data,1,3)<>'kv:')) AND o.mime=NEW.mime AND o.state='ready' AND o.size_bytes<=524288) THEN RAISE(ABORT,'MASTER_MEDIA_REFERENCE_INVALID') END;
END;
DROP TRIGGER event_image_payload_update;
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
 OR (json_extract(NEW.payload,'$.imageRef') IS NOT json_extract(OLD.payload,'$.imageRef') AND NOT EXISTS(SELECT 1 FROM event_image_ready r WHERE r.object_id=json_extract(NEW.payload,'$.imageRef') AND r.storage=json_extract(NEW.payload,'$.imageStorage') AND r.event_id=NEW.id AND r.account_id=NEW.account_id AND (r.uploader_id=NEW.actor_id OR EXISTS(SELECT 1 FROM legacy_private_migration_handoffs h WHERE h.object_id=r.object_id AND h.actor_id=NEW.actor_id AND h.original_actor=r.uploader_id AND EXISTS(SELECT 1 FROM legacy_event_media_migration j WHERE j.id=h.object_id AND j.kind='event' AND j.state='done' AND j.target_id=NEW.id AND j.source_revision=OLD.revision) AND json_type(OLD.payload,'$.imageData')='text')) AND r.mime=json_extract(NEW.payload,'$.imageMime')))
 THEN RAISE(ABORT,'EVENT_IMAGE_REFERENCE_INVALID') END
 ELSE CASE WHEN json_type(NEW.payload,'$.imageData') IS NOT NULL THEN RAISE(ABORT,'EVENT_IMAGE_LEGACY_DOWNGRADE') END END;
END;
CREATE TRIGGER legacy_private_handoff_apply AFTER INSERT ON legacy_private_migration_handoffs BEGIN
 UPDATE private_media_objects SET state='ready',revision=revision+1,actor_id=NEW.actor_id,updated_at=unixepoch() WHERE id=NEW.object_id AND state='reserved' AND revision=NEW.object_revision;
 UPDATE legacy_badge_migration SET state='done',completed_at=unixepoch() WHERE id=NEW.object_id AND state='staged';
 UPDATE legacy_event_media_migration SET state='done',completed_at=unixepoch() WHERE id=NEW.object_id AND state='staged';
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=NEW.object_id) OR EXISTS(SELECT 1 FROM legacy_private_migration_pending WHERE id=NEW.object_id) THEN RAISE(ABORT,'LEGACY_HANDOFF_CONFLICT') END;
END;
