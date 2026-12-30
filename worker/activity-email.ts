import type {CalendarAttachment} from './smtp.ts';
import {mapOptions,type LocationData} from '../shared/maps.ts';

const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]??ch));
const anchor=(label:string,url:string)=>'<a href="'+escapeHtml(url)+'" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">'+escapeHtml(label)+'</a>';
const breaks=(s:string)=>s.replace(/\r\n|\r|\n/g,'<br>');
const render=(template:string,vars:Record<string,string>)=>template.replace(/\{\{([a-z]+)\}\}/g,(_,key:string)=>vars[key]??'');

type ActivityEmail={
 subjectTemplate:string;bodyTemplate:string;vars:Record<string,string>;location:LocationData;
 detailLink:string;calendarAttachment?:CalendarAttachment;changeText?:string;
};
export function renderActivityEmail(input:ActivityEmail){
 const {subjectTemplate,bodyTemplate,vars,location,detailLink,calendarAttachment,changeText}=input;
 const maps=mapOptions(location);
 const hasMaps=bodyTemplate.includes('{{maps}}'),hasLink=bodyTemplate.includes('{{link}}');
 const mapText='打开活动详情后选择地图';
 const detailText='查看活动详情';
 const subject=render(subjectTemplate,{...vars,maps:maps.map(m=>m.name).join(' / '),link:detailText});
 // Plain-text-only clients get one short activity URL, rather than long encoded map URLs.
 let text=render(bodyTemplate,{...vars,maps:mapText,link:detailLink});
 if(!hasLink)text+='\n\n'+detailText+'：'+detailLink;
 if(!hasMaps)text+='\n\n地图导航：'+mapText;
 if(changeText)text+='\n\n'+changeText;
 if(calendarAttachment)text+='\n\n📅 添加到日历：直接打开邮件附件 nanju-three.ics，无需登录 OA。';

 // Templates and all ordinary values are escaped independently. Only these
 // generated link placeholders become HTML, so user-provided notes cannot inject markup.
 const mapHtml=maps.map(m=>anchor(m.name,m.url)).join(' · ');
 const htmlVars:Record<string,string>={...Object.fromEntries(Object.entries(vars).map(([key,value])=>[key,breaks(escapeHtml(value))])),maps:mapHtml,link:anchor(detailText,detailLink)};
 let html=breaks(escapeHtml(bodyTemplate)).replace(/\{\{([a-z]+)\}\}/g,(_,key:string)=>htmlVars[key]??'');
 if(!hasLink)html+='<br><br>'+anchor(detailText,detailLink);
 if(!hasMaps)html+='<br><br>地图导航：'+mapHtml;
 if(changeText)html+='<br><br>'+breaks(escapeHtml(changeText));
 if(calendarAttachment)html+='<br><br>📅 <strong>添加到日历：</strong>直接打开邮件附件 nanju-three.ics，无需登录 OA。';
 return {subject,text,...(calendarAttachment?{calendarAttachment}:{}),html:'<div style="max-width:600px;margin:auto;font-family:Arial,sans-serif;font-size:15px;line-height:1.65;overflow-wrap:break-word">'+html+'</div>'};
}
