CREATE TABLE streaming_recurring_exceptions (
 revision_key TEXT PRIMARY KEY NOT NULL,
 rule_id TEXT NOT NULL,
 occurrence_date TEXT NOT NULL,
 revision INTEGER NOT NULL,
 account_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 skipped INTEGER NOT NULL,
 recorded_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX streaming_recurring_exception_revision ON streaming_recurring_exceptions(rule_id,occurrence_date,revision);
CREATE INDEX streaming_recurring_exception_owner ON streaming_recurring_exceptions(account_id,member_id,rule_id,occurrence_date);
