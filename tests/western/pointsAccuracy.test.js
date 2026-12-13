import test from 'node:test';
import assert from 'node:assert/strict';
import {specialPoint,apogeeCaution} from '../../src/western/points.js';
import {chartAtInstant} from '../../src/western/calculateWesternChart.js';
import {withPoints} from '../../src/western/wheelSettings.js';
import {julianTimes} from '../../src/vedic/astronomy.js';
import {pushyaPakshaAyanamsa} from '../../src/vedic/ayanamsa.js';
import {calculateVedicChart} from '../../src/vedic/calculateVedicChart.js';
import {calculateNavamsa} from '../../src/vedic/navamsa.js';
import {snapshot} from '../../src/relationships/vedic.js';

test('instantaneous apogee alert uses circular distance, both house frames and active orbs',()=>{
  const chart={input:{},planets:[{name:'Sun',longitude:53}],cusps:[17]};
  assert.match(apogeeCaution(359.98,chart),/星座/);
  assert.match(apogeeCaution(16.81,chart),/宫头/);
  assert.match(apogeeCaution(45.1,chart),/容许度/);
  assert.match(apogeeCaution(44.9,chart),/容许度/);
  assert.equal(apogeeCaution(44.7,chart),'');
  chart.input.disabledAspects=[0];
  assert.equal(apogeeCaution(45.1,chart),'');
  chart.input={aspectOrbs:{0:2}};
  assert.equal(apogeeCaution(45.1,chart),'');
  assert.match(apogeeCaution(51,chart,{cusps:[51.1],planets:[]}),/对方宫头、相位/);
});
test('point display does not mutate aspect results or reuse the wrong zodiac',()=>{
  const date=new Date('2000-02-29T04:00:00Z');
  const tropical=chartAtInstant(date,{latitude:39,longitude:116});
  const sidereal=chartAtInstant(date,{...tropical.input,zodiac:'pushya_paksha'});
  const a=pushyaPakshaAyanamsa(julianTimes(date).jde);
  for(const key of ['TrueLilith','MeanLilith']){
    const value=specialPoint(tropical,key);
    assert.equal(value.formula.includes('近似'),key==='TrueLilith');
    assert.ok(Math.abs((value.longitude+360-a)%360-specialPoint(sidereal,key).longitude)<1e-8);
  }
  const original=structuredClone(tropical);
  globalThis.localStorage={getItem:()=>'{"TrueLilith":true,"MeanLilith":true}'};
  try{
    assert.equal(withPoints(tropical).planets.length,original.planets.length+2);
    assert.deepEqual(tropical,original);
  }finally{delete globalThis.localStorage;}
});
test('Pushya choice matches single and pair D1 at distinct epochs and precedes D9',()=>{
  for(const date of ['1990-06-15','2000-02-29']){
    const input={date,time:'12:30',timezoneOffset:'+05:30',latitude:28,longitude:77};
    const pushed=snapshot({...input,ayanamsaMode:'pushya_paksha'});
    assert.equal(snapshot(input).ayanamsaMode,'lahiri');
    const single=calculateVedicChart(input,{ayanamsaMode:'pushya_paksha',nodeType:'true'});
    assert.equal(single.ayanamsa,pushed.ayanamsa);
    assert.deepEqual(pushed.grahas,single.grahas);
    assert.deepEqual(pushed.dasha,single.dasha);
    const d9=calculateNavamsa(pushed);
    assert.equal(d9.ayanamsaMode,'pushya_paksha');
    for(const [i,p] of [...single.grahas,single.lagna].entries()){
      const v=(p.tropicalLongitude-single.ayanamsa+360)%360;
      assert.ok(Math.abs(v-p.siderealLongitude)<1e-8);
      assert.ok(Math.abs(v*9%360-(d9.grahas[i]||d9.lagna).siderealLongitude)<1e-8);
    }
  }
});
