import {calculateVedicTransit,vedicTransitHTML} from '../transitNarrative.js';
import {renderNorthIndianChart} from '../renderers/northIndianChart.js';
import {action,placementText,houseText,grahaLabel,signLabel,markDiagram} from './vargaSelection.js';

export function transitWorkbench(natalInput,target,output,archiveId){
  const {natal,current,transit}=calculateVedicTransit(natalInput,target);
  const box=document.createElement('section'),plot=document.createElement('div'),controls=document.createElement('div'),readout=document.createElement('output');
  box.className='vj-transit';plot.className='chart-paper';
  output.dataset.generation=String(Number(output.dataset.generation||0)+1);
  box.dataset.scope=JSON.stringify(['single','transit',archiveId||document.querySelector('.mc-person-row select')?.value,natal.ayanamsaMode,natal.input.nodeType,+natal.utc,+current.utc,output.dataset.generation]);
  controls.append(action('本命 D1','layer','natal'),action('行运 D1','layer','transit'));
  const params=document.createElement('details');params.innerHTML='<summary>双层行星参数</summary><table><thead><tr><th>星体</th><th>本命位置</th><th>行运位置</th><th>行运落本命宫</th></tr></thead><tbody></tbody></table>';
  const rows=params.querySelector('tbody');
  for(const p of current.grahas){
    const b=natal.grahas.find(x=>x.name===p.name),r=rows.insertRow();r.insertCell().textContent=grahaLabel(p.name);
    for(const [layer,g] of [['natal',b],['transit',p]]){
      const btn=action(signLabel(g.sign)+' '+g.degree+'°'+g.arcminute+'′','planet',g.name);btn.dataset.layer=layer;r.insertCell().append(btn);
    }
    r.insertCell().textContent=transit.grahas.find(x=>x.name===p.name).bhava+'宫';
  }
  const reading=document.createElement('details');reading.innerHTML='<summary>详细解读</summary>';
  reading.ontoggle=()=>{if(reading.open&&reading.children.length===1)reading.insertAdjacentHTML('beforeend',vedicTransitHTML(natalInput,target,{natal,current,transit}));};
  let layer;
  function draw(next){
    if(layer===next)return;layer=next;readout.textContent='';box.dataset.layer=next;
    for(const b of controls.children)b.setAttribute('aria-pressed',String(b.dataset.value===next));
    for(const b of rows.querySelectorAll('.vj-selected'))b.classList.remove('vj-selected');
    renderNorthIndianChart(plot,next==='natal'?natal:current,{onSelectHouse:h=>pick(h),onSelectGraha:n=>pick(null,n)});
  }
  function pick(h,name){
    const c=layer==='natal'?natal:current;
    const p=c.grahas.find(g=>g.name===name);
    readout.textContent=(layer==='natal'?'本命 · ':'行运时刻 · ')+(p?placementText(c,name,layer):houseText(c,h));
    if(p&&layer==='transit')readout.textContent+=' · 落本命第'+transit.grahas.find(g=>g.name===name).bhava+'宫';
    markDiagram(plot,p?.bhava??h,name);
    for(const b of rows.querySelectorAll('button'))b.classList.toggle('vj-selected',b.dataset.layer===layer&&b.dataset.value===name);
    if(p)params.open=true;
  }
  box.onclick=e=>{const b=e.target.closest('.vj-action');if(!b)return;if(b.dataset.kind==='layer')draw(b.dataset.value);else{draw(b.dataset.layer);pick(null,b.dataset.value);}};
  box.append(controls,plot,readout,params,reading);output.replaceChildren(box);draw('transit');
}
