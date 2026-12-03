CREATE TABLE communication_surveys (
 id TEXT PRIMARY KEY,
 author_id TEXT NOT NULL REFERENCES accounts(id),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 question TEXT NOT NULL CHECK(length(question) BETWEEN 1 AND 2000),
 kind TEXT NOT NULL CHECK(kind IN ('single','multiple','text')),
 options_json TEXT NOT NULL CHECK(json_valid(options_json) AND json_type(options_json)='array'),
 recipient_id TEXT REFERENCES accounts(id) ON DELETE CASCADE,
 anonymous INTEGER NOT NULL DEFAULT 0 CHECK(anonymous IN (0,1)),
 allow_change INTEGER NOT NULL DEFAULT 0 CHECK(allow_change IN (0,1)),
 share_results INTEGER NOT NULL DEFAULT 0 CHECK(share_results IN (0,1)),
 state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','open','closed')),
 deadline INTEGER,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE communication_survey_answers (
 survey_id TEXT NOT NULL REFERENCES communication_surveys(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 answer_json TEXT NOT NULL CHECK(json_valid(answer_json)),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(survey_id,account_id)
);
CREATE TRIGGER survey_answer_insert_guard BEFORE INSERT ON communication_survey_answers BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM communication_surveys s JOIN accounts a ON a.id=NEW.account_id WHERE s.id=NEW.survey_id AND s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch()) AND (s.recipient_id IS NULL OR s.recipient_id=a.id) AND a.role='member' AND a.status='active') THEN RAISE(ABORT,'Survey unavailable') END;
END;
CREATE TRIGGER survey_answer_update_guard BEFORE UPDATE ON communication_survey_answers BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM communication_surveys s JOIN accounts a ON a.id=OLD.account_id WHERE s.id=OLD.survey_id AND s.allow_change=1 AND s.state='open' AND (s.deadline IS NULL OR s.deadline>unixepoch()) AND (s.recipient_id IS NULL OR s.recipient_id=a.id) AND a.role='member' AND a.status='active') THEN RAISE(ABORT,'Survey unavailable') END;
END;
CREATE TRIGGER survey_create_audit AFTER INSERT ON communication_surveys BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.author_id,'survey.create',NEW.id);
END;
