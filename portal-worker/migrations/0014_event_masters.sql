-- Apply only once after 0013; maintenance required. Existing records are retained unchanged.
CREATE TABLE IF NOT EXISTS event_masters (
 id TEXT PRIMARY KEY, event_key TEXT NOT NULL UNIQUE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 kind TEXT NOT NULL CHECK(kind IN ('app','agency','other')),
 organizer TEXT NOT NULL DEFAULT '', starts_at TEXT NOT NULL, ends_at TEXT NOT NULL CHECK(ends_at>starts_at),
 url TEXT NOT NULL DEFAULT '', actor_id TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, merged_into TEXT REFERENCES event_masters(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE participation_events ADD COLUMN master_id TEXT REFERENCES event_masters(id);
CREATE UNIQUE INDEX event_master_member_active ON participation_events(master_id,member_id) WHERE master_id IS NOT NULL AND state<>'cancelled';
CREATE UNIQUE INDEX event_key_member_active ON participation_events(member_id,json_extract(payload,'$.eventKey')) WHERE json_extract(payload,'$.eventKey') IS NOT NULL AND state<>'cancelled';
CREATE TRIGGER IF NOT EXISTS audit_event_master_insert AFTER INSERT ON event_masters BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.master.create',NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS guard_event_master_update BEFORE UPDATE ON event_masters BEGIN
 SELECT CASE WHEN OLD.id<>NEW.id OR OLD.merged_into IS NOT NULL OR NEW.revision<>OLD.revision+1 OR EXISTS(SELECT 1 FROM participation_events WHERE master_id=OLD.id AND (state NOT IN ('private','pending','returned') OR was_public<>0 OR commit_sha IS NOT NULL OR remove_requested<>0)) OR EXISTS(SELECT 1 FROM participation_events p WHERE p.master_id=OLD.id AND COALESCE(json_extract(p.payload,'$.result'),'')<>'' AND COALESCE((SELECT ends_at FROM event_masters WHERE id=NEW.merged_into),NEW.ends_at)>strftime('%Y-%m-%dT%H:%M:%fZ','now')) OR EXISTS(SELECT 1 FROM event_masters WHERE merged_into=OLD.id) OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') OR (NEW.merged_into IS NOT NULL AND (NEW.merged_into=OLD.id OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.merged_into AND merged_into IS NULL))) THEN RAISE(ABORT,'event master in use or unavailable') END;
END;
CREATE TRIGGER IF NOT EXISTS guard_event_master_delete BEFORE DELETE ON event_masters BEGIN
 SELECT RAISE(ABORT,'event master history retained');
END;
CREATE TRIGGER IF NOT EXISTS audit_event_master_update AFTER UPDATE ON event_masters BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,CASE WHEN NEW.merged_into IS NULL THEN 'event.master.edit' ELSE 'event.master.merge' END,NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS guard_event_participant_insert BEFORE INSERT ON participation_events WHEN NEW.master_id IS NOT NULL BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND member_id=NEW.member_id AND role='member' AND status='active') OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND (role='admin' OR id=NEW.account_id)) OR (SELECT COUNT(*) FROM participation_events WHERE account_id=NEW.account_id AND state<>'cancelled')>=100 OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.master_id AND merged_into IS NULL AND event_key=json_extract(NEW.payload,'$.eventKey')) THEN RAISE(ABORT,'participant unavailable') END;
END;
-- Single-statement propagation: SQLite aborts the master update and all child updates on a uniqueness conflict.
CREATE TRIGGER IF NOT EXISTS sync_event_master_participants AFTER UPDATE ON event_masters BEGIN
 UPDATE participation_events SET
 master_id=COALESCE(NEW.merged_into,NEW.id),
 payload=json_set(payload,
 '$.title',(SELECT title FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.kind',(SELECT kind FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.organizer',(SELECT organizer FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.start',(SELECT starts_at FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.end',(SELECT ends_at FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.url',(SELECT url FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.eventKey',(SELECT event_key FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.externalPermission',json('false')),
 state=CASE WHEN state='private' THEN 'private' ELSE 'returned' END,
 note='イベント共通情報が変更されました。開催期間・結果・掲載許諾を確認し、必要に応じて再申請してください。',
 actor_id=NEW.actor_id, revision=revision+1, updated_at=CURRENT_TIMESTAMP
 WHERE master_id=OLD.id;
END;
-- Pending public proposals reserve their normalized key; private activity does not reserve it.
CREATE UNIQUE INDEX event_pending_proposal_key ON participation_events(json_extract(payload,'$.eventKey')) WHERE master_id IS NULL AND state='pending' AND was_public=0 AND json_extract(payload,'$.eventKey') IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS guard_event_unlinked_insert BEFORE INSERT ON participation_events WHEN NEW.master_id IS NULL AND NEW.state='pending' AND NEW.was_public=0 AND json_extract(NEW.payload,'$.eventKey') IS NOT NULL BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM event_masters WHERE event_key=json_extract(NEW.payload,'$.eventKey')) THEN RAISE(ABORT,'use existing event master') END;
END;
CREATE TRIGGER IF NOT EXISTS guard_event_unlinked_update BEFORE UPDATE OF payload,state,master_id ON participation_events WHEN NEW.master_id IS NULL AND NEW.state='pending' AND NEW.was_public=0 AND json_extract(NEW.payload,'$.eventKey') IS NOT NULL BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM event_masters WHERE event_key=json_extract(NEW.payload,'$.eventKey')) THEN RAISE(ABORT,'use existing event master') END;
END;
