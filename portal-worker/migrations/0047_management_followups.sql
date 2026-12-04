CREATE TABLE management_review_cycles (
 member_id TEXT NOT NULL,
 manager_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 assignment_revision INTEGER NOT NULL CHECK(assignment_revision>0),
 interval_days INTEGER NOT NULL CHECK(interval_days IN (0,7,14,30,60,90)),
 anchor_date TEXT NOT NULL CHECK(length(anchor_date)=10 AND date(anchor_date,'+0 days') IS anchor_date),
 revision INTEGER NOT NULL CHECK(revision>0),
 PRIMARY KEY(member_id,manager_id,slot,assignment_revision)
);
CREATE TABLE management_cases (
 id TEXT PRIMARY KEY,
 member_id TEXT NOT NULL,
 manager_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 assignment_revision INTEGER NOT NULL CHECK(assignment_revision>0),
 creator_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 2000),
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','doing','closed')),
 note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=1000),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(creator_id IN (member_id,manager_id)),
 CHECK(actor_id IN (member_id,manager_id))
);
CREATE INDEX management_case_scope ON management_cases(member_id,manager_id,slot,assignment_revision,state,updated_at,id);
CREATE TRIGGER management_cycle_create BEFORE INSERT ON management_review_cycles
 WHEN NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)
 BEGIN SELECT RAISE(ABORT,'cycle unavailable'); END;
CREATE TRIGGER management_cycle_update BEFORE UPDATE ON management_review_cycles
 WHEN NEW.member_id<>OLD.member_id OR NEW.manager_id<>OLD.manager_id OR NEW.slot<>OLD.slot OR NEW.assignment_revision<>OLD.assignment_revision OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)
 BEGIN SELECT RAISE(ABORT,'cycle unavailable'); END;
CREATE TRIGGER management_cycle_no_delete BEFORE DELETE ON management_review_cycles BEGIN SELECT RAISE(ABORT,'cycle retained'); END;
CREATE TRIGGER management_case_create BEFORE INSERT ON management_cases
 WHEN NEW.revision<>1 OR NEW.state<>'open' OR NEW.note<>'' OR NEW.actor_id<>NEW.creator_id
 OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)
 BEGIN SELECT RAISE(ABORT,'case unavailable'); END;
CREATE TRIGGER management_case_update BEFORE UPDATE ON management_cases
 WHEN NEW.id<>OLD.id OR NEW.member_id<>OLD.member_id OR NEW.manager_id<>OLD.manager_id OR NEW.slot<>OLD.slot OR NEW.assignment_revision<>OLD.assignment_revision OR NEW.creator_id<>OLD.creator_id OR NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.created_at<>OLD.created_at
 OR OLD.state='closed' OR NEW.state=OLD.state OR NEW.revision<>OLD.revision+1 OR NEW.actor_id<>NEW.manager_id OR length(trim(NEW.note))=0
 OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)
 BEGIN SELECT RAISE(ABORT,'case unavailable'); END;
CREATE TRIGGER management_case_no_delete BEFORE DELETE ON management_cases BEGIN SELECT RAISE(ABORT,'case retained'); END;
CREATE TRIGGER management_case_audit_create AFTER INSERT ON management_cases BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'management.case.create',NEW.id); END;
CREATE TRIGGER management_case_audit_update AFTER UPDATE ON management_cases BEGIN INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'management.case.'||NEW.state,NEW.id); END;
