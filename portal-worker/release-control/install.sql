-- Dedicated poppoo-release-control database ONLY. Never execute against business D1.
CREATE TABLE release_barrier (singleton INTEGER PRIMARY KEY CHECK(singleton=1), epoch INTEGER NOT NULL CHECK(epoch>=0), owner TEXT, CHECK(owner IS NULL OR length(owner) BETWEEN 1 AND 20));
INSERT INTO release_barrier(singleton,epoch,owner) VALUES(1,0,NULL);
CREATE TABLE release_invocations (id TEXT PRIMARY KEY NOT NULL, epoch INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('http','cron')));
