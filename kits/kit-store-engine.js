/* ============================================================================
   SPARK SOUND KIT STORE ENGINE v1.0.0 · Dec 30, 2026, Trevor's order
   Engine side of Spark's Sound Kit Library: download, resume, verify, store,
   update, remove and load downloadable sound kits, and resolve the kit
   references saved in projects.

   - Exposes window.sparkKitStoreEngine. kits/kit-loader.js (the facade) calls
     getBaseUrl, setBaseUrl, list, isOnDevice, download, load, remove,
     listInstalled and getStorageUsage when this file is loaded first.
   - Downloads every file in a kit's manifest files[] ({ path, bytes, sha256 })
     and verifies size and SHA-256 (crypto.subtle) before a kit counts as
     installed.
   - Progress: per file and total. Cancel: AbortSignal. Resume: completed files
     and partial bytes are kept on the device; an interrupted file continues
     with an HTTP Range request when the server supports it, otherwise that
     file restarts.
   - Updates download only files whose sha256 changed and keep the installed
     version until the new version has fully verified.
   - Storage: IndexedDB (works offline on web and in the Electron desktop app).
     desktop/preload.js exposes no file storage today, so the desktop app uses
     the same IndexedDB store. See storageBackend() / desktopNeeds.
   - Projects stay pinned to their kit version: an older installed version is
     kept while a project references it (garbage-collected by remove()).
   - Network: same-origin kit URLs only. Nothing is collected, tracked or sent.
   ============================================================================ */
(function () {
  'use strict';
  if (typeof window === 'undefined' || window.sparkKitStoreEngine) return;

  var VERSION = '1.0.0';
  var DB_NAME = 'sparkKitStoreEngineV1';
  var DB_VERSION = 1;
  var S_FILES = 'files';     // key kitId|version|path  -> verified file bytes
  var S_KITS = 'kits';       // key kitId|version        -> installed version record
  var S_STATE = 'state';     // key kitId                -> active version pointer
  var S_PARTIAL = 'partial'; // key kitId|version|path   -> in-progress download bytes
  var S_META = 'meta';       // key 'manifest'           -> last good manifest (offline list)
  var PARTIAL_FLUSH_BYTES = 64 * 1024;
  var ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
  var SHA_RE = /^[0-9a-f]{64}$/;

  var baseUrl = '/kits';
  var manifestMem = null;
  var dbPromise = null;
  var kitLocks = Object.create(null);

  /* ---------------------------------------------------------------- errors */
  function kitError(code, message, extra) {
    var e = new Error(message);
    e.name = 'SparkKitError';
    e.code = code;
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  function abortError() {
    var e;
    try { e = new DOMException('Kit download cancelled.', 'AbortError'); }
    catch (_e) { e = new Error('Kit download cancelled.'); e.name = 'AbortError'; }
    try { e.code = 'ABORTED'; } catch (_e2) { /* DOMException.code is read-only */ }
    return e;
  }
  function isAbort(e) { return !!e && (e.name === 'AbortError' || e.code === 'ABORTED'); }
  function throwIfAborted(signal) { if (signal && signal.aborted) throw abortError(); }

  /* ------------------------------------------------------------- base URL */
  function normalizeBase(u) {
    var s = String(u == null ? '/kits' : u).trim() || '/kits';
    var url;
    try { url = new URL(s, window.location.href); }
    catch (_e) { throw kitError('BAD_BASE_URL', 'Kit base URL is not valid.'); }
    if (url.origin !== window.location.origin) {
      throw kitError('OFF_ORIGIN', 'Kit base URL must be on Spark\'s own origin.');
    }
    if (url.search || url.hash) throw kitError('BAD_BASE_URL', 'Kit base URL must not have a query or hash.');
    return url.pathname.replace(/\/+$/, '') || '';
  }
  function getBaseUrl() { return baseUrl || '/'; }
  function setBaseUrl(u) {
    baseUrl = normalizeBase(u);
    manifestMem = null;
    return getBaseUrl();
  }
  try { baseUrl = normalizeBase('/kits'); } catch (_e) { baseUrl = '/kits'; }

  function safeRelPath(p) {
    if (typeof p !== 'string' || !p) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.charAt(0) === '/' || p.indexOf('\\') !== -1) return null;
    if (/[?#\u0000-\u001f]/.test(p)) return null;
    var parts = p.split('/');
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] === '' || parts[i] === '.' || parts[i] === '..') return null;
    }
    return parts.map(encodeURIComponent).join('/');
  }
  function fileUrl(relPath) {
    var safe = safeRelPath(relPath);
    if (!safe) throw kitError('BAD_PATH', 'Kit file path is not allowed: ' + String(relPath));
    var url = new URL((baseUrl || '') + '/' + safe, window.location.href);
    if (url.origin !== window.location.origin) throw kitError('OFF_ORIGIN', 'Kit file URL is off-origin.');
    return url.href;
  }
  function sameOrigin(u) {
    try { return new URL(u, window.location.href).origin === window.location.origin; }
    catch (_e) { return false; }
  }

  /* -------------------------------------------------------------- storage */
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') { reject(kitError('NO_STORAGE', 'IndexedDB is unavailable.')); return; }
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (ev) {
        var db = ev.target.result;
        [S_FILES, S_KITS, S_STATE, S_PARTIAL, S_META].forEach(function (n) {
          if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'key' });
        });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); dbPromise = null; };
        resolve(db);
      };
      req.onerror = function () { dbPromise = null; reject(req.error || kitError('NO_STORAGE', 'Could not open kit storage.')); };
    });
    return dbPromise;
  }
  function tx(stores, mode, fn) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(stores, mode);
        var out;
        t.oncomplete = function () { resolve(out); };
        t.onerror = function () { reject(t.error || kitError('STORAGE', 'Kit storage operation failed.')); };
        t.onabort = function () { reject(t.error || kitError('STORAGE', 'Kit storage operation was aborted.')); };
        var r = fn(t);
        if (r && typeof r === 'object' && 'onsuccess' in r) r.onsuccess = function () { out = r.result; };
        else out = r;
      });
    });
  }
  function get(store, key) { return tx([store], 'readonly', function (t) { return t.objectStore(store).get(key); }).then(function (v) { return v || null; }); }
  function getAll(store) { return tx([store], 'readonly', function (t) { return t.objectStore(store).getAll(); }).then(function (v) { return Array.isArray(v) ? v : []; }); }
  function put(store, val) { return tx([store], 'readwrite', function (t) { t.objectStore(store).put(val); return val; }); }
  function del(store, key) { return tx([store], 'readwrite', function (t) { t.objectStore(store).delete(key); return true; }); }

  function fkey(kitId, version, path) { return kitId + '|' + version + '|' + path; }
  function vkey(kitId, version) { return kitId + '|' + version; }

  function storageBackend() {
    var d = window.sparkDesktop;
    var desktopFiles = !!(d && (d.kitFiles || d.files || d.fs));
    return {
      backend: desktopFiles ? 'desktop-files-available-but-unused' : 'indexeddb',
      isDesktopApp: !!(d && d.isDesktopApp),
      desktopNeeds: 'desktop/preload.js exposes no kit file storage (only isDesktopApp, isOfflineBundle, engine, platform, arch, version, openExternal, retryOnline). ' +
        'The desktop app therefore stores kits in IndexedDB under its http://127.0.0.1:<port> origin, which persists offline. ' +
        'For local-file storage the desktop app would need an async bridge, e.g. sparkDesktop.kitFiles = { read(kitId, version, path), write(kitId, version, path, bytes), remove(kitId, version?, path?), list() }, backed by ipcMain handlers writing under the app\'s userData folder.'
    };
  }

  /* ------------------------------------------------------------- manifest */
  function validateManifest(m) {
    if (!m || typeof m !== 'object' || !Array.isArray(m.kits)) throw kitError('BAD_MANIFEST', 'Sound Kit manifest is invalid or corrupted.');
    m.kits.forEach(function (k) {
      if (!k || typeof k.id !== 'string' || typeof (k.title || k.name) !== 'string' || typeof k.path !== 'string') {
        throw kitError('BAD_MANIFEST', 'Sound Kit manifest contains a malformed kit entry.');
      }
    });
    return m;
  }
  function fetchManifest(opts) {
    opts = opts || {};
    if (manifestMem && !opts.forceRefresh) return Promise.resolve(manifestMem);
    var url = new URL((baseUrl || '') + '/manifest.json', window.location.href).href;
    return fetch(url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'error' })
      .then(function (res) {
        if (!res.ok) throw kitError('HTTP', 'Could not load kit catalog (HTTP ' + res.status + ').', { status: res.status });
        return res.json();
      })
      .then(function (m) {
        validateManifest(m);
        manifestMem = m;
        put(S_META, { key: 'manifest', data: m, savedAt: Date.now() }).catch(function () {});
        return m;
      })
      .catch(function (err) {
        if (opts.noFallback) throw err;
        return get(S_META, 'manifest').then(function (row) {
          if (row && row.data && Array.isArray(row.data.kits)) { manifestMem = row.data; return row.data; }
          throw err;
        }, function () { throw err; });
      });
  }
  function findKit(m, kitId) {
    for (var i = 0; i < m.kits.length; i++) if (m.kits[i].id === kitId) return m.kits[i];
    return null;
  }
  function checkId(kitId) {
    kitId = String(kitId == null ? '' : kitId);
    if (!ID_RE.test(kitId)) throw kitError('BAD_KIT_ID', 'Invalid kit id.');
    return kitId;
  }
  /* files[] for a kit; a kit without files[] falls back to its kit.json path
     (size/hash then cannot be checked against the manifest, only JSON validity). */
  function kitFiles(entry) {
    var out = [];
    if (Array.isArray(entry.files) && entry.files.length) {
      entry.files.forEach(function (f) {
        if (!f || !safeRelPath(f.path)) throw kitError('BAD_MANIFEST', 'Kit "' + entry.id + '" has an invalid file path.');
        var sha = typeof f.sha256 === 'string' ? f.sha256.toLowerCase() : null;
        if (sha && !SHA_RE.test(sha)) sha = null; // placeholder / not yet computed
        out.push({ path: f.path, bytes: (typeof f.bytes === 'number' && f.bytes >= 0) ? f.bytes : null, sha256: sha });
      });
    } else {
      if (!safeRelPath(entry.path)) throw kitError('BAD_MANIFEST', 'Kit "' + entry.id + '" has an invalid path.');
      out.push({ path: entry.path, bytes: null, sha256: null });
    }
    if (!out.some(function (f) { return f.path === entry.path; })) {
      throw kitError('BAD_MANIFEST', 'Kit "' + entry.id + '" files[] does not include its kit.json.');
    }
    return out;
  }
  function entryVersion(entry) { return String(entry.version || '1.0.0'); }

  /* --------------------------------------------------------------- hashing */
  function sha256Hex(buf) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(kitError('NO_CRYPTO', 'SHA-256 verification needs a secure context (https or localhost).'));
    return crypto.subtle.digest('SHA-256', buf).then(function (h) {
      var b = new Uint8Array(h), s = '';
      for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
      return s;
    });
  }
  function toU8(data) {
    if (!data) return new Uint8Array(0);
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    return new Uint8Array(0);
  }
  function verifyBytes(file, u8) {
    if (file.bytes != null && u8.byteLength !== file.bytes) {
      return Promise.reject(kitError('SIZE_MISMATCH', 'Kit file "' + file.path + '" has ' + u8.byteLength + ' bytes, expected ' + file.bytes + '.', { path: file.path }));
    }
    if (!file.sha256) return Promise.resolve(true);
    return sha256Hex(u8).then(function (hex) {
      if (hex !== file.sha256) throw kitError('HASH_MISMATCH', 'Kit file "' + file.path + '" failed its SHA-256 check.', { path: file.path });
      return true;
    });
  }

  /* ------------------------------------------------------------ installed */
  function getState(kitId) { return get(S_STATE, kitId); }
  function installedVersions(kitId) {
    return getAll(S_KITS).then(function (rows) { return rows.filter(function (r) { return r.kitId === kitId; }); });
  }
  function activeRecord(kitId) {
    return getState(kitId).then(function (st) {
      if (!st || !st.activeVersion) return null;
      return get(S_KITS, vkey(kitId, st.activeVersion));
    });
  }
  function versionComplete(rec) {
    if (!rec || !Array.isArray(rec.files)) return Promise.resolve(false);
    return Promise.all(rec.files.map(function (f) {
      return get(S_FILES, fkey(rec.kitId, rec.version, f.path)).then(function (row) { return !!row && toU8(row.data).byteLength === f.storedBytes; });
    })).then(function (oks) { return oks.every(Boolean); });
  }

  /* ------------------------------------------------------------- download */
  function withKitLock(kitId, fn) {
    var prev = kitLocks[kitId] || Promise.resolve();
    var run = prev.catch(function () {}).then(fn);
    kitLocks[kitId] = run.catch(function () {});
    return run;
  }

  function concat(chunks, total) {
    var out = new Uint8Array(total), off = 0;
    chunks.forEach(function (c) { out.set(c, off); off += c.byteLength; });
    return out;
  }

  /* Fetch one file, resuming a stored partial when possible. Resolves verified bytes. */
  function fetchFile(kitId, version, file, signal, onBytes) {
    var pkey = fkey(kitId, version, file.path);
    return get(S_PARTIAL, pkey).then(function (part) {
      var have = new Uint8Array(0);
      if (part && part.sha256 === file.sha256 && part.bytes === file.bytes) {
        have = toU8(part.data);
        if (file.bytes != null && have.byteLength >= file.bytes) have = new Uint8Array(0);
      }
      return attempt(have, true);
    });

    function attempt(have, allowRange) {
      throwIfAborted(signal);
      var useRange = allowRange && have.byteLength > 0;
      var headers = {};
      if (useRange) headers.Range = 'bytes=' + have.byteLength + '-';
      var init = { cache: 'no-store', credentials: 'same-origin', redirect: 'error', headers: headers };
      if (signal) init.signal = signal;
      return fetch(fileUrl(file.path), init).then(function (res) {
        if (res.redirected || (res.url && !sameOrigin(res.url))) throw kitError('OFF_ORIGIN', 'Kit download was redirected off-origin.');
        var resumed = false;
        if (useRange && res.status === 206) {
          var cr = res.headers.get('Content-Range') || '';
          var m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(cr.trim());
          if (m && Number(m[1]) === have.byteLength) resumed = true;
        }
        if (!resumed && !(res.status >= 200 && res.status < 300)) {
          if (useRange && res.status === 416) return attempt(new Uint8Array(0), false);
          throw kitError('HTTP', 'Download failed for "' + file.path + '" (HTTP ' + res.status + ').', { status: res.status, path: file.path });
        }
        if (res.status === 206 && !resumed) {
          // Partial response we cannot place (bad Content-Range): refetch the whole file.
          if (useRange) return attempt(new Uint8Array(0), false);
          throw kitError('HTTP', 'Unexpected partial response for "' + file.path + '".', { status: 206, path: file.path });
        }
        if (useRange && !resumed) have = new Uint8Array(0); // server ignored Range: restart this file
        return readBody(res, have, resumed);
      }, function (err) {
        if (isAbort(err) || (signal && signal.aborted)) throw abortError();
        throw kitError('NETWORK', 'Network error while downloading "' + file.path + '".', { path: file.path, cause: err });
      });
    }

    function readBody(res, have, resumed) {
      var pkey2 = fkey(kitId, version, file.path);
      var chunks = [];
      var got = 0;
      var base = have.byteLength;
      var sinceFlush = 0;
      var flushing = Promise.resolve();
      function snapshot() {
        var all = concat([have].concat(chunks), base + got);
        return all;
      }
      function flush() {
        var data = snapshot();
        sinceFlush = 0;
        flushing = flushing.then(function () {
          return put(S_PARTIAL, { key: pkey2, kitId: kitId, version: version, path: file.path, sha256: file.sha256, bytes: file.bytes, data: data, savedAt: Date.now() });
        }).catch(function () {});
        return flushing;
      }
      onBytes(base, true);
      function finish() {
        var all = snapshot();
        return verifyBytes(file, all).then(function () {
          return del(S_PARTIAL, pkey2).catch(function () {});
        }).then(function () { return all; }, function (err) {
          return del(S_PARTIAL, pkey2).catch(function () {}).then(function () { throw err; });
        });
      }
      function interrupted(err) {
        return flush().then(function () { return flushing; }).then(function () {
          if (isAbort(err) || (signal && signal.aborted)) throw abortError();
          throw kitError('NETWORK', 'Download of "' + file.path + '" was interrupted.', { path: file.path, cause: err });
        });
      }
      if (!res.body || typeof res.body.getReader !== 'function') {
        return res.arrayBuffer().then(function (ab) {
          chunks.push(new Uint8Array(ab)); got += ab.byteLength; onBytes(base + got, false);
          return finish();
        }, interrupted);
      }
      var reader = res.body.getReader();
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return finish();
          var c = r.value instanceof Uint8Array ? r.value : new Uint8Array(r.value);
          chunks.push(c); got += c.byteLength; sinceFlush += c.byteLength;
          onBytes(base + got, false);
          var p = sinceFlush >= PARTIAL_FLUSH_BYTES ? flush() : Promise.resolve();
          return p.then(pump);
        }, interrupted);
      }
      return pump();
    }
  }

  function download(kitId, opts) {
    opts = opts || {};
    try { kitId = checkId(kitId); } catch (e) { return Promise.reject(e); }
    var signal = opts.signal || null;
    return withKitLock(kitId, function () { return downloadLocked(kitId, opts, signal); });
  }

  function downloadLocked(kitId, opts, signal) {
    throwIfAborted(signal);
    // Always re-read the catalog so a download never verifies against a stale manifest.
    return fetchManifest({ forceRefresh: true, noFallback: true }).then(function (m) {
      var entry = findKit(m, kitId);
      if (!entry) throw kitError('NOT_FOUND', 'Sound kit "' + kitId + '" was not found in the catalog.');
      var version = entryVersion(entry);
      var files = kitFiles(entry);
      var total = files.reduce(function (s, f) { return s + (f.bytes || 0); }, 0) || (entry.totalBytes || entry.sizeBytes || 0);
      var progress = files.map(function () { return 0; });
      var reused = files.map(function () { return false; });

      function report(i, phase) {
        var loaded = progress.reduce(function (s, v) { return s + v; }, 0);
        var info = {
          kitId: kitId, version: version, phase: phase || 'download',
          loaded: loaded, total: total, ratio: total ? Math.min(1, loaded / total) : 0,
          fileIndex: i, fileCount: files.length,
          file: i == null ? null : {
            path: files[i].path, loaded: progress[i], total: files[i].bytes || 0,
            ratio: files[i].bytes ? Math.min(1, progress[i] / files[i].bytes) : 0, reused: reused[i]
          }
        };
        try { if (typeof opts.onProgress === 'function') opts.onProgress(info); } catch (_e) {}
        try { if (i != null && typeof opts.onFileProgress === 'function') opts.onFileProgress(info.file, info); } catch (_e) {}
      }

      return Promise.all([activeRecord(kitId), installedVersions(kitId)]).then(function (pair) {
        var active = pair[0];
        var installed = pair[1];
        // Already installed at this version and complete: nothing to fetch.
        var same = installed.filter(function (r) { return r.version === version; })[0];
        var sameCheck = same ? versionComplete(same) : Promise.resolve(false);
        return sameCheck.then(function (ok) {
          if (ok && same && !opts.force) {
            files.forEach(function (f, i) { progress[i] = f.bytes || 0; reused[i] = true; report(i, 'cached'); });
            if (active && active.version !== version) {
              return put(S_STATE, { key: kitId, kitId: kitId, activeVersion: version, updatedAt: Date.now() });
            }
            return null;
          }
          // Files available locally from any installed version, matched by path + sha256.
          return Promise.all(installed.map(function (r) { return versionComplete(r).then(function (c) { return c ? r : null; }); }))
            .then(function (complete) {
              var local = complete.filter(Boolean);
              var chain = Promise.resolve();
              var results = [];
              files.forEach(function (f, i) {
                chain = chain.then(function () {
                  throwIfAborted(signal);
                  var src = null;
                  if (f.sha256) {
                    local.forEach(function (r) {
                      if (!src && r.files.some(function (lf) { return lf.path === f.path && lf.sha256 === f.sha256; })) src = r;
                    });
                  }
                  if (!src) {
                    // A file of this version that already verified before an earlier interruption.
                    return get(S_FILES, fkey(kitId, version, f.path)).then(function (row) {
                      if (!row || row.sha256 !== f.sha256) return null;
                      var u8 = toU8(row.data);
                      return verifyBytes(f, u8).then(function () { return u8; }, function () { return null; });
                    }).then(function (u8) {
                      if (!u8) return fetchOne();
                      reused[i] = true; progress[i] = u8.byteLength; report(i, 'cached');
                      results[i] = u8;
                    });
                  }
                  if (src) {
                    return get(S_FILES, fkey(kitId, src.version, f.path)).then(function (row) {
                      var u8 = toU8(row && row.data);
                      return verifyBytes(f, u8).then(function () {
                        reused[i] = true; progress[i] = u8.byteLength; report(i, 'reuse');
                        results[i] = u8;
                      }, function () { return fetchOne(); });
                    });
                  }
                  return fetchOne();
                  function fetchOne() {
                    return fetchFile(kitId, version, f, signal, function (n) {
                      progress[i] = n; report(i, 'download');
                    }).then(function (u8) {
                      progress[i] = u8.byteLength; report(i, 'verified');
                      results[i] = u8;
                      // Keep the verified file on the device so a later interruption does not lose it.
                      return put(S_FILES, { key: fkey(kitId, version, f.path), kitId: kitId, version: version, path: f.path, sha256: f.sha256, storedBytes: u8.byteLength, data: u8 });
                    });
                  }
                });
              });
              return chain.then(function () {
                throwIfAborted(signal);
                // Stage the new version's files, then verify every staged file again before switching.
                var writes = files.map(function (f, i) {
                  var u8 = results[i];
                  return put(S_FILES, { key: fkey(kitId, version, f.path), kitId: kitId, version: version, path: f.path, sha256: f.sha256, storedBytes: u8.byteLength, data: u8 });
                });
                return Promise.all(writes);
              }).then(function () {
                return Promise.all(files.map(function (f) {
                  return get(S_FILES, fkey(kitId, version, f.path)).then(function (row) {
                    if (!row) throw kitError('STORAGE', 'Kit file "' + f.path + '" was not stored.');
                    return verifyBytes(f, toU8(row.data));
                  });
                }));
              }).then(function () {
                var kitJsonIdx = files.map(function (f) { return f.path; }).indexOf(entry.path);
                var parsed = parseKit(results[kitJsonIdx], kitId);
                var rec = {
                  key: vkey(kitId, version), kitId: kitId, version: version,
                  title: parsed.title || parsed.name || entry.title || entry.name || kitId,
                  release: entry.release || parsed.release || 1,
                  kitPath: entry.path,
                  files: files.map(function (f, i) { return { path: f.path, bytes: f.bytes, sha256: f.sha256, storedBytes: results[i].byteLength }; }),
                  bytes: results.reduce(function (s, u) { return s + u.byteLength; }, 0),
                  downloadedAt: Date.now()
                };
                // Commit: record first, then move the active pointer. Older versions stay
                // stored so projects pinned to them keep working.
                return put(S_KITS, rec).then(function () {
                  return put(S_STATE, { key: kitId, kitId: kitId, activeVersion: version, updatedAt: Date.now() });
                });
              }).then(function () {
                report(null, 'done');
              });
            });
        });
      }).then(function () { return load(kitId); });
    });
  }

  function parseKit(u8, kitId) {
    var text;
    try { text = new TextDecoder('utf-8').decode(u8); } catch (_e) { text = ''; }
    var parsed;
    try { parsed = JSON.parse(text); } catch (_e) { throw kitError('BAD_KIT', 'Downloaded kit "' + kitId + '" is corrupted.'); }
    if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string') throw kitError('BAD_KIT', 'Downloaded kit "' + kitId + '" is invalid.');
    if (parsed.id !== kitId) throw kitError('BAD_KIT', 'Downloaded kit id mismatch (' + parsed.id + ' vs ' + kitId + ').');
    return parsed;
  }

  /* ----------------------------------------------------------------- load */
  function pickRecord(kitId, version) {
    if (version) return get(S_KITS, vkey(kitId, String(version)));
    return activeRecord(kitId);
  }
  function load(kitId, opts) {
    opts = opts || {};
    try { kitId = checkId(kitId); } catch (e) { return Promise.reject(e); }
    return pickRecord(kitId, opts.version).then(function (rec) {
      if (!rec) return null;
      var jsonRow = rec.files.filter(function (f) { return f.path === rec.kitPath; })[0];
      if (!jsonRow) return null;
      return get(S_FILES, fkey(kitId, rec.version, rec.kitPath)).then(function (row) {
        if (!row) return null;
        var kit = parseKit(toU8(row.data), kitId);
        var getFile = function (path) { return getKitFile(kitId, rec.version, rec, path); };
        try {
          Object.defineProperty(kit, 'getFile', { value: getFile, enumerable: false, configurable: true });
          Object.defineProperty(kit, 'kitVersion', { value: rec.version, enumerable: false, configurable: true });
        } catch (_e) { kit.getFile = getFile; }
        return kit;
      });
    });
  }
  function getKitFile(kitId, version, rec, path) {
    path = String(path || '');
    var match = rec.files.filter(function (f) { return f.path === path; })[0];
    if (!match) {
      // also accept a path relative to the kit folder, e.g. "samples/kick.wav"
      var folder = rec.kitPath.indexOf('/') >= 0 ? rec.kitPath.slice(0, rec.kitPath.lastIndexOf('/') + 1) : '';
      match = rec.files.filter(function (f) { return f.path === folder + path.replace(/^\.?\//, ''); })[0];
    }
    if (!match) return Promise.resolve(null);
    return get(S_FILES, fkey(kitId, version, match.path)).then(function (row) {
      if (!row) return null;
      var u8 = toU8(row.data);
      return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    });
  }
  function getFile(kitId, path, opts) {
    opts = opts || {};
    try { kitId = checkId(kitId); } catch (e) { return Promise.reject(e); }
    return pickRecord(kitId, opts.version).then(function (rec) {
      if (!rec) return null;
      return getKitFile(kitId, rec.version, rec, path);
    });
  }

  /* --------------------------------------------------------------- status */
  function isOnDevice(kitId) {
    try { kitId = checkId(kitId); } catch (e) { return Promise.resolve(false); }
    return activeRecord(kitId).then(function (rec) { return rec ? versionComplete(rec) : false; }).catch(function () { return false; });
  }
  function listInstalled() {
    return getAll(S_STATE).then(function (states) {
      return Promise.all(states.map(function (st) {
        return get(S_KITS, vkey(st.kitId, st.activeVersion)).then(function (rec) {
          if (!rec) return null;
          return versionComplete(rec).then(function (ok) {
            if (!ok) return null;
            return installedVersions(st.kitId).then(function (all) {
              return {
                id: rec.kitId, version: rec.version, title: rec.title, release: rec.release,
                bytes: rec.bytes, downloadedAt: rec.downloadedAt,
                storedVersions: all.map(function (r) { return r.version; })
              };
            });
          });
        });
      }));
    }).then(function (rows) { return rows.filter(Boolean); }).catch(function () { return []; });
  }
  function list(opts) {
    opts = opts || {};
    return fetchManifest(opts).then(function (m) {
      return listInstalled().then(function (inst) {
        var byId = Object.create(null);
        inst.forEach(function (r) { byId[r.id] = r; });
        var out = {};
        Object.keys(m).forEach(function (k) { out[k] = m[k]; });
        out.kits = m.kits.map(function (k) {
          var c = {};
          Object.keys(k).forEach(function (f) { c[f] = k[f]; });
          var r = byId[k.id];
          c.onDevice = !!r;
          c.installedVersion = r ? r.version : null;
          c.upToDate = !!r && r.version === entryVersion(k);
          c.updateAvailable = !!r && r.version !== entryVersion(k);
          c.storedVersions = r ? r.storedVersions : [];
          return c;
        });
        out.engineVersion = VERSION;
        return out;
      });
    });
  }
  function getStorageUsage() {
    return Promise.all([getAll(S_FILES), getAll(S_PARTIAL), listInstalled(), getAll(S_KITS)]).then(function (p) {
      var kitBytes = 0, partialBytes = 0, stagedBytes = 0;
      var committed = Object.create(null);
      p[3].forEach(function (r) { committed[r.key] = true; });
      p[0].forEach(function (r) {
        if (committed[vkey(r.kitId, r.version)]) kitBytes += toU8(r.data).byteLength;
        else stagedBytes += toU8(r.data).byteLength;
      });
      p[1].forEach(function (r) { partialBytes += toU8(r.data).byteLength; });
      return { kitBytes: kitBytes, stagedBytes: stagedBytes, partialBytes: partialBytes, totalBytes: kitBytes + stagedBytes + partialBytes, kitCount: p[2].length, backend: 'indexeddb' };
    }).catch(function () { return { kitBytes: 0, partialBytes: 0, totalBytes: 0, kitCount: 0, backend: 'indexeddb' }; });
  }

  /* --------------------------------------------------------------- remove */
  function remove(kitId) {
    try { kitId = checkId(kitId); } catch (e) { return Promise.reject(e); }
    return withKitLock(kitId, function () {
      return Promise.all([getAll(S_FILES), getAll(S_PARTIAL)]).then(function (p) {
        var fk = p[0].filter(function (r) { return r.kitId === kitId; }).map(function (r) { return r.key; });
        var pk = p[1].filter(function (r) { return r.kitId === kitId; }).map(function (r) { return r.key; });
        return installedVersions(kitId).then(function (recs) {
          return tx([S_FILES, S_PARTIAL, S_KITS, S_STATE], 'readwrite', function (t) {
            fk.forEach(function (k) { t.objectStore(S_FILES).delete(k); });
            pk.forEach(function (k) { t.objectStore(S_PARTIAL).delete(k); });
            recs.forEach(function (r) { t.objectStore(S_KITS).delete(r.key); });
            t.objectStore(S_STATE).delete(kitId);
            return true;
          }).then(function () {
            return { kitId: kitId, removed: true, filesRemoved: fk.length, partialsRemoved: pk.length, versionsRemoved: recs.map(function (r) { return r.version; }) };
          });
        });
      });
    });
  }
  /* Drop stored versions of a kit that are neither active nor pinned by a project. */
  function pruneVersions(kitId, keepVersions) {
    kitId = checkId(kitId);
    var keep = (keepVersions || []).map(String);
    return withKitLock(kitId, function () {
      return Promise.all([getState(kitId), installedVersions(kitId), getAll(S_FILES), getAll(S_PARTIAL)]).then(function (p) {
        var st = p[0];
        if (st && st.activeVersion) keep.push(st.activeVersion);
        var drop = p[1].filter(function (r) { return keep.indexOf(r.version) === -1; });
        var dropV = drop.map(function (r) { return r.version; });
        return tx([S_FILES, S_PARTIAL, S_KITS], 'readwrite', function (t) {
          p[2].forEach(function (r) { if (r.kitId === kitId && dropV.indexOf(r.version) !== -1) t.objectStore(S_FILES).delete(r.key); });
          p[3].forEach(function (r) { if (r.kitId === kitId && dropV.indexOf(r.version) !== -1) t.objectStore(S_PARTIAL).delete(r.key); });
          drop.forEach(function (r) { t.objectStore(S_KITS).delete(r.key); });
          return dropV;
        });
      });
    });
  }

  /* ------------------------------------------------------- project refs */
  /* refs: [{ kitId, kitVersion, soundId }] (a layer's kitRef). Also accepts a
     project object with nested kitRef objects. */
  function collectRefs(input) {
    var refs = [];
    if (Array.isArray(input)) {
      input.forEach(function (r) { if (r && typeof r === 'object') refs.push(r.kitRef && typeof r.kitRef === 'object' ? r.kitRef : r); });
      return refs;
    }
    (function walk(o, depth) {
      if (!o || typeof o !== 'object' || depth > 12) return;
      if (Array.isArray(o)) { o.forEach(function (x) { walk(x, depth + 1); }); return; }
      if (o.kitRef && typeof o.kitRef === 'object' && typeof o.kitRef.kitId === 'string') refs.push(o.kitRef);
      Object.keys(o).forEach(function (k) { if (k !== 'kitRef') walk(o[k], depth + 1); });
    })(input, 0);
    return refs;
  }
  function resolveProjectKits(refs, opts) {
    opts = opts || {};
    var list_ = collectRefs(refs);
    var manifestP = fetchManifest(opts).catch(function () { return null; });
    return Promise.all([manifestP, getAll(S_KITS), getAll(S_STATE)]).then(function (p) {
      var m = p[0];
      var recs = p[1];
      var states = p[2];
      return Promise.all(recs.map(function (r) { return versionComplete(r).then(function (ok) { return ok ? r : null; }); })).then(function (okRecs) {
        var complete = okRecs.filter(Boolean);
        var kits = [];
        var byKit = Object.create(null);
        var out = { refs: [], onDevice: [], outdated: [], missing: [], manifestAvailable: !!m };
        list_.forEach(function (ref) {
          var kitId = String(ref.kitId || '');
          var kitVersion = ref.kitVersion != null ? String(ref.kitVersion) : null;
          var soundId = ref.soundId != null ? String(ref.soundId) : null;
          var entry = m ? findKit(m, kitId) : null;
          var manifestVersion = entry ? entryVersion(entry) : null;
          var st = states.filter(function (s) { return s.kitId === kitId; })[0];
          var activeVersion = st ? st.activeVersion : null;
          var versions = complete.filter(function (r) { return r.kitId === kitId; }).map(function (r) { return r.version; });
          var exact = kitVersion ? versions.indexOf(kitVersion) !== -1 : versions.length > 0;
          var status, useVersion = null;
          if (exact) { status = 'on-device'; useVersion = kitVersion || activeVersion; }
          else if (versions.length) { status = 'outdated'; useVersion = activeVersion && versions.indexOf(activeVersion) !== -1 ? activeVersion : versions[0]; }
          else status = 'missing';
          var soundFound = null;
          var row = {
            kitId: kitId, kitVersion: kitVersion, soundId: soundId,
            status: status,
            onDevice: versions.length > 0,
            exactVersionOnDevice: exact,
            installedVersion: activeVersion && versions.indexOf(activeVersion) !== -1 ? activeVersion : (versions[0] || null),
            storedVersions: versions,
            useVersion: useVersion,
            manifestVersion: manifestVersion,
            inManifest: !!entry,
            updateAvailable: !!(manifestVersion && activeVersion && manifestVersion !== activeVersion),
            downloadVersion: manifestVersion,
            fallback: status === 'missing' ? 'built-in' : null,
            soundFound: soundFound
          };
          out.refs.push(row);
        });
        // Sound existence check for refs whose version is stored.
        var checks = out.refs.map(function (row) {
          if (!row.useVersion || !row.soundId) return Promise.resolve();
          return load(row.kitId, { version: row.useVersion }).then(function (kit) {
            if (!kit) return;
            var ids = [];
            ['sounds', 'instruments'].forEach(function (k) { if (Array.isArray(kit[k])) kit[k].forEach(function (s) { if (s && s.id) ids.push(s.id); }); });
            if (Array.isArray(kit.drumKits)) kit.drumKits.forEach(function (d) { if (d && d.id) ids.push(d.id); });
            row.soundFound = ids.indexOf(row.soundId) !== -1;
          }).catch(function () {});
        });
        return Promise.all(checks).then(function () {
          out.refs.forEach(function (row) {
            var k = byKit[row.kitId];
            if (!k) {
              k = byKit[row.kitId] = { kitId: row.kitId, status: row.status, installedVersion: row.installedVersion, manifestVersion: row.manifestVersion, inManifest: row.inManifest, versionsNeeded: [] };
              kits.push(k);
            }
            if (row.kitVersion && k.versionsNeeded.indexOf(row.kitVersion) === -1) k.versionsNeeded.push(row.kitVersion);
            // worst status wins for the kit summary: missing > outdated > on-device
            var rank = { 'missing': 2, 'outdated': 1, 'on-device': 0 };
            if (rank[row.status] > rank[k.status]) k.status = row.status;
          });
          kits.forEach(function (k) {
            if (k.status === 'missing') out.missing.push(k);
            else if (k.status === 'outdated') { out.outdated.push(k); out.onDevice.push(k); }
            else out.onDevice.push(k);
          });
          out.kits = kits;
          return out;
        });
      });
    });
  }

  window.sparkKitStoreEngine = {
    version: VERSION,
    getBaseUrl: getBaseUrl,
    setBaseUrl: setBaseUrl,
    list: list,
    fetchManifest: fetchManifest,
    isOnDevice: isOnDevice,
    listInstalled: listInstalled,
    download: download,
    update: download,
    load: load,
    getFile: getFile,
    remove: remove,
    pruneVersions: pruneVersions,
    resolveProjectKits: resolveProjectKits,
    getStorageUsage: getStorageUsage,
    storageBackend: storageBackend
  };
})();
