CREATE TABLE member_voice_proposals (
 request_id TEXT PRIMARY KEY NOT NULL REFERENCES member_support_requests(id) ON DELETE CASCADE,
 state TEXT NOT NULL CHECK(state IN ('submitted','reviewing','accepted','declined','implementing','completed','withdrawn')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 note TEXT NOT NULL CHECK(length(note)<=1000),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE member_voice_history (
 request_id TEXT NOT NULL REFERENCES member_voice_proposals(request_id) ON DELETE CASCADE,
 revision INTEGER NOT NULL,
 state TEXT NOT NULL,
 note TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(request_id,revision)
);
CREATE TRIGGER member_voice_create BEFORE INSERT ON member_voice_proposals
 WHEN NEW.revision<>1 OR NEW.state<>'submitted' OR NEW.note<>'' OR NOT EXISTS(SELECT 1 FROM member_support_requests r JOIN accounts a ON a.id=r.account_id WHERE r.id=NEW.request_id AND r.category='feedback' AND r.state IN ('open','in_progress','waiting_member') AND a.id=NEW.actor_id AND a.role='member' AND a.status='active')
 BEGIN SELECT RAISE(ABORT,'Proposal unavailable'); END;
CREATE TRIGGER member_voice_change BEFORE UPDATE ON member_voice_proposals
 WHEN NEW.request_id<>OLD.request_id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(
 SELECT 1 FROM accounts a JOIN member_support_requests r ON r.id=NEW.request_id WHERE a.id=NEW.actor_id AND a.status='active' AND (
 (a.role='member' AND a.id=r.account_id AND OLD.state IN ('submitted','reviewing') AND NEW.state='withdrawn' AND NEW.note='') OR
 (a.role='admin' AND length(trim(NEW.note))>0 AND ((OLD.state='submitted' AND NEW.state IN ('reviewing','declined')) OR (OLD.state='reviewing' AND NEW.state IN ('accepted','declined')) OR (OLD.state='accepted' AND NEW.state='implementing') OR (OLD.state='implementing' AND NEW.state='completed')))))
 BEGIN SELECT RAISE(ABORT,'Proposal transition unavailable'); END;
CREATE TRIGGER member_voice_added AFTER INSERT ON member_voice_proposals BEGIN
 INSERT INTO member_voice_history(request_id,revision,state,note,actor_id) VALUES(NEW.request_id,NEW.revision,NEW.state,NEW.note,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'voice.'||NEW.state,NEW.request_id);
END;
CREATE TRIGGER member_voice_changed AFTER UPDATE ON member_voice_proposals BEGIN
 INSERT INTO member_voice_history(request_id,revision,state,note,actor_id) VALUES(NEW.request_id,NEW.revision,NEW.state,NEW.note,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'voice.'||NEW.state,NEW.request_id);
END;
CREATE TRIGGER member_voice_history_immutable BEFORE UPDATE ON member_voice_history BEGIN SELECT RAISE(ABORT,'Proposal history immutable'); END;
