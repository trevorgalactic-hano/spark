/* ================================================================
   GALA♾️ SPARK AUTOSAVE & BIT-EXACT TAKE STORE v1.0.0 · Dec 23, 2026 · Trevor's order
   1) Crash-safe incremental take autosave (IndexedDB 'sparkTakeJournalV2'):
      - Writes raw IEEE 754 Float32Array planes in incremental chunks during recording
      - Per-chunk CRC32 integrity checksum so corrupt/partial chunks are detected
      - Recovers unfinished takes cleanly after abrupt reload or tab crash
   2) Bit-exact lossless take store (IndexedDB 'sparkTakeStoreF32V1'):
      - Fixes the Dec 10 reload sample-drift bug (base persistTakes encoded 16-bit WAV
        to localStorage and decodeAudioData resampled across sample rates)
      - Stores raw Float32Array channel planes + exact sampleRate + metadata
      - Restores via AudioBuffer({ length, numberOfChannels, sampleRate }) + copyToChannel
        (with OfflineAudioContext fallback for WebKit), preserving exact IEEE 754 bits!
   Zero DOM, zero UI, zero network. Works in Browser, Worker, and Node (pure CRC/helpers).
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.autosave && NS.autosave.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";
  var JOURNAL_DB = 'sparkTakeJournalV2';
  var STORE_DB = 'sparkTakeStoreF32V1';

  /* Standard IEEE 802.3 CRC32 over raw Float32Array bytes */
  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32Channels(channels) {
    var c = 0xFFFFFFFF;
    for (var ch = 0; ch < channels.length; ch++) {
      var f = channels[ch];
      var u8 = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
      for (var i = 0; i < u8.length; i++) {
        c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
      }
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function createAudioBufferExact(channels, sampleRate) {
    var nCh = channels.length;
    var len = channels[0] ? channels[0].length : 0;
    if (!nCh || !len) return null;
    var buf = null;
    if (typeof root.AudioBuffer === 'function') {
      try { buf = new root.AudioBuffer({ numberOfChannels: nCh, length: len, sampleRate: sampleRate }); } catch (e) { buf = null; }
    }
    if (!buf) {
      var OC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
      if (OC) {
        buf = new OC(nCh, len, sampleRate).createBuffer(nCh, len, sampleRate);
      }
    }
    if (!buf) return null;
    for (var c = 0; c < nCh; c++) {
      var f = channels[c] instanceof Float32Array ? channels[c] : new Float32Array(channels[c]);
      if (typeof buf.copyToChannel === 'function') buf.copyToChannel(f, c, 0);
      else buf.getChannelData(c).set(f);
    }
    return buf;
  }

  function extractChannelsExact(buf) {
    if (!buf) return [];
    var out = [];
    for (var c = 0; c < buf.numberOfChannels; c++) {
      var f = new Float32Array(buf.length);
      f.set(buf.getChannelData(c));
      out.push(f);
    }
    return out;
  }

  /* ---------------- IndexedDB helpers ---------------- */
  function openDb(name, onUpgrade) {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      var req = root.indexedDB.open(name, 1);
      req.onupgradeneeded = function () { onUpgrade(req.result); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function runTx(dbName, onUpgrade, stores, mode, fn) {
    return openDb(dbName, onUpgrade).then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(stores, mode);
        var out = fn(tx);
        tx.oncomplete = function () { db.close(); resolve(out && out.result !== undefined ? out.result : out); };
        tx.onerror = tx.onabort = function () { db.close(); reject(tx.error || new Error('tx aborted')); };
      });
    });
  }

  function upgradeJournal(db) {
    if (!db.objectStoreNames.contains('takes')) db.createObjectStore('takes', { keyPath: 'jid' });
    if (!db.objectStoreNames.contains('chunks')) {
      var s = db.createObjectStore('chunks', { keyPath: 'k', autoIncrement: true });
      s.createIndex('jid', 'jid', { unique: false });
    }
  }

  function upgradeStore(db) {
    if (!db.objectStoreNames.contains('takes')) db.createObjectStore('takes', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
  }

  /* ---------------- 1. Crash-safe incremental take journal ---------------- */
  var stats = { enabled: true, writes: 0, bytes: 0, errors: 0, recovered: 0, crcMismatches: 0 };

  function beginTake(meta) {
    var jid = (meta && meta.jid) || ('j-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8));
    var rec = {
      jid: jid,
      name: String((meta && meta.name) || 'Take'),
      kind: String((meta && meta.kind) || 'vocal'),
      sampleRate: Number((meta && meta.sampleRate) || 44100),
      channels: Math.max(1, Number((meta && meta.channels) || 1)),
      offFrames: Math.max(0, Math.round(Number((meta && meta.offFrames) || 0))),
      songId: (meta && meta.songId) || null,
      trackId: (meta && meta.trackId) || null,
      punchMeta: (meta && meta.punchMeta) || null,
      startedAt: (meta && meta.startedAt) || new Date().toISOString(),
      state: 'recording'
    };
    return runTx(JOURNAL_DB, upgradeJournal, ['takes'], 'readwrite', function (t) {
      t.objectStore('takes').put(rec);
    }).then(function () { return rec; });
  }

  function appendChunk(jid, seq, channels) {
    var planes = channels.map(function (c) {
      var f = new Float32Array(c.length);
      f.set(c);
      return f;
    });
    var frames = planes[0] ? planes[0].length : 0;
    var crc = crc32Channels(planes);
    return runTx(JOURNAL_DB, upgradeJournal, ['chunks'], 'readwrite', function (t) {
      t.objectStore('chunks').add({ jid: jid, seq: seq, frames: frames, crc32: crc, data: planes });
    }).then(function () {
      stats.writes++;
      stats.bytes += frames * planes.length * 4;
      return { jid: jid, seq: seq, frames: frames, crc32: crc };
    }).catch(function (e) { stats.errors++; throw e; });
  }

  function finishTake(jid, deleteAfter) {
    if (deleteAfter !== false) return deleteJournalTake(jid);
    return runTx(JOURNAL_DB, upgradeJournal, ['takes'], 'readwrite', function (t) {
      var st = t.objectStore('takes');
      var g = st.get(jid);
      g.onsuccess = function () { if (g.result) { g.result.state = 'done'; st.put(g.result); } };
    });
  }

  function deleteJournalTake(jid) {
    return runTx(JOURNAL_DB, upgradeJournal, ['takes', 'chunks'], 'readwrite', function (t) {
      t.objectStore('takes').delete(jid);
      var idx = t.objectStore('chunks').index('jid');
      var c = idx.openCursor(IDBKeyRange.only(jid));
      c.onsuccess = function () { var cur = c.result; if (cur) { cur.delete(); cur.continue(); } };
    });
  }

  function readAllJournal() {
    return runTx(JOURNAL_DB, upgradeJournal, ['takes', 'chunks'], 'readonly', function (t) {
      var out = { takes: [], chunks: [] };
      var a = t.objectStore('takes').getAll(); a.onsuccess = function () { out.takes = a.result || []; };
      var b = t.objectStore('chunks').getAll(); b.onsuccess = function () { out.chunks = b.result || []; };
      return out;
    });
  }

  /* Reconstruct all pending journaled takes, verifying CRC32 on every chunk.
     Does NOT delete journal entries until caller confirms (or opts.consume === true). */
  function recoverPending(opts) {
    opts = opts || {};
    return readAllJournal().then(function (all) {
      var recovered = [];
      var toDelete = [];
      all.takes.forEach(function (tk) {
        var parts = all.chunks
          .filter(function (c) { return c.jid === tk.jid; })
          .sort(function (a, b) { return a.seq - b.seq; });
        var validParts = [];
        var crcOk = true;
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i];
          var calc = crc32Channels(p.data);
          if (p.crc32 !== undefined && calc !== p.crc32) {
            crcOk = false;
            stats.crcMismatches++;
            continue;
          }
          validParts.push(p);
        }
        var totalFrames = 0;
        validParts.forEach(function (p) { totalFrames += p.frames; });
        var trim = Math.min(totalFrames, tk.offFrames || 0);
        var keep = totalFrames - trim;
        if (keep < 1) { toDelete.push(tk.jid); return; }

        var channels = [];
        for (var ch = 0; ch < tk.channels; ch++) {
          var full = new Float32Array(totalFrames);
          var off = 0;
          for (var j = 0; j < validParts.length; j++) {
            var src = validParts[j].data[Math.min(ch, validParts[j].data.length - 1)];
            full.set(src, off);
            off += src.length;
          }
          var trimmed = new Float32Array(keep);
          trimmed.set(full.subarray(trim));
          channels.push(trimmed);
        }
        var buf = opts.asAudioBuffer !== false ? createAudioBufferExact(channels, tk.sampleRate) : null;
        recovered.push({
          jid: tk.jid,
          name: tk.name,
          kind: tk.kind,
          state: tk.state,
          songId: tk.songId,
          trackId: tk.trackId,
          punchMeta: tk.punchMeta,
          startedAt: tk.startedAt,
          sampleRate: tk.sampleRate,
          channels: channels,
          frames: keep,
          crcOk: crcOk,
          crc32: crc32Channels(channels),
          buffer: buf
        });
        stats.recovered++;
        if (opts.consume) toDelete.push(tk.jid);
      });
      return Promise.all(toDelete.map(function (id) { return deleteJournalTake(id); }))
        .then(function () { return recovered; });
    });
  }

  /* ---------------- 2. Bit-exact Float32 Take Store (replaces 16-bit localStorage store) ---------------- */
  function saveTakesExact(layers, scopeKey) {
    var scope = scopeKey || 'default';
    var records = [];
    var order = [];
    for (var i = 0; i < (layers || []).length; i++) {
      var L = layers[i];
      if (!L || !L.buffer) continue;
      var id = L.takeStoreId || (scope + ':take:' + i + ':' + (L.name || 'take'));
      L.takeStoreId = id;
      var channels = extractChannelsExact(L.buffer);
      records.push({
        id: id,
        scope: scope,
        name: L.name || ('Take ' + (i + 1)),
        kind: L.kind || 'vocal',
        vol: L.vol != null ? L.vol : 0.9,
        mute: !!L.mute,
        solo: !!L.solo,
        ts: L.ts || 0,
        te: L.te != null ? L.te : L.buffer.duration,
        eq: L.eq || null,
        fx: L.fx || null,
        inserts: Array.isArray(L.inserts) ? JSON.parse(JSON.stringify(L.inserts)) : null,
        comp: L.comp ? JSON.parse(JSON.stringify(L.comp)) : null,
        mixAuto: (L.mixAuto && L.mixAuto.length) ? L.mixAuto : null,
        mixFilter: (L.mixFilter && typeof L.mixFilter === 'object') ? L.mixFilter : null,
        sampleRate: L.buffer.sampleRate,
        frames: L.buffer.length,
        crc32: crc32Channels(channels),
        channels: channels
      });
      order.push(id);
    }
    return runTx(STORE_DB, upgradeStore, ['takes', 'meta'], 'readwrite', function (t) {
      var st = t.objectStore('takes');
      records.forEach(function (r) { st.put(r); });
      t.objectStore('meta').put({ key: 'order:' + scope, ids: order, savedAt: new Date().toISOString() });
    }).then(function () { return { count: records.length, ids: order }; });
  }

  function loadTakesExact(scopeKey) {
    var scope = scopeKey || 'default';
    return runTx(STORE_DB, upgradeStore, ['takes', 'meta'], 'readonly', function (t) {
      var out = { order: null, records: [] };
      var m = t.objectStore('meta').get('order:' + scope);
      m.onsuccess = function () {
        out.order = (m.result && m.result.ids) || [];
        var st = t.objectStore('takes');
        out.order.forEach(function (id, idx) {
          var g = st.get(id);
          g.onsuccess = function () { if (g.result) out.records[idx] = g.result; };
        });
      };
      return out;
    }).then(function (out) {
      return (out.records || []).filter(Boolean).map(function (r) {
        var buf = createAudioBufferExact(r.channels, r.sampleRate);
        var calcCrc = crc32Channels(r.channels);
        return {
          takeStoreId: r.id,
          name: r.name,
          kind: r.kind,
          vol: r.vol,
          mute: r.mute,
          solo: r.solo,
          ts: r.ts,
          te: r.te,
          eq: r.eq,
          fx: r.fx,
          inserts: r.inserts,
          comp: r.comp,
          mixAuto: r.mixAuto,
          mixFilter: r.mixFilter,
          sampleRate: r.sampleRate,
          frames: r.frames,
          crc32: r.crc32,
          crcOk: calcCrc === r.crc32,
          channels: r.channels,
          buffer: buf
        };
      });
    });
  }

  function clearTakeStore(scopeKey) {
    var scope = scopeKey || 'default';
    return runTx(STORE_DB, upgradeStore, ['takes', 'meta'], 'readwrite', function (t) {
      t.objectStore('meta').delete('order:' + scope);
    });
  }

  NS.autosave = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    JOURNAL_DB: JOURNAL_DB,
    STORE_DB: STORE_DB,
    stats: stats,
    crc32Channels: crc32Channels,
    createAudioBufferExact: createAudioBufferExact,
    extractChannelsExact: extractChannelsExact,
    beginTake: beginTake,
    appendChunk: appendChunk,
    finishTake: finishTake,
    deleteJournalTake: deleteJournalTake,
    readAllJournal: readAllJournal,
    recoverPending: recoverPending,
    saveTakesExact: saveTakesExact,
    loadTakesExact: loadTakesExact,
    clearTakeStore: clearTakeStore
  };
  NS.modules = NS.modules || {};
  NS.modules.autosave = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = NS.autosave;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
