CREATE TABLE management_meeting_outcomes (
 record_id TEXT PRIMARY KEY REFERENCES management_contact_records(id),
 actor_id TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('held','cancelled')),
 note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 1000),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER management_meeting_outcome_create BEFORE INSERT ON management_meeting_outcomes
 WHEN NOT EXISTS(SELECT 1 FROM management_contact_records r JOIN management_active_assignments x
 ON x.member_id=r.member_id AND x.manager_id=r.manager_id AND x.slot=r.slot AND x.revision=r.assignment_revision
 WHERE r.id=NEW.record_id AND r.kind='meeting' AND r.manager_id=NEW.actor_id
 AND (NEW.state='cancelled' OR r.meeting_at<=strftime('%Y-%m-%dT%H:%M','now','+9 hours')))
 BEGIN SELECT RAISE(ABORT,'meeting outcome unavailable'); END;
CREATE TRIGGER management_meeting_outcome_no_update BEFORE UPDATE ON management_meeting_outcomes BEGIN SELECT RAISE(ABORT,'meeting outcome retained'); END;
CREATE TRIGGER management_meeting_outcome_no_delete BEFORE DELETE ON management_meeting_outcomes BEGIN SELECT RAISE(ABORT,'meeting outcome retained'); END;
CREATE TRIGGER management_meeting_outcome_audit AFTER INSERT ON management_meeting_outcomes BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'management.meeting.'||NEW.state,NEW.record_id);
END;
