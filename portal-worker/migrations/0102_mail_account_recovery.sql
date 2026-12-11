CREATE TABLE mail_account_recovery (
 token_hash TEXT PRIMARY KEY NOT NULL,
 account_id TEXT NOT NULL,
 route_revision INTEGER NOT NULL,
 destination TEXT NOT NULL,
 credential_hash TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 redeemed_operation TEXT,
 created_at INTEGER NOT NULL
);
CREATE INDEX mail_account_recovery_account ON mail_account_recovery(account_id, expires_at);
