ALTER TABLE settings ADD COLUMN mail_provider TEXT NOT NULL DEFAULT 'resend' CHECK(mail_provider IN ('resend','smtp'));
ALTER TABLE settings ADD COLUMN smtp_host TEXT NOT NULL DEFAULT 'smtp.exmail.qq.com';
ALTER TABLE settings ADD COLUMN smtp_port INTEGER NOT NULL DEFAULT 465 CHECK(smtp_port IN (465,587,994,2525));
ALTER TABLE settings ADD COLUMN smtp_security TEXT NOT NULL DEFAULT 'tls' CHECK(smtp_security IN ('tls','starttls'));
ALTER TABLE settings ADD COLUMN smtp_user TEXT;
ALTER TABLE settings ADD COLUMN smtp_password_source TEXT NOT NULL DEFAULT 'none' CHECK(smtp_password_source IN ('none','worker','encrypted'));
ALTER TABLE settings ADD COLUMN smtp_password_cipher TEXT;
