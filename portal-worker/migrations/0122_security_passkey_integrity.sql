CREATE TRIGGER security_passkey_challenge_insert_guard BEFORE INSERT ON security_passkey_challenges BEGIN
 SELECT CASE WHEN NEW.consumed_at IS NOT NULL OR NEW.consume_nonce IS NOT NULL OR NEW.fulfilled_at IS NOT NULL OR NEW.issued_at NOT BETWEEN unixepoch()-30 AND unixepoch()+5
 OR NOT EXISTS(SELECT 1 FROM accounts a JOIN security_mfa_factors f ON f.account_id=a.id WHERE a.id=NEW.account_id AND f.factor_id=NEW.factor_id AND a.status='active' AND a.role IN('admin','member') AND a.password_hash<>'linked-secondary-disabled-v1')
 OR (NEW.purpose='register' AND NOT EXISTS(
  SELECT 1 FROM sessions s JOIN accounts a ON a.id=s.account_id
  JOIN security_mfa_session_proofs live ON live.token_hash=s.token_hash AND live.account_id=s.account_id
  JOIN security_mfa_session_proofs p ON p.token_hash=NEW.stepup_hash AND p.account_id=a.id
  WHERE s.token_hash=NEW.binding_hash AND a.id=NEW.account_id AND a.status='active' AND s.expires_at>unixepoch()
  AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour')) AND live.used=1 AND live.factor_account_id=a.id AND live.factor_id=NEW.factor_id
  AND p.used=0 AND p.method IN('totp','recovery') AND p.factor_account_id=a.id AND p.factor_id=NEW.factor_id AND p.issued_at<=unixepoch() AND p.admit_until>unixepoch()
 ))
 OR (NEW.purpose='assert' AND NOT EXISTS(SELECT 1 FROM security_passkey_credentials k WHERE k.account_id=NEW.account_id AND k.factor_id=NEW.factor_id AND k.origin=NEW.origin AND k.rp_id=NEW.rp_id))
 THEN RAISE(ABORT,'Passkey challenge unavailable') END;
END;
CREATE TRIGGER security_passkey_challenge_update_guard BEFORE UPDATE ON security_passkey_challenges BEGIN
 SELECT CASE WHEN NEW.challenge_hash IS NOT OLD.challenge_hash OR NEW.account_id IS NOT OLD.account_id OR NEW.factor_id IS NOT OLD.factor_id OR NEW.purpose IS NOT OLD.purpose
 OR NEW.binding_hash IS NOT OLD.binding_hash OR NEW.snapshot_hash IS NOT OLD.snapshot_hash OR NEW.stepup_hash IS NOT OLD.stepup_hash OR NEW.origin IS NOT OLD.origin OR NEW.rp_id IS NOT OLD.rp_id
 OR NEW.issued_at IS NOT OLD.issued_at OR NEW.expires_at IS NOT OLD.expires_at OR OLD.expires_at<=unixepoch()
 OR NOT (
  (OLD.consumed_at IS NULL AND NEW.consumed_at IS NOT NULL AND NEW.consume_nonce IS NOT NULL AND NEW.fulfilled_at IS NULL AND NEW.consumed_at BETWEEN unixepoch()-30 AND unixepoch()+5)
  OR (OLD.consumed_at IS NOT NULL AND NEW.consumed_at IS OLD.consumed_at AND NEW.consume_nonce IS OLD.consume_nonce AND OLD.fulfilled_at IS NULL AND NEW.fulfilled_at IS NOT NULL AND NEW.fulfilled_at BETWEEN unixepoch()-30 AND unixepoch()+5)
 )
 THEN RAISE(ABORT,'Passkey challenge mutation unavailable') END;
END;
CREATE TRIGGER security_passkey_credential_insert_guard BEFORE INSERT ON security_passkey_credentials BEGIN
 SELECT CASE WHEN NEW.revision<>1 OR NEW.last_used_at IS NOT NULL OR NEW.last_nonce IS NOT NULL
 OR (SELECT count(*) FROM security_passkey_credentials k WHERE k.account_id=NEW.account_id AND k.factor_id=NEW.factor_id)>=5
 OR NOT EXISTS(
  SELECT 1 FROM security_passkey_challenges c JOIN sessions s ON s.token_hash=c.binding_hash AND s.account_id=c.account_id JOIN accounts a ON a.id=s.account_id
  JOIN security_mfa_session_proofs live ON live.token_hash=s.token_hash AND live.account_id=a.id
  WHERE c.challenge_hash=NEW.registration_challenge_hash AND c.account_id=NEW.account_id AND c.factor_id=NEW.factor_id AND c.purpose='register'
  AND c.origin=NEW.origin AND c.rp_id=NEW.rp_id AND c.consumed_at IS NOT NULL AND c.fulfilled_at IS NULL AND c.expires_at>unixepoch()
  AND NEW.created_at>=c.consumed_at AND s.expires_at>unixepoch() AND a.status='active' AND (a.role<>'admin' OR s.created_at>datetime('now','-1 hour'))
  AND live.used=1 AND live.factor_account_id=a.id AND live.factor_id=NEW.factor_id
 )
 THEN RAISE(ABORT,'Passkey registration unavailable') END;
 UPDATE security_passkey_challenges SET fulfilled_at=NEW.created_at WHERE challenge_hash=NEW.registration_challenge_hash;
END;
CREATE TRIGGER security_passkey_credential_update_guard BEFORE UPDATE ON security_passkey_credentials BEGIN
 SELECT CASE WHEN NEW.credential_id IS NOT OLD.credential_id OR NEW.account_id IS NOT OLD.account_id OR NEW.factor_id IS NOT OLD.factor_id
 OR NEW.registration_challenge_hash IS NOT OLD.registration_challenge_hash OR NEW.origin IS NOT OLD.origin OR NEW.rp_id IS NOT OLD.rp_id OR NEW.key_x IS NOT OLD.key_x OR NEW.key_y IS NOT OLD.key_y
 OR NEW.backup_eligible IS NOT OLD.backup_eligible OR NEW.created_at IS NOT OLD.created_at OR NEW.revision<>OLD.revision+1
 OR NEW.last_nonce IS NULL OR NEW.last_nonce IS OLD.last_nonce OR NEW.last_used_at IS NULL OR NEW.last_used_at<COALESCE(OLD.last_used_at,OLD.created_at)
 OR (NOT (OLD.sign_count=0 AND NEW.sign_count=0) AND NEW.sign_count<=OLD.sign_count)
 OR NOT EXISTS(SELECT 1 FROM security_passkey_challenges c WHERE c.consume_nonce=NEW.last_nonce AND c.account_id=NEW.account_id AND c.factor_id=NEW.factor_id AND c.purpose='assert' AND c.origin=NEW.origin AND c.rp_id=NEW.rp_id AND c.consumed_at IS NOT NULL AND c.fulfilled_at IS NULL AND c.expires_at>unixepoch() AND NEW.last_used_at>=c.consumed_at)
 THEN RAISE(ABORT,'Passkey credential mutation unavailable') END;
 UPDATE security_passkey_challenges SET fulfilled_at=NEW.last_used_at WHERE consume_nonce=NEW.last_nonce;
END;
