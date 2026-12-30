import test from 'node:test';
import assert from 'node:assert/strict';
import {hash,random,salt,passwordHash,equals,encrypt,decrypt} from '../worker/security.ts';
test('PBKDF2 salted and peppered, constant-time comparison semantics',async()=>{
 const a=salt(),b=salt();assert.notEqual(a,b);const p='test-only-passphrase',x=await passwordHash(p,a,'pepper-1');
 assert.equal(x,await passwordHash(p,a,'pepper-1'));assert.notEqual(x,await passwordHash(p,b,'pepper-1'));assert.notEqual(x,await passwordHash(p,a,'pepper-2'));assert.ok(equals(x,x));assert.ok(!equals(x,x+'0'));assert.notEqual(await hash(random()),await hash(random()));
});
test('AES-GCM encrypted SMTP authorization code and authenticated ciphertext',async()=>{
 const key='local-test-secret-32-characters-long',url='local-mock-smtp-password';const cipher=await encrypt(url,key);assert.ok(!cipher.includes(url));assert.equal(await decrypt(cipher,key),url);await assert.rejects(decrypt(cipher+'ff',key));
});
