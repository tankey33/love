import test from 'node:test';
import assert from 'node:assert/strict';
import {smtpHost,smtpPort,mimeMessage,sendSmtp} from '../worker/smtp.ts';
const cfg={host:'smtp.example.com',port:465,security:'tls',user:'sender@example.com',password:'local-mock-authorization-only',sender:'sender@example.com',name:'难聚三人'};
const mail={to:'recipient@example.com',subject:'三人均已同意',text:'活动成立！\n添加到日历',html:'<p>添加到日历</p>',idempotency:'oa-event-12'};
const enc=new TextEncoder(),dec=new TextDecoder();
function socketScript(greeting,steps,upgrade){
 let controller;const seen=[];
 const readable=new ReadableStream({start(c){controller=c;if(greeting)c.enqueue(enc.encode(greeting))}});
 const writable=new WritableStream({write(bytes){
  const cmd=dec.decode(bytes);seen.push(cmd);const [expected,response]=steps.shift()??[];
  if(expected instanceof RegExp)assert.match(cmd,expected);else assert.equal(cmd,expected);
  if(response){const p=Math.min(5,response.length);controller.enqueue(enc.encode(response.slice(0,p)));controller.enqueue(enc.encode(response.slice(p)));}
 }});
 return {seen,readable,writable,opened:Promise.resolve({}),closed:Promise.resolve(),close:async()=>{},startTls:upgrade??(()=>{throw new Error('Unexpected STARTTLS')})};
}
const accepted=[
 ['AUTH LOGIN\r\n','334 VXNlcm5hbWU6\r\n'],
 [Buffer.from(cfg.user).toString('base64')+'\r\n','334 UGFzc3dvcmQ6\r\n'],
 [Buffer.from(cfg.password).toString('base64')+'\r\n','235 Auth OK\r\n'],
 ['MAIL FROM:<sender@example.com>\r\n','250 OK\r\n'],
 ['RCPT TO:<recipient@example.com>\r\n','250 OK\r\n'],
 ['DATA\r\n','354 End with dot\r\n'],
 [/^From: =\?UTF-8\?B\?.+[\s\S]*Message-ID: <oa-event-12@oa.itestv.com>[\s\S]*\r\n\.\r\n$/,'250 queued\r\n'],
 ['QUIT\r\n','221 Bye\r\n']
];
test('SMTP validates public host and encrypted submission ports',()=>{
 assert.equal(smtpHost(' SMTP.EXMAIL.QQ.COM '),'smtp.exmail.qq.com');
 for(const host of ['127.0.0.1','localhost','smtp.local','https://mail.example.com','mail.example.com:465','a..com','0x7f000001','a.example.com/evil'])assert.throws(()=>smtpHost(host));
 assert.throws(()=>smtpPort(25,'tls'));assert.throws(()=>smtpPort(465,'starttls'));assert.equal(smtpPort(587,'starttls'),587);
});
test('SMTP sends multibyte text and HTML with stable Message-ID and no header injection',()=>{
 const mime=mimeMessage(cfg,{...mail,subject:'审批\r\nBcc: victim@example.com'});
 assert.ok(!mime.includes('\r\nBcc:'));assert.match(mime,/multipart\/alternative/);
 assert.match(mime,/Message-ID: <oa-event-12@oa.itestv.com>/);
 assert.ok(mime.includes(Buffer.from(mail.text).toString('base64')));
 assert.ok(mime.includes(Buffer.from(mail.html).toString('base64')));
});
test('implicit TLS SMTP login, recipient selection and DATA acknowledgement',async()=>{
 const steps=[['EHLO oa.itestv.com\r\n','250-hello\r\n250-AUTH LOGIN PLAIN\r\n250 SIZE 100000\r\n'],...accepted];
 const sock=socketScript('220 smtp welcome\r\n',steps);
 await sendSmtp(cfg,mail,(address,options)=>{assert.deepEqual(address,{hostname:'smtp.example.com',port:465});assert.equal(options.secureTransport,'on');return sock});
 assert.ok(sock.seen.some(x=>x.startsWith('MAIL FROM:')));assert.ok(sock.seen.some(x=>x.startsWith('From:')));
});
test('STARTTLS upgrades before any credentials, refuses missing STARTTLS',async()=>{
 const secure=socketScript('',[['EHLO oa.itestv.com\r\n','250-hello\r\n250 AUTH LOGIN\r\n'],...accepted]);
 const plain=socketScript('220 hi\r\n',[['EHLO oa.itestv.com\r\n','250-hello\r\n250 STARTTLS\r\n'],['STARTTLS\r\n','220 ready\r\n']],()=>secure);
 await sendSmtp({...cfg,port:587,security:'starttls'},mail,(_address,options)=>{assert.equal(options.secureTransport,'starttls');return plain});
 assert.deepEqual(plain.seen,['EHLO oa.itestv.com\r\n','STARTTLS\r\n']);
 const noTls=socketScript('220 hi\r\n',[['EHLO oa.itestv.com\r\n','250 AUTH LOGIN\r\n']]);
 await assert.rejects(sendSmtp({...cfg,port:587,security:'starttls'},mail,()=>noTls),/smtp TLS required/);
 assert.equal(noTls.seen.length,1);
});
test('SMTP authentication failure is sanitized and sends no mail',async()=>{
 const sock=socketScript('220 hi\r\n',[
  ['EHLO oa.itestv.com\r\n','250 AUTH LOGIN\r\n'],
  ['AUTH LOGIN\r\n','334 user\r\n'],
  [Buffer.from(cfg.user).toString('base64')+'\r\n','334 pass\r\n'],
  [Buffer.from(cfg.password).toString('base64')+'\r\n','535 sensitive provider reply\r\n']
 ]);
 await assert.rejects(sendSmtp(cfg,mail,()=>sock),e=>e.message==='smtp code 535');
 assert.ok(!sock.seen.some(x=>x.startsWith('MAIL FROM:')));
});
