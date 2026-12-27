
const CACHE="fl-gestion-shell-v1";
const CORE=["./","./index.html","./agenda.html","./clientes.html","./caja.html","./servicios.html","./inventario.html","./equipo.html","./informes.html","./styles.css","./app.js","./manifest.webmanifest","./assets/fl-icon.svg"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{const req=event.request;if(req.method!=="GET")return;const url=new URL(req.url);if(url.origin!==location.origin)return;event.respondWith((async()=>{const cache=await caches.open(CACHE);if(req.mode==="navigate"){try{const fresh=await fetch(req);if(fresh.ok)cache.put(req,fresh.clone());return fresh}catch{return await cache.match(req)||await cache.match("./index.html")}}const cached=await cache.match(req);if(cached)return cached;try{const fresh=await fetch(req);if(fresh.ok)cache.put(req,fresh.clone());return fresh}catch{return new Response("Recurso no disponible sin conexión",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8"}})}})())});
self.addEventListener("message",event=>{if(event.data==="SKIP_WAITING")self.skipWaiting()});
