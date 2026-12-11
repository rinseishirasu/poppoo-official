CREATE TABLE mail_common_assignments (
 local_part TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 updated_by TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX mail_common_assignments_member ON mail_common_assignments (member_id);
