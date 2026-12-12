const C='cipher-v101',SHELL=['/','/index.html','/config.js','/manifest.webmanifest','/icon-192.png','/icon-512.png','/icon.svg','/icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(C).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))))});
self.addEventListener('notificationclick',e=>{e.notification.close();if(e.action==='read')return;const id=e.notification.data&&e.notification.data.id;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs[0];if(c){c.focus();c.postMessage({open:id})}else return self.clients.openWindow('/')}))});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(_){ }
  const title=d.title||'Cipher';const o={body:d.body||'New message',icon:'/icon-192.png',badge:'/icon-192.png',tag:d.tag||d.num||'msg',renotify:true,vibrate:[80,40,80],data:{id:d.kind==='ann'?'__ann__':(d.num||'')}};
  e.waitUntil(self.registration.showNotification(title,o));});
