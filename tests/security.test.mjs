import test from 'node:test';
import assert from 'node:assert/strict';
import {hash,random,salt,passwordHash,equals,encrypt,decrypt,webhookUrl} from '../worker/security.ts';
test('PBKDF2 salted and peppered, constant-time comparison semantics',async()=>{
 const a=salt(),b=salt();assert.notEqual(a,b);const p='test-only-passphrase',x=await passwordHash(p,a,'pepper-1');
 assert.equal(x,await passwordHash(p,a,'pepper-1'));assert.notEqual(x,await passwordHash(p,b,'pepper-1'));assert.notEqual(x,await passwordHash(p,a,'pepper-2'));assert.ok(equals(x,x));assert.ok(!equals(x,x+'0'));assert.notEqual(await hash(random()),await hash(random()));
});
test('AES-GCM encrypted webhook and authenticated ciphertext',async()=>{
 const key='local-test-secret-32-characters-long',url='https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abcdefgh1234';const cipher=await encrypt(url,key);assert.ok(!cipher.includes(url));assert.equal(await decrypt(cipher,key),url);await assert.rejects(decrypt(cipher+'ff',key));
});
test('strict official webhook URL and curl parser',()=>{
 const good='https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abcdefgh1234';
 assert.equal(webhookUrl(good),good);assert.equal(webhookUrl(`curl '${good}' -H 'Content-Type: application/json' -d '{}'`),good);
 for(const bad of ['http://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abcdefgh','https://qyapi.weixin.qq.com.evil.test/cgi-bin/webhook/send?key=abcdefgh','https://evil.test/cgi-bin/webhook/send?key=abcdefgh','https://qyapi.weixin.qq.com@evil.test/cgi-bin/webhook/send?key=abcdefgh',good+'&redirect=evil',good+'#x','https://127.0.0.1/cgi-bin/webhook/send?key=abcdefgh',good+' '+good])assert.throws(()=>webhookUrl(bad));
});
