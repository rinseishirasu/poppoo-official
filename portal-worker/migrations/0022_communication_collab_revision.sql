ALTER TABLE communication_collab_posts ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0);
CREATE TRIGGER collab_board_edit_guard BEFORE UPDATE OF title,body,capacity,deadline ON communication_collab_posts
WHEN OLD.title<>NEW.title OR OLD.body<>NEW.body OR OLD.capacity<>NEW.capacity OR OLD.deadline<>NEW.deadline
BEGIN
 SELECT CASE WHEN OLD.state<>'open' OR OLD.deadline<=unixepoch() OR NEW.deadline<=unixepoch() OR EXISTS(SELECT 1 FROM communication_collab_entries WHERE post_id=OLD.id AND state IN ('pending','accepted')) THEN RAISE(ABORT,'Recruitment cannot be edited after applications') END;
END;
