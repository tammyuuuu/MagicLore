import {periodSelection} from './periodSelection.js';
import {formatInstant,rangeLabel,queryTime} from '../../relationships/periods.js';

const button=(text,key,value)=>{
  const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset[key]=value;return b;
};
function card(container,data,key,value,date,sub){
  const b=button('',key,value);
  b.className='fortune-card '+(key==='year'?'annual-card':'');
  b.innerHTML='<span class="date"></span><b></b><span class="pair"><span><strong></strong><small></small></span><span><strong></strong><small></small></span></span>';
  b.firstElementChild.textContent=date;b.children[1].textContent=sub;
  [...b.querySelectorAll('strong')].forEach((s,i)=>{s.textContent=data.pillar[i];s.nextElementSibling.textContent=i?data.branchTenGod:data.stemTenGod;});
  if(data.minorLuck){
    const minor=document.createElement('span');minor.className='minor';
    minor.textContent='小运 '+data.minorLuck.pillar+' · '+data.minorLuck.stemTenGod+'／'+data.minorLuck.branchTenGod;b.append(minor);
  }
  container.append(b);return b;
}
function mark(grid,attr,value){
  const box=grid.parentElement;
  for(const b of grid.children){
    const on=b.dataset[attr]===String(value);b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));
    if(on){
      const rect=b.getBoundingClientRect(),bounds=box.getBoundingClientRect();
      if(rect.left<bounds.left||rect.right>bounds.right)box.scrollLeft+=rect.left-bounds.left-(box.clientWidth-b.offsetWidth)/2;
    }
  }
}
export function mountPeriods(host,chart,onSelect){
  const model=periodSelection(chart),{cycles}=model,birth=Date.parse(chart.normalizedTime.utcInstant);
  const row=host.querySelector('.luck-row');
  row.classList.add('fortune-grid');
  const scroll=document.createElement('div');scroll.className='fortune-scroll';row.before(scroll);scroll.append(row);
  row.replaceChildren();
  chart.luckCycles.cycles.forEach((c,i)=>card(row,c,'cycle',i,c.startYear,c.ageStart.toFixed(1)+'岁'));
  const controls=document.createElement('section');controls.className='bz-period-controls';
  controls.innerHTML='<output class="bz-period-summary" aria-live="polite"></output><div class="bz-period-actions"></div><details class="luck-timing"><summary>交运时刻与日期查询 · UTC</summary><label>查询日期<input type="date" required></label> <label>时间（UTC）<input type="text" placeholder="时:分:秒.毫秒" maxlength="12" required></label><output aria-live="polite"></output><p>交运、立春换年与交节换月各取其实际时刻。下列区间为 UTC，含起始、不含结束。</p></details>';
  scroll.before(controls);
  const actions=controls.querySelector('.bz-period-actions');
  for(const [id,title] of [['prev','上一步运'],['now','定位当前'],['next','下一步运'],['natal','返回原局']])actions.append(button(title,'action',id));
  const timing=controls.querySelector('details'),summary=controls.firstElementChild;
  controls.before(summary);
  const [date,clock]=timing.querySelectorAll('input'),output=timing.querySelector('output');
  cycles.forEach((c,i)=>{const line=document.createElement('div');line.append(button(c.pillar+'　'+rangeLabel(c),'cycle',i));timing.append(line);});
  const detail=document.createElement('div');detail.id='annualDetail';detail.className='annual-detail';
  detail.innerHTML='<h3>流年</h3><div class="fortune-scroll"><div class="fortune-grid"></div></div><section id="monthPanel"><h3>流月 · 交节</h3><div class="fortune-scroll"><div class="fortune-grid"></div></div></section>';
  scroll.after(detail);
  const [annualGrid,monthGrid]=detail.querySelectorAll('.fortune-grid');
  let state={},yearRows=[],monthRows=[],previousCycle,previousYear,lastMode,lastIssue;
  function paint(next,mode,issue=''){
    if(mode===lastMode&&issue===lastIssue&&next.ms===state.ms&&next.cycle===state.cycle&&next.year===state.year&&next.month===state.month)return;
    state=next;lastMode=mode;lastIssue=issue;
    const {cycle,year,month,ms}=state,index=cycles.indexOf(cycle);
    const message=issue||(cycle?cycle.pillar+'大运':year?((ms??next.month?.start??year.start)<cycles[0].start?'尚未交运':'超出八步大运范围'):'原局');
    summary.textContent=[mode==='查询'&&Number.isFinite(ms)?'查询 '+formatInstant(ms)+' UTC':mode,chart.calculatedResult.day.stem+'日主',message,year&&year.year+' '+year.pillar+'年',month&&month.term+' '+month.pillar+'月'].filter(Boolean).join(' · ');
    if(cycle)summary.title=rangeLabel(cycle)+' UTC';
    else summary.removeAttribute('title');
    output.textContent=mode==='查询'?message+(cycle?' · '+rangeLabel(cycle):'')+(year?' · '+year.year+' 立春年度 '+year.pillar+'流年':'')+(month?' · '+month.term+' '+rangeLabel(month)+' UTC':''):mode==='浏览'?'浏览运期；日期输入保留上次查询值。':'';
    detail.hidden=!year;
    if(cycle!==previousCycle||(!cycle&&year!==previousYear)){
      yearRows=cycle?model.yearChoices(cycle):year?[year]:[];
      annualGrid.replaceChildren();yearRows.forEach(y=>card(annualGrid,y,'year',y.year,y.year+'年',y.nominalAge!=null?y.nominalAge+'岁':y.pillar));
    }
    if(year!==previousYear||cycle!==previousCycle){
      monthRows=year?.months.filter(m=>m.end>birth&&(!cycle||m.start<cycle.end&&cycle.start<m.end))||[];
      monthGrid.replaceChildren();monthRows.forEach(m=>{const b=card(monthGrid,m,'monthPillar',m.pillar,m.term,m.date||formatInstant(m.start).slice(5,10)+' UTC');b.title=rangeLabel(m)+' UTC';});
    }
    previousCycle=cycle;previousYear=year;
    mark(row,'cycle',index);mark(annualGrid,'year',year?.year);mark(monthGrid,'monthPillar',month?.pillar);
    actions.children[0].disabled=index<=0;actions.children[2].disabled=index<0||index===cycles.length-1;
    onSelect(next);
  }
  function lookup(){
    try{paint(model.query(queryTime(date.value,clock.value)),'查询');}
    catch(error){paint({},'查询',error.message);}
  }
  function now(){
    const iso=new Date().toISOString();date.value=iso.slice(0,10);clock.value=iso.slice(11,23);lookup();
  }
  function browse(cycle,year,month){
    const selected=year&&cycle.start<year.end&&year.start<cycle.end?year:model.query(cycle.start).year;
    const available=selected.months.filter(m=>m.start<cycle.end&&cycle.start<m.end);
    paint({cycle,year:selected,month:available.find(m=>m.term===month?.term)||available[0]},'浏览');
  }
  host.onclick=e=>{
    const b=e.target.closest('button');if(!b||!host.contains(b))return;
    if(b.dataset.action==='natal')paint({},'浏览');
    else if(b.dataset.action==='now')now();
    else if(b.dataset.action)browse(cycles[cycles.indexOf(state.cycle)+(b.dataset.action==='prev'?-1:1)],state.year,state.month);
    else if(b.hasAttribute('data-cycle'))browse(cycles[+b.dataset.cycle],state.year,state.month);
    else if(b.hasAttribute('data-year')&&state.cycle)browse(state.cycle,yearRows.find(y=>y.year===+b.dataset.year),state.month);
    else if(b.hasAttribute('data-month-pillar')){
      const month=monthRows.find(m=>m.pillar===b.dataset.monthPillar);
      // An exact query can also be outside the recorded cycles. A different
      // month must resolve its own cycle, and must not inherit the query instant.
      const cycle=state.cycle||model.query(Math.max(month.start,birth)).cycle;
      paint({cycle,year:state.year,month},'浏览');
    }
  };
  date.oninput=clock.oninput=lookup;
  now();
}
