CREATE TABLE streaming_recurring_rules (
 revision_key TEXT PRIMARY KEY NOT NULL,
 rule_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 account_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 weekdays_mask INTEGER NOT NULL,
 start_time TEXT NOT NULL,
 duration_minutes INTEGER NOT NULL,
 title TEXT NOT NULL,
 enabled INTEGER NOT NULL,
 valid_from TEXT NOT NULL,
 valid_until TEXT,
 recorded_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX streaming_recurring_rules_revision ON streaming_recurring_rules(rule_id,revision);
CREATE INDEX streaming_recurring_rules_owner ON streaming_recurring_rules(account_id,member_id,rule_id,revision);
