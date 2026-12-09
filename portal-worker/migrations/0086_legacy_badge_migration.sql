-- No legacy bytes are removed by installing this schema.
CREATE TABLE legacy_badge_migration (
 id TEXT PRIMARY KEY REFERENCES private_media_objects(id),
 master_id TEXT NOT NULL REFERENCES achievement_badge_master(id),
 source_revision INTEGER NOT NULL,
 actor_id TEXT NOT NULL,
 mime TEXT NOT NULL,
 size_bytes INTEGER NOT NULL,
 sha256 TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'staged' CHECK(state IN ('staged','done')),
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 completed_at INTEGER,
 UNIQUE(master_id,source_revision),
 CHECK((state='done')=(completed_at IS NOT NULL))
);
CREATE TRIGGER legacy_badge_migration_insert BEFORE INSERT ON legacy_badge_migration BEGIN
 SELECT CASE WHEN NEW.state<>'staged' OR NEW.completed_at IS NOT NULL OR NEW.created_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM achievement_badge_images WHERE master_id=NEW.master_id AND revision=NEW.source_revision AND mime=NEW.mime AND length(image_data)=NEW.size_bytes AND mime<>'' AND substr(image_data,1,3)<>X'6b763a')
 OR NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.id AND kind='badge' AND target_id=NEW.master_id AND owner_id=NEW.actor_id AND mime=NEW.mime AND size_bytes=NEW.size_bytes AND sha256=NEW.sha256 AND state='reserved')
 THEN RAISE(ABORT,'LEGACY_BADGE_MIGRATION_INVALID') END;
END;
CREATE TRIGGER legacy_badge_migration_update BEFORE UPDATE ON legacy_badge_migration BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.master_id IS NOT OLD.master_id OR NEW.source_revision<>OLD.source_revision OR NEW.actor_id<>OLD.actor_id OR NEW.mime<>OLD.mime OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.created_at<>OLD.created_at OR OLD.state<>'staged' OR NEW.state<>'done' OR NEW.completed_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM achievement_badge_images WHERE master_id=NEW.master_id AND revision=NEW.source_revision AND mime=NEW.mime AND length(image_data)=NEW.size_bytes AND substr(image_data,1,3)<>X'6b763a')
 OR NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.id AND state='ready')
 THEN RAISE(ABORT,'LEGACY_BADGE_MIGRATION_CONFLICT') END;
END;
CREATE TRIGGER legacy_badge_migration_apply AFTER UPDATE OF state ON legacy_badge_migration WHEN NEW.state='done' BEGIN
 UPDATE achievement_badge_images SET image_data=CAST('kv:'||NEW.id AS BLOB),revision=revision+1,actor_id=NEW.actor_id,updated_at=CURRENT_TIMESTAMP WHERE master_id=NEW.master_id AND revision=NEW.source_revision;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM achievement_badge_images WHERE master_id=NEW.master_id AND revision=NEW.source_revision+1 AND image_data=CAST('kv:'||NEW.id AS BLOB)) THEN RAISE(ABORT,'LEGACY_BADGE_MIGRATION_CONFLICT') END;
END;
CREATE TRIGGER legacy_badge_migration_no_delete BEFORE DELETE ON legacy_badge_migration BEGIN SELECT RAISE(ABORT,'LEGACY_BADGE_MIGRATION_HISTORY'); END;
CREATE TRIGGER legacy_badge_migration_hold BEFORE UPDATE OF state ON private_media_objects
WHEN NEW.state IN ('retired','released') AND EXISTS(SELECT 1 FROM legacy_badge_migration WHERE id=OLD.id AND state='staged')
BEGIN SELECT RAISE(ABORT,'LEGACY_BADGE_MIGRATION_HELD'); END;
