import {sunAt} from './solarFixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateWesternChart,chartAtInstant} from '../../src/western/calculateWesternChart.js';
import {secondary,davison,composite,solarReturn,nearMidpoint,sphereMidpoint} from '../../src/western/derivedCharts.js';
const ref=JSON.parse(readFileSync(new URL('./stage2-reference.json',import.meta.url)));
const a={date:'2000-01-01',time:'12:00',offset:'+08:00',latitude:39.902775,longitude:116.401144,system:'placidus'};
const b={date:'1990-06-15',time:'18:20',offset:'+00:00',latitude:51.4779,longitude:0,system:'placidus'};
const target=new Date('2026-07-01T12:00:00Z');
const difference=(a,b)=>Math.abs((a-b+540)%360-180);
const natal=calculateWesternChart(a),other=calculateWesternChart(b);
for(const [kind,fn] of Object.entries({sky:()=>chartAtInstant(target,b),secondary:()=>secondary(a,target),solar:()=>solarReturn(a,2026,b,sunAt),davison:()=>davison(a,b),composite:()=>composite(natal,other)})){
  test(kind+' independent Swiss/Moshier reference',()=>{
    const c=fn(),r=ref[kind];
    const planetError=Math.max(...r.planets.map((v,i)=>difference(v,c.planets[i].longitude)));
    const cuspError=Math.max(...r.cusps.map((v,i)=>difference(v,c.cusps[i])),difference(r.mc,c.mc),difference(r.asc,c.asc));
    const timeError=r.jd?Math.abs(c.jd-r.jd)*86400:0;
    console.log({kind,planetError,cuspError,timeError});
    assert.ok(planetError<.03);assert.ok(cuspError<(kind==='solar'?.5:.025));assert.ok(timeError<(kind==='solar'?90:.01));
    const arc=(v,start)=>(v-start+360)%360;
    for(const [i,lon] of r.planets.entries()){
      const index=r.cusps.findIndex((start,j)=>arc(lon,start)<arc(r.cusps[(j+1)%12],start));
      assert.equal(c.planets[i].house,index+1);
      for(let j=i+1;j<10;j++){
        const gap=difference(lon,r.planets[j]);
        const expected=[[0,8],[60,4],[90,6],[120,6],[180,8]].find(([angle,orb])=>Math.abs(gap-angle)<=orb);
        const hit=c.aspects.find(h=>h.a===c.planets[i].name&&h.b===c.planets[j].name);
        assert.equal(hit?.angle,expected?.[0]);
      }
    }
    if(kind==='secondary')assert.ok(difference(ref.armc,c.armc)<.001);
    if(kind==='solar')assert.ok(Math.abs(c.residual)<1e-6);
    if(kind==='davison'){assert.ok(Math.abs(c.input.latitude-ref.midpoint[0])<1e-9);assert.ok(difference(c.input.longitude,ref.midpoint[1])<1e-9);}
  });
}
test('midpoints, swaps and undefined boundary cases',()=>{
  assert.equal(nearMidpoint(359,1),0);assert.throws(()=>nearMidpoint(180,0),/对冲/);
  assert.deepEqual(composite(natal,other),composite(other,natal));
  assert.deepEqual(davison(a,b),davison(b,a));
  assert.equal(Math.abs(sphereMidpoint({latitude:0,longitude:179},{latitude:0,longitude:-179}).longitude),180);
  assert.throws(()=>sphereMidpoint({latitude:30,longitude:20},{latitude:-30,longitude:-160}),/对跖/);
  assert.throws(()=>davison(a,{...b,longitude:-74.006,latitude:40.7128}),/极圈|纬度/);
  for(const bad of [{latitude:''},{longitude:null},{offset:'+14:01'},{time:'24:00'},{date:'2026-02-30'}])assert.throws(()=>calculateWesternChart({...a,...bad}));
});

test('Swiss solar crossings for leap birth and near Aries, southern return locations',()=>{
  for(const {born,year,lat,lon,expected} of ref.otherReturns){
    const birth={...a,date:born.slice(0,10),time:born.slice(11,19),offset:born.slice(19)};
    const result=solarReturn(birth,year,{latitude:lat,longitude:lon},sunAt);
    const timeError=Math.abs(result.jd-expected.jd)*86400;
    const cuspError=Math.max(...expected.cusps.map((v,i)=>difference(v,result.cusps[i])));
    const planetError=Math.max(...expected.planets.map((v,i)=>difference(v,result.planets[i].longitude)));
    console.log({year,timeError,cuspError,planetError});
    assert.ok(timeError<90&&cuspError<.5&&planetError<.03);
    assert.equal(solarReturn(birth,year,a,sunAt).utc,result.utc);
  }
});
