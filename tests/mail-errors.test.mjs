import test from 'node:test';
import assert from 'node:assert/strict';
import {safeMailError,mailErrorMessage} from '../worker/mail-errors.ts';
test('SMTP failures expose known categories only',()=>{
 assert.equal(safeMailError(new Error('raw response with secret')),'delivery error');
 assert.equal(safeMailError(new Error('smtp code 535 secret')),'delivery error');
 assert.match(mailErrorMessage(safeMailError(new Error('smtp code 535'))),/认证失败/);
 assert.match(mailErrorMessage('smtp not configured'),/授权码/);
});
