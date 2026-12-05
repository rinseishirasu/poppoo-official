CREATE TABLE system_incidents (
 id TEXT PRIMARY KEY NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 service TEXT NOT NULL CHECK(service IN ('website','portal','database','notification','other')),
 severity TEXT NOT NULL CHECK(severity IN ('minor','major','critical')),
 state TEXT NOT NULL CHECK(state IN ('open','investigating','mitigated','resolved','closed')),
 note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 2000),
 followup TEXT NOT NULL DEFAULT '' CHECK(length(followup)<=2000),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE system_incident_history (
 incident_id TEXT NOT NULL REFERENCES system_incidents(id),
 revision INTEGER NOT NULL,
 severity TEXT NOT NULL,
 state TEXT NOT NULL,
 note TEXT NOT NULL,
 followup TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(incident_id,revision)
);
CREATE INDEX system_incident_queue ON system_incidents(state,updated_at,id);
CREATE TRIGGER system_incident_insert BEFORE INSERT ON system_incidents
 WHEN NEW.revision<>1 OR NEW.state<>'open' OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 BEGIN SELECT RAISE(ABORT,'Incident unavailable'); END;
CREATE TRIGGER system_incident_update BEFORE UPDATE ON system_incidents
 WHEN NEW.id<>OLD.id OR NEW.title<>OLD.title OR NEW.service<>OLD.service OR NEW.created_at<>OLD.created_at OR NEW.revision<>OLD.revision+1
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR OLD.state='closed'
 OR NOT (NEW.state=OLD.state OR (OLD.state='open' AND NEW.state='investigating') OR (OLD.state='investigating' AND NEW.state IN ('mitigated','resolved')) OR (OLD.state='mitigated' AND NEW.state IN ('investigating','resolved')) OR (OLD.state='resolved' AND NEW.state IN ('investigating','closed')))
 OR (NEW.state='closed' AND length(trim(NEW.followup))=0)
 BEGIN SELECT RAISE(ABORT,'Incident transition unavailable'); END;
CREATE TRIGGER system_incident_added AFTER INSERT ON system_incidents BEGIN
 INSERT INTO system_incident_history(incident_id,revision,severity,state,note,followup,actor_id) VALUES(NEW.id,NEW.revision,NEW.severity,NEW.state,NEW.note,NEW.followup,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'incident.'||NEW.state,NEW.id);
END;
CREATE TRIGGER system_incident_changed AFTER UPDATE ON system_incidents BEGIN
 INSERT INTO system_incident_history(incident_id,revision,severity,state,note,followup,actor_id) VALUES(NEW.id,NEW.revision,NEW.severity,NEW.state,NEW.note,NEW.followup,NEW.actor_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'incident.'||NEW.state,NEW.id);
END;
CREATE TRIGGER system_incident_no_delete BEFORE DELETE ON system_incidents BEGIN SELECT RAISE(ABORT,'Incident retained'); END;
CREATE TRIGGER system_incident_history_no_update BEFORE UPDATE ON system_incident_history BEGIN SELECT RAISE(ABORT,'Incident history retained'); END;
CREATE TRIGGER system_incident_history_no_delete BEFORE DELETE ON system_incident_history BEGIN SELECT RAISE(ABORT,'Incident history retained'); END;
