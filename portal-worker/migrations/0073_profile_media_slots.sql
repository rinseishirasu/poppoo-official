-- 0073: immutable profile slot/target snapshot, additive; preserve 0071/0072 rows.
ALTER TABLE media_requests ADD COLUMN profile_slot TEXT CHECK(profile_slot IS NULL OR (kind='header' AND profile_slot='header') OR (kind='icon' AND profile_slot='icon') OR (kind='lookbook' AND profile_slot IN ('avatar1','avatar2','avatar3')));
ALTER TABLE media_requests ADD COLUMN profile_member_id TEXT CHECK(profile_member_id IS NULL OR (length(profile_member_id) BETWEEN 1 AND 100 AND profile_member_id NOT GLOB '*[^A-Za-z0-9_-]*'));
ALTER TABLE media_requests ADD COLUMN profile_base_sha TEXT CHECK(profile_base_sha IS NULL OR (length(profile_base_sha)=64 AND profile_base_sha NOT GLOB '*[^0-9a-f]*'));
-- Legacy header rows use effective header slot. No silent deduplication.
CREATE UNIQUE INDEX media_profile_open_slot ON media_requests(owner_id,COALESCE(profile_slot,'header')) WHERE kind IN ('icon','header','lookbook') AND state IN ('reserved','submitted','processing');
CREATE TRIGGER media_profile_target_insert BEFORE INSERT ON media_requests BEGIN
 SELECT CASE WHEN NOT (
  (NEW.profile_slot IS NULL AND NEW.profile_member_id IS NULL AND NEW.profile_base_sha IS NULL AND NEW.kind NOT IN ('icon','lookbook'))
  OR (NEW.kind IN ('header','icon','lookbook') AND NEW.profile_slot IS NOT NULL AND NEW.profile_member_id IS NOT NULL AND NEW.profile_base_sha IS NOT NULL AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.owner_id AND status='active' AND role='member' AND member_id=NEW.profile_member_id))
 ) THEN RAISE(ABORT,'MEDIA_PROFILE_TARGET_REQUIRED') END;
 SELECT CASE WHEN NEW.profile_slot IN ('icon','avatar1','avatar2','avatar3') AND EXISTS(SELECT 1 FROM avatar_requests WHERE account_id=NEW.owner_id AND slot=NEW.profile_slot) THEN RAISE(ABORT,'MEDIA_LEGACY_SLOT_PENDING') END;
END;
CREATE TRIGGER media_profile_target_immutable BEFORE UPDATE ON media_requests WHEN NEW.profile_slot IS NOT OLD.profile_slot OR NEW.profile_member_id IS NOT OLD.profile_member_id OR NEW.profile_base_sha IS NOT OLD.profile_base_sha BEGIN SELECT RAISE(ABORT,'MEDIA_PROFILE_TARGET_IMMUTABLE'); END;
-- Existing legacy requests remain readable and reviewable. Do not create/replace
-- a legacy request for a slot with an active new request.
CREATE TRIGGER media_profile_legacy_insert_guard BEFORE INSERT ON avatar_requests WHEN EXISTS(SELECT 1 FROM media_requests WHERE owner_id=NEW.account_id AND profile_slot=NEW.slot AND state IN ('reserved','submitted','processing')) BEGIN SELECT RAISE(ABORT,'MEDIA_PROFILE_SLOT_PENDING'); END;
CREATE TRIGGER media_profile_legacy_update_guard BEFORE UPDATE ON avatar_requests WHEN EXISTS(SELECT 1 FROM media_requests WHERE owner_id=NEW.account_id AND profile_slot=NEW.slot AND state IN ('reserved','submitted','processing')) BEGIN SELECT RAISE(ABORT,'MEDIA_PROFILE_SLOT_PENDING'); END;
DROP TRIGGER media_publication_insert_guard;
DROP TRIGGER media_publication_update_guard;
DROP TRIGGER media_publication_request_guard;
CREATE TRIGGER media_publication_insert_guard BEFORE INSERT ON media_publication_jobs BEGIN
 SELECT CASE WHEN NEW.state<>'preparing' OR NEW.revision<>1 OR NEW.base_sha IS NOT NULL OR NEW.commit_sha IS NOT NULL OR NEW.last_actor_id<>NEW.actor_id OR NEW.created_at<>unixepoch() OR NEW.updated_at<>NEW.created_at OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') OR NOT EXISTS(SELECT 1 FROM media_requests r JOIN accounts a ON a.id=r.owner_id WHERE r.id=NEW.request_id AND r.revision=NEW.request_revision AND r.kind IN ('header','icon','lookbook') AND (r.profile_member_id=NEW.member_id OR (r.kind='header' AND r.profile_slot IS NULL AND r.profile_member_id IS NULL)) AND r.state='submitted' AND r.expires_at>unixepoch()+120 AND a.role='member' AND a.status='active' AND a.member_id=NEW.member_id) THEN RAISE(ABORT,'MEDIA_APPROVAL_CONFLICT') END;
END;
CREATE TRIGGER media_publication_update_guard BEFORE UPDATE ON media_publication_jobs BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.request_id IS NOT OLD.request_id OR NEW.request_revision IS NOT OLD.request_revision OR NEW.member_id IS NOT OLD.member_id OR NEW.actor_id IS NOT OLD.actor_id OR NEW.dataset_sha IS NOT OLD.dataset_sha OR NEW.created_at IS NOT OLD.created_at OR NEW.updated_at<>unixepoch() OR NEW.updated_at<OLD.updated_at OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.last_actor_id AND role='admin' AND status='active') OR NOT EXISTS(SELECT 1 FROM media_requests WHERE id=OLD.request_id AND state='processing' AND revision=OLD.request_revision+1) THEN RAISE(ABORT,'MEDIA_JOB_CONFLICT') END;
 SELECT CASE WHEN NOT (
 (OLD.state='preparing' AND NEW.state='prepared' AND NEW.last_actor_id=OLD.actor_id AND NEW.commit_sha IS NOT NULL AND NEW.base_sha<>NEW.commit_sha) OR
 (OLD.state IN ('preparing','prepared') AND NEW.state='failed' AND NEW.commit_sha IS OLD.commit_sha AND NEW.base_sha IS OLD.base_sha) OR
 (OLD.state='prepared' AND NEW.state='pushing' AND NEW.last_actor_id=OLD.actor_id AND NEW.commit_sha IS OLD.commit_sha AND NEW.base_sha IS OLD.base_sha AND EXISTS(SELECT 1 FROM media_requests r JOIN accounts a ON a.id=r.owner_id WHERE r.id=OLD.request_id AND r.expires_at>unixepoch()+120 AND a.status='active' AND a.role='member' AND a.member_id=OLD.member_id)) OR
 (OLD.state='pushing' AND NEW.state='published' AND NEW.commit_sha IS OLD.commit_sha AND NEW.base_sha IS OLD.base_sha)
 ) THEN RAISE(ABORT,'MEDIA_JOB_TRANSITION') END;
END;
CREATE TRIGGER media_publication_request_guard BEFORE UPDATE OF state ON media_requests WHEN NEW.state<>OLD.state AND OLD.kind IN ('header','icon','lookbook') BEGIN
 SELECT CASE WHEN NEW.state='processing' AND NOT EXISTS(SELECT 1 FROM media_publication_jobs WHERE request_id=OLD.id AND request_revision=OLD.revision AND state='preparing' AND actor_id=NEW.actor_id) THEN RAISE(ABORT,'MEDIA_JOB_REQUIRED') END;
 SELECT CASE WHEN OLD.state='processing' AND NOT EXISTS(SELECT 1 FROM media_publication_jobs WHERE request_id=OLD.id AND request_revision=OLD.revision-1 AND last_actor_id=NEW.actor_id AND ((NEW.state='published' AND state='published') OR (NEW.state IN ('submitted','abandoned') AND state='failed'))) THEN RAISE(ABORT,'MEDIA_JOB_REQUIRED') END;
END;
