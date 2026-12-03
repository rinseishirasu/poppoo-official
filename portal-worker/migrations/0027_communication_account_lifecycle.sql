CREATE TRIGGER communication_disable_discord_on_inactive AFTER UPDATE OF status ON accounts
WHEN OLD.status<>NEW.status AND NEW.status<>'active'
BEGIN
 UPDATE member_discord_preferences SET enabled=0,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE account_id=NEW.id;
END;
CREATE TRIGGER communication_erase_discord_on_delete AFTER INSERT ON account_deletions
BEGIN
 DELETE FROM member_discord_preferences WHERE account_id=NEW.account_id;
END;
UPDATE member_discord_preferences SET enabled=0,revision=revision+1 WHERE enabled=1 AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=account_id AND a.status<>'active');
DELETE FROM member_discord_preferences WHERE account_id IN (SELECT account_id FROM account_deletions);
