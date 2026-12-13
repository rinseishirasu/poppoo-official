-- LIVE P6d: close old streaming sessions when account authority is lost.
-- Existing rules, occurrence IDs, session and URL history remain untouched.
CREATE TRIGGER streaming_session_close_on_account_change
AFTER UPDATE OF status,role,member_id ON accounts
WHEN OLD.role='member' AND (NEW.status<>'active' OR NEW.role<>'member' OR NEW.member_id IS NOT OLD.member_id)
BEGIN
 INSERT INTO streaming_session_history(member_id,schedule_id,revision,account_id,request_id,state,recorded_at,expires_at)
 SELECT h.member_id,h.schedule_id,h.revision+1,h.account_id,
        'account-'||lower(hex(randomblob(16))), 'ended',
        MAX(h.recorded_at,CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)),NULL
 FROM streaming_session_history h
 WHERE h.account_id=OLD.id AND h.state='started'
 AND h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id);
END;
CREATE TRIGGER streaming_session_close_on_account_delete
AFTER DELETE ON accounts
WHEN OLD.role='member'
BEGIN
 INSERT INTO streaming_session_history(member_id,schedule_id,revision,account_id,request_id,state,recorded_at,expires_at)
 SELECT h.member_id,h.schedule_id,h.revision+1,h.account_id,
        'account-'||lower(hex(randomblob(16))), 'ended',
        MAX(h.recorded_at,CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)),NULL
 FROM streaming_session_history h
 WHERE h.account_id=OLD.id AND h.state='started'
 AND h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id);
END;
