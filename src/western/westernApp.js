import {chartLinks,bodyKey,axisKey,houseKey,linkedCell} from './chartLinks.js';
import {extendLayers} from './minorBridge.js';
import {displayOptions} from './wheelSettings.js';
import {withPoints,mountDisplay,nodeLabels} from './wheelSettings.js';
import {zodiacOffset} from './calculateWesternChart.js';
import {julianTimes} from '../vedic/astronomy.js';
import {chartDataHTML} from './chartViews.js';
import {planetDetails} from './planetDetails.js';
import {natalReading,natalFocus,transitReading,transitFocus,readingHTML,readingNote} from './interpretation.js';
import {PLANETS,calculateWesternChart,calculateWesternTransit} from './calculateWesternChart.js';
import {scanFinanceWindows} from './financeWindows.js';
import {transitThemes} from './transitThemes.js';
import {calculateRelocation,relocationNarrative} from './relocation.js';
import {natalNarrative} from './natalNarrative.js';
import {classicalNarrative} from './classicalNarrative.js';

import {splitLongitude,normalizeLongitude as norm} from '../vedic/zodiac.js';
import {wheel,names,signs} from './wheel.js';
const $=id=>document.getElementById(id);
function position(value) {const p=splitLongitude(value);return `${signs[p.signIndex]} ${p.degree}°${String(p.arcminute).padStart(2,'0')}′${String(p.arcsecond).padStart(2,'0')}″`;}
let chart,astrologyMode="modern",workspaceView="wheel";const chartHosts=new Set();
function drawInteractive(host,c,{natal=null,transit=false,overlay=false}={},enriched=null){
 const source=c,birth=natal;
 if(enriched)[c,natal]=enriched;
 if(!transit)c=withPoints(c);
 delete host.dataset.selectedPlanet;delete host.dataset.selectedLayer;
 const layer=transit?'transit':'chart';queueMicrotask(()=>{for(const item of chartHosts)if(!item.host.isConnected)chartHosts.delete(item);});for(const item of chartHosts)if(item.host===host)chartHosts.delete(item);chartHosts.add({host,chart:source,natal:birth,transit,overlay});host.innerHTML=wheel(c,overlay?natal:null,null,{layerKey:layer});const svg=host.querySelector('svg');if(transit)svg.setAttribute('aria-label','行运行星落入本命宫位');
 const panel=document.createElement('section');panel.className='western-planet-detail';panel.hidden=true;panel.setAttribute('aria-live','polite');panel.setAttribute('aria-label','行星详情');host.append(panel);
 let links;
 const dataView=document.createElement('div');dataView.className='western-data-view';
 dataView.hidden=workspaceView==='wheel';svg.classList.add('western-main-wheel');svg.style.display=workspaceView==='wheel'?'':'none';host.append(dataView);host.dataset.westernView=workspaceView;
 const params=document.createElement('details');params.className='wheel-params';
 params.dataset.wPanel='planet';
 const summarize=(title,rows,frame=false)=>'<div class="derived-scroll"'+(frame?' data-w-frame':'')+'><table aria-label="'+title+'"><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const bodyRows=(planets,key,label)=>planets.map(p=>[linkedCell(bodyKey(key,p.name),label+names[p.name]),position(p.longitude),linkedCell(houseKey(overlay?'natal':key,p.house),p.house+' 宫'),p.formula||(p.retrograde?'逆行':'顺行')]);
 params.innerHTML='<summary>行星、点位与宫位参数</summary>';
 params.buildLinks=()=>{
   if(params.childElementCount>1)return;
   params.insertAdjacentHTML('beforeend',summarize('星体参数',bodyRows(c.planets,layer,transit?'行运 ':''))+(overlay?summarize('本命星体参数',bodyRows(natal.planets,'natal','本命 ')):'')+summarize('宫头与四轴',[...c.cusps.map((d,i)=>[linkedCell(houseKey(overlay?'natal':layer,i+1),i+1+' 宫'),position(d)]),...['ASC','DSC','MC','IC'].map((v,i)=>[linkedCell(axisKey(overlay?'natal':layer,v),v),position([c.asc,c.asc+180,c.mc,c.mc+180][i])])],true));
 };
 params.ontoggle=()=>{if(params.open)params.buildLinks();};
 host.append(params);
 dataView.prepare=()=>{
   if(dataView.childElementCount)return;
   dataView.innerHTML=chartDataHTML(c,{natal,layer,houseLayer:overlay?'natal':layer});
   if(c.input.astrologyMode==='classical'){
     const matrix=document.createElement('details');
     matrix.innerHTML='<summary>主要相位矩阵</summary>'+chartDataHTML({...c,input:{...c.input,astrologyMode:'modern'}},{natal,layer});dataView.append(matrix);
   }
   if(transit&&!overlay){
     const within=document.createElement('details');within.dataset.wPanel='matrix';
     within.innerHTML='<summary>独立行运盘盘内相位</summary>';
     within.buildLinks=()=>{
       if(within.childElementCount===1)within.insertAdjacentHTML('beforeend',chartDataHTML({...c,input:{...c.input,astrologyMode:'modern'}},{layer}));
     };
     within.ontoggle=()=>{if(within.open)within.buildLinks();};
     dataView.append(within);
   }
   links?.sync();
 };
 if(workspaceView==='data')dataView.prepare();
 function choose(name,layer='chart'){const isNatal=overlay&&layer==='natal',selectedChart=isNatal?natal:c;const detail=planetDetails(selectedChart,name,{natal:isNatal?null:natal,housesFromNatal:overlay||!transit});if(!detail)return;host.dataset.selectedPlanet=name;host.dataset.selectedLayer=layer;panel.hidden=false;
 const ruled=detail.ruledHouses.length?detail.ruledHouses.map(h=>'第'+h+'宫').join('、'):'无';
 panel.innerHTML=`<header><h3>${overlay?(isNatal?'本命 · ':'行运 · '):''}${names[name]}</h3><button type="button" aria-label="关闭行星详情">×</button></header><div class="wp-facts"><span>${position(detail.longitude)}</span><span>${detail.transit?(overlay?'行运落本命':'行运落'):'落'}第${detail.house}宫 · ${detail.retrograde?'逆行':'顺行'}</span><span>${detail.transit?(overlay?'主宰本命宫位':'主宰行运宫位'):'主宰宫位'}：${ruled}</span></div><div class="wp-aspects"><h4>${detail.transit?'与本命的主要相位':'主要相位'}</h4>${detail.aspects.length?detail.aspects.map(a=>`<div><span>${a.scope==='natal'?'本命':''}${names[a.other]||'天顶'} · ${a.label}</span><small>偏差 ${a.orb.toFixed(2)}° / 容许度 ${a.limit}°</small></div>`).join(''):'<p>当前容许度内无主要相位</p>'}</div>`;
 if(detail.formula||name.endsWith('Node')){
   panel.querySelector('.wp-facts').textContent=position(detail.longitude)+' · 第 '+detail.house+' 宫 · '+(detail.formula||nodeLabels[selectedChart.input.nodeType||'mean']);
   if(!detail.minor||!detail.minorAspects)panel.querySelector('.wp-aspects').remove();
 }
 panel.querySelector('button').onclick=()=>links.clear();
 }
 links=chartLinks(host,location.hash.slice(1)||'natal',{
   select(g){
     if(g)choose(g.dataset.planetName,g.dataset.layer);
     else{panel.hidden=true;delete host.dataset.selectedPlanet;delete host.dataset.selectedLayer;}
   },
   reveal(destination){
     if(destination==='params'){params.buildLinks();params.open=true;}
     const toData=destination==='matrix';
     if(destination!=='params'&&toData!==(workspaceView==='data')){
       const toggle=document.querySelector('.mw-view-switch');
       if(toggle)toggle.click();
       else window.magiccatAstrology.setView(toData?'data':'wheel');
     }
     if(toData&&c.input.astrologyMode==='classical'){dataView.querySelector('details').open=true;}
   }
 });
 if(!enriched)extendLayers(host,[source,birth],displayOptions(),layers=>drawInteractive(host,source,{natal:birth,transit,overlay},layers),transit);

}
let preferences={};
try{preferences=JSON.parse(localStorage.getItem('magiclore_western_calc_v1'))||{};}catch{}
if(preferences.astrologyMode==='classical')astrologyMode='classical';
if(preferences.system)$('wSystem').value=preferences.system;
if(preferences.nodeType)$('wNode').value=preferences.nodeType;
function readInput(){return {
 zodiac:$('wZodiac')?.value||preferences.zodiac||'tropical',
 disabledAspects:$('mwTransitOrb')?[...document.querySelectorAll('[data-western-angle]:not(:checked)')].map(el=>Number(el.dataset.westernAngle)):preferences.disabledAspects||[],
 transitOrb:Number(document.getElementById('mwTransitOrb')?.value??preferences.transitOrb??3),
 aspectOrbs:$('mwTransitOrb')?Object.fromEntries([...document.querySelectorAll('[data-western-orb]')].map(s=>[s.dataset.westernOrb,Number(s.value)])):preferences.aspectOrbs||{},astrologyMode,place:$('wPlace').value,date:$('wDate').value,time:$('wTime').value,offset:$('wOffset').value.trim(),latitude:$('wLatitude').value,longitude:$('wLongitude').value,system:$('wSystem').value,nodeType:$('wNode').value,residence:window.magiccatResidence?.get()||null};}
function render() {
  astrologyMode=chart.input.astrologyMode==='classical'?'classical':'modern';
  $('wModern').setAttribute('aria-pressed',String(astrologyMode==='modern'));
  $('wClassical').setAttribute('aria-pressed',String(astrologyMode==='classical'));
  $('wModeNote').textContent=astrologyMode==='classical'?'古典模式：默认阿卡比宫制，以日月与五颗行星、七星宫主星及主要相位展开解读；保留南北交点。结合昼夜盘、尊贵与失势、角续果宫、逆行、太阳距离及庙与擢升接纳判断。':'现代模式：默认普拉西德宫制，包含天王星、海王星、冥王星与相关相位。切换后可自行调整宫制。';
  $('wSummary').textContent=`${chart.input.date} ${chart.input.time} · UTC${chart.input.offset} · 纬度 ${chart.input.latitude} / 经度 ${chart.input.longitude} · ${chart.input.zodiac&&chart.input.zodiac!=='tropical'?'恒星黄道 '+chart.input.zodiac+' '+zodiacOffset(chart.input,julianTimes(new Date(chart.utc)).jde).toFixed(5)+'°':'Tropical'} / ${chart.input.system} / ${nodeLabels[chart.input.nodeType||'mean']} · UTC ${chart.utc}`;
  drawInteractive($('wWheel'),chart);
  $('wAngles').innerHTML=`<p>ASC 上升：${position(chart.asc)}</p><p>MC 天顶：${position(chart.mc)}</p><p>DSC 下降：${position(norm(chart.asc+180))}</p><p>IC 天底：${position(norm(chart.mc+180))}</p>`;
  let interpretation=$('wInterpretation');if(!interpretation){interpretation=document.createElement('div');interpretation.id='wInterpretation';$('wResult').append(interpretation);}interpretation.innerHTML=readingHTML(astrologyMode==='classical'?'古典本命盘 · 资源与落实条件':'本命盘 · 从全局到重点',astrologyMode==='classical'?classicalNarrative(chart):natalNarrative(chart))+readingNote;
  $('wResult').hidden=false;
}
$('westernForm').onsubmit=e=>{e.preventDefault();try{chart=calculateWesternChart(readInput());render();$('wError').textContent='';localStorage.setItem('magiccat_western_input',JSON.stringify(chart.input));}catch(error){$('wError').textContent=error.message;}};
// Manual coordinate edits retain the location name entered by the user.
// Each visit starts from the public demonstration defaults in the form.
$('wExport').onclick=()=>{if(!chart)return;const url=URL.createObjectURL(new Blob([JSON.stringify(chart,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`western-chart-${chart.input.date}.json`;a.click();URL.revokeObjectURL(url);};



window.magiccatAstrology={
 mountDisplay,
 redraw(){
   for(const item of [...chartHosts]){
     const {host}=item;
     if(!host.isConnected){chartHosts.delete(item);continue;}
     const opened=[...host.querySelectorAll('details')].map(d=>d.open);
     drawInteractive(host,item.chart,item);
     host.querySelectorAll('details').forEach((d,i)=>{d.open=!!opened[i];});
   }
 },
 saveSettings(){
   const {zodiac,nodeType,system,astrologyMode,aspectOrbs,transitOrb,disabledAspects}=readInput();
   preferences={zodiac,nodeType,system,astrologyMode,aspectOrbs,transitOrb,disabledAspects};
   localStorage.setItem('magiclore_western_calc_v1',JSON.stringify(preferences));
 },
 setView(value){workspaceView=value==='data'?'data':'wheel';for(const item of chartHosts){if(!item.host.isConnected){chartHosts.delete(item);continue;}const svg=item.host.querySelector('.western-main-wheel'),data=item.host.querySelector('.western-data-view');svg.style.display=workspaceView==='wheel'?'':'none';data.hidden=workspaceView==='wheel';if(!data.hidden)data.prepare();item.host.dataset.westernView=workspaceView;const detail=item.host.querySelector('.western-planet-detail');if(workspaceView==='data'&&detail)detail.hidden=true;}},

 scanFinanceWindows,
 openNatal(input){this.restore(input);chart=calculateWesternChart(input);render();},
 relocation(natal,destination){return calculateRelocation(natal,destination);},
 relocationReading(result){return readingHTML('重置盘 · 城市发展的生活主题',relocationNarrative(result));},
 relocationThemes(result){return relocationNarrative(result);},

 getInput:readInput,
 eventTargets(input){
   const base=calculateWesternChart(input);
   return [...base.planets.filter(p=>PLANETS.includes(p.name)),{name:'MC',longitude:base.mc}].map(({name,longitude})=>({name,longitude}));
 },
 transitInterpretation(natal,target){const birth=calculateWesternChart(natal),current=calculateWesternChart(target);const themes=transitThemes(birth,current,{mode:'unified'});return readingHTML('行运 · 当前最重要的相位',themes.length?themes:[{title:'当前没有符合范围的主要相位',text:'可以比较其他日期。'}])+readingNote+'<p class="note">最多展示4个相位，按重要性星级、再按综合权重排序。星级考虑行运行星节奏、被触及的本命星体、领域关系与相位偏差，不表示吉凶。持续时间是同一相位在当前行运容许度内的本次连续区间，按行运时区显示，边界为近似值；逆行后再次进入另计。长期按日扫描、短期按小时扫描，最多前后各2年或180天。</p>';},
 draw(input,host){drawInteractive(host,calculateWesternChart(input));},
 drawTransit(natal,target,host){const overlay=document.getElementById('mwTransitView')?.value!=='standalone';drawInteractive(host,overlay?calculateWesternTransit(natal,target):calculateWesternChart(target),{natal:calculateWesternChart(natal),transit:true,overlay});if(!overlay)host.querySelector('svg').setAttribute('aria-label','独立行运盘');},
 transitPositions(natal,target){return calculateWesternTransit(natal,target).planets.map(p=>({name:names[p.name],longitude:p.longitude,retrograde:p.retrograde,house:p.house}));},
 restore(input){if($('wZodiac'))$('wZodiac').value=input.zodiac||'tropical';
 for(const box of document.querySelectorAll('[data-western-angle]'))box.checked=!input.disabledAspects?.includes(Number(box.dataset.westernAngle));
 if(document.getElementById('mwTransitOrb'))document.getElementById('mwTransitOrb').value=String(input.transitOrb??3);for(const control of document.querySelectorAll('[data-western-orb]'))control.value=String(input.aspectOrbs?.[control.dataset.westernOrb]??control.dataset.defaultOrb);astrologyMode=input.astrologyMode==='classical'?'classical':'modern';for(const [key,id] of Object.entries({date:'wDate',time:'wTime',place:'wPlace',offset:'wOffset',latitude:'wLatitude',longitude:'wLongitude',system:'wSystem',nodeType:'wNode'}))if(input[key]!==undefined)$(id).value=input[key];$('wPlace').setCustomValidity('');window.magiccatResidence?.set(input.residence||null);},
 positions(input){return calculateWesternChart(input).planets.map(p=>({name:names[p.name],longitude:p.longitude,retrograde:p.retrograde}));}
};




function switchMode(mode){
  const previous=astrologyMode,previousSystem=$('wSystem').value;
  try{astrologyMode=mode;$('wSystem').value=mode==='classical'?'alcabitius':'placidus';
    chart=calculateWesternChart(readInput());render();$('wError').textContent='';
    window.magiccatAstrology.saveSettings();
    localStorage.setItem('magiccat_western_input',JSON.stringify(chart.input));
  }catch(error){astrologyMode=previous;$('wSystem').value=previousSystem;$('wError').textContent=error.message;}
}
$('wModern').onclick=()=>switchMode('modern');
$('wClassical').onclick=()=>switchMode('classical');
$('wSystem').addEventListener('change',()=>{if(chart)$('westernForm').requestSubmit();});
