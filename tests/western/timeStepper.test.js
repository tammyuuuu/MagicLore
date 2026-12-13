import test from 'node:test';
import assert from 'node:assert/strict';
import {timeUnits,resolveTarget,stepTarget} from '../../src/western/timeStepper.js';
import {pairDerived,singleDerived} from '../../chart-navigation.js';
const fields={date:'2024-01-31',time:'12:30',zone:'Asia/Shanghai'};
test('time capabilities only for meaningful epochs',()=>{
  for(const [kind] of singleDerived)assert.equal(timeUnits(kind).length>0,!['draconic','harmonic12','harmonic13','twelfth','thirteenth'].includes(kind));
  for(const spec of Object.values(pairDerived))assert.equal(timeUnits(spec.rate).length>0,Boolean(spec.rate));
  assert.deepEqual(timeUnits('solar'),['year']);
});
test('calendar steps retain anchor, elapsed hours follow an instant across DST',()=>{
  const feb=stepTarget(fields,'month',1,31);
  assert.equal(feb.date,'2024-02-29');
  assert.equal(stepTarget({...fields,...feb},'month',1,31).date,'2024-03-31');
  assert.equal(stepTarget({...fields,...feb},'year',1,29).date,'2025-02-28');
  const ny={date:'2024-11-03',time:'01:30',zone:'America/New_York',fold:'-04:00'};
  const next=stepTarget(ny,'hour',1);
  assert.equal(next.time,'01:30:00');assert.equal(next.fold,'-05:00');
  assert.throws(()=>resolveTarget({...ny,fold:''}),/重复/);
  assert.throws(()=>resolveTarget({...ny,date:'2024-03-10',time:'02:30'}),/夏令时/);
});
test('coverage uses UTC in both directions',()=>{
  assert.throws(()=>resolveTarget({...fields,date:'1800-01-01',time:'00:01',zone:'+14:00'}),/范围/);
  assert.throws(()=>resolveTarget({...fields,date:'2100-12-31',time:'23:59',zone:'-10:00'}),/范围/);
  assert.equal(resolveTarget({...fields,date:'2101-01-01',time:'00:01',zone:'+14:00'}).getUTCFullYear(),2100);
});
