// Cache hors connexion de l'app « Méliès ».
// Page et programme : réseau d'abord (toujours le programme du jour), cache si pas de réseau.
// Affiches, polices et icônes : cache d'abord, mises à jour en arrière-plan.
const VERSION = 'melies-v1';
const COEUR = ['./', 'manifest.webmanifest', 'icones/apple-touch-icon.png', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/favicon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(COEUR)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function reseauDabord(req, cle) {
  const reseau = fetch(req).then(rep => {
    if (rep.ok) { const copie = rep.clone(); caches.open(VERSION).then(c => c.put(cle || req, copie)); }
    return rep;
  });
  // Réseau lent (métro) : au bout de 4 s on sert la copie en cache si elle existe.
  const delai = new Promise(ok => setTimeout(ok, 4000)).then(() => caches.match(cle || req));
  return Promise.race([reseau.catch(() => caches.match(cle || req)), delai.then(r => r || reseau)])
    .then(r => r || caches.match('./'));
}

function cacheDabord(req) {
  return caches.match(req).then(enCache => {
    const reseau = fetch(req).then(rep => {
      if (rep.ok || rep.type === 'opaque') { const copie = rep.clone(); caches.open(VERSION).then(c => c.put(req, copie)); }
      return rep;
    }).catch(() => enCache);
    return enCache || reseau;
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') return e.respondWith(reseauDabord(req, './'));
  if (url.origin === location.origin && url.pathname.endsWith('programme.json')) return e.respondWith(reseauDabord(req));
  if (url.origin === location.origin || req.destination === 'image' || req.destination === 'font' || req.destination === 'style')
    return e.respondWith(cacheDabord(req));
});
