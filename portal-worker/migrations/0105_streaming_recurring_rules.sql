-- LIVE P1b: append-only recurring rule revisions, private to the portal.
-- Retain original account ownership even if an account is removed.
CREATE TABLE streaming_recurring_rules (
 rule_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>=1),
 account_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 weekdays_mask INTEGER NOT NULL CHECK(typeof(weekdays_mask)='integer' AND weekdays_mask BETWEEN 1 AND 127),
 start_time TEXT NOT NULL CHECK(length(start_time)=5 AND start_time GLOB '[0-2][0-9]:[0-5][0-9]' AND substr(start_time,1,2)<='23'),
 duration_minutes INTEGER NOT NULL CHECK(typeof(duration_minutes)='integer' AND duration_minutes BETWEEN 15 AND 1440),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 valid_from TEXT NOT NULL CHECK(length(valid_from)=10 AND valid_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
 valid_until TEXT CHECK(valid_until IS NULL OR (length(valid_until)=10 AND valid_until GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND valid_until>=valid_from)),
 recorded_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(rule_id,revision)
);
CREATE INDEX streaming_recurring_rules_owner ON streaming_recurring_rules(account_id,member_id,rule_id,revision);
