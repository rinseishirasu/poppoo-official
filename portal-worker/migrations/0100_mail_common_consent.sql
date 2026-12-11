CREATE TABLE mail_common_consents (
 local_part TEXT NOT NULL,
 assignment_revision INTEGER NOT NULL,
 member_id TEXT NOT NULL,
 account_id TEXT NOT NULL,
 route_revision INTEGER NOT NULL,
 decision TEXT NOT NULL,
 decided_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX mail_common_consents_assignment ON mail_common_consents(local_part, assignment_revision);
CREATE INDEX mail_common_consents_member ON mail_common_consents(member_id);
