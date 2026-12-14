import {evidenceLinks} from './vedicEvidence.js';
import {modelMinute} from '../vedic/ui/dashaSelection.js';
import {calculateVedicChart} from '../vedic/calculateVedicChart.js';
import {calculateNavamsa} from '../vedic/navamsa.js';
import {renderNorthIndianChart} from '../vedic/renderers/northIndianChart.js';
import {GRAHA_DRISHTI} from '../vedic/metadata/drishti.js';
import {houseLordStructure} from '../vedic/metadata/rulers.js';
import {GRAHA_METADATA} from '../vedic/metadata/grahas.js';
import {RASHI_METADATA} from '../vedic/metadata/rashis.js';
import {ashtakoota,countFrom} from './koota.js';
import {cached,element,info,section,table,convention} from './presentation.js';

export const snapshot=cached(input=>calculateVedicChart(input,{ayanamsaMode:input.ayanamsaMode||'lahiri',nodeType:'true'}));
const divisional=new WeakMap();
const ninth=chart=>{if(!divisional.has(chart))divisional.set(chart,calculateNavamsa(chart));return divisional.get(chart);};
const planet=(chart,name)=>chart.grahas.find(p=>p.name===name);
const label=name=>GRAHA_METADATA[name].chineseName;
const sign=p=>RASHI_METADATA[p.sign].chineseName;
const locationOf=p=>sign(p)+' '+p.degree+'°'+String(p.arcminute).padStart(2,'0')+'′';
const stars=p=>p.nakshatra.name+' · 第 '+p.nakshatra.number+' 宿／'+p.nakshatra.pada+' 足';
export const marsHouses=chart=>['Lagna','Moon','Venus'].map(ref=>{
 const origin=ref==='Lagna'?chart.lagna:planet(chart,ref),mars=planet(chart,'Mars'),house=countFrom(origin.signIndex,mars.signIndex,12);
 return {ref,house,hit:[1,2,4,7,8,12].includes(house)};
});
export function crossAspects(source,target){
 return source.grahas.flatMap(p=>(GRAHA_DRISHTI[p.name]||[]).flatMap(distance=>target.grahas.filter(q=>countFrom(p.signIndex,q.signIndex,12)===distance).map(q=>({source:p.name,target:q.name,distance}))));
}
export const activeDasha=(chart,time)=>time>=chart.utc?chart.dasha.timeline.find(r=>time>=r.start&&time<r.end):null;
export function render(host,topic,pair,options){
 const {names}=options,moons=pair.map(c=>planet(c,'Moon'));
 const chartFor=(side,v)=>v==='D9'?ninth(pair[side]):pair[side];
 const {ref,link,diagram:bindDiagram}=evidenceLinks(host,chartFor,options);
 convention(host,'恒星黄道 · '+pair[0].ayanamsaLabel+' 岁差 · 整宫制 · 近似真交点。'+(pair[0].ayanamsaMode==='pushya_paksha'?'巨蟹座 δ 星几何位置按日期平黄道锚定恒星巨蟹座 16°。双方各按出生历元计算，D9 从各自 D1 推导。':''));
 if(topic==='d1'||topic==='d9'){
   const charts=topic==='d1'?pair:pair.map(ninth),grid=element('div');grid.className='pair-vargas';host.append(grid);
   charts.forEach((c,i)=>{
     const box=element('section'),diagram=element('div'),choice=element('p','上升 '+locationOf(c.lagna));box.append(element('h3',names[i]),diagram,choice);grid.append(box);
     renderNorthIndianChart(diagram,c,bindDiagram(diagram,i,topic.toUpperCase()));
   });
   section(host,topic.toUpperCase()+' 参数',['点位',...names],['Lagna',...charts[0].grahas.map(p=>p.name)].map(n=>[n==='Lagna'?'上升':label(n),...charts.map((c,i)=>{const p=n==='Lagna'?c.lagna:planet(c,n);return link(locationOf(p)+' · '+(p.bhava||1)+' 宫',[ref(i,n,topic.toUpperCase())]);})]));
   const houses=element('details');houses.append(element('summary','十二宫与宫主'));
   houses.append(table(['宫位',...names],charts[0].houses.map(({house})=>[house,...charts.map((c,i)=>{
     const h=houseLordStructure(c,house),wrap=element('span'),v=topic.toUpperCase();
     wrap.append(link(sign(c.houses[house-1]),[ref(i,house,v)]),link(label(h.lord),[ref(i,h.lord,v)],v+' 第'+house+'宫主'));return wrap;
   })])));host.append(houses);
   const m=charts.map(c=>planet(c,'Moon'));info(host,'两张 '+topic.toUpperCase()+' 盘的月亮分别落 '+m.map(locationOf).join('、')+'，从 A 月座起数至 B 为第 '+countFrom(m[0].signIndex,m[1].signIndex,12)+' 宫。');
   const focus={朋友:['Mercury','日常交流'],家人:['Moon','生活照应'],同事:['Mercury','协作沟通'],合作伙伴:['Saturn','责任分工'],婚恋:['Venus','价值偏好']}[options.scene];
   if(focus){const positions=charts.map(c=>planet(c,focus[0]));info(host,'讨论'+focus[1]+'时可参照双方'+label(focus[0])+'的位置。A 落 '+locationOf(positions[0])+'，B 落 '+locationOf(positions[1])+'。');}
 }else if(topic==='stars'){
   host.append(table(['人物','月亮','月宿与足','宿主'],moons.map((p,i)=>[names[i],link(locationOf(p),[ref(i,'Moon')]),link(stars(p),[ref(i,'Moon')],'D1 出生月宿'),link(label(pair[i].dasha.currentLord),[ref(i,pair[i].dasha.currentLord)],'出生月宿主')])));
   const [x,y]=moons.map(m=>m.nakshatra.index);info(host,'含起宿顺数，A → B 为 '+countFrom(x,y,27)+' 宿，B → A 为 '+countFrom(y,x,27)+' 宿。'+(x===y?'双方月亮在同一宿。':'双方月亮分属不同月宿。'));
 }else if(topic==='drishti'){
   for(const [i,c] of pair.entries()){
     const other=pair[1-i],hits=crossAspects(c,other);
     const targets=items=>{const cell=element('span');for(const x of items)cell.append(link(label(x.target)+(x.distance?'（第 '+x.distance+' 照）':''),[ref(i,x.source),ref(1-i,x.target)],names[i]+' → '+names[1-i]));if(!items.length)cell.textContent='—';return cell;};
     const rows=c.grahas.filter(p=>GRAHA_DRISHTI[p.name]).map(p=>[link(label(p.name)+' · '+sign(p),[ref(i,p.name)]),
       targets(other.grahas.filter(q=>p.signIndex===q.signIndex).map(q=>({source:p.name,target:q.name}))),targets(hits.filter(h=>h.source===p.name))]);
     section(host,names[i]+' → '+names[1-i],['发出星','对方同座星','对方受照星'],rows);
   }
   convention(host,'按 D1 星座顺数。七曜取第七照，火星加四、八照，木星加五、九照，土星加三、十照。交点只列作接受方。');
 }else if(topic==='seventh'){
   for(const [i,c] of pair.entries()){
     section(host,names[i],['分盘','七宫','主星落点','对方落入此七宫的星'],[[c,pair[1-i],'D1'],[ninth(c),ninth(pair[1-i]),'D9']].map(([chart,other,v])=>{
       const s=houseLordStructure(chart,7);const hits=other.grahas.filter(p=>p.sign===s.sign);
       return [v,link(RASHI_METADATA[s.sign].chineseName,[ref(i,7,v)]),link(label(s.lord)+' · '+locationOf(s.placement)+' · '+s.locatedHouse+' 宫',[ref(i,s.lord,v),ref(i,7,v)]),hits.length?link(hits.map(p=>label(p.name)).join('、'),hits.map(p=>ref(1-i,p.name,v))):'—'];
     }));
   }
 }else if(topic==='manglik'){
   info(host,'按上升、月亮和金星分别起整宫，火星在 1、2、4、7、8、12 宫时列出命中。此页只核对原始位置，不评抵消、轻重或婚姻结果。');
   host.append(table(['起点',...names],marsHouses(pair[0]).map((v,i)=>[[ '上升','月亮','金星'][i],...pair.map((c,side)=>{const h=marsHouses(c)[i],fact='从'+['上升','月亮','金星'][i]+'起数，火星在第 '+h.house+' 宫 · '+(h.hit?'命中':'未命中');return link(fact,[ref(side,h.ref),ref(side,'Mars')],fact);})])));
 }else if(topic==='koota'){
   if(options.bride===null){info(host,'请先选择传统新娘与新郎角色，以确定计分方向。');return;}
   const b=options.bride,g=1-b,rows=ashtakoota(moons[b].siderealLongitude,moons[g].siderealLongitude);
   info(host,'Saravali 公开表 · 月亮 27 宿 · 原始分 '+rows.reduce((s,r)=>s+r.score,0)+' / 36。适用于传统婚配角色，不作其他关系的评分。');
   info(host,'新娘 '+names[b]+' · '+locationOf(moons[b])+' · '+stars(moons[b])+'；新郎 '+names[g]+' · '+locationOf(moons[g])+' · '+stars(moons[g]));
   host.append(table(['项目','新娘','新郎','得分','判据'],rows.map(r=>{const rule=r.name+' · 新娘 '+names[b]+' '+r.bride+'／新郎 '+names[g]+' '+r.groom+' · '+r.score+' / '+r.max+' · '+r.rule;return [r.name,link(r.bride,[ref(b,'Moon')],rule),link(r.groom,[ref(g,'Moon')],rule),link(r.score+' / '+r.max,[ref(b,'Moon'),ref(g,'Moon')],rule),r.rule];})));
   const source=element('a','Saravali 计算表 · CC BY-SA 4.0');source.href='https://saravali.github.io/astrology/astakoota.html';host.append(source);
 }else if(topic==='dasha'){
   const time=new Date(options.date+'T00:00:00Z'),cycles=pair.map(c=>activeDasha(c,time));
   host.append(table(['人物','大运主星','出生后起点约 UTC','结束约 UTC（不含）'],cycles.map((d,i)=>d?[names[i],link(label(d.lord),[ref(i,d.lord)],names[i]+' · 大运主星'),modelMinute(Math.max(+pair[i].utc,+d.start)),modelMinute(d.end)]:[names[i],'所选时刻在有效年表之外','—','—'])));
   if(cycles.every(Boolean)){
     const [a,b]=cycles,start=Math.max(+a.start,+b.start,...pair.map(c=>+c.utc)),end=Math.min(+a.end,+b.end);
     info(host,'双方同时处于 '+label(a.lord)+'／'+label(b.lord)+' 大运的模型交集约为 '+modelMinute(start)+' 至 '+modelMinute(end)+' UTC。');
   }
   convention(host,'Vimshottari 大运按出生月宿余额起算，年长 365.2425 日。查询取所选日 UTC 零时，模型时间显示到分钟。');
 }
}
