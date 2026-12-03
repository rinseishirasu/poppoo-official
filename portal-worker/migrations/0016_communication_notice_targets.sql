-- Targeted notices are stored separately from legacy notices.
-- Older workers cannot expose their contents when the feature is disabled or rolled back.
CREATE TABLE IF NOT EXISTS targeted_notices (
 id TEXT PRIMARY KEY,
 author_id TEXT NOT NULL REFERENCES accounts(id),
 recipient_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','important','urgent')),
 pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
 published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 starts_at INTEGER,
 ends_at INTEGER,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(starts_at IS NULL OR ends_at IS NULL OR starts_at<ends_at)
);
CREATE INDEX IF NOT EXISTS targeted_notices_recipient ON targeted_notices(recipient_id,published,starts_at,ends_at);
CREATE TABLE IF NOT EXISTS targeted_notice_reads (
 notice_id TEXT PRIMARY KEY REFERENCES targeted_notices(id) ON DELETE CASCADE,
 read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER IF NOT EXISTS audit_targeted_notice_create AFTER INSERT ON targeted_notices BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.author_id,'notice.targeted.create',NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS audit_targeted_notice_update AFTER UPDATE ON targeted_notices BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.author_id,'notice.targeted.update',NEW.id);
END;
