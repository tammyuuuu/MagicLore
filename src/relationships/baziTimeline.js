import {activeCycle,formatInstant,rangeLabel} from './periods.js';

export function timeline(host,pair,spans,ms,annual,options){
  const first=Math.min(...pair.map(p=>p.cycles[0].start)),last=Math.max(...pair.map(p=>p.cycles.at(-1).end));
  const box=document.createElement('section');box.className='bz-pair-time';
  box.dataset.subjects=JSON.stringify(options.owners);box.dataset.relation=options.record||'draft';
  const instant=document.createElement('p');instant.textContent='定位时刻 · '+formatInstant(ms)+' UTC';box.append(instant);
  box.dataset.query=String(ms);box.dataset.revision=String(options.revision);
  const scroll=document.createElement('div'),canvas=document.createElement('div');
  scroll.className='bz-time-scroll';canvas.className='bz-time-canvas';
  canvas.style.minWidth=Math.ceil((last-first)/31557600000*9)+'px';
  const current=activeCycle(spans,ms);
  function jump(start,label){
    const b=document.createElement('button');b.type='button';b.dataset.instant=String(start);b.textContent=label;return b;
  }
  function lane(label,segments,side){
    const row=document.createElement('div');row.className='bz-time-row';
    const name=document.createElement('strong');name.textContent=label;row.append(name);
    const track=document.createElement('div');track.className='bz-time-track';row.append(track);
    for(const x of segments){
      const title=side==null?x.a+'／'+x.b:x.pillar;
      const b=jump(x.start,title);
      if(side!=null){const year=document.createElement('small');year.textContent=new Date(x.start).getUTCFullYear();b.append(year);}
      b.setAttribute('aria-label',label+' '+title+' '+rangeLabel(x)+' UTC');
      b.title=b.getAttribute('aria-label');b.dataset.owner=side==null?'both':options.owners[side];
      b.setAttribute('aria-pressed',String(x.start<=ms&&ms<x.end));
      b.style.left=(100*(x.start-first)/(last-first))+'%';
      b.style.width=(100*(x.end-x.start)/(last-first))+'%';track.append(b);
    }
    canvas.append(row);
  }
  lane('A',pair[0].cycles,0);lane('B',pair[1].cycles,1);lane('交集',spans,null);
  scroll.append(canvas);box.append(scroll);
  const controls=document.createElement('div');controls.className='bz-timeline-query';
  if(spans.length){
    const label=document.createElement('label'),select=document.createElement('select');
    label.textContent='定位重叠区间 ';select.add(new Option('选择区间',''));
    for(const x of spans)select.add(new Option(x.a+'／'+x.b+' · '+rangeLabel(x)+' UTC',String(x.start)));
    select.value=current?String(current.start):'';
    select.onchange=()=>{if(select.value)options.locate(+select.value);};
    label.append(select);controls.append(label);
  }
  if(current&&Number.isFinite(annual.start)&&Number.isFinite(annual.end)){
    const segment={start:Math.max(current.start,annual.start),end:Math.min(current.end,annual.end)};
    const text=document.createElement('p');text.textContent=annual.pillar+'流年与所选交集 · '+rangeLabel(segment)+' UTC';controls.append(text);
    if(segment.start>current.start)controls.append(jump(segment.start-1,'上一流年末'));
    if(segment.end<current.end)controls.append(jump(segment.end,'下一流年始'));
  }
  const status=document.createElement('output');controls.append(status);
  box.append(controls);host.append(box);
  box.onclick=e=>{
    const b=e.target.closest('button[data-instant]');if(!b||!box.contains(b))return;
    const t=+b.dataset.instant;
    if(pair.some(p=>Date.parse(p.utc)>t)){status.textContent=b.title+' · 起点早于另一方出生。';return;}
    options.locate(t);
  };
  const active=canvas.querySelector('[aria-pressed="true"]');
  if(active)scroll.scrollLeft=Math.max(0,active.offsetLeft-scroll.clientWidth/2);
}
