CREATE TABLE member_support_requests (
 id TEXT PRIMARY KEY,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 category TEXT NOT NULL CHECK(category IN ('stream','event','creative','direction','feedback','other')),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','in_progress','waiting_member','resolved','closed')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX member_support_requests_owner ON member_support_requests(account_id,state,updated_at);
CREATE INDEX member_support_requests_queue ON member_support_requests(state,updated_at);
CREATE TABLE member_support_request_messages (
 id TEXT PRIMARY KEY,
 request_id TEXT NOT NULL REFERENCES member_support_requests(id) ON DELETE CASCADE,
 sender_id TEXT NOT NULL REFERENCES accounts(id),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX member_support_request_messages_thread ON member_support_request_messages(request_id,created_at,id);
CREATE TRIGGER member_support_request_insert_guard BEFORE INSERT ON member_support_requests
WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND role='member' AND status='active')
BEGIN SELECT RAISE(ABORT,'Support request owner inactive'); END;
CREATE TRIGGER member_support_request_update_guard BEFORE UPDATE ON member_support_requests
WHEN NEW.id<>OLD.id OR NEW.account_id<>OLD.account_id OR NEW.revision<>OLD.revision+1
BEGIN SELECT RAISE(ABORT,'Invalid support request update'); END;
CREATE TRIGGER member_support_message_insert_guard BEFORE INSERT ON member_support_request_messages
WHEN NOT EXISTS(SELECT 1 FROM member_support_requests r JOIN accounts a ON a.id=NEW.sender_id WHERE r.id=NEW.request_id AND r.state IN ('open','in_progress','waiting_member') AND a.status='active' AND ((a.role='member' AND a.id=r.account_id) OR a.role='admin'))
BEGIN SELECT RAISE(ABORT,'Support message unavailable'); END;
CREATE TRIGGER member_support_message_no_update BEFORE UPDATE ON member_support_request_messages
BEGIN SELECT RAISE(ABORT,'Support message is immutable'); END;
