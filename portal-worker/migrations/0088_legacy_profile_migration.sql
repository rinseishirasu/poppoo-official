-- A legacy request is retained until a verified KV copy is atomically submitted.
-- The new UUID is linked to the old request ID; never reuse an uncertain KV key.
CREATE TABLE legacy_profile_migration (
 id TEXT PRIMARY KEY,
 old_id TEXT NOT NULL,
 owner_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('icon','avatar1','avatar2','avatar3')),
 actor_id TEXT NOT NULL,
 source_created_at TEXT NOT NULL,
 mime TEXT NOT NULL,
 size_bytes INTEGER NOT NULL,
 sha256 TEXT NOT NULL,
 base_sha TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'staged' CHECK(state IN ('staged','done','cancelled')),
 created_at INTEGER NOT NULL DEFAULT(unixepoch()),
 completed_at INTEGER,
 CHECK((state<>'staged')=(completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX legacy_profile_migration_active ON legacy_profile_migration(old_id) WHERE state IN ('staged','done');
DROP TRIGGER media_profile_target_insert;
CREATE TRIGGER media_profile_target_insert BEFORE INSERT ON media_requests BEGIN
 SELECT CASE WHEN NOT (
  (NEW.profile_slot IS NULL AND NEW.profile_member_id IS NULL AND NEW.profile_base_sha IS NULL AND NEW.kind NOT IN ('icon','lookbook'))
  OR (NEW.kind IN ('header','icon','lookbook') AND NEW.profile_slot IS NOT NULL AND NEW.profile_member_id IS NOT NULL AND NEW.profile_base_sha IS NOT NULL AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.owner_id AND status='active' AND role='member' AND member_id=NEW.profile_member_id))
 ) THEN RAISE(ABORT,'MEDIA_PROFILE_TARGET_REQUIRED') END;
 SELECT CASE WHEN NEW.profile_slot IN ('icon','avatar1','avatar2','avatar3') AND EXISTS(SELECT 1 FROM avatar_requests WHERE account_id=NEW.owner_id AND slot=NEW.profile_slot) AND NOT EXISTS(SELECT 1 FROM legacy_profile_migration x JOIN avatar_requests a ON a.id=x.old_id WHERE x.id=NEW.id AND x.state='staged' AND x.owner_id=NEW.owner_id AND x.slot=NEW.profile_slot AND x.actor_id=NEW.actor_id AND a.account_id=NEW.owner_id AND a.slot=NEW.profile_slot) THEN RAISE(ABORT,'MEDIA_LEGACY_SLOT_PENDING') END;
END;
CREATE TRIGGER legacy_profile_migration_insert BEFORE INSERT ON legacy_profile_migration BEGIN
 SELECT CASE WHEN NEW.state<>'staged' OR NEW.completed_at IS NOT NULL OR NEW.created_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM avatar_requests a JOIN accounts u ON u.id=a.account_id AND u.role='member' AND u.status='active' WHERE a.id=NEW.old_id AND a.account_id=NEW.owner_id AND a.slot=NEW.slot AND a.created_at=NEW.source_created_at AND a.mime=NEW.mime AND length(a.image_data)=NEW.size_bytes AND u.member_id=NEW.member_id)
 OR EXISTS(SELECT 1 FROM publication_jobs WHERE request_id=NEW.old_id AND state IN ('processing','published'))
 THEN RAISE(ABORT,'LEGACY_PROFILE_MIGRATION_INVALID') END;
END;
CREATE TRIGGER legacy_profile_migration_reserve AFTER INSERT ON legacy_profile_migration BEGIN
 INSERT INTO media_requests(id,owner_id,kind,mime,size_bytes,sha256,created_at,expires_at,updated_at,actor_id,profile_slot,profile_member_id,profile_base_sha,profile_proxy_actor,profile_proxy_reason)
 VALUES(NEW.id,NEW.owner_id,CASE NEW.slot WHEN 'icon' THEN 'icon' ELSE 'lookbook' END,NEW.mime,NEW.size_bytes,NEW.sha256,unixepoch(),unixepoch()+2592000,unixepoch(),NEW.actor_id,NEW.slot,NEW.member_id,NEW.base_sha,NEW.actor_id,'Legacy migration; 30-day retention consent confirmed');
END;
CREATE TRIGGER legacy_profile_migration_update BEFORE UPDATE ON legacy_profile_migration BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.old_id<>OLD.old_id OR NEW.owner_id<>OLD.owner_id OR NEW.member_id<>OLD.member_id OR NEW.slot<>OLD.slot OR NEW.actor_id<>OLD.actor_id OR NEW.source_created_at<>OLD.source_created_at OR NEW.mime<>OLD.mime OR NEW.size_bytes<>OLD.size_bytes OR NEW.sha256<>OLD.sha256 OR NEW.base_sha<>OLD.base_sha OR NEW.created_at<>OLD.created_at OR OLD.state<>'staged' OR NEW.state NOT IN ('done','cancelled') OR NEW.completed_at<>unixepoch()
 OR (NEW.state='done' AND (NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM avatar_requests a JOIN accounts u ON u.id=a.account_id AND u.role='member' AND u.status='active' WHERE a.id=NEW.old_id AND a.account_id=NEW.owner_id AND a.slot=NEW.slot AND a.created_at=NEW.source_created_at AND a.mime=NEW.mime AND length(a.image_data)=NEW.size_bytes AND u.member_id=NEW.member_id)
 OR EXISTS(SELECT 1 FROM publication_jobs WHERE request_id=NEW.old_id AND state IN ('processing','published'))
 OR NOT EXISTS(SELECT 1 FROM media_requests WHERE id=NEW.id AND state='reserved' AND revision=1 AND expires_at>unixepoch()+120)))
 OR (NEW.state='cancelled' AND NOT EXISTS(SELECT 1 FROM media_requests WHERE id=NEW.id AND state IN ('abandoned','expired','withdrawn')))
 THEN RAISE(ABORT,'LEGACY_PROFILE_MIGRATION_CONFLICT') END;
END;
CREATE TRIGGER legacy_profile_migration_apply AFTER UPDATE OF state ON legacy_profile_migration WHEN NEW.state='done' BEGIN
 DELETE FROM avatar_requests WHERE id=NEW.old_id AND account_id=NEW.owner_id AND slot=NEW.slot;
 UPDATE media_requests SET state='submitted',revision=revision+1,actor_id=NEW.actor_id,updated_at=unixepoch() WHERE id=NEW.id AND state='reserved' AND revision=1;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM avatar_requests WHERE id=NEW.old_id) OR NOT EXISTS(SELECT 1 FROM media_requests WHERE id=NEW.id AND state='submitted' AND revision=2) THEN RAISE(ABORT,'LEGACY_PROFILE_MIGRATION_CONFLICT') END;
END;
CREATE TRIGGER legacy_profile_migration_submit_guard BEFORE UPDATE OF state ON media_requests WHEN OLD.state='reserved' AND NEW.state='submitted' AND EXISTS(SELECT 1 FROM legacy_profile_migration WHERE id=OLD.id AND state<>'done')
BEGIN SELECT RAISE(ABORT,'LEGACY_PROFILE_MIGRATION_NOT_VERIFIED'); END;
CREATE TRIGGER legacy_profile_migration_cancel AFTER UPDATE OF state ON media_requests WHEN NEW.state IN ('abandoned','expired','withdrawn') AND OLD.state='reserved'
BEGIN UPDATE legacy_profile_migration SET state='cancelled',completed_at=unixepoch() WHERE id=NEW.id AND state='staged'; END;
CREATE TRIGGER legacy_profile_migration_no_delete BEFORE DELETE ON legacy_profile_migration BEGIN SELECT RAISE(ABORT,'LEGACY_PROFILE_MIGRATION_HISTORY'); END;
DROP TRIGGER notify_profile_media_submit;
CREATE TRIGGER notify_profile_media_submit AFTER UPDATE OF state ON media_requests
WHEN OLD.state='reserved' AND NEW.state='submitted' AND NEW.kind IN ('icon','header','lookbook') AND NOT EXISTS(SELECT 1 FROM legacy_profile_migration WHERE id=NEW.id)
BEGIN
 INSERT INTO review_notifications(id,kind,member_id)
 SELECT NEW.id,CASE NEW.kind WHEN 'icon' THEN 'icon' ELSE 'avatar' END,a.member_id
 FROM accounts a WHERE a.id=NEW.owner_id AND a.role='member' AND a.status='active'
 AND a.member_id IS NOT NULL AND (NEW.profile_member_id IS NULL OR NEW.profile_member_id=a.member_id)
 ON CONFLICT(id) DO NOTHING;
END;
