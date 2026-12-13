import {positions} from './minorTable.js';
import {houseOf,zodiacOffset,planetAspects,westernUtc,PLANETS} from './calculateWesternChart.js';
import {julianTimes} from '../vedic/astronomy.js';
import {nearMidpoint} from './derivedCharts.js';
import {minorNames} from './minorBridge.js';
import {aspectOrbs,transitAspectOrbs} from './aspectOrbs.js';
export {download,cachedCount} from './minorTable.js';
export const apiVersion='minor/v1.1';
const norm=x=>(x%360+360)%360;
const gap=(a,b)=>Math.abs(norm(a-b+180)-180);
// Add overlay warnings only to freshly created display points, never to base cache entries.
export function markOverlayBoundaries(layers,personalTransit=false){
  const primary=layers[0];
  for(const other of new Set(layers.slice(1).filter(Boolean))){
    for(const [source,reference] of [[primary,other],[other,primary]]){
      const limits=Object.entries(personalTransit?transitAspectOrbs(primary.input):aspectOrbs(primary.input));
      for(const point of source.planets.filter(p=>p.minor)){
        const nearCusp=reference.cusps?.some(c=>gap(c,point.longitude)<=point.tolerance);
        const nearAspect=point.minorAspects&&reference.planets.some(q=>(q.minorAspects||PLANETS.includes(q.name))&&limits.some(([angle,orb])=>orb>=0&&Math.abs(Math.abs(gap(point.longitude,q.longitude)-angle)-orb)<=point.tolerance+(q.tolerance||0)));
        if((nearCusp||nearAspect)&&!point.formula.includes('接近分界'))point.formula+=' · 接近分界';
      }
    }
  }
}
export async function extendChart(chart,names,aspects,readPositions=positions,transitOuter=false){
  const epochs=chart.minorEpochs||[chart.utc||westernUtc(chart.input)];
  const dates=epochs.map(epoch=>new Date(epoch));
  const indices=names.map(name=>Object.keys(minorNames).indexOf(name));
  const data=await Promise.all(dates.map(date=>readPositions(+date,indices)));
  const offset=zodiacOffset(chart.input,julianTimes(dates[0]).jde);
  const historical=dates.some(date=>date.getUTCFullYear()<1900);
  const tolerance=(historical?3:1)/60*(chart.minorFactor||1);
  const points=[],warnings=[];
  for(const [i,name] of names.entries()){
    let {longitude,speed}=data[0][i];
    let uncertainBranch=false;
    longitude=norm(longitude-offset);
    if(data.length===2){
      uncertainBranch=180-gap(longitude,data[1][i].longitude)<=2*tolerance;
      try{longitude=nearMidpoint(longitude,data[1][i].longitude);}
      catch{warnings.push(minorNames[name]+'中点不唯一');continue;}
      speed=null;
    }else if(chart.minorTransform){
      uncertainBranch=['twelfth','thirteenth'].includes(chart.minorKind)&&Math.min(longitude%30,30-longitude%30)<=tolerance/chart.minorFactor;
      longitude=chart.minorTransform(longitude);speed=null;
    }else if(Number.isFinite(chart.arc)){longitude=norm(longitude+chart.arc);speed=null;}
    const nearStation=speed!==null&&Math.abs(speed)<=.0001;
    const motion=speed===null?'几何派生':(chart.age!==undefined?'推运星历日 · ':'')+(nearStation?'近驻':speed<0?'逆行':'顺行')+' '+speed.toFixed(6)+'°/日';
    points.push({name,longitude,speed,minor:true,tolerance,minorAspects:aspects,house:!chart.cusps?.length?null:houseOf(longitude,chart.cusps),retrograde:speed===null||nearStation?null:speed<0,formula:motion+(uncertainBranch?' · 派生分支临界':'')});
  }
  const planets=chart.planets.concat(points),limits=Object.entries(aspectOrbs(chart.input));
  for(const p of points){
    const nearSign=Math.min(p.longitude%30,30-p.longitude%30)<=tolerance;
    const nearHouse=chart.cusps?.some(c=>gap(c,p.longitude)<=tolerance);
    const nearAspect=!transitOuter&&aspects&&planets.some(q=>q!==p&&(q.minor||PLANETS.includes(q.name))&&limits.some(([angle,limit])=>limit>=0&&Math.abs(Math.abs(gap(p.longitude,q.longitude)-Number(angle))-limit)<=tolerance*(q.minor?2:1)));
    if(historical)p.formula+=' · 历史星历';
    if(nearSign||nearHouse||nearAspect)p.formula+=' · 接近分界';
  }
  return {...chart,planets,aspects:aspects?planetAspects(planets,chart.input):chart.aspects,minorWarnings:warnings,minorSessionOnly:data.some(row=>row.stored===false)};
}
