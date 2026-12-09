-- Legacy images retain their original non-expiring lifetime.
CREATE VIEW legacy_event_media_sources AS
 SELECT 'event' AS kind,p.id AS target_id,p.revision AS source_revision,0 AS master_revision,p.account_id,json_extract(p.payload,'$.imageMime') AS mime,json_extract(p.payload,'$.imageData') AS data
 FROM participation_events p JOIN accounts a ON a.id=p.account_id AND a.role='member' AND a.status='active'
 WHERE p.state IN ('private','pending','returned','published') AND p.remove_requested=0
 AND json_type(p.payload,'$.imageData')='text' AND length(json_extract(p.payload,'$.imageData'))>0 AND json_type(p.payload,'$.imageRef') IS NULL
 AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND (p.master_id IN (j.master_id,j.target_id) OR json_extract(p.payload,'$.eventKey')=j.event_key))
 UNION ALL
 SELECT 'event-master',i.master_id,i.revision,m.revision,NULL,i.mime,i.data
 FROM event_master_images i JOIN event_masters m ON m.id=i.master_id AND m.merged_into IS NULL
 WHERE i.removed=0 AND i.data NOT LIKE 'kv:%'
 AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND m.id IN (j.master_id,j.target_id))
 AND NOT EXISTS(SELECT 1 FROM participation_events p WHERE p.master_id=m.id AND (p.was_public<>0 OR p.state IN ('published','publishing','cancelled') OR p.commit_sha IS NOT NULL));
CREATE TABLE legacy_event_media_migration (
 id TEXT PRIMARY KEY REFERENCES private_media_objects(id),
 kind TEXT NOT NULL CHECK(kind IN ('event','event-master')),
 target_id TEXT NOT NULL,
 source_revision INTEGER NOT NULL,
 master_revision INTEGER NOT NULL,
 actor_id TEXT NOT NULL,
 mime TEXT NOT NULL,
 size_bytes INTEGER NOT NULL,
 sha256 TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'staged' CHECK(state IN ('staged','done')),
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 completed_at INTEGER,
 UNIQUE(kind,target_id,source_revision,master_revision),
 CHECK((state='done')=(completed_at IS NOT NULL))
);
CREATE TRIGGER legacy_event_migration_insert BEFORE INSERT ON legacy_event_media_migration BEGIN
 SELECT CASE WHEN NEW.state<>'staged' OR NEW.completed_at IS NOT NULL OR NEW.created_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM legacy_event_media_sources s WHERE s.kind=NEW.kind AND s.target_id=NEW.target_id AND s.source_revision=NEW.source_revision AND s.master_revision=NEW.master_revision AND s.mime=NEW.mime)
 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE o.id=NEW.id AND o.kind=NEW.kind AND o.target_id=NEW.target_id AND o.owner_id=NEW.actor_id AND o.mime=NEW.mime AND o.size_bytes=NEW.size_bytes AND o.sha256=NEW.sha256 AND o.state='reserved')
 OR (NEW.kind='event' AND NOT EXISTS(SELECT 1 FROM event_image_bindings b JOIN legacy_event_media_sources s ON s.kind='event' AND s.target_id=b.event_id AND s.account_id=b.account_id WHERE b.object_id=NEW.id AND b.storage='private' AND b.event_id=NEW.target_id AND b.uploader_id=NEW.actor_id))
 THEN RAISE(ABORT,'LEGACY_EVENT_MIGRATION_INVALID') END;
END;
CREATE TRIGGER legacy_event_migration_update BEFORE UPDATE ON legacy_event_media_migration BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.kind<>OLD.kind OR NEW.target_id<>OLD.target_id OR NEW.source_revision<>OLD.source_revision OR NEW.master_revision<>OLD.master_revision OR NEW.actor_id<>OLD.actor_id OR NEW.mime<>OLD.mime OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.created_at<>OLD.created_at OR OLD.state<>'staged' OR NEW.state<>'done' OR NEW.completed_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM legacy_event_media_sources s WHERE s.kind=NEW.kind AND s.target_id=NEW.target_id AND s.source_revision=NEW.source_revision AND s.master_revision=NEW.master_revision AND s.mime=NEW.mime)
 OR NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.id AND state='ready')
 THEN RAISE(ABORT,'LEGACY_EVENT_MIGRATION_CONFLICT') END;
END;
CREATE TRIGGER legacy_event_migration_apply AFTER UPDATE OF state ON legacy_event_media_migration WHEN NEW.state='done' BEGIN
 UPDATE participation_events SET payload=json_set(json_remove(payload,'$.imageData'),'$.imageRef',NEW.id,'$.imageStorage','private'),revision=revision+1,actor_id=NEW.actor_id,updated_at=CURRENT_TIMESTAMP
 WHERE NEW.kind='event' AND id=NEW.target_id AND revision=NEW.source_revision;
 UPDATE event_master_images SET data='kv:'||NEW.id,revision=revision+1,actor_id=NEW.actor_id,master_revision=NEW.master_revision,updated_at=CURRENT_TIMESTAMP
 WHERE NEW.kind='event-master' AND master_id=NEW.target_id AND revision=NEW.source_revision;
 SELECT CASE WHEN (NEW.kind='event' AND NOT EXISTS(SELECT 1 FROM participation_events WHERE id=NEW.target_id AND revision=NEW.source_revision+1 AND json_extract(payload,'$.imageRef')=NEW.id AND json_extract(payload,'$.imageStorage')='private'))
 OR (NEW.kind='event-master' AND NOT EXISTS(SELECT 1 FROM event_master_images WHERE master_id=NEW.target_id AND revision=NEW.source_revision+1 AND data='kv:'||NEW.id))
 THEN RAISE(ABORT,'LEGACY_EVENT_MIGRATION_CONFLICT') END;
END;
CREATE TRIGGER legacy_event_migration_no_delete BEFORE DELETE ON legacy_event_media_migration BEGIN SELECT RAISE(ABORT,'LEGACY_EVENT_MIGRATION_HISTORY'); END;
CREATE TRIGGER legacy_event_migration_hold BEFORE UPDATE OF state ON private_media_objects
WHEN NEW.state IN ('retired','released') AND EXISTS(SELECT 1 FROM legacy_event_media_migration WHERE id=OLD.id AND state='staged')
BEGIN SELECT RAISE(ABORT,'LEGACY_EVENT_MIGRATION_HELD'); END;
