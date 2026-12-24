/* ================================================================
   GALA♾️ SPARK ALBUM SESSION v1.0.0 · Dec 23, 2026 · Trevor's order
   Multi-song album session, state-preserving song switching, on-device
   save/reopen of .sparkalbum and .sparkproject files, and numbered
   album export naming (01 - Song Title.wav, 02 - ...).

   Zero DOM, zero UI, zero network. One format shared across Spark Mobile
   and Spark Desktop. Works in Browser, Worker, and Node.

   BINARY CONTAINER (.sparkalbum):
     bytes 0-7:   'SPARKALB' (ASCII)
     bytes 8-11:  uint32 LE container version (1)
     bytes 12-15: uint32 LE JSON byte length
     bytes 16..:  UTF-8 JSON ('spark-album' v1 doc), followed by 4-byte
                  aligned raw f32le audio planes for every take across every
                  song, each addressed by take.audio.bundle = { offset, bytes }.
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.album && NS.album.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var FORMAT_VERSION = 1;
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";
  var MAGIC = 'SPARKALB';
  var DB_NAME = 'sparkAlbumStoreV1';

  var SCHEMA = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'spark-album-v1',
    title: 'Spark Album Session v1',
    type: 'object',
    required: ['format', 'version', 'id', 'title', 'savedAt', 'songs'],
    properties: {
      format: { const: 'spark-album' },
      version: { const: 1 },
      id: { type: 'string', minLength: 1 },
      title: { type: 'string', minLength: 1 },
      artist: { type: 'string' },
      year: { type: 'integer' },
      createdAt: { type: 'string' },
      savedAt: { type: 'string' },
      savedOn: { enum: ['mobile', 'desktop', 'other'] },
      activeSongId: { type: ['string', 'null'] },
      render: { type: 'object' },
      songs: {
        type: 'array',
        items: {
          type: 'object',
          required: ['id', 'trackNumber', 'title', 'project'],
          properties: {
            id: { type: 'string', minLength: 1 },
            trackNumber: { type: 'integer', minimum: 1 },
            title: { type: 'string', minLength: 1 },
            project: { type: 'object' }
          }
        }
      }
    }
  };

  function iso(d) { return (d || new Date()).toISOString(); }
  function uid(prefix) { return (prefix || 'alb') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function sanitizeFilename(name) {
    var s = String(name || 'Untitled')
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+|\.+$/g, '');
    return s || 'Untitled';
  }

  function numberedFilename(trackNumber, title, ext, totalSongs) {
    var n = Math.max(1, Math.round(Number(trackNumber) || 1));
    var width = (totalSongs && totalSongs >= 100) ? 3 : 2;
    var numStr = String(n).padStart(width, '0');
    var cleanExt = String(ext || 'wav').replace(/^\./, '');
    return numStr + ' - ' + sanitizeFilename(title) + '.' + cleanExt;
  }

  function renumber(album) {
    (album.songs || []).forEach(function (s, idx) { s.trackNumber = idx + 1; });
    return album;
  }

  function defaultSongProject(title, opts) {
    opts = opts || {};
    var now = iso();
    return {
      format: 'spark-project',
      version: 1,
      id: opts.projectId || uid('song'),
      name: String(title || 'Untitled Song'),
      createdAt: now,
      savedAt: now,
      savedOn: opts.savedOn || 'other',
      transport: {
        bpm: Number(opts.bpm || 120),
        meter: [4, 4],
        key: { root: 0, mode: 'minor' },
        countInBars: 1,
        loop: { on: false, startBar: 1, endBar: 2 }
      },
      jam: { P: { name: String(title || 'Untitled Song'), bpm: Number(opts.bpm || 120) }, tracks: [], meq: null, kit: null },
      production: null,
      lyrics: null,
      takes: [],
      comps: [],
      midiTracks: {},
      inserts: {},
      mixer: null,
      render: { wavBits: Number(opts.wavBits || 24), sampleRate: Number(opts.sampleRate || 44100) }
    };
  }

  function create(opts) {
    opts = opts || {};
    var now = iso();
    var doc = {
      format: 'spark-album',
      version: FORMAT_VERSION,
      id: opts.id || uid('album'),
      title: String(opts.title || 'New Album'),
      artist: String(opts.artist || 'Trevor Galactic'),
      year: Number(opts.year || 2026),
      createdAt: opts.createdAt || now,
      savedAt: now,
      savedOn: opts.savedOn || 'other',
      activeSongId: null,
      render: {
        wavBits: Number((opts.render && opts.render.wavBits) || 24),
        sampleRate: Number((opts.render && opts.render.sampleRate) || 44100),
        masterTargetDbtp: -1.05
      },
      songs: []
    };
    var session = { doc: doc, audio: {} };
    if (Array.isArray(opts.songs) && opts.songs.length) {
      opts.songs.forEach(function (s) { addSong(session, s); });
      doc.activeSongId = doc.songs[0].id;
    } else if (opts.withFirstSong !== false) {
      var first = addSong(session, { title: opts.firstSongTitle || 'Track 1' });
      doc.activeSongId = first.id;
    }
    return session;
  }

  function addSong(session, songOpts) {
    songOpts = songOpts || {};
    var doc = session.doc;
    var id = songOpts.id || uid('trk');
    var title = String(songOpts.title || (songOpts.project && songOpts.project.name) || ('Track ' + (doc.songs.length + 1)));
    var project = songOpts.project ? clone(songOpts.project) : defaultSongProject(title, songOpts);
    project.name = title;
    if (!Array.isArray(project.comps)) project.comps = [];
    if (!project.midiTracks || typeof project.midiTracks !== 'object') project.midiTracks = {};
    if (!project.inserts || typeof project.inserts !== 'object') project.inserts = {};
    var entry = { id: id, trackNumber: doc.songs.length + 1, title: title, project: project };
    doc.songs.push(entry);
    if (Array.isArray(songOpts.audio)) {
      songOpts.audio.forEach(function (a) {
        if (a && a.key && a.channels) {
          session.audio[a.key] = {
            key: a.key,
            sampleRate: a.sampleRate,
            channels: a.channels.map(function (c) { var f = new Float32Array(c.length); f.set(c); return f; })
          };
        }
      });
    }
    renumber(doc);
    if (!doc.activeSongId) doc.activeSongId = entry.id;
    doc.savedAt = iso();
    return entry;
  }

  function audioKeyOf(take) {
    if (!take || !take.audio || !take.audio.ref) return null;
    return String(take.audio.ref).replace(/^idb:[^/]+\//, '');
  }

  function removeSong(session, songId) {
    var doc = session.doc;
    var idx = doc.songs.findIndex(function (s) { return s.id === songId; });
    if (idx < 0) return false;
    var removed = doc.songs.splice(idx, 1)[0];
    var keptKeys = new Set();
    doc.songs.forEach(function (s) {
      ((s.project && s.project.takes) || []).forEach(function (t) { var k = audioKeyOf(t); if (k) keptKeys.add(k); });
    });
    ((removed.project && removed.project.takes) || []).forEach(function (t) {
      var k = audioKeyOf(t);
      if (k && !keptKeys.has(k)) delete session.audio[k];
    });
    renumber(doc);
    if (doc.activeSongId === songId) doc.activeSongId = doc.songs[0] ? doc.songs[0].id : null;
    doc.savedAt = iso();
    return true;
  }

  function moveSong(session, songId, toIndex) {
    var doc = session.doc;
    var idx = doc.songs.findIndex(function (s) { return s.id === songId; });
    if (idx < 0) return false;
    var target = Math.max(0, Math.min(doc.songs.length - 1, Math.round(toIndex)));
    var item = doc.songs.splice(idx, 1)[0];
    doc.songs.splice(target, 0, item);
    renumber(doc);
    doc.savedAt = iso();
    return true;
  }

  function renameSong(session, songId, newTitle) {
    var s = session.doc.songs.find(function (x) { return x.id === songId; });
    if (!s) return false;
    s.title = String(newTitle || s.title);
    if (s.project) s.project.name = s.title;
    session.doc.savedAt = iso();
    return true;
  }

  function getSong(session, songId) {
    var id = songId || session.doc.activeSongId;
    return session.doc.songs.find(function (s) { return s.id === id; }) || null;
  }

  function switchSong(session, targetSongId, captureCurrentFn, loadTargetFn) {
    var doc = session.doc;
    var target = doc.songs.find(function (s) { return s.id === targetSongId; });
    if (!target) return Promise.reject(new Error('Unknown songId: ' + targetSongId));
    var prev = getSong(session, doc.activeSongId);
    var saveStep = Promise.resolve();
    if (prev && typeof captureCurrentFn === 'function') {
      saveStep = Promise.resolve(captureCurrentFn(prev)).then(function (captured) {
        if (captured && captured.project) {
          prev.project = clone(captured.project);
          prev.title = prev.project.name || prev.title;
        }
        if (captured && Array.isArray(captured.audio)) {
          captured.audio.forEach(function (a) {
            if (a && a.key && a.channels) {
              session.audio[a.key] = {
                key: a.key,
                sampleRate: a.sampleRate,
                channels: a.channels.map(function (c) { var f = new Float32Array(c.length); f.set(c); return f; })
              };
            }
          });
        }
      });
    }
    return saveStep.then(function () {
      doc.activeSongId = target.id;
      doc.savedAt = iso();
      var targetAudio = [];
      ((target.project && target.project.takes) || []).forEach(function (t) {
        var k = audioKeyOf(t);
        if (k && session.audio[k]) targetAudio.push(session.audio[k]);
      });
      if (typeof loadTargetFn === 'function') {
        return Promise.resolve(loadTargetFn(target, targetAudio)).then(function () { return { song: target, audio: targetAudio }; });
      }
      return { song: target, audio: targetAudio };
    });
  }

  function validate(doc) {
    var errs = [];
    if (!doc || typeof doc !== 'object') return { ok: false, errors: ['doc must be object'] };
    if (doc.format !== 'spark-album') errs.push('format must be spark-album');
    if (doc.version !== FORMAT_VERSION) errs.push('unsupported version: ' + doc.version);
    if (!doc.id || typeof doc.id !== 'string') errs.push('missing id');
    if (!doc.title || typeof doc.title !== 'string') errs.push('missing title');
    if (!Array.isArray(doc.songs)) errs.push('songs must be array');
    else {
      doc.songs.forEach(function (s, idx) {
        if (!s || !s.id || !s.project) errs.push('invalid song at index ' + idx);
      });
    }
    return { ok: errs.length === 0, errors: errs };
  }

  function pack(session) {
    var doc = clone(session.doc);
    doc.savedAt = iso();
    var audioMap = session.audio || {};
    var planes = [];
    var audioOffset = 0;

    doc.songs.forEach(function (song) {
      var takes = (song.project && song.project.takes) || [];
      takes.forEach(function (tk) {
        var k = audioKeyOf(tk);
        var a = k ? audioMap[k] : null;
        if (!a || !a.channels || !a.channels.length) { if (tk.audio) delete tk.audio.bundle; return; }
        var bytes = 0, startOff = audioOffset;
        for (var c = 0; c < a.channels.length; c++) {
          var f = a.channels[c] instanceof Float32Array ? a.channels[c] : new Float32Array(a.channels[c]);
          var u8 = new Uint8Array(f.buffer, f.byteOffset, f.byteLength);
          planes.push(u8);
          bytes += u8.byteLength;
          audioOffset += u8.byteLength;
        }
        tk.audio.bundle = { offset: startOff, bytes: bytes };
      });
    });

    var jsonBytes = new TextEncoder().encode(JSON.stringify(doc));
    var headerLen = 16;
    var pad = (4 - ((headerLen + jsonBytes.byteLength) % 4)) % 4;
    var out = new Uint8Array(headerLen + jsonBytes.byteLength + pad + audioOffset);
    var dv = new DataView(out.buffer);
    for (var i = 0; i < 8; i++) out[i] = MAGIC.charCodeAt(i);
    dv.setUint32(8, FORMAT_VERSION, true);
    dv.setUint32(12, jsonBytes.byteLength, true);
    out.set(jsonBytes, headerLen);
    var pos = headerLen + jsonBytes.byteLength + pad;
    for (var p = 0; p < planes.length; p++) { out.set(planes[p], pos); pos += planes[p].byteLength; }
    return out;
  }

  function unpack(bytes) {
    var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.byteLength < 16) throw new Error('File too small to be a .sparkalbum');
    var magic = '';
    for (var i = 0; i < 8; i++) magic += String.fromCharCode(u8[i]);
    if (magic !== MAGIC) throw new Error('Invalid .sparkalbum magic: ' + magic);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var ver = dv.getUint32(8, true);
    if (ver !== FORMAT_VERSION) throw new Error('Unsupported .sparkalbum container version: ' + ver);
    var jsonLen = dv.getUint32(12, true);
    if (16 + jsonLen > u8.byteLength) throw new Error('Corrupt .sparkalbum JSON length');
    var doc = JSON.parse(new TextDecoder('utf-8').decode(u8.subarray(16, 16 + jsonLen)));
    var v = validate(doc);
    if (!v.ok) throw new Error('Invalid .sparkalbum doc: ' + v.errors.join('; '));

    var pad = (4 - ((16 + jsonLen) % 4)) % 4;
    var audioBase = 16 + jsonLen + pad;
    var audioMap = {};
    doc.songs.forEach(function (song) {
      var takes = (song.project && song.project.takes) || [];
      takes.forEach(function (tk) {
        if (!tk.audio || !tk.audio.bundle) return;
        var b = tk.audio.bundle;
        var k = audioKeyOf(tk);
        var nCh = tk.audio.channels || 1;
        var frames = tk.audio.frames || 0;
        var start = audioBase + b.offset;
        if (start + b.bytes > u8.byteLength) throw new Error('Truncated audio in .sparkalbum for take ' + tk.id);
        var channels = [];
        var cursor = start;
        for (var c = 0; c < nCh; c++) {
          var byteLen = frames * 4;
          var slice = u8.slice(cursor, cursor + byteLen);
          channels.push(new Float32Array(slice.buffer));
          cursor += byteLen;
        }
        if (k) audioMap[k] = { key: k, sampleRate: tk.audio.sampleRate, channels: channels };
        delete tk.audio.bundle;
      });
    });
    return { doc: doc, audio: audioMap };
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      var req = root.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('albums')) db.createObjectStore('albums', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function runTx(stores, mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(stores, mode);
        var out = fn(tx);
        tx.oncomplete = function () { db.close(); resolve(out && out.result !== undefined ? out.result : out); };
        tx.onerror = tx.onabort = function () { db.close(); reject(tx.error); };
      });
    });
  }

  function save(session) {
    var doc = clone(session.doc);
    doc.savedAt = iso();
    var v = validate(doc);
    if (!v.ok) return Promise.reject(new Error('Invalid album: ' + v.errors.join('; ')));
    var keys = Object.keys(session.audio || {});
    return runTx(['albums', 'audio'], 'readwrite', function (t) {
      var aStore = t.objectStore('audio');
      keys.forEach(function (k) {
        var a = session.audio[k];
        if (!a || !a.channels) return;
        aStore.put({
          key: k,
          sampleRate: a.sampleRate,
          channels: a.channels.map(function (c) { var f = new Float32Array(c.length); f.set(c); return f; })
        }, doc.id + '/' + k);
      });
      t.objectStore('albums').put(doc);
    }).then(function () { return doc.id; });
  }

  function load(albumId) {
    return runTx(['albums', 'audio'], 'readonly', function (t) {
      var out = { doc: null, audio: {} };
      var g = t.objectStore('albums').get(albumId);
      g.onsuccess = function () {
        out.doc = g.result || null;
        if (!out.doc) return;
        var aStore = t.objectStore('audio');
        out.doc.songs.forEach(function (s) {
          ((s.project && s.project.takes) || []).forEach(function (tk) {
            var k = audioKeyOf(tk);
            if (!k) return;
            var ag = aStore.get(albumId + '/' + k);
            ag.onsuccess = function () { if (ag.result) out.audio[k] = ag.result; };
          });
        });
      };
      return out;
    });
  }

  function list() {
    return runTx(['albums'], 'readonly', function (t) {
      var out = [];
      var c = t.objectStore('albums').openCursor();
      c.onsuccess = function () {
        var cur = c.result;
        if (cur) {
          var v = cur.value;
          out.push({ id: v.id, title: v.title, artist: v.artist, songs: (v.songs || []).length, savedAt: v.savedAt, savedOn: v.savedOn });
          cur.continue();
        }
      };
      return out;
    });
  }

  function remove(albumId) {
    return load(albumId).then(function (sess) {
      if (!sess.doc) return false;
      return runTx(['albums', 'audio'], 'readwrite', function (t) {
        var aStore = t.objectStore('audio');
        sess.doc.songs.forEach(function (s) {
          ((s.project && s.project.takes) || []).forEach(function (tk) { var k = audioKeyOf(tk); if (k) aStore.delete(albumId + '/' + k); });
        });
        t.objectStore('albums').delete(albumId);
      }).then(function () { return true; });
    });
  }

  NS.album = {
    version: VERSION,
    formatVersion: FORMAT_VERSION,
    date: DATE,
    order: ORDER,
    MAGIC: MAGIC,
    DB_NAME: DB_NAME,
    SCHEMA: SCHEMA,
    create: create,
    addSong: addSong,
    removeSong: removeSong,
    moveSong: moveSong,
    renameSong: renameSong,
    getSong: getSong,
    switchSong: switchSong,
    validate: validate,
    pack: pack,
    unpack: unpack,
    save: save,
    load: load,
    list: list,
    remove: remove,
    sanitizeFilename: sanitizeFilename,
    numberedFilename: numberedFilename,
    audioKeyOf: audioKeyOf
  };
  NS.modules = NS.modules || {};
  NS.modules.album = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = NS.album;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
