import {eventEntry} from './src/western/events/entry.js';
import {transitAspectOrbs} from './src/western/aspectOrbs.js';
import {advancedFields,fromInstant,mountTimeControls,resolveTarget} from './src/western/timeStepper.js';
import {iconControl} from './workspace-controls.js';
import {resolveWallTime} from './profile-time.js';
import {loadDerived} from './derived-loader.js';
import {chartProfileInput} from './chart-profile.js';
import {getPerson} from './person-store.js';
import {singleDerived} from './chart-navigation.js';
import {DEFAULT_ASPECT_ORBS} from './src/western/aspectOrbs.js';
// Presentation only: reuse existing controls, chart SVG and calculation output.
export function installWesternMobile(){
 if(!document.body.dataset.librarySystem||document.body.dataset.librarySystem!=='western')return;
 const context=document.querySelector('.mc-context');
 const extra=singleDerived.map(([id])=>id);
 const derived=document.createElement('section');derived.className='derived-page';derived.hidden=true;context.after(derived);
 let mountKey='',serial=0,lastDisplay=localStorage.getItem('magiclore_wheel_v1');
 async function openDerived(){
   const kind=location.hash.slice(1),active=extra.includes(kind);
   derived.hidden=!active;document.body.classList.toggle('derived-active',active);
   const id=context.querySelector('select').value;
   if(!active){
     serial++;mountKey='';
     const current=localStorage.getItem('magiclore_wheel_v1');
     if(current!==lastDisplay)window.magiccatAstrology.redraw();
     lastDisplay=current;return;
   }
   const person=id?getPerson(id):null,signature=JSON.stringify([kind,id,person?.revision]);
   if(signature===mountKey)return;
   mountKey=signature;const run=++serial;
   derived.textContent='正在加载…';
   try{
     const api=await loadDerived();if(run!==serial)return;
     api.mountSingle(derived,kind,person,()=>{
       const {system,nodeType,astrologyMode,aspectOrbs}=window.magiccatAstrology.getInput();
       const settings={system,nodeType,astrologyMode,aspectOrbs};
       return kind==='sky'?settings:chartProfileInput(id,'western',settings);
     });
   }catch(e){mountKey='';derived.textContent=e.message;const retry=document.createElement('button');retry.textContent='重试';retry.onclick=openDerived;derived.append(retry);}
 }
 window.addEventListener('hashchange',openDerived);context.querySelector('select').addEventListener('change',openDerived);
 window.addEventListener('magiccat-place-restored',()=>queueMicrotask(openDerived));openDerived();

 const main=document.querySelector('body>main'),hero=main?.querySelector(':scope>.hero');if(hero)hero.hidden=true;
 const result=document.getElementById('wResult'),section=result?.querySelector(':scope>.section'),wheel=document.getElementById('wWheel'),summary=document.getElementById('wSummary');
 if(!section||!wheel||!summary)return;
 section.classList.add('mw-chart-section');section.querySelector(':scope>h2')?.setAttribute('hidden','');
 const birth=context.querySelector('.ws-birth-content');birth.append(summary);
 const layout=wheel.parentElement,aside=layout.querySelector('.selection-panel');
 if(aside){const settings=document.createElement('details');settings.className='mw-chart-settings';const heading=document.createElement('summary');heading.textContent='设置';aside.before(settings);settings.append(heading,aside);
  const tools=document.createElement('div');tools.className='mw-chart-tools';const mode=aside.querySelector('.western-mode');if(mode)tools.append(mode);const parameters=document.createElement('button');parameters.type='button';parameters.className='mw-parameters';iconControl(parameters,'settings','星盘设置');parameters.onclick=()=>{settings.open=!settings.open;parameters.setAttribute('aria-expanded',String(settings.open));if(settings.open)settings.scrollIntoView({block:'nearest'});};parameters.setAttribute('aria-expanded','false');settings.addEventListener('toggle',()=>parameters.setAttribute('aria-expanded',String(settings.open)));const viewSwitch=document.createElement('button');viewSwitch.type='button';viewSwitch.className='mw-view-switch';viewSwitch.setAttribute('aria-label','切换命盘视图');let dataVisible=false;const syncView=()=>{const classical=document.getElementById('wClassical').getAttribute('aria-pressed')==='true';viewSwitch.textContent=dataVisible?'星盘':classical?'行星状态表':'相位矩阵';viewSwitch.setAttribute('aria-pressed',String(dataVisible));};viewSwitch.onclick=()=>{dataVisible=!dataVisible;window.magiccatAstrology.setView(dataVisible?'data':'wheel');syncView();};tools.append(viewSwitch,parameters);context.append(tools);syncView();new MutationObserver(syncView).observe(document.getElementById('wClassical'),{attributes:true,attributeFilter:['aria-pressed']});
  // Keep engine-owned output nodes available, but settings contain only calculation choices.
  aside.hidden=true;aside.style.setProperty('display','none','important');
  const panel=document.createElement('div');panel.className='mw-preferences';settings.append(panel);
  const system=document.getElementById('wSystem'),systemLabel=document.createElement('label');systemLabel.textContent='分宫制';systemLabel.append(system);panel.append(systemLabel);
  const api=window.magiccatAstrology,initial=api.getInput(),node=document.getElementById('wNode');
  const zodiac=document.createElement('select');zodiac.id='wZodiac';
  zodiac.append(new Option('回归黄道','tropical'),new Option('恒星黄道 · Lahiri','lahiri'),new Option('恒星黄道 · Pushya-paksha','pushya_paksha'));
  zodiac.value=initial.zodiac;
  for(const [title,control] of [['黄道与岁差',zodiac],['月交点',node]]){
    const label=document.createElement('label');label.textContent=title;label.append(control);panel.append(label);
    control.addEventListener('change',refreshPreferences);
  }
  const title=document.createElement('h4');title.textContent='相位类型与容许度';panel.append(title);const grid=document.createElement('div');grid.className='mw-orb-grid';panel.append(grid);
  function refreshPreferences(){try{const api=window.magiccatAstrology;api.openNatal(api.getInput());api.saveSettings();if(location.hash==='#transit')document.querySelector('.library-transit-form').requestSubmit();if(location.hash==='#relocation'&&document.querySelector('.relocation-output svg'))document.querySelector('.relocation-form').requestSubmit();document.querySelector('.mw-preference-error')?.remove();}catch(error){let message=panel.querySelector('.mw-preference-error');if(!message){message=document.createElement('p');message.className='mw-preference-error';message.setAttribute('role','alert');panel.append(message);}message.textContent=error.message;}}
  system.addEventListener('change',e=>{e.stopImmediatePropagation();refreshPreferences();},true);
  const saved=initial.aspectOrbs||{};
  for(const [angle,name]of [[0,'合相'],[60,'六合'],[90,'刑相'],[120,'拱相'],[180,'对冲']]){const label=document.createElement('label'),caption=document.createElement('span'),check=document.createElement('input');check.type='checkbox';check.dataset.westernAngle=angle;check.checked=!initial.disabledAspects.includes(angle);check.onchange=refreshPreferences;caption.append(check,name);label.append(caption);const select=document.createElement('select');select.setAttribute('aria-label',name+'容许度');select.dataset.westernOrb=angle;select.dataset.defaultOrb=DEFAULT_ASPECT_ORBS[angle];for(let n=0;n<=15;n+=.5)select.append(new Option(n+'°',String(n)));select.value=String(saved[angle]??DEFAULT_ASPECT_ORBS[angle]);select.onchange=refreshPreferences;grid.append(label);label.append(select);}
  const transitLabel=document.createElement('label');transitLabel.textContent='行运相位';const transitOrb=document.createElement('select');transitOrb.id='mwTransitOrb';transitOrb.setAttribute('aria-label','行运相位容许度');for(let n=0;n<=15;n+=.5)transitOrb.append(new Option(n+'°',String(n)));transitOrb.value=String(initial.transitOrb??3);transitOrb.onchange=refreshPreferences;transitLabel.append(transitOrb);grid.append(transitLabel);
  const reset=document.createElement('button');reset.type='button';reset.textContent='恢复默认容许度';reset.onclick=()=>{for(const box of grid.querySelectorAll('input'))box.checked=true;for(const select of grid.querySelectorAll('select'))select.value=select.dataset.defaultOrb||'3';refreshPreferences();};panel.append(reset);
  const display=document.createElement('div');panel.append(display);
  function choices(){
    display.replaceChildren();
    api.mountDisplay(display,()=>{lastDisplay=localStorage.getItem('magiclore_wheel_v1');api.redraw();},{points:location.hash!=='#transit',motion:true,classical:api.getInput().astrologyMode==='classical'});
  }
  settings.addEventListener('toggle',()=>{if(settings.open)choices();});
  new MutationObserver(()=>{if(settings.open)choices();}).observe(document.getElementById('wClassical'),{attributes:true,attributeFilter:['aria-pressed']});
  const hosts=new Map();for(const selector of ['.mw-transit-page','.library-relocation-page']){const page=selector==='.mw-transit-page'?document.querySelector('.library-transit-form')?.closest('section'):document.querySelector(selector);if(!page)continue;const host=document.createElement('div');host.className='mw-secondary-settings';const anchor=page.querySelector('.mw-time-step,.relocation-form')||page.querySelector('form');anchor.after(host);hosts.set(selector,host);}
  const locateSettings=()=>{tools.hidden=extra.includes(location.hash.slice(1));const isTransit=location.hash==='#transit',selector=isTransit?'.mw-transit-page':location.hash==='#relocation'?'.library-relocation-page':null,host=hosts.get(selector),viewBar=document.querySelector('.mw-transit-view'),transitView=document.getElementById('mwTransitView');
   transitLabel.hidden=!isTransit;transitLabel.style.display=isTransit?'':'none';choices();
   if(isTransit&&host){host.append(tools,settings);if(transitView)tools.insertBefore(transitView,parameters);}else{context.append(tools);if(transitView&&viewBar)viewBar.querySelector('label').append(transitView);if(host)host.append(parameters,settings);else{tools.append(parameters);tools.after(settings);}}
   for(const [id,label] of [['wModern','现代'],['wClassical','古典']])document.getElementById(id).textContent=label;
  };
  // Secondary pages are decorated below, after their existing forms have been found.
  queueMicrotask(locateSettings);window.addEventListener('hashchange',locateSettings);


 }
 const adjustWheel=()=>{const svg=wheel.querySelector('svg');if(svg)svg.setAttribute('viewBox','-9 -9 638 638');};adjustWheel();new MutationObserver(adjustWheel).observe(wheel,{childList:true});
 function reading(){const content=document.getElementById('wInterpretation');if(content&&!content.closest('.mw-reading')){const details=document.createElement('details');details.className='mw-reading';const label=document.createElement('summary');label.textContent='命盘解析';content.before(details);details.append(label,content);}}
 reading();new MutationObserver(reading).observe(result,{childList:true});
 installSecondaryCharts();
}

// Keep the engine-owned forms and handlers; change only their presentation.
function installSecondaryCharts(){
 const transitForm=document.querySelector('.library-transit-form'),relocation=document.querySelector('.library-relocation-page');
 const fold=(node,label)=>{if(!node||node.closest('.mw-secondary-details'))return;const d=document.createElement('details');d.className='mw-secondary-details';const title=document.createElement('summary');title.textContent=label;node.before(d);d.append(title,node);return d;};
 const outputs=[document.querySelector('.library-transit-output'),relocation?.querySelector('.relocation-output')].filter(Boolean);
 for(const output of outputs){
  const decorate=()=>{const charts=output.querySelector('.library-transit-charts');if(!charts||charts.dataset.mobile)return;charts.dataset.mobile='true';
   // Both original generators emit natal first and the requested chart second.
   if(charts.children.length===2)charts.firstElementChild.remove();
   charts.querySelector('h2')?.remove();const svg=charts.querySelector('svg');if(svg)svg.setAttribute('viewBox','-9 -9 638 638');
   for(const node of [...output.children]){if(node===charts)continue;if(node.tagName==='TABLE'||node.tagName==='P'||node.classList.contains('table-scroll')){node.remove();continue;}const details=fold(node,'详细解读');if(details)output.append(details);}
  };decorate();new MutationObserver(decorate).observe(output,{childList:true});
 }
 if(transitForm){const page=transitForm.closest('section');page.classList.add('mw-transit-page');
  const viewBar=document.createElement('div');viewBar.className='mw-transit-view';viewBar.innerHTML='<label>显示<select id="mwTransitView" aria-label="行运显示方式"><option value="overlay">行运叠本命</option><option value="standalone">独立行运</option></select></label><span>内圈本命 · 外圈行运</span>';transitForm.before(viewBar);const view=viewBar.querySelector('select');view.onchange=()=>{viewBar.querySelector('span').textContent=view.value==='overlay'?'内圈本命 · 外圈行运':'行运时刻独立宫位';if(transitForm.checkValidity())transitForm.requestSubmit();};

  const offset=transitForm.querySelector('[name=transitOffset]').closest('label');offset.hidden=false;
  const zoneLabel=document.createElement('label'),zone=document.createElement('input');
  zoneLabel.textContent='地区时区（可选）';zone.name='transitZone';zone.placeholder='例如 America/New_York';
  zoneLabel.append(zone);offset.before(zoneLabel);
  const fields=transitForm.elements,zoneKey=()=> 'magiclore_transit_zone_v1_'+(new URLSearchParams(location.search).get('mlPerson')||'');
  const restoreZone=()=>{zone.value=localStorage.getItem(zoneKey())||'';};restoreZone();
  window.addEventListener('magiccat-place-restored',restoreZone);zone.onchange=()=>localStorage.setItem(zoneKey(),zone.value.trim());
  const foldLabel=document.createElement('label'),foldChoice=document.createElement('select');
  foldLabel.textContent='重复时刻';foldLabel.append(foldChoice);foldLabel.hidden=true;zoneLabel.after(foldLabel);
  let foldKey='';
  function restoreFold(){
    foldKey='';foldChoice.replaceChildren();foldLabel.hidden=true;
    try{
      const saved=JSON.parse(sessionStorage.getItem(zoneKey()+'_fold')||'null');
      if(saved && saved.key===[zone.value.trim(),fields.transitDate.value,fields.transitTime.value].join('|')){
        foldKey=saved.key;foldChoice.add(new Option(saved.offset,saved.offset));
      }
    }catch{}
  }
  restoreFold();
  transitForm.addEventListener('submit',event=>{
    try{
      const iana=zone.value.trim();
      if(!iana){resolveTarget({date:fields.transitDate.value,time:fields.transitTime.value,zone:fields.transitOffset.value});foldLabel.hidden=true;foldKey='';refreshSummary();return;}
      const date=fields.transitDate.value,time=fields.transitTime.value;
      const signature=[iana,date,time].join('|');
      const resolved=resolveWallTime(date,time,{iana,offsetChoice:foldKey===signature?foldChoice.value:null});
      if(resolved.status==='ambiguous'){
        foldKey=signature;foldChoice.replaceChildren(new Option('请选择',''),...resolved.candidates.map(c=>new Option(c.offset,c.offset)));
        foldLabel.hidden=false;throw Error('当地时刻重复，请选择相应偏移。');
      }
      if(!resolved.utc)throw Error('该当地时刻不存在或偏移冲突，请核对。');
      resolveTarget({...readTime(),fold:resolved.offset});foldLabel.hidden=resolved.candidates.length<2;
      if(!foldLabel.hidden){
        foldChoice.replaceChildren(...resolved.candidates.map(c=>new Option(c.offset,c.offset)));
        foldChoice.value=resolved.offset;
        try{sessionStorage.setItem(zoneKey()+'_fold',JSON.stringify({key:signature,offset:resolved.offset}));}catch{}
      }
      fields.transitOffset.value=resolved.offset;refreshSummary();
    }catch(error){
      advanced.open=true;event.preventDefault();event.stopImmediatePropagation();page.querySelector('.library-transit-output').replaceChildren();
      const status=page.querySelector('.library-transit-status');status.textContent=error.message;status.hidden=false;
    }
  },true);
  const submit=transitForm.querySelector('[type=submit]');submit.textContent='更新';
  const step=document.createElement('div');step.className='mw-time-step';transitForm.before(step);step.append(transitForm);
  const advanced=advancedFields(transitForm,[zoneLabel,offset,foldLabel]);
  function refreshSummary(){advanced.querySelector('summary').textContent='时区 · '+[zone.value,fields.transitOffset.value].filter(Boolean).join(' ');}
  function readTime(){return {date:fields.transitDate.value,time:fields.transitTime.value,zone:zone.value.trim()||fields.transitOffset.value,fold:foldKey===[zone.value.trim(),fields.transitDate.value,fields.transitTime.value].join('|')?foldChoice.value:''};}
  function pending(){page.querySelector('.library-transit-output').replaceChildren();status.textContent='时间已编辑，等待更新';status.hidden=false;}
  function writeTime(next){
      fields.transitDate.value=next.date;fields.transitTime.value=next.time;
      foldKey='';foldChoice.replaceChildren();
      if(next.fold && zone.value.trim()){
        foldKey=[zone.value.trim(),next.date,next.time].join('|');
        for(const c of resolveWallTime(next.date,next.time,{iana:zone.value.trim()}).candidates)foldChoice.add(new Option(c.offset,c.offset));
        foldChoice.value=next.fold;
      }
    }
  const reset=mountTimeControls(transitForm,{
    kind:'transit',read:readTime,context:()=>[location.hash,zoneKey()].join('|'),
    write:writeTime,dirty:pending,commit:()=>transitForm.requestSubmit(),error:message=>{pending();status.textContent=message;advanced.open=true;}
  });
  const closeEvents=eventEntry(step,()=>{
    const input=window.magiccatTransitInput(),fields=readTime();
    if(view.value!=='overlay'||input.zodiac && input.zodiac!=='tropical')throw Error('事件搜索适用于回归黄道行运叠本命。');
    return {identity:[zoneKey(),input],label:'行运层 → 当前档案本命层',time:+resolveTarget(fields),zone:fields.zone,
      modern:input.astrologyMode!=='classical',targets:window.magiccatAstrology.eventTargets(input),orbs:transitAspectOrbs(input)};
  },ms=>{reset();writeTime(fromInstant(new Date(ms),readTime().zone));transitForm.requestSubmit();});
  window.addEventListener('hashchange',closeEvents);
  window.addEventListener('magiccat-place-restored',closeEvents);
  view.addEventListener('change',closeEvents);
  refreshSummary();
  window.addEventListener('magiccat-place-restored',()=>{reset();restoreFold();refreshSummary();});
  window.addEventListener('hashchange',reset);
  transitForm.addEventListener('input',e=>{if(e.target.name)pending();});
  transitForm.addEventListener('change',e=>{if(e.target.name||e.target===foldChoice){if(transitForm.checkValidity())transitForm.requestSubmit();}});
  const status=page.querySelector('.library-transit-status');status.hidden=true;page.querySelector('.library-transit-output').after(status);new MutationObserver(()=>{status.hidden=!!page.querySelector('.library-transit-output svg')||!status.textContent;}).observe(status,{childList:true});
  for(const node of [...page.children])if(node.matches('.wealth-curves'))fold(node,node.querySelector('h2')?.textContent||'更多工具');
  let finance;
  function loadFinance(){
    if(location.hash!=='#transit'||finance)return;
    const node=document.createElement('script');finance=node;
    node.src='finance_windows_ui.js?v=m085';
    node.onload=()=>{
      const section=page.querySelector('.finance-scan');
      if(section)fold(section,section.querySelector('h2')?.textContent||'更多工具');
    };
    node.onerror=()=>{
      finance=null;node.remove();
      const retry=document.createElement('button');retry.type='button';retry.className='quiet-btn';
      retry.textContent='财务主题窗口加载失败，点击重试';retry.onclick=()=>{retry.remove();loadFinance();};page.append(retry);
    };
    document.head.append(node);
  }
  window.addEventListener('hashchange',loadFinance);loadFinance();
 }
 if(relocation){const form=relocation.querySelector('.relocation-form');form.querySelector('[type=submit]').textContent='更新命盘';const compare=form.querySelector('.relocation-compare');const compareDetails=fold(compare,'城市对比');relocation.append(compareDetails);const status=relocation.querySelector('.relocation-status');status.hidden=true;relocation.querySelector('.relocation-output').after(status);new MutationObserver(()=>{status.hidden=!!relocation.querySelector('.relocation-output svg')||!status.textContent;}).observe(status,{childList:true});fold(relocation.querySelector('.relocation-comparisons'),'城市对比结果');
  const destination=form.querySelector('.relocation-destination');destination.classList.add('mw-destination');
  destination.querySelector('.residence-picker>.note')?.remove();const actions=destination.querySelector('.compact-place-actions');if(actions){actions.append(form.querySelector('[type=submit]'));const manual=actions.querySelector('.quiet-btn');if(manual&&manual.type!=='submit')manual.textContent='自定义';}
 }
 const enter=()=>{if(document.body.dataset.mcProfile!=='ready')return;if(location.hash==='#transit'&&transitForm?.checkValidity())transitForm.requestSubmit();
  if(location.hash==='#relocation'&&relocation){const fields=relocation.querySelector('.residence-coordinates');if([...fields.querySelectorAll('input')].every(x=>x.value!==''))relocation.querySelector('form').requestSubmit();}};
 window.addEventListener('hashchange',enter);enter();
}
