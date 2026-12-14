import {placementText,ascendantText,houseText,markDiagram} from '../vedic/ui/vargaSelection.js';

export function evidenceLinks(host,chartFor,options){
  const panel=document.createElement('section');panel.className='vj-evidence';panel.hidden=true;panel.setAttribute('aria-live','polite');
  const entries=[],diagrams=new Map();
  host.dataset.vjScope=JSON.stringify([options.record||'draft',options.owners,options.bride,options.scene,options.date,host.dataset.topic,chartFor(0,'D1').ayanamsaMode,options.revision]);
  function ref(side,id,v='D1'){return [side,v,id];}
  function text([side,v,id]){
    const c=chartFor(side,v);
    return options.names[side]+' · '+(id==='Lagna'?ascendantText(c):typeof id==='number'?houseText(c,id):placementText(c,id));
  }
  function button(label){const b=document.createElement('button');b.type='button';b.className='vj-action';b.textContent=label;return b;}
  function link(label,refs,rule=''){
    const b=button(label);b.dataset.evidence=String(entries.length);entries.push({b,refs,rule});return b;
  }
  function focus(index,source){
    const entry=entries[index];if(!entry)return;
    for(const {b} of entries)b.classList.toggle('vj-selected',entry.b===b);
    for(const [key,plot] of diagrams){
      const r=entry.refs.find(([side,v])=>key===side+v);
      const p=r&&chartFor(r[0],r[1]).grahas.find(g=>g.name===r[2]);
      markDiagram(plot,p?.bhava??(r?.[2]==='Lagna'?1:typeof r?.[2]==='number'?r[2]:null),p?.name);
    }
    panel.replaceChildren();panel.hidden=false;
    const head=document.createElement('strong');head.textContent=entry.rule||entry.b.textContent;panel.append(head);
    for(const r of entry.refs){
      const l=document.createElement('p');l.textContent=text(r);panel.append(l);
      const related=entries.filter(x=>x!==entry&&x.refs.some(s=>s[0]===r[0]&&s[1]===r[1]&&s[2]===r[2]));
      if(related.length){
        const select=document.createElement('select');select.setAttribute('aria-label','定位涉及该参数的项目');
        select.add(new Option('定位相关项目',''));
        for(const x of related)select.add(new Option(x.rule||x.b.textContent,String(entries.indexOf(x))));
        select.onchange=()=>{if(select.value){const n=Number(select.value);const target=entries[n].b;const d=target.closest('details');if(d)d.open=true;focus(n,target);target.focus();}};panel.append(select);
      }
    }
    const anchor=source?.closest('.pair-scroll,.pair-vargas')||entry.b.closest('.pair-scroll');
    if(anchor)anchor.after(panel);else host.append(panel);
    panel.scrollIntoView({block:'nearest'});
  }
  host.onclick=e=>{const b=e.target.closest('[data-evidence]');if(b&&host.contains(b))focus(Number(b.dataset.evidence),b);};
  function diagram(plot,side,v){
    diagrams.set(side+v,plot);
    const pick=id=>{const n=entries.findIndex(x=>x.refs.length===1&&x.refs[0][0]===side&&x.refs[0][1]===v&&x.refs[0][2]===id);
      if(n>=0)focus(n,plot);};
    return {onSelectGraha:pick,onSelectHouse:pick};
  }
  return {ref,link,diagram};
}
