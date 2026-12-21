// Service worker for hvac.html only (registered with scope "./hvac.html").
// Lets the HVAC app open without internet: the page is taken from the network when it answers
// (so the newest version is always used) and from the copy on the tablet when it does not.
// Requests to OneDrive / Microsoft sign-in / CDNs are not touched.
const CACHE='hvac-app-v1';
const PAGE='./hvac.html';
const NET_TIMEOUT=4000;   // ms: slow mobile network → use the tablet copy

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.add(new Request(PAGE,{cache:'reload'}))).catch(()=>{}).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('hvac-app-')&&k!==CACHE).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||r.mode!=='navigate')return;   // only the page itself
  const u=new URL(r.url);
  if(u.origin!==location.origin||!/\/hvac\.html$/.test(u.pathname))return;
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const net=fetch(r,{cache:'no-store'}).then(res=>{
      if(res&&res.ok)cache.put(PAGE,res.clone()).catch(()=>{});
      return res;
    });
    net.catch(()=>{});   // a late network error after the tablet copy was used is not an error
    const timeout=new Promise(res=>setTimeout(()=>res(null),NET_TIMEOUT));
    try{
      const first=await Promise.race([net,timeout]);
      if(first&&first.ok)return first;
      const cached=await cache.match(PAGE);
      if(cached)return cached;
      return first||await net;   // no copy on the tablet yet: wait for the network
    }catch(err){
      const cached=await cache.match(PAGE);
      if(cached)return cached;
      throw err;
    }
  })());
});
