import {locationText,type LocationData} from './maps.ts';
export type Revision=LocationData&{name:string;category:string;category_label?:string|null;category_icon?:string|null;start_at:number;end_at:number|null;deadline:number;budget:number|null;budget_type:string|null;notes:string};
const time=(n:number|null)=>n===null?'未设置':new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(n);
const budget=(a:Revision)=>a.budget===null?'未设置':(a.budget_type==='person'?'人均 ':'总计 ')+'¥'+a.budget;
export const editModeLabel=(mode?:string)=>mode==='notify'?'仅通知（保留原审批）':'重新审批';
export function changes(before:Revision,after:Revision){
 const values=(a:Revision):Record<string,string>=>({'事项':a.category_label??a.category,'事项图标':a.category_icon||'无','活动名称':a.name,'开始时间':time(a.start_at),'结束时间':time(a.end_at),'地点':locationText(a),'预算':budget(a),'确认截止':time(a.deadline),'备注':a.notes||'无'});
 const old=values(before),next=values(after);
 const result=Object.keys(old).filter(key=>old[key]!==next[key]).map(key=>({label:key,before:old[key],after:next[key]}));
 if(!result.some(x=>x.label==='地点')&&(before.location_lng!==after.location_lng||before.location_lat!==after.location_lat||before.location_poi_id!==after.location_poi_id))result.push({label:'地图定位',before:before.location_poi_id?'已选择地点':'手工填写',after:after.location_poi_id?'已更新地点':'手工填写'});
 return result;
}
