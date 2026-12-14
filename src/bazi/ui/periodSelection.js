import {timedCycles} from './luckTiming.js';
import {lichunForYear,termsForYear} from '../core/solarTerms.js';
import {getYearPillar,getMonthPillar} from '../rules/pillars.js';
import {getTenGod} from '../rules/tenGods.js';
import {getHiddenStems} from '../data/hiddenStems.js';
import {activeCycle} from '../../relationships/periods.js';

export function periodSelection(result){
  const cycles=timedCycles(result.luckCycles);
  const known=new Map(result.luckCycles.cycles.flatMap(c=>c.years.map(y=>[y.year,y])));
  const years=new Map(),cuts=new Map();
  const birth=Date.parse(result.normalizedTime.utcInstant),day=result.calculatedResult.day.stem;
  function spring(y){
    if(!cuts.has(y))cuts.set(y,known.has(y)?Date.parse(known.get(y).months[0].instant):+lichunForYear(y).instant);
    return cuts.get(y);
  }
  function yearAt(ms){
    const y=new Date(ms).getUTCFullYear();
    return y-Number(ms<spring(y));
  }
  const detail=p=>({pillar:p.name,stemTenGod:getTenGod(day,p.stem),branchTenGod:getTenGod(day,getHiddenStems(p.branch).main)});
  function annual(year){
    if(years.has(year))return years.get(year);
    const start=spring(year),end=spring(year+1);
    let data=known.get(year);
    if(!data){
      // Partial first/last years and dates outside the eight cycles have no browse card.
      const yp=getYearPillar(new Date(start));
      const terms=[...termsForYear(year),...termsForYear(year+1)].filter(t=>+t.instant>=start&&+t.instant<end);
      data={year,annual:detail(yp),months:terms.map(t=>({...detail(getMonthPillar(t.instant,yp)),term:t.name,instant:t.instant.toISOString()}))};
    }
    const months=data.months.map((m,i)=>({...m,start:Date.parse(m.instant),end:i+1<data.months.length?Date.parse(data.months[i+1].instant):end}));
    const entry={...data.annual,year,start,end,months,minorLuck:data.minorLuck,nominalAge:data.nominalAge};
    if(years.size>=24)years.delete(years.keys().next().value);
    years.set(year,entry);return entry;
  }
  function query(ms){
    if(!Number.isFinite(ms)||ms<birth)throw Error('早于出生时刻或查询时间无效。');
    const y=new Date(ms).getUTCFullYear();
    if(y<1800||y>2200)throw Error('查询年份超出范围。');
    const year=annual(yearAt(ms));
    return {ms,cycle:activeCycle(cycles,ms),year,month:activeCycle(year.months,ms)};
  }
  function yearChoices(cycle){
    const first=yearAt(cycle.start),last=yearAt(cycle.end-1);
    return Array.from({length:last-first+1},(_,i)=>annual(first+i));
  }
  return {cycles,query,yearChoices};
}
