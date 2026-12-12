export async function registerPWA(){
  if(!['http:','https:'].includes(location.protocol)||!('serviceWorker'in navigator))return;
  try{
    let controller=navigator.serviceWorker.controller,refreshing=false,replaced=false;
    const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
    function offer(){
      if((!replaced&&!reg.waiting)||!controller||document.getElementById('mlUpdate'))return;
      const bar=document.createElement('div');bar.id='mlUpdate';bar.className='ml-update';bar.setAttribute('role','status');
      bar.innerHTML='<span>星藏已有新版本，保存资料后即可更新。</span><button type="button">更新</button><button type="button" aria-label="稍后更新">稍后</button>';
      const [yes,no]=bar.querySelectorAll('button');
      yes.onclick=()=>{
        if(replaced||!reg.waiting){location.reload();return;}
        refreshing=true;reg.waiting.postMessage({type:'ACTIVATE'});
      };
      no.onclick=()=>bar.remove();document.body.append(bar);
    }
    function changed(){
      const next=navigator.serviceWorker.controller;
      if(!next||controller===next)return;
      replaced=!!controller;controller=next;
      if(refreshing)location.reload();
      else if(replaced)offer(); // Other tabs keep their drafts until the user refreshes.
    }
    function watch(){
      const worker=reg.installing;
      worker?.addEventListener('statechange',()=>{if(worker.state==='installed')offer();});
    }
    navigator.serviceWorker.addEventListener('controllerchange',changed);
    reg.addEventListener('updatefound',watch);
    changed();watch();offer();
  }catch(error){console.warn('星藏离线缓存暂不可用',error);}
}
