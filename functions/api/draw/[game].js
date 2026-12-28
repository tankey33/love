// Public official draw endpoints, read-only; no paid credentials or database required.
const G={ssq:['welfare','ssq',6,33,1,16],sd:['welfare','3d',3,9],qlc:['welfare','qlc',7,30,1,30],kl8:['welfare','kl8',20,80],dlt:['sports','85',5,35,2,12],pls:['sports','35',3,9],plw:['sports','350133',5,9],qxc:['sports','04',7,14]};
const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
const split=v=>typeof v==='string'?v.trim().split(/[\s,，+]+/).filter(Boolean):Array.isArray(v)?v.map(String):[];
const shanghai=()=>new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ');
const cash=v=>{const s=String(v??'').replace(/,/g,'').trim();return /^\d+(?:\.0+)?$/.test(s)&&Number.isSafeInteger(Number(s))?Number(s):undefined};
const digits=(a,count,max,min=1,unique=true)=>a.length===count&&a.every(x=>/^\d+$/.test(x)&&Number(x)>=min&&Number(x)<=max)&&(!unique||new Set(a.map(Number)).size===count);
function convert(game,r,now){
 const [type,_,count,max,backCount,backMax]=G[game];
 if(!r||typeof r!=='object')return null;
 let issue=String(type==='welfare'?r.code??'':r.lotteryDrawNum??'');
 if(type==='sports'&&/^20\d{5}$/.test(issue))issue=issue.slice(2);if(type==='welfare'&&/^\d{5}$/.test(issue))issue='20'+issue;
 const date=String(type==='welfare'?r.date??'':r.lotteryDrawTime??'').slice(0,10);
 if(!/^\d{5,7}$/.test(issue)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>now.slice(0,10)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)return null;
 const list=split(type==='welfare'?r.red:r.lotteryDrawResult),back=type==='welfare'?split(r.blue):list.slice(count),front=type==='sports'&&backCount?list.slice(0,count):list;
 const result={issue,date};
 if(backCount){if(!digits(front,count,max)||!digits(back,backCount,backMax)||(game==='qlc'&&front.some(x=>Number(x)===Number(back[0]))))return null;result.front=front;result.back=back;}
 else if(game==='kl8'){if(!digits(front,count,max))return null;result.numbers=front;}
 else{if(!digits(front,count,max,0,false)||(game==='qxc'&&front.slice(0,6).some(x=>Number(x)>9)))return null;result.numbers=front;}
 const pool=cash(type==='welfare'?r.poolmoney:r.poolBalanceAfterdraw),sales=cash(type==='welfare'?r.sales:r.totalSaleAmount);
 if(pool!==undefined)result.pool=pool;if(sales!==undefined)result.sales=sales;
 return result;
}
const respond=(body,status=200,cache='no-store')=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff'}});
export async function onRequestGet(ctx){
 const game=String(ctx.params.game??'');if(!own(G,game))return respond({error:'Unsupported game'},404);
 const [type,id]=G[game];const key=new Request(new URL('/api/draw/'+game,ctx.request.url).href);
 let cache;try{cache=caches.default;const hit=await cache.match(key);if(hit)return hit}catch{}
 const now=shanghai(),url=type==='welfare'?'https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name='+id+'&issueCount=3&issueStart=&issueEnd=&dayStart=&dayEnd=&pageNo=1&pageSize=3&week=&systemType=PC':'https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo='+id+'&provinceId=0&pageSize=3&isVerify=1&pageNo=1';
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6500);
 try{
  const r=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json',Referer:type==='welfare'?'https://www.cwl.gov.cn/ygkj/wqkjgg/':'https://static.sporttery.cn/'}});
  if(!r.ok)throw Error('upstream');const p=await r.json(),rows=type==='welfare'?p.result:p.value?.list;
  if(!Array.isArray(rows))throw Error('upstream format');
  const data=rows.map(row=>convert(game,row,now)).filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date)||b.issue.localeCompare(a.issue));
  if(!data.length)throw Error('no valid draw');
  const result=respond({code:game,checked_at:now,source:type==='welfare'?'中国福彩网':'中国体彩网',data},200,'public, max-age=30, s-maxage=30');
  if(cache)ctx.waitUntil(cache.put(key,result.clone()).catch(()=>{}));return result;
 }catch{return respond({error:'Official source unavailable',checked_at:now},503)}finally{clearTimeout(timer)}
}
export {convert};
