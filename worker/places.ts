import {coordinatesValid,type Place} from '../shared/maps.ts';
const clean=(x:unknown,max=160)=>typeof x==='string'?x.trim().slice(0,max):'';
export function normalizePlaces(data:unknown):Place[]{
 if(!data||typeof data!=='object')throw new Error('地图服务响应异常，请重试或手动填写地点');
 const d=data as {status?:unknown;infocode?:unknown;pois?:unknown};
 if(String(d.status)!=='1'){
  const code=typeof d.infocode==='string'&&/^[0-9]{5}$/.test(d.infocode)?d.infocode:'';
  console.warn('AMap business error',code||'unknown');
  if(['10001','10002','10005','10007','10008','10009','10012','10013','10014','10015','10016','10097'].includes(code))throw new Error('高德地图授权或服务权限异常，请管理员检查 Web 服务 Key 配置（'+code+'）');
  if(['10003','10004','10010','10019','10020','10021','10044'].includes(code))throw new Error('高德地图查询额度或频率受限，请稍后重试（'+code+'）');
  throw new Error('高德地图查询失败（'+(/^[0-9]{5}$/.test(code)?code:'未知错误')+'），请重试或手动填写地点');
 }
 if(!Array.isArray(d.pois))return [];
 const places:Place[]=[];const seen=new Set<string>();
 for(const p of d.pois){
  if(!p||typeof p!=='object')continue;
  const id=clean(p.id,100),name=clean(p.name),point=clean(p.location,80).split(',');
  if(point.length!==2||point.some(v=>!v.trim()))continue;
  const [lng,lat]=point.map(Number);
  if(!id||!name||seen.has(id)||!coordinatesValid(lng,lat))continue;
  const parts=[p.pname,p.cityname,p.adname,p.address].map(x=>clean(x)).filter(Boolean);
  const address=parts.reduce((s,v)=>s.includes(v)?s:s+v,'').slice(0,240);
  places.push({id,name,address,lng,lat});seen.add(id);
  if(places.length>=12)break;
 }
 return places;
}
export async function searchPlaces(key:string,keyword:string,city:string,request:typeof fetch=(input,init)=>fetch(String(input),init)){
 if(!key.trim())throw new Error('地图搜索尚未配置，请管理员检查 Web 服务 Key');
 const url=new URL('https://restapi.amap.com/v3/place/text');
 url.search=new URLSearchParams({key,keywords:keyword,city,citylimit:city?'true':'false',offset:'12',page:'1',extensions:'base',output:'JSON'}).toString();
 let failure='网络请求失败';
 for(let attempt=0;attempt<2;attempt++){
  let res:Response;
  try{
   res=await request(url,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{accept:'application/json'}});
   // Some AMap edges redirect the HTTPS endpoint. Follow only a same-host HTTPS redirect;
   // never forward the API key to another host.
   if(res.status>=300&&res.status<400){
    const location=res.headers.get('location');
    if(!location){failure='地图服务返回无地址的跳转';break}
    const target=new URL(location,url);
    if(target.protocol!=='https:'||target.hostname!==url.hostname){failure='地图服务返回不安全的跳转';break}
    target.search=url.search;
    res=await request(target,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{accept:'application/json'}});
   }
  }catch(e){
   console.warn('AMap request failed',e instanceof Error&&(e.name==='TimeoutError'||e.name==='AbortError')?'Timeout':'NetworkError');
   failure=e instanceof Error&&(e.name==='TimeoutError'||e.name==='AbortError')?'请求超时':'网络连接失败';
   continue;
  }
  if(!res.ok){failure='HTTP '+res.status;console.warn('AMap HTTP error',res.status);if(res.status>=500||res.status===429)continue;break}
  let data:unknown;
  try{data=await res.json()}catch{failure='响应不是有效 JSON';continue}
  return normalizePlaces(data);
 }
 throw new Error('高德地图搜索失败：'+failure+'。请检查 Worker 的 AMAP_WEB_SERVICE_KEY 是否为 Web 服务 Key、是否启用 IP 白名单限制，或稍后重试；也可手动填写地点。');
}
export function mockPlaces(keyword:string,city:string):Place[]{
 if(keyword==='无结果测试')return [];
 return [{id:'mock-poi-1',name:keyword+'（模拟地点）',address:(city||'扬州')+'市测试路 1 号',lng:119.412,lat:32.394},{id:'mock-poi-2',name:keyword+'（模拟分店）',address:(city||'扬州')+'市测试路 2 号',lng:119.42,lat:32.40}];
}
