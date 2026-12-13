-- LIVE P3a: append-only self-reported occurrence state. Millisecond timestamps.
CREATE TABLE streaming_session_history (
 member_id TEXT NOT NULL CHECK(length(member_id) BETWEEN 1 AND 64),
 schedule_id TEXT NOT NULL CHECK(length(schedule_id) BETWEEN 1 AND 128),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>=1),
 account_id TEXT NOT NULL CHECK(length(account_id)>0),
 request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 128),
 state TEXT NOT NULL CHECK(state IN ('started','ended')),
 recorded_at INTEGER NOT NULL CHECK(typeof(recorded_at)='integer' AND recorded_at>=0),
 expires_at INTEGER,
 PRIMARY KEY(member_id,schedule_id,revision),
 UNIQUE(account_id,request_id),
 CHECK((state='started' AND typeof(expires_at)='integer' AND expires_at>recorded_at) OR (state='ended' AND expires_at IS NULL))
);
CREATE INDEX streaming_session_owner_history ON streaming_session_history(account_id,member_id,schedule_id,revision);
