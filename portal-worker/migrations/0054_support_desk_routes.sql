CREATE TABLE support_desk_routes (
 request_id TEXT PRIMARY KEY NOT NULL REFERENCES member_support_requests(id) ON DELETE CASCADE,
 route TEXT NOT NULL CHECK(route IN ('activity','technical','operations')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX support_desk_route_queue ON support_desk_routes(route,request_id);
CREATE TRIGGER support_desk_route_insert BEFORE INSERT ON support_desk_routes
WHEN NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM member_support_requests r JOIN accounts a ON a.id=NEW.actor_id
 WHERE r.id=NEW.request_id AND r.state IN ('open','in_progress','waiting_member') AND a.status='active'
 AND (a.role='admin' OR (a.role='member' AND a.id=r.account_id)))
BEGIN SELECT RAISE(ABORT,'Route unavailable'); END;
CREATE TRIGGER support_desk_route_update BEFORE UPDATE ON support_desk_routes
WHEN NEW.request_id<>OLD.request_id OR NEW.revision<>OLD.revision+1 OR NEW.route=OLD.route
 OR NOT EXISTS(SELECT 1 FROM accounts a JOIN member_support_requests r ON r.id=NEW.request_id
 WHERE a.id=NEW.actor_id AND a.role='admin' AND a.status='active' AND r.state IN ('open','in_progress','waiting_member'))
BEGIN SELECT RAISE(ABORT,'Route change unavailable'); END;
CREATE TRIGGER support_desk_route_added AFTER INSERT ON support_desk_routes BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'support.route.'||NEW.route,NEW.request_id);
END;
CREATE TRIGGER support_desk_route_changed AFTER UPDATE ON support_desk_routes BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'support.route.'||NEW.route,NEW.request_id);
END;
