import {SiderealTime} from '../../node_modules/astronomy-engine/esm/astronomy.js';
import {tropicalLongitude} from '../vedic/astronomy.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {chartAtInstant,checkInstant,coordinate,westernUtc,planetAspects,houseOf} from './calculateWesternChart.js';

export const YEAR_DAYS=365.2422, NAIBOD=0.98564733;
export const SIDEREAL_MONTH=27.321661;
const DAY=86400000;
const signed=x=>norm(x+180)-180;
export function nearMidpoint(a,b){
  const lo=Math.min(a,b),hi=Math.max(a,b);
  if(Math.abs(hi-lo-180)<1e-9)throw Error('两个位置精确对冲，黄道近中点不唯一。');
  return norm((lo+hi)/2+(hi-lo>180?180:0));
}
export function composite(a,b){
  const mid=(x,y,label)=>{try{return nearMidpoint(x,y);}catch(e){throw Error(label+'：'+e.message);}};
  const cusps=a.cusps.map((c,i)=>mid(c,b.cusps[i],'第 '+(i+1)+' 宫头'));
  const arcs=cusps.map((c,i)=>norm(cusps[(i+1)%12]-c));
  if(arcs.some(v=>v<1e-9)||Math.abs(arcs.reduce((sum,x)=>sum+x,0)-360)>1e-6)throw Error('对应宫头的近中点无法围成有序十二宫。可改看时空盘。');
  const planets=a.planets.map(p=>{
    const longitude=mid(p.longitude,b.planets.find(q=>q.name===p.name).longitude,p.name);
    return {name:p.name,longitude,house:houseOf(longitude,cusps),retrograde:null};
  });
  return {minorEpochs:[a.utc,b.utc].sort(),input:{system:a.input.system||'placidus',aspectOrbs:a.input.aspectOrbs},asc:mid(a.asc,b.asc,'ASC'),mc:mid(a.mc,b.mc,'MC'),cusps,planets,aspects:planetAspects(planets,a.input)};
}
export function sphereMidpoint(a,b){
  const rad=Math.PI/180;
  function vector(p){
    const lat=coordinate(p.latitude,90)*rad,lon=coordinate(p.longitude,180)*rad;
    return [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)];
  }
  const v=vector(b),[x,y,z]=vector(a).map((c,i)=>c+v[i]);
  if(Math.hypot(x,y,z)<1e-10)throw Error('两地为对跖点或过于接近对跖点，无法确定球面中点。');
  if(Math.hypot(x,y)<1e-12)throw Error('球面中点位于地理极点，无法确定当地经度。');
  return {latitude:Math.atan2(z,Math.hypot(x,y))/rad,longitude:Math.atan2(y,x)/rad};
}
export function davison(a,b){
  const point=sphereMidpoint(a,b),utc=new Date((+westernUtc(a)+ +westernUtc(b))/2);
  return chartAtInstant(utc,{...point,system:'placidus',place:'球面地理中点'});
}
export function secondary(birth,target){
  return progress(westernUtc(birth),birth,target,YEAR_DAYS);
}
function progress(natal,birth,target,period){
  checkInstant(target);
  const age=(target-natal)/DAY/period;
  if(age<0)throw Error('顺推的目标时间须在基准时刻之后或与其相同。');
  const epoch=new Date(+natal+age*DAY);
  const armc=norm(SiderealTime(natal)*15+Number(birth.longitude)+age*NAIBOD);
  return {...chartAtInstant(epoch,birth,armc),age,armc};
}
export function tertiary(birth,target){
  return progress(westernUtc(birth),birth,target,SIDEREAL_MONTH);
}

export function solarArc(birth,target,natal){
  checkInstant(target);
  const start=westernUtc(birth),days=(target-start)/DAY/YEAR_DAYS;
  if(days<0)throw Error('日弧的目标时间须在出生时刻之后或与其相同。');
  const epoch=new Date(+start+days*DAY);
  const arc=norm(tropicalLongitude('Sun',epoch)-natal.planets.find(p=>p.name==='Sun').longitude);
  const move=lon=>norm(lon+arc),cusps=natal.cusps.map(move);
  const planets=natal.planets.map(p=>{
    const longitude=move(p.longitude);
    return {name:p.name,longitude,house:p.house,retrograde:null};
  });
  return {input:birth,asc:move(natal.asc),mc:move(natal.mc),cusps,planets,aspects:planetAspects(planets,birth),arc,epoch:epoch.toISOString()};
}

export function lunarReturn(birth,start,place){
  checkInstant(start);
  const longitude=tropicalLongitude('Moon',westernUtc(birth));
  const residual=t=>signed(tropicalLongitude('Moon',new Date(t))-longitude);
  let lo=+start,previous=residual(lo);
  function finish(stamp){
    return {...chartAtInstant(new Date(stamp),{...birth,...place}),residual:residual(stamp)};
  }
  if(Math.abs(previous)<1e-10)return finish(lo);
  // The geocentric Moon moves prograde by less than 180° per day.
  for(let day=1;day<=30;day++){
    let hi=+start+day*DAY;
    const next=residual(hi);
    if(previous<0&&next>=0){
      while(hi-lo>2){
        const mid=Math.floor((lo+hi)/2);
        if(residual(mid)<0)lo=mid;else hi=mid;
      }
      return finish(Math.round((lo+hi)/2));
    }
    lo=hi;previous=next;
  }
  throw Error('未能在目标时刻后 30 日内找到月返。');
}

function sharedOrigin(a,b){
  return {instant:new Date((+a.instant + +b.instant)/2),place:{...sphereMidpoint(a.place,b.place),system:'placidus'}};
}
export function relationshipProgression(family,rate,a,b,target){
  const people=[a,b].map(place=>({instant:westernUtc(place),place}));
  const period=rate==='secondary'?YEAR_DAYS:SIDEREAL_MONTH;
  if(rate&&!['secondary','tertiary'].includes(rate))throw Error('未知推运速率。');
  if(family==='composite'){
    if(!rate)throw Error('组合推运需要指定推运速率。');
    const charts=people.map(p=>progress(p.instant,p.place,target,period));
    return {...composite(...charts),epochs:charts.map(c=>c.utc)};
  }
  let origin=sharedOrigin(...people);
  if(family==='marksA'||family==='marksB')origin=sharedOrigin(people[family==='marksA'?0:1],origin);
  else if(family!=='davison')throw Error('未知关系主体。');
  const chart=rate?progress(origin.instant,origin.place,target,period):chartAtInstant(origin.instant,origin.place);
  return {...chart,origin:origin.instant.toISOString(),epochs:[chart.utc]};
}
// Replace only the Sun on the two charts used by the solar-return view.
// Never mutate the natal cache (other charts keep Astronomy Engine).
export function solarFrame(source,longitude){
  const planets=source.planets.map(p=>p.name==='Sun'?{...p,longitude,house:houseOf(longitude,source.cusps)}:p);
  return {...source,planets,aspects:planetAspects(planets,source.input)};
}
export function solarReturn(birth,year,place,longitude){
  const natal=westernUtc(birth);year=Number(year);
  if(!Number.isInteger(year)||year<1800||year>2100)throw Error('请选择 1800–2100 范围内的返照年份。');
  if(typeof longitude!=='function')throw Error('日返太阳表尚未加载。');
  const sun=longitude(+natal);
  // The selected anniversary belongs to the recorded civil birth date.
  // A zone conversion across Jan 1 must not move the search by a full year.
  const anniversary=year-Number(birth.date.slice(0,4));
  const utcYear=natal.getUTCFullYear()+anniversary;
  const guess=Date.UTC(utcYear,natal.getUTCMonth(),natal.getUTCDate(),natal.getUTCHours());
  // At anniversary zero the known root is exact. Bisecting around midnight
  // could round back into 1799 and incorrectly reject the first supported day.
  let lo=anniversary===0?+natal:guess-4*DAY,hi=anniversary===0?+natal:guess+4*DAY;
  const residual=t=>signed(longitude(t)-sun);
  if(residual(lo)>0||residual(hi)<0)throw Error('未能括住该周年附近的太阳返照。');
  while(hi-lo>10){
    const mid=Math.floor((lo+hi)/2);
    if(residual(mid)<0)lo=mid;else hi=mid;
  }
  const instant=new Date(Math.round((lo+hi)/2));
  if(instant.getUTCFullYear()<1800||instant.getUTCFullYear()>2100)throw Error('该周年的实际返照时刻超出 1800–2100 年 UTC 范围，无法立盘。');
  const frame=chartAtInstant(instant,{...birth,...place,zodiac:'tropical'});
  return {...solarFrame(frame,longitude(+instant)),residual:residual(+instant),natalSun:sun};
}
