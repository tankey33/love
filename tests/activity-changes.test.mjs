import test from 'node:test';
import assert from 'node:assert/strict';
import {changes,editModeLabel} from '../shared/activity-changes.ts';
test('version comparison describes real changes and keeps unchanged fields out',()=>{
 const old={category:'自定义',category_label:'吃饭',name:'聚餐',start_at:Date.UTC(2026,11,30,10),end_at:null,deadline:Date.UTC(2026,11,30,10),location:'旧地点',budget:null,budget_type:null,notes:''};
 const next={...old,location:'新地点',notes:'提前集合',budget:100,budget_type:'person'};
 assert.deepEqual(changes(old,next),[{label:'地点',before:'旧地点',after:'新地点'},{label:'预算',before:'未设置',after:'人均 ¥100'},{label:'备注',before:'无',after:'提前集合'}]);
 assert.deepEqual(changes(old,old),[]);assert.match(editModeLabel('notify'),/保留原审批/);assert.equal(editModeLabel(),'重新审批');
});
