import {chartLinks,bodyKey,axisKey,houseKey,aspectKey,crossMatrix} from './chartLinks.js';
import {aspectOrbs} from './aspectOrbs.js';
import {PLANETS} from './calculateWesternChart.js';
import {extendLayers,minorNames} from './minorBridge.js';
import {displayOptions} from './wheelSettings.js';
import {relationshipTables} from './relationshipTables.js';
import {nodeLabels,withPoints} from './wheelSettings.js';
import {settingsPanel,chartOptions} from './viewOptions.js';
import {transformChart,relationshipTransit,firdaria,profection} from './advanced.js';
import {wheel,names,signs} from './wheel.js';
import {shortPosition} from './chartViews.js';
import {calculateWesternChart,chartAtInstant,positionsAt,westernUtc} from './calculateWesternChart.js';
import {compareCharts} from './synastry.js';
import {composite,davison,secondary,tertiary,solarFrame,solarReturn,lunarReturn,solarArc,relationshipProgression} from './derivedCharts.js';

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
const item=(key,text,label)=>({key,text,label});
function table(headers,rows,matrix=false){
  const wrap=document.createElement('div'),t=document.createElement('table');
  wrap.className=matrix?'derived-scroll w-grid-scroll':'derived-scroll';wrap.tabIndex=0;wrap.append(t);
  const head=t.createTHead().insertRow();
  for(const text of headers){const th=element('th',text);th.scope='col';head.append(th);}
  const body=t.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    row.forEach((value,i)=>{
      const cell=document.createElement(i===0?'th':'td');
      if(!i)cell.scope='row';
      tr.append(cell);
      if(value?.key){
        const button=element('button',value.text);button.type='button';button.className='w-link-cell';
        button.dataset.wkey=value.key;if(value.label)button.setAttribute('aria-label',value.label);cell.append(button);
      }else cell.textContent=value;
    });
  }
  return wrap;
}
export function renderDerived(host,kind,source,meta,options={},layers=null){
  host.replaceChildren();
  const points=['天象盘','日返盘','月返盘'].includes(kind);
  const configured=chartOptions(kind,source);
  const layer=layers?.[0]||configured;
  const chart=points?withPoints(layer):layer;
  const inner=layers?.[1]||options.transitBase;
  const positions=layers?.[2]||options.positions;
  const natal=layers?.[3]||options.natal;
  const warnings=new Set([chart,inner,layers?.[4]].flatMap(c=>c?.minorWarnings||[]));
  if(warnings.size)host.append(element('p',[...warnings].join(' · ')));
  const crossTransit=inner?compareCharts(inner,chart,chart.input):null;
  if(options.timeCaption)host.append(element('p',options.timeCaption));
  if(options.caption)host.append(element('p',options.caption));
  const convention=document.createElement('details');
  convention.className='ws-convention';
  convention.append(element('summary','排盘说明'),element('p',meta));
  if(kind==='日返盘')convention.append(element('p','周年按档案出生地公历日期定位，时刻可能跨年。出生与返照太阳均用 JPL Horizons DE441 地心视黄经，四天采样、局部十二点插值。只支持 1800–2100 年，不外推。求根残差不代表外部精度。未来闰秒未知，远期样例与 Swiss 相差约 20 秒，高纬度宫头尤其敏感。'));
  const drawing=document.createElement('div');drawing.className='derived-wheel';host.append(drawing);
  const selected=element('p','');selected.setAttribute('role','status');host.append(selected);
  const currentLayer=inner?'行运':'chart',houseLayer=inner?'基准':currentLayer;
  let links;
  function redraw(classical=false){
    drawing.innerHTML=inner?wheel(chart,inner,{inner:'基准',outer:'行运',hits:crossTransit.hits.slice(0,24)},{classical}):wheel(chart,null,null,{classical});
    drawing.firstElementChild.setAttribute('aria-label',kind+'星盘');
    links=chartLinks(host,kind,{select});
    selected.textContent='';
  }
  if(!options.onTables)redraw();
  function select(g){
    if(!g){selected.textContent='';return;}
    const p=(g.dataset.layer==='基准'?inner:chart).planets.find(p=>p.name===g.dataset.planetName);
    selected.textContent=(inner?g.dataset.layer+' · ':'')+names[p.name]+' · '+shortPosition(p.longitude)+(p.house?' · 第 '+p.house+' 宫':'')+(p.formula?' · '+p.formula:'');
  };

  function detail(panel,name,build,matrix=false){
    const d=document.createElement('details');d.append(element('summary',name));host.append(d);
    if(matrix){d.dataset.pairMatrix='';d.buildTable=build;}
    d.dataset.wPanel=panel;
    d.buildLinks=()=>{if(d.children.length===1)d.append(build());};
    d.ontoggle=()=>{if(d.open)d.buildLinks();};
  }
  const motion=chart.planets.some(p=>typeof p.retrograde==='boolean');
  const noteLabels=new Set(['历史星历','接近分界','派生分支临界']);
  const notes=motion?[]:chart.planets.map(p=>p.minor&&p.speed===null
    ? (p.formula||'').split(' · ').filter(part=>noteLabels.has(part)).join(' · ')
    : '');
  const showNotes=notes.some(Boolean);
  detail('planet','行星及交点参数',()=>table(['星体',...(options.positions?['本命']:inner?['基准']:[]),inner?'行运位置':'位置',...(chart.noHouses?[]:['落宫']),...(motion?['运动']:[]),...(showNotes?['星历提示']:[])],chart.planets.map((p,i)=>[
    item(bodyKey(currentLayer,p.name),names[p.name]+(p.name.endsWith('Node')?'（'+nodeLabels[chart.input.nodeType||'mean']+'）':'')),
    ...((options.positions||inner)?[((positions||inner).planets.find(q=>q.name===p.name)?item(bodyKey(inner?'基准':'natal',p.name),shortPosition((positions||inner).planets.find(q=>q.name===p.name).longitude),(inner?'基准':'本命')+' '+names[p.name]):'—')]:[]),
    shortPosition(p.longitude),...(chart.noHouses?[]:[item(houseKey(houseLayer,p.house),p.house)]),...(motion?[p.formula||(p.retrograde==null?'—':p.retrograde?'逆行':'顺行')]:[]),...(showNotes?[notes[i]||'—']:[])
  ])));
  if(!chart.noHouses)detail('house','宫头与四轴',()=>table(['宫位／轴','位置'],[...chart.cusps.map((c,i)=>[item(houseKey(houseLayer,i+1),i+1,'第 '+(i+1)+' 宫'),shortPosition(c)]),...['ASC','DSC','MC','IC'].map((v,i)=>[item(axisKey(houseLayer,v),v),shortPosition([chart.asc,chart.asc+180,chart.mc,chart.mc+180][i])])]));
  const planets=chart.planets.filter(p=>!p.name.endsWith('Node')&&(!p.formula||p.minorAspects));
  const limits=aspectOrbs(chart.input);
  detail('matrix','盘内相位矩阵',()=>table(['星体',...planets.map(p=>names[p.name])],planets.map((p,i)=>[names[p.name],...planets.map((q,j)=>{
    if(i===j)return '·';
    const a=chart.aspects.find(h=>h.a===p.name&&h.b===q.name||h.a===q.name&&h.b===p.name);
    return a?item(aspectKey(currentLayer,p.name,currentLayer,q.name,a.angle),a.label+' '+a.orb.toFixed(2)+'°',names[p.name]+' × '+names[q.name]+' · '+a.label+' · 偏差 '+a.orb.toFixed(2)+'° · 容许度 '+limits[a.angle]+'°'):'—';
  })]),true),true);
  const sun=planets.find(p=>p.name==='Sun'),moon=planets.find(p=>p.name==='Moon');
  const sentences={
    '天象盘':'在所选时地，月亮位于第 '+moon.house+' 宫，观察当下节奏时可从'+fields[moon.house-1]+'入手。',
    '组合盘':'双方太阳的黄道中点落在第 '+sun.house+' 宫。以关系作为整体，可从'+fields[sun.house-1]+'观察共同投入。',
    '时空盘':'在双方派生的时地，月亮位于第 '+moon.house+' 宫。关系中的照应与适应可结合'+fields[moon.house-1]+'理解。',
    '次限盘':'推运月亮行至第 '+moon.house+' 宫，当前阶段的情绪关注可结合'+fields[moon.house-1]+'理解。',
    '日返盘':'太阳返抵本命黄经时，在返照地落第 '+sun.house+' 宫。该返照周期可从'+fields[sun.house-1]+'观察精力分配。',
    '月返盘':'月亮返抵本命黄经，在返照地落第 '+moon.house+' 宫。本周期可结合'+fields[moon.house-1]+'观察生活节奏。',
    '三限盘':'按恒星月推运的月亮落第 '+moon.house+' 宫。可从'+fields[moon.house-1]+'观察这一时期的情绪变化。',
    '日弧盘':'全部点位同弧推进，盘内相位保持本命结构。观察这一时期的主题，可查看日弧星体与本命的相位。'
  };
  host.append(element('h3',options.onTables?'关系解析':'命盘解析'),element('p',options.reading?.(sun,moon)??sentences[kind]));
  const hit=[...chart.aspects].sort((a,b)=>a.orb-b.orb)[0];
  if(hit)host.append(element('p','盘内最紧密的主要相位为'+names[hit.a]+hit.label+names[hit.b]+'，偏差 '+hit.orb.toFixed(2)+'°。'));
  function crossTable(cross,reference,referenceLayer){
    const box=document.createElement('div');
    box.innerHTML=crossMatrix(cross,currentLayer,referenceLayer,kind,reference,names);
    return box.firstElementChild;
  }
  if(inner){
    detail('matrix','行运对关系基准盘相位矩阵',()=>crossTable(crossTransit,'基准盘','基准'),true);
    const hit=crossTransit.hits[0];
    host.append(element('p',hit?'最紧密的跨盘相位为行运'+names[hit.planet.name]+hit.label+'基准'+names[hit.other]+'，偏差 '+hit.orb.toFixed(2)+'°。':'所选容许度内无主要跨盘相位。'));
  }
  if(options.relationshipBase){
    detail('matrix','对关系基准盘相位矩阵',()=>{
      try{return crossTable(compareCharts(layers?.[4]||options.relationshipBase(),chart,chart.input),'关系基准盘','基准');}
      catch(error){return element('p','基准盘无法生成。'+error.message);}
    },true);
  }
  if(natal){
    const cross=compareCharts(natal,chart,chart.input);
    detail('matrix','对本命相位矩阵',()=>crossTable(cross,'本命','natal'));
    const returnBody=kind==='日返盘'?'Sun':kind==='月返盘'?'Moon':null;
    const trigger=cross.hits.find(h=>!(h.planet.name===returnBody&&h.other===returnBody)&&!(kind==='日弧盘'&&h.planet.name===h.other));
    if(trigger)host.append(element('p',kind+names[trigger.planet.name]+trigger.label+'本命'+names[trigger.other]+'（偏差 '+trigger.orb.toFixed(2)+'°）。'));
  }
  const settings=settingsPanel(host,kind,chart,()=>renderDerived(host,kind,source,meta,options),points);
  host.append(convention);
  relationshipTables(host,options.onTables,()=>{
    const groups=[];
    try{
      const reference=inner||options.relationshipBase?.();
      if(reference)groups.push({layer:'基准',label:'关系基准盘',chart:reference,geometric:!reference.utc});
    }catch(error){groups.push({label:'关系基准盘',notice:error.message});}
    groups.push({layer:currentLayer,label:kind,chart,geometric:!chart.utc||Boolean(inner||options.relationshipBase)});
    return groups;
  },settings,redraw,()=>links);
  if(!layers){
    let reference;
    const preferences=displayOptions();
    if(options.relationshipBase&&Object.keys(minorNames).some(k=>preferences[k])){
      try{reference=options.relationshipBase();}catch{}
    }
    extendLayers(host,[configured,inner,positions,natal,reference],preferences,result=>renderDerived(host,kind,source,meta,options,result),false,[0,1,3,4]);
  }
}
export function showPair(host,spec,a,b,target,onTables){
  const {family,rate,label}=spec;
  const key=[family,...[JSON.stringify(a),JSON.stringify(b)].sort()];
  function relationshipBase(){
    if(family==='composite')return memo(key,()=>composite(base(a),base(b)));
    if(family==='davison')return memo(key,()=>davison(a,b));
    return memo([family,a,b],()=>relationshipProgression(family,null,a,b));
  }
  if(rate==='transit'){
    const inner=relationshipBase(),chart=memo([...key,rate,target],()=>relationshipTransit(inner,target));
    const subject=family==='composite'?'组合':'时空';
    renderDerived(host,label,chart,'内圈 '+subject+'基准盘 · 外圈 地心行运 '+target.toISOString()+' · 落入基准宫位 · 回归黄道／Placidus',{
      transitBase:inner,onTables,caption:'内圈关系基准盘 · 外圈行运',
      reading:(_,moon)=>'行运月亮落入'+subject+'盘第 '+moon.house+' 宫，可结合'+fields[moon.house-1]+'观察双方当前的日常节奏。'
    });
    return ()=>({input:chartOptions(label,chart).input,targets:inner.planets.filter(p=>PLANETS.includes(p.name)).map(({name,longitude})=>({name,longitude}))});
  }else if(!rate&&family==='composite'){
    const chart=relationshipBase();
    renderDerived(host,'组合盘',chart,'回归黄道 · 对应星体、四轴及 Placidus 宫头各取黄道近中点。',{onTables});
  }else if(!rate&&family==='davison'){
    const chart=relationshipBase();
    renderDerived(host,'时空盘',chart,'未校正 Davison · '+chart.utc+' · 球面中点 '+chart.input.latitude.toFixed(5)+'°, '+chart.input.longitude.toFixed(5)+'° · Placidus',{onTables});
  }else{
    const chart=rate?memo([family,rate,a,b,target],()=>relationshipProgression(family,rate,a,b,target)):relationshipBase();
    const marks=family.startsWith('marks'),side=family.slice(-1);
    const subject=marks?side+' 在这段关系中的个人视角':'关系整体';
    const path=family==='composite'?'A、B 各自推至同一目标，再取对应黄道近中点':
      (marks?'先取 A/B 时空中点，再与 '+side+' 取时空中点':'先取 A/B 时空中点')+(rate?'，由该时地推运':'，以该时地立盘');
    const notes=[subject,path];
    if(chart.origin)notes.push('基准 '+chart.origin,'地点 '+chart.input.latitude.toFixed(5)+'°, '+chart.input.longitude.toFixed(5)+'°');
    if(rate){
      notes.push('目标 '+target.toISOString(),rate==='secondary'?'每回归年推一日':'每恒星月推一日','Naibod ARMC');
      notes.push(family==='composite'?'A 星历日 '+chart.epochs[0]+' · B 星历日 '+chart.epochs[1]:'推运星历日 '+chart.utc);
    }
    renderDerived(host,label,chart,notes.concat('回归黄道／Placidus').join(' · '),{
      timeCaption:rate?notes.filter(note=>note.startsWith('目标 ')||note.includes('星历日 ')).join(' · '):null,
      relationshipBase:rate?relationshipBase:null,onTables,caption:marks?subject:null,
      reading:(sun,moon)=>family==='composite'?'双方推运太阳的中点落第 '+sun.house+' 宫，可结合'+fields[sun.house-1]+'观察共同投入的变化。':
        subject+'的'+(rate?'推运':'派生')+'月亮落第 '+moon.house+' 宫，可从'+fields[moon.house-1]+(marks?'观察该方的体验。':'观察双方这一时期的互动。')
    });
  }
}
const span=p=>[p.start,p.end].map(ms=>new Date(ms).toISOString().slice(0,19).replace('T',' ')).join(' 至 ');
function showLords(host,kind,natal,instant){
  const say=text=>host.append(element('p',text));
  const position=lord=>{
    const p=natal.planets.find(p=>p.name===lord);
    return names[lord]+' · '+shortPosition(p.longitude)+' · 本命第 '+p.house+' 宫';
  };
  say('目标 '+instant.toISOString()+' · 下列时间均为 UTC，含起点、不含终点。');
  if(kind==='profection'){
    const p=profection(natal,instant),s=p.state;
    host.append(element('h3',p.age+' 周岁 · 第 '+p.house+' 宫 · '+signs[p.sign]));
    say(span(p));
    say('年主星 '+position(p.lord)+' · '+[s.p.retrograde?'逆行':'顺行',...s.dignities,s.fall?'落陷':'',s.detriment?'失势':'',s.solar].filter(Boolean).join('、'));
    say('年度关注可从'+fields[p.house-1]+'展开。年主星在本命第 '+s.p.house+' 宫，可结合'+fields[s.p.house-1]+'观察实际安排。');
    say('整宫年度小限 · 出生起第一宫，每周岁进一宫，采用七曜传统守护。按出生 UTC 偏移的同月日同时刻换年，平年将 2 月 29 日落在 2 月 28 日。');
    return;
  }
  const result=firdaria(natal,instant),{current,sub,periods}=result;
  host.append(element('h3',(result.day?'昼盘':'夜盘')+' · '+names[current.lord]+'主限'+(sub?'／'+names[sub.lord]+'子限':' · 交点不分子限')));
  say('主限 '+span(current));if(sub)say('子限 '+span(sub));
  for(const p of [current,sub].filter(Boolean)){
    const planet=natal.planets.find(q=>q.name===p.lord);
    say(position(p.lord)+'。'+(p===current?'长期主题':'本段侧重')+'可从'+fields[planet.house-1]+'观察。');
  }
  say('回归黄道 · '+natal.input.system+' · '+nodeLabels[natal.input.nodeType||'mean']);
  say('Abu Maʿshar · 太阳几何高度 '+result.altitude.toFixed(3)+'°，地平线及以上为昼。昼太阳、夜月亮起，七曜后北交三年、南交两年。每年取 365.2422 日，七曜主限从自身起按迦勒底顺序等分七段。');
  host.append(element('h3','第 '+(result.cycle+1)+' 轮 · 75 年时间轴'));
  for(const p of periods){
    const d=document.createElement('details');
    d.append(element('summary',(current===p?'当前 · ':'')+names[p.lord]+'　'+span(p).replace(/ \d\d:\d\d:\d\d/g,'')));
    d.append(element('p',position(p.lord)+' · '+span(p)));
    if(p.children.length)d.append(table(['子限','起止时间（UTC）'],p.children.map(q=>[(q===sub?'当前 · ':'')+names[q.lord],span(q)])));
    else d.append(element('p','交点主限不设子限。'));
    d.open=current===p;host.append(d);
  }
}
function showTransform(host,kind,natal){
  const chart=memo([kind,natal.input],()=>transformChart(natal,kind));
  const label={draconic:'龙首盘',twelfth:'古典十二分',thirteenth:'古典十三分',harmonic12:'第 12 谐波',harmonic13:'第 13 谐波'}[kind];
  const h=kind==='harmonic12'?12:13;
  const meta=kind==='draconic'?nodeLabels[natal.input.nodeType||'mean']+' · 本命北交点 '+shortPosition(chart.node)+' 归零，所有黄经、宫头与四轴同量平移。':
    chart.noHouses?'H'+h+' · 黄经乘 '+h+' 后取模 360°。仅比较行星角距，不立宫或四轴。'+(h===13?'与古典十三分黄经相同。':'不同于从本星座起算的古典十二分。'):
    '从所在星座起点加星座内度数 × '+(kind==='twelfth'?12:13)+'，按 360° 回卷。落宫参照本命宫头与四轴。'+(kind==='thirteenth'?'与 H13 黄经相同，保留本命宫位作参照。':'');
  renderDerived(host,label,chart,'回归黄道 · '+(chart.noHouses?'':natal.input.system+' · ')+meta,{
    natal:chart.noHouses?null:natal,
    positions:natal,
    reading:(sun,moon)=>{
      if(kind==='draconic')return '太阳从本命 '+shortPosition(natal.planets[0].longitude)+' 转至 '+shortPosition(sun.longitude)+'。以交点为原点，落宫与盘内角距均保持不变，可对照本命相位矩阵。';
      if(chart.noHouses)return '原盘中相隔 360° ÷ '+h+' 的整数倍会在本盘合相。矩阵容许度按变换后的角距计算，可用来检查重复的角距结构。';
      return label+'月亮位于 '+shortPosition(moon.longitude)+'，对应本命第 '+moon.house+' 宫。可把'+fields[moon.house-1]+'作为观察日常需求的补充线索。';
    }
  });
}
export function showSingle(host,kind,birth,params){
  const {instant,year,place,localTime}=params;
  if(kind==='profection'||kind==='firdaria')return showLords(host,kind,base({...birth,astrologyMode:'classical',system:kind==='profection'?'whole':birth.system}),instant);
  if(kind==='harmonic12'||kind==='harmonic13'){
    const natal={input:birth,planets:positionsAt(westernUtc(birth),birth)};
    return showTransform(host,kind,natal);
  }
  if(['twelfth','thirteenth','draconic'].includes(kind))return showTransform(host,kind,base(birth));
  const chart=memo([kind,birth,instant,year,place],()=>{
    if(kind==='sky')return chartAtInstant(instant,{...birth,...place});
    if(kind==='secondary')return secondary(birth,instant);
    if(kind==='tertiary')return tertiary(birth,instant);
    if(kind==='solarArc')return solarArc(birth,instant,base(birth));
    if(kind==='lunar')return lunarReturn(birth,instant,place);
    return solarReturn(birth,year,place,params.solarLongitude);
  });
  const titles={sky:'天象盘',secondary:'次限盘',solar:'日返盘',tertiary:'三限盘',lunar:'月返盘',solarArc:'日弧盘'};
  let notes;
  if(kind==='sky')notes=place.place+' · '+chart.utc;
  else if(kind==='solarArc')notes='目标 '+instant.toISOString()+' · 次限太阳星历日 '+chart.epoch+' · 真太阳弧 '+chart.arc.toFixed(6)+'° · 本命四轴、宫头及星体同弧推进';
  else if(kind==='secondary'||kind==='tertiary')notes='目标 '+instant.toISOString()+' · 推运星历日 '+chart.utc+' · 出生地 '+birth.place+' · 每 '+(kind==='secondary'?'365.2422':'27.321661')+' 日推一日 · Naibod ARMC '+chart.armc.toFixed(5)+'°';
  else notes=(kind==='lunar'?'自 '+instant.toISOString()+' 起首次月返':year+' 年周年')+' · 返照地 '+place.place+' · '+chart.utc.slice(0,19)+'Z · 当地 '+localTime(new Date(chart.utc))+' · 求根黄经残差 '+Math.abs(chart.residual).toFixed(8)+'°';
  renderDerived(host,titles[kind],chart,notes+' · 回归黄道／'+chart.input.system,kind==='sky'?{}:{natal:kind==='solar'?solarFrame(base(birth),chart.natalSun):base(birth),
    timeCaption:['secondary','tertiary','solarArc'].includes(kind)?'目标 '+instant.toISOString()+' · 推运星历日 '+(chart.epoch||chart.utc):'返照时刻 '+localTime(new Date(chart.utc))});
  return chart.utc;
}
