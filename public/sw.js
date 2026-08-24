const CACHE_NAME = "pleiade-pwa-v1";

// Liste des fichiers essentiels mis en cache pour le mode hors-ligne
const ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.ico",
  "/LOGO1.png" // Indispensable pour que l'icône s'affiche hors-ligne
];

// Installation du Service Worker et mise en cache des ressources
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(
        ASSETS.map(url => {
          return cache.add(url).catch(err => 
            console.warn(`[SW] Échec de mise en cache pour : ${url}`, err)
          );
        })
      );
    })
  );
  // Force le SW à devenir actif immédiatement
  self.skipWaiting();
});

// Nettoyage des anciens caches pour éviter les conflits de version
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log("[SW] Nettoyage ancien cache :", cache);
            return caches.delete(cache);
          }
        })
      );
    })
  );
  // Permet au SW de contrôler les pages immédiatement
  self.clients.claim();
});

// Stratégie : Réseau d'abord, avec mise à jour du cache, sinon Cache (Network, falling back to cache)
self.addEventListener("fetch", (event) => {
  // On ignore les requêtes qui ne sont pas en GET
  if (event.request.method !== "GET") {
    return;
  }

  // On ignore les requêtes cross-origin (ex: Google Fonts, APIs, reCAPTCHA)
  // Le SW ne doit gérer que les ressources de sa propre origine.
  if (!event.request.url.startsWith(self.location.origin)) {
    return;
  }

  // Stratégie: Network First pour les ressources de la même origine
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // La requête réseau a réussi.
        // On met en cache la nouvelle version pour les futures utilisations hors-ligne.
        const responseToCache = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });
        return response;
      })
      .catch(() => {
        // La requête réseau a échoué (mode hors-ligne probable).
        // On cherche une correspondance dans le cache.
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          // Si la ressource n'est ni dans le réseau, ni dans le cache,
          // et que c'est une requête de navigation, on renvoie la page d'accueil.
          if (event.request.mode === 'navigate') {
            return caches.match('/');
          }
          // Pour les autres types de ressources (CSS, JS, images), si elles ne sont pas
          // en cache, l'échec est la seule option. Le navigateur gérera l'erreur.
        });
      })
  );
});