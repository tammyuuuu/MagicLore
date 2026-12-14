import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {searchSegment,DAY,arc,clipped} from '../../src/western/events/search.js';
import {tropicalLongitude} from '../../src/vedic/astronomy.js';
const start=Date.UTC(2024,0,1);
const q={body:'Mercury',target:{name:'Sun',longitude:0},kinds:['aspect','ingress','station'],angles:[0],orbs:{0:1}};
const offset=f=>t=>f((t-start)/DAY);
test('zero crossing, window directions, exact at partition boundary and disabled orb',()=>{
 const lon=offset(x=>(359+2*x)%360);
 const scan=(a,b,orbs=q.orbs)=>searchSegment({...q,orbs},a,b,lon);
 const all=scan(start,start+2*DAY);
 assert.deepEqual(all.filter(x=>x.target).map(x=>x.kind),['enter','exact','leave']);
 assert.equal(all.find(x=>x.kind==='ingress').sign,0);
 assert.deepEqual([...scan(start,start+DAY/2),...scan(start+DAY/2,start+2*DAY)],all);
 assert.deepEqual(scan(start,start+2*DAY,{0:0}).filter(x=>x.target).map(x=>x.kind),['exact']);
 assert.equal(scan(start,start+2*DAY,{0:-1}).filter(x=>x.target).length,0);
 assert.deepEqual(clipped(q,0.5),[0]);
});
test('folded separation, 180-degree branch dedup and overlapping orbs',()=>{
 const scan=(angles,orbs,lon)=>searchSegment({...q,kinds:['aspect'],angles,orbs},start,start+DAY,offset(lon));
 assert.deepEqual(scan([180],{180:1},x=>178+4*x).map(x=>x.kind),['enter','exact','leave']);
 assert.deepEqual(scan([60,90],{60:15,90:15},x=>74+2*x).map(x=>[x.kind,x.angle]),[['leave',60],['enter',90]]);
});
test('extremum exact contact and threshold touch survive without sign change',()=>{
 const lon=offset(x=>150-(x-.37)**2);
 const run=(value,orb)=>searchSegment({...q,target:{name:'Sun',longitude:value},kinds:['aspect'],orbs:{0:orb}},start,start+DAY,lon);
 assert.equal(run(150,0).length,1);
 assert.deepEqual(run(151,1).map(x=>x.kind),['touch']);
});
test('near-station G2 two-root counterexample',()=>{
 const query={...q,kinds:['aspect'],target:{name:'Sun',longitude:154.10276054185326},orbs:{0:0}};
 const hits=searchSegment(query,Date.UTC(2024,7,4),Date.UTC(2024,7,7),t=>tropicalLongitude('Mercury',new Date(t)));
 assert.equal(hits.length,2);
 assert.ok(Math.abs(hits[1].t-hits[0].t-2622392)<25);
 assert.ok(hits.every(h=>Math.abs(h.residual)<1e-7&&h.near));
 const warnings=new Set();
 const missed=searchSegment({...query,target:{name:'Sun',longitude:154.103}},
   Date.UTC(2024,7,4),Date.UTC(2024,7,7),t=>tropicalLongitude('Mercury',new Date(t)),t=>warnings.add(t));
 assert.equal(missed.length,0);
 assert.equal(warnings.size,1);
});


test('retrograde loop keeps three exact hits in one window; chunks match and a flat longitude has no turns',()=>{
 const query={...q,orbs:{0:15}};
 const lon=offset(x=>10*(x-.2)*(x-.5)*(x-.8));
 const run=(a,b)=>searchSegment(query,start+a*DAY,start+b*DAY,lon);
 const events=run(0,1);
 assert.deepEqual(events.filter(e=>e.kind==='exact').map(e=>e.direction),[1,-1,1]);
 assert.deepEqual(events.filter(e=>e.kind==='enter'||e.kind==='leave'),[]);
 assert.deepEqual(clipped(query,lon(start)),[0]);
 assert.deepEqual(run(0,.5).concat(run(.5,1)),events);
 assert.deepEqual(searchSegment(q,start,start+DAY,()=>0),[]);
 assert.throws(()=>searchSegment(q,Date.UTC(1799,0,1),start,lon),/覆盖/);
});

const frozen=JSON.parse(readFileSync(new URL('./g32-frozen.json',import.meta.url),'utf8'));
test('G2 frozen chart markers, direction, independent reference and count',()=>{
 for(const [body,from,to] of [
    ['Mercury','2024-07-01','2024-10-01'],['Sun','2024-03-15','2024-03-25'],
    ['Moon','2024-02-01','2024-05-01'],['Mars','2024-11-01','2025-04-01']]){
   const isMercury=body==='Mercury';
   const expected=frozen.rows.filter(r=>r[0]===body && r[1]!=='instant');
   const events=searchSegment({...q,body,target:{name:'Sun',longitude:isMercury?150:0},
     orbs:{0:isMercury?3:0},kinds:body==='Mars'?['station']:['station','aspect']},
     Date.parse(from),Date.parse(to),u=>tropicalLongitude(body,new Date(u))).filter(e=>e.kind!=='station');
   assert.equal(events.length,expected.length);
   for(const [,,level,original,reference,direction] of expected){
     const event=events.find(e=>Math.abs(e.t-Date.parse(original))<12);
     assert.ok(event,body+' '+original);
     assert.equal(event.direction,direction);
     assert.ok(Math.abs(event.t-Date.parse(reference))<360000);
     if(level===150)assert.equal(event.kind,'exact');
   }
 }
});
