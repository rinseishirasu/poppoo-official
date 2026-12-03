CREATE TABLE communication_shared_deliveries (
 event_key TEXT PRIMARY KEY,
 state TEXT NOT NULL CHECK(state IN ('sending','sent','failed','uncertain')),
 claimed_at INTEGER NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX communication_shared_delivery_state ON communication_shared_deliveries(state,claimed_at);
