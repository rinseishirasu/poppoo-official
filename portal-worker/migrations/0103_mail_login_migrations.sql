CREATE TABLE mail_login_migrations (
 account_id TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL,
 legacy_email TEXT NOT NULL COLLATE NOCASE,
 official_email TEXT NOT NULL COLLATE NOCASE,
 operation_id TEXT NOT NULL,
 migrated_at INTEGER NOT NULL,
 legacy_expires_at INTEGER NOT NULL,
 actor_id TEXT NOT NULL
);
CREATE UNIQUE INDEX mail_login_migrations_legacy ON mail_login_migrations(legacy_email);
CREATE UNIQUE INDEX mail_login_migrations_official ON mail_login_migrations(official_email);
