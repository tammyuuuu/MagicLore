import {calculateWesternChart} from './calculateWesternChart.js';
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
export function renderComparison(host,inputs,innerId){
  const outerId=innerId==='A'?'B':'A';
  const inner=base(inputs[innerId]),outer=base(inputs[outerId]);
  const data=compareCharts(inner,outer);
  host.innerHTML='<div class="pair-wheel"></div><p class="pair-selection" role="status"></p><details><summary>双方行星与双向落宫</summary><div></div></details><details><summary>跨盘相位矩阵</summary><div></div></details><section class="pair-reading"><h3>关系解析</h3></section>';
  const wheelHost=host.querySelector('.pair-wheel');
  wheelHost.innerHTML=wheel({...outer,asc:inner.asc,mc:inner.mc,cusps:inner.cusps},inner,{inner:innerId,outer:outerId,hits:data.hits.slice(0,24)});
  const notice=host.querySelector('.pair-selection');
  function select(group){
    if(!group)return;
    const id=group.dataset.layer,other=id===innerId?outerId:innerId;
    const p=(id===innerId?data.innerPlanets:data.outerPlanets).find(p=>p.name===group.dataset.planetName);
    for(const g of wheelHost.querySelectorAll('[data-layer]'))g.setAttribute('aria-pressed',String(g===group));
    notice.textContent=id+' '+names[p.name]+' · '+shortPosition(p.longitude)+' · 落入 '+other+' 第 '+p.overlayHouse+' 宫';
  }
  wheelHost.onclick=e=>select(e.target.closest('[data-layer]'));
  wheelHost.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(e.target.closest('[data-layer]'));}};
  const [positions,matrix]=host.querySelectorAll('details');
  positions.ontoggle=()=>{if(positions.open&&!positions.lastElementChild.childElementCount){
    for(const [id,other,planets] of [[innerId,outerId,data.innerPlanets],[outerId,innerId,data.outerPlanets]]){
      positions.lastElementChild.insertAdjacentHTML('beforeend',table([id+' 星体','位置','运动',id+' 本命宫','落 '+other+' 宫'],planets.map(p=>[names[p.name],shortPosition(p.longitude),p.retrograde?'逆行':'顺行',p.house,p.overlayHouse])));
    }
  }};
  matrix.ontoggle=()=>{if(matrix.open&&!matrix.lastElementChild.childElementCount){
    matrix.lastElementChild.innerHTML=table([outerId+' ／ '+innerId,...data.innerPlanets.map(p=>names[p.name])],data.matrix.map((row,i)=>[names[data.outerPlanets[i].name],...row.map(h=>h?h.label+' '+h.orb.toFixed(2)+'°':'—')]))+'<p>格内为相位偏差。合／冲容许 8°，刑／拱 6°，六合 4°。</p>';
  }};
  const reading=host.querySelector('.pair-reading');
  for(const hit of data.hits.slice(0,3)){
    const p=document.createElement('p');
    p.textContent=outerId+' 的'+names[hit.planet.name]+hit.label+innerId+' 的'+names[hit.other]+'（偏差 '+hit.orb.toFixed(2)+'°）。'+outerId+' 的'+meanings[hit.planet.name]+'与 '+innerId+' 的'+meanings[hit.other]+'相连。'+tone[hit.angle];
    reading.append(p);
  }
  if(!data.hits.length)reading.append('当前容许度内没有主要跨盘相位。');
}
