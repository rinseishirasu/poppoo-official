-- A11d2: new text NEWS only. Private snapshot; at most one unresolved news publication.
CREATE TABLE scheduled_news_publications (
 id TEXT PRIMARY KEY,
 actor_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 summary TEXT NOT NULL CHECK(length(summary)<=500),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 3000),
 due_at INTEGER NOT NULL CHECK(typeof(due_at)='integer' AND due_at>0),
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','published','cancelled','blocked')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 candidate_sha TEXT CHECK(candidate_sha IS NULL OR (length(candidate_sha)=40 AND candidate_sha NOT GLOB '*[^0-9a-f]*')),
 reason TEXT CHECK(reason IS NULL OR reason IN ('authority','conflict','prepare_failed','verified_not_published')),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK((state='queued' AND candidate_sha IS NULL AND reason IS NULL) OR
 (state='processing' AND reason IS NULL) OR
 (state='published' AND candidate_sha IS NOT NULL AND reason IS NULL) OR
 (state='cancelled' AND candidate_sha IS NULL AND reason IS NULL) OR
 (state='blocked' AND reason IS NOT NULL))
);
CREATE INDEX scheduled_news_due ON scheduled_news_publications(state,due_at,id);
CREATE UNIQUE INDEX scheduled_news_single_processing ON scheduled_news_publications(state) WHERE state='processing';
CREATE TRIGGER scheduled_news_insert_guard BEFORE INSERT ON scheduled_news_publications
 WHEN NEW.state<>'queued' OR NEW.revision<>1 OR NEW.due_at<=unixepoch() OR NEW.due_at>unixepoch()+366*86400
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 BEGIN SELECT RAISE(ABORT,'invalid news reservation'); END;
CREATE TRIGGER scheduled_news_transition_guard BEFORE UPDATE ON scheduled_news_publications
 WHEN NEW.id<>OLD.id OR NEW.actor_id<>OLD.actor_id OR NEW.title<>OLD.title OR NEW.summary<>OLD.summary OR NEW.body<>OLD.body OR NEW.due_at<>OLD.due_at
 OR NEW.revision<>OLD.revision+1 OR (OLD.candidate_sha IS NOT NULL AND NEW.candidate_sha IS NOT OLD.candidate_sha)
 OR NOT ((OLD.state='queued' AND NEW.state IN ('processing','cancelled','blocked')) OR (OLD.state='processing' AND NEW.state IN ('processing','published','blocked')))
 OR (OLD.state='queued' AND (NEW.candidate_sha IS NOT NULL OR (NEW.state='processing' AND (OLD.due_at>unixepoch() OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=OLD.actor_id)))))
 OR (OLD.state='processing' AND NEW.state='processing' AND (OLD.candidate_sha IS NOT NULL OR NEW.candidate_sha IS NULL))
 OR (NEW.state='published' AND (OLD.candidate_sha IS NULL OR NEW.candidate_sha IS NOT OLD.candidate_sha))
 OR (OLD.candidate_sha IS NOT NULL AND NEW.state='blocked' AND NEW.reason<>'verified_not_published')
 BEGIN SELECT RAISE(ABORT,'invalid news reservation transition'); END;
CREATE TRIGGER scheduled_news_no_delete BEFORE DELETE ON scheduled_news_publications
 BEGIN SELECT RAISE(ABORT,'news reservation history retained'); END;
CREATE TRIGGER scheduled_news_audit_insert AFTER INSERT ON scheduled_news_publications
 BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'news.reserve',NEW.id); END;
CREATE TRIGGER scheduled_news_audit_update AFTER UPDATE ON scheduled_news_publications
 WHEN NEW.state<>OLD.state BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'news.reservation.'||NEW.state,NEW.id); END;
