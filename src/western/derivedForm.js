import {loadSolarTable} from './solarTable.js';
import {advancedFields,mountTimeControls,resolveTarget as resolve,wallFields} from './timeStepper.js';
import {showSingle,showPair} from './derivedView.js';
import {singleDerived} from '../../chart-navigation.js';

export function mountPair(host,spec,a,b,view){
  host.replaceChildren();
  if(!spec.rate){showPair(host,spec,a,b,undefined,view.onTables);return;}
  const section=document.createElement('section'),form=document.createElement('form'),out=document.createElement('section');
  section.className='derived-page';form.className='ws-targets';out.className='derived-result';section.append(form,out);host.append(section);
  const now=wallFields(new Date(),'UTC');
  for(const [name,title,type] of [['date',spec.rate==='transit'?'行运日期（UTC）':'推运目标日期（UTC）','date'],['time','目标时间（UTC）','time']]){
    const label=document.createElement('label'),input=document.createElement('input');
    label.textContent=title;Object.assign(input,{type,name,required:true,value:view.fields?.[name]??now[name]});
    if(type==='time')input.step='1';
    label.append(input);form.append(label);
  }
  const submit=document.createElement('button');submit.textContent='计算'+spec.label;form.append(submit);
  function remember(){view.save(Object.fromEntries(new FormData(form)));}
  function calculate(){
    out.replaceChildren();view.onTables?.(null);
    try{
      const fields=Object.fromEntries(new FormData(form));
      showPair(out,spec,a,b,resolve({...fields,zone:'+00:00'}),view.onTables);
      for(const [i,d] of [...out.querySelectorAll('details')].entries())d.open=!!view.tables()?.[i];
    }catch(e){out.textContent=e.message;}
  }
  form.oninput=()=>{remember();out.replaceChildren();view.onTables?.(null);};
  form.onsubmit=e=>{e.preventDefault();remember();calculate();};
  mountTimeControls(form,{
    kind:spec.rate,read:()=>({...Object.fromEntries(new FormData(form)),zone:'+00:00'}),
    write:fields=>{form.elements.date.value=fields.date;form.elements.time.value=fields.time;},
    dirty:()=>form.oninput(),commit:()=>form.requestSubmit(),error:message=>{out.textContent=message;view.onTables?.(null);}
  });
  if(form.checkValidity()){remember();calculate();}
}
export function mountSingle(host,kind,person,birthInput){
  const key='magiclore_derived_v1_'+(person?.id||'standalone')+'_'+kind;
  let saved={};try{saved=JSON.parse(localStorage.getItem(key))||{};}catch{}
  const facts=person?.birth,zone=facts?.zone.iana||facts?.zone.fixedOffset||'UTC';
  const clock=wallFields(new Date(),zone);
  const defaults={...clock,year:clock.date.slice(0,4),place:facts?.place.name||'',latitude:facts?.place.latitude??'',longitude:facts?.place.longitude??'',zone,fold:''};
  const values={...defaults,...saved.fields},isReturn=kind==='solar',usesPlace=['sky','solar','lunar'].includes(kind);
  host.replaceChildren();
  const heading=document.createElement('h2');heading.textContent=singleDerived.find(([id])=>id===kind)[1];
  const form=document.createElement('form'),out=document.createElement('section');out.className='derived-result';
  const desc=document.createElement('p');desc.textContent=usesPlace?(facts?.place.name?'地点初值取自当前档案出生地，可修改地名、坐标和时区。':'请指定地点、坐标和时区。'):'按目标时区输入日期；推运宫位采用出生地点。';
  host.append(heading,desc,form,out);
  function field(name,label,type,attrs={}){
    const wrap=document.createElement('label'),input=document.createElement('input');
    wrap.textContent=label;Object.assign(input,{name,type,value:values[name],required:true},attrs);
    wrap.append(input);form.append(wrap);
  }
  const fixed=['twelfth','thirteenth','harmonic12','harmonic13','draconic'].includes(kind);
  const lord=['profection','firdaria'].includes(kind);
  if(fixed||lord)desc.textContent='以当前档案的回归黄道本命盘为基准。';
  if(['draconic','firdaria'].includes(kind)){
    const wrap=document.createElement('label'),select=document.createElement('select');
    select.name='nodeType';wrap.textContent='北交点基准';
    for(const [value,name] of [['mean','平均交点'],['true','近似真交点'],['osculating','瞬时交点（近似）']])select.append(new Option(name,value));
    select.value=values.nodeType||window.magiccatAstrology.getInput().nodeType||'mean';wrap.append(select);form.append(wrap);
  }
  if(!fixed){
    if(isReturn)field('year','返照周年（出生地日期）','number',{min:'1800',max:'2100'});
    else{field('date',kind==='lunar'?'搜索起始日期（取下次月返）':'目标日期','date');field('time','当地时间','time',{step:'1'});}
    if(usesPlace){field('place',kind==='sky'?'天象地点':'返照地','text');field('latitude','纬度（北为正）','number',{min:'-89',max:'89',step:'any'});field('longitude','经度（东为正）','number',{min:'-180',max:'180',step:'any'});}
    field('zone',isReturn?'返照地时区':'目标时区','text',{placeholder:'Asia/Shanghai 或 +08:00'});
    if(!isReturn)field('fold','重复时刻偏移（如适用）','text',{required:false,placeholder:'例如 -05:00'});
  }
  if(!fixed||form.elements.nodeType){
    const submit=document.createElement('button');submit.textContent='计算'+heading.textContent;form.append(submit);
  }else form.hidden=true;
  function save(){try{localStorage.setItem(key,JSON.stringify(saved));}catch{desc.textContent='页面设置未能保存，本次仍可计算。';}}
  function remember(){saved.fields=Object.fromEntries(new FormData(form));save();}
  let revision=0,returnUtc=null,previousLimit=null,advanced;
  async function calculate(){
    const ticket=++revision;
    remember();out.replaceChildren();
    try{
      const f=saved.fields,place={place:f.place?.trim(),latitude:f.latitude,longitude:f.longitude};
      if(usesPlace&&!place.place)throw Error('请填写地点和坐标。');
      if(isReturn){if(!f.zone.trim())throw Error('请填写返照地时区。');wallFields(new Date(),f.zone.trim());}
      const input=birthInput();
      if(f.nodeType)input.nodeType=f.nodeType;
      let solarLongitude;
      if(isReturn){
        out.textContent='正在校验日返太阳星历…';
        try{solarLongitude=await loadSolarTable();}
        catch{
          if(ticket!==revision||!out.isConnected)return;
          out.textContent=!globalThis.crypto?.subtle?'当前环境不支持星历校验，请改用 HTTPS 或本地预览。':'日返太阳表未能加载或校验失败。请联网重试，本地预览请检查资源文件。';
          const retry=document.createElement('button');
          retry.textContent='重试';retry.type='button';retry.onclick=calculate;out.append(retry);
          return;
        }
        if(ticket!==revision||!out.isConnected)return;
        out.replaceChildren();
      }
      returnUtc=showSingle(out,kind,input,{solarLongitude,place,year:f.year,instant:isReturn||fixed?null:resolve(f),localTime:d=>Object.values(wallFields(d,f.zone.trim())).join(' ')+' '+f.zone});
      if(previousLimit!==null && Date.parse(returnUtc)>=previousLimit-10)throw Error('前一次月返超出星历范围。');
      for(const [i,detail] of [...out.querySelectorAll('details')].entries())if(saved.open?.[i]!==undefined)detail.open=!!saved.open[i];
    }catch(e){returnUtc=null;if(advanced)advanced.open=true;out.textContent=e.message;}
  }
  if(usesPlace){
    const find=document.createElement('button'),choices=document.createElement('select');
    find.type='button';find.textContent='按地名查坐标';choices.hidden=true;choices.setAttribute('aria-label','地点库搜索结果');
    form.append(find,choices);
    find.onclick=async()=>{
      try{
        const query=form.elements.place.value.trim();if(!query)throw Error('请先输入省、市或区县名称。');
        find.disabled=true;
        const rows=await window.magicLoreLoadPlaces();
        const matches=rows.filter(r=>r.path.includes(query)&&r.lat!=null&&r.lng!=null).slice(0,40);
        choices.replaceChildren(new Option('请选择地点',''),...matches.map(r=>new Option(r.path,r.id)));
        choices.hidden=!matches.length;
        if(!matches.length)throw Error('未找到匹配地点，可手工输入经纬度。');
        choices.onchange=()=>{
          const r=matches.find(r=>r.id===choices.value);if(!r)return;
          Object.assign(form.elements.place,{value:r.path});form.elements.latitude.value=r.lat;form.elements.longitude.value=r.lng;
          form.elements.zone.value=({'71':'Asia/Taipei','81':'Asia/Hong_Kong','82':'Asia/Macau'})[r.id.slice(0,2)]||'Asia/Shanghai';
          if(form.elements.fold)form.elements.fold.value='';
          choices.hidden=true;revision++;remember();out.replaceChildren();
        };
      }catch(e){out.textContent=e.message;}finally{find.disabled=false;}
    };
  }
  if(!fixed){
    advanced=advancedFields(form,['zone','fold','latitude','longitude'].map(name=>form.elements[name]?.closest('label')));
    const summary=advanced.querySelector('summary');
    function updateSummary(){summary.textContent='时区与参数 · '+form.elements.zone.value;}
    updateSummary();form.addEventListener('input',updateSummary);
    mountTimeControls(form,{
      kind,read:()=>({...Object.fromEntries(new FormData(form)),birthZone:zone}),
      write:fields=>{for(const [name,value] of Object.entries(fields))if(form.elements[name])form.elements[name].value=value;},
      dirty:next=>{form.oninput();previousLimit=next.previousLimit??null;},commit:()=>form.requestSubmit(),lunarRoot:()=>returnUtc,
      error:message=>{revision++;advanced.open=true;out.textContent=message;}
    });
  }
  form.oninput=()=>{
    returnUtc=null;previousLimit=null;revision++;
    if(kind==='firdaria')delete saved.open;
    remember();out.replaceChildren();
  };
  form.onsubmit=e=>{e.preventDefault();calculate();};
  out.addEventListener('toggle',e=>{if(out.isConnected&&out.contains(e.target)){saved.open=[...out.querySelectorAll('details')].map(d=>d.open);save();}},true);
  if(form.checkValidity())calculate();
}
