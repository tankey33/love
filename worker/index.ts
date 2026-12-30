import {defaultPreferences,type Preferences} from '../shared/preferences';
import {monthStart} from '../shared/rankings';
import {Hono} from 'hono';
import {getCookie,setCookie,deleteCookie} from 'hono/cookie';
import type {Context} from 'hono';
import {hash,random,salt,passwordHash,equals,encrypt} from './security';
import {mailer,housekeeping,dispatch,mailConfigured,smtpConfigured} from './notifications';
import {coordinatesValid} from '../shared/maps';
import {searchPlaces,mockPlaces} from './places';
import {smtpHost,smtpPort} from './smtp';
import {safeMailError,mailErrorMessage} from './mail-errors';
import {calendarFile,approvedSubject,approvedBody} from './calendar';
import {type AppEnv,type Env,type User,type Auth,type Settings,type Activity,MOCK,q,now,DAY,MIN} from './types';
const app=new Hono<AppEnv>();
type C=Context<AppEnv>;
class ApiError extends Error {constructor(public status:400|401|403|404|409|429|503,message:string){super(message)}}
const fail=(status:ApiError['status'],msg:string):never=>{throw new ApiError(status,msg)};
const body=async(c:C):Promise<Record<string,unknown>>=>{if(!c.req.header('content-type')?.startsWith('application/json'))return fail(400,'请求格式不正确');try{const v=await c.req.json();if(!v||typeof v!=='object'||Array.isArray(v))return fail(400,'请求格式不正确');return v;}catch{return fail(400,'请求格式不正确')}};
const str=(v:unknown,name:string,max=200,min=1)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)return fail(400,name+'格式不正确');return v.trim()};
const email=(v:unknown)=>{const e=str(v,'邮箱',254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))return fail(400,'邮箱格式不正确');return e};
const account=(v:unknown)=>{const a=str(v,'登录账号',32,3);if(!/^[A-Za-z0-9_-]+$/.test(a))return fail(400,'账号须为 3–32 位字母、数字、- 或 _');return a};
const pwd=(v:unknown)=>{if(typeof v!=='string'||v.length<6||v.length>128||!/[A-Z]/.test(v)||!/[a-z]/.test(v))return fail(400,'密码须为 6–128 个字符，并包含大小写英文字母');return v};
const integer=(v:unknown,label:string,min:number,max:number)=>{if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)return fail(400,label+'不正确');return v};
const safeUser=(u:User)=>({id:u.id,slot:u.slot,name:u.name,email:u.email,role:u.role,verified:u.verified,must_change_password:!!u.must_change_password,verification_method:u.verification_method,login_account_hint:u.login_account_hint});
const auth=(c:C)=>c.get('auth');
const admin=(c:C)=>{if(auth(c).role!=='admin')fail(403,'仅管理员可操作')};
const audit=(env:Env,actor:string|null,action:string,target:string|null,detail:string|null=null)=>q(env,'INSERT INTO audit(actor,action,target,detail,created_at) VALUES(?,?,?,?,?)',actor,action,target,detail,now());
async function limit(c:C,key:string,max=5,window=15*MIN){
 const t=now(),id=await hash(key);
 const r=await q(c.env,`INSERT INTO rate_limits(key,count,window_start,locked_until) VALUES(?,1,?,0) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window_start<=? AND locked_until<=? THEN 1 ELSE count+1 END,window_start=CASE WHEN window_start<=? AND locked_until<=? THEN ? ELSE window_start END,locked_until=CASE WHEN locked_until>? THEN locked_until WHEN window_start>? AND count>=? THEN ? ELSE 0 END RETURNING count,locked_until`,id,t,t-window,t,t-window,t,t,t,t-window,max,t+window).first<{count:number;locked_until:number}>();
 if(!r||r.locked_until>t||r.count>max)fail(429,'尝试过多，请稍后重试');
}
const ip=(c:C)=>c.req.header('cf-connecting-ip')??'local';
async function token(env:Env,purpose:string,to:string,slot:number|null,ttl:number){
 const raw=random(),t=now(),h=await hash(raw);
 await env.DB.batch([q(env,'UPDATE tokens SET used_at=? WHERE email=? AND purpose=? AND used_at IS NULL',t,to,purpose),q(env,'INSERT INTO tokens(hash,purpose,email,slot,expires_at,created_at) VALUES(?,?,?,?,?,?)',h,purpose,to,slot,t+ttl,t)]);
 const link=env.APP_ORIGIN+'/'+({invite:'register',verify:'verify',reset:'reset'}[purpose])+'#token='+raw;
 await mailer(env).send({to,subject:'【难聚三人】'+({invite:'成员邀请',verify:'验证邮箱',reset:'重置密码'}[purpose]),text:'请在有效期内打开以下链接完成操作。此链接仅可使用一次。\n'+link});
 return MOCK(env)?{mockLink:link}:{};
}
async function createSession(c:C,u:User,passwordAuthenticated=false){
 const adminAccess=u.role==='admin'&&passwordAuthenticated;
 // Restricted administrator sessions use a distinct cookie format rejected by pre-0009 Workers.
 const raw=(u.role==='admin'&&!adminAccess?'m':'')+random(),csrf=random();await q(c.env,'INSERT INTO sessions(hash,user_id,csrf,expires_at,admin_access) VALUES(?,?,?,?,?)',await hash(raw),u.id,csrf,now()+7*DAY,adminAccess?1:0).run();
 setCookie(c,'oa_session',raw,{httpOnly:true,secure:true,sameSite:'Strict',path:'/',maxAge:7*86400});
 return c.json({user:safeUser({...u,role:adminAccess?'admin':'member'}),csrf});
}
async function loadSession(c:C){
 const raw=getCookie(c,'oa_session');if(!raw||!/^(?:m)?[0-9a-f]{64}$/.test(raw))return null;
 const h=await hash(raw);
 return q(c.env,"SELECT u.id,u.slot,u.email,u.name,CASE WHEN u.role='admin' AND s.admin_access=1 THEN 'admin' ELSE 'member' END AS role,u.verified,u.must_change_password,u.verification_method,u.login_account_hint,s.csrf,s.hash AS session_hash FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires_at>? AND u.verified=1",h,now()).first<Auth>();
}
app.use('*',async(c,next)=>{
 await next();c.header('X-Content-Type-Options','nosniff');c.header('Referrer-Policy','same-origin');c.header('X-Frame-Options','DENY');c.header('Permissions-Policy','camera=(), microphone=(), geolocation=()');c.header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");if(!MOCK(c.env))c.header('Strict-Transport-Security','max-age=31536000');
});
app.use('/api/*',async(c,next)=>{
 c.header('Cache-Control','no-store');
 if(!['GET','HEAD','OPTIONS'].includes(c.req.method)){
  const origin=c.req.header('origin'),referer=c.req.header('referer');
  const sameOrigin=origin===c.env.APP_ORIGIN||(!origin&&(c.req.header('sec-fetch-site')==='same-origin'||!!referer&&referer.startsWith(c.env.APP_ORIGIN+'/')));
  if(!sameOrigin||c.req.header('x-oa-request')!=='1')fail(403,'请求来源不正确');
  if(Number(c.req.header('content-length')??0)>32768)fail(400,'请求过大');
 }
 await next();
});
app.onError((e,c)=>{c.header('Cache-Control','no-store');if(e instanceof ApiError)return c.json({error:e.message},e.status);return c.json({error:'操作暂时无法完成，请重试'},503)});
app.get('/api/setup',async c=>c.json({initialized:!!(await q(c.env,'SELECT initialized FROM settings WHERE id=1').first<Settings>())?.initialized,mock:MOCK(c.env)}));
app.post('/api/setup',async c=>{
 await limit(c,'setup:'+ip(c),5);const b=await body(c);
 if(!c.env.SETUP_CODE||!equals(await hash(str(b.code,'初始化码',300)),await hash(c.env.SETUP_CODE)))fail(403,'初始化码错误');
 const s=await q(c.env,'SELECT initialized FROM settings WHERE id=1').first<Settings>();if(s?.initialized)fail(409,'初始化入口已永久关闭');
 const e=email(b.email),name=str(b.name,'姓名',40),login=account(b.account),p=pwd(b.password),id=crypto.randomUUID(),sa=salt(),ph=await passwordHash(p,sa,c.env.PASSWORD_PEPPER),ah=await hash(login);
 try{await c.env.DB.batch([q(c.env,`INSERT INTO users(id,slot,email,name,role,password_hash,salt,created_at,verified,verification_method,login_account_hash,login_account_hint) SELECT ?,1,?,?,'admin',?,?,?,1,'admin',?,? FROM settings WHERE id=1 AND initialized=0`,id,e,name,ph,sa,now(),ah,login.slice(-4)),q(c.env,'UPDATE settings SET initialized=1 WHERE id=1 AND initialized=0'),audit(c.env,id,'setup',id)]);}catch{return fail(409,'初始化入口已关闭')}
 if(!await q(c.env,'SELECT id FROM users WHERE id=?',id).first())fail(409,'初始化入口已关闭');
 return c.json({message:'管理员已建立，请使用账号和密码登录。'});
});
app.post('/api/verify',async c=>{
 await limit(c,'verify:'+ip(c),20);const b=await body(c),h=await hash(str(b.token,'令牌',128)),claim=random(),t=now();
 const r=await c.env.DB.batch([q(c.env,"UPDATE tokens SET used_at=?,claim=? WHERE hash=? AND purpose='verify' AND used_at IS NULL AND expires_at>?",t,claim,h,t),q(c.env,"UPDATE users SET verified=1 WHERE email=(SELECT email FROM tokens WHERE hash=? AND claim=?)",h,claim)]);
 if(!r[0].meta.changes)fail(400,'验证链接无效或已使用');return c.json({message:'邮箱验证成功，请登录'});
});
app.post('/api/resend-verification',async c=>{
 const b=await body(c),e=email(b.email);await limit(c,'verify-mail:'+ip(c)+':'+e,3);
 const u=await q(c.env,'SELECT id FROM users WHERE email=? AND verified=0',e).first();
 return c.json({message:'如账号存在且未验证，将发送验证邮件',...(u?await token(c.env,'verify',e,null,DAY):{})});
});
app.post('/api/register',async c=>{
 await limit(c,'register:'+ip(c),12);const b=await body(c),h=await hash(str(b.token,'邀请令牌',128)),name=str(b.name,'姓名',40),login=account(b.account),p=random(),claim=random();
 const inv=await q(c.env,"SELECT email,slot FROM tokens WHERE hash=? AND purpose='invite' AND used_at IS NULL AND expires_at>?",h,now()).first<{email:string;slot:number}>();
 if(!inv)return fail(400,'邀请无效或已使用');
 const e=email(b.email);if(inv.email&&e!==inv.email)return fail(400,'请填写邀请指定的邮箱');
 const sa=salt(),ph=await passwordHash(p,sa,c.env.PASSWORD_PEPPER),id=crypto.randomUUID(),t=now();
 try{
  const r=await c.env.DB.batch([
   q(c.env,"UPDATE tokens SET used_at=?,claim=? WHERE hash=? AND purpose='invite' AND used_at IS NULL AND expires_at>? AND (email='' OR email=?) AND NOT EXISTS(SELECT 1 FROM users WHERE slot=tokens.slot)",t,claim,h,t,e),
   q(c.env,"INSERT INTO users(id,slot,email,name,role,password_hash,salt,verified,created_at,verification_method,login_account_hash,login_account_hint) SELECT ?,slot,?,?,'member',?,?,1,?,'admin',?,? FROM tokens WHERE hash=? AND claim=?",id,e,name,ph,sa,t,await hash(login),login.slice(-4),h,claim),
   q(c.env,"INSERT INTO audit(actor,action,target,created_at) SELECT id,'register',id,? FROM users WHERE id=?",t,id)
  ]);
  if(!r[1].meta.changes)return fail(409,'邀请已使用或席位已满');
 }catch{return fail(409,'邀请已使用、账号或邮箱已存在，或席位已满')}
 return c.json({message:'注册成功，请输入账号登录。'});
});
app.post('/api/login-account',async c=>{
 const b=await body(c),login=account(b.account),h=await hash(login),adminMode=b.adminMode===true||typeof b.password==='string'&&b.password.length>0;
 await limit(c,'account-ip:'+ip(c),30);await limit(c,(adminMode?'account-admin:':'account:')+h,5);
 const u=await q(c.env,'SELECT * FROM users WHERE login_account_hash=? AND verified=1',h).first<User&{password_hash:string;salt:string}>();
 if(!u)return fail(401,'账号或密码不正确');
 if(adminMode){
  if(u.role!=='admin'||typeof b.password!=='string'||!b.password||b.password.length>128||!equals(await passwordHash(b.password,u.salt,c.env.PASSWORD_PEPPER),u.password_hash))return fail(401,'管理员账号或密码不正确');
 }
 await audit(c.env,u.id,adminMode?'admin_password_login':'account_login',u.id).run();
 return createSession(c,u,adminMode);
});
app.post('/api/login-link',async c=>{
 const b=await body(c),e=email(b.email);await limit(c,'magic-ip:'+ip(c),20);await limit(c,'magic-email:'+e,5);
 const u=await q(c.env,"SELECT id FROM users WHERE email=? AND role='member'",e).first();const message='如成员账号已存在，将收到一次性登录链接。' ;
 if(!u)return c.json({message});
 const raw=random(),h=await hash(raw),t=now();
 await c.env.DB.batch([q(c.env,'UPDATE login_links SET used_at=? WHERE email=? AND used_at IS NULL',t,e),q(c.env,'INSERT INTO login_links(hash,email,expires_at,created_at) VALUES(?,?,?,?)',h,e,t+15*MIN,t)]);
 const link=c.env.APP_ORIGIN+'/magic#token='+raw;
 await mailer(c.env).send({to:e,subject:'【难聚三人】一次性登录链接',text:'本人登录链接，15 分钟内有效，仅可使用一次。不要转发。\n'+link});
 return c.json({message,...(MOCK(c.env)?{mockLink:link}:{})});
});
app.post('/api/magic',async c=>{
 await limit(c,'magic-consume:'+ip(c),20);const b=await body(c),h=await hash(str(b.token,'登录令牌',128)),t=now(),claim=random();
 const r=await c.env.DB.batch([q(c.env,'UPDATE login_links SET used_at=?,claim=? WHERE hash=? AND used_at IS NULL AND expires_at>?',t,claim,h,t),q(c.env,"UPDATE users SET verified=1,verification_method='email',must_change_password=0 WHERE email=(SELECT email FROM login_links WHERE hash=? AND claim=?)",h,claim)]);
 if(!r[0].meta.changes)return fail(400,'登录链接无效或已使用');
 const u=await q(c.env,'SELECT u.* FROM users u JOIN login_links l ON l.email=u.email WHERE l.hash=? AND l.claim=?',h,claim).first<User>();
 if(!u||u.role!=='member')return fail(400,'登录链接无效');await audit(c.env,u.id,'passwordless_login',u.id).run();return createSession(c,u);
});
app.post('/api/login',async c=>{
 const b=await body(c),e=email(b.email),p=pwd(b.password);await limit(c,'login-ip:'+ip(c),30);await limit(c,'login-email:'+e,5);
 const u=await q(c.env,'SELECT * FROM users WHERE email=?',e).first<User&{password_hash:string;salt:string}>();
 const ph=await passwordHash(p,u?.salt??'0'.repeat(32),c.env.PASSWORD_PEPPER);if(!u||!equals(ph,u.password_hash))return fail(401,'邮箱或密码错误');
 if(!u.verified)fail(403,'请先验证邮箱');
 await c.env.DB.batch([q(c.env,'DELETE FROM rate_limits WHERE key=?',await hash('login-email:'+e)),audit(c.env,u.id,'login',u.id)]);
 return createSession(c,u,true);
});
app.post('/api/forgot',async c=>{
 const b=await body(c),e=email(b.email);await limit(c,'forgot-ip:'+ip(c),10);await limit(c,'forgot-email:'+e,3);
 const u=await q(c.env,'SELECT id FROM users WHERE email=? AND verified=1',e).first();
 return c.json({message:'如邮箱已注册，将收到重置邮件',...(u?await token(c.env,'reset',e,null,30*MIN):{})});
});
app.post('/api/reset',async c=>{
 await limit(c,'reset:'+ip(c),15);const b=await body(c),h=await hash(str(b.token,'令牌',128)),p=pwd(b.password),sa=salt(),ph=await passwordHash(p,sa,c.env.PASSWORD_PEPPER),t=now(),claim=random();
 const r=await c.env.DB.batch([q(c.env,"UPDATE tokens SET used_at=?,claim=? WHERE hash=? AND purpose='reset' AND used_at IS NULL AND expires_at>?",t,claim,h,t),q(c.env,'UPDATE users SET password_hash=?,salt=?,must_change_password=0 WHERE email=(SELECT email FROM tokens WHERE hash=? AND claim=?)',ph,sa,h,claim),q(c.env,'DELETE FROM sessions WHERE user_id IN(SELECT u.id FROM users u JOIN tokens t ON t.email=u.email WHERE t.hash=? AND t.claim=?)',h,claim),q(c.env,"INSERT INTO audit(actor,action,target,created_at) SELECT u.id,'password_reset',u.id,? FROM users u JOIN tokens t ON t.email=u.email WHERE t.hash=? AND t.claim=?",t,h,claim)]);
 if(!r[0].meta.changes)fail(400,'重置链接无效或已使用');return c.json({message:'密码已更新，请重新登录'});
});
app.get('/api/me',async c=>{const u=await loadSession(c);if(!u)return c.json({error:'请登录'},401);return c.json({user:safeUser(u),csrf:u.csrf})});
// All remaining API routes require a verified session. Never trust an actor supplied by the client.
app.use('/api/*',async(c,next)=>{const u=await loadSession(c);if(!u)return fail(401,'会话已过期，请重新登录');c.set('auth',u);if(u.must_change_password&&!['/api/password','/api/logout'].includes(c.req.path))fail(403,'首次登录须自行修改初始密码');if(!['GET','HEAD'].includes(c.req.method)&&!equals(c.req.header('x-csrf-token')??'',u.csrf))fail(403,'安全校验失败，请刷新页面');await next()});
app.post('/api/logout',async c=>{await q(c.env,'DELETE FROM sessions WHERE hash=?',auth(c).session_hash).run();deleteCookie(c,'oa_session',{path:'/',secure:true,httpOnly:true,sameSite:'Strict'});return c.json({ok:true})});
app.get('/api/members',async c=>{admin(c);return c.json({members:(await q(c.env,'SELECT id,slot,name,email,role,verified,must_change_password,verification_method,login_account_hint FROM users ORDER BY slot').all<User>()).results})});
app.post('/api/profile',async c=>{const b=await body(c),u=auth(c),name=str(b.name,'姓名',40);await c.env.DB.batch([q(c.env,'UPDATE users SET name=? WHERE id=?',name,u.id),audit(c.env,u.id,'profile',u.id)]);return c.json({ok:true})});
app.post('/api/password',async c=>{
 const b=await body(c),u=auth(c);await limit(c,'password:'+u.id,5);const p=typeof b.current==='string'&&b.current.length<=128?b.current:fail(400,'当前密码格式不正确'),next=pwd(b.password);
 if(p===next)fail(400,'新密码必须与当前密码不同');
 const row=await q(c.env,'SELECT password_hash,salt FROM users WHERE id=?',u.id).first<{password_hash:string;salt:string}>();
 if(!row||!equals(await passwordHash(p,row.salt,c.env.PASSWORD_PEPPER),row.password_hash))fail(403,'当前密码错误');
 const sa=salt(),ph=await passwordHash(next,sa,c.env.PASSWORD_PEPPER);
 await c.env.DB.batch([q(c.env,'UPDATE users SET password_hash=?,salt=?,must_change_password=0 WHERE id=?',ph,sa,u.id),q(c.env,'DELETE FROM sessions WHERE user_id=?',u.id),audit(c.env,u.id,'password_change',u.id)]);return c.json({ok:true});
});
app.post('/api/admin/provision',async c=>{
 admin(c);const b=await body(c),e=email(b.email),slot=integer(b.slot,'成员席位',2,3),name=str(b.name,'姓名',40),login=account(b.account),p=random();
 if(b.attested!==true)fail(400,'请确认已核验成员邮箱');await limit(c,'provision:'+auth(c).id,10);
 const id=crypto.randomUUID(),sa=salt(),ph=await passwordHash(p,sa,c.env.PASSWORD_PEPPER),t=now();
 try{await c.env.DB.batch([
 q(c.env,"INSERT INTO users(id,slot,email,name,role,password_hash,salt,verified,created_at,must_change_password,verification_method,login_account_hash,login_account_hint) VALUES(?,?,?,?,'member',?,?,1,?,0,'admin',?,?)",id,slot,e,name,ph,sa,t,await hash(login),login.slice(-4)),
 q(c.env,"UPDATE tokens SET used_at=? WHERE purpose='invite' AND (slot=? OR email=?) AND used_at IS NULL",t,slot,e),
 audit(c.env,auth(c).id,'admin_provision',id)
 ]);}catch{return fail(409,'邮箱或成员席位已使用')}
 return c.json({message:'账号已创建，成员仅输入分配的私密账号即可登录'});
});
app.post('/api/admin/members/:id',async c=>{
 admin(c);const b=await body(c),id=c.req.param('id'),name=str(b.name,'姓名',40),e=email(b.email),login=b.account?account(b.account):null;
 if(b.attested!==true)fail(400,'请确认邮箱归属');const u=await q(c.env,'SELECT id,email FROM users WHERE id=?',id).first<User>();if(!u)return fail(404,'成员不存在');
 try{await c.env.DB.batch([
 q(c.env,'UPDATE users SET name=?,email=?,verification_method=CASE WHEN email<>? THEN \'admin\' ELSE verification_method END,login_account_hash=coalesce(?,login_account_hash),login_account_hint=coalesce(?,login_account_hint) WHERE id=?',name,e,e,login?await hash(login):null,login?login.slice(-4):null,id),
 q(c.env,"UPDATE outbox SET recipient=? WHERE recipient=? AND channel='email' AND state='pending'",e,u.email),
 q(c.env,'DELETE FROM sessions WHERE user_id=? AND (?=1 OR ?=1)',id,login?1:0,e!==u.email?1:0),
 q(c.env,'UPDATE tokens SET used_at=? WHERE email=? AND used_at IS NULL',now(),u.email),
 q(c.env,'UPDATE login_links SET used_at=? WHERE email=? AND used_at IS NULL',now(),u.email),
 audit(c.env,auth(c).id,'member_updated',id)
 ]);}catch{return fail(409,'邮箱或账号已被使用')}
 return c.json({ok:true});
});
app.post('/api/admin/invite',async c=>{
 admin(c);const b=await body(c),e=b.email?email(b.email):'',slot=integer(b.slot,'成员席位',2,3);await limit(c,'invite:'+auth(c).id,12);
 if(await q(c.env,"SELECT id FROM users WHERE slot=? OR (?<>'' AND email=?)",slot,e,e).first())return fail(409,'邮箱或席位已使用');
 const raw=random(),h=await hash(raw),t=now(),expires_at=t+2*DAY;
 // Revocation and issuance are atomic. A blank email means the recipient enters their own.
 const r=await c.env.DB.batch([
  q(c.env,"UPDATE tokens SET used_at=? WHERE purpose='invite' AND slot=? AND used_at IS NULL",t,slot),
  q(c.env,"INSERT INTO tokens(hash,purpose,email,slot,expires_at,created_at) SELECT ?,'invite',?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM users WHERE slot=? OR (?<>'' AND email=?))",h,e,slot,expires_at,t,slot,e,e),
  q(c.env,"INSERT INTO audit(actor,action,target,created_at) SELECT ?,'invite',?,? WHERE EXISTS(SELECT 1 FROM tokens WHERE hash=?)",auth(c).id,String(slot),t,h)
 ]);
 if(!r[1].meta.changes)return fail(409,'邮箱或席位已使用');
 const inviteLink=c.env.APP_ORIGIN+'/register#token='+raw;
 let message='邀请链接已生成，48 小时内有效，请私发给该成员。';
 if(e){try{await mailer(c.env).send({to:e,subject:'【难聚三人】成员邀请',text:'请填写姓名、登录账号和邮箱完成注册。邀请链接仅可使用一次，48 小时内有效。\n'+inviteLink});message=MOCK(c.env)?'模拟邀请已发送，可复制链接。':'邀请邮件已提交发送，也可复制链接。';}catch{message='邀请链接已生成，但邮件发送失败。请复制链接私发给成员。'}}
 return c.json({message,inviteLink,expires_at,...(MOCK(c.env)?{mockLink:inviteLink}:{})});
});
app.get('/api/locations/search',async c=>{
 const keyword=str(c.req.query('q'),'地点关键词',100,2),city=str(c.req.query('city')??'扬州','城市',40,0);
 await limit(c,'locations:'+auth(c).id,35,MIN);
 if(MOCK(c.env))return c.json({places:mockPlaces(keyword,city),mock:true});
 if(!c.env.AMAP_WEB_SERVICE_KEY)return fail(503,'地图搜索尚未配置，请管理员添加 AMAP_WEB_SERVICE_KEY；仍可手动填写地点');
 try{return c.json({places:await searchPlaces(c.env.AMAP_WEB_SERVICE_KEY,keyword,city),mock:false})}catch(e){return fail(503,(e as Error).message)}
});
const emoji=(v:unknown)=>{const icon=str(v??'','Emoji 图标',16,0);if(icon&&(!/\p{Extended_Pictographic}/u.test(icon)||/[a-zA-Z\u4e00-\u9fff\r\n]/.test(icon)))return fail(400,'请选择有效 Emoji 或留空');return icon};
app.get('/api/categories',async c=>c.json({categories:(await q(c.env,'SELECT id,name,icon FROM categories ORDER BY id').all()).results}));
app.post('/api/admin/categories',async c=>{admin(c);const b=await body(c),name=str(b.name,'事项名称',20),icon=emoji(b.icon);try{await c.env.DB.batch([q(c.env,'INSERT INTO categories(name,icon,created_at) VALUES(?,?,?)',name,icon,now()),audit(c.env,auth(c).id,'category_added',name)]);}catch{return fail(409,'事项名称已经存在')}return c.json({ok:true})});
app.post('/api/admin/categories/:id',async c=>{
 admin(c);const id=integer(Number(c.req.param('id')),'事项编号',1,1000000),b=await body(c),name=str(b.name,'事项名称',20),icon=emoji(b.icon);
 if(!await q(c.env,'SELECT id FROM categories WHERE id=?',id).first())fail(404,'事项不存在');
 try{await c.env.DB.batch([q(c.env,'UPDATE categories SET name=?,icon=? WHERE id=?',name,icon,id),audit(c.env,auth(c).id,'category_updated',String(id))]);}catch{return fail(409,'事项名称已经存在')}
 return c.json({ok:true});
});
async function preferences(env:Env){return await q(env,'SELECT default_category_id,default_city,default_budget_type,default_budget,default_duration_minutes,default_deadline_minutes,default_edit_mode FROM settings WHERE id=1').first<Preferences>()??defaultPreferences}
app.get('/api/preferences',async c=>c.json(await preferences(c.env)));
app.post('/api/admin/preferences',async c=>{
 admin(c);const b=await body(c),id=integer(b.default_category_id,'默认事项',1,1000000);
 if(!await q(c.env,'SELECT id FROM categories WHERE id=?',id).first())fail(400,'请选择有效事项');
 const city=str(b.default_city,'默认城市',40,0),duration=integer(b.default_duration_minutes,'默认时长',0,10080),deadline=integer(b.default_deadline_minutes,'默认截止提前分钟',0,10080);
 const budget=b.default_budget===null?null:typeof b.default_budget==='number'&&Number.isFinite(b.default_budget)&&b.default_budget>=0&&b.default_budget<=10000000?b.default_budget:fail(400,'默认预算不正确');
 if(b.default_budget_type!=='person'&&b.default_budget_type!=='total')return fail(400,'预算类型无效');
 if(b.default_edit_mode!=='reapprove'&&b.default_edit_mode!=='notify')return fail(400,'修改方式无效');
 await c.env.DB.batch([q(c.env,'UPDATE settings SET default_category_id=?,default_city=?,default_budget_type=?,default_budget=?,default_duration_minutes=?,default_deadline_minutes=?,default_edit_mode=? WHERE id=1',id,city,b.default_budget_type,budget,duration,deadline,b.default_edit_mode),audit(c.env,auth(c).id,'preferences_updated',null)]);
 return c.json({ok:true});
});
app.get('/api/rankings',async c=>{
 const period=c.req.query('period')??'month';if(period!=='month'&&period!=='all')return fail(400,'统计范围无效');
 const since=period==='month'?monthStart(now()):0;
 const members=(await q(c.env,`SELECT u.id,u.name,u.slot,
  (SELECT count(*) FROM decisions d WHERE d.user_id=u.id AND d.decision='confirm' AND d.created_at>=?) AS confirmed,
  (SELECT count(*) FROM decisions d WHERE d.user_id=u.id AND d.decision='reject' AND d.created_at>=?) AS rejected,
  (SELECT count(*) FROM activities a WHERE a.creator_id=u.id AND a.created_at>=?) AS initiated
  FROM users u WHERE u.verified=1 ORDER BY u.slot`,since,since,since).all()).results;
 return c.json({period,since,members});
});
async function fields(env:Env,b:Record<string,unknown>,preservedDeadline?:number,original?:Activity){
 const category=str(b.category,'事项',20),cat=await q(env,'SELECT name,icon FROM categories WHERE name=?',category).first<{name:string;icon:string}>();
 const icon=b.category_icon===undefined?(original?.category===category?original.category_icon??'':cat?.icon??''):emoji(b.category_icon);
 const t=now(),start=integer(b.start_at,'开始时间',t+1,4102444800000),end=b.end_at==null?null:integer(b.end_at,'结束时间',start+1,4102444800000),deadline=b.deadline==null?start:integer(b.deadline,'确认截止',b.deadline===preservedDeadline?Math.min(t+1,preservedDeadline!):t+1,start);
 const budget=b.budget==null?null:typeof b.budget==='number'&&Number.isFinite(b.budget)&&b.budget>=0&&b.budget<=10000000?b.budget:fail(400,'预算不正确');
 const budgetType=budget===null?null:(b.budget_type==='person'||b.budget_type==='total'?b.budget_type:fail(400,'请选择预算类型'));
 const address=str(b.location_address??'','地点地址',240,0),poi=b.location_poi_id==null?null:str(b.location_poi_id,'地点编号',100);
 const lng=b.location_lng??null,lat=b.location_lat??null;
 if((lng!==null||lat!==null||poi!==null)&&(!coordinatesValid(lng,lat)||!poi))return fail(400,'地点坐标不正确，请重新选择');
 return {address,poi,lng:lng as number|null,lat:lat as number|null,category:'自定义',label:category,icon,name:str(b.name,'活动名称',80),start,end,location:str(b.location,'地点',160),budget,budgetType,notes:b.notes==null?'':str(b.notes,'备注',1000,0),deadline};
}
async function getActivity(c:C,id:string){const a=await q(c.env,'SELECT a.* FROM activity_current a JOIN participants p ON p.activity_id=a.id WHERE a.id=? AND p.user_id=?',id,auth(c).id).first<Activity>();if(!a)return fail(404,'活动不存在');return a}
async function conflicts(env:Env,start:number,end:number|null,id=''){return (await q(env,"SELECT id,name,start_at,end_at FROM activity_current WHERE status='approved' AND id<>? AND start_at<=? AND coalesce(end_at,start_at)>=?",id,end??start,start).all()).results}
async function expire(env:Env){const t=now();await env.DB.batch([q(env,"UPDATE activities SET status='expired',updated_at=? WHERE status IN('pending','reviewing') AND id IN(SELECT id FROM activity_current WHERE deadline<=?)",t,t),q(env,"UPDATE activities SET status='completed',updated_at=? WHERE status='approved' AND id IN(SELECT id FROM activity_current WHERE coalesce(end_at,start_at)<=?)",t,t)])}
app.get('/api/activities',async c=>{await expire(c.env);return c.json({activities:(await q(c.env,`SELECT a.*,d.decision AS my_decision FROM activity_current a JOIN participants p ON p.activity_id=a.id LEFT JOIN decisions d ON d.activity_id=a.id AND d.version=a.approval_version AND d.user_id=p.user_id WHERE p.user_id=? ORDER BY a.start_at DESC`,auth(c).id).all()).results})});
app.post('/api/activities/conflicts',async c=>{const b=await body(c),original=typeof b.id==='string'?await getActivity(c,b.id):undefined,f=await fields(c.env,b,undefined,original);return c.json({conflicts:await conflicts(c.env,f.start,f.end,typeof b.id==='string'?b.id:'')})});
app.post('/api/activities',async c=>{
 const f=await fields(c.env,await body(c)),u=auth(c),t=now(),id=crypto.randomUUID(),num='NJ-'+new Date(t).toISOString().slice(0,10).replaceAll('-','')+'-'+id.slice(0,8).toUpperCase();
 const result=await c.env.DB.batch([
  q(c.env,`INSERT INTO activities(id,number,creator_id,status,mutation,created_at,updated_at) SELECT ?,?,?,'pending',?,?,? WHERE (SELECT count(*) FROM users WHERE verified=1 AND must_change_password=0)=3`,id,num,u.id,id,t,t),
  q(c.env,'INSERT INTO participants(activity_id,user_id) SELECT ?,id FROM users WHERE verified=1 AND EXISTS(SELECT 1 FROM activities WHERE id=?)',id,id),
  q(c.env,'INSERT INTO versions(activity_id,version,category,name,start_at,end_at,location,budget,budget_type,notes,deadline,created_at,category_label,category_icon,location_address,location_lng,location_lat,location_poi_id) SELECT ?,1,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM activities WHERE id=?)',id,f.category,f.name,f.start,f.end,f.location,f.budget,f.budgetType,f.notes,f.deadline,t,f.label,f.icon,f.address,f.lng,f.lat,f.poi,id)
 ]);
 if(!result[0].meta.changes)fail(409,'须三名成员均注册并验证后才能发起');
 return c.json({id,number:num,conflicts:await conflicts(c.env,f.start,f.end,id)},201);
});
app.get('/api/activities/:id/calendar',async c=>{
 await expire(c.env);const a=await getActivity(c,c.req.param('id'));
 const v=c.req.query('v');
 if(v!==String(a.version)||!['approved','completed'].includes(a.status)||a.confirmed!==3)return fail(409,'仅当前已全员通过的活动可添加到日历');
 c.header('Content-Type','text/calendar; charset=utf-8');
 c.header('Content-Disposition','attachment; filename="nanju-three-'+a.id+'.ics"');
 return c.body(calendarFile(a,c.env.APP_ORIGIN));
});
app.get('/api/activities/:id',async c=>{
 await expire(c.env);const a=await getActivity(c,c.req.param('id'));
 const [participants,events,versions]=await Promise.all([
 q(c.env,`SELECT u.id,u.name,d.decision,d.reason,d.created_at FROM participants p JOIN users u ON p.user_id=u.id LEFT JOIN decisions d ON d.activity_id=p.activity_id AND d.user_id=p.user_id AND d.version=? WHERE p.activity_id=? ORDER BY u.slot`,a.approval_version,a.id).all(),
 q(c.env,`SELECT e.id,e.kind,e.version,e.created_at,u.name AS actor,e.snapshot FROM events e LEFT JOIN users u ON u.id=e.actor WHERE e.activity_id=? ORDER BY e.id DESC`,a.id).all(),
 q(c.env,'SELECT * FROM versions WHERE activity_id=? ORDER BY version DESC',a.id).all()]);
 return c.json({activity:a,participants:participants.results,events:events.results,versions:versions.results});
});
app.post('/api/activities/:id/decision',async c=>{
 const b=await body(c),a=await getActivity(c,c.req.param('id')),version=integer(b.version,'版本',1,1000000),decision=b.decision,reason=str(b.reason??'','意见',300,0),t=now();
 if(decision!=='confirm'&&decision!=='reject')return fail(400,'请选择确认或拒绝');await expire(c.env);
 // The SELECT and trigger run in the same D1 transaction. No client-selected actor.
 const r=await c.env.DB.batch([q(c.env,`INSERT OR IGNORE INTO decisions(activity_id,version,user_id,decision,reason,created_at)
 SELECT a.id,a.version,?,?,?,? FROM activity_current a JOIN participants p ON p.activity_id=a.id WHERE a.id=? AND p.user_id=? AND a.version=? AND a.status IN('pending','reviewing') AND a.deadline>?`,auth(c).id,decision,reason,t,a.id,auth(c).id,version,t)]);
 if(!r[0].meta.changes)fail(409,'本轮已决定、已结束或版本已失效');return c.json({ok:true});
});
app.post('/api/activities/:id/edit',async c=>{
 const a=await getActivity(c,c.req.param('id')),b=await body(c),version=integer(b.version,'版本',1,1000000),t=now(),mutation=random();
 if(a.creator_id!==auth(c).id)fail(403,'仅发起人可以修改');
 const mode=b.edit_mode??'reapprove';if(mode!=='notify'&&mode!=='reapprove')return fail(400,'请选择修改方式');
 const reason=str(b.change_reason??'','修改原因',300,0),f=await fields(c.env,b,mode==='notify'?a.deadline:undefined,a);
 await expire(c.env);
 const r=await c.env.DB.batch([
 q(c.env,`UPDATE activities SET version=version+1,status=CASE WHEN ?='notify' THEN 'approved' ELSE 'pending' END,mutation=?,updated_at=? WHERE id=? AND creator_id=? AND version=? AND status IN('pending','reviewing','approved') AND id IN(SELECT id FROM activity_current WHERE start_at>?) AND (?='reapprove' OR (status='approved' AND id IN(SELECT id FROM activity_current WHERE confirmed=3)))`,mode,mutation,t,a.id,auth(c).id,version,t,mode),
 q(c.env,`INSERT INTO versions(activity_id,version,category,name,start_at,end_at,location,budget,budget_type,notes,deadline,created_at,category_label,category_icon,location_address,location_lng,location_lat,location_poi_id,edit_mode,change_reason,approval_version) SELECT id,version,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN ?='notify' THEN (SELECT coalesce(v.approval_version,v.version) FROM versions v WHERE v.activity_id=activities.id AND v.version=activities.version-1) ELSE NULL END FROM activities WHERE id=? AND mutation=?`,f.category,f.name,f.start,f.end,f.location,f.budget,f.budgetType,f.notes,f.deadline,t,f.label,f.icon,f.address,f.lng,f.lat,f.poi,mode,reason,mode,a.id,mutation)
 ]);
 if(!r[0].meta.changes)fail(409,'活动已开始、结束、版本已失效，或尚未全员通过（不能仅通知）');return c.json({ok:true,conflicts:await conflicts(c.env,f.start,f.end,a.id)});
});
app.post('/api/activities/:id/cancel',async c=>{
 const a=await getActivity(c,c.req.param('id')),b=await body(c),reason=str(b.reason,'取消原因',300),version=integer(b.version,'版本',1,1000000),t=now();if(a.creator_id!==auth(c).id)fail(403,'仅发起人可以取消');await expire(c.env);
 const r=await q(c.env,`UPDATE activities SET status='cancelled',cancel_reason=?,updated_at=? WHERE id=? AND creator_id=? AND version=? AND status IN('pending','reviewing','approved') AND id IN(SELECT id FROM activity_current WHERE start_at>?)`,reason,t,a.id,auth(c).id,version,t).run();if(!r.meta.changes)fail(409,'活动已开始、结束或版本已失效');return c.json({ok:true});
});
app.get('/api/admin/settings',async c=>{admin(c);const s=await q(c.env,'SELECT * FROM settings WHERE id=1').first<Settings>();return c.json({reminder_minutes:s?.reminder_minutes,mail_sender_email:s?.mail_sender_email??'',mail_sender_name:s?.mail_sender_name??'难聚三人',mail_subject:s?.mail_subject,mail_body:s?.mail_body,mail_approved_subject:s?.mail_approved_subject??approvedSubject,mail_approved_body:s?.mail_approved_body??approvedBody,mail_provider:'smtp',smtp_host:s?.smtp_host??'smtp.exmail.qq.com',smtp_port:s?.smtp_port??465,smtp_security:s?.smtp_security??'tls',smtp_user:s?.smtp_user??'',smtp_configured:smtpConfigured(c.env,s),smtp_password_source:s?.smtp_password_source??'none',mail_configured:mailConfigured(c.env,s),default_from:c.env.MAIL_FROM,mock:MOCK(c.env)})});
app.post('/api/admin/settings',async c=>{admin(c);const b=await body(c),m=integer(b.reminder_minutes,'提醒分钟',1,10080);await c.env.DB.batch([q(c.env,'UPDATE settings SET reminder_minutes=? WHERE id=1',m),audit(c.env,auth(c).id,'reminder_settings',null)]);return c.json({ok:true})});
app.post('/api/admin/mail',async c=>{
 admin(c);const b=await body(c),sender=b.sender_email?email(b.sender_email):null,name=str(b.sender_name,'发件名称',60),subject=str(b.subject,'邮件主题',200),template=str(b.template,'邮件模板',5000),approvedSub=str(b.approved_subject??approvedSubject,'通过邮件主题',200),approvedText=str(b.approved_template??approvedBody,'通过邮件模板',5000);
 if(/[\r\n<>]/.test(name)||/[\r\n]/.test(subject+approvedSub)||![template,approvedText].every(v=>v.includes('{{link}}')&&v.includes('{{event}}')))fail(400,'发件名称或模板不正确；正文须包含 {{link}} 和 {{event}}');
 const allowed=new Set(['recipient','title','name','number','version','creator','time','location','maps','progress','status','actor','reason','link','event']);
 for(const m of (subject+' '+template+' '+approvedSub+' '+approvedText).matchAll(/\{\{([^}]+)\}\}/g))if(!allowed.has(m[1]))fail(400,'模板含未知变量');
 const cfg=await q(c.env,'SELECT * FROM settings WHERE id=1').first<Settings>();if(!cfg)return fail(503,'设置暂不可用');
 const provider='smtp';if(b.mail_provider!==undefined&&b.mail_provider!=='smtp')return fail(400,'仅支持 SMTP 邮箱');
 let host=cfg.smtp_host,port=cfg.smtp_port,security=cfg.smtp_security,user=cfg.smtp_user,source=cfg.smtp_password_source,cipher=cfg.smtp_password_cipher;
 if(provider==='smtp'){
  try{host=smtpHost(str(b.smtp_host??host,'SMTP 服务器',253));const sec=b.smtp_security??security;if(sec!=='tls'&&sec!=='starttls')return fail(400,'SMTP 必须使用 TLS 或 STARTTLS');security=sec;port=smtpPort(integer(b.smtp_port??port,'SMTP 端口',1,65535),security);}catch{return fail(400,'请输入公网 SMTP 域名和加密端口（465、587、994 或 2525）')}
  user=email(b.smtp_user??user);if(sender&&sender!==user)return fail(400,'SMTP 发件邮箱应与登录邮箱一致；请同时修改这两项');
  const changed=host!==cfg.smtp_host||port!==cfg.smtp_port||security!==cfg.smtp_security||user!==cfg.smtp_user;
  if(b.smtp_password!==undefined&&b.smtp_password!==''){
   if(typeof b.smtp_password!=='string'||b.smtp_password.length>512||!b.smtp_password||/[\r\n\0]/.test(b.smtp_password))return fail(400,'SMTP 授权码格式不正确');
   cipher=await encrypt(b.smtp_password,c.env.ENCRYPTION_KEY);source='encrypted';
  }else if(changed||!smtpConfigured(c.env,cfg))return fail(400,'首次设置或更换 SMTP 连接参数时，请输入邮箱授权码');
 }
 await c.env.DB.batch([q(c.env,'UPDATE settings SET mail_sender_email=?,mail_sender_name=?,mail_subject=?,mail_body=?,mail_approved_subject=?,mail_approved_body=?,mail_provider=?,smtp_host=?,smtp_port=?,smtp_security=?,smtp_user=?,smtp_password_source=?,smtp_password_cipher=? WHERE id=1',sender,name,subject,template,approvedSub,approvedText,provider,host,port,security,user,source,cipher),audit(c.env,auth(c).id,'mail_settings',null)]);
 return c.json({ok:true});
});
app.post('/api/admin/mail-test',async c=>{
 admin(c);await limit(c,'mail-test:'+auth(c).id,5);
 const cfg=await q(c.env,'SELECT * FROM settings WHERE id=1').first<Settings>();
 if(!MOCK(c.env)&&!mailConfigured(c.env,cfg)){
  await audit(c.env,auth(c).id,'mail_test_failed',null,'email not configured').run();
  return fail(400,'邮件发送尚未配置，请先保存 SMTP 授权码');
 }
 try{await mailer(c.env).send({to:auth(c).email,subject:'【难聚三人】邮件发送测试',text:'邮件发送测试成功。'});}catch(e){
  const detail=safeMailError(e);await audit(c.env,auth(c).id,'mail_test_failed',null,detail).run();
  return fail(503,mailErrorMessage(detail));
 }
 await audit(c.env,auth(c).id,'mail_test',null,MOCK(c.env)?'本地模拟成功':'SMTP 已接受测试邮件').run();
 return c.json({message:MOCK(c.env)?'本地模拟邮件测试成功':'测试邮件已提交发送，请检查管理员邮箱'});
});
app.get('/api/admin/outbox',async c=>{admin(c);return c.json({jobs:(await q(c.env,'SELECT o.id,o.event_id,o.channel,o.recipient,o.state,o.attempts,o.next_at,o.last_error,e.kind FROM outbox o JOIN events e ON e.id=o.event_id ORDER BY o.id DESC LIMIT 150').all()).results,logs:(await q(c.env,'SELECT * FROM delivery_logs ORDER BY id DESC LIMIT 100').all()).results})});
app.get('/api/admin/audit',async c=>{admin(c);return c.json({logs:(await q(c.env,"SELECT a.id,a.action,a.target,a.created_at,CASE WHEN a.action IN('mail_test','mail_test_failed') THEN a.detail END AS detail,u.name AS actor FROM audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 200").all()).results})});
app.post('/api/admin/outbox/:id/retry',async c=>{admin(c);const id=Number(c.req.param('id'));if(!Number.isSafeInteger(id))fail(400,'任务编号无效');const r=await q(c.env,"UPDATE outbox SET state='pending',attempts=0,next_at=?,last_error=NULL WHERE id=? AND state='failed' AND channel='email'",now(),id).run();if(!r.meta.changes)fail(409,'仅可补发失败的邮件任务');await audit(c.env,auth(c).id,'retry',String(id)).run();return c.json({ok:true})});
app.post('/api/admin/mock-run',async c=>{admin(c);if(!MOCK(c.env))fail(404,'不存在');const b=await body(c);if(b.retryNow===true)await q(c.env,"UPDATE outbox SET next_at=? WHERE state='pending'",now()).run();await housekeeping(b.fail===true?{...c.env,MOCK_FAIL:'true'}:c.env);return c.json({ok:true})});
app.all('/api/*',c=>c.json({error:'接口不存在'},404));
app.get('*',c=>c.env.ASSETS.fetch(c.req.raw));
export default {fetch:app.fetch,scheduled:(_event:ScheduledController,env:Env,ctx:ExecutionContext)=>ctx.waitUntil(housekeeping(env))};
export {dispatch};
