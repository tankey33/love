const respond=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const opts=()=>({headers:{Accept:'*/*','User-Agent':'Mozilla/5.0'},signal:AbortSignal.timeout(7000)});
const numeric=x=>x!==''&&x!==null&&x!==undefined&&Number.isFinite(Number(x));
const positive=x=>numeric(x)&&Number(x)>0;
const symbolOk=s=>/^(sh|sz|bj)\d{6}$/.test(s);
const secid=s=>(s.startsWith('sh')?'1.':'0.')+s.slice(2);
function emTime(v){return numeric(v)&&Number(v)>1e9&&Number(v)<4e9?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'medium'}).format(new Date(Number(v)*1000)):null}
const getTime=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'medium'}).format(new Date());
let seeded;
async function seed(db){
 if(!db)return false;
 if(!seeded)seeded=(async()=>{
  if((await db.prepare("SELECT value FROM market_meta WHERE key='seed_version'").first())?.value==='2026-12-25')return true;
  const chunks=[];for(let i=0;i<SEED.length;i+=250)chunks.push(db.prepare("INSERT OR IGNORE INTO securities(code,name,exchange,list_date,status,type) SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[5]') FROM json_each(?)").bind(JSON.stringify(SEED.slice(i,i+250))));
  for(let i=0;i<chunks.length;i+=5)await db.batch(chunks.slice(i,i+5));
  await db.prepare("INSERT OR REPLACE INTO market_meta(key,value) VALUES('seed_version','2026-12-25')").run();return true
 })().catch(e=>{console.warn('Market seed',e.message);seeded=null;return false});
 return await seeded
}
let universeCache;
async function universe(db){
 if(!await seed(db))return {records:SEED,storage:'snapshot',asOf:'2026-12-25'};
 if(universeCache&&Date.now()-universeCache.at<30000)return universeCache.data;
 try{
  const {results}=await db.prepare("SELECT code,name,exchange,list_date,status,type,industry,price,quote_time,quote_source,change_pct FROM securities ORDER BY code").all();
  const data={records:results.map(r=>[r.code,r.name,r.exchange,r.list_date,r.status,r.type,r.industry,r.price,r.quote_time,r.quote_source,r.change_pct]),storage:'D1',fullSync:(await db.prepare("SELECT value FROM market_meta WHERE key='last_full_sync'").first())?.value||null,autoStatus:(await db.prepare("SELECT value FROM market_meta WHERE key='auto_sync_status'").first())?.value||'not started',asOf:(await db.prepare("SELECT value FROM market_meta WHERE key='last_sync'").first())?.value||'2026-12-25'};
  universeCache={at:Date.now(),data};return data
 }catch(e){return {records:SEED,storage:'snapshot',asOf:'2026-12-25'}}
}
const scopes={stocks:'m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23,m:0+t:81+s:2048',etf:'b:MK0021,b:MK0022,b:MK0023,b:MK0024,b:MK0827'};
async function syncEastmoney(db,scope,page){
 if(!scopes[scope]||!Number.isInteger(page)||page<1||page>100)return {error:'Invalid scope or page'};
 if(!await seed(db))return {error:'数据库未就绪'};
 const qs=new URLSearchParams({pn:String(page),pz:'100',po:'0',fid:'f12',np:'1',fltt:'2',invt:'2',fs:scopes[scope],fields:'f12,f13,f14,f2,f3,f100,f124'});
 const res=await fetch('https://push2.eastmoney.com/api/qt/clist/get?'+qs,opts());if(!res.ok)throw Error('行情源不可用');
 const data=(await res.json())?.data;const raw=Object.values(data?.diff||{});if(!raw.length)throw Error('行情源未返回列表');
 const records=raw.filter(e=>/^\d{6}$/.test(e.f12)&&e.f14&&(scope==='stocks'||/ETF/i.test(e.f14))).map(e=>{
  const code=e.f12,exchange=e.f13===1?'SH':/^(4|8|92)/.test(code)?'BJ':'SZ';
  return [code,e.f14,exchange,scope==='etf'?'etf':'stock',typeof e.f100==='string'&&e.f100!=='-'?e.f100:null,positive(e.f2)?Number(e.f2):null,numeric(e.f3)?Number(e.f3):null,emTime(e.f124),getTime()]
 });
 if(records.length)await db.prepare(`INSERT INTO securities(code,name,exchange,type,industry,price,change_pct,quote_time,quote_source,status,updated_at)
 SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]'),json_extract(value,'$[7]'),'东方财富','confirmed',json_extract(value,'$[8]') FROM json_each(?) WHERE 1
 ON CONFLICT(code) DO UPDATE SET name=excluded.name,exchange=excluded.exchange,type=excluded.type,industry=coalesce(excluded.industry,securities.industry),price=coalesce(excluded.price,securities.price),change_pct=coalesce(excluded.change_pct,securities.change_pct),quote_time=coalesce(excluded.quote_time,securities.quote_time),quote_source=CASE WHEN excluded.price IS NOT NULL THEN excluded.quote_source ELSE securities.quote_source END,status='confirmed',updated_at=excluded.updated_at`).bind(JSON.stringify(records)).run();
 await db.prepare("INSERT OR REPLACE INTO market_meta(key,value) VALUES('last_sync',?)").bind(getTime()).run();
 universeCache=null;
 return {total:Number(data.total)||raw.length,received:raw.length,records}
}
async function sync(db,scope,page){
 if(!scopes[scope]||!Number.isInteger(page)||page<1||page>100)return {error:'Invalid scope or page'};
 if(!await seed(db))return {error:'数据库未就绪'};
 // Stable database pagination prevents mixing incompatible provider page sizes.
 const type=scope==='stocks'?'stock':'etf';
 const total=(await db.prepare("SELECT COUNT(*) AS n FROM securities WHERE type=? AND status!='retired'").bind(type).first()).n;
 const {results:list}=await db.prepare("SELECT code,name,exchange,industry FROM securities WHERE type=? AND status!='retired' ORDER BY code LIMIT 100 OFFSET ?").bind(type,(page-1)*100).all();
 if(!list.length)return {total,received:0,records:[]};
 const symbols=list.map(c=>c.exchange.toLowerCase()+c.code);
 const out={};for(let i=0;i<symbols.length;i+=50)Object.assign(out,await quotes(symbols.slice(i,i+50)));
 const records=list.filter(c=>out[c.code]?.time&&positive(out[c.code].price)).map(c=>{const q=out[c.code];return [c.code,c.name,c.exchange,type,c.industry,q.price,q.change,q.time,getTime(),q.source]});
 if(!records.length)throw Error('腾讯及东方财富均未返回有效行情');
 await db.prepare(`UPDATE securities SET price=json_extract(j.value,'$[5]'),change_pct=json_extract(j.value,'$[6]'),quote_time=json_extract(j.value,'$[7]'),updated_at=json_extract(j.value,'$[8]'),quote_source=json_extract(j.value,'$[9]') FROM json_each(?) AS j WHERE securities.code=json_extract(j.value,'$[0]') AND (quote_time IS NULL OR quote_time<=json_extract(j.value,'$[7]'))`).bind(JSON.stringify(records)).run();
 await db.prepare("INSERT OR REPLACE INTO market_meta(key,value) VALUES('last_sync',?)").bind(getTime()).run();
 universeCache=null;
 return {total,received:list.length,records,quoted:records.length,mode:'database-quote-refresh'};
}
async function quotes(symbols){
 const out={},allowed=new Set(symbols);
 try{const r=await fetch('https://qt.gtimg.cn/q='+symbols.join(','),opts());if(r.ok){const ab=await r.arrayBuffer();let raw;try{raw=new TextDecoder('gb18030').decode(ab)}catch{raw=new TextDecoder().decode(ab)}
  for(const m of raw.matchAll(/v_(sh|sz|bj)(\d{6})="([^"]*)"/g)){const [,market,code,value]=m,f=value.split('~');if(!allowed.has(market+code)||f[2]!==code||!positive(f[3])||!/^\d{14}$/.test(f[30]||''))continue;const t=f[30];out[code]={price:Number(f[3]),time:t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6,8)+' '+t.slice(8,10)+':'+t.slice(10,12)+':'+t.slice(12,14),source:'腾讯财经',change:numeric(f[32])?Number(f[32]):null}}
 }}catch{}
 const missing=symbols.filter(s=>!out[s.slice(2)]);
 if(missing.length)try{const r=await fetch('https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&np=1&fields=f2,f3,f12,f124&secids='+missing.map(secid).join(','),opts());if(r.ok)for(const e of Object.values((await r.json())?.data?.diff||{})){if(missing.some(s=>s.slice(2)===e.f12)&&positive(e.f2))out[e.f12]={price:Number(e.f2),time:emTime(e.f124),source:'东方财富',change:numeric(e.f3)?Number(e.f3):null}}}catch{}
 return out
}
function normalize(rows,source){
 const out=[];
 for(const r of rows){const [time,o,c,h,l,v]=typeof r==='string'?r.split(','):r;const open=Number(o),close=Number(c),high=Number(h),low=Number(l);if(!/^\d{4}-?\d{2}-?\d{2}/.test(time)||![open,close,high,low].every(x=>Number.isFinite(x)&&x>0)||high<Math.max(open,close)||low>Math.min(open,close)||high<low)continue;out.push({time,open,close,high,low,volume:numeric(v)?Number(v):null})}
 return out.sort((a,b)=>a.time.localeCompare(b.time))
}
function yearly(rows){const years=new Map();for(const r of rows){const y=r.time.slice(0,4);if(!years.has(y))years.set(y,{...r,time:y});else{const x=years.get(y);x.close=r.close;x.high=Math.max(x.high,r.high);x.low=Math.min(x.low,r.low);x.volume=x.volume===null||r.volume===null?null:x.volume+r.volume}}return [...years.values()]}
async function kline(symbol,period){
 if(!symbolOk(symbol)||!['year','month','day','hour'].includes(period))return {error:'Invalid symbol or period'};
 const klt={year:103,month:103,day:101,hour:60}[period],qs=new URLSearchParams({secid:secid(symbol),klt:String(klt),fqt:'0',lmt:period==='year'?'600':'120',end:'20500101',fields1:'f1,f2,f3,f4,f5,f6',fields2:'f51,f52,f53,f54,f55,f56'});
 try{const r=await fetch('https://push2his.eastmoney.com/api/qt/stock/kline/get?'+qs,opts());if(r.ok){const raw=(await r.json())?.data?.klines;let rows=normalize(raw||[]);if(rows.length)return {rows:period==='year'?yearly(rows):rows,source:'东方财富',adjustment:'不复权',period}}}catch{}
 if(period!=='hour')try{const unit=period==='day'?'day':'month',r=await fetch('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='+encodeURIComponent(symbol+','+unit+',,,'+(period==='year'?600:120)+','),opts());if(r.ok){const d=(await r.json())?.data?.[symbol];let rows=normalize(d?.[unit]||[]);if(rows.length)return {rows:period==='year'?yearly(rows):rows,source:'腾讯财经',adjustment:'不复权',period}}}catch{}
 return {rows:[],error:'该周期行情暂不可用'}
}
async function risk(symbol){
 const b=await kline(symbol,'day'),rows=b.rows||[];
 if(rows.length<60)return {error:'历史数据不足'};
 const r=rows.slice(-60),p=r.map(x=>x.close),returns=p.slice(1).map((x,i)=>Math.log(x/p[i])),mean=returns.reduce((a,b)=>a+b,0)/returns.length;
 const vol=Math.sqrt(returns.reduce((a,b)=>a+(b-mean)**2,0)/returns.length)*Math.sqrt(252);
 let peak=p[0],dd=0;for(const x of p){peak=Math.max(peak,x);dd=Math.max(dd,1-x/peak)}
 const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,ma=avg(p.slice(-20)),gap=Math.abs(p.at(-1)/ma-1),down=returns.filter(x=>x<0).length/returns.length,range=avg(r.map(x=>(x.high-x.low)/x.close)),jump=Math.max(...returns.map(Math.abs));
 const score=(v,cap)=>Math.round(Math.min(100,Math.max(0,v/cap*100)));
 return {axes:['年化波动','最大回撤','均线偏离','下跌频率','日内振幅','单日跳变'],v:[score(vol,.8),score(dd,.5),score(gap,.3),score(down,1),score(range,.12),score(jump,.25)],source:b.source,asOf:r.at(-1).time,why:'近60根日K计算的市场风险关注指标；固定阈值归一化，非基本面评级，不复权数据可能受除权影响。'};
}
async function cachedRisk(symbol,db){
 const key='risk:v1:'+symbol;
 let cached=null;
 try{if(db){const row=await db.prepare("SELECT value FROM market_meta WHERE key=?").bind(key).first();cached=JSON.parse(row?.value||'null');if(!cached?.data?.v||cached.data.v.length!==6)cached=null}}catch{}
 if(cached&&Date.now()-cached.at<6*3600000)return cached.data;
 try{
 const data=await risk(symbol);
 if(data.v?.length===6&&data.v.every(Number.isFinite)){
 if(cached&&cached.data.asOf>data.asOf)return {...cached.data,why:cached.data.why+'；保留最近有效数据。'};
 try{if(db)await db.prepare("INSERT OR REPLACE INTO market_meta(key,value) VALUES(?,?)").bind(key,JSON.stringify({at:Date.now(),data})).run()}catch{}
 return data;
 }
 }catch{}
 return cached?{...cached.data,why:cached.data.why+'；数据源暂不可用，显示最近有效数据。'}:{error:'风险数据暂不可用'};
}
async function scheduledSync(db){
 if(!await seed(db))throw Error('DB unavailable');
 const now=getTime(),day=now.slice(0,10),hm=now.slice(11,16),weekday=new Date(day+'T12:00:00+08:00').getUTCDay();
 if(weekday===0||weekday===6||!((hm>='09:00'&&hm<='11:35')||(hm>='12:55'&&hm<='15:35')))return;
 const key='auto_sync_cursor',read=await db.prepare("SELECT value FROM market_meta WHERE key=?").bind(key).first();
 let c;try{c=JSON.parse(read?.value||'null')}catch{}
 if(!c||c.day!==day)c={day,scope:'stocks',page:1,seen:0,total:null};
 const save=async(k,v)=>db.prepare("INSERT OR REPLACE INTO market_meta(key,value) VALUES(?,?)").bind(k,v).run();
 try{
 for(let i=0;i<5;i++){
 const b=await sync(db,c.scope,c.page);if(b.error||!b.received)throw Error(b.error||'Empty page');
 if(c.total!==null&&c.total!==b.total)throw Error('List changed during scan');
 c.total=b.total;c.seen+=b.received;
 if(c.seen>=c.total){
 if(c.scope==='etf'){await save('last_full_scan',getTime());c={day,scope:'stocks',page:1,seen:0,total:null};await save(key,JSON.stringify(c));break}
 c={day,scope:'etf',page:1,seen:0,total:null};
 }else{c.page++;if(c.page>100)throw Error('Page limit')}
 await save(key,JSON.stringify(c));
 }
 await save('auto_sync_status','running');
 }catch(e){await save('auto_sync_status','error: '+String(e.message).slice(0,150));await save(key,JSON.stringify({day,scope:'stocks',page:1,seen:0,total:null}));throw e}
}
export default {async scheduled(event,env,ctx){ctx.waitUntil(scheduledSync(env.DB))},async fetch(request,env={}){
 const url=new URL(request.url);if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 if(url.pathname==='/api/universe')return respond(await universe(env.DB));
 if(url.pathname==='/api/sync'){try{const result=await sync(env.DB,url.searchParams.get('scope'),Number(url.searchParams.get('page')));return respond(result,result.error?503:200)}catch(e){return respond({error:'行情源暂不可用',detail:String(e.message).slice(0,180)},503)}}
 if(url.pathname==='/api/quotes'){const symbols=(url.searchParams.get('symbols')||SYMBOLS.join(',')).split(',').filter(symbolOk).slice(0,60);const out=await quotes(symbols);return respond({quotes:out},Object.keys(out).length?200:503)}
 if(url.pathname==='/api/risk'){const symbol=url.searchParams.get('symbol')||'';if(!symbolOk(symbol))return respond({error:'Invalid symbol'},400);const out=await cachedRisk(symbol,env.DB);return respond(out,out.v?200:503)}
 if(url.pathname==='/api/kline'){const out=await kline(url.searchParams.get('symbol')||'',url.searchParams.get('period'));return respond(out,out.rows?.length?200:503)}
 return env.ASSETS?env.ASSETS.fetch(request):new Response('Not found',{status:404});
}};
