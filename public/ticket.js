'use strict';
(()=>{
 const $=id=>document.getElementById(id), dialog=$('ticketDialog'), canvas=$('ticketCanvas'),ctx=canvas.getContext('2d'),A=window.StockLabApp,D=window.StockLabData,E=window.StockLabEngine;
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
 function open(){const rows=A.getResults();if(!rows.length)return;snapshot={rows,quotes:A.getQuotes(),wish:A.getWish(),state:A.getState(),time:fmtDate()};draw();dialog.showModal();if(document.fonts?.ready)document.fonts.ready.then(()=>{if(dialog.open)draw()})}
 $('ticketOpen').addEventListener('click',open);$('ticketClose').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 function save(){const a=document.createElement('a');a.href=imageData;a.download='大A研选机台-研究小票.png';a.click()}
 $('ticketSave').addEventListener('click',save);$('ticketPrint').addEventListener('click',()=>window.print());
 $('ticketShare').addEventListener('click',async()=>{try{const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));const file=new File([blob],'大A研究小票.png',{type:'image/png'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'大A研究小票'});return}save();A.showToast('已进入图片保存，请从相册分享')}catch(e){if(e.name!=='AbortError'){save();A.showToast('请保存图片后分享')}}});
})();
