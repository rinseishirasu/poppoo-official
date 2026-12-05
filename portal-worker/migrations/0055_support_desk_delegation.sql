CREATE TABLE support_desk_delegations (
 request_id TEXT PRIMARY KEY NOT NULL REFERENCES member_support_requests(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL,
 position_id TEXT NOT NULL REFERENCES organization_positions(id),
 appointment_revision INTEGER NOT NULL CHECK(appointment_revision>0),
 route_revision INTEGER NOT NULL CHECK(route_revision>0),
 mode TEXT NOT NULL CHECK(mode IN ('read','reply','off')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL
);
CREATE INDEX support_desk_delegate_account ON support_desk_delegations(account_id,mode);
CREATE VIEW support_desk_eligible AS
 SELECT r.id AS request_id,a.account_id,a.position_id,o.revision AS appointment_revision,z.revision AS route_revision,a.department_id,a.department_name,a.title
 FROM member_support_requests r JOIN support_desk_routes z ON z.request_id=r.id
 CROSS JOIN organization_active_appointments a
 JOIN organization_appointments o ON o.account_id=a.account_id AND o.position_id=a.position_id
 JOIN accounts ac ON ac.id=a.account_id AND ac.role='member' AND ac.status='active'
 WHERE r.state IN ('open','in_progress','waiting_member') AND a.account_id<>r.account_id
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.account_id);
CREATE VIEW support_desk_delegate_access AS
 SELECT g.request_id,g.account_id,g.position_id,g.mode,g.revision,e.department_id,e.department_name
 FROM support_desk_delegations g JOIN support_desk_eligible e ON e.request_id=g.request_id AND e.account_id=g.account_id AND e.position_id=g.position_id
 AND e.appointment_revision=g.appointment_revision AND e.route_revision=g.route_revision
 WHERE g.mode IN ('read','reply');
CREATE TRIGGER support_desk_delegate_insert BEFORE INSERT ON support_desk_delegations
 WHEN NEW.revision<>1 OR NEW.mode='off' OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM support_desk_eligible e WHERE e.request_id=NEW.request_id AND e.account_id=NEW.account_id AND e.position_id=NEW.position_id AND e.appointment_revision=NEW.appointment_revision AND e.route_revision=NEW.route_revision)
 BEGIN SELECT RAISE(ABORT,'Delegation unavailable'); END;
CREATE TRIGGER support_desk_delegate_update BEFORE UPDATE ON support_desk_delegations
 WHEN NEW.request_id<>OLD.request_id OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR (NEW.mode<>'off' AND NOT EXISTS(SELECT 1 FROM support_desk_eligible e WHERE e.request_id=NEW.request_id AND e.account_id=NEW.account_id AND e.position_id=NEW.position_id AND e.appointment_revision=NEW.appointment_revision AND e.route_revision=NEW.route_revision))
 BEGIN SELECT RAISE(ABORT,'Delegation unavailable'); END;
CREATE TRIGGER support_desk_delegate_added AFTER INSERT ON support_desk_delegations BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'support.delegate.'||NEW.mode,NEW.request_id);
END;
CREATE TRIGGER support_desk_delegate_changed AFTER UPDATE ON support_desk_delegations BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'support.delegate.'||NEW.mode,NEW.request_id);
END;
DROP TRIGGER member_support_message_insert_guard;
CREATE TRIGGER member_support_message_insert_guard BEFORE INSERT ON member_support_request_messages
 WHEN NOT EXISTS(SELECT 1 FROM member_support_requests r JOIN accounts a ON a.id=NEW.sender_id WHERE r.id=NEW.request_id AND r.state IN ('open','in_progress','waiting_member') AND a.status='active'
 AND ((a.role='member' AND a.id=r.account_id) OR a.role='admin' OR EXISTS(SELECT 1 FROM support_desk_delegate_access x WHERE x.request_id=r.id AND x.account_id=a.id AND x.mode='reply')))
 BEGIN SELECT RAISE(ABORT,'Support message unavailable'); END;
CREATE TRIGGER support_desk_delegate_reply_audit AFTER INSERT ON member_support_request_messages
 WHEN EXISTS(SELECT 1 FROM support_desk_delegate_access x WHERE x.request_id=NEW.request_id AND x.account_id=NEW.sender_id AND x.mode='reply')
 BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.sender_id,'support.delegate.reply',NEW.request_id); END;
