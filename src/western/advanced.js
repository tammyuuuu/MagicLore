import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {houseOf,planetAspects,positionsAt,checkInstant} from './calculateWesternChart.js';
import {classicalConditions} from './classicalNarrative.js';
import {YEAR_DAYS} from './derivedCharts.js';

const chaldean=['Sun','Venus','Mercury','Moon','Saturn','Jupiter','Mars'];
const years={Sun:10,Venus:8,Mercury:13,Moon:9,Saturn:11,Jupiter:12,Mars:7,NorthNode:3,SouthNode:2};
const rulers=['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
// An integer millisecond span prevents a fractional gap at exact cycle boundaries.
const yearMs=Math.round(YEAR_DAYS*86400000);
function elapsed(chart,target){
  checkInstant(target);
  const diff=target-Date.parse(chart.utc);
  if(!(diff>=0))throw Error('时间主星从出生时刻起算，请选择出生后日期。');
  return diff;
}
export function firdaria(chart,target){
  const cycle=Math.floor(elapsed(chart,target)/(75*yearMs));
  const {day,altitude}=classicalConditions(chart);
  const order=day?chaldean:chaldean.slice(3).concat(chaldean.slice(0,3));
  let at=Date.parse(chart.utc)+cycle*75*yearMs;
  const periods=[...order,'NorthNode','SouthNode'].map((lord,i)=>{
    const start=at,end=at+=years[lord]*yearMs;
    const sub=k=>start+Math.round((end-start)*k/7);
    const children=i>=7?[]:Array.from({length:7},(_,k)=>({lord:order[(i+k)%7],start:sub(k),end:sub(k+1)}));
    return {lord,start,end,children};
  });
  const active=p=>p.start<=target&&target<p.end;
  const current=periods.find(active);
  return {cycle,day,altitude,periods,current,sub:current.children.find(active)};
}

// Same local birthday and time at the recorded fixed offset, clamping leap day.
export function profection(chart,target){
  elapsed(chart,target);
  if(chart.input.system!=='whole')throw Error('年度小限需要整宫本命盘。');
  const [y,m,d]=chart.input.date.split('-').map(Number);
  const anniversary=n=>{
    const day=Math.min(d,new Date(Date.UTC(y+n,m,0)).getUTCDate());
    return Date.parse(chart.utc)+Date.UTC(y+n,m-1,day)-Date.UTC(y,m-1,d);
  };
  let age=0;
  while(anniversary(age+1)<=target)age++;
  const house=age%12+1,sign=Math.floor(chart.cusps[house-1]/30),lord=rulers[sign];
  return {age,house,sign,lord,state:classicalConditions(chart).states[lord],start:anniversary(age),end:anniversary(age+1)};
}

export function transformChart(chart,kind){
  const dragon=kind==='draconic',harmonic=kind==='harmonic12'||kind==='harmonic13';
  if(!dragon&&!harmonic&&!['twelfth','thirteenth'].includes(kind))throw Error('未知分盘。');
  const n=kind==='twelfth'||kind==='harmonic12'?12:13;
  const node=chart.planets.find(p=>p.name==='NorthNode').longitude;
  const transform=x=>dragon?norm(x-node):harmonic?norm(n*x):norm(x+(n-1)*(x%30));
  const axis=x=>dragon?transform(x):x;
  const cusps=harmonic?[]:chart.cusps.map(axis);
  const planets=chart.planets.map(p=>{
    const longitude=transform(p.longitude);
    return {name:p.name,longitude,house:harmonic?null:dragon?p.house:houseOf(longitude,cusps),retrograde:null};
  });
  return {minorKind:kind,minorTransform:transform,minorFactor:dragon?1:n,input:chart.input,asc:harmonic?0:axis(chart.asc),mc:harmonic?null:axis(chart.mc),cusps,planets,
    aspects:planetAspects(planets,chart.input),node,noHouses:harmonic};
}

export function relationshipTransit(reference,target){
  const input={...reference.input,zodiac:'tropical'};
  const planets=positionsAt(target,input).map(p=>({...p,house:houseOf(p.longitude,reference.cusps)}));
  return {input,utc:target.toISOString(),asc:reference.asc,mc:reference.mc,cusps:reference.cusps,planets,aspects:planetAspects(planets,input)};
}
