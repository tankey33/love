import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
test('upgrade populated database removes old group configuration and tasks, preserves users, mail and activities',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const migration='0011_email_only_places.sql';
  const files=readdirSync('migrations').filter(x=>x.endsWith('.sql')&&x<migration).sort();
  for(const f of files)db.exec(readFileSync('migrations/'+f,'utf8'));
  db.exec(`UPDATE settings SET initialized=1,mail_sender_email='test@example.invalid',mail_provider='smtp',smtp_user='test@example.invalid',smtp_password_source='encrypted',smtp_password_cipher='mock-cipher',webhook_cipher='old-cipher',webhook_enabled=1,webhook_tested=1 WHERE id=1;
  INSERT INTO users(id,slot,email,name,role,password_hash,salt,verified,created_at) VALUES('user',1,'test@example.invalid','测试','admin','hash','salt',1,0);
  INSERT INTO activities(id,number,creator_id,status,mutation,created_at,updated_at) VALUES('act','OA-1','user','pending','m',0,0);
  INSERT INTO participants(activity_id,user_id) VALUES('act','user');
  INSERT INTO versions(activity_id,version,category,name,start_at,location,deadline,created_at) VALUES('act',1,'约饭','测试',10000,'旧地点',10000,0);
  INSERT INTO delivery_logs(outbox_id,attempt,result,created_at) SELECT id,1,'sent',0 FROM outbox;
  INSERT INTO audit(action,created_at) VALUES('webhook_saved',0);`);
  assert.equal(db.prepare("SELECT count(*) AS count FROM outbox").get().count,2);
  db.exec(readFileSync('migrations/'+migration,'utf8'));
  const cfg=db.prepare('SELECT * FROM settings').get();
  assert.equal(cfg.smtp_password_cipher,'mock-cipher');assert.equal(cfg.initialized,1);assert.equal(cfg.mail_provider,'smtp');
  assert.equal(Object.keys(cfg).filter(k=>k.startsWith('webhook')).length,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM outbox").get().count,1);
  assert.equal(db.prepare("SELECT count(*) AS count FROM delivery_logs").get().count,1);
  assert.equal(db.prepare('SELECT location FROM activity_current').get().location,'旧地点');
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit WHERE action LIKE 'webhook_%'").get().count,0);
  assert.throws(()=>db.exec("UPDATE settings SET initialized=0 WHERE id=1"));
  assert.throws(()=>db.exec("INSERT INTO outbox(event_id,channel,recipient,next_at) VALUES(1,'wechat','group',0)"));
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close()}
});

test('upgrade preserves real approvals, notification versions point to original round, forged source rejected',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  const migration='0012_activity_edit_modes.sql';
  for(const f of readdirSync('migrations').filter(x=>x.endsWith('.sql')&&x<migration).sort())db.exec(readFileSync('migrations/'+f,'utf8'));
  for(let i=1;i<=3;i++)db.prepare("INSERT INTO users(id,slot,email,name,role,password_hash,salt,verified,created_at) VALUES(?,?,?,?,?,'hash','salt',1,0)").run('u'+i,i,'u'+i+'@example.invalid','成员'+i,i===1?'admin':'member');
  db.exec("INSERT INTO activities(id,number,creator_id,status,mutation,created_at,updated_at) VALUES('a','OA-1','u1','pending','m',0,0); INSERT INTO participants SELECT 'a',id FROM users; INSERT INTO versions(activity_id,version,category,name,start_at,location,deadline,created_at) VALUES('a',1,'约饭','活动',10000,'旧地点',10000,0);");
  for(let i=1;i<=3;i++)db.prepare("INSERT INTO decisions(activity_id,version,user_id,decision,created_at) VALUES('a',1,?,'confirm',?)").run('u'+i,i);
  db.exec(readFileSync('migrations/'+migration,'utf8'));
  assert.deepEqual({...db.prepare("SELECT status,confirmed,approval_version FROM activity_current").get()},{status:'approved',confirmed:3,approval_version:1});
  db.exec("UPDATE activities SET version=2 WHERE id='a'");
  const insert=db.prepare("INSERT INTO versions(activity_id,version,category,name,start_at,location,deadline,created_at,edit_mode,approval_version) VALUES('a',2,'约饭','活动',11000,'新地点',11000,5,'notify',?)");
  assert.throws(()=>insert.run(null),/invalid approval source/);
  insert.run(1);
  assert.deepEqual({...db.prepare("SELECT status,confirmed,approval_version FROM activity_current").get()},{status:'approved',confirmed:3,approval_version:1});
  assert.equal(db.prepare("SELECT count(*) AS count FROM decisions").get().count,3);
  assert.equal(db.prepare("SELECT count(*) AS count FROM events WHERE kind='approved'").get().count,1);
  assert.equal(db.prepare("SELECT count(*) AS count FROM outbox o JOIN events e ON e.id=o.event_id WHERE e.kind='modified' AND e.version=2").get().count,3);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close()}
});
