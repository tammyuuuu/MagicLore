import {eventKinds,slowBands,candidateStart,candidateEnd} from './availability.js';
import {tropicalLongitude} from '../../vedic/astronomy.js';
import {DAY,clipped,searchSegment} from './search.js';
import {eventPositions} from '../minorTable.js';
import {minorNames} from '../minorBridge.js';
self.onmessage=async({data:q})=>{
  try{
    // Central differences use samples on both sides. Keep their dates in coverage.
    if(!Number.isSafeInteger(q.start)||!Number.isSafeInteger(q.end)||q.end<=q.start||
       q.start<Date.UTC(1800,0,1)+DAY/4||q.end>Date.UTC(2101,0,1)-DAY/4)
      throw Error('查询需在 1800–2100 UTC 内，首尾各保留 6 小时差分余量。');
    const candidate=q.mode==='candidate';
    const minor=q.mode==='minor';
    if((candidate||minor)&&(q.start<candidateStart||q.end>candidateEnd))throw Error('此事件模式支持 2000–2049 UTC。');
    const group=candidate&&q.body==='group';
    const bodies=group?Object.keys(slowBands):[q.body];
    let stored=true;
    const jobs=await Promise.all(bodies.map(async body=>{
      const kinds=eventKinds(q.mode,body);
      if(!q.kinds?.length||!q.kinds.every(kind=>kinds.includes(kind)))throw Error('此类事件尚未完成精度验收。');
      if(minor){
        let table;
        try{
          table=await eventPositions(q.start-2*DAY-60000,q.end+2*DAY+60000,Object.keys(minorNames).indexOf(body));
        }catch(error){throw Error('无法读取本次查询所需的年代包，请联网或补齐离线星历后重试。'+error.message);}
        stored=table.stored;
        return {query:q,position:table.position};
      }
      return {query:{...q,body},position:t=>tropicalLongitude(body,new Date(t))};
    }));
    const boundary=t=>jobs.flatMap(({query,position})=>clipped(query,position(t)).map(angle=>group?{body:query.body,angle}:angle));
    self.postMessage({left:boundary(q.start)});
    const sensitive=new Map();
    for(let from=q.start;from<q.end;from+=8*DAY){
      const to=Math.min(q.end,from+8*DAY);
      const rows=jobs.flatMap(({query,position})=>searchSegment(query,from,to,position,(t,detail)=>{
        sensitive.set([query.body,t,detail.reason,detail.value,detail.kind,detail.angle].join('/'),{body:query.body,t,...detail});
      })).sort((a,b)=>a.t-b.t);
      if(minor)for(const row of rows){
        const sec=Math.floor(row.t/1000)*1000;
        row.viewLongitudes=[jobs[0].position(sec),jobs[0].position(sec+1000)];
      }
      self.postMessage({rows,through:to});
    }
    self.postMessage({done:true,stored,sensitive:[...sensitive.values()],right:boundary(q.end-1)});
  }catch(e){self.postMessage({error:e.message});}
};
