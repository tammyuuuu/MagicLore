import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
const code=readFileSync(new URL('../../sw.js',import.meta.url),'utf8');
function environment({fail=false,previous=false,scope='/',network}={}){
  const handlers={},cacheMap=new Map(),requests=[];let activated=false,claimed=false;
  const url=k=>typeof k==='string'?new URL(k,'https://example.test/').href:k.url||k.href;
  const cache=()=>{const data=new Map();return {data,put:async(k,v)=>data.set(url(k),v.clone()),match:async k=>data.get(url(k))?.clone(),keys:async()=>[...data.keys()].map(k=>new Request(k))};};
  const caches={open:async key=>{if(!cacheMap.has(key))cacheMap.set(key,cache());return cacheMap.get(key);},keys:async()=>[...cacheMap.keys()],delete:async key=>cacheMap.delete(key)};
  if(previous){const old=cache();old.data.set('https://example.test/bazi_web.html',new Response('old module'));cacheMap.set('magiclore-%2F-previous-visited',old);}
  const hash=createHash('sha256').update('ok').digest('hex');
  const manifest={files:new Proxy({}, {get:()=>hash}),modules:{'bazi_web.html':['bazi_web.html','bazi_app.js']}};
  const fetch=async request=>{const path=new URL(url(request)).pathname;requests.push(path);if(network)return network(path);if(path.endsWith('/asset-manifest.json'))return {ok:true,clone:()=>({json:async()=>manifest})};if(fail&&path==='/bazi_app.js')return new Response('bad deployment',{status:503});return new Response('ok');};
  vm.runInNewContext(code,{self:{location:{href:new URL('sw.js','https://example.test'+scope).href},addEventListener:(name,handler)=>handlers[name]=handler,skipWaiting:()=>activated=true,clients:{claim:async()=>claimed=true}},caches,fetch,URL,Request,Response,crypto:webcrypto,Uint8Array,Set,Promise,Error});
  return {caches,cacheMap,requests,handlers,get activated(){return activated;},get claimed(){return claimed;},run(name,data={}){let pending;handlers[name]({...data,waitUntil:p=>pending=p});return pending;}};
}
test('首次安装仅请求轻量外壳，不下载未访问的排盘引擎',async()=>{const env=environment();await env.run('install');assert.ok(!env.requests.includes('/bazi_app.js'));assert.ok(!env.requests.includes('/china_places.js'));assert.equal(env.activated,false);});
test('更新先校验曾访问模块的完整依赖，随后才允许激活',async()=>{const env=environment({previous:true});await env.run('install');assert.ok(env.requests.includes('/bazi_app.js'));assert.equal(env.activated,false);env.handlers.message({data:{type:'ACTIVATE'}});assert.equal(env.activated,true);await env.run('activate');assert.equal(env.claimed,true);assert.ok(!env.cacheMap.has('magiclore-%2F-previous-visited'));});
test('不完整发布使安装失败，保留旧版本缓存和控制权',async()=>{const env=environment({previous:true,fail:true});await assert.rejects(env.run('install'));assert.equal(env.activated,false);assert.equal(env.claimed,false);assert.ok(env.cacheMap.has('magiclore-%2F-previous-visited'));});
test('项目子路径下全部预缓存请求和缓存命名均留在本项目作用域',async()=>{const env=environment({scope:'/MagicLore/'});await env.run('install');assert.ok(env.requests.every(path=>path.startsWith('/MagicLore/')));assert.ok([...env.cacheMap.keys()].every(key=>key.startsWith('magiclore-%2FMagicLore%2F-')));});

function request(env,path='feature.js',navigate=false){
  let response,write;
  const req=new Request('https://example.test/'+path);
  if(navigate)Object.defineProperty(req,'mode',{value:'navigate'});
  env.handlers.fetch({request:req,respondWith:p=>response=p,waitUntil:p=>write=p});
  return {response,write};
}
function online(){
  const res=new Response('valid JS',{headers:{'x-version':'A'}});
  Object.defineProperty(res,'type',{value:'basic'});
  return res;
}
const broken=async()=>{throw Error('cache unavailable');};
test('缓存配额耗尽不阻塞在线响应，下次访问可重试写入并断网复用',async()=>{
  let offline=false;
  const env=environment({network:()=>offline?broken():online()});
  const open=env.caches.open;let finish,attempts=0;
  env.caches.open=async name=>{
    const cache=await open(name);
    if(name.endsWith('-visited')&&!attempts++)return {...cache,put:async()=>{throw Error('quota');}};
    if(name.endsWith('-visited')&&attempts===2)return {...cache,put:()=>new Promise((_,reject)=>{finish=reject;})};
    return cache;
  };
  const first=request(env),result=await first.response;
  assert.equal(result.status,200);assert.equal(result.headers.get('x-version'),'A');
  assert.equal(await result.text(),'valid JS');
  finish(Error('quota'));await first.write;
  const retry=request(env,'feature.js?v=2');await retry.write;offline=true;
  assert.equal(await (await request(env).response).text(),'valid JS');
  assert.equal(env.requests.length,2);
});
test('缓存打开失败或匹配损坏仍直接返回网络资源',async()=>{
  for(const open of [broken,async()=>({match:broken,put:broken})]){
    const env=environment({network:online});env.caches.open=open;
    const hit=request(env);assert.equal(await (await hit.response).text(),'valid JS');await hit.write;
  }
});
test('断网时导航返回离线页，未访问资源与缓存全不可读时返回可重试 503',async()=>{
  const env=environment({network:broken});
  await request(env).write;
  const shell=[...env.cacheMap].find(([key])=>key.endsWith('-core'))[1];
  await shell.put('offline.html',new Response('offline page'));
  assert.equal(await (await request(env,'new.html',true).response).text(),'offline page');
  assert.equal((await request(env).response).status,503);
  env.caches.open=broken;assert.equal((await request(env,'new.html',true).response).status,503);
  const http=environment({network:()=>new Response('missing',{status:404})});
  assert.equal((await request(http).response).status,404);
});
test('升级可重新下载损坏条目，激活标记写失败保留其他缓存',async()=>{
  const env=environment({previous:true}),key='magiclore-%2F-previous-visited';
  env.cacheMap.get(key).match=broken;
  await env.run('install');assert.ok(env.requests.includes('/bazi_web.html'));
  (await env.caches.open('magiclore-%2F-state')).put=broken;
  await env.run('activate');assert.ok(env.claimed);assert.ok(env.cacheMap.has(key));
});
test('安装写缓存失败不激活、不删除原版，可再次尝试升级',async()=>{
  const env=environment({previous:true}),open=env.caches.open;
  env.caches.open=async key=>key.endsWith('-core')?{put:broken}:open(key);
  await assert.rejects(env.run('install'));assert.equal(env.claimed,false);
  assert.ok(env.cacheMap.has('magiclore-%2F-previous-visited'));
  env.caches.open=open;await env.run('install');await env.run('activate');assert.ok(env.claimed);
});
