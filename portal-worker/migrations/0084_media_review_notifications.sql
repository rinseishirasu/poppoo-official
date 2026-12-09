-- MM-E5c1: enqueue a privacy-preserving existing review notification only
-- on the first successful submit. No notifications for migration/backfill,
-- abandoned reservations, CMS images or re-opened publication jobs.
CREATE TRIGGER notify_profile_media_submit AFTER UPDATE OF state ON media_requests
WHEN OLD.state='reserved' AND NEW.state='submitted' AND NEW.kind IN ('icon','header','lookbook')
BEGIN
 INSERT INTO review_notifications(id,kind,member_id)
 SELECT NEW.id,CASE NEW.kind WHEN 'icon' THEN 'icon' ELSE 'avatar' END,a.member_id
 FROM accounts a WHERE a.id=NEW.owner_id AND a.role='member' AND a.status='active'
 AND a.member_id IS NOT NULL AND (NEW.profile_member_id IS NULL OR NEW.profile_member_id=a.member_id)
 ON CONFLICT(id) DO NOTHING;
END;
