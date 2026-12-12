import {SiderealTime} from '../../node_modules/astronomy-engine/esm/astronomy.js';
import {tropicalLongitude} from '../vedic/astronomy.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {chartAtInstant,checkInstant,coordinate,westernUtc,planetAspects,houseOf} from './calculateWesternChart.js';

export const YEAR_DAYS=365.2422, NAIBOD=0.98564733;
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
  return {input:{system:a.input.system||'placidus',aspectOrbs:a.input.aspectOrbs},asc:mid(a.asc,b.asc,'ASC'),mc:mid(a.mc,b.mc,'MC'),cusps,planets,aspects:planetAspects(planets,a.input)};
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
  const natal=westernUtc(birth);checkInstant(target);
  const age=(target-natal)/DAY/YEAR_DAYS;
  if(age<0)throw Error('顺推次限的目标时间须在出生时刻之后或与其相同。');
  const epoch=new Date(+natal+age*DAY);
  const armc=norm(SiderealTime(natal)*15+Number(birth.longitude)+age*NAIBOD);
  return {...chartAtInstant(epoch,birth,armc),age,armc};
}
export function solarReturn(birth,year,place){
  const natal=westernUtc(birth);year=Number(year);
  if(!Number.isInteger(year)||year<1800||year>2100)throw Error('请选择 1800–2100 范围内的返照年份。');
  const sun=tropicalLongitude('Sun',natal);
  const guess=Date.UTC(year,natal.getUTCMonth(),natal.getUTCDate(),natal.getUTCHours());
  let lo=guess-4*DAY,hi=guess+4*DAY;
  const residual=t=>signed(tropicalLongitude('Sun',new Date(t))-sun);
  if(residual(lo)>0||residual(hi)<0)throw Error('未能括住该周年附近的太阳返照。');
  while(hi-lo>10){
    const mid=Math.floor((lo+hi)/2);
    if(residual(mid)<0)lo=mid;else hi=mid;
  }
  const instant=new Date(Math.round((lo+hi)/2));
  return {...chartAtInstant(instant,{...birth,...place}),residual:residual(+instant),natalSun:sun};
}
