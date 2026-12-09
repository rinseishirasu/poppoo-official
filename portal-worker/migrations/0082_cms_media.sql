-- MM-E4c1: CMS image staging and independent durable publication jobs.
CREATE TABLE cms_media_bindings (
 request_id TEXT PRIMARY KEY REFERENCES media_requests(id),
 folder TEXT NOT NULL CHECK(folder IN ('talents','news','home','common')),
 actor_id TEXT NOT NULL,
 path TEXT NOT NULL UNIQUE,
 created_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TRIGGER cms_media_bind_guard BEFORE INSERT ON cms_media_bindings BEGIN
 SELECT CASE WHEN NEW.created_at<>unixepoch() OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM media_requests r WHERE r.id=NEW.request_id AND r.owner_id=NEW.actor_id AND r.kind='banner' AND r.state='reserved' AND r.expires_at>unixepoch() AND NEW.path='assets/images/'||NEW.folder||'/'||r.id||'.'||CASE r.mime WHEN 'image/png' THEN 'png' WHEN 'image/jpeg' THEN 'jpg' ELSE 'webp' END)
 THEN RAISE(ABORT,'CMS_MEDIA_BIND_INVALID') END;
END;
CREATE TRIGGER cms_media_binding_no_update BEFORE UPDATE ON cms_media_bindings BEGIN SELECT RAISE(ABORT,'CMS_MEDIA_HISTORY_REQUIRED'); END;
CREATE TRIGGER cms_media_binding_no_delete BEFORE DELETE ON cms_media_bindings BEGIN SELECT RAISE(ABORT,'CMS_MEDIA_HISTORY_REQUIRED'); END;
CREATE TABLE cms_media_jobs (
 id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL REFERENCES cms_media_bindings(request_id),
 request_revision INTEGER NOT NULL,
 actor_id TEXT NOT NULL,
 last_actor_id TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'preparing' CHECK(state IN ('preparing','prepared','pushing','published','failed')),
 base_sha TEXT,
 commit_sha TEXT,
 revision INTEGER NOT NULL DEFAULT 1,
 updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
 CHECK(base_sha IS NULL OR (length(base_sha)=40 AND base_sha NOT GLOB '*[^0-9a-f]*')),
 CHECK(commit_sha IS NULL OR (length(commit_sha)=40 AND commit_sha NOT GLOB '*[^0-9a-f]*')),
 CHECK((base_sha IS NULL)=(commit_sha IS NULL)),
 CHECK(base_sha IS NULL OR base_sha<>commit_sha),
 CHECK(state NOT IN ('prepared','pushing','published') OR commit_sha IS NOT NULL)
);
CREATE UNIQUE INDEX cms_media_single_job ON cms_media_jobs(request_id) WHERE state<>'failed';
CREATE TRIGGER cms_media_job_insert BEFORE INSERT ON cms_media_jobs BEGIN
 SELECT CASE WHEN NEW.state<>'preparing' OR NEW.revision<>1 OR NEW.base_sha IS NOT NULL OR NEW.actor_id<>NEW.last_actor_id OR NEW.updated_at<>unixepoch() OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM media_requests r JOIN cms_media_bindings b ON b.request_id=r.id JOIN accounts a ON a.id=r.owner_id WHERE r.id=NEW.request_id AND r.kind='banner' AND r.revision=NEW.request_revision AND r.state='submitted' AND r.expires_at>unixepoch()+120 AND a.role='admin' AND a.status='active')
 THEN RAISE(ABORT,'CMS_MEDIA_JOB_CONFLICT') END;
END;
CREATE TRIGGER cms_media_job_start AFTER INSERT ON cms_media_jobs BEGIN
 UPDATE media_requests SET state='processing',revision=revision+1,actor_id=NEW.actor_id,updated_at=unixepoch() WHERE id=NEW.request_id AND state='submitted' AND revision=NEW.request_revision;
END;
CREATE TRIGGER cms_media_job_update BEFORE UPDATE ON cms_media_jobs BEGIN
 SELECT CASE WHEN NEW.id IS NOT OLD.id OR NEW.request_id IS NOT OLD.request_id OR NEW.request_revision<>OLD.request_revision OR NEW.actor_id<>OLD.actor_id OR NEW.revision<>OLD.revision+1 OR NEW.updated_at<>unixepoch() OR NEW.updated_at<OLD.updated_at
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.last_actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM media_requests WHERE id=OLD.request_id AND state='processing' AND revision=OLD.request_revision+1)
 OR NOT (
 (OLD.state='preparing' AND NEW.state='prepared' AND NEW.last_actor_id=OLD.actor_id AND NEW.commit_sha IS NOT NULL)
 OR (OLD.state='prepared' AND NEW.state='pushing' AND NEW.last_actor_id=OLD.actor_id AND NEW.base_sha IS OLD.base_sha AND NEW.commit_sha IS OLD.commit_sha AND EXISTS(SELECT 1 FROM media_requests r JOIN accounts a ON a.id=r.owner_id WHERE r.id=OLD.request_id AND r.expires_at>unixepoch()+120 AND a.role='admin' AND a.status='active'))
 OR (OLD.state='pushing' AND NEW.state='published' AND NEW.base_sha IS OLD.base_sha AND NEW.commit_sha IS OLD.commit_sha)
 OR (OLD.state IN ('preparing','prepared') AND NEW.state='failed' AND NEW.base_sha IS OLD.base_sha AND NEW.commit_sha IS OLD.commit_sha)
 ) THEN RAISE(ABORT,'CMS_MEDIA_JOB_CONFLICT') END;
END;
CREATE TRIGGER cms_media_job_finish AFTER UPDATE OF state ON cms_media_jobs WHEN NEW.state IN ('published','failed') BEGIN
 UPDATE media_requests SET state=CASE WHEN NEW.state='published' THEN 'published' WHEN expires_at>unixepoch() THEN 'submitted' ELSE 'abandoned' END,revision=revision+1,actor_id=NEW.last_actor_id,updated_at=unixepoch(),terminal_at=CASE WHEN NEW.state='published' OR expires_at<=unixepoch() THEN unixepoch() ELSE NULL END WHERE id=NEW.request_id AND state='processing' AND revision=NEW.request_revision+1;
END;
CREATE TRIGGER cms_media_request_guard BEFORE UPDATE OF state ON media_requests WHEN NEW.state<>OLD.state AND EXISTS(SELECT 1 FROM cms_media_bindings WHERE request_id=OLD.id) BEGIN
 SELECT CASE WHEN (NEW.state='processing' AND NOT EXISTS(SELECT 1 FROM cms_media_jobs WHERE request_id=OLD.id AND state='preparing' AND request_revision=OLD.revision AND actor_id=NEW.actor_id))
 OR (OLD.state='processing' AND NOT EXISTS(SELECT 1 FROM cms_media_jobs WHERE request_id=OLD.id AND request_revision+1=OLD.revision AND last_actor_id=NEW.actor_id AND ((state='published' AND NEW.state='published') OR (state='failed' AND NEW.state IN ('submitted','abandoned')))))
 THEN RAISE(ABORT,'CMS_MEDIA_JOB_REQUIRED') END;
END;
CREATE TRIGGER cms_media_job_no_delete BEFORE DELETE ON cms_media_jobs BEGIN SELECT RAISE(ABORT,'CMS_MEDIA_HISTORY_REQUIRED'); END;
