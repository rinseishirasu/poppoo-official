CREATE TABLE official_project_items (
 id TEXT PRIMARY KEY NOT NULL,
 project_id TEXT NOT NULL REFERENCES official_projects(id),
 kind TEXT NOT NULL CHECK(kind IN ('preparation','timetable','review')),
 title TEXT NOT NULL CHECK(length(trim(title)) BETWEEN 1 AND 150),
 body TEXT NOT NULL CHECK(length(body)<=2000),
 starts_at INTEGER,
 ends_at INTEGER,
 done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)),
 removed INTEGER NOT NULL DEFAULT 0 CHECK(removed IN (0,1)),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 actor_id TEXT NOT NULL REFERENCES accounts(id),
 CHECK(kind='preparation' OR done=0),
 CHECK((kind='timetable' AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at>starts_at)
    OR (kind<>'timetable' AND starts_at IS NULL AND ends_at IS NULL))
);
CREATE INDEX official_project_item_list ON official_project_items(project_id,kind,removed,starts_at,id);
CREATE TRIGGER official_project_item_added AFTER INSERT ON official_project_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,'project.item.add.'||NEW.kind,NEW.id);
END;
CREATE TRIGGER official_project_item_changed AFTER UPDATE ON official_project_items BEGIN
 INSERT INTO audit_log(actor_id,action,target_id) VALUES(NEW.actor_id,
  (CASE WHEN NEW.removed=1 THEN 'project.item.remove.' ELSE 'project.item.edit.' END)||NEW.kind,NEW.id);
END;
