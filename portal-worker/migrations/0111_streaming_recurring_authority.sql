-- LIVE P7a: durable authority generation, retained across rapid pause/resume.
CREATE TABLE streaming_recurring_authority_epochs (
 account_id TEXT PRIMARY KEY NOT NULL,
 epoch INTEGER NOT NULL CHECK(typeof(epoch)='integer' AND epoch>=1)
);
CREATE TRIGGER streaming_recurring_epoch_lifecycle
AFTER INSERT ON member_lifecycle_history
WHEN NEW.state IN ('paused','left')
 AND NEW.revision=(SELECT MAX(revision) FROM member_lifecycle_history WHERE member_id=NEW.member_id)
BEGIN
 INSERT INTO streaming_recurring_authority_epochs(account_id,epoch) VALUES(NEW.member_id,1)
 ON CONFLICT(account_id) DO UPDATE SET epoch=epoch+1;
END;
CREATE TRIGGER streaming_recurring_epoch_account
AFTER UPDATE OF status,role,member_id ON accounts
WHEN OLD.role='member' AND (NEW.status<>'active' OR NEW.role<>'member' OR NEW.member_id IS NOT OLD.member_id)
 AND (NEW.status IS NOT OLD.status OR NEW.role IS NOT OLD.role OR NEW.member_id IS NOT OLD.member_id)
BEGIN
 INSERT INTO streaming_recurring_authority_epochs(account_id,epoch) VALUES(OLD.id,1)
 ON CONFLICT(account_id) DO UPDATE SET epoch=epoch+1;
END;
CREATE TRIGGER streaming_recurring_epoch_delete
AFTER DELETE ON accounts
WHEN OLD.role='member'
BEGIN
 INSERT INTO streaming_recurring_authority_epochs(account_id,epoch) VALUES(OLD.id,1)
 ON CONFLICT(account_id) DO UPDATE SET epoch=epoch+1;
END;
