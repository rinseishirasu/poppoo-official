CREATE TABLE communication_collab_posts (
 id TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 30),
 deadline INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','closed','cancelled')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE communication_collab_entries (
 post_id TEXT NOT NULL REFERENCES communication_collab_posts(id) ON DELETE CASCADE,
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined','withdrawn')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(post_id,account_id)
);
CREATE INDEX communication_collab_owner ON communication_collab_posts(owner_id,state);
CREATE TRIGGER collab_board_entry_guard BEFORE INSERT ON communication_collab_entries BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM communication_collab_posts p JOIN accounts a ON a.id=NEW.account_id JOIN accounts o ON o.id=p.owner_id WHERE p.id=NEW.post_id AND p.owner_id<>NEW.account_id AND p.state='open' AND p.deadline>unixepoch() AND a.role='member' AND a.status='active' AND o.role='member' AND o.status='active') THEN RAISE(ABORT,'Recruitment unavailable') END;
END;
CREATE TRIGGER collab_board_capacity_guard BEFORE UPDATE OF state ON communication_collab_entries WHEN NEW.state='accepted' AND OLD.state<>'accepted' BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM communication_collab_posts p JOIN accounts a ON a.id=NEW.account_id JOIN accounts o ON o.id=p.owner_id WHERE p.id=NEW.post_id AND p.state='open' AND p.deadline>unixepoch() AND a.status='active' AND o.status='active' AND (SELECT COUNT(*) FROM communication_collab_entries e WHERE e.post_id=p.id AND e.state='accepted')<p.capacity) THEN RAISE(ABORT,'Recruitment full or unavailable') END;
END;
