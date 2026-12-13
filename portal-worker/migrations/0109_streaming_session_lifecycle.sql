-- LIVE P6b: terminate self-reported sessions atomically with lifecycle transitions.
-- Retain every existing session and URL row; a resumed member starts a new occurrence.
CREATE TRIGGER streaming_session_close_on_lifecycle
AFTER INSERT ON member_lifecycle_history
WHEN NEW.state IN ('paused','left')
 AND NEW.revision=(SELECT MAX(revision) FROM member_lifecycle_history WHERE member_id=NEW.member_id)
BEGIN
 INSERT INTO streaming_session_history(member_id,schedule_id,revision,account_id,request_id,state,recorded_at,expires_at)
 SELECT h.member_id,h.schedule_id,h.revision+1,h.account_id,
        'lifecycle-'||lower(hex(randomblob(16))), 'ended',
        MAX(h.recorded_at,CAST(strftime('%s','now') AS INTEGER)*1000+CAST(substr(strftime('%f','now'),4,3) AS INTEGER)),NULL
 FROM streaming_session_history h
 WHERE h.account_id=NEW.member_id AND h.state='started'
 AND h.revision=(SELECT MAX(x.revision) FROM streaming_session_history x WHERE x.member_id=h.member_id AND x.schedule_id=h.schedule_id);
END;
