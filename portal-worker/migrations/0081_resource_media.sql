-- Image-only resources use an internal non-resolving sentinel, never an outbound link.
ALTER TABLE member_support_resources ADD COLUMN image_ref TEXT REFERENCES private_media_objects(id);
CREATE TRIGGER resource_media_insert_guard BEFORE INSERT ON member_support_resources
WHEN NEW.image_ref IS NOT NULL OR NEW.url='https://poppoo.invalid/kv-resource'
BEGIN
 SELECT CASE WHEN NEW.category<>'asset' OR NEW.image_ref IS NULL OR NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.image_ref AND kind='resource' AND target_id=NEW.id AND owner_id=NEW.updated_by AND state='ready') THEN RAISE(ABORT,'RESOURCE_MEDIA_INVALID') END;
END;
CREATE TRIGGER resource_media_update_guard BEFORE UPDATE ON member_support_resources
WHEN NEW.image_ref IS NOT NULL OR OLD.image_ref IS NOT NULL OR NEW.url='https://poppoo.invalid/kv-resource'
BEGIN
 SELECT CASE WHEN (NEW.url='https://poppoo.invalid/kv-resource' AND NEW.image_ref IS NULL) OR (NEW.image_ref IS NOT NULL AND NEW.category<>'asset') OR (NEW.image_ref IS NOT OLD.image_ref AND (NEW.state<>'draft' OR (NEW.image_ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM private_media_objects WHERE id=NEW.image_ref AND kind='resource' AND target_id=NEW.id AND owner_id=NEW.updated_by AND state='ready')))) THEN RAISE(ABORT,'RESOURCE_MEDIA_INVALID') END;
END;
CREATE TRIGGER resource_media_ref_insert AFTER INSERT ON member_support_resources WHEN NEW.image_ref IS NOT NULL
BEGIN INSERT INTO private_media_refs(object_id,ref_kind,ref_id) VALUES(NEW.image_ref,'resource',NEW.id); END;
CREATE TRIGGER resource_media_ref_update AFTER UPDATE OF image_ref ON member_support_resources WHEN NEW.image_ref IS NOT OLD.image_ref
BEGIN DELETE FROM private_media_refs WHERE ref_kind='resource' AND ref_id=NEW.id;
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id) SELECT NEW.image_ref,'resource',NEW.id WHERE NEW.image_ref IS NOT NULL; END;
CREATE TRIGGER resource_media_ref_delete AFTER DELETE ON member_support_resources
BEGIN DELETE FROM private_media_refs WHERE ref_kind='resource' AND ref_id=OLD.id; END;
CREATE TRIGGER resource_media_detach_guard BEFORE DELETE ON private_media_refs
WHEN OLD.ref_kind='resource' AND EXISTS(SELECT 1 FROM member_support_resources WHERE id=OLD.ref_id AND image_ref=OLD.object_id)
BEGIN SELECT RAISE(ABORT,'RESOURCE_MEDIA_STILL_REFERENCED'); END;
CREATE TRIGGER resource_media_live_guard BEFORE UPDATE OF state ON private_media_objects
WHEN OLD.kind='resource' AND NEW.state IN ('retired','released') AND EXISTS(SELECT 1 FROM member_support_resources WHERE image_ref=OLD.id)
BEGIN SELECT RAISE(ABORT,'RESOURCE_MEDIA_STILL_LIVE'); END;
