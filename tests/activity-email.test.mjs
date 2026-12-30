import test from 'node:test';
import assert from 'node:assert/strict';
import {renderActivityEmail} from '../worker/activity-email.ts';
import {mapOptions} from '../shared/maps.ts';
import {mimeMessage} from '../worker/smtp.ts';
const location={location:'剑南五香牛肉店 & <测试>',location_address:'扬州瘦西湖路159号',location_lng:119.435081,location_lat:32.412819};
const detailLink='https://oa.itestv.com/activity/test?v=2';
const base={subjectTemplate:'【难聚三人】{{title}} · {{name}}',bodyTemplate:'{{recipient}}，你好！\n活动：{{name}}\n地图：{{maps}}\n查看详情：{{link}}\n事件编号：{{event}}',vars:{title:'活动变更，仅通知',name:'<script>alert(1)</script>',recipient:'成员甲',event:'6'},location,detailLink};
const visibleText=html=>html.replace(/<[^>]+>/g,'');
test('every activity mail uses named map and detail links without visible raw URLs or duplicate map block',()=>{
 const {subject,text,html}=renderActivityEmail(base);
 assert.match(subject,/活动变更，仅通知/);
 const visible=visibleText(html);
 assert.ok(!visible.includes('https://'));assert.ok(!visible.includes('%E5'));
 assert.match(visible,/高德地图 · 百度地图/);
 assert.match(visible,/查看活动详情/);
 assert.doesNotMatch(html,/腾讯地图|Apple 地图|Google Maps|google\.com\/maps|apis\.map\.qq\.com|maps\.apple\.com/);
 for(const m of mapOptions(location)){
  assert.ok(html.includes('href="'+m.url.replaceAll('&','&amp;')+'"'));
  assert.equal(visible.split(m.name).length-1,1);
 }
 assert.equal(text.split('https://').length-1,1);assert.ok(text.includes(detailLink));assert.ok(!text.includes('uri.amap.com'));assert.ok(!html.includes('<script>'));assert.match(html,/&lt;script&gt;/);
 assert.match(html,/<br>/);
 assert.doesNotMatch(visible,/添加到日历/);
});
import {calendarAttachmentForEvent} from '../worker/calendar.ts';
test('only approved current revisions deliver an importable calendar part',()=>{
 const current={...location,version:2,id:'test',number:'NJ-1',name:'三人同行',notes:'备注',start_at:1800000000000,end_at:null,creator_name:'甲',confirmed:3,status:'approved'};
 const get=(kind,version=2,edit_mode='notify',status='approved')=>calendarAttachmentForEvent(kind,version,{confirmed:3,edit_mode},{...current,status},1799999999000,'https://oa.itestv.com');
 assert.ok(get('approved'));assert.ok(!get('modified',1));assert.ok(!get('modified',2,'reapprove'));assert.ok(!get('confirmed'));assert.ok(!get('approved',2,'notify','cancelled'));
 const email=renderActivityEmail({...base,calendarAttachment:get('modified'),changeText:'地点：旧 → <新>'});
 assert.match(email.html,/&lt;新&gt;/);assert.match(email.text,/直接打开邮件附件/);assert.doesNotMatch(email.html,/calendar=1/);
 const mime=mimeMessage({sender:'sender@example.com',name:'难聚三人'},{...email,to:'member@example.com'});
 assert.match(mime,/multipart\/mixed/);assert.match(mime,/multipart\/alternative/);assert.match(mime,/text\/calendar/);
 const data=mime.split('filename="nanju-three.ics"')[1].split('--oa_')[0];
 const file=Buffer.from(data,'base64').toString();
 assert.equal(file,email.calendarAttachment.content);assert.match(file,/SEQUENCE:2/);assert.match(file,/SUMMARY:三人同行/);
});
test('SMTP transports both compact fallback and actual linked HTML as separate MIME parts',()=>{
 const email=renderActivityEmail(base);
 const mime=mimeMessage({host:'smtp.example.com',port:465,security:'tls',user:'sender@example.com',password:'local-mock',sender:'sender@example.com',name:'难聚三人'},{...email,to:'member@example.com'});
 const boundary=/boundary="([^"]+)"/.exec(mime)[1];
 const parts=mime.split('--'+boundary);
 const decodePart=type=>Buffer.from(parts.find(p=>p.includes('Content-Type: '+type)).split('\r\n\r\n')[1].replace(/\s/g,''),'base64').toString('utf8');
 assert.equal(decodePart('text/plain'),email.text);
 assert.equal(decodePart('text/html'),email.html);
 assert.equal(decodePart('text/plain').split('https://').length-1,1);
 assert.ok(!visibleText(decodePart('text/html')).includes('https://'));
});
