import {cycleStart} from '../rules/periodScoring.js';
import {lichunForYear} from '../core/solarTerms.js';
import {SEXAGENARY_CYCLE} from '../data/sexagenary.js';
import {activeCycle,formatInstant,queryTime,rangeLabel} from '../../relationships/periods.js';

export function timedCycles(luck){
  return luck.cycles.map(({pillar,startYear,endYear},i)=>({
    pillar,startYear,endYear,
    start:cycleStart(luck.startDate,i).getTime(),
    end:cycleStart(luck.startDate,i+1).getTime()
  }));
}
export function spring(year){
  if(!Number.isInteger(year)||year<1800||year>2200)throw Error('查询年份超出范围。');
  return +lichunForYear(year).instant;
}
export function annualAt(ms,cut=spring(new Date(ms).getUTCFullYear())){
  const year=new Date(ms).getUTCFullYear()-Number(ms<cut);
  return {year,pillar:SEXAGENARY_CYCLE[(year-4)%60].name};
}

export function mountTiming(host,chart){
  const cycles=timedCycles(chart.luckCycles),birth=Date.parse(chart.normalizedTime.utcInstant);
  const info=document.createElement('details');
  info.className='luck-timing';
  info.innerHTML='<summary>交运时刻与日期查询 · UTC</summary><label>查询日期<input type="date" required></label> <label>时间（UTC）<input type="text" placeholder="时:分:秒.毫秒" maxlength="12" required></label><output aria-live="polite"></output>';
  const [date,clock]=info.querySelectorAll('input'),result=info.querySelector('output');
  const nowMs=Date.now(),now=new Date(nowMs).toISOString();
  date.value=now.slice(0,10);clock.value=now.slice(11,19);
  function update(){
    try{
      const ms=queryTime(date.value,clock.value);
      if(ms<birth){result.textContent='早于出生时刻。';return;}
      const cycle=activeCycle(cycles,ms),annual=annualAt(ms);
      result.textContent=(cycle?cycle.pillar+'大运 · '+rangeLabel(cycle):ms<cycles[0].start?'尚未交运':'超出八步大运范围')+' · '+annual.year+' 立春年度 '+annual.pillar+'流年';
    }catch(error){result.textContent=error.message;}
  }
  info.oninput=update;
  info.ontoggle=()=>{if(info.open)update();};
  const note=document.createElement('p');
  note.textContent='首次交运 '+formatInstant(cycles[0].start)+' UTC。按当前排盘设置推算，含起始、不含结束。流年另按立春切换。下方年卡供逐年浏览。';
  info.append(note);
  for(const cycle of cycles){
    const row=document.createElement('div');
    row.textContent=cycle.pillar+'　'+rangeLabel(cycle);
    info.append(row);
  }
  host.querySelector('.luck-row').before(info);
  host.currentLuck={index:cycles.indexOf(activeCycle(cycles,nowMs)),year:annualAt(nowMs).year};
}
