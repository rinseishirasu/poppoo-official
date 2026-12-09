-- MM-E3d1: protect live domain references even if reference ledger is inconsistent.
-- Preserve immutable upload history; never reclaim reserved/unknown PUTs.
CREATE VIEW event_private_media_live AS
 SELECT json_extract(payload,'$.imageRef') AS object_id FROM participation_events WHERE json_extract(payload,'$.imageStorage')='private'
 UNION SELECT substr(data,4) FROM event_master_images WHERE removed=0 AND substr(data,1,3)='kv:'
 UNION SELECT substr(json_extract(proposal,'$.imageChange.data'),4) FROM event_master_jobs WHERE state IN ('prepared','ready','applying') AND substr(json_extract(proposal,'$.imageChange.data'),1,3)='kv:';
CREATE TRIGGER event_private_media_live_guard BEFORE UPDATE OF state ON private_media_objects
WHEN OLD.kind IN ('event','event-master') AND NEW.state IN ('retired','released')
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM event_private_media_live WHERE object_id=OLD.id) THEN RAISE(ABORT,'EVENT_MEDIA_STILL_LIVE') END;
END;
-- Explicit reference detachment is permitted only after the owning row changes.
CREATE TRIGGER master_media_ref_detach_guard BEFORE DELETE ON private_media_refs
WHEN (OLD.ref_kind='event-master' AND EXISTS(SELECT 1 FROM event_master_images WHERE master_id=OLD.ref_id AND removed=0 AND data='kv:'||OLD.object_id))
 OR (OLD.ref_kind='event-master-job' AND EXISTS(SELECT 1 FROM event_master_jobs WHERE id=OLD.ref_id AND state IN ('prepared','ready','applying') AND json_extract(proposal,'$.imageChange.data')='kv:'||OLD.object_id))
BEGIN SELECT RAISE(ABORT,'MASTER_MEDIA_STILL_REFERENCED'); END;
DROP TRIGGER master_media_ref_update;
CREATE TRIGGER master_media_ref_update AFTER UPDATE ON event_master_images
WHEN NEW.data IS NOT OLD.data OR NEW.removed<>OLD.removed BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='event-master' AND ref_id=NEW.master_id;
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id)
 SELECT substr(NEW.data,4),'event-master',NEW.master_id WHERE NEW.removed=0 AND substr(NEW.data,1,3)='kv:';
END;
CREATE INDEX event_private_media_cleanup_candidates ON private_media_objects(state,updated_at,id) WHERE kind IN ('event','event-master');
