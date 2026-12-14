import {minorManifest} from './minorVersion.js';

const origin=Date.UTC(1799,11,1), day=86400000;
const norm=x=>(x%360+360)%360;
const signed=x=>norm(x+180)-180;
const memory=new Map(), pending=new Map();
let previewQueue=Promise.resolve();

export function decade(ms){
  if(!Number.isFinite(ms)||ms<Date.UTC(1800,0,1)||ms>=Date.UTC(2101,0,1))throw Error('特殊天体星历支持 1800–2100 年。');
  return Math.floor(new Date(ms).getUTCFullYear()/10)*10;
}
export async function decodeMinor(encoded,year){
  const [,digest,length]=minorManifest[year];
  const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
  if(bytes.length!==length)throw Error('特殊天体星历长度错误');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==digest)throw Error('特殊天体星历校验失败');
  const view=new DataView(bytes.buffer);
  const left=view.getUint32(8,true),count=view.getUint32(12,true);
  if(view.getUint32(0)!==0x4d4c3144||view.getUint32(4,true)!==year||view.getUint32(16,true)!==1000000||view.getUint32(20,true)!==5)throw Error('特殊天体星历版本错误');
  let offset=24;
  const rows=Array.from({length:5},()=>{
    let [position,motion,change,third]=[0,4,8,12].map(i=>view.getInt32(offset+i,true));
    offset+=16;
    return Float64Array.from({length:count},(_,i)=>{
      if(i>=4){third+=view.getInt16(offset,true);offset+=2;}
      if(i>=3)change+=third;
      if(i>=2)motion+=change;
      if(i>=1)position+=motion;
      return norm(position/1000000);
    });
  });
  return (ms,index)=>{
    const x=(ms-origin)/(4*day),first=Math.floor(x)-5, row=rows[index];
    if(first<left||first+11>=left+count)throw Error('星历分段越界');
    const base=row[first-left+5];
    let result=base;
    for(let i=0;i<12;i++){
      let term=signed(row[first-left+i]-base);
      for(let j=0;j<12;j++)if(i!==j)term*=(x-first-j)/(i-j);
      result+=term;
    }
    return norm(result);
  };
}
function preview(url,year){
  const run=previewQueue.then(()=>new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=url;
    script.onload=()=>{script.remove();const data=globalThis.MagicLoreMinorData;delete globalThis.MagicLoreMinorData;resolve(decodeMinor(data,year));};
    script.onerror=()=>{script.remove();reject(Error('本地星历文件缺失'));};
    document.head.append(script);
  }));
  previewQueue=run.catch(()=>{});
  return run;
}
async function parse(response,year){
  if(!response?.ok)throw Error('特殊天体星历读取失败');
  const match=/^globalThis\.MagicLoreMinorData="([a-zA-Z0-9+/=]+)";$/.exec(await response.text());
  if(!match)throw Error('特殊天体星历格式错误');
  return decodeMinor(match[1],year);
}
async function acquire(year){
  const base=new URL('./',globalThis.document?.baseURI??globalThis.location.href);
  const url=new URL('assets/ephemeris/minor/v1/'+minorManifest[year][0],base);
  if(base.protocol==='file:')return {lookup:await preview(url,year),stored:true};
  let cache;
  try{
    cache=await caches.open('magiclore-'+encodeURIComponent(base.pathname)+'-optional-minor-v1');
    const hit=await cache.match(url);
    if(hit)return {lookup:await parse(hit,year),stored:true};
  }catch{try{await cache?.delete(url);}catch{}}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{
    const response=await fetch(url,{signal:controller.signal,cache:'reload'});
    const lookup=await parse(response.clone(),year);
    let stored=false;
    try{if(cache){await cache.put(url,response);stored=true;}}catch{}
    return {lookup,stored};
  }finally{clearTimeout(timer);}
}
function load(year,verify=false){
  if(!verify&&memory.has(year)){
    const value=memory.get(year);memory.delete(year);memory.set(year,value);return value;
  }
  if(!pending.has(year))pending.set(year,acquire(year).then(value=>{
    memory.set(year,value);
    if(memory.size>4)memory.delete(memory.keys().next().value);
    return value;
  }).finally(()=>pending.delete(year)));
  return pending.get(year);
}
const recentPositions=new WeakMap();
// Validate all required decades before publishing a partial event timeline.
export async function eventPositions(start,end,index){
  const tables=new Map();
  let stored=true;
  for(let year=decade(start);year<=decade(end);year+=10){
    const value=await load(year);
    tables.set(year,value.lookup);
    stored=stored&&value.stored;
  }
  return {position:t=>tables.get(decade(t))(t,index),stored};
}
export async function positions(ms,indices){
  const {lookup,stored}=await load(decade(ms));
  let recent=recentPositions.get(lookup);
  if(!recent){recent=new Map();recentPositions.set(lookup,recent);}
  if(!recent.has(ms)){
    if(recent.size>=32)recent.delete(recent.keys().next().value);
    recent.set(ms,new Map());
  }
  const values=recent.get(ms);
  const result=indices.map(i=>{
    if(!values.has(i))values.set(i,{longitude:lookup(ms,i),speed:signed(lookup(ms+.05*day,i)-lookup(ms-.05*day,i))/.1});
    return {...values.get(i)};
  });
  result.stored=stored;
  return result;
}
export async function cachedCount(){
  const base=new URL('./',document.baseURI);
  const cache=await caches.open('magiclore-'+encodeURIComponent(base.pathname)+'-optional-minor-v1');
  let count=0;
  for(const [year,[file]] of Object.entries(minorManifest)){
    const url=new URL('assets/ephemeris/minor/v1/'+file,base);
    const response=await cache.match(url);
    if(response){
      try{await parse(response,Number(year));count++;}catch{/* Recover on explicit download. */}
    }
  }
  return count;
}
export async function download(signal,progress){
  let count=0;
  for(const key of Object.keys(minorManifest)){
    if(signal.aborted)break;
    const {stored}=await load(Number(key),true);
    if(!stored)throw Error('存储空间不足或缓存不可用，可重试续传');
    progress(++count);
  }
  return count;
}
