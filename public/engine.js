'use strict';
window.StockLabEngine = (() => {
 const {companies,groups,lines,styles,risks} = window.StockLabData;
 const options={
  type:{name:'标的类型',hint:'个股及场内ETF',items:{all:'全部',stock:'个股',etf:'ETF'}},
  market:{name:'交易市场',hint:'',items:{all:'不限',SH:'沪市',SZ:'深市',BJ:'北交所'}},
  sector:{name:'产业赛道',hint:'先选你想了解的行业',items:{all:'不限',...groups}},
  logic:{name:'黄金发展主线',hint:'关注企业的业务发展方向',items:{all:'不限',...lines}},
  style:{name:'研究风格',hint:'经营特征标签，不是风险等级',items:{all:'不限',...styles}},
  price:{name:'价格区间（元）',hint:'按最近获取的成交价筛选',items:{all:'不限',low:'10元以下',mid:'10–20元',high:'20–50元',top:'50元以上',custom:'自定义'}},
  limit:{name:'涨跌停筛选',hint:'按最新同日个股行情估算；ETF及上市初期不纳入',items:{all:'不限',up:'涨停',down:'跌停'}},
  quantity:{name:'生成数量',hint:'每次抽取的标的数量',items:{'1':'1只','3':'3只','5':'5只','10':'10只'}},
  fortune:{name:'玄学彩蛋',hint:'加权随机，不改匹配范围',items:{none:'不启用',tail:'吉利尾数',sum:'数字福签',daily:'今日锦鲤',custom:'自定义吉利号 / 词'}}
 };
 const defaults={limit:'all',quantity:'3',luckyDigits:'6 8 9',luckyWords:'',market:'all',type:'all',price:'all',min:'',max:'',sector:'all',logic:'all',style:'all',fortune:'none'};
 const blessings=[
  '愿你红盘不飘，绿盘不慌。',
  '愿好判断胜过好手气。',
  '愿每一次认真研究，都有一点收获。',
  '愿你看得清、睡得香，投资有自己的节奏。',
  '愿K线有起伏，心态不坐过山车。',
  '愿你遇见好公司，而不是只遇见热搜。',
  '愿你不被情绪带跑，认真研究每一家公司。',
  '愿你手有分寸，心有方向。',
  '愿你研究有所得，生活常有小确幸。',
  '愿好运常伴，也愿理性始终在线。',
  '愿你看得懂生意，也看得见风险。',
  '愿每一个决定，都有自己的思考。'
 ];
 const fortuneInfo={
  none:'未开启玄学；从匹配样本中随机抽取，不对股票优劣排名。',
  tail:'吉利尾数：代码尾号 6、8、9 增加趣味抽取权重；每次独立随机。',
  sum:'数字福签：将代码各位相加，越接近 24 权重越高；随机抽取，仅为数字游戏。',
  daily:'今日锦鲤：按今天日期与代码生成趣味权重，再独立随机抽取，仅供娱乐。'
 };
 function range(f){if(f.price==='all')return null;if(f.price==='low')return [0,10,false];if(f.price==='mid')return [10,20,false];if(f.price==='high')return [20,50,false];if(f.price==='top')return [50,Infinity,false];return [f.min===''?0:Number(f.min),f.max===''?Infinity:Number(f.max),true]}
 function valid(f){const r=range(f);return !r||(Number.isFinite(r[0])&&r[0]>=0&&r[1]>=r[0]&&(r[2]||r[1]>r[0]))}
 function quoteDay(quotes){let day='';for(const q of Object.values(quotes)){const d=String(q?.time||'').slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>day)day=d}return day}
 function limitState(c,q,day){if(c.type!=='stock'||!q||!day||String(q.time||'').slice(0,10)!==day||!Number.isFinite(q.change)||!Number.isFinite(q.price)||q.price<=0||q.change<=-100)return '';if(!c.listDate||!Number.isFinite(Date.parse(c.listDate))||(Date.parse(day)-Date.parse(c.listDate))/86400000<14||/^(N|C|退)/i.test(c.name))return '';const rate=c.exchange==='BJ'?0.30:/^(300|301|688|689)/.test(c.code)?0.20:/ST/i.test(c.name)?0.05:0.10;const prev=Math.round(q.price/(1+q.change/100)*100);if(prev<=0)return '';const current=Math.round(q.price*100);return q.change>0&&current===Math.round(prev*(1+rate)+1e-8)?'up':q.change<0&&current===Math.round(prev*(1-rate)+1e-8)?'down':''}
 function match(f,quotes={}){const r=range(f),day=f.limit&&f.limit!=='all'?quoteDay(quotes):'';return valid(f)?companies.filter(c=>!['retired','unverified'].includes(c.status)&&(!f.limit||f.limit==='all'||limitState(c,quotes[c.code],day)===f.limit)&&(f.market==='all'||c.exchange===f.market)&&(f.type==='all'||c.type===f.type)&&(f.sector==='all'||c.sector===f.sector)&&(f.logic==='all'||c.logic.includes(f.logic))&&(f.style==='all'||c.style.includes(f.style))&&(!r||(Number.isFinite(quotes[c.code]?.price)&&quotes[c.code].price>=r[0]&&(r[2]?quotes[c.code].price<=r[1]:quotes[c.code].price<r[1])))):[]}
 const randomWords=new Uint32Array(2);
 function entropy(){try{if(typeof crypto!=='undefined'&&crypto.getRandomValues){crypto.getRandomValues(randomWords);return ((randomWords[0]&0x1fffff)*4294967296+randomWords[1])/9007199254740992}}catch{}return Math.random()}
 function shuffle(list,rng=entropy){const out=[...list];for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
 function hash(v){let h=2166136261;for(const ch of v){h=Math.imul(h^ch.charCodeAt(0),16777619)}return h>>>0}
 function dailyKey(date=new Date()){return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-')}
 function tokens(v){return [...new Set(String(v||'').trim().split(/[\s,，、;；]+/).filter(Boolean))].slice(0,12)}
 function sortKey(c,fortune,day,f=defaults){const digits=tokens(f.luckyDigits).filter(t=>/^\d{1,6}$/.test(t));const words=tokens(f.luckyWords);if(fortune==='custom')return digits.filter(t=>c.code.includes(t)).length+words.filter(t=>(c.name+' '+c.industry).toLowerCase().includes(t.toLowerCase())).length;if(fortune==='tail')return digits.some(t=>c.code.endsWith(t))?1:0;if(fortune==='sum')return 99-Math.abs([...c.code].reduce((s,n)=>s+Number(n),0)-24);if(fortune==='daily')return hash(day+':'+c.code);return 0}
 function generate(f,quotes={},rng=entropy,day=dailyKey()){
  const pool=match(f,quotes),limit=Object.hasOwn(options.quantity.items,f.quantity)?Number(f.quantity):3;
  if(f.fortune==='none')return shuffle(pool,rng).slice(0,limit);
  if(!pool.length)return [];
  const scores=pool.map(c=>sortKey(c,f.fortune,day,f)),lo=Math.min(...scores),hi=Math.max(...scores);
  if(hi===lo)return shuffle(pool,rng).slice(0,limit);
  const strength=0.7+1.3*rng();
  const weights=scores.map(score=>1+strength*(score-lo)/(hi-lo)*(0.8+0.4*rng()));
  const out=[];
  while(pool.length&&out.length<limit){let u=rng()*weights.reduce((a,b)=>a+b,0),i=0;while(i<weights.length-1&&u>=weights[i])u-=weights[i++];out.push(pool.splice(i,1)[0]);weights.splice(i,1)}
  return out;
 }
 function nextWish(previous='',rng=entropy){const pool=blessings.filter(s=>s!==previous);return pool[Math.floor(rng()*pool.length)]}
 function fortuneLabel(c,fortune,day=dailyKey(),f=defaults){if(fortune==='custom')return sortKey(c,fortune,day,f)?'命中自定义吉利偏好':'随机入选';if(fortune==='tail')return sortKey(c,fortune,day,f)?'命中吉利尾号':'随机入选';if(fortune==='sum')return '代码数字和 '+[...c.code].reduce((s,n)=>s+Number(n),0)+'（玩梗）';if(fortune==='daily')return '今日签 · '+String(hash(day+':'+c.code)%100).padStart(2,'0')+'（玩梗）';return ''}
 return {quoteDay,limitState,options,defaults,blessings,fortuneInfo,match,generate,nextWish,fortuneLabel,sortKey,dailyKey,range,valid};
})();
