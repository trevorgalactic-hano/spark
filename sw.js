/* Spark Professional Service Worker v1.0.0 — Network-first so updates always appear immediately */
'use strict';

var CACHE_NAME = 'spark-pro-v1';
var CORE_ASSETS = [
  '/manifest.webmanifest',
  '/icons/spark-192.png',
  '/icons/spark-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(CORE_ASSETS).catch(function () {});
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

/* Sound Kit contents are persisted only by an explicit Download (IndexedDB, kits/kit-loader.js).
   The service worker must not cache kit contents or serve old copies as offline downloads. */
function isKitContent(url) {
  var base = '/kits/';
  if (url.pathname.indexOf(base) !== 0) return false;
  var rel = url.pathname.slice(base.length);
  return rel !== 'manifest.json' && rel !== 'kit-loader.js' && rel !== 'kit-store-engine.js';
}

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) {
          return caches.delete(k);
        })
      );
    }).then(function () {
      return caches.open(CACHE_NAME).then(function (cache) {
        return cache.keys().then(function (reqs) {
          return Promise.all(reqs.filter(function (r) {
            try { return isKitContent(new URL(r.url)); } catch (e) { return false; }
          }).map(function (r) { return cache.delete(r); }));
        });
      });
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (!req || req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  // Only handle same-origin HTTP(S) GET requests; never intercept Firebase/Stripe/external APIs
  if (url.origin !== self.location.origin) return;

  if (isKitContent(url)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(function () {
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
    );
    return;
  }

  // Network-first strategy: always fetch fresh updates from network, fall back to cache if offline
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(req, copy).catch(function () {});
        });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (cached) {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('/');
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      });
    })
  );
});
