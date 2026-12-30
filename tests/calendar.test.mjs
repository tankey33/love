import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarFile,approvedEmailHtml} from '../worker/calendar.ts';
test('calendar exports UTC, escapes text and folds UTF-8 lines',()=>{
 const a={id:'test-id',number:'OA-1',version:2,name:'三人聚会,确认;开始\nBEGIN:FAKE',location:'测试地点'.repeat(30),notes:'备注\\路径',start_at:Date.parse('2027-01-02T12:00:00+08:00'),end_at:null,updated_at:Date.parse('2027-01-01T12:00:00+08:00'),creator_name:'成员'};
 const ics=calendarFile(a,'https://oa.itestv.com');
 assert.match(ics,/DTSTART:20270102T040000Z\r\nDTEND:20270102T050000Z/);
 assert.match(ics,/UID:test-id@oa.itestv.com\r\nSEQUENCE:2/);
 assert.match(ics,/SUMMARY:三人聚会\\,确认\\;开始\\nBEGIN:FAKE/);
 assert.ok(ics.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
 assert.match(ics.replace(/\r\n /g,''),new RegExp('LOCATION:'+a.location));
});
test('approved email includes safe HTML calendar button and escaped content',()=>{
 const html=approvedEmailHtml('<script>alert(1)</script>','https://oa.itestv.com/activity/id?v=1&calendar=1');
 assert.ok(!html.includes('<script>'));assert.match(html,/&lt;script&gt;/);
 assert.match(html,/href="https:\/\/oa\.itestv\.com\/activity\/id\?v=1&amp;calendar=1"/);
 assert.match(html,/添加到日历/);
});
