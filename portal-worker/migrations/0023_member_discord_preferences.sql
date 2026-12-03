CREATE TABLE member_discord_preferences (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 webhook_ciphertext TEXT NOT NULL,
 webhook_iv TEXT NOT NULL,
 notices INTEGER NOT NULL DEFAULT 1 CHECK(notices IN (0,1)),
 surveys INTEGER NOT NULL DEFAULT 1 CHECK(surveys IN (0,1)),
 collab INTEGER NOT NULL DEFAULT 1 CHECK(collab IN (0,1)),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
