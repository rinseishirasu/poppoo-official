CREATE TABLE mail_route_attestations (
 member_id TEXT PRIMARY KEY NOT NULL,
 provider_rule_id TEXT NOT NULL UNIQUE,
 route_revision INTEGER NOT NULL,
 provider_destination_id TEXT NOT NULL,
 proof_verified_at INTEGER NOT NULL,
 recorded_at INTEGER NOT NULL
);
