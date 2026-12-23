/* ================================================================
   SPARK ALBUM v1.0.0 · Dec 23, 2026 · Trevor's order: record a full album in Spark, start to finish.
   Additive rung for Spark Professional (spark.trevorgalactic.com). Loads last. No existing line is edited.
   1. ALBUM SESSION: one album holds several songs, each with its order, title and status. Each song is a
      Spark project (spark-project v1, 32-bit float takes) in this browser's IndexedDB. Opening the album
      reopens its songs; switching songs saves the current song first.
   2. ON-DEVICE FILES: save the album or a song on this device, download an album file (.sparkalbum) or a
      song file (.sparkproject), and reopen either from the device.
   3. PUNCH IN / PUNCH OUT: record only between two bar lines; the take is placed on the timeline at the
      punch-in bar (timeline takes play once, from their place, instead of looping every bar).
   4. TAKE COMPING: takes are grouped; pick the take to hear, or build a comp track from time ranges of
      several takes. Every source take is kept (muted) so a choice can be changed later.
   5. ALBUM EXPORT: each song as a mastered .WAV, the whole album as numbered song files in one .zip.
   Everything stays on this device. No network use, nothing tracked. Controls are 44 px. No animation.
   ================================================================ */
(function(){
'use strict';
if (window.sparkAlbumV1) return;
var A = window.sparkAlbumV1 = { version: '1.0.0', date: 'Dec 23, 2026', errors: [], log: [] };
function oops(w, e){ A.errors.push(w + ': ' + (e && e.message || e)); }
function $(id){ return document.getElementById(id); }
function lab(){ return window.galaSparkLab || null; }
function PX(){ return window.SparkEngineV1 && window.SparkEngineV1.project; }
function PJ(){ return window.sparkEngineDec10 && window.sparkEngineDec10.project; }
var LS = null; try { LS = window.localStorage; } catch(e){}
var STATE_KEY = 'sparkAlbumStateV1';
var STATUSES = ['Not started', 'Recording', 'Editing', 'Mixing', 'Mastered'];
function uid(p){ return p + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36); }
function tempo(){ try { return +lab().getP().tempo || 96; } catch(e){ return 96; } }
function barSec(){ return 4 * 60 / tempo(); }
function slug(s){ return String(s || '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'untitled'; }

/* ---------------- IndexedDB: albums + timeline metadata ---------------- */
var DB = 'sparkAlbumV1';
function openDb(){ return new Promise(function(res, rej){ var r; try { r = indexedDB.open(DB, 1); } catch(e){ rej(e); return; }
  r.onupgradeneeded = function(){ var db = r.result; if (!db.objectStoreNames.contains('albums')) db.createObjectStore('albums', { keyPath: 'id' }); if (!db.objectStoreNames.contains('timeline')) db.createObjectStore('timeline', { keyPath: 'k' }); };
  r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; }); }
function tx(store, mode, fn){ return openDb().then(function(db){ return new Promise(function(res, rej){ var t = db.transaction(store, mode), out = fn(t.objectStore(store));
  t.oncomplete = function(){ db.close(); res(out instanceof IDBRequest ? out.result : out); }; t.onerror = t.onabort = function(){ db.close(); rej(t.error); }; }); }); }
function allAlbums(){ return tx('albums', 'readonly', function(s){ return s.getAll(); }); }
function getAlbum(id){ return tx('albums', 'readonly', function(s){ return s.get(id); }); }
function putAlbum(a){ a.savedAt = new Date().toISOString(); return tx('albums', 'readwrite', function(s){ s.put(a); }).then(function(){ return a; }); }
A.db = { all: allAlbums, get: getAlbum, put: putAlbum };

function state(){ try { return JSON.parse(LS.getItem(STATE_KEY) || '{}') || {}; } catch(e){ return {}; } }
function setState(p){ var s = state(); for (var k in p) { if (p[k] === null) delete s[k]; else s[k] = p[k]; } try { LS.setItem(STATE_KEY, JSON.stringify(s)); } catch(e){} return s; }
A.state = state;

/* ---------------- timeline metadata (kept beside the takes, keyed by song project) ---------------- */
var TL = {};            /* name -> { start, linear, group, role, comp } for the open song */
var tlKey = null;       /* current song project id */
function songKey(){ return tlKey || 'current'; }
function loadTL(key){ tlKey = key || null; return tx('timeline', 'readonly', function(s){ return s.get('song:' + songKey()); }).then(function(r){ TL = (r && r.map) || {}; applyTL(); return TL; }).catch(function(e){ oops('timeline load', e); TL = {}; }); }
function saveTL(){ var m = {}; layers().forEach(function(L){ if (L.sparkAlbum) m[L.name] = L.sparkAlbum; }); TL = m; return tx('timeline', 'readwrite', function(s){ s.put({ k: 'song:' + songKey(), map: m }); }).catch(function(e){ oops('timeline save', e); }); }
function layers(){ try { return (lab() && lab().getAudioLayers()) || []; } catch(e){ return []; } }
function applyTL(){ layers().forEach(function(L){ if (!L.sparkAlbum && TL[L.name]) L.sparkAlbum = JSON.parse(JSON.stringify(TL[L.name])); }); }
function isLinear(L){ return !!(L && L.sparkAlbum && L.sparkAlbum.linear); }
A.timeline = { get: function(){ return TL; }, save: saveTL, key: function(){ return tlKey; } };

/* ---------------- timeline takes: play once from their place ---------------- */
var tlDest = null, tlCtx = null;
(function hookDest(){
  var AC = window.AudioContext || window.webkitAudioContext; if (!AC || AC.prototype.__sparkAlbumDest) return;
  var oC = AC.prototype.createGain;
  AC.prototype.createGain = function(){ var g = oC.apply(this, arguments); if (!tlDest && this.destination) { tlDest = g; tlCtx = this; } return g; };
  AC.prototype.__sparkAlbumDest = true;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (OAC && !OAC.prototype.__sparkAlbumDest) { var oO = OAC.prototype.createGain;
    OAC.prototype.createGain = function(){ var g = oO.apply(this, arguments); try { if (!g.__sparkAlbumSeen) { g.__sparkAlbumSeen = true; this.__sparkAlbumFirstGain = this.__sparkAlbumFirstGain || g; } } catch(e){} return g; };
    OAC.prototype.__sparkAlbumDest = true; }
})();
function scheduleLinear(ctx, dest, t0){
  var L0 = lab(); if (!L0 || !ctx || !dest) return;
  layers().forEach(function(L){
    if (!isLinear(L) || !L.buffer) return;
    if ((L.mute && L !== window.galaSparkLayerSolo) || (L0.soloSkip && L0.soloSkip(L))) return;
    try {
      var src = ctx.createBufferSource(); src.buffer = L.buffer;
      var g = ctx.createGain(); g.gain.value = (L.vol != null ? L.vol : 0.9);
      var node = g;
      try { if (L0.buildLayerChain) { var ch = L0.buildLayerChain(ctx, dest, L0.eqOf(L), L0.fxOf(L)); g.connect(ch.input); node = null; } } catch(e){}
      src.connect(g); if (node) node.connect(dest);
      var ts = L.ts || 0, te = L.te || L.buffer.duration, start = +L.sparkAlbum.start || 0;
      src.start(t0 + start + ts, ts, Math.max(0.01, te - ts));
      A.linearScheduled = (A.linearScheduled || 0) + 1;
    } catch(e){ oops('timeline play', e); }
  });
}
function liveDest(){ if (tlCtx && tlDest) return { ctx: tlCtx, dest: tlDest };
  try { var c = lab().ac(); if (c && window.galaSparkAnalyser && window.galaSparkAnalyser.context === c) return { ctx: c, dest: window.galaSparkAnalyser }; if (c) return { ctx: c, dest: c.destination }; } catch(e){}
  return null; }
function withMutedLinear(fn){
  var saved = [];
  layers().forEach(function(L){ if (isLinear(L)) { saved.push([L, L.mute]); L.mute = true; } });
  try { return fn(); } finally { saved.forEach(function(s){ s[0].mute = s[1]; }); }
}
function hookPlayback(){
  var B = window.galaSparkEngineBridge;
  if (B && !B.__sparkAlbum) {
    B.__sparkAlbum = true;
    var oStep = B.scheduleStep, oSong = B.songScheduleStep, oTakes = B.scheduleTakesAt;
    B.scheduleStep = function(step, t){ var r = withMutedLinear(function(){ return oStep.call(this, step, t); });
      if (step % 16 === 0) { var d = liveDest(); if (d) { var bar = Math.floor(step / 16); scheduleLinear(d.ctx, d.dest, t - bar * barSec()); } } return r; };
    B.songScheduleStep = function(step, t){ var r = withMutedLinear(function(){ return oSong.call(this, step, t); });
      if (step === 0) { var d = liveDest(); if (d) scheduleLinear(d.ctx, d.dest, t); } return r; };
    B.scheduleTakesAt = function(t){ return withMutedLinear(function(){ return oTakes.call(this, t); }); };
    var oOff = B.withOffline;
    if (typeof oOff === 'function') B.withOffline = function(ctx, dest, fn){ var self = this;
      return oOff.call(this, ctx, dest, function(){ var r = fn(); try { scheduleLinear(ctx, dest, 0.05); } catch(e){} return r; }); };
  }
  var L = lab();
  if (L && typeof L.scheduleTakesAt === 'function' && !L.scheduleTakesAt.__sparkAlbum) {
    var oL = L.scheduleTakesAt; L.scheduleTakesAt = function(t){ return withMutedLinear(function(){ return oL.call(this, t); }); }; L.scheduleTakesAt.__sparkAlbum = true;
  }
  /* bounce door (Dec 7): linear takes are muted during the render and mixed in afterwards */
  var D7 = window.galaSparkDec7;
  if (D7 && typeof D7.bounce === 'function' && !D7.bounce.__sparkAlbum) {
    var oB = D7.bounce;
    D7.bounce = function(o){ var has = layers().some(isLinear); if (!has) return oB.call(this, o);
      var saved = []; layers().forEach(function(x){ if (isLinear(x)) { saved.push([x, x.mute]); x.mute = true; } });
      var p; try { p = oB.call(this, o); } finally { saved.forEach(function(s){ s[0].mute = s[1]; }); }
      return Promise.resolve(p).then(function(res){ return mixLinearIntoBounce(res, o || {}); }); };
    D7.bounce.__sparkAlbum = true;
  }
}
/* mix timeline takes into the bounce mix (and re-master when mastering was asked) */
function mixLinearIntoBounce(res, o){
  try {
    var D7 = window.galaSparkDec7; if (!res || !res.files || !res.files.length || !D7) return res;
    var lin = layers().filter(function(L){ return isLinear(L) && L.buffer && !L.mute; }); if (!lin.length) return res;
    var f = res.files[0], TP = window.sparkTruePeakV1; if (!TP || !TP.decodeWav) return res;
    var d = TP.decodeWav(f.data), sr = d.sr, chs = d.chs.map(function(c){ return new Float32Array(c); });
    var lead = 0; /* bounce loop renders add a pre-roll that is trimmed; song/bars/seconds start at 0 */
    lin.forEach(function(L){
      var b = L.buffer, start = Math.round(((+L.sparkAlbum.start || 0) + (L.ts || 0) + lead) * sr);
      var ts = L.ts || 0, te = Math.min(L.te || b.duration, b.duration), n = Math.round((te - ts) * sr), vol = L.vol != null ? L.vol : 0.9;
      var ratio = b.sampleRate / sr;
      for (var c = 0; c < chs.length; c++) { var src = b.getChannelData(Math.min(c, b.numberOfChannels - 1)), out = chs[c];
        for (var i = 0; i < n; i++) { var j = start + i; if (j < 0 || j >= out.length) continue; var si = Math.round((ts * b.sampleRate) + i * ratio); if (si < src.length) out[j] += src[si] * vol; } }
    });
    var bits = (o.bits === 16 || o.bits === 32) ? o.bits : (o.bits === 24 ? 24 : ((res.info && res.info.bits) || 24));
    var done = (o.master && D7.masterChain) ? D7.masterChain(chs, sr, bits, 5).then(function(m){ return m.ab; })
      : Promise.resolve(TP.encodeSafe ? TP.encodeSafe(chs, sr, bits, 1).ab : f.data);
    return done.then(function(ab){ f.data = ab; f.timelineTakes = lin.length; return res; });
  } catch(e){ oops('timeline bounce', e); return res; }
}

/* ---------------- project helpers ---------------- */
function saveSongProject(song){
  var p = PJ(); if (!p) return Promise.reject(new Error('project adapter missing'));
  return p.saveLocal({ id: song.projectId || undefined, name: song.title }).then(function(doc){ song.projectId = doc.id; return saveTLFor(doc.id); }).then(function(){ return song.projectId; });
}
function saveTLFor(id){ var old = tlKey; tlKey = id; return saveTL().then(function(){ tlKey = id; }); }
function clearSafeTakes(){ return new Promise(function(res){ try { var r = indexedDB.open('sparkTakesDB'); r.onsuccess = function(){ var db = r.result; if (!db.objectStoreNames.contains('takes')) { db.close(); res(); return; } var t = db.transaction(['takes'], 'readwrite'); t.objectStore('takes').clear(); t.oncomplete = function(){ db.close(); res(); }; t.onerror = function(){ db.close(); res(); }; }; r.onerror = function(){ res(); }; } catch(e){ res(); } }); }
function openSong(album, song, o){
  o = o || {};
  var cur = currentSong(album);
  var pre = (cur && !o.skipSave) ? saveSongProject(cur).then(function(){ return putAlbum(album); }) : Promise.resolve();
  return pre.then(function(){
    setState({ albumId: album.id, songId: song.id, songProjectId: song.projectId || null });
    if (!song.projectId) {
      try { LS.removeItem('galaSparkDJV1'); LS.setItem('galaSparkTakesV1', '[]'); LS.removeItem('spark.project.open'); } catch(e){}
      return clearSafeTakes().then(function(){ setState({ freshSong: song.id }); location.reload(); });
    }
    try { LS.setItem('spark.project.open', song.projectId); LS.setItem('galaSparkTakesV1', '[]'); } catch(e){}
    /* Safe Takes keeps takes for the whole browser, so clear it before the other song loads;
       the song's own takes come back from its saved project. */
    return clearSafeTakes().then(function(){ location.reload(); });
  });
}
function currentAlbum(){ var s = state(); return s.albumId ? getAlbum(s.albumId) : Promise.resolve(null); }
function currentSong(album){ var s = state(); if (!album) return null; for (var i = 0; i < album.songs.length; i++) if (album.songs[i].id === s.songId) return album.songs[i]; return null; }
A.openSong = function(songId){ return currentAlbum().then(function(a){ var s = a.songs.filter(function(x){ return x.id === songId; })[0]; return openSong(a, s); }); };
A.saveCurrent = function(){ return currentAlbum().then(function(a){ var s = currentSong(a); if (!a || !s) return null; return saveSongProject(s).then(function(){ return putAlbum(a); }); }); };

/* fresh song created by "Add song": save the blank project once the page is ready */
function finishFresh(){
  var s = state(); if (!s.freshSong) return;
  getAlbum(s.albumId).then(function(a){ if (!a) return; var song = a.songs.filter(function(x){ return x.id === s.freshSong; })[0]; if (!song) return;
    setState({ freshSong: null });
    return saveSongProject(song).then(function(){ return putAlbum(a); }).then(function(){ setState({ songProjectId: song.projectId }); loadTL(song.projectId); render(); });
  }).catch(function(e){ oops('fresh song', e); });
}

/* ---------------- files: album container ---------------- */
var MAGIC = 'SPARKALB';
function packAlbum(album){
  var X = PX(); var songs = album.songs.slice();
  return Promise.all(songs.map(function(s){ return s.projectId ? X.load(s.projectId) : Promise.resolve(null); })).then(function(ps){
    var parts = [], meta = { format: 'spark-album', version: 1, name: album.name, savedAt: new Date().toISOString(), songs: [] }, off = 0;
    ps.forEach(function(p, i){ var s = songs[i]; var entry = { title: s.title, status: s.status, timeline: null };
      if (p && p.doc) { var bytes = X.pack(p.doc, p.audio); entry.offset = off; entry.bytes = bytes.length; parts.push(bytes); off += bytes.length; }
      meta.songs.push(entry); });
    return Promise.all(songs.map(function(s){ return s.projectId ? tx('timeline', 'readonly', function(st){ return st.get('song:' + s.projectId); }) : null; })).then(function(tls){
      tls.forEach(function(t, i){ if (t && t.map) meta.songs[i].timeline = t.map; });
      var json = new TextEncoder().encode(JSON.stringify(meta));
      var head = new Uint8Array(16); head.set(new TextEncoder().encode(MAGIC), 0); var dv = new DataView(head.buffer); dv.setUint32(8, 1, true); dv.setUint32(12, json.length, true);
      return new Blob([head, json].concat(parts), { type: 'application/octet-stream' });
    });
  });
}
function unpackAlbum(buf){
  var u8 = new Uint8Array(buf), X = PX();
  if (new TextDecoder().decode(u8.subarray(0, 8)) !== MAGIC) throw new Error('not a Spark album file');
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), jl = dv.getUint32(12, true);
  var meta = JSON.parse(new TextDecoder().decode(u8.subarray(16, 16 + jl))), base = 16 + jl, out = [];
  meta.songs.forEach(function(s){ var p = null; if (s.bytes) p = X.unpack(u8.subarray(base + s.offset, base + s.offset + s.bytes)); out.push({ title: s.title, status: s.status, project: p, timeline: s.timeline }); });
  return { meta: meta, songs: out };
}
function download(blob, name){ var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
A.files = { packAlbum: packAlbum, unpackAlbum: unpackAlbum };

function importAlbumFile(buf){
  var X = PX(), u = unpackAlbum(buf), album = { id: uid('album'), name: u.meta.name || 'Imported album', songs: [] };
  var chain = Promise.resolve();
  u.songs.forEach(function(s){ chain = chain.then(function(){ var song = { id: uid('song'), title: s.title || 'Song', status: s.status || STATUSES[0], projectId: null };
    album.songs.push(song);
    if (!s.project) return;
    var doc = s.project.doc; doc.id = uid('p');
    return X.save(doc, s.project.audio).then(function(){ song.projectId = doc.id; if (s.timeline) return tx('timeline', 'readwrite', function(st){ st.put({ k: 'song:' + doc.id, map: s.timeline }); }); });
  }); });
  return chain.then(function(){ return putAlbum(album); });
}
function importSongFile(buf, name){
  var X = PX(), p = X.unpack(new Uint8Array(buf)); var v = X.validate(p.doc); if (!v.ok) throw new Error('not a valid Spark song file');
  p.doc.id = uid('p');
  return X.save(p.doc, p.audio).then(function(){ return currentAlbum(); }).then(function(a){
    if (!a) { a = { id: uid('album'), name: 'My Album', songs: [] }; }
    var song = { id: uid('song'), title: p.doc.name || name || 'Imported song', status: STATUSES[0], projectId: p.doc.id };
    a.songs.push(song); return putAlbum(a).then(function(){ return { album: a, song: song }; });
  });
}

/* ---------------- export ---------------- */
function wavBits(){ try { var b = +LS.getItem('sparkWavBitsV1'); return (b === 16 || b === 32) ? b : 24; } catch(e){ return 24; } }
function renderMastered(){
  var D7 = window.galaSparkDec7, L = lab(); if (!D7 || !D7.bounce) return Promise.reject(new Error('bounce door missing'));
  var useSong = false; try { useSong = L.songSteps() > 0; } catch(e){}
  var lin = layers().filter(function(L2){ return isLinear(L2) && L2.buffer; });
  var o = { master: true, bits: wavBits(), mode: useSong ? 'song' : 'loops', n: 2 };
  if (!useSong && lin.length) { var end = 0; lin.forEach(function(x){ end = Math.max(end, (+x.sparkAlbum.start || 0) + ((x.te || x.buffer.duration) - (x.ts || 0))); });
    var bars = Math.max(2, Math.ceil(end / barSec() - 1e-6)); o.mode = 'bars'; o.n = bars; }
  return Promise.resolve(D7.bounce(o)).then(function(res){ var f = res.files[0]; return { data: f.data, mastered: !!(res.info && res.info.master && res.info.master.applied), info: res.info, seconds: f.frames / ((res.info && res.info.sampleRate) || 44100) }; });
}
A.renderMastered = renderMastered;
var CRC = (function(){ var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8){ var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files){
  var parts = [], central = [], off = 0, d = new Date(), enc = new TextEncoder();
  var dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  files.forEach(function(f){ var name = enc.encode(f.name), data = new Uint8Array(f.data), crc = crc32(data);
    var lh = new Uint8Array(30 + name.length), v = new DataView(lh.buffer); v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(8, 0, true); v.setUint16(10, tm, true); v.setUint16(12, dt, true);
    v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, name.length, true); lh.set(name, 30);
    var ch = new Uint8Array(46 + name.length), w = new DataView(ch.buffer); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x800, true); w.setUint16(10, 0, true); w.setUint16(12, tm, true); w.setUint16(14, dt, true);
    w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true); w.setUint16(28, name.length, true); w.setUint32(42, off, true); ch.set(name, 46);
    parts.push(lh, data); central.push(ch); off += lh.length + data.length; });
  var cdSize = central.reduce(function(a, c){ return a + c.length; }, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
}
A.zipStore = zipStore;
function exportCurrentSong(){
  return currentAlbum().then(function(a){ var s = currentSong(a); var idx = a && s ? a.songs.indexOf(s) + 1 : 0;
    return renderMastered().then(function(r){ var nm = (idx ? String(idx).padStart(2, '0') + '-' : '') + slug(s ? s.title : 'spark-song') + '-mastered.wav'; download(new Blob([r.data], { type: 'audio/wav' }), nm); A.lastExport = { name: nm, mastered: r.mastered, bytes: r.data.byteLength }; say('Exported ' + nm + (r.mastered ? ' (mastered).' : '.')); return A.lastExport; }); });
}
/* whole album: render each song in turn across reloads (each song opens through the project loader) */
function exportAlbumStart(){
  return currentAlbum().then(function(a){ if (!a || !a.songs.length) { say('Create an album with at least one song first.', true); return; }
    var s = currentSong(a); var pre = s ? saveSongProject(s) : Promise.resolve();
    return pre.then(function(){ return putAlbum(a); }).then(function(){
      return tx('albums', 'readwrite', function(st){ st.put({ id: '__export', albumId: a.id, index: 0, files: [], returnSongId: state().songId || null }); });
    }).then(function(){ return exportAlbumStep(a, 0); });
  });
}
function exportAlbumStep(a, i){
  var job = { id: '__export', albumId: a.id, index: i };
  if (i >= a.songs.length) return finishAlbumExport(a);
  var song = a.songs[i];
  say('Exporting album: song ' + (i + 1) + ' of ' + a.songs.length + ' — ' + song.title);
  if (state().songId === song.id && (!song.projectId || state().songProjectId === song.projectId || true) && state().exportHere === song.id) {
    return renderMastered().then(function(r){ return storeExportFile(a, i, r); });
  }
  return tx('albums', 'readwrite', function(st){ return st.get('__export'); }).then(function(j){ j = j || job; j.index = i; return tx('albums', 'readwrite', function(st){ st.put(j); }); }).then(function(){
    setState({ exportHere: song.id, songId: song.id, songProjectId: song.projectId || null });
    try { LS.setItem('galaSparkTakesV1', '[]'); } catch(e){}
    if (!song.projectId) { clearSafeTakes().then(function(){ location.reload(); }); return; }
    try { LS.setItem('spark.project.open', song.projectId); } catch(e){}
    clearSafeTakes().then(function(){ location.reload(); });
  });
}
function storeExportFile(a, i, r){
  return tx('albums', 'readwrite', function(st){ return st.get('__export'); }).then(function(j){ j.files = j.files || []; var song = a.songs[i];
    j.files.push({ name: String(i + 1).padStart(2, '0') + '-' + slug(song.title) + '-mastered.wav', data: r.data, mastered: r.mastered });
    return tx('albums', 'readwrite', function(st){ st.put(j); }); }).then(function(){ return exportAlbumStep(a, i + 1); });
}
function finishAlbumExport(a){
  return tx('albums', 'readwrite', function(st){ return st.get('__export'); }).then(function(j){
    var zip = zipStore(j.files || []), name = slug(a.name) + '-album.zip';
    A.lastAlbumExport = { name: name, files: (j.files || []).map(function(f){ return { name: f.name, bytes: f.data.byteLength, mastered: f.mastered }; }) };
    try { pendingDownload = { blob: zip, name: name }; } catch(e){}
    return tx('albums', 'readwrite', function(st){ st.put({ id: '__exportzip', name: name, data: zip, albumId: a.id }); }).then(function(){ return tx('albums', 'readwrite', function(st){ st.delete('__export'); }); }).then(function(){
      setState({ exportHere: null });
      pendingDownload = { blob: zip, name: name };
      say('Album export ready: ' + (j.files || []).length + ' numbered song files. Press "Download album .zip".');
      if (j.returnSongId && j.returnSongId !== state().songId) { setState({ returnAfterExport: j.returnSongId }); }
      render();
    });
  });
}
var pendingDownload = null;
function resumeExport(){
  return tx('albums', 'readonly', function(st){ return st.get('__export'); }).then(function(j){ if (!j) return false;
    return getAlbum(j.albumId).then(function(a){ if (!a) return false; var i = j.index, song = a.songs[i];
      if (!song) return finishAlbumExport(a);
      /* the song for this step is open now */
      return waitReady().then(function(){ return renderMastered(); }).then(function(r){ return storeExportFile(a, i, r); });
    });
  }).catch(function(e){ oops('album export', e); });
}
function waitReady(){ return new Promise(function(res){ var n = 0; (function chk(){ var open = null; try { open = LS.getItem('spark.project.open'); } catch(e){}
  if ((lab() && window.galaSparkDec7 && !open) || n++ > 40) setTimeout(res, 800); else setTimeout(chk, 250); })(); }); }

/* ---------------- punch in / out ---------------- */
var P = A.punch = { on: false, inBar: 2, outBar: 4, timer: null, pending: null, takes: 0 };
function clock(){ try { var I = window.galaSparkEngineV1Integration; return I && I.clock; } catch(e){ return null; } }
function songPosSec(){ var k = clock(); if (!k || !k.playing) return null; try { return k.position * 60 / (k.bpm || tempo()); } catch(e){ return null; } }
function armPunch(rec, o){
  var k = clock(); if (!k) return o;
  var inBeat = (P.inBar - 1) * 4, outBeat = (P.outBar - 1) * 4;
  if (outBeat <= inBeat) outBeat = inBeat + 4;
  if (!k.playing) { try { var pb = $('sdPlay') || $('sdPlayP'); if (pb) pb.click(); } catch(e){} }
  var tIn = k.beatsToTime(inBeat), now = rec.ctx.currentTime;
  if (!(tIn > now + 0.05)) { P.pending = { start: songPosSec() || 0, late: true }; return o; }
  o.startTime = tIn;
  var tOut = k.beatsToTime(outBeat);
  P.pending = { start: (P.inBar - 1) * barSec(), tOut: tOut };
  return o;
}
function hookRecorderForPunch(){
  var E = window.SparkEngineV1; if (!E || !E.recorder || typeof E.recorder.init !== 'function' || E.recorder.__sparkAlbum) return;
  var oInit = E.recorder.init;
  E.recorder.init = function(){ return Promise.resolve(oInit.apply(this, arguments)).then(function(inst){
    if (inst && !inst.__sparkAlbum) { inst.__sparkAlbum = true; var oRec = inst.record;
      inst.record = function(o){ o = Object.assign({}, o || {}); if (P.on) { try { o = armPunch(inst, o); before = layers().slice(); } catch(e){ oops('punch arm', e); } } else before = layers().slice();
        var pr = oRec.call(this, o);
        if (P.on && P.pending && P.pending.tOut) { clearTimeout(P.timer); var wait = Math.max(0, (P.pending.tOut - inst.ctx.currentTime) * 1000);
          P.timer = setTimeout(function(){ var b = $('micBtn'); if (b && /STOP/.test(b.textContent)) b.click(); }, wait); }
        return pr; };
      var oStop = inst.stop;
      inst.stop = function(){ clearTimeout(P.timer); return oStop.apply(this, arguments); };
    }
    return inst; }); };
  E.recorder.__sparkAlbum = true;
}
var before = null;
function watchNewTakes(){
  setInterval(function(){
    if (!before) return;
    var now = layers(), added = now.filter(function(L){ return before.indexOf(L) < 0; });
    if (!added.length) return;
    before = null;
    added.forEach(function(L){
      if (P.on && P.pending) { L.sparkAlbum = { linear: true, start: +P.pending.start || 0, group: 'Punch bars ' + P.inBar + '–' + P.outBar, role: 'take' }; P.takes++;
        say('Punch take placed at bar ' + P.inBar + ' (' + (+P.pending.start).toFixed(2) + ' s).'); }
    });
    P.pending = null;
    if (added.some(function(L){ return L.sparkAlbum; })) saveTL();
    renderTakes();
  }, 300);
}

/* ---------------- comping ---------------- */
function groups(){ var g = {}; layers().forEach(function(L, i){ var k = (L.sparkAlbum && L.sparkAlbum.group) || 'Takes'; (g[k] = g[k] || []).push({ L: L, i: i }); }); return g; }
function chooseTake(L){
  var k = (L.sparkAlbum && L.sparkAlbum.group) || 'Takes';
  layers().forEach(function(x){ var xk = (x.sparkAlbum && x.sparkAlbum.group) || 'Takes'; if (xk !== k) return; if (x.sparkAlbum && x.sparkAlbum.role === 'comp') { x.mute = true; return; } x.mute = x !== L; });
  persist(); renderTakes();
}
function persist(){ try { lab().persistTakes(); } catch(e){} try { lab().renderTracks(); } catch(e){} saveTL(); }
function buildComp(groupName, ranges){
  /* ranges: [{ take: layerIndex, from: sec, to: sec }] in take-buffer seconds; pieces are placed on the timeline */
  var ls = layers(), made = [];
  ls.forEach(function(x){ var xk = (x.sparkAlbum && x.sparkAlbum.group) || 'Takes'; if (xk === groupName) x.mute = true; });
  ranges.forEach(function(r, n){
    var src = ls[r.take]; if (!src || !src.buffer) return;
    var base = (src.sparkAlbum && +src.sparkAlbum.start) || 0;
    var piece = { name: 'Comp ' + groupName + ' · part ' + (n + 1) + ' · ' + src.name, kind: src.kind || 'vocal', buffer: src.buffer, vol: src.vol != null ? src.vol : 0.9, mute: false, solo: false,
      ts: Math.max(0, +r.from || 0), te: Math.min(src.buffer.duration, +r.to || src.buffer.duration), eq: src.eq, fx: src.fx };
    piece.sparkAlbum = { linear: true, start: base, group: groupName, role: 'comp' };
    ls.push(piece); made.push(piece);
  });
  persist(); try { lab().renderTracks(); } catch(e){}
  return made;
}
A.comp = { groups: groups, choose: chooseTake, build: buildComp };

/* ---------------- UI ---------------- */
function say(msg, warn){ var el = $('skaMsg'); if (el) { el.textContent = msg; el.style.color = warn ? '#ffb4a8' : '#bfe8c8'; } }
function el(tag, attrs, text){ var e = document.createElement(tag); if (attrs) for (var k in attrs) { if (k === 'class') e.className = attrs[k]; else e.setAttribute(k, attrs[k]); } if (text != null) e.textContent = text; return e; }
function btn(label, fn, cls){ var b = el('button', { type: 'button', class: 'ska-btn' + (cls ? ' ' + cls : '') }, label); b.addEventListener('click', fn); return b; }
function style(){
  var st = document.createElement('style'); st.id = 'sparkAlbumStyle';
  st.textContent = '#skaBtn,#skaBtnP{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid #C9A227;background:#141826;color:#FFD968;font:inherit;cursor:pointer;flex:none}' +
    '#skaPanel{position:fixed;z-index:99990;right:12px;top:60px;width:min(460px,calc(100vw - 24px));max-height:calc(100vh - 80px);overflow:auto;background:#0d1018;color:#e8e2cc;border:1px solid #C9A227;border-radius:14px;padding:12px;font:14px/1.4 inherit;box-shadow:0 16px 40px rgba(0,0,0,.6)}' +
    '#skaPanel[hidden]{display:none}#skaPanel h2{font-size:18px;margin:0;color:#FFD968}#skaPanel h3{font-size:15px;margin:14px 0 6px;color:#7deefc}' +
    '#skaPanel .ska-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}' +
    '#skaPanel .ska-btn,#skaPanel button{min-height:44px;min-width:44px;padding:6px 10px;border-radius:9px;border:1px solid #C9A227;background:#1b1b26;color:#ffe9a8;font:inherit;cursor:pointer}' +
    '#skaPanel button[aria-pressed="true"],#skaPanel button.ska-on{background:#C9A227;color:#0b1026;font-weight:700}' +
    '#skaPanel input,#skaPanel select{min-height:44px;font-size:15px;border-radius:8px;padding:0 8px;background:#070b14;color:#e8e2cc;border:1px solid rgba(57,213,232,.5);max-width:100%}' +
    '#skaPanel input[type=number]{width:72px}#skaPanel .ska-song{border:1px solid rgba(201,162,39,.35);border-radius:10px;padding:6px;margin:6px 0}#skaPanel .ska-song.ska-cur{border-color:#7deefc}' +
    '#skaPanel .ska-title{flex:1 1 140px;min-width:120px}#skaMsg{min-height:1.4em;margin:6px 0}' +
    '#skaPanel .ska-head{display:flex;justify-content:space-between;align-items:center;gap:8px}' +
    '@media (prefers-reduced-motion:reduce){#skaPanel *{transition:none!important;animation:none!important}}';
  document.head.appendChild(st);
}
var panel;
function buildPanel(){
  if (panel) return panel;
  panel = el('div', { id: 'skaPanel', role: 'dialog', 'aria-label': 'Album' }); panel.hidden = true;
  document.body.appendChild(panel); return panel;
}
function togglePanel(force){ buildPanel(); panel.hidden = force === undefined ? !panel.hidden : !force; if (!panel.hidden) render(); }
A.open = function(){ togglePanel(true); };
function placeButtons(){
  var ex = $('sdExport');
  if (ex && !$('skaBtn')) { var b = el('button', { type: 'button', id: 'skaBtn', 'aria-haspopup': 'dialog' }, 'Album'); b.addEventListener('click', function(){ togglePanel(); }); ex.parentNode.insertBefore(b, ex); }
  var mp = $('sdMenuP');
  if (mp && !$('skaBtnP')) { var b2 = el('button', { type: 'button', id: 'skaBtnP', 'aria-haspopup': 'dialog', 'aria-label': 'Album' }, 'Album'); b2.addEventListener('click', function(){ togglePanel(); }); mp.parentNode.insertBefore(b2, mp); }
}
function fileInput(accept, cb){ var i = el('input', { type: 'file', accept: accept }); i.style.display = 'none'; document.body.appendChild(i); i.addEventListener('change', function(){ var f = i.files && i.files[0]; if (f) f.arrayBuffer().then(function(buf){ cb(buf, f.name); }).catch(function(e){ say('Could not read that file: ' + e.message, true); }); i.remove(); }); i.click(); }

function render(){
  if (!panel || panel.hidden) return;
  var keepMsg = $('skaMsg') ? $('skaMsg').textContent : '';
  panel.innerHTML = '';
  var head = el('div', { class: 'ska-head' }); head.appendChild(el('h2', null, 'Album')); head.appendChild(btn('Close', function(){ panel.hidden = true; })); panel.appendChild(head);
  var msg = el('p', { id: 'skaMsg', role: 'status', 'aria-live': 'polite' }); msg.textContent = keepMsg; panel.appendChild(msg);
  Promise.all([allAlbums(), currentAlbum()]).then(function(r){
    var albums = (r[0] || []).filter(function(a){ return a.id !== '__export'; }), album = r[1];
    /* album picker */
    var row = el('div', { class: 'ska-row' });
    var sel = el('select', { id: 'skaAlbumSel', 'aria-label': 'Album' });
    sel.appendChild(el('option', { value: '' }, albums.length ? 'Choose an album' : 'No albums yet'));
    albums.forEach(function(a){ var o = el('option', { value: a.id }, a.name + ' (' + a.songs.length + ' song' + (a.songs.length === 1 ? '' : 's') + ')'); if (album && a.id === album.id) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', function(){ if (!sel.value) return; setState({ albumId: sel.value, songId: null }); render(); });
    row.appendChild(sel);
    var nameIn = el('input', { id: 'skaNewAlbum', type: 'text', placeholder: 'New album title', 'aria-label': 'New album title' });
    row.appendChild(nameIn);
    row.appendChild(btn('Create album', function(){ var nm = nameIn.value.trim() || 'Untitled Album'; var a = { id: uid('album'), name: nm, songs: [] };
      putAlbum(a).then(function(){ setState({ albumId: a.id, songId: null }); say('Album "' + nm + '" created on this device. Add songs below.'); render(); }); }));
    panel.appendChild(row);
    if (album) renderAlbum(album);
    renderRecording();
    renderTakes();
    renderFiles(album);
  }).catch(function(e){ oops('render', e); });
}
function renderAlbum(album){
  var h = el('div', { class: 'ska-row' }); var nm = el('input', { type: 'text', id: 'skaAlbumName', 'aria-label': 'Album title' }); nm.value = album.name;
  nm.addEventListener('change', function(){ album.name = nm.value.trim() || album.name; putAlbum(album).then(render); }); h.appendChild(nm);
  h.appendChild(btn('Add song', function(){
    var n = album.songs.length + 1, song = { id: uid('song'), title: 'Song ' + n, status: STATUSES[0], projectId: null };
    var cur = currentSong(album);
    var pre = cur ? saveSongProject(cur) : (album.songs.length === 0 ? Promise.resolve() : Promise.resolve());
    pre.then(function(){ album.songs.push(song); return putAlbum(album); }).then(function(){ return openSong(album, song, { skipSave: true }); });
  }));
  panel.appendChild(h);
  var cur = currentSong(album);
  var list = el('div', { id: 'skaSongs' });
  album.songs.forEach(function(s, i){
    var d = el('div', { class: 'ska-song' + (cur && cur.id === s.id ? ' ska-cur' : ''), 'data-song': s.id });
    var r1 = el('div', { class: 'ska-row' }); r1.appendChild(el('span', null, String(i + 1).padStart(2, '0')));
    var t = el('input', { type: 'text', class: 'ska-title', 'aria-label': 'Song ' + (i + 1) + ' title' }); t.value = s.title;
    t.addEventListener('change', function(){ s.title = t.value.trim() || s.title; putAlbum(album).then(render); }); r1.appendChild(t);
    var st = el('select', { 'aria-label': 'Song ' + (i + 1) + ' status' }); STATUSES.forEach(function(x){ var o = el('option', { value: x }, x); if (x === s.status) o.selected = true; st.appendChild(o); });
    st.addEventListener('change', function(){ s.status = st.value; putAlbum(album); }); r1.appendChild(st); d.appendChild(r1);
    var r2 = el('div', { class: 'ska-row' });
    if (cur && cur.id === s.id) r2.appendChild(el('span', { class: 'ska-open' }, 'Open now'));
    else r2.appendChild(btn('Open', function(){ openSong(album, s); }));
    var up = btn('Move up', function(){ if (i === 0) return; album.songs.splice(i, 1); album.songs.splice(i - 1, 0, s); putAlbum(album).then(render); }); up.disabled = i === 0;
    var dn = btn('Move down', function(){ if (i === album.songs.length - 1) return; album.songs.splice(i, 1); album.songs.splice(i + 1, 0, s); putAlbum(album).then(render); }); dn.disabled = i === album.songs.length - 1;
    r2.appendChild(up); r2.appendChild(dn);
    r2.appendChild(btn('Remove from album', function(){ album.songs.splice(i, 1); putAlbum(album).then(function(){ say('Removed "' + s.title + '" from the album. Its saved project stays on this device.'); render(); }); }));
    d.appendChild(r2); list.appendChild(d);
  });
  panel.appendChild(list);
  var sv = el('div', { class: 'ska-row' });
  sv.appendChild(btn('Save song on this device', function(){ A.saveCurrent().then(function(x){ say(x ? 'Song saved on this device.' : 'Open a song in this album first.', !x); }); }, 'ska-primary'));
  sv.appendChild(btn('Save album on this device', function(){ A.saveCurrent().catch(function(){}).then(function(){ album.savedOnDevice = true; return putAlbum(album); }).then(function(){ say('Album "' + album.name + '" saved on this device.'); }); }));
  panel.appendChild(sv);
}
function renderRecording(){
  panel.appendChild(el('h3', null, 'Punch recording'));
  var r = el('div', { class: 'ska-row' });
  var on = btn(P.on ? 'Punch: on' : 'Punch: off', function(){ P.on = !P.on; try { LS.setItem('sparkAlbumPunchV1', JSON.stringify({ on: P.on, inBar: P.inBar, outBar: P.outBar })); } catch(e){} render(); }, P.on ? 'ska-on' : '');
  on.id = 'skaPunchOn'; on.setAttribute('aria-pressed', String(P.on)); r.appendChild(on);
  var i1 = el('input', { type: 'number', id: 'skaPunchIn', min: '1', max: '999', 'aria-label': 'Punch-in bar' }); i1.value = P.inBar;
  var i2 = el('input', { type: 'number', id: 'skaPunchOut', min: '2', max: '999', 'aria-label': 'Punch-out bar' }); i2.value = P.outBar;
  i1.addEventListener('change', function(){ P.inBar = Math.max(1, Math.round(+i1.value || 1)); });
  i2.addEventListener('change', function(){ P.outBar = Math.max(P.inBar + 1, Math.round(+i2.value || P.inBar + 1)); i2.value = P.outBar; });
  r.appendChild(el('label', null, 'In bar')); r.appendChild(i1); r.appendChild(el('label', null, 'Out bar')); r.appendChild(i2);
  panel.appendChild(r);
  panel.appendChild(el('p', null, 'With punch on, the Record button records only from the start of the In bar to the start of the Out bar. The take is placed at the In bar on the timeline. Recording uses the Record button as usual.'));
  panel.appendChild(el('p', { id: 'skaJournal' }, 'Take autosave and crash restore: ' + ((window.sparkEngineDec10 && window.sparkEngineDec10.journalOn) ? 'on' : 'off')));
}
function renderTakes(){
  if (!panel || panel.hidden) return;
  var old = $('skaTakes'); if (old) old.remove();
  var box = el('div', { id: 'skaTakes' }); box.appendChild(el('h3', null, 'Takes and comping'));
  var g = groups(), keys = Object.keys(g);
  if (!layers().length) box.appendChild(el('p', null, 'No recorded takes in this song yet.'));
  keys.forEach(function(k){
    if (!g[k].length) return;
    box.appendChild(el('p', null, k));
    g[k].forEach(function(x){
      var L = x.L, r = el('div', { class: 'ska-row' });
      var role = L.sparkAlbum && L.sparkAlbum.role === 'comp' ? ' (comp part)' : '';
      r.appendChild(el('span', null, L.name + role + (L.mute ? ' — muted' : ' — heard') + (isLinear(L) ? ' · timeline ' + (+L.sparkAlbum.start || 0).toFixed(2) + ' s' : '')));
      if (!(L.sparkAlbum && L.sparkAlbum.role === 'comp')) { var c = btn('Use this take', function(){ chooseTake(L); }); c.setAttribute('data-take', String(x.i)); r.appendChild(c); }
      box.appendChild(r);
    });
  });
  if (layers().length) {
    var cr = el('div', { class: 'ska-row' });
    var spec = el('input', { type: 'text', id: 'skaCompSpec', placeholder: 'e.g. 1:0-2, 2:2-4', 'aria-label': 'Comp ranges: take number:from-to seconds' });
    cr.appendChild(spec);
    cr.appendChild(btn('Build comp', function(){
      var parts = spec.value.split(',').map(function(s){ return s.trim(); }).filter(Boolean), ranges = [];
      parts.forEach(function(p){ var m = /^(\d+)\s*:\s*([\d.]+)\s*-\s*([\d.]+)$/.exec(p); if (m) ranges.push({ take: +m[1] - 1, from: +m[2], to: +m[3] }); });
      if (!ranges.length) { say('Write comp ranges as take:from-to in seconds, separated by commas.', true); return; }
      var first = layers()[ranges[0].take], gk = (first && first.sparkAlbum && first.sparkAlbum.group) || 'Takes';
      var made = buildComp(gk, ranges); say('Comp built from ' + made.length + ' part' + (made.length === 1 ? '' : 's') + '. Source takes are kept, muted.');
    }));
    box.appendChild(cr);
    box.appendChild(el('p', null, 'Takes are numbered in the order shown. Each range copies that part of a take into the comp; the original takes stay saved.'));
  }
  var anchor = $('skaFiles'); if (anchor) panel.insertBefore(box, anchor); else panel.appendChild(box);
}
function renderFiles(album){
  var box = el('div', { id: 'skaFiles' }); box.appendChild(el('h3', null, 'Files on this device'));
  var r = el('div', { class: 'ska-row' });
  r.appendChild(btn('Download album file', function(){ if (!album) { say('Choose an album first.', true); return; } A.saveCurrent().catch(function(){}).then(function(){ return packAlbum(album); }).then(function(b){ download(b, slug(album.name) + '.sparkalbum'); say('Album file downloaded.'); }); }));
  r.appendChild(btn('Download song file', function(){ var p = PJ(); if (!p) return; A.saveCurrent().catch(function(){}).then(function(){ var bytes = p.exportFile({}); var cur = null; return currentAlbum().then(function(a){ cur = currentSong(a); download(new Blob([bytes]), slug(cur ? cur.title : 'spark-song') + '.sparkproject'); say('Song file downloaded.'); }); }); }));
  r.appendChild(btn('Open album or song file', function(){ fileInput('.sparkalbum,.sparkproject,application/octet-stream', function(buf, name){
    try { var head = new TextDecoder().decode(new Uint8Array(buf).subarray(0, 8));
      if (head === MAGIC) importAlbumFile(buf).then(function(a){ setState({ albumId: a.id, songId: null }); say('Album "' + a.name + '" reopened on this device.'); render(); });
      else importSongFile(buf, name.replace(/\.sparkproject$/i, '')).then(function(x){ setState({ albumId: x.album.id }); say('Song "' + x.song.title + '" added to the album on this device. Press Open to work on it.'); render(); });
    } catch(e){ say('That file is not a Spark album or song file.', true); } }); }));
  box.appendChild(r);
  box.appendChild(el('h3', null, 'Album export'));
  var x = el('div', { class: 'ska-row' });
  x.appendChild(btn('Export this song (mastered .WAV)', function(){ say('Rendering mastered song…'); exportCurrentSong().catch(function(e){ say('Export failed: ' + (e && e.message || e), true); }); }));
  x.appendChild(btn('Export album (numbered .zip)', function(){ exportAlbumStart().catch(function(e){ say('Album export failed: ' + (e && e.message || e), true); }); }));
  if (pendingDownload) x.appendChild(btn('Download album .zip', function(){ download(pendingDownload.blob, pendingDownload.name); }, 'ska-on'));
  else tx('albums', 'readonly', function(st){ return st.get('__exportzip'); }).then(function(z){ if (z && z.data && !pendingDownload && panel && !panel.hidden) { pendingDownload = { blob: z.data instanceof Blob ? z.data : new Blob([z.data], { type: 'application/zip' }), name: z.name }; render(); } }).catch(function(){});
  box.appendChild(x);
  panel.appendChild(box);
}

/* ---------------- start ---------------- */
function boot(){
  style(); placeButtons(); buildPanel(); hookPlayback(); hookRecorderForPunch(); watchNewTakes();
  try { var ps = JSON.parse(LS.getItem('sparkAlbumPunchV1') || 'null'); if (ps) { P.on = !!ps.on; P.inBar = ps.inBar || 2; P.outBar = ps.outBar || 4; } } catch(e){}
  var tries = 0; (function again(){ placeButtons(); hookPlayback(); if ((!$('sdExport') || !$('skaBtn')) && tries++ < 40) setTimeout(again, 500); })();
  setInterval(applyTL, 1000);
  var s = state();
  var k = s.songProjectId || null;
  setTimeout(function(){ loadTL(k).then(function(){ finishFresh(); resumeExport(); }); }, 2500);
  /* keep timeline metadata in step with take renames/removals */
  window.addEventListener('pagehide', function(){ saveTL(); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
