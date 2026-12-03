-- Assignment is operational metadata, not an additional permission grant.
CREATE TABLE member_support_assignments (
 request_id TEXT PRIMARY KEY REFERENCES member_support_requests(id) ON DELETE CASCADE,
 assignee_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_by TEXT NOT NULL REFERENCES accounts(id),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX member_support_assignments_queue ON member_support_assignments(assignee_id,priority);
CREATE TRIGGER member_support_assignment_insert_guard BEFORE INSERT ON member_support_assignments
WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.updated_by AND role='admin' AND status='active')
 OR (NEW.assignee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.assignee_id AND role='admin' AND status='active'))
 OR NOT EXISTS(SELECT 1 FROM member_support_requests WHERE id=NEW.request_id AND state IN ('open','in_progress','waiting_member'))
BEGIN SELECT RAISE(ABORT,'Assignment unavailable'); END;
CREATE TRIGGER member_support_assignment_update_guard BEFORE UPDATE ON member_support_assignments
WHEN NEW.request_id<>OLD.request_id OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.updated_by AND role='admin' AND status='active')
 OR (NEW.assignee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.assignee_id AND role='admin' AND status='active'))
 OR NOT EXISTS(SELECT 1 FROM member_support_requests WHERE id=NEW.request_id AND state IN ('open','in_progress','waiting_member'))
BEGIN SELECT RAISE(ABORT,'Assignment update unavailable'); END;
CREATE TRIGGER member_support_assignment_audit_insert AFTER INSERT ON member_support_assignments
BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.updated_by,'support.assignment.create',NEW.request_id); END;
CREATE TRIGGER member_support_assignment_audit_update AFTER UPDATE ON member_support_assignments
BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.updated_by,'support.assignment.update',NEW.request_id); END;
