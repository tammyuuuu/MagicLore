import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateVedicChart} from '../../src/vedic/calculateVedicChart.js';
import {calculateNavamsa} from '../../src/vedic/navamsa.js';
import {calculateHora} from '../../src/vedic/hora.js';
import {calculateDasamsa} from '../../src/vedic/dasamsa.js';
import {placement} from '../../src/vedic/ui/vargaSelection.js';
import {periodAt} from '../../src/vedic/ui/dashaSelection.js';
const input={date:'2000-01-01',time:'12:00',gender:'male',longitude:116.4,latitude:39.9,place:'北京',timezoneOffset:'+08:00'};
for(const ayanamsaMode of ['lahiri','pushya_paksha']){
  const base=calculateVedicChart(input,{ayanamsaMode});
  test(ayanamsaMode+' nine stable identities across four actual house maps',()=>{
    for(const chart of [base,calculateNavamsa(base),calculateHora(base),calculateDasamsa(base)]){
      for(const raw of chart.grahas){
        const p=placement(chart,raw.name);
        assert.deepEqual([p.house,p.sign,p.longitude],[raw.bhava,raw.sign,raw.siderealLongitude]);
        assert.equal(chart.houses[p.house-1].sign,p.sign);
        assert.equal(p.natalNakshatra,chart===base?raw.nakshatra:null);
        assert.equal(p.projectedNakshatra,null);
        assert.equal(p.transitNakshatra,null);
        const transit=placement(chart,raw.name,'transit');
        assert.equal(transit.natalNakshatra,null);
        assert.equal(transit.transitNakshatra,chart===base?raw.nakshatra:null);
        assert.equal(p.retrograde,chart===base?raw.retrograde:null);
        assert.equal(p.dignity,chart===base?raw.dignity:null);
      }
      assert.equal(placement(chart,'Pluto'),null);
    }
    assert.equal(placement(calculateNavamsa(base),'Sun').house,ayanamsaMode==='lahiri'?9:10);
  });
  test(ayanamsaMode+' Vimshottari birth balance, midnight and half-open handovers',()=>{
    assert.equal(periodAt(base,+base.utc-1),-1);assert.equal(periodAt(base,+base.utc),0);
    base.dasha.timeline.forEach((p,i)=>{
      assert.equal(periodAt(base,+p.end-1),i);
      assert.equal(periodAt(base,+p.end),i===8?-1:i+1);
    });
    assert.equal(periodAt(base,Date.UTC(2025,0,1)),periodAt(base,Date.UTC(2025,0,1)-1));
    assert.equal(periodAt(base,NaN),-1);
  });
}
