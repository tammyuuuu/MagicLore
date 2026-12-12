import {iconControl,revealTab} from './workspace-controls.js';
import {CHART_SYSTEMS,chartURL,chartProfileInput} from './chart-profile.js';
import {listOrderedPeople,ensureDefaultPerson,getPerson,getSelectedPerson,selectPerson,watchPeople} from './person-store.js';
import {PROFILE_ORDER_KEY} from './profile-order.js';
import {homeIcon} from './home-icons.js';
import {chartNavigation,singleDerived} from './chart-navigation.js';
const tabLists={
 bazi:['八字功能',['basic','基础'],['reference','参考']],
 vedic:['印占分盘',['D1','D1 本命'],['D9','D9'],['D2','D2'],['D10','D10'],['transit','行运']],
 life:['灵数功能',['life','生命灵数'],['match','关系合盘']]
};
// Build the actual controls once. A selection made while the engine loads wins over the saved view.
function mountControls(panel,system,view){
 const prefix={western:'mw',vedic:'vm',bazi:'bm',life:'nm'}[system];
 document.body.classList.add(prefix+'-enabled');
 const row=panel.querySelector('.mc-person-row'),mode=panel.querySelector('.mc-mode-row');
 const back=document.createElement('a');back.className=prefix+'-back';back.href='index.html#home';iconControl(back,'back','返回藏馆');row.prepend(back);
 const edit=panel.querySelector('.mc-edit');edit.textContent='编辑';row.append(edit);
 const add=panel.querySelector('.mc-new');add.setAttribute('aria-label','新建人物档案');
 iconControl(add,'add','新建人物档案');
 const tabs=document.createElement('div');mode.prepend(tabs);
 if(system!=='vedic')panel.querySelector('.mc-settings').remove();
 if(system==='western'){
   const selected=()=>['transit','relocation',...singleDerived.map(([id])=>id)].includes(location.hash.slice(1))?location.hash.slice(1):'report';
   const sync=chartNavigation(tabs,'single',selected(),id=>{if(!document.body.dataset.mlReady)view.hash='#'+id;location.hash=id;});
   window.addEventListener('hashchange',()=>{if(location.hash!=='#natal')sync(selected());});
   return;
 }
 const [title,...items]=tabLists[system];
 tabs.className=prefix+'-tabs ws-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label',title);
 for(const [key,label] of items){
   const button=document.createElement('button');button.type='button';button.setAttribute('role','tab');button.dataset.key=key;
   button.textContent=label;button.setAttribute('aria-selected',String(key===items[0][0]));
   button.onclick=()=>{
     if(key==='match'){location.href='relationship.html?module=life';return;}
     for(const item of tabs.children)item.setAttribute('aria-selected',String(item===button));
     revealTab(tabs);
     if(system==='bazi')view.bazi=label;
     if(system==='vedic'){view.hash=key==='transit'?'#transit':'#report';view.varga=key;}
   };
   tabs.append(button);
 }
}
export async function installChartContext({header,nav,ready}){
 const system=CHART_SYSTEMS.find(r=>location.pathname.endsWith(r[1]))?.[0];if(!system)return;
 ensureDefaultPerson();
 document.body.classList.add('mc-enabled');
 const transitIntro=document.querySelector('.library-transit-form')?.closest('section')?.querySelector('h1+p');if(transitIntro)transitIntro.textContent='使用当前人物档案作为本命，选择行运时刻。';
 const relocationIntro=document.querySelector('.library-relocation-page h1+p');if(relocationIntro)relocationIntro.textContent='使用当前人物档案，选择目的地对照四轴与宫位变化。';
 const old=new URLSearchParams(location.search).has('mlStore');
 const panel=document.createElement('section');panel.className='mc-context ws-header';panel.innerHTML='<div class="mc-person-row"><div class="ws-person"><select aria-label="选择人物档案"><option value="">选择档案</option></select><details class="ws-birth" hidden><summary aria-label="展开出生资料"><span></span></summary><div class="ws-birth-content"></div></details></div><a class="mc-new">＋ 新建</a></div><div class="mc-mode-row"><span class="mc-current-mode"></span><details class="mc-settings"><summary>设置</summary><div class="mc-settings-menu"></div></details></div><p class="mc-status" role="status" hidden></p><a class="mc-edit" hidden>编辑出生资料 ›</a>';
 header.after(panel);const choice=panel.querySelector('select'),message=panel.querySelector('.mc-status'),edit=panel.querySelector('.mc-edit'),newLink=panel.querySelector('.mc-new');
 newLink.href='index.html?mlCreate='+system+'#profiles';
 let activeId=null,activeFacts=null,sequence=0,deferredNatal=null;
 const derivedHashes=singleDerived.map(([id])=>'#'+id);
 window.addEventListener('hashchange',()=>{
   if(!deferredNatal||derivedHashes.includes(location.hash)||document.body.dataset.mcProfile!=='ready')return;
   const {api,input}=deferredNatal;deferredNatal=null;
   try{api.openNatal(input);}catch(error){message.textContent=error.message;message.hidden=false;}
 });
 const stateKey=(system,id)=>'magiclore_single_view_v1_'+system+'_'+id;
 const readView=(system,id)=>{try{return JSON.parse(localStorage.getItem(stateKey(system,id)))||{};}catch{return {};}};
 function rememberView(){
   if(!activeId||old||document.body.dataset.mcProfile!=='ready'&&location.hash!=='#sky')return;
   const transit=document.querySelector('.library-transit-form'),value=name=>transit?.elements.namedItem(name)?.value;
   const state={hash:location.hash,transitDate:value('transitDate'),transitTime:value('transitTime'),transitOffset:value('transitOffset'),
     overlay:document.getElementById('mwTransitView')?.value,data:document.querySelector('.vm-data [aria-selected=true]')?.dataset.data,
     varga:document.querySelector('#selectionPanel [data-varga][aria-pressed=true]')?.dataset.varga,
     bazi:document.querySelector('.bm-tabs [aria-selected=true]')?.textContent,view:document.getElementById('wWheel')?.dataset.westernView};
   localStorage.setItem(stateKey(system,activeId),JSON.stringify(state));
 }
 window.addEventListener('pagehide',rememberView);
 const updateNav=()=>{nav.innerHTML=CHART_SYSTEMS.map(([key,page,label,icon])=>`<a href="${chartURL(key,activeId)}" ${key===system?'aria-current="page"':''}><span>${homeIcon(icon)}</span>${label}</a>`).join('');};
 nav.setAttribute('aria-label','排盘体系');
 const modes=system==='western'?[['report','本命盘'],['transit','行运盘'],['relocation','重置盘']]:system==='vedic'?[['report','本命盘'],['transit','行运盘']]:system==='life'?[['life','生命灵数'],['match','关系合盘']]:[['chart','八字命盘']];
 const pending={};let loading=true;
 mountControls(panel,system,pending);
 if(system==='vedic'){
   const b=document.createElement('button');b.type='button';b.textContent='排盘参数';
   b.onclick=()=>{location.hash='natal';panel.querySelector('details').open=false;};
   panel.querySelector('.mc-settings-menu').append(b);
   iconControl(panel.querySelector('.mc-settings summary'),'settings','印占设置');
 }
 const updateMode=()=>{const hash=location.hash.slice(1),choices=system==='western'?[...modes,...singleDerived]:modes;panel.querySelector('.mc-current-mode').textContent=(hash==='natal'?'排盘参数':choices.find(([key])=>key===hash)?.[1])||modes[0][1];};window.addEventListener('hashchange',updateMode);updateMode();
 const birth=panel.querySelector('.ws-birth'),caption=birth.querySelector('span');
 function profileCaption(person){
   birth.hidden=!person;
   if(!person)return;
   const b=person.birth;
   const text=[b.date.calendar==='lunar'?'农历 '+b.date.value:b.date.value,b.time,b.place.name].filter(Boolean).join(' · ');
   caption.textContent=text||'出生资料待补全';
   caption.title=caption.textContent;
   choice.title=person.name;
   birth.querySelector('summary').setAttribute('aria-label',caption.textContent+'，展开出生资料');
 }
 const refresh=()=>{const selected=choice.value;choice.replaceChildren(new Option('选择档案',''));try{for(const person of listOrderedPeople())choice.append(new Option(person.name,person.id));choice.value=selected;}catch(e){message.textContent=e.message;message.hidden=false;}};refresh();
 const facts=p=>JSON.stringify([p?.birth,system==='bazi'&&p?.sex,system==='western'&&p?.residence]);
 async function apply(id,external=false){if(!external&&id!==activeId)rememberView();deferredNatal=null;const run=++sequence;activeId=id||null;message.hidden=true;edit.hidden=!id;choice.value=id||'';updateNav();document.body.dataset.mcProfile=old&&!id?'ready':'pending';
  if(!id){profileCaption(null);if(!old){message.textContent='选择一份人物档案，或新建出生资料。';message.hidden=false;}return;}
  edit.href='index.html?mlEdit='+encodeURIComponent(id)+'&mlCreate='+system+'#profiles';
  try{
   if(!external){
     selectPerson(id);
     const url=new URL(location.href);url.searchParams.set('mlPerson',id);history.replaceState(null,'',url);
   }
   const person=getPerson(id);
   profileCaption(person);
   activeFacts=facts(person);
   if(loading){message.textContent='正在加载排盘资源…';message.hidden=false;return;}
   await new Promise(resolve=>setTimeout(resolve,0));
   if(run!==sequence)return;
   const api=system==='bazi'?window.magicLoreBazi:window.magiccatAstrology;
   const previous=external?{hash:location.hash}:{...readView(system,id),...pending};
   const derived=system==='western'&&!old&&(derivedHashes.includes(location.hash)?location.hash:derivedHashes.includes(previous.hash)?previous.hash:null);
   if(derived)location.hash=derived;
   const input=chartProfileInput(id,system,api?.getInput?.()||{});
   if(!old){
     const form=document.querySelector('.library-transit-form');
     for(const name of ['transitDate','transitTime','transitOffset'])if(previous[name]&&form?.elements.namedItem(name))form.elements.namedItem(name).value=previous[name];
   }
   if(system==='bazi'){if(!api)throw Error('排盘模块尚未就绪，请重选档案重试。');await api.restore(input);if(run!==sequence)return;}
   else if(system==='life'){document.querySelector('[data-view="life"]')?.click();document.getElementById('birthDate').value=input.date;document.getElementById('birthForm').requestSubmit();if(location.hash!=='#match')location.hash='life';}
   else{if(!api)throw Error('排盘模块尚未就绪，请重选档案重试。');const offsetField=document.getElementById(system==='western'?'wOffset':'timezone'),offsetValue=system==='western'?input.offset:input.timezoneOffset;if(offsetField?.tagName==='SELECT'&&![...offsetField.options].some(o=>o.value===offsetValue))offsetField.append(new Option('UTC'+offsetValue,offsetValue));if(derived){api.restore(input);deferredNatal={api,input};}else if(api.openNatal)api.openNatal(input);else api.restore(input);location.hash=derived||(!old&&['#transit','#relocation','#report'].includes(previous.hash)?previous.hash:'report');window.dispatchEvent(new Event('magiccat-place-restored'));}
   document.body.dataset.mcProfile='ready';updateMode();
   for(const select of document.querySelectorAll('.library-transit-archive select,.relocation-form>label>select'))select.value='';
  }catch(e){if(run!==sequence)return;document.body.dataset.mcProfile='incomplete';message.textContent=e.message;message.hidden=false;}
 }
 choice.onchange=()=>{if(choice.value===activeId&&document.body.dataset.mcProfile==='ready')return;if(!choice.value){selectPerson(null);const url=new URL(location.href);url.searchParams.delete('mlPerson');history.replaceState(null,'',url);}apply(choice.value);};
 function reconcile(){
   refresh();
   if(!activeId)return;
   try{
     const person=getPerson(activeId);
     if(!person||person.deletedAt){
       selectPerson(null);
       const url=new URL(location.href);url.searchParams.delete('mlPerson');history.replaceState(null,'',url);
       apply('',true);
     }else if(facts(person)!==activeFacts)apply(activeId,true);else profileCaption(person);
   }catch(e){message.textContent=e.message;message.hidden=false;}
 }
 watchPeople(reconcile,[PROFILE_ORDER_KEY]);
 window.addEventListener('pageshow',event=>{if(event.persisted)reconcile();});
 window.addEventListener('focus',refresh);
 let initial=new URLSearchParams(location.search).get('mlPerson');if(!initial&&!old){try{initial=getSelectedPerson()?.id;}catch{}}
 if(!old&&!initial&&(system==='western'||system==='vedic')&&!location.hash)location.hash='report';
 await apply(initial||'');
 const birthFallback=document.createElement('p');
 birthFallback.className='ws-birth-fallback';
 birthFallback.textContent='出生资料可在「编辑」中查看和修改。';
 birth.querySelector('.ws-birth-content').append(birthFallback);
 document.body.dataset.mlShell='true';
 document.querySelector('.ml-startup')?.remove();
 await ready;
 loading=false;
 const previous=!old&&activeId?{...readView(system,activeId),...pending}:null;
 if(activeId)await apply(activeId);
 for(const key of Object.keys(pending))delete pending[key];
 return previous;
}
