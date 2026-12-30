CREATE TABLE login_links(hash TEXT PRIMARY KEY,email TEXT NOT NULL COLLATE NOCASE,expires_at INTEGER NOT NULL,used_at INTEGER,claim TEXT,created_at INTEGER NOT NULL);
CREATE INDEX login_links_email ON login_links(email,used_at,expires_at);
ALTER TABLE settings ADD COLUMN mail_sender_email TEXT;
ALTER TABLE settings ADD COLUMN mail_sender_name TEXT NOT NULL DEFAULT '难聚三人';
ALTER TABLE settings ADD COLUMN mail_subject TEXT NOT NULL DEFAULT '【难聚三人】{{title}} · {{name}}';
ALTER TABLE settings ADD COLUMN mail_body TEXT NOT NULL DEFAULT '{{title}}
活动：{{name}}
编号：{{number}} · V{{version}}
发起人：{{creator}}
时间：{{time}}
地点：{{location}}
确认：{{progress}}
状态：{{status}}
{{actor}}
{{reason}}
详情：{{link}}
事件编号：{{event}}';
