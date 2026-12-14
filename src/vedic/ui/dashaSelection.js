import {action,grahaLabel} from './vargaSelection.js';

export function periodAt(chart,ms){
  if(!Number.isFinite(ms)||ms<+chart.utc)return -1;
  return chart.dasha.timeline.findIndex(p=>+p.start<=ms&&ms<+p.end);
}
export const modelMinute=ms=>new Date(ms).toISOString().slice(0,16).replace('T',' ');
export function periodControls(host,chart,locate){
  const periods=chart.dasha.timeline;
  const box=document.createElement('div');box.className='vj-period';
  box.innerHTML='<output aria-live="polite"></output><label>查询 UTC <input type="datetime-local" step="60"></label>';
  const label=box.querySelector('output'),input=box.querySelector('input');
  const back=action('上一运','prev',''),next=action('下一运','next',''),lord=action('定位 D1 运主','lord','');
  box.append(back,action('此刻','now',''),next,lord,action('起运月宿','origin',''));
  host.prepend(box);
  let index=-1,prevIndex=-1,nextIndex=-1;
  function select(i,browse=false){
    index=i;box.dataset.selectedPeriod=String(i);box.dataset.query=browse?'':input.value;const p=periods[i],current=periods[periodAt(chart,Date.now())];
    label.textContent='当前 '+(current?grahaLabel(current.lord)+'大运':'在出生后年表之外')+' · '+(browse?'浏览':'查询')+' '+(p?grahaLabel(p.lord)+' · 约 '+modelMinute(Math.max(+chart.utc,+p.start))+' 至 '+modelMinute(p.end)+' UTC'+(i===0?' · 出生时余额约 '+chart.dasha.remainingYears.toFixed(2)+' 年':''):'在出生后年表之外');
    const sample=Date.parse(input.value+'Z');
    prevIndex=p?i-1:sample>=+periods.at(-1).end?periods.length-1:-1;
    nextIndex=p?i+1:sample<+chart.utc?0:-1;
    back.disabled=!periods[prevIndex];next.disabled=!periods[nextIndex];lord.disabled=!p;
    for(const row of host.querySelectorAll('details[data-period]')){row.open=+row.dataset.period===i;row.classList.toggle('vj-selected',row.open);}
  }
  function now(){const t=Date.now();input.value=modelMinute(t).replace(' ','T');select(periodAt(chart,t));}
  input.oninput=()=>select(periodAt(chart,Date.parse(input.value+'Z')));
  host.onclick=e=>{
    const b=e.target.closest('button[data-kind]'),summary=e.target.closest('details[data-period]>summary');
    if(summary){e.preventDefault();select(+summary.parentElement.dataset.period,true);return;}
    if(!b)return;
    if(b.dataset.kind==='now')now();
    if(b.dataset.kind==='prev')select(prevIndex,true);
    if(b.dataset.kind==='next')select(nextIndex,true);
    if(b.dataset.kind==='origin')locate('Moon');
    if(b.dataset.kind==='lord'&&periods[index])locate(periods[index].lord);
  };
  now();
  return name=>{const i=periods.findIndex(p=>p.lord===name);if(i>=0)select(i,true);};
}
