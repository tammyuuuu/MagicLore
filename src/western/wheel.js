import {placePlanetSymbols} from './planetSymbolLayout.js';
import {planetSymbol} from './planetSymbols.js';
import {planetDetails} from './planetDetails.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
export const names={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星',NorthNode:'北交点',SouthNode:'南交点'};
const glyphs={Sun:'☉',Moon:'☽',Mercury:'☿',Venus:'♀',Mars:'♂',Jupiter:'♃',Saturn:'♄',Uranus:'♅',Neptune:'♆',Pluto:'♇'};
export const signs=['白羊座','金牛座','双子座','巨蟹座','狮子座','处女座','天秤座','天蝎座','射手座','摩羯座','水瓶座','双鱼座'];
const zodiac=['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
export function wheel(c,natalOverlay=null,comparison=null) {
  const size=620,center=310,aspectRadius=165;
  const point=(longitude,r)=>{const a=(180+(longitude-c.asc))*Math.PI/180;return [center+r*Math.cos(a),center-r*Math.sin(a)];};
  const line=(a,b,style)=>`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${style}/>`;
  const text=(p,t,extra='')=>`<text x="${p[0]}" y="${p[1]}" text-anchor="middle" dominant-baseline="middle" ${extra}>${t}</text>`;
  let svg=`<svg viewBox="0 0 ${size} ${size}" role="group" aria-label="${comparison?'关系对比盘':'西洋占星本命盘'}"><g fill="none" stroke="var(--gold)"><circle cx="310" cy="310" r="287"/><circle cx="310" cy="310" r="250"/><circle cx="310" cy="310" r="230" stroke-width=".8" opacity=".65"/><circle cx="310" cy="310" r="165"/></g>`;
  for(let d=0;d<360;d+=5)svg+=line(point(d,d%30===0?250:280),point(d,287),'stroke="var(--gold)" stroke-width="1" opacity=".5"');
  const zodiacColors=['#b94e59','#427b53','#ad841d','#426fae'];
  zodiac.forEach((s,i)=>{const position=point(i*30+15,268);position[1]+=3;svg+=text(position,s+'\uFE0E',`class="western-zodiac-symbol" font-size="23" font-weight="400" font-family="Arial, Apple Symbols, Segoe UI Symbol, sans-serif" fill="${zodiacColors[i%4]}"`);});
  c.cusps.forEach((d,i)=>{svg+=line(point(d,aspectRadius),point(d,250),`stroke="var(--gold)" stroke-width="${i%3===0?2:1}" opacity=".5"`);});
  const byName=Object.fromEntries(c.planets.map(p=>[p.name,p]));
  const aspectColors={0:'#b69b6a',60:'#829b87',90:'#bf8588',120:'#829fc0',150:'#9b92aa',180:'#b8738b'};
  if(natalOverlay){
   const hits=comparison ? comparison.hits : c.planets.filter(p=>glyphs[p.name]).flatMap(p=>planetDetails(c,p.name,{natal:natalOverlay}).aspects.filter(a=>a.other!=='MC').map(a=>({...a,planet:p}))).sort((a,b)=>a.orb-b.orb).slice(0,24);
   for(const a of hits){const n=natalOverlay.planets.find(p=>p.name===a.other);svg+=line(point(a.planet.longitude,aspectRadius),point(n.longitude,aspectRadius),`class="western-aspect western-cross-aspect" data-angle="${a.angle}" stroke="${aspectColors[a.angle]}" stroke-width="1.7" opacity=".55"`);}
   svg+='<circle cx="310" cy="310" r="200" fill="none" stroke="var(--line)" stroke-width=".7"/>';
  }else c.aspects.forEach(a=>{const major=[0,60,90,120,180].includes(a.angle);svg+=line(point(byName[a.a].longitude,aspectRadius),point(byName[a.b].longitude,aspectRadius),`class="western-aspect" data-angle="${a.angle}" stroke="${aspectColors[a.angle]||'#9b92aa'}" stroke-width="${major?1.7:1.2}" opacity="${major?.66:.32}"`);});
  // House numbers sit in their own annulus, centered on the actual cusp interval.
  c.cusps.forEach((d,i)=>{svg+=text(point(norm(d+norm(c.cusps[(i+1)%12]-d)/2),240),i+1,'class="western-house-number" font-size="13" fill="var(--muted)" stroke="var(--paper,#f7f8fd)" stroke-width="4" stroke-linejoin="round" paint-order="stroke"');});
  const layers=comparison ? [{chart:natalOverlay,key:comparison.inner,radius:182},{chart:c,key:comparison.outer,radius:216}] : natalOverlay?[{chart:natalOverlay,key:'natal',radius:182},{chart:c,key:'transit',radius:216}]:[{chart:c,key:'chart',radius:null}];
  for(const layer of layers){const placements=placePlanetSymbols(layer.chart.planets.filter(p=>glyphs[p.name]),layer.radius?(d,r)=>point(d,layer.radius):point);
  for(const {planet:p,position:label} of placements){const anchor=point(p.longitude,natalOverlay?(layer.chart===natalOverlay?166:229):aspectRadius),dx=label[0]-anchor[0],dy=label[1]-anchor[1],length=Math.hypot(dx,dy),end=length>16?[label[0]-dx/length*16,label[1]-dy/length*16]:label;svg+=line(anchor,end,'stroke="var(--muted)" stroke-width=".8" opacity=".4"');svg+=`<g class="western-planet-hit" data-planet-name="${p.name}" data-layer="${layer.key}" data-x="${label[0]}" data-y="${label[1]}" role="button" tabindex="0" aria-label="查看${comparison?layer.key:layer.key==='natal'?'本命':layer.key==='transit'?'行运':''}${names[p.name]}" aria-pressed="false"><circle cx="${label[0]}" cy="${label[1]}" r="${natalOverlay?28:38}" fill="transparent" pointer-events="all"/>${planetSymbol(p.name,label)}</g>`;}}
  svg+=text(point(c.asc,298),'ASC','font-size="11" fill="var(--gold2)"');svg+=text(point(c.mc,298),'MC','font-size="11" fill="var(--gold2)"');
  return svg+'</svg>';
}
