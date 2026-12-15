CREATE TABLE liver_rank_history (
 member_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 account_id TEXT NOT NULL,
 request_id TEXT NOT NULL,
 action TEXT NOT NULL,
 rank TEXT,
 public_opt_in INTEGER NOT NULL DEFAULT 0,
 news_opt_in INTEGER NOT NULL DEFAULT 0,
 reminder_enabled INTEGER NOT NULL DEFAULT 1,
 schedule_json TEXT NOT NULL,
 recorded_at INTEGER NOT NULL,
 confirmed_at INTEGER,
 changed_at INTEGER,
 correction_reason TEXT,
 target_account_id TEXT,
 assignment_slot TEXT,
 assignment_revision INTEGER
);
CREATE UNIQUE INDEX liver_rank_member_revision ON liver_rank_history(member_id,revision);
CREATE UNIQUE INDEX liver_rank_request ON liver_rank_history(account_id,request_id);
