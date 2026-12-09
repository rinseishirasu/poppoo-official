-- MM-E3c: legacy data TEXT stores either base64 or the disjoint kv:UUID marker.
-- Keep the existing master job CAS/finalization and legacy constraints intact.
CREATE TRIGGER master_media_guard_insert BEFORE INSERT ON event_master_images
WHEN substr(NEW.data,1,3)='kv:' BEGIN
 SELECT CASE WHEN NEW.removed<>0 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE 'kv:'||o.id=NEW.data AND o.kind='event-master' AND o.target_id=NEW.master_id AND o.owner_id=NEW.actor_id AND o.mime=NEW.mime AND o.state='ready' AND o.size_bytes<=524288) THEN RAISE(ABORT,'MASTER_MEDIA_REFERENCE_INVALID') END;
END;
CREATE TRIGGER master_media_ref_insert AFTER INSERT ON event_master_images BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='event-master' AND ref_id=NEW.master_id;
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id)
 SELECT substr(NEW.data,4),'event-master',NEW.master_id WHERE NEW.removed=0 AND substr(NEW.data,1,3)='kv:';
END;
CREATE TRIGGER master_media_guard_update BEFORE UPDATE ON event_master_images
WHEN substr(NEW.data,1,3)='kv:' BEGIN
 SELECT CASE WHEN NEW.removed<>0 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE 'kv:'||o.id=NEW.data AND o.kind='event-master' AND o.target_id=NEW.master_id AND o.owner_id=NEW.actor_id AND o.mime=NEW.mime AND o.state='ready' AND o.size_bytes<=524288) THEN RAISE(ABORT,'MASTER_MEDIA_REFERENCE_INVALID') END;
END;
CREATE TRIGGER master_media_ref_update AFTER UPDATE ON event_master_images BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='event-master' AND ref_id=NEW.master_id;
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id)
 SELECT substr(NEW.data,4),'event-master',NEW.master_id WHERE NEW.removed=0 AND substr(NEW.data,1,3)='kv:';
END;
CREATE TRIGGER master_media_no_downgrade BEFORE UPDATE ON event_master_images
WHEN substr(OLD.data,1,3)='kv:' AND NEW.removed=0 AND substr(NEW.data,1,3)<>'kv:' BEGIN
 SELECT RAISE(ABORT,'MASTER_MEDIA_LEGACY_DOWNGRADE');
END;
CREATE TRIGGER master_media_job_guard BEFORE INSERT ON event_master_jobs
WHEN substr(json_extract(NEW.proposal,'$.imageChange.data'),1,3)='kv:' BEGIN
 SELECT CASE WHEN COALESCE(json_extract(NEW.proposal,'$.imageChange.removed'),-1)<>0 OR NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE 'kv:'||o.id=json_extract(NEW.proposal,'$.imageChange.data') AND o.kind='event-master' AND o.target_id=NEW.master_id AND o.owner_id=NEW.actor_id AND o.mime=json_extract(NEW.proposal,'$.imageChange.mime') AND o.state='ready' AND o.size_bytes<=524288) THEN RAISE(ABORT,'MASTER_MEDIA_JOB_REFERENCE_INVALID') END;
END;
CREATE TRIGGER master_media_job_ref AFTER INSERT ON event_master_jobs
WHEN substr(json_extract(NEW.proposal,'$.imageChange.data'),1,3)='kv:' BEGIN
 INSERT INTO private_media_refs(object_id,ref_kind,ref_id) VALUES(substr(json_extract(NEW.proposal,'$.imageChange.data'),4),'event-master-job',NEW.id);
END;
CREATE TRIGGER master_media_job_release AFTER UPDATE OF state ON event_master_jobs
WHEN NEW.state IN ('done','cancelled') BEGIN
 DELETE FROM private_media_refs WHERE ref_kind='event-master-job' AND ref_id=NEW.id;
END;
-- Keep ready/orphaned objects charged until the E3d/E6 cleanup workflow.
