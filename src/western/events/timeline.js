import {available,slowBands,eventKinds} from './availability.js';
import {tropicalLongitude,isRetrograde} from '../../vedic/astronomy.js';
import {wallFields} from '../timeStepper.js';
import {minorNames} from '../minorBridge.js';
import {displayOptions} from '../wheelSettings.js';

const names={...minorNames,Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星',MC:'天顶'};
const signs='白羊 金牛 双子 巨蟹 狮子 处女 天秤 天蝎 射手 摩羯 水瓶 双鱼'.split(' ');
const titles={enter:'进入容许度',exact:'精确相位',touch:'擦触容许度边界',leave:'离开容许度',station:'模型驻点（局部极值）',turn:'盘面顺逆转换',ingress:'入座'};
const DAY=86400000;
const arc=value=>(value%360+540)%360-180;
function viewState(event,instant,query){
  const date=new Date(instant);
  const longitude=event.viewLongitudes?event.viewLongitudes[(instant-Math.floor(event.t/1000)*1000)/1000]:tropicalLongitude(event.body,date);
  if(event.target){
    const separation=Math.abs(arc(longitude-query.target.longitude));
    const inside=Math.abs(separation-event.angle)<=event.orb;
    const value=separation>0 && separation<1e-8?separation.toExponential(2):separation.toFixed(8);
    return '角距 '+value+'° · '+(inside?'在容许度内':'在容许度外');
  }
  if(event.kind==='ingress')return signs[Math.floor(longitude/30)]+'座 · 黄经 '+longitude.toFixed(8)+'°';
  const velocity=arc(tropicalLongitude(event.body,new Date(instant+60000))-tropicalLongitude(event.body,new Date(instant-60000)))*720;
  return '盘面'+(isRetrograde(event.body,date)?'逆行':'顺行')+' · 一分钟差分速度 '+velocity.toFixed(8)+'°/日';
}
// Show the actual numeric offset alongside the zone, including both DST folds.
function zoneLabel(zone,date,time,ms){
  if(zone==='UTC'||zone.startsWith('+')||zone.startsWith('-'))return zone;
  const delta=Math.round((Date.parse(date+'T'+time+'Z')-Math.floor(ms/1000)*1000)/60000);
  const abs=Math.abs(delta),pad=n=>String(n).padStart(2,'0');
  return zone+' UTC'+(delta>=0?'+':'−')+pad(Math.floor(abs/60))+':'+pad(abs%60);
}
function node(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n;}
function button(text,action){const n=node('button',text);n.type='button';n.onclick=action;return n;}
export function mount(host,context,openChart){
  const scene=context();
  host.replaceChildren(node('p',scene.label+' · 地心回归黄道'));
  if(location.protocol==='file:'){host.append(node('p','事件搜索需要 Web Worker，请使用本地 HTTP 预览或已缓存的网页。'));return;}
  const filters=node('div'),status=node('p'),list=node('ol'),pages=node('div');
  filters.className='event-filters';status.setAttribute('role','status');
  function field(title,input){const label=node('label',title);label.append(input);filters.append(label);return input;}
  function select(title,options,initial){
    const n=node('select');for(const [key,name] of options)n.add(new Option(name,key));
    if(initial)n.value=initial;return field(title,n);
  }
  function date(label,t){const n=node('input');n.type='date';n.min='1800-01-02';n.max='2100-12-31';n.value=new Date(t).toISOString().slice(0,10);return field(label,n);}
  const start=date('开始日期 UTC',scene.time),end=date('结束日期 UTC（不含）',scene.time+30*DAY);
  const mode=select('搜索模式',[['regular','常规事件']]);
  mode.parentElement.classList.add('event-mode');
  if(scene.modern)mode.add(new Option('慢行星候选时段（2000–2049）','candidate'));
  function enabledMinor(s){
    if(!s.modern)return [];
    const show=displayOptions();
    return Object.keys(minorNames).filter(id=>show[id]===true);
  }
  const initialMinor=enabledMinor(scene);
  if(initialMinor.length)mode.add(new Option('已显示特殊天体入座（2000–2049）','minor'));
  const moving=select('行运星体',Object.entries(names).filter(([id])=>available[id]),'Mercury');
  const target=select('基准星体',scene.targets.map(p=>[p.name,names[p.name]]));
  const aspect=select('相位',[['all','所有已启用相位'],...Object.keys(scene.orbs).filter(a=>scene.orbs[a]>=0).map(a=>[a,a+'°'])]);
  const category=select('事件类别',[['all','全部'],['aspect','相位窗口'],['ingress','入座'],['station','驻点与顺逆转换']]);
  function updateKinds(){
    const kinds=eventKinds(mode.value,moving.value);
    for(const opt of category.options)opt.disabled=opt.value!=='all'&&!kinds.includes(opt.value);
    if(category.selectedOptions[0]?.disabled)category.value='all';
    const usesAspects=kinds.includes('aspect') && ['all','aspect'].includes(category.value);
    target.disabled=aspect.disabled=!usesAspects;
  }
  moving.onchange=category.onchange=updateKinds;updateKinds();
  mode.onchange=()=>{
    const candidate=mode.value==='candidate';
    const minor=mode.value==='minor';
    const ids=minor?initialMinor:Object.keys(candidate?slowBands:available);
    moving.replaceChildren(...ids.map(id=>new Option(names[id]||minorNames[id],id)));
    if(candidate)moving.add(new Option('五颗慢行星联合查询','group'));
    else if(!minor)moving.value='Mercury';
    updateKinds();
  };
  const note=node('details');note.append(node('summary','范围与精度'),node('p','查询以 UTC 日界分段，结果按查看时区显示。普通行星采用 Astronomy Engine 地心视黄经。模型驻点用前后 1 分钟速度差分，盘面顺逆转换沿用前后 6 小时差分。容许度边界共用时分别保留各相位记录，关系盘矩阵单格按原有顺序显示首个命中。同一时刻的星历抽样差按天体和年代分组。慢速穿越按黄经差带与局部速度估算敏感度，近驻时可能相差数小时。差带与边界外两日的检查均属经验提示。常规模式下木星、土星可查运动转换，抽样时差可达十余分钟。2000–2049 年另可查询五颗慢行星的候选时段。相位与入座沿当前运动分支求经验黄经差带的两个边界，驻点与顺逆转换分别使用对应速度差带。时段以盘上固定基准为条件，未计入出生资料或基准黄经误差。接近转向时，命中次数与先后可能改变。时段端点最多向两侧各查两日，超出时显示待确认。现代模式下，已在盘面开启的五颗特殊天体可查同年代入座，沿用冻结的 JPL 黄经。'));
  note.append(node('p','冥王星驻点与盘面顺逆转换的候选时段按当前盘面模型及 Swiss 星历样本估计。JPL 的冥王星本体（999）与系统质心（9）可在不同时刻转向，本体参考时刻可能落在经验区间之外。'));
  const warning=node('details'),comparison=node('span');warning.hidden=true;
  const views=node('div');views.className='event-filters';
  function postFilter(title,options){
    const label=node('label',title),input=node('select');
    for(const [value,text] of options)input.add(new Option(text,value));
    input.onchange=()=>{page=0;render();};label.append(input);views.append(label);return input;
  }
  const phase=postFilter('结果类型',[['all','全部'],...Object.entries(titles)]);
  const motion=postFilter('行运方向',[['all','全部'],['1','顺行'],['-1','逆行']]);
  views.hidden=true;
  let worker=null,rows=[],page=0,signature='',query,left=[],right=[];
  const key=s=>JSON.stringify([s.identity,s.label,s.targets,s.orbs,s.zone,s.modern,mode.value==='minor'?enabledMinor(s):null]);
  function stop(){worker?.terminate();worker=null;}
  function clear(message){stop();rows=[];left=[];right=[];warning.hidden=true;warning.replaceChildren();comparison.replaceChildren();list.replaceChildren();pages.replaceChildren();views.hidden=true;status.textContent=message;}
  function current(){return host.isConnected && !host.closest('[hidden]') && host.closest('details')?.open && signature===key(context());}
  function render(){
    list.replaceChildren();pages.replaceChildren();
    const kinds=new Set(rows.map(e=>e.kind));
    for(const opt of phase.options)opt.disabled=opt.value!=='all'&&!kinds.has(opt.value);
    if(phase.selectedOptions[0]?.disabled)phase.value='all';
    const directions=new Set(rows.filter(e=>phase.value==='all'||e.kind===phase.value).map(e=>String(e.direction)));
    for(const opt of motion.options)opt.disabled=opt.value!=='all'&&!directions.has(opt.value);
    if(motion.selectedOptions[0]?.disabled)motion.value='all';
    const visible=rows.filter(e=>(phase.value==='all'||e.kind===phase.value) &&
      (motion.value==='all'||String(e.direction)===motion.value));
    const clippedText=items=>items.map(item=>typeof item==='object'?names[item.body]+' '+item.angle:item).join('°、')+'°';
    status.textContent='共 '+rows.length+' 项 · 当前显示 '+visible.length+' 项'+
      (left.length?' · 起点已在 '+clippedText(left)+' 容许度内':'')+
      (right.length?' · 终点前仍在 '+clippedText(right)+' 容许度内':'');
    comparison.replaceChildren();
    const total=Math.ceil(visible.length/40);
    views.hidden=!rows.length;
    if(rows.length&&!visible.length)list.append(node('li','当前筛选条件下没有事件。'));
    let previousDay;
    for(const event of visible.slice(page*40,page*40+40)){
      const {date,time}=wallFields(new Date(event.t),scene.zone);
      const direction=event.direction===0?'极值接触':event.direction>0?'顺行':'逆行';
      const meaning=event.kind==='ingress'?direction+'进入'+signs[event.sign]+'座':
        event.target?direction+' · '+titles[event.kind]+' · '+names[event.target]+' '+event.angle+'°（容许 '+event.orb+'°）':
        titles[event.kind]+' · 转'+direction;
      const li=node('li');
      if(previousDay!==date){li.append(node('strong',date));previousDay=date;}
      const candidate=query.mode==='candidate';
      if(candidate){
        const endpoints=event.bandWindow;
        const range=endpoints?.every(Number.isFinite)?endpoints.map((t,i)=>{
          const rounded=(i?Math.ceil:Math.floor)(t/60000)*60000;
          const wall=wallFields(new Date(rounded),scene.zone);
          return wall.date+' '+wall.time.slice(0,5)+' '+zoneLabel(scene.zone,wall.date,wall.time,rounded);
        }).join(' 至 '):'时段待确认，命中次数可能变化';
        li.append(node('p',names[event.body]+' · '+meaning+' · '+range));
      }
      const link=button(candidate?'查看模型时刻 '+time+' '+zoneLabel(scene.zone,date,time,event.t):time+' '+zoneLabel(scene.zone,date,time,event.t)+' · '+names[event.body]+' '+meaning+(event.near?' · 近驻，时刻不确定':(event.sensitivityMinutes?' · 时差敏感，约 '+event.sensitivityMinutes+' 分钟量级':'')),()=>{
        try{
          if(!current())throw Error('档案或计算设置已变化，请重新搜索。');
          function show(instant){
            if(!current())throw Error('排盘条件已变化，请重新搜索。');
            openChart(instant);
            const viewed=Math.floor(instant/1000)*1000;
            const range=event.bandWindow?.map(t=>t==null?'未确认':new Date(t).toISOString().slice(0,19)+'Z').join(' 至 ');
            const precision=range?' · 模型沿当前运动分支的经验差带时段 '+range:
              event.near?' · 近驻，时刻及先后待确认':'';
            status.textContent=(instant===event.t?'已回到 ':'比较原事件 ')+new Date(event.t).toISOString()+' · 查看 '+new Date(viewed).toISOString()+' · '+viewState(event,viewed,query)+precision;
          }
          show(event.t);
          comparison.replaceChildren(button('查看事件后一秒',()=>{
            try{show(Math.floor(event.t/1000)*1000+1000);}catch(error){clear(error.message);}
          }));
        }catch(e){clear(e.message);}
      });
      li.append(link);list.append(li);
    }
    if(total>1){
      const prev=button('上一页',()=>{page--;render();}),next=button('下一页',()=>{page++;render();});
      prev.disabled=page===0;next.disabled=page+1===total;
      pages.append(prev,node('span',(page+1)+' / '+total),next);
    }
  }
  function search(){
    clear('');page=0;
    try{
      const s=context();signature=key(s);
      if(key(s)!==key(scene)||mode.value==='minor'&&!enabledMinor(s).includes(moving.value))throw Error('设置已更新，请重新展开时间线。');
      const a=Date.parse(start.value+'T00:00:00Z'),b=Date.parse(end.value+'T00:00:00Z');
      const limit=new Date(a);limit.setUTCFullYear(limit.getUTCFullYear()+25);
      if(!Number.isFinite(a+b)||b<=a||b>+limit)throw Error('请选择有效的 UTC 日期区间，每次最多 25 年。');
      query={start:a,end:b,mode:mode.value,body:moving.value,target:s.targets.find(p=>p.name===target.value),orbs:s.orbs,
        angles:aspect.value==='all'?Object.keys(s.orbs).map(Number):[Number(aspect.value)],
        kinds:category.value==='all'?eventKinds(mode.value,moving.value):[category.value]};
      worker=new Worker('western-event-worker.js');
      const active=worker;status.textContent='搜索中…';
      active.onerror=()=>{if(worker===active)clear('事件计算资源加载失败，请联网后重试。');};
      active.onmessage=({data})=>{
        if(worker!==active)return;
        try{
          if(data.error)throw Error(data.error);
          if(data.left)left=data.left;
          if(data.rows){rows.push(...data.rows);status.textContent='已搜索至 '+new Date(data.through).toISOString().slice(0,10)+' UTC';}
          if(data.done){
            if(!current())throw Error('排盘条件已变化，请重新搜索。');
            right=data.right;stop();render();
            const messages=new Set();
            if(data.stored===false)messages.add('本次星历仅在线可用，未保存到离线缓存。');
            for(const item of data.sensitive){
              if(item.reason==='motionEdge'||item.reason==='motionLimit'){
                const side=item.side<0?'起点前':'终点及其后';
                const motion=item.kind==='turn'?'盘面顺逆转换':'模型驻点';
                const stamp=t=>new Date(t).toISOString().slice(0,16)+' UTC';
                const detail=item.reason==='motionEdge'
                  ?'区间外模型时刻 '+stamp(item.t)+'，经验时段 '+item.bandWindow.map(t=>t===null?'待确认':stamp(t)).join(' 至 ')
                  :'已达星历或搜索边界，时段待确认';
                messages.add(names[item.body]+' · '+motion+' · 查询'+side+'可能影响本段，'+detail+'。');
                continue;
              }
              const type=item.reason==='outside'?'查询外极值':item.reason==='edge'?'查询边界':item.reason==='coverage'?'覆盖边缘':'查询内极值';
              const condition=item.kind==='ingress'?'入座':names[query.target.name]+' '+item.angle+'° '+({lower:'容许下界',upper:'容许上界',exact:'精确'}[item.kind]);
              messages.add(new Date(item.t).toISOString().slice(0,16)+' UTC · '+names[item.body]+' · '+type+' · '+condition+' · 条件黄经 '+item.value.toFixed(5)+'°，经验差带 '+item.band+'°，命中次数或时刻待确认。');
            }
            if(rows.some(e=>e.near||e.sensitivityMinutes))messages.add('带时差提示的事件请按时段查看。近驻时不同星历可能改变命中次数，局部极值和盘面顺逆转换的先后也可能改变。');
            if(messages.size){
              warning.hidden=false;
              const label=!rows.length && data.sensitive.length?'可能有未确认的临界命中 · 精度提示':'精度提示';
              warning.append(node('summary',label+' · '+(names[query.body]||'五颗慢行星')+'（'+messages.size+'）'));
              for(const message of messages)warning.append(node('p',message));
            }
          }
        }catch(e){clear(e.message);}
      };
      active.postMessage(query);
    }catch(e){clear(e.message);}
  }
  filters.onchange=()=>clear('条件已变更，请搜索。');
  host.append(filters,button('搜索事件',search),button('取消搜索',()=>clear('已取消搜索。')),status,comparison,warning,views,pages,list,note);
  const observer=new MutationObserver(()=>{if(!host.isConnected){stop();observer.disconnect();}});
  observer.observe(document.body,{childList:true,subtree:true});
  return ()=>{stop();observer.disconnect();};
}
