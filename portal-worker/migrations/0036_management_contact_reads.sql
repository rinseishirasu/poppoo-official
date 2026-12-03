-- Explicit acknowledgement of displayed incoming records; no write on GET.
CREATE TABLE management_contact_reads (
 record_id TEXT PRIMARY KEY REFERENCES management_contact_records(id),
 reader_id TEXT NOT NULL,
 read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER management_contact_read_guard BEFORE INSERT ON management_contact_reads BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM management_contact_records r JOIN management_active_assignments x ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision WHERE r.id=NEW.record_id AND NEW.reader_id IN (r.member_id,r.manager_id) AND NEW.reader_id<>r.sender_id)
 THEN RAISE(ABORT,'management read unavailable') END;
END;
CREATE TRIGGER management_contact_read_no_update BEFORE UPDATE ON management_contact_reads BEGIN SELECT RAISE(ABORT,'management read immutable'); END;
CREATE TRIGGER management_contact_read_no_delete BEFORE DELETE ON management_contact_reads BEGIN SELECT RAISE(ABORT,'management read retained'); END;
