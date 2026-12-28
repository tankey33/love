'use strict';
window.LuckyWish=(()=>{
 const lines=['愿你好运常伴，惊喜不期而遇！','祝你今天好运满满！','愿生活常有小惊喜！','愿幸运悄悄落在你身边！','愿你中奖随缘，快乐常在！','愿你心想事成，好运连连！','愿快乐比号码更多一点！','愿每一天都有一点好运！','愿你的期待遇见小小惊喜！','愿你有幸运，也有好心情！','愿你快乐翻倍，好运相伴！','愿今天的笑容和好运不打烊！'];
 let value='',last='';try{last=sessionStorage.getItem('lt-last-wish')||''}catch{}
 function next(){const p=lines.filter(s=>s!==(value||last));value=p[Math.floor(Math.random()*p.length)];try{sessionStorage.setItem('lt-last-wish',value)}catch{}return value}
 next();return {current:()=>value,next,lines:[...lines]};
})();
