CREATE TABLE social_link_api_permits (
 id TEXT PRIMARY KEY,
 reserved_at INTEGER NOT NULL
);
CREATE INDEX social_link_api_permits_time ON social_link_api_permits(reserved_at);
