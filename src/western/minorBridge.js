export const minorNames={Chiron:'凯龙星',Ceres:'谷神星',Pallas:'智神星',Juno:'婚神星',Vesta:'灶神星'};

function validEngine(api){
  return api?.apiVersion==='minor/v1.1'&&
    ['extendChart','markOverlayBoundaries','download','cachedCount'].every(name=>typeof api[name]==='function');
}
function engine(){
  if(globalThis.magicLoreMinorLoading)return globalThis.magicLoreMinorLoading;
  if(validEngine(globalThis.MagicLoreMinor))return Promise.resolve(globalThis.MagicLoreMinor);
  const script=document.createElement('script');
  script.src='western-minor-v1.js'+(globalThis.magicLoreMinorRetry?'?minorRetry='+globalThis.magicLoreMinorRetry:'');
  globalThis.MagicLoreMinor=undefined;
  let executionFailed=false;
  const onError=event=>{if(event.filename===script.src)executionFailed=true;};
  window.addEventListener('error',onError);
  const task=new Promise((resolve,reject)=>{
    script.onload=()=>{
      const api=globalThis.MagicLoreMinor;
      if(!executionFailed&&validEngine(api))resolve(api);
      else reject(Error('星历模块接口或版本异常'));
    };
    script.onerror=()=>reject(Error('星历模块读取失败'));
    document.head.append(script);
  }).catch(error=>{
    globalThis.MagicLoreMinor=undefined;
    globalThis.magicLoreMinorRetry=(globalThis.magicLoreMinorRetry||0)+1;
    throw error;
  }).finally(()=>{
    window.removeEventListener('error',onError);
    script.remove();
    if(globalThis.magicLoreMinorLoading===task)globalThis.magicLoreMinorLoading=null;
  });
  globalThis.magicLoreMinorLoading=task;
  return task;
}

function loaderReady(repair){
  const worker=navigator.serviceWorker?.controller;
  if(!worker)return Promise.resolve(false);
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
    const timer=setTimeout(()=>finish(false),repair?30000:4000);
    channel.port1.onmessage=event=>finish(event.data===true&&worker===navigator.serviceWorker.controller);
    worker.postMessage({type:'MINOR_OFFLINE_CHECK',repair},[channel.port2]);
  });
}
export function extendLayers(host,layers,settings,render,personalTransit=false,overlayIndices){
  const names=Object.keys(minorNames).filter(name=>settings[name]===true);
  if(!names.length||document.body.dataset.pairWesternMode==='classical'||layers[0].input.astrologyMode==='classical')return;
  const status=document.createElement('p');status.setAttribute('role','status');host.append(status);
  async function run(){
    status.textContent='正在加载特殊天体…';
    try{
      const api=await engine();
      const settled=await Promise.allSettled(layers.map((chart,i)=>chart?api.extendChart(chart,names,settings.minorAspects===true,undefined,personalTransit&&i===0):null));
      const failed=settled.filter(item=>item.status==='rejected');
      const result=settled.map((item,i)=>item.status==='fulfilled'?item.value:layers[i]);
      api.markOverlayBoundaries(overlayIndices?overlayIndices.map(index=>result[index]):result,personalTransit);
      if(status.parentNode===host&&host.isConnected){
        const opened=[...host.querySelectorAll('details')].map(d=>d.open);
        render(result);
        const storageWarning=result.some(chart=>chart?.minorSessionOnly);
        if(storageWarning&&!failed.length){status.textContent='本次星历仅在线可用，未保存到离线缓存';host.append(status);}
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
  const note=document.createElement('p');note.textContent='NASA/JPL Horizons · 1800–2100 · 地心视黄经 · 四日采样，十二点插值。历史轨道差异可能影响临界判定。完整下载含个人与关系西占排盘资源及太阳表。其他体系按访问情况缓存。31 个年代包，共约 263 KiB（gzip）。';
  summary.type='button';body.hidden=true;summary.setAttribute('aria-expanded','false');

  status.setAttribute('role','status');body.append(note,button,status);details.append(summary,body);host.append(details);
  const job=globalThis.magicLoreMinorDownload??={controller:null,message:'',listeners:new Map()};
  const refresh=()=>{
    button.textContent=job.controller?'取消下载':job.started?'检查或继续下载':'下载完整离线星历';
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
  async function inspect(api,repair){
    if(location.protocol==='file:')return repair?' 31/31 已校验 · 本地文件可用':' 使用本地星历文件';
    const [count,ready]=await Promise.all([api.cachedCount(),loaderReady(repair)]);
    if(!ready)return ' '+count+'/31 年代包可用 · 加载器、清单或页面资源未离线保存';
    return count===31?' 31/31 已校验 · 完整离线可用':' '+count+'/31 年代包可用';
  }
  summary.onclick=async()=>{
    body.hidden=!body.hidden;
    summary.setAttribute('aria-expanded',String(!body.hidden));
    if(body.hidden||job.controller)return;
    const generation=job.generation=(job.generation||0)+1;
    notify(' 正在检查离线星历…');
    let message;
    try{message=await inspect(await engine(),false);}
    catch(error){message=' '+error.message;}
    if(generation===job.generation)notify(message);
  };
  button.onclick=async()=>{
    if(job.controller){job.controller.abort();return;}
    job.started=true;job.generation=(job.generation||0)+1;
    job.controller=new AbortController();notify(' 正在检查离线星历…');
    let message;
    try{
      if(globalThis.magicLoreMinorRetry&&!validEngine(globalThis.MagicLoreMinor)&&location.protocol!=='file:')await loaderReady(true);
      const api=await engine();
      const count=await api.download(job.controller.signal,n=>notify(' 已校验 '+n+'/31'));
      message=count===31?await inspect(api,true):'';
      if(job.controller.signal.aborted)message=' 已暂停，可继续下载';
    }catch(error){message=' '+error.message;}
    finally{job.controller=null;notify(message);}
  };
}
