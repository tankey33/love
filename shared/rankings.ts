export type MemberStats={id:string;name:string;slot:number;confirmed:number;rejected:number;initiated:number};
export type RankMetric='confirmed'|'rejected'|'initiated';
export const honors:Record<RankMetric,{title:string;icon:string;label:string;description:string}> = {
 confirmed:{title:'赴约王',icon:'🏆',label:'同意榜',description:'一声召唤，准时赴约'},
 rejected:{title:'档期守门员',icon:'🛡️',label:'拒绝榜',description:'稳守档期，量力而行'},
 initiated:{title:'组局发动机',icon:'🚀',label:'发起榜',description:'三人的聚会，由你启动'},
};
export function rankings(members:MemberStats[],metric:RankMetric){
 const sorted=[...members].sort((a,b)=>b[metric]-a[metric]||a.slot-b.slot);
 return sorted.map((member,i)=>({
  ...member,rank:sorted.findIndex(m=>m[metric]===member[metric])+1,
  champion:member[metric]>0&&member[metric]===sorted[0]?.[metric],
  index:i
 }));
}
export function monthStart(now:number){
 const cn=new Date(now+8*3600000);
 return Date.UTC(cn.getUTCFullYear(),cn.getUTCMonth(),1)-8*3600000;
}
