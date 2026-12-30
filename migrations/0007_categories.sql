CREATE TABLE categories(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,icon TEXT NOT NULL,created_at INTEGER NOT NULL);
INSERT INTO categories(name,icon,created_at) VALUES('吃饭','🍚',0),('洗澡','🛁',0),('喝酒','🍻',0);
ALTER TABLE versions ADD COLUMN category_label TEXT;
ALTER TABLE versions ADD COLUMN category_icon TEXT;
DROP VIEW activity_snapshot;
DROP VIEW activity_current;
CREATE VIEW activity_current AS SELECT a.*,coalesce(v.category_label,v.category) AS category,coalesce(v.category_icon,'📋') AS category_icon,v.name,v.start_at,v.end_at,v.location,v.budget,v.budget_type,v.notes,v.deadline,
 (SELECT count(*) FROM decisions d WHERE d.activity_id=a.id AND d.version=a.version AND d.decision='confirm') AS confirmed,
 (SELECT u.name FROM users u WHERE u.id=a.creator_id) AS creator_name
 FROM activities a JOIN versions v ON v.activity_id=a.id AND v.version=a.version;
CREATE VIEW activity_snapshot AS SELECT id,json_object('id',id,'number',number,'version',version,'name',name,'category',category,'category_icon',category_icon,'creator',creator_name,'start_at',start_at,'end_at',end_at,'location',location,'confirmed',confirmed,'status',status,'cancel_reason',cancel_reason) AS snapshot FROM activity_current;
