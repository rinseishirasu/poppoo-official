-- Explicit recovery of superseded migration copies. Never infer a missing KV
-- object from a failed read or recycle a UUID whose PUT outcome is unknown.
CREATE VIEW legacy_private_migration_stale AS
 SELECT j.id AS object_id,j.actor_id AS original_actor,j.master_id AS target_id,'badge' AS kind
 FROM legacy_badge_migration j WHERE j.state='staged' AND NOT EXISTS(SELECT 1 FROM achievement_badge_images s WHERE s.master_id=j.master_id AND s.revision=j.source_revision AND s.mime=j.mime AND substr(s.image_data,1,3)<>X'6b763a')
 UNION ALL
 SELECT j.id,j.actor_id,j.target_id,j.kind FROM legacy_event_media_migration j WHERE j.state='staged'
 AND ((j.kind='event' AND NOT EXISTS(SELECT 1 FROM participation_events s WHERE s.id=j.target_id AND s.revision=j.source_revision AND json_type(s.payload,'$.imageData')='text'))
 OR (j.kind='event-master' AND NOT EXISTS(SELECT 1 FROM event_master_images s WHERE s.master_id=j.target_id AND s.revision=j.source_revision AND s.removed=0 AND s.data NOT LIKE 'kv:%')));
CREATE TABLE legacy_private_migration_abandonments (
 object_id TEXT PRIMARY KEY REFERENCES private_media_objects(id),
 object_revision INTEGER NOT NULL,
 actor_id TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 300),
 verified_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER legacy_private_abandon_guard BEFORE INSERT ON legacy_private_migration_abandonments BEGIN
 SELECT CASE WHEN NEW.verified_at<>unixepoch() OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM private_media_objects o JOIN legacy_private_migration_stale s ON s.object_id=o.id WHERE o.id=NEW.object_id AND o.revision=NEW.object_revision AND o.state IN ('reserved','ready') AND o.updated_at<=unixepoch()-86400)
 OR EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=NEW.object_id)
 OR EXISTS(SELECT 1 FROM private_media_domain_live WHERE object_id=NEW.object_id)
 THEN RAISE(ABORT,'LEGACY_MIGRATION_RECOVERY_CONFLICT') END;
END;
DROP TRIGGER private_media_update_guard;
CREATE TRIGGER private_media_update_guard BEFORE UPDATE ON private_media_objects BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.owner_id IS NOT OLD.owner_id OR NEW.kind IS NOT OLD.kind OR NEW.target_id IS NOT OLD.target_id OR NEW.mime IS NOT OLD.mime OR NEW.size_bytes IS NOT OLD.size_bytes OR NEW.sha256 IS NOT OLD.sha256 OR NEW.created_at IS NOT OLD.created_at OR NEW.revision<>OLD.revision+1 OR NEW.updated_at<>unixepoch() OR NEW.updated_at<OLD.updated_at THEN RAISE(ABORT,'PRIVATE_MEDIA_IMMUTABLE_OR_STALE') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND (role='admin' OR (role='member' AND id=OLD.owner_id AND OLD.kind IN ('event','content')))) THEN RAISE(ABORT,'PRIVATE_MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN NOT (
  (OLD.state='reserved' AND NEW.state='ready' AND NEW.actor_id=OLD.owner_id AND NEW.retired_at IS NULL AND NEW.released_at IS NULL)
  OR (OLD.state='reserved' AND NEW.state='retired' AND NEW.retired_at=NEW.updated_at AND NEW.released_at IS NULL AND EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=OLD.id AND object_revision=OLD.revision AND actor_id=NEW.actor_id) AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
  OR (OLD.state='ready' AND NEW.state='retired' AND NEW.retired_at=NEW.updated_at AND NEW.released_at IS NULL AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
  OR (OLD.state='retired' AND NEW.state='released' AND NEW.retired_at IS OLD.retired_at AND NEW.released_at=NEW.updated_at AND NEW.updated_at>=OLD.retired_at+120 AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
 ) THEN RAISE(ABORT,'PRIVATE_MEDIA_TRANSITION') END;
END;
DROP TRIGGER legacy_badge_migration_hold;
CREATE TRIGGER legacy_badge_migration_hold BEFORE UPDATE OF state ON private_media_objects
WHEN NEW.state IN ('retired','released') AND EXISTS(SELECT 1 FROM legacy_badge_migration WHERE id=OLD.id AND state='staged') AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'LEGACY_BADGE_MIGRATION_HELD'); END;
DROP TRIGGER legacy_event_migration_hold;
CREATE TRIGGER legacy_event_migration_hold BEFORE UPDATE OF state ON private_media_objects
WHEN NEW.state IN ('retired','released') AND EXISTS(SELECT 1 FROM legacy_event_media_migration WHERE id=OLD.id AND state='staged') AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'LEGACY_EVENT_MIGRATION_HELD'); END;
CREATE TRIGGER legacy_badge_abandoned_no_finalize BEFORE UPDATE ON legacy_badge_migration WHEN EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=OLD.id) BEGIN SELECT RAISE(ABORT,'LEGACY_MIGRATION_ABANDONED'); END;
CREATE TRIGGER legacy_event_abandoned_no_finalize BEFORE UPDATE ON legacy_event_media_migration WHEN EXISTS(SELECT 1 FROM legacy_private_migration_abandonments WHERE object_id=OLD.id) BEGIN SELECT RAISE(ABORT,'LEGACY_MIGRATION_ABANDONED'); END;
CREATE TRIGGER legacy_private_abandon_apply AFTER INSERT ON legacy_private_migration_abandonments BEGIN
 UPDATE private_media_objects SET state='retired',revision=revision+1,actor_id=NEW.actor_id,retired_at=unixepoch(),updated_at=unixepoch() WHERE id=NEW.object_id AND revision=NEW.object_revision AND state IN ('reserved','ready');
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.object_id AND state='retired' AND revision=NEW.object_revision+1) THEN RAISE(ABORT,'LEGACY_MIGRATION_RECOVERY_CONFLICT') END;
END;
CREATE TRIGGER legacy_private_abandon_no_update BEFORE UPDATE ON legacy_private_migration_abandonments BEGIN SELECT RAISE(ABORT,'LEGACY_RECOVERY_HISTORY'); END;
CREATE TRIGGER legacy_private_abandon_no_delete BEFORE DELETE ON legacy_private_migration_abandonments BEGIN SELECT RAISE(ABORT,'LEGACY_RECOVERY_HISTORY'); END;
CREATE TABLE legacy_profile_migration_cancellations (
 id TEXT PRIMARY KEY REFERENCES legacy_profile_migration(id),
 actor_id TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 300),
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER legacy_profile_cancel_guard BEFORE INSERT ON legacy_profile_migration_cancellations BEGIN
 SELECT CASE WHEN NEW.created_at<>unixepoch() OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM legacy_profile_migration j JOIN media_requests r ON r.id=j.id WHERE j.id=NEW.id AND j.state='staged' AND r.state='reserved' AND r.created_at<=unixepoch()-900)
 THEN RAISE(ABORT,'LEGACY_PROFILE_CANCEL_CONFLICT') END;
END;
CREATE TRIGGER legacy_profile_cancel_apply AFTER INSERT ON legacy_profile_migration_cancellations BEGIN
 UPDATE media_requests SET state='abandoned',revision=revision+1,actor_id=NULL,terminal_at=unixepoch(),updated_at=unixepoch() WHERE id=NEW.id AND state='reserved';
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM legacy_profile_migration WHERE id=NEW.id AND state='cancelled') THEN RAISE(ABORT,'LEGACY_PROFILE_CANCEL_CONFLICT') END;
END;
CREATE TRIGGER legacy_profile_cancel_no_update BEFORE UPDATE ON legacy_profile_migration_cancellations BEGIN SELECT RAISE(ABORT,'LEGACY_RECOVERY_HISTORY'); END;
CREATE TRIGGER legacy_profile_cancel_no_delete BEFORE DELETE ON legacy_profile_migration_cancellations BEGIN SELECT RAISE(ABORT,'LEGACY_RECOVERY_HISTORY'); END;
