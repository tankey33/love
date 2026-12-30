import test from 'node:test';
import assert from 'node:assert/strict';
import {monthStart,rankings} from '../shared/rankings.ts';
import {defaultPreferences,suggestedTimes} from '../shared/preferences.ts';
test('shared champions, zero votes and stable seat order',()=>{
 const members=[3,2,1].map(slot=>({slot,confirmed:slot===3?1:2,rejected:0,initiated:slot}));
 assert.deepEqual(rankings(members,'confirmed').map(x=>[x.rank,x.champion,x.slot]),[[1,true,1],[1,true,2],[3,false,3]]);
 assert.ok(rankings(members,'rejected').every(x=>!x.champion));
 assert.equal(rankings(members,'initiated')[0].slot,3);
 assert.equal(monthStart(Date.parse('2026-12-31T16:00:00Z')),Date.parse('2026-12-31T16:00:00Z'));
});
test('suggestions cross midnight and never prefill an expired deadline',()=>{
 const p={...defaultPreferences,default_duration_minutes:90,default_deadline_minutes:30};
 assert.deepEqual(suggestedTimes('2026-12-31T23:30',p,0),{end:'2027-01-01T01:00',deadline:'2026-12-31T23:00'});
 assert.equal(suggestedTimes('2026-12-31T23:30',p,Date.parse('2026-12-31T15:20Z')).deadline,'');
});
