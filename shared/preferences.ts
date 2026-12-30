export type Preferences={default_category_id:number;default_city:string;default_budget_type:'person'|'total';default_budget:number|null;default_duration_minutes:number;default_deadline_minutes:number;default_edit_mode:'reapprove'|'notify'};
export const defaultPreferences:Preferences={default_category_id:1,default_city:'扬州',default_budget_type:'person',default_budget:null,default_duration_minutes:0,default_deadline_minutes:0,default_edit_mode:'reapprove'};
export function suggestedTimes(start:string,p:Preferences,now=Date.now()){
 if(!start)return {end:'',deadline:''};
 const t=Date.parse(start+':00+08:00');
 if(!Number.isFinite(t))return {end:'',deadline:''};
 const local=(n:number)=>new Date(n+8*3600000).toISOString().slice(0,16);
 return {end:p.default_duration_minutes?local(t+p.default_duration_minutes*60000):'',deadline:p.default_deadline_minutes&&t-p.default_deadline_minutes*60000>now?local(t-p.default_deadline_minutes*60000):''};
}
