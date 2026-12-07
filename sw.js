
const cacheName = "beyond-the-mist-cfad8e460d31";
const shell = ["./","./index.html","./manifest.webmanifest","./favicon.ico","./assets/TITLE_arkel-DI865uiI.png","./assets/03-research-BZ69tOSn.png","./assets/02-oath-D4ea8X4v.png","./assets/04-frontiers-Bj041ASR.png","./assets/08-factions-ejG18cv-.png","./assets/05-keepers-wxcX_Y_W.png","./assets/01-border-FCUrmF5J.png","./assets/09-voices-DEAX87tm.png","./assets/forest-camp-DyfqDggK.png","./assets/07-throne-D225RKy_.png","./assets/06-memory-BrUDKuGO.png","./assets/R01-04_mist_wolves_den-DtjNCqsS.png","./assets/R01-01_everlin_ruins-wTDxDXwt.png","./assets/R01-02_forgotten_woods-BSTwTYtc.png","./assets/index-Dc3TEfjy.css","./assets/game-CHIZwpDY.css","./assets/index-BQHvHSOn.js","./assets/art-CxeJUFsb.js","./assets/game-CdaQJ9_V.js","./assets/TITLE_arkel-DQTvAbke.js","./assets/battle-BPM9SMYq.js","./assets/world-DrVU3ZNe.js"];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('beyond-the-mist-') && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.open(cacheName)).match('./index.html')));
  } else {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request, {ignoreVary: true})).then(cached => cached || fetch(request)));
  }
});
