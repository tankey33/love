const enc = new TextEncoder();
export const random = () => crypto.randomUUID().replaceAll('-','') + crypto.randomUUID().replaceAll('-','');
export const hex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
export const unhex = (s:string) => new Uint8Array(s.match(/.{2}/g)?.map(x=>parseInt(x,16)) ?? []);
export const hash = async (v:string) => hex(await crypto.subtle.digest('SHA-256',enc.encode(v)));
export function equals(a:string,b:string) { let d=a.length^b.length; for(let i=0;i<Math.max(a.length,b.length);i++) d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0); return d===0; }
export async function passwordHash(password:string,salt:string,pepper:string) {
  const key=await crypto.subtle.importKey('raw',enc.encode(password+'\0'+pepper),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},key,256));
}
export const salt = () => hex(crypto.getRandomValues(new Uint8Array(16)));
async function aesKey(secret:string) { if(secret.length<32) throw new Error('ENCRYPTION_KEY must contain at least 32 characters'); return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',enc.encode(secret)),{name:'AES-GCM'},false,['encrypt','decrypt']); }
export async function encrypt(value:string,secret:string) { const iv=crypto.getRandomValues(new Uint8Array(12)); return hex(iv)+'.'+hex(await crypto.subtle.encrypt({name:'AES-GCM',iv},await aesKey(secret),enc.encode(value))); }
export async function decrypt(value:string,secret:string) { const [iv,data]=value.split('.'); return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv)},await aesKey(secret),unhex(data))); }
export function webhookUrl(input:string) {
  // Accept one standalone URL, or exactly one URL within a curl example. Never evaluate shell syntax.
  const matches=input.trim().match(/https:\/\/[^\s"'<>\\]+/g);
  if(!matches || matches.length!==1) throw new Error('请粘贴唯一的企业微信官方 Webhook URL');
  const candidate=matches[0]; const u=new URL(candidate);
  if(u.origin!=='https://qyapi.weixin.qq.com'||u.pathname!=='/cgi-bin/webhook/send'||u.username||u.password||u.hash||u.searchParams.size!==1||!/^[-a-zA-Z0-9_]{8,128}$/.test(u.searchParams.get('key')??'')||candidate!==u.href) throw new Error('仅允许企业微信官方机器人地址');
  if(input.trim()!==candidate&&!/^curl(?:\s|$)/.test(input.trim())) throw new Error('请输入官方 URL 或 curl 示例');
  return u.href;
}
