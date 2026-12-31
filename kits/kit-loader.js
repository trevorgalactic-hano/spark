/* ============================================================================
   SPARK SOUND KIT LOADER FACADE v1.0.0 · Dec 30, 2026
   Thin download/cache/load facade for Spark's Sound Kit Library.
   - Delegates to window.sparkKitStoreEngine (kits/kit-store-engine.js) when
     present so Spark Audio Engine can upgrade download/resume/cache/offline
     storage without touching instrument or UI code.
   - Includes a minimal built-in IndexedDB store so web & Electron work offline
     out of the box.
   - Device-only storage for user-imported local audio drum kits (never uploaded).
   - Configurable same-origin base URL (default "/kits"). Zero tracking.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkKitLoader) return;

  var DB_NAME = 'sparkSoundKitLibraryV1';
  var DB_VERSION = 1;
  var STORE_KITS = 'kits';
  var STORE_META = 'meta';
  var STORE_USER = 'userKits';

  var baseUrl = '/kits';
  var installedIds = Object.create(null);
  var manifestCache = null;
  var dbPromise = null;

  function engine() {
    return window.sparkKitStoreEngine || null;
  }

  function normalizeBase(u) {
    var s = String(u || '/kits').trim();
    if (!s) s = '/kits';
    return s.replace(/\/+$/, '');
  }

  function joinUrl(base, rel) {
    var r = String(rel || '').replace(/^\/+/, '');
    return normalizeBase(base) + '/' + r;
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable in this environment'));
        return;
      }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        if (!db.objectStoreNames.contains(STORE_KITS)) db.createObjectStore(STORE_KITS, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORE_USER)) db.createObjectStore(STORE_USER, { keyPath: 'id' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Failed to open kit storage')); };
    });
    return dbPromise;
  }

  function idbGet(storeName, key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(storeName, 'readonly');
        var req = tx.objectStore(storeName).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error || new Error('Storage read failed')); };
      });
    });
  }

  function idbPut(storeName, val) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(val);
        tx.oncomplete = function () { resolve(val); };
        tx.onerror = function () { reject(tx.error || new Error('Storage write failed')); };
      });
    });
  }

  function idbDelete(storeName, key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error || new Error('Storage delete failed')); };
      });
    });
  }

  function idbGetAll(storeName) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(storeName, 'readonly');
        var req = tx.objectStore(storeName).getAll();
        req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : []); };
        req.onerror = function () { reject(req.error || new Error('Storage scan failed')); };
      });
    });
  }

  function validateManifest(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.kits)) {
      throw new Error('Sound Kit manifest is invalid or corrupted.');
    }
    data.kits.forEach(function (k) {
      if (!k || typeof k.id !== 'string' || typeof (k.title || k.name) !== 'string' || typeof k.path !== 'string') {
        throw new Error('Sound Kit manifest contains a malformed kit entry.');
      }
    });
    return data;
  }

  function validateKit(data, expectedId) {
    if (!data || typeof data !== 'object' || typeof data.id !== 'string') {
      throw new Error('Downloaded kit file is invalid or corrupted.');
    }
    if (expectedId && data.id !== expectedId) {
      throw new Error('Downloaded kit id mismatch (' + data.id + ' vs ' + expectedId + ').');
    }
    if (!Array.isArray(data.sounds) && !Array.isArray(data.instruments) && !Array.isArray(data.drumKits)) {
      throw new Error('Downloaded kit contains no playable sounds.');
    }
    return data;
  }

  function refreshInstalledIndex() {
    var eng = engine();
    if (eng && typeof eng.listInstalled === 'function') {
      return Promise.resolve(eng.listInstalled()).then(function (arr) {
        installedIds = Object.create(null);
        (arr || []).forEach(function (k) { if (k && k.id) installedIds[k.id] = k.version || '1.0.0'; });
        return arr || [];
      }).catch(function () { return []; });
    }
    return idbGetAll(STORE_KITS).then(function (rows) {
      installedIds = Object.create(null);
      rows.forEach(function (r) { if (r && r.id) installedIds[r.id] = r.version || '1.0.0'; });
      return rows.map(function (r) {
        return {
          id: r.id,
          version: r.version || '1.0.0',
          title: r.title || r.name || r.id,
          release: r.release || 1,
          bytes: r.bytes || 0,
          downloadedAt: r.downloadedAt || 0
        };
      });
    }).catch(function () { return []; });
  }

  function getBaseUrl() {
    var eng = engine();
    if (eng && typeof eng.getBaseUrl === 'function') return eng.getBaseUrl();
    return baseUrl;
  }

  function setBaseUrl(url) {
    baseUrl = normalizeBase(url);
    manifestCache = null;
    var eng = engine();
    if (eng && typeof eng.setBaseUrl === 'function') eng.setBaseUrl(baseUrl);
    return baseUrl;
  }

  function list(opts) {
    opts = opts || {};
    var eng = engine();
    if (eng && typeof eng.list === 'function') {
      return Promise.resolve(eng.list(opts)).then(validateManifest);
    }
    if (manifestCache && !opts.forceRefresh) {
      return Promise.resolve(manifestCache);
    }
    var url = joinUrl(baseUrl, 'manifest.json');
    return fetch(url, { cache: opts.forceRefresh ? 'no-cache' : 'default' })
      .then(function (res) {
        if (!res.ok) throw new Error('Could not load kit catalog (HTTP ' + res.status + ').');
        return res.json();
      })
      .then(function (data) {
        validateManifest(data);
        manifestCache = data;
        idbPut(STORE_META, { key: 'manifest', data: data, savedAt: Date.now() }).catch(function () {});
        return data;
      })
      .catch(function (err) {
        if (opts.noFallback) throw err;
        return idbGet(STORE_META, 'manifest').then(function (cached) {
          if (cached && cached.data && Array.isArray(cached.data.kits)) {
            manifestCache = cached.data;
            return cached.data;
          }
          throw err;
        });
      });
  }

  function isOnDevice(kitId) {
    var eng = engine();
    if (eng && typeof eng.isOnDevice === 'function') {
      return Promise.resolve(eng.isOnDevice(kitId));
    }
    return idbGet(STORE_KITS, String(kitId)).then(function (row) {
      var ok = !!row;
      if (ok) installedIds[kitId] = row.version || '1.0.0';
      else delete installedIds[kitId];
      return ok;
    }).catch(function () { return false; });
  }

  function isOnDeviceSync(kitId) {
    return !!installedIds[String(kitId)];
  }

  function installedVersionSync(kitId) {
    return installedIds[String(kitId)] || null;
  }

  function download(kitId, opts) {
    opts = opts || {};
    var eng = engine();
    if (eng && typeof eng.download === 'function') {
      var passOpts = {
        onProgress: opts.onProgress,
        onFileProgress: opts.onFileProgress,
        signal: opts.signal,
        version: opts.version
      };
      return Promise.resolve(eng.download(kitId, passOpts)).then(function (res) {
        return refreshInstalledIndex().then(function () {
          // If engine returns metadata instead of parsed kit, load the kit so callers get the kit object
          if (res && (Array.isArray(res.sounds) || Array.isArray(res.instruments) || Array.isArray(res.drumKits))) {
            return res;
          }
          return load(kitId).then(function (kit) { return kit || res; });
        });
      });
    }
    return list().then(function (manifest) {
      var entry = null;
      for (var i = 0; i < manifest.kits.length; i++) {
        if (manifest.kits[i].id === kitId) { entry = manifest.kits[i]; break; }
      }
      if (!entry) throw new Error('Sound kit "' + kitId + '" was not found in the catalog.');
      if (typeof opts.onProgress === 'function') opts.onProgress({ kitId: kitId, loaded: 0, total: entry.totalBytes || entry.sizeBytes || 0, ratio: 0.1 });
      var url = joinUrl(baseUrl, entry.path);
      return fetch(url, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error('Download failed for "' + (entry.title || entry.name || kitId) + '" (HTTP ' + res.status + ').');
        return res.text();
      }).then(function (raw) {
        var parsed;
        try { parsed = JSON.parse(raw); }
        catch (_e) { throw new Error('Downloaded kit "' + (entry.title || kitId) + '" is corrupted.'); }
        validateKit(parsed, kitId);
        var byteLen = (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(raw).length : raw.length;
        var record = {
          id: kitId,
          version: parsed.version || entry.version || '1.0.0',
          title: parsed.title || parsed.name || entry.title || kitId,
          release: parsed.release || entry.release || 1,
          bytes: byteLen,
          downloadedAt: Date.now(),
          data: parsed
        };
        return idbPut(STORE_KITS, record).then(function () {
          installedIds[kitId] = record.version;
          if (typeof opts.onProgress === 'function') opts.onProgress({ kitId: kitId, loaded: byteLen, total: byteLen, ratio: 1 });
          return parsed;
        });
      });
    });
  }

  function load(kitId, opts) {
    var eng = engine();
    if (eng && typeof eng.load === 'function') {
      return Promise.resolve(eng.load(kitId, opts));
    }
    return idbGet(STORE_KITS, String(kitId)).then(function (row) {
      if (!row || !row.data) return null;
      installedIds[kitId] = row.version || '1.0.0';
      return row.data;
    });
  }

  function remove(kitId) {
    var eng = engine();
    if (eng && typeof eng.remove === 'function') {
      return Promise.resolve(eng.remove(kitId)).then(function (res) {
        delete installedIds[kitId];
        return refreshInstalledIndex().then(function () { return res; });
      });
    }
    return idbDelete(STORE_KITS, String(kitId)).then(function () {
      delete installedIds[kitId];
      return refreshInstalledIndex().then(function () { return true; });
    });
  }

  function resolveProjectKits(refs, opts) {
    var eng = engine();
    if (eng && typeof eng.resolveProjectKits === 'function') {
      return Promise.resolve(eng.resolveProjectKits(refs, opts));
    }
    // Minimal fallback when kit-store-engine.js is not loaded
    var tracks = [];
    if (Array.isArray(refs)) tracks = refs;
    else if (refs && Array.isArray(refs.tracks)) tracks = refs.tracks;
    return refreshInstalledIndex().then(function () {
      var missing = [], onDevice = [], outdated = [];
      var seen = Object.create(null);
      tracks.forEach(function (t) {
        var r = (t && t.kitRef) ? t.kitRef : t;
        if (!r || !r.kitId || seen[r.kitId]) return;
        seen[r.kitId] = true;
        var iv = installedIds[r.kitId] || null;
        if (!iv) missing.push({ kitId: r.kitId, status: 'missing', versionsNeeded: r.kitVersion ? [r.kitVersion] : [] });
        else if (r.kitVersion && iv !== r.kitVersion) {
          var o = { kitId: r.kitId, status: 'outdated', installedVersion: iv, versionsNeeded: [r.kitVersion] };
          outdated.push(o); onDevice.push(o);
        } else {
          onDevice.push({ kitId: r.kitId, status: 'on-device', installedVersion: iv, versionsNeeded: r.kitVersion ? [r.kitVersion] : [] });
        }
      });
      return { missing: missing, outdated: outdated, onDevice: onDevice, refs: [] };
    });
  }

  function listInstalled() {
    return refreshInstalledIndex();
  }

  /* Device-only user-imported audio kits (never uploaded) */
  function importUserKit(kitObj) {
    if (!kitObj || !kitObj.id || !kitObj.name || !kitObj.pads) {
      return Promise.reject(new Error('Invalid user kit data.'));
    }
    var bytes = 0;
    Object.keys(kitObj.pads).forEach(function (pad) {
      var p = kitObj.pads[pad];
      if (p && p.buffer && p.buffer.byteLength) bytes += p.buffer.byteLength;
    });
    var rec = {
      id: String(kitObj.id),
      name: String(kitObj.name),
      createdAt: kitObj.createdAt || Date.now(),
      bytes: bytes,
      userOwned: true,
      pads: kitObj.pads
    };
    return idbPut(STORE_USER, rec).then(function () { return rec; });
  }

  function listUserKits() {
    return idbGetAll(STORE_USER).then(function (rows) {
      return rows.map(function (r) {
        return {
          id: r.id,
          name: r.name,
          createdAt: r.createdAt || 0,
          bytes: r.bytes || 0,
          padCount: r.pads ? Object.keys(r.pads).length : 0,
          userOwned: true
        };
      });
    }).catch(function () { return []; });
  }

  function loadUserKit(id) {
    return idbGet(STORE_USER, String(id));
  }

  function removeUserKit(id) {
    return idbDelete(STORE_USER, String(id));
  }

  function getStorageUsage() {
    var eng = engine();
    var kitsP = (eng && typeof eng.getStorageUsage === 'function')
      ? Promise.resolve(eng.getStorageUsage())
      : idbGetAll(STORE_KITS).then(function (rows) {
          var b = 0;
          rows.forEach(function (r) { b += (r.bytes || 0); });
          return { kitBytes: b, kitCount: rows.length };
        }).catch(function () { return { kitBytes: 0, kitCount: 0 }; });
    var userP = listUserKits().then(function (rows) {
      var b = 0;
      rows.forEach(function (r) { b += (r.bytes || 0); });
      return { userKitBytes: b, userKitCount: rows.length };
    });
    return Promise.all([kitsP, userP]).then(function (pair) {
      var kb = pair[0].kitBytes != null ? pair[0].kitBytes : (pair[0].totalBytes || 0);
      var kc = pair[0].kitCount != null ? pair[0].kitCount : 0;
      var ub = pair[1].userKitBytes || 0;
      var uc = pair[1].userKitCount || 0;
      return {
        totalBytes: kb + ub,
        kitBytes: kb,
        userKitBytes: ub,
        kitCount: kc,
        userKitCount: uc
      };
    });
  }

  // Prime sync index on boot
  refreshInstalledIndex();

  window.sparkKitLoader = {
    version: '1.0.0',
    getBaseUrl: getBaseUrl,
    setBaseUrl: setBaseUrl,
    list: list,
    isOnDevice: isOnDevice,
    isOnDeviceSync: isOnDeviceSync,
    installedVersionSync: installedVersionSync,
    download: download,
    load: load,
    remove: remove,
    listInstalled: listInstalled,
    resolveProjectKits: resolveProjectKits,
    getStorageUsage: getStorageUsage,
    importUserKit: importUserKit,
    listUserKits: listUserKits,
    loadUserKit: loadUserKit,
    removeUserKit: removeUserKit
  };
})();
