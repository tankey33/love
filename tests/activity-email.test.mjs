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
test('approved and notify-only templates show one calendar link, escaped change text and compact plaintext fallback',()=>{
 const after=renderActivityEmail({...base,bodyTemplate:'{{recipient}}\n查看详情：{{link}}\n事件编号：{{event}}',calendarLink:detailLink+'&calendar=1',changeText:'地点：旧 → <新>\n修改原因：&'});
 const visible=visibleText(after.html);
 assert.equal(visible.split('高德地图').length-1,1);
 assert.equal(visible.split('添加到日历').length-1,1);
 assert.ok(!visible.includes('https://'));
 assert.match(after.html,/href="https:\/\/oa\.itestv\.com\/activity\/test\?v=2&amp;calendar=1"[^>]*>添加到日历<\/a>/);
 assert.match(after.html,/地点：旧 → &lt;新&gt;<br>修改原因：&amp;/);
 assert.equal(after.text.split('https://').length-1,1);
 assert.match(after.text,/打开上述活动详情后选择添加到日历/);
});

test('SMTP transports both compact fallback and actual linked HTML as separate MIME parts',()=>{
 const email=renderActivityEmail({...base,calendarLink:detailLink+'&calendar=1'});
 const mime=mimeMessage({host:'smtp.example.com',port:465,security:'tls',user:'sender@example.com',password:'local-mock',sender:'sender@example.com',name:'难聚三人'},{...email,to:'member@example.com'});
 const boundary=/boundary="([^"]+)"/.exec(mime)[1];
 const parts=mime.split('--'+boundary);
 const decodePart=type=>Buffer.from(parts.find(p=>p.includes('Content-Type: '+type)).split('\r\n\r\n')[1].replace(/\s/g,''),'base64').toString('utf8');
 assert.equal(decodePart('text/plain'),email.text);
 assert.equal(decodePart('text/html'),email.html);
 assert.equal(decodePart('text/plain').split('https://').length-1,1);
 assert.ok(!visibleText(decodePart('text/html')).includes('https://'));
});
