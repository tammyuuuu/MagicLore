import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateBaziWithPatterns} from '../../src/bazi/services/analyzeBazi.js';
import {periodSelection} from '../../src/bazi/ui/periodSelection.js';
import {getYearPillar,getMonthPillar} from '../../src/bazi/rules/pillars.js';
import {baziSnapshot} from '../../src/relationships/baziSnapshot.js';
import {overlaps,activeCycle} from '../../src/relationships/periods.js';

const birth={date:'2000-01-01',time:'12:00',gender:'male',longitude:116.4,latitude:39.9,place:'北京',timezoneId:'Asia/Shanghai',trueSolarTime:false,dayBoundaryRule:'midnight'};
const chart=calculateBaziWithPatterns(birth),model=periodSelection(chart);
test('exact query retains the same spring year and term month across an interior luck handover',()=>{
  for(const c of model.cycles){
    const before=model.query(c.start-1),after=model.query(c.start);
    assert.notEqual(before.cycle,after.cycle);
    assert.equal(after.cycle,c);
    for(const x of [before,after]){
      const t=new Date(x.ms),y=getYearPillar(t);
      assert.equal(x.year.pillar,y.name);
      assert.equal(x.month.pillar,getMonthPillar(t,y).name);
    }
    const choices=model.yearChoices(c);
    assert.equal(choices[0].year,after.year.year);
    assert.equal(choices.at(-1).year,model.query(c.end-1).year.year);
    assert.ok(choices.every(y=>c.start<y.end&&y.start<c.end));
  }
});
test('calendar boundaries select half-open periods even outside the eight cycles',()=>{
  assert.throws(()=>model.query(Date.parse(chart.normalizedTime.utcInstant)-1));
  for(const t of ['2000-01-02','2024-02-29','2025-01-01','2099-07-01']){
    const x=model.query(Date.parse(t+'T12:00Z'));
    assert.ok(x.month.start<=x.ms&&x.ms<x.month.end);
    if(x.year.start>=Date.parse(chart.normalizedTime.utcInstant))assert.equal(model.query(x.year.start).month.term,'立春');
    assert.notEqual(model.query(x.month.end).month.term,x.month.term);
    if(t.startsWith('2099'))assert.equal(x.cycle,undefined);
  }
});
test('touching cycle endpoints have no overlap; swapping owners preserves instants',()=>{
  const a=[{pillar:'甲子',start:2,end:6}],b=[{pillar:'乙丑',start:6,end:9}];
  assert.deepEqual(overlaps(a,b),[]);
  b[0].start=5;
  assert.deepEqual(overlaps(a,b),[{a:'甲子',b:'乙丑',start:5,end:6}]);
  assert.deepEqual(overlaps(b,a),[{a:'乙丑',b:'甲子',start:5,end:6}]);
});

test('two time zones keep each UTC handover and disjoint lifetimes have no shared track',()=>{
  const a=baziSnapshot(birth);
  const other={...birth,timezoneId:'America/New_York',longitude:-74,latitude:40.7,place:'纽约',gender:'female'};
  const b=baziSnapshot({...other,date:'1990-06-15',time:'18:00'});
  const spans=overlaps(a.cycles,b.cycles);
  assert.ok(spans.length>0);
  for(const s of spans){
    const x=activeCycle(a.cycles,s.start),y=activeCycle(b.cycles,s.start);
    assert.deepEqual(s,{a:x.pillar,b:y.pillar,start:Math.max(x.start,y.start),end:Math.min(x.end,y.end)});
  }
  const earlier=baziSnapshot({...other,date:'1902-03-01'});
  assert.deepEqual(overlaps(earlier.cycles,a.cycles),[]);
});
