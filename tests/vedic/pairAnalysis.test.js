import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {ashtakoota,moonClass} from '../../src/relationships/koota.js';
import {snapshot,crossAspects,marsHouses,activeDasha} from '../../src/relationships/vedic.js';
import {calculateNavamsa} from '../../src/vedic/navamsa.js';
const ref=JSON.parse(readFileSync(new URL('./pair-reference.json',import.meta.url)));
const diff=(a,b)=>Math.abs((a-b+540)%360-180);
test('八项公开表独立摘要，含方向及半座边界',()=>{
  const probes=[...Array.from({length:108},(_,p)=>(p+.5)*360/108),254.999,255,284.999,285],hash=createHash('sha256');
  for(const b of probes)for(const g of probes){
    const items=ashtakoota(b,g);assert.deepEqual(items.map(x=>x.max),[1,2,3,4,5,6,7,8]);
    assert.ok(items.every(x=>x.score>=0&&x.score<=x.max));hash.update(Buffer.from(items.map(r=>r.score*2)));
  }
  assert.equal(hash.digest('hex'),ref.koota);
  assert.deepEqual(ashtakoota(0,0).map(r=>r.score),[1,2,3,4,5,6,7,0]);
  assert.equal(moonClass(255).vashya,0);assert.equal(moonClass(285).vashya,2);
  assert.notDeepEqual(ashtakoota(4,20).map(x=>x.score),ashtakoota(20,4).map(x=>x.score));
});
const charts=ref.charts.map(r=>snapshot({date:r.utc.slice(0,10),time:r.utc.slice(11,19),timezoneOffset:'+00:00',latitude:r.latitude,longitude:r.longitude}));
test('双人 D1/D9 与 Swiss/Moshier Lahiri 独立参考，七曜、交点、整宫及月宿',()=>{
  let p=0,node=0,d9=0,asc=0;
  for(const [i,c] of charts.entries()){
    const r=ref.charts[i],n=calculateNavamsa(c);asc=Math.max(asc,diff(c.lagna.siderealLongitude,r.asc));
    for(const [j,g] of c.grahas.entries()){
      const delta=diff(r.planets[j],g.siderealLongitude);if(j<7)p=Math.max(p,delta);else node=Math.max(node,delta);
      const sign=Math.floor(r.planets[j]/30),lagna=Math.floor(r.asc/30);
      assert.equal(g.bhava,(sign-lagna+12)%12+1);assert.equal(g.nakshatra.number,1+Math.floor(r.planets[j]*27/360));
      assert.equal(n.grahas[j].signIndex,Math.floor((r.planets[j]*9%360)/30));
      if(j<7)d9=Math.max(d9,diff(n.grahas[j].siderealLongitude,r.planets[j]*9%360));
    }
    const moon=r.planets[1],index=Math.floor(moon/ (360/27)),remaining=1-(moon/(360/27)-index);
    const years=[7,20,6,10,7,18,16,19,17][index%9];
    const expected=Date.parse(r.utc)+remaining*years*365.2425*86400000;
    assert.ok(Math.abs(c.dasha.currentEnd-expected)<86400000*4);
    assert.equal(activeDasha(c,c.utc).lord,c.dasha.currentLord);
    assert.equal(activeDasha(c,c.dasha.currentEnd).lord,c.dasha.timeline[1].lord);
    assert.ok(!activeDasha(c,new Date(+c.utc-1)));
  }
  console.log('Swiss maxima',{p,node,asc,d9});assert.ok(p<.03&&node<.25&&asc<.03&&d9<.27);
});
test('星照方向及 Manglik 的三个起点',()=>{
  const [a,b]=charts;const hits=crossAspects(a,b);
  const sign=(c,n)=>Math.floor(c.grahas.find(p=>p.name===n).siderealLongitude/30);
  for(const source of a.grahas)for(const target of b.grahas){
    const distance=(sign(b,target.name)-sign(a,source.name)+12)%12+1;
    const numbers=({Mars:[4,7,8],Jupiter:[5,7,9],Saturn:[3,7,10],Rahu:[],Ketu:[]})[source.name]||[7];
    assert.equal(hits.some(h=>h.source===source.name&&h.target===target.name),numbers.includes(distance));
  }
  for(const [i,c] of charts.entries()){
    const r=ref.charts[i],refs=[r.asc,r.planets[1],r.planets[5]],mars=Math.floor(r.planets[2]/30);
    assert.deepEqual(marsHouses(c).map(x=>x.house),refs.map(n=>(mars-Math.floor(n/30)+12)%12+1));
  }
});
