// Service worker: офлайн-режим. Список файлов — в precache.json (tools/make-precache.mjs).
const PREFIX = 'verbum-';
let VERSION = 'dev';
const loadList = async () => { const r = await fetch('precache.json', { cache: 'no-store' }); const j = await r.json(); VERSION = j.version; return j; };

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const list = await loadList();
    const cache = await caches.open(PREFIX + VERSION);
    // по одному, чтобы одна ошибка не отменила установку
    await Promise.all(list.files.map((f) => cache.add(new Request(f, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const list = await loadList().catch(() => null);
    const keep = list ? PREFIX + list.version : null;
    for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== keep) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // внешние запросы (картинки из сети, ИИ) не трогаем
  const isFont = /\.woff2$/.test(url.pathname);
  e.respondWith((async () => {
    const cache = (await caches.keys()).filter((k) => k.startsWith(PREFIX)).sort().pop();
    const store = cache ? await caches.open(cache) : null;
    const match = async () => (store ? (await store.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await store.match('./index.html') || await store.match('./') : undefined) : undefined);
    if (isFont) { const hit = await match(); if (hit) return hit; }
    const isMusic = /\/music\/.+\.(mp3|ogg|m4a|opus)$/.test(url.pathname);
    // музыка: сначала кэш (файлы большие), Range-запросы (Safari/iOS) отвечаем из целого файла
    if (isMusic) {
      const hit = await match();
      if (hit) { const range = req.headers.get('range'); if (!range) return hit; const buf = await hit.arrayBuffer(); const m = /bytes=(\d*)-(\d*)/.exec(range); const start = +m[1] || 0; const end = m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
        return new Response(buf.slice(start, end + 1), { status: 206, headers: { 'content-type': hit.headers.get('content-type') || 'audio/mpeg', 'content-range': `bytes ${start}-${end}/${buf.byteLength}`, 'accept-ranges': 'bytes' } }); }
      if (req.headers.get('range')) return fetch(req);  // ещё не в кэше: обычная потоковая загрузка
    }
    try {
      const net = await fetch(req);
      if (net.ok && net.status === 200 && store) store.put(req, net.clone());
      return net;
    } catch {
      const hit = await match(); if (hit) return hit;
      return new Response('Нет сети и файла нет в кэше', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  })());
});
