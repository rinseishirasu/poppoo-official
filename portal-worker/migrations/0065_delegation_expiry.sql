ALTER TABLE support_desk_delegations ADD COLUMN expires_at INTEGER CHECK(expires_at IS NULL OR expires_at>0);
DROP VIEW support_desk_delegate_access;
CREATE VIEW support_desk_delegate_access AS
 SELECT g.request_id,g.account_id,g.position_id,g.mode,g.revision,e.department_id,e.department_name
 FROM support_desk_delegations g JOIN support_desk_eligible e ON e.request_id=g.request_id AND e.account_id=g.account_id AND e.position_id=g.position_id
 AND e.appointment_revision=g.appointment_revision AND e.route_revision=g.route_revision
 WHERE g.mode IN ('read','reply') AND (g.expires_at IS NULL OR g.expires_at>unixepoch());
CREATE TABLE support_desk_delegation_history (
 request_id TEXT NOT NULL REFERENCES member_support_requests(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, account_id TEXT NOT NULL, position_id TEXT NOT NULL,
 mode TEXT NOT NULL, expires_at INTEGER, actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(request_id,revision)
);
CREATE TRIGGER support_desk_expiry_insert BEFORE INSERT ON support_desk_delegations
 WHEN NEW.expires_at IS NOT NULL AND (NEW.expires_at<=unixepoch() OR NEW.expires_at>unixepoch()+2592000)
 BEGIN SELECT RAISE(ABORT,'Delegation expiry unavailable'); END;
CREATE TRIGGER support_desk_expiry_update BEFORE UPDATE ON support_desk_delegations
 WHEN NEW.mode<>'off' AND NEW.expires_at IS NOT NULL AND (NEW.expires_at<=unixepoch() OR NEW.expires_at>unixepoch()+2592000)
 BEGIN SELECT RAISE(ABORT,'Delegation expiry unavailable'); END;
CREATE TRIGGER support_desk_expiry_added AFTER INSERT ON support_desk_delegations BEGIN
 INSERT INTO support_desk_delegation_history(request_id,revision,account_id,position_id,mode,expires_at,actor_id) VALUES(NEW.request_id,NEW.revision,NEW.account_id,NEW.position_id,NEW.mode,NEW.expires_at,NEW.actor_id);
END;
CREATE TRIGGER support_desk_expiry_changed AFTER UPDATE ON support_desk_delegations BEGIN
 INSERT INTO support_desk_delegation_history(request_id,revision,account_id,position_id,mode,expires_at,actor_id) VALUES(NEW.request_id,NEW.revision,NEW.account_id,NEW.position_id,NEW.mode,NEW.expires_at,NEW.actor_id);
END;
