import {RASHI_RULERS} from '../metadata/rulers.js';
import {GRAHA_METADATA} from '../metadata/grahas.js';
import {RASHI_METADATA} from '../metadata/rashis.js';
import {formatDms} from '../zodiac.js';

export const grahaLabel=name=>GRAHA_METADATA[name]?.chineseName||name;
export const signLabel=sign=>RASHI_METADATA[sign]?.chineseName||sign;

// Derived calculation objects also carry natal metadata. Only project fields
// whose provenance matches the displayed division into the interactive view.
export function placement(chart,name,layer='natal'){
  const g=chart.grahas.find(x=>x.name===name);
  if(!g)return null;
  const division=chart.varga||'D1';
  return {name,division,layer,house:g.bhava,sign:g.sign,longitude:g.siderealLongitude,
    lord:RASHI_RULERS[g.sign],
    natalNakshatra:division==='D1'&&layer==='natal'?g.nakshatra:null,
    transitNakshatra:division==='D1'&&layer==='transit'?g.nakshatra:null,
    projectedNakshatra:null,
    dignity:division==='D1'?g.dignity:null,retrograde:division==='D1'?g.retrograde:null};
}
export function placementText(chart,name,layer='natal'){
  const p=placement(chart,name,layer);if(!p)return '';
  const star=p.natalNakshatra||p.transitNakshatra;
  const dignity={'Own Sign':'本垣',Exaltation:'擢升',Debilitation:'落陷'}[p.dignity];
  return [p.division,grahaLabel(name),signLabel(p.sign)+' '+formatDms(p.longitude),p.house+'宫',
    '宫主 '+grahaLabel(p.lord),star&&star.name+' · Pada '+star.pada,dignity].filter(Boolean).join(' · ');
}
export function ascendantText(chart){
  return (chart.varga||'D1')+' 上升 · '+signLabel(chart.lagna.sign)+' '+formatDms(chart.lagna.siderealLongitude)+' · 第1宫';
}
export function houseText(chart,number){
  const house=chart.houses.find(h=>h.house===number);if(!house)return '';
  const occupants=chart.grahas.filter(g=>g.bhava===number).map(g=>grahaLabel(g.name));
  return [(chart.varga||'D1')+' 第'+number+'宫',signLabel(house.sign),'宫主 '+grahaLabel(RASHI_RULERS[house.sign]),occupants.join('、')||'无星'].join(' · ');
}
export function action(text,kind,value){
  const b=document.createElement('button');b.type='button';b.className='vj-action';b.textContent=text;
  b.dataset.kind=kind;b.dataset.value=String(value);return b;
}
export function markDiagram(host,house,name){
  for(const node of host.querySelectorAll('.vj-selected'))node.classList.remove('vj-selected');
  if(house)host.querySelector('[data-house="'+house+'"]')?.classList.add('vj-selected');
  if(name)host.querySelector('[data-graha="'+name+'"]')?.classList.add('vj-selected');
}
