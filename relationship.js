import {loadDerived} from './derived-loader.js';
import {CHART_SYSTEMS,chartProfileInput} from './chart-profile.js';
import {ensureDefaultPerson,readPeople,watchPeople,saveRelationship,relationshipScenes as scenes} from './person-store.js';
import {read,archiveRef,STORES} from './profile-store.js';
import {iconControl,revealTab,keepQueryVisible} from './workspace-controls.js';
keepQueryVisible();
import {homeIcon} from './home-icons.js';
import {chartNavigation,pairDerived} from './chart-navigation.js';
import {registerPWA} from './pwa.js';
import {topics,defaults} from './src/relationships/topics.js';

const $=id=>document.getElementById(id),nav=document.querySelector('.ml-nav');
const scripts=new Map(),preloadHints=new Map(),sceneKey='magiclore_pair_scene_v1';
const tools=$('pairTools'),dataDialog=$('pairData'),dataBody=$('pairDataBody');
const tableButton=document.createElement('button'),modeButtons=new Map();
const modeGroup=document.createElement('div');
modeGroup.className='ws-segments';modeGroup.setAttribute('role','group');modeGroup.setAttribute('aria-label','西洋占星体系');
let pairTables;
for(const [mode,label] of [['modern','现代'],['classical','古典']]){
  const button=document.createElement('button');
  button.type='button';button.textContent=label;modeGroup.append(button);modeButtons.set(mode,button);
  button.onclick=()=>{
    if((state.westernMode||'modern')===mode)return;
    state.westernMode=mode;
    remember();
    render();
  };
}
const settingsButton=iconControl(document.createElement('button'),'settings','盘面与相位设置');
settingsButton.type='button';tableButton.type='button';tableButton.className='ws-table-button';
tableButton.setAttribute('aria-haspopup','dialog');
tools.append(modeGroup,tableButton,settingsButton);
function syncTools(tables=pairTables){
  pairTables=tables;
  tools.hidden=moduleId!=='western'||!tables;
  if(tools.hidden){
    if(dataDialog.open)dataDialog.close();
    return;
  }
  const mode=state.westernMode==='classical'?'classical':'modern';
  document.body.dataset.pairWesternMode=mode;
  for(const [id,button] of modeButtons)button.setAttribute('aria-pressed',String(id===mode));
  tableButton.textContent=mode==='modern'?'相位矩阵':'行星状态表';
  tables.redraw(mode==='classical');
  const settings=tables.settings;
  const update=()=>settingsButton.setAttribute('aria-expanded',String(settings.open));
  settings.ontoggle=update;update();
  settingsButton.onclick=()=>{settings.open=!settings.open;if(settings.open)settings.scrollIntoView({block:'nearest'});};
  function showTable(){
    $('pairDataTitle').textContent=tableButton.textContent;
    dataBody.replaceChildren();
    tables[mode==='modern'?'matrix':'classical'](dataBody);
    if(!dataDialog.open)dataDialog.showModal();
  }
  tableButton.onclick=showTable;
  if(dataDialog.open)showTable();
}
for(const [target,icon,label] of [
  [$('pairBack'),'back','返回藏馆'],[$('swap'),'swap','交换 A 和 B'],
  [$('pairArchive').querySelector('summary'),'folder','读取关系档案']
])iconControl(target,icon,label);
let moduleId,state,people,pairs,historyRows,sequence=0;
function script(path){
  if(!scripts.has(path))scripts.set(path,new Promise((resolve,reject)=>{
    const node=document.createElement('script');node.async=false;node.src=path;node.onload=resolve;
    node.onerror=()=>{scripts.delete(path);node.remove();reject(Error('资源未能加载，请重试。'));};
    document.head.append(node);
  }));
  return scripts.get(path);
}
// Start transfers together but execute in dependency order. A failed parent
// must not leave a partially initialized child marked as successfully loaded.
async function dependencies(paths){
  const hints=[];
  if(location.protocol!=='file:'){
    for(const path of paths.slice(1)){
      if(scripts.has(path))continue;
      let preload=preloadHints.get(path);
      if(!preload){
        const link=document.createElement('link');
        link.rel='preload';link.as='script';link.href=path;
        preload={link,users:0};
        preloadHints.set(path,preload);
        document.head.append(link);
      }
      preload.users++;
      hints.push(path);
    }
  }
  try{for(const path of paths)await script(path);}
  finally{
    for(const path of hints){
      const preload=preloadHints.get(path);
      if(--preload.users===0){
        preload.link.remove();
        preloadHints.delete(path);
      }
    }
  }
}
function readState(key,store){
  try{return JSON.parse(store.getItem(key));}catch{return null;}
}
function writeView(store,key,value){
  try{if(store.getItem(key)!==value)store.setItem(key,value);}
  catch{$('notice').textContent='存储空间不足，页面状态可能无法保留。';}
}
function remember(){
  // A/B, unsaved swaps and the active record belong to this tab alone.
  writeView(sessionStorage,sceneKey,JSON.stringify(state));
  if(state.id){
    const key='magiclore_pair_view_v1_'+state.id;
    const view=JSON.stringify({chart:state.chart,westernMode:state.westernMode,tables:state.tables,targets:state.targets,analysis:state.analysis,life:state.life});
    writeView(sessionStorage,key,view);
    writeView(localStorage,key,view);
  }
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
  const key='magiclore_pair_view_v1_'+pair.id;
  const view=readState(key,sessionStorage)||readState(key,localStorage)||{};
  return fresh({...view,...pair,context:pair.context?{...pair.context}:undefined});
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
  state=readState(sceneKey,sessionStorage)||fresh();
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
    const name=select.selectedOptions[0]?.textContent||'选择人物';
    select.title=name;
    select.previousElementSibling.textContent=name;
    select.onchange=()=>{
      if(select.value===(state[key]||''))return;
      const next={a:state.a,b:state.b,[key]:select.value};
      if(state.legacy)Object.assign(next,{legacy:true,legacyRef:state.legacyRef,life:state.life});
      state=fresh(next);remember();refresh();
    };
  }
  $('swap').disabled=!state.a||!state.b||state.legacy;
  $('save').disabled=!state.a||!state.b||state.a===state.b||![state.a,state.b].every(id=>people.some(p=>p.id===id));
  iconControl($('save'),'bookmark',state.legacy?'关联并保存':'保存关系');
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
function analysisView(){
  state.analysis??={};
  return state.analysis[moduleId]??={topic:defaults[moduleId][0]};
}
function choice(form,title,values,current,change){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=title;for(const [value,text] of values)select.add(new Option(text,value));
  select.value=current;select.onchange=()=>change(select.value);label.append(select);form.append(label);
}
async function renderAnalysis(host,getInput,run){
  const system=moduleId,view=analysisView(),item=topics[system].find(([key])=>key===view.topic);
  const context=state.context??={scene:'通用',bride:''};
  const names=['A','B'];

  const form=document.createElement('div'),output=document.createElement('section');form.className='pair-analysis-options';output.className='pair-evidence';
  output.dataset.topic=view.topic;host.append(form,output);
  choice(form,'关系场景',scenes.map(s=>[s,s]),context.scene,value=>{context.scene=value;remember();render();});
  if(item[2]==='婚恋'&&context.scene!=='婚恋'){output.textContent='此项目用于婚恋场景。选择「婚恋」后可查看。';return;}
  if(['spouse','koota'].includes(view.topic))choice(form,'传统婚配角色',[['','请选择'],['a',names[0]+' 为新娘，B 为新郎'],['b',names[1]+' 为新娘，A 为新郎']],context.bride,value=>{context.bride=value;remember();render();});
  if(view.topic==='koota'&&!context.bride){output.textContent='请选择角色后查看八项分值。';return;}
  const today=new Date().toISOString().slice(0,10);
  const options={names,scene:context.scene,bride:context.bride==='a'?0:context.bride==='b'?1:null,date:view.date??today};
  if(system==='vedic')choice(form,'双方岁差',[['lahiri','Lahiri'],['pushya_paksha','Pushya-paksha']],view.ayanamsaMode||'lahiri',value=>{view.ayanamsaMode=value;remember();render();});
  if(view.topic==='dasha'){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent='查询日期（UTC 零时）';
    Object.assign(input,{type:'date',value:options.date,required:true});
    input.onchange=()=>{if(!input.checkValidity()){output.textContent='请填写有效的查询时期。';return;}view.date=input.value;remember();render();};
    label.append(input);form.append(label);
  }
  const inputs=[getInput('a',system),getInput('b',system)];
  if(system==='vedic')for(const p of inputs)p.ayanamsaMode=view.ayanamsaMode||'lahiri';
  output.textContent='正在计算双方命盘…';
  const deps=system==='vedic'?['vendor/astronomy-engine.min.js']:location.protocol==='file:'?['bazi_app.js']:[];
  await dependencies([...deps,'relationship-'+system+'.js']);if(run!==sequence)return;
  const api=system==='bazi'?globalThis.MagicLorePairBazi:globalThis.MagicLorePairVedic;
  const charts=await Promise.all(inputs.map(p=>api.snapshot(p)));if(run!==sequence)return;
  if(view.topic==='luck')return api.mountLuck(form,output,charts,{...options,owners:[state.a,state.b],record:state.id},view,remember);
  output.replaceChildren();api.render(output,view.topic,charts,{...options,owners:[state.a,state.b],record:state.id,revision:run});
  const convention=output.querySelector('.ws-convention');
  if(convention)output.append(convention);
}
async function render(){
  const run=++sequence,host=$('result'),match=$('matchView');
  host.replaceChildren();match.replaceChildren();$('layers').textContent='';
  if(moduleId==='life')$('chartNav').hidden=true;
  document.body.classList.toggle('nm-enabled',moduleId==='life');
  document.body.dataset.pairSystem=moduleId;
  document.body.dataset.pairWesternMode=state.westernMode||'modern';
  syncTools(null);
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
    if(topics[moduleId]){await renderAnalysis(host,getInput,run);return;}
    if(moduleId==='western'){
      const inputs={A:getInput('a','western'),B:getInput('b','western')};
      host.dataset.wSubjects=JSON.stringify([state.a,state.b]);
      host.dataset.wChart=state.chart;
      const inner=state.chart==='compareB'?'B':'A',outer=inner==='A'?'B':'A';
      $('layers').textContent='内圈 '+inner+' · 外圈 '+outer;
      const onTables=tables=>{if(run===sequence)syncTools(tables);};
      host.textContent='正在加载星盘…';
      const spec=pairDerived[state.chart];
      const deps=['vendor/astronomy-engine.min.js'];
      if(!spec)deps.push('relationship-western.js');
      await dependencies(deps);if(run!==sequence)return;
      if(spec){
        $('layers').textContent='';
        const api=await loadDerived();if(run!==sequence)return;
        api.mountPair(host,spec,inputs.A,inputs.B,{
          onTables,fields:state.targets?.[state.chart],tables:()=>state.tables?.[state.chart],
          save(fields){(state.targets??={})[state.chart]=fields;remember();}
        });
      }else{
        MagicLoreSynastry.renderComparison(host,inputs,inner,onTables);
      }
      [...host.querySelectorAll('details')].forEach((el,i)=>{el.open=!!state.tables?.[state.chart]?.[i];});
    }else{
      const dates=legacy?[legacy.isoA,legacy.isoB]:[getInput('a','life').date,getInput('b','life').date];
      host.textContent='正在加载灵数…';
      await dependencies(['numerology_core.js','numerology_content.js','relationship_content.js','relationship_engine.js','relationship_ui.js']);
      if(run!==sequence)return;host.replaceChildren();
      if(legacy)$('layers').textContent='历史生日 '+dates.join(' × ')+' · 选择对应人物后可关联。';
      RelationshipUI.openDates(...dates,legacy?null:[{id:state.a,name:displayName(state.a)},{id:state.b,name:displayName(state.b)}],state.life);
      const tabs=match.querySelector('.nr-tabs');
      tabs.classList.add('ws-tabs');
      $('chartNav').replaceChildren(tabs);
      $('chartNav').hidden=false;
      tabs.addEventListener('click',()=>{revealTab(tabs);rememberLife();});
      revealTab(tabs);
    }
  }catch(e){
    if(run!==sequence)return;
    host.textContent=e.message+' ';const retry=document.createElement('button');retry.textContent='重试';retry.onclick=()=>{setup();refresh();};host.append(retry);
  }
}
function refresh(){
  controls();navigation();$('notice').textContent='';
  const tabs=$('chartNav');tabs.replaceChildren();tabs.hidden=moduleId==='life';
  if(moduleId==='western'){
    let mounting=true;
    chartNavigation(tabs,'pair',state.chart,id=>{state.chart=id;remember();if(!mounting)render();});mounting=false;
  }else if(topics[moduleId]){
    let mounting=true;const view=analysisView();
    chartNavigation(tabs,'pair',view.topic,id=>{view.topic=id;remember();if(!mounting)render();},
      {system:moduleId,types:topics[moduleId],defaults:new Set(defaults[moduleId])});mounting=false;
  }
  render();
}
$('records').onchange=e=>{
  const value=e.target.value;
  $('pairArchive').open=false;
  if(value.startsWith('pair:'))state=saved(pairs.find(p=>p.id===value.slice(5)));
  else if(value.startsWith('old:')){state=fromLegacy(value.slice(4));moduleId='life';history.replaceState(null,'','?module=life');}
  else state=fresh();
  remember();refresh();
};
$('save').onclick=()=>{try{
  const pair=saveRelationship(state);
  Object.assign(state,pair,{legacy:false});remember();setup();refresh();$('notice').textContent='关系档案已保存';
}catch(e){$('notice').textContent=e.message;}};
$('swap').onclick=()=>{[state.a,state.b]=[state.b,state.a];if(state.context?.bride)state.context.bride=state.context.bride==='a'?'b':'a';remember();refresh();};
$('matchView').addEventListener('click',rememberLife);
$('result').addEventListener('toggle',e=>{
  if(e.target.hasAttribute('data-w-auto-toggle')||moduleId!=='western'||e.target.tagName!=='DETAILS'||!e.target.isConnected)return;
  (state.tables??={})[state.chart]=[...$('result').querySelectorAll('details')].map(d=>d.open);remember();
},true);
window.addEventListener('pagehide',rememberLife);
window.addEventListener('popstate',()=>{rememberLife();route();refresh();});
function activeInputs(){
  return JSON.stringify([...[state.a,state.b].map(id=>{
    const p=people.find(row=>row.id===id);
    return p&&[p.name,p.birth,p.sex,p.residence];
  }),state.legacy&&historyRows.find(row=>row.ref===state.legacyRef)?.record]);
}
function reconcile(){
  if(!state)return;
  try{
    const previous=activeInputs();
    setup();
    const current=pairs.find(p=>p.id===state.id);
    // Never replace a local swap or draft with another tab's saved order.
    if(state.id&&!current){
      delete state.id;delete state.revision;
      remember();
    }
    controls();
    if(previous!==activeInputs())render();
    if(current&&current.revision!==state.revision)$('notice').textContent='关系档案已在其他页面修改，请重新读取后保存。';
  }catch(e){$('notice').textContent=e.message;}
}
watchPeople(reconcile,[STORES.relationship]);
window.addEventListener('pageshow',event=>{if(event.persisted)reconcile();});
try{ensureDefaultPerson();setup();route();refresh();document.querySelector('.ml-startup').remove();document.body.dataset.mlReady='true';}
catch(e){document.body.dataset.mlReady='error';const message=document.querySelector('.ml-startup');message.textContent=e.message+' ';const retry=document.createElement('button');retry.textContent='重新加载';retry.onclick=()=>location.reload();message.append(retry);}
registerPWA();
