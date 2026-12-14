// Independent JPL off-grid targets from D1. Diagnostic only; never imports this
// sampler or these fixture targets into the product worker.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {decodeMinor,decade} from '../src/western/minorTable.js';
import {minorManifest} from '../src/western/minorVersion.js';
import {searchSegment,arc,DAY} from '../src/western/events/search.js';
const cache=new Map(),report=[];
for(const [i,id] of [2060,1,2,3,4].entries()){
 const load=name=>JSON.parse(readFileSync(join(process.argv[2],name+id+'.json'),'utf8'));
 const [station,wrap]=load('points');
 const ephem=load('aux').result.split('$$SOE')[1].split('$$EOE')[0].trim().split('\n').map(s=>{
   const c=s.split(',');return [Math.round((Number(c[0])-2440587.5)*DAY),Number(c[3])];
 });
 const jpl=t=>ephem.find(([u])=>Math.abs(t-u)<12)[1];
 const utc=x=>Math.round(Date.UTC(1799,11,1)+x*DAY);
 const q={body:String(id),kinds:['aspect'],angles:[0],orbs:{0:3}};
 const row={id,levels:[],stations:[],ingress:[]};
 for(const x of [...wrap,...station]){
   const t=utc(x),y=decade(t);
   if(!cache.has(y)){
     const file=minorManifest[y][0];
     cache.set(y,await decodeMinor(readFileSync(join('assets/ephemeris/minor/v1',file),'utf8').split('"')[1],y));
   }
   const lon=u=>cache.get(y)(u,i);
   if(wrap.includes(x)){
     for(const shift of [-3,0,3]){
       const hits=searchSegment({...q,target:{name:'JPL',longitude:jpl(t)+shift}},t-DAY/4,t+DAY/4,lon);
       const hit=hits.sort((a,b)=>Math.abs(a.t-t)-Math.abs(b.t-t))[0];
       row.levels.push({shift,t,kind:hit?.kind,seconds:hit?(hit.t-t)/1000:null});
     }
     const crossings=searchSegment({...q,kinds:['ingress']},t-3*DAY,t+3*DAY,lon);
     row.ingress.push({t,events:crossings.length,offGridArcsec:arc(lon(t)-jpl(t))*3600});
   }else{
     const v=(pos,u)=>arc(pos(u+.05*DAY)-pos(u-.05*DAY))/.1;
     row.stations.push({t,opposite:v(jpl,t-.125*DAY)*v(jpl,t+.125*DAY)<0,
       speedError:v(lon,t)-v(jpl,t)});
   }
 }
 report.push(row);
}
console.log(JSON.stringify(report,null,1));
