/* LuckyTicket V1.9.5: PNG photo output and mobile sharing, no real ticket identifiers. */
(function(){
'use strict';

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
const DOT={'0':'01110 10001 10011 10101 11001 10001 01110','1':'00100 01100 00100 00100 00100 00100 01110','2':'01110 10001 00001 00010 00100 01000 11111','3':'11110 00001 00001 01110 00001 00001 11110','4':'00010 00110 01010 10010 11111 00010 00010','5':'11111 10000 11110 00001 00001 10001 01110','6':'00110 01000 10000 11110 10001 10001 01110','7':'11111 00001 00010 00100 01000 01000 01000','8':'01110 10001 10001 01110 10001 10001 01110','9':'01110 10001 10001 01111 00001 00010 01100','+':'00000 00100 00100 11111 00100 00100 00000','|':'00100 00100 00100 00100 00100 00100 00100'};
const SIZES={80:{mm:80,height:120},58:{mm:58,height:87}}, W=600,H=900,PER=5;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pages=lines=>Array.from({length:Math.ceil(lines.length/PER)},(_,i)=>lines.slice(i*PER,i*PER+PER));
const fmt=(n,g)=>String(n).padStart(g.pad,'0');
function glyph(c,ch,x,y,p){for(const [j,row] of DOT[ch].split(' ').entries())for(const [i,v] of [...row].entries())if(v==='1'){c.beginPath();c.arc(x+i*p+p/2,y+j*p+p/2,p*.44,0,Math.PI*2);c.fill();}}
function tokens(g,nums){return nums.map(z=>z.map(n=>fmt(n,g)).join(' ')).join(g.positional?' | ':' + ')}
function numbers(c,s,x,y,width){const units=[...s].reduce((n,ch)=>n+(ch===' '?3:6),0);const p=Math.min(5.1,width/units);for(const ch of s){if(ch===' '){x+=3*p;continue}glyph(c,ch,x,y,p);x+=6*p}}
function text(c,s,x,y,px,align='center',color='#111'){c.fillStyle=color;c.font=px+'px Pixel, monospace';c.textAlign=align;c.textBaseline='alphabetic';c.fillText(s,x,y)}
function dash(c,y){c.fillStyle='#555';for(let x=29;x<W-28;x+=15)c.fillRect(x,y,9,2)}
function ticketShape(c){c.beginPath();c.moveTo(0,10);for(let x=0;x<W;x+=16){c.lineTo(x+8,0);c.lineTo(Math.min(x+16,W),10)}c.lineTo(W,H-10);for(let x=W;x>0;x-=16){c.lineTo(Math.max(x-8,0),H);c.lineTo(Math.max(x-16,0),H-10)}c.closePath()}
function nextDraw(game,now=new Date()){
 const schedules={'超级大乐透':[1,3,6],'排列3':[0,1,2,3,4,5,6],'排列5':[0,1,2,3,4,5,6],'7星彩':[2,5,0],'双色球':[2,4,0],'福彩3D':[0,1,2,3,4,5,6],'七乐彩':[1,3,5],'快乐8':[0,1,2,3,4,5,6]};
 const days=schedules[game.name];if(!days)return '';
 const local=new Date(now.getTime()+8*3600000),hour=game.group==='体彩'?21:21,minute=game.group==='体彩'?25:15;
 for(let i=0;i<8;i++){const d=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+i,hour,minute));if(days.includes(d.getUTCDay())&&d>local)return d.toISOString().slice(0,10)+' 周'+'日一二三四五六'[d.getUTCDay()];}return '';
}
function draw(c,{game,lines,page,total,time,wish}){c.clearRect(0,0,W,H);c.save();ticketShape(c);c.fillStyle='#fffef9';c.fill();c.strokeStyle='#93918b';c.lineWidth=1.4;c.stroke();c.clip();
text(c,'幸运一票',W/2,61,35);text(c,'模拟票 / 非真实彩票 / 不可兑奖',W/2,105,23);
dash(c,129);text(c,game.name,W/2,173,39);text(c,'模拟号码纸条',30,215,24,'left');text(c,'第 '+(page+1)+'/'+total+' 张 · '+lines.length+' 注',W-30,215,24,'right');
text(c,'模拟生成时间 '+time,30,249,21,'left');dash(c,290);text(c,'下期开奖（预计） '+nextDraw(game,ticketCreatedAt),30,280,21,'left');
lines.forEach((n,i)=>{const y=320+i*82;text(c,'ABCDE'[i],33,y+34,26,'left');c.fillStyle='#171717';numbers(c,tokens(game,n),83,y,489)});
text(c,'常规开奖日推算，休市调整以官方公告为准',W/2,722,18);dash(c,735);text(c,wish||window.LuckyWish?.current()||'愿你好运常伴，惊喜不期而遇！',W/2,779,25);text(c,'SIMULATION · NOT VALID FOR REDEMPTION',W/2,813,16);
text(c,'非售票凭证 · 无兑奖效力',W/2,849,23);c.restore()}
function renderCanvas(g,rows,index,n,time,size,wish){const spec=SIZES[size],canvas=document.createElement('canvas');canvas.width=Math.round(spec.mm/25.4*300);canvas.height=Math.round(spec.height/25.4*300);const c=canvas.getContext('2d');c.scale(canvas.width/W,canvas.height/H);draw(c,{game:g,lines:rows,page:index,total:n,time,wish});return canvas}
const fileName=(i,n)=>'幸运一票-模拟票-'+String(i+1).padStart(2,'0')+'-'+n+'.png';
const rawBlob=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('无法生成PNG')),'image/png'));
async function blobOf(c){const raw=new Uint8Array(await (await rawBlob(c)).arrayBuffer()),out=[raw.slice(0,8)];let inserted=false;for(let i=8;i+12<=raw.length;){const dv=new DataView(raw.buffer,raw.byteOffset+i),len=dv.getUint32(0),type=String.fromCharCode(...raw.slice(i+4,i+8));const end=i+12+len;if(end>raw.length)throw Error('PNG 数据无效');if(type!=='pHYs')out.push(raw.slice(i,end));if(type==='IHDR'&&!inserted){const b=new Uint8Array(21),v=new DataView(b.buffer);v.setUint32(0,9);b.set([112,72,89,115],4);v.setUint32(8,11811);v.setUint32(12,11811);b[16]=1;v.setUint32(17,crc32(b.slice(4,17)));out.push(b);inserted=true}i=end}return new Blob(out,{type:'image/png'})}

function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
const CRC=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc32(a){let v=0xffffffff;for(const x of a)v=CRC[(v^x)&255]^(v>>>8);return (v^0xffffffff)>>>0}
let dialog=null, session=0, timers=[], size=80, current=0, groups=[], selectedGame=null, selectedLines=[],stamp='',generated={},onClose=null,prevFocus=null,stage='shake',prepared=null;
const isMobile=()=>/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches;
const inWeChat=()=>/MicroMessenger/i.test(navigator.userAgent);
const isAppleMobile=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(/Macintosh/i.test(navigator.userAgent)&&navigator.maxTouchPoints>1);
function canShareFile(f){try{return !!f&&typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[f]})}catch{return false}}
// The vibration follows the visual machine; it never changes the simulated result.
const hapticSupported=()=>isMobile()&&typeof navigator.vibrate==='function';
const reducedMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const SHAKE_VIBRATION=[32,88,32,88,32,88,32,88,32,88,32,88,32];
let vibrationEnabled=true,vibrationActive=false;
try{vibrationEnabled=localStorage.getItem('lt-vibration')!=='off'}catch{}
function stopVibration(){
 if(!vibrationActive)return;
 vibrationActive=false;try{navigator.vibrate(0)}catch{}
}
function vibrate(pattern){
 if(!hapticSupported()||!vibrationEnabled||document.hidden||reducedMotion()||stage!=='shake')return;
 try{if(navigator.vibrate(pattern))vibrationActive=true}catch{}
}
function syncVibrationButton(button){
 if(!button)return;
 button.textContent='振动反馈 '+(vibrationEnabled?'开':'关');
 button.setAttribute('aria-pressed',String(vibrationEnabled));
}
function clearTimers(){timers.forEach(clearTimeout);timers=[];stopVibration()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVibration()});
window.addEventListener('pagehide',stopVibration);
function dialogEl(){return dialog}
function close(){session++;prepared=null;clearTimers();dialog?.remove();dialog=null;document.body.style.overflow='';prevFocus?.focus();if(onClose)onClose()}
function makeModal(){dialog=document.createElement('div');dialog.className='modal';dialog.innerHTML='<section class="show-panel" role="dialog" aria-modal="true" aria-labelledby="showTitle" tabindex="-1"><div class="show-head"><h2 id="showTitle">模拟摇号</h2><button class="close-modal" aria-label="关闭">×</button></div><div id="showContent"></div></section>';document.body.append(dialog);dialog.querySelector('.close-modal').onclick=close;dialog.addEventListener('click',e=>{if(e.target===dialog)close()});dialog.querySelector('.show-panel').focus();document.body.style.overflow='hidden'}
function keyboard(e){if(!dialog)return;if(e.key==='Escape'){e.preventDefault();close()}if(e.key==='Tab'){const f=[...dialog.querySelectorAll('button:not(:disabled),select,[tabindex="0"]')];if(f.length&&(e.shiftKey&&document.activeElement===f[0]||!e.shiftKey&&document.activeElement===f.at(-1))){e.preventDefault();(e.shiftKey?f.at(-1):f[0]).focus()}}}
document.addEventListener('keydown',keyboard);
const content=()=>dialog.querySelector('#showContent');
let ticketWish="",ticketCreatedAt=new Date();
function show({game,lines,time,instant=false,closed}){if(dialog)close();if(!lines.length)return;ticketCreatedAt=new Date();ticketWish=window.LuckyWish?.current()||"";selectedGame=game;selectedLines=lines.map(n=>n.map(z=>z.slice()));groups=pages(selectedLines);stamp=time||new Date().toLocaleString('zh-CN',{hour12:false});current=0;onClose=closed||null;generated={};prepared=null;prevFocus=document.activeElement;session++;makeModal();if(instant){showPaper();return}stage='shake';const first=selectedLines[0].flatMap((a,i)=>a.map(n=>({n:fmt(n,game),color:game.zones[i]?.color||'red'})));
content().innerHTML='<p class="show-meta">'+esc(game.name)+' · 演示第1注（共'+selectedLines.length+'注）</p><div class="glass">'+Array.from({length:18},(_,i)=>'<span class="orb jump '+(i%4===0?'blue':'')+'" style="left:'+(36+Math.random()*26)+'%;top:'+(30+Math.random()*32)+'%;animation-duration:'+(.4+Math.random()*.55).toFixed(2)+'s;animation-delay:'+(-Math.random()).toFixed(2)+'s"></span>').join('')+'</div><div class="neck"></div><div class="machine-base"></div><div class="tray" aria-live="polite"></div><div class="shake-feedback"><p class="show-meta" id="shakeStatus">号码已生成，动画仅作展示</p>'+(hapticSupported()&&!reducedMotion()?'<button class="haptic-toggle" id="hapticToggle" type="button" aria-pressed="true">振动反馈 开</button>':'')+'</div><button class="sub wide" id="skipShake">跳过动画</button><button class="primary wide" id="toPaper" hidden>生成票据</button>';
const tray=content().querySelector('.tray'),skip=content().querySelector('#skipShake'),print=content().querySelector('#toPaper'),haptic=content().querySelector('#hapticToggle');
if(haptic){syncVibrationButton(haptic);haptic.onclick=()=>{vibrationEnabled=!vibrationEnabled;try{localStorage.setItem('lt-vibration',vibrationEnabled?'on':'off')}catch{}syncVibrationButton(haptic);if(!vibrationEnabled)stopVibration();else vibrate(25)}}
const add=b=>{const x=document.createElement('span');x.className='orb '+b.color;x.textContent=b.n;tray.append(x)};
function done(force=false){clearTimers();if(force){tray.innerHTML='';first.forEach(add)}stage='done';content().querySelector('.glass').classList.add('done');content().querySelector('#shakeStatus').textContent='摇号完成';if(haptic)haptic.hidden=true;skip.hidden=true;print.hidden=false;print.focus()}
skip.onclick=()=>done(true);print.onclick=showPaper;
if(reducedMotion()){done(true);return}
vibrate(SHAKE_VIBRATION);
const sid=session;
first.forEach((b,i)=>timers.push(setTimeout(()=>{
 if(!dialog||sid!==session||stage!=='shake')return;
 add(b);if(i===first.length-1)done();else vibrate(28);
},900+i*400)))}
async function getCanvas(i){
 const chosen=size,key=chosen+'-'+i,sid=session,g=selectedGame,rows=groups[i],n=groups.length,t=stamp,wish=ticketWish;
 if(generated[key])return generated[key];
 await document.fonts.load('24px Pixel','幸运一票模拟票非真实彩票不可兑奖');
 const canvas=renderCanvas(g,rows,i,n,t,chosen,wish);
 if(sid===session)generated[key]=canvas;
 return canvas;
}
function msg(text){const status=dialog?.querySelector('#paperStatus');if(status)status.textContent=text}
function saveHint(){return isMobile()?'长按票面也可保存到相册。':'保存为高清 PNG 图片。'}
async function updatePaper(animate=true){
 const sid=session,idx=current,chosen=size,valid=()=>dialog&&sid===session&&idx===current&&chosen===size;
 const q=id=>content().querySelector('#'+id);
 prepared=null;q('paperSave').disabled=true;if(q('paperShare'))q('paperShare').disabled=true;
 q('paperPage').textContent='第 '+(idx+1)+' / '+groups.length+' 张';
 q('paperPrev').disabled=idx===0;q('paperNext').disabled=idx===groups.length-1;
 msg('正在生成图片…');
 const c=await getCanvas(idx);if(!valid())return;
 const img=q('paperImg');img.src=c.toDataURL('image/png');img.alt='第 '+(idx+1)+' 张模拟票，非真实彩票，不可兑奖';img.classList.remove('still');img.style.animation='none';void img.offsetWidth;img.style.animation='';if(!animate)img.classList.add('still');thermalFeed(img,animate,c);
 const blob=await blobOf(c);if(!valid())return;
 const name=fileName(idx,groups.length),file=typeof File==='function'?new File([blob],name,{type:'image/png'}):null;
 prepared={blob,name,file,sid,idx,chosen};
 q('paperSave').disabled=false;if(q('paperShare'))q('paperShare').disabled=false;msg(saveHint());
}
function currentPaper(){return prepared&&prepared.sid===session&&prepared.idx===current&&prepared.chosen===size?prepared:null}
function longPressHint(text){msg(text);const img=dialog?.querySelector('#paperImg');if(img)thermalRuns.get(img.parentElement)?.();img?.scrollIntoView({block:'center',behavior:'smooth'})}
function shareImage(save=false){
 const p=currentPaper();if(!p)return;
 if(!canShareFile(p.file)){longPressHint(save?'请长按上方票面，选择“保存图片”或“存储图像”。':'当前浏览器不支持直接分享照片，请长按票面，选择“发送给朋友”或先保存图片后分享。');return}
 if(save)msg('请在系统菜单中选择“存储图像”或“保存到文件”。');
 // File is prepared before the click so native sharing retains the user gesture.
 try{navigator.share({files:[p.file]}).then(()=>{if(dialog&&p.sid===session)msg(save?'如果选择了保存，可在相册或文件中查看图片。':'已打开系统分享流程。')}).catch(e=>{if(dialog&&p.sid===session&&e.name!=='AbortError')longPressHint('当前环境无法直接分享，请长按票面保存或分享图片。')})}catch(e){longPressHint('当前环境无法直接分享，请长按票面保存或分享图片。')}
}
function saveImage(){
 const p=currentPaper();if(!p)return;
 if(inWeChat()&&isMobile()){longPressHint('请长按上方票面，选择“保存图片”。');return}
 if(isAppleMobile()&&canShareFile(p.file)){shareImage(true);return}
 try{download(p.blob,p.name);msg(isMobile()?'已请求保存图片；可在相册或下载目录查看，也可长按票面保存。':'已开始下载 PNG 图片。')}catch(e){longPressHint('未能直接下载，请长按票面保存图片。')}
}
async function showPaper(){
 clearTimers();stage='paper';dialog.querySelector('#showTitle').textContent='模拟号码纸条';
 const mobile=isMobile();
 content().innerHTML='<div class="paper-controls"><span id="paperPage">第1张</span><label>票宽 <select id="paperWidth"><option value="80">80 mm</option><option value="58">58 mm</option></select></label></div><div class="printer"><div class="printer-slot"></div></div><div class="feed"><img id="paperImg" class="paper-preview" alt="正在生成模拟票"></div><div class="paper-nav" '+(groups.length===1?'hidden':'')+'><button class="sub" id="paperPrev" aria-label="上一张票据">上一张</button><button class="sub" id="paperNext" aria-label="下一张票据">下一张</button></div><div class="show-actions paper-actions"><button class="primary '+(mobile?'':'wide')+'" id="paperSave" disabled>保存图片</button>'+(mobile?'<button class="sub" id="paperShare" disabled>分享图片</button>':'')+'</div><p class="paper-help" id="paperStatus" role="status" aria-live="polite">正在生成图片…</p>';
 const q=id=>content().querySelector('#'+id),refresh=()=>updatePaper(true).catch(e=>msg('票据生成失败：'+e.message));
 q('paperWidth').value=String(size);q('paperWidth').onchange=()=>{size=Number(q('paperWidth').value);refresh()};
 q('paperPrev').onclick=()=>{if(current>0){current--;refresh()}};
 q('paperNext').onclick=()=>{if(current<groups.length-1){current++;refresh()}};
 q('paperSave').onclick=saveImage;if(q('paperShare'))q('paperShare').onclick=()=>shareImage();
 await refresh();
}
window.LuckyTicketPrint={show,pages,draw,renderCanvas,SIZES,close};
})();

;(()=>{const s=document.createElement('style');s.textContent=".printer:has(+.feed.thermal-feed){z-index:1}.printer+.feed.thermal-feed{z-index:2;margin-top:-22px!important;min-height:0}.printer+.feed.thermal-feed:before{content:\"\";position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(#0009,transparent);z-index:4;pointer-events:none}";document.head.append(s)})();
