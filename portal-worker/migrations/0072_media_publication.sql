-- 0072: durable media publication journal; no image payloads or secrets.
CREATE TABLE media_publication_jobs (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36 AND id NOT GLOB '*[^0-9a-f-]*' AND substr(id,9,1)='-' AND substr(id,14,1)='-' AND substr(id,19,1)='-' AND substr(id,24,1)='-' AND length(replace(id,'-',''))=32),
 request_id TEXT NOT NULL REFERENCES media_requests(id),
 request_revision INTEGER NOT NULL CHECK(typeof(request_revision)='integer' AND request_revision>=1),
 member_id TEXT NOT NULL CHECK(length(member_id) BETWEEN 1 AND 100 AND member_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 actor_id TEXT NOT NULL,
 last_actor_id TEXT NOT NULL,
 dataset_sha TEXT NOT NULL CHECK(length(dataset_sha)=40 AND dataset_sha NOT GLOB '*[^0-9a-f]*'),
 state TEXT NOT NULL DEFAULT 'preparing' CHECK(state IN ('preparing','prepared','pushing','published','failed')),
 base_sha TEXT CHECK(length(base_sha)=40 AND base_sha NOT GLOB '*[^0-9a-f]*'),
 commit_sha TEXT CHECK(length(commit_sha)=40 AND commit_sha NOT GLOB '*[^0-9a-f]*'),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(typeof(revision)='integer' AND revision>=1),
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK((base_sha IS NULL)=(commit_sha IS NULL)),
 CHECK(state NOT IN ('prepared','pushing','published') OR commit_sha IS NOT NULL),
 CHECK(updated_at>=created_at)
);
CREATE UNIQUE INDEX media_publication_open ON media_publication_jobs(request_id) WHERE state IN ('preparing','prepared','pushing');
CREATE TABLE media_publication_history(
 job_id TEXT NOT NULL REFERENCES media_publication_jobs(id),
 revision INTEGER NOT NULL,
 state TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 commit_sha TEXT,
 at INTEGER NOT NULL,
 PRIMARY KEY(job_id,revision)
);
CREATE TRIGGER media_publication_insert_guard BEFORE INSERT ON media_publication_jobs BEGIN
 SELECT CASE WHEN NEW.state<>'preparing' OR NEW.revision<>1 OR NEW.base_sha IS NOT NULL OR NEW.commit_sha IS NOT NULL OR NEW.last_actor_id<>NEW.actor_id OR NEW.created_at<>unixepoch() OR NEW.updated_at<>NEW.created_at OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') OR NOT EXISTS(SELECT 1 FROM media_requests r JOIN accounts a ON a.id=r.owner_id WHERE r.id=NEW.request_id AND r.revision=NEW.request_revision AND r.kind='header' AND r.state='submitted' AND r.expires_at>unixepoch()+120 AND a.role='member' AND a.status='active' AND a.member_id=NEW.member_id) THEN RAISE(ABORT,'MEDIA_APPROVAL_CONFLICT') END;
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
CREATE TRIGGER media_publication_request_guard BEFORE UPDATE OF state ON media_requests WHEN NEW.state<>OLD.state AND OLD.kind='header' BEGIN
 SELECT CASE WHEN NEW.state='processing' AND NOT EXISTS(SELECT 1 FROM media_publication_jobs WHERE request_id=OLD.id AND request_revision=OLD.revision AND state='preparing' AND actor_id=NEW.actor_id) THEN RAISE(ABORT,'MEDIA_JOB_REQUIRED') END;
 SELECT CASE WHEN OLD.state='processing' AND NOT EXISTS(SELECT 1 FROM media_publication_jobs WHERE request_id=OLD.id AND request_revision=OLD.revision-1 AND last_actor_id=NEW.actor_id AND ((NEW.state='published' AND state='published') OR (NEW.state IN ('submitted','abandoned') AND state='failed'))) THEN RAISE(ABORT,'MEDIA_JOB_REQUIRED') END;
END;
CREATE TRIGGER media_publication_insert AFTER INSERT ON media_publication_jobs BEGIN
 UPDATE media_requests SET state='processing',actor_id=NEW.actor_id,revision=revision+1,updated_at=unixepoch() WHERE id=NEW.request_id AND revision=NEW.request_revision AND state='submitted';
 INSERT INTO media_publication_history VALUES(NEW.id,NEW.revision,NEW.state,NEW.last_actor_id,NEW.commit_sha,NEW.updated_at);
END;
CREATE TRIGGER media_publication_update AFTER UPDATE ON media_publication_jobs BEGIN
 UPDATE media_requests SET state=CASE WHEN NEW.state='published' THEN 'published' WHEN expires_at>unixepoch() THEN 'submitted' ELSE 'abandoned' END, actor_id=NEW.last_actor_id,revision=revision+1,updated_at=unixepoch(),terminal_at=CASE WHEN NEW.state='published' OR expires_at<=unixepoch() THEN unixepoch() ELSE NULL END WHERE id=NEW.request_id AND revision=NEW.request_revision+1 AND state='processing' AND NEW.state IN ('published','failed');
 INSERT INTO media_publication_history VALUES(NEW.id,NEW.revision,NEW.state,NEW.last_actor_id,NEW.commit_sha,NEW.updated_at);
END;
CREATE TRIGGER media_publication_no_delete BEFORE DELETE ON media_publication_jobs BEGIN SELECT RAISE(ABORT,'MEDIA_JOB_HISTORY_REQUIRED'); END;
CREATE TRIGGER media_publication_history_no_update BEFORE UPDATE ON media_publication_history BEGIN SELECT RAISE(ABORT,'MEDIA_JOB_HISTORY_IMMUTABLE'); END;
CREATE TRIGGER media_publication_history_no_delete BEFORE DELETE ON media_publication_history BEGIN SELECT RAISE(ABORT,'MEDIA_JOB_HISTORY_IMMUTABLE'); END;
