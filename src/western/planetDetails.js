import {aspectOrbs,transitAspectOrbs} from './aspectOrbs.js';
const rulers=['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
const labels={0:'合相',60:'六合',90:'刑相',120:'拱相',180:'对冲'};
const planets=new Set(['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto']);
export function planetDetails(chart,name,{natal=null,housesFromNatal=true}={}){
 const planet=chart.planets.find(p=>p.name===name);if(!planet)return null;
 const cusps=natal&&housesFromNatal?natal.cusps:chart.cusps,limits=natal?transitAspectOrbs(chart.input):aspectOrbs(chart.input);
 const ruledHouses=cusps.flatMap((c,i)=>rulers[Math.floor(((c%360)+360)%360/30)]===name?[i+1]:[]);
 let aspects;
 if(natal){
   aspects=[];
   const targets=[...natal.planets,{name:'MC',longitude:natal.mc}];
   for(const target of targets){
     if(!planets.has(target.name)&&!target.minorAspects&&target.name!=='MC')continue;
     if(planet.minor&&!planet.minorAspects)break;
     const gap=Math.abs(((planet.longitude-target.longitude+540)%360)-180);
     for(const angle of [0,60,90,120,180]){
       const orb=Math.abs(gap-angle),limit=limits[angle];
       if(orb<=limit)aspects.push({other:target.name,angle,label:labels[angle],orb,limit,scope:'natal'});
     }
   }
 }
 else aspects=chart.aspects.filter(a=>a.a===name||a.b===name).map(a=>({other:a.a===name?a.b:a.a,angle:a.angle,label:a.label,orb:a.orb,limit:limits[a.angle],scope:'chart'}));
 return {...planet,ruledHouses,aspects:aspects.sort((a,b)=>a.orb-b.orb),transit:!!natal};
}
