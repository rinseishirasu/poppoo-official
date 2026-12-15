CREATE TABLE liver_rank_news_jobs (
 id TEXT PRIMARY KEY,
 member_id TEXT NOT NULL,
 account_id TEXT NOT NULL,
 confirmation_revision INTEGER NOT NULL,
 confirmed_at INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'queued',
 candidate_sha TEXT,
 reason TEXT,
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX liver_rank_news_event ON liver_rank_news_jobs(account_id,confirmation_revision);
CREATE INDEX liver_rank_news_state ON liver_rank_news_jobs(state,created_at);
