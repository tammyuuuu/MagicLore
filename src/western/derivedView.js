import {wheel,names} from './wheel.js';
import {shortPosition} from './chartViews.js';
import {calculateWesternChart,chartAtInstant} from './calculateWesternChart.js';
import {compareCharts} from './synastry.js';
import {composite,davison,secondary,solarReturn} from './derivedCharts.js';

const cache=new Map();
function memo(key,calculate){
  const signature=JSON.stringify(key);
  if(!cache.has(signature)){
    const result=calculate();
    if(cache.size>=12)cache.delete(cache.keys().next().value);
    cache.set(signature,result);
  }
  return cache.get(signature);
}
const base=b=>memo(['birth',b],()=>calculateWesternChart(b));
const fields=['自我表达','资源与消费','日常沟通','家庭生活','创作与兴趣','工作与日程','伙伴互动','共享资源','学习与远行','公共角色','群体协作','休养与独处'];
const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
function table(headers,rows){
  const wrap=document.createElement('div'),t=document.createElement('table');
  wrap.className='derived-scroll';wrap.tabIndex=0;wrap.append(t);
  const head=t.createTHead().insertRow();
  for(const text of headers)head.append(element('th',text));
  const body=t.createTBody();
  for(const row of rows){const tr=body.insertRow();for(const cell of row)tr.insertCell().textContent=cell;}
  return wrap;
}
export function renderDerived(host,kind,chart,meta,options={}){
  host.replaceChildren();
  host.append(element('p',meta));
  if(kind==='日返盘')host.append(element('p','返照时刻为星历计算值。求根残差仅表示本星历内的吻合程度。'));
  const drawing=document.createElement('div');drawing.className='derived-wheel';drawing.innerHTML=wheel(chart);
  drawing.firstElementChild.setAttribute('aria-label',kind+'星盘');host.append(drawing);
  const selected=element('p','');selected.setAttribute('role','status');host.append(selected);
  const select=e=>{
    const g=e.target.closest('[data-planet-name]');if(!g)return;
    const p=chart.planets.find(p=>p.name===g.dataset.planetName);
    selected.textContent=names[p.name]+' · '+shortPosition(p.longitude)+' · 第 '+p.house+' 宫';
  };
  drawing.onclick=select;drawing.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(e);}};
  function detail(name,build){
    const d=document.createElement('details');d.append(element('summary',name));host.append(d);
    d.ontoggle=()=>{if(d.open&&d.children.length===1)d.append(build());};
  }
  detail('行星及交点参数',()=>table(['星体','位置','落宫',...(kind==='组合盘'?[]:['运动'])],chart.planets.map(p=>[names[p.name],shortPosition(p.longitude),p.house,...(kind==='组合盘'?[]:[p.retrograde?'逆行':'顺行'])])));
  detail('宫头与四轴',()=>table(['宫位／轴','位置'],[...chart.cusps.map((c,i)=>[i+1,shortPosition(c)]),...['ASC','DSC','MC','IC'].map((v,i)=>[v,shortPosition([chart.asc,chart.asc+180,chart.mc,chart.mc+180][i])])]));
  const planets=chart.planets.filter(p=>!p.name.endsWith('Node'));
  detail('盘内相位矩阵',()=>table(['星体',...planets.map(p=>names[p.name])],planets.map((p,i)=>[names[p.name],...planets.map((q,j)=>{
    if(i===j)return '·';
    const a=chart.aspects.find(h=>h.a===p.name&&h.b===q.name||h.a===q.name&&h.b===p.name);
    return a?a.label+' '+a.orb.toFixed(2)+'°':'—';
  })])));
  const sun=planets.find(p=>p.name==='Sun'),moon=planets.find(p=>p.name==='Moon');
  const sentences={
    '天象盘':'在所选时地，月亮位于第 '+moon.house+' 宫，观察当下节奏时可从'+fields[moon.house-1]+'入手。',
    '组合盘':'双方太阳的黄道中点落在第 '+sun.house+' 宫。以关系作为整体，可从'+fields[sun.house-1]+'观察共同投入。',
    '时空盘':'在双方派生的时地，月亮位于第 '+moon.house+' 宫。关系中的照应与适应可结合'+fields[moon.house-1]+'理解。',
    '次限盘':'推运月亮行至第 '+moon.house+' 宫，当前阶段的情绪关注可结合'+fields[moon.house-1]+'理解。',
    '日返盘':'太阳返抵本命黄经时，在返照地落第 '+sun.house+' 宫。该返照周期可从'+fields[sun.house-1]+'观察精力分配。'
  };
  host.append(element('h3',kind+'解析'),element('p',sentences[kind]));
  const hit=[...chart.aspects].sort((a,b)=>a.orb-b.orb)[0];
  if(hit)host.append(element('p','盘内最紧密的主要相位为'+names[hit.a]+hit.label+names[hit.b]+'，偏差 '+hit.orb.toFixed(2)+'°。'));
  if(options.natal){
    const cross=compareCharts(options.natal,chart,chart.input);
    detail('对本命相位矩阵',()=>table([kind+'／本命',...cross.innerPlanets.map(p=>names[p.name])],cross.matrix.map((row,i)=>[names[cross.outerPlanets[i].name],...row.map(h=>h?h.label+' '+h.orb.toFixed(2)+'°':'—')])));
    const trigger=cross.hits.find(h=>!(kind==='日返盘'&&h.planet.name==='Sun'&&h.other==='Sun'));
    if(trigger)host.append(element('p',kind+names[trigger.planet.name]+trigger.label+'本命'+names[trigger.other]+'（偏差 '+trigger.orb.toFixed(2)+'°）。'));
  }
}
export function showPair(host,kind,a,b){
  const key=[kind,...[JSON.stringify(a),JSON.stringify(b)].sort()];
  if(kind==='composite'){
    const chart=memo(key,()=>composite(base(a),base(b)));
    renderDerived(host,'组合盘',chart,'回归黄道 · 对应星体、四轴及 Placidus 宫头各取黄道近中点。');
  }else{
    const chart=memo(key,()=>davison(a,b));
    renderDerived(host,'时空盘',chart,'未校正 Davison · '+chart.utc+' · 球面中点 '+chart.input.latitude.toFixed(5)+'°, '+chart.input.longitude.toFixed(5)+'° · Placidus');
  }
}
export function showSingle(host,kind,birth,params){
  const {instant,year,place,localTime}=params;
  const chart=memo([kind,birth,instant,year,place],()=>{
    if(kind==='sky')return chartAtInstant(instant,{...birth,...place});
    if(kind==='secondary')return secondary(birth,instant);
    return solarReturn(birth,year,place);
  });
  const titles={sky:'天象盘',secondary:'次限盘',solar:'日返盘'};
  const notes=kind==='sky'?place.place+' · '+chart.utc:kind==='secondary'?
    '目标 '+instant.toISOString()+' · 推运星历日 '+chart.utc+' · 出生地 '+birth.place+' · 每 365.2422 日推一日 · Naibod ARMC '+chart.armc.toFixed(5)+'°':
    year+' 年周年 · 返照地 '+place.place+' · '+chart.utc.slice(0,19)+'Z · 当地 '+localTime(new Date(chart.utc))+' · 求根黄经残差 '+Math.abs(chart.residual).toFixed(8)+'°';
  renderDerived(host,titles[kind],chart,notes+' · 回归黄道／'+chart.input.system,kind==='sky'?{}:{natal:base(birth)});
}
