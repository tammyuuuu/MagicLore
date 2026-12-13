import {DEFAULT_ASPECT_ORBS} from './aspectOrbs.js';
import {apogeeCaution,specialPoint} from './points.js';
import {minorNames,offlineControl} from './minorBridge.js';
export const names={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星',NorthNode:'北交点',SouthNode:'南交点',Fortune:'福点',MeanLilith:'平均黑月',TrueLilith:'瞬时黑月（近似）',...minorNames};
const extras=['Fortune','MeanLilith','TrueLilith'];
const defaults={lines:true,ASC:true,MC:true};
const storageKey=typeof document!=='undefined'&&document.body?.classList.contains('pair-workspace')?'magiclore_pair_wheel_v1':'magiclore_wheel_v1';
export const nodeLabels={mean:'平均交点',true:'近似真交点',osculating:'瞬时交点（近似）'};
export function displayOptions(){
  try{return {...defaults,...JSON.parse(localStorage.getItem(storageKey))};}catch{return {...defaults};}
}
export function withPoints(chart,other){
  const show=displayOptions();
  const added=extras.filter(key=>show[key]).map(key=>specialPoint(chart,key)).filter(Boolean).map(p=>
    p.name==='TrueLilith'?{...p,formula:p.formula+apogeeCaution(p.longitude,chart,other)}:p);
  return added.length?{...chart,planets:chart.planets.concat(added)}:chart;
}
const el=(tag,label='')=>Object.assign(document.createElement(tag),{textContent:label});
export function mountDisplay(host,update,options={}){
  const grid=el('div');grid.className='wheel-choices';
  const values=displayOptions();
  function choice(key,title,initial=false){
    const label=el('label'),box=el('input');box.type='checkbox';box.checked=values[key]??initial;
    box.dataset.display=key;box.onchange=()=>{
      localStorage.setItem(storageKey,JSON.stringify({...displayOptions(),[key]:box.checked}));
      update();
    };
    label.append(box,title);grid.append(label);
  }
  host.append(el('h4','盘面显示'),grid);
  for(const [key,title] of Object.entries(names)){
    if(key in minorNames){if(!options.classical)choice(key,title);continue;}
    const extra=extras.includes(key),node=key.endsWith('Node');
    if(extra&&!options.points||options.classical&&['Uranus','Neptune','Pluto'].includes(key))continue;
    choice(key,title,!node&&!extra);
  }
  if(!options.noHouses)for(const axis of ['ASC','MC','DSC','IC'])choice(axis,axis);
  choice('degrees','星座内度数');if(options.motion)choice('retro','逆行标记');
  choice('rulers','传统守护星');choice('lines','相位线');
  host.append(el('p','基础行星的显示开关只影响盘面。特殊天体单独选择是否参与相位。度数标记显示整度，参数表按显示精度取整，临界位置以未取整计算为准。'+(options.points?'太阳几何高度 ≥ 0° 为昼。福点昼取 ASC + 月 − 日，夜取 ASC + 日 − 月。莉莉丝取平均或瞬时密切轨道远地点，带圆点为瞬时近似值。0.2° 为边界提醒范围，不是误差上限。':'')));
  if(!options.classical){choice('minorAspects','特殊天体参与相位');offlineControl(host);}
  return grid;
}
export function aspectControls(host,settings,onChange){
  const grid=el('div');grid.className='wheel-limits';
  host.append(el('h4','相位类型与容许度'),grid);
  for(const [angle,text] of [[0,'合相'],[60,'六合'],[90,'刑相'],[120,'拱相'],[180,'对冲']]){
    const label=el('label'),box=el('input'),select=el('select');
    box.type='checkbox';box.checked=!settings.disabledAspects?.includes(angle);box.dataset.angle=angle;
    select.setAttribute('aria-label',text+'容许度');
    for(let i=0;i<=30;i++)select.append(new Option(i/2+'°',i/2));
    select.value=String(settings.aspectOrbs?.[angle]??DEFAULT_ASPECT_ORBS[angle]);
    select.disabled=!box.checked;
    label.append(box,text);grid.append(label,select);
    box.onchange=select.onchange=()=>{
      select.disabled=!box.checked;
      settings.aspectOrbs={...settings.aspectOrbs,[angle]:Number(select.value)};
      settings.disabledAspects=[...grid.querySelectorAll('input:not(:checked)')].map(b=>Number(b.dataset.angle));
      onChange();
    };
  }
}
