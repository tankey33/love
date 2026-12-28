'use strict';
(()=>{
 const D=window.StockLabData,$=id=>document.getElementById(id),dialog=$('trendDialog'),host=$('trendChart');
 const periods={year:'年K · 按月K汇总',month:'月K',day:'日K',hour:'60分钟K'};
 let active=null,period='day',request=0,previousFocus,observer,controller;
 function close(){if(dialog.open)dialog.close()}
 function render(rows){
  host.replaceChildren();const canvas=document.createElement('canvas');canvas.className='kline-canvas';canvas.setAttribute('aria-label','实际历史K线图，红涨绿跌');canvas.setAttribute('role','img');host.append(canvas);
  const info=document.createElement('div');info.className='kline-info';host.prepend(info);
  let selected=rows.length-1;
  function draw(){
   const w=Math.max(280,host.clientWidth-2),h=Math.max(230,Math.min(400,window.innerHeight*.43)),ratio=Math.min(3,window.devicePixelRatio||1);
   canvas.width=w*ratio;canvas.height=h*ratio;canvas.style.width='100%';canvas.style.height=h+'px';
   const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);ctx.font='11px Pixel, sans-serif';ctx.fillStyle='#a7b4b9';ctx.textBaseline='middle';
   const visible=rows.slice(-Math.max(12,Math.floor((w-62)/5))),left=8,right=w-56,top=12,bottom=h-28,ww=right-left;
   const max=Math.max(...visible.map(r=>r.high)),min=Math.min(...visible.map(r=>r.low));const pad=(max-min)*.07||max*.02,hi=max+pad,lo=Math.max(0,min-pad),Y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
   for(let i=0;i<=4;i++){const value=hi-(hi-lo)*i/4,y=Y(value);ctx.strokeStyle='#293537';ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();ctx.fillStyle='#a7b4b9';ctx.fillText(value.toFixed(value<10?3:2),right+4,y)}
   const step=ww/visible.length,bar=Math.max(1,Math.min(13,step*.65));
   visible.forEach((r,i)=>{const x=left+step*(i+.5),color=r.close>=r.open?'#f46d78':'#45c993';ctx.strokeStyle=color;ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x,Y(r.high));ctx.lineTo(x,Y(r.low));ctx.stroke();ctx.fillRect(x-bar/2,Math.min(Y(r.open),Y(r.close)),bar,Math.max(1,Math.abs(Y(r.open)-Y(r.close))))});
   ctx.fillStyle='#a7b4b9';ctx.textAlign='left';ctx.fillText(visible[0].time.slice(0,10),left,h-10);ctx.textAlign='right';ctx.fillText(visible.at(-1).time.slice(0,10),right,h-10);
   const r=rows[selected]||rows.at(-1);info.textContent=r.time+' · 开 '+r.open+' · 高 '+r.high+' · 低 '+r.low+' · 收 '+r.close;
   const j=selected-(rows.length-visible.length);if(j>=0){const x=left+step*(j+.5);ctx.setLineDash([3,3]);ctx.strokeStyle='#8fa3a8';ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();ctx.setLineDash([])}
   canvas.onpointermove=e=>{const rect=canvas.getBoundingClientRect(),x=(e.clientX-rect.left)*w/rect.width;selected=rows.length-visible.length+Math.max(0,Math.min(visible.length-1,Math.floor((x-left)/step)));draw()};
  }
  draw();observer=new ResizeObserver(()=>{if(dialog.open)draw()});observer.observe(host);
 }
 async function load(){
  if(!active)return;const id=++request;controller?.abort();controller=new AbortController();observer?.disconnect();
  host.classList.add('compact');host.textContent='正在读取历史行情…';$('trendPeriod').textContent=periods[period];$('trendStatus').textContent='加载中';
  dialog.querySelectorAll('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period===period)));
  try{const res=await fetch('/api/kline?symbol='+active.exchange.toLowerCase()+active.code+'&period='+period,{signal:controller.signal});if(!res.ok)throw Error();const b=await res.json();if(id!==request)return;if(!b.rows?.length)throw Error();
   host.classList.remove('compact');$('trendStatus').textContent=b.source+' · '+b.adjustment+' · '+b.rows.length+' 根K线';render(b.rows);
  }catch(e){if(id!==request||e.name==='AbortError')return;host.classList.add('compact');host.textContent='该周期行情暂不可用';$('trendStatus').textContent='行情源未返回数据，请稍后重试或查看原站。'}
 }
 function open(c,button){active=c;period='day';previousFocus=button;$('trendCode').textContent=c.exchange+' '+c.code;$('trendName').textContent=c.name+' · 股价走势';$('trendTV').href='https://www.tradingview.com/symbols/'+(c.exchange==='SH'?'SSE':c.exchange==='BJ'?'BSE':'SZSE')+'-'+c.code+'/';$('trendEM').href='https://quote.eastmoney.com/'+c.exchange.toLowerCase()+c.code+'.html';if(!dialog.open)dialog.showModal();load();$('trendClose').focus()}
 $('cards').addEventListener('click',e=>{const b=e.target.closest('[data-chart]');if(b){const c=D.companies.find(x=>x.code===b.dataset.chart);if(c)open(c,b)}});
 dialog.querySelector('.trend-controls').addEventListener('click',e=>{const b=e.target.closest('[data-period]');if(b&&periods[b.dataset.period]){period=b.dataset.period;load()}});
 $('trendClose').addEventListener('click',close);dialog.addEventListener('click',e=>{if(e.target===dialog)close()});dialog.addEventListener('close',()=>{request++;controller?.abort();observer?.disconnect();host.replaceChildren();active=null;previousFocus?.focus()});
})();
