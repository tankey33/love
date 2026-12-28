'use strict';
(()=>{
 const $=id=>document.getElementById(id), dialog=$('ticketDialog'), canvas=$('ticketCanvas'),ctx=canvas.getContext('2d'),A=window.StockLabApp,D=window.StockLabData,E=window.StockLabEngine;

const thermalRuns=new WeakMap();
function thermalFeed(paper,animate=true,source=paper){
 const host=paper.parentElement;thermalRuns.get(host)?.();host.classList.add('thermal-feed');paper.classList.add('thermal-paper');
 if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const w=paper.getBoundingClientRect().width||Math.min(host.clientWidth,320), sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;
 if(!w||!sw||!sh)return;
 const h=w*sh/sw,dpr=Math.min(devicePixelRatio||1,2),view=document.createElement('canvas');view.className='thermal-curve';view.width=Math.ceil(w*dpr);view.height=Math.ceil(h*dpr);view.style.width=w+'px';view.style.height='0px';view.setAttribute('aria-hidden','true');
 const ctx=view.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);host.append(view);paper.classList.add('thermal-hidden');
 let frame=0,start=null,ended=false;const cleanup=()=>{cancelAnimationFrame(frame);view.remove();paper.classList.remove('thermal-hidden');thermalRuns.delete(host)};thermalRuns.set(host,cleanup);
 const radius=Math.min(95,w*.29),curl=Math.min(h*.38,radius*1.22),duration=Math.max(1600,Math.min(4200,h*5));
 function tick(now){if(!host.isConnected){cleanup();return}if(start===null)start=now;const t=Math.min(1,(now-start)/duration),len=h*t;let y=0;
 ctx.clearRect(0,0,w,h);
 for(let s=0;s<len;s+=1.5){const ds=Math.min(1.5,len-s),a=Math.max(0,(s-(len-curl))/curl)*1.12,dy=ds*Math.cos(a),depth=radius*(1-Math.cos(a)),scale=1/(1+depth/500),ww=w*scale,x=(w-ww)/2;
 ctx.drawImage(source,0,s/h*sh,sw,ds/h*sh,x,y,ww,dy+.55);
 ctx.fillStyle='rgba(0,0,0,'+(Math.sin(a)*.24)+')';if(a>0){ctx.globalCompositeOperation='source-atop';ctx.fillRect(x,y,ww,dy+.55);ctx.globalCompositeOperation='source-over'}y+=dy;
 }
 view.style.height=h+'px';view.style.clipPath='inset(0 0 '+Math.max(0,h-y-1)+'px 0)';view.style.marginBottom=-Math.max(0,h-y)+'px';
 if(t<1)frame=requestAnimationFrame(tick);else{ended=true;view.style.cursor='pointer';view.title='点击查看平整票面';view.onclick=cleanup;paper.classList.add('thermal-hidden');}
 }
 frame=requestAnimationFrame(tick);
}
const thermalStyle=document.createElement('style');thermalStyle.textContent='.thermal-feed{position:relative;display:flex;justify-content:center;align-items:flex-start;overflow:hidden;isolation:isolate}.thermal-feed>.thermal-paper{animation:none!important;transform:none!important}.thermal-feed>.thermal-hidden{position:absolute!important;visibility:hidden!important;pointer-events:none!important}.thermal-curve{display:block;flex:none;max-width:100%;margin:0 auto;filter:drop-shadow(0 4px 3px #0004)}.thermal-printer{position:relative;z-index:3;width:min(100%,340px);height:24px;margin:0 auto;background:linear-gradient(#45484b,#24272a);border:2px solid #101214;border-radius:5px 5px 2px 2px}.thermal-printer:after{content:"";position:absolute;left:6%;right:6%;bottom:4px;height:6px;background:#090a0b;border-radius:2px}.ticket-preview.thermal-feed{padding-top:0;margin-top:0}@media print{.thermal-printer,.thermal-curve{display:none!important}.thermal-feed>.thermal-hidden{position:static!important;visibility:visible!important}}';document.head.append(thermalStyle);
 let imageData='',snapshot=null;
 const fmtDate=()=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date());
 function draw(){
  const {rows,quotes,wish,state,time}=snapshot,w=624,margin=42;
  const h=365+rows.length*174+132;canvas.width=w;canvas.height=h;
  ctx.fillStyle='#fffdf5';ctx.beginPath();ctx.moveTo(0,12);for(let x=0;x<w;x+=16){ctx.lineTo(x+8,0);ctx.lineTo(x+16,12)}ctx.lineTo(w,h-12);for(let x=w;x>0;x-=16){ctx.lineTo(x-8,h);ctx.lineTo(x-16,h-12)}ctx.closePath();ctx.fill();
  ctx.fillStyle='#181721';ctx.textBaseline='top';const line=(str,x,y,size=25,align='left')=>{ctx.font=size+'px Pixel, monospace';ctx.textAlign=align;ctx.fillText(str,x,y,w-margin*2)};
  const dash=y=>{ctx.strokeStyle='#5a5553';ctx.setLineDash([8,7]);ctx.beginPath();ctx.moveTo(margin,y);ctx.lineTo(w-margin,y);ctx.stroke();ctx.setLineDash([])};
  line('大A研选机台',w/2,42,38,'center');line('A-SHARE · PIXEL RESEARCH',w/2,91,20,'center');
  line('非交易凭证 · 研究记录',w/2,134,25,'center');dash(180);
  line('生成时间（北京时间）',margin,204,22);line(time,margin,235,24);
  const t=E.options.type.items[state.type],s=E.options.sector.items[state.sector];
  line('类型：'+t+' / 赛道：'+s,margin,278,24);
  let range=E.options.price.items[state.price];if(state.price==='custom')range=(state.min||'0')+'—'+(state.max||'不限')+' 元';
  line('价格：'+range+' / '+E.options.fortune.items[state.fortune],margin,312,23);dash(347);
  rows.forEach((c,i)=>{let y=367+i*174;const q=quotes[c.code];line((c.type==='etf'?'ETF':'个股')+' '+c.exchange+' '+c.code,margin,y,23);line(c.name,margin,y+35,31);line(q?'¥'+q.price.toFixed(c.type==='etf'?3:2):'价格待获取',w-margin,y+35,29,'right');line(q?(q.time||'报价时间未提供')+' · '+q.source:'暂无可核对报价',margin,y+84,22);line(c.industry,margin,y+118,22);dash(y+155)});
  const bottom=366+rows.length*174;
  line(wish,w/2,bottom+7,23,'center');line('价格可能延迟 · 不是买卖建议',w/2,bottom+46,22,'center');line('幸运不代替研究',w/2,bottom+80,20,'center');
  const printCss=document.getElementById('receiptPageSize')||Object.assign(document.createElement('style'),{id:'receiptPageSize'});printCss.textContent='@page { size: 80mm '+(h/w*80).toFixed(2)+'mm; margin:0; }';document.head.append(printCss);imageData=canvas.toDataURL('image/png');const img=new Image();img.alt='研究小票';img.src=imageData;$('printArea').replaceChildren(img);
 }
 function open(){const rows=A.getResults();if(!rows.length)return;snapshot={rows,quotes:A.getQuotes(),wish:A.getWish(),state:A.getState(),time:fmtDate()};draw();dialog.showModal();const host=canvas.parentElement;if(!host.previousElementSibling?.classList.contains('thermal-printer')){const slot=document.createElement('div');slot.className='thermal-printer';slot.setAttribute('aria-hidden','true');host.before(slot)}host.scrollTop=0;thermalFeed(canvas);if(document.fonts?.ready)document.fonts.ready.then(()=>{if(dialog.open)draw()})}
 $('ticketOpen').addEventListener('click',open);$('ticketClose').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 function save(){const a=document.createElement('a');a.href=imageData;a.download='大A研选机台-研究小票.png';a.click()}
 $('ticketSave').addEventListener('click',save);$('ticketPrint').addEventListener('click',()=>window.print());
 $('ticketShare').addEventListener('click',async()=>{try{const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));const file=new File([blob],'大A研究小票.png',{type:'image/png'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'大A研究小票'});return}save();A.showToast('已进入图片保存，请从相册分享')}catch(e){if(e.name!=='AbortError'){save();A.showToast('请保存图片后分享')}}});
})();

;(()=>{const s=document.createElement('style');s.textContent=".thermal-printer{z-index:1!important}.thermal-printer+.thermal-feed{z-index:2;margin-top:-9px!important;background:transparent;padding-top:0!important}.thermal-printer+.thermal-feed:before{content:\"\";position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(#0009,transparent);z-index:4;pointer-events:none}";document.head.append(s)})();
