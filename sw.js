// Tape works offline. It only ever deletes its own old "tape-shell-" caches.
const CACHE='tape-shell-v11';
const CORE=['./','index.html','styles.css','player.js','deck.js','fonts/inter.woff2','fonts/special-elite.woff2','assets/screw.webp','assets/icon-180.png','assets/icon-64.png','assets/deck.webp','assets/reel.webp','assets/spindle.webp','assets/plate.webp'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('tape-shell-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url), scope=new URL(self.registration.scope);
  if(e.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname)||u.pathname.startsWith(scope.pathname+'music/')) return;
  // newest first when online, the kept copy when not
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{ if(r.ok){ const copy=r.clone(); caches.open(CACHE).then(c=>c.put(e.request,copy)); } return r; })
    .catch(()=>caches.match(e.request,{cacheName:CACHE,ignoreSearch:true})));
});
