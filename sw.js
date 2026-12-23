// L1 local candidate. All paths are relative to the registration scope.
const base=new URL('./',self.location.href);
const prefix='magiclore-'+encodeURIComponent(base.pathname)+'-';
const version='L2-6e32239caca13f01ac78aa81f05bd2aec753902da15d8306950f8d4bac68020b',release=prefix+version;
const core=release+'-core',runtime=release+'-visited';
const checksum='373b627770124234468cd4d399979a0e352a5d7e8d4d7ecdd2862d27c6b08fc1';
const urlFor=name=>new URL(name,base).href;
async function matches(response,hash){
  if(!response?.ok||response.status!==200||response.redirected)return false;
  const bytes=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')===hash;
}
async function verified(name,hash,installing=false,repair=true){
  const url=urlFor(name);
  const cache=await caches.open(['asset-manifest.json','index.html','offline.html'].includes(name)?core:runtime);
  const prior=await cache.match(url);
  if(await matches(prior,hash))return prior;
  if(!repair)return null;
  const response=await fetch(url,{cache:'reload',redirect:'error'});
  if(!await matches(response,hash))throw Error('Invalid release asset '+name);
  await cache.put(url,response.clone());
  if(installing&&!await matches(await cache.match(url),hash))throw Error('Incomplete install '+name);
  return response;
}
const manifest=async installing=>(await verified('asset-manifest.json',checksum,installing)).json();
self.addEventListener('install',event=>event.waitUntil((async()=>{
  try{
    const {files}=await manifest(true);
    const pending=Object.entries(files);
    const tasks=await Promise.allSettled(Array.from({length:6},async()=>{
      while(pending.length){
        const [path,hash]=pending.shift();
        await verified(path,hash,true);
      }
    }));
    if(tasks.some(x=>x.status==='rejected'))throw Error('Incomplete release');
  }catch(error){
    await Promise.all([caches.delete(core),caches.delete(runtime)]);
    throw error;
  }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const state=await caches.open(prefix+'state');
  const hadRelease=await state.match(urlFor('active-release'));
  // Preserve drafts. Pre-upgrade tabs may only navigate until reloaded.
  if(hadRelease)for(const client of await self.clients.matchAll({includeUncontrolled:true})){
    if(client.url.startsWith(base.href))await state.put(urlFor('old/'+client.id),new Response('reload'));
  }
  await state.put(urlFor('active-release'),new Response(release));
  await self.clients.claim();
  for(const key of await caches.keys()){
    if(key.startsWith(prefix)&&/-(core|visited)$/.test(key)&&key!==core&&key!==runtime&&!key.startsWith(prefix+'optional-'))await caches.delete(key);
  }
})()));
self.addEventListener('message',event=>{
  if(event.data?.type==='ACTIVATE')event.waitUntil(self.skipWaiting());
  if(event.data?.type==='MINOR_OFFLINE_CHECK'&&event.ports?.[0]){
    event.waitUntil((async()=>{
      const {files,westernOffline}=await manifest();
      for(const path of westernOffline)if(!await verified(path,files[path],false,event.data.repair===true))return false;
      return true;
    })().catch(()=>false).then(ok=>event.ports[0].postMessage(ok)));
  }
});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
  const name=url.pathname.slice(base.pathname.length)||'index.html';
  event.respondWith((async()=>{
    const state=await caches.open(prefix+'state');
    if(request.mode==='navigate'){
      const id=event.resultingClientId||event.clientId;
      if(id)await state.delete(urlFor('old/'+id));
    }else if(event.clientId&&await state.match(urlFor('old/'+event.clientId))){
      return new Response('Reload required',{status:409});
    }
    if(name==='asset-manifest.json')return verified(name,checksum);
    const {files}=await manifest();
    if(!Object.hasOwn(files,name))return new Response('Unknown asset',{status:404});
    return verified(name,files[name]);
  })().catch(()=>new Response('Offline or damaged release',{status:503})));
});
