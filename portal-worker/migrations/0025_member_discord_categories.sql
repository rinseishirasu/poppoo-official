ALTER TABLE member_discord_preferences ADD COLUMN target INTEGER NOT NULL DEFAULT 1 CHECK(target IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN reminder INTEGER NOT NULL DEFAULT 1 CHECK(reminder IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN decision INTEGER NOT NULL DEFAULT 1 CHECK(decision IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN cancel INTEGER NOT NULL DEFAULT 1 CHECK(cancel IN (0,1));
ALTER TABLE member_discord_preferences ADD COLUMN generation TEXT NOT NULL DEFAULT '';
UPDATE member_discord_preferences SET target=notices,reminder=surveys,decision=collab,cancel=collab,generation=lower(hex(randomblob(16)));
