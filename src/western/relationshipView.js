import {extendLayers} from './minorBridge.js';
import {displayOptions} from './wheelSettings.js';
import {relationshipTables} from './relationshipTables.js';
import {settingsPanel,chartOptions} from './viewOptions.js';
import {withPoints} from './wheelSettings.js';
import {calculateWesternChart,houseOf} from './calculateWesternChart.js';
import {compareCharts} from './synastry.js';
import {wheel,names} from './wheel.js';
import {shortPosition} from './chartViews.js';

const charts=new Map();
function base(input){
  const key=JSON.stringify(input);
  if(!charts.has(key)){
    if(charts.size>=4)charts.delete(charts.keys().next().value);
    charts.set(key,calculateWesternChart(input));
  }
  return charts.get(key);
}
function table(headers,rows){
  const head=headers.map(h=>'<th scope="col">'+h+'</th>').join('');
  const body=rows.map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('');
  return '<div class="pair-scroll" tabindex="0"><table><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
const meanings={Sun:'自我表达',Moon:'情绪需要',Mercury:'沟通方式',Venus:'亲近感',Mars:'行动节奏',Jupiter:'成长期待',Saturn:'承诺与责任',Uranus:'自主空间',Neptune:'理想与期待',Pluto:'权力与边界'};
const tone={0:'这两个主题容易集中在同一件事上。',60:'可以通过主动合作建立连接。',90:'节奏容易产生摩擦，适合先说清各自需要。',120:'双方较容易顺着对方的节奏回应。',180:'双方可能从不同立场回应同一件事，适合轮流表达。'};
export function renderComparison(host,inputs,innerId,onTables,enriched=null){
  const outerId=innerId==='A'?'B':'A';
  const left=chartOptions('compare',base(inputs[innerId])),right=chartOptions('compare',base(inputs[outerId]));
  const [leftLayer,rightLayer]=enriched||[left,right];
  const inner=withPoints(leftLayer,rightLayer),outer=withPoints(rightLayer,leftLayer);
  const data=compareCharts(inner,outer,inner.input);
  const placements=(chart,other)=>chart.planets.map(p=>({...p,overlayHouse:houseOf(p.longitude,other.cusps)}));
  const inside=placements(inner,outer),outside=placements(outer,inner);
  host.innerHTML='<div class="pair-wheel"></div><p class="pair-selection" role="status"></p><details><summary>双方行星与双向落宫</summary><div></div></details><details><summary>跨盘相位矩阵</summary><div></div></details><section class="pair-reading"><h3>关系解析</h3></section>';
  const wheelHost=host.querySelector('.pair-wheel');
  function redraw(classical=false){
    wheelHost.innerHTML=wheel(
      {...outer,asc:inner.asc,mc:inner.mc,cusps:inner.cusps},
      inner,{inner:innerId,outer:outerId,hits:data.hits.slice(0,24)},{classical}
    );
    host.querySelector('.pair-selection').textContent='';
  }
  if(!onTables)redraw();
  const notice=host.querySelector('.pair-selection');
  function select(group){
    if(!group)return;
    const id=group.dataset.layer,other=id===innerId?outerId:innerId;
    const p=(id===innerId?inside:outside).find(p=>p.name===group.dataset.planetName);
    for(const g of wheelHost.querySelectorAll('[data-layer]'))g.setAttribute('aria-pressed',String(g===group));
    notice.textContent=id+' '+names[p.name]+' · '+shortPosition(p.longitude)+' · 落入 '+other+' 第 '+p.overlayHouse+' 宫'+(p.formula?' · '+p.formula:'');
  }
  wheelHost.onclick=e=>select(e.target.closest('[data-layer]'));
  wheelHost.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(e.target.closest('[data-layer]'));}};
  const [positions,matrix]=host.querySelectorAll('details');
  positions.ontoggle=()=>{if(positions.open&&!positions.lastElementChild.childElementCount){
    for(const [id,other,planets] of [[innerId,outerId,inside],[outerId,innerId,outside]]){
      positions.lastElementChild.insertAdjacentHTML('beforeend',table([id+' 星体','位置','运动',id+' 本命宫','落 '+other+' 宫'],planets.map(p=>[names[p.name],shortPosition(p.longitude),p.formula||(p.retrograde==null?'—':p.retrograde?'逆行':'顺行'),p.house,p.overlayHouse])));
    }
  }};
  matrix.dataset.pairMatrix='';
  matrix.buildTable=()=>table([outerId+' ／ '+innerId,...data.innerPlanets.map(p=>names[p.name])],data.matrix.map((row,i)=>[names[data.outerPlanets[i].name],...row.map(h=>h?h.label+' '+h.orb.toFixed(2)+'°':'—')]))+'<p>格内为相位偏差。类型和容许度可在盘面与相位设置中调整。</p>';
  matrix.ontoggle=()=>{if(matrix.open&&!matrix.lastElementChild.childElementCount){
    matrix.lastElementChild.innerHTML=matrix.buildTable();
  }};
  const reading=host.querySelector('.pair-reading');
  for(const hit of data.hits.filter(h=>meanings[h.planet.name]&&meanings[h.other]).slice(0,3)){
    const p=document.createElement('p');
    p.textContent=outerId+' 的'+names[hit.planet.name]+hit.label+innerId+' 的'+names[hit.other]+'（偏差 '+hit.orb.toFixed(2)+'°）。'+outerId+' 的'+meanings[hit.planet.name]+'与 '+innerId+' 的'+meanings[hit.other]+'相连。'+tone[hit.angle];
    reading.append(p);
  }
  const angles=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent='双方宫头与四轴';angles.append(summary);host.append(angles);
  angles.ontoggle=()=>{
    if(!angles.open||angles.children.length>1)return;
    const frame=c=>[...c.cusps,c.asc,c.asc+180,c.mc,c.mc+180];
    const other=frame(outer);
    angles.insertAdjacentHTML('beforeend',table(['宫位／轴',innerId,outerId],frame(inner).map((x,i)=>[
      i<12?i+1:['ASC','DSC','MC','IC'][i-12],shortPosition(x),shortPosition(other[i])
    ])));
  };
  const settings=settingsPanel(host,'compare',inner,()=>renderComparison(host,inputs,innerId,onTables),true);
  const convention=document.createElement('details'),caption=document.createElement('summary'),description=document.createElement('p');
  convention.className='ws-convention';
  caption.textContent='排盘说明';
  description.textContent='回归黄道 · Placidus 宫制。内圈宫头用于绘制外圈星体的落宫，参数表同时列出反向落宫。';
  convention.append(caption,description);host.append(convention);
  relationshipTables(host,onTables,()=>[
    {label:innerId+' · 本命（内圈）',chart:inner},
    {label:outerId+' · 本命（外圈）',chart:outer}
  ],settings,redraw);
  if(!enriched)extendLayers(host,[left,right],displayOptions(),layers=>renderComparison(host,inputs,innerId,onTables,layers));
  if(!data.hits.length)reading.append('当前容许度内没有主要跨盘相位。');
}
