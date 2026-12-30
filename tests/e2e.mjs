import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import bundledChromium from '@sparticuz/chromium';
const origin='http://localhost:8787', base=origin+'/api';
const storage=await mkdtemp(join(tmpdir(),'oa-e2e-'));
const wrangler=join(process.cwd(),'node_modules/.bin/wrangler');
const envFile=join(storage,'test.env');await writeFile(envFile,'APP_ORIGIN='+origin+'\nMOCK_NOTIFICATIONS=true\nSETUP_CODE=local-setup-change-me\nPASSWORD_PEPPER=local-test-pepper\nENCRYPTION_KEY=local-test-encryption-key-32-char-min\n');
const wait=n=>new Promise(r=>setTimeout(r,n));
const testEnv={...process.env,WRANGLER_SEND_METRICS:'false'};
let worker,browser;
class Client{
 cookie='';csrf='';
 async req(path,data,expect=200,extra={}){
 const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{'X-OA-Request':'1',Origin:origin,...(data===undefined?{}:{'Content-Type':'application/json','X-CSRF-Token':this.csrf}),...(this.cookie?{Cookie:this.cookie}:{}),...extra},...(data===undefined?{}:{body:JSON.stringify(data)})});
 const text=await r.text();let json;try{json=JSON.parse(text)}catch{throw Error(path+' non-JSON '+text.slice(0,300))}
 assert.equal(r.status,expect,path+' '+JSON.stringify(json));
 if(r.headers.get('set-cookie'))this.cookie=r.headers.get('set-cookie').split(';')[0];if(json.csrf)this.csrf=json.csrf;return json;
 }
}
const token=link=>new URLSearchParams(new URL(link).hash.slice(1)).get('token');
const a=new Client(),ordinaryAdmin=new Client(),b=new Client(),c=new Client(),publicClient=new Client();
const adminEmail='admin@example.invalid',memberB='b@example.invalid',memberC='c@example.invalid';
const password='Abcdef';
const accountA='tankey',accountB='memberB',accountC='memberC';
async function magic(client,email){const r=await publicClient.req('/login-link',{email});await client.req('/magic',{token:token(r.mockLink)});return r;}
function payload(name,opts={}){return {name,category:'吃饭',start_at:Date.now()+3600000,end_at:Date.now()+7200000,location:'本地测试地点',budget:100,budget_type:'person',notes:'模拟活动',...opts}}
const decide=(client,id,decision='confirm',version=1,expect=200)=>client.req('/activities/'+id+'/decision',{decision,version},expect);
const detail=(client,id)=>client.req('/activities/'+id);
async function newActivity(name,opts={}){return (await a.req('/activities',payload(name,opts),201)).id}
try{
 execFileSync(wrangler,['d1','migrations','apply','oa-db','--config','wrangler.local.toml','--local','--persist-to',storage],{stdio:'inherit',env:testEnv});
 worker=spawn(wrangler,['dev','--config','wrangler.local.toml','--local','--ip','127.0.0.1','--port','8787','--persist-to',storage,'--env-file',envFile],{env:testEnv,stdio:['ignore','pipe','pipe']});
 let logs='';worker.stdout.on('data',d=>logs+=d);worker.stderr.on('data',d=>logs+=d);
 let ready=false;for(let i=0;i<100;i++){try{const r=await fetch(base+'/setup');if(r.ok){ready=true;break}}catch{}await wait(200)}
 assert.ok(ready,logs);const setupStatus=await publicClient.req('/setup');assert.deepEqual(setupStatus,{initialized:false,mock:true},logs);
 for(const bad of ['Abcde','abcdef','ABCDEF']) await publicClient.req('/setup',{code:'local-setup-change-me',email:adminEmail,name:'管理员',password:bad,account:accountA},400);
 const setup=await publicClient.req('/setup',{code:'local-setup-change-me',email:adminEmail,name:'管理员',password,account:accountA});
 assert.ok(setup.message);
 const normal=await ordinaryAdmin.req('/login-account',{account:accountA});assert.equal(normal.user.role,'member');assert.equal(normal.user.slot,1);assert.match(ordinaryAdmin.cookie,/^oa_session=m[0-9a-f]{64}$/);
 assert.equal((await ordinaryAdmin.req('/me')).user.role,'member');await ordinaryAdmin.req('/admin/settings',undefined,403);await ordinaryAdmin.req('/admin/invite',{slot:2},403);
 await publicClient.req('/login-account',{account:accountA,adminMode:true},401);await publicClient.req('/login-account',{account:accountA,password:'WrongA'},401);
 assert.equal((await a.req('/login-account',{account:accountA,password,adminMode:true})).user.role,'admin');assert.equal((await a.req('/me')).user.role,'admin');
 assert.equal((await publicClient.req('/login-link',{email:adminEmail})).mockLink,undefined);
 await publicClient.req('/setup',{code:'local-setup-change-me',email:'other@example.invalid',name:'其他',password,account:accountA},409);
 const bound=await a.req('/admin/invite',{slot:2,email:memberB});
 await publicClient.req('/register',{token:token(bound.inviteLink),name:'错误邮箱',email:memberC,account:accountB},400);
 const inv=await a.req('/admin/invite',{slot:2});assert.ok(inv.inviteLink);
 await publicClient.req('/register',{token:token(bound.inviteLink),name:'作废链接',email:memberB,account:accountB},400);
 await publicClient.req('/register',{token:token(inv.inviteLink),name:'重复账号',email:memberB,account:accountA},409);
 // Complete the new invitation in a real mobile browser, then confirm automatic redirect and member-only login.
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||await bundledChromium.executablePath(),headless:true,args:[...bundledChromium.args.filter(x=>x!=='--disable-web-security'),'--no-sandbox']});
 const invited=await browser.newPage({viewport:{width:390,height:844},isMobile:true});
 await invited.goto(inv.inviteLink);await invited.getByText('账号即登录凭据',{exact:false}).waitFor();assert.equal(await invited.getByRole('button',{name:'生成私密账号'}).count(),0);await invited.getByLabel('登录账号',{exact:true}).fill(accountB);await invited.getByLabel('显示姓名').fill('成员乙');await invited.getByLabel('邮箱',{exact:true}).fill(memberB);
 await invited.getByRole('button',{name:'保存并登录'}).click();await invited.waitForURL('**/login?registered=1');
 await invited.getByText('注册成功，请输入账号登录。').waitFor();assert.equal(await invited.locator('input[type=password]').count(),0);
 await invited.evaluate(()=>sessionStorage.setItem('oa-return','/admin'));await invited.getByLabel('登录账号',{exact:true}).fill(accountB);await invited.getByRole('button',{name:'登录',exact:true}).click();
 await invited.getByRole('heading',{name:'你好，成员乙'}).waitFor();await invited.close();
 await publicClient.req('/register',{token:token(inv.inviteLink),name:'重复',email:memberB,account:accountB},400);
 await a.req('/admin/provision',{slot:3,email:memberC,name:'成员丙',account:accountC,attested:true});
 await b.req('/login-account',{account:accountB});await c.req('/login-account',{account:accountC});const m=await magic(c,memberC);
 await publicClient.req('/magic',{token:token(m.mockLink)},400);
 await a.req('/admin/provision',{slot:3,email:'fourth@example.invalid',name:'第四人',account:'FourthTestAccount-1234567890',attested:true},409);
 await a.req('/admin/invite',{slot:4,email:'fourth@example.invalid'},400);await a.req('/admin/invite',{slot:2},409);
 assert.equal((await a.req('/members')).members.length,3);
 assert.deepEqual((await a.req('/categories')).categories.map(x=>x.name),['吃饭','洗澡','喝酒']);await a.req('/admin/categories',{name:'唱歌',icon:'🎤'});await b.req('/admin/categories',{name:'旅行',icon:'🚗'},403);assert.equal((await a.req('/categories')).categories.length,4);
 await b.req('/admin/settings',undefined,403);await b.req('/admin/invite',{slot:2},403);await b.req('/admin/mail-test',{},403);await a.req('/admin/mail-test',{});await publicClient.req('/activities',undefined,401);
 await a.req('/activities',payload('跨站'),403,{Origin:'https://evil.test'});await a.req('/activities',payload('缺 CSRF'),403,{'X-CSRF-Token':'invalid'});
 console.log('PASS 初始化、邀请邮箱绑定及一次性、账号免密登录、直接创建、第四账号、自定义事项、越权及 CSRF');
 await b.req('/members',undefined,403);
 const third=(await a.req('/members')).members.find(u=>u.slot===3),update={name:'成员三',email:'new-c@example.invalid',account:'changedC',attested:true};
 await b.req('/admin/members/'+third.id,update,403);
 await a.req('/admin/members/'+third.id,update);
 await c.req('/me',undefined,401);await c.req('/login-account',{account:accountC},401);
 assert.equal((await c.req('/login-account',{account:'changedC'})).user.name,'成员三');
 assert.equal((await c.req('/me')).user.email,update.email);
 await publicClient.req('/rankings',undefined,401);
 const pref=await a.req('/preferences');await b.req('/admin/preferences',pref,403);
 await a.req('/admin/preferences',{...pref,default_duration_minutes:-1},400);
 await a.req('/admin/preferences',{...pref,default_city:'仪征'});assert.equal((await b.req('/preferences')).default_city,'仪征');await a.req('/admin/preferences',pref);
 await a.req('/admin/categories/4',{name:'看电影',icon:''});await b.req('/admin/categories/1',{name:'散步',icon:''},403);
 const free=await newActivity('非预设',{category:'散步',category_icon:''});assert.equal((await detail(b,free)).activity.category_icon,'');
 const first=await newActivity('三人通过');await a.req('/activities/'+first+'/calendar?v=1',undefined,409);await publicClient.req('/activities/'+first+'/calendar?v=1',undefined,401);assert.equal((await detail(a,first)).activity.confirmed,0);
 await b.req('/activities/'+first+'/edit',{...payload('越权编辑'),version:1},403);
 const results=await Promise.all([decide(ordinaryAdmin,first),decide(b,first),decide(c,first)]);
 assert.equal(results.length,3);const approved=await detail(a,first);assert.equal(approved.activity.status,'approved');assert.equal(approved.activity.confirmed,3);
 assert.equal(approved.events.filter(e=>e.kind==='approved').length,1);
 const download=await fetch(base+'/activities/'+first+'/calendar?v=1',{headers:{Cookie:a.cookie}});assert.equal(download.status,200);assert.match(download.headers.get('content-type'),/text\/calendar/);assert.match(await download.text(),/SUMMARY:三人通过/);await a.req('/activities/'+first+'/calendar?v=2',undefined,409);await decide(a,first,'confirm',1,409);
 const revised=await newActivity('修改已通过');await a.req('/activities/'+revised+'/edit',{...payload('未通过不能仅通知'),version:1,edit_mode:'notify'},409);
 await Promise.all([decide(a,revised),decide(b,revised),decide(c,revised)]);
 const initial=await detail(a,revised),newFields=payload('变更后',{location:'变更地点',notes:'新备注',start_at:Date.now()+24*3600000,end_at:Date.now()+25*3600000});
 await b.req('/activities/'+revised+'/edit',{...newFields,version:1,edit_mode:'notify'},403);
 await a.req('/activities/'+revised+'/edit',{...newFields,version:1,edit_mode:'invalid'},400);
 const edits=await Promise.allSettled([a.req('/activities/'+revised+'/edit',{...newFields,version:1,edit_mode:'notify',change_reason:'改地点'}),a.req('/activities/'+revised+'/edit',{...newFields,version:1,edit_mode:'notify',change_reason:'改地点'})]);
 assert.equal(edits.filter(x=>x.status==='fulfilled').length,1);
 let updated=await detail(a,revised);assert.equal(updated.activity.version,2);assert.equal(updated.activity.status,'approved');assert.equal(updated.activity.confirmed,3);assert.equal(updated.activity.approval_version,1);assert.deepEqual(updated.participants,initial.participants);
 assert.equal(updated.events.filter(e=>e.kind==='approved').length,1);const mod=updated.events.find(e=>e.kind==='modified');assert.equal(JSON.parse(mod.snapshot).edit_mode,'notify');assert.equal(JSON.parse(mod.snapshot).change_reason,'改地点');assert.equal((await a.req('/admin/outbox')).jobs.filter(j=>j.event_id===mod.id).length,3);
 assert.equal((await b.req('/activities')).activities.find(x=>x.id===revised).my_decision,'confirm');
 await decide(b,revised,'confirm',1,409);await decide(b,revised,'confirm',2,409);await a.req('/activities/'+revised+'/calendar?v=1',undefined,409);
 const newIcs=await fetch(base+'/activities/'+revised+'/calendar?v=2',{headers:{Cookie:a.cookie}});assert.equal(newIcs.status,200);const ics=await newIcs.text();assert.match(ics,/SEQUENCE:2/);assert.match(ics,/SUMMARY:变更后/);assert.ok(ics.includes('UID:'+revised+'@oa.itestv.com'));
 await a.req('/activities/'+revised+'/edit',{...newFields,name:'再次通知',version:2,edit_mode:'notify'});updated=await detail(a,revised);assert.equal(updated.activity.approval_version,1);assert.equal(updated.activity.confirmed,3);assert.deepEqual(updated.participants,initial.participants);
 await a.req('/activities/'+revised+'/edit',{...newFields,name:'重新审批',version:3,edit_mode:'reapprove'});updated=await detail(a,revised);assert.equal(updated.activity.approval_version,4);assert.equal(updated.activity.confirmed,0);assert.equal(updated.activity.status,'pending');assert.ok(updated.participants.every(p=>p.decision===null));
 await decide(c,revised,'confirm',3,409);await Promise.all([decide(a,revised,'confirm',4),decide(b,revised,'confirm',4),decide(c,revised,'confirm',4)]);assert.equal((await detail(a,revised)).activity.status,'approved');
 console.log('PASS 已通过两种修改模式、保留真实审批、并发版本冲突、连续通知、重新审批、旧链接和日历版本');
 assert.deepEqual((await b.req('/rankings?period=all')).members.map(x=>x.confirmed),[3,3,3]);
 const reject=await newActivity('拒绝');await decide(b,reject,'reject');assert.equal((await detail(a,reject)).activity.status,'rejected');await decide(c,reject,'confirm',1,409);
 await a.req('/activities/'+reject+'/edit',{...payload('不能修改'),version:1},409);
 assert.deepEqual((await a.req('/rankings?period=all')).members.map(x=>x.rejected),[0,1,0]);
 const edit=await newActivity('改期');await decide(a,edit);await a.req('/activities/'+edit+'/edit',{...payload('新版本'),version:1});
 await decide(b,edit,'confirm',1,409);assert.equal((await detail(a,edit)).activity.confirmed,0);await decide(b,edit,'confirm',2);
 const duplicate=await newActivity('重复并发');const duo=await Promise.allSettled([decide(a,duplicate),decide(a,duplicate)]);assert.equal(duo.filter(x=>x.status==='fulfilled').length,1);assert.equal((await detail(a,duplicate)).activity.confirmed,1);
 const cancel=await newActivity('取消');await a.req('/activities/'+cancel+'/cancel',{version:1,reason:'测试原因'});assert.equal((await detail(a,cancel)).activity.status,'cancelled');
 const expire=await newActivity('过期',{deadline:Date.now()+1800});await wait(2100);assert.equal((await detail(a,expire)).activity.status,'expired');await decide(a,expire,'confirm',1,409);
 let jobs=(await a.req('/admin/outbox')).jobs;assert.equal(jobs.filter(j=>j.channel==='wechat').length,0);
 console.log('PASS 全员通过、并发、重复、拒绝、改期版本、取消、过期、仅邮件通知');
 await a.req('/admin/webhook',{action:'save',webhook:'https://example.invalid'},404);
 assert.ok(!Object.keys(await a.req('/admin/settings')).some(k=>k.startsWith('webhook')));
 const wx=await newActivity('邮件通知');await decide(a,wx);await decide(b,wx);await decide(c,wx);
 const ev=(await detail(a,wx)).events;assert.equal(ev.filter(e=>e.kind==='confirmed').length,3);assert.equal(ev.filter(e=>e.kind==='approved').length,1);
 jobs=(await a.req('/admin/outbox')).jobs;assert.ok(jobs.every(j=>j.channel==='email'));assert.equal(jobs.filter(j=>ev.some(e=>e.id===j.event_id)).length,15);
 await publicClient.req('/locations/search?q=火锅',undefined,401);
 await a.req('/locations/search?q=x',undefined,400);
 const ps=(await a.req('/locations/search?q=火锅&city=扬州')).places;assert.equal(ps.length,2);assert.match(ps[0].address,/扬州/);
 assert.equal((await a.req('/locations/search?q=无结果测试')).places.length,0);
 const place=ps[0],pdata={location:place.name,location_address:place.address,location_lng:place.lng,location_lat:place.lat,location_poi_id:place.id};
 const located=await newActivity('地图地点',pdata);let ld=await detail(a,located);assert.equal(ld.activity.location_address,place.address);assert.equal(ld.activity.location_lng,place.lng);assert.equal(JSON.parse(ld.events[0].snapshot).location_poi_id,place.id);
 await a.req('/activities/'+located+'/edit',{...payload('手动改地点'),version:1});ld=await detail(a,located);assert.equal(ld.activity.location_lng,null);assert.equal(ld.versions[1].location_lng,place.lng);
 await a.req('/activities',payload('非法坐标',{...pdata,location_lat:999}),400);
 console.log('PASS 地点检索鉴权、模拟结果、地点坐标保存、历史版本、非法坐标拒绝、移除群通知');
 await a.req('/admin/mock-run',{fail:true});jobs=(await a.req('/admin/outbox')).jobs;
 assert.ok(jobs.some(j=>j.attempts===1&&j.state==='pending'&&j.last_error==='mock failure'&&j.next_at>Date.now()));
 assert.equal((await detail(a,wx)).activity.status,'approved');
 for(let i=0;i<4;i++)await a.req('/admin/mock-run',{fail:true,retryNow:true});
 jobs=(await a.req('/admin/outbox')).jobs;const failed=jobs.find(j=>j.state==='failed');assert.ok(failed);
 await a.req('/admin/outbox/'+failed.id+'/retry',{});await a.req('/admin/mock-run',{retryNow:true});
 assert.ok((await a.req('/admin/outbox')).logs.some(j=>j.result==='sent'));
 const smtp={sender_email:'sender@example.com',sender_name:'难聚三人',subject:'{{title}} · {{name}}',template:'{{link}} {{event}}',mail_provider:'smtp',smtp_host:'smtp.exmail.qq.com',smtp_port:465,smtp_security:'tls',smtp_user:'sender@example.com',smtp_password:'local-mock-auth-code'};
 await ordinaryAdmin.req('/admin/mail',smtp,403);await a.req('/admin/mail',{...smtp,smtp_host:'127.0.0.1'},400);await a.req('/admin/mail',{...smtp,smtp_security:'off'},400);await a.req('/admin/mail',{...smtp,smtp_port:25},400);
 await a.req('/admin/mail',smtp);const mailSettings=await a.req('/admin/settings');assert.equal(mailSettings.mail_provider,'smtp');assert.equal(mailSettings.smtp_configured,true);assert.equal(mailSettings.smtp_password_source,'encrypted');assert.ok(!JSON.stringify(mailSettings).includes(smtp.smtp_password));assert.ok(!('smtp_password_cipher' in mailSettings));
 await a.req('/admin/mail',{...smtp,smtp_password:''});await a.req('/admin/mail',{...smtp,smtp_host:'smtp.example.com',smtp_password:''},400);await a.req('/admin/mail-test',{});
 console.log('PASS SMTP 配置、密钥脱敏、禁止不安全主机和端口、换服务器重新授权、模拟发信');
 console.log('PASS 三次确认及独立终态、失败退避重试补发、邮件模板');
 assert.ok((await a.req('/activities/conflicts',payload('冲突核查'))).conflicts.length>0);
 const reminder=(await detail(a,first)).events;assert.ok(reminder.some(e=>e.kind==='reminder'));
 const forgot=await publicClient.req('/forgot',{email:memberB});await publicClient.req('/reset',{token:token(forgot.mockLink),password:'NewLocalPassword'});await publicClient.req('/reset',{token:token(forgot.mockLink),password:'NewLocalPassword'},400);await b.req('/activities',undefined,401);
 // Real Chromium UI: login link, dashboard, mobile overflow, create form, detail and admin.
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1});
 page.on('pageerror',e=>console.error('Browser page error:',e.message));page.on('response',async r=>{if(r.url().includes('/api/login-account'))console.log('Browser login status',r.status(),r.status()===200?'':await r.text())});
 await page.goto(origin+'/login');await page.getByRole('heading',{name:'登录',exact:true}).waitFor();await page.getByLabel('登录账号',{exact:true}).fill(accountA);assert.equal(await page.locator('input[type=password]').count(),0);await page.getByRole('button',{name:'登录',exact:true}).click();await page.getByRole('heading',{name:'你好，管理员'}).waitFor();assert.equal(await page.getByRole('link',{name:'管理员设置'}).count(),0);await page.reload();await page.getByRole('heading',{name:'你好，管理员'}).waitFor();assert.equal(await page.getByRole('link',{name:'管理员设置'}).count(),0);await page.goto(origin+'/profile');await page.getByRole('button',{name:'退出登录'}).click();await page.waitForURL(origin+'/');await page.getByLabel('登录账号',{exact:true}).fill(accountA);await page.getByRole('button',{name:'切换管理员登录'}).click();await page.getByLabel('管理员密码',{exact:true}).fill(password);
 await page.getByRole('button',{name:'管理员登录',exact:true}).click();
 try{await page.getByRole('heading',{name:'你好，管理员'}).waitFor({timeout:10000})}catch(e){console.error('Browser login page:',await page.locator('body').innerText());await page.screenshot({path:'/tmp/oa-login-error.png'});throw e}
 for(const path of ['/','/rankings','/new','/activity/'+first,'/calendar','/history','/profile','/admin']){
  console.log('Checking layout',path.split('/')[1]||'home');await page.goto(origin+path);await page.locator('.main h1').waitFor({timeout:12000}).catch(async err=>{console.error('Visible error',await page.locator('[role=alert]').allTextContents());throw err});await page.waitForTimeout(150);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  assert.equal(overflow,false,'mobile overflow '+path);
 }
 await page.goto(origin+'/rankings');await page.getByRole('button',{name:'累计'}).click();await page.locator('.rank-bar i').first().waitFor();
 await page.setViewportSize({width:320,height:800});await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.rank-bar i').first().evaluate(x=>getComputedStyle(x).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});assert.equal(await page.locator('.rank-bar i').first().evaluate(x=>getComputedStyle(x).animationName),'grow');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 await page.goto(origin+'/new');await page.getByLabel('选择 Emoji（选填）').click();await page.getByRole('button',{name:'选择 🎣'}).click();await page.getByLabel('事项（可手填）').fill('钓鱼');await page.getByLabel('选择 Emoji（选填）').click();await page.getByRole('button',{name:'不使用'}).click();
 await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/activity/'+revised+'/edit');await page.getByRole('heading',{name:'修改申请'}).waitFor();
 assert.ok(await page.getByRole('radio',{name:/重新审批/}).isChecked());await page.getByRole('radio',{name:/仅通知/}).check();await page.getByRole('button',{name:'保存并通知全员'}).waitFor();await page.getByLabel('活动名称').fill('移动端仅通知');await page.getByLabel('修改原因（选填）').fill('界面测试');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);
 await page.getByRole('button',{name:'保存并通知全员'}).click();await page.getByRole('heading',{name:'审批详情'}).waitFor();await page.getByText('本版本仅通知，沿用 V4 的原审批记录。').waitFor();assert.equal((await detail(a,revised)).activity.status,'approved');
 await page.setViewportSize({width:320,height:700});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/activity/'+first+'?v=1&calendar=1');await page.getByRole('link',{name:'添加到日历'}).waitFor();const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:'添加到日历'}).click();assert.match((await downloadPromise).suggestedFilename(),/\.ics$/);
 await page.goto(origin+'/admin');await page.getByRole('heading',{name:'管理员设置'}).waitFor();assert.equal(await page.getByText('企业微信通知',{exact:true}).count(),0);await page.goto(origin+'/new');await page.getByLabel('活动名称').fill('浏览器端到端');await page.getByLabel('开始时间（北京时间）').fill(new Date(Date.now()+48*3600000).toISOString().slice(0,16));await page.getByLabel('地点',{exact:true}).fill('浏览器测试地点');await page.getByRole('button',{name:/浏览器测试地点（模拟地点）/}).waitFor();
 // Measure the actual input and results, not just document overflow: a zero-width
 // field can fit inside the viewport and still be unusable.
 for(const width of [320,360,390,402,768,1280]){
  await page.setViewportSize({width,height:844});
  const layout=await page.evaluate(()=>{
   const row=document.querySelector('.place-search-row'),input=row.querySelector('input'),button=row.querySelector('button'),city=document.querySelector('.place-picker label input'),results=[...document.querySelectorAll('.place-results button')],r=row.getBoundingClientRect(),i=input.getBoundingClientRect(),b=button.getBoundingClientRect(),c=city.getBoundingClientRect();
   return {rowWidth:r.width,inputWidth:i.width,buttonWidth:b.width,gap:b.left-i.right,inputStart:i.left-row.getBoundingClientRect().left,buttonEnd:r.right-b.right,heightDiff:Math.abs(i.height-b.height),cityDiff:Math.abs(c.width-r.width),fontDiff:getComputedStyle(input).fontSize!==getComputedStyle(city).fontSize,textOffsets:results.map(x=>x.querySelector('strong').getBoundingClientRect().left-x.getBoundingClientRect().left),alignments:results.map(x=>getComputedStyle(x.querySelector('strong')).textAlign),overflow:document.documentElement.scrollWidth>window.innerWidth+1};
  });
  assert.ok(layout.inputWidth>=Math.min(140,layout.rowWidth*.55),'usable input '+width+' '+JSON.stringify(layout));
  assert.ok(Math.abs(layout.rowWidth-layout.inputWidth-layout.buttonWidth-layout.gap)<=1,'input fills remaining width '+width);
  assert.ok(Math.abs(layout.inputStart)<=1&&Math.abs(layout.buttonEnd)<=1&&layout.heightDiff<=1&&layout.cityDiff<=1&&!layout.fontDiff,'aligned fields '+width+' '+JSON.stringify(layout));
  assert.ok(layout.textOffsets.length>=2&&layout.textOffsets.every(x=>Math.abs(x-layout.textOffsets[0])<=1)&&layout.alignments.every(x=>x==='left'),'left-aligned search results '+width);
  assert.equal(layout.overflow,false,'search layout overflow '+width);
 }
 await page.setViewportSize({width:390,height:844});await page.locator('.place-picker').screenshot({path:'/tmp/oa-place-picker-mobile.png'});
 console.log('PASS 地点输入框实际宽度、搜索按钮等高、城市输入框及结果左对齐（320/360/390/402/768/1280px）');
 await page.getByRole('button',{name:/浏览器测试地点（模拟地点）/}).click();await page.getByText('✓ 已选择地点',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1),false);await page.getByRole('button',{name:'提交申请'}).click();
 await page.getByRole('heading',{name:'审批详情'}).waitFor();await page.getByText('扬州市测试路 1 号',{exact:true}).waitFor();assert.match(await page.getByRole('link',{name:'高德地图',exact:true}).getAttribute('href'),/marker\?position=/);assert.deepEqual(await page.locator('.map-links a').allTextContents(),['高德地图','百度地图']);await page.getByRole('button',{name:'确认参加'}).click();await page.getByText('已确认',{exact:true}).waitFor();
 await page.screenshot({path:'/tmp/oa-mobile-detail.png',fullPage:true});
 await page.setViewportSize({width:1280,height:900});await page.goto(origin+'/');await page.getByRole('heading',{name:'你好，管理员'}).waitFor();await page.screenshot({path:'/tmp/oa-desktop.png',fullPage:true});
 await page.goto(origin+'/profile');await page.getByRole('button',{name:'退出登录'}).click();await page.waitForURL(origin+'/');await page.getByRole('heading',{name:'登录',exact:true}).waitFor();assert.equal(await page.locator('input[type=password]').count(),0);
 console.log('PASS 邀请注册自设账号、自动跳转、管理员普通身份与权限隔离、管理员切换、日历下载、退出首页；密码重置一次性、会话撤销、真实 Chromium 移动端八页无横向溢出、创建及确认');
}catch(e){console.error(e);process.exitCode=1}
finally{await browser?.close();worker?.kill('SIGTERM');await wait(500);await rm(storage,{recursive:true,force:true});}
