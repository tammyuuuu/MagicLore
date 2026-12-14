import {cycleStart} from '../rules/periodScoring.js';
import {lichunForYear} from '../core/solarTerms.js';
import {SEXAGENARY_CYCLE} from '../data/sexagenary.js';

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
