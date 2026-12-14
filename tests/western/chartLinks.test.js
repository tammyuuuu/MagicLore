import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {aspectKey,bodyKey,crossMatrix} from '../../src/western/chartLinks.js';
import {calculateWesternChart,calculateWesternTransit} from '../../src/western/calculateWesternChart.js';
import {wheel,names} from '../../src/western/wheel.js';
import {chartDataHTML} from '../../src/western/chartViews.js';
import {compareCharts} from '../../src/western/synastry.js';

const input=JSON.parse(readFileSync(new URL('./swiss-fixtures.json',import.meta.url)))[0];
const inner=calculateWesternChart(input);
const other={...input,date:'2024-07-02'};
const outer=calculateWesternTransit(input,other);
const keys=html=>[...html.matchAll(/data-wkey="(e\|[^"]+)"/g)].map(match=>match[1]);

test('canonical aspect keys normalize only within a layer',()=>{
  assert.equal(aspectKey('chart','Sun','chart','Moon',60),aspectKey('chart','Moon','chart','Sun',60));
  assert.notEqual(aspectKey('B','Sun','A','Moon',60),aspectKey('A','Moon','B','Sun',60));
  assert.notEqual(bodyKey('A','Sun'),bodyKey('B','Sun'));
  assert.notEqual(aspectKey('A','Sun','B','Sun',0),aspectKey('A','Sun','B','Sun',60));
});
test('each rendered comparison line identifies an actual directed matrix cell',()=>{
  for(const [a,b] of [['A','B'],['B','A']]){
    const cross=compareCharts(inner,outer,inner.input);
    const matrix=crossMatrix(cross,b,a,b,a,names);
    const svg=wheel(outer,inner,{inner:a,outer:b,hits:cross.hits.slice(0,24)});
    assert.equal(keys(matrix).length,cross.hits.length);
    assert.ok(keys(svg).length>0&&keys(svg).length<=24);
    for(const id of keys(svg))assert.ok(keys(matrix).includes(id),id);
    assert.equal(svg.match(/data-w-pick/g)?.length,keys(svg).length);
  }
});
test('transit and standalone aspect tables preserve distinct bases and real angles',()=>{
  const standalone=calculateWesternChart(other);
  const single=keys(chartDataHTML(standalone,{layer:'transit'}));
  const cross=keys(chartDataHTML(outer,{natal:inner}));
  assert.ok(single.length&&cross.length);
  for(const key of keys(wheel(standalone,null,null,{layerKey:'transit'})))assert.ok(single.includes(key),key);
  for(const key of keys(wheel(outer,inner)))assert.ok(cross.includes(key),key);
  assert.ok(!single.some(key=>cross.includes(key)));
});
