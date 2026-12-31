/* ============================================================================
   SPARK SOUND KIT LIBRARY UI & RUNTIME v1.0.0 · Dec 30, 2026
   - Browse downloadable Sound Kits (grouped/filtered by Release & status)
   - Preview kits, Download to device (offline IndexedDB via sparkKitLoader),
     Remove to free space (live storage usage readout)
   - Automatically registers/unregisters kit melodic instruments into Spark's
     Instrument Picker (galaSparkLab.registerInst + sparkInstCategoriesV1)
     and kit drum kits into Spark's Drum Pads kit selector (galaSparkLab.drumKits
     + sparkDrumKitsV1)
   - MIDI Loops & Chord Progressions browser: previews at live project tempo &
     key (transpose + tempo-stretch, one player at a time) and drops onto the
     SELECTED layer as an editable MIDI clip via sparkArrangerGridV1
   - Missing Kit Prompt & version pinning (tr.kitRef = { kitId, kitVersion, soundId })
     on project load — existing built-in projects work with zero prompts
   - Import Your Own Kit: local audio files assigned to pads, validated & safely
     decoded, stored on device only (never uploaded), clearly labeled user-owned
   - >= 44px controls, prefers-reduced-motion, zero tracking, zero off-site calls
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkKitLibraryV1) return;

  var MAX_PAD_BYTES = 5 * 1024 * 1024;
  var MAX_KIT_BYTES = 25 * 1024 * 1024;
  var ALLOWED_EXT = /\.(wav|mp3|ogg|m4a|flac|webm)$/i;
  var IMPORT_PADS = [
    { id: 'kick', label: 'Kick' },
    { id: 'snare', label: 'Snare' },
    { id: 'clap', label: 'Clap' },
    { id: 'hat', label: 'Closed Hat' },
    { id: 'ohat', label: 'Open Hat' },
    { id: 'tom', label: 'Tom' },
    { id: 'crash', label: 'Crash' },
    { id: 'ride', label: 'Ride' },
    { id: 'rim', label: 'Rim / Perc' }
  ];

  var NOTE_TO_SEMI = {
    'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5,
    'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11
  };
  var GM_TO_ROW = {
    36: 'kick', 38: 'snare', 39: 'clap', 42: 'hat', 46: 'ohat',
    45: 'tom', 49: 'crash', 51: 'ride', 37: 'rim', 70: 'shaker',
    56: 'cowbell', 63: 'conga', 41: 'timpani', 35: 'sub808', 81: 'zap'
  };

  var state = {
    manifest: null,
    manifestError: null,
    installedKits: Object.create(null), // kitId -> kitData
    userKits: Object.create(null),      // kitName -> { id, name, pads, decoded: WeakMap<AudioContext, Map<pad, AudioBuffer>> }
    soundToKit: Object.create(null),    // instName or drumKitName -> { kitId, kitVersion, soundId, kind }
    tab: 'catalog',
    releaseFilter: 'all',
    statusFilter: 'all',
    midiCatFilter: 'all',
    midiKitFilter: 'all',
    previewTimers: [],
    previewActiveId: null,
    pendingImportPads: Object.create(null),
    missingKits: []
  };

  function L() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function loader() { return window.sparkKitLoader || null; }
  function $(id) { return document.getElementById(id); }

  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function parseKeyRoot(keyStr) {
    if (!keyStr) return 0;
    var m = String(keyStr).trim().match(/^([A-G][#b]?)/i);
    if (!m) return 0;
    var k = m[1].charAt(0).toUpperCase() + (m[1].charAt(1) || '');
    return NOTE_TO_SEMI[k] != null ? NOTE_TO_SEMI[k] : 0;
  }

  function getProjectBpm() {
    try {
      var lab = L();
      if (lab && typeof lab.getBPM === 'function') {
        var b = Number(lab.getBPM());
        if (isFinite(b) && b >= 40 && b <= 260) return b;
      }
    } catch (_e) {}
    var el = $('sdBpm') || $('bpm');
    if (el) {
      var v = parseFloat(el.value || el.textContent);
      if (isFinite(v) && v >= 40 && v <= 260) return v;
    }
    try {
      var sd = SD();
      if (sd && sd.P && sd.P.bpm) return Number(sd.P.bpm) || 120;
    } catch (_e2) {}
    return 120;
  }

  function getProjectKey() {
    try {
      var lab = L();
      if (lab && typeof lab.getKey === 'function') {
        var k = String(lab.getKey() || '').trim();
        if (k) return k;
      }
    } catch (_e) {}
    var el = $('sdKey') || $('keySel') || $('playKey');
    if (el && (el.value || el.textContent)) return String(el.value || el.textContent).trim();
    try {
      var sd = SD();
      if (sd && sd.P && sd.P.key) return String(sd.P.key);
    } catch (_e2) {}
    return 'C';
  }

  function transposeSemis(clipKey, projectKey) {
    var delta = parseKeyRoot(projectKey) - parseKeyRoot(clipKey);
    while (delta > 6) delta -= 12;
    while (delta < -6) delta += 12;
    return delta;
  }

  function getAudioCtx() {
    var lab = L();
    if (lab && typeof lab.ac === 'function') {
      var c = lab.ac();
      if (c && c.state === 'suspended') { try { c.resume(); } catch (_e) {} }
      return c;
    }
    return null;
  }

  /* ==================== REGISTRATION ==================== */
  function refreshPickers() {
    try { if (window.sparkInstCategoriesV1 && window.sparkInstCategoriesV1.apply) window.sparkInstCategoriesV1.apply(); } catch (_e) {}
    try { if (window.sparkDrumKitsV1 && window.sparkDrumKitsV1.refresh) window.sparkDrumKitsV1.refresh(); } catch (_e2) {}
    try { var sd = SD(); if (sd && sd.renderPads) sd.renderPads(); } catch (_e3) {}
  }

  // Keep pre-release 1.0.0 downloads playable after the drum recipe field correction.
  function compatibleDrumLayer(layer) {
    if (!layer || typeof layer !== 'object') return layer;
    var legacy = (layer.k === 'o' && layer.f) || (layer.k === 'n' && layer.f !== undefined) ||
      (layer.k === 'm' && !layer.fr && layer.f0) || layer.delay !== undefined || layer.att !== undefined;
    if (!legacy) return layer;
    var out = Object.assign({}, layer);
    if (out.delay !== undefined) { if (out.dl === undefined) out.dl = out.delay; delete out.delay; }
    if (out.att !== undefined) { if (out.atk === undefined) out.atk = out.att; delete out.att; }
    if (out.k === 'n' && out.f !== undefined) { if (!out.ft) out.ft = out.f; delete out.f; }
    if (out.k === 'm' && !out.fr && out.f0) {
      out.fr = [1, 1.4471, 1.617, 1.9265, 2.5028, 2.6637].map(function (r) { return Number((out.f0 * r).toFixed(2)); });
      out.hp = out.ff || 7000;
      delete out.f0; delete out.ff;
    }
    if (out.k === 'o' && out.f) {
      if (out.f === 'lowpass') out.lp = out.ff;
      else if (out.f === 'highpass') out.hp = out.ff;
      else if (out.f === 'bandpass') { out.bp = out.ff; if (out.q) out.bq = out.q; }
      delete out.f; delete out.ff; delete out.q;
    }
    return out;
  }
  function compatibleDrumBus(bus) {
    if (!bus || !bus.eq) return bus || {};
    var out = Object.assign({}, bus);
    ['low', 'mid', 'high'].forEach(function (band) { if (bus.eq[band]) out[band] = bus.eq[band]; });
    delete out.eq;
    if (out.drive > 0 && out.drive <= 1) out.drive = Number((1 + out.drive * 2).toFixed(2));
    return out;
  }

  function registerKitIntoSpark(kit) {
    if (!kit || !kit.id) return false;
    state.installedKits[kit.id] = kit;
    var lab = L();
    if (!lab) return false;

    // 1. Register melodic instruments (lazy recipe only; voice nodes created only on play)
    var insts = Array.isArray(kit.instruments) ? kit.instruments
      : (Array.isArray(kit.sounds) ? kit.sounds.filter(function (s) { return s.kind === 'instrument'; }) : []);
    insts.forEach(function (inst) {
      var def = inst.recipe || inst;
      if (!inst.name || !def || !def.waves) return;
      if (typeof lab.registerInst === 'function') {
        lab.registerInst(inst.name, def, { license: inst.license || kit.license, kitId: kit.id });
      }
      state.soundToKit[inst.name] = {
        kitId: kit.id,
        kitVersion: kit.version || '1.0.0',
        soundId: inst.id || inst.name,
        kind: 'instrument'
      };
    });

    // 2. Register full drum kits into galaSparkLab.drumKits with __sdk2 = true
    var dks = Array.isArray(kit.drumKits) ? kit.drumKits : [];
    if (lab.drumKits) {
      dks.forEach(function (dk) {
        if (!dk || !dk.name || !dk.pieces) return;
        var table = {};
        Object.keys(dk.pieces).forEach(function (p) { table[p] = Array.isArray(dk.pieces[p]) ? dk.pieces[p].map(compatibleDrumLayer) : dk.pieces[p]; });
        Object.defineProperty(table, '__sdk2', { value: true, enumerable: false });
        Object.defineProperty(table, '__bus', { value: compatibleDrumBus(dk.bus), enumerable: false });
        Object.defineProperty(table, '__vinyl', { value: !!dk.vinyl, enumerable: false });
        Object.defineProperty(table, '__cat', { value: dk.category || 'spark', enumerable: false });
        Object.defineProperty(table, '__kitId', { value: kit.id, enumerable: false });
        lab.drumKits[dk.name] = table;
        state.soundToKit[dk.name] = {
          kitId: kit.id,
          kitVersion: kit.version || '1.0.0',
          soundId: dk.id || dk.name,
          kind: 'drum'
        };
      });
    }

    refreshPickers();
    return true;
  }

  function unregisterKitFromSpark(kitId) {
    var kit = state.installedKits[kitId];
    delete state.installedKits[kitId];
    var lab = L();
    if (!lab || !kit) { refreshPickers(); return; }

    var insts = Array.isArray(kit.instruments) ? kit.instruments
      : (Array.isArray(kit.sounds) ? kit.sounds.filter(function (s) { return s.kind === 'instrument'; }) : []);
    insts.forEach(function (inst) {
      if (inst && inst.name) {
        if (typeof lab.unregisterInst === 'function') lab.unregisterInst(inst.name);
        delete state.soundToKit[inst.name];
      }
    });

    var dks = Array.isArray(kit.drumKits) ? kit.drumKits : [];
    if (lab.drumKits) {
      var curKit = typeof lab.getDrumKit === 'function' ? lab.getDrumKit() : null;
      dks.forEach(function (dk) {
        if (dk && dk.name && lab.drumKits[dk.name] && lab.drumKits[dk.name].__kitId === kitId) {
          delete lab.drumKits[dk.name];
          delete state.soundToKit[dk.name];
          if (curKit === dk.name && typeof lab.setDrumKit === 'function') {
            lab.setDrumKit('Spark Kit');
          }
        }
      });
    }

    refreshPickers();
  }

  /* ==================== USER IMPORTED KITS (DEVICE-ONLY) ==================== */
  function registerUserKitIntoSpark(rec) {
    if (!rec || !rec.name || !rec.pads) return false;
    var kitLabel = rec.name;
    var entry = {
      id: rec.id,
      name: kitLabel,
      pads: rec.pads,
      decoded: new WeakMap()
    };
    state.userKits[kitLabel] = entry;
    var lab = L();
    if (lab && lab.drumKits) {
      var table = {};
      Object.keys(rec.pads).forEach(function (p) { table[p] = true; });
      Object.defineProperty(table, '__userSampleKit', { value: true, enumerable: false });
      Object.defineProperty(table, '__userKitId', { value: rec.id, enumerable: false });
      Object.defineProperty(table, '__cat', { value: 'spark', enumerable: false });
      lab.drumKits[kitLabel] = table;
      // Pre-decode on active AudioContext if available
      var c = null;
      try { c = lab.ac && lab.ac(); } catch (_e) {}
      if (c) predecodeUserKit(entry, c);
    }
    refreshPickers();
    return true;
  }

  function predecodeUserKit(entry, ctx) {
    if (!entry || !ctx) return Promise.resolve();
    var map = entry.decoded.get(ctx);
    if (!map) { map = Object.create(null); entry.decoded.set(ctx, map); }
    var promises = Object.keys(entry.pads).map(function (pad) {
      if (map[pad]) return Promise.resolve();
      var p = entry.pads[pad];
      if (!p || !p.buffer) return Promise.resolve();
      var copy = p.buffer.slice ? p.buffer.slice(0) : p.buffer;
      return ctx.decodeAudioData(copy).then(function (ab) {
        map[pad] = ab;
      }).catch(function () {});
    });
    return Promise.all(promises);
  }

  function playUserDrum(kitName, piece, t, vol, ctx, dest) {
    var entry = state.userKits[kitName];
    if (!entry || !ctx) return false;
    var map = entry.decoded.get(ctx);
    var buf = map && map[piece];
    if (!buf && map) {
      // Fallback to first assigned pad if this specific pad has no sample
      var firstKey = Object.keys(map)[0];
      if (firstKey) buf = map[firstKey];
    }
    if (!buf) {
      predecodeUserKit(entry, ctx);
      return false;
    }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, Math.min(1.0, (vol == null ? 1 : vol) * 0.9)), t);
    src.connect(g);
    g.connect(dest || ctx.destination);
    src.onended = function () {
      try { src.disconnect(); } catch (_e) {}
      try { g.disconnect(); } catch (_e2) {}
    };
    src.start(t);
    return true;
  }

  function unregisterUserKitFromSpark(id, name) {
    var lab = L();
    if (name && state.userKits[name]) delete state.userKits[name];
    if (lab && lab.drumKits && name && lab.drumKits[name] && lab.drumKits[name].__userKitId === id) {
      var cur = typeof lab.getDrumKit === 'function' ? lab.getDrumKit() : null;
      delete lab.drumKits[name];
      if (cur === name && typeof lab.setDrumKit === 'function') lab.setDrumKit('Spark Kit');
    }
    refreshPickers();
  }

  /* ==================== ONE-PLAYER-AT-A-TIME PREVIEW ==================== */
  function stopPreview() {
    state.previewTimers.forEach(function (id) { clearTimeout(id); });
    state.previewTimers = [];
    state.previewActiveId = null;
    try {
      var lab = L();
      if (lab && lab.stopAllPreview) lab.stopAllPreview();
    } catch (_e) {}
    var btns = document.querySelectorAll('[data-skl-preview-active="true"]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].removeAttribute('data-skl-preview-active');
      btns[i].setAttribute('aria-pressed', 'false');
    }
  }

  function reportPreviewFailure(message) {
    stopPreview();
    try { window.dispatchEvent(new CustomEvent('spark:kit-preview-error', { detail: { message: message } })); } catch (_e) {}
  }

  function schedulePreviewStep(delayMs, fn) {
    var tid = setTimeout(function () {
      try { fn(); } catch (_e) {}
    }, Math.max(0, Math.round(delayMs)));
    state.previewTimers.push(tid);
  }

  function previewKit(kitId) {
    stopPreview();
    state.previewActiveId = 'kit:' + kitId;
    var ctx = getAudioCtx();
    var lab = L();
    if (!ctx || !lab) return Promise.resolve(false);

    var playFromKit = function (kit) {
      // Audition 1 drum hit pattern + 2 melodic notes using the kit's own sounds
      var dk = kit.drumKits && kit.drumKits[0];
      var inst = kit.instruments && kit.instruments[0];
      var wasRegistered = !!state.installedKits[kit.id];
      if (!wasRegistered && inst && typeof lab.registerInst === 'function') {
        // Temporary audition without installing
        var def = inst.recipe || inst;
        if (def && def.waves) {
          var notes = [60, 64, 67, 72];
          notes.forEach(function (n, idx) {
            schedulePreviewStep(idx * 160, function () {
              playRecipeTone(ctx, def, n, 0.35, 0.55);
            });
          });
        }
      } else {
        if (dk && lab.drumKits && lab.drumKits[dk.name]) {
          var prevKit = lab.getDrumKit ? lab.getDrumKit() : 'Spark Kit';
          if (lab.setDrumKit) lab.setDrumKit(dk.name);
          ['kick', 'hat', 'snare', 'hat'].forEach(function (p, idx) {
            schedulePreviewStep(idx * 150, function () {
              if (lab.perfDrum) lab.perfDrum(p);
              if (idx === 3 && lab.setDrumKit && prevKit !== dk.name) lab.setDrumKit(prevKit);
            });
          });
        }
        if (inst && lab.perfKey) {
          [60, 63, 67].forEach(function (n, idx) {
            schedulePreviewStep(idx * 200, function () { lab.perfKey(n, inst.name); });
          });
        }
      }
      schedulePreviewStep(900, function () { state.previewActiveId = null; });
      return true;
    };

    if (state.installedKits[kitId]) {
      return Promise.resolve(playFromKit(state.installedKits[kitId]));
    }
    // Fetch kit JSON transiently for preview if online
    var ld = loader();
    if (!ld) return Promise.resolve(false);
    return ld.list().then(function (m) {
      var entry = (m.kits || []).find(function (k) { return k.id === kitId; });
      if (!entry) throw new Error('Kit not found');
      var url = ld.getBaseUrl() + '/' + String(entry.path).replace(/^\/+/, '');
      return fetch(url).then(function (r) {
        if (!r.ok) throw new Error('Preview unavailable (HTTP ' + r.status + ')');
        return r.json();
      }).then(playFromKit);
    }).catch(function (err) {
      showError('Could not preview kit: ' + (err && err.message ? err.message : String(err)));
      return false;
    });
  }

  function previewOutput(ctx) {
    var br = window.galaSparkAlbumBridgeV11;
    var dest = null;
    try { dest = br && typeof br.masterIn === 'function' ? br.masterIn() : null; } catch (_e) {}
    if (!dest) {
      try { var mt = SD() && SD().masterTap && SD().masterTap(); dest = mt && mt.masterGain; } catch (_e2) {}
    }
    if (!dest || dest.context !== ctx) throw new Error('Master audio output is not available.');
    return dest;
  }

  function playRecipeTone(ctx, def, midi, durSec, vel) {
    if (!ctx || !def || !Array.isArray(def.waves)) return;
    var now = ctx.currentTime + 0.01;
    var freq = 440 * Math.pow(2, (midi - 69) / 12);
    var out = ctx.createGain();
    var flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(Math.max(120, Math.min(12000, def.fc || 2400)), now);
    var peak = Math.max(0.05, Math.min(0.45, (vel || 0.7) * 0.35));
    var a = Math.max(0.004, Math.min(0.25, def.a || 0.01));
    var r = Math.max(0.05, Math.min(0.6, def.r || 0.25));
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(peak, now + a);
    out.gain.exponentialRampToValueAtTime(0.0001, now + durSec + r);
    flt.connect(out);
    var master = null;
    try { master = previewOutput(ctx); } catch (_e) {
      showError('Could not preview: master audio output is not available.');
      reportPreviewFailure('Preview is unavailable right now because the master audio output is not ready. Please try again.');
      return;
    }
    out.connect(master);
    def.waves.forEach(function (w) {
      var o = ctx.createOscillator();
      var wg = ctx.createGain();
      o.type = w[0] || 'sine';
      o.frequency.setValueAtTime(freq, now);
      o.detune.setValueAtTime(w[1] || 0, now);
      wg.gain.setValueAtTime((w[2] || 0.5) / Math.max(1, def.waves.length), now);
      o.connect(wg);
      wg.connect(flt);
      o.onended = function () {
        try { o.disconnect(); } catch (_e) {}
        try { wg.disconnect(); } catch (_e2) {}
      };
      o.start(now);
      o.stop(now + durSec + r + 0.04);
    });
    setTimeout(function () {
      try { flt.disconnect(); } catch (_e) {}
      try { out.disconnect(); } catch (_e2) {}
    }, Math.round((durSec + r + 0.15) * 1000));
  }

  /* Shared by preview and every MIDI clip add/drop path. Notes stay in musical beats,
     so the Arranger plays them at the project's tempo, just like the preview. */
  function prepareMidiClip(kitId, clip, sourceKit) {
    var kit = sourceKit || state.installedKits[kitId] || {};
    var isDrum = clip.category === 'drum-loop';
    var projKey = getProjectKey();
    var semi = isDrum ? 0 : transposeSemis(clip.key || kit.defaultKey || 'C', projKey);
    return {
      isDrum: isDrum,
      bpm: getProjectBpm(),
      projectKey: projKey,
      transposeSemitones: semi,
      lengthBeats: clip.lengthBeats || 8,
      notes: (clip.notes || []).map(function (n) {
        var out = { beat: n.beat || 0, durBeats: n.durBeats || 0.5, vel: n.vel || (isDrum ? 112 : 100) };
        if (isDrum) {
          out.row = n.row || GM_TO_ROW[n.note] || 'kick';
          out.midi = n.note;
        } else {
          out.midi = Math.max(24, Math.min(108, (n.note || 60) + semi));
          out.row = n.row || GM_TO_ROW[n.note] || 'kick';
        }
        return out;
      })
    };
  }

  function previewMidiClip(kitId, clipId) {
    stopPreview();
    var kit = state.installedKits[kitId];
    if (!kit || !Array.isArray(kit.clips)) return null;
    var clip = kit.clips.find(function (c) { return c.id === clipId; });
    if (!clip) return null;

    var prepared = prepareMidiClip(kitId, clip, kit);
    var bpm = prepared.bpm;
    var projKey = prepared.projectKey;
    var beatMs = (60 / bpm) * 1000;
    var semi = prepared.transposeSemitones;
    var lab = L();
    var ctx = getAudioCtx();
    state.previewActiveId = 'clip:' + clipId;

    var isDrum = clip.category === 'drum-loop';
    var prevKit = null;
    if (isDrum && lab && clip.targetSound && lab.drumKits && lab.drumKits[clip.targetSound]) {
      prevKit = lab.getDrumKit ? lab.getDrumKit() : null;
      if (lab.setDrumKit) lab.setDrumKit(clip.targetSound);
    }

    var instName = !isDrum && clip.targetSound && lab && lab.getInst && lab.getInst(clip.targetSound)
      ? clip.targetSound
      : ((kit.instruments && kit.instruments[0] && kit.instruments[0].name) || null);

    var maxEndMs = 0;
    prepared.notes.forEach(function (n) {
      var atMs = n.beat * beatMs;
      var durSec = Math.max(0.08, n.durBeats * (60 / bpm));
      if (atMs + durSec * 1000 > maxEndMs) maxEndMs = atMs + durSec * 1000;
      schedulePreviewStep(atMs, function () {
        if (isDrum) {
          var row = n.row;
          if (lab && lab.perfDrum) lab.perfDrum(row);
        } else {
          var midi = n.midi;
          if (lab && lab.perfKey && instName) {
            lab.perfKey(midi, instName);
          } else if (ctx && kit.instruments && kit.instruments[0]) {
            playRecipeTone(ctx, kit.instruments[0].recipe, midi, durSec, (n.vel || 100) / 127);
          }
        }
      });
    });

    schedulePreviewStep(maxEndMs + 150, function () {
      if (prevKit && lab && lab.setDrumKit) lab.setDrumKit(prevKit);
      state.previewActiveId = null;
    });

    return { bpm: bpm, projectKey: projKey, transposeSemitones: semi, noteCount: (clip.notes || []).length };
  }

  /* ==================== DROP MIDI CLIP ONTO SELECTED LAYER ==================== */
  function getSelectedLayerRow() {
    var ag = window.sparkArrangerGridV1;
    if (ag && typeof ag.getSelectedRow === 'function') {
      var r = ag.getSelectedRow();
      if (r && r.kind !== 'audio') return r;
    }
    var sd = SD();
    if (sd && sd.sel && sd.sel.rowKey && typeof sd.findRow === 'function') {
      var sr = sd.findRow(sd.sel.rowKey);
      if (sr && sr.kind !== 'audio') return sr;
    }
    if (sd && typeof sd.rows === 'function') {
      var rows = sd.rows() || [];
      for (var i = 0; i < rows.length; i++) {
        if (rows[i] && rows[i].kind !== 'audio' && rows[i].selected) return rows[i];
      }
      for (var j = 0; j < rows.length; j++) {
        if (rows[j] && rows[j].kind !== 'audio') return rows[j];
      }
    }
    return null;
  }

  function dropMidiClipToSelectedLayer(kitId, clipId) {
    stopPreview();
    var kit = state.installedKits[kitId];
    if (!kit || !Array.isArray(kit.clips)) return { ok: false, error: 'Kit is not installed.' };
    var clip = kit.clips.find(function (c) { return c.id === clipId; });
    if (!clip) return { ok: false, error: 'Clip not found.' };

    var selRow = getSelectedLayerRow();
    if (!selRow || selRow.kind === 'audio') {
      return { ok: false, error: 'Select an instrument or drum layer first.' };
    }

    var ag = window.sparkArrangerGridV1;
    if (!ag || typeof ag.commitRecordedClip !== 'function') {
      return { ok: false, error: 'Arranger clip engine is not ready.' };
    }

    var prepared = prepareMidiClip(kitId, clip, kit);
    var projKey = prepared.projectKey;
    var isDrum = prepared.isDrum;
    var semi = prepared.transposeSemitones;
    var startBeat = 0;
    try {
      if (typeof ag.getPlayheadBeat === 'function') startBeat = Math.max(0, Math.round(ag.getPlayheadBeat() * 4) / 4);
    } catch (_e) {}

    var absNotes = [];
    var absDrums = [];
    prepared.notes.forEach(function (n) {
      if (isDrum) {
        absDrums.push({
          beat: startBeat + n.beat,
          row: n.row,
          vel: n.vel
        });
      } else {
        absNotes.push({
          beat: startBeat + n.beat,
          midi: n.midi,
          len: Math.max(0.25, n.durBeats),
          vel: n.vel
        });
      }
    });

    var durBeats = Math.max(1, clip.lengthBeats || 8);
    var committed = ag.commitRecordedClip(selRow, startBeat, durBeats, absNotes, absDrums);
    // Use the clip's target sound only when the layer has no instrument or kit yet.
    var tr = selRow.tr;
    var layerEmpty = !!tr && !tr.kitRef && (tr.role === 'drums' ? (!tr.drumKit && !tr.inst) : !tr.inst);
    if (committed && layerEmpty && clip.targetSound && state.soundToKit[clip.targetSound]) {
      var ref = state.soundToKit[clip.targetSound];
      if (!isDrum && selRow.tr.role !== 'drums') {
        selRow.tr.inst = clip.targetSound;
        selRow.tr.kitRef = { kitId: ref.kitId, kitVersion: ref.kitVersion, soundId: ref.soundId };
      } else if (isDrum && selRow.tr.role === 'drums') {
        selRow.tr.drumKit = clip.targetSound;
        selRow.tr.kitRef = { kitId: ref.kitId, kitVersion: ref.kitVersion, soundId: ref.soundId };
      }
    }
    var sd = SD();
    try { if (sd && sd.renderArrange) sd.renderArrange(); } catch (_e2) {}
    try { if (L() && L().saveProj) L().saveProj(); } catch (_e3) {}

    return {
      ok: true,
      trackName: selRow.name || (selRow.tr && selRow.tr.name) || 'Selected Layer',
      clipId: committed ? committed.id : null,
      addedNotes: absNotes.length,
      addedDrums: absDrums.length,
      transposeSemitones: semi,
      projectKey: projKey,
      bpm: getProjectBpm()
    };
  }

  /* ==================== PROJECT KIT-REF STAMPING & MISSING KIT PROMPT ==================== */
  function stampActiveTrackKitRef(soundName) {
    var ref = state.soundToKit[soundName];
    var row = getSelectedLayerRow();
    var tr = row && row.tr;
    if (!tr) return;
    if (tr.kitRef) {
      var current = tr.role === 'drums' ? (tr.drumKit || tr.inst) : tr.inst;
      // Syncing the picker to this layer must keep its saved, pinned kit reference,
      // including when that kit is not downloaded on this device.
      if (current && soundName === current) return;
      if (!soundName && current) {
        var loaderNow = loader();
        var installed = !!state.installedKits[tr.kitRef.kitId] ||
          !!(loaderNow && loaderNow.isOnDeviceSync && loaderNow.isOnDeviceSync(tr.kitRef.kitId));
        if (!installed) return;
      }
    }
    if (ref) {
      tr.kitRef = { kitId: ref.kitId, kitVersion: ref.kitVersion, soundId: ref.soundId };
    } else if (tr.kitRef) {
      delete tr.kitRef;
    }
  }

  function findMissingProjectKits(snap) {
    var tracks = [];
    if (snap && Array.isArray(snap.tracks)) tracks = snap.tracks.slice();
    else if (L() && typeof L().getTracks === 'function') tracks = (L().getTracks() || []).slice();
    if (snap && snap.prod && Array.isArray(snap.prod.tracks)) tracks = tracks.concat(snap.prod.tracks);
    else if (!snap && L() && typeof L().getSONG === 'function') {
      var song = L().getSONG();
      if (song && Array.isArray(song.tracks)) tracks = tracks.concat(song.tracks);
    }

    var missingMap = Object.create(null);
    var updateMap = Object.create(null);
    var ld = loader();

    tracks.forEach(function (tr) {
      if (!tr || !tr.kitRef || !tr.kitRef.kitId) return;
      var kid = tr.kitRef.kitId;
      var onDevice = !!state.installedKits[kid] || (ld && ld.isOnDeviceSync && ld.isOnDeviceSync(kid));
      if (!onDevice) {
        if (!missingMap[kid]) {
          missingMap[kid] = {
            kitId: kid,
            kitVersion: tr.kitRef.kitVersion || '1.0.0',
            soundIds: []
          };
        }
        if (tr.kitRef.soundId) missingMap[kid].soundIds.push(tr.kitRef.soundId);
      } else if (state.manifest && Array.isArray(state.manifest.kits)) {
        var entry = state.manifest.kits.find(function (k) { return k.id === kid; });
        if (entry && entry.version && tr.kitRef.kitVersion && entry.version !== tr.kitRef.kitVersion) {
          updateMap[kid] = { kitId: kid, pinnedVersion: tr.kitRef.kitVersion, latestVersion: entry.version, title: entry.title || entry.name || kid };
        }
      }
    });

    return {
      missing: Object.keys(missingMap).map(function (k) { return missingMap[k]; }),
      updates: Object.keys(updateMap).map(function (k) { return updateMap[k]; })
    };
  }

  function renderMissingKitBanner(result) {
    var old = $('sklMissingBanner');
    if (old) old.remove();
    state.bannerResult = result;
    state.missingKits = result.missing || [];
    if (!state.missingKits.length && !(result.updates && result.updates.length)) return;

    var bar = document.createElement('div');
    bar.id = 'sklMissingBanner';
    bar.className = 'skl-missing-banner';
    bar.setAttribute('role', 'alert');

    if (state.missingKits.length) {
      var msg = document.createElement('div');
      msg.className = 'skl-missing-msg';
      var names = state.missingKits.map(function (m) {
        var entry = state.manifest && state.manifest.kits && state.manifest.kits.find(function (k) { return k.id === m.kitId; });
        return (entry && (entry.title || entry.name)) || m.kitId;
      });
      msg.textContent = 'This project uses Sound Kit(s) not downloaded on this device: ' + names.join(', ') + '.';
      bar.appendChild(msg);

      var actions = document.createElement('div');
      actions.className = 'skl-missing-actions';
      state.missingKits.forEach(function (m) {
        var entry = state.manifest && state.manifest.kits && state.manifest.kits.find(function (k) { return k.id === m.kitId; });
        var label = (entry && (entry.title || entry.name)) || m.kitId;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skl-btn skl-btn-primary';
        btn.setAttribute('data-skl-missing-dl', m.kitId);
        btn.textContent = 'Download ' + label;
        btn.addEventListener('click', function () {
          state._missingDownloading = true;
          btn.disabled = true;
          btn.textContent = 'Downloading ' + label + '...';
          downloadAndRegister(m.kitId).then(function () {
            state._missingDownloading = false;
            checkProjectKits();
          }).catch(function (err) {
            state._missingDownloading = false;
            btn.disabled = false;
            btn.textContent = 'Retry Download ' + label;
            showError(err && err.message ? err.message : 'Download failed.');
          });
        });
        actions.appendChild(btn);
      });
      var dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'skl-btn';
      dismiss.textContent = 'Dismiss';
      dismiss.addEventListener('click', function () { bar.remove(); });
      actions.appendChild(dismiss);
      bar.appendChild(actions);
    } else if (result.updates && result.updates.length) {
      var uMsg = document.createElement('div');
      uMsg.className = 'skl-missing-msg';
      uMsg.textContent = 'Sound Kit update available: ' + result.updates.map(function (u) {
        return u.title + ' (project pinned to v' + u.pinnedVersion + ', latest v' + u.latestVersion + ')';
      }).join(', ');
      bar.appendChild(uMsg);
    }

    document.body.appendChild(bar);
  }

  function checkProjectKits(snap) {
    var res = findMissingProjectKits(snap);
    renderMissingKitBanner(res);
    var target = snap || { tracks: (L() && typeof L().getTracks === 'function') ? (L().getTracks() || []) : [] };
    var titleGeneration = state.missingGeneration = (state.missingGeneration || 0) + 1;
    if ((res.missing.length || res.updates.length) && loader() && loader().list) {
      loader().list().then(function (m) {
        if (!m || !Array.isArray(m.kits)) return;
        state.manifest = m;
        if (titleGeneration === state.missingGeneration && !state._missingDownloading && $('sklMissingBanner') && state.bannerResult) {
          var redraw = state.bannerResult;
          var bar = $('sklMissingBanner');
          var msg = bar.querySelector('.skl-missing-msg');
          var labelFor = function (id) { var e = m.kits.find(function (k) { return k.id === id; }); return (e && (e.title || e.name)) || id; };
          if (msg && redraw.missing.length) {
            msg.textContent = 'This project uses Sound Kit(s) not downloaded on this device: ' + redraw.missing.map(function (x) { return labelFor(x.kitId); }).join(', ') + '.';
            Array.prototype.forEach.call(bar.querySelectorAll('[data-skl-missing-dl]'), function (btn) {
              if (!btn.disabled && /^Download /.test(btn.textContent)) btn.textContent = 'Download ' + labelFor(btn.getAttribute('data-skl-missing-dl'));
            });
          } else if (msg && redraw.updates && redraw.updates.length) {
            msg.textContent = 'Sound Kit update available: ' + redraw.updates.map(function (u) {
              return labelFor(u.kitId) + ' (project pinned to v' + u.pinnedVersion + ', latest v' + u.latestVersion + ')';
            }).join(', ');
          }
        }
      }).catch(function () {});
    }
    var hasAnyRef = Array.isArray(target.tracks) && target.tracks.some(function (t) { return !!(t && t.kitRef && t.kitRef.kitId); });
    var ld = loader();
    if (hasAnyRef && ld && typeof ld.resolveProjectKits === 'function') {
      ld.resolveProjectKits(target).then(function (resolved) {
        if (!resolved) return;
        var mapped = {
          missing: (resolved.missing || []).map(function (m) {
            return { kitId: m.kitId, kitVersion: (m.versionsNeeded && m.versionsNeeded[0]) || m.manifestVersion || '1.0.0' };
          }),
          updates: (resolved.outdated || []).map(function (u) {
            return { kitId: u.kitId, pinnedVersion: (u.versionsNeeded && u.versionsNeeded[0]) || u.installedVersion, latestVersion: u.manifestVersion || u.installedVersion, title: (function () { var e = state.manifest && state.manifest.kits && state.manifest.kits.find(function (k) { return k.id === u.kitId; }); return (e && (e.title || e.name)) || u.kitId; })() };
          })
        };
        if (!state._missingDownloading) renderMissingKitBanner(mapped);
      }).catch(function () {});
    }
    return res;
  }

  /* ==================== DOWNLOAD / REMOVE HELPERS ==================== */
  function downloadAndRegister(kitId, onProgress, opts) {
    var ld = loader();
    if (!ld) return Promise.reject(new Error('Kit loader unavailable.'));
    opts = opts || {};
    return ld.download(kitId, { onProgress: onProgress, onFileProgress: opts.onFileProgress, signal: opts.signal }).then(function (kit) {
      registerKitIntoSpark(kit);
      renderModalBody();
      updateStorageReadout();
      return kit;
    });
  }

  function removeAndUnregister(kitId) {
    var ld = loader();
    if (!ld) return Promise.reject(new Error('Kit loader unavailable.'));
    stopPreview();
    return ld.remove(kitId).then(function () {
      unregisterKitFromSpark(kitId);
      renderModalBody();
      updateStorageReadout();
      return true;
    });
  }

  /* ==================== STYLES & MODAL UI ==================== */
  function injectCSS() {
    if ($('sklStyles')) return;
    var st = document.createElement('style');
    st.id = 'sklStyles';
    st.textContent = [
      '.skl-trigger{min-width:44px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #FFD968;background:#162447;color:#FFF7DF;font:700 13px/1.2 inherit;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;touch-action:manipulation}',
      '.skl-trigger:focus-visible,.skl-btn:focus-visible,.skl-tab:focus-visible,.skl-sel:focus-visible,.skl-input:focus-visible{outline:2px solid #8DEBFA;outline-offset:2px}',
      '.skl-backdrop{position:fixed;inset:0;z-index:2147483500;background:rgba(4,9,22,.82);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}',
      '.skl-backdrop[hidden]{display:none!important}',
      '.skl-dialog{width:min(940px,100%);max-height:92vh;background:#0B1328;color:#F3EAD8;border:1px solid rgba(255,217,104,.55);border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 48px rgba(0,0,0,.65)}',
      '.skl-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;border-bottom:1px solid rgba(141,235,250,.22);flex-wrap:wrap}',
      '.skl-title{margin:0;font:800 18px/1.2 inherit;color:#FFD968}',
      '.skl-storage{font:600 12px/1.2 inherit;color:#8DEBFA}',
      '.skl-tabs{display:flex;gap:8px;padding:10px 16px;border-bottom:1px solid rgba(141,235,250,.18);flex-wrap:wrap}',
      '.skl-tab{min-width:44px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(141,235,250,.4);background:#132042;color:#F3EAD8;font:700 13px/1 inherit;cursor:pointer;touch-action:manipulation}',
      '.skl-tab[aria-selected="true"]{background:#FFD968;color:#110B02;border-color:#FFD968}',
      '.skl-filters{display:flex;gap:8px;padding:10px 16px 0;flex-wrap:wrap;align-items:center}',
      '.skl-sel,.skl-input{min-height:44px;height:44px;border-radius:10px;border:1px solid rgba(141,235,250,.45);background:#101C3A;color:#F3EAD8;font:600 14px/1.2 inherit;padding:0 12px;box-sizing:border-box}',
      '.skl-body{padding:14px 16px 18px;overflow-y:auto;flex:1 1 auto;display:flex;flex-direction:column;gap:12px}',
      '.skl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:12px}',
      '.skl-card{background:#121E3E;border:1px solid rgba(141,235,250,.28);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px}',
      '.skl-card-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap}',
      '.skl-card-title{margin:0;font:800 16px/1.2 inherit;color:#FFF7DF}',
      '.skl-badge{display:inline-block;padding:3px 8px;border-radius:999px;background:#1D305E;color:#8DEBFA;font:700 11px/1.2 inherit;max-width:100%}',
      '.skl-desc{margin:0;font:500 13px/1.4 inherit;color:#DCE6F7}',
      '.skl-meta{font:600 12px/1.3 inherit;color:#FFD968}',
      '.skl-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;padding-top:4px}',
      '.skl-btn{min-width:44px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(141,235,250,.5);background:#16274F;color:#FFF7DF;font:700 13px/1.1 inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;touch-action:manipulation}',
      '.skl-btn-primary{background:#FFD968;color:#110B02;border-color:#FFD968}',
      '.skl-btn-danger{background:#5C1725;color:#FFE8EC;border-color:#FF8EA1}',
      '.skl-btn[disabled]{opacity:.55;cursor:not-allowed}',
      '.skl-err{background:#4A1320;color:#FFE8EC;border:1px solid #FF8EA1;border-radius:10px;padding:10px 12px;font:600 13px/1.35 inherit;display:flex;justify-content:space-between;align-items:center;gap:10px;margin:10px 16px 0}',
      '.skl-err[hidden]{display:none!important}',
      '.skl-notice{background:#15254B;color:#DCE6F7;border:1px solid rgba(255,217,104,.45);border-radius:10px;padding:10px 12px;font:600 13px/1.4 inherit}',
      '.skl-midi-row{background:#121E3E;border:1px solid rgba(141,235,250,.25);border-radius:12px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.skl-pad-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;background:#121E3E;border:1px solid rgba(141,235,250,.22);border-radius:10px;flex-wrap:wrap}',
      '.skl-missing-banner{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147483550!important;width:min(760px,calc(100% - 24px));background:#1A132F;color:#FFF7DF;border:2px solid #FFD968;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;box-shadow:0 12px 32px rgba(0,0,0,.6)}',
      '.skl-missing-actions{display:flex;gap:8px;flex-wrap:wrap}',
      '@media (prefers-reduced-motion: reduce){.skl-dialog,.skl-btn,.skl-tab,.skl-trigger{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function showError(msg) {
    state.manifestError = msg;
    if (state.importHost && state.importHost.isConnected) {
      var inline = state.importHost.parentNode && state.importHost.parentNode.querySelector('[data-slb="import-error"]');
      if (inline) { inline.textContent = msg || ''; inline.hidden = !msg; }
    }
    var errEl = $('sklErrorBanner');
    if (errEl) {
      errEl.hidden = !msg;
      var txt = errEl.querySelector('.skl-err-text');
      if (txt) txt.textContent = msg || '';
    }
  }

  function updateStorageReadout() {
    var ld = loader();
    var el = $('sklStorageReadout');
    if (!ld || !el) return;
    ld.getStorageUsage().then(function (u) {
      el.textContent = 'Storage used: ' + fmtBytes(u.totalBytes) + ' (' + u.kitCount + ' kit' + (u.kitCount === 1 ? '' : 's') + (u.userKitCount ? ', ' + u.userKitCount + ' imported' : '') + ')';
    }).catch(function () {});
  }

  function ensureModal() {
    if ($('sklModal')) return $('sklModal');
    injectCSS();
    var wrap = document.createElement('div');
    wrap.id = 'sklModal';
    wrap.className = 'skl-backdrop';
    wrap.hidden = true;
    wrap.innerHTML = [
      '<div class="skl-dialog" role="dialog" aria-modal="true" aria-labelledby="sklTitle">',
      '  <div class="skl-head">',
      '    <div><h2 id="sklTitle" class="skl-title">Sound Kit Library</h2><div id="sklStorageReadout" class="skl-storage">Storage used: 0 B</div></div>',
      '    <button type="button" id="sklCloseBtn" class="skl-btn" aria-label="Close Sound Kit Library">✕ Close</button>',
      '  </div>',
      '  <div class="skl-tabs" role="tablist" aria-label="Sound Kit Library sections">',
      '    <button type="button" class="skl-tab" role="tab" data-skl-tab="catalog" aria-selected="true">Kit Catalog</button>',
      '    <button type="button" class="skl-tab" role="tab" data-skl-tab="midi" aria-selected="false">MIDI Loops &amp; Chords</button>',
      '    <button type="button" class="skl-tab" role="tab" data-skl-tab="import" aria-selected="false">Import Your Own Kit</button>',
      '  </div>',
      '  <div id="sklErrorBanner" class="skl-err" role="alert" hidden><span class="skl-err-text"></span><button type="button" id="sklRetryBtn" class="skl-btn">Retry</button></div>',
      '  <div id="sklBody" class="skl-body"></div>',
      '</div>'
    ].join('');
    document.body.appendChild(wrap);

    $('sklCloseBtn').addEventListener('click', closeLibrary);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeLibrary(); });
    $('sklRetryBtn').addEventListener('click', function () {
      showError(null);
      refreshCatalog(true);
    });
    var tabs = wrap.querySelectorAll('[data-skl-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function (ev) {
        state.tab = ev.currentTarget.getAttribute('data-skl-tab');
        for (var j = 0; j < tabs.length; j++) {
          tabs[j].setAttribute('aria-selected', tabs[j].getAttribute('data-skl-tab') === state.tab ? 'true' : 'false');
        }
        renderModalBody();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('sklModal') && !$('sklModal').hidden) closeLibrary();
    });
    return wrap;
  }

  function renderCatalogTab(body) {
    var filters = document.createElement('div');
    filters.className = 'skl-filters';
    var relSel = document.createElement('select');
    relSel.className = 'skl-sel';
    relSel.id = 'sklReleaseFilter';
    relSel.setAttribute('aria-label', 'Filter by release');
    relSel.innerHTML = '<option value="all">All Releases</option>';
    var rels = (state.manifest && Array.isArray(state.manifest.releases)) ? state.manifest.releases : [];
    rels.forEach(function (r) {
      var o = document.createElement('option');
      o.value = String(r.version);
      o.textContent = r.title || ('Release ' + r.version);
      if (state.releaseFilter === o.value) o.selected = true;
      relSel.appendChild(o);
    });
    relSel.addEventListener('change', function () { state.releaseFilter = relSel.value; renderModalBody(); });

    var stSel = document.createElement('select');
    stSel.className = 'skl-sel';
    stSel.id = 'sklStatusFilter';
    stSel.setAttribute('aria-label', 'Filter by install status');
    stSel.innerHTML = '<option value="all">All Kits</option><option value="installed">Installed on Device</option>';
    stSel.value = state.statusFilter;
    stSel.addEventListener('change', function () { state.statusFilter = stSel.value; renderModalBody(); });

    filters.appendChild(relSel);
    filters.appendChild(stSel);
    body.appendChild(filters);

    if (!state.manifest || !Array.isArray(state.manifest.kits)) {
      var empty = document.createElement('div');
      empty.className = 'skl-notice';
      empty.textContent = state.manifestError ? 'Unable to load the kit catalog. Check your connection or tap Retry.' : 'Loading Sound Kit catalog...';
      body.appendChild(empty);
      return;
    }

    var kits = state.manifest.kits.filter(function (k) {
      if (state.releaseFilter !== 'all' && String(k.release) !== state.releaseFilter) return false;
      var installed = !!state.installedKits[k.id];
      if (state.statusFilter === 'installed' && !installed) return false;
      return true;
    });

    var grid = document.createElement('div');
    grid.className = 'skl-grid';
    kits.forEach(function (k) {
      var installed = !!state.installedKits[k.id];
      var card = document.createElement('article');
      card.className = 'skl-card';
      card.setAttribute('data-skl-kit', k.id);

      var head = document.createElement('div');
      head.className = 'skl-card-head';
      var title = document.createElement('h3');
      title.className = 'skl-card-title';
      title.textContent = k.title || k.name || k.id;
      var badge = document.createElement('span');
      badge.className = 'skl-badge';
      badge.textContent = 'Release ' + (k.release || 1) + ' · ' + (k.category || 'Kit');
      head.appendChild(title);
      head.appendChild(badge);
      card.appendChild(head);

      var desc = document.createElement('p');
      desc.className = 'skl-desc';
      desc.textContent = k.description || '';
      card.appendChild(desc);

      var cnt = k.counts || {};
      var midiTotal = (cnt.midiDrums || 0) + (cnt.midiBass || 0) + (cnt.midiMelodies || 0) + (cnt.midiChords || 0);
      var meta = document.createElement('div');
      meta.className = 'skl-meta';
      meta.textContent = (cnt.instruments || 0) + ' instruments · ' + (cnt.drumKits || 0) + ' drum kits · ' + midiTotal + ' MIDI · ' + fmtBytes(k.totalBytes || k.sizeBytes || 0);
      card.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'skl-actions';

      var prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'skl-btn';
      prevBtn.setAttribute('data-skl-preview', k.id);
      prevBtn.textContent = 'Preview';
      prevBtn.addEventListener('click', function () { previewKit(k.id); });
      actions.appendChild(prevBtn);

      if (!installed) {
        var dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'skl-btn skl-btn-primary';
        dlBtn.setAttribute('data-skl-download', k.id);
        dlBtn.textContent = 'Download';
        dlBtn.addEventListener('click', function () {
          dlBtn.disabled = true;
          dlBtn.textContent = 'Downloading...';
          showError(null);
          downloadAndRegister(k.id).catch(function (err) {
            dlBtn.disabled = false;
            dlBtn.textContent = 'Download';
            showError(err && err.message ? err.message : 'Download failed.');
          });
        });
        actions.appendChild(dlBtn);
      } else {
        var midiBtn = document.createElement('button');
        midiBtn.type = 'button';
        midiBtn.className = 'skl-btn';
        midiBtn.textContent = 'MIDI (' + midiTotal + ')';
        midiBtn.addEventListener('click', function () {
          state.midiKitFilter = k.id;
          state.tab = 'midi';
          var tabs = document.querySelectorAll('[data-skl-tab]');
          for (var j = 0; j < tabs.length; j++) tabs[j].setAttribute('aria-selected', tabs[j].getAttribute('data-skl-tab') === 'midi' ? 'true' : 'false');
          renderModalBody();
        });
        actions.appendChild(midiBtn);

        var rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'skl-btn skl-btn-danger';
        rmBtn.setAttribute('data-skl-remove', k.id);
        rmBtn.textContent = 'Remove';
        rmBtn.addEventListener('click', function () {
          removeAndUnregister(k.id);
        });
        actions.appendChild(rmBtn);
      }

      card.appendChild(actions);
      grid.appendChild(card);
    });
    body.appendChild(grid);
  }

  function renderMidiTab(body) {
    var info = document.createElement('div');
    info.className = 'skl-notice';
    info.id = 'sklMidiProjectInfo';
    info.textContent = 'Preview and Drop automatically follow your song: Key ' + getProjectKey() + ' · Tempo ' + getProjectBpm() + ' BPM. Clips drop onto the selected layer as editable MIDI.';
    body.appendChild(info);

    var installedIds = Object.keys(state.installedKits);
    if (!installedIds.length) {
      var none = document.createElement('div');
      none.className = 'skl-notice';
      none.textContent = 'Download a Sound Kit from the Catalog tab to browse and drop its royalty-free MIDI loops & chord progressions.';
      body.appendChild(none);
      return;
    }

    var filters = document.createElement('div');
    filters.className = 'skl-filters';
    var kitSel = document.createElement('select');
    kitSel.className = 'skl-sel';
    kitSel.setAttribute('aria-label', 'Filter MIDI by kit');
    kitSel.innerHTML = '<option value="all">All Installed Kits</option>';
    installedIds.forEach(function (kid) {
      var k = state.installedKits[kid];
      var o = document.createElement('option');
      o.value = kid;
      o.textContent = k.title || k.name || kid;
      if (state.midiKitFilter === kid) o.selected = true;
      kitSel.appendChild(o);
    });
    kitSel.addEventListener('change', function () { state.midiKitFilter = kitSel.value; renderModalBody(); });

    var catSel = document.createElement('select');
    catSel.className = 'skl-sel';
    catSel.setAttribute('aria-label', 'Filter MIDI by type');
    catSel.innerHTML = '<option value="all">All Types</option><option value="drum-loop">Drum Grooves</option><option value="bass">Bass Lines</option><option value="melody">Melodies</option><option value="chords">Chord Progressions</option>';
    catSel.value = state.midiCatFilter;
    catSel.addEventListener('change', function () { state.midiCatFilter = catSel.value; renderModalBody(); });
    filters.appendChild(kitSel);
    filters.appendChild(catSel);
    body.appendChild(filters);

    var statusMsg = document.createElement('div');
    statusMsg.id = 'sklMidiDropStatus';
    statusMsg.className = 'skl-storage';
    statusMsg.setAttribute('aria-live', 'polite');
    body.appendChild(statusMsg);

    installedIds.forEach(function (kid) {
      if (state.midiKitFilter !== 'all' && state.midiKitFilter !== kid) return;
      var kit = state.installedKits[kid];
      (kit.clips || []).forEach(function (c) {
        if (state.midiCatFilter !== 'all' && c.category !== state.midiCatFilter) return;
        var row = document.createElement('div');
        row.className = 'skl-midi-row';
        row.setAttribute('data-skl-clip', c.id);

        var left = document.createElement('div');
        left.innerHTML = '<strong>' + c.title + '</strong><div class="skl-storage">' + (kit.title || kid) + ' · ' + c.category + ' · ' + c.key + ' ' + c.mode + ' · ' + c.bpm + ' BPM</div>';
        row.appendChild(left);

        var right = document.createElement('div');
        right.className = 'skl-actions';
        var pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = 'skl-btn';
        pBtn.setAttribute('data-skl-clip-preview', c.id);
        pBtn.textContent = 'Preview';
        pBtn.addEventListener('click', function () { previewMidiClip(kid, c.id); });

        var dBtn = document.createElement('button');
        dBtn.type = 'button';
        dBtn.className = 'skl-btn skl-btn-primary';
        dBtn.setAttribute('data-skl-clip-drop', c.id);
        dBtn.textContent = 'Drop to Layer';
        dBtn.addEventListener('click', function () {
          var res = dropMidiClipToSelectedLayer(kid, c.id);
          statusMsg.textContent = res.ok
            ? ('Dropped "' + c.title + '" onto ' + res.trackName + ' (Key ' + res.projectKey + ', ' + res.bpm + ' BPM).')
            : (res.error || 'Could not drop clip.');
        });

        right.appendChild(pBtn);
        right.appendChild(dBtn);
        row.appendChild(right);
        body.appendChild(row);
      });
    });
  }

  function renderImportTab(body) {
    var notice = document.createElement('div');
    notice.className = 'skl-notice';
    notice.textContent = 'Your own sounds — stored on this device only (never uploaded). You are responsible for the rights to any audio files you import. Supported: WAV, MP3, OGG, M4A, FLAC, WebM (max 5 MB per pad, 25 MB per kit).';
    body.appendChild(notice);

    var nameRow = document.createElement('div');
    nameRow.className = 'skl-filters';
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = 'sklImportName';
    nameInput.className = 'skl-input';
    nameInput.placeholder = 'My Custom Drum Kit';
    nameInput.setAttribute('aria-label', 'Custom kit name');
    nameInput.value = state.pendingImportName || '';
    var rememberName = function () { state.pendingImportName = nameInput.value; };
    nameInput.addEventListener('input', rememberName);
    nameInput.addEventListener('change', rememberName);
    nameRow.appendChild(nameInput);

    var saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.id = 'sklImportSaveBtn';
    saveBtn.className = 'skl-btn skl-btn-primary';
    saveBtn.textContent = 'Save Kit to Device';
    saveBtn.addEventListener('click', function () {
      var kitName = (nameInput.value || '').trim();
      var padKeys = Object.keys(state.pendingImportPads);
      if (!kitName) { showError('Please enter a name for your custom kit.'); return; }
      if (!padKeys.length) { showError('Please assign at least one audio file to a pad.'); return; }
      showError(null);
      var id = 'user-' + Date.now();
      loader().importUserKit({ id: id, name: kitName, pads: state.pendingImportPads }).then(function (rec) {
        registerUserKitIntoSpark(rec);
        state.pendingImportPads = Object.create(null);
        state.pendingImportName = '';
        nameInput.value = '';
        if (window.sparkDrumKitsV1 && window.sparkDrumKitsV1.select) window.sparkDrumKitsV1.select(rec.name, { preview: false });
        updateStorageReadout();
        renderModalBody();
      }).catch(function (err) {
        showError(err && err.message ? err.message : 'Failed to save custom kit.');
      });
    });
    nameRow.appendChild(saveBtn);
    body.appendChild(nameRow);

    IMPORT_PADS.forEach(function (pad) {
      var row = document.createElement('div');
      row.className = 'skl-pad-row';
      var assigned = state.pendingImportPads[pad.id];
      var lbl = document.createElement('span');
      lbl.textContent = pad.label + (assigned ? (' — ' + assigned.fileName + ' (' + fmtBytes(assigned.size) + ')') : ' — unassigned');
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.wav,.mp3,.ogg,.m4a,.flac,.webm,audio/*';
      inp.setAttribute('aria-label', 'Choose audio file for ' + pad.label);
      inp.setAttribute('data-skl-import-pad', pad.id);
      inp.style.minHeight = '44px';
      inp.addEventListener('change', function () {
        var file = inp.files && inp.files[0];
        if (!file) return;
        validateAndDecodePadFile(file).then(function (buf) {
          var total = buf.byteLength;
          Object.keys(state.pendingImportPads).forEach(function (k) {
            if (k !== pad.id) total += (state.pendingImportPads[k].size || 0);
          });
          if (total > MAX_KIT_BYTES) throw new Error('Total kit size exceeds 25 MB limit.');
          state.pendingImportPads[pad.id] = { fileName: file.name, mimeType: file.type || 'audio/wav', size: buf.byteLength, buffer: buf };
          showError(null);
          renderModalBody();
        }).catch(function (err) {
          inp.value = '';
          showError(err && err.message ? err.message : 'Invalid audio file.');
        });
      });
      row.appendChild(lbl);
      row.appendChild(inp);
      body.appendChild(row);
    });

    // Existing imported user kits
    loader().listUserKits().then(function (list) {
      if (!list.length) return;
      var h = document.createElement('h3');
      h.className = 'skl-card-title';
      h.textContent = 'My Imported Kits (On This Device Only)';
      body.appendChild(h);
      list.forEach(function (uk) {
        var r = document.createElement('div');
        r.className = 'skl-midi-row';
        r.setAttribute('data-skl-user-kit', uk.id);
        var info = document.createElement('div');
        info.innerHTML = '<strong>' + uk.name + '</strong> <span class="skl-badge">Your Own Sounds</span><div class="skl-storage">' + uk.padCount + ' pad(s) · ' + fmtBytes(uk.bytes) + '</div>';
        var acts = document.createElement('div');
        acts.className = 'skl-actions';
        var useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'skl-btn';
        useBtn.textContent = 'Use on Pads';
        useBtn.addEventListener('click', function () {
          if (window.sparkDrumKitsV1 && window.sparkDrumKitsV1.select) window.sparkDrumKitsV1.select(uk.name);
        });
        var rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'skl-btn skl-btn-danger';
        rmBtn.textContent = 'Remove';
        rmBtn.addEventListener('click', function () {
          loader().removeUserKit(uk.id).then(function () {
            unregisterUserKitFromSpark(uk.id, uk.name);
            updateStorageReadout();
            renderModalBody();
          });
        });
        acts.appendChild(useBtn);
        acts.appendChild(rmBtn);
        r.appendChild(info);
        r.appendChild(acts);
        body.appendChild(r);
      });
    });
  }

  function validateAndDecodePadFile(file) {
    if (!file) return Promise.reject(new Error('No file selected.'));
    var okType = (file.type && file.type.indexOf('audio/') === 0) || ALLOWED_EXT.test(file.name || '');
    if (!okType) return Promise.reject(new Error('Unsupported file type. Choose WAV, MP3, OGG, M4A, FLAC, or WebM audio.'));
    if (file.size > MAX_PAD_BYTES) return Promise.reject(new Error('File "' + file.name + '" exceeds the 5 MB per-pad limit.'));
    if (file.size === 0) return Promise.reject(new Error('File "' + file.name + '" is empty.'));
    return file.arrayBuffer().then(function (ab) {
      var ctx = getAudioCtx() || (typeof AudioContext !== 'undefined' ? new AudioContext() : null);
      if (!ctx) return ab;
      return ctx.decodeAudioData(ab.slice(0)).then(function () { return ab; }, function () {
        throw new Error('Could not decode "' + file.name + '" as valid audio.');
      });
    });
  }

  function renderModalBody() {
    if (state.importHost && state.importHost.isConnected) {
      var host = state.importHost;
      var currentName = host.querySelector('#sklImportName');
      if (currentName) state.pendingImportName = currentName.value;
      var focused = currentName && document.activeElement === currentName;
      host.innerHTML = '';
      renderImportTab(host);
      if (focused) { var restored = host.querySelector('#sklImportName'); if (restored) restored.focus(); }
      return;
    }
    var body = $('sklBody');
    if (!body) return;
    body.innerHTML = '';
    if (state.tab === 'catalog') renderCatalogTab(body);
    else if (state.tab === 'midi') renderMidiTab(body);
    else renderImportTab(body);
  }

  function refreshCatalog(force) {
    var ld = loader();
    if (!ld) return Promise.resolve(null);
    return ld.list({ forceRefresh: !!force }).then(function (m) {
      state.manifest = m;
      showError(null);
      renderModalBody();
      updateStorageReadout();
      return m;
    }).catch(function (err) {
      state.manifest = null;
      showError(err && err.message ? err.message : 'Could not load Sound Kit catalog.');
      renderModalBody();
      return null;
    });
  }

  function openLibrary(tabName) {
    state.importHost = null;
    ensureModal();
    if (tabName) state.tab = tabName;
    var modal = $('sklModal');
    modal.hidden = false;
    var tabs = modal.querySelectorAll('[data-skl-tab]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-skl-tab') === state.tab ? 'true' : 'false');
    }
    updateStorageReadout();
    if (!state.manifest) refreshCatalog(false);
    else renderModalBody();
  }

  function closeLibrary() {
    stopPreview();
    var m = $('sklModal');
    if (m) m.hidden = true;
  }

  function mountTriggerButton() {
    if ($('sklOpenBtn')) return;
    injectCSS();
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'sklOpenBtn';
    btn.className = 'skl-trigger';
    btn.textContent = 'Sound Kits';
    btn.setAttribute('aria-label', 'Open Sound Kit Library');
    btn.addEventListener('click', function () { openLibrary('catalog'); });

    var host = $('sawDock') || $('sdTools') || document.querySelector('.sd-head-right') || document.querySelector('.sd-bar');
    if (host) host.appendChild(btn);
    else {
      btn.style.position = 'fixed';
      btn.style.bottom = '14px';
      btn.style.right = '14px';
      btn.style.zIndex = '9990';
      document.body.appendChild(btn);
    }
  }

  /* ==================== BOOT ==================== */
  function restoreOfflineKits() {
    var ld = loader();
    if (!ld) return Promise.resolve();
    var p1 = ld.listInstalled().then(function (list) {
      return Promise.all((list || []).map(function (item) {
        return ld.load(item.id).then(function (kit) {
          if (kit) registerKitIntoSpark(kit);
        });
      }));
    }).catch(function () {});
    var p2 = ld.listUserKits().then(function (list) {
      return Promise.all((list || []).map(function (item) {
        return ld.loadUserKit(item.id).then(function (rec) {
          if (rec) registerUserKitIntoSpark(rec);
        });
      }));
    }).catch(function () {});
    return Promise.all([p1, p2]);
  }

  var offlineKitsRestored = false, pendingProjectCheck = null;
  window.addEventListener('spark:project-loaded', function (ev) {
    var snap = ev && ev.detail && ev.detail.snap;
    if (!offlineKitsRestored) { pendingProjectCheck = { snap: snap }; return; }
    checkProjectKits(snap);
  });

  function boot() {
    mountTriggerButton();
    restoreOfflineKits().then(function () {
      offlineKitsRestored = true;
      if (pendingProjectCheck) {
        var pending = pendingProjectCheck;
        pendingProjectCheck = null;
        checkProjectKits(pending.snap);
      } else if (!window.sparkProjectsV1 || !window.sparkProjectsV1.notifyLoaded) {
        checkProjectKits();
      }
    });
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'playVoice') stampActiveTrackKitRef(e.target.value);
      if (e.target && e.target.classList && e.target.classList.contains('sdk-sel')) stampActiveTrackKitRef(e.target.value);
    }, true);
    var n = 0, iv = setInterval(function () { mountTriggerButton(); if (++n > 20) clearInterval(iv); }, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.sparkKitLibraryV1 = {
    version: '1.0.0',
    open: openLibrary,
    close: closeLibrary,
    mountImport: function (host) {
      injectCSS();
      state.importHost = host;
      renderModalBody();
    },
    unmountImport: function (host) {
      if (!host || state.importHost === host) state.importHost = null;
    },
    previewOutput: previewOutput,
    refreshCatalog: refreshCatalog,
    downloadKit: downloadAndRegister,
    removeKit: removeAndUnregister,
    previewKit: previewKit,
    previewMidiClip: previewMidiClip,
    prepareMidiClip: function (kitId, clip) {
      var kit = state.installedKits[kitId];
      if (!kit && state.manifest && Array.isArray(state.manifest.kits)) {
        kit = state.manifest.kits.find(function (k) { return k.id === kitId; });
      }
      return prepareMidiClip(kitId, clip, kit || {});
    },
    stopPreview: stopPreview,
    dropMidiClip: dropMidiClipToSelectedLayer,
    checkProjectKits: checkProjectKits,
    playUserDrum: playUserDrum,
    importUserKitFromBuffers: function (name, pads) {
      var id = 'user-' + Date.now();
      return loader().importUserKit({ id: id, name: name, pads: pads }).then(function (rec) {
        registerUserKitIntoSpark(rec);
        return rec;
      });
    },
    removeUserKit: function (id, name) {
      return loader().removeUserKit(id).then(function () {
        unregisterUserKitFromSpark(id, name);
        return true;
      });
    },
    installedKits: function () { return Object.keys(state.installedKits); },
    userKits: function () { return Object.keys(state.userKits); },
    getSoundKitRef: function (name) { return state.soundToKit[name] || null; }
  };
})();
