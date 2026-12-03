-- New categories are explicit opt-in, independent of existing communication settings.
ALTER TABLE member_discord_preferences ADD COLUMN support_reply INTEGER NOT NULL DEFAULT 0 CHECK(support_reply IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN support_state INTEGER NOT NULL DEFAULT 0 CHECK(support_state IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN support_deadline INTEGER NOT NULL DEFAULT 0 CHECK(support_deadline IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN support_resource INTEGER NOT NULL DEFAULT 0 CHECK(support_resource IN (0,1));
