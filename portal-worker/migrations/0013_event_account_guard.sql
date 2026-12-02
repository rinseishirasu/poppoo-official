-- Preserve event records and prevent account changes while event publication is in progress.
DROP VIEW IF EXISTS account_deletion_candidates;
CREATE VIEW IF NOT EXISTS account_deletion_candidates AS
 SELECT a.id,a.email,a.role,a.member_id,
 CASE WHEN
 EXISTS(SELECT 1 FROM participation_events x WHERE x.account_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM profile_requests x WHERE x.account_id=a.id OR x.reviewed_by=a.id)
 OR EXISTS(SELECT 1 FROM audit_log x WHERE x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM avatar_requests x WHERE x.account_id=a.id)
 OR EXISTS(SELECT 1 FROM member_activity x WHERE x.account_id=a.id)
 OR EXISTS(SELECT 1 FROM portal_notices x WHERE x.author_id=a.id)
 OR EXISTS(SELECT 1 FROM notice_reads x WHERE x.account_id=a.id)
 OR EXISTS(SELECT 1 FROM member_applications x WHERE x.account_id=a.id OR x.reviewed_by=a.id)
 OR EXISTS(SELECT 1 FROM publication_jobs x WHERE x.account_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM collab_publication_jobs x WHERE x.account_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM direct_messages x WHERE x.member_account_id=a.id OR x.sender_id=a.id)
 OR EXISTS(SELECT 1 FROM operations_tasks x WHERE x.member_account_id=a.id OR x.assignee_id=a.id OR x.actor_id=a.id)
 OR EXISTS(SELECT 1 FROM review_notifications x WHERE x.member_id=a.member_id)
 OR EXISTS(SELECT 1 FROM message_notifications x WHERE x.member_id=a.member_id)
 THEN 'archive' ELSE 'purge' END AS mode
 FROM accounts a WHERE a.status='suspended'
 AND NOT EXISTS(SELECT 1 FROM account_deletions d WHERE d.account_id=a.id)
 AND NOT EXISTS(SELECT 1 FROM publication_jobs j WHERE (j.account_id=a.id OR j.actor_id=a.id) AND j.state='processing')
 AND NOT EXISTS(SELECT 1 FROM collab_publication_jobs j WHERE (j.account_id=a.id OR j.actor_id=a.id) AND j.state='processing')
 AND NOT EXISTS(SELECT 1 FROM participation_events j WHERE (j.account_id=a.id OR j.actor_id=a.id) AND j.state='publishing');
CREATE TRIGGER IF NOT EXISTS guard_event_account_status BEFORE UPDATE OF status ON accounts
 WHEN OLD.status<>NEW.status AND EXISTS(SELECT 1 FROM participation_events e WHERE (e.account_id=OLD.id OR e.actor_id=OLD.id) AND e.state='publishing')
 BEGIN SELECT RAISE(ABORT,'event publication in progress'); END;
CREATE TRIGGER IF NOT EXISTS guard_event_account_delete BEFORE DELETE ON accounts
 WHEN EXISTS(SELECT 1 FROM participation_events e WHERE e.account_id=OLD.id OR e.actor_id=OLD.id)
 BEGIN SELECT RAISE(ABORT,'event history is retained'); END;
