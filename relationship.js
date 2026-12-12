import {loadDerived} from './derived-loader.js';
import {CHART_SYSTEMS,chartProfileInput} from './chart-profile.js';
import {ensureDefaultPerson,readPeople,saveRelationship} from './person-store.js';
import {read,archiveRef} from './profile-store.js';
import {homeIcon} from './home-icons.js';
import {chartNavigation,pairDerived} from './chart-navigation.js';
import {registerPWA} from './pwa.js';

const $=id=>document.getElementById(id),nav=document.querySelector('.ml-nav');
const scripts=new Map(),sceneKey='magiclore_pair_scene_v1';
let moduleId,state,people,pairs,historyRows,sequence=0;
function script(path){
  if(!scripts.has(path))scripts.set(path,new Promise((resolve,reject)=>{
    const node=document.createElement('script');node.src=path;node.onload=resolve;
    node.onerror=()=>{scripts.delete(path);node.remove();reject(Error('资源未能加载，请重试。'));};
    document.head.append(node);
  }));
  return scripts.get(path);
}
function readState(key,store){
  try{return JSON.parse(store.getItem(key));}catch{return null;}
}
function remember(){
  if(state.id)localStorage.setItem('magiclore_pair_view_v1_'+state.id,JSON.stringify({chart:state.chart,tables:state.tables,targets:state.targets,life:state.life}));
  sessionStorage.setItem(sceneKey,JSON.stringify(state));
  localStorage.setItem(sceneKey,JSON.stringify(state));
}
function setup(){
  const data=readPeople();
  people=data.records.filter(p=>!p.deletedAt);pairs=(data.pairs||[]).filter(p=>!p.deletedAt);
  const hidden=new Set(data.hiddenLegacy);
  historyRows=read('relationship').map((record,i)=>({record,ref:archiveRef(record),i})).filter(({ref})=>!hidden.has('relationship:'+ref+':0'));
}
function displayName(id){return people.find(p=>p.id===id)?.name||'档案不可用';}
function fresh(fields={}){return {a:'',b:'',chart:'compareA',...fields};}
function saved(pair){
  const view=readState('magiclore_pair_view_v1_'+pair.id,localStorage)||{};
  return fresh({...view,...pair});
}
function fromLegacy(ref){
  const record=read('relationship').find(r=>archiveRef(r)===ref);
  if(!record)throw Error('旧灵数记录已移动或不存在。');
  const linked=pairs.find(pair=>pair.legacyRef===ref);
  const scene=linked?saved(linked):fresh({a:record.personAId||'',b:record.personBId||''});
  return {...scene,legacyRef:ref,legacy:true,life:{year:record.generatedYear}};
}
function route(){
  const q=new URLSearchParams(location.search);
  moduleId=CHART_SYSTEMS.some(([id])=>id===q.get('module'))?q.get('module'):'western';
  state=readState(sceneKey,sessionStorage)||readState(sceneKey,localStorage)||fresh();
  if(q.has('record')){
    const pair=pairs.find(p=>p.id===q.get('record'));
    if(!pair)throw Error('关系档案已删除或不存在。');
    state=saved(pair);
  }else if(q.has('legacy'))state=fromLegacy(q.get('legacy'));
  if(state.id&&!pairs.some(p=>p.id===state.id))state=fresh({a:state.a,b:state.b});
  remember();
  history.replaceState(null,'','?module='+moduleId);
}
function controls(){
  for(const [id,key] of [['personA','a'],['personB','b']]){
    const select=$(id);select.replaceChildren(new Option('选择人物',''));
    for(const p of people)select.add(new Option(p.name,p.id));
    if(state[key]&&!people.some(p=>p.id===state[key]))select.add(new Option('档案不可用',state[key]));
    select.value=state[key]||'';
    select.onchange=()=>{
      const next={a:state.a,b:state.b,[key]:select.value};
      if(state.legacy)Object.assign(next,{legacy:true,legacyRef:state.legacyRef,life:state.life});
      state=fresh(next);remember();refresh();
    };
  }
  $('swap').disabled=!state.a||!state.b||state.legacy;
  $('save').disabled=!state.a||!state.b||state.a===state.b||![state.a,state.b].every(id=>people.some(p=>p.id===id));
  $('save').textContent=state.legacy?'关联并保存':'保存关系';
  $('records').replaceChildren(new Option('读取关系档案',''),new Option('新建关系','new'));
  for(const pair of pairs)$('records').add(new Option(displayName(pair.a)+' × '+displayName(pair.b),'pair:'+pair.id));
  for(const {record,ref} of historyRows)$('records').add(new Option('旧灵数 · '+(record.title||record.isoA+' × '+record.isoB),'old:'+ref));
  $('records').value=state.id?'pair:'+state.id:state.legacy?'old:'+state.legacyRef:'';
}
function rememberLife(){
  if(moduleId==='life'&&$('matchView').childElementCount&&window.RelationshipUI){
    state.life=RelationshipUI.getState();remember();
  }
}
function navigation(){
  nav.replaceChildren();
  for(const [id,,label,icon] of CHART_SYSTEMS){
    const link=document.createElement('a');link.href='?module='+id;
    link.innerHTML='<span>'+homeIcon(icon)+'</span>'+label;
    if(id===moduleId)link.setAttribute('aria-current','page');
    link.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();if(id===moduleId)return;rememberLife();moduleId=id;history.pushState(null,'',link.href);refresh();};nav.append(link);
  }
}
async function render(){
  const run=++sequence,host=$('result'),match=$('matchView');
  host.replaceChildren();match.replaceChildren();$('layers').textContent='';
  document.body.classList.toggle('nm-enabled',moduleId==='life');
  $('kind').textContent={western:'关系对比盘',bazi:'八字合婚',vedic:'印占关系匹配',life:'灵数关系合盘'}[moduleId];
  if(moduleId==='bazi'||moduleId==='vedic'){host.textContent='关系分析待开放';return;}
  try{
    const legacy=state.legacy&&read('relationship').find(r=>archiveRef(r)===state.legacyRef);
    if(!legacy||moduleId!=='life'){
      if(!state.a||!state.b){host.textContent='请选择 A、B 双方档案。';return;}
      if(state.a===state.b){host.textContent='请选择两份不同的人物档案。';return;}
    }
    const getInput=(key,system)=>{
      try{return chartProfileInput(state[key],system,system==='western'?{system:'placidus',nodeType:'mean'}:{});}
      catch(e){throw Error(key.toUpperCase()+' · '+displayName(state[key])+'：'+e.message);}
    };
    if(moduleId==='western'){
      const inputs={A:getInput('a','western'),B:getInput('b','western')};
      const inner=state.chart==='compareB'?'B':'A',outer=inner==='A'?'B':'A';
      $('layers').textContent='内圈 '+inner+' · '+displayName(state[inner.toLowerCase()])+' ｜ 外圈 '+outer+' · '+displayName(state[outer.toLowerCase()])+'，'+outer+' 星落 '+inner+' 宫 · 回归黄道／Placidus';
      host.textContent='正在加载星盘…';
      await script('vendor/astronomy-engine.min.js');if(run!==sequence)return;
      const spec=pairDerived[state.chart];
      if(spec){
        $('kind').textContent=spec.label;
        $('layers').textContent='A · '+displayName(state.a)+' × B · '+displayName(state.b);
        const api=await loadDerived();if(run!==sequence)return;
        api.mountPair(host,spec,inputs.A,inputs.B,{
          fields:state.targets?.[state.chart],tables:()=>state.tables?.[state.chart],
          save(fields){(state.targets??={})[state.chart]=fields;remember();}
        });
      }else{
        await script('relationship-western.js');if(run!==sequence)return;
        MagicLoreSynastry.renderComparison(host,inputs,inner);
      }
      [...host.querySelectorAll('details')].forEach((el,i)=>{el.open=!!state.tables?.[state.chart]?.[i];});
    }else{
      const dates=legacy?[legacy.isoA,legacy.isoB]:[getInput('a','life').date,getInput('b','life').date];
      host.textContent='正在加载灵数…';
      for(const path of ['numerology_core.js','numerology_content.js','relationship_content.js','relationship_engine.js','relationship_ui.js'])await script(path);
      if(run!==sequence)return;host.replaceChildren();
      if(legacy)$('layers').textContent='历史生日 '+dates.join(' × ')+' · 选择对应人物后可关联。';
      RelationshipUI.openDates(...dates,legacy?null:[{id:state.a,name:displayName(state.a)},{id:state.b,name:displayName(state.b)}],state.life);
    }
  }catch(e){
    if(run!==sequence)return;
    host.textContent=e.message+' ';const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>{setup();refresh();};host.append(retry);
  }
}
function refresh(){
  controls();navigation();$('notice').textContent='';
  const tabs=$('chartNav');tabs.replaceChildren();tabs.hidden=moduleId!=='western';
  if(moduleId==='western'){
    let mounting=true;
    chartNavigation(tabs,'pair',state.chart,id=>{state.chart=id;remember();if(!mounting)render();});mounting=false;
  }
  render();
}
$('records').onchange=e=>{
  const value=e.target.value;
  if(value.startsWith('pair:'))state=saved(pairs.find(p=>p.id===value.slice(5)));
  else if(value.startsWith('old:')){state=fromLegacy(value.slice(4));moduleId='life';history.replaceState(null,'','?module=life');}
  else state=fresh();
  remember();refresh();
};
$('save').onclick=()=>{try{
  const pair=saveRelationship(state);
  Object.assign(state,pair,{legacy:false});remember();setup();refresh();$('notice').textContent='关系档案已保存';
}catch(e){$('notice').textContent=e.message;}};
$('swap').onclick=()=>{[state.a,state.b]=[state.b,state.a];remember();refresh();};
$('matchView').addEventListener('click',rememberLife);
$('result').addEventListener('toggle',e=>{
  if(moduleId!=='western'||e.target.tagName!=='DETAILS'||!e.target.isConnected)return;
  (state.tables??={})[state.chart]=[...$('result').querySelectorAll('details')].map(d=>d.open);remember();
},true);
window.addEventListener('pagehide',rememberLife);
window.addEventListener('popstate',()=>{rememberLife();route();refresh();});
window.addEventListener('storage',e=>{if(e.key==='magiclore_people_v1'){setup();refresh();}});
try{ensureDefaultPerson();setup();route();refresh();document.querySelector('.ml-startup').remove();document.body.dataset.mlReady='true';}
catch(e){document.body.dataset.mlReady='error';const message=document.querySelector('.ml-startup');message.textContent=e.message+' ';const retry=document.createElement('button');retry.textContent='重新加载';retry.onclick=()=>location.reload();message.append(retry);}
registerPWA();
