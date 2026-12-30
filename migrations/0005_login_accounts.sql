ALTER TABLE users ADD COLUMN login_account_hash TEXT;
ALTER TABLE users ADD COLUMN login_account_hint TEXT;
CREATE UNIQUE INDEX login_account_unique ON users(login_account_hash) WHERE login_account_hash IS NOT NULL;
