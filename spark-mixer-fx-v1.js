/* SPARK PROFESSIONAL · PER-TRACK MIXER EFFECTS RACK WINDOW & FILTER BANK · spark-mixer-fx-v1.js · Dec 25, 2026
   Studio-grade, closable per-track Effects Rack floating window with:
   - 13-type Filter Bank (LP12, LP24, HP12, HP24, Band-Pass, Notch, Peaking/Bell, Low Shelf, High Shelf,
     Formant/Vowel [Ah/Ee/Ih/Oh/Oo], Comb/Resonator, Lo-Fi Radio/Telephone, BPM-Synced Auto-Filter)
     with live animated frequency-response curve canvas (respects prefers-reduced-motion)
   - 3-Band Parametric EQ (Low, Mid, High with live response curve)
   - Studio Compressor (Threshold, Ratio, Attack, Release + live Gain-Reduction meter)
   - Space Reverb (Size/Decay, Damping, Wet Mix)
   - BPM-Synced Stereo Delay (1/4, 1/8, 1/8D, 1/16, Feedback, Wet Mix)
   - Color / Modulation & Drive (Warm Saturation/Drive + Stereo Chorus & Width)
   - Strict per-track isolation (persisted in track.mfx via saveProj), Bypass All, Reset, 8 Studio Presets,
     and live Web Audio DSP wired into live playing, Arranger/Jam/Song playback, and 24-bit WAV export.
   Zero network, zero tracking, >= 44px touch targets, user-select: none. */
(function () {
  'use strict';
  if (window.sparkMixerFxRackV1 && window.sparkMixerFxRackV1.version) return;

  var REDUCED_MOTION = false;
  try { REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ======================== CONSTANTS & CATALOGS ======================== */
  var FILTER_TYPES = [
    { id: 'lp12',       label: 'LP 12dB',    name: 'Low-Pass 12 dB',      desc: 'Warm analog 12 dB/oct low-pass roll-off' },
    { id: 'lp24',       label: 'LP 24dB',    name: 'Low-Pass 24 dB',      desc: 'Steep 2-stage ladder-style 24 dB/oct low-pass' },
    { id: 'hp12',       label: 'HP 12dB',    name: 'High-Pass 12 dB',     desc: 'Clean 12 dB/oct low-cut filter' },
    { id: 'hp24',       label: 'HP 24dB',    name: 'High-Pass 24 dB',     desc: 'Steep 2-stage 24 dB/oct sub/rumble cut' },
    { id: 'bp',         label: 'Band-Pass',  name: 'Band-Pass',           desc: 'Focused midrange and synth sweep' },
    { id: 'notch',      label: 'Notch',      name: 'Notch',               desc: 'Surgical frequency carve / notch' },
    { id: 'peak',       label: 'Peaking',    name: 'Peaking / Bell',      desc: 'Resonant bell boost or cut' },
    { id: 'lowshelf',   label: 'Low Shelf',  name: 'Low Shelf',           desc: 'Sub and bass warmth or trim' },
    { id: 'highshelf',  label: 'High Shelf', name: 'High Shelf',          desc: 'Air, sparkle, or dark high-end roll-off' },
    { id: 'formant',    label: 'Formant',    name: 'Formant / Vowel',     desc: 'Multi-band vocal formant resonator (Ah/Ee/Ih/Oh/Oo)' },
    { id: 'comb',       label: 'Comb',       name: 'Comb / Resonator',    desc: 'Feedback delay metallic & harmonic resonator' },
    { id: 'radio',      label: 'Lo-Fi Radio',name: 'Lo-Fi Radio / Phone', desc: 'Band-limited 300 Hz–3.4 kHz telephone with warm grit' },
    { id: 'autofilter', label: 'Auto-Filter',name: 'Auto-Filter (BPM LFO)',desc: 'Rhythmic cutoff sweep synced to project BPM' }
  ];

  var VOWELS = {
    ah: { label: 'Ah', f: [730, 1090, 2440], g: [1.0, 0.72, 0.38] },
    ee: { label: 'Ee', f: [270, 2290, 3010], g: [0.95, 0.78, 0.45] },
    ih: { label: 'Ih', f: [390, 1990, 2550], g: [0.95, 0.75, 0.42] },
    oh: { label: 'Oh', f: [570,  840, 2410], g: [1.0, 0.76, 0.32] },
    oo: { label: 'Oo', f: [300,  870, 2240], g: [1.0, 0.70, 0.28] }
  };

  var LFO_RATES = [
    { id: '1/2',  label: '1/2',  beats: 2.0 },
    { id: '1/4',  label: '1/4',  beats: 1.0 },
    { id: '1/8',  label: '1/8',  beats: 0.5 },
    { id: '1/16', label: '1/16', beats: 0.25 }
  ];

  var DELAY_SYNCS = [
    { id: '1/4',  label: '1/4',  beats: 1.0 },
    { id: '1/8',  label: '1/8',  beats: 0.5 },
    { id: '1/8D', label: '1/8D', beats: 0.75 },
    { id: '1/16', label: '1/16', beats: 0.25 }
  ];

  var PRESETS = {
    clean_studio: {
      name: 'Clean Studio',
      filter: { on: true, type: 'hp24', cutoff: 55, q: 0.8, gain: 0, mix: 1.0 },
      eq:     { on: true, low: 0.5, lowFreq: 110, mid: -0.5, midFreq: 420, midQ: 1.1, high: 2.0, highFreq: 6500 },
      comp:   { on: true, threshold: -16, ratio: 2.6, attack: 0.012, release: 0.18 },
      reverb: { on: false }, delay: { on: false }, color: { on: false }
    },
    warm_vocal: {
      name: 'Warm Vocal / Lead',
      filter: { on: true, type: 'hp12', cutoff: 95, q: 0.7, gain: 0, mix: 1.0 },
      eq:     { on: true, low: 1.5, lowFreq: 180, mid: 1.2, midFreq: 2400, midQ: 1.0, high: 2.8, highFreq: 8500 },
      comp:   { on: true, threshold: -19, ratio: 3.6, attack: 0.008, release: 0.16 },
      reverb: { on: true, size: 0.55, damping: 5200, mix: 0.22 },
      delay:  { on: true, sync: '1/8', feedback: 0.24, mix: 0.16 },
      color:  { on: true, drive: 0.14, chorus: 0.15, width: 0.35 }
    },
    crisp_pop: {
      name: 'Crisp Pop Polish',
      filter: { on: true, type: 'highshelf', cutoff: 6800, q: 0.8, gain: 3.2, mix: 1.0 },
      eq:     { on: true, low: 1.0, lowFreq: 100, mid: 1.8, midFreq: 3100, midQ: 1.1, high: 3.0, highFreq: 9000 },
      comp:   { on: true, threshold: -15, ratio: 4.0, attack: 0.006, release: 0.14 },
      reverb: { on: true, size: 0.42, damping: 6800, mix: 0.16 },
      delay:  { on: false },
      color:  { on: true, drive: 0.12, chorus: 0.28, width: 0.55 }
    },
    lofi_vinyl: {
      name: 'Lo-Fi Vinyl Tape',
      filter: { on: true, type: 'radio', cutoff: 2600, q: 1.1, gain: 4, mix: 0.68 },
      eq:     { on: true, low: 2.0, lowFreq: 160, mid: 1.0, midFreq: 900, midQ: 0.9, high: -4.5, highFreq: 5200 },
      comp:   { on: true, threshold: -22, ratio: 4.5, attack: 0.015, release: 0.22 },
      reverb: { on: true, size: 0.42, damping: 2400, mix: 0.22 },
      delay:  { on: true, sync: '1/8D', feedback: 0.32, mix: 0.18 },
      color:  { on: true, drive: 0.42, chorus: 0.36, width: 0.45 }
    },
    dub_space: {
      name: 'Dub Space',
      filter: { on: true, type: 'bp', cutoff: 1400, q: 2.2, gain: 0, mix: 0.58 },
      eq:     { on: true, low: 2.5, lowFreq: 120, mid: 0, midFreq: 1000, midQ: 1.0, high: -1.5, highFreq: 6000 },
      comp:   { on: false },
      reverb: { on: true, size: 0.80, damping: 3400, mix: 0.40 },
      delay:  { on: true, sync: '1/8D', feedback: 0.58, mix: 0.42 },
      color:  { on: true, drive: 0.22, chorus: 0.25, width: 0.65 }
    },
    club_pump: {
      name: 'Club Pump',
      filter: { on: true, type: 'lp24', cutoff: 5200, q: 2.4, gain: 0, mix: 1.0 },
      eq:     { on: true, low: 3.8, lowFreq: 95, mid: -1.2, midFreq: 480, midQ: 1.2, high: 2.0, highFreq: 7500 },
      comp:   { on: true, threshold: -23, ratio: 6.5, attack: 0.004, release: 0.12 },
      reverb: { on: false }, delay: { on: false },
      color:  { on: true, drive: 0.28, chorus: 0.18, width: 0.50 }
    },
    telephone_radio: {
      name: 'Telephone Radio',
      filter: { on: true, type: 'radio', cutoff: 1800, q: 1.8, gain: 6, mix: 1.0 },
      eq:     { on: true, low: -9.0, lowFreq: 180, mid: 4.5, midFreq: 1450, midQ: 1.4, high: -8.0, highFreq: 4500 },
      comp:   { on: true, threshold: -22, ratio: 8.0, attack: 0.005, release: 0.14 },
      reverb: { on: false }, delay: { on: false },
      color:  { on: true, drive: 0.38, chorus: 0.0, width: 0.0 }
    },
    cinematic_hall: {
      name: 'Cinematic Hall',
      filter: { on: true, type: 'lp12', cutoff: 9600, q: 0.8, gain: 0, mix: 0.45 },
      eq:     { on: true, low: 2.0, lowFreq: 110, mid: -0.5, midFreq: 750, midQ: 0.9, high: 1.5, highFreq: 7000 },
      comp:   { on: true, threshold: -18, ratio: 3.0, attack: 0.018, release: 0.28 },
      reverb: { on: true, size: 0.92, damping: 3800, mix: 0.48 },
      delay:  { on: true, sync: '1/4', feedback: 0.42, mix: 0.28 },
      color:  { on: true, drive: 0.10, chorus: 0.45, width: 0.72 }
    }
  };

  /* ======================== HELPERS & STATE ======================== */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lab() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function getTempo() {
    var L = lab();
    try { if (L && typeof L.getP === 'function') { var p = L.getP(); if (p && +p.tempo > 20) return +p.tempo; } } catch (e) {}
    return 112;
  }
  function beatsToSec(beats) { return (60 / clamp(getTempo(), 40, 240)) * beats; }
  function freqToSlider(f) { return Math.log(clamp(f, 20, 20000) / 20) / Math.log(1000); }
  function sliderToFreq(t) { return 20 * Math.pow(1000, clamp(t, 0, 1)); }
  function fmtHz(f) {
    f = +f || 0;
    if (f >= 1000) return (f >= 10000 ? (f / 1000).toFixed(1) : (f / 1000).toFixed(2).replace(/0$/, '')) + ' kHz';
    return Math.round(f) + ' Hz';
  }
  function fmtDb(v) { return (v > 0 ? '+' : '') + (+v).toFixed(1) + ' dB'; }
  function fmtPct(v) { return Math.round(clamp(v, 0, 1) * 100) + '%'; }
  function fmtMs(s) { return Math.round((+s || 0) * 1000) + ' ms'; }

  function defaultState() {
    return {
      v: 1,
      bypass: false,
      preset: 'custom',
      filter: { on: false, type: 'lp12', cutoff: 1800, q: 1.4, gain: 6, mix: 1.0, vowel: 'ah', lfoRate: '1/8', lfoDepth: 0.65 },
      eq:     { on: false, low: 0, lowFreq: 120, mid: 0, midFreq: 1000, midQ: 1.0, high: 0, highFreq: 6000 },
      comp:   { on: false, threshold: -18, ratio: 4.0, attack: 0.01, release: 0.18 },
      reverb: { on: false, size: 0.55, damping: 4800, mix: 0.28 },
      delay:  { on: false, sync: '1/8', feedback: 0.35, mix: 0.26 },
      color:  { on: false, drive: 0.25, chorus: 0.30, width: 0.40 }
    };
  }

  function normalizeState(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    d.bypass = !!raw.bypass;
    d.preset = typeof raw.preset === 'string' ? raw.preset : 'custom';
    ['filter', 'eq', 'comp', 'reverb', 'delay', 'color'].forEach(function (k) {
      if (raw[k] && typeof raw[k] === 'object') {
        for (var p in d[k]) {
          if (raw[k][p] !== undefined) d[k][p] = raw[k][p];
        }
      }
    });
    return d;
  }

  function stateOf(owner, create) {
    if (!owner || typeof owner !== 'object') return defaultState();
    if (!owner.mfx) {
      if (!create) return null;
      owner.mfx = defaultState();
    } else if (!owner.mfx.v || !owner.mfx.filter || !owner.mfx.color) {
      owner.mfx = normalizeState(owner.mfx);
    }
    return owner.mfx;
  }

  function activeModuleCount(st) {
    if (!st || st.bypass) return 0;
    var n = 0;
    if (st.filter && st.filter.on) n++;
    if (st.eq && st.eq.on) n++;
    if (st.comp && st.comp.on) n++;
    if (st.reverb && st.reverb.on) n++;
    if (st.delay && st.delay.on) n++;
    if (st.color && st.color.on) n++;
    return n;
  }

  function isTrackActive(owner) {
    var st = stateOf(owner, false);
    return activeModuleCount(st) > 0;
  }

  var saveTimer = null;
  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      try { var L = lab(); if (L && typeof L.saveProj === 'function') L.saveProj(); } catch (e) {}
    }, 180);
  }

  /* ======================== REAL WEB AUDIO DSP ENGINE ======================== */
  var RACK_CACHE = new WeakMap(); // owner -> Map(AudioContext -> rack)
  var IR_CACHE = new WeakMap();   // AudioContext -> { key -> AudioBuffer }

  function makeDriveCurve(amount) {
    var n = 1024, curve = new Float32Array(n);
    var k = 1 + clamp(amount, 0, 1) * 42;
    var norm = Math.tanh(k);
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / n - 1;
      curve[i] = Math.tanh(k * x) / (norm || 1);
    }
    return curve;
  }

  function makeReverbIR(ctx, size) {
    var bucket = Math.round(clamp(size, 0.1, 1.0) * 10);
    var map = IR_CACHE.get(ctx);
    if (!map) { map = {}; IR_CACHE.set(ctx, map); }
    if (map[bucket]) return map[bucket];
    var dur = 0.45 + (bucket / 10) * 3.4;
    var decay = 1.8 + (1 - bucket / 10) * 2.2;
    var sr = ctx.sampleRate || 44100;
    var len = Math.max(1024, Math.floor(sr * dur));
    var buf = ctx.createBuffer(2, len, sr);
    var seed = 1337 + bucket * 97;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (var ch = 0; ch < 2; ch++) {
      var data = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) {
        var env = Math.pow(1 - i / len, decay);
        data[i] = (rand() * 2 - 1) * env * 0.65;
      }
    }
    map[bucket] = buf;
    return buf;
  }

  function isOfflineCtx(ctx) {
    try { return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; } catch (e) { return false; }
  }

  function buildTrackRack(ctx, destNode, st) {
    var rack = {
      ctx: ctx,
      dest: destNode,
      input: ctx.createGain(),
      output: ctx.createGain(),
      analyser: null,
      nodes: {}
    };

    var globalDry = ctx.createGain();
    var globalWet = ctx.createGain();
    rack.input.connect(globalDry);
    globalDry.connect(rack.output);
    globalWet.connect(rack.output);
    rack.output.connect(destNode);
    rack.nodes.globalDry = globalDry;
    rack.nodes.globalWet = globalWet;

    if (!isOfflineCtx(ctx)) {
      try {
        var an = ctx.createAnalyser();
        an.fftSize = 256;
        an.smoothingTimeConstant = 0.78;
        rack.output.connect(an);
        rack.analyser = an;
      } catch (e) {}
    }

    /* ---- 1. FILTER BANK (13 filter types with clean wet/dry + bypass) ---- */
    var fIn = ctx.createGain(), fOut = ctx.createGain();
    var fDry = ctx.createGain(), fWet = ctx.createGain();
    fIn.connect(fDry); fDry.connect(fOut); fWet.connect(fOut);

    // Path A: Standard / 2-stage cascade biquad (lp12, lp24, hp12, hp24, bp, notch, peak, lowshelf, highshelf, autofilter)
    var fBiq1 = ctx.createBiquadFilter();
    var fBiq2 = ctx.createBiquadFilter();
    var fBiq2Bypass = ctx.createGain();
    var fBiq2On = ctx.createGain();
    var fBiqOut = ctx.createGain();
    fIn.connect(fBiq1);
    fBiq1.connect(fBiq2Bypass); fBiq2Bypass.connect(fBiqOut);
    fBiq1.connect(fBiq2); fBiq2.connect(fBiq2On); fBiq2On.connect(fBiqOut);
    fBiqOut.connect(fWet);

    // Auto-Filter LFO targeting fBiq1.frequency
    var fLfo = ctx.createOscillator();
    var fLfoGain = ctx.createGain();
    fLfo.type = 'sine';
    fLfo.frequency.value = 2;
    fLfoGain.gain.value = 0;
    fLfo.connect(fLfoGain);
    fLfoGain.connect(fBiq1.frequency);
    try { fLfo.start(0); } catch (e) {}

    // Path B: Formant / Vowel (3 parallel bandpass resonators)
    var fFormOut = ctx.createGain();
    var fFormBands = [];
    for (var fi = 0; fi < 3; fi++) {
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      var bg = ctx.createGain();
      fIn.connect(bp); bp.connect(bg); bg.connect(fFormOut);
      fFormBands.push({ bp: bp, g: bg });
    }
    fFormOut.connect(fWet);

    // Path C: Comb / Resonator (feedback delay + damping LP)
    var fCombDel = ctx.createDelay(0.1);
    var fCombFb = ctx.createGain();
    var fCombDamp = ctx.createBiquadFilter();
    var fCombOut = ctx.createGain();
    fCombDamp.type = 'lowpass';
    fCombDamp.frequency.value = 6500;
    fIn.connect(fCombDel);
    fCombDel.connect(fCombDamp);
    fCombDamp.connect(fCombFb);
    fCombFb.connect(fCombDel);
    fCombDel.connect(fCombOut);
    fIn.connect(fCombOut); // comb interference with direct signal
    fCombOut.connect(fWet);

    // Path D: Lo-Fi Radio / Telephone (HP 300Hz + LP 3400Hz + warm grit waveshaper)
    var fRadHp = ctx.createBiquadFilter(); fRadHp.type = 'highpass'; fRadHp.frequency.value = 320; fRadHp.Q.value = 0.9;
    var fRadLp = ctx.createBiquadFilter(); fRadLp.type = 'lowpass';  fRadLp.frequency.value = 3200; fRadLp.Q.value = 1.2;
    var fRadShaper = ctx.createWaveShaper();
    fRadShaper.curve = makeDriveCurve(0.32);
    fRadShaper.oversample = '2x';
    var fRadOut = ctx.createGain();
    fIn.connect(fRadHp); fRadHp.connect(fRadLp); fRadLp.connect(fRadShaper); fRadShaper.connect(fRadOut);
    fRadOut.connect(fWet);

    rack.nodes.filter = {
      inNode: fIn, outNode: fOut, dry: fDry, wet: fWet,
      biq1: fBiq1, biq2: fBiq2, biq2Bypass: fBiq2Bypass, biq2On: fBiq2On, biqOut: fBiqOut,
      lfo: fLfo, lfoGain: fLfoGain,
      formBands: fFormBands, formOut: fFormOut,
      combDel: fCombDel, combFb: fCombFb, combOut: fCombOut,
      radHp: fRadHp, radLp: fRadLp, radShaper: fRadShaper, radOut: fRadOut
    };

    /* ---- 2. 3-BAND PARAMETRIC EQ ---- */
    var eqLow = ctx.createBiquadFilter(); eqLow.type = 'lowshelf';
    var eqMid = ctx.createBiquadFilter(); eqMid.type = 'peaking';
    var eqHigh = ctx.createBiquadFilter(); eqHigh.type = 'highshelf';
    fOut.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh);
    rack.nodes.eq = { low: eqLow, mid: eqMid, high: eqHigh };

    /* ---- 3. COLOR: WARM SATURATION DRIVE + STEREO CHORUS / WIDTH ---- */
    var colIn = ctx.createGain(), colOut = ctx.createGain();
    var colDry = ctx.createGain(), colWet = ctx.createGain();
    var colDrive = ctx.createWaveShaper(); colDrive.oversample = '2x';
    var colDriveDry = ctx.createGain(), colDriveWet = ctx.createGain();
    var colPostDrive = ctx.createGain();

    eqHigh.connect(colIn);
    colIn.connect(colDry); colDry.connect(colOut);

    colIn.connect(colDriveDry); colDriveDry.connect(colPostDrive);
    colIn.connect(colDrive); colDrive.connect(colDriveWet); colDriveWet.connect(colPostDrive);

    // Stereo Chorus (dual modulated delays panned L/R)
    var chDelL = ctx.createDelay(0.06); chDelL.delayTime.value = 0.015;
    var chDelR = ctx.createDelay(0.06); chDelR.delayTime.value = 0.021;
    var chLfo = ctx.createOscillator(); chLfo.type = 'sine'; chLfo.frequency.value = 0.65;
    var chDepthL = ctx.createGain(); chDepthL.gain.value = 0.004;
    var chDepthR = ctx.createGain(); chDepthR.gain.value = -0.004;
    chLfo.connect(chDepthL); chDepthL.connect(chDelL.delayTime);
    chLfo.connect(chDepthR); chDepthR.connect(chDelR.delayTime);
    try { chLfo.start(0); } catch (e) {}

    var chWetGain = ctx.createGain();
    var chPanL = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    var chPanR = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    colPostDrive.connect(colWet);
    colPostDrive.connect(chDelL); colPostDrive.connect(chDelR);
    if (chPanL && chPanR) {
      chPanL.pan.value = -0.75; chPanR.pan.value = 0.75;
      chDelL.connect(chPanL); chPanL.connect(chWetGain);
      chDelR.connect(chPanR); chPanR.connect(chWetGain);
    } else {
      chDelL.connect(chWetGain); chDelR.connect(chWetGain);
    }
    chWetGain.connect(colWet);
    colWet.connect(colOut);

    rack.nodes.color = {
      inNode: colIn, outNode: colOut, dry: colDry, wet: colWet,
      drive: colDrive, driveDry: colDriveDry, driveWet: colDriveWet,
      chWet: chWetGain, chPanL: chPanL, chPanR: chPanR, chDepthL: chDepthL, chDepthR: chDepthR
    };

    /* ---- 4. STUDIO COMPRESSOR ---- */
    var compIn = ctx.createGain(), compOut = ctx.createGain();
    var compDry = ctx.createGain(), compWet = ctx.createGain();
    var compNode = ctx.createDynamicsCompressor();
    compNode.knee.value = 12;
    colOut.connect(compIn);
    compIn.connect(compDry); compDry.connect(compOut);
    compIn.connect(compNode); compNode.connect(compWet); compWet.connect(compOut);
    rack.nodes.comp = { inNode: compIn, outNode: compOut, dry: compDry, wet: compWet, node: compNode };

    /* ---- 5. BPM-SYNCED STEREO DELAY ---- */
    var delIn = ctx.createGain(), delOut = ctx.createGain();
    var delDry = ctx.createGain(), delWet = ctx.createGain();
    var delL = ctx.createDelay(2.5), delR = ctx.createDelay(2.5);
    var delFbL = ctx.createGain(), delFbR = ctx.createGain();
    var delTone = ctx.createBiquadFilter(); delTone.type = 'lowpass'; delTone.frequency.value = 5200;
    var delPanL = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    var delPanR = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

    compOut.connect(delIn);
    delIn.connect(delDry); delDry.connect(delOut);
    delIn.connect(delTone);
    delTone.connect(delL); delTone.connect(delR);
    delL.connect(delFbL); delFbL.connect(delR); // ping-pong stereo feel
    delR.connect(delFbR); delFbR.connect(delL);
    if (delPanL && delPanR) {
      delPanL.pan.value = -0.55; delPanR.pan.value = 0.55;
      delL.connect(delPanL); delPanL.connect(delWet);
      delR.connect(delPanR); delPanR.connect(delWet);
    } else {
      delL.connect(delWet); delR.connect(delWet);
    }
    delWet.connect(delOut);
    rack.nodes.delay = { inNode: delIn, outNode: delOut, dry: delDry, wet: delWet, delL: delL, delR: delR, fbL: delFbL, fbR: delFbR };

    /* ---- 6. SPACE REVERB ---- */
    var revIn = ctx.createGain(), revOut = ctx.createGain();
    var revDry = ctx.createGain(), revWet = ctx.createGain();
    var revConv = ctx.createConvolver();
    var revDamp = ctx.createBiquadFilter(); revDamp.type = 'lowpass';
    delOut.connect(revIn);
    revIn.connect(revDry); revDry.connect(revOut);
    revIn.connect(revConv); revConv.connect(revDamp); revDamp.connect(revWet); revWet.connect(revOut);
    revOut.connect(globalWet);

    rack.nodes.reverb = {
      inNode: revIn, outNode: revOut, dry: revDry, wet: revWet,
      conv: revConv, damp: revDamp, sizeBucket: -1
    };

    // Connect rack input -> Filter Bank input
    rack.input.connect(fIn);

    applyRackState(rack, st);
    return rack;
  }

  function applyRackState(rack, st) {
    if (!rack || !rack.nodes) return;
    st = normalizeState(st);
    var n = rack.nodes;
    var active = activeModuleCount(st) > 0;

    // Global bypass: instant zero-latency clean pass-through when bypassed or no modules on
    n.globalDry.gain.value = active ? 0 : 1;
    n.globalWet.gain.value = active ? 1 : 0;

    /* 1. Filter Bank */
    var fl = st.filter, fn = n.filter;
    var fMix = fl.on ? clamp(+fl.mix, 0, 1) : 0;
    fn.dry.gain.value = 1 - fMix;
    fn.wet.gain.value = fMix;

    var cut = clamp(+fl.cutoff || 1800, 20, 20000);
    var q = clamp(+fl.q || 1.2, 0.3, 18);
    var g = clamp(+fl.gain || 0, -18, 18);
    var fType = fl.type || 'lp12';

    // Mute all 4 filter sub-paths first
    fn.biqOut.gain.value = 0;
    fn.formOut.gain.value = 0;
    fn.combOut.gain.value = 0;
    fn.radOut.gain.value = 0;
    fn.lfoGain.gain.value = 0;

    if (fType === 'formant') {
      fn.formOut.gain.value = 1.15;
      var vw = VOWELS[fl.vowel] || VOWELS.ah;
      var shift = clamp(cut / 1800, 0.35, 2.8);
      for (var i = 0; i < 3; i++) {
        fn.formBands[i].bp.frequency.value = clamp(vw.f[i] * shift, 80, 14000);
        fn.formBands[i].bp.Q.value = clamp(3.5 + q * 1.1, 2, 22);
        fn.formBands[i].g.gain.value = vw.g[i] * 1.4;
      }
    } else if (fType === 'comb') {
      fn.combOut.gain.value = 0.7;
      var combHz = clamp(cut, 40, 2200);
      fn.combDel.delayTime.value = clamp(1 / combHz, 0.00045, 0.025);
      fn.combFb.gain.value = clamp(0.2 + (q / 18) * 0.68, 0.1, 0.88);
    } else if (fType === 'radio') {
      fn.radOut.gain.value = 1.15;
      var radScale = clamp(cut / 1800, 0.45, 1.85);
      fn.radHp.frequency.value = clamp(320 * radScale, 150, 900);
      fn.radLp.frequency.value = clamp(3200 * radScale, 1100, 6500);
      fn.radLp.Q.value = clamp(0.7 + q * 0.25, 0.5, 6);
      fn.radShaper.curve = makeDriveCurve(clamp(0.22 + Math.max(0, g) * 0.035, 0.1, 0.85));
    } else {
      fn.biqOut.gain.value = 1;
      var is24 = (fType === 'lp24' || fType === 'hp24');
      var mapType = (fType === 'lp12' || fType === 'lp24' || fType === 'autofilter') ? 'lowpass'
                  : (fType === 'hp12' || fType === 'hp24') ? 'highpass'
                  : (fType === 'bp') ? 'bandpass'
                  : (fType === 'peak') ? 'peaking'
                  : fType;
      fn.biq1.type = mapType;
      fn.biq1.frequency.value = cut;
      fn.biq1.Q.value = is24 ? clamp(q * 0.75, 0.5, 14) : q;
      fn.biq1.gain.value = g;

      fn.biq2.type = mapType;
      fn.biq2.frequency.value = cut;
      fn.biq2.Q.value = clamp(q * 0.75, 0.5, 14);
      fn.biq2.gain.value = 0;
      fn.biq2Bypass.gain.value = is24 ? 0 : 1;
      fn.biq2On.gain.value = is24 ? 1 : 0;

      if (fType === 'autofilter' && fl.on) {
        var rDef = LFO_RATES.filter(function (x) { return x.id === fl.lfoRate; })[0] || LFO_RATES[2];
        var secPerCycle = beatsToSec(rDef.beats);
        fn.lfo.frequency.value = clamp(1 / Math.max(0.05, secPerCycle), 0.1, 20);
        var depth = clamp(+fl.lfoDepth || 0.65, 0, 1);
        fn.lfoGain.gain.value = Math.min(cut * 0.88, Math.max(120, cut * depth * 0.85));
      }
    }

    /* 2. 3-Band Parametric EQ */
    var eq = st.eq, en = n.eq;
    en.low.frequency.value = clamp(+eq.lowFreq || 120, 40, 400);
    en.low.gain.value = eq.on ? clamp(+eq.low || 0, -12, 12) : 0;
    en.mid.frequency.value = clamp(+eq.midFreq || 1000, 200, 6000);
    en.mid.Q.value = clamp(+eq.midQ || 1.0, 0.4, 5.0);
    en.mid.gain.value = eq.on ? clamp(+eq.mid || 0, -12, 12) : 0;
    en.high.frequency.value = clamp(+eq.highFreq || 6000, 2000, 16000);
    en.high.gain.value = eq.on ? clamp(+eq.high || 0, -12, 12) : 0;

    /* 3. Color (Drive + Stereo Chorus / Width) */
    var col = st.color, cn = n.color;
    cn.dry.gain.value = col.on ? 0 : 1;
    cn.wet.gain.value = col.on ? 1 : 0;
    var drv = clamp(+col.drive || 0, 0, 1);
    cn.drive.curve = makeDriveCurve(drv);
    cn.driveDry.gain.value = 1 - drv * 0.72;
    cn.driveWet.gain.value = drv * 0.85;
    var chAmt = clamp(+col.chorus || 0, 0, 1);
    var wid = clamp(+col.width || 0.4, 0, 1);
    cn.chWet.gain.value = chAmt * 0.65;
    cn.chDepthL.gain.value = 0.002 + chAmt * 0.005;
    cn.chDepthR.gain.value = -(0.002 + chAmt * 0.005);
    if (cn.chPanL && cn.chPanR) {
      cn.chPanL.pan.value = -clamp(0.2 + wid * 0.8, 0, 1);
      cn.chPanR.pan.value = clamp(0.2 + wid * 0.8, 0, 1);
    }

    /* 4. Studio Compressor */
    var cmp = st.comp, cmn = n.comp;
    cmn.dry.gain.value = cmp.on ? 0 : 1;
    cmn.wet.gain.value = cmp.on ? 1 : 0;
    cmn.node.threshold.value = clamp(+cmp.threshold || -18, -48, 0);
    cmn.node.ratio.value = clamp(+cmp.ratio || 4, 1, 20);
    cmn.node.attack.value = clamp(+cmp.attack || 0.01, 0.001, 0.25);
    cmn.node.release.value = clamp(+cmp.release || 0.18, 0.02, 1.0);

    /* 5. BPM-Synced Stereo Delay */
    var dl = st.delay, dn = n.delay;
    var dMix = dl.on ? clamp(+dl.mix || 0, 0, 1) : 0;
    dn.dry.gain.value = 1 - dMix * 0.35;
    dn.wet.gain.value = dMix;
    var dDef = DELAY_SYNCS.filter(function (x) { return x.id === dl.sync; })[0] || DELAY_SYNCS[1];
    var dSec = clamp(beatsToSec(dDef.beats), 0.04, 2.2);
    dn.delL.delayTime.value = dSec;
    dn.delR.delayTime.value = clamp(dSec * 1.025, 0.04, 2.4); // subtle stereo spread
    var fb = dl.on ? clamp(+dl.feedback || 0.35, 0, 0.85) : 0;
    dn.fbL.gain.value = fb;
    dn.fbR.gain.value = fb;

    /* 6. Space Reverb */
    var rv = st.reverb, rn = n.reverb;
    var rMix = rv.on ? clamp(+rv.mix || 0, 0, 1) : 0;
    rn.dry.gain.value = 1 - rMix * 0.4;
    rn.wet.gain.value = rMix;
    rn.damp.frequency.value = clamp(+rv.damping || 4800, 600, 16000);
    var szBucket = Math.round(clamp(+rv.size || 0.55, 0.1, 1.0) * 10);
    if (rv.on && rn.sizeBucket !== szBucket) {
      try { rn.conv.buffer = makeReverbIR(rack.ctx, +rv.size || 0.55); rn.sizeBucket = szBucket; } catch (e) {}
    }
  }

  function findSongMatchingTrack(tr) {
    var L = lab();
    if (!L || typeof L.getTracks !== 'function') return null;
    var list = L.getTracks() || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] === tr || (list[i].inst === tr.inst && list[i].role === tr.role)) return list[i];
    }
    return null;
  }

  function getOrBuildRack(ctx, destNode, owner, isSong) {
    if (!ctx || !destNode || !owner || typeof owner !== 'object') return null;
    var targetOwner = owner;
    if (isSong && !owner.mfx) {
      var m = findSongMatchingTrack(owner);
      if (m && m.mfx) targetOwner = m;
    }
    var st = stateOf(targetOwner, false);
    // If track has no custom FX yet and no cached rack, return null for zero overhead until engaged
    var byCtx = RACK_CACHE.get(owner);
    var rack = byCtx ? byCtx.get(ctx) : null;
    if (!st && !rack) return null;

    if (rack && rack.dest !== destNode) {
      try { rack.output.disconnect(); } catch (e) {}
      try { rack.output.connect(destNode); rack.dest = destNode; } catch (e) { rack = null; }
    }
    if (!rack) {
      rack = buildTrackRack(ctx, destNode, st || defaultState());
      if (!byCtx) { byCtx = new WeakMap(); RACK_CACHE.set(owner, byCtx); }
      byCtx.set(ctx, rack);
    } else if (st) {
      applyRackState(rack, st);
    }
    return rack;
  }

  function liveRackFor(owner) {
    if (!owner) return null;
    var L = lab();
    var ctx = null;
    try { ctx = window.galaSparkAlbumBridgeV11 && window.galaSparkAlbumBridgeV11.context(); } catch (e) {}
    if (!ctx) { try { ctx = L && L.ac && L.ac(); } catch (e) {} }
    if (!ctx) return null;
    var byCtx = RACK_CACHE.get(owner);
    return byCtx ? byCtx.get(ctx) : null;
  }

  function syncLiveRack(owner) {
    if (!owner) return;
    var st = stateOf(owner, true);
    var rack = liveRackFor(owner);
    if (rack) {
      applyRackState(rack, st);
    } else {
      // Ensure chain is instantiated if audio context is already running
      try {
        var b = window.galaSparkAlbumBridgeV11;
        if (b && b.context && b.context()) b.ensureChain(owner);
      } catch (e) {}
      rack = liveRackFor(owner);
      if (rack) applyRackState(rack, st);
    }
  }

  /* ---- Audio engine doors (called by index.html chainDest / songDest / perfKey / perfDrum) ---- */
  window.__sparkTrackFxDest = function (ctx, realChainInput, owner, isSong) {
    var rack = getOrBuildRack(ctx, realChainInput, owner, isSong);
    return rack ? rack.input : realChainInput;
  };

  window.__sparkActiveTrack = function () {
    if (ui.open && ui.owner) return ui.owner;
    var s = SD();
    if (s && s.sel && s.sel.rowKey && typeof s.findRow === 'function') {
      var r = s.findRow(s.sel.rowKey);
      if (r && r.tr) return r.tr;
    }
    var L = lab();
    var trs = L && typeof L.getTracks === 'function' ? L.getTracks() : [];
    return trs && trs.length ? trs[0] : null;
  };

  /* ======================== ANALYTICAL FREQUENCY RESPONSE MATH ======================== */
  function biquadMagDb(type, f, f0, Q, gainDb, sr) {
    sr = sr || 44100;
    f0 = clamp(f0, 20, sr * 0.45);
    Q = Math.max(0.1, Q || 0.707);
    var w0 = 2 * Math.PI * f0 / sr;
    var cosW = Math.cos(w0), sinW = Math.sin(w0);
    var alpha = sinW / (2 * Q);
    var A = Math.pow(10, (gainDb || 0) / 40);
    var b0, b1, b2, a0, a1, a2;

    if (type === 'lowpass') {
      b0 = (1 - cosW) / 2; b1 = 1 - cosW; b2 = b0;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'highpass') {
      b0 = (1 + cosW) / 2; b1 = -(1 + cosW); b2 = b0;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'bandpass') {
      b0 = alpha; b1 = 0; b2 = -alpha;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'notch') {
      b0 = 1; b1 = -2 * cosW; b2 = 1;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'peaking') {
      b0 = 1 + alpha * A; b1 = -2 * cosW; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cosW; a2 = 1 - alpha / A;
    } else if (type === 'lowshelf') {
      var sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cosW + sq);
      b1 = 2 * A * ((A - 1) - (A + 1) * cosW);
      b2 = A * ((A + 1) - (A - 1) * cosW - sq);
      a0 = (A + 1) + (A - 1) * cosW + sq;
      a1 = -2 * ((A - 1) + (A + 1) * cosW);
      a2 = (A + 1) + (A - 1) * cosW - sq;
    } else if (type === 'highshelf') {
      var sq2 = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cosW + sq2);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosW);
      b2 = A * ((A + 1) + (A - 1) * cosW - sq2);
      a0 = (A + 1) - (A - 1) * cosW + sq2;
      a1 = 2 * ((A - 1) - (A + 1) * cosW);
      a2 = (A + 1) - (A - 1) * cosW - sq2;
    } else {
      return 0;
    }

    var w = 2 * Math.PI * f / sr;
    var cw = Math.cos(w), sw = Math.sin(w), c2w = Math.cos(2 * w), s2w = Math.sin(2 * w);
    var nr = b0 + b1 * cw + b2 * c2w, ni = -(b1 * sw + b2 * s2w);
    var dr = a0 + a1 * cw + a2 * c2w, di = -(a1 * sw + a2 * s2w);
    var mag = Math.sqrt((nr * nr + ni * ni) / Math.max(1e-12, dr * dr + di * di));
    return 20 * Math.log10(Math.max(1e-5, mag));
  }

  function filterResponseDb(fl, f, lfoPhase) {
    if (!fl) return 0;
    var cut = clamp(+fl.cutoff || 1800, 20, 20000);
    var q = clamp(+fl.q || 1.2, 0.3, 18);
    var g = clamp(+fl.gain || 0, -18, 18);
    var t = fl.type || 'lp12';
    var db = 0;

    if (t === 'lp12') {
      db = biquadMagDb('lowpass', f, cut, q, 0);
    } else if (t === 'lp24') {
      db = biquadMagDb('lowpass', f, cut, clamp(q * 0.75, 0.5, 14), 0) * 2;
    } else if (t === 'hp12') {
      db = biquadMagDb('highpass', f, cut, q, 0);
    } else if (t === 'hp24') {
      db = biquadMagDb('highpass', f, cut, clamp(q * 0.75, 0.5, 14), 0) * 2;
    } else if (t === 'bp') {
      db = biquadMagDb('bandpass', f, cut, q, 0);
    } else if (t === 'notch') {
      db = biquadMagDb('notch', f, cut, q, 0);
    } else if (t === 'peak') {
      db = biquadMagDb('peaking', f, cut, q, g);
    } else if (t === 'lowshelf') {
      db = biquadMagDb('lowshelf', f, cut, 0.707, g);
    } else if (t === 'highshelf') {
      db = biquadMagDb('highshelf', f, cut, 0.707, g);
    } else if (t === 'formant') {
      var vw = VOWELS[fl.vowel] || VOWELS.ah;
      var shift = clamp(cut / 1800, 0.35, 2.8);
      var sumLin = 0;
      for (var i = 0; i < 3; i++) {
        var bDb = biquadMagDb('bandpass', f, clamp(vw.f[i] * shift, 80, 14000), clamp(3.5 + q * 1.1, 2, 22), 0);
        sumLin += Math.pow(10, bDb / 20) * vw.g[i] * 1.3;
      }
      db = 20 * Math.log10(Math.max(1e-4, sumLin));
    } else if (t === 'comb') {
      var cHz = clamp(cut, 40, 2200);
      var fb = clamp(0.2 + (q / 18) * 0.68, 0.1, 0.88);
      var phi = 2 * Math.PI * f / cHz;
      var mag = 1 / Math.sqrt(Math.max(0.02, 1 + fb * fb - 2 * fb * Math.cos(phi)));
      db = 20 * Math.log10(clamp(mag * 0.65, 0.05, 16));
    } else if (t === 'radio') {
      var rScale = clamp(cut / 1800, 0.45, 1.85);
      db = biquadMagDb('highpass', f, clamp(320 * rScale, 150, 900), 0.9, 0)
         + biquadMagDb('lowpass', f, clamp(3200 * rScale, 1100, 6500), clamp(0.7 + q * 0.25, 0.5, 6), 0);
    } else if (t === 'autofilter') {
      var depth = clamp(+fl.lfoDepth || 0.65, 0, 1);
      var modCut = clamp(cut + Math.sin(lfoPhase || 0) * Math.min(cut * 0.88, Math.max(120, cut * depth * 0.85)), 35, 19500);
      db = biquadMagDb('lowpass', f, modCut, q, 0);
    }

    var mix = clamp(+fl.mix, 0, 1);
    if (mix < 0.999) {
      var lin = (1 - mix) + mix * Math.pow(10, clamp(db, -48, 24) / 20);
      db = 20 * Math.log10(Math.max(1e-4, lin));
    }
    return clamp(db, -24, 24);
  }

  function eqResponseDb(eq, f) {
    if (!eq || !eq.on) return 0;
    return clamp(
      biquadMagDb('lowshelf', f, +eq.lowFreq || 120, 0.707, +eq.low || 0) +
      biquadMagDb('peaking',  f, +eq.midFreq || 1000, +eq.midQ || 1.0, +eq.mid || 0) +
      biquadMagDb('highshelf',f, +eq.highFreq || 6000, 0.707, +eq.high || 0),
      -18, 18
    );
  }

  /* ======================== CSS & FLOATING WINDOW UI ======================== */
  var CSS = [
    /* Mixer strip & Arranger header FX trigger buttons */
    '.smfx-stripbtn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px!important;min-width:44px!important;width:100%;padding:0 10px;margin-top:6px;border-radius:10px;border:1.5px solid rgba(57,213,232,.42);background:linear-gradient(180deg,#121d38,#091022);color:#d9f7fc;font:800 12px/1 system-ui,-apple-system,sans-serif;letter-spacing:.04em;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation;box-sizing:border-box}',
    '.smfx-stripbtn:hover{border-color:#39D5E8;color:#fff;box-shadow:0 0 12px rgba(57,213,232,.25)}',
    '.smfx-stripbtn.smfx-active{border-color:#D4AF37;background:linear-gradient(180deg,rgba(212,175,55,.26),rgba(16,24,46,.95));color:#F7E3A1;box-shadow:0 0 14px rgba(212,175,55,.32)}',
    '.smfx-dot{width:8px;height:8px;border-radius:50%;background:rgba(148,175,214,.35);flex:none}',
    '.smfx-stripbtn.smfx-active .smfx-dot,.smfx-arrbtn.smfx-active .smfx-dot{background:#39D5E8;box-shadow:0 0 8px #39D5E8}',
    '.smfx-arrbtn{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:44px!important;min-width:44px!important;padding:0 8px;border-radius:8px;border:1px solid rgba(57,213,232,.4);background:rgba(11,18,36,.9);color:#cdeef5;font:800 11px/1 system-ui,-apple-system,sans-serif;cursor:pointer;flex:none;-webkit-user-select:none;user-select:none;touch-action:manipulation}',
    '.smfx-arrbtn.smfx-active{border-color:#D4AF37;background:rgba(212,175,55,.22);color:#F7E3A1}',
    /* Hide legacy inline channel FX button so there is one clean FX Rack entry point per strip */
    '#sdStrips .spmx-stripbtn,#sdMix .spmx-stripbtn{display:none!important}',

    /* Backdrop & Floating Studio Window */
    '#smfxBackdrop{position:fixed;inset:0;z-index:10040;background:rgba(3,6,14,.74);backdrop-filter:blur(6px);display:none;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;-webkit-user-select:none;user-select:none}',
    'body #smfxBackdrop.smfx-open,body.sd-on #smfxBackdrop.smfx-open,#smfxBackdrop.smfx-open{display:flex!important;visibility:visible!important;opacity:1!important}',
    '#smfxWin{width:min(1100px,100%);max-height:calc(100dvh - 24px);display:flex;flex-direction:column;border-radius:18px;border:1.5px solid rgba(212,175,55,.45);background:radial-gradient(120% 80% at 15% 0%,rgba(57,213,232,.09),transparent 52%),radial-gradient(100% 70% at 90% 0%,rgba(212,175,55,.08),transparent 48%),linear-gradient(180deg,#0c1326 0%,#070b16 100%);box-shadow:0 24px 64px rgba(0,0,0,.78),inset 0 1px 0 rgba(255,255,255,.08);color:#e8f0ff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow:hidden;box-sizing:border-box}',
    '#smfxWin *{box-sizing:border-box;-webkit-user-select:none;user-select:none}',

    /* Header Bar */
    '.smfx-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid rgba(212,175,55,.24);background:linear-gradient(180deg,rgba(18,28,54,.92),rgba(10,16,32,.92))}',
    '.smfx-brand{display:flex;align-items:center;gap:8px;margin-right:auto;min-width:0}',
    '.smfx-led{width:11px;height:11px;border-radius:50%;background:#39D5E8;box-shadow:0 0 10px #39D5E8;flex:none}',
    '.smfx-title{margin:0;font:800 14px/1.15 system-ui,-apple-system,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#F5E2A6;white-space:nowrap}',
    '.smfx-bpm-pill{font:700 11px/1 system-ui,sans-serif;color:#39D5E8;padding:4px 8px;border-radius:999px;border:1px solid rgba(57,213,232,.35);background:rgba(57,213,232,.1);white-space:nowrap}',
    '.smfx-controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
    '.smfx-sel{min-height:44px;height:44px;max-width:210px;padding:0 12px;border-radius:10px;border:1px solid rgba(148,175,214,.32);background:#0b1328;color:#eef4ff;font:700 13px system-ui,-apple-system,sans-serif;cursor:pointer}',
    '.smfx-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;height:44px;padding:0 13px;border-radius:10px;border:1px solid rgba(148,175,214,.32);background:linear-gradient(180deg,#15213e,#0c1429);color:#e4eeff;font:800 12px/1 system-ui,-apple-system,sans-serif;letter-spacing:.03em;cursor:pointer;white-space:nowrap;touch-action:manipulation}',
    '.smfx-btn:hover{border-color:#39D5E8;color:#fff}',
    '.smfx-btn.smfx-bypass-on{border-color:#f59e0b;background:linear-gradient(180deg,rgba(245,158,11,.28),rgba(120,53,15,.45));color:#fde68a}',
    '.smfx-btn.smfx-close{border-color:rgba(212,175,55,.45);background:linear-gradient(180deg,#1b2440,#10172b);color:#F7E3A1;font-size:16px;padding:0 14px}',
    '.smfx-btn.smfx-close:hover{border-color:#f87171;color:#fff}',

    /* Scrollable Rack Body */
    '.smfx-body{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:12px 14px 16px;display:flex;flex-direction:column;gap:12px}',

    /* Module Cards */
    '.smfx-card{border-radius:14px;border:1px solid rgba(148,175,214,.22);background:linear-gradient(180deg,rgba(16,25,49,.88),rgba(10,16,32,.92));padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}',
    '.smfx-card.smfx-mod-on{border-color:rgba(57,213,232,.48);box-shadow:0 0 0 1px rgba(57,213,232,.14),inset 0 1px 0 rgba(255,255,255,.07)}',
    '.smfx-card.smfx-filter-hero{border-color:rgba(212,175,55,.35)}',
    '.smfx-card.smfx-filter-hero.smfx-mod-on{border-color:rgba(212,175,55,.72);box-shadow:0 0 22px rgba(57,213,232,.12),inset 0 1px 0 rgba(255,255,255,.08)}',
    '.smfx-card-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}',
    '.smfx-card-title{display:flex;align-items:center;gap:8px;font:800 13px/1.2 system-ui,-apple-system,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:#f3e5b8}',
    '.smfx-card-sub{font:600 12px/1.2 system-ui,-apple-system,sans-serif;color:#8fa6cc}',
    '.smfx-pwr{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:74px;padding:0 12px;border-radius:999px;border:1.5px solid rgba(148,175,214,.32);background:#0a1122;color:#93a8cc;font:800 12px/1 system-ui,sans-serif;letter-spacing:.05em;cursor:pointer;touch-action:manipulation}',
    '.smfx-pwr[aria-pressed="true"]{border-color:#39D5E8;background:linear-gradient(180deg,rgba(57,213,232,.26),rgba(14,48,68,.75));color:#e9fcff;box-shadow:0 0 12px rgba(57,213,232,.32)}',
    '.smfx-pwr .smfx-pled{width:8px;height:8px;border-radius:50%;background:#475569}',
    '.smfx-pwr[aria-pressed="true"] .smfx-pled{background:#39D5E8;box-shadow:0 0 8px #39D5E8}',

    /* Filter Bank Canvas & Chips */
    '.smfx-canvas-wrap{position:relative;width:100%;height:152px;border-radius:12px;border:1px solid rgba(57,213,232,.24);background:radial-gradient(100% 100% at 50% 0%,#0f1a36 0%,#060a14 100%);overflow:hidden}',
    '.smfx-canvas-wrap canvas{display:block;width:100%;height:100%}',
    '.smfx-canvas-badge{position:absolute;top:8px;right:10px;padding:4px 9px;border-radius:999px;background:rgba(6,10,20,.78);border:1px solid rgba(212,175,55,.35);color:#F5E2A6;font:700 11px/1 system-ui,sans-serif;pointer-events:none}',
    '.smfx-chips{display:flex;flex-wrap:wrap;gap:6px}',
    '.smfx-chip{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:0 11px;border-radius:10px;border:1px solid rgba(148,175,214,.28);background:#0b1326;color:#bfd1ee;font:700 12px/1.1 system-ui,-apple-system,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.smfx-chip:hover{border-color:rgba(57,213,232,.6);color:#fff}',
    '.smfx-chip[aria-pressed="true"]{border-color:#D4AF37;background:linear-gradient(180deg,#E2B93B,#B88E1A);color:#090e1c;box-shadow:0 0 12px rgba(212,175,55,.35)}',

    /* Parameter Grid & Sliders */
    '.smfx-params{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}',
    '.smfx-param{display:flex;flex-direction:column;gap:5px;padding:8px 10px;border-radius:10px;background:rgba(7,12,24,.65);border:1px solid rgba(148,175,214,.14)}',
    '.smfx-param-top{display:flex;justify-content:space-between;align-items:center;gap:6px;font:700 11px/1.1 system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#9eb3d6}',
    '.smfx-param-val{font:800 12px/1.1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#39D5E8}',
    '.smfx-range{width:100%;height:32px;accent-color:#39D5E8;cursor:pointer;margin:0}',
    '.smfx-subrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:4px}',
    '.smfx-sublabel{font:700 11px/1 system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#9eb3d6;margin-right:4px}',

    /* 5-Module Studio Rack Grid */
    '.smfx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
    '.smfx-eq-canvas{width:100%;height:68px;border-radius:9px;border:1px solid rgba(57,213,232,.2);background:#060a14;display:block}',
    '.smfx-gr-wrap{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:9px;background:rgba(6,10,20,.8);border:1px solid rgba(148,175,214,.18)}',
    '.smfx-gr-bar{flex:1;height:10px;border-radius:999px;background:#101a33;overflow:hidden;position:relative}',
    '.smfx-gr-fill{position:absolute;top:0;right:0;bottom:0;width:0%;background:linear-gradient(90deg,#f59e0b,#ef4444);border-radius:999px}',
    '.smfx-gr-val{font:800 11px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:#fbbf24;min-width:54px;text-align:right}',

    /* Responsive iPhone (<= 760px) */
    '@media (max-width:760px){',
    ' #smfxBackdrop{padding:6px}',
    ' #smfxWin{max-height:calc(100dvh - 12px);border-radius:14px}',
    ' .smfx-head{padding:8px 10px;gap:6px}',
    ' .smfx-controls{width:100%;justify-content:space-between}',
    ' .smfx-sel{flex:1 1 130px;max-width:none;min-width:0}',
    ' .smfx-body{padding:10px;gap:10px}',
    ' .smfx-grid{grid-template-columns:1fr}',
    ' .smfx-params{grid-template-columns:1fr 1fr}',
    ' .smfx-canvas-wrap{height:126px}',
    '}',
    '@media (max-width:420px){',
    ' .smfx-params{grid-template-columns:1fr}',
    '}',
    '@media (prefers-reduced-motion: reduce){',
    ' .smfx-gr-fill{transition:none!important}',
    '}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById('smfxStyleV1')) return;
    var s = document.createElement('style');
    s.id = 'smfxStyleV1';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (k === 'class') node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      }
    }
    if (text != null) node.textContent = text;
    return node;
  }

  /* ======================== WINDOW CONTROLLER ======================== */
  var ui = {
    open: false,
    owner: null,
    rowKey: null,
    name: '',
    color: '#39D5E8',
    backdrop: null,
    win: null,
    rafId: 0,
    lfoPhase: 0,
    lastFrameTs: 0,
    els: {}
  };

  function getRows() {
    var s = SD();
    if (s && typeof s.rows === 'function') {
      try { return s.rows() || []; } catch (e) {}
    }
    var L = lab();
    var trs = L && typeof L.getTracks === 'function' ? L.getTracks() : [];
    return (trs || []).map(function (t, i) {
      return { tr: t, kind: 'jam', name: t.inst || ('Track ' + (i + 1)), color: '#39D5E8', key: 'jam:' + (t.id || i) };
    });
  }

  function rowKeyOf(r) {
    var s = SD();
    if (s && typeof s.rowKey === 'function') {
      try { return s.rowKey(r); } catch (e) {}
    }
    return r.key || ('jam:' + (r.tr && r.tr.id || '0'));
  }

  function findRowByKey(key) {
    var s = SD();
    if (s && typeof s.findRow === 'function') {
      try { var r = s.findRow(key); if (r) return r; } catch (e) {}
    }
    var rows = getRows();
    for (var i = 0; i < rows.length; i++) {
      if (rowKeyOf(rows[i]) === key) return rows[i];
    }
    return null;
  }

  function buildRangeParam(label, id, min, max, step, onInput) {
    var wrap = el('div', { class: 'smfx-param' });
    var top = el('div', { class: 'smfx-param-top' });
    top.appendChild(el('span', null, label));
    var valEl = el('span', { class: 'smfx-param-val', id: id + 'Val' }, '');
    top.appendChild(valEl);
    var inp = el('input', {
      type: 'range', class: 'smfx-range', id: id,
      min: String(min), max: String(max), step: String(step),
      'aria-label': label
    });
    inp.addEventListener('input', function () { onInput(parseFloat(inp.value)); });
    wrap.appendChild(top);
    wrap.appendChild(inp);
    return { wrap: wrap, input: inp, val: valEl };
  }

  function makePowerBtn(id, label, onToggle) {
    var btn = el('button', { type: 'button', class: 'smfx-pwr', id: id, 'aria-pressed': 'false', 'aria-label': 'Toggle ' + label });
    btn.appendChild(el('span', { class: 'smfx-pled', 'aria-hidden': 'true' }));
    var txt = el('span', null, 'OFF');
    btn.appendChild(txt);
    btn._txt = txt;
    btn.addEventListener('click', onToggle);
    return btn;
  }

  function setPowerBtn(btn, on, card) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (btn._txt) btn._txt.textContent = on ? 'ON' : 'OFF';
    if (card) card.classList.toggle('smfx-mod-on', !!on);
  }

  function mutate(fn) {
    if (!ui.owner) return;
    var st = stateOf(ui.owner, true);
    fn(st);
    st.preset = 'custom';
    syncLiveRack(ui.owner);
    scheduleSave();
    refreshUi();
    updateAllStripBadges();
  }

  function buildWindow() {
    if (ui.backdrop) return;
    injectStyle();

    var backdrop = el('div', { id: 'smfxBackdrop', role: 'presentation' });
    var win = el('section', {
      id: 'smfxWin', role: 'dialog', 'aria-modal': 'true',
      'aria-labelledby': 'smfxTitle'
    });

    /* ---- Header ---- */
    var head = el('header', { class: 'smfx-head' });
    var brand = el('div', { class: 'smfx-brand' });
    var led = el('span', { class: 'smfx-led', id: 'smfxTrackLed', 'aria-hidden': 'true' });
    var title = el('h2', { class: 'smfx-title', id: 'smfxTitle' }, 'Track FX Rack');
    var bpmPill = el('span', { class: 'smfx-bpm-pill', id: 'smfxBpmPill' }, Math.round(getTempo()) + ' BPM');
    brand.appendChild(led); brand.appendChild(title); brand.appendChild(bpmPill);

    var controls = el('div', { class: 'smfx-controls' });
    var trackSel = el('select', { class: 'smfx-sel', id: 'smfxTrackSel', 'aria-label': 'Select track layer' });
    trackSel.addEventListener('change', function () {
      var r = findRowByKey(trackSel.value);
      if (r && r.tr) selectTrack(r.tr, rowKeyOf(r), r.name, r.color);
    });

    var presetSel = el('select', { class: 'smfx-sel', id: 'smfxPresetSel', 'aria-label': 'Studio FX Preset' });
    presetSel.appendChild(el('option', { value: 'custom' }, 'Preset: Custom'));
    Object.keys(PRESETS).forEach(function (k) {
      presetSel.appendChild(el('option', { value: k }, '✨ ' + PRESETS[k].name));
    });
    presetSel.addEventListener('change', function () {
      if (presetSel.value && presetSel.value !== 'custom') applyPreset(ui.owner, presetSel.value);
    });

    var bypassBtn = el('button', { type: 'button', class: 'smfx-btn', id: 'smfxBypassBtn', 'aria-pressed': 'false' }, 'Bypass All');
    bypassBtn.addEventListener('click', function () {
      if (!ui.owner) return;
      var st = stateOf(ui.owner, true);
      st.bypass = !st.bypass;
      syncLiveRack(ui.owner);
      scheduleSave();
      refreshUi();
      updateAllStripBadges();
    });

    var resetBtn = el('button', { type: 'button', class: 'smfx-btn', id: 'smfxResetBtn' }, 'Reset');
    resetBtn.addEventListener('click', function () { resetTrack(ui.owner); });

    var closeBtn = el('button', { type: 'button', class: 'smfx-btn smfx-close', id: 'smfxCloseBtn', 'aria-label': 'Close Track FX Rack' }, '✕');
    closeBtn.addEventListener('click', closeWindow);

    controls.appendChild(trackSel);
    controls.appendChild(presetSel);
    controls.appendChild(bypassBtn);
    controls.appendChild(resetBtn);
    controls.appendChild(closeBtn);
    head.appendChild(brand);
    head.appendChild(controls);

    /* ---- Body ---- */
    var body = el('div', { class: 'smfx-body' });

    /* === HERO MODULE: FILTER BANK (13 Filters + Live Curve Canvas) === */
    var fCard = el('div', { class: 'smfx-card smfx-filter-hero', id: 'smfxFilterCard' });
    var fHead = el('div', { class: 'smfx-card-head' });
    var fTitleWrap = el('div', null);
    fTitleWrap.appendChild(el('div', { class: 'smfx-card-title' }, '🎚️ Filter Bank · 13 Studio Filters'));
    var fDesc = el('div', { class: 'smfx-card-sub', id: 'smfxFilterDesc' }, FILTER_TYPES[0].desc);
    fTitleWrap.appendChild(fDesc);
    var fPwr = makePowerBtn('smfxFilterPwr', 'Filter Bank', function () {
      mutate(function (st) { st.filter.on = !st.filter.on; });
    });
    fHead.appendChild(fTitleWrap);
    fHead.appendChild(fPwr);

    var fCanvasWrap = el('div', { class: 'smfx-canvas-wrap' });
    var fCanvas = el('canvas', { id: 'smfxFilterCanvas', 'aria-label': 'Live filter frequency response curve' });
    var fBadge = el('span', { class: 'smfx-canvas-badge', id: 'smfxFilterBadge' }, 'Low-Pass 12 dB · 1.8 kHz');
    fCanvasWrap.appendChild(fCanvas);
    fCanvasWrap.appendChild(fBadge);

    var fChips = el('div', { class: 'smfx-chips', id: 'smfxFilterChips', role: 'group', 'aria-label': 'Filter types' });
    var chipMap = {};
    FILTER_TYPES.forEach(function (ft) {
      var b = el('button', {
        type: 'button', class: 'smfx-chip', 'data-ftype': ft.id,
        'aria-pressed': 'false', title: ft.name + ' — ' + ft.desc
      }, ft.label);
      b.addEventListener('click', function () {
        mutate(function (st) {
          st.filter.type = ft.id;
          st.filter.on = true;
        });
      });
      chipMap[ft.id] = b;
      fChips.appendChild(b);
    });

    var fParams = el('div', { class: 'smfx-params' });
    var pCutoff = buildRangeParam('Cutoff Freq', 'smfxFCutoff', 0, 1, 0.002, function (v) {
      mutate(function (st) { st.filter.cutoff = Math.round(sliderToFreq(v)); st.filter.on = true; });
    });
    var pRes = buildRangeParam('Resonance / Q', 'smfxFRes', 0.3, 18, 0.1, function (v) {
      mutate(function (st) { st.filter.q = v; st.filter.on = true; });
    });
    var pGain = buildRangeParam('Gain / Drive', 'smfxFGain', -18, 18, 0.5, function (v) {
      mutate(function (st) { st.filter.gain = v; st.filter.on = true; });
    });
    var pMix = buildRangeParam('Wet / Dry Mix', 'smfxFMix', 0, 1, 0.01, function (v) {
      mutate(function (st) { st.filter.mix = v; st.filter.on = true; });
    });
    fParams.appendChild(pCutoff.wrap);
    fParams.appendChild(pRes.wrap);
    fParams.appendChild(pGain.wrap);
    fParams.appendChild(pMix.wrap);

    // Conditional sub-row: Formant Vowels
    var vowelRow = el('div', { class: 'smfx-subrow', id: 'smfxVowelRow' });
    vowelRow.style.display = 'none';
    vowelRow.appendChild(el('span', { class: 'smfx-sublabel' }, 'Vowel Formant:'));
    var vowelBtns = {};
    Object.keys(VOWELS).forEach(function (vk) {
      var vb = el('button', { type: 'button', class: 'smfx-chip', 'data-vowel': vk, 'aria-pressed': 'false' }, VOWELS[vk].label);
      vb.addEventListener('click', function () {
        mutate(function (st) { st.filter.vowel = vk; st.filter.type = 'formant'; st.filter.on = true; });
      });
      vowelBtns[vk] = vb;
      vowelRow.appendChild(vb);
    });

    // Conditional sub-row: Auto-Filter BPM LFO
    var lfoRow = el('div', { class: 'smfx-subrow', id: 'smfxLfoRow' });
    lfoRow.style.display = 'none';
    lfoRow.appendChild(el('span', { class: 'smfx-sublabel' }, 'LFO Rate (BPM Sync):'));
    var lfoBtns = {};
    LFO_RATES.forEach(function (lr) {
      var lb = el('button', { type: 'button', class: 'smfx-chip', 'data-lfo': lr.id, 'aria-pressed': 'false' }, lr.label);
      lb.addEventListener('click', function () {
        mutate(function (st) { st.filter.lfoRate = lr.id; st.filter.type = 'autofilter'; st.filter.on = true; });
      });
      lfoBtns[lr.id] = lb;
      lfoRow.appendChild(lb);
    });
    var pLfoDepth = buildRangeParam('LFO Sweep Depth', 'smfxLfoDepth', 0, 1, 0.01, function (v) {
      mutate(function (st) { st.filter.lfoDepth = v; st.filter.type = 'autofilter'; st.filter.on = true; });
    });
    pLfoDepth.wrap.style.minWidth = '180px';
    pLfoDepth.wrap.style.flex = '1 1 180px';
    lfoRow.appendChild(pLfoDepth.wrap);

    fCard.appendChild(fHead);
    fCard.appendChild(fCanvasWrap);
    fCard.appendChild(fChips);
    fCard.appendChild(fParams);
    fCard.appendChild(vowelRow);
    fCard.appendChild(lfoRow);

    /* === 5 STUDIO RACK MODULES IN 2-COL GRID === */
    var grid = el('div', { class: 'smfx-grid' });

    /* Module 2: 3-Band Parametric EQ */
    var eqCard = el('div', { class: 'smfx-card', id: 'smfxEqCard' });
    var eqHead = el('div', { class: 'smfx-card-head' });
    eqHead.appendChild(el('div', { class: 'smfx-card-title' }, '📊 3-Band Parametric EQ'));
    var eqPwr = makePowerBtn('smfxEqPwr', '3-Band EQ', function () { mutate(function (st) { st.eq.on = !st.eq.on; }); });
    eqHead.appendChild(eqPwr);
    var eqCanvas = el('canvas', { class: 'smfx-eq-canvas', id: 'smfxEqCanvas', 'aria-label': '3-Band EQ response curve' });
    var eqParams = el('div', { class: 'smfx-params' });
    var pEqLow = buildRangeParam('Low (120 Hz)', 'smfxEqLow', -12, 12, 0.5, function (v) { mutate(function (st) { st.eq.low = v; st.eq.on = true; }); });
    var pEqMid = buildRangeParam('Mid (1 kHz)', 'smfxEqMid', -12, 12, 0.5, function (v) { mutate(function (st) { st.eq.mid = v; st.eq.on = true; }); });
    var pEqHigh = buildRangeParam('High (6 kHz)', 'smfxEqHigh', -12, 12, 0.5, function (v) { mutate(function (st) { st.eq.high = v; st.eq.on = true; }); });
    eqParams.appendChild(pEqLow.wrap); eqParams.appendChild(pEqMid.wrap); eqParams.appendChild(pEqHigh.wrap);
    eqCard.appendChild(eqHead); eqCard.appendChild(eqCanvas); eqCard.appendChild(eqParams);

    /* Module 3: Studio Compressor */
    var cmpCard = el('div', { class: 'smfx-card', id: 'smfxCompCard' });
    var cmpHead = el('div', { class: 'smfx-card-head' });
    cmpHead.appendChild(el('div', { class: 'smfx-card-title' }, '⚡ Studio Compressor'));
    var cmpPwr = makePowerBtn('smfxCompPwr', 'Studio Compressor', function () { mutate(function (st) { st.comp.on = !st.comp.on; }); });
    cmpHead.appendChild(cmpPwr);
    var grWrap = el('div', { class: 'smfx-gr-wrap' });
    grWrap.appendChild(el('span', { class: 'smfx-sublabel' }, 'GR'));
    var grBar = el('div', { class: 'smfx-gr-bar' });
    var grFill = el('div', { class: 'smfx-gr-fill', id: 'smfxGrFill' });
    grBar.appendChild(grFill);
    var grVal = el('span', { class: 'smfx-gr-val', id: 'smfxGrVal' }, '0.0 dB');
    grWrap.appendChild(grBar); grWrap.appendChild(grVal);
    var cmpParams = el('div', { class: 'smfx-params' });
    var pCmpThr = buildRangeParam('Threshold', 'smfxCmpThr', -48, 0, 1, function (v) { mutate(function (st) { st.comp.threshold = v; st.comp.on = true; }); });
    var pCmpRat = buildRangeParam('Ratio', 'smfxCmpRat', 1, 20, 0.5, function (v) { mutate(function (st) { st.comp.ratio = v; st.comp.on = true; }); });
    var pCmpAtk = buildRangeParam('Attack', 'smfxCmpAtk', 0.001, 0.1, 0.001, function (v) { mutate(function (st) { st.comp.attack = v; st.comp.on = true; }); });
    var pCmpRel = buildRangeParam('Release', 'smfxCmpRel', 0.04, 0.6, 0.01, function (v) { mutate(function (st) { st.comp.release = v; st.comp.on = true; }); });
    cmpParams.appendChild(pCmpThr.wrap); cmpParams.appendChild(pCmpRat.wrap); cmpParams.appendChild(pCmpAtk.wrap); cmpParams.appendChild(pCmpRel.wrap);
    cmpCard.appendChild(cmpHead); cmpCard.appendChild(grWrap); cmpCard.appendChild(cmpParams);

    /* Module 4: Space Reverb */
    var revCard = el('div', { class: 'smfx-card', id: 'smfxRevCard' });
    var revHead = el('div', { class: 'smfx-card-head' });
    revHead.appendChild(el('div', { class: 'smfx-card-title' }, '🌌 Space Reverb'));
    var revPwr = makePowerBtn('smfxRevPwr', 'Space Reverb', function () { mutate(function (st) { st.reverb.on = !st.reverb.on; }); });
    revHead.appendChild(revPwr);
    var revParams = el('div', { class: 'smfx-params' });
    var pRevSize = buildRangeParam('Size / Decay', 'smfxRevSize', 0.1, 1.0, 0.02, function (v) { mutate(function (st) { st.reverb.size = v; st.reverb.on = true; }); });
    var pRevDamp = buildRangeParam('Damping', 'smfxRevDamp', 800, 14000, 100, function (v) { mutate(function (st) { st.reverb.damping = v; st.reverb.on = true; }); });
    var pRevMix = buildRangeParam('Wet Mix', 'smfxRevMix', 0, 1, 0.01, function (v) { mutate(function (st) { st.reverb.mix = v; st.reverb.on = true; }); });
    revParams.appendChild(pRevSize.wrap); revParams.appendChild(pRevDamp.wrap); revParams.appendChild(pRevMix.wrap);
    revCard.appendChild(revHead); revCard.appendChild(revParams);

    /* Module 5: BPM-Synced Stereo Delay */
    var delCard = el('div', { class: 'smfx-card', id: 'smfxDelCard' });
    var delHead = el('div', { class: 'smfx-card-head' });
    delHead.appendChild(el('div', { class: 'smfx-card-title' }, '🔁 BPM Stereo Delay'));
    var delPwr = makePowerBtn('smfxDelPwr', 'Stereo Delay', function () { mutate(function (st) { st.delay.on = !st.delay.on; }); });
    delHead.appendChild(delPwr);
    var delSyncRow = el('div', { class: 'smfx-subrow' });
    delSyncRow.appendChild(el('span', { class: 'smfx-sublabel' }, 'Sync:'));
    var delBtns = {};
    DELAY_SYNCS.forEach(function (ds) {
      var db = el('button', { type: 'button', class: 'smfx-chip', 'data-dsync': ds.id, 'aria-pressed': 'false' }, ds.label);
      db.addEventListener('click', function () { mutate(function (st) { st.delay.sync = ds.id; st.delay.on = true; }); });
      delBtns[ds.id] = db;
      delSyncRow.appendChild(db);
    });
    var delParams = el('div', { class: 'smfx-params' });
    var pDelFb = buildRangeParam('Feedback', 'smfxDelFb', 0, 0.85, 0.01, function (v) { mutate(function (st) { st.delay.feedback = v; st.delay.on = true; }); });
    var pDelMix = buildRangeParam('Wet Mix', 'smfxDelMix', 0, 1, 0.01, function (v) { mutate(function (st) { st.delay.mix = v; st.delay.on = true; }); });
    delParams.appendChild(pDelFb.wrap); delParams.appendChild(pDelMix.wrap);
    delCard.appendChild(delHead); delCard.appendChild(delSyncRow); delCard.appendChild(delParams);

    /* Module 6: Color / Modulation & Drive */
    var colCard = el('div', { class: 'smfx-card', id: 'smfxColCard' });
    colCard.style.gridColumn = '1 / -1';
    var colHead = el('div', { class: 'smfx-card-head' });
    colHead.appendChild(el('div', { class: 'smfx-card-title' }, '🔥 Color · Warm Drive & Stereo Chorus'));
    var colPwr = makePowerBtn('smfxColPwr', 'Color Drive & Chorus', function () { mutate(function (st) { st.color.on = !st.color.on; }); });
    colHead.appendChild(colPwr);
    var colParams = el('div', { class: 'smfx-params' });
    var pColDrive = buildRangeParam('Warm Drive', 'smfxColDrive', 0, 1, 0.01, function (v) { mutate(function (st) { st.color.drive = v; st.color.on = true; }); });
    var pColChorus = buildRangeParam('Stereo Chorus', 'smfxColChorus', 0, 1, 0.01, function (v) { mutate(function (st) { st.color.chorus = v; st.color.on = true; }); });
    var pColWidth = buildRangeParam('Stereo Width', 'smfxColWidth', 0, 1, 0.01, function (v) { mutate(function (st) { st.color.width = v; st.color.on = true; }); });
    colParams.appendChild(pColDrive.wrap); colParams.appendChild(pColChorus.wrap); colParams.appendChild(pColWidth.wrap);
    colCard.appendChild(colHead); colCard.appendChild(colParams);

    grid.appendChild(eqCard);
    grid.appendChild(cmpCard);
    grid.appendChild(revCard);
    grid.appendChild(delCard);
    grid.appendChild(colCard);

    body.appendChild(fCard);
    body.appendChild(grid);

    win.appendChild(head);
    win.appendChild(body);
    backdrop.appendChild(win);
    document.body.appendChild(backdrop);

    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) closeWindow();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && ui.open) {
        e.stopPropagation();
        closeWindow();
      }
    }, true);

    ui.backdrop = backdrop;
    ui.win = win;
    ui.els = {
      led: led, title: title, bpmPill: bpmPill, trackSel: trackSel, presetSel: presetSel,
      bypassBtn: bypassBtn, resetBtn: resetBtn, closeBtn: closeBtn,
      fCard: fCard, fPwr: fPwr, fDesc: fDesc, fCanvas: fCanvas, fBadge: fBadge,
      chipMap: chipMap, pCutoff: pCutoff, pRes: pRes, pGain: pGain, pMix: pMix,
      vowelRow: vowelRow, vowelBtns: vowelBtns, lfoRow: lfoRow, lfoBtns: lfoBtns, pLfoDepth: pLfoDepth,
      eqCard: eqCard, eqPwr: eqPwr, eqCanvas: eqCanvas, pEqLow: pEqLow, pEqMid: pEqMid, pEqHigh: pEqHigh,
      cmpCard: cmpCard, cmpPwr: cmpPwr, grFill: grFill, grVal: grVal, pCmpThr: pCmpThr, pCmpRat: pCmpRat, pCmpAtk: pCmpAtk, pCmpRel: pCmpRel,
      revCard: revCard, revPwr: revPwr, pRevSize: pRevSize, pRevDamp: pRevDamp, pRevMix: pRevMix,
      delCard: delCard, delPwr: delPwr, delBtns: delBtns, pDelFb: pDelFb, pDelMix: pDelMix,
      colCard: colCard, colPwr: colPwr, pColDrive: pColDrive, pColChorus: pColChorus, pColWidth: pColWidth
    };
  }

  function populateTrackSwitcher() {
    var sel = ui.els.trackSel;
    if (!sel) return;
    var rows = getRows();
    sel.innerHTML = '';
    rows.forEach(function (r, idx) {
      var k = rowKeyOf(r);
      var cnt = activeModuleCount(stateOf(r.tr, false));
      var opt = el('option', { value: k }, (idx + 1) + '. ' + (r.name || 'Track') + (cnt ? ' · ' + cnt + ' FX' : ''));
      if (k === ui.rowKey) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function refreshUi() {
    if (!ui.owner || !ui.els.fCanvas) return;
    var st = stateOf(ui.owner, true);
    var E = ui.els;

    E.led.style.background = ui.color || '#39D5E8';
    E.led.style.boxShadow = '0 0 10px ' + (ui.color || '#39D5E8');
    E.title.textContent = 'FX Rack · ' + (ui.name || 'Track');
    E.bpmPill.textContent = Math.round(getTempo()) + ' BPM';
    E.presetSel.value = PRESETS[st.preset] ? st.preset : 'custom';
    E.bypassBtn.setAttribute('aria-pressed', st.bypass ? 'true' : 'false');
    E.bypassBtn.classList.toggle('smfx-bypass-on', !!st.bypass);
    E.bypassBtn.textContent = st.bypass ? 'Bypassed' : 'Bypass All';

    /* Filter Bank */
    var fl = st.filter;
    setPowerBtn(E.fPwr, fl.on && !st.bypass, E.fCard);
    var fMeta = FILTER_TYPES.filter(function (x) { return x.id === fl.type; })[0] || FILTER_TYPES[0];
    E.fDesc.textContent = fMeta.desc;
    E.fBadge.textContent = fMeta.name + ' · ' + fmtHz(fl.cutoff);

    Object.keys(E.chipMap).forEach(function (k) {
      E.chipMap[k].setAttribute('aria-pressed', fl.type === k ? 'true' : 'false');
    });
    E.pCutoff.input.value = String(freqToSlider(fl.cutoff));
    E.pCutoff.val.textContent = fmtHz(fl.cutoff);
    E.pRes.input.value = String(fl.q);
    E.pRes.val.textContent = (+fl.q).toFixed(1);
    E.pGain.input.value = String(fl.gain);
    E.pGain.val.textContent = fmtDb(fl.gain);
    E.pMix.input.value = String(fl.mix);
    E.pMix.val.textContent = fmtPct(fl.mix);

    E.vowelRow.style.display = fl.type === 'formant' ? 'flex' : 'none';
    Object.keys(E.vowelBtns).forEach(function (vk) {
      E.vowelBtns[vk].setAttribute('aria-pressed', fl.vowel === vk ? 'true' : 'false');
    });
    E.lfoRow.style.display = fl.type === 'autofilter' ? 'flex' : 'none';
    Object.keys(E.lfoBtns).forEach(function (lk) {
      E.lfoBtns[lk].setAttribute('aria-pressed', fl.lfoRate === lk ? 'true' : 'false');
    });
    E.pLfoDepth.input.value = String(fl.lfoDepth);
    E.pLfoDepth.val.textContent = fmtPct(fl.lfoDepth);

    /* EQ */
    var eq = st.eq;
    setPowerBtn(E.eqPwr, eq.on && !st.bypass, E.eqCard);
    E.pEqLow.input.value = String(eq.low);   E.pEqLow.val.textContent = fmtDb(eq.low);
    E.pEqMid.input.value = String(eq.mid);   E.pEqMid.val.textContent = fmtDb(eq.mid);
    E.pEqHigh.input.value = String(eq.high); E.pEqHigh.val.textContent = fmtDb(eq.high);

    /* Comp */
    var cmp = st.comp;
    setPowerBtn(E.cmpPwr, cmp.on && !st.bypass, E.cmpCard);
    E.pCmpThr.input.value = String(cmp.threshold); E.pCmpThr.val.textContent = fmtDb(cmp.threshold);
    E.pCmpRat.input.value = String(cmp.ratio);     E.pCmpRat.val.textContent = (+cmp.ratio).toFixed(1) + ':1';
    E.pCmpAtk.input.value = String(cmp.attack);    E.pCmpAtk.val.textContent = fmtMs(cmp.attack);
    E.pCmpRel.input.value = String(cmp.release);   E.pCmpRel.val.textContent = fmtMs(cmp.release);

    /* Reverb */
    var rv = st.reverb;
    setPowerBtn(E.revPwr, rv.on && !st.bypass, E.revCard);
    E.pRevSize.input.value = String(rv.size);       E.pRevSize.val.textContent = (0.45 + rv.size * 3.4).toFixed(1) + ' s';
    E.pRevDamp.input.value = String(rv.damping);    E.pRevDamp.val.textContent = fmtHz(rv.damping);
    E.pRevMix.input.value = String(rv.mix);         E.pRevMix.val.textContent = fmtPct(rv.mix);

    /* Delay */
    var dl = st.delay;
    setPowerBtn(E.delPwr, dl.on && !st.bypass, E.delCard);
    Object.keys(E.delBtns).forEach(function (dk) {
      E.delBtns[dk].setAttribute('aria-pressed', dl.sync === dk ? 'true' : 'false');
    });
    E.pDelFb.input.value = String(dl.feedback); E.pDelFb.val.textContent = fmtPct(dl.feedback);
    E.pDelMix.input.value = String(dl.mix);     E.pDelMix.val.textContent = fmtPct(dl.mix);

    /* Color */
    var col = st.color;
    setPowerBtn(E.colPwr, col.on && !st.bypass, E.colCard);
    E.pColDrive.input.value = String(col.drive);   E.pColDrive.val.textContent = fmtPct(col.drive);
    E.pColChorus.input.value = String(col.chorus); E.pColChorus.val.textContent = fmtPct(col.chorus);
    E.pColWidth.input.value = String(col.width);   E.pColWidth.val.textContent = fmtPct(col.width);

    populateTrackSwitcher();
    drawFilterCurve();
    drawEqCurve();
  }

  /* ======================== LIVE CANVASES & METERS ======================== */
  var FREQ_TICKS = [50, 100, 200, 500, 1000, 2000, 5000, 10000];

  function drawFilterCurve() {
    var cv = ui.els.fCanvas;
    if (!cv || !ui.owner) return;
    var rect = cv.getBoundingClientRect();
    var w = Math.max(240, Math.floor(rect.width || 600));
    var h = Math.max(100, Math.floor(rect.height || 150));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.floor(w * dpr) || cv.height !== Math.floor(h * dpr)) {
      cv.width = Math.floor(w * dpr);
      cv.height = Math.floor(h * dpr);
    }
    var g = cv.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(dpr, dpr);
    g.clearRect(0, 0, w, h);

    // Subtle frequency & dB grid
    g.strokeStyle = 'rgba(148,175,214,0.12)';
    g.lineWidth = 1;
    FREQ_TICKS.forEach(function (hz) {
      var x = freqToSlider(hz) * w;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      g.fillStyle = 'rgba(148,175,214,0.55)';
      g.font = '600 10px system-ui,sans-serif';
      g.fillText(hz >= 1000 ? (hz / 1000) + 'k' : String(hz), x + 3, h - 5);
    });
    [-12, 0, 12].forEach(function (db) {
      var y = h * (0.5 - db / 48);
      g.strokeStyle = db === 0 ? 'rgba(212,175,55,0.28)' : 'rgba(148,175,214,0.10)';
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    });

    // Optional live FFT spectrum behind curve
    var rack = liveRackFor(ui.owner);
    if (rack && rack.analyser) {
      var bins = new Uint8Array(rack.analyser.frequencyBinCount);
      rack.analyser.getByteFrequencyData(bins);
      g.fillStyle = 'rgba(57,213,232,0.14)';
      var sr = rack.ctx.sampleRate || 44100;
      for (var bi = 1; bi < bins.length; bi++) {
        var mag = bins[bi] / 255;
        if (mag < 0.02) continue;
        var bHz = (bi * sr) / (2 * bins.length);
        if (bHz < 20 || bHz > 20000) continue;
        var bx = freqToSlider(bHz) * w;
        var bh = mag * h * 0.85;
        g.fillRect(bx - 1.5, h - bh, 3, bh);
      }
    }

    var st = stateOf(ui.owner, true);
    var fl = st.filter;
    var active = fl.on && !st.bypass;

    // Curve path
    g.beginPath();
    var steps = Math.min(220, w);
    var zeroY = h * 0.5;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var hz = sliderToFreq(t);
      var db = active ? filterResponseDb(fl, hz, ui.lfoPhase) : 0;
      var px = t * w;
      var py = clamp(h * (0.5 - db / 48), 4, h - 4);
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }

    // Fill under curve
    g.save();
    g.lineTo(w, h); g.lineTo(0, h); g.closePath();
    var grad = g.createLinearGradient(0, 0, 0, h);
    if (active) {
      grad.addColorStop(0, 'rgba(57,213,232,0.34)');
      grad.addColorStop(0.65, 'rgba(212,175,55,0.14)');
      grad.addColorStop(1, 'rgba(6,10,20,0.0)');
    } else {
      grad.addColorStop(0, 'rgba(148,175,214,0.12)');
      grad.addColorStop(1, 'rgba(6,10,20,0.0)');
    }
    g.fillStyle = grad;
    g.fill();
    g.restore();

    // Stroke curve
    g.strokeStyle = active ? '#39D5E8' : 'rgba(148,175,214,0.45)';
    g.lineWidth = active ? 2.5 : 1.5;
    g.stroke();

    // Cutoff node marker
    var cx = freqToSlider(fl.cutoff) * w;
    var cDb = active ? filterResponseDb(fl, fl.cutoff, ui.lfoPhase) : 0;
    var cy = clamp(h * (0.5 - cDb / 48), 8, h - 8);
    g.beginPath();
    g.arc(cx, cy, 5.5, 0, Math.PI * 2);
    g.fillStyle = active ? '#E2B93B' : '#64748b';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#080c18';
    g.stroke();

    // Reference 0 dB label
    g.fillStyle = 'rgba(245,226,166,0.6)';
    g.font = '700 10px system-ui,sans-serif';
    g.fillText('0 dB', 6, zeroY - 4);
    g.restore();
  }

  function drawEqCurve() {
    var cv = ui.els.eqCanvas;
    if (!cv || !ui.owner) return;
    var rect = cv.getBoundingClientRect();
    var w = Math.max(180, Math.floor(rect.width || 320));
    var h = Math.max(54, Math.floor(rect.height || 68));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.floor(w * dpr) || cv.height !== Math.floor(h * dpr)) {
      cv.width = Math.floor(w * dpr); cv.height = Math.floor(h * dpr);
    }
    var g = cv.getContext('2d');
    if (!g) return;
    g.save();
    g.scale(dpr, dpr);
    g.clearRect(0, 0, w, h);

    g.strokeStyle = 'rgba(212,175,55,0.22)';
    g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();

    var st = stateOf(ui.owner, true);
    var active = st.eq.on && !st.bypass;
    g.beginPath();
    var steps = 110;
    for (var i = 0; i <= steps; i++) {
      var t = i / steps;
      var hz = sliderToFreq(t);
      var db = active ? eqResponseDb(st.eq, hz) : 0;
      var px = t * w;
      var py = clamp(h * (0.5 - db / 32), 4, h - 4);
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.strokeStyle = active ? '#E2B93B' : 'rgba(148,175,214,0.4)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  }

  function updateMeters(ts) {
    if (!ui.open || !ui.owner) { ui.rafId = 0; return; }
    var dt = ui.lastFrameTs ? Math.min(0.1, (ts - ui.lastFrameTs) / 1000) : 0.016;
    ui.lastFrameTs = ts;

    var st = stateOf(ui.owner, true);
    if (!REDUCED_MOTION && st.filter.on && !st.bypass && st.filter.type === 'autofilter') {
      var rDef = LFO_RATES.filter(function (x) { return x.id === st.filter.lfoRate; })[0] || LFO_RATES[2];
      var hz = 1 / Math.max(0.05, beatsToSec(rDef.beats));
      ui.lfoPhase = (ui.lfoPhase + dt * hz * Math.PI * 2) % (Math.PI * 2);
    }

    drawFilterCurve();

    // Live Compressor GR meter
    var rack = liveRackFor(ui.owner);
    var grDb = 0;
    if (rack && rack.nodes && rack.nodes.comp && st.comp.on && !st.bypass) {
      grDb = Math.min(0, rack.nodes.comp.node.reduction || 0);
    }
    var pct = clamp((-grDb / 24) * 100, 0, 100);
    if (ui.els.grFill) ui.els.grFill.style.width = pct.toFixed(1) + '%';
    if (ui.els.grVal) ui.els.grVal.textContent = grDb.toFixed(1) + ' dB';

    ui.rafId = requestAnimationFrame(updateMeters);
  }

  /* ======================== PUBLIC ACTIONS ======================== */
  function selectTrack(owner, key, name, color) {
    if (!owner) return;
    stateOf(owner, true);
    ui.owner = owner;
    ui.rowKey = key || null;
    ui.name = name || owner.inst || owner.name || 'Track';
    ui.color = color || '#39D5E8';
    syncLiveRack(owner);
    refreshUi();
  }

  function openForTrack(owner, key, name, color) {
    if (!owner) return false;
    buildWindow();
    selectTrack(owner, key, name, color);
    ui.open = true;
    ui.backdrop.classList.add('smfx-open');
    ui.lastFrameTs = 0;
    if (!ui.rafId) ui.rafId = requestAnimationFrame(updateMeters);
    setTimeout(function () { drawFilterCurve(); drawEqCurve(); }, 30);
    return true;
  }

  function closeWindow() {
    ui.open = false;
    if (ui.backdrop) ui.backdrop.classList.remove('smfx-open');
    if (ui.rafId) { cancelAnimationFrame(ui.rafId); ui.rafId = 0; }
  }

  function applyPreset(owner, presetId) {
    if (!owner || !PRESETS[presetId]) return false;
    var p = PRESETS[presetId];
    var st = defaultState();
    st.preset = presetId;
    ['filter', 'eq', 'comp', 'reverb', 'delay', 'color'].forEach(function (k) {
      if (p[k]) {
        for (var prop in p[k]) st[k][prop] = p[k][prop];
      }
    });
    owner.mfx = st;
    syncLiveRack(owner);
    scheduleSave();
    if (ui.owner === owner) refreshUi();
    updateAllStripBadges();
    return true;
  }

  function resetTrack(owner) {
    if (!owner) return false;
    owner.mfx = defaultState();
    syncLiveRack(owner);
    scheduleSave();
    if (ui.owner === owner) refreshUi();
    updateAllStripBadges();
    return true;
  }

  /* ======================== MIXER & ARRANGER BUTTON SEATING ======================== */
  function badgeText(owner) {
    var cnt = activeModuleCount(stateOf(owner, false));
    return cnt > 0 ? ('FX · ' + cnt) : 'FX';
  }

  function updateAllStripBadges() {
    document.querySelectorAll('.smfx-stripbtn[data-smfx-row], .smfx-arrbtn[data-smfx-row]').forEach(function (btn) {
      var key = btn.getAttribute('data-smfx-row');
      var r = findRowByKey(key);
      if (!r || !r.tr) return;
      var active = isTrackActive(r.tr);
      btn.classList.toggle('smfx-active', active);
      var lbl = btn.querySelector('.smfx-lbl');
      if (lbl) lbl.textContent = badgeText(r.tr);
    });
  }

  function seatMixerButtons() {
    var s = SD();
    var root = (s && s.app) || document;
    root.querySelectorAll('#sdStrips [data-row], #sdMix [data-row]').forEach(function (strip) {
      var key = strip.getAttribute('data-row');
      if (!key || key === 'master') return;
      var r = findRowByKey(key);
      if (!r || !r.tr) return;
      var existing = strip.querySelector('.smfx-stripbtn');
      if (existing) {
        existing.setAttribute('data-smfx-row', key);
        existing.classList.toggle('smfx-active', isTrackActive(r.tr));
        var lbl = existing.querySelector('.smfx-lbl');
        if (lbl) lbl.textContent = badgeText(r.tr);
        return;
      }
      var btn = el('button', {
        type: 'button',
        class: 'smfx-stripbtn' + (isTrackActive(r.tr) ? ' smfx-active' : ''),
        'data-smfx-row': key,
        'aria-label': 'Open FX Rack for ' + (r.name || 'Track')
      });
      btn.appendChild(el('span', { class: 'smfx-dot', 'aria-hidden': 'true' }));
      btn.appendChild(el('span', { class: 'smfx-lbl' }, badgeText(r.tr)));
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var curRow = findRowByKey(key) || r;
        openForTrack(curRow.tr, key, curRow.name, curRow.color);
      });
      strip.appendChild(btn);
    });
  }

  function seatArrangerButtons() {
    var s = SD();
    var root = (s && s.app) || document;
    root.querySelectorAll('#sdHeads .head[data-row], #sdArrInner .card[data-row]').forEach(function (rowEl) {
      var key = rowEl.getAttribute('data-row');
      if (!key || key === 'master') return;
      var r = findRowByKey(key);
      if (!r || !r.tr) return;
      var host = rowEl.querySelector('.r1') || rowEl.querySelector('.chead');
      if (!host || host.querySelector('.smfx-arrbtn')) return;
      var btn = el('button', {
        type: 'button',
        class: 'smfx-arrbtn' + (isTrackActive(r.tr) ? ' smfx-active' : ''),
        'data-smfx-row': key,
        'aria-label': 'Open FX Rack for ' + (r.name || 'Track')
      });
      btn.appendChild(el('span', { class: 'smfx-dot', 'aria-hidden': 'true' }));
      btn.appendChild(el('span', { class: 'smfx-lbl' }, badgeText(r.tr)));
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var curRow = findRowByKey(key) || r;
        openForTrack(curRow.tr, key, curRow.name, curRow.color);
      });
      host.appendChild(btn);
    });
  }

  function wireHooks() {
    injectStyle();
    var s = SD();
    if (s && !s.__smfxHooked) {
      s.__smfxHooked = true;
      if (typeof s.renderMixer === 'function') {
        var origRM = s.renderMixer;
        s.renderMixer = function () {
          var res = origRM.apply(this, arguments);
          try { seatMixerButtons(); } catch (e) {}
          return res;
        };
      }
      if (typeof s.renderArrange === 'function') {
        var origRA = s.renderArrange;
        s.renderArrange = function () {
          var res = origRA.apply(this, arguments);
          try { seatArrangerButtons(); } catch (e) {}
          return res;
        };
      }
    }
    seatMixerButtons();
    seatArrangerButtons();

    // Update BPM-synced delay & autofilter when project tempo changes
    var tempoEl = document.getElementById('tempo');
    if (tempoEl && !tempoEl.__smfxTempo) {
      tempoEl.__smfxTempo = true;
      tempoEl.addEventListener('input', function () {
        var L = lab();
        var trs = L && typeof L.getTracks === 'function' ? L.getTracks() : [];
        (trs || []).forEach(function (t) {
          if (t && t.mfx) {
            var r = liveRackFor(t);
            if (r) applyRackState(r, t.mfx);
          }
        });
        if (ui.open && ui.els.bpmPill) ui.els.bpmPill.textContent = Math.round(getTempo()) + ' BPM';
      });
    }
  }

  /* ======================== OFFLINE DSP VERIFICATION HELPER ======================== */
  function renderFilterTestSpectrum(filterCfg) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC) return Promise.resolve(null);
    var sr = 44100, len = Math.floor(sr * 0.25);
    var off = new OC(1, len, sr);
    var st = defaultState();
    if (filterCfg) {
      st.filter.on = true;
      for (var k in filterCfg) st.filter[k] = filterCfg[k];
    }
    var rack = buildTrackRack(off, off.destination, st);
    // Feed deterministic broadband sawtooth+harmonics (low 120Hz + high 4200Hz)
    var oscLo = off.createOscillator(); oscLo.type = 'sine'; oscLo.frequency.value = 120;
    var oscHi = off.createOscillator(); oscHi.type = 'sine'; oscHi.frequency.value = 4200;
    var gLo = off.createGain(); gLo.gain.value = 0.4;
    var gHi = off.createGain(); gHi.gain.value = 0.4;
    oscLo.connect(gLo); gLo.connect(rack.input);
    oscHi.connect(gHi); gHi.connect(rack.input);
    oscLo.start(0); oscHi.start(0);
    oscLo.stop(0.24); oscHi.stop(0.24);
    return off.startRendering().then(function (buf) {
      var d = buf.getChannelData(0);
      // Compute Goertzel energy at 120 Hz and 4200 Hz on steady-state window [2048..10240]
      function toneMag(hz) {
        var re = 0, im = 0, n = 4096, start = 2048;
        var w = (2 * Math.PI * hz) / sr;
        for (var i = 0; i < n; i++) {
          var s = d[start + i] || 0;
          re += s * Math.cos(w * i);
          im += s * Math.sin(w * i);
        }
        return Math.sqrt(re * re + im * im) / n;
      }
      var rms = 0;
      for (var j = 2048; j < 6144; j++) rms += d[j] * d[j];
      rms = Math.sqrt(rms / 4096);
      return { rms: rms, low120: toneMag(120), high4200: toneMag(4200) };
    });
  }

  /* ======================== BOOT & PUBLIC API ======================== */
  function init() {
    wireHooks();
    setTimeout(wireHooks, 350);
    setTimeout(wireHooks, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.sparkMixerFxRackV1 = {
    version: '1.0.0',
    FILTER_TYPES: FILTER_TYPES,
    PRESETS: PRESETS,
    VOWELS: VOWELS,
    openForTrack: openForTrack,
    openForRowKey: function (key) {
      var r = findRowByKey(key);
      return r && r.tr ? openForTrack(r.tr, key, r.name, r.color) : false;
    },
    close: closeWindow,
    isOpen: function () { return ui.open; },
    getCurrentRowKey: function () { return ui.rowKey; },
    getState: function (owner) { return stateOf(owner, true); },
    setState: function (owner, patch) {
      if (!owner) return false;
      var st = stateOf(owner, true);
      if (patch && typeof patch === 'object') {
        if (patch.bypass !== undefined) st.bypass = !!patch.bypass;
        ['filter', 'eq', 'comp', 'reverb', 'delay', 'color'].forEach(function (k) {
          if (patch[k] && typeof patch[k] === 'object') {
            for (var p in patch[k]) st[k][p] = patch[k][p];
          }
        });
      }
      syncLiveRack(owner);
      scheduleSave();
      if (ui.owner === owner) refreshUi();
      updateAllStripBadges();
      return true;
    },
    applyPreset: applyPreset,
    resetTrack: resetTrack,
    seatButtons: function () { seatMixerButtons(); seatArrangerButtons(); updateAllStripBadges(); },
    renderFilterTestSpectrum: renderFilterTestSpectrum
  };
})();
