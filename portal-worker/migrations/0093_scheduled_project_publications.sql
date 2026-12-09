-- A11a: private approved official-project reservation ledger.
CREATE TABLE scheduled_project_publications (
 id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES official_projects(id),
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 publication_revision INTEGER NOT NULL CHECK(publication_revision>=0),
 actor_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 summary TEXT NOT NULL CHECK(length(trim(summary)) BETWEEN 1 AND 1500),
 due_at INTEGER NOT NULL CHECK(typeof(due_at)='integer' AND due_at>0),
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','published','cancelled','blocked')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 candidate_sha TEXT CHECK(candidate_sha IS NULL OR (length(candidate_sha)=40 AND candidate_sha NOT GLOB '*[^0-9a-f]*')),
 reason TEXT CHECK(reason IS NULL OR reason IN ('stale','authority','conflict','prepare_failed','verified_not_published')),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK((state='queued' AND candidate_sha IS NULL AND reason IS NULL) OR
       (state='processing' AND reason IS NULL) OR
       (state='published' AND candidate_sha IS NOT NULL AND reason IS NULL) OR
       (state='cancelled' AND candidate_sha IS NULL AND reason IS NULL) OR
       (state='blocked' AND reason IS NOT NULL))
);
CREATE UNIQUE INDEX scheduled_project_active ON scheduled_project_publications(project_id) WHERE state IN ('queued','processing');
CREATE INDEX scheduled_project_due ON scheduled_project_publications(state,due_at,id);
CREATE TRIGGER scheduled_project_insert_guard BEFORE INSERT ON scheduled_project_publications
 WHEN NEW.state<>'queued' OR NEW.revision<>1 OR NEW.due_at<=unixepoch() OR NEW.due_at>unixepoch()+366*86400
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM official_projects p WHERE p.id=NEW.project_id AND p.revision=NEW.project_revision AND p.state<>'cancelled')
 OR NEW.publication_revision<>COALESCE((SELECT revision FROM official_project_publications WHERE project_id=NEW.project_id),0)
 OR EXISTS(SELECT 1 FROM official_project_publications WHERE project_id=NEW.project_id AND state='publishing')
 BEGIN SELECT RAISE(ABORT,'invalid publication reservation'); END;
CREATE TRIGGER scheduled_project_transition_guard BEFORE UPDATE ON scheduled_project_publications
 WHEN NEW.id<>OLD.id OR NEW.project_id<>OLD.project_id OR NEW.project_revision<>OLD.project_revision
 OR NEW.publication_revision<>OLD.publication_revision OR NEW.actor_id<>OLD.actor_id
 OR NEW.title<>OLD.title OR NEW.summary<>OLD.summary OR NEW.due_at<>OLD.due_at
 OR NEW.revision<>OLD.revision+1
 OR (OLD.candidate_sha IS NOT NULL AND NEW.candidate_sha IS NOT OLD.candidate_sha)
 OR NOT ((OLD.state='queued' AND NEW.state IN ('processing','cancelled','blocked'))
      OR (OLD.state='processing' AND NEW.state IN ('processing','published','blocked')))
 OR (OLD.state='processing' AND NEW.state='processing' AND (OLD.candidate_sha IS NOT NULL OR NEW.candidate_sha IS NULL))
 OR (NEW.state='processing' AND OLD.state='queued' AND (NEW.candidate_sha IS NOT NULL OR OLD.due_at>unixepoch()
      OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=OLD.actor_id)
      OR NOT EXISTS(SELECT 1 FROM official_projects p WHERE p.id=OLD.project_id AND p.revision=OLD.project_revision AND p.state<>'cancelled')
      OR OLD.publication_revision<>COALESCE((SELECT revision FROM official_project_publications WHERE project_id=OLD.project_id),0)
      OR EXISTS(SELECT 1 FROM official_project_publications WHERE project_id=OLD.project_id AND state='publishing')))
 OR (NEW.state='published' AND (OLD.candidate_sha IS NULL OR NEW.candidate_sha IS NOT OLD.candidate_sha))
 OR (OLD.candidate_sha IS NOT NULL AND NEW.state='blocked' AND NEW.reason<>'verified_not_published')
 BEGIN SELECT RAISE(ABORT,'invalid reservation transition'); END;
CREATE TRIGGER scheduled_project_no_delete BEFORE DELETE ON scheduled_project_publications
 BEGIN SELECT RAISE(ABORT,'reservation history retained'); END;
CREATE TRIGGER scheduled_project_audit_insert AFTER INSERT ON scheduled_project_publications
 BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'official.project.reserve',NEW.id); END;
CREATE TRIGGER scheduled_project_audit_update AFTER UPDATE ON scheduled_project_publications
 WHEN NEW.state<>OLD.state
 BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'official.project.reservation.'||NEW.state,NEW.id); END;
