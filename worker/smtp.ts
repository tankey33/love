// SMTP submission over TLS or mandatory STARTTLS. The connector is injected so
// protocol, authentication and MIME can be tested without real email/network.
export type SmtpSecurity='tls'|'starttls';
export type SmtpConfig={host:string;port:number;security:SmtpSecurity;user:string;password:string;sender:string;name:string};
export type CalendarAttachment={filename:'nanju-three.ics';content:string};
export type SmtpMail={to:string;subject:string;text:string;html?:string;idempotency?:string;calendarAttachment?:CalendarAttachment};
type SocketLike={
 readable:ReadableStream<Uint8Array>; writable:WritableStream<Uint8Array>;
 opened:Promise<unknown>; closed:Promise<unknown>; close:()=>Promise<void>;
 startTls:()=>SocketLike;
};
export type OpenSmtpSocket=(address:{hostname:string;port:number},options:{secureTransport:'on'|'starttls'})=>SocketLike;
export class SmtpError extends Error {}
const fail=(message:string):never=>{throw new SmtpError(message)};
export function smtpHost(value:string){
 const host=value.trim().toLowerCase();
 if(host.length>253||!host.includes('.')||!/[a-z]/.test(host.split('.').at(-1)??'')||!host.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))||/\.(?:localhost|local|internal|lan|home|invalid|test)$/.test(host))return fail('smtp invalid host');
 return host;
}
export function smtpPort(port:number,security:SmtpSecurity){
 if(![465,587,994,2525].includes(port)||!['tls','starttls'].includes(security)||(security==='starttls'&&[465,994].includes(port)))return fail('smtp invalid security or port');
 return port;
}
const encoder=new TextEncoder();
function base64(value:string){const bytes=encoder.encode(value);let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return btoa(binary)}
const base64Lines=(s:string)=>base64(s).match(/.{1,76}/g)?.join('\r\n')??'';
function encodedHeader(s:string){
 // Split into UTF-8 chunks of <= 42 bytes; encoded words remain under RFC 2047's 75 chars.
 const words:string[]=[];let chunk='',bytes=0;
 for(const c of s.replace(/[\r\n]/g,' ')){const n=encoder.encode(c).length;if(bytes+n>42){words.push('=?UTF-8?B?'+base64(chunk)+'?=');chunk='';bytes=0}chunk+=c;bytes+=n}
 if(chunk)words.push('=?UTF-8?B?'+base64(chunk)+'?=');
 return words.join('\r\n ');
}
function safeMailbox(s:string){
 if(s.length>254||Array.from(s).some(c=>c.charCodeAt(0)<33||c.charCodeAt(0)>126)||!/^[^\s<>@]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/.test(s))return fail('smtp invalid address');
 return s;
}
export function mimeMessage(cfg:SmtpConfig,mail:SmtpMail){
 const sender=safeMailbox(cfg.sender),recipient=safeMailbox(mail.to);
 const mid=(mail.idempotency&&/^[A-Za-z0-9_-]{1,100}$/.test(mail.idempotency)?mail.idempotency:crypto.randomUUID())+'@oa.itestv.com';
 const headers=['From: '+encodedHeader(cfg.name)+' <'+sender+'>','To: <'+recipient+'>','Subject: '+encodedHeader(mail.subject),'Date: '+new Date().toUTCString().replace('GMT','+0000'),'Message-ID: <'+mid+'>','MIME-Version: 1.0'];
 const textPart='Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n'+base64Lines(mail.text);
 const boundary='oa_'+crypto.randomUUID().replaceAll('-','');
 const body=mail.html?['Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,textPart,'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',base64Lines(mail.html),'--'+boundary+'--'].join('\r\n'):textPart;
 if(!mail.calendarAttachment)return [...headers,body,''].join('\r\n');
 const mixed='oa_'+crypto.randomUUID().replaceAll('-','');
 return [...headers,'Content-Type: multipart/mixed; boundary="'+mixed+'"','','--'+mixed,body,'--'+mixed,'Content-Type: text/calendar; charset=UTF-8; method=PUBLISH; name="nanju-three.ics"','Content-Transfer-Encoding: base64','Content-Disposition: attachment; filename="nanju-three.ics"','',base64Lines(mail.calendarAttachment.content),'--'+mixed+'--',''].join('\r\n');
}
class ReplyReader {
 private buffer='';private decoder=new TextDecoder();
 private reader:ReadableStreamDefaultReader<Uint8Array>;
 constructor(reader:ReadableStreamDefaultReader<Uint8Array>){this.reader=reader}
 async read(){
  const lines:string[]=[];let code=0;
  for(let i=0;i<128;i++){
   let end=this.buffer.indexOf('\r\n');
   while(end<0){const next=await this.reader.read();if(next.done)return fail('smtp disconnected');this.buffer+=this.decoder.decode(next.value,{stream:true});if(this.buffer.length>32768)return fail('smtp protocol error');end=this.buffer.indexOf('\r\n')}
   const line=this.buffer.slice(0,end);this.buffer=this.buffer.slice(end+2);
   const match=/^(\d{3})([- ])(.*)$/.exec(line);if(!match)return fail('smtp protocol error');
   const n=Number(match[1]);if(code&&code!==n)return fail('smtp protocol error');code=n;lines.push(match[3]);if(match[2]===' ')return {code,lines};
  }
  return fail('smtp protocol error');
 }
}
export async function sendSmtp(cfg:SmtpConfig,mail:SmtpMail,open:OpenSmtpSocket,timeoutMs=15000){
 const host=smtpHost(cfg.host);smtpPort(cfg.port,cfg.security);const sender=safeMailbox(cfg.sender),recipient=safeMailbox(mail.to);
 if(!cfg.user||!cfg.password||/[\r\n]/.test(cfg.user+cfg.password)||(cfg.user+cfg.password).includes('\0'))return fail('smtp not configured');
 let socket:SocketLike|undefined;let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;let writer:WritableStreamDefaultWriter<Uint8Array>|undefined;let replies:ReplyReader|undefined;
 const attach=async(s:SocketLike)=>{socket=s;void s.closed.catch(()=>{});await s.opened;reader=s.readable.getReader();writer=s.writable.getWriter();replies=new ReplyReader(reader)};
 const reply=async(...codes:number[])=>{const r=await replies!.read();if(!codes.includes(r.code))return fail('smtp code '+r.code);return r};
 const command=async(line:string,...codes:number[])=>{await writer!.write(encoder.encode(line+'\r\n'));return reply(...codes)};
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  await Promise.race([(async()=>{
   await attach(open({hostname:host,port:cfg.port},{secureTransport:cfg.security==='tls'?'on':'starttls'}));
   await reply(220);
   let caps=await command('EHLO oa.itestv.com',250);
   if(cfg.security==='starttls'){
    if(!caps.lines.some(x=>/^STARTTLS(?:\s|$)/i.test(x)))return fail('smtp TLS required');
    await command('STARTTLS',220);
    reader!.releaseLock();writer!.releaseLock();reader=undefined;writer=undefined;
    await attach(socket!.startTls());caps=await command('EHLO oa.itestv.com',250);
   }
   const auth=caps.lines.filter(x=>/^AUTH(?:[=\s]|$)/i.test(x)).join(' ').toUpperCase();
   if(/\bLOGIN\b/.test(auth)){
    await command('AUTH LOGIN',334);await command(base64(cfg.user),334);await command(base64(cfg.password),235);
   }else if(/\bPLAIN\b/.test(auth)){
    await command('AUTH PLAIN '+base64('\0'+cfg.user+'\0'+cfg.password),235);
   }else return fail('smtp auth unsupported');
   await command('MAIL FROM:<'+sender+'>',250);await command('RCPT TO:<'+recipient+'>',250,251);await command('DATA',354);
   const message=mimeMessage(cfg,mail).replace(/(^|\r\n)\./g,'$1..');
   await writer!.write(encoder.encode(message+'.\r\n'));await reply(250);
   // DATA accepted: a failure during QUIT must not turn delivery into a retry.
   // Closing the TCP connection is safe after the server acknowledges DATA.
   void writer!.write(encoder.encode('QUIT\r\n')).catch(()=>{});
  })(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new SmtpError('smtp timeout')),timeoutMs)})]);
 }catch(e){if(e instanceof SmtpError)throw e;return fail('smtp connection failed')}
 finally{if(timer)clearTimeout(timer);try{reader?.releaseLock()}catch{/* stream closed */}try{writer?.releaseLock()}catch{/* stream closed */}if(socket)void socket.close().catch(()=>{})}
}
