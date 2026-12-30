import {connect} from 'cloudflare:sockets';
import {sendSmtp} from './smtp';
import {resendFailure,safeMailError} from './mail-errors';
import {approvedSubject,approvedBody} from './calendar';
import {renderActivityEmail} from './activity-email';
import {decrypt,random} from './security';
import {locationText,type LocationData} from '../shared/maps';
import {changes,editModeLabel,type Revision} from '../shared/activity-changes';
import {type Env,type Settings,MOCK,q,now,MIN,fmt,statusText} from './types';
type Mail={to:string;subject:string;text:string;html?:string;idempotency?:string};
export interface Mailer { send(m:Mail):Promise<void> }
export function smtpConfigured(env:Env,cfg:Settings|null){return !!cfg?.smtp_user&&(cfg.smtp_password_source==='worker'?!!env.SMTP_PASSWORD:cfg.smtp_password_source==='encrypted'&&!!cfg.smtp_password_cipher)}
export function mailConfigured(env:Env,cfg:Settings|null){return cfg?.mail_provider==='smtp'?smtpConfigured(env,cfg):!!env.RESEND_API_KEY}
export function mailer(env:Env):Mailer { return {async send(m) {
  if(MOCK(env)){if(env.MOCK_FAIL==='true')throw new Error('mock failure');return;}
  const cfg=await q(env,'SELECT * FROM settings WHERE id=1').first<Settings>();
  if(cfg?.mail_provider==='smtp'){
   if(!smtpConfigured(env,cfg)||!cfg.smtp_user)throw new Error('smtp not configured');
   const password=cfg.smtp_password_source==='worker'?env.SMTP_PASSWORD!:await decrypt(cfg.smtp_password_cipher!,env.ENCRYPTION_KEY);
   await sendSmtp({host:cfg.smtp_host,port:cfg.smtp_port,security:cfg.smtp_security,user:cfg.smtp_user,password,sender:cfg.mail_sender_email??cfg.smtp_user,name:cfg.mail_sender_name},m,(address,options)=>connect(address,{...options,allowHalfOpen:false}));return;
  }
  if(!env.RESEND_API_KEY)throw new Error('email not configured');
  const from=cfg?.mail_sender_email?cfg.mail_sender_name+' <'+cfg.mail_sender_email+'>':env.MAIL_FROM;
  let res:Response;
  try{res=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json',...(m.idempotency?{'Idempotency-Key':m.idempotency}:{})},body:JSON.stringify({from,to:[m.to],subject:m.subject,text:m.text,...(m.html?{html:m.html}:{})}),signal:AbortSignal.timeout(10000)});}catch(e){console.warn('Resend request failed',e instanceof TypeError?'TypeError':e instanceof Error&&(e.name==='TimeoutError'||e.name==='AbortError')?'Timeout':'NetworkError');throw new Error('resend connection failed')}
  if(res.status>=300&&res.status<400){console.warn('Resend redirect rejected',res.status);throw new Error('resend unexpected redirect')}
  if(!res.ok)throw new Error(resendFailure(res.status,await res.json().catch(()=>null)));
}}}
type Outbox={id:number;event_id:number;channel:string;recipient:string;attempts:number;kind:string;actor:string;activity_id:string;version:number;snapshot:string;actor_name:string|null;creator_email:string;recipient_name:string|null};
type Snapshot=LocationData&{name:string;number:string;creator:string;start_at:number;end_at:number|null;confirmed:number;status:string;cancel_reason?:string;edit_mode?:string;change_reason?:string;approval_version?:number};
const titles:Record<string,string>={submitted:'新申请',confirmed:'确认进度',approved:'全员通过，成局！',rejected:'未通过',modified:'申请修改，重新确认',cancelled:'活动取消',expired:'确认截止，已过期',reminder:'活动即将开始'};
export async function dispatch(env:Env,limit=20) {
  // Recover crashed deliveries. A provider can accept then time out, so delivery is at-least-once.
  await q(env,"UPDATE outbox SET state=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END,lease=NULL,lease_until=NULL,last_error='delivery lease expired',next_at=? WHERE state='sending' AND lease_until<=?",now(),now()).run();
  for(let i=0;i<limit;i++){
    const t=now(),lease=random();
    // Preserve per-recipient/channel ordering; unrelated recipients can progress independently.
    const task=await q(env,`UPDATE outbox SET state='sending',attempts=attempts+1,lease=?,lease_until=? WHERE id=(
      SELECT o.id FROM outbox o WHERE o.channel='email' AND o.state='pending' AND o.next_at<=? AND NOT EXISTS(
      SELECT 1 FROM outbox earlier WHERE earlier.channel=o.channel AND earlier.recipient=o.recipient AND earlier.id<o.id AND earlier.state IN('pending','sending')) ORDER BY o.id LIMIT 1) RETURNING id`,lease,t+2*MIN,t).first<{id:number}>();
    if(!task)break;
    const row=await q(env,`SELECT o.*,e.kind,e.actor,e.activity_id,e.version,e.snapshot,u.name AS actor_name,c.email AS creator_email,r.name AS recipient_name FROM outbox o JOIN events e ON e.id=o.event_id JOIN activities a ON a.id=e.activity_id JOIN users c ON c.id=a.creator_id LEFT JOIN users u ON u.id=e.actor LEFT JOIN users r ON r.email=o.recipient WHERE o.id=?`,task.id).first<Outbox>();
    if(!row)continue;
    let result='sent',detail:string|null=null;
    try{
      const s=JSON.parse(row.snapshot) as Snapshot;
      const current=await q(env,'SELECT status,version,start_at FROM activity_current WHERE id=?',row.activity_id).first<{status:string;version:number;start_at:number}>();
      if(row.kind==='reminder'&&(!current||current.version!==row.version||current.status!=='approved'||current.start_at<=now()))result='skipped';
      else {
        const notify=row.kind==='modified'&&s.edit_mode==='notify',calendarReady=row.kind==='approved'||notify;
        const title=notify?'活动变更，仅通知（无需重新审批）':row.kind==='submitted'&&row.channel==='email'?(row.recipient===row.creator_email?'申请提交回执':'待审批通知'):titles[row.kind];
        let changeText='';
        if(row.kind==='modified'){
          const revisions=(await q(env,'SELECT * FROM versions WHERE activity_id=? AND version IN (?,?) ORDER BY version',row.activity_id,row.version-1,row.version).all<Revision>()).results;
          const diff=revisions.length===2?changes(revisions[0],revisions[1]):[];
          changeText=['变更方式：'+editModeLabel(s.edit_mode),notify?'原 V'+(s.approval_version??row.version-1)+' 的三人确认有效，无需重新审批。':'旧确认已失效，请三人重新确认。',s.change_reason?'修改原因：'+s.change_reason:'',...diff.map(d=>d.label+'：'+d.before+' → '+d.after)].filter(Boolean).join('\n');
        }
        const detailLink=env.APP_ORIGIN+'/activity/'+row.activity_id+'?v='+row.version;
        if(row.channel==='email'){
          const cfg=await q(env,'SELECT mail_subject,mail_body,mail_approved_subject,mail_approved_body FROM settings WHERE id=1').first<Settings>();
          const vars:Record<string,string>={recipient:row.recipient_name??"成员",title,name:s.name,number:s.number,version:String(row.version),creator:s.creator,time:fmt(s.start_at)+(s.end_at?' 至 '+fmt(s.end_at):''),location:locationText(s),progress:s.confirmed+'/3',status:statusText[s.status]??s.status,actor:row.actor_name?'操作人：'+row.actor_name:'',reason:s.cancel_reason?'取消原因：'+s.cancel_reason:'',event:String(row.event_id)};
          const approved=row.kind==='approved';
          const defaultBody='{{recipient}}，你好！\n\n{{title}}\n活动：{{name}}\n编号：{{number}} · V{{version}}\n发起人：{{creator}}\n时间：{{time}}\n地点：{{location}}\n确认：{{progress}}\n状态：{{status}}\n{{actor}}\n{{reason}}\n详情：{{link}}\n事件编号：{{event}}';
          const mail=renderActivityEmail({subjectTemplate:approved?(cfg?.mail_approved_subject??approvedSubject):(cfg?.mail_subject??'【难聚三人】{{title}} · {{name}}'),bodyTemplate:approved?(cfg?.mail_approved_body??approvedBody):(cfg?.mail_body??defaultBody),vars,location:s,detailLink,calendarLink:calendarReady?detailLink+'&calendar=1':undefined,changeText});
          await mailer(env).send({to:row.recipient,...mail,idempotency:'oa-event-'+row.id});
        }

      }
    }catch(err){result=row.attempts>=5?'failed':'pending';detail=safeMailError(err);}
    await env.DB.batch([
      q(env,'INSERT INTO delivery_logs(outbox_id,attempt,result,detail,created_at) SELECT id,attempts,?,?,? FROM outbox WHERE id=? AND lease=?',result,detail,now(),row.id,lease),
      q(env,'UPDATE outbox SET state=?,last_error=?,next_at=?,lease=NULL,lease_until=NULL WHERE id=? AND lease=?',result,detail,now()+Math.min(60,2**row.attempts)*MIN,row.id,lease)
    ]);
  }
}
export async function housekeeping(env:Env) {
 const t=now();
 await env.DB.batch([
  q(env,`UPDATE activities SET status='expired',updated_at=? WHERE status IN('pending','reviewing') AND id IN(SELECT id FROM activity_current WHERE deadline<=?)`,t,t),
  q(env,`UPDATE activities SET status='completed',updated_at=? WHERE status='approved' AND id IN(SELECT id FROM activity_current WHERE coalesce(end_at,start_at)<=?)`,t,t),
  q(env,`INSERT OR IGNORE INTO events(activity_id,version,kind,actor,created_at,snapshot) SELECT a.id,a.version,'reminder','',?,s.snapshot FROM activity_current a JOIN activity_snapshot s ON a.id=s.id JOIN settings cfg ON cfg.id=1 WHERE a.status='approved' AND a.start_at>? AND a.start_at<=?+cfg.reminder_minutes*60000`,t,t,t),
  q(env,'DELETE FROM sessions WHERE expires_at<=?',t),
  q(env,'DELETE FROM tokens WHERE expires_at<?',t-7*86400000),
  q(env,'DELETE FROM login_links WHERE expires_at<?',t-86400000),
  q(env,'DELETE FROM rate_limits WHERE window_start<? AND locked_until<?',t-86400000,t)
 ]);
 await dispatch(env);
}
