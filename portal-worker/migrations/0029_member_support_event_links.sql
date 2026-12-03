CREATE TABLE member_support_event_links (
 goal_id TEXT PRIMARY KEY REFERENCES member_support_goals(id) ON DELETE CASCADE,
 event_id TEXT NOT NULL REFERENCES participation_events(id) ON DELETE CASCADE,
 linked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX member_support_event_links_event ON member_support_event_links(event_id);
CREATE TRIGGER member_support_event_link_insert_guard BEFORE INSERT ON member_support_event_links
WHEN NOT EXISTS(SELECT 1 FROM member_support_goals g JOIN participation_events e ON e.id=NEW.event_id AND e.account_id=g.account_id JOIN accounts a ON a.id=g.account_id WHERE g.id=NEW.goal_id AND g.category='event' AND g.state='active' AND e.state<>'cancelled' AND a.role='member' AND a.status='active')
BEGIN SELECT RAISE(ABORT,'Event link unavailable'); END;
CREATE TRIGGER member_support_event_link_update_guard BEFORE UPDATE ON member_support_event_links
WHEN NEW.goal_id<>OLD.goal_id OR NOT EXISTS(SELECT 1 FROM member_support_goals g JOIN participation_events e ON e.id=NEW.event_id AND e.account_id=g.account_id JOIN accounts a ON a.id=g.account_id WHERE g.id=NEW.goal_id AND g.category='event' AND g.state='active' AND e.state<>'cancelled' AND a.role='member' AND a.status='active')
BEGIN SELECT RAISE(ABORT,'Event link unavailable'); END;
CREATE TRIGGER member_support_event_link_category_guard AFTER UPDATE OF category ON member_support_goals
WHEN NEW.category<>'event'
BEGIN DELETE FROM member_support_event_links WHERE goal_id=NEW.id; END;
