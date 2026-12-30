-- A notification-only revision references the actual approval round; never copy decisions.
ALTER TABLE versions ADD COLUMN approval_version INTEGER CHECK(approval_version IS NULL OR (approval_version>=1 AND approval_version<version));
ALTER TABLE versions ADD COLUMN edit_mode TEXT NOT NULL DEFAULT 'reapprove' CHECK(edit_mode IN('reapprove','notify'));
ALTER TABLE versions ADD COLUMN change_reason TEXT NOT NULL DEFAULT '';
CREATE TRIGGER version_approval_source BEFORE INSERT ON versions WHEN
 (NEW.edit_mode='reapprove' AND NEW.approval_version IS NOT NULL)
 OR (NEW.edit_mode='notify' AND NOT EXISTS(
 SELECT 1 FROM activities a JOIN versions v ON v.activity_id=a.id AND v.version=NEW.version-1
 WHERE a.id=NEW.activity_id AND a.version=NEW.version AND a.status='approved'
 AND NEW.approval_version=coalesce(v.approval_version,v.version)
 AND (SELECT count(*) FROM decisions d WHERE d.activity_id=a.id AND d.version=NEW.approval_version AND d.decision='confirm')=3
 ))
 BEGIN SELECT RAISE(ABORT,'invalid approval source'); END;
DROP VIEW activity_snapshot;
DROP VIEW activity_current;
CREATE VIEW activity_current AS SELECT a.*,coalesce(v.category_label,v.category) AS category,coalesce(v.category_icon,'📋') AS category_icon,v.name,v.start_at,v.end_at,v.location,v.location_address,v.location_lng,v.location_lat,v.location_poi_id,v.budget,v.budget_type,v.notes,v.deadline,v.edit_mode,v.change_reason,coalesce(v.approval_version,v.version) AS approval_version,
 (SELECT count(*) FROM decisions d WHERE d.activity_id=a.id AND d.version=coalesce(v.approval_version,v.version) AND d.decision='confirm') AS confirmed,
 (SELECT u.name FROM users u WHERE u.id=a.creator_id) AS creator_name
 FROM activities a JOIN versions v ON v.activity_id=a.id AND v.version=a.version;
CREATE VIEW activity_snapshot AS SELECT id,json_object('id',id,'number',number,'version',version,'name',name,'category',category,'category_icon',category_icon,'creator',creator_name,'start_at',start_at,'end_at',end_at,'location',location,'location_address',location_address,'location_lng',location_lng,'location_lat',location_lat,'location_poi_id',location_poi_id,'budget',budget,'budget_type',budget_type,'notes',notes,'deadline',deadline,'confirmed',confirmed,'status',status,'cancel_reason',cancel_reason,'edit_mode',edit_mode,'change_reason',change_reason,'approval_version',approval_version) AS snapshot FROM activity_current;
