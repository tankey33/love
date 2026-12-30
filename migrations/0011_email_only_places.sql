-- Retire the group delivery channel, preserving email jobs, activity and SMTP configuration.
DROP TRIGGER event_outbox;
DELETE FROM delivery_logs WHERE outbox_id IN (SELECT id FROM outbox WHERE channel<>'email');
DELETE FROM outbox WHERE channel<>'email';
DELETE FROM audit WHERE action LIKE 'webhook_%';
DROP TRIGGER setup_permanent;
ALTER TABLE settings RENAME TO settings_before_email_only;
CREATE TABLE settings (
 id INTEGER PRIMARY KEY CHECK(id=1), initialized INTEGER NOT NULL DEFAULT 0 CHECK(initialized IN(0,1)),
 reminder_minutes INTEGER NOT NULL DEFAULT 120 CHECK(reminder_minutes BETWEEN 1 AND 10080),
 mail_sender_email TEXT, mail_sender_name TEXT NOT NULL DEFAULT '难聚三人',
 mail_subject TEXT NOT NULL, mail_body TEXT NOT NULL, mail_approved_subject TEXT NOT NULL, mail_approved_body TEXT NOT NULL,
 mail_provider TEXT NOT NULL DEFAULT 'resend' CHECK(mail_provider IN ('resend','smtp')),
 smtp_host TEXT NOT NULL DEFAULT 'smtp.exmail.qq.com', smtp_port INTEGER NOT NULL DEFAULT 465 CHECK(smtp_port IN (465,587,994,2525)),
 smtp_security TEXT NOT NULL DEFAULT 'tls' CHECK(smtp_security IN ('tls','starttls')), smtp_user TEXT,
 smtp_password_source TEXT NOT NULL DEFAULT 'none' CHECK(smtp_password_source IN ('none','worker','encrypted')),
 smtp_password_cipher TEXT
);
INSERT INTO settings SELECT id,initialized,reminder_minutes,mail_sender_email,mail_sender_name,mail_subject,mail_body,mail_approved_subject,mail_approved_body,mail_provider,smtp_host,smtp_port,smtp_security,smtp_user,smtp_password_source,smtp_password_cipher FROM settings_before_email_only;
DROP TABLE settings_before_email_only;
CREATE TRIGGER setup_permanent BEFORE UPDATE OF initialized ON settings WHEN OLD.initialized=1 AND NEW.initialized<>1 BEGIN SELECT RAISE(ABORT,'setup closed'); END;
CREATE TRIGGER email_only_outbox_insert BEFORE INSERT ON outbox WHEN NEW.channel<>'email' BEGIN SELECT RAISE(ABORT,'email only'); END;
CREATE TRIGGER email_only_outbox_update BEFORE UPDATE OF channel ON outbox WHEN NEW.channel<>'email' BEGIN SELECT RAISE(ABORT,'email only'); END;
CREATE TRIGGER event_outbox AFTER INSERT ON events BEGIN
 INSERT INTO outbox(event_id,channel,recipient,next_at)
 SELECT NEW.id,'email',u.email,NEW.created_at FROM participants p JOIN users u ON u.id=p.user_id WHERE p.activity_id=NEW.activity_id AND NEW.kind<>'completed';
 INSERT INTO audit(actor,action,target,detail,created_at) VALUES(nullif(NEW.actor,''),NEW.kind,NEW.activity_id,NEW.snapshot,NEW.created_at);
END;
ALTER TABLE versions ADD COLUMN location_address TEXT NOT NULL DEFAULT '';
ALTER TABLE versions ADD COLUMN location_lng REAL CHECK(location_lng BETWEEN -180 AND 180);
ALTER TABLE versions ADD COLUMN location_lat REAL CHECK(location_lat BETWEEN -90 AND 90);
ALTER TABLE versions ADD COLUMN location_poi_id TEXT;
DROP VIEW activity_snapshot;
DROP VIEW activity_current;
CREATE VIEW activity_current AS SELECT a.*,coalesce(v.category_label,v.category) AS category,coalesce(v.category_icon,'📋') AS category_icon,v.name,v.start_at,v.end_at,v.location,v.location_address,v.location_lng,v.location_lat,v.location_poi_id,v.budget,v.budget_type,v.notes,v.deadline,
 (SELECT count(*) FROM decisions d WHERE d.activity_id=a.id AND d.version=a.version AND d.decision='confirm') AS confirmed,
 (SELECT u.name FROM users u WHERE u.id=a.creator_id) AS creator_name
 FROM activities a JOIN versions v ON v.activity_id=a.id AND v.version=a.version;
CREATE VIEW activity_snapshot AS SELECT id,json_object('id',id,'number',number,'version',version,'name',name,'category',category,'category_icon',category_icon,'creator',creator_name,'start_at',start_at,'end_at',end_at,'location',location,'location_address',location_address,'location_lng',location_lng,'location_lat',location_lat,'location_poi_id',location_poi_id,'confirmed',confirmed,'status',status,'cancel_reason',cancel_reason) AS snapshot FROM activity_current;
