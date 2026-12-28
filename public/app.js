'use strict';
(() => {
 const D=window.StockLabData,E=window.StockLabEngine;
 const $=s=>document.querySelector(s);
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const read=()=>{try{const v=JSON.parse(localStorage.getItem('a-lab-filters'));return Object.fromEntries(Object.keys(E.defaults).map(k=>[k,['min','max','luckyDigits','luckyWords'].includes(k)?(typeof v?.[k]==='string'?v[k]:E.defaults[k]):Object.hasOwn(E.options[k].items,v?.[k])?v[k]:E.defaults[k]]))}catch{return {...E.defaults}}};
 let state=read(),wish='',results=[],ready=false,timer,toastTimer,quotes={},quoteStatus='waiting';
 const price=c=>quotes[c.code]?('¥'+quotes[c.code].price.toFixed(c.type==='etf'?3:2)):'待获取';
 const quoteText=c=>quotes[c.code]?(quotes[c.code].time||'报价时间未提供')+' · '+quotes[c.code].source:'暂无可核对行情';
 const labels={1:'常规',3:'重点',5:'优先'};
 function persist(){try{localStorage.setItem('a-lab-filters',JSON.stringify(state))}catch{}}
 function refreshFilters(){
  $('#filters').innerHTML=Object.entries(E.options).map(([key,group])=>'<fieldset class="filter '+key+'"><legend>'+esc(group.name)+'</legend><p>'+esc(group.hint)+'</p><div class="choices">'+Object.entries(group.items).map(([val,label])=>'<label class="choice"><input type="radio" name="'+key+'" value="'+val+'" '+(state[key]===val?'checked':'')+'><span>'+esc(label)+'</span></label>').join('')+'</div>'+(key==='price'?'<div class="custom-range" '+(state.price==='custom'?'':'hidden')+'><label>最低<input name="min" type="number" min="0" step="0.001" inputmode="decimal" placeholder="不限" value="'+esc(state.min)+'"></label><span>—</span><label>最高<input name="max" type="number" min="0" step="0.001" inputmode="decimal" placeholder="不限" value="'+esc(state.max)+'"></label></div>':'')+(key==='fortune'?'<div class="lucky-inputs"><label>吉利数字<input name="luckyDigits" value="'+esc(state.luckyDigits)+'" maxlength="48" placeholder="如 6 8 9 168" inputmode="text"></label><label>吉利词<input name="luckyWords" value="'+esc(state.luckyWords)+'" maxlength="60" placeholder="如 龙 华 国 新能源"></label><small>空格或逗号分隔 · 自定义偏好只增加抽中权重</small></div>':'')+'</fieldset>').join('');
 }
 function showToast(message){const toast=$('#toast');toast.textContent=message;toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),2400)}
 function count(){const day=E.quoteDay(quotes);let up=0,down=0,covered=0;for(const c of D.companies){if(c.type!=='stock'||['retired','unverified'].includes(c.status))continue;const q=quotes[c.code];if(!day||String(q?.time||'').slice(0,10)!==day||!Number.isFinite(q.change))continue;covered++;const v=E.limitState(c,q,day);if(v==='up')up++;if(v==='down')down++}$('#limitUpCount').textContent=covered?up:'—';$('#limitDownCount').textContent=covered?down:'—';$('#limitCoverage').textContent=covered?day+' · 已覆盖 '+covered+' 只个股 · 估算':'暂无有效行情';const n=E.match(state,quotes).length;$('#match').textContent=n+' 只';$('#matchHero').textContent=n;$('#fortuneNote').textContent=state.fortune==='none'?'玄学加权未启用':E.options.fortune.items[state.fortune]+' · 仅娱乐';$('#generate').disabled=n===0;$('#reroll').disabled=n===0;$('#ticketOpen').disabled=!results.length;return n}
 function empty(noMatch=false){
  results=[];ready=false;$('#ticketOpen').disabled=true;$('#resultStatus').textContent=!E.valid(state)?'自定义价格上限必须不小于下限，且不得为负数。':noMatch?'当前组合无匹配；价格未知标的不参加价格筛选。':'条件已更新，点击生成查看研究候选。';
  $('#cards').innerHTML='<div class="empty"><span class="empty-icon" aria-hidden="true">▦</span><h3>'+(noMatch?'没有符合条件的标的':'等待生成研究候选')+'</h3><p>'+(noMatch?'尝试选择价格不限或放宽其他条件。':'每组条件取交集，按所选数量随机抽取标的。')+'</p>'+(noMatch?'<button class="button secondary" id="emptyReset">重置筛选</button>':'')+'</div>';
  $('#emptyReset')?.addEventListener('click',reset);
 }
 function companyCard(c){
  const risk=D.profile(c),fortune=E.fortuneLabel(c,state.fortune,E.dailyKey(),state),tags=[...c.logic.map(t=>D.lines[t]),...c.style.map(t=>D.styles[t])];
  const change=quotes[c.code]?.change,changeHTML=Number.isFinite(change)?'<span class="change '+(change>0?'up':change<0?'down':'flat')+'">'+(change>0?'+':'')+change.toFixed(2)+'%</span>':'';
  const riskHTML='<div class="market-radar" data-risk="'+esc(c.exchange.toLowerCase()+c.code)+'"></div>';
  return '<article class="stock-card" data-stock="'+esc(c.code)+'"><div class="card-top"><div><span class="code">'+esc(c.exchange)+' '+esc(c.code)+' · '+(c.type==='etf'?'ETF':'个股')+'</span><h3>'+esc(c.name)+'</h3></div>'+(c.industry&&c.industry!=='行业待核验'?'<span class="sector-tag">'+esc(c.industry)+'</span>':'')+'</div>'+(quotes[c.code]?'<div class="quote-block"><strong>'+esc(price(c))+'</strong>'+changeHTML+'<span>'+esc(quoteText(c))+'</span></div>':'')+'<p class="desc">'+esc(c.desc)+'</p>'+(tags.length?'<div class="tags">'+tags.filter(Boolean).map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>':'')+riskHTML+'<div class="study"><strong>研究看点</strong><p>'+esc(c.study)+'</p></div>'+(fortune?'<div class="fortune-tag">✧ '+esc(fortune)+'</div>':'')+'<button class="button trend-action" data-chart="'+esc(c.code)+'">查看股价走势 · 年 / 月 / 日 / 时</button><div class="stock-actions"><a class="button source" href="'+esc(c.source)+'" target="_blank" rel="noopener noreferrer">查看公开资料</a><button class="button secondary copy" data-copy="'+esc(c.code)+'">复制代码</button></div></article>';
 }
 function drawRadar(canvas,values,axes){
  const w=340,h=239,ratio=Math.max(2,Math.min(3,window.devicePixelRatio||1));canvas.width=w*ratio;canvas.height=h*ratio;
  const ctx=canvas.getContext('2d');if(!ctx)return;ctx.scale(ratio,ratio);
  const cx=170,cy=119,R=75;
  const pt=(i,r)=>{const a=-Math.PI/2+i*Math.PI/3;return [cx+Math.cos(a)*r,cy+Math.sin(a)*r]};
  const poly=(radii)=>{ctx.beginPath();radii.forEach((r,i)=>{const [x,y]=pt(i,r);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath()};
  for(const n of [1,2,3,4,5]){poly(Array(6).fill(R*n/5));ctx.strokeStyle=n===5?'#56546d':'#34364b';ctx.lineWidth=n===5?1.35:1;ctx.stroke()}
  for(let i=0;i<6;i++){const [x,y]=pt(i,R);ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.strokeStyle='#42445a';ctx.lineWidth=1;ctx.stroke()}
  poly(values.map(n=>R*n/5));ctx.fillStyle='rgba(239,147,162,.23)';ctx.fill();ctx.strokeStyle='#f1a0ac';ctx.lineWidth=2;ctx.stroke();
  values.forEach((n,i)=>{const [x,y]=pt(i,R*n/5);ctx.fillStyle='#ffd4d9';ctx.fillRect(x-3,y-3,6,6);ctx.strokeStyle='#ec8d9c';ctx.lineWidth=1;ctx.strokeRect(x-3,y-3,6,6)});
  axes.forEach((label,i)=>{
   const [x,y]=pt(i,100);ctx.textAlign=i===0||i===3?'center':i<3?'left':'right';
   const lx=i===0||i===3?x:i<3?x-4:x+4,ly=i===0?16:i===3?213:y-3;
   ctx.font='14px Pixel, sans-serif';ctx.fillStyle='#d5d2e5';ctx.textBaseline='middle';ctx.fillText(label,lx,ly);
   ctx.font='12px Pixel, monospace';ctx.fillStyle=values[i]===5?'#f4a3af':values[i]===3?'#e7cd8b':'#96c8b1';ctx.fillText(labels[values[i]]+' '+values[i],lx,ly+15);
  });
 }
 const riskCache=new Map(),riskPending=new Map();
 function drawAll(){
  document.querySelectorAll('[data-risk]').forEach(async host=>{
   const symbol=host.dataset.risk;
   if(host.dataset.loaded)return;host.dataset.loaded='1';
   let p=riskCache.get(symbol);
   if(!p){if(!riskPending.has(symbol))riskPending.set(symbol,fetch('/api/risk?symbol='+encodeURIComponent(symbol)).then(r=>r.ok?r.json():null).catch(()=>null).finally(()=>riskPending.delete(symbol)));p=await riskPending.get(symbol);if(p?.v?.length===6)riskCache.set(symbol,p)}
   if(!host.isConnected)return;
   if(!p||!Array.isArray(p.axes)||p.axes.length!==6||!Array.isArray(p.v)||p.v.length!==6||!p.v.every(v=>Number.isFinite(v)&&v>=0&&v<=100)){host.remove();return}
   const pt=(i,r)=>[170+Math.sin(i*Math.PI/3)*r,120-Math.cos(i*Math.PI/3)*r],poly=rs=>rs.map((r,i)=>pt(i,r).join(',')).join(' ');
   const rings=[.2,.4,.6,.8,1].map(r=>'<polygon points="'+poly(Array(6).fill(r*68))+'" fill="none" stroke="#55566b"/>').join('');
   const axes=p.axes.map((label,i)=>{const [x,y]=pt(i,68),[lx,ly]=pt(i,94);return '<line x1="170" y1="120" x2="'+x+'" y2="'+y+'" stroke="#55566b"/><text x="'+lx+'" y="'+ly+'" text-anchor="middle" fill="#d5d2e5" font-size="11">'+esc(label)+'</text><text x="'+lx+'" y="'+(ly+14)+'" text-anchor="middle" fill="#f1a0ac" font-size="11">'+p.v[i]+'</text>'}).join('');
   host.innerHTML='<div class="radar-frame"><div class="radar-head"><h4>六维行情风险</h4><span>0–100 · 越高越需关注</span></div><svg viewBox="0 0 340 240" width="100%" role="img" aria-label="六维行情风险雷达图">'+rings+axes+'<polygon points="'+poly(p.v.map(v=>v*.68))+'" fill="#ef93a2" fill-opacity=".25" stroke="#f1a0ac" stroke-width="2"/></svg><small>行情来源：'+esc(p.source)+' · '+esc(p.asOf)+'</small><details><summary>计算口径</summary><p>'+esc(p.why)+'</p></details></div>';
  });
 }
 function refreshWish(){wish=E.nextWish(wish);$('#wishText').textContent=wish}
 function renderResults(){
  results=E.generate(state,quotes);ready=true;const n=E.match(state,quotes).length;
  $('#resultStatus').textContent='匹配 '+n+' 只，展示 '+results.length+' 只 · '+(state.fortune==='none'?'随机顺序':E.options.fortune.items[state.fortune]+' · 加权随机');
  if(!results.length){empty(true);return}
  $('#cards').innerHTML=results.map(companyCard).join('');drawAll();
  if(document.fonts?.ready)document.fonts.ready.then(drawAll);
  refreshWish();$('#ticketOpen').disabled=false;loadResultQuotes(results);
 }
 function generate(scroll=false){
  clearTimeout(timer);
  if(!count()){empty(true);return}
  $('#generate').disabled=true;$('#reroll').disabled=true;$('#generate').classList.add('spinning');$('#generate').innerHTML='<span class="slot-icon" aria-hidden="true">◆</span> 匹配样本中';
  timer=setTimeout(()=>{try{renderResults();if(scroll&&window.innerWidth<760)$('#results').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'})}finally{$('#generate').classList.remove('spinning');$('#generate').innerHTML='<span class="slot-icon" aria-hidden="true">◆</span> 生成研究候选';count()}},matchMedia('(prefers-reduced-motion:reduce)').matches?0:230);
 }
 function reset(){clearTimeout(timer);state={...E.defaults};persist();refreshFilters();$('#generate').classList.remove('spinning');$('#generate').innerHTML='<span class="slot-icon" aria-hidden="true">◆</span> 生成研究候选';count();renderResults()}
 $('#sampleCount').textContent=D.companies.length;$('#asOf').textContent=D.asOf;
 refreshFilters();count();
 $('#filters').addEventListener('change',event=>{const {name,value}=event.target;if(['min','max','luckyDigits','luckyWords'].includes(name)){state[name]=value;if(name.startsWith('lucky')){state.fortune='custom';$('#filters input[name=fortune][value=custom]').checked=true}}else if(E.options[name]?.items[value]){state[name]=value}else{return} if(name==='price')$('#filters .custom-range').hidden=state.price!=='custom';clearTimeout(timer);persist();$('#generate').classList.remove('spinning');$('#generate').innerHTML='<span class="slot-icon" aria-hidden="true">◆</span> 生成研究候选';empty(count()===0)});
 $('#filters').addEventListener('submit',e=>{e.preventDefault();generate(true)});
 $('#generate').addEventListener('click',()=>generate(true));$('#reroll').addEventListener('click',()=>generate(false));$('#reset').addEventListener('click',reset);
 $('#cards').addEventListener('click',async e=>{const btn=e.target.closest('[data-copy]');if(!btn)return;const code=btn.dataset.copy;try{await navigator.clipboard.writeText(code);showToast('已复制 '+code)}catch{const area=document.createElement('textarea');area.value=code;area.style.cssText='position:fixed;opacity:0;pointer-events:none';document.body.append(area);area.select();try{showToast(document.execCommand('copy')?'已复制 '+code:'证券代码：'+code)}catch{showToast('证券代码：'+code)}finally{area.remove();btn.focus()}}});
 window.StockLabApp={getResults:()=>results.slice(),getQuotes:()=>({...quotes}),getWish:()=>wish,getState:()=>({...state}),showToast};

 let syncing=false;
 function stats(storage){$('#sampleCount').textContent=D.companies.filter(c=>!['retired','unverified'].includes(c.status)).length;$('#asOf').textContent=D.asOf;$('#dbState').textContent=storage==='D1'?'全市场代码库 · D1':'全市场代码快照';count()}
 function applyRecords(records){D.hydrate(records);for(const c of D.companies)if(c.quote)quotes[c.code]=c.quote}
 async function loadUniverse(){try{const r=await fetch('/api/universe');if(!r.ok)throw Error();const body=await r.json();if(!Array.isArray(body.records)||body.records.length<5000)throw Error();applyRecords(body.records);stats(body.storage);if(body.asOf)$('#asOf').textContent=body.asOf;return body.storage}catch{const r=await fetch('/universe.json');if(!r.ok)throw Error();applyRecords(await r.json());stats('snapshot');return 'snapshot'}}
 async function loadResultQuotes(list){
  if(!list.length)return;
  try{const res=await fetch('/api/quotes?symbols='+encodeURIComponent(list.map(c=>c.exchange.toLowerCase()+c.code).join(',')));if(!res.ok)return;const b=await res.json();Object.assign(quotes,b.quotes);if(!syncing)$('#quoteState').textContent='已有报价 '+Object.keys(quotes).length+' 只 · 可能延迟';if(results.length&&results.every(c=>list.some(x=>x.code===c.code))){$('#cards').innerHTML=results.map(companyCard).join('');drawAll();count()}}catch{}
 }
 async function syncMarket(){
  if(syncing)return;syncing=true;const btn=$('#quoteRefresh');btn.disabled=true;
  let total=0,seen=new Set(),ok=true;
  try{
   for(const scope of ['stocks','etf']){
    let previousCount=0;
    for(let page=1;page<=100;page++){
     $('#quoteState').textContent='同步'+(scope==='stocks'?'A股':'ETF')+' · 第 '+page+' 页';
     const r=await fetch('/api/sync?scope='+scope+'&page='+page);if(!r.ok)throw Error();const b=await r.json();if(!b.received)throw Error();
     for(const row of b.records){const [code,name,exchange,type,industry,price,change,time]=row;seen.add(code);if(Number.isFinite(price)&&price>0)quotes[code]={price,time,source:'东方财富',change}}
     total+=b.received;previousCount+=b.received;if(previousCount>=b.total)break;if(page===100)ok=false;
    }
   }
  }catch{ok=false}
  finally{
   try{await loadUniverse()}catch{}
   $('#quoteState').textContent=(ok?'行情列表已更新':total?'部分行情已更新 · 数据源中断':'行情源暂不可用')+' · 已有报价 '+Object.keys(quotes).length+' 只';syncing=false;btn.disabled=false;count();
   if(state.price!=='all'||state.limit!=='all'){if(count())renderResults();else empty(true)}else if(!results.length&&count())renderResults();else if(results.length){$('#cards').innerHTML=results.map(companyCard).join('');drawAll()}
  }
 }
 $('#quoteRefresh').addEventListener('click',syncMarket);
 $('#filters').addEventListener('input',e=>{if(['luckyDigits','luckyWords'].includes(e.target.name)){state[e.target.name]=e.target.value;state.fortune='custom';$('#filters input[name=fortune][value=custom]').checked=true;persist();count()}});
 refreshWish();$('#generate').disabled=true;$('#reroll').disabled=true;$('#quoteState').textContent='正在加载全市场标的库…';
 loadUniverse().then(storage=>{if(count())renderResults();else empty(true);$('#quoteState').textContent='已有报价 '+Object.keys(quotes).length+' 只 · 可更新全市场行情';if(storage==='D1'&&Object.keys(quotes).length<100)syncMarket()}).catch(()=>{stats('snapshot');$('#quoteState').textContent='全市场数据暂不可用 · 使用精选样本';if(count())renderResults();else empty(true)});
})(); 
