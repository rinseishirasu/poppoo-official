-- 0071: additive private media metadata. No image bytes, arbitrary paths, or keys.
-- All user-facing routes must derive account IDs from authenticated sessions.
CREATE TABLE media_requests (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36 AND id NOT GLOB '*[^0-9a-f-]*' AND substr(id,9,1)='-' AND substr(id,14,1)='-' AND substr(id,19,1)='-' AND substr(id,24,1)='-' AND length(replace(id,'-',''))=32),
 owner_id TEXT NOT NULL CHECK(length(owner_id) BETWEEN 1 AND 100 AND owner_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 kind TEXT NOT NULL CHECK(kind IN ('icon','header','lookbook','content','event','project','banner','badge')),
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
 size_bytes INTEGER NOT NULL CHECK(typeof(size_bytes)='integer' AND size_bytes BETWEEN 24 AND CASE kind WHEN 'icon' THEN 2097152 WHEN 'badge' THEN 1048576 ELSE 5242880 END),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
 state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','submitted','processing','published','withdrawn','rejected','expired','abandoned')),
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at=created_at+2592000),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 terminal_at INTEGER,
 released_at INTEGER,
 release_method TEXT CHECK(release_method IN ('deleted','ttl')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(typeof(revision)='integer' AND revision>=1),
 actor_id TEXT,
 CHECK(typeof(created_at)='integer' AND typeof(updated_at)='integer' AND updated_at>=created_at),
 CHECK((state IN ('published','withdrawn','rejected','expired','abandoned'))=(terminal_at IS NOT NULL)),
 CHECK(terminal_at IS NULL OR (typeof(terminal_at)='integer' AND terminal_at BETWEEN created_at AND updated_at)),
 CHECK((released_at IS NULL)=(release_method IS NULL)),
 CHECK(released_at IS NULL OR (typeof(released_at)='integer' AND terminal_at IS NOT NULL AND released_at BETWEEN terminal_at AND updated_at))
);
-- IDs deliberately remain reserved forever; owner/actor are historical snapshots,
-- not foreign keys to accounts, so account removal never deletes media history.
CREATE INDEX media_requests_reserved_owner ON media_requests(owner_id,size_bytes) WHERE released_at IS NULL;
CREATE INDEX media_requests_state_expiry ON media_requests(state,expires_at,id);
CREATE TABLE media_request_history (
 request_id TEXT NOT NULL REFERENCES media_requests(id),
 revision INTEGER NOT NULL,
 state TEXT NOT NULL,
 actor_id TEXT,
 at INTEGER NOT NULL,
 release_method TEXT,
 PRIMARY KEY(request_id,revision)
);
CREATE VIEW media_capacity AS
 SELECT COALESCE(SUM(size_bytes),0) AS reserved_bytes,COUNT(*) AS reserved_count FROM media_requests WHERE released_at IS NULL;
CREATE TRIGGER media_request_insert_guard BEFORE INSERT ON media_requests BEGIN
 SELECT CASE WHEN NEW.state<>'reserved' OR NEW.revision<>1 OR NEW.actor_id IS NOT NEW.owner_id OR NEW.terminal_at IS NOT NULL OR NEW.released_at IS NOT NULL OR NEW.created_at<>unixepoch() OR NEW.updated_at<>NEW.created_at THEN RAISE(ABORT,'MEDIA_INVALID_RESERVATION') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.owner_id AND a.status='active' AND (a.role='admin' OR (a.role='member' AND NEW.kind IN ('icon','header','lookbook','content','event')))) THEN RAISE(ABORT,'MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN (SELECT COUNT(*) FROM media_requests WHERE owner_id=NEW.owner_id AND released_at IS NULL)>=10 THEN RAISE(ABORT,'MEDIA_MEMBER_LIMIT') END;
 SELECT CASE WHEN (SELECT reserved_bytes FROM media_capacity)>786432000-NEW.size_bytes THEN RAISE(ABORT,'MEDIA_STORAGE_LIMIT') END;
END;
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
  (OLD.state='reserved' AND NEW.state='submitted' AND NEW.actor_id=OLD.owner_id AND NEW.updated_at<OLD.expires_at AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.owner_id AND status='active')) OR
  (OLD.state IN ('reserved','submitted') AND NEW.state='withdrawn' AND NEW.actor_id=OLD.owner_id AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.owner_id AND status='active')) OR
  (OLD.state IN ('reserved','submitted') AND NEW.state='expired' AND NEW.updated_at>=OLD.expires_at AND NEW.actor_id IS NULL) OR
  (OLD.state='reserved' AND NEW.state='abandoned' AND NEW.actor_id IS NULL AND NEW.updated_at>=OLD.created_at+120) OR
  (OLD.state='submitted' AND NEW.state IN ('processing','rejected') AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND (NEW.state='rejected' OR (NEW.updated_at<OLD.expires_at AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.owner_id AND status='active')))) OR
  (OLD.state='processing' AND NEW.state IN ('published','submitted','abandoned') AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND (NEW.state<>'submitted' OR NEW.updated_at<OLD.expires_at))
 ) THEN RAISE(ABORT,'MEDIA_INVALID_TRANSITION') END;
END;
CREATE TRIGGER media_request_no_delete BEFORE DELETE ON media_requests BEGIN SELECT RAISE(ABORT,'MEDIA_HISTORY_REQUIRED'); END;
CREATE TRIGGER media_request_history_insert AFTER INSERT ON media_requests BEGIN
 INSERT INTO media_request_history VALUES(NEW.id,NEW.revision,NEW.state,NEW.actor_id,NEW.updated_at,NEW.release_method);
END;
CREATE TRIGGER media_request_history_update AFTER UPDATE ON media_requests BEGIN
 INSERT INTO media_request_history VALUES(NEW.id,NEW.revision,NEW.state,NEW.actor_id,NEW.updated_at,NEW.release_method);
END;
CREATE TRIGGER media_history_no_update BEFORE UPDATE ON media_request_history BEGIN SELECT RAISE(ABORT,'MEDIA_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER media_history_no_delete BEFORE DELETE ON media_request_history BEGIN SELECT RAISE(ABORT,'MEDIA_HISTORY_IMMUTABLE'); END;
