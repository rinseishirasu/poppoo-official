ALTER TABLE member_discord_preferences ADD COLUMN staff_notice INTEGER NOT NULL DEFAULT 0 CHECK(staff_notice IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN manager_meeting INTEGER NOT NULL DEFAULT 0 CHECK(manager_meeting IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN staff_deadline INTEGER NOT NULL DEFAULT 0 CHECK(staff_deadline IN (0,1));
