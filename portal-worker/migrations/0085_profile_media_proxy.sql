-- MM-E5c2. Preserve the member owner and all existing slot/approval guards.
ALTER TABLE media_requests ADD COLUMN profile_proxy_actor TEXT;
ALTER TABLE media_requests ADD COLUMN profile_proxy_reason TEXT;
CREATE TRIGGER media_proxy_insert_guard BEFORE INSERT ON media_requests
WHEN NEW.profile_proxy_actor IS NOT NULL OR NEW.profile_proxy_reason IS NOT NULL
BEGIN
 SELECT CASE WHEN NEW.kind NOT IN ('icon','header','lookbook') OR NEW.profile_slot IS NULL OR NEW.profile_member_id IS NULL OR NEW.profile_proxy_actor IS NULL OR NEW.actor_id IS NOT NEW.profile_proxy_actor OR NEW.owner_id=NEW.profile_proxy_actor OR NEW.profile_proxy_reason IS NULL OR length(trim(NEW.profile_proxy_reason)) NOT BETWEEN 1 AND 300 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.profile_proxy_actor AND role='admin' AND status='active')
 THEN RAISE(ABORT,'MEDIA_PROXY_INVALID') END;
END;
CREATE TRIGGER media_proxy_immutable BEFORE UPDATE ON media_requests
WHEN NEW.profile_proxy_actor IS NOT OLD.profile_proxy_actor OR NEW.profile_proxy_reason IS NOT OLD.profile_proxy_reason
BEGIN SELECT RAISE(ABORT,'MEDIA_PROXY_IMMUTABLE'); END;
DROP TRIGGER media_request_insert_guard;
CREATE TRIGGER media_request_insert_guard BEFORE INSERT ON media_requests BEGIN
 SELECT CASE WHEN NEW.state<>'reserved' OR NEW.revision<>1 OR NEW.actor_id IS NOT COALESCE(NEW.profile_proxy_actor,NEW.owner_id) OR NEW.terminal_at IS NOT NULL OR NEW.released_at IS NOT NULL OR NEW.created_at<>unixepoch() OR NEW.updated_at<>NEW.created_at THEN RAISE(ABORT,'MEDIA_INVALID_RESERVATION') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.owner_id AND a.status='active' AND (a.role='admin' OR (a.role='member' AND NEW.kind IN ('icon','header','lookbook','content','event')))) THEN RAISE(ABORT,'MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN (SELECT COUNT(*) FROM media_requests WHERE owner_id=NEW.owner_id AND released_at IS NULL)>=10 THEN RAISE(ABORT,'MEDIA_MEMBER_LIMIT') END;
 SELECT CASE WHEN (SELECT reserved_bytes FROM media_total_capacity)>786432000-NEW.size_bytes THEN RAISE(ABORT,'MEDIA_STORAGE_LIMIT') END;
END;
DROP TRIGGER media_request_update_guard;
CREATE TRIGGER media_request_update_guard BEFORE UPDATE ON media_requests BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.owner_id IS NOT OLD.owner_id OR NEW.kind IS NOT OLD.kind OR NEW.mime IS NOT OLD.mime OR NEW.size_bytes IS NOT OLD.size_bytes OR NEW.sha256 IS NOT OLD.sha256 OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at OR NEW.revision<>OLD.revision+1 OR NEW.updated_at<>unixepoch() OR NEW.updated_at<OLD.updated_at OR OLD.released_at IS NOT NULL THEN RAISE(ABORT,'MEDIA_IMMUTABLE_OR_STALE') END;
 SELECT CASE WHEN NEW.state=OLD.state AND NOT (
   OLD.terminal_at IS NOT NULL AND NEW.terminal_at IS OLD.terminal_at AND NEW.released_at=NEW.updated_at AND NEW.released_at IS NOT NULL AND
   ((NEW.release_method='deleted' AND NEW.updated_at>=OLD.terminal_at+120) OR (NEW.release_method='ttl' AND NEW.updated_at>=OLD.expires_at+120)) AND
   (NEW.actor_id IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active'))
 ) THEN RAISE(ABORT,'MEDIA_INVALID_RELEASE') END;
 SELECT CASE WHEN NEW.state<>OLD.state AND (NEW.released_at IS NOT NULL OR NEW.release_method IS NOT NULL OR OLD.terminal_at IS NOT NULL OR
  (NEW.state IN ('published','withdrawn','rejected','expired','abandoned') AND NEW.terminal_at IS NOT NEW.updated_at)) THEN RAISE(ABORT,'MEDIA_INVALID_TERMINAL') END;
 SELECT CASE WHEN NEW.state<>OLD.state AND NOT (
  (OLD.state='reserved' AND NEW.state='submitted' AND NEW.actor_id=COALESCE(OLD.profile_proxy_actor,OLD.owner_id) AND NEW.updated_at<OLD.expires_at AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.owner_id AND status='active' AND (OLD.profile_member_id IS NULL OR (role='member' AND member_id=OLD.profile_member_id))) AND (OLD.profile_proxy_actor IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=OLD.profile_proxy_actor AND role='admin' AND status='active'))) OR
  (OLD.state IN ('reserved','submitted') AND NEW.state='withdrawn' AND NEW.actor_id=OLD.owner_id AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.owner_id AND status='active')) OR
  (OLD.state IN ('reserved','submitted') AND NEW.state='expired' AND NEW.updated_at>=OLD.expires_at AND NEW.actor_id IS NULL) OR
  (OLD.state='reserved' AND NEW.state='abandoned' AND NEW.actor_id IS NULL AND NEW.updated_at>=OLD.created_at+120) OR
  (OLD.state='submitted' AND NEW.state IN ('processing','rejected') AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND (NEW.state='rejected' OR (NEW.updated_at<OLD.expires_at AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.owner_id AND status='active')))) OR
  (OLD.state='processing' AND NEW.state IN ('published','submitted','abandoned') AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND (NEW.state<>'submitted' OR NEW.updated_at<OLD.expires_at))
 ) THEN RAISE(ABORT,'MEDIA_INVALID_TRANSITION') END;
END;
