'use strict';
(()=>{
 const $=id=>document.getElementById(id), dialog=$('ticketDialog'), canvas=$('ticketCanvas'),ctx=canvas.getContext('2d'),A=window.StockLabApp,D=window.StockLabData,E=window.StockLabEngine;

function thermalFeed(paper,animate=true){const host=paper.parentElement;host.classList.add('thermal-feed');paper.classList.add('thermal-paper');host.classList.remove('thermal-running');if(!animate)return;void host.offsetWidth;host.classList.add('thermal-running');paper.addEventListener('animationend',function end(e){if(e.animationName==='thermal-feed-in'){host.classList.remove('thermal-running');paper.removeEventListener('animationend',end)} });}
const thermalStyle=document.createElement('style');thermalStyle.textContent=".thermal-feed{position:relative;perspective:650px;isolation:isolate;overflow:hidden;display:flex;justify-content:center;align-items:flex-start}.thermal-feed>.thermal-paper{transform-origin:50% 0;backface-visibility:hidden;animation:none!important}.thermal-feed.thermal-running>.thermal-paper{animation:thermal-feed-in 1.8s cubic-bezier(.22,.65,.35,1) both!important}.thermal-feed.thermal-running:after{content:\"\";position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,#0005,transparent 12%,transparent 78%,#0002 94%,#fff2);animation:thermal-shade 1.8s ease-out both;z-index:2}.thermal-printer{position:relative;z-index:3;width:min(100%,340px);height:24px;margin:0 auto;background:linear-gradient(#45484b,#24272a);border:2px solid #101214;border-radius:5px 5px 2px 2px;box-shadow:0 3px 5px #0006}.thermal-printer:after{content:\"\";position:absolute;left:6%;right:6%;bottom:4px;height:6px;background:#090a0b;border-radius:2px;box-shadow:0 1px #777}.ticket-preview.thermal-feed{padding-top:0;margin-top:0}@keyframes thermal-feed-in{0%{clip-path:inset(0 0 100% 0);transform:rotateX(-32deg) scaleY(.76);filter:brightness(.75)}30%{clip-path:inset(0 0 68% 0);transform:rotateX(-22deg) scaleY(.87);filter:brightness(.91)}75%{clip-path:inset(0 0 14% 0);transform:rotateX(-10deg) scaleY(.97);filter:brightness(.98)}100%{clip-path:inset(0);transform:none;filter:none}}@keyframes thermal-shade{0%,100%{opacity:0}25%,70%{opacity:.65}}@media(prefers-reduced-motion:reduce){.thermal-feed.thermal-running>.thermal-paper,.thermal-feed.thermal-running:after{animation:none!important}}@media print{.thermal-printer{display:none!important}}";document.head.append(thermalStyle);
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
