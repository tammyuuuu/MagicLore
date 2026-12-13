export const activeCycle=(cycles,ms)=>cycles.find(c=>ms>=c.start&&ms<c.end);
export const formatInstant=ms=>new Date(ms).toISOString().slice(0,-1).replace('T',' ');
export const rangeLabel=cycle=>formatInstant(cycle.start)+' 至 '+formatInstant(cycle.end);
export function queryTime(date,time){
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?$/.test(time))throw Error('请按时:分或时:分:秒.毫秒输入 UTC 时间。');
  const ms=Date.parse(date+'T'+time+'Z');
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date)throw Error('查询日期无效。');
  return ms;
}
export function overlaps(left,right){
  const result=[];
  for(const a of left)for(const b of right){
    const start=Math.max(a.start,b.start),end=Math.min(a.end,b.end);
    if(start<end)result.push({a:a.pillar,b:b.pillar,start,end});
  }
  return result;
}
