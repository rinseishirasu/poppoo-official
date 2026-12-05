-- Private portal badge images; one bounded current image per master.
CREATE TABLE achievement_badge_images (
 master_id TEXT PRIMARY KEY NOT NULL REFERENCES achievement_badge_master(id),
 mime TEXT NOT NULL CHECK(mime IN ('','image/png','image/jpeg','image/webp')),
 image_data BLOB NOT NULL CHECK(typeof(image_data)='blob' AND length(image_data)<=131072),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((mime='' AND length(image_data)=0) OR (mime<>'' AND length(image_data)>0))
);
CREATE TRIGGER achievement_image_insert BEFORE INSERT ON achievement_badge_images
 WHEN NEW.revision<>1 OR NEW.mime='' OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 BEGIN SELECT RAISE(ABORT,'Badge image unavailable'); END;
CREATE TRIGGER achievement_image_update BEFORE UPDATE ON achievement_badge_images
 WHEN NEW.master_id<>OLD.master_id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 BEGIN SELECT RAISE(ABORT,'Badge image unavailable'); END;
CREATE TRIGGER achievement_image_added AFTER INSERT ON achievement_badge_images BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'badge.image.create',NEW.master_id);
END;
CREATE TRIGGER achievement_image_changed AFTER UPDATE ON achievement_badge_images BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,CASE WHEN NEW.mime='' THEN 'badge.image.remove' ELSE 'badge.image.replace' END,NEW.master_id);
END;
