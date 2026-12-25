CREATE TABLE security_passkey_challenges (
 challenge_hash TEXT PRIMARY KEY CHECK(length(challenge_hash)=64 AND challenge_hash NOT GLOB '*[^a-f0-9]*'),
 account_id TEXT NOT NULL,
 factor_id TEXT NOT NULL,
 purpose TEXT NOT NULL CHECK(purpose IN('register','assert')),
 binding_hash TEXT NOT NULL CHECK(length(binding_hash)=64 AND binding_hash NOT GLOB '*[^a-f0-9]*'),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64 AND snapshot_hash NOT GLOB '*[^a-f0-9]*'),
 stepup_hash TEXT UNIQUE CHECK(stepup_hash IS NULL OR (length(stepup_hash)=64 AND stepup_hash NOT GLOB '*[^a-f0-9]*')),
 origin TEXT NOT NULL CHECK(length(origin) BETWEEN 10 AND 280),
 rp_id TEXT NOT NULL CHECK(length(rp_id) BETWEEN 3 AND 253),
 issued_at INTEGER NOT NULL CHECK(issued_at>0),
 expires_at INTEGER NOT NULL CHECK(expires_at=issued_at+120),
 consumed_at INTEGER CHECK(consumed_at IS NULL OR (consumed_at>=issued_at AND consumed_at<expires_at)),
 fulfilled_at INTEGER CHECK(fulfilled_at IS NULL OR (consumed_at IS NOT NULL AND fulfilled_at>=consumed_at AND fulfilled_at<expires_at)),
 consume_nonce TEXT UNIQUE CHECK(consume_nonce IS NULL OR (length(consume_nonce)=64 AND consume_nonce NOT GLOB '*[^a-f0-9]*')),
 CHECK((purpose='register' AND stepup_hash IS NOT NULL) OR (purpose='assert' AND stepup_hash IS NULL)),
 CHECK((consumed_at IS NULL AND consume_nonce IS NULL) OR (consumed_at IS NOT NULL AND consume_nonce IS NOT NULL)),
 FOREIGN KEY(account_id,factor_id) REFERENCES security_mfa_factors(account_id,factor_id) ON DELETE CASCADE
);
CREATE TABLE security_passkey_credentials (
 credential_id TEXT PRIMARY KEY CHECK(length(credential_id) BETWEEN 2 AND 1364 AND credential_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 account_id TEXT NOT NULL,
 factor_id TEXT NOT NULL,
 registration_challenge_hash TEXT NOT NULL UNIQUE CHECK(length(registration_challenge_hash)=64 AND registration_challenge_hash NOT GLOB '*[^a-f0-9]*'),
 origin TEXT NOT NULL CHECK(length(origin) BETWEEN 10 AND 280),
 rp_id TEXT NOT NULL CHECK(length(rp_id) BETWEEN 3 AND 253),
 key_x TEXT NOT NULL CHECK(length(key_x)=43 AND key_x NOT GLOB '*[^A-Za-z0-9_-]*'),
 key_y TEXT NOT NULL CHECK(length(key_y)=43 AND key_y NOT GLOB '*[^A-Za-z0-9_-]*'),
 sign_count INTEGER NOT NULL CHECK(sign_count BETWEEN 0 AND 4294967295),
 backup_eligible INTEGER NOT NULL CHECK(backup_eligible IN(0,1)),
 backed_up INTEGER NOT NULL CHECK(backed_up IN(0,1) AND backed_up<=backup_eligible),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 created_at INTEGER NOT NULL CHECK(created_at>0),
 last_used_at INTEGER CHECK(last_used_at IS NULL OR last_used_at>=created_at),
 last_nonce TEXT UNIQUE CHECK(last_nonce IS NULL OR (length(last_nonce)=64 AND last_nonce NOT GLOB '*[^a-f0-9]*')),
 CHECK((revision=1 AND last_used_at IS NULL AND last_nonce IS NULL) OR (revision>1 AND last_used_at IS NOT NULL AND last_nonce IS NOT NULL)),
 FOREIGN KEY(account_id,factor_id) REFERENCES security_mfa_factors(account_id,factor_id) ON DELETE CASCADE
);
CREATE INDEX security_passkey_challenges_expiry ON security_passkey_challenges(expires_at);
CREATE TRIGGER security_passkey_credential_delete_revoke AFTER DELETE ON security_passkey_credentials BEGIN
 DELETE FROM sessions WHERE account_id=OLD.account_id OR account_id IN(SELECT member_id FROM account_links_active WHERE admin_id=OLD.account_id);
END;
