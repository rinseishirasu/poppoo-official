-- RC10 admin1 only. Apply once while the portal is in maintenance.
CREATE TABLE IF NOT EXISTS administrator_authority (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE RESTRICT,
 level TEXT NOT NULL CHECK(level IN ('system','operations')),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 80)
);
-- On first migration only, existing administrator accounts keep full authority.
INSERT OR IGNORE INTO administrator_authority(account_id,level,display_name)
 SELECT id,'system','システム管理者' FROM accounts WHERE role='admin';
-- For a clean installation, the original one-time bootstrap is the first system admin.
CREATE TRIGGER IF NOT EXISTS admin_authority_bootstrap AFTER INSERT ON accounts
 WHEN NEW.role='admin' AND NEW.status='active' AND NOT EXISTS(SELECT 1 FROM accounts WHERE role='admin' AND id<>NEW.id)
 BEGIN
 INSERT INTO administrator_authority(account_id,level,display_name) VALUES(NEW.id,'system','システム管理者');
END;
-- Defence in depth against deleting/demoting/stopping the final active system administrator.
CREATE TRIGGER IF NOT EXISTS admin_last_system_status BEFORE UPDATE OF status,role ON accounts
 WHEN OLD.status='active' AND OLD.role='admin' AND (NEW.status<>'active' OR NEW.role<>'admin')
 AND EXISTS(SELECT 1 FROM administrator_authority WHERE account_id=OLD.id AND level='system')
 AND NOT EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.level='system' AND a.role='admin' AND a.status='active' AND a.id<>OLD.id)
 BEGIN SELECT RAISE(ABORT,'last active system administrator'); END;
CREATE TRIGGER IF NOT EXISTS admin_last_system_level BEFORE UPDATE OF level ON administrator_authority
 WHEN OLD.level='system' AND NEW.level<>'system'
 AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.account_id AND role='admin' AND status='active')
 AND NOT EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.level='system' AND a.role='admin' AND a.status='active' AND a.id<>OLD.account_id)
 BEGIN SELECT RAISE(ABORT,'last active system administrator'); END;
CREATE TRIGGER IF NOT EXISTS admin_last_system_delete BEFORE DELETE ON administrator_authority
 WHEN OLD.level='system' AND EXISTS(SELECT 1 FROM accounts WHERE id=OLD.account_id AND role='admin' AND status='active')
 AND NOT EXISTS(SELECT 1 FROM administrator_authority p JOIN accounts a ON a.id=p.account_id WHERE p.level='system' AND a.role='admin' AND a.status='active' AND a.id<>OLD.account_id)
 BEGIN SELECT RAISE(ABORT,'last active system administrator'); END;
