import {houseOf,PLANETS} from './calculateWesternChart.js';
import {aspectOrbs} from './aspectOrbs.js';

const labels={0:'合相',60:'六合',90:'刑相',120:'拱相',180:'对冲'};

export function compareCharts(inner,outer,options={}){
  const limits=aspectOrbs(options);
  const placements=(chart,host)=>chart.planets.filter(p=>PLANETS.includes(p.name)||p.minorAspects===true).map(p=>({
    ...p, overlayHouse:houseOf(p.longitude,host.cusps)
  }));
  const innerPlanets=placements(inner,outer),outerPlanets=placements(outer,inner);
  const hits=[];
  const matrix=outerPlanets.map(planet=>innerPlanets.map(other=>{
    const separation=Math.abs((planet.longitude-other.longitude+540)%360-180);
    for(const [key,limit] of Object.entries(limits)){
      const angle=Number(key),orb=Math.abs(angle-separation);
      if(orb<=limit){
        const hit={planet,other:other.name,angle,label:labels[angle],orb,limit};
        hits.push(hit);
        return hit;
      }
    }
    return null;
  }));
  hits.sort((a,b)=>a.orb-b.orb);
  return {innerPlanets,outerPlanets,matrix,hits};
}
