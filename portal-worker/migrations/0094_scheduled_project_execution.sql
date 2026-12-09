-- A11c: a claimed reservation owns the existing project publication lock atomically.
CREATE TRIGGER scheduled_project_claim_lock AFTER UPDATE OF state ON scheduled_project_publications
 WHEN OLD.state='queued' AND NEW.state='processing'
 BEGIN
 INSERT INTO official_project_publications(project_id,actor_id) VALUES(NEW.project_id,NEW.actor_id) ON CONFLICT DO NOTHING;
 UPDATE official_project_publications SET state='publishing',pending_public=1,project_revision=NEW.project_revision,actor_id=NEW.actor_id,revision=revision+1,commit_sha=NULL,updated_at=CURRENT_TIMESTAMP
 WHERE project_id=NEW.project_id AND revision=NEW.publication_revision AND state='idle';
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'reservation lock conflict') END;
 END;
-- A candidate must be durable in both ledgers before any ref update can be attempted.
CREATE TRIGGER scheduled_project_capture_candidate AFTER UPDATE OF commit_sha ON official_project_publications
 WHEN OLD.state='publishing' AND NEW.state='publishing' AND OLD.commit_sha IS NULL AND NEW.commit_sha IS NOT NULL
 BEGIN
 UPDATE scheduled_project_publications SET candidate_sha=NEW.commit_sha,revision=revision+1,updated_at=unixepoch()
 WHERE project_id=NEW.project_id AND state='processing' AND publication_revision+1=NEW.revision AND actor_id=NEW.actor_id AND candidate_sha IS NULL;
 END;
-- Reuse existing manual reconciliation and fenced recovery; terminal status is atomic with lock release.
CREATE TRIGGER scheduled_project_finish_lock AFTER UPDATE OF state ON official_project_publications
 WHEN OLD.state='publishing' AND NEW.state='idle'
 BEGIN
 UPDATE scheduled_project_publications SET
 state=CASE WHEN OLD.commit_sha IS NOT NULL AND NEW.last_commit_sha=OLD.commit_sha AND NEW.published=1 THEN 'published' ELSE 'blocked' END,
 reason=CASE WHEN OLD.commit_sha IS NOT NULL AND NEW.last_commit_sha=OLD.commit_sha AND NEW.published=1 THEN NULL WHEN OLD.commit_sha IS NULL THEN 'prepare_failed' ELSE 'verified_not_published' END,
 revision=revision+1,updated_at=unixepoch()
 WHERE project_id=OLD.project_id AND state='processing' AND publication_revision+1=OLD.revision AND actor_id=OLD.actor_id;
 END;
