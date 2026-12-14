// Bump VERSION for every deployment. Stage only the shell and previously visited assets.
const BASE=new URL('./',self.location.href),PREFIX='magiclore-'+encodeURIComponent(BASE.pathname)+'-';
const VERSION='20261214-G32a-local-1',RELEASE=PREFIX+VERSION,CORE=RELEASE+'-core',RUNTIME=RELEASE+'-visited',STATE=PREFIX+'state';
const core=['index.html','mobile.css','typography.css','home.css','entry-loader.js','app.web.js','notes.css','profiles.css','manifest.webmanifest','icons/icon-192.webp','icons/icon-512.webp','icons/icon-1024.webp','icons/apple-touch-icon.png','offline.html'];
// Optional data packs have their own lifecycle; rotate only release caches here.
const belongs=key=>(key.startsWith(PREFIX)&&!key.startsWith(PREFIX+'optional-')&&/-(core|visited)$/.test(key))||(BASE.pathname==='/'&&/^magiclore-20261024-[1-4]-/.test(key));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  try{
  const shell=await caches.open(CORE);
  const metadata=await fetch(new URL('asset-manifest.json',BASE),{cache:'reload'});
  if(!metadata.ok)throw Error('Missing release manifest');
  const manifest=await metadata.clone().json();
  await shell.put(new URL('asset-manifest.json',BASE),metadata);
  const sources=(await caches.keys()).filter(name=>belongs(name)&&![CORE,RUNTIME,STATE].includes(name));
  async function stage(path,cache){
    const request=new Request(new URL(path,BASE),{cache:'reload'});
    const file=path==='./'?'index.html':path,expected=manifest.files[file];
    if(!expected)throw Error('Unknown release asset: '+path);
    async function valid(response){
      if(!response?.ok)return false;
      const digest=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
      const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      return hash===expected||hash===manifest.gitFiles?.[file];
    }
    let response;
    for(const name of sources){
      try{
        const old=await (await caches.open(name)).match(request);
        if(await valid(old)){response=old;break;}
      }catch{} // A damaged old entry can be replaced from the network.
    }
    if(!response){
      response=await fetch(request);
      if(!await valid(response))throw Error('Incomplete deployment: '+path);
    }
    await cache.put(request,response);
  }
  const homeImages=Object.keys(manifest.files).filter(path=>path.startsWith("assets/home/brand/"));
  const shellFiles=new Set([...core,...homeImages]);
  await Promise.all([...shellFiles].map(path=>stage(path,shell)));
  // All used modules must stage successfully. Failure leaves the old worker active.
  let previous;
  try{
    const active=await (await caches.open(STATE)).match(new URL('active-release',BASE));
    if(active)previous=(await active.text())+'-visited';
  }catch{}
  if(!sources.includes(previous))previous=sources.filter(key=>key.endsWith('-visited')).pop();
  if(previous){
    const old=await caches.open(previous),next=await caches.open(RUNTIME),paths=new Set();
    for(const request of await old.keys()){
      const path=new URL(request.url).pathname.slice(BASE.pathname.length);
      if(manifest.files[path])paths.add(path);
      for(const dependency of manifest.modules[path]||[])paths.add(dependency);
    }
    await Promise.all([...paths].filter(path=>!shellFiles.has(path)).map(path=>stage(path,next)));
  }
  }catch(error){await caches.delete(CORE);await caches.delete(RUNTIME);throw error;}
})()));
// Updated alongside asset-manifest.json by build_pwa_manifest.py.
const manifestHash='5abc4964e8b33816b8e8979cc23260a329b6b9ed71cabd3106fc6824c75becbf';
async function digest(response){
  const bytes=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
async function verifiedAsset(cacheName,path,hashes,repair){
  const cache=await caches.open(cacheName),url=new URL(path,BASE);
  const valid=async r=>r?.ok&&hashes.includes(await digest(r.clone()));
  const cached=await cache.match(url);
  if(await valid(cached))return cached;
  if(!repair)return null;
  const fresh=await fetch(new Request(url,{cache:'reload'}));
  if(!await valid(fresh))return null;
  await cache.put(url,fresh);
  const stored=await cache.match(url);
  return await valid(stored)?stored:null;
}
async function minorLoaderReady(repair,clientUrl){
  const metadata=await verifiedAsset(CORE,'asset-manifest.json',[manifestHash],repair);
  if(!metadata)return false;
  const manifest=await metadata.json();
  // A first navigation can finish before this worker takes control.
  const page=new URL(clientUrl).pathname.slice(BASE.pathname.length);
  if(!['western_web.html','relationship.html'].includes(page))return false;
  for(const file of manifest.westernOffline){
    const cacheName=file.startsWith('assets/ephemeris/solar-')?PREFIX+'optional-solar':core.includes(file)?CORE:RUNTIME;
    if(!await verifiedAsset(cacheName,file,[manifest.files[file],manifest.gitFiles?.[file]],repair))return false;
  }
  return true;
}
self.addEventListener('message',event=>{
  if(event.data?.type==='ACTIVATE')self.skipWaiting();
  if(event.data?.type==='MINOR_OFFLINE_CHECK'&&event.ports?.[0]){
    event.waitUntil(minorLoaderReady(event.data.repair===true,event.source.url)
      .catch(()=>false).then(ready=>event.ports[0].postMessage(ready)));
  }
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  try{
    await (await caches.open(STATE)).put(new URL('active-release',BASE),new Response(RELEASE));
    for(const key of await caches.keys())if(belongs(key)&&key!==CORE&&key!==RUNTIME&&key!==STATE)await caches.delete(key);
  }catch{} // Keep the prior release when the activation marker cannot be persisted.
})()));
async function lookup(name,key){
  try{
    const response=await (await caches.open(name)).match(key);
    if(response?.ok&&!response.bodyUsed)return response;
  }catch{} // A cache miss or failed lookup must not block a network request.
}
async function remember(key,response){
  try{await (await caches.open(RUNTIME)).put(key,response);}
  catch{} // Quota and cache errors must never replace a successful response.
}
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;
  // Optional ephemerides have their own verified, content-addressed cache.
  if(url.pathname.startsWith(BASE.pathname+'assets/ephemeris/'))return;
  // Only static code and assets are cached. Records live separately in localStorage.
  if(!/\.(html|js|css|json|svg|png|webp|webmanifest)$/.test(url.pathname)&&url.pathname!==BASE.pathname)return;
  const retryLoader=url.pathname===BASE.pathname+'western-minor-v1.js'&&url.searchParams.has('minorRetry');
  url.search='';url.hash='';const key=url.pathname===BASE.pathname?new URL('index.html',BASE).href:url.href;
  let write;
  const result=(async()=>{
    const cached=await lookup(CORE,key)||await lookup(RUNTIME,key);
    if(cached&&!retryLoader)return cached;
    let response;
    try{response=await fetch(new Request(event.request,{cache:'reload'}));}
    catch{
      if(event.request.mode==='navigate'){
        const fallback=await lookup(CORE,new URL('offline.html',BASE).href);
        if(fallback)return fallback;
      }
      return new Response('Offline: first visit requires a connection',{status:503,headers:{'Content-Type':'text/plain'}});
    }
    if(response.ok&&response.type==='basic'&&response.status!==206){
      try{write=remember(key,response.clone());}catch{}
    }
    return response;
  })();
  event.respondWith(result);
  event.waitUntil(result.then(()=>write));
});



