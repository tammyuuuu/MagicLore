import {sunAt} from './solarFixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateWesternChart,chartAtInstant} from '../../src/western/calculateWesternChart.js';
import {solarArc,lunarReturn,tertiary,solarReturn,relationshipProgression} from '../../src/western/derivedCharts.js';
import {pairDerived} from '../../chart-navigation.js';

const fixture=name=>JSON.parse(readFileSync(new URL(name,import.meta.url)));
const ref=fixture('./stage3-reference.json'),stage2=fixture('./stage2-reference.json');
const input=([iso,latitude,longitude])=>({date:iso.slice(0,10),time:iso.slice(11,19),offset:iso.slice(19),latitude,longitude,system:'placidus'});
const delta=(a,b)=>Math.abs((a-b+540)%360-180);
const chartTime=jd=>(jd-2440587.5)*86400000;
const errors=(values,refs)=>Math.max(...refs.map((v,i)=>delta(values[i],v)));
const house=(lon,cusps)=>1+cusps.findIndex((c,i)=>(lon-c+360)%360<(cusps[(i+1)%12]-c+360)%360);
const aspects=[[0,8],[60,4],[90,6],[120,6],[180,8]];
for(const f of ref.cases){
  const a=input(f.a),b=input(f.b),target=new Date(f.target);
  for(const [kind,r] of Object.entries(f.charts)){
    test(kind+' Swiss '+f.target,()=>{
      let result;
      if(kind==='solarArc')result=solarArc(a,target,calculateWesternChart(a));
      else if(kind==='tertiary')result=tertiary(a,target);
      else if(kind==='lunar')result=lunarReturn(a,target,{latitude:f.place[0],longitude:f.place[1]});
      else{
        const {family,rate}=pairDerived[kind];
        result=relationshipProgression(family,rate,a,b,target);
        const reverse=family==='marksA'?'marksB':family==='marksB'?'marksA':family;
        const swapped=relationshipProgression(reverse,rate,b,a,target);
        assert.ok(delta(result.asc,swapped.asc)<1e-8);
        assert.ok(errors(result.planets.map(p=>p.longitude),swapped.planets.map(p=>p.longitude))<1e-8);
      }
      const p=errors(result.planets.map(v=>v.longitude),r.planets);
      const h=errors([result.asc,result.mc,...result.cusps],[r.asc,r.mc,...r.cusps]);
      const n=Math.max(delta(result.planets.at(-2).longitude,r.north),delta(result.planets.at(-1).longitude,(r.north+180)%360));
      const stamps=result.epochs??[result.epoch??result.utc];
      const seconds=Math.max(...(r.epochs??[r.jd]).map((jd,i)=>Math.abs(Date.parse(stamps[i])-chartTime(jd))/1000));
      console.log('REFERENCE',kind,p,h,n,seconds);
      assert.ok(p<0.025&&h<(kind==='lunar'?0.4:0.025)&&n<0.03&&seconds<(kind==='lunar'?60:0.005));
      for(const [i,lon] of r.planets.entries()){
        assert.equal(result.planets[i].house,house(lon,r.cusps));
        for(let j=i+1;j<10;j++){
          const expected=aspects.find(([angle,orb])=>Math.abs(delta(lon,r.planets[j])-angle)<=orb);
          const hit=result.aspects.find(v=>v.a===result.planets[i].name&&v.b===result.planets[j].name);
          assert.equal(hit?.angle,expected?.[0]);
        }
      }
    });
  }
}
test('mean and approximate true lunar nodes against Swiss, including descending nodes',()=>{
  for(const type of ['mean','true']){
    let max=0;
    for(const sample of ref.nodes){
      const chart=chartAtInstant(new Date(sample.utc),{latitude:0,longitude:0,nodeType:type});
      max=Math.max(max,delta(chart.planets.at(-2).longitude,sample[type]),delta(chart.planets.at(-1).longitude,(sample[type]+180)%360));
    }
    console.log('NODE',type,max);assert.ok(max<(type==='mean'?0.02:0.35));
  }
});
test('solar return axes at Swiss crossing vs axes at product crossing',()=>{
  const a=input(ref.cases[0].a),b=input(ref.cases[0].b);
  const samples=[{birth:a,year:2026,place:b,r:stage2.solar},...stage2.otherReturns.map(v=>({
    birth:input([v.born,0,0]),year:v.year,place:{latitude:v.lat,longitude:v.lon},r:v.expected
  }))];
  for(const {birth,year,place,r} of samples){
    const atSwiss=chartAtInstant(new Date(Math.round(chartTime(r.jd))),place);
    const solved=solarReturn(birth,year,place,sunAt);
    const diff=c=>errors([c.asc,c.mc,...c.cusps],[r.asc,r.mc,...r.cusps]);
    console.log('RETURN AXES',year,diff(atSwiss),diff(solved));assert.ok(diff(atSwiss)<0.015&&diff(solved)<0.3);
  }
});
test('inclusive lunar crossing, place independence, progression boundaries and Marks identity',()=>{
  const f=ref.cases[0],a=input(f.a),b=input(f.b),start=new Date(f.a[0]),target=new Date(f.target);
  assert.equal(lunarReturn(a,start,b).utc,start.toISOString());
  assert.equal(lunarReturn(a,target,a).utc,lunarReturn(a,target,b).utc);
  const past=new Date(+start-1000);
  assert.throws(()=>tertiary(a,past));assert.throws(()=>solarArc(a,past,calculateWesternChart(a)));
  assert.equal(solarArc(a,start,calculateWesternChart(a)).arc,0);
  const marksA=relationshipProgression('marksA',null,a,b),marksB=relationshipProgression('marksB',null,a,b);
  assert.notEqual(marksA.origin,marksB.origin);assert.notEqual(marksA.asc,marksB.asc);
  assert.ok(Math.abs(Date.parse(marksA.origin)-(3*start.valueOf()+Date.parse(f.b[0]))/4)<=1);
});
