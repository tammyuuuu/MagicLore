// HTTP keeps ESM. Direct file previews use generated classic bundles of the same sources.
(() => {
  const loader=document.currentScript,entry=loader.dataset.entry;
  if(!['app','module-mobile','relationship'].includes(entry))return;
  const local=location.protocol==='file:',script=document.createElement('script');
  if(!local)script.type='module';
  script.fetchPriority='high';
  if(entry==='module-mobile'&&typeof window!=='undefined'){
    window.addEventListener('error',event=>{
      const target=event.target;
      if(target?.matches?.('script[defer][src],link[rel=stylesheet]'))window.mlResourceFailed=true;
    },true);
  }
  script.src=new URL(`${entry}${local?'.file':'.web'}.js?v=c7897ce8f94eb4330478`,loader.src).href;
  script.onerror=()=>{
    const p=document.querySelector('.ml-startup')||document.createElement('p');
    p.className='ml-startup ml-warning';p.textContent=local?'启动文件未能加载，请保留完整文件夹。':'启动文件未能加载，请检查网络。';
    const retry=document.createElement('button');retry.textContent='重新加载';retry.onclick=()=>location.reload();p.append(retry);document.body.prepend(p);
  };
  function launch(){
    if(document.readyState==='loading'||script.parentNode)return;
    document.head.append(script);
  }
  // Interactive means parsing is complete. Deferred engine downloads need not block the shell.
  if(document.readyState==='loading'){
    if(!local){const preload=document.createElement('link');preload.rel='modulepreload';preload.fetchPriority='high';preload.href=script.src;document.head.append(preload);}
    if(entry==='module-mobile')document.addEventListener('readystatechange',launch,{once:true});
    document.addEventListener('DOMContentLoaded',()=>{if(!script.parentNode)document.head.append(script);},{once:true});
  }else document.head.append(script);
  if(local)document.querySelector('link[rel="manifest"]')?.remove();
})();
