/* ================================================================
   GALA♾️ SPARK ALBUM ENGINE v1.2.0 · Dec 23, 2026 · Trevor's order
   "Double click to edit midi split or loop options" (additive on v1.1.0; v1.1.0 kept in src/v1.1.0/)
   Loads after /spark-album-engine-v1.1.js and /spark-engine-v1/spark-midi-region-v1.2.js.

   - UI-independent API: window.sparkAlbumEngine.midiRegion (split region, split notes, loop options,
     undo/redo, regions list, playback preview). Works per layer and per instrument.
   - Double-click entry: the existing arranger clip menu (#spkClipMenu, opened by double-click or
     double-tap on a MIDI clip) gains SPLIT and LOOP options for that layer / instrument.
   - When a layer's own notes are split or looped from the arranger, those EXISTING notes are copied once
     into the layer's MIDI track (nothing generated) and the layer's own note lists are parked in
     track.sparkAlbumParked so the notes are not played twice. The arranger still draws the parked notes.
   - Split / loop persist in the shared project format (midiTracks[k].splits / regions / loop, parked layer notes).
   - Live playback and export honor loops through the v1.1 scheduler (region module playbackNotes).
   Zero tracking, 0 off-origin requests, human-made music only.
   ================================================================ */
(function (root) {
  'use strict';
  if (root.sparkAlbumEngineV12 && root.sparkAlbumEngineV12.version === '1.2.0') return;
  var VERSION = '1.2.0', DATE = 'Dec 23, 2026', ORDER = "Trevor's order";
  function NS() { return root.SparkEngineV1 || {}; }
  function MR() { return NS().midiRegion; }
  function base() { return root.sparkAlbumEngine || null; }
  function lab() { return root.galaSparkLab || null; }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  var diag = { errors: [], parked: 0, menuAdds: 0, opened: [] };
  function oops(w, e) { diag.errors.push(w + ': ' + (e && e.message || e)); }

  /* ---------------- layer <-> MIDI track ---------------- */
  function layerKeyOf(layerTrack, kind) {
    var V = root.sparkAlbumEngineV11;
    if (kind === 'audio') return V.layerKey(layerTrack);
    return V.trackKey(layerTrack);
  }
  function midiTrackFor(layerTrack, kind, create) {
    var B = base(); if (!B) return null;
    var key = layerKeyOf(layerTrack, kind);
    var mt = B.state.midiTracks[key];
    if (!mt && create) {
      mt = NS().midiEdit.createTrack({ layerId: key, instrument: kind === 'audio' ? (layerTrack.inst || 'Grand Piano') : (layerTrack.role === 'drums' ? 'Spark Kit' : (layerTrack.inst || 'Grand Piano')) });
      mt.layerId = key;
      B.state.midiTracks[key] = mt;
    }
    return mt || null;
  }
  function hasLayerNotes(tr) {
    if (!tr) return false;
    if (tr.role === 'drums' && tr.drums) return MR().layerNotes(tr).length > 0;
    return Array.isArray(tr.events) && tr.events.length > 0;
  }
  /* Copy the layer's existing notes into its MIDI track once, and park the layer's own lists. */
  function adoptLayer(layerTrack, kind) {
    var mt = midiTrackFor(layerTrack, kind, true);
    if (!mt) return null;
    if (kind !== 'audio' && !mt.importedFromLayer && hasLayerNotes(layerTrack) && !(mt.notes && mt.notes.length)) {
      MR().importLayerNotes(mt, layerTrack, kind);
    }
    if (kind !== 'audio' && mt.importedFromLayer && !layerTrack.sparkAlbumParked) park(layerTrack);
    return mt;
  }
  function park(tr) {
    if (tr.sparkAlbumParked) return;
    tr.sparkAlbumParked = { events: Array.isArray(tr.events) ? tr.events : null, drums: tr.drums ? tr.drums : null };
    if (Array.isArray(tr.events)) tr.events = [];
    if (tr.drums) {
      var d = {};
      Object.keys(tr.drums).forEach(function (k) { d[k] = Array.isArray(tr.drums[k]) ? (tr.drums[k].length && typeof tr.drums[k][0] === 'boolean' ? tr.drums[k].map(function () { return false; }) : []) : tr.drums[k]; });
      tr.drums = d;
    }
    diag.parked++;
  }
  function unpark(tr) {
    if (!tr || !tr.sparkAlbumParked) return false;
    if (tr.sparkAlbumParked.events) tr.events = tr.sparkAlbumParked.events;
    if (tr.sparkAlbumParked.drums) tr.drums = tr.sparkAlbumParked.drums;
    tr.sparkAlbumParked = null;
    return true;
  }
  /* Arranger drawing: the arranger builds clips and paints notes from tr.events / tr.drums inside its own
     closure, so parked layers are shown by putting the parked notes back only while the arranger renders. */
  function hookArrangerView() {
    var SD = root.galaSparkDeepSpace;
    if (!SD || typeof SD.renderArrange !== 'function' || SD.__albumV12View) return false;
    var orig = SD.renderArrange;
    SD.renderArrange = function () {
      var parked = allLayerTracks().filter(function (t) { return t.sparkAlbumParked; });
      if (!parked.length) return orig.apply(this, arguments);
      parked.forEach(function (t) { var p = t.sparkAlbumParked; t.sparkAlbumParked = null; t.__p = p; if (p.events) t.events = p.events; if (p.drums) t.drums = p.drums; });
      try { return orig.apply(this, arguments); }
      finally {
        parked.forEach(function (t) { var p = t.__p; delete t.__p; park(t); t.sparkAlbumParked = p; });
      }
    };
    SD.__albumV12View = true;
    return true;
  }

  /* ---------------- public API (UI-independent) ---------------- */
  function resolve(target) {
    /* target: a MIDI track object, a MIDI track key, or { layer, kind } */
    var B = base();
    if (!target) return null;
    if (typeof target === 'string') return B.state.midiTracks[target] || null;
    if (target.format === 'spark-midi-track') return target;
    if (target.layer) return midiTrackFor(target.layer, target.kind || 'jam', true);
    return null;
  }
  function refresh() { try { var SD = root.galaSparkDeepSpace; if (SD && SD.renderArrange) SD.renderArrange(); } catch (e) {} try { lab() && lab().renderTracks && lab().renderTracks(); } catch (e) {} }

  var api = {
    version: VERSION,
    trackFor: function (layerTrack, kind, create) { return midiTrackFor(layerTrack, kind || 'jam', create !== false); },
    adoptLayer: adoptLayer,
    unparkLayer: unpark,
    regions: function (t) { var mt = resolve(t); return mt ? clone(MR().regionsOf(mt)) : []; },
    /* atBeat: playhead or clicked position, in beats */
    splitRegion: function (t, atBeat, opts) { var mt = resolve(t); if (!mt) throw new Error('no MIDI track'); var r = MR().splitRegion(mt, atBeat, opts); refresh(); return r; },
    unsplitRegion: function (t, atBeat) { var mt = resolve(t); return mt ? MR().unsplitRegion(mt, atBeat) : false; },
    splitNotes: function (t, atBeat, noteIds) { var mt = resolve(t); if (!mt) throw new Error('no MIDI track'); var r = MR().splitNotes(mt, atBeat, noteIds); refresh(); return r; },
    setLoop: function (t, o) { var mt = resolve(t); if (!mt) throw new Error('no MIDI track'); var r = MR().setLoop(mt, o); refresh(); return r; },
    clearLoop: function (t) { var mt = resolve(t); return mt ? MR().clearLoop(mt) : false; },
    getLoop: function (t) { var mt = resolve(t); return mt && mt.loop ? clone(mt.loop) : null; },
    playbackNotes: function (t) { var mt = resolve(t); return mt ? clone(MR().playbackNotes(mt)) : []; },
    undo: function (t) { var mt = resolve(t); return mt ? MR().undo(mt) : false; },
    redo: function (t) { var mt = resolve(t); return mt ? MR().redo(mt) : false; },
    /* playhead position in beats, from the published transport step (1 step = 1/4 beat) */
    playheadBeat: function () { var s = root.galaSparkStep; return (typeof s === 'number' && isFinite(s)) ? s / 4 : 0; }
  };

  /* ---------------- persistence: parked layer notes travel with the song ---------------- */
  function allLayerTracks() {
    var L = lab(), out = [];
    if (!L) return out;
    (L.getTracks() || []).forEach(function (t) { out.push(t); });
    try { var S = L.getSONG && L.getSONG(); if (S && S.tracks) S.tracks.forEach(function (t) { out.push(t); }); } catch (e) {}
    return out;
  }
  function captureParked(song) {
    if (!song || !song.project) return;
    var V = root.sparkAlbumEngineV11, parked = {};
    allLayerTracks().forEach(function (t) { if (t.sparkAlbumParked) parked[V.trackKey(t)] = clone(t.sparkAlbumParked); });
    song.project.parkedLayerNotes = parked;
  }
  function restoreParked(song) {
    var V = root.sparkAlbumEngineV11;
    var parked = (song && song.project && song.project.parkedLayerNotes) || {};
    allLayerTracks().forEach(function (t) {
      var k = V.trackKey(t);
      if (parked[k]) {
        if (!t.sparkAlbumParked) { if (Array.isArray(t.events) && t.events.length || hasLayerNotes(t)) park(t); else t.sparkAlbumParked = { events: [], drums: null }; }
        t.sparkAlbumParked = clone(parked[k]);
        if (Array.isArray(t.events)) t.events = [];
      } else if (t.sparkAlbumParked) {
        unpark(t);
      }
    });
  }
  function hookAlbum() {
    var B = base(); if (!B || B.__v12Hooked) return;
    var A = B.album;
    var oc = A.captureCurrent;
    if (typeof oc === 'function') A.captureCurrent = function () { var r = oc.apply(this, arguments); try { var s = currentSong(); captureParked(s); } catch (e) { oops('captureParked', e); } return r; };
    ['save', 'packFile', 'saveSongFile'].forEach(function (n) {
      var o = A[n]; if (typeof o !== 'function') return;
      A[n] = function () { try { captureParked(currentSong()); } catch (e) { oops('captureParked', e); } return o.apply(this, arguments); };
    });
    var osw = A.switchSong;
    if (typeof osw === 'function') A.switchSong = function () {
      var r = osw.apply(this, arguments);
      var done = function (x) { try { restoreParked(currentSong()); refresh(); } catch (e) { oops('restoreParked', e); } return x; };
      return r && typeof r.then === 'function' ? r.then(done) : done(r);
    };
    ['load', 'unpackFile', 'openSongFile'].forEach(function (n) {
      var o = A[n]; if (typeof o !== 'function') return;
      A[n] = function () {
        var r = o.apply(this, arguments);
        var done = function (x) { try { restoreParked(currentSong()); refresh(); } catch (e) { oops('restoreParked', e); } return x; };
        return r && typeof r.then === 'function' ? r.then(done) : done(r);
      };
    });
    B.__v12Hooked = true;
  }
  function currentSong() { var B = base(); var s = B && B.state.albumSession; if (!s) return null; return s.doc.songs.find(function (x) { return x.id === s.doc.activeSongId; }) || s.doc.songs[0] || null; }

  /* ---------------- double-click entry on the existing arranger clip menu ---------------- */
  var lastClip = null, lastXY = null, lastClipKey = null;
  /* MILESTONE 1 (Dec 24, 2026): the arranger re-draws its clips on select, so the pressed clip element can be
     detached by the time the clip menu opens. Remember the clip's row/range key and find the live clip again. */
  function clipKeyOf(c) { return c.getAttribute('data-row') + '|' + c.getAttribute('data-a') + '|' + c.getAttribute('data-b'); }
  function liveClip() {
    if (lastClip && document.body.contains(lastClip)) return lastClip;
    if (!lastClipKey) return null;
    var all = document.querySelectorAll('.clip:not(.ghost)');
    for (var i = 0; i < all.length; i++) { if (clipKeyOf(all[i]) === lastClipKey) return all[i]; }
    return null;
  }
  function rowOf(clip) {
    var key = clip.getAttribute('data-row');
    var SD = arrangerSD();
    if (!SD || !SD.findRow) return null;
    try { return SD.findRow(key); } catch (e) { return null; }
  }
  function arrangerSD() {
    if (root.galaSparkDeepSpace && root.galaSparkDeepSpace.findRow) return root.galaSparkDeepSpace;
    var found = null;
    Object.keys(root).forEach(function (k) { try { var v = root[k]; if (!found && v && typeof v === 'object' && typeof v.findRow === 'function' && typeof v.clipsFor === 'function') found = v; } catch (e) {} });
    return found;
  }
  function clickedBeat(clip) {
    if (!clip || !lastXY) return (+clip.getAttribute('data-a') || 0) / 4;
    var a = +clip.getAttribute('data-a') || 0, b = +clip.getAttribute('data-b') || (a + 16);
    var rc = clip.getBoundingClientRect();
    var f = rc.width > 0 ? Math.max(0, Math.min(1, (lastXY.x - rc.left) / rc.width)) : 0;
    return (a + f * (b - a)) / 4;
  }
  function btnStyle(accent) {
    return 'display:block;width:100%;text-align:left;margin:6px 0;min-height:44px;padding:12px;border-radius:10px;border:1px solid ' + (accent || 'rgba(57,213,232,.45)') + ';background:#10131c;color:#f5eeda;font-size:.98rem;cursor:pointer;font-family:inherit';
  }
  function inputStyle() { return 'width:64px;min-height:44px;margin:0 4px;background:#070b14;color:#f5eeda;border:1px solid rgba(57,213,232,.45);border-radius:8px;font-size:1rem;padding:4px 6px'; }

  function addMenuOptions(menu) {
    if (!menu || menu.querySelector('[data-spark-v12]')) return;
    var clip = liveClip();
    if (!clip) return;
    var row = rowOf(clip);
    if (!row || row.kind === 'audio') return;   /* audio takes are not MIDI regions */
    var wrap = document.createElement('div');
    wrap.setAttribute('data-spark-v12', '1');
    wrap.style.cssText = 'margin-top:6px;border-top:1px solid rgba(201,162,39,.35);padding-top:4px';
    var clickBeat = clickedBeat(clip);
    var clipA = (+clip.getAttribute('data-a') || 0) / 4, clipB = (+clip.getAttribute('data-b') || 16) / 4;

    var split = document.createElement('button');
    split.type = 'button'; split.setAttribute('data-spark-v12-split', 'region');
    split.textContent = '✂️ SPLIT REGION HERE';
    split.style.cssText = btnStyle();
    split.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var mt = adoptLayer(row.tr, row.kind);
      var at = clickBeat;
      var r = MR().splitRegion(mt, at, {});
      menu.remove(); refresh();
      toast(r.ok ? ('✂️ ' + row.name + ' split at beat ' + at.toFixed(2) + ' — ' + r.regions.length + ' regions.') : ('✂️ ' + r.reason));
    });
    var splitN = document.createElement('button');
    splitN.type = 'button'; splitN.setAttribute('data-spark-v12-split', 'notes');
    splitN.textContent = '✂️ SPLIT NOTES AT PLAYHEAD';
    splitN.style.cssText = btnStyle();
    splitN.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var mt = adoptLayer(row.tr, row.kind);
      var at = api.playheadBeat();
      var r = MR().splitNotes(mt, at);
      if (r.notesSplit) MR().splitRegion(mt, at, {});
      menu.remove(); refresh();
      toast('✂️ ' + r.notesSplit + ' note' + (r.notesSplit === 1 ? '' : 's') + ' split at the playhead (beat ' + at.toFixed(2) + ').');
    });
    var loopBtn = document.createElement('button');
    loopBtn.type = 'button'; loopBtn.setAttribute('data-spark-v12-loop', 'toggle');
    loopBtn.textContent = '🔁 LOOP OPTIONS';
    loopBtn.style.cssText = btnStyle('#C9A227');
    var panel = document.createElement('div');
    panel.hidden = true;
    panel.setAttribute('data-spark-v12-loop-panel', '1');
    panel.style.cssText = 'margin:4px 0 6px;padding:6px;border-radius:10px;background:rgba(255,255,255,.04);font-size:.9rem';
    loopBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!panel.hidden) { panel.hidden = true; return; }
      var mt = adoptLayer(row.tr, row.kind);
      var lp = mt.loop || {};
      var reg = MR().regionAt(mt, clickBeat);
      var rs = lp.regionStartBeat != null ? lp.regionStartBeat : (reg ? reg.startBeat : clipA);
      var re = lp.regionEndBeat != null ? lp.regionEndBeat : (reg ? reg.endBeat : clipB);
      var ls = lp.startBeat != null ? lp.startBeat : rs;
      var le = lp.endBeat != null ? lp.endBeat : Math.min(re, rs + 4);
      panel.innerHTML = '';
      var mk = function (label, val, attr) {
        var l = document.createElement('label'); l.style.cssText = 'display:flex;align-items:center;justify-content:space-between;min-height:44px';
        l.textContent = label;
        var i = document.createElement('input'); i.type = 'number'; i.step = '0.25'; i.min = '0'; i.value = String(+val.toFixed(2)); i.setAttribute(attr, '1'); i.style.cssText = inputStyle();
        l.appendChild(i); panel.appendChild(l); return i;
      };
      var iLS = mk('Loop from beat', ls, 'data-loop-start');
      var iLE = mk('Loop to beat', le, 'data-loop-end');
      var iRS = mk('Region from beat', rs, 'data-region-start');
      var iRE = mk('Region to beat', re, 'data-region-end');
      var apply = document.createElement('button'); apply.type = 'button'; apply.textContent = lp.enabled ? '🔁 UPDATE LOOP' : '🔁 LOOP THIS REGION';
      apply.setAttribute('data-spark-v12-loop', 'apply'); apply.style.cssText = btnStyle('#C9A227');
      apply.addEventListener('click', function (e2) {
        e2.stopPropagation();
        MR().setLoop(mt, { enabled: true, startBeat: parseFloat(iLS.value), endBeat: parseFloat(iLE.value), regionStartBeat: parseFloat(iRS.value), regionEndBeat: parseFloat(iRE.value) });
        menu.remove(); refresh();
        toast('🔁 ' + row.name + ' loops beats ' + mt.loop.startBeat + '–' + mt.loop.endBeat + ' across ' + mt.loop.regionStartBeat + '–' + mt.loop.regionEndBeat + '.');
      });
      var off = document.createElement('button'); off.type = 'button'; off.textContent = '⏹ LOOP OFF';
      off.setAttribute('data-spark-v12-loop', 'off'); off.style.cssText = btnStyle();
      off.addEventListener('click', function (e2) { e2.stopPropagation(); MR().clearLoop(mt); menu.remove(); refresh(); toast('⏹ Loop off for ' + row.name + '.'); });
      panel.appendChild(apply); panel.appendChild(off);
      panel.hidden = false;
    });
    wrap.appendChild(split); wrap.appendChild(splitN); wrap.appendChild(loopBtn); wrap.appendChild(panel);
    var close = menu.lastElementChild;
    if (close && /Close/.test(close.textContent || '')) menu.insertBefore(wrap, close); else menu.appendChild(wrap);
    diag.menuAdds++;
  }
  function toast(msg) { try { var SD = arrangerSD(); if (SD && SD.toast) { SD.toast(msg); return; } } catch (e) {} }

  function hookDoubleClick() {
    document.addEventListener('pointerdown', function (e) {
      var c = e.target && e.target.closest ? e.target.closest('.clip') : null;
      if (c && !c.classList.contains('ghost')) { lastClip = c; lastClipKey = clipKeyOf(c); lastXY = { x: e.clientX, y: e.clientY }; }
    }, true);
    document.addEventListener('dblclick', function (e) {
      var c = e.target && e.target.closest ? e.target.closest('.clip') : null;
      if (c && !c.classList.contains('ghost')) { lastClip = c; lastClipKey = clipKeyOf(c); lastXY = { x: e.clientX, y: e.clientY }; }
    }, true);
    var obs = new MutationObserver(function () { var m = document.getElementById('spkClipMenu'); if (m) { try { addMenuOptions(m); } catch (e) { oops('menu', e); } } });
    obs.observe(document.body, { childList: true });
  }

  function boot() {
    if (!base() || !root.sparkAlbumEngineV11 || !MR()) { setTimeout(boot, 50); return; }
    try { hookAlbum(); } catch (e) { oops('hookAlbum', e); }
    try { hookArrangerView(); } catch (e) { oops('view', e); }
    try { hookDoubleClick(); } catch (e) { oops('dblclick', e); }
    var B = base();
    B.midiRegion = api;
    B.version = VERSION; setTimeout(function () { B.version = VERSION; }, 1500);
    root.sparkAlbumEngineV12 = { version: VERSION, date: DATE, order: ORDER, api: api, diag: diag, restoreParked: restoreParked, captureParked: captureParked };
  }
  boot();
})(typeof window !== 'undefined' ? window : globalThis);
