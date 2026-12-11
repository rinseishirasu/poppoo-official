CREATE TABLE mail_common_routes (
 local_part TEXT PRIMARY KEY NOT NULL,
 assignment_revision INTEGER NOT NULL,
 member_id TEXT NOT NULL,
 route_revision INTEGER NOT NULL,
 destination TEXT NOT NULL,
 provider_rule_id TEXT,
 operation_id TEXT NOT NULL,
 state TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX mail_common_routes_provider ON mail_common_routes(provider_rule_id);
CREATE INDEX mail_common_routes_member ON mail_common_routes(member_id);
