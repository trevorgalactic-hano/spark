/* ============================================================================
   GALA♾️ SPARK CONTINUOUS ARRANGER & METRIC SNAP-TO-GRID v1.0.0 · Dec 24, 2026
   Trevor's orders:
   1. No more fixed 4-section blocks — continuous DAW timeline (32+ bars, auto-
      expanding, horizontal scroll & zoom).
   2. Variable-length MIDI and Audio clips of any length (startBeat, durationBeats),
      with drag-move (horizontal + compatible track), left/right drag-resize
      handles (desktop mouse + iPhone touch), create/split/duplicate/delete + Undo,
      and visual MIDI note / audio waveform previews + length badges.
   3. Accurate Metric Snap-to-Grid in active Time Signature (4/4, 3/4, 6/8, 2/4,
      5/4) with Snap ON/OFF toggle + Grid selector (Bar, 1/2, 1/4 Beat, 1/8, 1/16,
      Free). Bar ruler & vertical lane grid lines update immediately per meter.
   4. Always-highlighted Selected Layer that live MIDI & audio recording target,
      2-way synced with the active playable instrument, enforcing strictly ONE
      instrument player visible at a time bound to the selected layer.
   Zero tracking, 44px+ touch targets, prefers-reduced-motion respected.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkArrangerGridV1) return;

  var MIN_BARS = 32;
  var MAX_BARS = 512; /* album-length songs: timeline can grow to 512 bars */
  var GROW_BARS = 8;
  var MIN_CLIP_BEATS = 0.25;
  var UNDO_LIMIT = 40;

  var METERS = {
    '4/4': { num: 4, den: 4, unit: 1,   beatsPerBar: 4, ticksPerBar: 4, accentTick: -1, label: '4/4' },
    '3/4': { num: 3, den: 4, unit: 1,   beatsPerBar: 3, ticksPerBar: 3, accentTick: -1, label: '3/4' },
    '6/8': { num: 6, den: 8, unit: 0.5, beatsPerBar: 3, ticksPerBar: 6, accentTick: 3,  label: '6/8' },
    '2/4': { num: 2, den: 4, unit: 1,   beatsPerBar: 2, ticksPerBar: 2, accentTick: -1, label: '2/4' },
    '5/4': { num: 5, den: 4, unit: 1,   beatsPerBar: 5, ticksPerBar: 5, accentTick: -1, label: '5/4' }
  };

  var GRID_OPTS = [
    { id: 'bar',  label: 'Bar' },
    { id: '1/2',  label: '1/2' },
    { id: '1/4',  label: '1/4 (Beat)' },
    { id: '1/8',  label: '1/8' },
    { id: '1/16', label: '1/16' },
    { id: 'off',  label: 'Free (Off)' }
  ];

  var STATE = {
    version: '1.0.0',
    meterKey: '4/4',
    meter: METERS['4/4'],
    snapOn: true,
    grid: '1/4',
    selectedRowKey: null,
    selectedClipId: null,
    cursorBeat: 0,
    undoStack: [],
    activePlayerMode: 'keys',
    syncingInst: false,
    playing: false,
    playBeat: 0,
    playNextBeat: 0,
    playNextAudioT: 0,
    playTimer: null,
    playRaf: 0,
    activeAudioSources: [],
    lastTapLane: null,
    lastTapTime: 0,
    lastTapBeat: 0
  };

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function LAB() { return window.galaSparkLab || null; }
  function BRIDGE() { return window.galaSparkAlbumBridgeV11 || null; }
  function isPhone() { return window.matchMedia('(max-width:900px)').matches; }
  function uid(p) { return (p || 'clip') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg, ms) {
    var sd = SD();
    if (sd && typeof sd.toast === 'function') sd.toast(msg, ms || 2400);
  }
  function getTempo() {
    var sd = SD();
    var t = (sd && typeof sd.tempo === 'function') ? +sd.tempo() : 112;
    return (isFinite(t) && t >= 40 && t <= 240) ? t : 112;
  }
  function beatSec() { return 60 / getTempo(); }

  /* ======================== METER & SNAP MATH ======================== */
  function getMeter() { return STATE.meter || METERS['4/4']; }

  function getGridBeats() {
    if (!STATE.snapOn || STATE.grid === 'off') return 0;
    var m = getMeter();
    switch (STATE.grid) {
      case 'bar':  return m.beatsPerBar;
      case '1/2':  return m.beatsPerBar / 2;
      case '1/4':  return m.unit;
      case '1/8':  return 0.5;
      case '1/16': return 0.25;
      default:     return m.unit;
    }
  }

  function snapBeat(beat, mode) {
    var b = Math.max(0, isFinite(+beat) ? +beat : 0);
    var g = getGridBeats();
    if (!g || g <= 0) return round3(b);
    var fn = mode === 'floor' ? Math.floor : (mode === 'ceil' ? Math.ceil : Math.round);
    return Math.max(0, round3(fn(b / g) * g));
  }

  function snapDuration(dur) {
    var g = getGridBeats();
    var minD = g > 0 ? Math.min(g, MIN_CLIP_BEATS) : MIN_CLIP_BEATS;
    var d = Math.max(minD, isFinite(+dur) ? +dur : minD);
    if (!g || g <= 0) return Math.max(MIN_CLIP_BEATS, round3(d));
    var snapped = Math.round(d / g) * g;
    if (snapped < g) snapped = g;
    return Math.max(MIN_CLIP_BEATS, round3(snapped));
  }

  function pxPerBeat() {
    var sd = SD();
    var ppb = (sd && sd.ppb) ? sd.ppb : 72;
    return ppb / getMeter().beatsPerBar;
  }

  function beatToPx(beat) { return beat * pxPerBeat(); }
  function pxToBeat(px) { return Math.max(0, px / pxPerBeat()); }

  function formatLengthBadge(durationBeats) {
    var m = getMeter();
    var bars = durationBeats / m.beatsPerBar;
    if (bars >= 1 - 1e-4) {
      var rBars = Math.round(bars * 100) / 100;
      if (Math.abs(rBars - Math.round(rBars)) < 0.01) {
        var ib = Math.round(rBars);
        return ib + (ib === 1 ? ' bar' : ' bars');
      }
      if (Math.abs(rBars * 2 - Math.round(rBars * 2)) < 0.02) {
        return (Math.round(rBars * 2) / 2) + ' bars';
      }
      return rBars.toFixed(2).replace(/0$/, '') + ' bars';
    }
    var dispBeats = durationBeats / m.unit;
    var rB = Math.round(dispBeats * 100) / 100;
    var unitWord = m.den === 8 ? (rB === 1 ? '8th' : '8ths') : (rB === 1 ? 'beat' : 'beats');
    return rB + ' ' + unitWord;
  }

  function formatPosBBT(beat) {
    var m = getMeter();
    var b = Math.max(0, beat || 0);
    var bar = Math.floor(b / m.beatsPerBar + 1e-6) + 1;
    var inBar = b - (bar - 1) * m.beatsPerBar;
    var beatInBar = Math.floor(inBar / m.unit + 1e-6) + 1;
    if (beatInBar > m.ticksPerBar) beatInBar = m.ticksPerBar;
    var fracInBeat = Math.max(0, inBar - (beatInBar - 1) * m.unit);
    var tick = Math.floor((fracInBeat / m.unit) * 4 + 1e-6) + 1;
    if (tick > 4) tick = 4;
    return String(bar).padStart(3, '0') + '<i>·</i>' + beatInBar + '<i>·</i>' + tick;
  }

  function setMeter(meterKey) {
    if (!METERS[meterKey]) return false;
    STATE.meterKey = meterKey;
    STATE.meter = METERS[meterKey];
    var sd = SD();
    if (sd) sd.meter = STATE.meter;
    try { localStorage.setItem('sparkArrangerMeterV1', meterKey); } catch (e) {}

    try {
      var clocks = [window.galaSparkTransportPackClock, sd && sd.clock && sd.clock()];
      clocks.forEach(function (k) {
        if (k && typeof k.setMeter === 'function') {
          try { k.setMeter([STATE.meter.num, STATE.meter.den]); } catch (e) {}
        }
      });
    } catch (e) {}

    document.querySelectorAll('#sdTp .meta .hud-read.sm, #sdTop .hud-read.sm, [data-sdg-meter-readout]').forEach(function (el) {
      var t = (el.textContent || '').trim();
      if (/^\d+\/\d+$/.test(t) || el.hasAttribute('data-sdg-meter-readout')) {
        el.textContent = meterKey;
        el.setAttribute('data-sdg-meter-readout', '1');
      }
    });

    syncSDLegacySnap();
    syncToolbarUI();
    if (sd && typeof sd.renderArrange === 'function') sd.renderArrange();
    if (sd && typeof sd.movePlayhead === 'function') sd.movePlayhead((STATE.playing ? STATE.playBeat : STATE.cursorBeat) * 4);
    return true;
  }

  function setSnapOn(on) {
    STATE.snapOn = !!on;
    syncSDLegacySnap();
    syncToolbarUI();
  }

  function setGrid(gridId) {
    var valid = GRID_OPTS.some(function (o) { return o.id === gridId; });
    if (!valid) return;
    STATE.grid = gridId;
    if (gridId === 'off') STATE.snapOn = false;
    else STATE.snapOn = true;
    syncSDLegacySnap();
    syncToolbarUI();
  }

  function syncSDLegacySnap() {
    var sd = SD();
    if (!sd) return;
    var g = getGridBeats();
    sd.snap = g > 0 ? round3(g * 4) : 0;
  }

  /* ======================== CLIP DATA MODEL ======================== */
  function rows() {
    var sd = SD();
    return (sd && typeof sd.rows === 'function') ? sd.rows() : [];
  }

  function rowKey(r) {
    var sd = SD();
    return (sd && typeof sd.rowKey === 'function') ? sd.rowKey(r) : (r.kind + ':' + r.idx);
  }

  function findRow(key) {
    var rs = rows();
    for (var i = 0; i < rs.length; i++) {
      if (rowKey(rs[i]) === key) return rs[i];
    }
    return null;
  }

  function isDrumGrid(tr, kind) {
    return tr && tr.role === 'drums' && kind === 'jam' && tr.drums && Array.isArray(tr.drums.kick);
  }

  function extractRawNotes(tr, kind) {
    var out = [];
    if (!tr) return out;
    if (tr.role === 'drums' && tr.drums) {
      Object.keys(tr.drums).forEach(function (row) {
        var arr = tr.drums[row] || [];
        if (isDrumGrid(tr, kind)) {
          arr.forEach(function (v, s) { if (v) out.push({ beat: s * 0.25, len: 0.25, row: row, vel: 110 }); });
        } else {
          arr.forEach(function (s) { out.push({ beat: s * 0.25, len: 0.25, row: row, vel: 110 }); });
        }
      });
    } else if (Array.isArray(tr.events)) {
      tr.events.forEach(function (e) {
        out.push({
          beat: (e.step || 0) * 0.25,
          midi: e.midi != null ? e.midi : 60,
          len: Math.max(0.25, (e.len || 1) * 0.25),
          vel: e.vel != null ? e.vel : 100
        });
      });
    }
    out.sort(function (a, b) { return a.beat - b.beat; });
    return out;
  }

  function ensureClips(r) {
    if (!r || !r.tr) return [];
    var tr = r.tr;
    if (Array.isArray(tr.sdClips)) { materializeRowLoops(r); return tr.sdClips; }

    var m = getMeter();
    if (r.kind === 'audio') {
      var durSec = tr.buffer
        ? Math.max(0.25, (tr.te != null ? tr.te : tr.buffer.duration) - (tr.ts || 0))
        : (beatSec() * m.beatsPerBar);
      var durBeats = Math.max(MIN_CLIP_BEATS, round3(durSec / beatSec()));
      tr.sdClips = [{
        id: uid('aud'),
        kind: 'audio',
        name: r.name || 'Audio Clip',
        startBeat: Math.max(0, +tr.startBeat || 0),
        durationBeats: durBeats,
        offsetBeat: 0
      }];
      return tr.sdClips;
    }

    var raw = extractRawNotes(tr, r.kind);
    if (!raw.length) {
      tr.sdClips = [];
      return tr.sdClips;
    }

    if (r.kind === 'jam') {
      var maxEnd = m.beatsPerBar;
      raw.forEach(function (n) { if (n.beat + n.len > maxEnd) maxEnd = n.beat + n.len; });
      var clipDur = Math.max(m.beatsPerBar, Math.ceil(maxEnd / m.beatsPerBar) * m.beatsPerBar);
      tr.sdClips = [{
        id: uid('mid'),
        kind: 'midi',
        name: r.name || 'MIDI Clip',
        startBeat: 0,
        durationBeats: round3(clipDur),
        offsetBeat: 0,
        notes: raw
      }];
      return tr.sdClips;
    }

    var bpb = m.beatsPerBar;
    var maxBeat = 0;
    raw.forEach(function (n) { if (n.beat + n.len > maxBeat) maxBeat = n.beat + n.len; });
    var nBars = Math.max(1, Math.ceil(maxBeat / bpb));
    var occ = [];
    for (var i = 0; i < nBars; i++) occ.push(false);
    raw.forEach(function (n) {
      var bi = Math.floor(n.beat / bpb);
      if (bi >= 0 && bi < nBars) occ[bi] = true;
    });
    var spans = [];
    var sBar = -1;
    for (var b = 0; b <= nBars; b++) {
      if (b < nBars && occ[b]) { if (sBar < 0) sBar = b; }
      else if (sBar >= 0) { spans.push({ a: sBar * bpb, b: b * bpb }); sBar = -1; }
    }
    var splits = Array.isArray(tr.sdSplits) ? tr.sdSplits.map(function (st) { return st * 0.25; }).sort(function (x, y) { return x - y; }) : [];
    var finalSpans = [];
    spans.forEach(function (sp) {
      var cuts = splits.filter(function (c) { return c > sp.a && c < sp.b; });
      var cur = sp.a;
      cuts.forEach(function (c) { finalSpans.push({ a: cur, b: c }); cur = c; });
      finalSpans.push({ a: cur, b: sp.b });
    });

    tr.sdClips = finalSpans.map(function (sp, idx) {
      var rel = raw.filter(function (n) { return n.beat >= sp.a - 1e-4 && n.beat < sp.b - 1e-4; })
        .map(function (n) {
          var copy = Object.assign({}, n);
          copy.beat = round3(Math.max(0, n.beat - sp.a));
          return copy;
        });
      return {
        id: uid('mid'),
        kind: 'midi',
        name: (r.name || 'MIDI') + (finalSpans.length > 1 ? ' ' + (idx + 1) : ''),
        startBeat: round3(sp.a),
        durationBeats: round3(Math.max(MIN_CLIP_BEATS, sp.b - sp.a)),
        offsetBeat: 0,
        notes: rel
      };
    });
    return tr.sdClips;
  }

  /* Notes a clip actually sounds: its own notes, repeated every loopLenBeats when the clip is looped. */
  function clipSoundingNotes(c) {
    var notes = Array.isArray(c.notes) ? c.notes : [];
    if (!c.looped) return notes;
    /* HB-90: once a looped clip's repeats are written into clip.notes, they are the real notes. */
    if (c._loopMaterialized) return notes;
    var L = Math.max(MIN_CLIP_BEATS, +c.loopLenBeats || c.durationBeats);
    var out = [];
    var reps = Math.min(4096, Math.ceil((c.durationBeats + 0.0001) / L) + 1);
    for (var k = 0; k < reps; k++) {
      var off = k * L;
      if (off >= c.durationBeats - 1e-4) break;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.beat < -1e-4 || n.beat >= L - 1e-4) continue;
        var b = n.beat + off;
        if (b >= c.durationBeats - 1e-4) continue;
        var cp = Object.assign({}, n);
        cp.beat = round3(b);
        if (cp.len && b + cp.len > c.durationBeats) cp.len = round3(Math.max(0.0625, c.durationBeats - b));
        out.push(cp);
      }
    }
    return out;
  }

  /* ===== HB-90: looped clip drag-longer duplicates the looped section as real notes =====
     clip._loopBaseNotes   = the notes of one loop cycle (the section being looped)
     clip._loopMaterialized = clip.notes holds the base cycle repeated across clip.durationBeats
     clip._loopStamp = signature of clip.notes as last written by the loop engine, so later edits
                       (MIDI editor) can be detected and folded back into the base cycle. */
  function loopLenOf(c) { return Math.max(MIN_CLIP_BEATS, +c.loopLenBeats || c.durationBeats); }
  function cloneNoteList(a) { return (Array.isArray(a) ? a : []).map(function (n) { return Object.assign({}, n); }); }
  function noteKey(n) { return (n.row != null ? 'r:' + n.row : 'm:' + (n.midi != null ? n.midi : 60)); }
  function loopSig(notes) {
    return (Array.isArray(notes) ? notes : []).map(function (n) {
      return round3(n.beat) + '|' + noteKey(n) + '|' + round3(n.len || 0.25) + '|' + (n.vel != null ? n.vel : '');
    }).sort().join(';');
  }
  function loopNotesEdited(c) {
    return !!(c._loopMaterialized && typeof c._loopStamp === 'string' && loopSig(c.notes) !== c._loopStamp);
  }
  function expandLoopNotes(base, L, dur) {
    var out = [];
    var reps = Math.min(4096, Math.ceil((dur + 0.0001) / L) + 1);
    for (var k = 0; k < reps; k++) {
      var off = k * L;
      if (off >= dur - 1e-4) break;
      for (var i = 0; i < base.length; i++) {
        var n = base[i];
        if (n.beat < -1e-4 || n.beat >= L - 1e-4) continue;
        var b = n.beat + off;
        if (b >= dur - 1e-4) continue;
        var cp = Object.assign({}, n);
        cp.beat = round3(b);
        if (cp.len && b + cp.len > dur) cp.len = round3(Math.max(0.0625, dur - b));
        out.push(cp);
      }
    }
    return out;
  }
  /* Fold MIDI-editor edits of a materialized looped clip back into its base cycle.
     - cycle 0 (when fully visible) defines the base cycle, so edits there repeat in every cycle;
     - a note deleted in a later cycle removes that note from the base cycle;
     - a note added or changed in a later cycle stays as an override for that cycle. */
  function reconcileLoopEdits(c) {
    if (!c || c.kind === 'audio' || !c.looped || !loopNotesEdited(c)) return false;
    var L = loopLenOf(c), dur = c.durationBeats;
    var prev = [];
    try { prev = JSON.parse(c._loopGen || '[]'); } catch (e) { prev = []; }
    if (!prev.length && Array.isArray(c._loopBaseNotes)) prev = expandLoopNotes(c._loopBaseNotes, L, dur);
    var cur = Array.isArray(c.notes) ? c.notes : [];
    function cyc(n) { return Math.max(0, Math.floor((n.beat + 1e-4) / L)); }
    function local(n) { return round3(n.beat - cyc(n) * L); }
    function idOf(n) { return local(n) + '|' + noteKey(n); }
    var prevBy = {}, curBy = {};
    prev.forEach(function (n) { var k = cyc(n); (prevBy[k] = prevBy[k] || []).push(n); });
    cur.forEach(function (n) { var k = cyc(n); (curBy[k] = curBy[k] || []).push(n); });
    var base = cloneNoteList(c._loopBaseNotes || []);
    var removed = {};
    var cycles = Math.max(1, Math.ceil(dur / L - 1e-6));
    if (dur >= L - 1e-4) base = cloneNoteList(curBy[0] || []);
    for (var k = 1; k < cycles; k++) {
      var full = (k + 1) * L <= dur + 1e-4;
      var cIds = {};
      (curBy[k] || []).forEach(function (n) { cIds[idOf(n)] = n; });
      (prevBy[k] || []).forEach(function (pn) {
        if (cIds[idOf(pn)]) return;
        if (!full && pn.beat + (pn.len || 0.25) >= dur - 1e-3) return;
        removed[idOf(pn)] = true;
      });
    }
    if (Object.keys(removed).length) base = base.filter(function (n) { return !removed[round3(n.beat) + '|' + noteKey(n)]; });
    var over = {};
    for (var k2 = 1; k2 < cycles; k2++) {
      var ps = loopSig((prevBy[k2] || []).map(function (n) { return Object.assign({}, n, { beat: local(n) }); }));
      var cs = loopSig((curBy[k2] || []).map(function (n) { return Object.assign({}, n, { beat: local(n) }); }));
      if (ps === cs) continue;
      over[k2] = cloneNoteList(curBy[k2] || []).filter(function (n) { return !removed[idOf(n)]; }).map(function (n) {
        return Object.assign({}, n, { beat: local(n) });
      });
    }
    if (c._loopOverrides) Object.keys(c._loopOverrides).forEach(function (k) { if (!(k in over) && +k >= cycles) over[k] = c._loopOverrides[k]; });
    c._loopBaseNotes = base;
    if (Object.keys(over).length) c._loopOverrides = over; else delete c._loopOverrides;
    return true;
  }
  /* Write the repeated cycles into clip.notes (real duplicated MIDI notes). */
  function materializeLoop(c) {
    if (!c || c.kind === 'audio' || !c.looped) return;
    var L = loopLenOf(c);
    if (!Array.isArray(c._loopBaseNotes)) {
      c._loopBaseNotes = cloneNoteList(c.notes).filter(function (n) { return n.beat < L - 1e-4; });
    } else if (loopNotesEdited(c)) {
      reconcileLoopEdits(c);
    }
    var gen = expandLoopNotes(c._loopBaseNotes, L, c.durationBeats);
    var out = gen;
    if (c._loopOverrides) {
      var ov = c._loopOverrides;
      out = gen.filter(function (n) { var k = Math.max(0, Math.floor((n.beat + 1e-4) / L)); return !(k in ov); });
      Object.keys(ov).forEach(function (k) {
        var off = +k * L;
        if (off >= c.durationBeats - 1e-4) return;
        (ov[k] || []).forEach(function (n) {
          var b = n.beat + off;
          if (n.beat < -1e-4 || b >= c.durationBeats - 1e-4) return;
          var cp = Object.assign({}, n);
          cp.beat = round3(b);
          if (cp.len && b + cp.len > c.durationBeats) cp.len = round3(Math.max(0.0625, c.durationBeats - b));
          out.push(cp);
        });
      });
      out.sort(function (a, b) { return a.beat - b.beat; });
    }
    c.notes = out;
    c._loopMaterialized = true;
    c._loopStamp = loopSig(out);
    c._loopGen = JSON.stringify(out);
  }
  function materializeRowLoops(r) {
    if (!r || !r.tr || !Array.isArray(r.tr.sdClips)) return;
    r.tr.sdClips.forEach(function (c) {
      if (c && c.looped && c.kind !== 'audio' && (!c._loopMaterialized)) materializeLoop(c);
    });
  }

  var audioClipSaveTimer = null;
  var lastAudioClipSave = '';
  function writeAudioClipMetadata() {
    try {
      var L = LAB();
      if (!L) return false;
      var audio = L.getAudioLayers ? (L.getAudioLayers() || []) : [];
      var sig = JSON.stringify(audio.map(function (A) { return [A.name, A.sdClips || null, A.startBeat || 0]; }));
      if (sig === lastAudioClipSave) return false;
      lastAudioClipSave = sig;
      if (typeof L.saveAudioClipMetadata === 'function') L.saveAudioClipMetadata();
      else if (L.persistTakes) L.persistTakes();
      return true;
    } catch (e) { return false; }
  }
  function queueAudioClipSave() {
    /* Write small metadata immediately so an immediate reload cannot lose the edit. */
    writeAudioClipMetadata();
    if (audioClipSaveTimer) clearTimeout(audioClipSaveTimer);
    audioClipSaveTimer = setTimeout(function () {
      audioClipSaveTimer = null;
      if (STATE.playing) { queueAudioClipSave(); return; }
      try { if (LAB() && LAB().saveProj) LAB().saveProj(); } catch (e) {}
    }, 600);
  }
  window.addEventListener('pagehide', function () {
    if (audioClipSaveTimer) {
      clearTimeout(audioClipSaveTimer); audioClipSaveTimer = null;
      writeAudioClipMetadata();
    }
  });
  document.addEventListener('spark:history-restored', function () {
    if (rows().some(function (r) { return r.kind === 'audio' && r.tr && Array.isArray(r.tr.sdClips); })) {
      if (writeAudioClipMetadata()) queueAudioClipSave();
    }
  });

  function syncTrackFromClips(r) {
    if (!r || !r.tr) return;
    var tr = r.tr;
    var clips = ensureClips(r);
    materializeRowLoops(r);
    if (r.kind === 'audio') {
      if (clips[0]) {
        tr.startBeat = clips[0].startBeat;
        var bSec = beatSec();
        if (tr.buffer) {
          tr.ts = clamp((clips[0].offsetBeat || 0) * bSec, 0, Math.max(0, tr.buffer.duration - 0.05));
          tr.te = clamp(tr.ts + clips[0].durationBeats * bSec, tr.ts + 0.05, tr.buffer.duration);
        }
      }
      queueAudioClipSave();
      return;
    }

    if (tr.role === 'drums' && tr.drums) {
      var drumKeys = Object.keys(tr.drums);
      if (isDrumGrid(tr, r.kind)) {
        drumKeys.forEach(function (k) { tr.drums[k] = new Array(16).fill(0); });
        clips.forEach(function (c) {
          clipSoundingNotes(c).forEach(function (n) {
            if (n.beat < 0 || n.beat >= c.durationBeats - 1e-4) return;
            var absStep = Math.round((c.startBeat + n.beat) * 4);
            if (n.row && tr.drums[n.row] && absStep >= 0 && absStep < 16) tr.drums[n.row][absStep] = 1;
          });
        });
      } else {
        drumKeys.forEach(function (k) { tr.drums[k] = []; });
        clips.forEach(function (c) {
          clipSoundingNotes(c).forEach(function (n) {
            if (n.beat < 0 || n.beat >= c.durationBeats - 1e-4) return;
            var absStep = Math.round((c.startBeat + n.beat) * 4);
            if (n.row && tr.drums[n.row] && tr.drums[n.row].indexOf(absStep) < 0) tr.drums[n.row].push(absStep);
          });
        });
      }
    } else {
      var evs = [];
      clips.forEach(function (c) {
        clipSoundingNotes(c).forEach(function (n) {
          if (!c.looped && n.beat < 0 && n.beat + (n.len || 0.25) > 1e-4) {
            n = Object.assign({}, n, { beat: 0, len: n.beat + (n.len || 0.25) });
          }
          if (n.beat < 0 || n.beat >= c.durationBeats - 1e-4) return;
          var absStep = Math.round((c.startBeat + n.beat) * 4);
          var lenSteps = Math.max(1, Math.round(Math.min(n.len || 0.25, c.durationBeats - n.beat) * 4));
          var ev = { step: absStep, midi: n.midi != null ? n.midi : 60, len: lenSteps };
          if (n.vel != null) ev.vel = n.vel;
          evs.push(ev);
        });
      });
      evs.sort(function (a, b) { return a.step - b.step || a.midi - b.midi; });
      tr.events = evs;
    }

    var sd = SD();
    if (r.kind === 'prod' && sd && sd.song && sd.song()) {
      var needSteps = Math.ceil(computeTotalBars() * getMeter().beatsPerBar * 4);
      if ((sd.song().totalSteps || 0) < needSteps) sd.song().totalSteps = needSteps;
    }
    try { if (LAB() && LAB().saveProj) LAB().saveProj(); } catch (e) {}
  }

  function storedTimelineBars() {
    var v = STATE.timelineBars || 0;
    if (!v) { try { v = +localStorage.getItem('sparkArrangerTimelineBarsV1') || 0; } catch (e) {} }
    try {
      var sd = SD();
      var song = sd && sd.song && sd.song();
      if (song && isFinite(+song.sdTimelineBars)) v = Math.max(v, +song.sdTimelineBars);
    } catch (e) {}
    return v;
  }

  function computeTotalBars() {
    var m = getMeter();
    var maxBeat = Math.max(MIN_BARS, Math.min(MAX_BARS, storedTimelineBars())) * m.beatsPerBar;
    rows().forEach(function (r) {
      ensureClips(r).forEach(function (c) {
        var end = (c.startBeat || 0) + (c.durationBeats || 0);
        if (end + m.beatsPerBar * 4 > maxBeat) maxBeat = end + m.beatsPerBar * 4;
      });
    });
    return Math.max(MIN_BARS, Math.ceil(maxBeat / m.beatsPerBar));
  }

  function findClip(r, clipId) {
    if (!r) return null;
    var list = ensureClips(r);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === clipId) return list[i];
    }
    return null;
  }

  function getSelectedRow() {
    var rs = rows();
    if (!rs.length) return null;
    if (STATE.selectedRowKey) {
      var r = findRow(STATE.selectedRowKey);
      if (r) return r;
    }
    STATE.selectedRowKey = rowKey(rs[0]);
    return rs[0];
  }

  function getSelectedClip() {
    var r = getSelectedRow();
    if (!r) return null;
    if (STATE.selectedClipId) {
      var c = findClip(r, STATE.selectedClipId);
      if (c) return { row: r, clip: c };
    }
    if (STATE.selectedClipId) {
      var rs = rows();
      for (var i = 0; i < rs.length; i++) {
        var cc = findClip(rs[i], STATE.selectedClipId);
        if (cc) {
          STATE.selectedRowKey = rowKey(rs[i]);
          return { row: rs[i], clip: cc };
        }
      }
    }
    return null;
  }

  /* ======================== UNDO STACK ======================== */
  function pushUndo(label) {
    var snap = {
      label: label || 'Edit',
      selectedRowKey: STATE.selectedRowKey,
      selectedClipId: STATE.selectedClipId,
      tracks: rows().map(function (r) {
        return {
          key: rowKey(r),
          sdClips: JSON.parse(JSON.stringify(ensureClips(r)))
        };
      })
    };
    STATE.undoStack.push(snap);
    if (STATE.undoStack.length > UNDO_LIMIT) STATE.undoStack.shift();
    syncToolbarUI();
  }

  function undo() {
    if (!STATE.undoStack.length) {
      toast('Nothing to undo.');
      return false;
    }
    var snap = STATE.undoStack.pop();
    if (snap.deletedLayer) {
      var dl = snap.deletedLayer;
      var L = LAB(), sd0 = SD();
      var list = dl.kind === 'audio'
        ? (L && L.getAudioLayers ? L.getAudioLayers() : null)
        : (dl.kind === 'prod' && sd0 && sd0.song && sd0.song() ? sd0.song().tracks : (L && L.getTracks ? L.getTracks() : null));
      if (Array.isArray(list)) {
        list.splice(Math.min(dl.idx, list.length), 0, dl.track);
        try { if (L && L.renderTracks) L.renderTracks(); } catch (e) {}
        try { if (L && L.saveProj) L.saveProj(); } catch (e) {}
      }
    }
    snap.tracks.forEach(function (item) {
      var r = findRow(item.key);
      if (r && r.tr) {
        r.tr.sdClips = JSON.parse(JSON.stringify(item.sdClips));
        syncTrackFromClips(r);
      }
    });
    STATE.selectedRowKey = snap.selectedRowKey;
    STATE.selectedClipId = snap.selectedClipId;
    var sd = SD();
    if (sd && typeof sd.renderArrange === 'function') sd.renderArrange();
    syncToolbarUI();
    toast('↩ Undid: ' + snap.label);
    return true;
  }

  /* ======================== SELECTED LAYER & ONE-PLAYER SYNC ======================== */
  function selectLayer(key, opts) {
    opts = opts || {};
    var r = findRow(key);
    if (!r) return null;
    STATE.selectedRowKey = rowKey(r);
    if (opts.clearClip) {
      STATE.selectedClipId = null;
    } else if (!opts.keepClip) {
      var existing = STATE.selectedClipId ? findClip(r, STATE.selectedClipId) : null;
      if (!existing) {
        var list = ensureClips(r);
        STATE.selectedClipId = list.length ? list[0].id : null;
      }
    }

    var sd = SD();
    var selClip = STATE.selectedClipId ? findClip(r, STATE.selectedClipId) : null;
    if (sd) {
      sd.selectedRowKey = STATE.selectedRowKey;
      sd.sel = {
        rowKey: STATE.selectedRowKey,
        clipId: selClip ? selClip.id : null,
        a: selClip ? round3(selClip.startBeat * 4) : 0,
        b: selClip ? round3((selClip.startBeat + selClip.durationBeats) * 4) : round3(getMeter().beatsPerBar * 4)
      };
    }

    var L = LAB();
    if (r.kind === 'jam' && L && typeof L.armTrack === 'function' && typeof L.toggleArm === 'function') {
      try {
        if (L.armTrack() !== r.tr) L.toggleArm(r.tr);
      } catch (e) {}
    }

    syncPlayableInstrumentToRow(r);
    enforceSinglePlayerForRow(r, false);

    if (!opts.silent && sd && typeof sd.renderArrange === 'function') {
      sd.renderArrange();
    } else {
      paintSelectedLayerHighlight();
    }
    syncToolbarUI();
    return r;
  }

  function syncPlayableInstrumentToRow(r) {
    if (!r || !r.tr || r.kind === 'audio') return;
    STATE.syncingInst = true;
    try {
      var isDrums = r.tr.role === 'drums';
      var instName = isDrums ? (r.tr.inst || 'Spark Kit') : (r.tr.inst || 'Grand Piano');
      var SK = window.SparkKeys;

      if (!isDrums) {
        var pv = $('playVoice');
        if (pv) {
          var hasOpt = Array.prototype.some.call(pv.options, function (o) { return o.value === instName; });
          if (hasOpt && pv.value !== instName) {
            pv.value = instName;
            try { pv.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
          }
        }
      }

      if (SK && typeof SK.setInstrument === 'function') {
        try { SK.setInstrument(isDrums ? 'kit' : 'voice', instName); } catch (e) {}
      } else {
        var kind = isDrums ? 'kit' : 'voice';
        var btn = document.querySelector('[data-spk4-kind="' + kind + '"][data-spk4-name="' + instName.replace(/"/g, '\\"') + '"]');
        if (btn && !btn.classList.contains('spk4-on')) {
          try { btn.click(); } catch (e) {}
        }
      }

      var now = $('spk4KbNow');
      if (now) now.textContent = (isDrums ? '🥁 ' : '🎹 ') + instName;
      updatePlayerLayerBanner(r);
    } finally {
      setTimeout(function () { STATE.syncingInst = false; }, 60);
    }
  }

  function updatePlayerLayerBanner(r) {
    if (!r) r = getSelectedRow();
    if (!r) return;
    var rs = rows();
    var rk0 = rowKey(r), idx = 0; for (var ii = 0; ii < rs.length; ii++) { if (rowKey(rs[ii]) === rk0) { idx = ii; break; } }
    var instLabel = r.kind === 'audio' ? 'Audio' : (r.tr.role === 'drums' ? (r.tr.inst || 'Spark Kit') : (r.tr.inst || r.name));
    var text = 'Layer ' + (idx + 1) + ' · ' + r.name + ' (' + instLabel + ')';
    document.querySelectorAll('.sdg-layer-pill').forEach(function (el) {
      el.textContent = '● ' + text;
    });
    var ct = $('sawChromeTitle');
    var ch = $('sawChrome');
    if (ct && ch && !ch.hidden) {
      var isPlayerWin = document.body.classList.contains('saw-play') || document.body.classList.contains('saw-pads');
      if (isPlayerWin) {
        var prefix = document.body.classList.contains('saw-pads')
          ? '🥁 Drum Pads'
          : (document.body.classList.contains('saw-chords') ? '🎼 Chord Player' : '🎹 Keyboard');
        ct.textContent = prefix + ' — ' + text;
      }
    }
  }

  function enforceSinglePlayerForRow(r, forceOpen) {
    if (!r || !r.tr) return;
    var isDrums = r.tr.role === 'drums';
    var keysOpen = document.body.classList.contains('saw-play') && document.body.classList.contains('saw-keys');
    var chordsOpen = document.body.classList.contains('saw-play') && document.body.classList.contains('saw-chords');
    var guitarPanel = $('sgpPanel');
    var guitarOpen = !!(guitarPanel && !guitarPanel.hidden && guitarPanel.getBoundingClientRect().width > 2);
    var padsOpen = document.body.classList.contains('saw-pads') || (!isPhone() && !document.body.classList.contains('ssp-dock-collapsed') && $('sdDock') && $('sdDock').getBoundingClientRect().height > 20);
    var anyOpen = keysOpen || chordsOpen || guitarOpen || padsOpen;

    if (isDrums) {
      STATE.activePlayerMode = 'pads';
      if (anyOpen || forceOpen) {
        if (keysOpen || chordsOpen || guitarOpen) {
          var b = document.querySelector('#sawDock [data-saw="pads"]');
          if (b && !padsOpen) b.click();
        }
      }
    } else {
      if (STATE.activePlayerMode === 'pads') STATE.activePlayerMode = 'keys';
      if (padsOpen && !keysOpen && !chordsOpen && !guitarOpen) {
        var targetId = (STATE.activePlayerMode === 'chords' || STATE.activePlayerMode === 'guitar') ? STATE.activePlayerMode : 'keys';
        var mb = document.querySelector('#sawDock [data-saw="' + targetId + '"]');
        if (mb) mb.click();
      }
    }
    enforceOnePlayerDOM();
    updatePlayerLayerBanner(r);
  }

  function enforceOnePlayerDOM() {
    var isChords = document.body.classList.contains('saw-chords');
    var isKeys = document.body.classList.contains('saw-keys');
    var kh = $('sdKeysHost');
    var ch = $('sdChordHost');
    if (isChords) {
      if (kh) kh.style.display = 'none';
      if (ch) ch.style.display = '';
    } else if (isKeys) {
      if (ch) ch.style.display = 'none';
      if (kh) kh.style.display = '';
    }
    var gPanel = $('sgpPanel');
    if (gPanel && !gPanel.hidden && gPanel.getBoundingClientRect().width > 2) {
      if (document.body.classList.contains('saw-play') || document.body.classList.contains('saw-pads')) {
        document.body.classList.remove('saw-play', 'saw-keys', 'saw-chords', 'saw-pads', 'saw-window');
        var chrome = $('sawChrome');
        if (chrome) chrome.hidden = true;
      }
    }
  }

  function paintSelectedLayerHighlight() {
    var selKey = STATE.selectedRowKey;
    document.querySelectorAll('#sdHeads .head, #sdArrInner .card, #sdLanes .lane, #sdArrInner .lane').forEach(function (el) {
      var rk = el.getAttribute('data-row');
      var on = !!selKey && rk === selKey;
      el.classList.toggle('sdg-selected', on);
      if (el.classList.contains('head')) el.classList.toggle('sel', on);
    });
  }

  /* ======================== CLIP OPERATIONS ======================== */
  function createClip(r, startBeat, durationBeats, initialNotes) {
    if (!r || !r.tr) return null;
    pushUndo('Create clip');
    var clips = ensureClips(r);
    var m = getMeter();
    var sb = snapBeat(startBeat != null ? startBeat : STATE.cursorBeat, 'floor');
    var db = snapDuration(durationBeats != null ? durationBeats : m.beatsPerBar);

    var notes = [];
    if (Array.isArray(initialNotes)) {
      notes = initialNotes;
    } else if (r.kind !== 'audio') {
      if (r.tr.role === 'drums') {
        notes = [{ beat: 0, len: 0.25, row: 'kick', vel: 112 }];
      } else {
        var rootMidi = 60;
        try { if (LAB() && LAB().snapToKey) rootMidi = LAB().snapToKey(60); } catch (e) {}
        notes = [{ beat: 0, midi: rootMidi, len: Math.min(1, db), vel: 100 }];
      }
    }

    var clip = {
      id: uid(r.kind === 'audio' ? 'aud' : 'mid'),
      kind: r.kind === 'audio' ? 'audio' : 'midi',
      name: (r.name || 'Clip') + ' ' + (clips.length + 1),
      startBeat: sb,
      durationBeats: db,
      offsetBeat: 0,
      notes: r.kind === 'audio' ? undefined : notes
    };
    clips.push(clip);
    clips.sort(function (a, b) { return a.startBeat - b.startBeat; });
    syncTrackFromClips(r);

    STATE.selectedRowKey = rowKey(r);
    STATE.selectedClipId = clip.id;
    selectLayer(STATE.selectedRowKey, { keepClip: true });
    toast('＋ Added ' + formatLengthBadge(clip.durationBeats) + ' clip on ' + r.name);
    return clip;
  }

  function moveClipTo(fromRow, clipId, newStartBeat, toRow, free) {
    var clip = findClip(fromRow, clipId);
    if (!clip) return false;
    var targetRow = toRow || fromRow;
    if (targetRow !== fromRow) {
      var fromIsAudio = fromRow.kind === 'audio';
      var toIsAudio = targetRow.kind === 'audio';
      var fromIsDrums = !fromIsAudio && fromRow.tr.role === 'drums';
      var toIsDrums = !toIsAudio && targetRow.tr.role === 'drums';
      if (fromIsAudio !== toIsAudio || fromIsDrums !== toIsDrums) {
        targetRow = fromRow;
      }
    }
    var sb = Math.max(0, free ? round3(newStartBeat) : snapBeat(newStartBeat, 'round'));
    if (targetRow === fromRow && Math.abs(sb - clip.startBeat) < 1e-4) return false;

    pushUndo('Move clip');
    clip.startBeat = sb;
    if (targetRow !== fromRow) {
      var srcList = ensureClips(fromRow);
      var idx = srcList.indexOf(clip);
      if (idx >= 0) srcList.splice(idx, 1);
      var dstList = ensureClips(targetRow);
      dstList.push(clip);
      dstList.sort(function (a, b) { return a.startBeat - b.startBeat; });
      syncTrackFromClips(fromRow);
      syncTrackFromClips(targetRow);
      STATE.selectedRowKey = rowKey(targetRow);
    } else {
      ensureClips(fromRow).sort(function (a, b) { return a.startBeat - b.startBeat; });
      syncTrackFromClips(fromRow);
    }
    STATE.selectedClipId = clip.id;
    selectLayer(STATE.selectedRowKey, { keepClip: true });
    return true;
  }

  function resizeClip(r, clipId, edge, newStartBeat, newDurationBeats) {
    var clip = findClip(r, clipId);
    if (!clip) return false;
    var sb = Math.max(0, round3(newStartBeat));
    var db = Math.max(MIN_CLIP_BEATS, round3(newDurationBeats));
    if (clip.kind === 'audio' && edge === 'l') {
      var minStart = Math.max(0, clip.startBeat - (clip.offsetBeat || 0));
      if (sb < minStart - 1e-6) {
        var fixedEnd = sb + db;
        sb = round3(minStart);
        db = Math.max(MIN_CLIP_BEATS, round3(fixedEnd - sb));
      }
    }
    if (clip.kind === 'audio' && edge === 'r' && !clip.looped && r.tr && r.tr.buffer) {
      var maxAudio = round3(r.tr.buffer.duration / beatSec() - (clip.offsetBeat || 0));
      if (db > maxAudio && db > clip.durationBeats) db = Math.max(clip.durationBeats, MIN_CLIP_BEATS, maxAudio);
    }
    if (Math.abs(sb - clip.startBeat) < 1e-4 && Math.abs(db - clip.durationBeats) < 1e-4) return false;

    pushUndo('Resize clip');
    if (clip.kind !== 'audio' && !clip.looped) clip.trimmed = true;
    if (edge === 'l') {
      var delta = sb - clip.startBeat;
      clip.startBeat = sb;
      clip.durationBeats = db;
      clip.offsetBeat = Math.max(0, round3((clip.offsetBeat || 0) + delta));
      /* Trim the start without moving the MIDI: notes stay locked to their song-timeline
         beats (relative beat shifts by -delta). Notes before the new start are kept with a
         negative beat (muted by playback/sync) so dragging the edge back out restores them. */
      if (Array.isArray(clip.notes)) {
        clip.notes = clip.notes.map(function (n) {
          return Object.assign({}, n, { beat: round3(n.beat - delta) });
        });
      }
      if (clip.looped && clip.loopLenBeats) {
        clip.loopLenBeats = Math.max(MIN_CLIP_BEATS, round3(clip.loopLenBeats - delta));
      }
      if (clip.looped && clip.kind !== 'audio' && Array.isArray(clip._loopBaseNotes)) {
        clip._loopBaseNotes = clip._loopBaseNotes.map(function (n) { return Object.assign({}, n, { beat: round3(n.beat - delta) }); });
        if (clip._loopOverrides) Object.keys(clip._loopOverrides).forEach(function (k) {
          clip._loopOverrides[k] = clip._loopOverrides[k].map(function (n) { return Object.assign({}, n, { beat: round3(n.beat - delta) }); });
        });
      }
    } else {
      clip.durationBeats = db;
    }
    /* HB-90: a looped MIDI clip writes its repeated section into clip.notes as real notes.
       Dragging longer duplicates more cycles from the base section; dragging shorter trims back. */
    if (clip.looped && clip.kind !== 'audio') materializeLoop(clip);
    syncTrackFromClips(r);
    STATE.selectedRowKey = rowKey(r);
    STATE.selectedClipId = clip.id;
    selectLayer(STATE.selectedRowKey, { keepClip: true });
    return true;
  }

  /* Loop a clip: the clip keeps its own notes as one loop cycle (loopLenBeats) and repeats
     them across its duration. Turning Loop off keeps the current length; the repeats become
     ordinary notes only if... no: turning off simply stops repeating (the clip keeps its notes). */
  function setClipLoop(r, clipId, on) {
    var clip = findClip(r, clipId);
    if (!clip) return false;
    on = !!on;
    if (!!clip.looped === on) return true;
    pushUndo(on ? 'Loop clip' : 'Unloop clip');
    if (on) {
      clip.looped = true;
      if (!(clip.loopLenBeats > 0)) clip.loopLenBeats = clip.durationBeats;
      if (clip.kind !== 'audio') {
        if (!Array.isArray(clip._loopBaseNotes) || !clip._loopMaterialized) {
          var L0 = loopLenOf(clip);
          clip._loopBaseNotes = cloneNoteList(clip.notes).filter(function (n) { return n.beat < L0 - 1e-4; });
          delete clip._loopOverrides;
        }
        materializeLoop(clip);
      }
    } else {
      clip.looped = false;
      /* Loop off: duplicated notes stay as ordinary notes (what you see is what plays). */
    }
    syncTrackFromClips(r);
    STATE.selectedRowKey = rowKey(r);
    STATE.selectedClipId = clip.id;
    selectLayer(STATE.selectedRowKey, { keepClip: true });
    return true;
  }

  function toggleSelectedClipLoop() {
    var sel = getSelectedClip();
    if (!sel) { toast('Select a clip to loop.'); return false; }
    var on = !sel.clip.looped;
    setClipLoop(sel.row, sel.clip.id, on);
    toast(on ? '🔁 Loop on: drag the right edge to extend the loop as far as you want.' : '🔁 Loop off.');
    return on;
  }

  /* Offline render of the Arranger timeline (clips, loops, trims) for the full timeline length. */
  function encodeWav24(buf) {
    var ch = buf.numberOfChannels, len = buf.length, sr = buf.sampleRate;
    var bps = 3, dataLen = len * ch * bps;
    var ab = new ArrayBuffer(44 + dataLen), v = new DataView(ab);
    function ws(o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); }
    ws(0, 'RIFF'); v.setUint32(4, 36 + dataLen, true); ws(8, 'WAVE'); ws(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * bps, true); v.setUint16(32, ch * bps, true); v.setUint16(34, 24, true);
    ws(36, 'data'); v.setUint32(40, dataLen, true);
    var data = [];
    for (var c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    var o = 44;
    for (var i = 0; i < len; i++) {
      for (var k = 0; k < ch; k++) {
        var x = Math.max(-1, Math.min(1, data[k][i]));
        var q = Math.round(x * 8388607);
        v.setUint8(o, q & 255); v.setUint8(o + 1, (q >> 8) & 255); v.setUint8(o + 2, (q >> 16) & 255);
        o += 3;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  function renderTimelineBuffer() {
    var m = getMeter();
    var bars = computeTotalBars();
    var beats = bars * m.beatsPerBar;
    var bSec = beatSec();
    var dur = beats * bSec + 0.6;
    var sr = 44100;
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return Promise.reject(new Error('offline audio unavailable'));
    var off = new OAC(2, Math.ceil(dur * sr), sr);
    STATE.offlineCtx = off;
    STATE.activeAudioSources = STATE.activeAudioSources || [];
    try { schedulePlaybackWindow(0, beats, 0.02, bSec); }
    finally { STATE.offlineCtx = null; }
    return off.startRendering().then(function (buf) { return { buffer: buf, bars: bars, seconds: dur }; });
  }

  function exportTimelineWav() {
    return renderTimelineBuffer().then(function (res) {
      var blob = encodeWav24(res.buffer);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'spark-full-production.wav';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      toast('⬇ Saved ' + res.bars + '-bar arrangement as 24-bit WAV.');
      return res;
    });
  }

  function installTimelineExport() {
    if (document.__sdgExportWired) return;
    document.__sdgExportWired = true;
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('#sdExport');
      if (!b) return;
      var sd = SD();
      var hasProd = false;
      try { hasProd = !!(sd && sd.hasProd && sd.hasProd()); } catch (x) {}
      if (hasProd) {
        /* production export uses SONG.totalSteps: keep it at least the timeline length */
        syncSongSteps();
        try {
          var song = sd.song && sd.song();
          if (song) {
            var need = Math.ceil(computeTotalBars() * getMeter().beatsPerBar * 4);
            if ((song.totalSteps || 0) < need) song.totalSteps = need;
          }
        } catch (x) {}
        return;
      }
      var any = rows().some(function (r) { return ensureClips(r).length > 0; });
      if (!any) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      toast('Rendering the ' + computeTotalBars() + '-bar arrangement to a 24-bit .WAV…');
      exportTimelineWav().catch(function () { toast('Could not render the arrangement WAV.'); });
    }, true);
  }

  /* ======================== AUTO-EXPANDING TIMELINE ======================== */
  function saveTimelineBars() {
    try {
      var sd = SD();
      var song = sd && sd.song && sd.song();
      if (song) song.sdTimelineBars = STATE.timelineBars || 0;
      if (LAB() && LAB().saveProj) LAB().saveProj();
    } catch (e) {}
    try { localStorage.setItem('sparkArrangerTimelineBarsV1', String(STATE.timelineBars || 0)); } catch (e) {}
  }

  function syncSongSteps() {
    try {
      var sd = SD();
      var song = sd && sd.song && sd.song();
      if (song) {
        var need = Math.ceil(computeTotalBars() * getMeter().beatsPerBar * 4);
        if ((song.totalSteps || 0) < need) song.totalSteps = need;
      }
    } catch (e) {}
  }

  /* Grow the timeline to at least `bars`. During a drag the DOM is widened in place so the
     dragged clip element (and pointer capture) survives; otherwise the Arranger re-renders. */
  function ensureTimelineBars(bars, opts) {
    opts = opts || {};
    var cur = computeTotalBars();
    bars = Math.min(MAX_BARS, Math.ceil(bars));
    if (bars <= cur) return cur;
    STATE.timelineBars = Math.max(STATE.timelineBars || 0, bars);
    saveTimelineBars();
    syncSongSteps();
    var sd = SD();
    if (opts.live || activeDrag) widenTimelineDOM();
    else if (sd && typeof sd.renderArrange === 'function') sd.renderArrange();
    return computeTotalBars();
  }

  /* HB-116: set the stored timeline length exactly (may shrink). Used when My Songs loads a
     different song, so a longer song's length never carries over into a shorter one. */
  function setTimelineBars(bars) {
    bars = Math.max(0, Math.min(MAX_BARS, Math.ceil(+bars || 0)));
    STATE.timelineBars = bars;
    try {
      var sd = SD();
      var song = sd && sd.song && sd.song();
      if (song) song.sdTimelineBars = bars;
    } catch (e) {}
    try { localStorage.setItem('sparkArrangerTimelineBarsV1', String(bars)); } catch (e) {}
    return computeTotalBars();
  }

  function growTimeline(step, opts) {
    return ensureTimelineBars(computeTotalBars() + (step || GROW_BARS), opts);
  }

  function widenTimelineDOM() {
    var sd = SD();
    if (!sd) return;
    var m = getMeter();
    var nb = computeTotalBars();
    var ppb = sd.ppb || (isPhone() ? 60 : 72);
    var W = nb * ppb;
    var ru = $('sdRuler');
    if (ru) {
      var have = ru.querySelectorAll('.bar').length;
      var anchor = ru.querySelector('.loopbg');
      for (var b = have; b < nb; b++) {
        var d = document.createElement('div');
        d.className = 'bar';
        d.setAttribute('data-bar', String(b + 1));
        d.setAttribute('data-meter', m.label);
        d.style.left = (b * ppb) + 'px';
        d.style.width = ppb + 'px';
        var ticks = '';
        if (ppb >= 34) {
          for (var k = 1; k < m.ticksPerBar; k++) {
            ticks += '<i class="tk' + (k === m.accentTick ? ' accent' : '') + '" style="left:' + ((k * ppb) / m.ticksPerBar).toFixed(2) + 'px"></i>';
          }
        }
        d.innerHTML = '<b>' + (b + 1) + '</b>' + ticks;
        if (anchor) ru.insertBefore(d, anchor); else ru.appendChild(d);
      }
      ru.style.width = W + 'px';
    }
    document.querySelectorAll('#sdArr .lane').forEach(function (ln) { ln.style.width = W + 'px'; });
    var lanes = $('sdLanes'); if (lanes) lanes.style.width = W + 'px';
    var inner = $('sdArrInner'); if (inner && isPhone()) inner.style.width = W + 'px';
  }

  function timelineScroller() {
    if (isPhone()) return $('sdArr');
    return $('sdLanesScroll') || $('sdArr');
  }

  var expandCheckQueued = false;
  function checkScrollExpand() {
    var sc = timelineScroller();
    if (!sc || !sc.getClientRects().length) return;
    if (sc.scrollWidth <= sc.clientWidth + 2) return;
    var sd = SD();
    var ppb = (sd && sd.ppb) || 72;
    if (sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - ppb * 2) {
      var before = sc.scrollLeft;
      if (computeTotalBars() < MAX_BARS) {
        growTimeline(GROW_BARS);
        /* keep the scroll position exactly where the user left it */
        if (Math.abs(sc.scrollLeft - before) > 0.5) sc.scrollLeft = before;
      }
    }
  }
  function queueScrollExpand() {
    if (expandCheckQueued) return;
    expandCheckQueued = true;
    requestAnimationFrame(function () { expandCheckQueued = false; checkScrollExpand(); });
  }

  function installTimelineAutoExpand() {
    ['sdLanesScroll', 'sdArr'].forEach(function (id) {
      var el = $(id);
      if (el && !el.__sdgExpandWired) {
        el.__sdgExpandWired = true;
        el.addEventListener('scroll', queueScrollExpand, { passive: true });
      }
    });
  }

  /* While dragging a clip / edge / playhead near the right end, keep adding bars. */
  function expandIfNearEndBeat(endBeat) {
    var m = getMeter();
    var total = computeTotalBars();
    if (total >= MAX_BARS) return;
    if (endBeat >= (total - 2) * m.beatsPerBar) {
      ensureTimelineBars(Math.max(total + GROW_BARS, Math.ceil(endBeat / m.beatsPerBar) + 4), { live: true });
    }
  }

  function splitClipAt(r, clipId, atBeat, free) {
    var clip = findClip(r, clipId);
    if (!clip) return null;
    var sj = window.sparkMidiSplitJoinV1;
    if (sj && typeof sj.splitClipAtBeat === 'function') {
      var unifiedAt = free ? round3(atBeat) : snapBeat(atBeat, 'round');
      var ur = sj.splitClipAtBeat(rowKey(r), clipId, unifiedAt);
      return ur && ur.ok ? findClip(r, ur.rightId) : null;
    }
    var splitB = snapBeat(atBeat, 'round');
    if (splitB <= clip.startBeat + MIN_CLIP_BEATS - 1e-4 || splitB >= clip.startBeat + clip.durationBeats - MIN_CLIP_BEATS + 1e-4) {
      toast('Move the playhead inside the clip to split it.');
      return null;
    }
    pushUndo('Split clip');
    var leftDur = round3(splitB - clip.startBeat);
    var rightDur = round3((clip.startBeat + clip.durationBeats) - splitB);

    var leftNotes, rightNotes;
    if (clip.kind === 'midi') {
      leftNotes = [];
      rightNotes = [];
      (clip.notes || []).forEach(function (n) {
        if (n.beat < leftDur - 1e-4) {
          var lCopy = Object.assign({}, n);
          if (lCopy.beat + lCopy.len > leftDur) lCopy.len = round3(Math.max(0.25, leftDur - lCopy.beat));
          leftNotes.push(lCopy);
        } else {
          var rCopy = Object.assign({}, n);
          rCopy.beat = round3(n.beat - leftDur);
          rightNotes.push(rCopy);
        }
      });
      clip.notes = leftNotes;
    }
    clip.durationBeats = leftDur;

    var rightClip = {
      id: uid(clip.kind === 'audio' ? 'aud' : 'mid'),
      kind: clip.kind,
      name: clip.name + ' (B)',
      startBeat: splitB,
      durationBeats: rightDur,
      offsetBeat: round3((clip.offsetBeat || 0) + leftDur),
      notes: clip.kind === 'midi' ? rightNotes : undefined
    };
    var list = ensureClips(r);
    list.push(rightClip);
    list.sort(function (a, b) { return a.startBeat - b.startBeat; });
    syncTrackFromClips(r);
    STATE.selectedClipId = rightClip.id;
    selectLayer(rowKey(r), { keepClip: true });
    toast('✂ Split clip into ' + formatLengthBadge(leftDur) + ' + ' + formatLengthBadge(rightDur));
    return rightClip;
  }

  function duplicateSelectedClip() {
    var sel = getSelectedClip();
    if (!sel) { toast('Select a clip to duplicate.'); return null; }
    pushUndo('Duplicate clip');
    var copy = JSON.parse(JSON.stringify(sel.clip));
    copy.id = uid(copy.kind === 'audio' ? 'aud' : 'mid');
    copy.startBeat = snapBeat(sel.clip.startBeat + sel.clip.durationBeats, 'round');
    var list = ensureClips(sel.row);
    list.push(copy);
    list.sort(function (a, b) { return a.startBeat - b.startBeat; });
    syncTrackFromClips(sel.row);
    STATE.selectedClipId = copy.id;
    selectLayer(rowKey(sel.row), { keepClip: true });
    toast('⧉ Duplicated clip (' + formatLengthBadge(copy.durationBeats) + ')');
    return copy;
  }

  function deleteSelectedClip() {
    var sel = getSelectedClip();
    if (!sel) { toast('Select a clip to delete.'); return false; }
    pushUndo('Delete clip');
    var list = ensureClips(sel.row);
    var idx = list.indexOf(sel.clip);
    if (idx >= 0) list.splice(idx, 1);
    syncTrackFromClips(sel.row);
    STATE.selectedClipId = list.length ? list[Math.max(0, idx - 1)].id : null;
    selectLayer(rowKey(sel.row), { keepClip: true });
    toast('🗑 Deleted clip (Undo available)');
    return true;
  }

  function deleteSelectedLayer() {
    var r = getSelectedRow();
    if (!r || !r.tr) { toast('Select a layer to delete.'); return false; }
    var L = LAB(), sd = SD();
    var list = r.kind === 'audio'
      ? (L && L.getAudioLayers ? L.getAudioLayers() : null)
      : (r.kind === 'prod' && sd && sd.song && sd.song() ? sd.song().tracks : (L && L.getTracks ? L.getTracks() : null));
    if (!Array.isArray(list)) return false;
    /* Allow deleting all the way down to 0 tracks cleanly */
    var idx = list.indexOf(r.tr);
    if (idx < 0) idx = r.idx;
    if (idx < 0 || idx >= list.length) return false;
    pushUndo('Delete layer ' + r.name);
    var topSnap = STATE.undoStack[STATE.undoStack.length - 1];
    if (topSnap) {
      topSnap.deletedLayer = { kind: r.kind, idx: idx, track: r.tr };
    }
    var removedName = r.name;
    list.splice(idx, 1);
    if (r.kind === 'audio' && L && typeof L.removeAudioClipMetadata === 'function') L.removeAudioClipMetadata(r.tr.name);
    STATE.selectedClipId = null;
    try { if (L && L.renderTracks) L.renderTracks(); } catch (e) {}
    if (sd && typeof sd.renderArrange === 'function') sd.renderArrange();
    try { if (L && L.saveProj) L.saveProj(); } catch (e) {}
    var rem = rows();
    if (rem.length) {
      var nextRow = rem[Math.min(idx, rem.length - 1)];
      selectLayer(rowKey(nextRow), { silent: true });
    } else {
      STATE.selectedRowKey = null;
    }
    syncToolbarUI();
    toast('🗑 Deleted layer "' + removedName + '" (Undo available)');
    return true;
  }


  /* ======================== LIVE MIDI RECORDING COMMIT ======================== */
  function commitRecordedClip(r, startBeat, durationBeats, notes, drums) {
    if (!r || !r.tr) return null;
    pushUndo('Record MIDI clip');
    var sb = STATE.snapOn ? snapBeat(startBeat, 'floor') : round3(Math.max(0, startBeat));
    var rawEnd = Math.max(sb + MIN_CLIP_BEATS, startBeat + Math.max(MIN_CLIP_BEATS, durationBeats));
    var endBeat = STATE.snapOn ? snapBeat(rawEnd, 'ceil') : round3(rawEnd);
    var db = Math.max(MIN_CLIP_BEATS, round3(endBeat - sb));

    var relNotes = [];
    if (r.tr.role === 'drums') {
      (drums || []).forEach(function (d) {
        var b = round3(Math.max(0, (d.beat != null ? d.beat : 0) - sb));
        if (b >= db) db = round3(b + 0.5);
        relNotes.push({ beat: b, len: 0.25, row: d.row || d.name || 'kick', vel: d.vel || 115 });
      });
    } else {
      (notes || []).forEach(function (n) {
        var b = round3(Math.max(0, (n.beat != null ? n.beat : 0) - sb));
        var len = Math.max(0.25, round3(n.len || 0.25));
        if (b + len > db) db = STATE.snapOn ? snapBeat(b + len, 'ceil') : round3(b + len);
        relNotes.push({ beat: b, midi: n.midi, len: len, vel: n.vel || 100 });
      });
    }

    var clips = ensureClips(r);
    var clip = {
      id: uid('rec'),
      kind: 'midi',
      name: r.name + ' Rec',
      startBeat: sb,
      durationBeats: Math.max(MIN_CLIP_BEATS, round3(db)),
      offsetBeat: 0,
      notes: relNotes
    };
    clips.push(clip);
    clips.sort(function (a, b) { return a.startBeat - b.startBeat; });
    syncTrackFromClips(r);

    STATE.selectedRowKey = rowKey(r);
    STATE.selectedClipId = clip.id;
    selectLayer(STATE.selectedRowKey, { keepClip: true });
    return clip;
  }

  /* ======================== CONTINUOUS TIMELINE PLAYBACK ======================== */
  var playGeneration = 0;
  var midiBuses = new Map();
  function releaseSeekAudio() {
    var br = BRIDGE();
    var ctx = (br && br.context && br.context()) || (LAB() && LAB().ac && LAB().ac());
    if (!ctx) return;
    var now = ctx.currentTime;
    STATE.activeAudioSources.forEach(function (src) {
      try {
        var g = src.__sdgGain;
        if (g) {
          var v = g.gain.value;
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(v, now);
          g.gain.linearRampToValueAtTime(0, now + 0.008);
          src.stop(now + 0.01);
        } else src.stop();
      } catch (e) {}
    });
    STATE.activeAudioSources = [];
    midiBuses.forEach(function (bus) {
      try {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(0, now + 0.008);
        setTimeout(function () { try { bus.disconnect(); } catch (e) {} }, 100);
      } catch (e) {}
    });
    midiBuses = new Map();
  }

  function stopContinuousPlayback() {
    if (!STATE.playing) return;
    STATE.playing = false;
    window.galaSparkPlaying = false;
    if (STATE.playTimer) { clearInterval(STATE.playTimer); STATE.playTimer = null; }
    if (STATE.playRaf) { cancelAnimationFrame(STATE.playRaf); STATE.playRaf = 0; }
    STATE.activeAudioSources.forEach(function (src) {
      try { src.stop(); } catch (e) {}
    });
    STATE.activeAudioSources = [];
    /* Normal stop keeps the existing note release; retire buses after the release tails. */
    midiBuses.forEach(function (bus) {
      setTimeout(function () { try { bus.disconnect(); } catch (e) {} }, 4000);
    });
    midiBuses = new Map();
    var sd = SD();
    if (sd && typeof sd.syncToggles === 'function') sd.syncToggles();
    paintPlayButtons(false);
  }

  function paintPlayButtons(playing) {
    var sd = SD();
    if (!sd || !sd.ICON) return;
    ['sdPlay', 'sdPlayP'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      var want = playing ? 'pause' : 'play';
      if (b.getAttribute('data-ic') !== want) {
        b.innerHTML = sd.ICON[want];
        b.setAttribute('data-ic', want);
        b.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      }
    });
  }

  function playMetronomeClick(ctx, t, accent) {
    try {
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.12, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.065);
    } catch (e) {}
  }

  function schedulePlaybackWindow(b0, b1, t0, bSec, chase) {
    var br = BRIDGE();
    var ctx = STATE.offlineCtx || (br && br.context && br.context()) || (LAB() && LAB().ac && LAB().ac());
    if (!ctx) return;
    var sd = SD();
    var rs = rows();
    var anySolo = rs.some(function (r) { return r.tr && r.tr.solo; });
    var layerSoloKey = sd && sd.layerSoloKey;

    var tp = sd && sd.tpSettings && sd.tpSettings();
    if (tp && tp.metro) {
      var m = getMeter();
      var firstTick = Math.ceil((b0 - 1e-6) / m.unit);
      var lastTick = Math.floor((b1 - 1e-6) / m.unit);
      for (var tk = firstTick; tk <= lastTick; tk++) {
        var tickBeat = tk * m.unit;
        if (tickBeat >= b0 && tickBeat < b1) {
          var isDownbeat = (tk % m.ticksPerBar) === 0;
          playMetronomeClick(ctx, t0 + (tickBeat - b0) * bSec, isDownbeat);
        }
      }
    }

    rs.forEach(function (r) {
      if (!r || !r.tr) return;
      var rk = rowKey(r);
      if (layerSoloKey) {
        if (rk !== layerSoloKey) return;
      } else {
        if (r.tr.mute) return;
        if (anySolo && !r.tr.solo) return;
      }

      var clips = ensureClips(r);
      var vol = (typeof r.tr.vol === 'number') ? r.tr.vol : 0.85;

      if (r.kind === 'audio') {
        if (!r.tr.buffer) return;
        clips.forEach(function (c) {
          var cycles = [{ at: c.startBeat, len: c.durationBeats }];
          if (c.looped && c.loopLenBeats > 0 && (c.durationBeats > c.loopLenBeats + 1e-4 || c.audioLoopPhase > 0)) {
            cycles = [];
            var LL = Math.max(MIN_CLIP_BEATS, +c.loopLenBeats);
            var phase = Math.max(0, +c.audioLoopPhase || 0) % LL;
            if (phase > 1e-4) {
              var firstLen = Math.min(LL - phase, c.durationBeats);
              cycles.push({ at: c.startBeat, len: firstLen, phase: phase });
              for (var pos = firstLen; pos < c.durationBeats - 1e-4 && cycles.length < 4096; pos += LL) {
                cycles.push({ at: c.startBeat + pos, len: Math.min(LL, c.durationBeats - pos) });
              }
            } else {
              for (var kk = 0; kk * LL < c.durationBeats - 1e-4 && kk < 4096; kk++) {
                cycles.push({ at: c.startBeat + kk * LL, len: Math.min(LL, c.durationBeats - kk * LL) });
              }
            }
          }
          cycles.forEach(function (cy) {
          var startsHere = cy.at >= b0 && cy.at < b1;
          var resume = !startsHere && chase && cy.at < b0 && cy.at + cy.len > b0 + 1e-6;
          if (startsHere || resume) {
            try {
              var into = resume ? (b0 - cy.at) : 0;
              var offsetSec = Math.max(0, ((c.offsetBeat || 0) + (cy.phase || 0) + into) * bSec);
              if (offsetSec >= r.tr.buffer.duration) return;
              var src = ctx.createBufferSource();
              src.buffer = r.tr.buffer;
              var g = ctx.createGain();
              g.gain.value = vol;
              src.connect(g);
              var dest = STATE.offlineCtx ? ctx.destination : ((br && br.masterIn && br.masterIn()) || ctx.destination);
              g.connect(dest);
              var when = t0 + ((cy.at + into) - b0) * bSec;
              var durSec = Math.max(0.05, (cy.len - into) * bSec);
              if (c.looped || c.splitFadeIn || c.splitFadeOut || resume) durSec = Math.max(0.005, Math.min(durSec, r.tr.buffer.duration - offsetSec));

              var fi = 0, fo = 0, overlapNext = false;
              if (!c.looped && (c.splitFadeIn || c.splitFadeOut)) {
                var clipEndB = c.startBeat + c.durationBeats;
                var nextCont = clips.some(function (o) {
                  return o !== c && o.kind === 'audio' && !o.looped && Math.abs(o.startBeat - clipEndB) < 0.002 &&
                    Math.abs((c.offsetBeat || 0) + c.durationBeats - (o.offsetBeat || 0)) < 0.002;
                });
                if (c.splitFadeIn && !resume) fi = Math.min(+c.splitFadeIn, durSec / 3);
                if (c.splitFadeOut) {
                  fo = Math.min(+c.splitFadeOut, durSec / 3);
                  if (nextCont && offsetSec + durSec + fo <= r.tr.buffer.duration) overlapNext = true;
                }
              }
              if (resume) fi = Math.min(0.005, durSec / 3);
              if (fi || fo) {
                var endT = when + durSec;
                g.gain.setValueAtTime(fi ? 0 : vol, when);
                if (fi) g.gain.linearRampToValueAtTime(vol, when + fi);
                if (fo) {
                  if (overlapNext) {
                    g.gain.setValueAtTime(vol, endT);
                    g.gain.linearRampToValueAtTime(0, endT + fo);
                    durSec += fo;
                  } else {
                    g.gain.setValueAtTime(vol, Math.max(when + fi, endT - fo));
                    g.gain.linearRampToValueAtTime(0, endT);
                  }
                }
              }
              src.start(when, offsetSec, durSec);
              src.__sdgGain = g;
              STATE.activeAudioSources.push(src);
              src.onended = function () {
                var i = STATE.activeAudioSources.indexOf(src);
                if (i >= 0) STATE.activeAudioSources.splice(i, 1);
                try { src.disconnect(); g.disconnect(); } catch (e) {}
              };
            } catch (e) {}
          }
          });
        });
        return;
      }

      if (!br) return;
      var dest = null;
      try {
        var ch = !STATE.offlineCtx && br.ensureChain && br.ensureChain(r.tr);
        dest = STATE.offlineCtx ? ctx.destination : ((ch && ch.input) || (br.masterIn && br.masterIn()) || ctx.destination);
      } catch (e) { dest = ctx.destination; }

      var stepDur = bSec / 4;
      clips.forEach(function (c) {
        var cStart = c.startBeat;
        var cEnd = c.startBeat + c.durationBeats;
        if (cEnd <= b0 || cStart >= b1) return;
        var voiceDest = dest;
        if (!STATE.offlineCtx && dest && STATE.playing) {
          try {
            var bus = midiBuses.get(dest);
            if (!bus || bus.context !== ctx) {
              bus = ctx.createGain();
              bus.gain.value = 1;
              bus.connect(dest);
              midiBuses.set(dest, bus);
            }
            voiceDest = bus;
          } catch (e) { voiceDest = dest; }
        }
        br.withVoice(ctx, voiceDest, function () {
          clipSoundingNotes(c).forEach(function (n) {
            var nb = cStart + n.beat;
            var noteEnd = nb + (n.len || 0.25);
            var leftTrimmed = false;
            if (nb < cStart - 1e-5) {
              if (c.looped || r.tr.role === 'drums' || noteEnd <= cStart + 1e-5) return;
              nb = cStart;
              leftTrimmed = true;
            }
            if (nb >= cEnd - 1e-5) return;
            var chased = false;
            if (chase && !c.looped && r.tr.role !== 'drums' && nb < b0 - 1e-6 && Math.min(noteEnd, cEnd) > b0 + 1e-5) {
              nb = b0;
              chased = true;
            }
            if (nb >= b0 && nb < b1) {
              var when = t0 + (nb - b0) * bSec;
              if (r.tr.role === 'drums') {
                if (n.row === 'cymbal') br.playTone('Cymbals', 72, when, 1, stepDur, vol);
                else br.playDrum(n.row || 'kick', when, vol);
              } else {
                var noteLen = (leftTrimmed || chased) ? Math.min(noteEnd, cEnd) - nb : Math.min(n.len || 0.25, cEnd - nb);
                var durSteps = Math.max(0.5, noteLen * 4);
                br.playTone(r.tr.inst || 'Grand Piano', n.midi != null ? n.midi : 60, when, durSteps, stepDur, vol);
              }
            }
          });
        });
      });
    });
  }

  function startContinuousPlayback(fromBeat) {
    if (window.sparkIosAudioFixV1 && typeof window.sparkIosAudioFixV1.wake === 'function') {
      try { window.sparkIosAudioFixV1.wake(); } catch (e) {}
    }
    var L = LAB();
    if (L && typeof L.ac === 'function') { try { L.ac(); } catch (e) {} }
    var br = BRIDGE();
    var ctx = (br && br.context && br.context()) || (L && L.ac && L.ac());
    if (!ctx) return false;
    if (ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }

    STATE.playing = true;
    window.galaSparkPlaying = true;
    STATE.playBeat = Math.max(0, fromBeat != null ? fromBeat : STATE.cursorBeat);
    STATE.playNextBeat = STATE.playBeat;
    STATE.playNextAudioT = ctx.currentTime + 0.12;
    var lastAudioT = STATE.playNextAudioT;
    var cachedLoopOn = false, cachedLoopStart = 0, cachedLoopEnd = computeTotalBars() * getMeter().beatsPerBar;
    var lastHudMs = 0;
    var chaseNext = true;

    var sd = SD();
    paintPlayButtons(true);

    function pump() {
      if (!STATE.playing) return;
      var now = ctx.currentTime;
      var bSec = beatSec();
      var m = getMeter();
      var tp = sd && sd.tpSettings && sd.tpSettings();
      var loopOn = !!(tp && tp.loop);
      var loopStart = loopOn ? Math.max(0, ((tp.loopA || 1) - 1) * m.beatsPerBar) : 0;
      var loopEnd = loopOn ? Math.max(loopStart + m.beatsPerBar, (tp.loopB || 4) * m.beatsPerBar) : computeTotalBars() * m.beatsPerBar;
      cachedLoopOn = loopOn; cachedLoopStart = loopStart; cachedLoopEnd = loopEnd;

      var lookAheadSec = 0.20;
      var chunkBeats = 0.25;
      if (STATE.playNextAudioT < now - 0.06) {
        /* Already scheduled audio continues through a scheduling delay; do not start it twice. */
        var skippedSec = now + 0.02 - STATE.playNextAudioT;
        STATE.playNextAudioT = now + 0.02;
        STATE.playNextBeat += skippedSec / bSec;
        if (loopOn && STATE.playNextBeat >= loopEnd) {
          STATE.playNextBeat = loopStart + ((STATE.playNextBeat - loopStart) % Math.max(0.25, loopEnd - loopStart));
        }
      }
      var guard = 0;
      while (STATE.playNextAudioT < now + lookAheadSec && guard++ < 16) {
        var b0 = STATE.playNextBeat;
        var b1 = b0 + chunkBeats;
        if (loopOn && b1 > loopEnd) {
          schedulePlaybackWindow(b0, loopEnd, STATE.playNextAudioT, bSec, chaseNext);
          chaseNext = true;
          var rem = loopEnd - b0;
          STATE.playNextAudioT += rem * bSec;
          STATE.playNextBeat = loopStart;
        } else {
          schedulePlaybackWindow(b0, b1, STATE.playNextAudioT, bSec, chaseNext);
          chaseNext = false;
          STATE.playNextAudioT += chunkBeats * bSec;
          STATE.playNextBeat = b1;
          if (!loopOn && STATE.playNextBeat >= loopEnd) {
            stopContinuousPlayback();
            return;
          }
        }
      }
      if (now > lastAudioT) {
        var dt = now - lastAudioT;
        lastAudioT = now;
        STATE.playBeat += dt / bSec;
        if (loopOn && STATE.playBeat >= loopEnd) {
          STATE.playBeat = loopStart + ((STATE.playBeat - loopStart) % Math.max(0.25, loopEnd - loopStart));
        }
      }
      window.galaSparkSongStep = STATE.playBeat * 4;
      window.galaSparkStep = (STATE.playBeat * 4) % 16;
    }

    function frame(rafTs) {
      if (!STATE.playing) return;
      var bSec = beatSec();
      var now = ctx.currentTime;
      var liveBeat = STATE.playBeat + (now > lastAudioT ? (now - lastAudioT) / bSec : 0);
      if (cachedLoopOn && liveBeat >= cachedLoopEnd) {
        liveBeat = cachedLoopStart + ((liveBeat - cachedLoopStart) % Math.max(0.25, cachedLoopEnd - cachedLoopStart));
      }
      if (sd && typeof sd.movePlayhead === 'function') sd.movePlayhead(liveBeat * 4);
      // Throttle HUD text writes to ~15fps to avoid layout/DOM churn while keeping playhead silky 60fps
      if (!lastHudMs || (rafTs - lastHudMs) >= 64) {
        lastHudMs = rafTs;
        var bVal = Math.max(0, liveBeat || 0);
        var mNow = getMeter();
        var barN = Math.floor(bVal / mNow.beatsPerBar + 1e-6) + 1;
        var inBarN = bVal - (barN - 1) * mNow.beatsPerBar;
        var beatN = Math.min(mNow.ticksPerBar, Math.floor(inBarN / mNow.unit + 1e-6) + 1);
        var fracN = Math.max(0, inBarN - (beatN - 1) * mNow.unit);
        var tickN = Math.min(4, Math.floor((fracN / mNow.unit) * 4 + 1e-6) + 1);
        var barS = String(barN).padStart(3, '0'), beatS = String(beatN), tickS = String(tickN);
        ['sdPosBig', 'sdPosBigP'].forEach(function (id) {
          var e = $(id); if (!e) return;
          if (!e.__bbtNodes) {
            e.innerHTML = '<span></span><i>·</i><span></span><i>·</i><span></span>';
            var sp = e.querySelectorAll('span');
            e.__bbtNodes = [sp[0].appendChild(document.createTextNode('')), sp[1].appendChild(document.createTextNode('')), sp[2].appendChild(document.createTextNode(''))];
          }
          var bn = e.__bbtNodes;
          if (bn[0].nodeValue !== barS) bn[0].nodeValue = barS;
          if (bn[1].nodeValue !== beatS) bn[1].nodeValue = beatS;
          if (bn[2].nodeValue !== tickS) bn[2].nodeValue = tickS;
        });
        var secs = liveBeat * bSec;
        var mins = Math.floor(secs / 60);
        var remS = (secs % 60).toFixed(3).padStart(6, '0');
        var tStr = String(mins).padStart(2, '0') + ':' + remS;
        ['sdTime', 'sdTimeP'].forEach(function (id) { var e = $(id); if (!e) return; var tn = e.firstChild; if (tn && tn.nodeType === 3 && !tn.nextSibling) { if (tn.nodeValue !== tStr) tn.nodeValue = tStr; } else if (e.textContent !== tStr) e.textContent = tStr; });
      }
      STATE.playRaf = requestAnimationFrame(frame);
    }

    var generation = ++playGeneration;
    var basePump = pump, baseFrame = frame;
    pump = function () { if (generation === playGeneration) basePump(); };
    frame = function (ts) { if (generation === playGeneration) baseFrame(ts); };
    STATE.playTimer = setInterval(pump, 35);
    pump();
    STATE.playRaf = requestAnimationFrame(frame);
    return true;
  }

  function seekTo(beat) {
    var maxBeat = computeTotalBars() * getMeter().beatsPerBar;
    var b = clamp(isFinite(+beat) ? +beat : 0, 0, Math.max(0, maxBeat - 0.001));
    b = round3(b);
    var lp = window.sparkSongLoopRegionV1;
    if (STATE.playing && lp && lp.get) {
      var lg = lp.get();
      if (lg && lg.on && (b < lg.loopStartBeat - 1e-6 || b >= lg.loopEndBeat - 1e-6)) {
        /* Keep the requested position visible, but loop playback must stay inside the cycle. */
        toast('Song loop is on. Turn Loop off to play outside the cycle, or seek inside the gold loop.');
      }
    }
    STATE.cursorBeat = b;
    var sd = SD();
    if (sd) {
      sd.cursor = round3(b * 4);
      if (sd.movePlayhead) sd.movePlayhead(b * 4);
    }
    var ph = formatPosBBT(b);
    ['sdPosBig', 'sdPosBigP'].forEach(function (id) { var el = $(id); if (el) el.innerHTML = ph; });
    var secs = b * beatSec();
    var mins = Math.floor(secs / 60);
    var time = String(mins).padStart(2, '0') + ':' + (secs - mins * 60).toFixed(3).padStart(6, '0');
    ['sdTime', 'sdTimeP'].forEach(function (id) { var el = $(id); if (el) el.textContent = time; });
    window.galaSparkSongStep = b * 4;
    if (STATE.playing) {
      releaseSeekAudio();
      stopContinuousPlayback();
      startContinuousPlayback(b);
      if (sd && sd.movePlayhead) sd.movePlayhead(b * 4);
    }
    return b;
  }

  /* ======================== STYLES ======================== */
  function injectStyles() {
    if ($('sdgStyleV1')) return;
    var st = document.createElement('style');
    st.id = 'sdgStyleV1';
    st.textContent = [
      '/* Hide legacy fixed 4-section blocks row completely */',
      '#sp2SecRow{display:none!important}',
      '#sdRuler .sec{display:none!important}',
      '',
      '/* Continuous metric grid lines on lanes */',
      '#sdApp .lane{',
      '  background-image:',
      '    linear-gradient(90deg, rgba(160,195,255,.22) 1px, transparent 1px),',
      '    linear-gradient(90deg, rgba(140,170,255,.08) 1px, transparent 1px)!important;',
      '  background-size: var(--ppb,72px) 100%, var(--sdg-beat-px,18px) 100%!important;',
      '}',
      '#sdRuler .bar .tk.accent{height:10px;background:rgba(212,175,55,.65)}',
      '',
      '/* Selected Layer unmistakable highlight */',
      '#sdHeads .head.sdg-selected{',
      '  background:linear-gradient(90deg,rgba(34,211,238,.22),rgba(167,139,250,.10))!important;',
      '  box-shadow:inset 3px 0 0 #22D3EE, inset 0 1px 0 rgba(34,211,238,.45), inset 0 -1px 0 rgba(34,211,238,.45)!important;',
      '}',
      '#sdLanes .lane.sdg-selected, #sdArrInner .lane.sdg-selected{',
      '  background-color:rgba(34,211,238,.065)!important;',
      '  box-shadow:inset 0 1px 0 rgba(34,211,238,.28), inset 0 -1px 0 rgba(34,211,238,.28);',
      '}',
      '#sdArrInner .card.sdg-selected > .chead{',
      '  box-shadow:inset 3px 0 0 #22D3EE, inset 0 1px 0 rgba(34,211,238,.55), inset 0 -1px 0 rgba(34,211,238,.55)!important;',
      '  background:linear-gradient(180deg,#13274a,#0a152e)!important;',
      '}',
      '.sdg-rec-badge{',
      '  display:inline-flex;align-items:center;gap:3px;padding:1px 5px;border-radius:4px;',
      '  font:700 9px/1.2 var(--font-brand,system-ui);letter-spacing:.08em;text-transform:uppercase;',
      '  background:rgba(34,211,238,.22);color:#7ff0ff;border:1px solid rgba(34,211,238,.55);flex:none;',
      '}',
      '',
      '/* Variable-length clips + generous left/right touch resize handles */',
      '#sdApp .clip{min-width:14px;box-sizing:border-box;user-select:none;-webkit-user-select:none;touch-action:none}',
      '#sdApp .clip .lab{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:0 10px}',
      '#sdApp .clip .lab .sdg-len{font:700 9px/1 var(--font-num,monospace);opacity:.88;background:rgba(4,9,20,.28);padding:1px 4px;border-radius:3px;flex:none}',
      '#sdApp .clip .sdg-h{',
      '  position:absolute;top:0;bottom:0;width:24px;z-index:4;cursor:ew-resize;touch-action:none;',
      '  display:flex;align-items:center;justify-content:center;',
      '}',
      '#sdApp .clip .sdg-h.l{left:0;justify-content:flex-start;padding-left:4px}',
      '#sdApp .clip .sdg-h.r{right:0;justify-content:flex-end;padding-right:4px}',
      '/* HB-85: bigger, clearly grabbable trim handles (extend slightly outside the clip edge) */',
      '#sdApp .clip .sdg-h{width:26px;cursor:ew-resize}',
      '#sdApp .clip .sdg-h.l{left:-6px;padding-left:8px}',
      '#sdApp .clip .sdg-h.r{right:-6px;padding-right:8px}',
      '@media (max-width:900px){#sdApp .clip .sdg-h{width:30px}#sdApp .clip .sdg-h.l{left:-8px;padding-left:10px}#sdApp .clip .sdg-h.r{right:-8px;padding-right:10px}}',
      '#sdApp .clip .sdg-h::after{height:62%;min-height:22px}',
      '#sdApp .clip.sdg-looped .sdg-h.r::after{background:#FFD166;width:4px;box-shadow:0 0 6px rgba(255,209,102,.8)}',
      '#sdApp .clip.sdg-looped{box-shadow:inset 0 0 0 1px rgba(255,209,102,.45)}',
      '#sdApp .clip.sdg-looped .lab::before{content:"🔁";font-size:10px;margin-right:3px;flex:none}',
      '/* HB-90: always-visible gold Loop-Extend pull handle on the right edge of a looped clip */',
      '#sdApp .clip.sdg-looped{overflow:visible}',
      '#sdApp .clip.sdg-looped .sdg-h.r{width:36px;right:0;padding:0 3px 0 0;justify-content:flex-end;z-index:7;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;background:linear-gradient(90deg,rgba(255,209,102,0),rgba(255,209,102,.22))}',
      '#sdApp .clip.sdg-looped .sdg-h.r::after{content:"↻";display:flex;align-items:center;justify-content:center;width:18px;height:70%;min-height:30px;max-height:64px;border-radius:7px;background:linear-gradient(180deg,#FFE08A,#FFC53D);color:#2a1d00;font:900 15px/1 system-ui;box-shadow:0 0 0 1px rgba(255,240,190,.9),0 0 10px rgba(255,209,102,.75);text-shadow:none}',
      '#sdApp .clip.sdg-looped .sdg-h.r::before{content:"";position:absolute;right:24px;top:50%;width:3px;height:34%;min-height:14px;transform:translateY(-50%);border-radius:2px;background:rgba(255,209,102,.85);box-shadow:5px 0 0 rgba(255,209,102,.55)}',
      '#sdApp .clip.sdg-looped.sdg-dragging .sdg-h.r::after{background:#22D3EE;color:#021018;box-shadow:0 0 0 1px #b8f6ff,0 0 12px rgba(34,211,238,.9)}',
      '@media (max-width:900px){#sdApp .clip.sdg-looped .sdg-h.r{width:44px;right:0;padding-right:3px}#sdApp .clip.sdg-looped .sdg-h.r::after{width:22px;font-size:17px}#sdApp .clip.sdg-looped .sdg-h.r::before{right:28px}}',
      'body.sp2-mobile #sdApp .clip.sdg-looped .sdg-h.r{width:44px}',
      '#sdApp .clip .sdg-h::after{',
      '  content:"";width:3px;height:52%;border-radius:2px;background:rgba(255,255,255,.55);',
      '  box-shadow:0 0 4px rgba(0,0,0,.6);',
      '}',
      '#sdApp .clip.sel .sdg-h::after, #sdApp .clip .sdg-h:hover::after{background:#fff;width:4px}',
      '#sdApp .clip.sdg-dragging{z-index:9;opacity:.92;box-shadow:0 8px 24px rgba(0,0,0,.55),0 0 0 2px #22D3EE}',
      '.sdg-drag-tip{',
      '  position:fixed;z-index:99999;pointer-events:none;padding:4px 8px;border-radius:6px;',
      '  background:rgba(7,13,30,.95);border:1px solid #22D3EE;color:#E6F8FF;',
      '  font:700 11px/1.2 var(--font-num,monospace);box-shadow:0 4px 16px rgba(0,0,0,.5);',
      '}',
      '',
      '/* Arranger metric toolbar (Desktop) */',
      '#sdTools{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;gap:6px}',
      '#sdTools::-webkit-scrollbar{display:none}',
      '#sdTools .sdg-ctrl{min-height:44px;height:44px;flex:none;white-space:nowrap}',
      '#sdTools .sdg-btn{',
      '  min-height:44px;height:44px;padding:0 10px;border-radius:8px;font-size:12px;font-weight:700;',
      '  color:var(--text,#eef4ff);background:rgba(18,28,56,.78);border:1px solid var(--edge-soft,rgba(140,170,255,.28));',
      '  cursor:pointer;display:inline-flex;align-items:center;gap:4px;flex:none;white-space:nowrap;',
      '}',
      '#sdTools .sdg-btn:hover{border-color:rgba(34,211,238,.6)}',
      '#sdTools .sdg-btn.on{color:#7ff0ff;border-color:#22D3EE;background:rgba(34,211,238,.18)}',
      '#sdTools .sdg-btn:disabled{opacity:.42;cursor:not-allowed}',
      '#sdTools .sdg-sel{',
      '  min-height:44px;height:44px;padding:0 8px;border-radius:8px;font-size:12px;font-weight:700;',
      '  color:#eef4ff;background:rgba(18,28,56,.92);border:1px solid var(--edge-soft,rgba(140,170,255,.28));',
      '  cursor:pointer;flex:none;',
      '}',
      '#sdTools .sdg-sel option{background:#0b1328;color:#eef4ff}',
      '.sdg-layer-pill{',
      '  display:inline-flex;align-items:center;gap:5px;height:36px;padding:0 10px;border-radius:999px;',
      '  background:rgba(34,211,238,.14);border:1px solid rgba(34,211,238,.45);color:#aef6ff;',
      '  font:700 12px/1 system-ui;white-space:nowrap;flex:none;max-width:220px;overflow:hidden;text-overflow:ellipsis;',
      '}',
      '',
      '/* iPhone Arranger metric toolbar (compact single scrollable strip, 0 page overflow) */',
      '#sdgPhoneBar{display:none}',
      '@media (max-width:900px){',
      '  #sdApp[data-pv="arr"] #sdgPhoneBar{',
      '    display:flex!important;align-items:center;gap:5px;position:absolute;top:0;left:0;right:0;height:48px;',
      '    padding:2px 6px;box-sizing:border-box;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;',
      '    background:rgba(7,12,26,.95);border-bottom:1px solid var(--line,rgba(140,170,255,.2));z-index:8;',
      '    -webkit-overflow-scrolling:touch;',
      '  }',
      '  #sdgPhoneBar::-webkit-scrollbar{display:none}',
      '  #sdgPhoneBar .sdg-btn, #sdgPhoneBar .sdg-sel{',
      '    min-height:44px;height:44px;padding:0 8px;border-radius:8px;font-size:12px;font-weight:700;',
      '    color:#eef4ff;background:rgba(18,28,56,.9);border:1px solid rgba(140,170,255,.32);flex:none;white-space:nowrap;',
      '  }',
      '  #sdgPhoneBar .sdg-btn.on{color:#7ff0ff;border-color:#22D3EE;background:rgba(34,211,238,.18)}',
      '  #sdApp[data-pv="arr"] #sdView > #sdArr{top:48px!important}',
      '  body.sp2-mobile #sdApp .clip .sdg-h{width:28px}',
      '}',
      '@media (prefers-reduced-motion:reduce){',
      '  #sdApp .clip, #sdApp .sdg-btn{transition:none!important;animation:none!important}',
      '}',
      '/* Ruler seeking and clip trimming */',
      '#sdApp #sdRulerScroll,#sdView #sdRulerScroll,#sdArrInner>#sdRulerScroll,#sdRulerScroll{height:44px!important;min-height:44px;cursor:text;touch-action:none!important;user-select:none;-webkit-user-select:none}',
      '#sdRuler{touch-action:none!important;cursor:text}',
      '#sdRuler .bar b{top:17px}',
      '#sdgRulerTip{position:fixed;z-index:100000;pointer-events:none;padding:4px 8px;border-radius:6px;background:#07111f;border:1px solid #22d3ee;color:#e6f8ff;font:700 12px/1.2 var(--font-num,monospace);white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.45)}',
      '#sdgRulerTip[hidden]{display:none!important}',
      '#sdApp .clip .sdg-h{cursor:ew-resize!important;box-sizing:border-box;min-width:12px}',
      '@media (pointer:coarse){#sdApp .clip .sdg-h{width:32px}}',
      '#sdApp .clip{-webkit-touch-callout:none}',
      '#smsjContextMenu{position:fixed;z-index:100001;min-width:220px;padding:6px;border-radius:12px;background:#0b1224;border:1px solid rgba(167,139,250,.65);box-shadow:0 10px 30px rgba(0,0,0,.55)}',
      '#smsjContextMenu button{display:flex;align-items:center;width:100%;min-height:44px;padding:0 12px;border:0;border-radius:8px;background:transparent;color:#f1f5ff;font:600 14px system-ui,sans-serif;text-align:left;cursor:pointer}',
      '#smsjContextMenu button:hover,#smsjContextMenu button:focus-visible{background:#263254;outline:none}',
      '#smsjContextMenu button:disabled{opacity:.45;cursor:default}',
      '@media (prefers-reduced-motion:reduce){#sdgRulerTip,#smsjContextMenu{transition:none!important;animation:none!important}}',
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ======================== TOOLBAR UI ======================== */
  function meterOptionsHTML() {
    return Object.keys(METERS).map(function (k) {
      return '<option value="' + k + '"' + (k === STATE.meterKey ? ' selected' : '') + '>' + k + '</option>';
    }).join('');
  }

  function gridOptionsHTML() {
    return GRID_OPTS.map(function (o) {
      return '<option value="' + o.id + '"' + (o.id === STATE.grid ? ' selected' : '') + '>' + o.label + '</option>';
    }).join('');
  }

  function mountToolbars() {
    var tools = $('sdTools');
    if (tools && !$('sdgMeter')) {
      var oldSnap = $('sdSnap');
      if (oldSnap && oldSnap.parentNode && oldSnap.parentNode.tagName === 'LABEL') {
        oldSnap.parentNode.style.display = 'none';
      }

      var frag = document.createElement('div');
      frag.id = 'sdgDeskGroup';
      frag.style.cssText = 'display:inline-flex;align-items:center;gap:5px;flex:none';
      frag.innerHTML =
        '<select id="sdgMeter" class="sdg-sel" aria-label="Time signature">' + meterOptionsHTML() + '</select>' +
        '<button type="button" id="sdgSnapBtn" class="sdg-btn on" aria-pressed="true" aria-label="Toggle snap to grid">Snap: ON</button>' +
        '<select id="sdgGrid" class="sdg-sel" aria-label="Grid snap division">' + gridOptionsHTML() + '</select>' +
        '<button type="button" id="sdgAddClip" class="sdg-btn" aria-label="Add clip on selected layer">＋ Clip</button>' +
        '<button type="button" id="sdgSplitClip" class="sdg-btn" aria-label="Split selected clip at playhead">✂ Split</button>' +
        '<button type="button" id="sdgDupClip" class="sdg-btn" aria-label="Duplicate selected clip">⧉ Dup</button>' +
        '<button type="button" id="sdgDelClip" class="sdg-btn" aria-label="Delete selected clip">🗑 Del</button>' +
        '<button type="button" id="sdgUndo" class="sdg-btn" aria-label="Undo arranger edit">↩ Undo</button>' +
        '<button type="button" id="sdgZoomOut" class="sdg-btn" aria-label="Zoom out timeline">−</button>' +
        '<button type="button" id="sdgZoomIn" class="sdg-btn" aria-label="Zoom in timeline">＋</button>' +
        '<span class="sdg-layer-pill" id="sdgLayerPill" title="Active layer for playing and recording">● Layer 1</span>';

      var sp = tools.querySelector('.sp');
      if (sp) tools.insertBefore(frag, sp);
      else tools.appendChild(frag);
      wireToolbarControls(frag, '');
    }

    var view = $('sdView');
    if (view && !$('sdgPhoneBar')) {
      var pb = document.createElement('div');
      pb.id = 'sdgPhoneBar';
      pb.setAttribute('role', 'toolbar');
      pb.setAttribute('aria-label', 'Arranger metric grid and clip tools');
      pb.innerHTML =
        '<select id="sdgMeterP" class="sdg-sel" aria-label="Time signature">' + meterOptionsHTML() + '</select>' +
        '<button type="button" id="sdgSnapBtnP" class="sdg-btn on" aria-pressed="true" aria-label="Toggle snap to grid">Snap: ON</button>' +
        '<select id="sdgGridP" class="sdg-sel" aria-label="Grid snap division">' + gridOptionsHTML() + '</select>' +
        '<button type="button" id="sdgAddClipP" class="sdg-btn" aria-label="Add clip">＋ Clip</button>' +
        '<button type="button" id="sdgSplitClipP" class="sdg-btn" aria-label="Split clip">✂ Split</button>' +
        '<button type="button" id="sdgDupClipP" class="sdg-btn" aria-label="Duplicate clip">⧉ Dup</button>' +
        '<button type="button" id="sdgDelClipP" class="sdg-btn" aria-label="Delete clip">🗑</button>' +
        '<button type="button" id="sdgUndoP" class="sdg-btn" aria-label="Undo">↩</button>' +
        '<button type="button" id="sdgZoomOutP" class="sdg-btn" aria-label="Zoom out">−</button>' +
        '<button type="button" id="sdgZoomInP" class="sdg-btn" aria-label="Zoom in">＋</button>';
      view.insertBefore(pb, view.firstChild);
      wireToolbarControls(pb, 'P');
    }
  }

  function wireToolbarControls(root, suffix) {
    var q = function (id) { return root.querySelector('#' + id + suffix); };
    var meterSel = q('sdgMeter');
    if (meterSel) meterSel.addEventListener('change', function () { setMeter(meterSel.value); });

    var snapBtn = q('sdgSnapBtn');
    if (snapBtn) snapBtn.addEventListener('click', function () {
      if (!STATE.snapOn && STATE.grid === 'off') STATE.grid = '1/4';
      setSnapOn(!STATE.snapOn);
    });

    var gridSel = q('sdgGrid');
    if (gridSel) gridSel.addEventListener('change', function () { setGrid(gridSel.value); });

    var addBtn = q('sdgAddClip');
    if (addBtn) addBtn.addEventListener('click', function () {
      var r = getSelectedRow();
      if (!r) { toast('Add a track first.'); return; }
      var at = STATE.playing ? STATE.playBeat : STATE.cursorBeat;
      createClip(r, at, getMeter().beatsPerBar);
    });

    var splitBtn = q('sdgSplitClip');
    if (splitBtn) splitBtn.addEventListener('click', function () {
      var sel = getSelectedClip();
      if (!sel) { toast('Select a clip to split.'); return; }
      var at = STATE.playing ? STATE.playBeat : STATE.cursorBeat;
      if (at <= sel.clip.startBeat + 0.05 || at >= sel.clip.startBeat + sel.clip.durationBeats - 0.05) {
        at = sel.clip.startBeat + sel.clip.durationBeats / 2;
      }
      splitClipAt(sel.row, sel.clip.id, at);
    });

    var dupBtn = q('sdgDupClip');
    if (dupBtn) dupBtn.addEventListener('click', duplicateSelectedClip);

    var delBtn = q('sdgDelClip');
    if (delBtn) delBtn.addEventListener('click', deleteSelectedClip);

    var undoBtn = q('sdgUndo');
    if (undoBtn) undoBtn.addEventListener('click', undo);

    var zOut = q('sdgZoomOut');
    if (zOut) zOut.addEventListener('click', function () { adjustZoom(-14); });

    var zIn = q('sdgZoomIn');
    if (zIn) zIn.addEventListener('click', function () { adjustZoom(14); });
  }

  function adjustZoom(delta) {
    var sd = SD();
    if (!sd) return;
    sd.ppb = clamp(Math.round((sd.ppb || 72) + delta), 32, 180);
    var zr = $('sdZoomR');
    if (zr) zr.value = String(Math.round(((sd.ppb - 32) / (180 - 32)) * 100));
    if (typeof sd.renderArrange === 'function') sd.renderArrange();
    if (typeof sd.movePlayhead === 'function') sd.movePlayhead((STATE.playing ? STATE.playBeat : STATE.cursorBeat) * 4);
  }

  function syncToolbarUI() {
    ['', 'P'].forEach(function (s) {
      var ms = $('sdgMeter' + s);
      if (ms && ms.value !== STATE.meterKey) ms.value = STATE.meterKey;
      var sb = $('sdgSnapBtn' + s);
      if (sb) {
        sb.classList.toggle('on', STATE.snapOn);
        sb.setAttribute('aria-pressed', String(STATE.snapOn));
        sb.textContent = STATE.snapOn ? 'Snap: ON' : 'Snap: OFF';
      }
      var gs = $('sdgGrid' + s);
      if (gs && gs.value !== STATE.grid) gs.value = STATE.grid;
      var hasClip = !!getSelectedClip();
      var sp = $('sdgSplitClip' + s); if (sp) sp.disabled = !hasClip;
      var dp = $('sdgDupClip' + s); if (dp) dp.disabled = !hasClip;
      var dl = $('sdgDelClip' + s); if (dl) dl.disabled = !hasClip;
      var un = $('sdgUndo' + s); if (un) un.disabled = STATE.undoStack.length === 0;
    });
    updatePlayerLayerBanner(getSelectedRow());
  }

  /* ======================== CUSTOM RENDERING ======================== */
  function hexA(hex, a) {
    var h = (hex || '#22D3EE').replace('#', '');
    var n = parseInt(h.length === 3 ? h.split('').map(function (c) { return c + c; }).join('') : h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function drawVariableClip(cv, r, clip) {
    if (!cv) return;
    var w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    if (clip.kind === 'audio') {
      var buf = r.tr && r.tr.buffer;
      g.fillStyle = hexA(r.color, 0.9);
      if (buf) {
        var ch = buf.getChannelData(0);
        var bSec = beatSec();
        var sStart = Math.floor(clamp((clip.offsetBeat || 0) * bSec, 0, buf.duration) * buf.sampleRate);
        var audioLooped = !!(clip.looped && clip.loopLenBeats > 0);
        var shownBeats = audioLooped ? Math.min(clip.durationBeats, Math.max(MIN_CLIP_BEATS, clip.loopLenBeats)) : clip.durationBeats;
        var sEnd = Math.floor(clamp(((clip.offsetBeat || 0) + shownBeats) * bSec, 0, buf.duration) * buf.sampleRate);
        var span = Math.max(1, sEnd - sStart);
        var cols = Math.max(1, Math.floor(w));
        var loopFrac = audioLooped ? Math.min(1, Math.max(MIN_CLIP_BEATS, clip.loopLenBeats) / Math.max(MIN_CLIP_BEATS, clip.durationBeats)) : 1;
        for (var x = 0; x < cols; x++) {
          var xx = x;
          if (audioLooped && loopFrac < 1) { var lp = loopFrac * cols; xx = x % lp; }
          var den = cols;
          if (audioLooped && loopFrac < 1) den = loopFrac * cols;
          var a0 = sStart + Math.floor((xx / den) * span);
          var a1 = sStart + Math.floor(((xx + 1) / den) * span);
          var peak = 0;
          var inc = Math.max(1, Math.floor((a1 - a0) / 24));
          for (var i = a0; i < a1 && i < ch.length; i += inc) {
            var v = Math.abs(ch[i]);
            if (v > peak) peak = v;
          }
          var hh = Math.max(2, peak * (h - 20) * 0.92);
          g.fillRect(x, 18 + ((h - 18) - hh) / 2, 1, hh);
        }
      } else {
        var cols2 = Math.max(1, Math.floor(w / 2));
        for (var x2 = 0; x2 < cols2; x2++) {
          var amp = 0.25 + 0.55 * Math.abs(Math.sin(x2 * 0.27) * Math.cos(x2 * 0.11));
          var hh2 = Math.max(3, amp * (h - 22));
          g.fillRect(x2 * 2, 18 + ((h - 18) - hh2) / 2, 1.5, hh2);
        }
      }
      if (clip.looped && clip.loopLenBeats > 0) {
        var La = Math.max(MIN_CLIP_BEATS, +clip.loopLenBeats);
        var ppba = w / Math.max(MIN_CLIP_BEATS, clip.durationBeats);
        g.save();
        for (var ka = 1; ka * La < clip.durationBeats - 1e-4 && ka < 2048; ka++) {
          var nxa = Math.round(ka * La * ppba) + 0.5;
          g.strokeStyle = 'rgba(255,255,255,.55)';
          g.lineWidth = 1;
          g.setLineDash([3, 3]);
          g.beginPath(); g.moveTo(nxa, 2); g.lineTo(nxa, h - 2); g.stroke();
        }
        g.restore();
      }
      return;
    }

    var notes = clipSoundingNotes(clip);
    var ppb = w / Math.max(MIN_CLIP_BEATS, clip.durationBeats);
    function drawLoopNotches() {
      if (!clip.looped) return;
      var L = Math.max(MIN_CLIP_BEATS, +clip.loopLenBeats || clip.durationBeats);
      g.save();
      for (var k = 1; k * L < clip.durationBeats - 1e-4 && k < 2048; k++) {
        var nx = Math.round(k * L * ppb) + 0.5;
        g.strokeStyle = 'rgba(255,255,255,.55)';
        g.lineWidth = 1;
        g.setLineDash([3, 3]);
        g.beginPath(); g.moveTo(nx, 2); g.lineTo(nx, h - 2); g.stroke();
        g.setLineDash([]);
        g.fillStyle = 'rgba(255,255,255,.75)';
        g.beginPath(); g.moveTo(nx - 4, 2); g.lineTo(nx + 4, 2); g.lineTo(nx, 7); g.closePath(); g.fill();
      }
      g.restore();
    }
    if (!notes.length) { drawLoopNotches(); return; }
    var topPad = 19, botPad = 4, availH = Math.max(10, h - topPad - botPad);

    if (r.tr && r.tr.role === 'drums') {
      var allRows = (r.tr.drums ? Object.keys(r.tr.drums) : ['kick', 'snare', 'hat', 'clap']);
      var nr = Math.max(1, allRows.length);
      g.fillStyle = hexA(r.color, 0.95);
      notes.forEach(function (n) {
        if (n.beat < 0 || n.beat >= clip.durationBeats) return;
        var ri = Math.max(0, allRows.indexOf(n.row));
        var y = topPad + (ri + 0.5) * (availH / nr);
        var x = n.beat * ppb + 2;
        g.beginPath();
        g.arc(x, y, 2.5, 0, Math.PI * 2);
        g.fill();
      });
    } else {
      var lo = 127, hi = 0;
      notes.forEach(function (n) { if (n.midi < lo) lo = n.midi; if (n.midi > hi) hi = n.midi; });
      if (hi - lo < 12) { var mid = (hi + lo) / 2; lo = mid - 6; hi = mid + 6; }
      g.fillStyle = hexA(r.color, 0.95);
      notes.forEach(function (n) {
        var crossesLeft = !clip.looped && n.beat < 0 && n.beat + (n.len || 0.25) > 0;
        if ((n.beat < 0 && !crossesLeft) || n.beat >= clip.durationBeats) return;
        var y = topPad + (1 - (n.midi - lo) / (hi - lo)) * Math.max(4, availH - 4);
        var shownBeat = crossesLeft ? 0 : n.beat;
        var x = shownBeat * ppb + 1;
        var ww = Math.max(3, Math.min(n.beat + (n.len || 0.25), clip.durationBeats) * ppb - shownBeat * ppb - 1);
        g.fillRect(x, y, ww, 3.5);
      });
    }
    drawLoopNotches();
  }

  function renderMetricRuler() {
    var ru = $('sdRuler');
    var sd = SD();
    if (!ru || !sd) return;
    var m = getMeter();
    var nb = computeTotalBars();
    var ppb = sd.ppb || 72;
    var html = '';
    for (var b = 0; b < nb; b++) {
      var ticks = '';
      if (ppb >= 34) {
        for (var k = 1; k < m.ticksPerBar; k++) {
          var isAcc = (k === m.accentTick);
          ticks += '<i class="tk' + (isAcc ? ' accent' : '') + '" style="left:' + ((k * ppb) / m.ticksPerBar).toFixed(2) + 'px"></i>';
        }
      }
      html += '<div class="bar" data-bar="' + (b + 1) + '" data-meter="' + m.label + '" style="left:' + (b * ppb) + 'px;width:' + ppb + 'px"><b>' + (b + 1) + '</b>' + ticks + '</div>';
    }
    html += '<div class="loopbg" id="sdLoopBg" hidden></div><div class="loop" id="sdLoopBar" hidden><i class="a" data-lh="a"></i><i class="b" data-lh="b"></i></div><div id="sdPhead"></div>';
    ru.innerHTML = html;
    ru.style.width = (nb * ppb) + 'px';
    if (typeof sd.renderLoop === 'function') { try { sd.renderLoop(); } catch (e) {} }
  }

  function laneClipsHTML(r) {
    var clips = ensureClips(r);
    var rk = rowKey(r);
    return clips.map(function (c) {
      var x = beatToPx(c.startBeat);
      var w = Math.max(16, beatToPx(c.durationBeats));
      var sel = (STATE.selectedClipId === c.id && STATE.selectedRowKey === rk);
      var lenBadge = formatLengthBadge(c.durationBeats);
      return '<div class="clip' + (sel ? ' sel' : '') + (c.kind === 'audio' ? ' audio-clip' : ' midi-clip') + (c.looped ? ' sdg-looped' : '') + '"' +
        ' data-row="' + rk + '"' +
        ' data-clip-id="' + esc(c.id) + '"' +
        ' data-start-beat="' + c.startBeat + '"' +
        ' data-dur-beats="' + c.durationBeats + '"' +
        (c.looped ? ' data-looped="1" data-loop-len="' + (c.loopLenBeats || c.durationBeats) + '"' : '') +
        ' data-a="' + round3(c.startBeat * 4) + '"' +
        ' data-b="' + round3((c.startBeat + c.durationBeats) * 4) + '"' +
        ' style="left:' + x.toFixed(2) + 'px;width:' + w.toFixed(2) + 'px;--tc:' + r.color + ';--tc2:' + r.color + ';--cc-edge:' + hexA(r.color, 0.72) + ';--cc-bg1:' + hexA(r.color, 0.28) + ';--cc-bg2:' + hexA(r.color, 0.12) + '"' +
        ' tabindex="0" role="button" aria-label="' + esc(c.name) + ', ' + esc(lenBadge) + '">' +
        '<canvas class="cc" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>' +
        '<div class="lab"><span>' + esc(c.name) + '</span><span class="sdg-len">' + esc(lenBadge) + '</span></div>' +
        '<span class="sdg-h l" data-edge="l" aria-label="Resize clip start" title="Drag to resize start"></span>' +
        '<span class="sdg-h r" data-edge="r" aria-label="' + (c.looped ? 'Drag to extend or shorten the loop' : 'Resize clip end') + '" title="' + (c.looped ? 'Drag to extend or shorten the loop' : 'Drag to resize length') + '"></span>' +
        '</div>';
    }).join('');
  }

  /* ======================== POINTER INTERACTIONS ======================== */
  var dragTip = null;
  function showDragTip(x, y, txt) {
    if (!dragTip) {
      dragTip = document.createElement('div');
      dragTip.className = 'sdg-drag-tip';
      document.body.appendChild(dragTip);
    }
    dragTip.textContent = txt;
    dragTip.style.left = Math.min(window.innerWidth - 180, Math.max(8, x + 12)) + 'px';
    dragTip.style.top = Math.max(8, y - 34) + 'px';
    dragTip.hidden = false;
  }
  function hideDragTip() {
    if (dragTip) dragTip.hidden = true;
  }

  var activeDrag = null;
  var cancelClipDrag = function () {};

  function beatFromClientX(laneEl, clientX) {
    var rect = laneEl.getBoundingClientRect();
    return Math.max(0, pxToBeat(clientX - rect.left));
  }

  /* While dragging a clip or its right edge near the right edge of the view, scroll the
     timeline along and keep adding bars so loops can be dragged as far as needed. */
  var edgeScrollTimer = null;
  function stopEdgeAutoScroll() {
    if (edgeScrollTimer) { clearInterval(edgeScrollTimer); edgeScrollTimer = null; }
  }
  function edgeAutoScrollTick() {
    var d = activeDrag;
    if (!d || !d.moved) { stopEdgeAutoScroll(); return; }
    var sc = timelineScroller();
    if (!sc) return;
    var rect = sc.getBoundingClientRect();
    var right = Math.min(rect.right, window.innerWidth);
    if (d.lastX < right - 44) { stopEdgeAutoScroll(); return; }
    var before = sc.scrollLeft;
    if (computeTotalBars() < MAX_BARS && before + sc.clientWidth >= sc.scrollWidth - ((SD() && SD().ppb) || 72) * 3) {
      growTimeline(GROW_BARS, { live: true });
    }
    sc.scrollLeft = before + 14;
    if (sc.scrollLeft === before) return;
    /* re-apply the drag at the same pointer position with the new scroll offset */
    applyDragAt(d);
  }
  function edgeAutoScroll(d) {
    var sc = timelineScroller();
    if (!sc) return;
    var rect = sc.getBoundingClientRect();
    var right = Math.min(rect.right, window.innerWidth);
    if (d.moved && d.lastX >= right - 44) {
      if (!edgeScrollTimer) edgeScrollTimer = setInterval(edgeAutoScrollTick, 40);
    } else stopEdgeAutoScroll();
  }
  var applyDragAt = function () {};

  /* HB-90: while dragging a looped clip's right edge, redraw the clip preview so the
     duplicated MIDI section (or repeated audio waveform) is visible live during the drag. */
  function previewLoopedResize(d, nextDur) {
    try {
      var cv = d.clipEl && d.clipEl.querySelector('canvas');
      if (!cv || !d.clip || !d.clip.looped) return;
      var L = Math.max(MIN_CLIP_BEATS, +d.clip.loopLenBeats || d.origDur);
      var pv = Object.assign({}, d.clip, { durationBeats: nextDur });
      if (d.clip.kind !== 'audio') {
        if (loopNotesEdited(d.clip)) reconcileLoopEdits(d.clip);
        var base = Array.isArray(d.clip._loopBaseNotes) ? d.clip._loopBaseNotes : (d.clip.notes || []).filter(function (n) { return n.beat < L - 1e-4; });
        var gen = expandLoopNotes(base, L, nextDur);
        if (d.clip._loopOverrides) {
          var ov = d.clip._loopOverrides;
          gen = gen.filter(function (n) { var k = Math.max(0, Math.floor((n.beat + 1e-4) / L)); return !(k in ov); });
          Object.keys(ov).forEach(function (k) {
            var off = +k * L;
            if (off >= nextDur - 1e-4) return;
            (ov[k] || []).forEach(function (n) {
              var b = n.beat + off;
              if (b >= nextDur - 1e-4) return;
              var cp = Object.assign({}, n); cp.beat = round3(b);
              if (cp.len && b + cp.len > nextDur) cp.len = round3(Math.max(0.0625, nextDur - b));
              gen.push(cp);
            });
          });
        }
        pv.notes = gen;
        pv._loopMaterialized = true;
      }
      drawVariableClip(cv, d.row, pv);
    } catch (e) {}
  }

  /* ======================== RULER SEEK & SCRUB ======================== */
  var rulerScrub = null, rulerTip = null, rulerTipTimer = null;
  function positionLabel(beat) {
    var m = getMeter();
    var b = Math.max(0, beat || 0);
    var bar = Math.floor(b / m.beatsPerBar + 1e-6) + 1;
    var inBar = Math.max(0, b - (bar - 1) * m.beatsPerBar);
    var beatN = Math.min(m.ticksPerBar, Math.floor(inBar / m.unit + 1e-6) + 1);
    var frac = Math.max(0, inBar - (beatN - 1) * m.unit);
    var tick = Math.floor(frac / m.unit * 4 + 1e-6) + 1;
    return bar + '.' + beatN + (tick > 1 ? '.' + tick : '');
  }
  function rulerBeat(e) {
    var ru = $('sdRuler');
    if (!ru) return 0;
    var rect = ru.getBoundingClientRect();
    var scale = ru.offsetWidth && rect.width ? rect.width / ru.offsetWidth : 1;
    var raw = Math.max(0, pxToBeat((e.clientX - rect.left) / (scale || 1)));
    var b = e.altKey ? round3(raw) : snapBeat(raw, 'round');
    return Math.min(b, computeTotalBars() * getMeter().beatsPerBar);
  }
  function showRulerTip(e, beat, linger) {
    if (!rulerTip) {
      rulerTip = document.createElement('div');
      rulerTip.id = 'sdgRulerTip';
      rulerTip.setAttribute('role', 'status');
      rulerTip.setAttribute('aria-live', 'off');
      document.body.appendChild(rulerTip);
    }
    clearTimeout(rulerTipTimer);
    rulerTip.textContent = positionLabel(beat) + (e.altKey ? ' · Free' : '');
    rulerTip.hidden = false;
    var rs = $('sdRulerScroll');
    var bottom = rs ? rs.getBoundingClientRect().bottom : e.clientY;
    var w = rulerTip.offsetWidth || 70;
    rulerTip.style.left = clamp(e.clientX - w / 2, 4, Math.max(4, innerWidth - w - 4)) + 'px';
    rulerTip.style.top = (bottom + 5) + 'px';
    if (linger) rulerTipTimer = setTimeout(hideRulerTip, linger);
  }
  function hideRulerTip() { if (rulerTip) rulerTip.hidden = true; }
  function isLoopRulerGesture(e) {
    var lp = window.sparkSongLoopRegionV1;
    if (!lp || !lp.get || !lp.get().on) return false;
    if (e.shiftKey) return true;
    var rs = $('sdRulerScroll');
    if (!rs) return false;
    var strip = window.matchMedia('(pointer:coarse)').matches ? 18 : 14;
    return (e.clientY - rs.getBoundingClientRect().top) < strip;
  }
  function flushRulerSeek() {
    var d = rulerScrub;
    if (!d || d.pending == null) return;
    var b = d.pending;
    d.pending = null;
    d.lastSeek = performance.now();
    seekTo(b);
  }
  function installRulerSeek() {
    var arr = $('sdArr');
    if (!arr || arr.__sdgRulerSeek) return;
    arr.__sdgRulerSeek = true;
    var rs = $('sdRulerScroll');
    if (rs) rs.title = 'Click or drag to move the playhead. Alt/Option: no snap. When Loop is on, drag the top strip or Shift-drag to edit the loop.';

    window.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      if (e.isPrimary === false) return;
      var t = e.target;
      var scroll = t && t.closest && t.closest('#sdRulerScroll');
      if (!scroll) return;
      if (isLoopRulerGesture(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (rulerScrub) endRulerScrub();
      var b = rulerBeat(e);
      rulerScrub = { id: e.pointerId, last: b, pending: null, lastSeek: performance.now(), timer: null, x: e.clientX };
      try { scroll.setPointerCapture(e.pointerId); } catch (err) {}
      seekTo(b);
      expandIfNearEndBeat(b);
      showRulerTip(e, b);
    }, true);

    window.addEventListener('pointermove', function (e) {
      var d = rulerScrub;
      if (!d) {
        if (e.pointerType === 'mouse') {
          var t = e.target;
          if (t && t.closest && t.closest('#sdRulerScroll') && !isLoopRulerGesture(e)) showRulerTip(e, rulerBeat(e));
          else if (rulerTip && !rulerTip.hidden && !rulerTipTimer) hideRulerTip();
        }
        return;
      }
      if (e.pointerId !== d.id) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      d.x = e.clientX;
      var b = rulerBeat(e);
      showRulerTip(e, b);
      if (Math.abs(b - d.last) < 1e-6) return;
      d.last = b;
      expandIfNearEndBeat(b);
      if (!STATE.playing) {
        seekTo(b);
      } else {
        /* Keep the visual playhead responsive; throttle audio restarts while scrubbing. */
        var sd = SD();
        if (sd && sd.movePlayhead) sd.movePlayhead(b * 4);
        d.pending = b;
        var wait = 140 - (performance.now() - d.lastSeek);
        if (wait <= 0) flushRulerSeek();
        else if (!d.timer) d.timer = setTimeout(function () { d.timer = null; if (rulerScrub === d) flushRulerSeek(); }, wait);
      }
    }, true);

    function endRulerScrub(e) {
      var d = rulerScrub;
      if (!d) return;
      if (e && e.pointerId != null && e.pointerId !== d.id) return;
      if (d.timer) clearTimeout(d.timer);
      flushRulerSeek();
      rulerScrub = null;
      var scroll = $('sdRulerScroll');
      try { if (scroll && scroll.hasPointerCapture(d.id)) scroll.releasePointerCapture(d.id); } catch (err) {}
      rulerTipTimer = setTimeout(function () { rulerTipTimer = null; hideRulerTip(); }, 900);
      if (e) e.stopImmediatePropagation();
    }
    window.addEventListener('pointerup', endRulerScrub, true);
    window.addEventListener('pointercancel', endRulerScrub, true);
    window.addEventListener('blur', function () { if (rulerScrub) endRulerScrub(); });
    window.addEventListener('touchstart', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('#sdRulerScroll') && e.cancelable) e.preventDefault();
    }, { capture: true, passive: false });
  }

  function previewTrim(d) {
    try {
      var cv = d.clipEl && d.clipEl.querySelector('canvas');
      if (!cv || !d.clip) return;
      var delta = d.curStart - d.origStart;
      var pv = Object.assign({}, d.clip, { startBeat: d.curStart, durationBeats: d.curDur });
      if (d.clip.kind === 'audio') pv.offsetBeat = Math.max(0, (d.clip.offsetBeat || 0) + delta);
      else if (Array.isArray(d.clip.notes)) pv.notes = d.clip.notes.map(function (n) { return Object.assign({}, n, { beat: n.beat - delta }); });
      drawVariableClip(cv, d.row, pv);
    } catch (e) {}
  }

  function installArrangerPointerHandlers() {
    var arr = $('sdArr');
    if (!arr || arr.__sdgWired) return;
    arr.__sdgWired = true;

    /* HB-90: iOS Safari — block scrolling / text selection when the touch starts on a looped clip's extend handle */
    arr.addEventListener('touchstart', function (e) {
      var h = e.target && e.target.closest && e.target.closest('.clip .sdg-h');
      if (h && e.cancelable) { try { e.preventDefault(); } catch (err) {} }
    }, { capture: true, passive: false });

    arr.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      var head = e.target.closest && e.target.closest('#sdHeads .head, #sdArrInner .chead');
      if (!head) return;
      if (e.target.closest && e.target.closest('button.msr, button.splm-btn, input, select')) return;
      var host = head.classList.contains('chead') ? head.closest('.card') : head;
      var hrk = host && host.getAttribute('data-row');
      if (hrk) {
        STATE.selectedClipId = null;
        var sdH = SD(); if (sdH) sdH.sel = null;
        selectLayer(hrk, { silent: false, clearClip: true });
      }
    }, true);

    arr.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;

      var head = e.target.closest && e.target.closest('#sdHeads .head, #sdArrInner .chead');
      if (head) {
        var host = head.classList.contains('chead') ? head.closest('.card') : head;
        var hrk = host && host.getAttribute('data-row');
        if (hrk) {
          STATE.selectedClipId = null;
          var sdH = SD(); if (sdH) sdH.sel = null;
          selectLayer(hrk, { silent: false, clearClip: true });
        }
        return;
      }

      var ruScroll = e.target.closest && e.target.closest('#sdRulerScroll');
      if (ruScroll) return;

      var lane = e.target.closest && e.target.closest('.lane');
      if (!lane) return;
      var rk = lane.getAttribute('data-row');
      var r = findRow(rk);
      if (!r) return;

      var sd = SD();
      var handle = e.target.closest && e.target.closest('.sdg-h');
      var clipEl = e.target.closest && e.target.closest('.clip');
      var edgeOverride = null;
      if (clipEl && !handle) {
        var cr = clipEl.getBoundingClientRect();
        var zone = e.pointerType === 'touch' || e.pointerType === 'pen' ? 20 : 12;
        zone = Math.min(zone, Math.max(4, cr.width / 3));
        if (e.clientX - cr.left <= zone) edgeOverride = 'l';
        else if (cr.right - e.clientX <= zone) edgeOverride = 'r';
      }

      /* HB-90: grabbing the loop-extend handle must never scroll, select text, or move the clip */
      if (handle && clipEl && clipEl.classList.contains('sdg-looped') && handle.getAttribute('data-edge') === 'r' && e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }

      e.stopImmediatePropagation();

      if (sd && sd.tool === 'split' && clipEl) {
        var cId = clipEl.getAttribute('data-clip-id');
        var rawSplit = beatFromClientX(lane, e.clientX);
        selectLayer(rk, { keepClip: true, silent: true });
        splitClipAt(r, cId, rawSplit);
        return;
      }

      if (clipEl) {
        var clipId = clipEl.getAttribute('data-clip-id');
        var clip = findClip(r, clipId);
        if (!clip) return;

        STATE.selectedRowKey = rk;
        STATE.selectedClipId = clipId;
        selectLayer(rk, { keepClip: true, silent: true });
        document.querySelectorAll('#sdArr .clip.sel').forEach(function (c) { c.classList.remove('sel'); });
        clipEl.classList.add('sel');
        paintSelectedLayerHighlight();
        syncToolbarUI();

        var edgeName = handle ? handle.getAttribute('data-edge') : edgeOverride;
        var mode = edgeName === 'l' ? 'resize-l' : (edgeName === 'r' ? 'resize-r' : 'move');
        activeDrag = {
          mode: mode,
          row: r,
          rowKey: rk,
          clip: clip,
          clipEl: clipEl,
          laneEl: lane,
          x0: e.clientX,
          y0: e.clientY,
          origStart: clip.startBeat,
          origDur: clip.durationBeats,
          curStart: clip.startBeat,
          curDur: clip.durationBeats,
          targetRow: r,
          moved: false,
          pointerId: e.pointerId,
          scroll0: (timelineScroller() || { scrollLeft: 0 }).scrollLeft,
          lastX: e.clientX,
          lastY: e.clientY
        };
        try { (handle || clipEl).setPointerCapture(e.pointerId); } catch (err) {}
        return;
      }

      selectLayer(rk, { silent: false });
      var clickBeat = beatFromClientX(lane, e.clientX);
      var now = Date.now();
      if (STATE.lastTapLane === rk && (now - STATE.lastTapTime) < 380 && Math.abs(clickBeat - STATE.lastTapBeat) < getMeter().beatsPerBar) {
        STATE.lastTapLane = null;
        STATE.lastTapTime = 0;
        createClip(r, clickBeat, getMeter().beatsPerBar);
      } else {
        STATE.lastTapLane = rk;
        STATE.lastTapTime = now;
        STATE.lastTapBeat = clickBeat;
      }
    }, true);

    var onDragPointerMove = function (e) {
      if (!activeDrag) return;
      var d = activeDrag;
      var dx = e.clientX - d.x0;
      var dy = e.clientY - d.y0;
      if (!d.moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
        d.moved = true;
        d.clipEl.classList.add('sdg-dragging');
      }
      if (!d.moved) return;

      d.lastX = e.clientX;
      d.lastY = e.clientY;
      d.free = !!e.altKey;
      var dragSnap = function (v) { return d.free ? Math.max(0, round3(v)) : snapBeat(v, 'round'); };
      var scNow = timelineScroller();
      var dBeats = (dx + (scNow ? scNow.scrollLeft - (d.scroll0 || 0) : 0)) / pxPerBeat();
      edgeAutoScroll(d);
      if (d.mode === 'move') {
        var nextStart = Math.max(0, dragSnap(d.origStart + dBeats));
        d.curStart = nextStart;
        d.clipEl.style.left = beatToPx(nextStart).toFixed(2) + 'px';
        var under = document.elementsFromPoint ? document.elementsFromPoint(e.clientX, e.clientY) : [];
        for (var i = 0; i < under.length; i++) {
          if (under[i].classList && under[i].classList.contains('lane')) {
            var trk = findRow(under[i].getAttribute('data-row'));
            if (trk) d.targetRow = trk;
            break;
          }
        }
        showDragTip(e.clientX, e.clientY, 'Start: ' + formatPosBBT(nextStart).replace(/<[^>]+>/g, '') + ' · ' + formatLengthBadge(d.origDur));
        expandIfNearEndBeat(nextStart + d.origDur);
      } else if (d.mode === 'resize-r') {
        var rawEnd = d.origStart + d.origDur + dBeats;
        var snappedEnd = dragSnap(rawEnd);
        var nextDur = Math.max(MIN_CLIP_BEATS, round3(snappedEnd - d.origStart));
        if (d.clip.kind === 'audio' && !d.clip.looped && d.row.tr && d.row.tr.buffer) {
          var maxA = round3(d.row.tr.buffer.duration / beatSec() - (d.clip.offsetBeat || 0));
          if (nextDur > maxA && nextDur > d.origDur) nextDur = Math.max(d.origDur, MIN_CLIP_BEATS, maxA);
        }
        d.curDur = nextDur;
        d.clipEl.style.width = Math.max(16, beatToPx(nextDur)).toFixed(2) + 'px';
        var lenEl = d.clipEl.querySelector('.sdg-len');
        if (lenEl) lenEl.textContent = formatLengthBadge(nextDur);
        if (d.clip.looped) {
          var loopL = Math.max(MIN_CLIP_BEATS, +d.clip.loopLenBeats || d.origDur);
          var mult = Math.round((nextDur / loopL) * 100) / 100;
          showDragTip(e.clientX, e.clientY, '↻ ' + mult + '× · ' + formatLengthBadge(nextDur));
          previewLoopedResize(d, nextDur);
        } else {
          previewTrim(d);
          showDragTip(e.clientX, e.clientY, 'End: ' + positionLabel(d.origStart + nextDur) + ' · ' + formatLengthBadge(nextDur));
        }
        expandIfNearEndBeat(d.origStart + nextDur);
      } else if (d.mode === 'resize-l') {
        var origEnd = d.origStart + d.origDur;
        var rawStart = Math.max(0, d.origStart + dBeats);
        var snappedStart = dragSnap(rawStart);
        var minD2 = MIN_CLIP_BEATS;
        if (snappedStart > origEnd - minD2) snappedStart = round3(origEnd - minD2);
        snappedStart = Math.max(0, snappedStart);
        if (d.clip.kind === 'audio') snappedStart = Math.max(snappedStart, round3(d.origStart - (d.clip.offsetBeat || 0)));
        var nextDur2 = Math.max(MIN_CLIP_BEATS, round3(origEnd - snappedStart));
        d.curStart = snappedStart;
        d.curDur = nextDur2;
        d.clipEl.style.left = beatToPx(snappedStart).toFixed(2) + 'px';
        d.clipEl.style.width = Math.max(16, beatToPx(nextDur2)).toFixed(2) + 'px';
        var lenEl2 = d.clipEl.querySelector('.sdg-len');
        if (lenEl2) lenEl2.textContent = formatLengthBadge(nextDur2);
        previewTrim(d);
        showDragTip(e.clientX, e.clientY, 'Start: ' + formatPosBBT(snappedStart).replace(/<[^>]+>/g, '') + ' · ' + formatLengthBadge(nextDur2));
      }
    };
    window.addEventListener('pointermove', onDragPointerMove, true);
    applyDragAt = function (d) { onDragPointerMove({ clientX: d.lastX, clientY: d.lastY, altKey: !!d.free }); };

    function finishDrag() {
      if (!activeDrag) return;
      var d = activeDrag;
      activeDrag = null;
      stopEdgeAutoScroll();
      hideDragTip();
      d.clipEl.classList.remove('sdg-dragging');
      if (!d.moved) return;

      if (d.mode === 'move') {
        moveClipTo(d.row, d.clip.id, d.curStart, d.targetRow, d.free);
      } else if (d.mode === 'resize-r') {
        resizeClip(d.row, d.clip.id, 'r', d.origStart, d.curDur);
      } else if (d.mode === 'resize-l') {
        resizeClip(d.row, d.clip.id, 'l', d.curStart, d.curDur);
      }
      var sdEnd = SD();
      if (sdEnd && sdEnd.renderArrange) {
        /* Restore the preview if the gesture ended at the original boundaries. */
        if (d.mode !== 'move' && Math.abs(d.clip.startBeat - d.curStart) < 1e-6 && Math.abs(d.clip.durationBeats - d.curDur) < 1e-6) {
          sdEnd.renderArrange();
        } else {
          d.clipEl.style.left = beatToPx(d.clip.startBeat).toFixed(2) + 'px';
          d.clipEl.style.width = Math.max(16, beatToPx(d.clip.durationBeats)).toFixed(2) + 'px';
          var cvEnd = d.clipEl.querySelector('canvas');
          if (cvEnd) drawVariableClip(cvEnd, d.targetRow || d.row, d.clip);
          sdEnd.renderArrange();
        }
      }
    }

    window.addEventListener('pointerup', finishDrag, true);
    window.addEventListener('pointercancel', finishDrag, true);
    cancelClipDrag = function () {
      if (!activeDrag) return;
      var d = activeDrag;
      activeDrag = null;
      stopEdgeAutoScroll();
      hideDragTip();
      d.clipEl.classList.remove('sdg-dragging');
      d.clipEl.style.left = beatToPx(d.origStart).toFixed(2) + 'px';
      d.clipEl.style.width = Math.max(16, beatToPx(d.origDur)).toFixed(2) + 'px';
      try { if (d.clipEl.hasPointerCapture(d.pointerId)) d.clipEl.releasePointerCapture(d.pointerId); } catch (e) {}
      var cv = d.clipEl.querySelector('canvas');
      if (cv) drawVariableClip(cv, d.row, d.clip);
    };

    arr.addEventListener('dblclick', function (e) {
      var clipEl = e.target.closest && e.target.closest('.clip.midi-clip');
      if (!clipEl) return;
      var rk = clipEl.getAttribute('data-row');
      var r = findRow(rk);
      var clip = findClip(r, clipEl.getAttribute('data-clip-id'));
      if (!r || !clip) return;
      e.stopImmediatePropagation();
      selectLayer(rk, { keepClip: true });
      syncTrackFromClips(r);
      var sd = SD();
      if (sd && typeof sd.openMidiEditor === 'function') {
        sd.openMidiEditor(r);
      } else {
        var edBtn = document.querySelector('#sdTools [data-mv="editor"]');
        if (edBtn) edBtn.click();
      }
    }, true);
  }

  /* ======================== PATCH DEEP SPACE ======================== */
  function patchDeepSpace() {
    var sd = SD();
    if (!sd || sd.__sdgPatched) return false;
    sd.__sdgPatched = true;

    try {
      var savedM = localStorage.getItem('sparkArrangerMeterV1');
      if (savedM && METERS[savedM]) {
        STATE.meterKey = savedM;
        STATE.meter = METERS[savedM];
      }
    } catch (e) {}
    sd.meter = STATE.meter;
    if (!sd.ppb || sd.ppb < 56) sd.ppb = isPhone() ? 60 : 72;

    sd.totalBars = function () { return computeTotalBars(); };
    sd.totalSteps = function () { return Math.round(computeTotalBars() * getMeter().beatsPerBar * 4); };
    sd.snapStep = function (st) { return round3(snapBeat(st * 0.25, 'round') * 4); };

    sd.movePlayhead = function (steps) {
      var beat = (steps || 0) * 0.25;
      var x = beatToPx(beat);
      var xt = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
      var ph = $('sdPlayhead'); if (ph && ph.__sspT !== xt) { ph.__sspT = xt; ph.style.transform = xt; }
      var p = $('sdPhead'); if (p) { if (p.style.left !== '0px') p.style.left = '0px'; var pt = 'translate3d(' + (x - 8).toFixed(2) + 'px,0,0)'; if (p.__sspT !== pt) { p.__sspT = pt; p.style.transform = pt; } }
      if (sd.app) {
        var phcs = sd.app.getElementsByClassName('phc');
        for (var i = 0; i < phcs.length; i++) { var e = phcs[i]; if (e.__sspT !== xt) { e.__sspT = xt; e.style.transform = xt; } }
      }
    };


    /* HB-122: identical or state-only re-renders (selection, arm, mute, solo, layer play, volume)
       update the existing Arranger DOM in place instead of rebuilding every head, lane and clip canvas. */
    var __sigStruct = null, __sigFull = null;
    function __sigs() {
      try {
        var sd0 = SD();
        var st = [isPhone() ? 1 : 0, sd0 && sd0.ppb, computeTotalBars(), STATE.meterKey, sd0 && sd0.viewKind && sd0.viewKind(), window.innerWidth, window.innerHeight];
        var dyn = [STATE.selectedRowKey, STATE.selectedClipId, sd0 && sd0.layerSoloKey, sd0 && sd0.sel ? JSON.stringify(sd0.sel) : ''];
        var armedTr = null;
        try { var L = LAB(); armedTr = L && L.armTrack ? L.armTrack() : null; } catch (e) {}
        rows().forEach(function (r) {
          var t = r.tr || {};
          st.push(rowKey(r), r.name, r.type, r.color, t.inst, t.label, t.role, t.buffer ? t.buffer.length + '/' + t.buffer.duration : '');
          dyn.push(t.mute ? 1 : 0, t.solo ? 1 : 0, t.vol, armedTr === t ? 'A' : '');
          ensureClips(r).forEach(function (c) {
            st.push(c.id, c.name, c.startBeat, c.durationBeats, c.looped ? 1 : 0, c.loopLenBeats, c.offsetBeat, c.kind);
            var ns = c.notes || c.events;
            if (ns && ns.length) { st.push(ns.length); for (var i = 0; i < ns.length; i++) { var n = ns[i]; st.push(n.beat, n.midi, n.len, n.row, n.dur); } }
          });
        });
        var a = st.join('|');
        return { struct: a, full: a + '#' + dyn.join('|') };
      } catch (e) { return null; }
    }
    function __setBtn(btn, on) {
      if (!btn) return;
      btn.classList.toggle('on', !!on);
      var v = on ? 'true' : 'false';
      if (btn.getAttribute('aria-pressed') !== v) btn.setAttribute('aria-pressed', v);
    }
    function __patchState() {
      var sd0 = SD();
      var phone = isPhone();
      var selRow = getSelectedRow();
      var selKey = selRow ? rowKey(selRow) : null;
      var rs = rows();
      var host = phone ? $('sdArrInner') : $('sdHeads');
      if (!host) return false;
      for (var i = 0; i < rs.length; i++) {
        var r = rs[i], rk = rowKey(r), t = r.tr || {};
        var isSel = rk === selKey;
        var soloing = sd0 && sd0.layerSoloKey === rk;
        var head = phone ? host.querySelector('.card[data-row="' + rk + '"]') : host.querySelector('.head[data-row="' + rk + '"]');
        var lane = phone ? (head && head.querySelector('.lane')) : document.querySelector('#sdLanes .lane[data-row="' + rk + '"]');
        if (!head || !lane) return false;
        if (phone) head.classList.toggle('sdg-selected', isSel);
        else { head.classList.toggle('sel', isSel); head.classList.toggle('sdg-selected', isSel); }
        head.classList.toggle('soloing', !!soloing);
        lane.classList.toggle('muted', !!t.mute);
        lane.classList.toggle('sdg-selected', isSel);
        if (!phone) lane.classList.toggle('soloing', !!soloing);
        /* REC badge / type label */
        if (phone) {
          var sub = head.querySelector('.chead .nm span');
          if (sub) { var txt = (isSel ? '\u25cf REC \u00b7 ' : '') + (r.type === 'AUDIO' ? 'Audio' : (t.role === 'drums' ? 'Drums' : 'MIDI')); if (sub.textContent !== txt) sub.textContent = txt; }
        } else {
          var r1 = head.querySelector('.r1');
          var badge = r1 && r1.querySelector('.sdg-rec-badge, .ty');
          if (r1 && badge) {
            if (isSel && !badge.classList.contains('sdg-rec-badge')) { var nb = document.createElement('span'); nb.className = 'sdg-rec-badge'; nb.setAttribute('aria-label', 'Selected recording layer'); nb.textContent = '\u25cf REC'; r1.replaceChild(nb, badge); }
            else if (!isSel && !badge.classList.contains('ty')) { var nt = document.createElement('span'); nt.className = 'ty'; nt.textContent = r.type; r1.replaceChild(nt, badge); }
          }
        }
        __setBtn(head.querySelector('button[data-act="mute"]'), !!t.mute);
        __setBtn(head.querySelector('button[data-act="solo"]'), !!t.solo);
        var arm = head.querySelector('button[data-act="arm"]');
        if (arm) { var armed = false; try { armed = r.kind === 'jam' && LAB() && LAB().armTrack && LAB().armTrack() === t; } catch (e) {} __setBtn(arm, armed); }
        var lp = head.querySelector('button[data-act="lplay"]');
        if (lp) { __setBtn(lp, !!soloing); var lt = soloing ? '\u25a0' : '\u25b6'; if (lp.textContent !== lt) lp.textContent = lt; }
        var vi = head.querySelector('input[data-act="vol"]');
        if (vi && document.activeElement !== vi) { var vv = String(Math.round(clamp(typeof t.vol === 'number' ? t.vol : 0.8, 0, 1) * 100)); if (vi.value !== vv) vi.value = vv; }
        var clips = ensureClips(r);
        var els = lane.querySelectorAll('.clip[data-clip-id]');
        if (els.length !== clips.length) return false;
        for (var k = 0; k < clips.length; k++) {
          var c = clips[k];
          var el = lane.querySelector('.clip[data-clip-id="' + String(c.id).replace(/"/g, '\\"') + '"]');
          if (!el) return false;
          el.classList.toggle('sel', STATE.selectedClipId === c.id && STATE.selectedRowKey === rk);
        }
      }
      return true;
    }
    sd.renderArrange = function () {
      var __s = __sigs();
      var __host0 = isPhone() ? $('sdArrInner') : $('sdLanes');
      var __hasDom = !!(__host0 && __host0.querySelector('.clip, .lane, .card'));
      if (__s && __hasDom && __s.full === __sigFull) { window.__sparkRenderSkips = (window.__sparkRenderSkips || 0) + 1; try { syncToolbarUI(); } catch (e) {} return; }
      if (__s && __hasDom && __s.struct === __sigStruct) {
        var __ok = false;
        try { __ok = __patchState(); } catch (e) { __ok = false; }
        if (__ok) { __sigFull = __s.full; window.__sparkRenderPatches = (window.__sparkRenderPatches || 0) + 1; try { syncToolbarUI(); } catch (e) {} return; }
      }
      if (__s) { __sigStruct = __s.struct; __sigFull = __s.full; }
      var rs = rows();
      var phone = isPhone();
      var m = getMeter();
      var nb = computeTotalBars();
      var ppb = sd.ppb || (phone ? 60 : 72);
      var W = nb * ppb;

      var selRow = getSelectedRow();
      var selKey = selRow ? rowKey(selRow) : null;
      sd.selectedRowKey = selKey;

      if (sd.app) {
        sd.app.style.setProperty('--ppb', ppb + 'px');
        sd.app.style.setProperty('--sdg-beat-px', (ppb / m.ticksPerBar).toFixed(2) + 'px');
      }

      renderMetricRuler();

      if (!phone) {
        var rs0 = $('sdRulerScroll'), arr0 = $('sdArr');
        if (rs0 && arr0 && rs0.parentNode !== arr0) arr0.insertBefore(rs0, $('sdHeadsScroll'));
        var heads = $('sdHeads'), lanes = $('sdLanes');
        if (heads) {
          heads.innerHTML = rs.map(function (r, i) {
            var rk = rowKey(r);
            var isSel = (rk === selKey);
            var vol = Math.round(clamp(typeof r.tr.vol === 'number' ? r.tr.vol : 0.8, 0, 1) * 100);
            return '<div class="head' + (isSel ? ' sel sdg-selected' : '') + (sd.layerSoloKey === rk ? ' soloing' : '') + '" data-row="' + rk + '" style="--tc:' + r.color + '">' +
              '<div class="r1"><span class="ico">' + (i + 1) + '</span><span class="nm" title="' + esc(r.name) + '">' + esc(r.name) + '</span>' +
              (isSel ? '<span class="sdg-rec-badge" aria-label="Selected recording layer">● REC</span>' : '<span class="ty">' + r.type + '</span>') +
              (sd.lpBtnHTML ? sd.lpBtnHTML(r) : '') + '</div>' +
              '<div class="r2">' + (sd.msrHTML ? sd.msrHTML(r) : '') + '<div class="vol"><input type="range" min="0" max="100" value="' + vol + '" data-act="vol" aria-label="Volume ' + esc(r.name) + '"></div></div></div>';
          }).join('');
        }
        if (lanes) {
          var keep = [$('sdPlayhead'), $('sdSplitGuide')];
          lanes.innerHTML = '';
          rs.forEach(function (r, i) {
            var rk = rowKey(r);
            var ln = document.createElement('div');
            ln.className = 'lane' + (i % 2 ? ' alt' : '') + (r.tr.mute ? ' muted' : '') + (rk === selKey ? ' sdg-selected' : '') + (sd.layerSoloKey === rk ? ' soloing' : '');
            ln.setAttribute('data-row', rk);
            ln.style.width = W + 'px';
            ln.innerHTML = laneClipsHTML(r);
            lanes.appendChild(ln);
          });
          keep.forEach(function (k) { if (k) lanes.appendChild(k); });
          lanes.style.width = W + 'px';
          lanes.style.height = (rs.length * 74) + 'px';
        }
      } else {
        var inner = $('sdArrInner');
        if (inner) {
          var rsP = $('sdRulerScroll');
          if (rsP && rsP.parentNode !== inner) inner.insertBefore(rsP, inner.firstChild);
          var cards = inner.querySelector('.sd-cards');
          if (!cards) { cards = document.createElement('div'); cards.className = 'sd-cards'; inner.appendChild(cards); }
          cards.innerHTML = rs.map(function (r, i) {
            var rk = rowKey(r);
            var isSel = (rk === selKey);
            return '<div class="card' + (isSel ? ' sdg-selected' : '') + (sd.layerSoloKey === rk ? ' soloing' : '') + '" data-row="' + rk + '" style="--tc:' + r.color + '">' +
              '<div class="chead"><span class="ico">' + (i + 1) + '</span><div class="nm"><b>' + esc(r.name) + '</b><span>' + (isSel ? '● REC · ' : '') + (r.type === 'AUDIO' ? 'Audio' : (r.tr.role === 'drums' ? 'Drums' : 'MIDI')) + '</span></div>' +
              (sd.lpBtnHTML ? sd.lpBtnHTML(r) : '') + (sd.msrHTML ? sd.msrHTML(r) : '') + '</div>' +
              '<div class="lane' + (r.tr.mute ? ' muted' : '') + (isSel ? ' sdg-selected' : '') + '" data-row="' + rk + '" style="width:' + W + 'px"><div class="phc"></div>' + laneClipsHTML(r) + '</div></div>';
          }).join('');
          inner.style.width = W + 'px';
          var phP = $('sdPlayhead'); if (phP && phP.parentNode !== inner) inner.appendChild(phP);
        }
      }

      if (sd.app) {
        sd.app.querySelectorAll('.clip').forEach(function (el) {
          var r = findRow(el.getAttribute('data-row'));
          var clip = findClip(r, el.getAttribute('data-clip-id'));
          if (r && clip) drawVariableClip(el.querySelector('canvas'), r, clip);
        });
      }

      var mc = $('sdMixCount');
      if (mc) mc.textContent = 'Mixer · ' + rs.length + ' track' + (rs.length === 1 ? '' : 's') + ' + Master';
      syncToolbarUI();

      var emptyId = 'sdgEmptyPrompt';
      var oldEmpty = $(emptyId);
      if (oldEmpty && oldEmpty.parentNode) oldEmpty.parentNode.removeChild(oldEmpty);
      var rsNow = rows();
      if (!rsNow.length) {
        var lanesHost = isPhone() ? $('sdArrInner') : $('sdLanes');
        if (lanesHost) {
          var ep = document.createElement('div');
          ep.id = emptyId;
          ep.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:36px 20px;margin:18px auto;max-width:440px;border-radius:16px;border:1px dashed rgba(57,213,232,.35);background:rgba(11,17,28,.72);color:#cfe3ee;text-align:center;font:14px/1.45 system-ui,sans-serif;position:relative;z-index:4';
          ep.innerHTML = '<div style="font-size:15px;font-weight:700;color:#e5c158">Blank Song — 0 Tracks</div>'
            + '<div style="font-size:12.5px;color:#9fb4c4">Start fresh by adding your first track or let Magic Composer write a full multi-section song.</div>'
            + '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center">'
            + '<button type="button" id="sdgEmptyAdd" style="min-height:44px;padding:0 16px;border-radius:10px;border:1px solid rgba(57,213,232,.5);background:#132433;color:#8debfa;font:700 13px system-ui,sans-serif;cursor:pointer">+ Add Track</button>'
            + '<button type="button" id="sdgEmptyMagic" style="min-height:44px;padding:0 16px;border-radius:10px;border:0;background:linear-gradient(135deg,#dfb846,#b88918);color:#14100a;font:800 13px system-ui,sans-serif;cursor:pointer">🪄 Magic Composer</button>'
            + '</div>';
          lanesHost.appendChild(ep);
          var bAdd = ep.querySelector('#sdgEmptyAdd');
          if (bAdd) bAdd.addEventListener('click', function () {
            var b = $('sdAddTrackP') || $('sdAddTrack') || $('addTrack');
            if (b) b.click();
          });
          var bMag = ep.querySelector('#sdgEmptyMagic');
          if (bMag) bMag.addEventListener('click', function () {
            if (window.sparkMagicComposerV1 && window.sparkMagicComposerV1.openPanel) window.sparkMagicComposerV1.openPanel();
          });
        }
      }

    };

    sd.play = function () {
      if (STATE.playing) {
        STATE.cursorBeat = STATE.playBeat;
        stopContinuousPlayback();
        return;
      }
      startContinuousPlayback(STATE.cursorBeat);
    };
    sd.stop = function () {
      stopContinuousPlayback();
      STATE.cursorBeat = 0;
      sd.cursor = 0;
      if (sd.movePlayhead) sd.movePlayhead(0);
      var ph = formatPosBBT(0);
      ['sdPosBig', 'sdPosBigP'].forEach(function (id) { var e = $(id); if (e) e.innerHTML = ph; });
      ['sdTime', 'sdTimeP'].forEach(function (id) { var e = $(id); if (e) e.textContent = '00:00.000'; });
      try { sd.click('stStop'); } catch (e) {}
    };
    sd.returnToStart = sd.stop;

    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('#sdPlay,#sdPlayP,#sdStop,#sdStopP,#sdBack,#sdBackP');
      if (!b) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (b.id === 'sdPlay' || b.id === 'sdPlayP') sd.play();
      else sd.stop();
    }, true);

    var zr = $('sdZoomR');
    if (zr) {
      zr.value = String(Math.round(((sd.ppb - 32) / (180 - 32)) * 100));
      zr.addEventListener('input', function (e) {
        e.stopImmediatePropagation();
        sd.ppb = Math.round(32 + (+zr.value / 100) * (180 - 32));
        sd.renderArrange();
        sd.movePlayhead((STATE.playing ? STATE.playBeat : STATE.cursorBeat) * 4);
      }, true);
    }

    document.addEventListener('click', function (e) {
      if (STATE.syncingInst) return;
      var instBtn = e.target && e.target.closest && e.target.closest('[data-spk4-name]');
      if (!instBtn) return;
      var kind = instBtn.getAttribute('data-spk4-kind');
      var name = instBtn.getAttribute('data-spk4-name');
      var r = getSelectedRow();
      if (!r || !r.tr || r.kind === 'audio' || !name) return;
      if (kind === 'voice' && r.tr.role !== 'drums') {
        r.tr.inst = name;
        if (!r.tr.label) r.name = name;
        try { if (LAB() && LAB().saveProj) LAB().saveProj(); } catch (err) {}
        sd.renderArrange();
        updatePlayerLayerBanner(r);
      } else if (kind === 'kit' && r.tr.role === 'drums') {
        r.tr.inst = name;
        try { if (LAB() && LAB().saveProj) LAB().saveProj(); } catch (err) {}
        sd.renderArrange();
        updatePlayerLayerBanner(r);
      }
    }, true);

    var pv = $('playVoice');
    if (pv) {
      pv.addEventListener('change', function () {
        if (STATE.syncingInst) return;
        var r = getSelectedRow();
        if (r && r.tr && r.kind !== 'audio' && r.tr.role !== 'drums' && pv.value) {
          r.tr.inst = pv.value;
          try { if (LAB() && LAB().saveProj) LAB().saveProj(); } catch (err) {}
          sd.renderArrange();
          updatePlayerLayerBanner(r);
        }
      });
    }

    document.addEventListener('click', function (e) {
      var sawBtn = e.target && e.target.closest && e.target.closest('#sawDock [data-saw]');
      if (!sawBtn) return;
      var id = sawBtn.getAttribute('data-saw');
      if (id === 'keys' || id === 'chords' || id === 'guitar' || id === 'pads') {
        STATE.activePlayerMode = id;
        setTimeout(function () {
          var r = getSelectedRow();
          if (r) syncPlayableInstrumentToRow(r);
          enforceOnePlayerDOM();
        }, 80);
      }
    }, false);

    window.addEventListener('keydown', function (e) {
      if (e.target && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable)) return;
      var sme = $('smeRoot');
      if (sme && !sme.hidden && getComputedStyle(sme).display !== 'none') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (STATE.undoStack.length) { e.preventDefault(); undo(); }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (STATE.selectedClipId && getSelectedClip()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          deleteSelectedClip();
        } else if (STATE.selectedRowKey && getSelectedRow()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          deleteSelectedLayer();
        }
      }
    }, true);

    var legacySec = $('sp2SecRow');
    if (legacySec && legacySec.parentNode) legacySec.parentNode.removeChild(legacySec);

    mountToolbars();
    installTimelineAutoExpand();
    installTimelineExport();
    installArrangerPointerHandlers();
    installRulerSeek();

    var initialRows = rows();
    if (initialRows.length) {
      selectLayer(rowKey(initialRows[0]), { silent: true });
    }
    sd.renderArrange();
    sd.movePlayhead(0);
    setMeter(STATE.meterKey);
    return true;
  }

  /* ======================== PUBLIC API ======================== */
  window.sparkArrangerGridV1 = {
    version: STATE.version,
    METERS: METERS,
    GRID_OPTS: GRID_OPTS,
    getState: function () {
      return {
        meter: STATE.meterKey,
        beatsPerBar: STATE.meter.beatsPerBar,
        ticksPerBar: STATE.meter.ticksPerBar,
        snapOn: STATE.snapOn,
        grid: STATE.grid,
        gridBeats: getGridBeats(),
        selectedRowKey: STATE.selectedRowKey,
        selectedClipId: STATE.selectedClipId,
        cursorBeat: STATE.cursorBeat,
        playing: STATE.playing,
        playBeat: STATE.playBeat,
        totalBars: computeTotalBars(),
        undoDepth: STATE.undoStack.length,
        activePlayerMode: STATE.activePlayerMode
      };
    },
    setMeter: setMeter,
    setSnapOn: setSnapOn,
    setGrid: setGrid,
    snapBeat: snapBeat,
    snapDuration: snapDuration,
    getGridBeats: getGridBeats,
    getMeter: getMeter,
    pxPerBeat: pxPerBeat,
    beatToPx: beatToPx,
    pxToBeat: pxToBeat,
    ensureClips: ensureClips,
    syncTrackFromClips: syncTrackFromClips,
    selectLayer: selectLayer,
    getSelectedRow: getSelectedRow,
    getSelectedClip: getSelectedClip,
    createClip: createClip,
    moveClipTo: moveClipTo,
    resizeClip: resizeClip,
    selectClip: function (rk, cid) {
      var r = findRow(rk);
      if (!r || !findClip(r, cid)) return false;
      STATE.selectedRowKey = rk;
      STATE.selectedClipId = cid;
      selectLayer(rk, { keepClip: true, silent: true });
      document.querySelectorAll('#sdArr .clip.sel').forEach(function (c) { c.classList.remove('sel'); });
      var el = document.querySelector('#sdArr .clip[data-row="' + rk + '"][data-clip-id="' + cid + '"]');
      if (el) el.classList.add('sel');
      return true;
    },
    setClipLoop: setClipLoop,
    toggleSelectedClipLoop: toggleSelectedClipLoop,
    ensureTimelineBars: ensureTimelineBars,
    setTimelineBars: setTimelineBars,
    growTimeline: growTimeline,
    renderTimelineBuffer: renderTimelineBuffer,
    maxBars: MAX_BARS,
    splitClipAt: splitClipAt,
    duplicateSelectedClip: duplicateSelectedClip,
    deleteSelectedClip: deleteSelectedClip,
    deleteSelectedLayer: deleteSelectedLayer,
    commitRecordedClip: commitRecordedClip,
    undo: undo,
    seekTo: seekTo,
    cancelClipDrag: function () { cancelClipDrag(); },
    startPlayback: startContinuousPlayback,
    stopPlayback: stopContinuousPlayback,
    enforceOnePlayerDOM: enforceOnePlayerDOM
  };

  function boot() {
    injectStyles();
    if (!patchDeepSpace()) {
      var tries = 0;
      var t = setInterval(function () {
        tries++;
        if (patchDeepSpace() || tries > 80) clearInterval(t);
      }, 100);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
