CREATE TABLE creative_asset_versions (
 resource_id TEXT NOT NULL REFERENCES member_support_resources(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL CHECK(revision>0),
 title TEXT NOT NULL,
 published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(resource_id,revision)
);
-- Record approved publication revisions only; never duplicate resource URLs or body text.
CREATE TRIGGER creative_asset_version_published AFTER UPDATE ON member_support_resources
 WHEN NEW.category='asset' AND NEW.state='published'
 BEGIN INSERT INTO creative_asset_versions(resource_id,revision,title) VALUES(NEW.id,NEW.revision,NEW.title); END;
