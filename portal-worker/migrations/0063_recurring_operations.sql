CREATE TABLE operations_recurring_templates (
 id TEXT PRIMARY KEY NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(body)<=2000),
 priority TEXT NOT NULL CHECK(priority IN ('low','normal','high')),
 cadence TEXT NOT NULL CHECK(cadence IN ('daily','weekly','monthly')),
 anchor_date TEXT NOT NULL CHECK(date(anchor_date,'+0 days') IS anchor_date),
 assignee_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
 enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE operations_recurring_occurrences (
 template_id TEXT NOT NULL REFERENCES operations_recurring_templates(id),
 occurrence_date TEXT NOT NULL CHECK(date(occurrence_date,'+0 days') IS occurrence_date),
 task_id TEXT NOT NULL UNIQUE,
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(template_id,occurrence_date)
);
CREATE TRIGGER operations_recurring_template_insert BEFORE INSERT ON operations_recurring_templates
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id) OR (NEW.assignee_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM accounts WHERE id=NEW.assignee_id AND role='admin' AND status='active'))
 BEGIN SELECT RAISE(ABORT,'Recurring template unavailable'); END;
CREATE TRIGGER operations_recurring_template_update BEFORE UPDATE ON operations_recurring_templates
 WHEN NEW.id<>OLD.id OR NEW.revision<>OLD.revision+1 OR NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.priority<>OLD.priority OR NEW.cadence<>OLD.cadence OR NEW.anchor_date<>OLD.anchor_date OR NEW.assignee_id IS NOT OLD.assignee_id OR NEW.created_at<>OLD.created_at OR NEW.enabled=OLD.enabled OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 BEGIN SELECT RAISE(ABORT,'Recurring template update unavailable'); END;
CREATE TRIGGER operations_recurring_template_added AFTER INSERT ON operations_recurring_templates BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'recurring.create',NEW.id);
END;
CREATE TRIGGER operations_recurring_template_changed AFTER UPDATE ON operations_recurring_templates BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'recurring.enabled.'||NEW.enabled,NEW.id);
END;
CREATE TRIGGER operations_recurring_occurrence_insert BEFORE INSERT ON operations_recurring_occurrences
 WHEN NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM operations_recurring_templates t WHERE t.id=NEW.template_id AND t.enabled=1 AND NEW.occurrence_date>=t.anchor_date
 AND NEW.occurrence_date BETWEEN date('now','+9 hours','-31 days') AND date('now','+9 hours','+31 days')
 AND (t.assignee_id IS NULL OR EXISTS(SELECT 1 FROM accounts WHERE id=t.assignee_id AND role='admin' AND status='active'))
 AND (t.cadence='daily' OR (t.cadence='weekly' AND strftime('%w',NEW.occurrence_date)=strftime('%w',t.anchor_date)) OR (t.cadence='monthly' AND CAST(strftime('%d',NEW.occurrence_date) AS INTEGER)=MIN(CAST(strftime('%d',t.anchor_date) AS INTEGER),CAST(strftime('%d',date(NEW.occurrence_date,'start of month','+1 month','-1 day')) AS INTEGER)))))
 BEGIN SELECT RAISE(ABORT,'Recurring occurrence unavailable'); END;
CREATE TRIGGER operations_recurring_occurrence_added AFTER INSERT ON operations_recurring_occurrences BEGIN
 INSERT INTO operations_tasks(id,title,body,priority,status,due_date,assignee_id,actor_id)
 SELECT NEW.task_id,title,body,priority,'open',NEW.occurrence_date,assignee_id,NEW.actor_id FROM operations_recurring_templates WHERE id=NEW.template_id;
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'recurring.generate',NEW.task_id);
END;
CREATE TRIGGER operations_recurring_occurrence_no_update BEFORE UPDATE ON operations_recurring_occurrences BEGIN SELECT RAISE(ABORT,'Occurrence retained'); END;
CREATE TRIGGER operations_recurring_occurrence_no_delete BEFORE DELETE ON operations_recurring_occurrences BEGIN SELECT RAISE(ABORT,'Occurrence retained'); END;
