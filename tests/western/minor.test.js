import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {minorManifest} from '../../src/western/minorVersion.js';
import {positions,download,decade,decodeMinor} from '../../src/western/minorTable.js';
import {extendChart} from '../../src/western/minorEngine.js';
import {composite,davison,secondary,tertiary,solarArc,relationshipProgression} from '../../src/western/derivedCharts.js';
import {transformChart,relationshipTransit} from '../../src/western/advanced.js';
import {compareCharts} from '../../src/western/synastry.js';
import {calculateWesternChart,PLANETS} from '../../src/western/calculateWesternChart.js';
import {placePlanetSymbols} from '../../src/western/planetSymbolLayout.js';
const read=name=>readFileSync('assets/ephemeris/minor/v1/'+name,'utf8');
const names=['Chiron','Ceres','Pallas','Juno','Vesta'];
const data=new Map();
let calls=0,quota=false,offline=false;
globalThis.document={baseURI:'https://example.test/magiclore/'};
globalThis.caches={open:async()=>({
  match:url=>data.get(url.href)?.clone(),delete:url=>data.delete(url.href),
  put:(url,r)=>{if(quota)throw Error('QuotaExceededError');data.set(url.href,r);}
})};
globalThis.fetch=async url=>{calls++;if(offline)throw Error('offline');return new Response(read(url.pathname.split('/').pop()));};
test('all frozen digests, dates, concurrent lookup, offline, quota, retry and corrupt cache',async()=>{
  assert.equal(Object.keys(minorManifest).length,31);
  const stamp=Date.UTC(1992,1,29);
  assert.throws(()=>decade(Date.UTC(2101,0,1)));assert.throws(()=>decade(Date.UTC(1800,0,1)-1));
  await Promise.all([positions(stamp,[0,1]),positions(stamp,[3,4])]);assert.equal(calls,1);
  const url=[...data.keys()][0];data.set(url,new Response('bad'));
  const cancel=new AbortController();await download(cancel.signal,i=>{if(i===2)cancel.abort();});
  quota=true;await positions(Date.UTC(1872,0,1),[4]);quota=false;
  offline=true;await assert.rejects(()=>positions(Date.UTC(1831,0,1),[0]));offline=false;
  await positions(Date.UTC(1831,0,1),[0]);
  assert.equal(await download(new AbortController().signal,()=>{}),31);
  assert.ok((await data.get(url).clone().text()).includes('MagicLoreMinorData'));
  offline=true;const prior=calls;
  assert.equal(await download(new AbortController().signal,()=>{}),31);assert.equal(calls,prior);
  for(const [year,[file]] of Object.entries(minorManifest)){
    const body=read(file).split('"')[1];await decodeMinor(body,+year);
    await assert.rejects(()=>decodeMinor((body[0]==='A'?'B':'A')+body.slice(1),+year));
  }
  offline=false;
});
test('optional positions follow both epochs, geometric transforms, layers and existing aspects',async()=>{
 const input={date:'1993-07-26',time:'14:20',offset:'+08:00',longitude:121.47,latitude:31.23,system:'placidus'};
 const other={...input,date:'1994-07-26'},a=calculateWesternChart(input),b=calculateWesternChart(other);
 const future=new Date('2026-12-13T00:00:00Z');
 const enriched=await extendChart(a,names,true);
 assert.equal(a.planets.length+5,enriched.planets.length);
 assert.ok(names.every(n=>!PLANETS.includes(n)));
 assert.ok(enriched.aspects.some(h=>names.includes(h.a)||names.includes(h.b)));
 const quiet=await extendChart(a,names,false);
 assert.deepEqual(quiet.aspects,a.aspects);
 assert.ok(!compareCharts(quiet,b).innerPlanets.some(p=>p.minor));
 assert.ok(compareCharts(enriched,b).innerPlanets.some(p=>p.minor));
 const mark=(chart)=>chart.planets.find(p=>p.name==='Chiron');
 for(const kind of ['harmonic12','harmonic13','twelfth','thirteenth','draconic']){
   const chart=transformChart(a,kind),p=mark(await extendChart(chart,names,true));
   assert.equal(p.longitude,chart.minorTransform(mark(enriched).longitude));assert.equal(p.speed,null);
   assert.equal(p.house===null,kind.startsWith('harmonic'));
 }
 for(const chart of [secondary(input,future),tertiary(input,future)]){
   const p=mark(await extendChart(chart,names,true));
   assert.ok(p.formula.includes('推运星历日'));assert.equal(p.longitude,(await positions(Date.parse(chart.utc),[0]))[0].longitude);
 }
 const arc=solarArc(input,future,a);assert.equal(mark(await extendChart(arc,names,true)).speed,null);
 for(const family of ['davison','composite','marksA','marksB']){
  for(const rate of ['secondary','tertiary']){
   const result=await extendChart(relationshipProgression(family,rate,input,other,future),names,true);
   assert.equal(mark(result).speed===null,family==='composite');
  }
 }
 const ref=composite(a,b);
 assert.deepEqual(mark(await extendChart(ref,names,true)),mark(await extendChart(composite(b,a),names,true)));
 assert.ok(Number.isFinite(mark(await extendChart(relationshipTransit(davison(input,other),future),names,true)).speed));
 const crowd=placePlanetSymbols(names.map(name=>({name,longitude:20})),(v,r=200)=>[r*Math.cos(v*Math.PI/180),r*Math.sin(v*Math.PI/180)]);
 assert.ok(crowd.every((p,i)=>crowd.slice(i+1).every(q=>Math.hypot(p.position[0]-q.position[0],p.position[1]-q.position[1])>=38)));
});


test('only an exactly opposed optional midpoint is omitted; historical near-station stays explicit',async()=>{
 const input={date:'1820-01-13',time:'12:00',offset:'+00:00',latitude:45,longitude:3,system:'equal'};
 const natal=calculateWesternChart(input);
 const epoch=natal.utc,second='1820-01-14T12:00:00.000Z';
 const lookup=ms=>[10,20].map((longitude,i)=>({longitude:longitude+(ms===Date.parse(second)&&i===0?180:0),speed:0.000001}));
 const pair=await extendChart({...natal,minorEpochs:[epoch,second]},names.slice(0,2),true,lookup);
 assert.equal(pair.minorWarnings.length,1);
 assert.ok(pair.minorWarnings[0].includes('凯龙'));
 assert.equal(pair.planets.at(-1).name,'Ceres');assert.equal(pair.planets.at(-1).retrograde,null);
 assert.equal(pair.planets.length,natal.planets.length+1);
 const single=await extendChart(natal,names.slice(0,2),false,lookup);
 assert.match(single.planets.at(-1).formula,/近驻.*历史/);
});

test('frozen Horizons irregular and solar-conjunction coordinates',async()=>{
 const samples=JSON.parse(readFileSync(new URL('./minor-reference.json',import.meta.url)));
 for(const [index,jd,reference,limit] of samples){
   const ms=(jd-2440587.5)*86400000;
   const [point]=await positions(ms,[index]);
   assert.ok(Math.abs((point.longitude-reference+540)%360-180)*3600<=limit);
 }
});
