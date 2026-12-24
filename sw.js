// Guarda os arquivos do app no aparelho para abrir sem internet.
const V = 'ms-v71';
const FILES = ['./', 'index.html', 'privacidade.html', 'excluir-conta.html', 'style.css', 'config.js', 'store.js', 'xlsx-lite.js', 'app.js', 'vendor/supabase-2.120.1.js', 'vendor/jspdf-4.2.1.min.js', 'manifest.webmanifest', 'icons/logo.svg', 'icons/app.svg', 'icons/app-192.png', 'icons/app-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Supabase vai direto
  // rede primeiro (pega versão nova), cai no cache se estiver offline
  // endereço mudou: o navegador recusa resposta redirecionada numa abertura de página, então manda ir para o novo
  e.respondWith(fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r.redirected && new URL(r.url).origin !== location.origin) return e.request.mode === 'navigate' ? Response.redirect(r.url) : Response.error(); const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
