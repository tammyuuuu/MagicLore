export const minorNames={Chiron:'凯龙星',Ceres:'谷神星',Pallas:'智神星',Juno:'婚神星',Vesta:'灶神星'};

function engine(){
  if(globalThis.MagicLoreMinor)return Promise.resolve(globalThis.MagicLoreMinor);
  return globalThis.magicLoreMinorLoading??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src='western-minor-v1.js';
    script.onload=()=>{script.remove();resolve(globalThis.MagicLoreMinor);};
    script.onerror=()=>{script.remove();globalThis.magicLoreMinorLoading=null;reject(Error('星历模块读取失败'));};
    document.head.append(script);
  });
}
export function extendLayers(host,layers,settings,render){
  const names=Object.keys(minorNames).filter(name=>settings[name]===true);
  if(!names.length||document.body.dataset.pairWesternMode==='classical'||layers[0].input.astrologyMode==='classical')return;
  const status=document.createElement('p');status.setAttribute('role','status');host.append(status);
  async function run(){
    status.textContent='正在加载特殊天体…';
    try{
      const api=await engine();
      const settled=await Promise.allSettled(layers.map(chart=>chart?api.extendChart(chart,names,settings.minorAspects===true):null));
      const failed=settled.filter(item=>item.status==='rejected');
      const result=settled.map((item,i)=>item.status==='fulfilled'?item.value:layers[i]);
      api.markOverlayBoundaries(result);
      if(status.parentNode===host&&host.isConnected){
        const opened=[...host.querySelectorAll('details')].map(d=>d.open);
        render(result);
        if(failed.length){
          host.append(status);
          throw Error([...new Set(failed.map(item=>item.reason.message))].join(' · '));
        }
        host.querySelectorAll('details').forEach((d,i)=>{if(opened[i])d.open=true;});
      }
    }catch(error){
      status.textContent=error.message+' ';
      if(status.parentNode!==host||!host.isConnected)return;
      const retry=document.createElement('button');retry.type='button';retry.textContent='重试';retry.onclick=run;status.append(retry);
    }
  }
  run();
}
export function offlineControl(host){
  const details=document.createElement('section'),summary=document.createElement('button'),body=document.createElement('div'),button=document.createElement('button'),status=document.createElement('span');
  summary.textContent='特殊天体星历与离线下载';button.type='button';button.textContent='下载完整离线星历';
  const note=document.createElement('p');note.textContent='NASA/JPL Horizons · 1800–2100 · 地心视黄经 · 四日采样，十二点插值。历史轨道差异可能影响临界判定。31 个年代包，共约 263 KiB（gzip）。';
  summary.type='button';body.hidden=true;summary.setAttribute('aria-expanded','false');
  summary.onclick=()=>{body.hidden=!body.hidden;summary.setAttribute('aria-expanded',String(!body.hidden));};
  status.setAttribute('role','status');body.append(note,button,status);details.append(summary,body);host.append(details);
  const job=globalThis.magicLoreMinorDownload??={controller:null,message:'',listeners:new Map()};
  const refresh=()=>{
    button.textContent=job.controller?'取消下载':job.message?'检查或继续下载':'下载完整离线星历';
    status.textContent=job.message;
  };
  function notify(message){
    job.message=message;
    for(const [view,listener] of job.listeners){
      if(view.isConnected)listener();else job.listeners.delete(view);
    }
  }
  job.listeners.set(details,refresh);
  for(const view of job.listeners.keys())if(view!==details&&!view.isConnected)job.listeners.delete(view);
  refresh();
  button.onclick=async()=>{
    if(job.controller){job.controller.abort();return;}
    job.controller=new AbortController();notify(' 正在检查离线星历…');
    let message;
    try{
      const count=await (await engine()).download(job.controller.signal,n=>notify(' 已校验 '+n+'/31'));
      message=count===31?' 31/31 已校验':' 已暂停，可继续下载';
    }catch(error){message=' '+error.message;}
    finally{job.controller=null;notify(message);}
  };
}
