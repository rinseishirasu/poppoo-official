-- E6d2b/E7a. Classify retained legacy sources; stop *new bytes* only after
-- explicit release activation. Existing reads, review, deletion and jobs remain.
CREATE VIEW legacy_media_remaining AS
 SELECT 'profile' AS kind,a.id AS target_id,CASE
 WHEN EXISTS(SELECT 1 FROM publication_jobs j WHERE j.request_id=a.id AND j.state IN ('processing','published')) THEN 'publication-lock'
 WHEN NOT EXISTS(SELECT 1 FROM accounts u WHERE u.id=a.account_id AND u.role='member' AND u.status='active') THEN 'inactive-account'
 WHEN EXISTS(SELECT 1 FROM legacy_profile_migration j WHERE j.old_id=a.id AND j.state='staged') THEN 'copy-pending'
 ELSE 'consent-or-review' END AS reason,length(a.image_data) AS stored_bytes FROM avatar_requests a
 UNION ALL
 SELECT 'event',p.id,CASE WHEN p.state='publishing' THEN 'publication-lock'
 WHEN p.state='cancelled' OR p.remove_requested<>0 THEN 'cancelled-or-removal'
 WHEN NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=p.account_id AND a.role='member' AND a.status='active') THEN 'inactive-account'
 WHEN EXISTS(SELECT 1 FROM legacy_event_media_migration j WHERE j.kind='event' AND j.target_id=p.id AND j.source_revision=p.revision AND j.state='staged' AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments x WHERE x.object_id=j.id)) THEN 'copy-pending'
 WHEN EXISTS(SELECT 1 FROM legacy_event_media_sources s WHERE s.kind='event' AND s.target_id=p.id) THEN 'eligible'
 ELSE 'domain-lock' END,length(json_extract(p.payload,'$.imageData'))
 FROM participation_events p WHERE json_type(p.payload,'$.imageData')='text' AND length(json_extract(p.payload,'$.imageData'))>0
 UNION ALL
 SELECT 'event-master',i.master_id,CASE
 WHEN EXISTS(SELECT 1 FROM legacy_event_media_migration j WHERE j.kind='event-master' AND j.target_id=i.master_id AND j.source_revision=i.revision AND j.state='staged' AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments x WHERE x.object_id=j.id)) THEN 'copy-pending'
 WHEN EXISTS(SELECT 1 FROM legacy_event_media_sources s WHERE s.kind='event-master' AND s.target_id=i.master_id) THEN 'eligible'
 ELSE 'domain-lock' END,length(i.data) FROM event_master_images i WHERE i.removed=0 AND i.data NOT LIKE 'kv:%'
 UNION ALL
 SELECT 'master-job',j.id,'publication-lock',length(json_extract(j.proposal,'$.imageChange.data')) FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND json_type(j.proposal,'$.imageChange.data')='text' AND length(json_extract(j.proposal,'$.imageChange.data'))>0 AND json_extract(j.proposal,'$.imageChange.data') NOT LIKE 'kv:%'
 UNION ALL
 SELECT 'badge',i.master_id,CASE WHEN EXISTS(SELECT 1 FROM legacy_badge_migration j WHERE j.master_id=i.master_id AND j.source_revision=i.revision AND j.state='staged' AND NOT EXISTS(SELECT 1 FROM legacy_private_migration_abandonments x WHERE x.object_id=j.id)) THEN 'copy-pending' ELSE 'eligible' END,length(i.image_data)
 FROM achievement_badge_images i WHERE i.mime<>'' AND substr(i.image_data,1,3)<>X'6b763a';
CREATE TABLE media_legacy_write_policy (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 stopped INTEGER NOT NULL DEFAULT 0 CHECK(stopped IN (0,1)),
 activated_at INTEGER,
 CHECK((stopped=1)=(activated_at IS NOT NULL))
);
INSERT INTO media_legacy_write_policy(singleton) VALUES(1);
CREATE TRIGGER media_legacy_write_policy_no_delete BEFORE DELETE ON media_legacy_write_policy BEGIN SELECT RAISE(ABORT,'MEDIA_CUTOVER_POLICY_REQUIRED'); END;
CREATE TRIGGER media_legacy_write_policy_monotonic BEFORE UPDATE ON media_legacy_write_policy
WHEN OLD.stopped<>0 OR NEW.stopped<>1 OR NEW.singleton<>OLD.singleton OR NEW.activated_at<>unixepoch()
BEGIN SELECT RAISE(ABORT,'MEDIA_CUTOVER_IRREVERSIBLE'); END;
CREATE TRIGGER legacy_avatar_write_stop_insert BEFORE INSERT ON avatar_requests
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_avatar_write_stop_update BEFORE UPDATE OF image_data,id,mime ON avatar_requests
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND (NEW.image_data IS NOT OLD.image_data OR NEW.id IS NOT OLD.id OR NEW.mime IS NOT OLD.mime)
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_event_write_stop_insert BEFORE INSERT ON participation_events
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND json_type(NEW.payload,'$.imageData') IS NOT NULL
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_event_write_stop_update BEFORE UPDATE OF payload ON participation_events
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND json_type(NEW.payload,'$.imageData') IS NOT NULL AND (json_extract(NEW.payload,'$.imageData') IS NOT json_extract(OLD.payload,'$.imageData') OR json_extract(NEW.payload,'$.imageMime') IS NOT json_extract(OLD.payload,'$.imageMime'))
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_badge_write_stop_insert BEFORE INSERT ON achievement_badge_images
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND NEW.mime<>'' AND substr(NEW.image_data,1,3)<>X'6b763a'
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_badge_write_stop_update BEFORE UPDATE OF image_data,mime ON achievement_badge_images
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND NEW.mime<>'' AND substr(NEW.image_data,1,3)<>X'6b763a' AND (NEW.image_data IS NOT OLD.image_data OR NEW.mime IS NOT OLD.mime)
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
-- An already-prepared legacy publication job may finish unchanged. No new
-- legacy imageChange job may be created once stopped.
CREATE TRIGGER legacy_master_job_write_stop BEFORE INSERT ON event_master_jobs
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND json_type(NEW.proposal,'$.imageChange.data') IS NOT NULL AND COALESCE(json_extract(NEW.proposal,'$.imageChange.removed'),0)=0 AND substr(json_extract(NEW.proposal,'$.imageChange.data'),1,3)<>'kv:'
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_master_write_stop_insert BEFORE INSERT ON event_master_images
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND NEW.removed=0 AND substr(NEW.data,1,3)<>'kv:' AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=NEW.master_id AND j.state='applying' AND j.actor_id=NEW.actor_id AND j.master_revision=NEW.master_revision AND json_extract(j.proposal,'$.imageChange.data')=NEW.data AND json_extract(j.proposal,'$.imageChange.mime')=NEW.mime AND json_extract(j.proposal,'$.imageChange.removed')=0)
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
CREATE TRIGGER legacy_master_write_stop_update BEFORE UPDATE OF data,mime,removed ON event_master_images
WHEN (SELECT stopped FROM media_legacy_write_policy WHERE singleton=1)=1 AND NEW.removed=0 AND substr(NEW.data,1,3)<>'kv:' AND (NEW.data IS NOT OLD.data OR NEW.mime IS NOT OLD.mime OR NEW.removed IS NOT OLD.removed) AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=NEW.master_id AND j.state='applying' AND j.actor_id=NEW.actor_id AND j.master_revision=NEW.master_revision AND json_extract(j.proposal,'$.imageChange.data')=NEW.data AND json_extract(j.proposal,'$.imageChange.mime')=NEW.mime AND json_extract(j.proposal,'$.imageChange.removed')=0)
BEGIN SELECT RAISE(ABORT,'MEDIA_LEGACY_WRITE_STOPPED'); END;
