import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureDefaultPerson,savePerson,saveRelationship,readPeople,exportProfiles,importProfiles} from '../../person-store.js';
import {normalizeNavigation,chartTypes} from '../../chart-navigation.js';
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
test('关系独立 ID，交换仅保存时生效；冲突导入重连、重复导入幂等',async()=>{
 const s=storage(),a=ensureDefaultPerson(s),b=savePerson({...a,name:'乙'},null,s);
 const pair=saveRelationship({a:a.id,b:b.id,context:{scene:'婚恋',bride:'a'}},s);
 assert.throws(()=>saveRelationship({...pair,b:a.id},s));
 const swapped=saveRelationship({...pair,a:b.id,b:a.id,context:{scene:'婚恋',bride:'b'}},s);assert.equal(pair.id,swapped.id);
 assert.throws(()=>saveRelationship(pair,s),/变更/);
 const original=exportProfiles(s);savePerson({...b,name:'修改后'},b.id,s);
 await importProfiles(JSON.stringify(original),s);await importProfiles(JSON.stringify(original),s);
 const recovered=readPeople(s);assert.equal(recovered.pairs.length,2);
 const other=recovered.pairs.find(p=>p.conflictOf===pair.id);
 assert.equal(recovered.records.find(p=>p.id===other.a).name,'乙');
 assert.equal(other.context.bride,'b');
 const copy=storage();await importProfiles(JSON.stringify(exportProfiles(s)),copy);assert.deepEqual(readPeople(copy).pairs,recovered.pairs);
});
test('可见导航始终有一项，新盘型只进入已自定义用户的候选菜单',()=>{
 const types=[...chartTypes.pair.slice(0,2),['future','未来','推运']];
 assert.deepEqual(normalizeNavigation(types,{order:['compareB','compareA'],visible:['compareB']}),{order:['compareB','compareA','future'],visible:['compareB']});
 assert.deepEqual(normalizeNavigation(types,{visible:[]}).visible,['compareA']);
});

test('阶段一自定义导航升级时保留顺序与可见集，新用户使用已确认的默认盘型',()=>{
 const old={order:['relocation','report','transit'],visible:['relocation']};
 const migrated=normalizeNavigation(chartTypes.single,old);
 assert.deepEqual(migrated.visible,old.visible);
 assert.deepEqual(migrated.order.slice(0,3),old.order);
 assert.deepEqual(normalizeNavigation(chartTypes.single,null).visible,['report','transit','relocation','secondary','solar']);
 assert.deepEqual(normalizeNavigation(chartTypes.pair,null).visible,['compareA','compareB','composite','davison','marksA','marksB']);
});
