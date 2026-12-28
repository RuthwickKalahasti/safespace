// SafeSpace service worker: network-first for the site's own files (so updates show immediately),
// with a cached copy as an offline fallback. Firebase/EmailJS/other origins are never cached.
const CACHE = 'safespace-v11-spark';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'extras.js', 'data.js', 'i18n.js', 'config.js', 'reset-journal.html', 'motion.js', 'safety.js', 'privacy.html', 'terms.html', 'icon.svg', 'manifest.json','backup-crypto.js','admin-ui.js','operations.js','backup-verify.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('safespace-') && k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('admin') || u.pathname.includes('auth-action') || u.searchParams.has('oobCode')) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request).then(m => m || (e.request.mode==='navigate' ? caches.match('index.html') : Response.error()))));
});
