import test from 'node:test';
import assert from 'node:assert/strict';
import {retireOldRelationshipCharts,ensureDefaultPerson,retireDefaultFemalePerson,PEOPLE_KEY,readPeople,savePerson,listPeople,getPerson,getBirthFacts,setPersonDeleted,selectPerson,getSelectedPerson,legacyRecords,personFromLegacy,hideLegacy,exportProfiles,importProfiles,recoverProfiles,initializePeople} from '../../person-store.js';
import {STORES} from '../../profile-store.js';
import {resolveWallTime,offsetSeconds} from '../../profile-time.js';
import {parseCivilTime} from '../../src/bazi/core/time.js';
import {lunarToGregorian} from '../../profile-calendar.js';
import {listOrderedPeople} from '../../person-store.js';
import {orderedProfileKeys,PROFILE_ORDER_KEY} from '../../profile-order.js';
function memory(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k),data};}
const facts=()=>({name:'测试人物',sex:null,notes:'出生证明',birth:{date:{calendar:'gregorian',value:'1995-08-12',isLeapMonth:null,gregorian:'1995-08-12',conversion:null},time:null,place:{status:'unknown',name:null,locationId:null,latitude:null,longitude:null,source:'unknown'},zone:{iana:null,fixedOffset:null,offsetChoice:null},originalInput:{date:'1995-08-12',time:null}}});

test('排盘档案选择器与档案页共享自定义排序，忽略旧键且新档案稳定追加',()=>{
 const s=memory(),a=savePerson({...facts(),name:'甲'},null,s),b=savePerson({...facts(),name:'乙'},null,s),c=savePerson({...facts(),name:'丙'},null,s);
 s.setItem(PROFILE_ORDER_KEY,JSON.stringify(['pair:legacy','person:'+c.id,'person:deleted','person:'+a.id,'person:'+c.id]));
 const rows=listOrderedPeople({},s);assert.deepEqual(rows.map(p=>p.id),[c.id,a.id,b.id]);
 assert.deepEqual(orderedProfileKeys(listPeople({},s).map(p=>'person:'+p.id),s),rows.map(p=>'person:'+p.id));
 setPersonDeleted(c.id,true,s);assert.deepEqual(listOrderedPeople({},s).map(p=>p.id),[a.id,b.id]);
 s.setItem(PROFILE_ORDER_KEY,'invalid');assert.deepEqual(listOrderedPeople({},s).map(p=>p.id),listPeople({},s).map(p=>p.id));
});

test('两页独立选择与清空，重复选择和重开不写档案或覆盖编辑快照',()=>{
 const s=memory(),left=memory(),right=memory(),p=ensureDefaultPerson(s),q=savePerson(facts(),null,s);
 savePerson({...p,name:'新名字'},p.id,s);
 const before=[...s.data];let writes=0;
 const save=left.setItem;left.setItem=(k,v)=>{writes++;save(k,v);};
 for(let i=0;i<5;i++){selectPerson(q.id,s,left);selectPerson(p.id,s,right);ensureDefaultPerson(s);}
 assert.equal(writes,1);assert.equal(getSelectedPerson(s,left).id,q.id);
 assert.equal(getSelectedPerson(s,right).name,'新名字');
 selectPerson(null,s,left);assert.equal(getSelectedPerson(s,left),null);
 assert.deepEqual([...s.data],before);
 recoverProfiles(s);assert.equal(getSelectedPerson(s,right).name,p.name);
 setPersonDeleted(q.id,true,s);recoverProfiles(s);assert.equal(getPerson(q.id,s).deletedAt,null);
});
test('旧 selectedId 仅在初次读取时生效，标签页存储受限仍能选择',()=>{
 const s=memory(),tab=memory(),p=ensureDefaultPerson(s),q=savePerson(facts(),null,s);
 assert.equal(getSelectedPerson(s,tab).id,p.id);
 const data=readPeople(s);data.selectedId=q.id;s.setItem(PEOPLE_KEY,JSON.stringify(data));
 assert.equal(getSelectedPerson(s,tab).id,p.id);assert.equal(getSelectedPerson(s,memory()).id,q.id);
 tab.setItem=()=>{throw Error('quota');};selectPerson(q.id,s,tab);assert.equal(getSelectedPerson(s,tab).id,q.id);
});
test('导入再选人、重开、重复导入后仍能整笔撤销并恢复人物、关系、笔记及旧记录',async()=>{
 const {saveRelationship}=await import('../../person-store.js');
 const {saveNote,NOTES_KEY}=await import('../../notes-store.js');
 const s=memory(),source=memory(),a=ensureDefaultPerson(s),b=savePerson(facts(),null,source),c=savePerson(facts(),null,source);
 saveRelationship({a:b.id,b:c.id},source);
 saveNote({title:'备份笔记',body:'测试',charts:[{personId:b.id,system:'life'}]},source);
 source.setItem(STORES.personal,JSON.stringify([{iso:'2000-01-01'}]));
 source.setItem(PROFILE_ORDER_KEY,JSON.stringify(['person:'+b.id]));
 const keys=[PEOPLE_KEY,NOTES_KEY,STORES.personal,PROFILE_ORDER_KEY];
 const snapshot=()=>keys.map(k=>s.getItem(k)),before=snapshot(),backup=JSON.stringify(exportProfiles(source));
 await importProfiles(backup,s);const after=snapshot();
 assert.equal(readPeople(s).pairs.length,1);
 const journal=s.getItem('magiclore_people_recovery_v1');
 selectPerson(b.id,s);ensureDefaultPerson(s);selectPerson(a.id,s);
 await importProfiles(backup,s);
 assert.equal(s.getItem('magiclore_people_recovery_v1'),journal);
 recoverProfiles(s);assert.deepEqual(snapshot(),before);
 recoverProfiles(s);assert.deepEqual(snapshot(),after);
});
test('快照写入失败回滚，保留上一次可恢复记录',()=>{
 const s=memory(),a=ensureDefaultPerson(s);
 const updated=savePerson({...a,name:'第一次'},a.id,s),write=s.setItem;
 s.setItem=(k,v)=>{if(k==='magiclore_people_recovery_v1')throw Error('quota');write(k,v);};
 assert.throws(()=>savePerson({...updated,name:'第二次'},a.id,s),/quota/);
 s.setItem=write;
 assert.equal(getPerson(a.id,s).name,'第一次');recoverProfiles(s);
 assert.equal(getPerson(a.id,s).name,a.name);
});
test('新建、编辑保持稳定人物 ID，客观资料不补时间地点或排盘选项',()=>{const s=memory(),p=savePerson(facts(),null,s),updated=savePerson({...p,name:'修改名称'},p.id,s);assert.equal(updated.id,p.id);assert.equal(updated.createdAt,p.createdAt);const input=getBirthFacts(p.id,s);assert.equal(input.time,null);assert.equal(input.latitude,null);assert.equal(input.timezoneId,null);assert.ok(input.missing.includes('time'));assert.ok(!('trueSolarTime' in input));assert.equal(listPeople({},s).length,1);});
test('人物删除可恢复，已选档案不悬空，刷新读取后资料完整',()=>{const s=memory(),p=savePerson(facts(),null,s);selectPerson(p.id,s);assert.equal(getSelectedPerson(s).id,p.id);setPersonDeleted(p.id,true,s);assert.equal(getSelectedPerson(s),null);assert.equal(listPeople({},s).length,0);assert.equal(listPeople({includeDeleted:true},s).length,1);setPersonDeleted(p.id,false,s);assert.equal(getPerson(p.id,s).birth.originalInput.date,'1995-08-12');assert.equal(listPeople({},s).length,1);});
test('过期编辑不会覆盖另一页面较新的资料',()=>{const s=memory(),p=savePerson(facts(),null,s);savePerson({...p,notes:'较新修改'},p.id,s);assert.throws(()=>savePerson({...p,notes:'过期编辑'},p.id,s),/其他页面修改/);assert.equal(getPerson(p.id,s).notes,'较新修改');});
test('同名同生日不同 ID 不自动合并，重复导入同一备份不增加条目',async()=>{const a=memory(),b=memory();savePerson(facts(),null,a);savePerson(facts(),null,a);const backup=JSON.stringify(exportProfiles(a));await importProfiles(backup,b);await importProfiles(backup,b);assert.equal(listPeople({},b).length,2);});
test('同 ID 不同内容另存冲突版本，重复导入冲突版本也不会无限复制',async()=>{const a=memory(),b=memory(),p=savePerson(facts(),null,a);await importProfiles(JSON.stringify(exportProfiles(a)),b);savePerson({...p,notes:'另一个版本'},p.id,a);const backup=JSON.stringify(exportProfiles(a));const result=await importProfiles(backup,b);assert.equal(result.conflicts,1);await importProfiles(backup,b);const rows=listPeople({},b);assert.equal(rows.length,2);assert.equal(rows.find(r=>r.id===p.id).notes,'出生证明');assert.equal(rows.find(r=>r.conflictOf===p.id).notes,'另一个版本');});
test('所有旧体系只读投影，不覆盖旧字节、不合并人物；合盘分开提取',()=>{const s=memory();s.setItem(STORES.bazi,JSON.stringify([{savedAt:'old',input:{date:'1995-08-12',time:'14:30:45',place:'上海',longitude:121.47,latitude:31.23,timezoneId:'Asia/Shanghai',trueSolarTime:true},analysis:'研析保留'}]));s.setItem(STORES.personal,JSON.stringify([{iso:'2000-01-01'}]));s.setItem(STORES.relationship,JSON.stringify([{isoA:'2000-01-01',isoB:'2001-02-03'}]));const before=s.getItem(STORES.bazi),rows=legacyRecords(s).rows;assert.equal(rows.length,3);const bazi=personFromLegacy(rows.find(r=>r.type==='bazi'));assert.equal(bazi.birth.time,'14:30:45');assert.equal(bazi.name,'');assert.ok(!('trueSolarTime' in bazi.birth.originalInput));const personal=personFromLegacy(rows.find(r=>r.type==='personal'));assert.equal(personal.birth.time,null);assert.equal(personal.birth.zone.iana,null);const pair=rows.find(r=>r.type==='relationship');assert.equal(personFromLegacy(pair,'a').birth.date.value,'2000-01-01');assert.equal(personFromLegacy(pair,'b').birth.date.value,'2001-02-03');assert.equal(s.getItem(STORES.bazi),before);assert.equal(listPeople({},s).length,0);hideLegacy(rows[0].key,true,s);assert.equal(s.getItem(STORES.bazi),before);assert.ok(readPeople(s).hiddenLegacy.includes(rows[0].key));});
test('旧占星固定偏移不推测 IANA 时区，缺失坐标不转成零',()=>{const p=personFromLegacy({type:'western',ref:'test',record:{input:{date:'2000-01-01',offset:'-05:00',longitude:'',place:'纽约'}}});assert.equal(p.birth.zone.iana,null);assert.equal(p.birth.zone.fixedOffset,'-05:00');assert.equal(p.birth.place.longitude,null);assert.equal(p.birth.place.latitude,null);});
test('损坏旧条目不阻断其他旧档案读取，原内容可完整导出',()=>{const s=memory(),raw=JSON.stringify([null,{iso:'2000-01-01'}]);s.setItem(STORES.personal,raw);const result=legacyRecords(s);assert.equal(result.errors.length,1);assert.equal(result.rows.length,1);assert.equal(exportProfiles(s).stores.personal,raw);});
test('v1 完整旧备份导入和 v2 全量往返保留研析与未知字段',async()=>{const s=memory(),r={input:{date:'2000-01-01',time:'12:34',timezoneId:'Asia/Shanghai',trueSolarTime:true},analysis:'完整研析',future:{field:123}};await importProfiles(JSON.stringify({format:'MagicLore',version:1,stores:{bazi:JSON.stringify([r])}}),s);const p=savePerson(facts(),null,s),target=memory();await importProfiles(JSON.stringify(exportProfiles(s)),target);assert.deepEqual(JSON.parse(target.getItem(STORES.bazi)),[r]);assert.equal(getPerson(p.id,target).id,p.id);assert.equal(getPerson(p.id,target).birth.time,null);});
test('导入前完整校验，未知版本、重复 ID、非法坐标不会改变现有数据',async()=>{const s=memory(),p=savePerson(facts(),null,s),before=s.getItem(PEOPLE_KEY);for(const backup of [{format:'MagicLore',version:99,stores:{}},{format:'MagicLore',version:2,stores:{},peopleRaw:JSON.stringify({schemaVersion:1,records:[p,p],selectedId:null,hiddenLegacy:[]})},{format:'MagicLore',version:2,stores:{},peopleRaw:JSON.stringify({schemaVersion:1,records:[{...p,birth:{...p.birth,place:{...p.birth.place,status:'known',latitude:200}}}],selectedId:null,hiddenLegacy:[]})}])await assert.rejects(()=>importProfiles(JSON.stringify(backup),s));assert.equal(s.getItem(PEOPLE_KEY),before);});
test('跨人物及旧档案导入写入失败回滚，失败不清空原记录',async()=>{const s=memory(),source=memory(),p=savePerson(facts(),null,s),before=s.getItem(PEOPLE_KEY);savePerson({...facts(),name:'新增'},null,source);source.setItem(STORES.personal,JSON.stringify([{iso:'2000-01-01'}]));const set=s.setItem;let failed=false;s.setItem=(key,value)=>{if(key===STORES.personal&&!failed){failed=true;throw Error('quota');}set(key,value);};await assert.rejects(()=>importProfiles(JSON.stringify(exportProfiles(source)),s));assert.equal(s.getItem(PEOPLE_KEY),before);assert.equal(s.getItem(STORES.personal),null);assert.equal(getPerson(p.id,s).name,'测试人物');assert.equal(s.getItem('magiclore_people_pending_v1'),null);});
test('新人物修改前快照可恢复，恢复人物不覆盖后来新增的旧命盘',()=>{const s=memory(),p=savePerson(facts(),null,s);savePerson({...p,name:'编辑后'},p.id,s);const old=JSON.stringify([{input:{date:'2000-01-01'}}]);s.setItem(STORES.bazi,old);recoverProfiles(s);assert.equal(getPerson(p.id,s).name,'测试人物');assert.equal(s.getItem(STORES.bazi),old);});
test('意外中断的事务先恢复原始字节，损坏人物库不自动清空且可原样导出',()=>{const s=memory();s.setItem(PEOPLE_KEY,'broken');assert.throws(()=>readPeople(s));assert.equal(exportProfiles(s).peopleRaw,'broken');s.setItem('magiclore_people_pending_v1',JSON.stringify({version:1,values:{[PEOPLE_KEY]:null}}));initializePeople(s);assert.equal(readPeople(s).records.length,0);});
test('历史中国夏令时取出生当时 +09:00，冬季取 +08:00',()=>{assert.equal(resolveWallTime('1988-07-01','12:00',{iana:'Asia/Shanghai'}).offset,'+09:00');assert.equal(resolveWallTime('1988-01-01','12:00',{iana:'Asia/Shanghai'}).offset,'+08:00');});
test('正常时刻与既有锁定时区库一致，历史秒级及四十五分钟偏移不丢精度',()=>{for(const [date,zone] of [['1905-06-01','Europe/Paris'],['1990-06-15','America/New_York'],['1990-01-15','America/New_York'],['1988-07-01','Asia/Shanghai'],['2000-01-01','Asia/Kathmandu']])assert.equal(offsetSeconds(resolveWallTime(date,'12:34',{iana:zone}).offset),parseCivilTime(date,'12:34',zone).offsetSeconds);assert.equal(resolveWallTime('1905-06-01','12:34',{iana:'Europe/Paris'}).offset,'+00:09:21');});
test('不存在的夏令时时刻不顺延，重复时刻必须明确选择',()=>{assert.equal(resolveWallTime('2024-03-10','02:30',{iana:'America/New_York'}).status,'gap');const fold=resolveWallTime('2024-11-03','01:30',{iana:'America/New_York'});assert.equal(fold.status,'ambiguous');assert.equal(fold.candidates.length,2);assert.equal(resolveWallTime('2024-11-03','01:30',{iana:'America/New_York',offsetChoice:'-05:00'}).utc,'2024-11-03T06:30:00.000Z');});
test('未知时刻不计算瞬间，固定偏移与 IANA 冲突不会静默覆盖',()=>{assert.equal(resolveWallTime('2000-01-01',null,{iana:'Asia/Shanghai'}).status,'unknown-time');assert.equal(resolveWallTime('2000-01-01','12:00',{}).status,'unknown-zone');assert.equal(resolveWallTime('1988-07-01','12:00',{iana:'Asia/Shanghai',fixedOffset:'+08:00'}).status,'conflict');assert.equal(resolveWallTime('2000-01-01','12:00',{fixedOffset:'-05:00'}).utc,'2000-01-01T17:00:00.000Z');});
test('农历春节、闰月和无效日期转换校验，原始日期独立留存',()=>{assert.equal(lunarToGregorian('2024-01-01').gregorian,'2024-02-10');assert.equal(lunarToGregorian('2023-02-01',true).gregorian,'2023-03-22');assert.throws(()=>lunarToGregorian('2024-02-01',true));assert.throws(()=>lunarToGregorian('2024-01-31'));const legacy=personFromLegacy({type:'birth',ref:'lunar',record:{input:{date:'2023-02-01',calendar:'lunar',isLeapMonth:true}}});assert.equal(legacy.birth.date.calendar,'lunar');assert.equal(legacy.birth.date.gregorian,null);assert.equal(legacy.birth.originalInput.date,'2023-02-01');});
test('农历备份的派生公历不匹配时整批拒绝，保留原库',async()=>{const s=memory(),source=memory(),f=facts();f.birth.date={calendar:'lunar',value:'2024-01-01',isLeapMonth:false,gregorian:'2024-02-11',conversion:null};savePerson(f,null,source);await assert.rejects(()=>importProfiles(JSON.stringify(exportProfiles(source)),s));assert.equal(s.getItem(PEOPLE_KEY),null);});

test('现居地点可选，保存编辑与备份导入完整保留，非法坐标不写入',async()=>{const s=memory(),target=memory(),residence={place:{status:'known',name:'广东省深圳市',locationId:'test',latitude:22.54,longitude:114.06,source:'catalogue'},zone:{iana:'Asia/Shanghai',fixedOffset:null,offsetChoice:null}};const p=savePerson({...facts(),residence},null,s);const edited=savePerson({...p,name:'更新'},p.id,s);assert.deepEqual(edited.residence,residence);await importProfiles(JSON.stringify(exportProfiles(s)),target);assert.deepEqual(getPerson(p.id,target).residence,residence);const before=s.getItem(PEOPLE_KEY);assert.throws(()=>savePerson({...edited,residence:{...residence,place:{...residence.place,latitude:100}}},p.id,s),/经纬度/);assert.equal(s.getItem(PEOPLE_KEY),before);assert.equal(savePerson(facts(),null,s).residence,undefined);});

test('默认档案可添加到旧档案库，重复打开和删除不重建',()=>{
 const s=memory(),p=ensureDefaultPerson(s);assert.equal(p.birth.date.value,'2000-01-01');assert.equal(p.birth.time,'12:00');assert.equal(p.birth.zone.iana,'Asia/Shanghai');assert.equal(getSelectedPerson(s).id,p.id);assert.equal(p.sex,'male');assert.equal(ensureDefaultPerson(s),null);setPersonDeleted(p.id,true,s);assert.equal(ensureDefaultPerson(s),null);
 const legacy=memory();legacy.setItem(STORES.personal,JSON.stringify([{iso:'1990-01-01'}]));assert.equal(ensureDefaultPerson(legacy).sex,'male');assert.equal(listPeople({},legacy).length,1);assert.equal(JSON.parse(legacy.getItem(STORES.personal))[0].iso,'1990-01-01');
});

test('已生成的默认档案只补空缺性别，保留用户选择',()=>{
 const s=memory(),p=ensureDefaultPerson(s);savePerson({...p,sex:null},p.id,s);assert.equal(ensureDefaultPerson(s).sex,'male');const current=getPerson(p.id,s);savePerson({...current,sex:'female'},p.id,s);assert.equal(ensureDefaultPerson(s),null);assert.equal(getPerson(p.id,s).sex,'female');
});

test('补添默认档案不覆盖原人物及当前选择',()=>{
 const s=memory(),p=savePerson(facts(),null,s);selectPerson(p.id,s);ensureDefaultPerson(s);assert.equal(listPeople({},s).length,2);assert.equal(getSelectedPerson(s).id,p.id);assert.equal(getPerson(p.id,s).name,p.name);
});

test('默认现居北京，补全旧默认档案但不覆盖手动地点',()=>{
 const s=memory(),p=ensureDefaultPerson(s);assert.equal(p.residence.place.name,'北京');assert.equal(p.residence.zone.iana,'Asia/Shanghai');savePerson({...p,residence:null},p.id,s);assert.equal(ensureDefaultPerson(s).residence.place.name,'北京');const updated=getPerson(p.id,s);updated.residence.place.name='上海';savePerson(updated,p.id,s);assert.equal(ensureDefaultPerson(s),null);assert.equal(getPerson(p.id,s).residence.place.name,'上海');
});

test('移除预置女档案与默认合盘，不影响其他人物，且允许恢复',()=>{
 const s=memory(),male=ensureDefaultPerson(s),female={...male,id:'magiclore-default-female-20000101',name:'默认档案（女）',sex:'female'};
 const data=readPeople(s);data.records.push(female);data.selectedId=female.id;s.setItem(PEOPLE_KEY,JSON.stringify(data));s.removeItem('magiclore_single_default_v1');
 s.setItem(STORES.relationship,JSON.stringify([{id:male.id+'_'+female.id,isoA:'2000-01-01',isoB:'2000-01-01',personAId:male.id,personBId:female.id},{id:'custom-pair',isoA:'2000-01-01',isoB:'2000-01-01',personAId:male.id,personBId:male.id}]));
 retireDefaultFemalePerson(s);assert.equal(listPeople({},s).length,1);assert.ok(getPerson(female.id,s).deletedAt);assert.equal(readPeople(s).hiddenLegacy.length,1);assert.equal(readPeople(s).selectedId,null);setPersonDeleted(female.id,false,s);retireDefaultFemalePerson(s);assert.equal(listPeople({},s).length,2);
});

test('收起全部日期旧合盘但保留人物关联合盘，恢复后不重复收起',()=>{
 const s=memory(),rows=[{isoA:'1995-02-07',isoB:'2000-02-09'},{isoA:'1999-07-07',isoB:'2000-02-09'},{isoA:'2000-01-01',isoB:'2000-01-01',personAId:'person-a',personBId:'person-b'}];s.setItem(STORES.relationship,JSON.stringify(rows));const before=s.getItem(STORES.relationship);retireOldRelationshipCharts(s);assert.equal(readPeople(s).hiddenLegacy.length,2);assert.equal(s.getItem(STORES.relationship),before);const key=readPeople(s).hiddenLegacy[0];hideLegacy(key,false,s);retireOldRelationshipCharts(s);assert.equal(readPeople(s).hiddenLegacy.length,1);
});

test('默认档案移除男后缀且不覆盖用户改名',()=>{
 const s=memory(),p=ensureDefaultPerson(s);assert.equal(p.name,'默认档案');savePerson({...p,name:'默认档案（男）'},p.id,s);assert.equal(ensureDefaultPerson(s).name,'默认档案');const updated=getPerson(p.id,s);savePerson({...updated,name:'我的人物'},p.id,s);ensureDefaultPerson(s);assert.equal(getPerson(p.id,s).name,'我的人物');
});
