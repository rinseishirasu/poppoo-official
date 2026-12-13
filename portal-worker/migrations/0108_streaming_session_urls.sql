-- LIVE P4b: URL history separate from state history; NULL explicitly removes a link.
CREATE TABLE streaming_session_urls (
 member_id TEXT NOT NULL,
 schedule_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>=1),
 account_id TEXT NOT NULL,
 request_id TEXT NOT NULL CHECK(length(request_id) BETWEEN 1 AND 128),
 session_revision INTEGER NOT NULL CHECK(typeof(session_revision)='integer' AND session_revision>=1),
 recorded_at INTEGER NOT NULL CHECK(typeof(recorded_at)='integer' AND recorded_at>=0),
 url TEXT CHECK(url IS NULL OR (length(url)<=500 AND url LIKE 'https://reality.app/viewer/%')),
 PRIMARY KEY(member_id,schedule_id,revision),
 UNIQUE(account_id,request_id),
 FOREIGN KEY(member_id,schedule_id,session_revision) REFERENCES streaming_session_history(member_id,schedule_id,revision)
);
