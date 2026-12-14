import {offsetSeconds, resolveWallTime} from '../../profile-time.js';

const DAY = 86400000;
const units = {minute:'分钟',hour:'小时',day:'日',week:'周',month:'月',year:'年'};
export function timeUnits(kind) {
  if (kind === 'solar') return ['year'];
  if (kind === 'lunar') return ['day','week'];
  if (['firdaria','profection'].includes(kind)) return ['day','year'];
  if (['secondary','tertiary','solarArc'].includes(kind)) return ['day','week','month','year'];
  if (['sky','transit'].includes(kind)) return Object.keys(units);
  return [];
}
export function wallFields(date,zone) {
  if (/^[+-]/.test(zone)) {
    const iso = new Date(+date + offsetSeconds(zone)*1000).toISOString();
    return {date:iso.slice(0,10),time:iso.slice(11,19)};
  }
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
  return {date:[parts.year,parts.month,parts.day].join('-'),time:[parts.hour,parts.minute,parts.second].join(':')};
}
function checked(date) {
  if (!(date.getUTCFullYear() >= 1800 && date.getUTCFullYear() <= 2100)) throw Error('目标时刻超出 1800–2100 年 UTC 范围。');
  return date;
}
export function resolveTarget(fields) {
  const zone=fields.zone.trim();
  if (!zone) throw Error('请填写地区时区或 UTC 偏移。');
  const policy=/^[+-]/.test(zone)?{fixedOffset:zone}:{iana:zone,offsetChoice:fields.fold||null};
  const result=resolveWallTime(fields.date,fields.time,policy);
  if (!result.utc) throw Error(result.status==='ambiguous'?'当地时间重复，请选择或填写偏移 '+result.candidates.map(c=>c.offset).join(' 或 '):result.status==='gap'?'当地时间处于夏令时跳过区间，请重新选择。':'目标日期、时间或时区偏移无效。');
  return checked(new Date(result.utc));
}
export function fromInstant(instant,zone) {
  const fields=wallFields(checked(instant),zone);
  const candidates=/^[+-]/.test(zone)?[]:resolveWallTime(fields.date,fields.time,{iana:zone}).candidates;
  const matching=candidates.length>1 && candidates.find(c=>Math.abs(Date.parse(c.utc)-instant)<1000);
  return {...fields,fold:matching?.offset||''};
}
export function stepTarget(fields,unit,delta,anchor) {
  const instant=resolveTarget(fields);
  if (unit==='minute'||unit==='hour') return fromInstant(new Date(+instant+delta*(unit==='minute'?60000:3600000)),fields.zone);
  const wall=new Date(fields.date+'T00:00:00Z');
  if (unit==='day'||unit==='week') wall.setUTCDate(wall.getUTCDate()+delta*(unit==='day'?1:7));
  else {
    const day=anchor||wall.getUTCDate();
    wall.setUTCDate(1);
    wall.setUTCMonth(wall.getUTCMonth()+delta*(unit==='year'?12:1)+1,0);
    wall.setUTCDate(Math.min(day,wall.getUTCDate()));
  }
  return {date:wall.toISOString().slice(0,10),time:fields.time,fold:''};
}
export function advancedFields(form,nodes) {
  const details=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent='时区与参数';details.className='time-advanced';
  form.append(details);details.append(summary,...nodes.filter(Boolean));
  form.addEventListener('invalid',e=>{if(details.contains(e.target))details.open=true;},true);
  return details;
}
export function mountTimeControls(form,{kind,read,write,commit,dirty,error,lunarRoot,context=()=>location.hash}) {
  const options=timeUnits(kind);
  if (!options.length) return;
  const bar=document.createElement('div'),select=document.createElement('select');
  bar.className='western-time-controls';select.setAttribute('aria-label','时间步长');
  for(const unit of options)select.add(new Option(units[unit],unit));
  select.value=options.includes('day')?'day':options[0];
  let anchor=null,timer,hold,repeat,suppress=false;
  function stop(){clearTimeout(hold);clearInterval(repeat);}
  function reset(){clearTimeout(timer);stop();anchor=null;}
  form.addEventListener('input',reset);
  form.addEventListener('submit',()=>clearTimeout(timer),true);
  select.oninput=e=>e.stopPropagation();
  select.onchange=e=>{e.stopPropagation();anchor=null;};
  function act(direction,mode){
    const scene=context(),fields=read();
    try{
      let next;
      if(kind==='solar'){
        const year=mode==='now'?Number(wallFields(new Date(),fields.birthZone||fields.zone).date.slice(0,4)):Number(fields.year)+direction;
        if(year<1800||year>2100)throw Error('周年超出 1800–2100 年。');
        next={year};
      }else if(mode==='now')next=fromInstant(new Date(),fields.zone);
      else if(mode==='return'){
        const root=lunarRoot();
        if(!root)throw Error('请先计算当前月返。');
        // The first crossing after this start is the adjacent lunar return.
        next=fromInstant(new Date(direction>0?Date.parse(root)+60000:Math.max(Date.UTC(1800,0,1),Date.parse(root)-30*DAY)),fields.zone);
        next.previousLimit=direction<0?Date.parse(root):null;
      }else{
        anchor??=Number(fields.date.slice(-2));
        next=stepTarget(fields,select.value,direction,anchor);
      }
      if(mode!=='step')anchor=null;
      write(next);dirty(next);
      // Each host validates the new wall time and exposes its own fold selector.
      clearTimeout(timer);
      const run=()=>{if(form.isConnected && context()===scene && !form.closest('[hidden]') && form.reportValidity())commit();};
      if(mode==='return')run();else timer=setTimeout(run,140);
    }catch(e){clearTimeout(timer);stop();suppress=false;error(e.message);}
  }
  function button(label,direction,mode){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.onclick=()=>{if(!suppress)act(direction,mode);suppress=false;};
    if(mode==='step'){
      b.onpointerdown=e=>{
        if(e.button!==0)return;
        stop();suppress=false;b.setPointerCapture(e.pointerId);
        const origin=context();
        const active=()=>b.isConnected && !document.hidden && context()===origin && !form.closest('[hidden]');
        function tick(){
          if(!active()){stop();return;}
          act(direction,mode);
        }
        hold=setTimeout(()=>{
          if(!active())return;
          suppress=true;repeat=setInterval(tick,160);tick();
        },450);
      };
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=stop;
    }
    bar.append(b);
  }
  button('上一步',-1,'step');bar.append(select);button('下一步',1,'step');
  button(kind==='solar'?'当前周年':['firdaria','profection'].includes(kind)?'当前周期':'此刻',0,'now');
  if(kind==='lunar'){button('上次月返',-1,'return');button('下次月返',1,'return');}
  form.append(bar);
  return reset;
}
