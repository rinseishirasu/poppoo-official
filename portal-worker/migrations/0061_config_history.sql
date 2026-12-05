CREATE TABLE system_config_snapshots (
 id TEXT PRIMARY KEY NOT NULL,
 release_revision TEXT NOT NULL CHECK(length(release_revision) BETWEEN 1 AND 100),
 flags_json TEXT NOT NULL CHECK(json_valid(flags_json) AND json_type(flags_json)='object' AND length(flags_json)<=6000),
 note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 500),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX system_config_snapshot_order ON system_config_snapshots(created_at,id);
CREATE TRIGGER system_config_snapshot_insert BEFORE INSERT ON system_config_snapshots
 WHEN NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR EXISTS(SELECT 1 FROM json_each(NEW.flags_json) WHERE type NOT IN ('true','false') OR key NOT LIKE 'PORTAL_%')
 BEGIN SELECT RAISE(ABORT,'Snapshot unavailable'); END;
CREATE TRIGGER system_config_snapshot_added AFTER INSERT ON system_config_snapshots BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'system.config.snapshot',NEW.id);
END;
CREATE TRIGGER system_config_snapshot_no_update BEFORE UPDATE ON system_config_snapshots BEGIN SELECT RAISE(ABORT,'Snapshot retained'); END;
CREATE TRIGGER system_config_snapshot_no_delete BEFORE DELETE ON system_config_snapshots BEGIN SELECT RAISE(ABORT,'Snapshot retained'); END;
