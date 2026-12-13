import {iconControl} from './workspace-controls.js';
export const singleDerived=[
  ['secondary','次限盘','推运'],['solar','日返盘','推运'],['sky','天象盘','基础'],
  ['tertiary','三限盘','推运'],['lunar','月返盘','推运'],['solarArc','日弧盘','推运'],
  ['firdaria','法达','时间主星'],['profection','小限','时间主星'],
  ['twelfth','古典十二分','进阶'],['thirteenth','古典十三分','进阶'],
  ['harmonic12','第 12 谐波','进阶'],['harmonic13','第 13 谐波','进阶'],['draconic','龙首盘','进阶']
];
export const pairDerived=Object.fromEntries([
  ['composite','组合'],['davison','时空'],['marksA','马盘 A'],['marksB','马盘 B']
].flatMap(([family,name])=>[
  [family,{family,label:name+(family.startsWith('marks')?'':'盘'),category:'基础'}],
  ...[['Secondary','secondary','次限'],['Tertiary','tertiary','三限']].map(([suffix,rate,text])=>
    [family+suffix,{family,rate,label:family.startsWith('marks')?name+' '+text:name+text+'盘',category:'关系推运'}])
]));
pairDerived.compositeTransit={family:'composite',rate:'transit',label:'组合行运盘',category:'关系推运'};
pairDerived.davisonTransit={family:'davison',rate:'transit',label:'时空行运盘',category:'关系推运'};
export const chartTypes={
  single:[['report','本命盘','基础'],['transit','行运盘','推运'],['relocation','重置盘','基础'],...singleDerived],
  pair:[['compareA','对比盘 A','对比'],['compareB','对比盘 B','对比'],...Object.entries(pairDerived)
    .sort(([,a],[,b])=>Number(!!a.rate)-Number(!!b.rate)).map(([id,p])=>[id,p.label,p.category])]
};
const defaultVisible=new Set(['report','transit','relocation','secondary','solar','compareA','compareB','composite','davison','marksA','marksB']);
export function normalizeNavigation(types,saved,defaults=defaultVisible){
  const ids=types.map(t=>t[0]),valid=list=>Array.isArray(list)?list.filter(id=>ids.includes(id)):[];
  const order=[...new Set([...valid(saved?.order),...ids])];
  let visible=saved?valid(saved.visible):ids.filter(id=>defaults.has(id));
  if(!visible.length)visible=[order[0]];
  return {order,visible};
}
const observers=new WeakMap();
export function chartNavigation(host,mode,current,onSelect,settings={}){
  const types=settings.types||chartTypes[mode],key='magiclore_chart_nav_v1_'+(settings.system||'western')+'_'+mode;
  const normalize=saved=>normalizeNavigation(types,saved,settings.defaults);
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key));}catch{}
  let config=normalize(saved);
  host.classList.add('chart-navigation');
  host.innerHTML='<div class="chart-tab-row"><div role="tablist" aria-label="盘型" class="chart-tab-strip"></div><button type="button" class="chart-manage" aria-expanded="false">盘型管理</button></div><section class="chart-options" hidden></section>';
  const strip=host.querySelector('.chart-tab-strip'),manage=host.querySelector('.chart-manage'),panel=host.lastElementChild;
  iconControl(manage,'list',settings.system?'项目管理':'盘型管理');
  if(settings.system)strip.setAttribute('aria-label','分析项目');
  function activate(id){
    if(current===id){reveal();return;}
    current=id;
    onSelect(id);
    draw();
  }
  const reveal=()=>{
    const button=strip.querySelector('[aria-selected="true"]');
    if(!button)return;
    const item=button.getBoundingClientRect(),bounds=strip.getBoundingClientRect();
    if(item.left<bounds.left)strip.scrollLeft+=item.left-bounds.left;
    else if(item.right>bounds.right)strip.scrollLeft+=item.right-bounds.right;
  };
  observers.get(host)?.disconnect();
  if(typeof ResizeObserver!=='undefined'){
    const observer=new ResizeObserver(reveal);observer.observe(strip);observers.set(host,observer);
  }
  function draw(){
    strip.replaceChildren();
    for(const id of config.order.filter(id=>config.visible.includes(id))){
      const button=document.createElement('button');button.type='button';button.role='tab';
      button.textContent=types.find(t=>t[0]===id)[1];button.setAttribute('aria-selected',String(id===current));button.onclick=()=>activate(id);strip.append(button);
      if(id===current)requestAnimationFrame(reveal);
    }
  }
  function save(){
    localStorage.setItem(key,JSON.stringify(config));
    if(!config.visible.includes(current))activate(config.order.find(id=>config.visible.includes(id)));else draw();
    options();
  }
  function move(id,target){
    if(!target||id===target)return;
    const order=config.order.slice(),at=order.indexOf(target);
    order.splice(order.indexOf(id),1);order.splice(at,0,id);config.order=order;save();
  }
  function options(){
    panel.replaceChildren();
    let group=null;
    for(const id of config.order){
      const [,label,category]=types.find(t=>t[0]===id);
      if(category!==group){
        group=category;
        const heading=document.createElement('h3');heading.textContent=category;panel.append(heading);
      }
      const row=document.createElement('div');row.dataset.chart=id;
      row.innerHTML='<label><input type="checkbox"> '+label+'</label><button type="button" aria-label="拖动或按上下键排序 '+label+'">↕</button>';
      const check=row.querySelector('input'),drag=row.lastElementChild;check.checked=config.visible.includes(id);check.disabled=check.checked&&config.visible.length===1;
      check.onchange=()=>{config.visible=check.checked?[...config.visible,id]:config.visible.filter(v=>v!==id);save();};
      drag.onpointerdown=e=>{drag.setPointerCapture(e.pointerId);};
      drag.onpointerup=e=>move(id,document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-chart]')?.dataset.chart);
      drag.onkeydown=e=>{const step={ArrowUp:-1,ArrowDown:1}[e.key];if(step){e.preventDefault();move(id,config.order[config.order.indexOf(id)+step]);panel.querySelector('[data-chart="'+id+'"] button')?.focus();}};
      panel.append(row);
    }
    const reset=document.createElement('button');reset.type='button';reset.textContent='恢复默认';reset.onclick=()=>{config=normalize(null);save();localStorage.removeItem(key);};panel.append(reset);
  }
  manage.onclick=()=>{panel.hidden=!panel.hidden;manage.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)options();};
  function sync(id){current=id;if(!config.visible.includes(id))activate(config.order.find(i=>config.visible.includes(i)));else draw();}
  sync(current);return sync;
}
