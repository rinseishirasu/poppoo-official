CREATE TABLE management_handover_items (
 id TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 manager_id TEXT NOT NULL,
 slot TEXT NOT NULL CHECK(slot IN ('primary','deputy')),
 assignment_revision INTEGER NOT NULL CHECK(assignment_revision>0),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 2000),
 state TEXT NOT NULL CHECK(state IN ('pending','acknowledged','completed','withdrawn')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX management_handover_scope ON management_handover_items(member_id,manager_id,slot,assignment_revision,state);
CREATE TRIGGER management_handover_create BEFORE INSERT ON management_handover_items
 WHEN NEW.state<>'pending' OR NEW.revision<>1 OR NEW.actor_id<>NEW.member_id
 OR NOT EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=NEW.member_id AND x.manager_id=NEW.manager_id AND x.slot=NEW.slot AND x.revision=NEW.assignment_revision)
 BEGIN SELECT RAISE(ABORT,'Handover scope unavailable'); END;
CREATE TRIGGER management_handover_update BEFORE UPDATE ON management_handover_items
 WHEN NEW.id<>OLD.id OR NEW.member_id<>OLD.member_id OR NEW.manager_id<>OLD.manager_id OR NEW.slot<>OLD.slot OR NEW.assignment_revision<>OLD.assignment_revision OR NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.created_at<>OLD.created_at OR NEW.revision<>OLD.revision+1
 OR NOT ((NEW.actor_id=OLD.member_id AND OLD.state<>'withdrawn' AND NEW.state='withdrawn' AND EXISTS(SELECT 1 FROM accounts WHERE id=NEW.actor_id AND role='member' AND status='active')) OR
 (NEW.actor_id=OLD.manager_id AND ((OLD.state='pending' AND NEW.state='acknowledged') OR (OLD.state='acknowledged' AND NEW.state='completed')) AND EXISTS(SELECT 1 FROM management_active_assignments x WHERE x.member_id=OLD.member_id AND x.manager_id=OLD.manager_id AND x.slot=OLD.slot AND x.revision=OLD.assignment_revision)))
 BEGIN SELECT RAISE(ABORT,'Handover transition unavailable'); END;
CREATE TRIGGER management_handover_added AFTER INSERT ON management_handover_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'handover.pending',NEW.id);
END;
CREATE TRIGGER management_handover_changed AFTER UPDATE ON management_handover_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'handover.'||NEW.state,NEW.id);
END;
