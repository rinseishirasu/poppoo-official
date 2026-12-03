-- Additive only. Apply before enabling C1. Existing notices remain public to all members.
CREATE TABLE IF NOT EXISTS notice_metadata (
 notice_id TEXT PRIMARY KEY REFERENCES portal_notices(id) ON DELETE CASCADE,
 priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('normal','important','urgent')),
 pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
 starts_at INTEGER,
 ends_at INTEGER,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(starts_at IS NULL OR ends_at IS NULL OR starts_at < ends_at)
);
CREATE INDEX IF NOT EXISTS notice_metadata_display ON notice_metadata(pinned,priority,starts_at,ends_at);
-- Targeting is deliberately deferred until every member read path is guarded.
