import {available} from './availability.js';
import {tropicalLongitude} from '../../vedic/astronomy.js';
import {DAY,clipped,searchSegment} from './search.js';
self.onmessage=({data:q})=>{
  try{
    // Central differences use samples on both sides. Keep their dates in coverage.
    if(!Number.isSafeInteger(q.start)||!Number.isSafeInteger(q.end)||q.end<=q.start||
       q.start<Date.UTC(1800,0,1)+DAY/4||q.end>Date.UTC(2101,0,1)-DAY/4)
      throw Error('查询需在 1800–2100 UTC 内，首尾各保留 6 小时差分余量。');
    if(!q.kinds.every(kind=>available[q.body]?.includes(kind)))throw Error('此类事件尚未完成精度验收。');
    const position=t=>tropicalLongitude(q.body,new Date(t));
    self.postMessage({left:clipped(q,position(q.start))});
    const sensitive=new Map();
    for(let from=q.start;from<q.end;from+=8*DAY){
      const to=Math.min(q.end,from+8*DAY);
      const rows=searchSegment(q,from,to,position,(t,detail)=>{
        sensitive.set([t,detail.reason,detail.value,detail.kind,detail.angle].join('/'),{t,...detail});
      });
      self.postMessage({rows,through:to});
    }
    self.postMessage({done:true,sensitive:[...sensitive.values()],right:clipped(q,position(q.end-1))});
  }catch(e){self.postMessage({error:e.message});}
};
