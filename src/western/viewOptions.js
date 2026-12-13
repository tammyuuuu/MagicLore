import {mountDisplay,aspectControls} from './wheelSettings.js';
import {planetAspects} from './calculateWesternChart.js';

const key='magiclore_aspects_v1_';
export function chartOptions(id,source){
  let values;
  try{values=JSON.parse(localStorage.getItem(key+id));}catch{}
  const input={...source.input,aspectOrbs:values?.aspectOrbs??source.input.aspectOrbs,disabledAspects:values?.disabledAspects??source.input.disabledAspects};
  return {...source,input,aspects:planetAspects(source.planets,input)};
}

export function settingsPanel(host,id,chart,refresh,points){
  const panel=document.createElement('details'),heading=document.createElement('summary');
  panel.className='wheel-settings';heading.textContent='盘面与相位设置';panel.append(heading);host.append(panel);
  const rerender=()=>{
    const open=Array.from(host.querySelectorAll('details'),d=>d.open);
    const y=panel.getBoundingClientRect().top;
    refresh();
    const details=[...host.querySelectorAll('details')];
    details.forEach((d,i)=>{d.open=!!open[i];});
    const next=host.querySelector('.wheel-settings');
    if(next)requestAnimationFrame(()=>{if(next.isConnected)window.scrollBy(0,next.getBoundingClientRect().top-y);});
  };
  mountDisplay(panel,rerender,{points,motion:chart.planets.some(p=>p.retrograde!=null),classical:chart.input.astrologyMode==='classical'||document.body.dataset.pairWesternMode==='classical',noHouses:chart.noHouses});
  const settings={aspectOrbs:chart.input.aspectOrbs,disabledAspects:chart.input.disabledAspects};
  aspectControls(panel,settings,()=>{localStorage.setItem(key+id,JSON.stringify(settings));rerender();});
  return panel;
}
