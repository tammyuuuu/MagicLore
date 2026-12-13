import {meanApogee,lunarOrbit} from './lunarPoints.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {julianTimes} from '../vedic/astronomy.js';
import {aspectOrbs} from './aspectOrbs.js';
import {PLANETS,houseOf,zodiacOffset} from './calculateWesternChart.js';
import {classicalConditions} from './classicalNarrative.js';

const cache=new WeakMap();
export function specialPoint(chart,name){
  if(!chart.utc||!['Fortune','MeanLilith','TrueLilith'].includes(name))return null;
  if(!cache.has(chart))cache.set(chart,{});
  const points=cache.get(chart);
  if(!points[name]){
    let longitude,formula;
    if(name==='Fortune'){
      const {by,day}=classicalConditions(chart);
      longitude=norm(chart.asc+(day?1:-1)*(by.Moon.longitude-by.Sun.longitude));
      formula=day?'昼 · ASC + 月 − 日':'夜 · ASC + 日 − 月';
    }else{
      const date=new Date(chart.utc),{jde}=julianTimes(date),mean=name==='MeanLilith';
      longitude=norm((mean?meanApogee(jde):lunarOrbit(date).apogee)-zodiacOffset(chart.input,jde));
      formula=mean?'平均月球远地点':'瞬时密切轨道远地点（近似）';
    }
    points[name]={name,longitude,formula,house:houseOf(longitude,chart.cusps)};
  }
  return points[name];
}
// An advisory band, not an error bound. Use the effective (possibly per-chart)
// orbs and unrounded coordinates. This never inserts extra hits into a matrix.
export function apogeeCaution(longitude,chart,other){
  const near=.2,labels=[];
  const gap=x=>Math.abs(norm(x-longitude+180)-180);
  if(Math.abs(norm(longitude+15)%30-15)<=near)labels.push('星座');
  if(chart.cusps.some(c=>gap(c)<=near))labels.push('宫头');
  if(other?.cusps.some(c=>gap(c)<=near))labels.push('对方宫头');
  const limits=Object.entries(aspectOrbs(chart.input)).filter(([,limit])=>limit>=0);
  const close=p=>PLANETS.includes(p.name)&&limits.some(([angle,limit])=>Math.abs(Math.abs(gap(p.longitude)-Number(angle))-limit)<=near);
  if(chart.planets.some(close)||other?.planets.some(close))labels.push('相位容许度');
  return labels.length?' · 距'+labels.join('、')+'边界约 0.2° 内，请复核。相位仅作临界提示。':'';
}
