'use strict';
(()=>{
 const $=id=>document.getElementById(id), dialog=$('ticketDialog'), paper=$('ticketImg'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),A=window.StockLabApp,D=window.StockLabData,E=window.StockLabEngine;

const thermalRuns=new WeakMap();
function thermalFeed(paper,animate=true,source=paper){
 const host=paper.parentElement;thermalRuns.get(host)?.();host.classList.add('thermal-feed');paper.classList.add('thermal-paper');
 if(!animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const w=paper.getBoundingClientRect().width||Math.min(host.clientWidth,320), sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;
 if(!w||!sw||!sh)return;
 const h=w*sh/sw,dpr=Math.min(devicePixelRatio||1,2),view=document.createElement('canvas');view.className='thermal-curve';view.width=Math.ceil(w*dpr);view.height=Math.ceil(h*dpr);view.style.width=w+'px';view.style.height='0px';view.setAttribute('aria-hidden','true');
 const ctx=view.getContext('2d');if(!ctx)return;ctx.scale(dpr,dpr);host.append(view);paper.classList.add('thermal-hidden');
 let frame=0,start=null;const cleanup=()=>{cancelAnimationFrame(frame);view.remove();paper.classList.remove('thermal-hidden');thermalRuns.delete(host)};thermalRuns.set(host,cleanup);
 const radius=Math.min(95,w*.29),curl=Math.min(h*.38,radius*1.22),duration=Math.max(1600,Math.min(4200,h*5));
 function tick(now){if(!host.isConnected){cleanup();return}if(start===null)start=now;const elapsed=now-start,t=Math.min(1,elapsed/duration),len=h*t,unroll=Math.min(1,Math.max(0,(elapsed-duration)/320)),bend=1-unroll*unroll*(3-2*unroll);let y=0;
 ctx.clearRect(0,0,w,h);
 for(let s=0;s<len;s+=1.5){const ds=Math.min(1.5,len-s),a=Math.max(0,(s-(len-curl))/curl)*1.12*bend,dy=ds*Math.cos(a),depth=radius*(1-Math.cos(a)),scale=1/(1+depth/500),ww=w*scale,x=(w-ww)/2;
 ctx.drawImage(source,0,s/h*sh,sw,ds/h*sh,x,y,ww,dy+.55);
 ctx.fillStyle='rgba(0,0,0,'+(Math.sin(a)*.24)+')';if(a>0){ctx.globalCompositeOperation='source-atop';ctx.fillRect(x,y,ww,dy+.55);ctx.globalCompositeOperation='source-over'}y+=dy;
 }
 view.style.height=h+'px';view.style.clipPath='inset(0 0 '+Math.max(0,h-y-1)+'px 0)';view.style.marginBottom=-Math.max(0,h-y)+'px';
 if(unroll<1)frame=requestAnimationFrame(tick);else cleanup();
 }
 frame=requestAnimationFrame(tick);
}
const thermalStyle=document.createElement('style');thermalStyle.textContent='.thermal-feed{position:relative;display:flex;justify-content:center;align-items:flex-start;overflow:hidden;isolation:isolate}.thermal-feed>.thermal-paper{animation:none!important;transform:none!important}.thermal-feed>.thermal-hidden{position:absolute!important;visibility:hidden!important;pointer-events:none!important}.thermal-curve{display:block;flex:none;max-width:100%;margin:0 auto;filter:drop-shadow(0 4px 3px #0004)}.thermal-printer{position:relative;z-index:3;width:min(100%,340px);height:24px;margin:0 auto;background:linear-gradient(#45484b,#24272a);border:2px solid #101214;border-radius:5px 5px 2px 2px}.thermal-printer:after{content:"";position:absolute;left:6%;right:6%;bottom:4px;height:6px;background:#090a0b;border-radius:2px}.ticket-preview.thermal-feed{padding-top:0;margin-top:0;overflow:auto}@media print{.thermal-printer,.thermal-curve{display:none!important}.thermal-feed>.thermal-hidden{position:static!important;visibility:visible!important}}';document.head.append(thermalStyle);
 const CRC=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc32(a){let v=0xffffffff;for(const x of a)v=CRC[(v^x)&255]^(v>>>8);return (v^0xffffffff)>>>0}
const rawBlob=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('无法生成PNG')),'image/png'));
async function blobOf(c){const raw=new Uint8Array(await (await rawBlob(c)).arrayBuffer()),out=[raw.slice(0,8)];let inserted=false;for(let i=8;i+12<=raw.length;){const dv=new DataView(raw.buffer,raw.byteOffset+i),len=dv.getUint32(0),type=String.fromCharCode(...raw.slice(i+4,i+8));const end=i+12+len;if(end>raw.length)throw Error('PNG 数据无效');if(type!=='pHYs')out.push(raw.slice(i,end));if(type==='IHDR'&&!inserted){const b=new Uint8Array(21),v=new DataView(b.buffer);v.setUint32(0,9);b.set([112,72,89,115],4);v.setUint32(8,11811);v.setUint32(12,11811);b[16]=1;v.setUint32(17,crc32(b.slice(4,17)));out.push(b);inserted=true}i=end}return new Blob(out,{type:'image/png'})}


 let imageData='',snapshot=null,prepared=null,session=0;
 const isMobile=()=>/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches;
 const inWeChat=()=>/MicroMessenger/i.test(navigator.userAgent);
 const isAppleMobile=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(/Macintosh/i.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
 const canShareFile=f=>{try{return !!f&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[f]})}catch{return false}};
 const msg=text=>{$('ticketStatus').textContent=text};
 const enable=ready=>{$('ticketSave').disabled=!ready;$('ticketShare').disabled=!ready};
 const fmtDate=()=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date());
 function draw(){
  const {rows,quotes,wish,state,time}=snapshot,w=624,margin=42;
  const h=365+rows.length*174+132;canvas.width=Math.round(80/25.4*300);canvas.height=Math.round(h/w*canvas.width);ctx.scale(canvas.width/w,canvas.height/h);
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
 async function open(){
  const rows=A.getResults();if(!rows.length)return;
  const sid=++session;prepared=null;enable(false);
  $('ticketShare').hidden=!isMobile();msg('正在生成图片…');
  thermalRuns.get(paper.parentElement)?.();
  paper.removeAttribute('src');paper.alt='正在生成研究小票';
  snapshot={rows,quotes:A.getQuotes(),wish:A.getWish(),state:A.getState(),time:fmtDate()};
  dialog.showModal();const host=paper.parentElement;
  if(!host.previousElementSibling?.classList.contains('thermal-printer')){const slot=document.createElement('div');slot.className='thermal-printer';slot.setAttribute('aria-hidden','true');host.before(slot)}
  host.scrollTop=0;
  try{
   if(document.fonts?.ready)await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1200))]);
   if(!dialog.open||sid!==session)return;
   draw();paper.width=canvas.width;paper.height=canvas.height;paper.src=imageData;paper.alt='研究小票，非交易凭证';thermalFeed(paper,true,canvas);
   const blob=await blobOf(canvas);
   if(!dialog.open||sid!==session)return;
   const name='大A研选机台-研究小票.png',file=typeof File==='function'?new File([blob],name,{type:'image/png'}):null;
   prepared={blob,name,file,sid};enable(true);msg(isMobile()?'长按票面也可保存到相册。':'保存为高清 PNG 图片。');
  }catch(e){if(dialog.open&&sid===session)msg('票据生成失败，请关闭后重试。')}
 }
 $('ticketOpen').addEventListener('click',open);$('ticketClose').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 dialog.addEventListener('close',()=>{session++;prepared=null;thermalRuns.get(paper.parentElement)?.();enable(false)});
 function longPressHint(text){msg(text);thermalRuns.get(paper.parentElement)?.();paper.scrollIntoView({block:'center',behavior:'smooth'})}
 function shareImage(save=false){
  const p=prepared;if(!p||p.sid!==session)return;
  if(!canShareFile(p.file)){longPressHint(save?'请长按上方票面，选择“保存图片”或“存储图像”。':'当前浏览器不支持直接分享，请长按票面或先保存图片后分享。');return}
  if(save)msg('请在系统菜单中选择“存储图像”或“保存到文件”。');
  try{navigator.share({files:[p.file]}).then(()=>{if(dialog.open&&p.sid===session)msg(save?'可在相册或文件中查看已保存图片。':'已打开系统分享流程。')}).catch(e=>{if(dialog.open&&p.sid===session&&e.name!=='AbortError')longPressHint('当前环境无法直接分享，请长按票面保存或分享。')})}catch(e){longPressHint('当前环境无法直接分享，请长按票面保存或分享。')}
 }
 function saveImage(){
  const p=prepared;if(!p||p.sid!==session)return;
  if(inWeChat()&&isMobile()){longPressHint('请长按上方票面，选择“保存图片”。');return}
  if(isAppleMobile()&&canShareFile(p.file)){shareImage(true);return}
  try{const url=URL.createObjectURL(p.blob),a=document.createElement('a');a.href=url;a.download=p.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);msg(isMobile()?'已请求保存图片，也可长按票面保存。':'已开始下载 PNG 图片。')}catch(e){longPressHint('未能直接下载，请长按票面保存图片。')}
 }
 $('ticketSave').addEventListener('click',saveImage);$('ticketShare').addEventListener('click',()=>shareImage());
})();

;(()=>{const s=document.createElement('style');s.textContent=".thermal-printer{z-index:1!important}.thermal-printer+.thermal-feed{z-index:2;margin-top:-9px!important;background:transparent;padding-top:0!important}.thermal-printer+.thermal-feed:before{content:\"\";position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(#0009,transparent);z-index:4;pointer-events:none}";document.head.append(s)})();
