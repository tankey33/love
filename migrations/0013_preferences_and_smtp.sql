-- Preserve existing data, credentials and history. SMTP is the sole transport.
UPDATE settings SET mail_provider='smtp';
UPDATE settings SET mail_approved_body=replace(mail_approved_body,'打开详情或添加到日历：','活动详情：')
 WHERE instr(mail_approved_body,'打开详情或添加到日历：')>0;
ALTER TABLE settings ADD COLUMN default_category_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE settings ADD COLUMN default_city TEXT NOT NULL DEFAULT '扬州';
ALTER TABLE settings ADD COLUMN default_budget_type TEXT NOT NULL DEFAULT 'person' CHECK(default_budget_type IN ('person','total'));
ALTER TABLE settings ADD COLUMN default_budget REAL CHECK(default_budget IS NULL OR (default_budget>=0 AND default_budget<=10000000));
ALTER TABLE settings ADD COLUMN default_duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK(default_duration_minutes BETWEEN 0 AND 10080);
ALTER TABLE settings ADD COLUMN default_deadline_minutes INTEGER NOT NULL DEFAULT 0 CHECK(default_deadline_minutes BETWEEN 0 AND 10080);
ALTER TABLE settings ADD COLUMN default_edit_mode TEXT NOT NULL DEFAULT 'reapprove' CHECK(default_edit_mode IN ('reapprove','notify'));
CREATE INDEX IF NOT EXISTS decisions_stats ON decisions(created_at,user_id,decision);
