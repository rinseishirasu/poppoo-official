-- MM-E4a: a disjoint ASCII kv:UUID marker in the legacy BLOB column.
-- Existing image bytes and their revision/audit history remain unchanged.
CREATE TRIGGER badge_media_guard_insert BEFORE INSERT ON achievement_badge_images
WHEN substr(NEW.image_data,1,3)=X'6b763a' BEGIN
 SELECT CASE WHEN length(NEW.image_data)<>39 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE o.id=CAST(substr(NEW.image_data,4) AS TEXT) AND o.kind='badge' AND o.target_id=NEW.master_id AND o.owner_id=NEW.actor_id AND o.mime=NEW.mime AND o.state='ready' AND o.size_bytes<=131072) THEN RAISE(ABORT,'BADGE_MEDIA_REFERENCE_INVALID') END;
END;
CREATE TRIGGER badge_media_ref_insert AFTER INSERT ON achievement_badge_images BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='badge' AND ref_id=NEW.master_id;
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id)
 SELECT CAST(substr(NEW.image_data,4) AS TEXT),'badge',NEW.master_id WHERE substr(NEW.image_data,1,3)=X'6b763a';
END;
CREATE TRIGGER badge_media_guard_update BEFORE UPDATE ON achievement_badge_images
WHEN substr(NEW.image_data,1,3)=X'6b763a' BEGIN
 SELECT CASE WHEN length(NEW.image_data)<>39 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE o.id=CAST(substr(NEW.image_data,4) AS TEXT) AND o.kind='badge' AND o.target_id=NEW.master_id AND o.owner_id=NEW.actor_id AND o.mime=NEW.mime AND o.state='ready' AND o.size_bytes<=131072) THEN RAISE(ABORT,'BADGE_MEDIA_REFERENCE_INVALID') END;
END;
CREATE TRIGGER badge_media_ref_update AFTER UPDATE ON achievement_badge_images WHEN NEW.image_data IS NOT OLD.image_data BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='badge' AND ref_id=NEW.master_id;
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id)
 SELECT CAST(substr(NEW.image_data,4) AS TEXT),'badge',NEW.master_id WHERE substr(NEW.image_data,1,3)=X'6b763a';
END;
CREATE TRIGGER badge_media_no_downgrade BEFORE UPDATE ON achievement_badge_images
WHEN substr(OLD.image_data,1,3)=X'6b763a' AND NEW.mime<>'' AND substr(NEW.image_data,1,3)<>X'6b763a'
BEGIN SELECT RAISE(ABORT,'BADGE_MEDIA_LEGACY_DOWNGRADE'); END;
CREATE TRIGGER badge_media_ref_delete AFTER DELETE ON achievement_badge_images
BEGIN DELETE FROM private_media_refs WHERE ref_kind='badge' AND ref_id=OLD.master_id; END;
CREATE TRIGGER badge_media_detach_guard BEFORE DELETE ON private_media_refs
WHEN OLD.ref_kind='badge' AND EXISTS(SELECT 1 FROM achievement_badge_images WHERE master_id=OLD.ref_id AND substr(image_data,1,3)=X'6b763a' AND CAST(substr(image_data,4) AS TEXT)=OLD.object_id)
BEGIN SELECT RAISE(ABORT,'BADGE_MEDIA_STILL_REFERENCED'); END;
CREATE TRIGGER badge_media_live_guard BEFORE UPDATE OF state ON private_media_objects
WHEN OLD.kind='badge' AND NEW.state IN ('retired','released') AND EXISTS(SELECT 1 FROM achievement_badge_images WHERE substr(image_data,1,3)=X'6b763a' AND CAST(substr(image_data,4) AS TEXT)=OLD.id)
BEGIN SELECT RAISE(ABORT,'BADGE_MEDIA_STILL_LIVE'); END;
