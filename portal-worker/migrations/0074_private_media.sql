-- 0074: durable private image objects, independent of public-request TTL.
-- Metadata only. No arbitrary KV keys, bytes, or public URLs.
CREATE TABLE private_media_objects (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36 AND id NOT GLOB '*[^0-9a-f-]*' AND substr(id,9,1)='-' AND substr(id,14,1)='-' AND substr(id,19,1)='-' AND substr(id,24,1)='-' AND length(replace(id,'-',''))=32),
 owner_id TEXT NOT NULL CHECK(length(owner_id) BETWEEN 1 AND 100 AND owner_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 kind TEXT NOT NULL CHECK(kind IN ('event','event-master','badge','resource','project','content')),
 target_id TEXT NOT NULL CHECK(length(target_id) BETWEEN 1 AND 100 AND target_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','image/webp')),
 size_bytes INTEGER NOT NULL CHECK(typeof(size_bytes)='integer' AND size_bytes BETWEEN 24 AND CASE kind WHEN 'badge' THEN 1048576 ELSE 5242880 END),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
 state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','ready','retired','released')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(typeof(revision)='integer' AND revision>=1),
 actor_id TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 retired_at INTEGER,
 released_at INTEGER,
 CHECK(typeof(created_at)='integer' AND typeof(updated_at)='integer' AND updated_at>=created_at),
 CHECK((state IN ('retired','released'))=(retired_at IS NOT NULL)),
 CHECK((state='released')=(released_at IS NOT NULL)),
 CHECK(retired_at IS NULL OR (typeof(retired_at)='integer' AND retired_at BETWEEN created_at AND updated_at)),
 CHECK(released_at IS NULL OR (typeof(released_at)='integer' AND released_at BETWEEN retired_at AND updated_at))
);
CREATE INDEX private_media_capacity_index ON private_media_objects(size_bytes) WHERE released_at IS NULL;
CREATE INDEX private_media_target_index ON private_media_objects(kind,target_id,state);
-- At most one unresolved upload per target. A ready replacement may coexist
-- with a current object; caller must commit domain references before retiring.
CREATE UNIQUE INDEX private_media_reserved_target ON private_media_objects(kind,target_id) WHERE state='reserved';
CREATE TABLE private_media_history (
 object_id TEXT NOT NULL REFERENCES private_media_objects(id),
 revision INTEGER NOT NULL,
 state TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 at INTEGER NOT NULL,
 PRIMARY KEY(object_id,revision)
);
-- References are explicit, immutable bindings, attached/removed by domain
-- transactions in later E3/E4. Multiple references are allowed for shared images.
CREATE TABLE private_media_refs (
 object_id TEXT NOT NULL REFERENCES private_media_objects(id),
 ref_kind TEXT NOT NULL CHECK(ref_kind IN ('event','event-master','event-master-job','badge','resource','project','content')),
 ref_id TEXT NOT NULL CHECK(length(ref_id) BETWEEN 1 AND 100 AND ref_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 PRIMARY KEY(ref_kind,ref_id),
 UNIQUE(object_id,ref_kind,ref_id)
);
CREATE INDEX private_media_refs_object ON private_media_refs(object_id);
CREATE VIEW private_media_capacity AS SELECT COALESCE(SUM(size_bytes),0) AS reserved_bytes,COUNT(*) AS reserved_count FROM private_media_objects WHERE released_at IS NULL;
-- Keep existing media_capacity semantics for legacy dashboards/tests; use new
-- combined view in the atomic guards. Both kinds count deletion-pending objects.
CREATE VIEW media_total_capacity AS SELECT t.reserved_bytes+p.reserved_bytes AS reserved_bytes,t.reserved_count+p.reserved_count AS reserved_count,p.reserved_bytes AS private_bytes,p.reserved_count AS private_count FROM media_capacity t CROSS JOIN private_media_capacity p;
CREATE TRIGGER private_media_insert_guard BEFORE INSERT ON private_media_objects BEGIN
 SELECT CASE WHEN NEW.state<>'reserved' OR NEW.revision<>1 OR NEW.actor_id<>NEW.owner_id OR NEW.created_at<>unixepoch() OR NEW.updated_at<>NEW.created_at OR NEW.retired_at IS NOT NULL OR NEW.released_at IS NOT NULL THEN RAISE(ABORT,'PRIVATE_MEDIA_INVALID_RESERVATION') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND (role='admin' OR (role='member' AND NEW.kind IN ('event','content')))) THEN RAISE(ABORT,'PRIVATE_MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN (SELECT private_bytes FROM media_total_capacity)>157286400-NEW.size_bytes THEN RAISE(ABORT,'PRIVATE_MEDIA_STORAGE_LIMIT') END;
 SELECT CASE WHEN (SELECT reserved_bytes FROM media_total_capacity)>786432000-NEW.size_bytes THEN RAISE(ABORT,'MEDIA_STORAGE_LIMIT') END;
 SELECT CASE WHEN (SELECT COUNT(*) FROM private_media_objects WHERE owner_id=NEW.owner_id AND state='reserved')>=10 THEN RAISE(ABORT,'PRIVATE_MEDIA_PENDING_LIMIT') END;
END;
CREATE TRIGGER private_media_update_guard BEFORE UPDATE ON private_media_objects BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.owner_id IS NOT OLD.owner_id OR NEW.kind IS NOT OLD.kind OR NEW.target_id IS NOT OLD.target_id OR NEW.mime IS NOT OLD.mime OR NEW.size_bytes IS NOT OLD.size_bytes OR NEW.sha256 IS NOT OLD.sha256 OR NEW.created_at IS NOT OLD.created_at OR NEW.revision<>OLD.revision+1 OR NEW.updated_at<>unixepoch() OR NEW.updated_at<OLD.updated_at THEN RAISE(ABORT,'PRIVATE_MEDIA_IMMUTABLE_OR_STALE') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND (role='admin' OR (role='member' AND id=OLD.owner_id AND OLD.kind IN ('event','content')))) THEN RAISE(ABORT,'PRIVATE_MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN NOT (
  (OLD.state='reserved' AND NEW.state='ready' AND NEW.actor_id=OLD.owner_id AND NEW.retired_at IS NULL AND NEW.released_at IS NULL)
  OR (OLD.state='ready' AND NEW.state='retired' AND NEW.retired_at=NEW.updated_at AND NEW.released_at IS NULL AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
  OR (OLD.state='retired' AND NEW.state='released' AND NEW.retired_at IS OLD.retired_at AND NEW.released_at=NEW.updated_at AND NEW.updated_at>=OLD.retired_at+120 AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND role='admin') AND NOT EXISTS(SELECT 1 FROM private_media_refs WHERE object_id=OLD.id))
 ) THEN RAISE(ABORT,'PRIVATE_MEDIA_TRANSITION') END;
END;
-- Do not auto-retire a reserved object: a timed-out KV PUT may still land.
-- It stays charged until an explicitly reconciled recovery workflow exists.
CREATE TRIGGER private_media_no_delete BEFORE DELETE ON private_media_objects BEGIN SELECT RAISE(ABORT,'PRIVATE_MEDIA_HISTORY_REQUIRED'); END;
CREATE TRIGGER private_media_history_insert AFTER INSERT ON private_media_objects BEGIN INSERT INTO private_media_history VALUES(NEW.id,NEW.revision,NEW.state,NEW.actor_id,NEW.updated_at); END;
CREATE TRIGGER private_media_history_update AFTER UPDATE ON private_media_objects BEGIN INSERT INTO private_media_history VALUES(NEW.id,NEW.revision,NEW.state,NEW.actor_id,NEW.updated_at); END;
CREATE TRIGGER private_media_history_no_update BEFORE UPDATE ON private_media_history BEGIN SELECT RAISE(ABORT,'PRIVATE_MEDIA_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER private_media_history_no_delete BEFORE DELETE ON private_media_history BEGIN SELECT RAISE(ABORT,'PRIVATE_MEDIA_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER private_media_ref_insert BEFORE INSERT ON private_media_refs BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM private_media_objects o WHERE o.id=NEW.object_id AND o.state='ready' AND ((o.kind=NEW.ref_kind AND o.target_id=NEW.ref_id) OR (o.kind='event-master' AND NEW.ref_kind='event-master-job'))) THEN RAISE(ABORT,'PRIVATE_MEDIA_REF_INVALID') END;
END;
CREATE TRIGGER private_media_ref_no_update BEFORE UPDATE ON private_media_refs BEGIN SELECT RAISE(ABORT,'PRIVATE_MEDIA_REF_REPLACE_REQUIRED'); END;
DROP TRIGGER media_request_insert_guard;
CREATE TRIGGER media_request_insert_guard BEFORE INSERT ON media_requests BEGIN
 SELECT CASE WHEN NEW.state<>'reserved' OR NEW.revision<>1 OR NEW.actor_id IS NOT NEW.owner_id OR NEW.terminal_at IS NOT NULL OR NEW.released_at IS NOT NULL OR NEW.created_at<>unixepoch() OR NEW.updated_at<>NEW.created_at THEN RAISE(ABORT,'MEDIA_INVALID_RESERVATION') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts a WHERE a.id=NEW.owner_id AND a.status='active' AND (a.role='admin' OR (a.role='member' AND NEW.kind IN ('icon','header','lookbook','content','event')))) THEN RAISE(ABORT,'MEDIA_FORBIDDEN') END;
 SELECT CASE WHEN (SELECT COUNT(*) FROM media_requests WHERE owner_id=NEW.owner_id AND released_at IS NULL)>=10 THEN RAISE(ABORT,'MEDIA_MEMBER_LIMIT') END;
 SELECT CASE WHEN (SELECT reserved_bytes FROM media_total_capacity)>786432000-NEW.size_bytes THEN RAISE(ABORT,'MEDIA_STORAGE_LIMIT') END;
END;
