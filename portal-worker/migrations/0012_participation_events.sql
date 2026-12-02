-- Participation events; all unapproved content stays in D1.
CREATE TABLE IF NOT EXISTS participation_events (
 id TEXT PRIMARY KEY, account_id TEXT NOT NULL, member_id TEXT NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)), state TEXT NOT NULL CHECK(state IN ('private','pending','returned','published','publishing','cancelled')),
 previous_state TEXT, revision INTEGER NOT NULL DEFAULT 1,
 was_public INTEGER NOT NULL DEFAULT 0 CHECK(was_public IN(0,1)),
 remove_requested INTEGER NOT NULL DEFAULT 0 CHECK(remove_requested IN(0,1)),
 note TEXT NOT NULL DEFAULT '', actor_id TEXT NOT NULL, commit_sha TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS participation_events_owner ON participation_events(account_id,updated_at);
CREATE TRIGGER IF NOT EXISTS audit_event_insert AFTER INSERT ON participation_events BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.'||NEW.state,NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS audit_event_update AFTER UPDATE OF revision ON participation_events WHEN OLD.revision<>NEW.revision BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.'||NEW.state,NEW.id);
END;
-- Reuse durable review outbox, tagging event notifications separately without rebuilding existing queue.
CREATE TABLE IF NOT EXISTS event_notification_ids (id TEXT PRIMARY KEY);
CREATE TRIGGER IF NOT EXISTS notify_event_insert AFTER INSERT ON participation_events WHEN NEW.state='pending' AND json_extract(NEW.payload,'$.style')='serious' BEGIN
 INSERT INTO event_notification_ids(id) VALUES(NEW.id);
 INSERT INTO review_notifications(id,kind,member_id) VALUES(NEW.id,'other',NEW.member_id);
END;
CREATE TRIGGER IF NOT EXISTS notify_event_update AFTER UPDATE OF revision ON participation_events WHEN NEW.state='pending' AND NEW.actor_id=NEW.account_id AND json_extract(NEW.payload,'$.style')='serious' BEGIN
 INSERT INTO event_notification_ids(id) VALUES(NEW.id||'-'||NEW.revision);
 INSERT INTO review_notifications(id,kind,member_id) VALUES(NEW.id||'-'||NEW.revision,'other',NEW.member_id);
END;
