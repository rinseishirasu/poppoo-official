CREATE TABLE social_link_templates (
 kind TEXT NOT NULL,
 revision INTEGER NOT NULL,
 template TEXT NOT NULL,
 saved_at INTEGER NOT NULL,
 actor_id TEXT NOT NULL
);
CREATE UNIQUE INDEX social_link_templates_revision ON social_link_templates(kind,revision);
