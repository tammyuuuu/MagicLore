import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {searchSegment,DAY,arc,clipped} from '../../src/western/events/search.js';
import {tropicalLongitude} from '../../src/vedic/astronomy.js';
import {decodeMinor,decade} from '../../src/western/minorTable.js';
import {minorManifest} from '../../src/western/minorVersion.js';
import {eventKinds} from '../../src/western/events/availability.js';
const start=Date.UTC(2024,0,1);
const q={body:'Mercury',target:{name:'Sun',longitude:0},kinds:['aspect','ingress','station'],angles:[0],orbs:{0:1}};
const offset=f=>t=>f((t-start)/DAY);
test('68 frozen motion windows warn across UTC midnight while outside model roots stay excluded',()=>{
 const fixtures=JSON.parse(readFileSync(new URL('./g32d-windows.json',import.meta.url)));
 assert.equal(fixtures.length,68);
 assert.equal(fixtures.filter(row=>row[6]).length,9);
 for(const [body,kind,from,t,left,right,reference] of fixtures){
   const end=from+DAY, calls=[];
   const rows=searchSegment({body,mode:'candidate',start:from,end,kinds:['station']},from,end,
     u=>tropicalLongitude(body,new Date(u)),(epoch,data)=>calls.push({epoch,...data}));
   assert.equal(rows.length,0);
   if(reference)assert.ok(from<=Date.parse(reference)&&Date.parse(reference)<end);
   const hit=calls.find(w=>w.reason==='motionEdge'&&w.kind===kind);
   assert.ok(hit,body+' '+kind+' '+new Date(from).toISOString());
   // Floating-point speed zeros may be flat over a few neighbouring seconds.
   assert.ok(Math.abs(hit.epoch-t)<5000);
   assert.ok(Math.abs(hit.bandWindow[0]-left)<5000&&Math.abs(hit.bandWindow[1]-right)<5000);
 }
});
test('qualification gates distinguish legacy motion, slow candidates and minor ingresses',()=>{
 assert.deepEqual(eventKinds('regular','Saturn'),['station']);
 assert.deepEqual(eventKinds('regular','Neptune'),[]);
 assert.deepEqual(eventKinds('candidate','Neptune'),['aspect','ingress','station']);
 assert.deepEqual(eventKinds('minor','Ceres'),['ingress']);
 assert.deepEqual(eventKinds('candidate','Ceres'),[]);
 assert.deepEqual(eventKinds('minor','Jupiter'),[]);
});
test('independent Swiss instants: slow windows, unresolved flanks and real minor ingresses',async()=>{
 const fixtures=JSON.parse(readFileSync(new URL('./g32b-swiss.json',import.meta.url)));
 for(const [body,kind,target,value,direction,reference,state] of fixtures){
   const minor=state==='matched',year=decade(reference);
   const angle=target===null?0:value;
   const orb=target===359.85?0:target===78.937?1.25:target===215.498?15:5;
   const query={body,mode:minor?'minor':'candidate',angles:[angle],orbs:{[angle]:orb},
     kinds:[['turn','station'].includes(kind)?'station':kind==='ingress'?kind:'aspect'],target:{name:'fixed',longitude:target}};
   let position=t=>tropicalLongitude(body,new Date(t));
   if(minor){
     const file=readFileSync('assets/ephemeris/minor/v1/'+minorManifest[year][0],'utf8');
     const lookup=await decodeMinor(file.split('"')[1],year);
     position=t=>lookup(t,['Chiron','Ceres','Pallas','Juno','Vesta'].indexOf(body));
   }
   const rows=searchSegment(query,reference-2*DAY,reference+2*DAY,position);
   const [hit]=rows.filter(r=>r.kind===kind&&r.direction===direction&&(kind!=='ingress'||r.sign===value))
     .sort((a,b)=>Math.abs(a.t-reference)-Math.abs(b.t-reference));
   assert.ok(hit,body+' '+kind);
   if(minor)assert.ok(Math.abs(hit.t-reference)<=300000);
   else if(state==='unresolved')assert.ok(hit.bandWindow.includes(null));
   else assert.ok(hit.bandWindow[0]<=reference&&reference<=hit.bandWindow[1]);
 }
});
test('slow candidate windows follow both angular flanks across zero and preserve model roots',()=>{
 const query={...q,body:'Neptune',kinds:['aspect'],orbs:{0:0}};
 const end=start+DAY,lon=offset(x=>(359.99+.02*x)%360);
 const plain=searchSegment(query,start,end,lon);
 const [event]=searchSegment({...query,mode:'candidate'},start,end,lon);
 assert.equal(event.t,plain[0].t);
 assert.equal(event.direction,1);
 for(const [i,t] of event.bandWindow.entries())assert.ok(Math.abs(arc(lon(t))-(i?1:-1)*.00729)<1e-8);
});
test('station and chart turn have velocity bands, tangency has no confirmed interval',()=>{
 const query={...q,body:'Saturn',mode:'candidate',target:{name:'Sun',longitude:151},kinds:['aspect','station']};
 const rows=searchSegment(query,start,start+DAY,offset(x=>150-(x-.37)**2),()=>{});
 assert.deepEqual(rows.filter(r=>r.target).map(r=>r.kind),['touch']);
 assert.equal(rows.find(r=>r.kind==='touch').bandWindow,undefined);
 for(const kind of ['station','turn']){
   const row=rows.find(r=>r.kind===kind),[left,right]=row.bandWindow;
   assert.ok(left<row.t&&row.t<right);
   assert.ok(Math.abs((right-left)/DAY-(kind==='turn'?.000027:.000028))<4/DAY);
 }
});
test('candidate envelope remains unresolved at qualification edge',()=>{
 const lo=Date.UTC(2000,0,1);
 const [row]=searchSegment({...q,body:'Jupiter',mode:'candidate',kinds:['ingress']},lo,lo+DAY,t=>30+.01*(t-lo-60000)/DAY);
 assert.equal(row.bandWindow[0],null);
 assert.ok(row.bandWindow[1]>row.t);
});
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

test('audit: an extremum just outside the UTC interval warns without importing its roots',()=>{
 const warnings=[];
 const query={...q,kinds:['aspect'],target:{name:'Sun',longitude:154.10276054185326},orbs:{0:0}};
 const hits=searchSegment(query,Date.UTC(2024,7,4),Date.UTC(2024,7,5),t=>tropicalLongitude('Mercury',new Date(t)),(...v)=>warnings.push(v));
 assert.equal(hits.length,0);
 assert.ok(warnings.length);
});
test('audit: a resolved extremum on a boundary is one contact',()=>{
 const query={...q,target:{name:'Sun',longitude:359.27546949930195},orbs:{0:3}};
 const run=searchSegment(query,Date.UTC(1801,3,12),Date.UTC(1801,3,15),t=>tropicalLongitude('Mercury',new Date(t)));
 assert.deepEqual(run.filter(e=>e.target).map(e=>e.kind),['touch']);
 const flat=searchSegment({...q,target:{name:'Sun',longitude:151}},start,start+DAY,offset(x=>150-.0001*(x-.37)**2));
 assert.deepEqual(flat.filter(e=>e.kind!=='station'&&e.kind!=='turn').map(e=>e.kind),['touch']);
});

test('78 audited extrema keep a single contact and two distinguishable roots on either alignment',()=>{
 const fixtures=JSON.parse(readFileSync(new URL('./g32a-extrema.json',import.meta.url)));
 for(const [body,t,direction,longitude] of fixtures){
   const pos=u=>tropicalLongitude(body,new Date(u));
   for(const from of [t-DAY,Math.floor(t/DAY)*DAY-DAY]){
     for(const shift of [0,1e-8,1e-7]){
       const orb=shift===0?3:0;
       const target={name:'test',longitude:longitude+direction*(shift-orb)};
       const rows=searchSegment({...q,body,kinds:['aspect'],target,orbs:{0:orb}},from,from+3*DAY,pos);
       assert.deepEqual(rows.map(e=>e.kind),shift===0?['touch']:['exact','exact'],body+' '+t);
     }
   }
 }
});
