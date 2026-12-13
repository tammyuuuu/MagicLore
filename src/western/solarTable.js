import {solarFile,solarDigest} from './solarVersion.js';

const first=Date.UTC(1799,11,1),step=4*86400000,turn=3600000000;
let pending;

// Decode once. Integrity covers the integer series on HTTP, offline and file previews.
export async function decodeSolarTable(encoded){
  const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
  if(bytes.length!==55008)throw Error('太阳表长度错误');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==solarDigest)throw Error('太阳表校验失败');
  const data=new DataView(bytes.buffer),values=new Uint32Array(27501);
  values[0]=data.getUint32(0,true);
  let motion=data.getInt32(4,true),change=data.getInt32(8,true);
  for(let i=1;i<values.length;i++){
    if(i>=3)change+=data.getInt16(12+(i-3)*2,true);
    if(i>=2)motion+=change;
    values[i]=(values[i-1]+motion)%turn;
  }
  // Symmetric local Lagrange stencil. Guard samples cover the search bracket
  // at both ends. Subtract the first node on the circle before interpolation.
  return function longitude(ms){
    const x=(ms-first)/step,left=Math.floor(x)-5;
    if(!Number.isFinite(x)||left<0||left+12>values.length)throw Error('超出日返太阳星历范围。');
    let result=values[left];
    for(let i=left+1;i<left+12;i++){
      let term=(values[i]-values[left]+turn)%turn;
      for(let j=left;j<left+12;j++)if(i!==j)term*=(x-j)/(i-j);
      result+=term;
    }
    return result%turn/1e7;
  };
}

function preview(){
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=solarFile;
    script.onload=()=>{
      script.remove();
      resolve(decodeSolarTable(globalThis.MagicLoreSolarData));
      delete globalThis.MagicLoreSolarData;
    };
    script.onerror=()=>{script.remove();reject(Error('缺少本地太阳表'));};
    document.head.append(script);
  });
}

async function read(response){
  if(!response?.ok)throw Error('未取得太阳表');
  const payload=/^globalThis\.MagicLoreSolarData="([A-Za-z0-9+/=]+)";$/.exec(await response.text());
  if(!payload)throw Error('太阳表格式错误');
  return decodeSolarTable(payload[1]);
}
async function acquire(){
  if(location.protocol==='file:')return preview();
  const url=new URL(solarFile,document.baseURI);
  let cache;
  try{
    cache=await caches.open('magiclore-'+encodeURIComponent(new URL('./',document.baseURI).pathname)+'-optional-solar');
    const hit=await cache.match(url);
    if(hit)return await read(hit);
  }catch{
    try{await cache?.delete(url);}catch{}
  }
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),30000);
  let response,longitude;
  try{
    response=await fetch(url,{cache:'reload',signal:controller.signal});
    longitude=await read(response.clone());
  }finally{clearTimeout(timeout);}
  try{await cache?.put(url,response);}catch{} // Quota failure cannot invalidate good data.
  return longitude;
}
export function loadSolarTable(){
  return pending??=acquire().catch(error=>{pending=null;throw error;});
}
