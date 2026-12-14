// Entity keys are local to one rendered result. Only same-layer aspects are undirected.
export const bodyKey=(layer,id)=>'p:'+layer+':'+id;
export const axisKey=(layer,id)=>'a:'+layer+':'+id;
export const houseKey=(layer,id)=>'h:'+layer+':'+id;
export function aspectKey(from,a,to,b,angle){
  let left=bodyKey(from,a),right=bodyKey(to,b);
  if(from===to&&left>right)[left,right]=[right,left];
  return 'e|'+left+'|'+right+'|'+angle;
}
export const keyAttr=key=>'data-wkey="'+key+'"';
export function linkedCell(key,text,description=''){
  return '<button type="button" class="w-link-cell" '+keyAttr(key)+(description?' aria-label="'+description+'"':'')+'>'+text+'</button>';
}
export function crossMatrix(data,outer,inner,outerLabel,innerLabel,names){
  const label=(layer,p)=>layer+' '+names[p.name];
  const headers=data.innerPlanets.map(p=>'<th scope="col">'+label(innerLabel,p)+'</th>').join('');
  const rows=data.matrix.map((row,i)=>{
    const p=data.outerPlanets[i];
    const cells=row.map((hit,j)=>{
      if(!hit)return '<td>—</td>';
      const q=data.innerPlanets[j],value=hit.label+' '+hit.orb.toFixed(2)+'°';
      return '<td>'+linkedCell(aspectKey(outer,p.name,inner,q.name,hit.angle),value,label(outerLabel,p)+' × '+label(innerLabel,q)+' · '+value+' · 容许度 '+hit.limit+'°')+'</td>';
    }).join('');
    return '<tr><th scope="row">'+label(outerLabel,p)+'</th>'+cells+'</tr>';
  }).join('');
  return '<div class="w-grid-scroll" tabindex="0"><table><thead><tr><th>'+outerLabel+' ↓／'+innerLabel+' →</th>'+headers+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}
function openDetail(detail){
  if(detail.open)return;
  detail.dataset.wAutoToggle='';
  detail.addEventListener('toggle',()=>delete detail.dataset.wAutoToggle,{once:true});
  detail.open=true;
}
const binding=Symbol.for('MagicLore.western.linkBinding');
const revision=Symbol.for('MagicLore.western.resultRevision');
const onRoute=Symbol.for('MagicLore.western.routeReset');
// A new draw invalidates the previous result, including its dialog and deferred actions.
export function chartLinks(host,scene,options={}){
  host[binding]?.abort();
  const controller=new AbortController(),signal=controller.signal;
  host[binding]=controller;
  if(!window[onRoute]){
    window[onRoute]=true;
    window.addEventListener('hashchange',()=>{
      for(const result of document.querySelectorAll('[data-w-revision]'))result[binding]?.clear?.();
    });
  }
  controller.clear=clear;
  const pair=host.closest('[data-w-subjects]');
  host.dataset.wScene=JSON.stringify(pair?['pair',pair.dataset.wChart,JSON.parse(pair.dataset.wSubjects),document.body.dataset.pairWesternMode]:['single',scene,document.querySelector('.mc-context select')?.value||'',document.querySelector('#wClassical')?.getAttribute('aria-pressed')==='true'?'classical':'modern']);
  document[revision]=(document[revision]||0)+1;
  host.dataset.wRevision=String(document[revision]);
  const wheel=host.querySelector('svg');
  let extra=null,last=null,anchor=null,marked=[];
  const notice=document.createElement('p');
  notice.className='w-link-status';notice.setAttribute('role','status');notice.hidden=true;
  (wheel?.parentElement===host?wheel:wheel?.parentElement)?.after(notice);
  const current=()=>!signal.aborted&&wheel?.isConnected&&host.contains(wheel);
  function unmark(){
    for(const el of marked){
      el.classList.remove('w-selected');
      if(el.hasAttribute('aria-pressed'))el.setAttribute('aria-pressed','false');
    }
    marked=[];
  }
  function clear(){
    unmark();last=null;notice.hidden=true;if(current())options.select?.(null);
  }
  function find(key){
    const selector='[data-wkey="'+CSS.escape(key)+'"]';
    return [...host.querySelectorAll(selector),...(extra?.isConnected?extra.querySelectorAll(selector):[])];
  }
  function paint(key){
    unmark();
    const keys=key.startsWith('e|')?key.split('|').slice(1,3):[];
    marked=[...find(key),...keys.flatMap(find)];
    if(key.startsWith('h:'))marked.push(...wheel.querySelectorAll('[data-w-house="'+CSS.escape(key)+'"]'));
    if(key.startsWith('p:')){
      const house=marked.find(n=>n.dataset.wHouse)?.dataset.wHouse;
      if(house)marked.push(...find(house));
    }
    for(const el of marked){
      el.classList.add('w-selected');
      if(el.hasAttribute('aria-pressed'))el.setAttribute('aria-pressed','true');
    }
    last=key;
  }
  function pick(el,keyboard){
    if(!current())return;
    const key=el.dataset.wkey,fromWheel=wheel.contains(el),edge=key.startsWith('e|');
    anchor=el;
    const frame=key.startsWith('h:')||key.startsWith('a:');
    let tableMatch=null;
    if(fromWheel||frame){
      if(fromWheel)options.reveal?.(edge?'matrix':'params');
      for(const detail of host.querySelectorAll('details[data-w-panel]')){
        if(detail.dataset.wPanel!==(edge?'matrix':frame?'house':'planet'))continue;
        detail.buildLinks?.();
        tableMatch=detail.querySelector('[data-wkey="'+CSS.escape(key)+'"]');
        if(tableMatch){openDetail(detail);break;}
      }
    }
    paint(key);
    const objects=find(key);
    if(frame&&!tableMatch)tableMatch=objects.find(n=>n.closest('[data-w-frame]'));
    const target=fromWheel?(tableMatch||objects.find(n=>!wheel.contains(n)&&n.getClientRects().length)):objects.find(n=>wheel.contains(n));
    const destination=target||tableMatch||(!fromWheel&&edge?marked.find(n=>wheel.contains(n)):null);
    if(!fromWheel&&destination){
      el.closest('dialog[open]')?.close();
      if(wheel.contains(destination))options.reveal?.('wheel');
    }
    options.select?.(edge?null:objects.find(n=>wheel.contains(n)&&n.hasAttribute('data-planet-name')));
    const info=objects.find(n=>!wheel.contains(n)&&n.hasAttribute('aria-label'))?.getAttribute('aria-label')||el.getAttribute('aria-label')||el.textContent.trim();
    notice.textContent=info+(target?'':fromWheel?' · 此表未列该项':' · 当前盘面未绘制此对象');
    notice.hidden=!notice.textContent;
    const dialog=el.closest('dialog[open]');
    if(dialog){
      let message=extra.querySelector('.w-link-status');
      if(!message){message=notice.cloneNode(false);extra.prepend(message);}
      message.hidden=false;message.textContent=notice.textContent;
    }
    if(destination){
      if(keyboard)destination.focus({preventScroll:true});
      destination.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  }
  function sync(){if(last&&current())paint(last);}
  function bind(root){
    root.addEventListener('toggle',e=>{
      if(e.target.open&&last)queueMicrotask(sync);
    },{capture:true,signal});
    root.addEventListener('click',e=>{
      const el=e.target.hasAttribute('data-w-pick')?e.target.previousElementSibling:e.target.closest('[data-wkey]');
      if(el&&root.contains(el))pick(el,e.detail===0);
    },{signal});
    root.addEventListener('keydown',e=>{
      if(!current())return;
      if(e.key==='Escape'&&last){
        const source=anchor;
        clear();
        if(source?.isConnected){
          const dialog=source.closest('dialog');
          if(dialog&&!dialog.open)dialog.showModal();
          if(wheel.contains(source))options.reveal?.('wheel');
          if(source.closest('.western-data-view'))options.reveal?.('matrix');
          source.focus();
        }
        e.preventDefault();return;
      }
      const el=e.target.closest('[data-wkey]');if(!el)return;
      const td=el.closest('td'),row=td?.parentElement;
      const move={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
      if(move&&row&&el.closest('.w-grid-scroll')){
        e.preventDefault();
        const rows=row.parentElement.rows;
        let i=row.sectionRowIndex+move[0],j=td.cellIndex+move[1];
        while(rows[i]?.cells[j]){
          const next=rows[i].cells[j].querySelector('[data-wkey]');
          if(next){next.focus();break;}
          i+=move[0];j+=move[1];
        }
      }else if((e.key==='Enter'||e.key===' ')&&!el.matches('button')){
        e.preventDefault();el.dispatchEvent(new MouseEvent('click',{bubbles:true}));
      }
    },{signal});
  }
  signal.addEventListener('abort',()=>{unmark();notice.remove();},{once:true});
  bind(host);
  return {clear,sync,attach(target){
    if(extra!==target){target[binding]?.abort();target[binding]=controller;extra=target;bind(target);}
    if(last){
      paint(last);
      const key=last;
      requestAnimationFrame(()=>{
        if(current()&&key===last)find(key).find(n=>target.contains(n))?.scrollIntoView({block:'nearest',inline:'nearest'});
      });
    }
  }};
}
