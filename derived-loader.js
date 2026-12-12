let pending;
export function loadDerived(){
  if(!pending)pending=new Promise((resolve,reject)=>{
    const node=document.createElement('script');node.src='western-derived.js';
    node.onload=()=>resolve(window.MagicLoreDerived);
    node.onerror=()=>{pending=null;node.remove();reject(Error('新盘型资源加载失败，请重试。'));};
    document.head.append(node);
  });
  return pending;
}
