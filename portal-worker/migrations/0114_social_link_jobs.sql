CREATE TABLE social_link_control (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 baseline_sha TEXT NOT NULL CHECK(length(baseline_sha)=40 AND baseline_sha NOT GLOB '*[^0-9a-f]*'),
 initialized_at INTEGER NOT NULL CHECK(initialized_at>0),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE TABLE social_link_jobs (
 source_kind TEXT NOT NULL CHECK(source_kind IN ('news','member')),
 source_id TEXT NOT NULL CHECK(length(source_id) BETWEEN 1 AND 128 AND source_id NOT GLOB '*[^a-zA-Z0-9_-]*'),
 state TEXT NOT NULL CHECK(state IN ('baseline','queued','sending','accepted','published','uncertain','rejected','cancelled')),
 post_text TEXT CHECK(post_text IS NULL OR length(post_text) BETWEEN 1 AND 1000),
 template_revision INTEGER NOT NULL DEFAULT 0 CHECK(template_revision>=0),
 source_sha TEXT NOT NULL CHECK(length(source_sha)=40 AND source_sha NOT GLOB '*[^0-9a-f]*'),
 provider_id TEXT UNIQUE CHECK(provider_id IS NULL OR length(provider_id) BETWEEN 1 AND 256),
 reason TEXT CHECK(reason IS NULL OR reason IN ('ambiguous','stale','provider_rejected','not_public','operator_cancelled')),
 created_at INTEGER NOT NULL CHECK(created_at>0),
 updated_at INTEGER NOT NULL CHECK(updated_at>=created_at),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(source_kind,source_id),
 CHECK((state='baseline' AND post_text IS NULL) OR (state<>'baseline' AND post_text IS NOT NULL)),
 CHECK((state IN ('accepted','published') AND provider_id IS NOT NULL) OR (state NOT IN ('accepted','published') AND provider_id IS NULL)),
 CHECK((state IN ('baseline','queued','sending','accepted','published') AND reason IS NULL) OR (state='uncertain' AND reason IN ('ambiguous','stale') AND reason IS NOT NULL) OR (state='rejected' AND reason='provider_rejected' AND reason IS NOT NULL) OR (state='cancelled' AND reason IN ('not_public','operator_cancelled') AND reason IS NOT NULL))
);
CREATE INDEX social_link_jobs_queue ON social_link_jobs(state,created_at,source_kind,source_id);
