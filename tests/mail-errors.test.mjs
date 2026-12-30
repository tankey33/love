import test from 'node:test';
import assert from 'node:assert/strict';
import {resendFailure,safeMailError,mailErrorMessage} from '../worker/mail-errors.ts';
test('Resend diagnosis distinguishes domain, credentials and permission without leaking provider data',()=>{
 const domain=resendFailure(403,{name:'validation_error',message:'The itestv.com domain is not verified. private-data-token'});
 assert.equal(domain,'resend HTTP 403 domain_not_verified');assert.match(mailErrorMessage(domain),/发件域名未验证/);
 assert.equal(resendFailure(401,{name:'invalid_api_key',message:'secret'}),'resend HTTP 401 invalid_api_key');
 assert.equal(resendFailure(403,{name:'restricted_api_key'}),'resend HTTP 403 restricted_api_key');
 assert.equal(resendFailure(429,{name:'daily_quota_exceeded'}),'resend HTTP 429 quota_exceeded');
 assert.equal(safeMailError(new Error('raw response with secret')),'delivery error');
 assert.equal(safeMailError(new Error(domain)),domain);
 assert.match(mailErrorMessage('resend connection failed'),/未能连接/);
});
