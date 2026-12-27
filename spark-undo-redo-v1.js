/* SPARK UNDO & REDO v1.0.0 · Dec 25, 2026 · HB-99
   Deep Undo / Redo history for Spark Professional.
   - Watches the live song state (jam tracks + clips + MIDI notes + drum grids, audio takes, production layers,
     tempo / key / scale / progression, master EQ, drum kit, mixer values, song loop region, timeline length,
     Drum Pattern Builder steps) and records one history step per meaningful edit.
   - Continuous gestures (fader / knob drags, clip moves & trims, loop drags, slider input) collapse into ONE step.
   - Restores snapshots in place (array identity preserved) and re-attaches live AudioBuffers / blobs by id,
     then re-renders Arranger, Mixer, Play view, Piano Roll and Drum Pattern Builder.
   - Top-bar Undo / Redo buttons (Desktop #sdTop, iPhone #sdHdr), keyboard shortcuts, subtle toast.
   - Zero tracking, zero network. */
(function () {
  'use strict';
  if (window.sparkUndoRedoV1) return;

  var VERSION = '1.0.0';
  var LIMIT = 80;
  var POLL_MS = 160;
  var SETTLE_MS = 320;
  var PAT_KEY = 'sparkDrumPatternV1';

  var undoStack = [];
  var redoStack = [];
  var committed = null;      /* last committed snapshot { json, data } */
  var pendingSince = 0;      /* time of first detected change not yet committed */
  var lastChangeAt = 0;
  var restoring = false;
  var pointerDown = false;
  var userActed = false;
  var lastUserAt = 0;
  var restoredAt = 0;
  var absorbUntil = 0;
  var activeProject = null;
  var baselineUntil = 0;
  var audioBank = new Map(); /* surAudioId -> { buffer, blob, ... } */
  var audioSeq = 0;
  var booted = false;

  function $(id) { return document.getElementById(id); }
  function lab() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function isPhone() { try { return window.matchMedia('(max-width:900px)').matches; } catch (e) { return innerWidth <= 900; } }
  function now() { return Date.now(); }

  /* ---------------- audio reference preservation ---------------- */
  var REF_KEYS = ['buffer', 'blob', 'audioBuffer', 'file', 'wavBlob', 'peaks'];
  function isRef(v) {
    if (!v || typeof v !== 'object') return false;
    if (typeof AudioBuffer !== 'undefined' && v instanceof AudioBuffer) return true;
    if (typeof Blob !== 'undefined' && v instanceof Blob) return true;
    if (typeof ArrayBuffer !== 'undefined' && v instanceof ArrayBuffer) return true;
    if (typeof AudioNode !== 'undefined' && v instanceof AudioNode) return true;
    return false;
  }
  function tagAudioObjects(list) {
    if (!Array.isArray(list)) return;
    list.forEach(function (o) {
      if (!o || typeof o !== 'object') return;
      var hasRef = REF_KEYS.some(function (k) { return isRef(o[k]); });
      if (!hasRef && !o.surAudioId) return;
      if (!o.surAudioId) {
        try { Object.defineProperty(o, 'surAudioId', { value: 'sur' + (++audioSeq) + '_' + now().toString(36), enumerable: true, writable: true, configurable: true }); }
        catch (e) { o.surAudioId = 'sur' + (++audioSeq); }
      }
      var rec = audioBank.get(o.surAudioId) || {};
      REF_KEYS.forEach(function (k) { if (isRef(o[k])) rec[k] = o[k]; });
      audioBank.set(o.surAudioId, rec);
    });
  }
  function reattachAudio(list) {
    if (!Array.isArray(list)) return;
    list.forEach(function (o) {
      if (!o || typeof o !== 'object' || !o.surAudioId) return;
      var rec = audioBank.get(o.surAudioId);
      if (!rec) return;
      REF_KEYS.forEach(function (k) {
        if (rec[k] && !isRef(o[k])) o[k] = rec[k];
      });
      /* JSON turns a dropped AudioBuffer into nothing; remove stray plain-object copies */
      REF_KEYS.forEach(function (k) {
        if (o[k] && typeof o[k] === 'object' && !isRef(o[k]) && !(Array.isArray(o[k])) && k !== 'peaks') {
          if (rec[k]) o[k] = rec[k]; else delete o[k];
        }
      });
    });
  }
  function allAudioHolders() {
    var L = lab(), out = [];
    try { if (L && L.getAudioLayers) out = out.concat(L.getAudioLayers() || []); } catch (e) {}
    try { if (L && L.getTracks) out = out.concat(L.getTracks() || []); } catch (e) {}
    try { var S = L && L.getSONG && L.getSONG(); if (S && Array.isArray(S.tracks)) out = out.concat(S.tracks); } catch (e) {}
    return out;
  }

  function safeClone(v) {
    try {
      return JSON.parse(JSON.stringify(v, function (k, val) { return isRef(val) ? undefined : val; }));
    } catch (e) { return null; }
  }

  /* ---------------- snapshot ---------------- */
  function patternState() {
    try {
      var pb = window.sparkDrumPatternBuilderV1;
      if (pb && typeof pb.state === 'function') {
        var s = pb.state();
        return { len: s.len, swing: s.swing, preset: s.preset, steps: s.steps, mute: s.mute, reps: s.reps, pitch: s.pitch };
      }
    } catch (e) {}
    return null;
  }
  function capture() {
    var L = lab();
    if (!L || typeof L.getTracks !== 'function') return null;
    tagAudioObjects(allAudioHolders());
    var d = {};
    try { d.tracks = safeClone(L.getTracks()) || []; } catch (e) { d.tracks = []; }
    try { d.audio = L.getAudioLayers ? (safeClone(L.getAudioLayers()) || []) : []; } catch (e) { d.audio = []; }
    try {
      var S = L.getSONG && L.getSONG();
      d.prod = (S && S.layersLoaded && Array.isArray(S.tracks)) ? safeClone({ tracks: S.tracks, totalSteps: S.totalSteps, sections: S.sections }) : null;
    } catch (e) { d.prod = null; }
    try { d.P = safeClone(L.getP()); } catch (e) { d.P = null; }
    try { d.meq = L.getMEQ ? safeClone(L.getMEQ()) : null; } catch (e) { d.meq = null; }
    try { d.kit = L.getDrumKit ? L.getDrumKit() : null; } catch (e) { d.kit = null; }
    try { var lr = window.sparkSongLoopRegionV1; if (lr && lr.get) { var g = lr.get(); d.loop = { on: !!g.on, a: g.startBar, b: g.endBar }; } } catch (e) {}
    try { d.bars = localStorage.getItem('sparkArrangerTimelineBarsV1'); } catch (e) {}
    try { d.meter = AG() && AG().getState ? AG().getState().meter : null; } catch (e) {}
    try { var sd = SD(); d.masterPan = sd && sd.masterPan != null ? sd.masterPan : null; } catch (e) {}
    d.pattern = patternState();
    var json;
    try { json = JSON.stringify(d); } catch (e) { return null; }
    return { json: json, data: d };
  }

  function labelFor(a, b) {
    /* describe the edit that turned snapshot a into snapshot b */
    try {
      var A = a.data, B = b.data;
      if (A.tracks.length !== B.tracks.length || (A.audio || []).length !== (B.audio || []).length) {
        var na = A.tracks.length + (A.audio || []).length, nb = B.tracks.length + (B.audio || []).length;
        return nb > na ? 'Add track' : 'Delete track';
      }
      if (A.P && B.P) {
        if (A.P.tempo !== B.P.tempo) return 'Tempo';
        if (A.P.key !== B.P.key || A.P.scale !== B.P.scale) return 'Key';
      }
      var ca = 0, cb = 0;
      A.tracks.forEach(function (t) { ca += (t.sdClips || []).length; });
      B.tracks.forEach(function (t) { cb += (t.sdClips || []).length; });
      (A.audio || []).forEach(function (t) { ca += (t.sdClips || []).length; });
      (B.audio || []).forEach(function (t) { cb += (t.sdClips || []).length; });
      if (ca !== cb) return cb > ca ? 'Add clip' : 'Delete clip';
      if (JSON.stringify(A.loop) !== JSON.stringify(B.loop)) return 'Song loop';
      if (JSON.stringify(A.pattern) !== JSON.stringify(B.pattern) && JSON.stringify(A.tracks) === JSON.stringify(B.tracks)) return 'Pattern step';
      var ma = A.tracks.map(function (t) { return [t.vol, t.pan, t.sdPan, t.mute, t.solo, t.eq, t.fx, t.mfx]; });
      var mb = B.tracks.map(function (t) { return [t.vol, t.pan, t.sdPan, t.mute, t.solo, t.eq, t.fx, t.mfx]; });
      if (JSON.stringify(ma) !== JSON.stringify(mb)) return 'Mixer';
      var ia = A.tracks.map(function (t) { return [t.inst, t.kit, t.name]; }).join('|');
      var ib = B.tracks.map(function (t) { return [t.inst, t.kit, t.name]; }).join('|');
      if (ia !== ib) return 'Track change';
      return 'Edit';
    } catch (e) { return 'Edit'; }
  }

  /* ---------------- history bookkeeping ---------------- */
  function projectId() {
    try { return window.sparkProjectsV1 && window.sparkProjectsV1.getActiveId ? window.sparkProjectsV1.getActiveId() : null; } catch (e) { return null; }
  }
  function resetHistory(snap) {
    undoStack.length = 0;
    redoStack.length = 0;
    committed = snap || capture();
    pendingSince = 0;
    syncButtons();
  }

  function commitIfSettled(force) {
    if (restoring || !committed) return;
    var pid = projectId();
    if (activeProject !== null && pid !== null && pid !== activeProject) {
      activeProject = pid;
      baselineUntil = now() + 1800;
      resetHistory(capture());
      return;
    }
    if (baselineUntil && now() < baselineUntil) {
      var settling = capture();
      if (settling) committed = settling;
      undoStack.length = 0; redoStack.length = 0;
      syncButtons();
      return;
    }
    if (activeProject === null && pid !== null) activeProject = pid;

    var cur = capture();
    if (!cur) return;
    if (cur.json === committed.json) { pendingSince = 0; return; }
    var t = now();
    if (!pendingSince) pendingSince = t;
    lastChangeAt = lastChangeAt || t;
    if (!userActed) { committed = cur; pendingSince = 0; return; } /* startup settling is the baseline */
    if (absorbUntil && now() < absorbUntil && lastUserAt <= restoredAt) { committed = cur; pendingSince = 0; return; } /* engine normalization right after a restore is not a new edit */
    if (!force && (pointerDown || t - lastSeenChange < SETTLE_MS)) return;
    pushStep(committed, cur);
    committed = cur;
    pendingSince = 0;
  }
  var lastSeenChange = 0;
  var lastSeenJson = null;

  function pushStep(before, after) {
    if (!before || !after || before.json === after.json) return;
    before.label = labelFor(before, after);
    undoStack.push(before);
    if (undoStack.length > LIMIT) undoStack.shift();
    redoStack.length = 0;
    syncButtons();
  }

  function tick() {
    if (restoring) return;
    try {
      var cur = capture();
      if (!cur) return;
      if (!committed) { committed = cur; lastSeenJson = cur.json; activeProject = projectId(); syncButtons(); return; }
      if (cur.json !== lastSeenJson) { lastSeenJson = cur.json; lastSeenChange = now(); }
      commitIfSettled(false);
    } catch (e) {}
  }

  /* ---------------- restore ---------------- */
  function replaceInPlace(live, incoming) {
    if (!Array.isArray(live) || !Array.isArray(incoming)) return;
    live.length = 0;
    incoming.forEach(function (x) { live.push(x); });
  }
  function restorePattern(p) {
    if (!p) return;
    var pb = window.sparkDrumPatternBuilderV1;
    if (!pb || typeof pb.state !== 'function') return;
    var cur;
    try { cur = pb.state(); } catch (e) { return; }
    if (!cur || !Array.isArray(p.steps)) return;
    if (p.len && cur.len !== p.len) {
      var lb = document.querySelector('.sdpb [data-len="' + p.len + '"], .sdpb-len[data-len="' + p.len + '"]');
      if (lb) { try { lb.click(); } catch (e) {} try { cur = pb.state(); } catch (e) {} }
    }
    var hosts = document.querySelectorAll('.sdpb-step');
    if (!hosts.length) {
      try { pb.sync && pb.sync(); } catch (e) {}
    }
    for (var l = 0; l < p.steps.length; l++) {
      for (var s = 0; s < (p.steps[l] || []).length; s++) {
        var want = p.steps[l][s] | 0;
        for (var guard = 0; guard < 3; guard++) {
          var st = pb.state();
          var have = st.steps && st.steps[l] ? (st.steps[l][s] | 0) : 0;
          if (have === want) break;
          var cell = document.querySelector('.sdpb-step[data-lane="' + l + '"][data-step="' + s + '"]');
          if (!cell) break;
          try {
            var r = cell.getBoundingClientRect();
            var opts = { bubbles: true, cancelable: true, pointerId: 99, clientX: r.left + 2, clientY: r.top + 2, isPrimary: true };
            cell.dispatchEvent(new PointerEvent('pointerdown', opts));
            cell.dispatchEvent(new PointerEvent('pointerup', opts));
          } catch (e) { break; }
        }
      }
    }
    /* reps / pitch / swing / mutes live in the saved pattern; sync them through storage + reload of state is not exposed,
       so copy them into the persisted pattern for the next open if the builder exposes nothing else */
  }

  function restore(snap) {
    if (!snap || !snap.data) return false;
    var L = lab(), sd = SD(), ag = AG();
    if (!L) return false;
    restoring = true;
    try {
      var d = snap.data;
      tagAudioObjects(allAudioHolders());

      if (Array.isArray(d.tracks) && L.getTracks) {
        var live = L.getTracks();
        var inc = safeClone(d.tracks) || [];
        reattachAudio(inc);
        inc.forEach(function (t) {
          try { if (L.eqOf) L.eqOf(t); } catch (e) {}
          try { if (L.fxOf) L.fxOf(t); } catch (e) {}
        });
        replaceInPlace(live, inc);
      }
      if (Array.isArray(d.audio) && L.getAudioLayers) {
        var la = L.getAudioLayers();
        var ia = safeClone(d.audio) || [];
        reattachAudio(ia);
        /* keep any take whose audio could not be recovered from being silently broken: drop only if never had audio */
        replaceInPlace(la, ia);
        try { if (L.renderTracks) L.renderTracks(); } catch (e) {}
      }
      try {
        var S = L.getSONG && L.getSONG();
        if (S) {
          if (d.prod && Array.isArray(d.prod.tracks)) {
            var pt = safeClone(d.prod.tracks) || [];
            reattachAudio(pt);
            if (Array.isArray(S.tracks)) replaceInPlace(S.tracks, pt); else S.tracks = pt;
            S.totalSteps = d.prod.totalSteps || S.totalSteps || 128;
            S.sections = safeClone(d.prod.sections || []) || [];
            S.layersLoaded = true;
          } else if (S.layersLoaded && !d.prod) {
            if (Array.isArray(S.tracks)) S.tracks.length = 0;
            S.layersLoaded = false;
          }
        }
      } catch (e) {}
      if (d.P && L.getP) {
        var P = L.getP();
        if (P) {
          var keyChanged = P.key !== d.P.key || P.scale !== d.P.scale;
          P.key = d.P.key; P.scale = d.P.scale; P.prog = d.P.prog;
          if (d.P.tempo != null) P.tempo = d.P.tempo;
          var setVal = function (id, v) { var el = $(id); if (el && v != null) el.value = v; };
          setVal('keySel', String(P.key)); setVal('scaleSel', String(P.scale)); setVal('progSel', String(P.prog));
          setVal('tempo', String(P.tempo)); setVal('sdTempo', String(P.tempo)); setVal('sdTempoP', String(P.tempo));
          ['sdTempo', 'sdTempoP', 'tempo'].forEach(function (id) { var el = $(id); if (el) { try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} } });
          if (keyChanged) {
            try { if (window.SparkKeys && SparkKeys.setSongKey) SparkKeys.setSongKey(P.key, P.scale === 'Major' ? 'major' : 'minor'); } catch (e) {}
          }
        }
      }
      try { if (d.meq && L.setMEQ) { L.setMEQ(safeClone(d.meq)); if (L.applyMaster) L.applyMaster(); } } catch (e) {}
      try { if (d.kit && L.setDrumKit && L.getDrumKit && L.getDrumKit() !== d.kit) L.setDrumKit(d.kit); } catch (e) {}
      try {
        if (d.masterPan != null && sd && sd.setMasterPan && sd.masterPan !== d.masterPan) sd.setMasterPan(d.masterPan);
      } catch (e) {}
      try { if (d.meter && ag && ag.setMeter && ag.getState && ag.getState().meter !== d.meter) ag.setMeter(d.meter); } catch (e) {}
      try {
        var lr = window.sparkSongLoopRegionV1;
        if (lr && d.loop) {
          var g = lr.get();
          if (g.startBar !== d.loop.a || g.endBar !== d.loop.b) lr.setRegion(d.loop.a, d.loop.b);
          if (!!g.on !== !!d.loop.on) lr.setOn(!!d.loop.on);
        }
      } catch (e) {}
      try { restorePattern(d.pattern); } catch (e) {}

      /* selection sanity: drop a selected clip that no longer exists */
      try {
        if (ag && ag.getState) {
          var st = ag.getState();
          if (st.selectedClipId) {
            var found = false;
            (sd && sd.rows ? sd.rows() : []).forEach(function (r) { (r.tr && r.tr.sdClips || []).forEach(function (c) { if (c.id === st.selectedClipId) found = true; }); });
            if (!found && ag.selectLayer && st.selectedRowKey) { try { ag.selectLayer(st.selectedRowKey, { clearClip: true, silent: true }); } catch (e) {} }
          }
        }
      } catch (e) {}

      rerender();
      try { if (L.saveProj) L.saveProj(); } catch (e) {}
    } finally {
      restoring = false;
    }
    committed = capture() || snap;
    restoredAt = now();
    absorbUntil = restoredAt + 1500;
    lastSeenJson = committed.json;
    pendingSince = 0;
    syncButtons();
    return true;
  }

  function rerender() {
    var L = lab(), sd = SD();
    try { if (L && L.renderTracks) L.renderTracks(); } catch (e) {}
    try { if (L && L.renderProdLayers) L.renderProdLayers(); } catch (e) {}
    try { if (L && L.refreshSongWindow) L.refreshSongWindow(); } catch (e) {}
    try { if (sd && sd.renderArrange) sd.renderArrange(); } catch (e) {}
    try { if (sd && sd.renderMixer) sd.renderMixer(); } catch (e) {}
    try { if (sd && sd.renderPads) sd.renderPads(); } catch (e) {}
    try { if (sd && sd.renderLoop) sd.renderLoop(); } catch (e) {}
    try { if (sd && sd.refresh) sd.refresh(); } catch (e) {}
    try { if (sd && sd.syncToggles) sd.syncToggles(); } catch (e) {}
    try { var me = window.sparkMidiEditorV1; if (me && me.refresh) me.refresh(); else if (me && me.render) me.render(); } catch (e) {}
    try { var pb = window.sparkDrumPatternBuilderV1; if (pb && pb.sync) pb.sync(); } catch (e) {}
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('spark:history-restored')); } catch (e) {}
  }

  function flushPending() {
    /* fold any not-yet-committed change into history before undo/redo */
    if (restoring || !committed) return;
    var cur = capture();
    if (!cur || cur.json === committed.json) return;
    var pid = projectId();
    if (activeProject !== null && pid !== null && pid !== activeProject) { activeProject = pid; baselineUntil = now() + 1800; resetHistory(cur); return; }
    if (baselineUntil && now() < baselineUntil) { committed = cur; undoStack.length = 0; redoStack.length = 0; return; }
    if (!userActed) { committed = cur; return; }
    if (absorbUntil && now() < absorbUntil && lastUserAt <= restoredAt) { committed = cur; return; }
    pushStep(committed, cur);
    committed = cur;
    pendingSince = 0;
  }

  function undo() {
    userActed = true;
    flushPending();
    if (!undoStack.length) { toast('Nothing to undo'); syncButtons(); return false; }
    var target = undoStack.pop();
    redoStack.push(committed);
    if (redoStack.length > LIMIT) redoStack.shift();
    restore(target);
    /* restoring may normalize (e.g. regenerate clip ids); keep the stored target aligned with reality */
    toast('↶ Undone' + (target.label ? ': ' + target.label : ''));
    syncButtons();
    return true;
  }
  function redo() {
    userActed = true;
    flushPending();
    if (!redoStack.length) { toast('Nothing to redo'); syncButtons(); return false; }
    var target = redoStack.pop();
    var back = committed;
    back.label = labelFor(committed, target);
    undoStack.push(back);
    if (undoStack.length > LIMIT) undoStack.shift();
    restore(target);
    toast('↷ Redone' + (back.label ? ': ' + back.label : ''));
    syncButtons();
    return true;
  }

  /* ---------------- toast ---------------- */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'surToast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('sur-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('sur-show'); }, 1400);
  }

  /* ---------------- UI ---------------- */
  var UNDO_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>';
  var REDO_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13"/></svg>';
  var isMac = false;
  try { isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || '') || /Mac OS X/.test(navigator.userAgent || ''); } catch (e) {}
  var UNDO_LABEL = 'Undo (' + (isMac ? '⌘Z' : 'Ctrl+Z') + ')';
  var REDO_LABEL = 'Redo (' + (isMac ? '⇧⌘Z' : 'Ctrl+Shift+Z') + ')';

  function mkBtn(id, kind) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'sur-btn sur-' + kind;
    b.innerHTML = kind === 'undo' ? UNDO_SVG : REDO_SVG;
    var lab0 = kind === 'undo' ? UNDO_LABEL : REDO_LABEL;
    b.setAttribute('aria-label', lab0);
    b.title = lab0;
    b.disabled = true;
    b.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (kind === 'undo') undo(); else redo();
    });
    return b;
  }
  function placeButtons() {
    var top = $('sdTop');
    if (top && !$('surUndo')) {
      var g = document.createElement('div');
      g.className = 'sur-group';
      g.id = 'surGroup';
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', 'Undo and redo');
      g.appendChild(mkBtn('surUndo', 'undo'));
      g.appendChild(mkBtn('surRedo', 'redo'));
      var anchor = $('sprojOpenBtn');
      if (anchor && anchor.parentNode === top) top.insertBefore(g, anchor);
      else top.insertBefore(g, $('sdExport') && $('sdExport').parentNode === top ? $('sdExport') : null);
    }
    var hdr = $('sdHdr');
    if (hdr && !$('surUndoP')) {
      var gp = document.createElement('div');
      gp.className = 'sur-group sur-group-phone';
      gp.id = 'surGroupP';
      gp.setAttribute('role', 'group');
      gp.setAttribute('aria-label', 'Undo and redo');
      gp.appendChild(mkBtn('surUndoP', 'undo'));
      gp.appendChild(mkBtn('surRedoP', 'redo'));
      document.body.appendChild(gp);
      gp.classList.add('sur-fixed-phone');
      /* phone: the header is full, so the pair is pinned to the right edge of the always-visible tools row under the header */
    }
    syncButtons();
  }

  var LEGACY_UNDO = ['sdUndo', 'sdUndoP', 'sdgUndo', 'sdgUndoP'];
  var LEGACY_REDO = ['sdRedo', 'sdRedoP'];
  function syncButtons() {
    var canU = undoStack.length > 0, canR = redoStack.length > 0;
    if (!canU && committed && userActed) {
      try { var c = capture(); if (c && c.json !== committed.json) canU = true; } catch (e) {}
    }
    ['surUndo', 'surUndoP'].forEach(function (id) { var b = $(id); if (b) { b.disabled = !canU; b.setAttribute('aria-disabled', String(!canU)); } });
    ['surRedo', 'surRedoP'].forEach(function (id) { var b = $(id); if (b) { b.disabled = !canR; b.setAttribute('aria-disabled', String(!canR)); } });
    LEGACY_UNDO.forEach(function (id) { var b = $(id); if (b) { b.classList.toggle('sp2-dim', !canU); b.classList.toggle('sur-legacy-off', !canU); if (b.disabled && canU) b.disabled = false; } });
    LEGACY_REDO.forEach(function (id) { var b = $(id); if (b) { b.classList.toggle('sp2-dim', !canR); b.classList.toggle('sur-legacy-off', !canR); } });
  }

  /* Route the older toolbar Undo / Redo buttons through this engine so every button shares one history. */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!t || !t.id) return;
    if (LEGACY_UNDO.indexOf(t.id) >= 0) { e.preventDefault(); e.stopImmediatePropagation(); undo(); }
    else if (LEGACY_REDO.indexOf(t.id) >= 0) { e.preventDefault(); e.stopImmediatePropagation(); redo(); }
  }, true);

  function typing(t) {
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    if (tag === 'input') {
      var type = (t.getAttribute('type') || 'text').toLowerCase();
      if (/^(range|checkbox|radio|button|submit|color)$/.test(type)) return false;
      return true;
    }
    return tag === 'textarea' || tag === 'select' || !!t.isContentEditable;
  }
  window.addEventListener('keydown', function (e) {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    var k = (e.key || '').toLowerCase();
    var isUndo = k === 'z' && !e.shiftKey;
    var isRedo = (k === 'z' && e.shiftKey) || (k === 'y' && e.ctrlKey && !e.metaKey);
    if (!isUndo && !isRedo) return;
    if (typing(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (isUndo) undo(); else redo();
  }, true);

  function markUser(e) {
    if (e && e.target && e.target.closest && e.target.closest('.sur-btn')) return;
    userActed = true;
    lastUserAt = now();
  }
  window.addEventListener('pointerdown', function (e) { pointerDown = true; markUser(e); }, true);
  window.addEventListener('pointerup', function () { pointerDown = false; lastSeenChange = now(); }, true);
  window.addEventListener('pointercancel', function () { pointerDown = false; lastSeenChange = now(); }, true);
  window.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if ((e.metaKey || e.ctrlKey) && (k === 'z' || k === 'y')) return;
    markUser(e);
  }, true);
  window.addEventListener('input', function (e) { markUser(e); }, true);
  window.addEventListener('change', function (e) { markUser(e); }, true);

  /* ---------------- styles ---------------- */
  function injectCSS() {
    if ($('surCSS')) return;
    var s = document.createElement('style');
    s.id = 'surCSS';
    s.textContent = [
      '.sur-group{display:inline-flex;align-items:center;gap:4px;flex:none}',
      '.sur-btn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;min-width:44px;min-height:44px;padding:0;border-radius:12px;border:1px solid rgba(212,175,55,.75);background:linear-gradient(180deg,#1d2233,#11141f);color:#FFD968;cursor:pointer;box-shadow:0 0 0 1px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.06);transition:background .15s,border-color .15s,color .15s,transform .08s;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
      '.sur-btn svg{width:22px;height:22px;display:block;pointer-events:none}',
      '.sur-btn:hover:not(:disabled){background:linear-gradient(180deg,#2a3147,#171b29);border-color:#FFE58A;color:#FFF1B8}',
      '.sur-btn:active:not(:disabled){transform:translateY(1px)}',
      '.sur-btn:focus-visible{outline:2px solid #8DEBFA;outline-offset:2px}',
      '.sur-btn:disabled{opacity:.38;cursor:default;border-color:rgba(212,175,55,.28);color:#9a8a55;box-shadow:none}',
      '#surToast{position:fixed;left:50%;top:72px;transform:translate(-50%,-6px);z-index:2147483000;padding:8px 14px;border-radius:999px;background:rgba(12,16,28,.94);border:1px solid rgba(212,175,55,.7);color:#FFE9A8;font:700 13px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.01em;pointer-events:none;opacity:0;transition:opacity .18s,transform .18s;box-shadow:0 6px 20px rgba(0,0,0,.45);white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}',
      '#surToast.sur-show{opacity:1;transform:translate(-50%,0)}',
      '@media (prefers-reduced-motion:reduce){.sur-btn,#surToast{transition:none!important}.sur-btn:active:not(:disabled){transform:none}}',
      /* Desktop: keep the top bar on one line without horizontal overflow */
      '@media (min-width:901px){',
      ' #sdTop{gap:2px!important;padding-left:8px!important;padding-right:6px!important}',
      ' #sdTop .sur-group{margin:0}',
      ' #sdTop #sprojOpenBtn{max-width:none;padding-left:10px!important;padding-right:10px!important;min-width:44px;justify-content:center}',
      ' #sdTop #sprojOpenBtn .sproj-name{display:none!important}',
      ' #sdTop #sdExport{padding-left:8px!important;padding-right:8px!important}',
      ' #sdTop .sp2-topctl .sp2-seg button{padding-left:7px!important;padding-right:7px!important}',
      ' #sdTop #sdTempoHud, #sdTop .hud{padding-left:10px!important;padding-right:10px!important}',
      '}',
      /* iPhone: the header is already full, so the pair is pinned to the right edge of the',
         always-visible tools row directly beneath the header (Arrange, Play, Mixer, Pads). */
      '.sur-group-phone{position:absolute;right:4px;top:50%;transform:translateY(-50%);z-index:6;gap:4px;padding:2px 0 2px 12px;background:linear-gradient(90deg,rgba(8,11,22,0),rgba(8,11,22,.97) 14px)}',
      '.sur-fixed-phone{position:fixed;right:4px;top:60px;transform:none;z-index:2147482000;padding:3px 2px 3px 10px;border-radius:14px;background:linear-gradient(90deg,rgba(8,11,22,0),rgba(8,11,22,.92) 12px)}',
      '@media (min-width:901px){ .sur-fixed-phone{display:none!important} }',
      '@media (max-width:900px){ #surGroup{display:none!important} }',
      '@media (max-width:900px){ #sdPhoneTools{position:relative;padding-right:100px!important;scroll-padding-right:100px} #surToast{top:118px} }',
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ---------------- boot ---------------- */
  function boot() {
    if (booted) return;
    booted = true;
    injectCSS();
    placeButtons();
    setInterval(function () { if (window.galaSparkPlaying) return; placeButtons(); tick(); syncButtons(); }, POLL_MS);
    setTimeout(function () { committed = capture(); lastSeenJson = committed && committed.json; activeProject = projectId(); syncButtons(); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.sparkUndoRedoV1 = {
    version: VERSION,
    undo: undo,
    redo: redo,
    canUndo: function () { return undoStack.length > 0; },
    canRedo: function () { return redoStack.length > 0; },
    depth: function () { return { undo: undoStack.length, redo: redoStack.length }; },
    snapshot: function () { var c = capture(); return c ? c.data : null; },
    reset: function () { resetHistory(capture()); },
    labels: function () { return undoStack.map(function (s) { return s.label || 'Edit'; }); }
  };
})();
