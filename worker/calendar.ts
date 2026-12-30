import {locationText,type LocationData} from '../shared/maps.ts';
// RFC 5545 UTC events and UTF-8-safe folding (75 octets per content line).
type CalendarEvent=LocationData&{id:string;number:string;version:number;name:string;notes:string;start_at:number;end_at:number|null;updated_at:number;creator_name:string};
const utc=(time:number)=>new Date(time).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
const escapeText=(s:string)=>s.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
function fold(line:string){
 const encoder=new TextEncoder();let out='',part='',len=0;
 for(const ch of line){const n=encoder.encode(ch).length;if(len+n>75){out+=part+'\r\n';part=' ';len=1}part+=ch;len+=n}
 return out+part;
}
export function calendarFile(a:CalendarEvent,origin:string){
 const link=origin+'/activity/'+a.id+'?v='+a.version;
 const details=['难聚三人 · 全员通过','发起人：'+a.creator_name,'编号：'+a.number,a.notes?'备注：'+a.notes:'','详情：'+link].filter(Boolean).join('\n');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Nanju Three//OA Calendar//CN','CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT','UID:'+a.id+'@oa.itestv.com','SEQUENCE:'+a.version,'DTSTAMP:'+utc(a.updated_at),'LAST-MODIFIED:'+utc(a.updated_at),'DTSTART:'+utc(a.start_at),'DTEND:'+utc(a.end_at??a.start_at+3600000),'SUMMARY:'+escapeText(a.name),'LOCATION:'+escapeText(locationText(a)),'DESCRIPTION:'+escapeText(details),'URL:'+link,'STATUS:CONFIRMED','END:VEVENT','END:VCALENDAR'];
 return lines.map(fold).join('\r\n')+'\r\n';
}
export const approvedSubject='【难聚三人】全员同意 · {{name}}';
export const approvedBody='{{recipient}}，你好！\n\n三人均已同意，活动正式成立！请按约定时间准时参加。\n\n活动：{{name}}\n发起人：{{creator}}\n时间：{{time}}\n地点：{{location}}\n确认进度：{{progress}}\n状态：{{status}}\n\n打开详情或添加到日历：{{link}}\n事件编号：{{event}}';
const htmlEscape=(s:string)=>s.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]??ch));
export function approvedEmailHtml(text:string,link:string){
 const linked=htmlEscape(text).replace(/https?:\/\/[^\s<]+/g,url=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+url+'</a>');
 return '<div style="max-width:600px;margin:auto;font-family:Arial,sans-serif;color:#234B3E"><p style="white-space:pre-wrap;line-height:1.7">'+linked+'</p><p><a href="'+htmlEscape(link)+'" style="display:inline-block;background:#234B3E;color:white;border-radius:8px;padding:12px 20px;text-decoration:none;font-weight:bold">添加到日历</a></p><p style="color:#687c73;font-size:13px">打开活动详情并登录后，将日程导入手机或电脑日历。</p></div>';
}
