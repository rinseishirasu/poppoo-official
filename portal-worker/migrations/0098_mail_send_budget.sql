CREATE TABLE mail_send_attempts (
 id TEXT PRIMARY KEY NOT NULL,
 account_id TEXT NOT NULL,
 attempted_at INTEGER NOT NULL
);
CREATE INDEX mail_send_attempts_time ON mail_send_attempts (attempted_at);
CREATE INDEX mail_send_attempts_account_time ON mail_send_attempts (account_id, attempted_at);
