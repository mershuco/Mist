import {createHash} from 'node:crypto';
import {defineConfig} from 'vite';

export default defineConfig({
  base: './',
  build: {target:'es2022'},
  plugins: [{
    name:'expedition-offline-shell',
    apply:'build',
    generateBundle(_options,bundle) {
      const files=['./','./index.html','./manifest.webmanifest','./favicon.ico',...Object.keys(bundle).filter(file=>!file.endsWith('.map')&&file!=='index.html').map(file=>'./'+file)];
      const cache='beyond-the-mist-'+createHash('sha256').update(files.join('\n')).digest('hex').slice(0,12);
      this.emitFile({type:'asset',fileName:'sw.js',source:`
const cacheName = ${JSON.stringify(cache)};
const shell = ${JSON.stringify(files)};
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
`});
    }
  }]
});
