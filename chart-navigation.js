export const chartTypes={
  single:[['report','本命盘','基础'],['transit','行运盘','推运'],['relocation','重置盘','基础']],
  pair:[['compareA','对比盘 A','对比'],['compareB','对比盘 B','对比']]
};
export function normalizeNavigation(types,saved){
  const ids=types.map(t=>t[0]),valid=list=>Array.isArray(list)?list.filter(id=>ids.includes(id)):[];
  const order=[...new Set([...valid(saved?.order),...ids])];
  let visible=saved?valid(saved.visible):ids;
  if(!visible.length)visible=[order[0]];
  return {order,visible};
}
export function chartNavigation(host,mode,current,onSelect){
  const types=chartTypes[mode],key='magiclore_chart_nav_v1_western_'+mode;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key));}catch{}
  let config=normalizeNavigation(types,saved);
  host.classList.add('chart-navigation');
  host.innerHTML='<div class="chart-tab-row"><div role="tablist" aria-label="盘型" class="chart-tab-strip"></div><button type="button" class="chart-manage" aria-expanded="false">盘型管理</button></div><section class="chart-options" hidden></section>';
  const strip=host.querySelector('.chart-tab-strip'),manage=host.querySelector('.chart-manage'),panel=host.lastElementChild;
  function activate(id){current=id;onSelect(id);draw();}
  function draw(){
    strip.replaceChildren();
    for(const id of config.order.filter(id=>config.visible.includes(id))){
      const button=document.createElement('button');button.type='button';button.role='tab';
      button.textContent=types.find(t=>t[0]===id)[1];button.setAttribute('aria-selected',String(id===current));button.onclick=()=>activate(id);strip.append(button);
      if(id===current)requestAnimationFrame(()=>{strip.scrollLeft+=button.getBoundingClientRect().left-strip.getBoundingClientRect().left-(strip.clientWidth-button.offsetWidth)/2;});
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
    const reset=document.createElement('button');reset.type='button';reset.textContent='恢复默认';reset.onclick=()=>{config=normalizeNavigation(types,null);save();};panel.append(reset);
  }
  manage.onclick=()=>{panel.hidden=!panel.hidden;manage.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)options();};
  function sync(id){current=id;if(!config.visible.includes(id))activate(config.order.find(i=>config.visible.includes(i)));else draw();}
  sync(current);return sync;
}
