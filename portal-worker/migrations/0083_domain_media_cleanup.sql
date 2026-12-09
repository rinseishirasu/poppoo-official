-- MM-E4d: common live-reference view and detachment grace.
-- The earliest a ready object may be retired is 24h after its last detachment.
CREATE TABLE private_media_detachments (
 object_id TEXT PRIMARY KEY REFERENCES private_media_objects(id),
 detached_at INTEGER NOT NULL CHECK(typeof(detached_at)='integer' AND detached_at>=0)
);
CREATE TRIGGER private_media_record_detachment AFTER DELETE ON private_media_refs BEGIN
 INSERT INTO private_media_detachments(object_id,detached_at) VALUES(OLD.object_id,unixepoch())
 ON CONFLICT(object_id) DO UPDATE SET detached_at=MAX(detached_at,excluded.detached_at);
END;
-- Conservatively give pre-existing ready orphans a fresh grace interval.
INSERT INTO private_media_detachments(object_id,detached_at)
 SELECT o.id,unixepoch() FROM private_media_objects o
 WHERE o.state='ready' AND NOT EXISTS(SELECT 1 FROM private_media_refs r WHERE r.object_id=o.id);
CREATE VIEW private_media_domain_live AS
 SELECT object_id FROM event_private_media_live
 UNION SELECT CAST(substr(image_data,4) AS TEXT) FROM achievement_badge_images WHERE substr(image_data,1,3)=X'6b763a'
 UNION SELECT image_ref FROM member_support_resources WHERE image_ref IS NOT NULL;
CREATE INDEX private_media_cleanup_scope ON private_media_objects(kind,state,updated_at,id);
