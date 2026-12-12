import {meanApogee,lunarOrbit} from './lunarPoints.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {julianTimes} from '../vedic/astronomy.js';
import {houseOf,zodiacOffset} from './calculateWesternChart.js';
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
