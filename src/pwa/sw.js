const prefix='career_atelier_v1_shell_', cacheName=prefix+'BUILD_ID'
const files=/*FILES*/
const local=new Set(files.map(p=>new URL(p,self.registration.scope).href))
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(files.map(p=>new Request(p,{cache:'reload'}))))))
self.addEventListener('message',e=>{if(e.data==='ACTIVATE')e.waitUntil(self.skipWaiting())})
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim()
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k)
})()))
self.addEventListener('fetch',e=>{
 const r=e.request
 const target=new URL(r.url)
 target.hash=''
 if(r.method!=='GET'||!local.has(target.href)||r.headers.has('Authorization'))return
 e.respondWith(caches.open(cacheName).then(async c=>{
  const hit=await c.match(target.href)
  if(hit)return hit
  const response=await fetch(r)
  if(response.ok&&response.type==='basic')await c.put(target.href,response.clone()).catch(()=>{})
  return response
 }))
})
