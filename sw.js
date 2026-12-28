// Guarda la página en el dispositivo para que abra sin internet.
// armar_web.py completa la versión y la lista de archivos.
const VERSION = 'libreta-40bfe07d06', ARCHIVOS = ["./", "estilos.css", "app.js", "archivos.js", "nube.js", "calculos.js", "datos.js", "manifest.webmanifest", "img/aula.jpg", "img/icono-180.png", "img/icono-192.png", "img/icono-512.png", "letras/lora.woff2", "letras/nunito-sans.woff2"];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('libreta-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
