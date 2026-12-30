CREATE INDEX activities_status ON activities(status,updated_at);
CREATE INDEX versions_schedule ON versions(start_at,deadline);
CREATE INDEX participants_user ON participants(user_id,activity_id);
CREATE INDEX events_activity ON events(activity_id,id);
CREATE INDEX audit_target ON audit(target,id);
