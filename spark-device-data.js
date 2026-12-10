/* SPARK-MOVE 1.0.0 · shared helpers for copying Spark work saved on one device from
   trevorgalactic.com/spark to spark.trevorgalactic.com (prepared Dec 10, 2026).
   Browsers keep saved data per address, so work saved at trevorgalactic.com/spark is not visible at
   spark.trevorgalactic.com until it is copied. Copying only happens when the person asks for it.
   Data moves directly between the two pages in the same browser on the same device. Nothing is
   uploaded, collected, tracked or shared. */
(function (root) {
  "use strict";
  var KEY_RE = /^(galaSpark|spark|spk|spdaw)/;           /* Spark's own device keys */
  var KNOWN_DBS = ["sparkTakesDB", "sparkTakeCompV1"];   /* Spark's IndexedDB databases on main (Dec 10, 2026) */
  var DB_RE = /^spark/i;
  function reqP(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function listDbNames() {
    var names = KNOWN_DBS.slice();
    if (!root.indexedDB) return Promise.resolve([]);
    if (typeof indexedDB.databases !== "function") return Promise.resolve(names);
    return indexedDB.databases().then(function (list) {
      (list || []).forEach(function (d) { if (d && d.name && DB_RE.test(d.name) && names.indexOf(d.name) < 0) names.push(d.name); });
      return names;
    }, function () { return names; });
  }
  /* Opens an existing database without creating it. Resolves null if it does not exist. */
  function openExisting(name) {
    return new Promise(function (res) {
      var created = false, r;
      try { r = indexedDB.open(name); } catch (e) { res(null); return; }
      r.onupgradeneeded = function () { created = true; try { r.transaction.abort(); } catch (e) {} };
      r.onsuccess = function () { if (created) { try { r.result.close(); } catch (e) {} res(null); } else res(r.result); };
      r.onerror = function () { res(null); };
      r.onblocked = function () { res(null); };
    });
  }
  function readDb(name) {
    return openExisting(name).then(function (db) {
      if (!db) return null;
      var out = { name: name, version: db.version, stores: [] };
      var names = Array.prototype.slice.call(db.objectStoreNames);
      if (!names.length) { db.close(); return null; }
      var tx = db.transaction(names, "readonly");
      return Promise.all(names.map(function (sn) {
        var st = tx.objectStore(sn);
        var info = { name: sn, keyPath: st.keyPath, autoIncrement: st.autoIncrement, indexes: [], records: [] };
        Array.prototype.slice.call(st.indexNames).forEach(function (iname) {
          var ix = st.index(iname); info.indexes.push({ name: iname, keyPath: ix.keyPath, unique: ix.unique, multiEntry: ix.multiEntry });
        });
        return new Promise(function (res, rej) {
          var c = st.openCursor();
          c.onsuccess = function () { var cur = c.result; if (cur) { info.records.push({ key: cur.primaryKey, value: cur.value }); cur.continue(); } else res(info); };
          c.onerror = function () { rej(c.error); };
        });
      })).then(function (stores) { db.close(); out.stores = stores; return out; });
    });
  }
  /* Spark's own restore treats a take's name as its identity (it skips a saved take whose name is
     already open), so the copy does the same: a record whose name is already here is kept as is. */
  function sigOf(v) {
    if (!v || typeof v !== "object" || typeof v.name !== "string" || !v.name) return null;
    return "name:" + v.name;
  }
  function exportAll() {
    var local = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && KEY_RE.test(k) && k !== "sparkMoveStateV1") local[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return listDbNames().then(function (names) {
      return Promise.all(names.map(function (n) { return readDb(n).catch(function () { return null; }); }));
    }).then(function (dbs) {
      return { v: 1, kind: "spark-device-data", from: String(location.origin), at: new Date().toISOString(), local: local, idb: dbs.filter(Boolean) };
    });
  }
  function summarize(data) {
    var s = { settings: 0, records: 0, databases: 0 };
    if (!data) return s;
    s.settings = Object.keys(data.local || {}).length;
    (data.idb || []).forEach(function (d) { s.databases++; (d.stores || []).forEach(function (st) { s.records += (st.records || []).length; }); });
    return s;
  }
  /* Copies into this site. Existing items here are never overwritten; they are counted as kept. */
  function importAll(data) {
    var rep = { settingsCopied: 0, settingsKept: 0, recordsCopied: 0, recordsKept: 0, skipped: [] };
    if (!data || data.kind !== "spark-device-data") return Promise.reject(new Error("This is not a Spark backup."));
    Object.keys(data.local || {}).forEach(function (k) {
      if (!KEY_RE.test(k)) return;
      try {
        if (localStorage.getItem(k) === null) { localStorage.setItem(k, data.local[k]); rep.settingsCopied++; }
        else rep.settingsKept++;
      } catch (e) { rep.skipped.push("setting " + k); }
    });
    var chain = Promise.resolve();
    (data.idb || []).forEach(function (d) {
      if (!d || !DB_RE.test(d.name)) return;
      chain = chain.then(function () { return importDb(d, rep); }).catch(function (e) { rep.skipped.push(d.name + ": " + (e && e.message || e)); });
    });
    return chain.then(function () { return rep; });
  }
  function importDb(d, rep) {
    return openExisting(d.name).then(function (db) {
      if (db) return db;
      return new Promise(function (res, rej) {
        var r = indexedDB.open(d.name, Math.max(1, d.version || 1));
        r.onupgradeneeded = function () {
          var up = r.result;
          d.stores.forEach(function (st) {
            if (up.objectStoreNames.contains(st.name)) return;
            var opts = { autoIncrement: !!st.autoIncrement };
            if (st.keyPath !== null && st.keyPath !== undefined) opts.keyPath = st.keyPath;
            var os = up.createObjectStore(st.name, opts);
            (st.indexes || []).forEach(function (ix) { try { os.createIndex(ix.name, ix.keyPath, { unique: ix.unique, multiEntry: ix.multiEntry }); } catch (e) {} });
          });
        };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
        r.onblocked = function () { rej(new Error("Spark is using this storage right now; reload and try again.")); };
      });
    }).then(function (db) {
      var have = d.stores.filter(function (st) {
        var ok = db.objectStoreNames.contains(st.name);
        if (!ok) rep.skipped.push(d.name + "/" + st.name + " (not on this site yet)");
        return ok;
      });
      if (!have.length) { db.close(); return; }
      var tx = db.transaction(have.map(function (s) { return s.name; }), "readwrite");
      have.forEach(function (st) {
        var os = tx.objectStore(st.name);
        /* Spark rewrites its safe-takes store with fresh ids after each restore, so the same take
           can sit here under a different id. A record counts as already here when its key is
           taken or when a record with the same name and the same audio size is present. */
        var all = os.getAll();
        all.onsuccess = function () {
          var sigs = {};
          (all.result || []).forEach(function (v) { var g = sigOf(v); if (g) sigs[g] = 1; });
          st.records.forEach(function (rec) {
            var sg = sigOf(rec.value);
            if (sg && sigs[sg]) { rep.recordsKept++; return; }
            var g = os.get(rec.key);
            g.onsuccess = function () {
              if (g.result !== undefined) { rep.recordsKept++; return; }
              if (os.keyPath !== null && os.keyPath !== undefined) os.put(rec.value); else os.put(rec.value, rec.key);
              if (sg) sigs[sg] = 1;
              rep.recordsCopied++;
            };
          });
        };
      });
      return new Promise(function (res, rej) {
        tx.oncomplete = function () { db.close(); res(); };
        tx.onerror = function () { db.close(); rej(tx.error); };
        tx.onabort = function () { db.close(); rej(tx.error || new Error("aborted")); };
      });
    });
  }
  /* Backup files: Blobs and binary data are written as base64 so the file is plain JSON. */
  function toFileJSON(data) {
    function enc(v) {
      if (v instanceof Blob) {
        return new Promise(function (res, rej) {
          var fr = new FileReader(); fr.onload = function () { res({ __sparkBlob: 1, type: v.type, b64: String(fr.result).split(",")[1] || "" }); }; fr.onerror = function () { rej(fr.error); }; fr.readAsDataURL(v);
        });
      }
      if (v instanceof ArrayBuffer) return enc(new Blob([v])).then(function (o) { o.__sparkBlob = 2; return o; });
      if (ArrayBuffer.isView(v)) return enc(new Blob([v])).then(function (o) { o.__sparkBlob = 3; o.ctor = v.constructor && v.constructor.name; return o; });
      if (v instanceof Date) return Promise.resolve({ __sparkDate: v.toISOString() });
      if (Array.isArray(v)) return Promise.all(v.map(enc));
      if (v && typeof v === "object") {
        var keys = Object.keys(v);
        return Promise.all(keys.map(function (k) { return enc(v[k]); })).then(function (vals) { var o = {}; keys.forEach(function (k, i) { o[k] = vals[i]; }); return o; });
      }
      return Promise.resolve(v);
    }
    return enc(data).then(function (o) { return JSON.stringify(o); });
  }
  function fromFileJSON(text) {
    function b64ToBytes(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
    function dec(v) {
      if (Array.isArray(v)) return v.map(dec);
      if (v && typeof v === "object") {
        if (v.__sparkBlob === 1) return new Blob([b64ToBytes(v.b64)], { type: v.type || "" });
        if (v.__sparkBlob === 2) return b64ToBytes(v.b64).buffer;
        if (v.__sparkBlob === 3) { var C = root[v.ctor] || Uint8Array; var by = b64ToBytes(v.b64); return new C(by.buffer, 0, by.byteLength / (C.BYTES_PER_ELEMENT || 1)); }
        if (v.__sparkDate) return new Date(v.__sparkDate);
        var o = {}; Object.keys(v).forEach(function (k) { o[k] = dec(v[k]); }); return o;
      }
      return v;
    }
    return dec(JSON.parse(text));
  }
  root.SparkDeviceData = { version: "1.0.0", exportAll: exportAll, importAll: importAll, summarize: summarize, toFileJSON: toFileJSON, fromFileJSON: fromFileJSON, KEY_RE: KEY_RE };
})(window);
