PRAGMA foreign_keys = ON;
CREATE TABLE users (
 id TEXT PRIMARY KEY, slot INTEGER NOT NULL UNIQUE CHECK(slot BETWEEN 1 AND 3),
 email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
 role TEXT NOT NULL CHECK((slot=1 AND role='admin') OR (slot IN (2,3) AND role='member')),
 password_hash TEXT NOT NULL, salt TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
 created_at INTEGER NOT NULL
);
CREATE TABLE settings (
 id INTEGER PRIMARY KEY CHECK(id=1), initialized INTEGER NOT NULL DEFAULT 0 CHECK(initialized IN(0,1)),
 reminder_minutes INTEGER NOT NULL DEFAULT 120 CHECK(reminder_minutes BETWEEN 1 AND 10080),
 webhook_cipher TEXT, webhook_tested INTEGER NOT NULL DEFAULT 0, webhook_enabled INTEGER NOT NULL DEFAULT 0,
 CHECK(webhook_enabled=0 OR (webhook_cipher IS NOT NULL AND webhook_tested=1))
);
INSERT INTO settings(id) VALUES(1);
CREATE TRIGGER setup_permanent BEFORE UPDATE OF initialized ON settings WHEN OLD.initialized=1 AND NEW.initialized<>1 BEGIN SELECT RAISE(ABORT,'setup closed'); END;
CREATE TABLE tokens(
 hash TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK(purpose IN('invite','verify','reset')),
 email TEXT NOT NULL COLLATE NOCASE, slot INTEGER CHECK(slot IN(2,3)), expires_at INTEGER NOT NULL,
 used_at INTEGER, claim TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX tokens_lookup ON tokens(email,purpose,used_at,expires_at);
CREATE TABLE sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE TABLE rate_limits(key TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL, locked_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE activities(
 id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE, creator_id TEXT NOT NULL REFERENCES users(id),
 version INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL CHECK(status IN('pending','reviewing','approved','rejected','expired','completed','cancelled')),
 mutation TEXT NOT NULL, cancel_reason TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE participants(activity_id TEXT NOT NULL REFERENCES activities(id),user_id TEXT NOT NULL REFERENCES users(id),PRIMARY KEY(activity_id,user_id));
CREATE TABLE versions(
 activity_id TEXT NOT NULL REFERENCES activities(id), version INTEGER NOT NULL,
 category TEXT NOT NULL CHECK(category IN('约饭','喝酒','洗澡','钓鱼','出游','唱歌','球类','自定义')),
 name TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER, location TEXT NOT NULL,
 budget REAL CHECK(budget>=0), budget_type TEXT CHECK(budget_type IN('person','total')), notes TEXT NOT NULL DEFAULT '',
 deadline INTEGER NOT NULL CHECK(deadline<=start_at), created_at INTEGER NOT NULL,
 CHECK(end_at IS NULL OR end_at>start_at), CHECK((budget IS NULL AND budget_type IS NULL) OR (budget IS NOT NULL AND budget_type IS NOT NULL)),
 PRIMARY KEY(activity_id,version)
);
CREATE TABLE decisions(
 activity_id TEXT NOT NULL, version INTEGER NOT NULL,user_id TEXT NOT NULL, decision TEXT NOT NULL CHECK(decision IN('confirm','reject')), reason TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,
 PRIMARY KEY(activity_id,version,user_id), FOREIGN KEY(activity_id,version) REFERENCES versions(activity_id,version), FOREIGN KEY(activity_id,user_id) REFERENCES participants(activity_id,user_id)
);
CREATE TABLE events(
 id INTEGER PRIMARY KEY AUTOINCREMENT, activity_id TEXT NOT NULL REFERENCES activities(id),version INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN('submitted','confirmed','approved','rejected','modified','cancelled','expired','completed','reminder')),
 actor TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, snapshot TEXT NOT NULL,
 UNIQUE(activity_id,version,kind,actor)
);
CREATE TABLE outbox(
 id INTEGER PRIMARY KEY AUTOINCREMENT,event_id INTEGER NOT NULL REFERENCES events(id),channel TEXT NOT NULL CHECK(channel IN('email','wechat')),
 recipient TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN('pending','sending','sent','failed','skipped')),
 attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL, lease TEXT, lease_until INTEGER, last_error TEXT,
 UNIQUE(event_id,channel,recipient)
);
CREATE INDEX outbox_pending ON outbox(state,next_at,id);
CREATE TABLE delivery_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, outbox_id INTEGER NOT NULL REFERENCES outbox(id), attempt INTEGER NOT NULL, result TEXT NOT NULL, detail TEXT,created_at INTEGER NOT NULL);
CREATE TABLE audit(id INTEGER PRIMARY KEY AUTOINCREMENT,actor TEXT,action TEXT NOT NULL,target TEXT, detail TEXT,created_at INTEGER NOT NULL);
CREATE VIEW activity_current AS SELECT a.*,v.category,v.name,v.start_at,v.end_at,v.location,v.budget,v.budget_type,v.notes,v.deadline,
 (SELECT count(*) FROM decisions d WHERE d.activity_id=a.id AND d.version=a.version AND d.decision='confirm') AS confirmed,
 (SELECT u.name FROM users u WHERE u.id=a.creator_id) AS creator_name
 FROM activities a JOIN versions v ON v.activity_id=a.id AND v.version=a.version;
CREATE VIEW activity_snapshot AS SELECT id, json_object('id',id,'number',number,'version',version,'name',name,'creator',creator_name,'start_at',start_at,'end_at',end_at,'location',location,'confirmed',confirmed,'status',status,'cancel_reason',cancel_reason) AS snapshot FROM activity_current;
CREATE TRIGGER event_outbox AFTER INSERT ON events BEGIN
 INSERT INTO outbox(event_id,channel,recipient,next_at)
 SELECT NEW.id,'email',u.email,NEW.created_at FROM participants p JOIN users u ON u.id=p.user_id WHERE p.activity_id=NEW.activity_id AND NEW.kind<>'completed';
 INSERT INTO outbox(event_id,channel,recipient,next_at)
 SELECT NEW.id,'wechat','group',NEW.created_at FROM settings WHERE id=1 AND webhook_enabled=1 AND NEW.kind<>'completed';
 INSERT INTO audit(actor,action,target,detail,created_at) VALUES(nullif(NEW.actor,''),NEW.kind,NEW.activity_id,NEW.snapshot,NEW.created_at);
END;
CREATE TRIGGER version_event AFTER INSERT ON versions BEGIN
 INSERT INTO events(activity_id,version,kind,actor,created_at,snapshot)
 SELECT NEW.activity_id,NEW.version,CASE WHEN NEW.version=1 THEN 'submitted' ELSE 'modified' END,a.creator_id,NEW.created_at,s.snapshot FROM activities a JOIN activity_snapshot s ON s.id=a.id WHERE a.id=NEW.activity_id;
END;
CREATE TRIGGER decision_guard BEFORE INSERT ON decisions WHEN NOT EXISTS(
 SELECT 1 FROM activity_current a WHERE a.id=NEW.activity_id AND a.version=NEW.version AND a.status IN('pending','reviewing') AND a.deadline>NEW.created_at
) BEGIN SELECT RAISE(ABORT,'decision outdated'); END;
CREATE TRIGGER decision_event AFTER INSERT ON decisions BEGIN
 UPDATE activities SET status=CASE WHEN NEW.decision='reject' THEN 'rejected' WHEN (SELECT count(*) FROM decisions WHERE activity_id=NEW.activity_id AND version=NEW.version AND decision='confirm')=3 THEN 'approved' ELSE 'reviewing' END,updated_at=NEW.created_at WHERE id=NEW.activity_id;
 INSERT INTO events(activity_id,version,kind,actor,created_at,snapshot)
 SELECT NEW.activity_id,NEW.version,CASE WHEN NEW.decision='reject' THEN 'rejected' ELSE 'confirmed' END,NEW.user_id,NEW.created_at,snapshot FROM activity_snapshot WHERE id=NEW.activity_id;
 INSERT INTO events(activity_id,version,kind,actor,created_at,snapshot)
 SELECT NEW.activity_id,NEW.version,'approved','',NEW.created_at,s.snapshot FROM activity_snapshot s JOIN activities a ON a.id=s.id WHERE a.id=NEW.activity_id AND a.status='approved';
END;
CREATE TRIGGER terminal_event AFTER UPDATE OF status ON activities WHEN OLD.status<>NEW.status AND NEW.status IN('cancelled','expired','completed') BEGIN
 INSERT INTO events(activity_id,version,kind,actor,created_at,snapshot)
 SELECT NEW.id,NEW.version,NEW.status,CASE WHEN NEW.status='cancelled' THEN NEW.creator_id ELSE '' END,NEW.updated_at,snapshot FROM activity_snapshot WHERE id=NEW.id;
END;
