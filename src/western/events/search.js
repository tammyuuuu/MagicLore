// UTC milliseconds. Only geocentric tropical motion against fixed longitudes.
export const DAY=86400000;
export const arc=x=>((x+180)%360+360)%360-180;
const norm=x=>(x%360+360)%360;
const EPS=1e-10;
const earliest=Date.UTC(1800,0,1),latest=Date.UTC(2101,0,1);

function root(f,a,b){
  let left=f(a),right=f(b);
  if(left===0)return a;
  if(right===0)return b;
  if(left*right>0)throw Error('事件根未被区间包围。');
  while(b-a>1){
    const mid=Math.floor((a+b)/2),v=f(mid);
    if(v===0)return mid;
    if(v*left>0){a=mid;left=v;}else{b=mid;right=v;}
  }
  return Math.abs(left)<Math.abs(right)?a:b;
}
export function searchSegment(query,from,to,longitude,onSensitive){
  if(!(earliest<=from && from<to && to<=latest))throw Error('查询超出 1800–2100 年 UTC 覆盖范围。');
  const cache=new Map(),events=new Map();
  function lon(t){
    if(!cache.has(t)){
      const value=longitude(t);
      if(!Number.isFinite(value))throw Error('星历数据不完整。');
      cache.set(t,value);
    }
    return cache.get(t);
  }
  function speed(t,h=60000){return arc(lon(t+h)-lon(t-h))*DAY/(2*h);}
  const lines=[];
  function line(value,props){lines.push({value:norm(value),...props});}
  const {body,target,kinds,orbs,angles}=query;
  const moving=body!=='Sun'&&body!=='Moon';
  if(kinds.includes('ingress'))for(let i=0;i<12;i++)line(i*30,{kind:'ingress',sign:i});
  if(kinds.includes('aspect'))for(const angle of angles){
    const orb=orbs[angle];
    if(!Number.isFinite(orb)||orb<0)continue;
    for(const [level,kind] of [[angle,'exact'],...(orb>0?[[angle-orb,'lower'],[angle+orb,'upper']]:[])]){
      // The separation is folded at 0 and 180. Bounds at the folds cannot cross.
      if(kind!=='exact'&&(level<=0||level>=180))continue;
      for(const branch of level===0||level===180?[1]:[-1,1])
        line(target.longitude+branch*level,{angle,orb,branch,kind});
    }
  }
  function add(t,kind,data={}){
    if(t<from||t>=to)return;
    const key=[t,kind,data.angle,data.branch,data.sign].join('/');
    events.set(key,{t,kind,body,...data});
  }
  function crossings(a,b){
    const start=lon(a),travel=arc(lon(b)-start);
    if(!travel)return;
    for(const item of lines){
      const distance=arc(item.value-start);
      if(distance<Math.min(0,travel)-EPS||distance>Math.max(0,travel)+EPS)continue;
      const diff=t=>arc(lon(t)-item.value);
      const t=Math.abs(distance)<=EPS?a:Math.abs(distance-travel)<=EPS?b:root(diff,a,b);
      const before=diff(t-1000),after=diff(t+1000);
      const turns=before*after>0 && Math.abs(speed(t))<1e-6;
      const direction=Math.sign(travel);
      const velocity=speed(t);
      const data={direction,residual:diff(t),speed:velocity,near:Math.abs(velocity)<0.08};
      if(item.kind==='ingress'){
        if(!turns)add(t,'ingress',{...data,sign:(item.sign+(direction<0?11:0))%12});
      }else{
        const entering=(item.kind==='lower')===(item.branch*direction>0);
        add(t,item.kind==='exact'?'exact':turns?'touch':entering?'enter':'leave',
          {...data,angle:item.angle,orb:item.orb,branch:item.branch,target:target.name});
      }
    }
  }
  function scan(a,b){
    const mid=Math.floor((a+b)/2);
    const curvature=Math.abs(arc(lon(mid)-lon(a))-arc(lon(b)-lon(a))/2);
    if(b-a>1800000 && curvature>0.003){scan(a,mid);scan(mid,b);return;}
    for(const [lo,hi] of [[a,mid],[mid,b]]){
      if(lo===hi)continue;
      let extremum=null;
      if(moving){
        for(const h of (kinds.includes('station')?[60000,DAY/4]:[60000])){
          const v=t=>speed(t,h),l=v(lo),r=v(hi);
          if(l*r>0 || l===0 && r===0)continue;
          // A zero on a segment boundary is a turn only if motion changes sign.
          if(l*r===0){
            const edge=l===0?lo:hi;
            if(v(edge-1000)*v(edge+1000)>=0)continue;
          }
          const t=root(v,lo,hi);
          if(h===60000){
            extremum=t;
            // A warning band, not an accuracy bound. Another ephemeris may put
            // this extremum on the opposite side, changing even the hit count.
            if(onSensitive && from<=t && t<to && lines.some(line=>Math.abs(arc(lon(t)-line.value))<=0.005))
              onSensitive(t);
          }
          if(kinds.includes('station'))add(t,h===60000?'station':'turn',{direction:Math.sign(r-l),residual:v(t),near:true});
        }
      }
      if(extremum!==null&&lo<extremum&&extremum<hi){crossings(lo,extremum);crossings(extremum,hi);}
      else crossings(lo,hi);
    }
  }
  for(let t=from;t<to;t+=DAY/2)scan(t,Math.min(t+DAY/2,to));
  return [...events.values()].sort((a,b)=>a.t-b.t);
}
export function clipped(query,t){
  if(!query.kinds.includes('aspect'))return [];
  return query.angles.filter(angle=>query.orbs[angle]>0 &&
    Math.abs(Math.abs(arc(t-query.target.longitude))-angle)<query.orbs[angle]);
}
