import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateWesternChart,houseOf,planetAspects} from '../../src/western/calculateWesternChart.js';
import {compareCharts} from '../../src/western/synastry.js';
import {composite,davison} from '../../src/western/derivedCharts.js';
import {firdaria,profection,transformChart,relationshipTransit} from '../../src/western/advanced.js';
import {specialPoint} from '../../src/western/points.js';
import {lunarOrbit,meanApogee} from '../../src/western/lunarPoints.js';
import {julianTimes} from '../../src/vedic/astronomy.js';
import {lunarNodeLongitude} from '../../src/vedic/nodes.js';
import {splitLongitude} from '../../src/vedic/zodiac.js';
import {chartTypes,normalizeNavigation} from '../../chart-navigation.js';
import {wheel} from '../../src/western/wheel.js';
import {renderComparison} from '../../src/western/relationshipView.js';
import {mountPair,mountSingle} from '../../src/western/derivedForm.js';
import {placePlanetSymbols} from '../../src/western/planetSymbolLayout.js';

const fixture=n=>JSON.parse(readFileSync(new URL('./stage'+n+'-reference.json',import.meta.url)));
const {cases,samples}=fixture(4);
const input=({iso,lat,lon})=>({date:iso.slice(0,10),time:iso.slice(11,19),offset:'+00:00',latitude:lat,longitude:lon,system:'placidus'});
const birth=cases.map(input);
const charts=birth.map(calculateWesternChart);
const gap=(a,b)=>Math.abs((a-b+540)%360-180);
const frame=c=>[c.asc,c.mc,...c.cusps];
const error=(v,ref)=>Math.max(...ref.map((x,i)=>gap(x,v[i])));
const longitudes=c=>c.planets.map(p=>p.longitude);
const year=31556926080;
test('Abu Maʿshar • seven lords then nodes, both sects, half-open subperiods and repeat',()=>{
  for(const [i,c] of charts.entries()){
    const start=Date.parse(c.utc),at=ms=>firdaria(c,new Date(ms));
    const {day,periods}=at(start);
    assert.equal(day,cases[i].day);
    assert.deepEqual(periods.map(p=>p.lord),[...(day?['Sun','Venus','Mercury','Moon','Saturn','Jupiter','Mars']:['Moon','Saturn','Jupiter','Mars','Sun','Venus','Mercury']),'NorthNode','SouthNode']);
    const spans=day?[10,8,13,9,11,12,7,3,2]:[9,11,12,7,10,8,13,3,2];
    for(const [j,p] of periods.entries()){
      assert.equal(p.end-p.start,spans[j]*year);
      assert.equal(at(p.end-1).current.lord,p.lord);
      assert.equal(at(p.end).current.lord,periods[(j+1)%9].lord);
      assert.equal(p.children.length,j<7?7:0);
      for(const [k,q] of p.children.entries()){
        assert.equal(q.lord,periods[(j+k)%7].lord);
        assert.ok(Math.abs((q.end-q.start)*7-spans[j]*year)<7);
        assert.equal(at(q.start).sub.lord,q.lord);assert.equal(at(q.end-1).sub.lord,q.lord);
      }
    }
    assert.equal(at(start+75*year).cycle,1);
    assert.throws(()=>at(start-1));
  }
});
test('annual whole-sign profection • local birthday, leap day, age zero, traditional ruler',()=>{
  const c=calculateWesternChart({...birth[2],system:'whole',offset:'+09:30',time:'01:05:00'});
  const at=iso=>profection(c,new Date(iso));
  assert.equal(at(c.utc).house,1);
  assert.equal(at('1989-02-27T15:34:59Z').house,1);
  assert.equal(at('1989-02-27T15:35:00Z').house,2);
  assert.equal(at('2000-02-28T15:35:00Z').house,1);
  for(let i=0;i<12;i++){
    const r=at((1988+i)+'-03-01T00:00Z');
    assert.equal(r.house,i+1);assert.equal(r.sign,(Math.floor(c.asc/30)+i)%12);
    assert.equal(r.lord,['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'][r.sign]);
    assert.equal(r.state.p.name,r.lord);
  }
});
test('Swiss • lunar points over 108 monthly samples, 1801–2099',()=>{
  const max=[0,0,0,0,0];
  for(const [iso,mean,node,apogee,osc] of samples){
    const d=new Date(iso),{jde}=julianTimes(d),r=lunarOrbit(d);
    const values=[lunarNodeLongitude(jde,'mean'),lunarNodeLongitude(jde,'true'),r.node,meanApogee(jde),r.apogee];
    [mean,node,node,apogee,osc].forEach((x,i)=>max[i]=Math.max(max[i],gap(values[i],x)));
  }
  console.log('POINTS',...max);
  max.forEach((e,i)=>assert.ok(e<[.006,.27,.011,.006,.16][i]));
});
test('Swiss • fortune by sect, Lahiri four systems, whole sign alignment',()=>{
  const max=[0,0,0];
  for(const [i,f] of cases.entries()){
    const chart=charts[i],fortune=specialPoint(chart,'Fortune');
    assert.equal(fortune.formula.startsWith('昼'),f.day);
    max[0]=Math.max(max[0],gap(fortune.longitude,f.fortune));
    for(const [system,ref] of Object.entries(f.frames)){
      const sid=calculateWesternChart({...birth[i],system,zodiac:'lahiri'});
      max[1]=Math.max(max[1],error(frame(sid),ref));max[2]=Math.max(max[2],error(longitudes(sid),f.sidereal));
      assert.ok(gap(specialPoint(sid,'Fortune').longitude,fortune.longitude-(chart.asc-sid.asc))<1e-8);
      if(system==='whole')assert.equal(sid.cusps[0],Math.floor(sid.asc/30)*30);
    }
  }
  console.log('FORTUNE FRAME PLANETS',...max);
  max.forEach((e,i)=>assert.ok(e<[.003,.007,.0071][i]));
});
test('Swiss • transformed longitudes, no invented harmonic houses, draconic house invariance',()=>{
  for(const kind of ['twelfth','thirteenth','harmonic12','harmonic13','draconic']){
    let max=0,axes=0;
    for(const [i,natal] of charts.entries()){
      const {tropical:t,north}=cases[i],result=transformChart(natal,kind);
      const expected=t.planets.map(x=>kind==='twelfth'?30*Math.floor(x/30)+12*(x%30):kind==='harmonic12'?x*12:kind==='draconic'?x-north:13*x);
      max=Math.max(max,error(longitudes(result),expected.map(x=>(x+360)%360)));
      if(kind==='draconic'){
        axes=Math.max(axes,error(frame(result),frame(t).map(x=>x-north)));
        assert.deepEqual(result.planets.map(p=>p.house),natal.planets.map(p=>p.house));
        assert.equal(result.planets.at(-2).longitude,0);
      }else if(kind.startsWith('harmonic')){
        assert.equal(result.cusps.length,0);assert.ok(result.planets.every(p=>p.house===null));
        assert.doesNotMatch(wheel(result),/western-house-number|>ASC</);
      }else assert.deepEqual(frame(result),frame(natal));
    }
    console.log('TRANSFORM',kind,max,axes);
    assert.ok(max<(kind==='draconic'?.015:.1)&&axes<.009);
  }
  const c={...charts[0],planets:[{name:'Sun',longitude:32.5},{name:'NorthNode',longitude:150}]};
  assert.equal(transformChart(c,'twelfth').planets[0].longitude,60);
  assert.equal(transformChart(c,'harmonic12').planets[0].longitude,30);
  assert.equal(transformChart(c,'thirteenth').planets[0].longitude,62.5);
});
test('Swiss • relationship transits, 200 cross cells, static inner houses and target positions',()=>{
  const ref=fixture(2),a=birth[0],b={...birth[1],time:'18:20:00'};
  for(const [kind,inner] of [['composite',composite(charts[0],calculateWesternChart(b))],['davison',davison(a,b)]]){
    const target=relationshipTransit(inner,new Date('2026-07-01T12:00:00Z')),cross=compareCharts(inner,target);
    const p=error(longitudes(target),ref.sky.planets),h=error(frame(target),frame(ref[kind]));
    console.log('TRANSIT',kind,p,h);assert.ok(p<.02&&h<.01);
    for(const [i,x] of ref.sky.planets.entries()){
      assert.equal(target.planets[i].house,houseOf(x,ref[kind].cusps));
      for(const [j,y] of ref[kind].planets.entries()){
        const expected=[[0,8],[60,4],[90,6],[120,6],[180,8]].find(([a,orb])=>Math.abs(gap(x,y)-a)<=orb);
        assert.equal(cross.matrix[i][j]?.angle,expected?.[0]);
      }
    }
  }
});
test('boundary rules and old navigation preferences',()=>{
  const cusps=Array.from({length:12},(_,i)=>(350+i*30)%360);
  assert.equal(houseOf(349.999999,cusps),12);assert.equal(houseOf(350,cusps),1);
  assert.equal(houseOf(0,cusps),1);assert.equal(houseOf(20,cusps),2);
  assert.equal(splitLongitude(360).signIndex,0);assert.equal(splitLongitude(30).signIndex,1);
  const points=longitude=>[{name:'Sun',longitude:0},{name:'Moon',longitude}];
  assert.equal(planetAspects(points(96),{}).length,1);
  assert.equal(planetAspects(points(96.000001),{}).length,0);
  assert.equal(planetAspects(points(90),{disabledAspects:[90]}).length,0);
  assert.equal(planetAspects(points(90),{aspectOrbs:{90:0}}).length,1);
  assert.equal(chartTypes.pair.length,16);
  const old={visible:['lunar','report'],order:['report','lunar']};
  const saved=normalizeNavigation(chartTypes.single,old);
  assert.deepEqual(saved.visible,old.visible);assert.deepEqual(saved.order.slice(0,2),old.order);
  assert.ok(saved.order.includes('firdaria'));
});
test('lazy entries import without a DOM and geocentric cache isolates frames and callers',()=>{
  for(const f of [renderComparison,mountPair,mountSingle])assert.equal(typeof f,'function');
  const original=calculateWesternChart(birth[0]);
  const other=calculateWesternChart({...birth[0],latitude:0,longitude:0,system:'whole'});
  assert.deepEqual(longitudes(original),longitudes(other));
  assert.notDeepEqual(original.planets.map(p=>p.house),other.planets.map(p=>p.house));
  other.planets[0].longitude=0;
  assert.deepEqual(longitudes(calculateWesternChart(birth[0])),longitudes(original));
  const osc=calculateWesternChart({...birth[0],nodeType:'osculating'});
  assert.notEqual(osc.planets.at(-2).longitude,original.planets.at(-2).longitude);
  assert.equal(transformChart(osc,'draconic').planets.at(-2).longitude,0);
  assert.equal(calculateWesternChart({...birth[0],astrologyMode:'classical'}).planets.length,9);
});
test('dense wraparound • annotations fit each ring, true coordinates unchanged',()=>{
  const points=Array.from({length:15},(_,i)=>({longitude:(359.9+i*.02)%360}));
  const before=structuredClone(points);
  for(const r of [171,198,217]){
    const pos=placePlanetSymbols(points,d=>[r*Math.cos(d*Math.PI/180),r*Math.sin(d*Math.PI/180)],52,true);
    for(const [i,p] of pos.entries())for(const q of pos.slice(i+1)){
      assert.ok(Math.hypot(p.position[0]-q.position[0],p.position[1]-q.position[1])>=52);
    }
  }
  assert.deepEqual(before,points);
});
