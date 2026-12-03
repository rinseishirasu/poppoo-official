-- Legacy clients cannot distinguish publication windows. Hide scheduled notices
-- from legacy readers by storing their publication state in notice_metadata.
ALTER TABLE notice_metadata ADD COLUMN window_published INTEGER CHECK(window_published IN (0,1));
UPDATE notice_metadata SET window_published=(SELECT published FROM portal_notices WHERE id=notice_id) WHERE starts_at IS NOT NULL OR ends_at IS NOT NULL;
UPDATE portal_notices SET published=0 WHERE id IN (SELECT notice_id FROM notice_metadata WHERE window_published IS NOT NULL);
CREATE TRIGGER reset_global_notice_reads AFTER UPDATE OF title,body ON portal_notices
WHEN OLD.title<>NEW.title OR OLD.body<>NEW.body BEGIN
 DELETE FROM notice_reads WHERE notice_id=NEW.id;
END;
CREATE TRIGGER reset_targeted_notice_reads AFTER UPDATE OF title,body ON targeted_notices
WHEN OLD.title<>NEW.title OR OLD.body<>NEW.body BEGIN
 DELETE FROM targeted_notice_reads WHERE notice_id=NEW.id;
END;
