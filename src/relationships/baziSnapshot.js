import {calculateBaziWithPatterns} from '../bazi/services/analyzeBazi.js';

// Share the existing single-person service. Keep its audit graph and month timelines in the worker.
export function baziSnapshot(input){
  const year=Number(input.date.slice(0,4));
  if(year<1901||year>2100)throw Error('八字关系盘采用个人核心已核验的 1901–2100 年出生范围。');
  const result=calculateBaziWithPatterns({...input,trueSolarTime:false,dayBoundaryRule:'midnight'}),j=result.judgmentAnalysis,p=j.preferences;
  return {pillars:result.calculatedResult,utc:result.normalizedTime.utcInstant,
    month:j.facts.monthBranch,strength:j.strength.level||'待定',favorable:p.favorable,avoid:p.avoid,ready:p.ready,reasons:p.reasons,
    direction:result.luckCycles.direction,startDate:result.luckCycles.startDate,
    cycles:result.luckCycles.cycles.map(({pillar,startYear,endYear})=>({pillar,startYear,endYear}))};
}
