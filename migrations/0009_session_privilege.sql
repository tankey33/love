-- Existing administrator sessions were created by successful password authentication.
ALTER TABLE sessions ADD COLUMN admin_access INTEGER NOT NULL DEFAULT 0 CHECK(admin_access IN (0,1));
UPDATE sessions SET admin_access=1 WHERE user_id IN (SELECT id FROM users WHERE role='admin');
