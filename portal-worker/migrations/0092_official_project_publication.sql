-- Explicit official-project public projection; block cancellation until confirmed public withdrawal.
CREATE TABLE official_project_publications (
 project_id TEXT PRIMARY KEY REFERENCES official_projects(id),
 published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 state TEXT NOT NULL DEFAULT 'idle' CHECK(state IN ('idle','publishing')),
 pending_public INTEGER CHECK(pending_public IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
 project_revision INTEGER,
 actor_id TEXT NOT NULL,
 commit_sha TEXT CHECK(commit_sha IS NULL OR length(commit_sha)=40),
 last_commit_sha TEXT CHECK(last_commit_sha IS NULL OR length(last_commit_sha)=40),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK((state='idle' AND pending_public IS NULL AND commit_sha IS NULL) OR (state='publishing' AND pending_public IS NOT NULL AND project_revision IS NOT NULL))
);
CREATE TRIGGER official_project_publication_guard BEFORE UPDATE ON official_projects
 WHEN EXISTS(SELECT 1 FROM official_project_publications WHERE project_id=OLD.id AND (state='publishing' OR (NEW.state='cancelled' AND published=1)))
 BEGIN SELECT RAISE(ABORT,'project publication unavailable'); END;
CREATE TRIGGER official_project_publication_audit AFTER UPDATE ON official_project_publications
 WHEN OLD.state='publishing' AND NEW.state='idle' AND OLD.commit_sha IS NOT NULL AND NEW.last_commit_sha=OLD.commit_sha
 BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,CASE NEW.published WHEN 1 THEN 'official.project.public.publish' ELSE 'official.project.public.withdraw' END,NEW.project_id); END;
