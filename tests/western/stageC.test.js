import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encoded,sunAt} from './solarFixture.js';
import {decodeSolarTable} from '../../src/western/solarTable.js';
import {solarReturn,solarFrame} from '../../src/western/derivedCharts.js';
import {calculateWesternChart,calculateHouses,houseOf,planetAspects} from '../../src/western/calculateWesternChart.js';
import {tropicalLongitude,julianTimes} from '../../src/vedic/astronomy.js';
import {pushyaPakshaAyanamsa} from '../../src/vedic/ayanamsa.js';
import {lunarOrbit,meanApogee} from '../../src/western/lunarPoints.js';

const json=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)));
const ref=json('./stage-c-reference.json');
const gap=(x,y)=>Math.abs((x-y+540)%360-180);
function stats(values){
  const sorted=values.toSorted((x,y)=>x-y);
  return [.5,.95,1].map(p=>{
    const i=(values.length-1)*p,lo=Math.floor(i);
    return +(sorted[lo]+(i-lo)*(sorted[Math.ceil(i)]-sorted[lo])).toFixed(7);
  });
}
test('JPL mid-step holdouts, corrupt pack, bracket endpoints',async()=>{
  const pairs=json('./solar-check.json');
  assert.equal(pairs.length,303);
  const errors=pairs.map(([t,lon])=>gap(sunAt(t),lon)*3600);
  console.log('JPL arcsec',stats(errors));
  assert.ok(Math.max(...errors)<.1);
  await assert.rejects(decodeSolarTable(encoded.slice(0,-4)+'AAAA'),/校验/);
  assert.throws(()=>sunAt(Date.UTC(1799,0,1)));
  assert.throws(()=>sunAt(Date.UTC(2102,0,1)));
  for(const t of [Date.UTC(1800,0,-3),Date.UTC(2101,0,4)])assert.ok(Number.isFinite(sunAt(t)));
});
for(const key of ['returns','edges']){
  test('Swiss solar return '+key+' • same epochs and four sites',()=>{
    const rows=ref[key];
    assert.equal(rows.length,key==='returns'?120:12);
    assert.equal(ref.places.length,4);
    // Compare on the exact 120 original epochs. The two UTC year-crossing
    // cases in edges used a different anniversary in 6e0fc8a: do not re-label
    // the corrected search with the old provider as a historical measurement.
    for(const provider of key==='returns'?[ms=>tropicalLongitude('Sun',new Date(ms)),sunAt]:[sunAt]){
      const times=[],angles=[],high=[],worst=[],atSwiss=[];
      for(const [iso,year,time,frames] of rows){
        const birth={date:iso.slice(0,10),time:iso.slice(11,19),offset:iso.slice(-6)};
        let first;
        for(const [i,[latitude,longitude]] of ref.places.entries()){
          const c=solarReturn(birth,year,{latitude,longitude},provider);
          if(i===0){
            first=c.utc;
            times.push(Math.abs(Date.parse(c.utc)-time)/1000);
          }
          assert.equal(c.utc,first);
          const v=[c.asc,c.mc,...c.cusps].map((x,j)=>gap(x,frames[i][j]));
          angles.push(v);
          if(latitude===65)high.push(v);
          if(provider===sunAt){
            // Hold time fixed to distinguish a house-model difference from
            // a shift caused by the solar crossing itself.
            const frame=calculateHouses(new Date(time),time/86400000+2440587.5,latitude,longitude);
            atSwiss.push([frame.asc,frame.mc,...frame.cusps].map((x,j)=>gap(x,frames[i][j])));
          }
          worst.push([Math.max(...v),iso,year,latitude,v.indexOf(Math.max(...v))]);
          assert.ok(Math.abs(c.residual)<1e-6);
          assert.ok(gap(c.natalSun,c.planets[0].longitude)<1e-6);
          assert.equal(c.planets[0].house,houseOf(c.planets[0].longitude,c.cusps));
          assert.deepEqual(c.aspects,planetAspects(c.planets,c.input));
        }
      }
      const summarize=a=>['ASC','MC','cusps'].map((_,i)=>stats(a.flatMap(v=>i===2?v.slice(2):v[i])));
      console.log(JSON.stringify({key,engine:provider===sunAt?'DE441':'baseline',time:stats(times),maxTime:rows[times.indexOf(Math.max(...times))].slice(0,2),axes:summarize(angles),high:summarize(high),maxFrame:worst.sort((a,b)=>b[0]-a[0])[0]}));
      if(provider===sunAt){
        console.log(key,'at Swiss UTC',JSON.stringify(summarize(atSwiss)));
        console.log(key,'each cusp',JSON.stringify(Array.from({length:12},(_,i)=>stats(angles.map(v=>v[i+2])))));
        assert.ok(stats(times)[0]<2.1);
        assert.ok(Math.max(...times)<(key==='returns'?11:22));
        assert.ok(Math.max(...angles.flat())<(key==='returns'?.30:.14));
      }
    }
  });
}
for(const [iso,year,expectedDay] of [
  ['2000-01-01T00:00:00+14:00',2026,'2025-12-30'],
  ['1999-12-31T23:59:58-10:00',2022,'2023-01-01']
]){
  test('civil anniversary across UTC New Year '+iso+' → '+year,()=>{
    const [, ,reference]=ref.edges.find(([stamp,y])=>stamp===iso&&y===year);
    const birth={date:iso.slice(0,10),time:iso.slice(11,19),offset:iso.slice(-6)};
    for(const [latitude,longitude] of ref.places){
      const place={latitude,longitude};
      const chart=solarReturn(birth,year,place,sunAt);
      assert.equal(chart.utc.slice(0,10),expectedDay);
      assert.ok(Math.abs(Date.parse(chart.utc)-reference)<1000);
      assert.equal(Date.parse(solarReturn(birth,Number(iso.slice(0,4)),place,sunAt).utc),Date.parse(iso));
    }
  });
}
test('zero anniversary at the lower UTC limit and a crossing outside coverage',()=>{
  const birth={date:'1800-01-01',time:'00:00:00',offset:'+00:00',latitude:0,longitude:0};
  assert.equal(solarReturn(birth,1800,{},sunAt).utc,'1800-01-01T00:00:00.000Z');
  assert.throws(()=>solarReturn({...birth,date:'2000-01-01',offset:'+14:00'},1800,{},sunAt),/实际返照时刻超出/);
});
test('solar-specific frame does not contaminate the ordinary natal cache or switch house systems',()=>{
  const b={date:'2000-01-01',time:'12:00',offset:'+08:00',latitude:39,longitude:116};
  const raw=calculateWesternChart(b),before=structuredClone(raw);
  const c=solarReturn(b,2026,{latitude:69,system:'equal'},sunAt);
  const natal=solarFrame(raw,c.natalSun);
  assert.equal(natal.planets[0].longitude,sunAt(Date.parse(raw.utc)));
  assert.deepEqual(raw,before);
  assert.throws(()=>solarReturn(b,2026,{latitude:66},sunAt),/极圈/);
  for(const [date,time,offset] of [['2000-01-01','00:00','+14:00'],['1999-12-31','23:59','-10:00']]){
    const c=solarReturn({...b,date,time,offset},2026,{},sunAt);
    assert.ok(Math.abs(Date.parse(c.utc)-Date.parse('2026'+date.slice(4)))<4*86400000);
  }
  assert.throws(()=>solarReturn(b,2101,{},sunAt),/2100/);
  assert.throws(()=>solarReturn(b,2026,{}),/太阳表/);
});
test('Swiss Pushya #29 • geometric mean-of-date vs apparent and nutated controls',()=>{
  const rows=ref.pushya.filter(([iso])=>+iso.slice(0,4)>=1800&&+iso.slice(0,4)<=2100);
  const errors=[1,2,3,4].map(i=>stats(rows.map(r=>gap(pushyaPakshaAyanamsa(Date.parse(r[0])/86400000+2440587.5),r[i])*3600)));
  console.log('Pushya arcsec',rows.length,JSON.stringify(errors));
  // The residual is epoch-dependent. Pin both the median and the 1800 maximum.
  assert.deepEqual(errors[0].map(v=>+v.toFixed(5)),[.14712,.33913,.37340]);
  assert.ok(errors.slice(1).every(v=>v[0]>1));
});
test('Rao 06:00 IST anchors • proleptic Gregorian dates, extended epochs diagnostic only',()=>{
  // 500 Jan 1 Julian (Rao) = Jan 2 Gregorian, before the March leap rule.
  const early=pushyaPakshaAyanamsa(julianTimes(new Date(Date.UTC(500,0,2,0,30))).jde);
  console.log('Rao Julian 500',(early*3600-3600-49*60-9.20).toFixed(4));
  const refs=[[1700,18,31,49.71],[1800,19,55,37.30],[1900,21,19,27.11],[2000,22,43,19.12],[2014,22,55,3.87],[2100,24,7,13.48],[2200,25,31,9.91],[2300,26,55,8.55],[3000,36,44,.98]];
  for(const [year,d,m,s] of refs){
    const {jde}=julianTimes(new Date(Date.UTC(year,0,1,0,30)));
    const delta=pushyaPakshaAyanamsa(jde)*3600-(3600*d+60*m+s);
    console.log('Rao',year,delta.toFixed(4));
    if(year>=1800&&year<=2100)assert.ok(Math.abs(delta)<.2);
  }
});
test('Swiss mean and osculating apogee • 732 new epochs',()=>{
  const mean=[],osc=[];
  for(const [stamp,a,b] of ref.apogees){
    const date=new Date(stamp);
    mean.push(gap(a,meanApogee(julianTimes(date).jde)));
    osc.push(gap(b,lunarOrbit(date).apogee));
  }
  console.log('Lilith degrees',stats(mean),stats(osc),ref.apogees[osc.indexOf(Math.max(...osc))][0]);
  assert.equal(osc.length,732);
  assert.ok(Math.max(...mean)<.006&&Math.max(...osc)<.18);
});
