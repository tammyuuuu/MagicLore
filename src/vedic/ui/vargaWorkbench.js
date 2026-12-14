import {placement,placementText,ascendantText,houseText,action,grahaLabel,signLabel,markDiagram} from './vargaSelection.js';
import {RASHI_RULERS} from '../metadata/rulers.js';

export function attachWorkbench({wheel,table,planetPanel,setData,facts},api){
  const detail=document.createElement('div');detail.className='vj-facts';detail.setAttribute('aria-live','polite');planetPanel.prepend(detail);
  let natal,chart,intent=null,owner,revision=0;
  function show(kind,value,scroll=false){
    const g=kind==='planet'?placement(chart,value):null;
    const h=g?.house??(kind==='asc'?1:Number(value)),house=chart.houses.find(item=>item.house===h);
    if(!house||kind==='planet'&&!g)return;
    intent=g?.name||null;
    markDiagram(wheel,h,intent);
    for(const r of table.rows)r.classList.toggle('vj-selected',g?r.dataset.name===intent:Number(r.dataset.house)===h);
    detail.replaceChildren();
    const out=document.createElement('p');out.textContent=g?placementText(chart,value):kind==='asc'?ascendantText(chart):houseText(chart,h);detail.append(out);
    detail.append(action('第'+h+'宫','house',h),action('宫主 '+grahaLabel(RASHI_RULERS[house.sign]),'planet',RASHI_RULERS[house.sign]));
    if(!g){for(const p of chart.grahas.filter(p=>p.bhava===h))detail.append(action(grahaLabel(p.name),'planet',p.name));}
    if(g){
      detail.append(action('D1 月宿与足','origin',g.name));
      detail.append(action('查看该星大运','period',g.name));
    }
    if(chart===natal&&document.querySelector('[data-theme-house="'+h+'"]'))detail.append(action('对应主题解读','reading',h));
    if(scroll){setData('planets');(table.querySelector('tr.vj-selected')||detail).scrollIntoView({block:'nearest',inline:'nearest'});}
  }
  function link(e){
    const b=e.target.closest('button[data-kind]');if(!b)return;
    const {kind,value}=b.dataset;
    if(kind==='origin'){
      api.change('D1');setData('planets');show('planet',value);
      facts.open=true;const card=facts.querySelector('[data-graha-card="'+value+'"]');
      card?.focus({preventScroll:true});card?.scrollIntoView({block:'nearest'});return;
    }
    if(kind==='period'){setData('dasha');api.period(value);return;}
    if(kind==='reading'){setData('reading');api.read(Number(value));return;}
    show(kind,value);
    wheel.querySelector(kind==='asc'?'[data-house="1"]':kind==='house'?'[data-house="'+value+'"]':'[data-graha="'+value+'"]')?.scrollIntoView({block:'nearest'});
  }
  detail.onclick=link;table.onclick=link;
  function update(base,current){
    const person=document.querySelector('.mc-person-row select')?.value||'';
    if(chart===current&&natal===base&&person===owner)return;
    if(natal!==base||person!==owner)intent=null;
    natal=base;chart=current;owner=person;
    detail.dataset.scope=JSON.stringify(['single',person,chart.varga||'D1','natal',chart.ayanamsaMode,+chart.utc,++revision]);
    table.replaceChildren();detail.replaceChildren();
    function row(name,house,sign,motion){
      const r=table.insertRow();r.dataset.name=name;r.dataset.house=house;
      const lord=RASHI_RULERS[sign];
      r.insertCell().append(action(name==='Lagna'?'上升 As':grahaLabel(name),name==='Lagna'?'asc':'planet',name==='Lagna'?1:name));
      r.insertCell().textContent=signLabel(sign);r.insertCell().append(action(house+'宫','house',house));
      r.insertCell().append(action(grahaLabel(lord),'planet',lord));r.insertCell().textContent=motion;
    }
    row('Lagna',1,chart.lagna.sign,'—');
    for(const p of chart.grahas)row(p.name,p.bhava,p.sign,chart===base?(p.retrograde?'逆行':'顺行'):'—');
    if(intent)show('planet',intent);
  }
  return {show,update,clear(){intent=null;detail.replaceChildren();markDiagram(wheel,null,null);for(const r of table.rows)r.classList.remove('vj-selected');}};
}
