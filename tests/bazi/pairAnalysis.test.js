import test from 'node:test';
import assert from 'node:assert/strict';
import lunar from 'lunar-javascript';
import {baziSnapshot} from '../../src/relationships/baziSnapshot.js';
import {branchLinks,stemLinks,crossSets} from '../../src/relationships/bazi.js';
import {getTenGod} from '../../src/bazi/rules/tenGods.js';
test('四柱与 lunar-javascript 单独排盘、双向十神独立表',()=>{
 for(const [y,m,d,h] of [[2000,1,1,12],[1990,6,15,18],[1988,2,29,8]]){
   const pad=n=>String(n).padStart(2,'0');
   const gender=y===1990?'female':'male';
   const c=baziSnapshot({date:[y,pad(m),pad(d)].join('-'),time:pad(h)+':00',gender,place:'北京',latitude:39.9,longitude:116.4,timezoneId:'Asia/Shanghai'});
   const ec=lunar.Solar.fromYmdHms(y,m,d,h,0,0).getLunar().getEightChar();ec.setSect(2);
   assert.deepEqual(Object.values(c.pillars).map(p=>p.name),[ec.getYear(),ec.getMonth(),ec.getDay(),ec.getTime()]);
   assert.equal(c.cycles.length,8);assert.ok(c.cycles.every(c=>c.endYear===c.startYear+9));
   const yun=ec.getYun(gender==='male'?1:0);
   assert.equal(c.direction,yun.isForward()?'forward':'reverse');
   assert.deepEqual(c.cycles.map(d=>d.pillar),yun.getDaYun(9).slice(1).map(d=>d.getGanZhi()));
 }
 const stems='甲乙丙丁戊己庚辛壬癸';
 for(const a of stems)for(const b of stems)assert.equal(getTenGod(a,b),lunar.LunarUtil.SHI_SHEN[a+b]);
});
test('跨盘配对并列，三支须有两方，规则不宣告成化',()=>{
 assert.deepEqual(stemLinks('甲','己'),['天干五合','甲克己']);assert.deepEqual(stemLinks('乙','丙'),['乙生丙']);
 assert.deepEqual(branchLinks('寅','亥'),['六合','破']);assert.deepEqual(branchLinks('巳','申'),['六合','破','三刑之一对']);assert.deepEqual(branchLinks('午','午'),['自刑字同现']);
 const make=chars=>({pillars:Object.fromEntries(['year','month','day','hour'].map((k,i)=>[k,{branch:chars[i]}]))});
 const groups=crossSets(make('申子辰子'),make('寅卯未未'));assert.ok(!groups.some(x=>x[1]==='申子辰'));
 assert.ok(crossSets(make('申子寅卯'),make('辰辰子辰')).some(x=>x[1]==='申子辰'));
});
test('十二支全部方向组合对照固定规则表',()=>{
 const branches='子丑寅卯辰巳午未申酉戌亥';
 const pairs={
   '六合':'子丑 寅亥 卯戌 辰酉 巳申 午未','冲':'子午 丑未 寅申 卯酉 辰戌 巳亥',
   '害':'子未 丑午 寅巳 卯辰 申亥 酉戌','破':'子酉 丑辰 寅亥 卯午 巳申 未戌',
   '刑':'子卯','三刑之一对':'寅巳 巳申 申寅 丑未 未戌 戌丑','自刑字同现':'辰辰 午午 酉酉 亥亥'
 };
 for(const x of branches)for(const y of branches){
   const expected=Object.entries(pairs).filter(([,s])=>s.split(' ').some(pair=>pair===x+y||pair===y+x)).map(([kind])=>kind);
   assert.deepEqual(branchLinks(x,y).sort(),expected.sort());
 }
});
