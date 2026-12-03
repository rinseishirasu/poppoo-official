CREATE TABLE member_communication_deliveries (
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 event_key TEXT NOT NULL,
 preference_revision INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('sending','sent','failed','uncertain')),
 claimed_at INTEGER NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(account_id,event_key)
);
CREATE TABLE member_communication_seen (
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 event_key TEXT NOT NULL,
 seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(account_id,event_key)
);
ALTER TABLE communication_collab_entries ADD COLUMN notification_version INTEGER NOT NULL DEFAULT 1;
CREATE TRIGGER collab_entry_notification_version AFTER UPDATE OF state ON communication_collab_entries
WHEN OLD.state<>NEW.state BEGIN
 UPDATE communication_collab_entries SET notification_version=OLD.notification_version+1 WHERE post_id=NEW.post_id AND account_id=NEW.account_id;
END;
CREATE INDEX communication_delivery_state ON member_communication_deliveries(state,claimed_at);
