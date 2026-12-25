CREATE TABLE security_mfa_factors (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 factor_id TEXT NOT NULL UNIQUE CHECK(length(factor_id)=64 AND factor_id NOT GLOB '*[^a-f0-9]*'),
 enrollment_id TEXT NOT NULL UNIQUE CHECK(length(enrollment_id)=64 AND enrollment_id NOT GLOB '*[^a-f0-9]*'),
 sealed_secret TEXT NOT NULL CHECK(length(sealed_secret)=100 AND substr(sealed_secret,1,3)='v1.'),
 last_step INTEGER NOT NULL CHECK(last_step>=0),
 consume_nonce TEXT CHECK(consume_nonce IS NULL OR (length(consume_nonce)=64 AND consume_nonce NOT GLOB '*[^a-f0-9]*')),
 created_at INTEGER NOT NULL CHECK(created_at>0),
 UNIQUE(account_id,factor_id)
);
CREATE TABLE security_mfa_enrollments (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 session_hash TEXT NOT NULL UNIQUE REFERENCES sessions(token_hash) ON DELETE CASCADE,
 enrollment_id TEXT NOT NULL UNIQUE CHECK(length(enrollment_id)=64 AND enrollment_id NOT GLOB '*[^a-f0-9]*'),
 sealed_secret TEXT NOT NULL CHECK(length(sealed_secret)=100 AND substr(sealed_secret,1,3)='v1.'),
 expires_at INTEGER NOT NULL CHECK(expires_at>0),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5)
);
CREATE TABLE security_mfa_recovery_codes (
 account_id TEXT NOT NULL,
 factor_id TEXT NOT NULL,
 code_digest TEXT NOT NULL CHECK(length(code_digest)=67 AND substr(code_digest,1,3)='v1.' AND substr(code_digest,4) NOT GLOB '*[^a-f0-9]*'),
 created_at INTEGER NOT NULL CHECK(created_at>0),
 consumed_at INTEGER CHECK(consumed_at IS NULL OR consumed_at>=created_at),
 consume_nonce TEXT CHECK(consume_nonce IS NULL OR (length(consume_nonce)=64 AND consume_nonce NOT GLOB '*[^a-f0-9]*')),
 CHECK((consumed_at IS NULL AND consume_nonce IS NULL) OR (consumed_at IS NOT NULL AND consume_nonce IS NOT NULL)),
 PRIMARY KEY(account_id,code_digest),
 FOREIGN KEY(account_id,factor_id) REFERENCES security_mfa_factors(account_id,factor_id) ON DELETE CASCADE
);
CREATE TABLE security_mfa_session_proofs (
 token_hash TEXT PRIMARY KEY CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 factor_account_id TEXT NOT NULL,
 factor_id TEXT NOT NULL,
 method TEXT NOT NULL CHECK(method IN ('totp','recovery','passkey')),
 verified_at INTEGER NOT NULL CHECK(verified_at>0),
 issued_at INTEGER NOT NULL CHECK(issued_at>=verified_at),
 admit_until INTEGER NOT NULL CHECK(admit_until=issued_at+60),
 used INTEGER NOT NULL DEFAULT 0 CHECK(used IN (0,1)),
 FOREIGN KEY(factor_account_id,factor_id) REFERENCES security_mfa_factors(account_id,factor_id) ON DELETE CASCADE
);
