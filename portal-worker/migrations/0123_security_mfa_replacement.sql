CREATE TABLE security_mfa_replacement_authorizations (
 account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 enrollment_id TEXT NOT NULL UNIQUE REFERENCES security_mfa_enrollments(enrollment_id) ON DELETE CASCADE,
 old_factor_id TEXT NOT NULL CHECK(length(old_factor_id)=64 AND old_factor_id NOT GLOB '*[^a-f0-9]*'),
 stepup_hash TEXT NOT NULL UNIQUE CHECK(length(stepup_hash)=64 AND stepup_hash NOT GLOB '*[^a-f0-9]*')
);
CREATE TRIGGER security_mfa_replacement_authorize_guard BEFORE INSERT ON security_mfa_replacement_authorizations BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM security_mfa_enrollments e JOIN accounts a ON a.id=e.account_id
  JOIN sessions s ON s.token_hash=e.session_hash AND s.account_id=a.id
  JOIN security_mfa_factors f ON f.account_id=a.id AND f.factor_id=NEW.old_factor_id
  JOIN security_mfa_session_proofs live ON live.token_hash=s.token_hash AND live.account_id=a.id AND live.factor_account_id=a.id AND live.factor_id=f.factor_id
  JOIN security_mfa_session_proofs p ON p.token_hash=NEW.stepup_hash AND p.account_id=a.id AND p.factor_account_id=a.id AND p.factor_id=f.factor_id
  WHERE a.id=NEW.account_id AND e.enrollment_id=NEW.enrollment_id AND e.attempts=0 AND e.expires_at>unixepoch()
  AND a.status='active' AND a.role='admin' AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour')
  AND live.used=1 AND live.verified_at>unixepoch()-3600 AND p.used=0 AND p.method IN('totp','recovery') AND p.issued_at<=unixepoch() AND p.admit_until>unixepoch()
 ) THEN RAISE(ABORT,'MFA replacement authorization unavailable') END;
END;
CREATE TRIGGER security_mfa_factor_replacement_guard BEFORE INSERT ON security_mfa_factors BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id<>NEW.account_id AND (f.factor_id=NEW.factor_id OR f.enrollment_id=NEW.enrollment_id))
 OR (EXISTS(SELECT 1 FROM security_mfa_factors f WHERE f.account_id=NEW.account_id) AND NOT EXISTS(
  SELECT 1 FROM security_mfa_replacement_authorizations r JOIN security_mfa_enrollments e ON e.account_id=r.account_id AND e.enrollment_id=r.enrollment_id
  JOIN security_mfa_factors f ON f.account_id=r.account_id AND f.factor_id=r.old_factor_id
  JOIN accounts a ON a.id=r.account_id JOIN sessions s ON s.token_hash=e.session_hash AND s.account_id=a.id
  JOIN security_mfa_session_proofs live ON live.token_hash=s.token_hash AND live.account_id=a.id AND live.factor_account_id=a.id AND live.factor_id=f.factor_id
  WHERE r.account_id=NEW.account_id AND NEW.factor_id<>f.factor_id AND NEW.enrollment_id=e.enrollment_id AND NEW.enrollment_id<>f.enrollment_id
  AND NEW.sealed_secret=e.sealed_secret AND NEW.sealed_secret<>f.sealed_secret AND e.expires_at>unixepoch() AND e.attempts BETWEEN 1 AND 5
  AND NEW.consume_nonce IS NULL AND NEW.created_at BETWEEN unixepoch()-30 AND unixepoch()+5 AND NEW.last_step BETWEEN unixepoch()/30-1 AND unixepoch()/30+1
  AND a.status='active' AND a.role='admin' AND s.expires_at>unixepoch() AND s.created_at>datetime('now','-1 hour')
  AND live.used=1 AND live.verified_at>unixepoch()-3600
 )) THEN RAISE(ABORT,'MFA factor replacement unavailable') END;
END;
CREATE TRIGGER security_mfa_replacement_authorization_immutable BEFORE UPDATE ON security_mfa_replacement_authorizations BEGIN
 SELECT RAISE(ABORT,'MFA replacement authorization immutable');
END;
