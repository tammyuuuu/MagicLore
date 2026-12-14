// Keep form wiring small. Load the timeline only when the user opens it.
let loading;
function load(){
  if(globalThis.MagicLoreEvents)return Promise.resolve(globalThis.MagicLoreEvents);
  if(!loading)loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='western-events.js';
    function finish(){
      script.remove();
      if(globalThis.MagicLoreEvents?.mount)resolve(globalThis.MagicLoreEvents);
      else{loading=null;reject(Error('事件工具加载失败，请重新展开重试。'));}
    }
    script.onload=script.onerror=finish;document.head.append(script);
  });
  return loading;
}
export function eventEntry(form,context,open){
  const panel=document.createElement('details'),title=document.createElement('summary'),body=document.createElement('div');
  panel.className='event-search';title.textContent='行运事件时间线';panel.append(title,body);form.after(panel);
  let cleanup,revision=0;
  panel.ontoggle=async()=>{
    const run=++revision;
    if(!panel.open){cleanup?.();cleanup=null;body.replaceChildren();return;}
    body.textContent='正在加载事件工具…';
    try{
      const api=await load();
      if(run===revision && panel.isConnected && panel.open)cleanup=api.mount(body,context,open);
    }catch(e){if(run===revision)body.textContent=e.message;}
  };
  return ()=>{panel.open=false;cleanup?.();};
}
