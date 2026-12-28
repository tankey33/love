(function(){const modules={"utils/games":function(module,exports,require){
const zone = (name, min, max, pick, draw = pick, color = 'red') => ({ name, min, max, pick, draw, color });
const digits = n => Array.from({length:n}, (_, i) => zone('第'+(i+1)+'位',0,9,1));
module.exports = {
  dlt: {name:'超级大乐透', group:'体彩', short:'大乐透', pad:2, rule:'35选5 + 12选2', zones:[zone('前区',1,35,5),zone('后区',1,12,2,2,'blue')]},
  pl3: {name:'排列3', group:'体彩', short:'排列3', pad:1, rule:'3位数字 · 直选', positional:true,zones:digits(3)},
  pl5: {name:'排列5', group:'体彩', short:'排列5', pad:1,rule:'5位数字 · 直选', positional:true,zones:digits(5)},
  qxc: {name:'7星彩',group:'体彩',short:'7星彩',pad:1,rule:'前6位0–9 · 后1位0–14',positional:true,zones:[...digits(6),zone('第7位',0,14,1)]},
  ssq: {name:'双色球',group:'福彩',short:'双色球',pad:2,rule:'33选6 + 16选1',zones:[zone('红球',1,33,6),zone('蓝球',1,16,1,1,'blue')]},
  fc3d:{name:'福彩3D',group:'福彩',short:'福彩3D',pad:1,rule:'3位数字 · 直选',positional:true,zones:digits(3)},
  qlc:{name:'七乐彩',group:'福彩',short:'七乐彩',pad:2,rule:'30选7 · 开奖另有特别号',zones:[zone('基本号',1,30,7)]},
  kl8:{name:'快乐8',group:'福彩',short:'快乐8',pad:2,rule:'80选1至10 · 开20个',flexible:true,zones:[zone('号码',1,80,5,20)]}
};

},"utils/engine":function(module,exports,require){
const games = require('./games');
const range = z => Array.from({length:z.max-z.min+1},(_,i)=>z.min+i);
function C(n,k) {
  if (!Number.isInteger(n)||!Number.isInteger(k)||k<0||k>n||n<0) return 0;
  k=Math.min(k,n-k);
  let r=1;
  for(let i=1;i<=k;i++) r=Math.round(r*(n-k+i)/i);
  return r;
}
function getGame(code,pick=5) {
  if(!Object.prototype.hasOwnProperty.call(games,code)) throw new Error('不支持的玩法');
  const g=JSON.parse(JSON.stringify(games[code]));
  if(g.flexible) {
    if(!Number.isInteger(pick)||pick<1||pick>10) throw new Error('快乐8选1至10个号码');
    g.zones[0].pick=pick;
  }
  return g;
}
function validZone(nums,z,n=z.draw) {
  return Array.isArray(nums)&&nums.length===n&&new Set(nums).size===n&&nums.every(v=>Number.isInteger(v)&&v>=z.min&&v<=z.max);
}
function validDraw(d) {
  if(!d||!Object.prototype.hasOwnProperty.call(games,d.game)||typeof d.issue!=='string'||!/^\d{1,20}$/.test(d.issue)||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date))return false;
  const date=new Date(d.date+'T00:00:00Z');
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==d.date)return false;
  const zones=games[d.game].zones;
  if(!Array.isArray(d.nums)||d.nums.length!==zones.length+(d.game==='qlc'?1:0))return false;
  if(!zones.every((z,i)=>validZone(d.nums[i],z)))return false;
  return d.game!=='qlc'||(validZone(d.nums[1],zones[0],1)&&!d.nums[0].includes(d.nums[1][0]));
}
function freq(draws,zi,z) {
  const counts={};range(z).forEach(n=>counts[n]=0);
  let periods=0;
  (draws||[]).forEach(d=>{const nums=d&&d.nums&&d.nums[zi];if(!validZone(nums,z))return;periods++;nums.forEach(n=>counts[n]++);});
  return {counts,periods};
}
function totalComb(game) { return game.zones.reduce((t,z)=>t*C(z.max-z.min+1,z.pick),1); }
function probability(game) {return game.zones.reduce((p,z)=>p*C(z.draw,z.pick)/C(z.max-z.min+1,z.pick),1);}
function odds(game) {return 1/probability(game);}
function ticketsFor(game,q) {
  if(game.flexible) throw new Error('快乐8不同号码组合的全中事件可能重叠，不能线性计算多注概率');
  if(!Number.isFinite(q)||q<=0||q>1)throw new Error('概率需大于0且不超过100%');
  return Math.min(totalComb(game),Math.ceil(q*totalComb(game)));
}
// Browser entropy, independent per selection. Fallback keeps older browsers usable.
const entropyWords = new Uint32Array(2);
function entropy(){
  try { if(typeof crypto!=='undefined' && crypto.getRandomValues){
    crypto.getRandomValues(entropyWords);
    return ((entropyWords[0]&0x1fffff)*4294967296+entropyWords[1])/9007199254740992;
  }} catch {}
  return Math.random();
}
// Weight preference, not a fixed list. All eligible numbers retain positive probability.
function randomWeights(pool,counts,mode,rng){
  if(mode!=='hot'&&mode!=='cold')return pool.map(()=>1);
  if(!pool.length)return [];
  const countsInPool=pool.map(n=>counts[n]);
  const low=Math.min(...countsInPool),high=Math.max(...countsInPool);
  if(low===high)return pool.map(()=>1);
  // Independently redraw the strength and number-specific jitter for every new batch.
  const strength=0.7+1.3*rng();
  return countsInPool.map(value=>{
    const relative=(value-low)/(high-low);
    const preference=mode==='hot'?relative:1-relative;
    return 1+strength*preference*(0.8+0.4*rng());
  });
}
function sample(pool,weights,k,rng) {
  const p=pool.slice(),w=weights.slice(),out=[];
  while(out.length<k){
    let r=rng()*w.reduce((a,b)=>a+b,0),i=0;
    while(i<w.length-1&&r>=w[i])r-=w[i++];
    out.push(p[i]);p.splice(i,1);w.splice(i,1);
  }
  return out;
}
// Lexicographic unranking, with combination totals below Number.MAX_SAFE_INTEGER for supported games.
function unrank(pool,k,rank) {
  const out=[];
  let start=0;
  while(k>0){
    for(let i=start;i<=pool.length-k;i++){
      const block=C(pool.length-i-1,k-1);
      if(rank<block){out.push(pool[i]);start=i+1;k--;break;}
      rank-=block;
    }
  }
  return out;
}
function generate({zones,count=1,mode='random',draws=[],locks=[],bans=[],minRate=0,rng=entropy}) {
  if(!Number.isInteger(count)||count<1||count>100)throw new Error('生成数量需为1–100');
  if(!['random','hot','cold','min'].includes(mode))throw new Error('未知模式');
  if(!Number.isFinite(minRate)||minRate<0||minRate>1)throw new Error('历史频率需为0–100%');
  const plans=zones.map((z,i)=>{
    const locked=locks[i]||[],banned=bans[i]||[];
    if(!validZone(locked,z,locked.length)||!validZone(banned,z,banned.length)||locked.some(n=>banned.includes(n)))throw new Error(z.name+'锁定/排除设置冲突');
    const need=z.pick-locked.length;
    if(need<0)throw new Error(z.name+'锁定号码过多');
    const {counts,periods}=freq(draws,i,z);
    if(mode!=='random'&&!periods)throw new Error('暂无有效历史数据，请使用完全随机');
    let pool=range(z).filter(n=>!locked.includes(n)&&!banned.includes(n));
    if(mode==='min'){
      if(locked.some(n=>counts[n]/periods<minRate)) throw new Error(z.name+'锁定号码不满足最低频率');
      pool=pool.filter(n=>counts[n]/periods>=minRate);
    }
    if(pool.length<need)throw new Error(z.name+'可选号码不足，请放宽条件');
    const weights=randomWeights(pool,counts,mode,rng);
    return {locked,need,pool,weights,size:C(pool.length,need)};
  });
  const total=plans.reduce((n,p)=>n*p.size,1);
  if(!Number.isSafeInteger(total)||total<1)throw new Error('组合空间计算异常');
  const target=Math.min(count,total), seen=new Map();
  const sorted=(p,nums)=>p.locked.concat(nums).sort((a,b)=>a-b);
  const add=nums=>seen.set(JSON.stringify(nums),nums);
  if(mode==='hot'||mode==='cold'){
    for(let i=0;seen.size<target&&i<target*100;i++)add(plans.map(p=>sorted(p,sample(p.pool,p.weights,p.need,rng))));
  }
  // Sparse Fisher–Yates: unique uniform ranks without enumerating the whole space.
  // For hot/cold this also guarantees completion when weighted retries collide.
  const swaps=new Map();
  for(let i=0;seen.size<target&&i<total;i++){
    const remain=total-i, j=Math.floor(rng()*remain);
    let rank=swaps.has(j)?swaps.get(j):j;
    const last=remain-1;swaps.set(j,swaps.has(last)?swaps.get(last):last);swaps.delete(last);
    const nums=plans.map(p=>{const index=rank%p.size;rank=Math.floor(rank/p.size);return sorted(p,unrank(p.pool,p.need,index));});
    add(nums);
  }
  return {lines:[...seen.values()],available:total};
}
function match(game,nums,draw) {
  if(!validDraw(draw))throw new Error('无有效开奖数据');
  const hits=nums.map((z,i)=>z.filter(n=>draw.nums[i].includes(n)).length);
  const exact=game.zones.every((z,i)=>hits[i]===z.pick);
  let text='命中 '+hits.join(' + ');
  if(game.positional)text='按位命中 '+hits.reduce((a,b)=>a+b,0)+'/'+game.zones.length;
  if(draw.game==='qlc')text+='；特别号 '+(nums[0].includes(draw.nums[1][0])?'命中':'未中');
  if(exact)text+=' · '+(game.flexible?'全中（所选号码）':'全部号码命中');
  return text;
}
function format(game,nums) {return nums.map(z=>z.map(n=>String(n).padStart(game.pad,'0')).join(' ')).join(game.positional?' | ':' + ');}
function displayZones(game,nums) {
  return nums.map((arr,i)=>({id:i,color:game.zones[i]?game.zones[i].color:'blue',name:game.zones[i]?game.zones[i].name:'特别号',balls:arr.map(n=>({n,label:String(n).padStart(game.pad,'0')}))}));
}
module.exports={range,C,getGame,validZone,validDraw,freq,totalComb,probability,odds,ticketsFor,generate,match,format,displayZones};

},"utils/statistics":function(module,exports,require){
const E=require('./engine');
// Sample windows refer only to valid stored draw records, not calendar days.
// If an appearance never occurs, return a lower bound rather than inventing a complete omission count.
function zoneStats(draws,zone,index,pad){
  const valid=draws.filter(d=>E.validZone(d.nums&&d.nums[index],zone));
  const counts=E.freq(valid,index,zone).counts;
  return E.range(zone).map(n=>{
    const first=valid.findIndex(d=>d.nums[index].includes(n)),periods=valid.length;
    const rate=periods?counts[n]/periods*100:0;
    return {n,label:String(n).padStart(pad,'0'),count:periods?counts[n]:'—',rate:periods?rate.toFixed(2)+'%':'—',width:rate,omit:periods?(first===-1?'不少于 '+periods:String(first)):'—'};
  });
}
module.exports={zoneStats};

},"api/normalize":function(module,exports,require){
const E=require('../utils/engine');
const games=require('../utils/games');
const codes={ssq:'ssq',dlt:'dlt',fc3d:'sd',pl3:'pls',pl5:'plw',qlc:'qlc',kl8:'kl8',qxc:'qxc'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function num(n){return typeof n==='number'&&Number.isSafeInteger(n)?n:typeof n==='string'&&/^\d+$/.test(n)?Number(n):NaN;}
function arr(a){return Array.isArray(a)?a.map(num):[];}
function yuan(n){const v=num(n);return Number.isSafeInteger(v)&&v>=0?v.toLocaleString('en-US')+' 元':'';}
function formatStamp(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(s)?s.slice(0,19).replace('T',' '):'';}
function normalize(code,r,stamp,source){
  if(!own(codes,code)||!r||typeof r!=='object')return null;
  let nums;
  if(['ssq','dlt','qlc'].includes(code))nums=[arr(r.front),arr(r.back)];
  else if(code==='kl8')nums=[arr(r.numbers)];
  else nums=arr(r.numbers).map(n=>[n]);
  const d={game:code,issue:typeof r.issue==='string'?r.issue:'',date:typeof r.date==='string'?r.date.slice(0,10):'',nums,source,updatedAt:formatStamp(stamp),pool:yuan(r.pool),sales:yuan(r.sales),prizes:[]};
  if(!E.validDraw(d))return null;
  const digitPrizes=['直选','组选三','组选六'];
  const uncertain3d=code==='fc3d'&&d.date>='2022-01-01'&&Array.isArray(r.prizes)&&r.prizes.every(p=>num(p&&p.count)===0);
  const seen=new Set();
  if(Array.isArray(r.prizes))d.prizes=r.prizes.slice(0,30).map(p=>{
    if(!p)return null;
    const level=num(p.level),count=num(p.count),amount=yuan(p.money);
    if(!Number.isSafeInteger(level)||level<1||level>50||seen.has(level))return null;
    seen.add(level);
    return {id:level,name:['fc3d','pl3'].includes(code)&&digitPrizes[level-1]?digitPrizes[level-1]:(level<10?'一二三四五六七八九'[level-1]+'等奖':'第'+level+'级'),count:!uncertain3d&&Number.isSafeInteger(count)&&count>=0?count:'—',amount:amount||'—'};
  }).filter(Boolean);
  return d;
}
function latest(payload,source){
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw Error('最新开奖格式错误');
  const out={};
  Object.keys(codes).forEach(code=>{const r=normalize(code,payload[codes[code]],payload.updated_at,source);if(r)out[code]=r;});
  if(!Object.keys(out).length)throw Error('没有有效开奖记录');
  return {items:out,sourceUpdated:formatStamp(payload.updated_at)};
}
function compare(a,b){
  return b.date.localeCompare(a.date)||(b.issue.length-a.issue.length)||b.issue.localeCompare(a.issue);
}
function history(code,payload,source,max=500){
  if(!own(codes,code)||!payload||!Array.isArray(payload.data)||(payload.code&&payload.code!==codes[code]))throw Error('历史开奖格式错误');
  // Order raw records first, then normalize only the recent valid window.
  const rows=payload.data.filter(r=>r&&typeof r.issue==='string'&&typeof r.date==='string').slice().sort(compare);
  const seen=new Set(),items=[];
  for(const raw of rows){
    if(seen.has(raw.issue))continue;
    const row=normalize(code,raw,payload.updated_at,source);
    if(!row)continue;
    seen.add(row.issue);items.push(row);
    if(items.length>=max)break;
  }
  if(!items.length)throw Error('没有有效历史开奖');
  return {items,sourceUpdated:formatStamp(payload.updated_at)};
}
module.exports={codes,normalize,latest,history,compare,formatStamp};

}};const cache={};function load(id){if(cache[id])return cache[id].exports;const m={exports:{}};cache[id]=m;modules[id](m,m.exports,r=>{let bits=id.split("/");bits.pop();for(const b of r.split("/")){if(b==="..")bits.pop();else if(b!==".")bits.push(b);}return load(bits.join("/"));});return m.exports;}window.core={games:load("utils/games"),E:load("utils/engine"),S:load("utils/statistics"),N:load("api/normalize")};})();