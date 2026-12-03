-- Apply only once after 0013; maintenance required. Existing records are retained unchanged.
CREATE TABLE IF NOT EXISTS event_masters (
 id TEXT PRIMARY KEY, event_key TEXT NOT NULL UNIQUE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 kind TEXT NOT NULL CHECK(kind IN ('app','agency','other')),
 organizer TEXT NOT NULL DEFAULT '', starts_at TEXT NOT NULL, ends_at TEXT NOT NULL CHECK(ends_at>starts_at),
 url TEXT NOT NULL DEFAULT '', actor_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE participation_events ADD COLUMN master_id TEXT REFERENCES event_masters(id);
CREATE UNIQUE INDEX event_master_member_active ON participation_events(master_id,member_id) WHERE master_id IS NOT NULL AND state<>'cancelled';
CREATE UNIQUE INDEX event_key_member_active ON participation_events(member_id,json_extract(payload,'$.eventKey')) WHERE json_extract(payload,'$.eventKey') IS NOT NULL AND state<>'cancelled';
CREATE TRIGGER IF NOT EXISTS audit_event_master_insert AFTER INSERT ON event_masters BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.master.create',NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS guard_event_master_update BEFORE UPDATE ON event_masters BEGIN
 SELECT RAISE(ABORT,'event master updates require coordinated review');
END;
CREATE TRIGGER IF NOT EXISTS guard_event_master_delete BEFORE DELETE ON event_masters BEGIN
 SELECT RAISE(ABORT,'event master history retained');
END;
