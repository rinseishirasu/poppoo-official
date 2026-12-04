CREATE TABLE staff_request_permissions (
 position_id TEXT NOT NULL REFERENCES organization_positions(id),
 kind TEXT NOT NULL CHECK(kind IN ('submit','decide')),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 revision INTEGER NOT NULL CHECK(revision>0),
 actor_id TEXT NOT NULL,
 PRIMARY KEY(position_id,kind)
);
CREATE VIEW staff_request_access AS
 SELECT DISTINCT a.account_id,a.department_id,p.kind FROM organization_active_appointments a
 JOIN staff_request_permissions p ON p.position_id=a.position_id AND p.enabled=1;
CREATE TABLE staff_department_requests (
 id TEXT PRIMARY KEY,
 source_id TEXT NOT NULL REFERENCES organization_departments(id),
 target_id TEXT NOT NULL REFERENCES organization_departments(id),
 requester_id TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 3000),
 due_date TEXT NOT NULL CHECK(due_date='' OR (length(due_date)=10 AND date(due_date,'+0 days') IS due_date)),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','cancelled')),
 decision_by TEXT,
 decision_note TEXT NOT NULL DEFAULT '' CHECK(length(decision_note)<=1000),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(source_id<>target_id),
 CHECK((state='pending' AND decision_by IS NULL AND decision_note='') OR (state<>'pending' AND decision_by IS NOT NULL AND length(trim(decision_note))>0))
);
CREATE INDEX staff_request_source ON staff_department_requests(source_id,state,created_at,id);
CREATE INDEX staff_request_target ON staff_department_requests(target_id,state,created_at,id);
CREATE TRIGGER staff_request_permission_create BEFORE INSERT ON staff_request_permissions
 WHEN NEW.revision<>1 OR NEW.enabled<>1 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1)
 BEGIN SELECT RAISE(ABORT,'request permission unavailable'); END;
CREATE TRIGGER staff_request_permission_update BEFORE UPDATE ON staff_request_permissions
 WHEN NEW.position_id<>OLD.position_id OR NEW.kind<>OLD.kind OR NEW.revision<>OLD.revision+1 OR NEW.enabled=OLD.enabled
 OR NOT EXISTS(SELECT 1 FROM management_system_actors WHERE id=NEW.actor_id)
 OR (NEW.enabled=1 AND NOT EXISTS(SELECT 1 FROM organization_positions p JOIN organization_departments d ON d.id=p.department_id WHERE p.id=NEW.position_id AND p.enabled=1 AND d.enabled=1))
 BEGIN SELECT RAISE(ABORT,'request permission unavailable'); END;
CREATE TRIGGER staff_request_permission_no_delete BEFORE DELETE ON staff_request_permissions BEGIN SELECT RAISE(ABORT,'request permission retained'); END;
CREATE TRIGGER staff_request_permission_audit_create AFTER INSERT ON staff_request_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.request.permission.'||NEW.kind||'.grant',NEW.position_id);
END;
CREATE TRIGGER staff_request_permission_audit_update AFTER UPDATE ON staff_request_permissions BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'staff.request.permission.'||NEW.kind||CASE NEW.enabled WHEN 1 THEN '.grant' ELSE '.revoke' END,NEW.position_id);
END;
CREATE TRIGGER staff_request_create BEFORE INSERT ON staff_department_requests
 WHEN NEW.state<>'pending' OR NEW.revision<>1
 OR NOT EXISTS(SELECT 1 FROM staff_request_access WHERE account_id=NEW.requester_id AND department_id=NEW.source_id AND kind='submit')
 OR NOT EXISTS(SELECT 1 FROM staff_request_access x WHERE x.department_id=NEW.target_id AND x.kind='decide' AND x.account_id<>NEW.requester_id
 AND NOT EXISTS(SELECT 1 FROM account_links l WHERE (l.admin_id=NEW.requester_id AND l.member_id=x.account_id) OR (l.member_id=NEW.requester_id AND l.admin_id=x.account_id)))
 BEGIN SELECT RAISE(ABORT,'request submission unavailable'); END;
CREATE TRIGGER staff_request_update BEFORE UPDATE ON staff_department_requests
 WHEN NEW.id<>OLD.id OR NEW.source_id<>OLD.source_id OR NEW.target_id<>OLD.target_id OR NEW.requester_id<>OLD.requester_id OR NEW.title<>OLD.title OR NEW.body<>OLD.body OR NEW.due_date<>OLD.due_date OR NEW.created_at<>OLD.created_at
 OR OLD.state<>'pending' OR NEW.state='pending' OR NEW.revision<>OLD.revision+1
 OR (NEW.state='cancelled' AND (NEW.decision_by<>OLD.requester_id OR NOT EXISTS(SELECT 1 FROM staff_request_access WHERE account_id=NEW.decision_by AND department_id=OLD.source_id AND kind='submit')))
 OR (NEW.state IN ('approved','rejected') AND (NEW.decision_by=OLD.requester_id
 OR EXISTS(SELECT 1 FROM account_links l WHERE (l.admin_id=OLD.requester_id AND l.member_id=NEW.decision_by) OR (l.member_id=OLD.requester_id AND l.admin_id=NEW.decision_by))
 OR NOT EXISTS(SELECT 1 FROM staff_request_access WHERE account_id=NEW.decision_by AND department_id=OLD.target_id AND kind='decide')))
 BEGIN SELECT RAISE(ABORT,'request decision unavailable'); END;
CREATE TRIGGER staff_request_no_delete BEFORE DELETE ON staff_department_requests BEGIN SELECT RAISE(ABORT,'request retained'); END;
CREATE TRIGGER staff_request_audit_create AFTER INSERT ON staff_department_requests BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.requester_id,'staff.request.submit',NEW.id);
END;
CREATE TRIGGER staff_request_audit_update AFTER UPDATE ON staff_department_requests BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.decision_by,'staff.request.'||NEW.state,NEW.id);
END;
