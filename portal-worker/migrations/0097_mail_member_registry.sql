CREATE TABLE mail_member_addresses (
 address TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL UNIQUE,
 state TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 retired_at INTEGER
);
CREATE TABLE mail_forwarding_requests (
 member_id TEXT PRIMARY KEY NOT NULL,
 destination TEXT NOT NULL,
 provider_destination_id TEXT,
 proof_hash TEXT,
 proof_expires_at INTEGER,
 proof_verified_at INTEGER,
 state TEXT NOT NULL,
 revision INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE TABLE mail_member_routes (
 member_id TEXT PRIMARY KEY NOT NULL,
 provider_rule_id TEXT NOT NULL UNIQUE,
 destination TEXT NOT NULL,
 revision INTEGER NOT NULL,
 state TEXT NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX mail_member_addresses_state ON mail_member_addresses (state);
CREATE INDEX mail_forwarding_requests_state ON mail_forwarding_requests (state, updated_at);
