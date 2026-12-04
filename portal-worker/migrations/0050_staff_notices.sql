CREATE TABLE staff_notices (
 id TEXT PRIMARY KEY,
 scope_kind TEXT NOT NULL CHECK(scope_kind IN ('department','position')),
 scope_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 3000),
 priority TEXT NOT NULL CHECK(priority IN ('normal','important','urgent')),
 state TEXT NOT NULL DEFAULT 'published' CHECK(state IN ('published','withdrawn')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE staff_notice_recipients (
 notice_id TEXT NOT NULL REFERENCES staff_notices(id),
 account_id TEXT NOT NULL REFERENCES accounts(id),
 acknowledged_at TEXT,
 PRIMARY KEY(notice_id,account_id)
);
CREATE INDEX staff_notice_recipient_account ON staff_notice_recipients(account_id,notice_id);
CREATE VIEW staff_notice_current_access AS
 SELECT r.notice_id,r.account_id,r.acknowledged_at FROM staff_notice_recipients r JOIN staff_notices n ON n.id=r.notice_id
 WHERE n.state='published' AND EXISTS(SELECT 1 FROM organization_active_appointments a WHERE a.account_id=r.account_id
 AND ((n.scope_kind='department' AND a.department_id=n.scope_id) OR (n.scope_kind='position' AND a.position_id=n.scope_id)));
CREATE TRIGGER staff_notice_create BEFORE INSERT ON staff_notices BEGIN
 SELECT CASE WHEN NEW.state<>'published' OR NEW.revision<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR (SELECT COUNT(DISTINCT a.account_id) FROM organization_active_appointments a WHERE (NEW.scope_kind='department' AND a.department_id=NEW.scope_id) OR (NEW.scope_kind='position' AND a.position_id=NEW.scope_id)) NOT BETWEEN 1 AND 500
 THEN RAISE(ABORT,'staff notice unavailable') END;
END;
CREATE TRIGGER staff_notice_snapshot AFTER INSERT ON staff_notices BEGIN
 INSERT INTO staff_notice_recipients(notice_id,account_id)
 SELECT DISTINCT NEW.id,a.account_id FROM organization_active_appointments a
 WHERE (NEW.scope_kind='department' AND a.department_id=NEW.scope_id) OR (NEW.scope_kind='position' AND a.position_id=NEW.scope_id);
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.notice.publish',NEW.id);
END;
CREATE TRIGGER staff_notice_update BEFORE UPDATE ON staff_notices BEGIN
 SELECT CASE WHEN NEW.id<>OLD.id OR NEW.scope_kind<>OLD.scope_kind OR NEW.scope_id<>OLD.scope_id OR NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.priority<>OLD.priority OR NEW.created_at<>OLD.created_at OR OLD.state<>'published' OR NEW.state<>'withdrawn' OR NEW.revision<>OLD.revision+1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 THEN RAISE(ABORT,'staff notice unavailable') END;
END;
CREATE TRIGGER staff_notice_audit_update AFTER UPDATE ON staff_notices BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.notice.withdraw',NEW.id);
END;
CREATE TRIGGER staff_notice_no_delete BEFORE DELETE ON staff_notices BEGIN SELECT RAISE(ABORT,'staff notice retained'); END;
CREATE TRIGGER staff_notice_recipient_create BEFORE INSERT ON staff_notice_recipients BEGIN
 SELECT CASE WHEN NEW.acknowledged_at IS NOT NULL OR NOT EXISTS(SELECT 1 FROM staff_notices n JOIN organization_active_appointments a ON a.account_id=NEW.account_id WHERE n.id=NEW.notice_id AND n.state='published' AND ((n.scope_kind='department' AND a.department_id=n.scope_id) OR (n.scope_kind='position' AND a.position_id=n.scope_id))) THEN RAISE(ABORT,'staff notice recipient unavailable') END;
END;
CREATE TRIGGER staff_notice_recipient_ack BEFORE UPDATE ON staff_notice_recipients BEGIN
 SELECT CASE WHEN NEW.notice_id<>OLD.notice_id OR NEW.account_id<>OLD.account_id OR OLD.acknowledged_at IS NOT NULL OR NEW.acknowledged_at IS NULL OR NOT EXISTS(SELECT 1 FROM staff_notice_current_access x WHERE x.notice_id=NEW.notice_id AND x.account_id=NEW.account_id) THEN RAISE(ABORT,'staff notice recipient unavailable') END;
END;
CREATE TRIGGER staff_notice_recipient_no_delete BEFORE DELETE ON staff_notice_recipients BEGIN SELECT RAISE(ABORT,'staff notice recipient retained'); END;
