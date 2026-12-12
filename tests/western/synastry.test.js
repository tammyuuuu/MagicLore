import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {calculateWesternChart,PLANETS} from '../../src/western/calculateWesternChart.js';
import {compareCharts} from '../../src/western/synastry.js';

const fixtures=JSON.parse(readFileSync(new URL('./swiss-fixtures.json',import.meta.url)));
// Independent reference uses lifted, increasing Swiss house cusps.
function referenceHouse(lon,cusps){
  const start=cusps[0];
  const lift=x=>x<start?x+360:x;
  return cusps.map(lift).filter(c=>c<=lift(lon)).length;
}
test('Swiss four-city reference: all ordered pairs, ten planets, both overlays and aspect matrices',()=>{
  let cells=0,houses=0,maxOrbError=0;
  for(const a of fixtures)for(const b of fixtures){
    if(a===b)continue;
    const result=compareCharts(calculateWesternChart(a),calculateWesternChart(b));
    for(const [rows,guest,host] of [[result.innerPlanets,a,b],[result.outerPlanets,b,a]]){
      for(const p of rows){assert.equal(p.overlayHouse,referenceHouse(guest.reference.planets[p.name],host.reference.cusps));houses++;}
    }
    for(const [i,outer] of PLANETS.entries())for(const [j,inner] of PLANETS.entries()){
      const diff=Math.abs(a.reference.planets[inner]-b.reference.planets[outer]);
      const distance=Math.min(diff,360-diff);
      const hit=[[0,8],[60,4],[90,6],[120,6],[180,8]].find(([angle,limit])=>Math.abs(distance-angle)<=limit);
      const actual=result.matrix[i][j];assert.equal(actual?.angle,hit?.[0]);
      if(hit)maxOrbError=Math.max(maxOrbError,Math.abs(Math.abs(distance-hit[0])-actual.orb));
      cells++;
    }
  }
  assert.ok(maxOrbError<0.06);console.log({cells,houses,maxOrbError});
});
