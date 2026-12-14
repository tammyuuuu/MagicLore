// Run from the repository root; stdout is an array of product solver events.
import {searchSegment,DAY} from '../src/western/events/search.js';
import {tropicalLongitude} from '../src/vedic/astronomy.js';
import {PLANETS} from '../src/western/calculateWesternChart.js';
const [from='2024-01-01',to='2025-04-01']=process.argv.slice(2);
const start=Date.parse(from),end=Date.parse(to),rows=[];
if(!(start<end))throw Error('Invalid UTC sample interval');
for(const body of PLANETS){
 const q={body,target:{name:'fixture',longitude:150},kinds:['ingress','aspect','station'],
   orbs:{0:3,60:3,90:3,120:3,180:3},angles:[0,60,90,120,180]};
 for(let t=start;t<end;t+=8*DAY)
   rows.push(...searchSegment(q,t,Math.min(t+8*DAY,end),u=>tropicalLongitude(body,new Date(u))));
}
console.log(JSON.stringify(rows));
