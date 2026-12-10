/* ================================================================
   SPARK PROJECT v1.0.0 · Dec 10, 2026 · Trevor's order (one project format for Spark Mobile and Spark Desktop)
   Engine module: no DOM, no UI, no network. Uses only IndexedDB (when present), TextEncoder/TextDecoder and typed arrays.
   Attaches to SparkEngineV1.project (creates SparkEngineV1 if missing). Works in a page, a worker, or Node (no IndexedDB:
   the pure functions — create / validate / migrate / pack / unpack — still work).

   FORMAT "spark-project" version 1 (JSON; the JSON Schema is SparkEngineV1.project.SCHEMA):
     { format:'spark-project', version:1, id, name, createdAt, savedAt (ISO strings), savedOn:'mobile'|'desktop'|'other',
       transport:{ bpm, meter:[4,4], key:{root:0-11, mode:'major'|'minor'}, countInBars:0|1|2, loop:{on,startBar,endBar} },
       jam:{ P, tracks, meq, kit }            // the song's pattern layers exactly as Spark keeps them
       production:{ tracks, totalSteps, sections } | null,
       lyrics: any | null,
       takes:[ { id, name, kind, vol, mute, solo, ts, te, eq, fx, mixAuto, mixFilter,
                 audio:{ ref:'idb:sparkProjectAudioV1/<key>', sampleRate, channels, frames, encoding:'f32le' },
                 timing:{ offsetMs, offsetSource } | null } ],
       render:{ wavBits:16|24|32 } }
   Take audio is NOT inside the JSON: it lives in IndexedDB 'sparkProjectAudioV1' (store 'audio', key = take audio key) as
   32-bit float planes, so nothing is lost between devices. A project FILE (.sparkproject) carries both:
     bytes 0-7 'SPARKPRJ', uint32 LE container version (1), uint32 LE JSON byte length, JSON (UTF-8), then each take's
     planes as raw f32le, in take order, channel after channel; take.audio.bundle = { offset, bytes } (offset from the start
     of the audio section).
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.project && NS.project.version) return;
  var VERSION = 1, DB = 'sparkProjectAudioV1', MAGIC = 'SPARKPRJ';
  var SCHEMA = {
    $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'spark-project-v1', title: 'Spark project v1', type: 'object',
    required: ['format', 'version', 'id', 'name', 'savedAt', 'transport', 'jam', 'takes'],
    properties: {
      format: { const: 'spark-project' }, version: { const: 1 }, id: { type: 'string', minLength: 1 }, name: { type: 'string' },
      createdAt: { type: 'string' }, savedAt: { type: 'string' }, savedOn: { enum: ['mobile', 'desktop', 'other'] },
      transport: { type: 'object', required: ['bpm', 'meter', 'key'], properties: {
        bpm: { type: 'number', minimum: 20, maximum: 400 }, meter: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 },
        key: { type: 'object', required: ['root', 'mode'], properties: { root: { type: 'integer', minimum: 0, maximum: 11 }, mode: { enum: ['major', 'minor'] } } },
        countInBars: { enum: [0, 1, 2] }, loop: { type: 'object' } } },
      jam: { type: 'object', required: ['P', 'tracks'], properties: { P: { type: 'object' }, tracks: { type: 'array' }, meq: {}, kit: {} } },
      production: { type: ['object', 'null'] }, lyrics: {},
      takes: { type: 'array', items: { type: 'object', required: ['id', 'name', 'audio'], properties: {
        id: { type: 'string' }, name: { type: 'string' }, kind: { type: 'string' },
        audio: { type: 'object', required: ['ref', 'sampleRate', 'channels', 'frames', 'encoding'], properties: {
          ref: { type: 'string', pattern: '^idb:sparkProjectAudioV1/' }, sampleRate: { type: 'number', minimum: 8000 },
          channels: { type: 'integer', minimum: 1, maximum: 8 }, frames: { type: 'integer', minimum: 0 }, encoding: { const: 'f32le' } } } } } },
      render: { type: 'object' } }
  };
  function iso(d) { return (d || new Date()).toISOString(); }
  function uid(p) { return (p || 'p') + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function int(v, d) { v = Math.round(+v); return isFinite(v) ? v : d; }

  /* validate: a small checker for exactly the rules in SCHEMA (no dependency). Returns { ok, errors[] }. */
  function validate(doc) {
    var e = [];
    function need(c, m) { if (!c) e.push(m); }
    need(doc && typeof doc === 'object', 'not an object');
    if (!e.length) {
      need(doc.format === 'spark-project', 'format must be "spark-project"');
      need(doc.version === VERSION, 'version must be ' + VERSION);
      need(typeof doc.id === 'string' && doc.id, 'id missing'); need(typeof doc.name === 'string', 'name missing');
      need(typeof doc.savedAt === 'string', 'savedAt missing');
      var t = doc.transport || {};
      need(typeof t.bpm === 'number' && t.bpm >= 20 && t.bpm <= 400, 'transport.bpm out of range');
      need(Array.isArray(t.meter) && t.meter.length === 2, 'transport.meter must be [beats, unit]');
      need(t.key && t.key.root >= 0 && t.key.root <= 11 && (t.key.mode === 'major' || t.key.mode === 'minor'), 'transport.key invalid');
      need(doc.jam && typeof doc.jam.P === 'object' && Array.isArray(doc.jam.tracks), 'jam.P / jam.tracks missing');
      need(Array.isArray(doc.takes), 'takes must be an array');
      (doc.takes || []).forEach(function (k, i) {
        var a = k && k.audio;
        need(k && typeof k.id === 'string' && typeof k.name === 'string', 'takes[' + i + '] id/name missing');
        need(a && /^idb:sparkProjectAudioV1\//.test(a.ref || '') && a.sampleRate >= 8000 && a.channels >= 1 && a.frames >= 0 && a.encoding === 'f32le', 'takes[' + i + '].audio invalid');
      });
    }
    return { ok: !e.length, errors: e };
  }

  /* create: build a project document from plain engine state (no AudioBuffers; take audio is passed as planes and kept apart).
     state = { id?, name?, createdAt?, savedOn?, bpm, meter?, key:{root,mode}, countInBars?, loop?, jam:{P,tracks,meq,kit}, production?, lyrics?, wavBits?,
               takes:[{ name, kind, vol, mute, solo, ts, te, eq, fx, mixAuto, mixFilter, sampleRate, channels:[Float32Array...], timing? }] }
     Returns { doc, audio:[{ key, sampleRate, channels:[Float32Array] }] } */
  function create(state) {
    var id = state.id || uid('song'), audio = [];
    var doc = {
      format: 'spark-project', version: VERSION, id: id, name: String(state.name || 'Untitled song'),
      createdAt: state.createdAt || iso(), savedAt: iso(), savedOn: state.savedOn || 'other',
      transport: { bpm: +state.bpm || 96, meter: state.meter || [4, 4], key: { root: ((int(state.key && state.key.root, 0) % 12) + 12) % 12, mode: (state.key && state.key.mode === 'minor') ? 'minor' : 'major' },
        countInBars: [0, 1, 2].indexOf(state.countInBars) >= 0 ? state.countInBars : 0, loop: clone(state.loop) || { on: false, startBar: 1, endBar: 2 } },
      jam: clone(state.jam), production: clone(state.production) || null, lyrics: clone(state.lyrics) || null,
      takes: [], render: { wavBits: [16, 24, 32].indexOf(state.wavBits) >= 0 ? state.wavBits : 24 }
    };
    (state.takes || []).forEach(function (t, i) {
      var key = id + '/take-' + i + '-' + uid('a');
      var ch = t.channels || [], frames = ch.length ? ch[0].length : 0;
      audio.push({ key: key, sampleRate: t.sampleRate, channels: ch });
      doc.takes.push({ id: 'take-' + i, name: String(t.name || ('Take ' + (i + 1))), kind: t.kind || 'vocal', vol: t.vol == null ? 0.9 : +t.vol,
        mute: !!t.mute, solo: !!t.solo, ts: +t.ts || 0, te: t.te == null ? frames / t.sampleRate : +t.te, eq: clone(t.eq) || null, fx: clone(t.fx) || null,
        mixAuto: clone(t.mixAuto) || null, mixFilter: clone(t.mixFilter) || null,
        audio: { ref: 'idb:' + DB + '/' + key, sampleRate: t.sampleRate, channels: ch.length, frames: frames, encoding: 'f32le' },
        timing: t.timing ? clone(t.timing) : null });
    });
    return { doc: doc, audio: audio };
  }
  function keyOf(take) { return String(take.audio.ref).replace(/^idb:sparkProjectAudioV1\//, ''); }

  /* migrate: Spark's legacy on-device song (localStorage 'galaSparkDJV1' object) to the transport/jam/production parts of state. */
  function fromLegacy(dj) {
    dj = dj || {}; var P = dj.P || {};
    return { bpm: +P.tempo || 96, key: { root: int(P.key, 0), mode: (P.scale && P.scale !== 'Major') ? 'minor' : 'major' },
      jam: { P: clone(P), tracks: clone(dj.tracks || []), meq: clone(dj.meq) || null, kit: dj.kit || null },
      production: dj.prod ? clone(dj.prod) : null, lyrics: clone(dj.song) || null };
  }
  /* toLegacy: the inverse, for hosts whose song loader reads 'galaSparkDJV1'. */
  function toLegacy(doc) {
    var o = { P: clone(doc.jam.P), tracks: clone(doc.jam.tracks), meq: clone(doc.jam.meq), kit: doc.jam.kit };
    if (doc.lyrics) o.song = clone(doc.lyrics);
    if (doc.production) o.prod = clone(doc.production);
    return o;
  }

  /* pack / unpack: one .sparkproject file (Uint8Array) <-> { doc, audio } */
  function pack(doc, audio) {
    var byKey = {}; (audio || []).forEach(function (a) { byKey[a.key] = a; });
    var d = clone(doc), off = 0, planes = [];
    d.takes.forEach(function (t) {
      var a = byKey[keyOf(t)]; if (!a) throw new Error('missing audio for ' + t.name);
      var bytes = 0; a.channels.forEach(function (c) { planes.push(c); bytes += c.length * 4; });
      t.audio.bundle = { offset: off, bytes: bytes }; off += bytes;
    });
    var json = new TextEncoder().encode(JSON.stringify(d));
    var out = new Uint8Array(16 + json.length + off), dv = new DataView(out.buffer);
    for (var i = 0; i < 8; i++) out[i] = MAGIC.charCodeAt(i);
    dv.setUint32(8, 1, true); dv.setUint32(12, json.length, true); out.set(json, 16);
    var p = 16 + json.length;
    planes.forEach(function (c) { var f = new Float32Array(c.length); f.set(c); var b = new Uint8Array(f.buffer); if (!littleEndian()) swap32(b); out.set(b, p); p += b.length; });
    return out;
  }
  function unpack(u8) {
    u8 = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8);
    for (var i = 0; i < 8; i++) if (u8[i] !== MAGIC.charCodeAt(i)) throw new Error('not a Spark project file');
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (dv.getUint32(8, true) !== 1) throw new Error('unsupported Spark project file version ' + dv.getUint32(8, true));
    var n = dv.getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(u8.subarray(16, 16 + n))), base = 16 + n, audio = [];
    var v = validate(doc); if (!v.ok) throw new Error('invalid project: ' + v.errors.join('; '));
    doc.takes.forEach(function (t) {
      var a = t.audio, chans = [], p = base + a.bundle.offset;
      for (var c = 0; c < a.channels; c++) { var b = u8.slice(p, p + a.frames * 4); if (!littleEndian()) swap32(b); chans.push(new Float32Array(b.buffer)); p += a.frames * 4; }
      audio.push({ key: keyOf(t), sampleRate: a.sampleRate, channels: chans }); delete t.audio.bundle;
    });
    return { doc: doc, audio: audio };
  }
  function littleEndian() { return new Uint8Array(new Uint16Array([1]).buffer)[0] === 1; }
  function swap32(b) { for (var i = 0; i < b.length; i += 4) { var x = b[i]; b[i] = b[i + 3]; b[i + 3] = x; x = b[i + 1]; b[i + 1] = b[i + 2]; b[i + 2] = x; } }

  /* IndexedDB: projects (JSON docs) + audio planes. */
  function idb() { return root.indexedDB || null; }
  function open() {
    return new Promise(function (res, rej) {
      if (!idb()) { rej(new Error('IndexedDB is not available here')); return; }
      var r = idb().open(DB, 1);
      r.onupgradeneeded = function () { var db = r.result; if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio'); if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function tx(stores, mode, fn) {
    return open().then(function (db) { return new Promise(function (res, rej) { var t = db.transaction(stores, mode), out = fn(t); t.oncomplete = function () { db.close(); res(out && out.result !== undefined ? out.result : out); }; t.onerror = t.onabort = function () { db.close(); rej(t.error); }; }); });
  }
  function save(doc, audio) {
    var v = validate(doc); if (!v.ok) return Promise.reject(new Error('invalid project: ' + v.errors.join('; ')));
    return tx(['projects', 'audio'], 'readwrite', function (t) {
      (audio || []).forEach(function (a) { t.objectStore('audio').put({ sampleRate: a.sampleRate, channels: a.channels.map(function (c) { var f = new Float32Array(c.length); f.set(c); return f; }) }, a.key); });
      t.objectStore('projects').put(clone(doc));
    }).then(function () { return doc.id; });
  }
  function load(id) {
    return tx(['projects', 'audio'], 'readonly', function (t) {
      var out = { doc: null, audio: [] }, g = t.objectStore('projects').get(id);
      g.onsuccess = function () { out.doc = g.result || null; if (!out.doc) return;
        out.doc.takes.forEach(function (k) { var key = keyOf(k), a = t.objectStore('audio').get(key); a.onsuccess = function () { if (a.result) out.audio.push({ key: key, sampleRate: a.result.sampleRate, channels: a.result.channels }); }; }); };
      return out;
    });
  }
  function list() { return tx(['projects'], 'readonly', function (t) { var out = [], c = t.objectStore('projects').openCursor(); c.onsuccess = function () { var r = c.result; if (r) { out.push({ id: r.value.id, name: r.value.name, savedAt: r.value.savedAt, savedOn: r.value.savedOn, takes: r.value.takes.length }); r.continue(); } }; return out; }); }
  function remove(id) { return load(id).then(function (p) { if (!p.doc) return false; return tx(['projects', 'audio'], 'readwrite', function (t) { p.doc.takes.forEach(function (k) { t.objectStore('audio').delete(keyOf(k)); }); t.objectStore('projects').delete(id); }).then(function () { return true; }); }); }

  NS.project = { version: '1.0.0', formatVersion: VERSION, date: 'Dec 10, 2026', order: "Trevor's order", SCHEMA: SCHEMA, db: DB,
    create: create, validate: validate, fromLegacy: fromLegacy, toLegacy: toLegacy, pack: pack, unpack: unpack,
    save: save, load: load, list: list, remove: remove, audioKeyOf: keyOf };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
