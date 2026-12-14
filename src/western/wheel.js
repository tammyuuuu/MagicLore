import {houseOf} from './calculateWesternChart.js';
import {aspectKey,bodyKey,axisKey,houseKey,keyAttr} from './chartLinks.js';
import {placePlanetSymbols} from './planetSymbolLayout.js';
import {planetSymbol} from './planetSymbols.js';
import {planetDetails} from './planetDetails.js';
import {normalizeLongitude as norm} from '../vedic/zodiac.js';
import {names as labels,displayOptions} from './wheelSettings.js';
export const names=labels;
const glyphs={Sun:'☉',Moon:'☽',Mercury:'☿',Venus:'♀',Mars:'♂',Jupiter:'♃',Saturn:'♄',Uranus:'♅',Neptune:'♆',Pluto:'♇'};
export const signs=['白羊座','金牛座','双子座','巨蟹座','狮子座','处女座','天秤座','天蝎座','射手座','摩羯座','水瓶座','双鱼座'];
const zodiac=['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
import {minorNames} from './minorBridge.js';
const modernPlanets=new Set([...Object.keys(minorNames),'Uranus','Neptune','Pluto']);
export function wheel(c,natalOverlay=null,comparison=null,{classical=false,layerKey='chart'}={}) {
  const show=displayOptions(),annotated=show.degrees||show.retro;
  const visible=name=>(!classical||!modernPlanets.has(name))&&(show[name]??!!glyphs[name]);
  const extra=[...Object.keys(minorNames),'NorthNode','SouthNode','Fortune','MeanLilith','TrueLilith'];
  const rulers=['♂','♀','☿','☽','☉','☿','♀','♂','♃','♄','♄','♃'];
  const size=638,center=310,aspectRadius=165;
  const point=(longitude,r)=>{const a=(180+(longitude-c.asc))*Math.PI/180;return [center+r*Math.cos(a),center-r*Math.sin(a)];};
  const line=(a,b,style)=>`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${style}/>`;
  // The transparent stroke shares the displayed segment's endpoints and sits below the planet glyphs.
  const aspectLine=(a,b,style)=>line(a,b,style)+line(a,b,'data-w-pick="" stroke="transparent" stroke-width="7" vector-effect="non-scaling-stroke" aria-hidden="true"');
  const text=(p,t,extra='')=>`<text x="${p[0]}" y="${p[1]}" text-anchor="middle" dominant-baseline="middle" ${extra}>${t}</text>`;
  let svg=`<svg viewBox="-9 -9 ${size} ${size}" role="group" aria-label="${comparison?'关系对比盘':'西洋占星本命盘'}"><g fill="none" stroke="var(--gold)"><circle cx="310" cy="310" r="287"/><circle cx="310" cy="310" r="250"/><circle cx="310" cy="310" r="230" stroke-width=".8" opacity=".65"/><circle cx="310" cy="310" r="165"/></g>`;
  for(let d=0;d<360;d+=5)svg+=line(point(d,d%30===0?250:280),point(d,287),'stroke="var(--gold)" stroke-width="1" opacity=".5"');
  const zodiacColors=['#b94e59','#427b53','#ad841d','#426fae'];
  zodiac.forEach((s,i)=>{const position=point(i*30+15,show.rulers?260:268);position[1]+=3;svg+=text(position,s+'\uFE0E',`class="western-zodiac-symbol" font-size="23" font-weight="400" font-family="Arial, Apple Symbols, Segoe UI Symbol, sans-serif" fill="${zodiacColors[i%4]}"`);});
  if(show.rulers)rulers.forEach((s,i)=>{svg+=text(point(i*30+15,279),s+'\uFE0E','font-size="13" fill="var(--gold2)"');});
  const outer=comparison?.outer||(natalOverlay?'transit':layerKey);
  const inner=comparison?.inner||'natal';
  const houseLayer=natalOverlay?inner:outer;
  const houseAttrs=i=>keyAttr(houseKey(houseLayer,i+1))+' role="button" tabindex="0" aria-label="第 '+(i+1)+' 宫"';
  c.cusps.forEach((d,i)=>{svg+=line(point(d,aspectRadius),point(d,250),`${keyAttr(houseKey(houseLayer,i+1))} stroke="var(--gold)" stroke-width="${i%3===0?2:1}" opacity=".5"`);});
  const byName=Object.fromEntries(c.planets.map(p=>[p.name,p]));
  const aspectColors={0:'#b69b6a',60:'#829b87',90:'#bf8588',120:'#829fc0',150:'#9b92aa',180:'#b8738b'};
  if(natalOverlay){
   const hits=comparison ? comparison.hits : c.planets.filter(p=>glyphs[p.name]||p.minorAspects).flatMap(p=>planetDetails(c,p.name,{natal:natalOverlay}).aspects.filter(a=>a.other!=='MC').map(a=>({...a,planet:p}))).sort((a,b)=>a.orb-b.orb).slice(0,24);
   for(const a of hits){if(!show.lines||!visible(a.planet.name)||!visible(a.other))continue;const n=natalOverlay.planets.find(p=>p.name===a.other);svg+=aspectLine(point(a.planet.longitude,aspectRadius),point(n.longitude,aspectRadius),`class="western-aspect western-cross-aspect" tabindex="0" role="button" aria-label="${outer} ${names[a.planet.name]} · ${a.label} · ${inner} ${names[a.other]}" ${keyAttr(aspectKey(outer,a.planet.name,inner,a.other,a.angle))} data-angle="${a.angle}" stroke="${aspectColors[a.angle]}" stroke-width="1.7" opacity=".55"`);}
   svg+='<circle cx="310" cy="310" r="200" fill="none" stroke="var(--line)" stroke-width=".7"/>';
  }else c.aspects.forEach(a=>{if(!show.lines||!visible(a.a)||!visible(a.b))return;const major=[0,60,90,120,180].includes(a.angle);svg+=aspectLine(point(byName[a.a].longitude,aspectRadius),point(byName[a.b].longitude,aspectRadius),`class="western-aspect" tabindex="0" role="button" aria-label="${names[a.a]} · ${a.label} · ${names[a.b]}" ${keyAttr(aspectKey(outer,a.a,outer,a.b,a.angle))} data-angle="${a.angle}" stroke="${aspectColors[a.angle]||'#9b92aa'}" stroke-width="${major?1.7:1.2}" opacity="${major?.66:.32}"`);});
  // House numbers sit in their own annulus, centered on the actual cusp interval.
  c.cusps.forEach((d,i)=>{svg+=text(point(norm(d+norm(c.cusps[(i+1)%12]-d)/2),240),i+1,houseAttrs(i)+' class="western-house-number" font-size="13" fill="var(--muted)" stroke="var(--paper,#f7f8fd)" stroke-width="4" stroke-linejoin="round" paint-order="stroke"');});
  const layers=comparison ? [{chart:natalOverlay,key:comparison.inner,radius:182},{chart:c,key:comparison.outer,radius:216}] : natalOverlay?[{chart:natalOverlay,key:'natal',radius:182},{chart:c,key:'transit',radius:216}]:[{chart:c,key:layerKey,radius:null}];
  for(const layer of layers){
    const radius=annotated?(layer.radius?(layer.chart===natalOverlay?171:217):198):layer.radius;
    const planets=layer.chart.planets.filter(p=>visible(p.name)&&(glyphs[p.name]||extra.includes(p.name)));
    const placements=placePlanetSymbols(planets,radius?d=>point(d,radius):point,annotated?52:38,!!radius);
    for(const {planet:p,position:label} of placements){
      const anchor=point(p.longitude,natalOverlay?(layer.chart===natalOverlay?166:229):aspectRadius);
      const dx=label[0]-anchor[0],dy=label[1]-anchor[1],length=Math.hypot(dx,dy);
      const end=length>16?[label[0]-dx/length*16,label[1]-dy/length*16]:label;
      svg+=line(anchor,end,'stroke="var(--muted)" stroke-width=".8" opacity=".4"');
      const [x,y]=label;
      const note=[show.degrees?Math.floor(norm(p.longitude)%30)+'°':'',show.retro&&p.retrograde?'℞':''].join('');
      const icon=planetSymbol(p.name,label);
      const symbol=note?`<g transform="translate(${x} ${y-6}) scale(.78) translate(${-x} ${-y})">${icon}</g>`+text([x,y+12],note,'font-size="13" fill="var(--ink)" stroke="var(--panel)" stroke-width="2" paint-order="stroke"'):icon;
      const title=(comparison?layer.key:layer.key==='natal'?'本命':layer.key==='transit'?'行运':'')+names[p.name];
      const membership=c.noHouses?'':'data-w-house="'+houseKey(houseLayer,houseOf(p.longitude,c.cusps))+'"';
      svg+=`<g class="western-planet-hit" ${membership} ${keyAttr(bodyKey(layer.key,p.name))} data-planet-name="${p.name}" data-layer="${layer.key}" data-x="${x}" data-y="${y}" role="button" tabindex="0" aria-label="查看${title}" aria-pressed="false"><circle cx="${x}" cy="${y}" r="${natalOverlay?18:20}" fill="transparent" pointer-events="all"/>${symbol}</g>`;
    }
  }
  if(!c.noHouses){
    const placed=[];
    for(const [axis,d] of [['ASC',c.asc],['MC',c.mc],['DSC',c.asc+180],['IC',c.mc+180]]){
      if(!show[axis])continue;
      const pos=point(d,298);
      const other=placed.find(q=>Math.abs(q[0]-pos[0])<24&&Math.abs(q[1]-pos[1])<13);
      if(other)pos[1]=other[1]+(pos[1]>=other[1]?13:-13);
      placed.push(pos);
      svg+=text(pos,axis,keyAttr(axisKey(houseLayer,axis))+' role="button" tabindex="0" aria-label="'+axis+'" font-size="11" fill="var(--gold2)"');
    }
  }
  return svg+'</svg>';
}
