import test from 'node:test';
import assert from 'node:assert/strict';
import {baziSnapshot} from '../../src/relationships/baziSnapshot.js';
import {timedCycles,annualAt,spring} from '../../src/bazi/ui/luckTiming.js';
import {queryTime,activeCycle,overlaps,rangeLabel} from '../../src/relationships/periods.js';
import {calculateBaziWithPatterns} from '../../src/bazi/services/analyzeBazi.js';

const input={date:'2000-01-01',time:'12:00',gender:'male',longitude:116.4,latitude:39.9,place:'北京',timezoneId:'Asia/Shanghai'};
const a=baziSnapshot(input),b=baziSnapshot({...input,gender:'female',date:'1990-06-15',time:'18:00'});
test('exact handover • each half-open boundary and pair overlap are symmetric',()=>{
  for(const c of [a,b]){
    assert.equal(c.startDate,new Date(c.cycles[0].start).toISOString());
    for(const [i,cycle] of c.cycles.entries()){
      assert.equal(activeCycle(c.cycles,cycle.start-1),c.cycles[i-1]);
      assert.equal(activeCycle(c.cycles,cycle.start),cycle);
      assert.equal(activeCycle(c.cycles,cycle.end-1),cycle);
      assert.equal(activeCycle(c.cycles,cycle.end),c.cycles[i+1]);
    }
  }
  const rows=overlaps(a.cycles,b.cycles);
  assert.deepEqual(rows,overlaps(b.cycles,a.cycles).map(r=>({...r,a:r.b,b:r.a})));
  for(const [i,r] of rows.entries()){
    assert.equal(activeCycle(rows,r.start-1),rows[i-1]);
    assert.equal(activeCycle(rows,r.start),r);
    assert.equal(activeCycle(a.cycles,r.start).pillar,r.a);
    assert.equal(activeCycle(b.cycles,r.end-1).pillar,r.b);
  }
  const at=queryTime('2026-03-01','12:00');
  console.log('A',a.startDate,activeCycle(a.cycles,at),'B',b.startDate,activeCycle(b.cycles,at),'overlap',rangeLabel(activeCycle(rows,at)),rows.length);
  assert.equal(rangeLabel(activeCycle(rows,at)),'2023-08-05 23:25:52.196 至 2028-03-13 03:19:58.815');
  assert.deepEqual(overlaps([{start:0,end:1}],[{start:1,end:2}]),[]);
});
test('立春、交运、跨年及闰日分别判断，UTC 输入不自动规范化无效时刻',()=>{
  const t=spring(2024);
  assert.deepEqual(annualAt(t-1),{year:2023,pillar:'癸卯'});
  assert.deepEqual(annualAt(t),{year:2024,pillar:'甲辰'});
  assert.equal(annualAt(queryTime('2025-01-01','00:00')).year,2024);
  assert.equal(activeCycle(a.cycles,t-1),activeCycle(a.cycles,t));
  const cycles=timedCycles({startDate:'2000-02-29T23:59:59.999Z',cycles:[{},{}]});
  assert.equal(cycles[0].end,queryTime('2010-02-28','23:59:59.999'));
  assert.equal(cycles[1].end,queryTime('2020-02-29','23:59:59.999'));
  assert.throws(()=>queryTime('1900-02-29','12:00'));
  assert.throws(()=>queryTime('2024-02-29','24:00'));
});
test('personal solar-time setting is respected, pair snapshot remains civil / midnight',()=>{
  const custom={...input,longitude:87.6,time:'00:30',trueSolarTime:true,dayBoundaryRule:'zi_hour'};
  const personal=calculateBaziWithPatterns({...custom,dayBoundaryRule:'midnight'});
  const pair=baziSnapshot(custom);
  const civil=baziSnapshot({...custom,trueSolarTime:false,dayBoundaryRule:'midnight'});
  assert.deepEqual(pair,civil);
  assert.equal(personal.normalizedTime.usedTimeBasis,'true_solar');
  assert.notEqual(personal.calculatedResult.day.name,pair.pillars.day.name);
  assert.equal(timedCycles(personal.luckCycles)[0].start,Date.parse(personal.luckCycles.startDate));
});
