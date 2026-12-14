import {slowBands,minorIngressBands,candidateStart,candidateEnd} from './availability.js';
// UTC milliseconds. Only geocentric tropical motion against fixed longitudes.
export const DAY=86400000;
export const arc=x=>((x+180)%360+360)%360-180;
const norm=x=>(x%360+360)%360;
const EPS=1e-10;
const earliest=Date.UTC(1800,0,1),latest=Date.UTC(2101,0,1);

// Rounded outward from the G32audit same-instant Swiss comparisons (degrees).
// Epoch bands are empirical diagnostics. They do not bound ephemeris accuracy.
const sampleBands={
  Sun:[.001,.001,.002],Moon:[.003,.002,.021],Mercury:[.003,.004,.004],
  Venus:[.002,.006,.003],Mars:[.002,.002,.002]
};
function positionBand(body,t){
  const year=new Date(t).getUTCFullYear();
  return sampleBands[body]?.[year<1900?0:year<2050?1:2]??.005;
}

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
  const bands=query.mode==='candidate'?slowBands[body]:null;
  const qualifiedBand=bands?.[0]??(query.mode==='minor'?minorIngressBands[body]:null);
  const angularBand=t=>qualifiedBand??positionBand(body,t);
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
  const contacts=new Map();
  const eventLines=new Map();
  function add(t,kind,data={},line){
    if(t<from||t>=to)return;
    const key=[t,kind,data.angle,data.branch,data.sign].join('/');
    events.set(key,{t,kind,body,...data});
    if(line)eventLines.set(key,line);
  }
  // Follow the local monotone branch to the two empirical band edges.
  // A reversal, coverage edge or two-day horizon leaves that side unresolved.
  function bandExit(t,line,velocity,side){
    const step=1800000,band=angularBand(t);
    const distance=u=>arc(lon(u)-line)*Math.sign(velocity)*side-band;
    let previous=t;
    for(let n=1;n<=96;n++){
      const next=t+side*n*step;
      if(next<earliest+60000 || next>=latest-60000)return null;
      if(qualifiedBand&&(next<candidateStart||next>=candidateEnd))return null;
      const nextSpeed=speed(next);
      const limit=nextSpeed*velocity<=0
        ?root(u=>speed(u),Math.min(previous,next),Math.max(previous,next)):next;
      if(distance(limit)>=0)return root(distance,Math.min(t,limit),Math.max(t,limit));
      if(limit!==next || nextSpeed===0)return null;
      previous=next;
    }
    return null;
  }
  // Follow the same local speed branch as the displayed station or chart
  // marker. A non-monotone flank has no single defensible endpoint.
  function motionWindow(t,v,rising,band){
    return [-1,1].map(side=>{
      const displacement=u=>v(u)*rising*side;
      let last=t;
      for(let step=1;step<=96;step++){
        const next=t+step*side*1800000;
        if(next<candidateStart||next>=candidateEnd)return null;
        if(displacement(next)<=displacement(last))return null;
        if(displacement(next)>=band)
          return root(u=>displacement(u)-band,Math.min(last,next),Math.max(last,next));
        last=next;
      }
      return null;
    });
  }
  function crossings(a,b,extremum){
    const start=lon(a),travel=arc(lon(b)-start);
    if(!travel)return;
    for(const item of lines){
      const distance=arc(item.value-start);
      if(distance<Math.min(0,travel)-EPS||distance>Math.max(0,travel)+EPS)continue;
      const diff=t=>arc(lon(t)-item.value);
      const t=Math.abs(distance)<=EPS?a:Math.abs(distance-travel)<=EPS?b:root(diff,a,b);
      const turns=t===extremum && Math.abs(diff(extremum))<=EPS;
      if(turns){
        if(!contacts.has(item))contacts.set(item,new Set());
        contacts.get(item).add(t);
      }
      const direction=Math.sign(travel);
      const velocity=speed(t);
      const near=Math.abs(velocity)<0.08;
      const estimate=angularBand(t)*86400/Math.abs(velocity);
      const data={direction:turns?0:direction,residual:diff(t),speed:velocity,near};
      if(!near && estimate>=300)data.sensitivityMinutes=Math.ceil(estimate/60);
      if(!turns && (bands || onSensitive && (near || data.sensitivityMinutes))){
        data.bandWindow=[bandExit(t,item.value,velocity,-1),bandExit(t,item.value,velocity,1)];
      }
      if(item.kind==='ingress'){
        if(!turns)add(t,'ingress',{...data,sign:(item.sign+(direction<0?11:0))%12},item);
      }else{
        const entering=(item.kind==='lower')===(item.branch*direction>0);
        add(t,item.kind==='exact'?'exact':turns?'touch':entering?'enter':'leave',
          {...data,angle:item.angle,orb:item.orb,branch:item.branch,target:target.name},item);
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
            if(onSensitive && from<=t && t<to)warnNear(t,'extremum');
          }
          if(kinds.includes('station')){
            const data={direction:Math.sign(r-l),residual:v(t),near:true};
            if(bands)data.bandWindow=motionWindow(t,v,data.direction,bands[h===60000?1:2]);
            add(t,h===60000?'station':'turn',data);
          }
        }
      }
      if(extremum!==null&&lo<extremum&&extremum<hi){crossings(lo,extremum,extremum);crossings(extremum,hi,extremum);}
      else crossings(lo,hi,extremum);
    }
  }
  function warnNear(t,reason,edge=t){
    const band=qualifiedBand??Math.max(.005,angularBand(t));
    for(const line of lines){
      if(Math.abs(arc(lon(t)-line.value))<=band && Math.abs(arc(lon(edge)-line.value))<=band){
        onSensitive(t,{reason,edge,band,angle:line.angle,kind:line.kind,value:line.value});
      }
    }
  }
  // Only inspect the two outer query boundaries. Off-range evaluations can
  // generate diagnostics, never events. Stop at the ephemeris margin.
  function inspectEdge(edge,direction){
    if(bands&&kinds.includes('station')){
      inspectMotionEdge(edge,direction,'station',60000,bands[1]);
      inspectMotionEdge(edge,direction,'turn',DAY/4,bands[2]);
    }
    const band=qualifiedBand??Math.max(.005,angularBand(edge));
    if(!lines.some(line=>Math.abs(arc(lon(edge)-line.value))<=band))return;
    warnNear(edge,'edge');
    if(!moving || Math.abs(speed(edge))>.15)return;
    let previous=edge;
    for(let i=1;i<=8;i++){
      const next=edge+direction*i*DAY/4;
      if(next<earliest+60000 || next>=latest-60000){warnNear(edge,'coverage');break;}
      if(speed(previous)*speed(next)<=0){
        const t=root(t=>speed(t),Math.min(previous,next),Math.max(previous,next));
        warnNear(t,'outside',edge);
        break;
      }
      previous=next;
    }
  }
  function inspectMotionEdge(edge,side,kind,h,band){
    const v=u=>speed(u,h);
    let previous=edge,velocity=v(edge);
    if(Math.abs(velocity)>band)return;
    // The start is inclusive. A root at the end belongs to the next query.
    if(velocity===0&&side<0)return;
    for(let step=1;step<=8;step++){
      const next=edge+side*step*DAY/4;
      if(next<candidateStart||next>=candidateEnd){
        onSensitive(edge,{reason:'motionLimit',edge,side,kind});
        return;
      }
      const nextVelocity=v(next);
      if(velocity*nextVelocity<=0){
        const t=root(v,Math.min(previous,next),Math.max(previous,next));
        const rising=Math.sign(v(t+1000)-v(t-1000));
        if(!rising||v(t+1000)*v(t-1000)>=0)return;
        const bandWindow=motionWindow(t,v,rising,band);
        const endpoint=bandWindow[side<0?1:0];
        if(endpoint===null||(side<0?endpoint>=edge:endpoint<edge))
          onSensitive(t,{reason:'motionEdge',kind,edge,side,bandWindow});
        return;
      }
      if(Math.abs(nextVelocity)>=Math.abs(velocity))return;
      previous=next;
      velocity=nextVelocity;
    }
    onSensitive(edge,{reason:'motionLimit',kind,edge,side});
  }
  if(onSensitive){
    if(from===(query.start??from))inspectEdge(from,-1);
    if(to===(query.end??to))inspectEdge(to,1);
  }
  for(let t=from;t<to;t+=DAY/2)scan(t,Math.min(t+DAY/2,to));
  // A scan boundary can lie on the numerically flat top of the same turn.
  // Suppress its directional crossing only on that very level and while the
  // intervening trajectory is indistinguishable in longitude from contact.
  for(const [key,line] of eventLines){
    const event=events.get(key);
    if(event.direction===0)continue;
    for(const t of contacts.get(line)||[]){
      if(Math.abs(event.t-t)<=DAY/4 &&
         Math.abs(arc(lon(Math.floor((event.t+t)/2))-line.value))<=EPS){
        events.delete(key);
        break;
      }
    }
  }
  return [...events.values()].sort((a,b)=>a.t-b.t);
}
export function clipped(query,t){
  if(!query.kinds.includes('aspect'))return [];
  return query.angles.filter(angle=>query.orbs[angle]>0 &&
    Math.abs(Math.abs(arc(t-query.target.longitude))-angle)<query.orbs[angle]);
}
