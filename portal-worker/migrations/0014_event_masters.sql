-- Apply only once after 0013; maintenance required. Existing records are retained unchanged.
CREATE TABLE IF NOT EXISTS event_masters (
 id TEXT PRIMARY KEY, event_key TEXT NOT NULL UNIQUE,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 150),
 kind TEXT NOT NULL CHECK(kind IN ('app','agency','other')),
 organizer TEXT NOT NULL DEFAULT '', starts_at TEXT NOT NULL, ends_at TEXT NOT NULL CHECK(ends_at>starts_at),
 url TEXT NOT NULL DEFAULT '', actor_id TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, merged_into TEXT REFERENCES event_masters(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS event_master_jobs (
 id TEXT PRIMARY KEY, master_id TEXT NOT NULL REFERENCES event_masters(id), master_revision INTEGER NOT NULL,
 target_id TEXT REFERENCES event_masters(id), target_revision INTEGER,
 proposal TEXT NOT NULL CHECK(json_valid(proposal)), event_key TEXT NOT NULL,
 actor_id TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'prepared' CHECK(state IN ('prepared','ready','applying','done','cancelled')),
 commit_sha TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE participation_events ADD COLUMN master_id TEXT REFERENCES event_masters(id);
CREATE UNIQUE INDEX event_master_member_active ON participation_events(master_id,member_id) WHERE master_id IS NOT NULL AND state<>'cancelled';
CREATE UNIQUE INDEX event_key_member_active ON participation_events(member_id,json_extract(payload,'$.eventKey')) WHERE json_extract(payload,'$.eventKey') IS NOT NULL AND state<>'cancelled';
CREATE TRIGGER IF NOT EXISTS audit_event_master_insert AFTER INSERT ON event_masters BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.master.create',NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS guard_event_master_update BEFORE UPDATE ON event_masters BEGIN
 SELECT CASE WHEN OLD.id<>NEW.id OR OLD.merged_into IS NOT NULL OR NEW.revision<>OLD.revision+1 OR (EXISTS(SELECT 1 FROM event_master_jobs j WHERE (j.master_id=OLD.id OR j.target_id=OLD.id OR j.event_key=NEW.event_key) AND j.state IN ('prepared','ready','applying')) AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=OLD.id AND j.state='applying' AND j.master_revision=OLD.revision AND j.actor_id=NEW.actor_id)) OR (EXISTS(SELECT 1 FROM participation_events WHERE master_id=OLD.id AND (state NOT IN ('private','pending','returned') OR was_public<>0 OR commit_sha IS NOT NULL OR remove_requested<>0)) AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=OLD.id AND j.state='applying' AND j.master_revision=OLD.revision AND j.actor_id=NEW.actor_id)) OR EXISTS(SELECT 1 FROM participation_events p WHERE p.master_id=OLD.id AND COALESCE(json_extract(p.payload,'$.result'),'')<>'' AND COALESCE((SELECT ends_at FROM event_masters WHERE id=NEW.merged_into),NEW.ends_at)>strftime('%Y-%m-%dT%H:%M:%fZ','now')) OR EXISTS(SELECT 1 FROM event_masters WHERE merged_into=OLD.id) OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') OR (NEW.merged_into IS NOT NULL AND (NEW.merged_into=OLD.id OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.merged_into AND merged_into IS NULL))) THEN RAISE(ABORT,'event master in use or unavailable') END;
END;
CREATE TRIGGER IF NOT EXISTS guard_event_master_delete BEFORE DELETE ON event_masters BEGIN
 SELECT RAISE(ABORT,'event master history retained');
END;
CREATE TRIGGER IF NOT EXISTS audit_event_master_update AFTER UPDATE ON event_masters BEGIN
 INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,CASE WHEN NEW.merged_into IS NULL THEN 'event.master.edit' ELSE 'event.master.merge' END,NEW.id);
END;
CREATE TRIGGER IF NOT EXISTS guard_event_participant_insert BEFORE INSERT ON participation_events WHEN NEW.master_id IS NOT NULL BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.account_id AND member_id=NEW.member_id AND role='member' AND status='active') OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND status='active' AND (role='admin' OR id=NEW.account_id)) OR (SELECT COUNT(*) FROM participation_events WHERE account_id=NEW.account_id AND state<>'cancelled')>=100 OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.master_id AND merged_into IS NULL AND event_key=json_extract(NEW.payload,'$.eventKey')) THEN RAISE(ABORT,'participant unavailable') END;
END;
-- Single-statement propagation: SQLite aborts the master update and all child updates on a uniqueness conflict.
CREATE TRIGGER IF NOT EXISTS sync_event_master_participants AFTER UPDATE ON event_masters BEGIN
 UPDATE participation_events SET
 master_id=COALESCE(NEW.merged_into,NEW.id),
 payload=json_set(payload,
 '$.title',(SELECT title FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.kind',(SELECT kind FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.organizer',(SELECT organizer FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.start',(SELECT starts_at FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.end',(SELECT ends_at FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.url',(SELECT url FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.eventKey',(SELECT event_key FROM event_masters WHERE id=COALESCE(NEW.merged_into,NEW.id)),
 '$.externalPermission',json(CASE WHEN state='published' AND EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=OLD.id AND j.state='applying' AND j.master_revision=OLD.revision AND j.actor_id=NEW.actor_id) THEN 'true' ELSE 'false' END)),
 state=CASE WHEN state='published' AND EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=OLD.id AND j.state='applying' AND j.master_revision=OLD.revision AND j.actor_id=NEW.actor_id) THEN 'published' WHEN state='private' THEN 'private' ELSE 'returned' END,
 commit_sha=CASE WHEN state='published' AND EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=OLD.id AND j.state='applying' AND j.master_revision=OLD.revision AND j.actor_id=NEW.actor_id) THEN (SELECT commit_sha FROM event_master_jobs WHERE master_id=OLD.id AND state='applying') ELSE commit_sha END,
 note='イベント共通情報が変更されました。開催期間・結果・掲載許諾を確認し、必要に応じて再申請してください。',
 actor_id=NEW.actor_id, revision=revision+1, updated_at=CURRENT_TIMESTAMP
 WHERE master_id=OLD.id;
END;
-- Pending public proposals reserve their normalized key; private activity does not reserve it.
CREATE UNIQUE INDEX event_pending_proposal_key ON participation_events(json_extract(payload,'$.eventKey')) WHERE master_id IS NULL AND state='pending' AND was_public=0 AND json_extract(payload,'$.eventKey') IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS guard_event_unlinked_insert BEFORE INSERT ON participation_events WHEN NEW.master_id IS NULL AND NEW.state='pending' AND NEW.was_public=0 AND json_extract(NEW.payload,'$.eventKey') IS NOT NULL BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM event_masters WHERE event_key=json_extract(NEW.payload,'$.eventKey')) THEN RAISE(ABORT,'use existing event master') END;
END;
CREATE TRIGGER IF NOT EXISTS guard_event_unlinked_update BEFORE UPDATE OF payload,state,master_id ON participation_events WHEN NEW.master_id IS NULL AND NEW.state='pending' AND NEW.was_public=0 AND json_extract(NEW.payload,'$.eventKey') IS NOT NULL BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM event_masters WHERE event_key=json_extract(NEW.payload,'$.eventKey')) THEN RAISE(ABORT,'use existing event master') END;
END;

CREATE TRIGGER IF NOT EXISTS guard_master_job_insert BEFORE INSERT ON event_master_jobs BEGIN
 SELECT CASE WHEN NEW.state<>'prepared' OR NEW.commit_sha IS NOT NULL OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active')
 OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.master_id AND revision=NEW.master_revision AND merged_into IS NULL)
 OR (json_type(NEW.proposal,'$.imageChange') IS NULL AND EXISTS(SELECT 1 FROM event_masters WHERE merged_into=NEW.master_id))
 OR (json_type(NEW.proposal,'$.imageChange') IS NOT NULL AND (json_type(NEW.proposal,'$.imageChange')<>'object' OR NEW.target_id IS NOT NULL OR COALESCE(json_extract(NEW.proposal,'$.imageChange.revision'),-1)<>COALESCE((SELECT revision FROM event_master_images WHERE master_id=NEW.master_id),0) OR NOT EXISTS(SELECT 1 FROM event_masters m WHERE m.id=NEW.master_id AND m.event_key=NEW.event_key AND m.title=json_extract(NEW.proposal,'$.title') AND m.kind=json_extract(NEW.proposal,'$.kind') AND m.organizer=json_extract(NEW.proposal,'$.organizer') AND m.starts_at=json_extract(NEW.proposal,'$.start') AND m.ends_at=json_extract(NEW.proposal,'$.end') AND m.url=json_extract(NEW.proposal,'$.url'))))
 OR NOT EXISTS(SELECT 1 FROM participation_events WHERE master_id=NEW.master_id AND state='published' AND was_public=1)
 OR EXISTS(SELECT 1 FROM participation_events WHERE master_id=NEW.master_id AND NOT ((state='published' AND was_public=1 AND remove_requested=0) OR (state IN ('private','pending','returned') AND was_public=0 AND commit_sha IS NULL AND remove_requested=0)))
 OR EXISTS(SELECT 1 FROM participation_events p WHERE p.master_id=NEW.master_id AND COALESCE(json_extract(p.payload,'$.result'),'')<>'' AND json_extract(NEW.proposal,'$.end')>strftime('%Y-%m-%dT%H:%M:%fZ','now'))
 OR EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND (j.master_id IN (NEW.master_id,NEW.target_id) OR j.target_id IN (NEW.master_id,NEW.target_id) OR j.event_key=NEW.event_key))
 OR (NEW.target_id IS NULL AND EXISTS(SELECT 1 FROM event_masters WHERE event_key=NEW.event_key AND id<>NEW.master_id))
 OR (NEW.target_id IS NOT NULL AND (NEW.target_id=NEW.master_id OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.target_id AND revision=NEW.target_revision AND merged_into IS NULL AND event_key=NEW.event_key)
 OR EXISTS(SELECT 1 FROM participation_events a JOIN participation_events b ON a.member_id=b.member_id WHERE a.master_id=NEW.master_id AND b.master_id=NEW.target_id AND b.state<>'cancelled')))
 OR EXISTS(SELECT 1 FROM participation_events a JOIN participation_events b ON a.member_id=b.member_id WHERE a.master_id=NEW.master_id AND b.id<>a.id AND b.state<>'cancelled' AND json_extract(b.payload,'$.eventKey')=NEW.event_key)
 THEN RAISE(ABORT,'master correction unavailable') END;
END;
CREATE TRIGGER IF NOT EXISTS guard_master_job_update BEFORE UPDATE ON event_master_jobs BEGIN
 SELECT CASE WHEN OLD.id<>NEW.id OR OLD.master_id<>NEW.master_id OR OLD.master_revision<>NEW.master_revision OR OLD.target_id IS NOT NEW.target_id OR OLD.target_revision IS NOT NEW.target_revision OR OLD.proposal<>NEW.proposal OR OLD.event_key<>NEW.event_key OR OLD.actor_id<>NEW.actor_id
 OR NOT ((OLD.state='prepared' AND NEW.state='ready' AND length(NEW.commit_sha)=40) OR (OLD.state IN ('prepared','ready') AND NEW.state='cancelled' AND NEW.commit_sha IS OLD.commit_sha) OR (OLD.state='ready' AND NEW.state='applying' AND NEW.commit_sha IS OLD.commit_sha) OR (OLD.state='applying' AND NEW.state='done' AND NEW.commit_sha IS OLD.commit_sha))
 THEN RAISE(ABORT,'invalid master job transition') END;
END;
CREATE TRIGGER IF NOT EXISTS guard_master_job_delete BEFORE DELETE ON event_master_jobs BEGIN SELECT RAISE(ABORT,'master job history retained'); END;
CREATE TRIGGER IF NOT EXISTS finish_master_job AFTER UPDATE OF state ON event_master_jobs WHEN NEW.state='applying' BEGIN
 UPDATE event_masters SET
 title=CASE WHEN NEW.target_id IS NULL THEN json_extract(NEW.proposal,'$.title') ELSE title END,
 kind=CASE WHEN NEW.target_id IS NULL THEN json_extract(NEW.proposal,'$.kind') ELSE kind END,
 organizer=CASE WHEN NEW.target_id IS NULL THEN json_extract(NEW.proposal,'$.organizer') ELSE organizer END,
 starts_at=CASE WHEN NEW.target_id IS NULL THEN json_extract(NEW.proposal,'$.start') ELSE starts_at END,
 ends_at=CASE WHEN NEW.target_id IS NULL THEN json_extract(NEW.proposal,'$.end') ELSE ends_at END,
 url=CASE WHEN NEW.target_id IS NULL THEN json_extract(NEW.proposal,'$.url') ELSE url END,
 event_key=CASE WHEN NEW.target_id IS NULL THEN NEW.event_key ELSE event_key END,
 merged_into=NEW.target_id,actor_id=NEW.actor_id,revision=revision+1 WHERE id=NEW.master_id AND revision=NEW.master_revision AND json_type(NEW.proposal,'$.imageChange') IS NULL;
 SELECT CASE WHEN json_type(NEW.proposal,'$.imageChange') IS NULL AND changes()<>1 THEN RAISE(ABORT,'master finish conflict') END;
 INSERT INTO event_master_images(master_id,mime,data,removed,actor_id,master_revision)
 SELECT NEW.master_id,json_extract(NEW.proposal,'$.imageChange.mime'),json_extract(NEW.proposal,'$.imageChange.data'),json_extract(NEW.proposal,'$.imageChange.removed'),NEW.actor_id,NEW.master_revision
 WHERE json_type(NEW.proposal,'$.imageChange')='object'
 ON CONFLICT(master_id) DO UPDATE SET mime=excluded.mime,data=excluded.data,removed=excluded.removed,actor_id=excluded.actor_id,master_revision=excluded.master_revision,revision=event_master_images.revision+1;
 UPDATE participation_events SET commit_sha=NEW.commit_sha,actor_id=NEW.actor_id,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE master_id=NEW.master_id AND state='published' AND was_public=1 AND json_type(NEW.proposal,'$.imageChange')='object';
 UPDATE event_master_jobs SET state='done' WHERE id=NEW.id AND state='applying';
END;
CREATE TRIGGER IF NOT EXISTS lock_master_job_participant_insert BEFORE INSERT ON participation_events WHEN EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND (NEW.master_id IN (j.master_id,j.target_id) OR json_extract(NEW.payload,'$.eventKey')=j.event_key)) BEGIN SELECT RAISE(ABORT,'master correction in progress'); END;
CREATE TRIGGER IF NOT EXISTS lock_master_job_participant_update BEFORE UPDATE ON participation_events WHEN EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready') AND (OLD.master_id IN (j.master_id,j.target_id) OR NEW.master_id IN (j.master_id,j.target_id) OR json_extract(NEW.payload,'$.eventKey')=j.event_key)) BEGIN SELECT RAISE(ABORT,'master correction in progress'); END;
CREATE TRIGGER IF NOT EXISTS lock_master_job_account BEFORE UPDATE OF status,role ON accounts WHEN (OLD.status<>NEW.status OR OLD.role<>NEW.role) AND EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND (j.actor_id=OLD.id OR EXISTS(SELECT 1 FROM participation_events p WHERE p.master_id IN (j.master_id,j.target_id) AND p.account_id=OLD.id))) BEGIN SELECT RAISE(ABORT,'master correction in progress'); END;
CREATE TRIGGER IF NOT EXISTS lock_master_job_new_key BEFORE INSERT ON event_masters WHEN EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND j.event_key=NEW.event_key) BEGIN SELECT RAISE(ABORT,'event key reserved by master correction'); END;

CREATE TABLE IF NOT EXISTS event_master_images (
 master_id TEXT PRIMARY KEY REFERENCES event_masters(id), mime TEXT NOT NULL, data TEXT NOT NULL,
 removed INTEGER NOT NULL CHECK(removed IN (0,1)), actor_id TEXT NOT NULL, master_revision INTEGER NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1,
 CHECK((removed=1 AND mime='' AND data='') OR (removed=0 AND mime IN ('image/png','image/jpeg','image/webp') AND length(data) BETWEEN 1 AND 699052))
);
CREATE TRIGGER IF NOT EXISTS guard_master_image_insert BEFORE INSERT ON event_master_images BEGIN SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.master_id AND revision=NEW.master_revision AND merged_into IS NULL) OR ((EXISTS(SELECT 1 FROM participation_events WHERE master_id=NEW.master_id AND (was_public<>0 OR state IN ('published','publishing','cancelled') OR commit_sha IS NOT NULL)) OR EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND NEW.master_id IN (j.master_id,j.target_id))) AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=NEW.master_id AND j.state='applying' AND j.actor_id=NEW.actor_id AND j.master_revision=NEW.master_revision AND json_type(j.proposal,'$.imageChange')='object' AND json_extract(j.proposal,'$.imageChange.mime')=NEW.mime AND json_extract(j.proposal,'$.imageChange.data')=NEW.data AND json_extract(j.proposal,'$.imageChange.removed')=NEW.removed)) THEN RAISE(ABORT,'image change unavailable') END; END;
CREATE TRIGGER IF NOT EXISTS guard_master_image_update BEFORE UPDATE ON event_master_images BEGIN SELECT CASE WHEN NEW.master_id<>OLD.master_id OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='admin' AND status='active') OR NOT EXISTS(SELECT 1 FROM event_masters WHERE id=NEW.master_id AND revision=NEW.master_revision AND merged_into IS NULL) OR ((EXISTS(SELECT 1 FROM participation_events WHERE master_id=NEW.master_id AND (was_public<>0 OR state IN ('published','publishing','cancelled') OR commit_sha IS NOT NULL)) OR EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.state IN ('prepared','ready','applying') AND NEW.master_id IN (j.master_id,j.target_id))) AND NOT EXISTS(SELECT 1 FROM event_master_jobs j WHERE j.master_id=NEW.master_id AND j.state='applying' AND j.actor_id=NEW.actor_id AND j.master_revision=NEW.master_revision AND json_type(j.proposal,'$.imageChange')='object' AND json_extract(j.proposal,'$.imageChange.mime')=NEW.mime AND json_extract(j.proposal,'$.imageChange.data')=NEW.data AND json_extract(j.proposal,'$.imageChange.removed')=NEW.removed)) THEN RAISE(ABORT,'image change unavailable') END; END;
CREATE TRIGGER IF NOT EXISTS guard_master_image_delete BEFORE DELETE ON event_master_images BEGIN SELECT RAISE(ABORT,'use guarded image removal'); END;
CREATE TRIGGER IF NOT EXISTS audit_master_image_insert AFTER INSERT ON event_master_images BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.master.image',NEW.master_id); END;
CREATE TRIGGER IF NOT EXISTS audit_master_image_update AFTER UPDATE ON event_master_images BEGIN INSERT INTO audit_log(id,actor_id,action,target_id) VALUES(lower(hex(randomblob(16))),NEW.actor_id,'event.master.image',NEW.master_id); END;

CREATE TABLE IF NOT EXISTS cms_event_sessions (
 token_hash TEXT PRIMARY KEY CHECK(length(token_hash)=64),
 parent_hash TEXT NOT NULL UNIQUE REFERENCES sessions(token_hash) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
