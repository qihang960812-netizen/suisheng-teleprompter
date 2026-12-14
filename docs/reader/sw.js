// Only cache this app's files. The user's scripts live in localStorage.
const PREFIX='suisheng-reader:'+self.registration.scope+':';
const CACHE=PREFIX+'4.1';
const ASSETS=['./','./index.html','./style.css?v=4','./app.js?v=4','./matcher.js?v=4','./voice.js?v=4','./storage.js?v=4','./extras.js?v=4','./seed.json','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
const urls=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await Promise.all(ASSETS.map(async path=>{
    const req=new Request(new URL(path,self.registration.scope),{cache:'reload',credentials:'same-origin'});
    const res=await fetch(req);
    if(!res.ok || res.redirected)throw new Error('Could not refresh app asset');
    const type=res.headers.get('Content-Type')||'';
    if(path.endsWith('.js?v=4') && !type.includes('javascript'))throw new Error('Invalid script');
    if((path==='./'||path==='./index.html')&&!(await res.clone().text()).includes('id="nextLine"'))throw new Error('Not the reader');
    await cache.put(req,res);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const names=await caches.keys();
  await self.clients.claim();
  await Promise.all(names.filter(name=>name.startsWith(PREFIX) && name!==CACHE).map(name=>caches.delete(name)));
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  const url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  const root=new URL(self.registration.scope);
  const isReader=req.mode==='navigate'&&(url.pathname===root.pathname||url.pathname===root.pathname+'index.html');
  if(!isReader&&!urls.has(req.url))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(isReader) {
      try{return await fetch(req)}
      catch{return await cache.match('./index.html')||Response.error()}
    }
    return await cache.match(req)||fetch(req);
  })());
});
