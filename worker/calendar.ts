import type {CalendarAttachment} from './smtp.ts';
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
export const approvedBody='{{recipient}}，你好！\n\n三人均已同意，活动正式成立！请按约定时间准时参加。\n\n活动：{{name}}\n发起人：{{creator}}\n时间：{{time}}\n地点：{{location}}\n确认进度：{{progress}}\n状态：{{status}}\n\n活动详情：{{link}}\n事件编号：{{event}}';

// Send only the current, genuinely approved revision; stale queued events cannot export a prior version.
export function calendarAttachmentForEvent(kind:string,version:number,snapshot:{confirmed:number;edit_mode?:string},current:(CalendarEvent&{confirmed:number;status:string})|null,eventAt:number,origin:string):CalendarAttachment|undefined{
 if(!(kind==='approved'||kind==='modified'&&snapshot.edit_mode==='notify')||snapshot.confirmed!==3||!current||current.version!==version||current.confirmed!==3||!['approved','completed'].includes(current.status))return;
 return {filename:'nanju-three.ics',content:calendarFile({...current,updated_at:eventAt},origin)};
}
