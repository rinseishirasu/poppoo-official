-- Pair-private records. Each assignment revision is a separate conversation scope.
CREATE TABLE management_contact_records (
 id TEXT PRIMARY KEY,
 member_id TEXT NOT NULL,
 manager_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 assignment_revision INTEGER NOT NULL CHECK(assignment_revision>=1),
 sender_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('message','meeting','meeting_record')),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 4000),
 meeting_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(sender_id IN (member_id,manager_id)),
 CHECK((kind='meeting' AND meeting_at IS NOT NULL AND length(meeting_at)=16) OR (kind<>'meeting' AND meeting_at IS NULL)),
 CHECK(kind='message' OR sender_id=manager_id)
);
CREATE INDEX management_contact_scope ON management_contact_records(member_id,manager_id,slot,assignment_revision,created_at,id);
CREATE TRIGGER management_contact_insert_guard BEFORE INSERT ON management_contact_records BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)
 THEN RAISE(ABORT,'management contact unavailable') END;
END;
CREATE TRIGGER management_contact_no_update BEFORE UPDATE ON management_contact_records BEGIN SELECT RAISE(ABORT,'management contact immutable'); END;
CREATE TRIGGER management_contact_no_delete BEFORE DELETE ON management_contact_records BEGIN SELECT RAISE(ABORT,'management contact retained'); END;
