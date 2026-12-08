
const cacheName = "beyond-the-mist-7406f2c3e6a8";
const shell = ["./","./index.html","./manifest.webmanifest","./favicon.ico","./assets/arkel-sunset-BUzEb2Hd.png","./assets/01-border-FCUrmF5J.png","./assets/02-oath-D4ea8X4v.png","./assets/03-research-BZ69tOSn.png","./assets/05-keepers-wxcX_Y_W.png","./assets/04-frontiers-Bj041ASR.png","./assets/06-memory-BrUDKuGO.png","./assets/08-factions-ejG18cv-.png","./assets/07-throne-D225RKy_.png","./assets/forest-camp-DyfqDggK.png","./assets/TITLE_arkel-DI865uiI.png","./assets/09-voices-DEAX87tm.png","./assets/R01-01_everlin_ruins-wTDxDXwt.png","./assets/R01-02_forgotten_woods-BSTwTYtc.png","./assets/R01-04_mist_wolves_den-DtjNCqsS.png","./assets/border-heath-BLqOGehA.png","./assets/index-R9XbSL5m.css","./assets/game-BKYMvxeM.css","./assets/index-DFd53mtG.js","./assets/art-CaiNNXXE.js","./assets/game-BfBin4aK.js","./assets/preload-helper-Ct5FWWRu.js","./assets/content-b6gaIi3d.js","./assets/battle-ncccDiNB.js","./assets/world-D8TU5Tro.js"];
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
