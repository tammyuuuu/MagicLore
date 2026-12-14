import {chartDataHTML} from './chartViews.js';

// Reuse the rendered chart objects. Build each table only when requested.
export function relationshipTables(host,onTables,groups,settings,redraw,links){
  if(!onTables)return;
  onTables({
    matrix(target){
      for(const source of host.querySelectorAll('[data-pair-matrix]')){
        const section=document.createElement('section'),heading=document.createElement('h3');
        heading.textContent=source.querySelector('summary').textContent;
        const table=source.buildTable();
        section.append(heading);
        if(typeof table==='string')section.insertAdjacentHTML('beforeend',table);
        else section.append(table);
        target.append(section);
      }
      links()?.attach(target);
    },
    classical(target){
      for(const {label,layer,chart,geometric=false,notice} of groups()){
        const section=document.createElement('section'),heading=document.createElement('h3');
        heading.textContent=label;
        section.append(heading);
        if(notice){
          const message=document.createElement('p');message.textContent=notice;section.append(message);
        }else section.insertAdjacentHTML('beforeend',chartDataHTML({...chart,input:{...chart.input,astrologyMode:'classical'}},{geometric,layer}));
        target.append(section);
      }
      links()?.attach(target);
    },
    settings,redraw
  });
}
