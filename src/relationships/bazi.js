import {getTenGod} from '../bazi/rules/tenGods.js';
import {STEM_BY_NAME,BRANCH_BY_NAME,ELEMENTS} from '../bazi/data/fundamentals.js';
import {SEXAGENARY_CYCLE} from '../bazi/data/sexagenary.js';
import {BRANCH_CLASH,BRANCH_JOIN,STEM_JOIN,HARM,BREAK,TRIPLES,paired} from '../bazi/rules/interactions.js';
import {generates,controls} from '../bazi/rules/judgmentFacts.js';
import {info,convention,section,table,cached} from './presentation.js';

const keys=['year','month','day','hour'],labels=['年柱','月柱','日柱','时柱'];
let worker,sequence=0;
const pending=new Map();
function getSnapshot(input){
  if(location.protocol==='file:')return globalThis.MagicLoreBaziSnapshot(input);
  if(!worker){
    worker=new Worker('pair-bazi-worker.js');
    worker.onmessage=({data})=>{const item=pending.get(data.id);if(!item)return;pending.delete(data.id);if(data.error)item.reject(Error(data.error));else item.resolve(data.chart);};
    worker.onerror=()=>{for(const p of pending.values())p.reject(Error('八字计算资源未能加载，请重试。'));pending.clear();worker.terminate();worker=null;};
  }
  return new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});worker.postMessage({id,input});});
}
export const snapshot=cached(getSnapshot);
export function branchLinks(a,b){
  const hits=[];
  for(const [list,label] of [[BRANCH_JOIN,'六合'],[BRANCH_CLASH,'冲'],[HARM,'害'],[BREAK,'破'],[['子卯'],'刑'],[['寅巳','巳申','寅申','丑未','未戌','丑戌'],'三刑之一对']])if(paired(list,a,b))hits.push(label);
  if(a===b&&'辰午酉亥'.includes(a))hits.push('自刑字同现');
  return hits;
}
export function stemLinks(a,b){
  const x=STEM_BY_NAME[a].element,y=STEM_BY_NAME[b].element,links=[];
  if(paired(STEM_JOIN,a,b))links.push('天干五合');
  if(x===y)links.push('同五行');
  for(const [first,second] of [[a,b],[b,a]]){
    const left=STEM_BY_NAME[first].element,right=STEM_BY_NAME[second].element;
    if(generates(left,right))links.push(first+'生'+second);
    if(controls(left,right))links.push(first+'克'+second);
  }
  return links;
}
export function crossSets(a,b){
  const nodes=[a,b].flatMap((c,side)=>keys.map((k,i)=>({side,branch:c.pillars[k].branch,label:(side?'B ':'A ')+labels[i]+c.pillars[k].branch})));
  const matches=[];
  for(const [chars,,kind] of [...TRIPLES,['寅巳申',null,'三刑'],['丑未戌',null,'三刑']]){
    const [x,y,z]=[...chars].map(char=>nodes.filter(n=>n.branch===char));
    for(const first of x)for(const second of y)for(const third of z){
      if(first.side!==second.side||first.side!==third.side)matches.push([kind,chars,[first,second,third].map(n=>n.label).join('、')]);
    }
  }
  return matches;
}
const list=items=>items.join('、')||'—';
const cycleAt=(person,year)=>person.cycles.find(c=>c.startYear<=year&&year<=c.endYear);
const elementOf=p=>[STEM_BY_NAME[p.stem].element,BRANCH_BY_NAME[p.branch].element];
const godNotes={比肩:'同类分工',劫财:'资源分配',食神:'表达与照应',伤官:'表达与反馈',正财:'日常资源',偏财:'灵活调度',正官:'约定与责任',七杀:'压力与边界',正印:'支持与学习',偏印:'思路与支持'};
export function render(host,topic,[a,b],options){
  const pair=[a,b],names=options.names;
  convention(host,'子平四柱 · 立春换年、节令定月、出生地民用时间、零点换日。');
  if(topic==='pillars'){
    for(const [i,c] of pair.entries())section(host,names[i],['四柱',...labels],[['天干',...keys.map(k=>c.pillars[k].stem)],['地支',...keys.map(k=>c.pillars[k].branch)],['十神',...keys.map(k=>c.pillars[k].tenGod)],['藏干',...keys.map(k=>list(c.pillars[k].hiddenStems.map(h=>h.stem)))],['纳音',...keys.map(k=>c.pillars[k].nayin)]]);
    const x=a.pillars.day,y=b.pillars.day;info(host,'双方日主 '+x.stem+'、'+y.stem+'，天干对应'+list(stemLinks(x.stem,y.stem))+'。');
    const prompts={朋友:'可对照日常往来中双方习惯怎样表达支持。',家人:'可对照家庭照应中双方如何分担责任。',同事:'可对照工作分工中双方如何表达反馈。',合作伙伴:'可对照合作中怎样约定投入、资源与边界。',婚恋:'可结合相处中的表达方式，另在夫妻宫项目查日支。'};
    if(prompts[options.scene])info(host,'A 日主看 B 日干为'+getTenGod(x.stem,y.stem)+'，反向为'+getTenGod(y.stem,x.stem)+'。'+prompts[options.scene]);
  }else if(topic==='branches'){
    const rows=[];
    for(const [i,k] of keys.entries())for(const [j,l] of keys.entries()){
      const x=a.pillars[k],y=b.pillars[l];rows.push(['A '+labels[i]+' '+x.name,'B '+labels[j]+' '+y.name,list(stemLinks(x.stem,y.stem)),list(branchLinks(x.branch,y.branch))]);
    }
    convention(host,'按柱逐对列出同现规则。六合、五合只表示对应字出现；合化须在各自原局另审。');
    host.append(table(['A 柱','B 柱','天干','地支'],rows));
    const sets=crossSets(a,b);if(sets.length)section(host,'跨盘三支齐见',['规则','三支','实际柱位'],sets);
  }else if(topic==='gods'){
    for(const [i,c] of pair.entries()){
      const day=c.pillars.day.stem,other=pair[1-i];
      section(host,names[i]+' 日主 '+day+' 看 '+names[1-i],['对方柱','透干十神','藏干十神','观察主题'],keys.map((k,j)=>{
        const p=other.pillars[k],god=getTenGod(day,p.stem);
        return [labels[j]+' '+p.name,p.stem+' '+god,list(p.hiddenStems.map(h=>h.stem+' '+getTenGod(day,h.stem))),godNotes[god]];
      }));
    }
  }else if(topic==='elements'){
    for(const [i,c] of pair.entries()){
      const other=pair[1-i],own=keys.flatMap(k=>elementOf(c.pillars[k]));
      section(host,names[i]+' · 月令 '+c.month+' · 日主 '+c.pillars.day.stem+' '+c.strength,['五行','本盘明字数','本盘喜忌','对方对应柱'],ELEMENTS.map(e=>[e,own.filter(v=>v===e).length,c.ready?(c.favorable.includes(e)?'喜':c.avoid.includes(e)?'忌':'未定喜忌'):'待定',list(keys.flatMap((k,j)=>elementOf(other.pillars[k]).includes(e)?[labels[j]+other.pillars[k].name]:[]))]));
      if(!c.ready)info(host,names[i]+' 的喜忌暂缓判定。'+list(c.reasons));
    }
    convention(host,'明字数统计四干和四支本五行。旺衰及喜忌取各自原局的月令、根气与格局；对方出现相同五行只作为对照。');
  }else if(topic==='spouse'){
    info(host,'日支夫妻宫为 '+a.pillars.day.branch+' 与 '+b.pillars.day.branch+'。两支互动为 '+list(branchLinks(a.pillars.day.branch,b.pillars.day.branch))+'。');
    if(options.bride===null){info(host,'选择传统婚配角色后显示双方夫妻星。');return;}
    for(const [i,c] of pair.entries()){
      const gods=i===options.bride?['正官','七杀']:['正财','偏财'];
      const rows=keys.flatMap((k,j)=>{const p=c.pillars[k];return [[p.stem,'透干'],...p.hiddenStems.map(h=>[h.stem,'藏干'])].flatMap(([s,where])=>{const god=getTenGod(c.pillars.day.stem,s);return gods.includes(god)?[[labels[j],where,s,god]]:[];});});
      section(host,names[i]+' · '+gods.join('／'),['柱位','位置','干','十神'],rows);
      if(!rows.length)info(host,'四柱透藏中未见该组星。');
    }
  }else if(topic==='luck'){
    const year=options.year,annual=SEXAGENARY_CYCLE[(year-4)%60].name;
    info(host,year+' 立春年度 · 流年 '+annual+'。交运年按个人核心的年度表；交运年内的具体日期不在此表细分。');
    const cycles=pair.map(c=>cycleAt(c,year));
    for(const [i,c] of pair.entries()){
      const cycle=cycles[i],other=pair[1-i].pillars.day;
      const rows=[['流年',annual]];
      if(cycle)rows.unshift(['大运 '+cycle.startYear+'–'+cycle.endYear,cycle.pillar]);
      section(host,names[i]+' · '+(c.direction==='forward'?'顺排':'逆排'),['时期','干支','对本方日主','与对方日柱 '+other.name],rows.map(([period,p])=>[period,p,getTenGod(c.pillars.day.stem,p[0]),list([...stemLinks(p[0],other.stem),...branchLinks(p[1],other.branch)])]));
      if(!cycle)info(host,'此年在该方个人大运年表范围之外。');
    }
    if(cycles.every(Boolean)){const [x,y]=cycles.map(c=>c.pillar);info(host,'双方同期大运 '+x+' 与 '+y+'，对应 '+list([...stemLinks(x[0],y[0]),...branchLinks(x[1],y[1])])+'。');}
  }
}
