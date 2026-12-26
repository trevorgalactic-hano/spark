/* SPARK PROFESSIONAL · PER-INSTRUMENT EDIT SOUND & FX GUI · spark-inst-sound-fx-v1.js · Dec 25, 2026
   Pro-DAW hardware-inspired per-instrument Sound & FX graphic user interface for EVERY instrument:
   - 7 tailored hardware faceplates (Piano & Keys, Guitars & Plucked, Bass & Sub, Drums & Percussion,
     Strings/Brass/Orchestral Winds, Synthesizers & Pads, Vocals/Choir & FX)
   - Real Web Audio DSP per instrument (live Keyboard, Chords, Drums, Guitar, Synth Banks, Arranger, Offline WAV):
     * Module 1: Tone EQ & Filter (Low/Mid/High EQ + LP Cutoff & Resonance Q + live SVG frequency response curve)
     * Module 2: Character & Dynamics (Soft-clipping Drive/Warmth, Punch/Comp, Stereo Width)
     * Module 3: Time & Space FX (Dual-LFO Chorus, BPM-Synced Delay, 4-Space Algorithmic Convolver Reverb)
   - Tactile SVG rotary knobs (mouse + iPhone touch drag, double-tap reset, keyboard arrows, >=44px hit targets)
   - Live Output Waveform & Stereo Level Meter canvas (respects prefers-reduced-motion)
   - 6 1-Tap Studio FX Presets + instrument-aware musical Audition + Reset FX + per-instrument persistence
   Self-contained, zero network, zero tracking. */
(function () {
  'use strict';
  if (window.sparkInstSoundFxV1 && window.sparkInstSoundFxV1.version) return;

  var VERSION = '1.0.0';
  var STORAGE_KEY = 'spark_inst_sound_fx_v1';
  var REDUCED_MOTION = false;
  try { REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { var n = +v; return isFinite(n) ? n : d; }
  function lab() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }

  /* ======================== 1. INSTRUMENT FAMILY THEMES (7 HARDWARE FACEPLATES) ======================== */
  var THEMES = {
    piano: {
      id: 'piano',
      familyName: 'Piano & Keys',
      badge: 'ACOUSTIC KEYS CONSOLE · MK-IV',
      chassisBg: 'linear-gradient(180deg,#1a1410 0%,#100c09 55%,#0b0806 100%)',
      headerBg: 'linear-gradient(180deg,rgba(42,31,20,.96),rgba(20,15,10,.96))',
      panelBg: 'linear-gradient(180deg,rgba(31,24,18,.94),rgba(17,13,9,.96))',
      border: 'rgba(212,175,55,.46)',
      panelBorder: 'rgba(212,175,55,.26)',
      accent: '#E8C55A',
      accent2: '#FFF3D1',
      accentRgb: '232,197,90',
      glow: 'rgba(232,197,90,.28)',
      ledOn: '#FFE89E',
      knobCap: '#2a2118',
      motif: 'keys'
    },
    guitar: {
      id: 'guitar',
      familyName: 'Guitars & Plucked',
      badge: 'BOUTIQUE AMP & PEDALBOARD · TUBE-DRIVE',
      chassisBg: 'linear-gradient(180deg,#1c130d 0%,#120c08 55%,#0b0705 100%)',
      headerBg: 'linear-gradient(180deg,rgba(48,29,16,.96),rgba(24,15,9,.96))',
      panelBg: 'linear-gradient(180deg,rgba(36,22,14,.94),rgba(19,12,8,.96))',
      border: 'rgba(224,123,57,.54)',
      panelBorder: 'rgba(245,158,11,.3)',
      accent: '#F59E0B',
      accent2: '#FDBA74',
      accentRgb: '245,158,11',
      glow: 'rgba(245,158,11,.3)',
      ledOn: '#FFB84D',
      knobCap: '#2d1c12',
      motif: 'amp'
    },
    bass: {
      id: 'bass',
      familyName: 'Bass & Sub',
      badge: 'SUB-CABINET BASS RIG · LOW-END PRO',
      chassisBg: 'linear-gradient(180deg,#180c10 0%,#10070a 55%,#090406 100%)',
      headerBg: 'linear-gradient(180deg,rgba(46,16,26,.96),rgba(22,8,13,.96))',
      panelBg: 'linear-gradient(180deg,rgba(34,13,20,.94),rgba(17,7,11,.96))',
      border: 'rgba(244,63,94,.52)',
      panelBorder: 'rgba(251,146,60,.28)',
      accent: '#F43F5E',
      accent2: '#FB923C',
      accentRgb: '244,63,94',
      glow: 'rgba(244,63,94,.3)',
      ledOn: '#FF5C77',
      knobCap: '#2a1219',
      motif: 'sub'
    },
    drums: {
      id: 'drums',
      familyName: 'Drums & Percussion',
      badge: 'ANALOG DRUM BUS CONSOLE · TRANSIENT PRO',
      chassisBg: 'linear-gradient(180deg,#171a21 0%,#0f1217 55%,#090b0f 100%)',
      headerBg: 'linear-gradient(180deg,rgba(36,40,50,.96),rgba(18,21,28,.96))',
      panelBg: 'linear-gradient(180deg,rgba(28,31,40,.94),rgba(16,18,24,.96))',
      border: 'rgba(249,115,22,.54)',
      panelBorder: 'rgba(251,191,36,.28)',
      accent: '#F97316',
      accent2: '#FBBF24',
      accentRgb: '249,115,22',
      glow: 'rgba(249,115,22,.32)',
      ledOn: '#FF8A2B',
      knobCap: '#232833',
      motif: 'drums'
    },
    orchestral: {
      id: 'orchestral',
      familyName: 'Strings, Brass & Winds',
      badge: 'CONCERT HALL ACOUSTIC RACK · SYMPHONY',
      chassisBg: 'linear-gradient(180deg,#151228 0%,#0d0b1a 55%,#080611 100%)',
      headerBg: 'linear-gradient(180deg,rgba(36,28,62,.96),rgba(18,14,34,.96))',
      panelBg: 'linear-gradient(180deg,rgba(26,21,46,.94),rgba(14,11,26,.96))',
      border: 'rgba(230,199,122,.48)',
      panelBorder: 'rgba(192,160,255,.26)',
      accent: '#E6C77A',
      accent2: '#C4B5FD',
      accentRgb: '230,199,122',
      glow: 'rgba(230,199,122,.26)',
      ledOn: '#F3DC9B',
      knobCap: '#231d3b',
      motif: 'hall'
    },
    synth: {
      id: 'synth',
      familyName: 'Synthesizers & Pads',
      badge: 'COSMIC MODULAR SYNTH-FX · QUANTUM RACK',
      chassisBg: 'linear-gradient(180deg,#0d152e 0%,#080d1f 55%,#050814 100%)',
      headerBg: 'linear-gradient(180deg,rgba(19,32,68,.96),rgba(10,17,38,.96))',
      panelBg: 'linear-gradient(180deg,rgba(15,24,52,.94),rgba(9,14,32,.96))',
      border: 'rgba(56,232,255,.52)',
      panelBorder: 'rgba(168,85,247,.32)',
      accent: '#38E8FF',
      accent2: '#C084FC',
      accentRgb: '56,232,255',
      glow: 'rgba(56,232,255,.32)',
      ledOn: '#5CEEFF',
      knobCap: '#162447',
      motif: 'synth'
    },
    vocal: {
      id: 'vocal',
      familyName: 'Vocals, Choir & FX',
      badge: 'BROADCAST VOCAL STUDIO STRIP · AIR PRO',
      chassisBg: 'linear-gradient(180deg,#0f1b24 0%,#091218 55%,#060b10 100%)',
      headerBg: 'linear-gradient(180deg,rgba(20,42,54,.96),rgba(10,22,30,.96))',
      panelBg: 'linear-gradient(180deg,rgba(15,32,42,.94),rgba(9,19,26,.96))',
      border: 'rgba(16,185,129,.52)',
      panelBorder: 'rgba(56,189,248,.3)',
      accent: '#10B981',
      accent2: '#38BDF8',
      accentRgb: '16,185,129',
      glow: 'rgba(16,185,129,.3)',
      ledOn: '#34D399',
      knobCap: '#142b36',
      motif: 'vocal'
    }
  };

  function classifyInstrument(kind, name) {
    if (kind === 'kit') return 'drums';
    var n = String(name || '').toLowerCase().trim();
    if (!n) return 'synth';
    /* Vocal / Choir first so "Angelic Choir Pad" or "Bell Choir" gets vocal or synth cleanly */
    if (/vocal|voice|choir|vox|soprano|alto|tenor|chant|breath|aah|ooh/.test(n)) {
      if (/pad/.test(n) && /nebula|cosmic|angelic/.test(n)) return 'synth';
      return 'vocal';
    }
    /* Bass & Sub */
    if (/bass|sub|808|reese|303|moog|contrabass|tuba/.test(n) && !/future bass/.test(n)) return 'bass';
    /* Drums & Percussion */
    if (/drum|kit|kick|snare|hat|perc|timbale|conga|bongo|taiko|dsm|909/.test(n)) return 'drums';
    /* Guitars & Plucked */
    if (/guitar|telecaster|pedal steel|banjo|mandolin|dreadnought|nylon|strum|sitar|koto|lute|ukulele|harp|kalimba|pluck/.test(n)) {
      if (/silk pluck|dream harp|ice harp/.test(n)) return 'synth';
      return 'guitar';
    }
    /* Piano & Keys */
    if (/piano|grand|upright|rhodes|wurli|clav|organ|celesta|harpsichord|honky|felt|accordion|harmonium|ep|keys/.test(n)) {
      if (/velvet poly keys|nostalgia keys|dx crystal|glass organ|electric clav|wobbly rhodes|dreamy chorus ep/.test(n)) {
        /* Still check if it's from our synth banks vs classic keys */
        if (window.sparkSynthBanksV1 && window.sparkSynthBanksV1.byName && window.sparkSynthBanksV1.byName[name]) return 'synth';
      }
      return 'piano';
    }
    /* Strings, Brass & Orchestral Winds */
    if (/string|violin|viola|cello|fiddle|orchestra|symphony|ensemble|brass|trumpet|horn|trombone|sax|flute|clarinet|oboe|bassoon|piccolo|wind|recorder|mellotron/.test(n)) {
      if (window.sparkSynthBanksV1 && window.sparkSynthBanksV1.byName && window.sparkSynthBanksV1.byName[name]) return 'synth';
      return 'orchestral';
    }
    /* Synthesizers & Pads */
    if (window.sparkSynthBanksV1 && window.sparkSynthBanksV1.byName && window.sparkSynthBanksV1.byName[name]) return 'synth';
    if (/synth|pad|lead|saw|arp|nova|hypersaw|nebula|prism|gravity|lofi|lo-fi|cassette|aurora|cosmic|shimmer|drone|trance|future|neon|stab|sparky|galaxy|pulsar|orbit/.test(n)) return 'synth';
    if (/bell|marimba|xylo|vibe|glock|chime|mallet/.test(n)) return 'drums';
    return 'piano';
  }

  function themeFor(kind, name) {
    return THEMES[classifyInstrument(kind, name)] || THEMES.synth;
  }

  /* ======================== 2. PER-INSTRUMENT STATE & 1-TAP PRESETS ======================== */
  function defaultState() {
    return {
      eqOn: true,
      eqLow: 0,
      eqMid: 0,
      eqHigh: 0,
      cutoff: 18000,
      res: 0.7,
      charOn: true,
      drive: 0,
      punch: 0,
      width: 50,
      spaceOn: true,
      chorus: 0,
      delayMix: 0,
      delaySync: '1/4',
      reverbMix: 0,
      reverbSpace: 'hall',
      preset: 'Custom'
    };
  }

  var PRESETS = [
    {
      id: 'studio-clean',
      name: 'Studio Clean',
      state: {
        eqOn: true, eqLow: 1.0, eqMid: 0.5, eqHigh: 2.0, cutoff: 18000, res: 0.7,
        charOn: true, drive: 6, punch: 25, width: 58,
        spaceOn: true, chorus: 0, delayMix: 0, delaySync: '1/4', reverbMix: 14, reverbSpace: 'room'
      }
    },
    {
      id: 'warm-analog',
      name: 'Warm Analog',
      state: {
        eqOn: true, eqLow: 3.5, eqMid: 1.2, eqHigh: -1.5, cutoff: 7800, res: 1.2,
        charOn: true, drive: 34, punch: 42, width: 62,
        spaceOn: true, chorus: 18, delayMix: 14, delaySync: '1/4', reverbMix: 22, reverbSpace: 'plate'
      }
    },
    {
      id: 'cosmic-hall',
      name: 'Cosmic Hall',
      state: {
        eqOn: true, eqLow: 1.5, eqMid: -1.0, eqHigh: 3.8, cutoff: 14500, res: 1.8,
        charOn: true, drive: 12, punch: 22, width: 92,
        spaceOn: true, chorus: 42, delayMix: 34, delaySync: '3/8', reverbMix: 62, reverbSpace: 'cosmic'
      }
    },
    {
      id: 'wide-chorus',
      name: 'Wide Chorus',
      state: {
        eqOn: true, eqLow: 0.8, eqMid: 1.5, eqHigh: 3.2, cutoff: 15500, res: 1.0,
        charOn: true, drive: 10, punch: 30, width: 96,
        spaceOn: true, chorus: 72, delayMix: 18, delaySync: '1/8', reverbMix: 28, reverbSpace: 'plate'
      }
    },
    {
      id: 'crunch-drive',
      name: 'Crunch Drive',
      state: {
        eqOn: true, eqLow: 4.0, eqMid: 3.5, eqHigh: 1.8, cutoff: 6400, res: 2.6,
        charOn: true, drive: 82, punch: 68, width: 64,
        spaceOn: true, chorus: 12, delayMix: 20, delaySync: '1/8', reverbMix: 18, reverbSpace: 'room'
      }
    },
    {
      id: 'lofi-tape',
      name: 'Lo-Fi Tape',
      state: {
        eqOn: true, eqLow: 2.8, eqMid: 2.4, eqHigh: -6.5, cutoff: 3200, res: 2.2,
        charOn: true, drive: 48, punch: 52, width: 42,
        spaceOn: true, chorus: 56, delayMix: 26, delaySync: '3/8', reverbMix: 36, reverbSpace: 'hall'
      }
    }
  ];

  var STORE = {};
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') STORE = parsed;
    }
  } catch (e) {}

  function normalizeState(s) {
    var d = defaultState();
    if (!s || typeof s !== 'object') return d;
    d.eqOn = s.eqOn !== false;
    d.eqLow = clamp(num(s.eqLow, 0), -12, 12);
    d.eqMid = clamp(num(s.eqMid, 0), -12, 12);
    d.eqHigh = clamp(num(s.eqHigh, 0), -12, 12);
    d.cutoff = clamp(num(s.cutoff, 18000), 120, 18000);
    d.res = clamp(num(s.res, 0.7), 0.5, 14);
    d.charOn = s.charOn !== false;
    d.drive = clamp(num(s.drive, 0), 0, 100);
    d.punch = clamp(num(s.punch, 0), 0, 100);
    d.width = clamp(num(s.width, 50), 0, 100);
    d.spaceOn = s.spaceOn !== false;
    d.chorus = clamp(num(s.chorus, 0), 0, 100);
    d.delayMix = clamp(num(s.delayMix, 0), 0, 100);
    d.delaySync = (s.delaySync === '1/8' || s.delaySync === '1/4' || s.delaySync === '3/8' || s.delaySync === '1/2') ? s.delaySync : '1/4';
    d.reverbMix = clamp(num(s.reverbMix, 0), 0, 100);
    d.reverbSpace = (s.reverbSpace === 'room' || s.reverbSpace === 'plate' || s.reverbSpace === 'hall' || s.reverbSpace === 'cosmic') ? s.reverbSpace : 'hall';
    d.preset = typeof s.preset === 'string' ? s.preset : 'Custom';
    return d;
  }

  function instKey(kind, name) {
    return (kind === 'kit' ? 'kit' : 'voice') + '::' + String(name || 'Star Lead').trim();
  }

  function getState(kind, name) {
    var k = instKey(kind, name);
    if (!STORE[k]) STORE[k] = defaultState();
    else STORE[k] = normalizeState(STORE[k]);
    return STORE[k];
  }

  function isModified(st) {
    if (!st) return false;
    if (st.eqOn && (Math.abs(st.eqLow) > 0.05 || Math.abs(st.eqMid) > 0.05 || Math.abs(st.eqHigh) > 0.05 || st.cutoff < 17600 || st.res > 0.85)) return true;
    if (st.charOn && (st.drive > 0.5 || st.punch > 0.5 || Math.abs(st.width - 50) > 1)) return true;
    if (st.spaceOn && (st.chorus > 0.5 || st.delayMix > 0.5 || st.reverbMix > 0.5)) return true;
    return false;
  }

  var saveTimer = null;
  function persistStore() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(STORE)); } catch (e) {}
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        var L = lab();
        if (L && typeof L.getTracks === 'function') {
          var trs = L.getTracks() || [];
          trs.forEach(function (tr) {
            if (!tr) return;
            var k = tr.drums ? instKey('kit', tr.drums) : (tr.inst ? instKey('voice', tr.inst) : null);
            if (k && STORE[k]) tr.instFx = STORE[k];
          });
        }
        if (L && typeof L.saveProj === 'function') L.saveProj();
      } catch (e) {}
    }, 250);
  }

  /* ======================== 3. ACTIVE INSTRUMENT DISCOVERY ======================== */
  function getActiveInstrument() {
    try {
      if (window.SparkKeys && typeof window.SparkKeys.getInstrument === 'function') {
        var gi = window.SparkKeys.getInstrument();
        if (gi && gi.name) return { kind: gi.kind === 'kit' ? 'kit' : 'voice', name: gi.name };
      }
    } catch (e) {}
    var pv = $('playVoice');
    if (pv && pv.value) return { kind: 'voice', name: pv.value };
    return { kind: 'voice', name: 'Star Lead' };
  }

  function listAllInstruments() {
    var voices = [];
    var seenV = {};
    var pv = $('playVoice');
    if (pv && pv.options) {
      for (var i = 0; i < pv.options.length; i++) {
        var vn = pv.options[i].value || pv.options[i].textContent;
        if (vn && !seenV[vn]) { seenV[vn] = true; voices.push({ kind: 'voice', name: vn }); }
      }
    }
    if (!voices.length) voices.push({ kind: 'voice', name: 'Star Lead' });

    var kits = [];
    var seenK = {};
    var kitSel = document.querySelector('.sp176-kitSel');
    if (kitSel && kitSel.options) {
      for (var j = 0; j < kitSel.options.length; j++) {
        var kn = kitSel.options[j].value || kitSel.options[j].textContent;
        if (kn && !seenK[kn]) { seenK[kn] = true; kits.push({ kind: 'kit', name: kn }); }
      }
    }
    if (!kits.length) {
      var btns = document.querySelectorAll('[data-spk4-kind="kit"]');
      for (var k = 0; k < btns.length; k++) {
        var nm = btns[k].getAttribute('data-spk4-name');
        if (nm && !seenK[nm]) { seenK[nm] = true; kits.push({ kind: 'kit', name: nm }); }
      }
    }
    if (!kits.length) kits.push({ kind: 'kit', name: 'DSM-1 Classic' });
    return voices.concat(kits);
  }

  function selectSparkInstrument(kind, name) {
    try {
      if (window.SparkKeys && typeof window.SparkKeys.selectInstrument === 'function') {
        window.SparkKeys.selectInstrument(kind, name);
        return;
      }
    } catch (e) {}
    if (kind === 'voice') {
      var pv = $('playVoice');
      if (pv) {
        pv.value = name;
        try { pv.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
      }
    } else {
      var L = lab();
      if (L && typeof L.setDrumKit === 'function') L.setDrumKit(name);
    }
  }

  function currentBpm() {
    var el = $('sdTempo');
    if (el && +el.value >= 40 && +el.value <= 260) return +el.value;
    try {
      var L = lab();
      if (L && typeof L.bpm === 'function') {
        var b = +L.bpm();
        if (b >= 40 && b <= 260) return b;
      }
    } catch (e) {}
    return 120;
  }

  function syncToSeconds(sync, bpm) {
    var beat = 60 / clamp(bpm || 120, 40, 260);
    if (sync === '1/8') return beat * 0.5;
    if (sync === '3/8') return beat * 0.75;
    if (sync === '1/2') return beat * 2.0;
    return beat; // 1/4
  }

  /* ======================== 4. REAL WEB AUDIO DSP CHAIN (LIVE + OFFLINE) ======================== */
  function isOfflineCtx(ctx) {
    try { return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; } catch (e) { return false; }
  }

  var IR_CACHE = new WeakMap();
  function getReverbIR(ctx, space) {
    var map = IR_CACHE.get(ctx);
    if (!map) { map = {}; IR_CACHE.set(ctx, map); }
    if (map[space]) return map[space];
    var sr = ctx.sampleRate || 44100;
    var dur = space === 'room' ? 0.65 : (space === 'plate' ? 1.35 : (space === 'cosmic' ? 4.0 : 2.3));
    var decay = space === 'room' ? 3.8 : (space === 'plate' ? 2.6 : (space === 'cosmic' ? 1.55 : 2.2));
    var damp = space === 'room' ? 0.42 : (space === 'plate' ? 0.25 : (space === 'cosmic' ? 0.16 : 0.32));
    var len = Math.max(1024, Math.floor(sr * dur));
    var buf = ctx.createBuffer(2, len, sr);
    var seed = space === 'room' ? 101 : (space === 'plate' ? 202 : (space === 'cosmic' ? 404 : 303));
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    }
    for (var ch = 0; ch < 2; ch++) {
      var data = buf.getChannelData(ch);
      var lp = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var env = Math.pow(1 - t, decay);
        var white = rnd();
        lp = lp + (1 - damp) * (white - lp);
        var early = (i < sr * 0.045 && i % (ch === 0 ? 197 : 241) === 0) ? 0.55 : 0;
        data[i] = (lp * env * 0.65) + early * env;
      }
    }
    map[space] = buf;
    return buf;
  }

  function makeDriveCurve(amount) {
    var k = 1 + (clamp(amount, 0, 100) / 100) * 42;
    var n = 1024;
    var curve = new Float32Array(n);
    var norm = Math.tanh(k * 0.5) || 1;
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(k * 0.5 * x) / norm;
    }
    return curve;
  }

  var ACTIVE_CHAINS = [];
  var CHAIN_MAP = new WeakMap();

  function buildInstFxChain(ctx, destNode, st) {
    var input = ctx.createGain();
    var output = ctx.createGain();

    /* --- Stage 1: Tone EQ & Filter --- */
    var eqIn = ctx.createGain();
    var eqOut = ctx.createGain();
    var eqDry = ctx.createGain();
    var eqWet = ctx.createGain();
    var eqLow = ctx.createBiquadFilter(); eqLow.type = 'lowshelf'; eqLow.frequency.value = 140;
    var eqMid = ctx.createBiquadFilter(); eqMid.type = 'peaking'; eqMid.frequency.value = 1100; eqMid.Q.value = 1.0;
    var eqHigh = ctx.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 6500;
    var lpFlt = ctx.createBiquadFilter(); lpFlt.type = 'lowpass'; lpFlt.frequency.value = 18000; lpFlt.Q.value = 0.7;

    input.connect(eqIn);
    eqIn.connect(eqDry); eqDry.connect(eqOut);
    eqIn.connect(eqLow); eqLow.connect(eqMid); eqMid.connect(eqHigh); eqHigh.connect(lpFlt); lpFlt.connect(eqWet); eqWet.connect(eqOut);

    /* --- Stage 2: Character & Dynamics (Drive, Punch/Comp, Stereo Width) --- */
    var chIn = ctx.createGain();
    var chOut = ctx.createGain();
    var chDry = ctx.createGain();
    var chWet = ctx.createGain();
    eqOut.connect(chIn);
    chIn.connect(chDry); chDry.connect(chOut);

    /* Soft-clipping Drive with wet/dry blend */
    var drvDry = ctx.createGain();
    var drvPre = ctx.createGain();
    var drvShaper = ctx.createWaveShaper();
    drvShaper.oversample = '2x';
    var drvWet = ctx.createGain();
    var drvSum = ctx.createGain();
    chIn.connect(drvDry); drvDry.connect(drvSum);
    chIn.connect(drvPre); drvPre.connect(drvShaper); drvShaper.connect(drvWet); drvWet.connect(drvSum);

    /* Punch / DynamicsCompressor */
    var comp = ctx.createDynamicsCompressor();
    var compMakeup = ctx.createGain();
    drvSum.connect(comp);
    comp.connect(compMakeup);

    /* Stereo Width (dry + Haas stereo spread side path) */
    var wDry = ctx.createGain();
    var wSideL = ctx.createDelay(0.05); wSideL.delayTime.value = 0.009;
    var wSideR = ctx.createDelay(0.05); wSideR.delayTime.value = 0.015;
    var wGainL = ctx.createGain();
    var wGainR = ctx.createGain();
    var wMerger = ctx.createChannelMerger(2);
    var wSum = ctx.createGain();
    compMakeup.connect(wDry); wDry.connect(wSum);
    compMakeup.connect(wSideL); wSideL.connect(wGainL); wGainL.connect(wMerger, 0, 0);
    compMakeup.connect(wSideR); wSideR.connect(wGainR); wGainR.connect(wMerger, 0, 1);
    wMerger.connect(wSum);
    wSum.connect(chWet); chWet.connect(chOut);

    /* --- Stage 3: Time & Space FX (Chorus, BPM Delay, Algorithmic Reverb) --- */
    var spIn = ctx.createGain();
    var spOut = ctx.createGain();
    var spDry = ctx.createGain();
    var spWet = ctx.createGain();
    chOut.connect(spIn);
    spIn.connect(spDry); spDry.connect(spOut);

    /* Direct pass inside space stage + parallel sends */
    var spDirect = ctx.createGain();
    spIn.connect(spDirect); spDirect.connect(spWet);

    /* Chorus (dual LFO modulated delay) */
    var choDel1 = ctx.createDelay(0.08); choDel1.delayTime.value = 0.016;
    var choDel2 = ctx.createDelay(0.08); choDel2.delayTime.value = 0.023;
    var choWet = ctx.createGain();
    var choLfo1 = ctx.createOscillator(); choLfo1.type = 'sine'; choLfo1.frequency.value = 0.45;
    var choLfo2 = ctx.createOscillator(); choLfo2.type = 'sine'; choLfo2.frequency.value = 0.63;
    var choDep1 = ctx.createGain(); choDep1.gain.value = 0.004;
    var choDep2 = ctx.createGain(); choDep2.gain.value = 0.005;
    choLfo1.connect(choDep1); choDep1.connect(choDel1.delayTime);
    choLfo2.connect(choDep2); choDep2.connect(choDel2.delayTime);
    try { choLfo1.start(0); choLfo2.start(0); } catch (e) {}
    spIn.connect(choDel1); choDel1.connect(choWet);
    spIn.connect(choDel2); choDel2.connect(choWet);
    choWet.connect(spWet);

    /* BPM-Synced Delay */
    var delNode = ctx.createDelay(2.2);
    var delFb = ctx.createGain(); delFb.gain.value = 0.36;
    var delDamp = ctx.createBiquadFilter(); delDamp.type = 'lowpass'; delDamp.frequency.value = 4200;
    var delWet = ctx.createGain();
    spIn.connect(delNode);
    delNode.connect(delDamp);
    delDamp.connect(delFb);
    delFb.connect(delNode);
    delDamp.connect(delWet);
    delWet.connect(spWet);

    /* Algorithmic Convolver Reverb */
    var revConv = ctx.createConvolver();
    var revWet = ctx.createGain();
    revConv.buffer = getReverbIR(ctx, (st && st.reverbSpace) || 'hall');
    spIn.connect(revConv);
    revConv.connect(revWet);
    revWet.connect(spWet);

    spWet.connect(spOut);
    spOut.connect(output);
    output.connect(destNode);

    /* Live Output Analyser for Waveform + Stereo Level Meter */
    var analyser = null;
    if (!isOfflineCtx(ctx)) {
      try {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.78;
        output.connect(analyser);
      } catch (e) {}
    }

    var chain = {
      ctx: ctx,
      dest: destNode,
      input: input,
      output: output,
      analyser: analyser,
      lastKey: null,
      lastReverbSpace: (st && st.reverbSpace) || 'hall',
      lastDrive: -1,
      nodes: {
        eqDry: eqDry, eqWet: eqWet, eqLow: eqLow, eqMid: eqMid, eqHigh: eqHigh, lpFlt: lpFlt,
        chDry: chDry, chWet: chWet, drvDry: drvDry, drvPre: drvPre, drvShaper: drvShaper, drvWet: drvWet,
        comp: comp, compMakeup: compMakeup, wDry: wDry, wGainL: wGainL, wGainR: wGainR,
        spDry: spDry, spWet: spWet, choWet: choWet, choDep1: choDep1, choDep2: choDep2,
        delNode: delNode, delFb: delFb, delWet: delWet, revConv: revConv, revWet: revWet
      }
    };

    applyChainState(chain, st || defaultState());
    if (!isOfflineCtx(ctx)) {
      ACTIVE_CHAINS.push(chain);
      if (ACTIVE_CHAINS.length > 24) ACTIVE_CHAINS.shift();
    }
    return chain;
  }

  function setParam(param, val, ctx) {
    try {
      var t = ctx.currentTime || 0;
      if (isOfflineCtx(ctx)) {
        param.setValueAtTime(val, t);
      } else {
        param.setTargetAtTime(val, t, 0.015);
      }
    } catch (e) {
      try { param.value = val; } catch (e2) {}
    }
  }

  function applyChainState(chain, st) {
    if (!chain || !st) return;
    var n = chain.nodes;
    var ctx = chain.ctx;

    /* 1. Tone EQ & Filter */
    var eqOn = st.eqOn !== false;
    setParam(n.eqDry.gain, eqOn ? 0 : 1, ctx);
    setParam(n.eqWet.gain, eqOn ? 1 : 0, ctx);
    setParam(n.eqLow.gain, clamp(st.eqLow, -12, 12), ctx);
    setParam(n.eqMid.gain, clamp(st.eqMid, -12, 12), ctx);
    setParam(n.eqHigh.gain, clamp(st.eqHigh, -12, 12), ctx);
    setParam(n.lpFlt.frequency, clamp(st.cutoff, 120, 18000), ctx);
    setParam(n.lpFlt.Q, clamp(st.res, 0.5, 14), ctx);

    /* 2. Character & Dynamics */
    var chOn = st.charOn !== false;
    setParam(n.chDry.gain, chOn ? 0 : 1, ctx);
    setParam(n.chWet.gain, chOn ? 1 : 0, ctx);
    var drv = clamp(st.drive, 0, 100) / 100;
    if (Math.abs(chain.lastDrive - st.drive) > 0.5) {
      try { n.drvShaper.curve = makeDriveCurve(st.drive); } catch (e) {}
      chain.lastDrive = st.drive;
    }
    setParam(n.drvDry.gain, 1 - drv * 0.72, ctx);
    setParam(n.drvPre.gain, 1 + drv * 3.8, ctx);
    setParam(n.drvWet.gain, drv * 0.82, ctx);

    var p = clamp(st.punch, 0, 100) / 100;
    setParam(n.comp.threshold, -6 - p * 26, ctx);
    setParam(n.comp.ratio, 1.2 + p * 8.5, ctx);
    setParam(n.comp.attack, 0.008, ctx);
    setParam(n.comp.release, 0.14 - p * 0.06, ctx);
    setParam(n.compMakeup.gain, 1 + p * 0.42, ctx);

    var wNorm = (clamp(st.width, 0, 100) - 50) / 50; // -1..+1
    var sideAmt = Math.max(0, wNorm) * 0.34;
    setParam(n.wDry.gain, wNorm < 0 ? (1 + wNorm * 0.15) : (1 - sideAmt * 0.18), ctx);
    setParam(n.wGainL.gain, sideAmt, ctx);
    setParam(n.wGainR.gain, -sideAmt, ctx);

    /* 3. Time & Space FX */
    var spOn = st.spaceOn !== false;
    setParam(n.spDry.gain, spOn ? 0 : 1, ctx);
    setParam(n.spWet.gain, spOn ? 1 : 0, ctx);

    var cho = clamp(st.chorus, 0, 100) / 100;
    setParam(n.choWet.gain, cho * 0.48, ctx);
    setParam(n.choDep1.gain, 0.002 + cho * 0.0045, ctx);
    setParam(n.choDep2.gain, 0.0025 + cho * 0.0055, ctx);

    var dMix = clamp(st.delayMix, 0, 100) / 100;
    var dSec = clamp(syncToSeconds(st.delaySync, currentBpm()), 0.05, 1.9);
    setParam(n.delNode.delayTime, dSec, ctx);
    setParam(n.delFb.gain, 0.24 + dMix * 0.32, ctx);
    setParam(n.delWet.gain, dMix * 0.56, ctx);

    var rMix = clamp(st.reverbMix, 0, 100) / 100;
    var rSpace = st.reverbSpace || 'hall';
    if (chain.lastReverbSpace !== rSpace) {
      try { n.revConv.buffer = getReverbIR(ctx, rSpace); } catch (e) {}
      chain.lastReverbSpace = rSpace;
    }
    setParam(n.revWet.gain, rMix * 0.85, ctx);
  }

  function resolveInstrumentForOwner(owner, isSong) {
    /* For song/arranger tracks with explicit inst/drums, use that track's instrument unless it's the live playing owner */
    var active = getActiveInstrument();
    if (!owner) return active;
    if (owner.spsLive) return active;
    if (!isSong) {
      var L = lab();
      var armedTr = null;
      try { armedTr = L && L.armTrack && L.armTrack(); } catch (e) {}
      var activeTr = null;
      try { activeTr = typeof window.__sparkActiveTrack === 'function' ? window.__sparkActiveTrack() : null; } catch (e) {}
      if (owner === armedTr || owner === activeTr) {
        return active;
      }
    }
    if (owner.drums) return { kind: 'kit', name: owner.drums };
    if (owner.inst) return { kind: 'voice', name: owner.inst };
    return active;
  }

  function getOrBuildInstChainInput(ctx, nextDest, owner, isSong) {
    if (!ctx || !nextDest) return nextDest;
    var inst = resolveInstrumentForOwner(owner, isSong);
    var st = getState(inst.kind, inst.name);
    var key = instKey(inst.kind, inst.name);
    var ownerObj = (owner && typeof owner === 'object') ? owner : (ctx);

    var byCtx = CHAIN_MAP.get(ownerObj);
    var chain = byCtx ? byCtx.get(ctx) : null;

    if (chain && chain.dest !== nextDest) {
      try { chain.output.disconnect(); } catch (e) {}
      try { chain.output.connect(nextDest); chain.dest = nextDest; } catch (e) { chain = null; }
      if (chain && chain.analyser) {
        try { chain.output.connect(chain.analyser); } catch (e) {}
      }
    }
    if (!chain) {
      chain = buildInstFxChain(ctx, nextDest, st);
      if (!byCtx) { byCtx = new WeakMap(); CHAIN_MAP.set(ownerObj, byCtx); }
      byCtx.set(ctx, chain);
      chain.ownerRef = ownerObj;
      chain.isSong = !!isSong;
    }
    chain.lastKey = key;
    applyChainState(chain, st);
    return chain.input;
  }

  function syncActiveChains() {
    var active = getActiveInstrument();
    var st = getState(active.kind, active.name);
    var key = instKey(active.kind, active.name);
    for (var i = 0; i < ACTIVE_CHAINS.length; i++) {
      var ch = ACTIVE_CHAINS[i];
      if (!ch || !ch.ctx) continue;
      if (!ch.isSong) {
        var rInst = resolveInstrumentForOwner(ch.ownerRef, false);
        var rKey = instKey(rInst.kind, rInst.name);
        if (rKey === key) {
          ch.lastKey = key;
          applyChainState(ch, st);
        }
      }
    }
  }

  function activeAnalyser() {
    for (var i = ACTIVE_CHAINS.length - 1; i >= 0; i--) {
      if (ACTIVE_CHAINS[i] && ACTIVE_CHAINS[i].analyser) return ACTIVE_CHAINS[i].analyser;
    }
    return null;
  }

  /* Hook cleanly into Spark's chainDest / songDest audio door without disturbing Mixer FX Rack */
  var hookInstalled = false;
  function installAudioHook() {
    if (hookInstalled) return;
    var prev = window.__sparkTrackFxDest;
    window.__sparkTrackFxDest = function (ctx, realChainInput, owner, isSong) {
      var nextDest = realChainInput;
      if (typeof prev === 'function') {
        try {
          var res = prev(ctx, realChainInput, owner, isSong);
          if (res) nextDest = res;
        } catch (e) {}
      }
      try {
        return getOrBuildInstChainInput(ctx, nextDest, owner, isSong);
      } catch (e) {
        return nextDest;
      }
    };
    hookInstalled = true;
  }

  /* ======================== 5. ANALYTICAL EQ + FILTER FREQUENCY RESPONSE ======================== */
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

  function combinedEqCurvePaths(st, W, H) {
    var pts = 96;
    var fMin = 20, fMax = 20000;
    var logMin = Math.log(fMin), logMax = Math.log(fMax);
    var lineD = '';
    var midY = H * 0.5;
    for (var i = 0; i <= pts; i++) {
      var u = i / pts;
      var f = Math.exp(logMin + u * (logMax - logMin));
      var db = 0;
      if (st.eqOn !== false) {
        db += biquadMagDb('lowshelf', f, 140, 0.707, st.eqLow, 44100);
        db += biquadMagDb('peaking', f, 1100, 1.0, st.eqMid, 44100);
        db += biquadMagDb('highshelf', f, 6500, 0.707, st.eqHigh, 44100);
        db += biquadMagDb('lowpass', f, st.cutoff, st.res, 0, 44100);
      }
      db = clamp(db, -18, 18);
      var x = (u * W).toFixed(1);
      var y = clamp(midY - (db / 18) * (H * 0.44), 4, H - 4).toFixed(1);
      lineD += (i === 0 ? 'M' : 'L') + x + ',' + y;
    }
    var areaD = lineD + ' L' + W + ',' + H + ' L0,' + H + ' Z';
    return { line: lineD, area: areaD };
  }

  /* ======================== 6. TACTILE SVG ROTARY KNOB COMPONENT ======================== */
  function polarToXY(cx, cy, r, deg) {
    var rad = (deg - 90) * Math.PI / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function describeArc(cx, cy, r, startDeg, endDeg) {
    var s = polarToXY(cx, cy, r, endDeg);
    var e = polarToXY(cx, cy, r, startDeg);
    var large = (endDeg - startDeg) <= 180 ? '0' : '1';
    return 'M ' + s.x.toFixed(2) + ' ' + s.y.toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 0 ' + e.x.toFixed(2) + ' ' + e.y.toFixed(2);
  }

  function createRotaryKnob(opts) {
    /* opts: { id, label, min, max, def, log, step, format, onChange } */
    var wrap = document.createElement('div');
    wrap.className = 'spifx-knob-wrap';

    var btn = document.createElement('div');
    btn.className = 'spifx-knob';
    btn.id = opts.id;
    btn.setAttribute('role', 'slider');
    btn.setAttribute('tabindex', '0');
    btn.setAttribute('aria-label', opts.label);
    btn.setAttribute('aria-valuemin', String(opts.min));
    btn.setAttribute('aria-valuemax', String(opts.max));

    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('class', 'spifx-knob-svg');
    svg.setAttribute('aria-hidden', 'true');

    var bgArc = document.createElementNS(svgNS, 'path');
    bgArc.setAttribute('d', describeArc(32, 32, 25, -135, 135));
    bgArc.setAttribute('class', 'spifx-knob-track');

    var valArc = document.createElementNS(svgNS, 'path');
    valArc.setAttribute('class', 'spifx-knob-arc');

    var capOuter = document.createElementNS(svgNS, 'circle');
    capOuter.setAttribute('cx', '32'); capOuter.setAttribute('cy', '32'); capOuter.setAttribute('r', '19');
    capOuter.setAttribute('class', 'spifx-knob-cap');

    var capInner = document.createElementNS(svgNS, 'circle');
    capInner.setAttribute('cx', '32'); capInner.setAttribute('cy', '32'); capInner.setAttribute('r', '14.5');
    capInner.setAttribute('class', 'spifx-knob-core');

    var pointer = document.createElementNS(svgNS, 'line');
    pointer.setAttribute('x1', '32'); pointer.setAttribute('y1', '32');
    pointer.setAttribute('x2', '32'); pointer.setAttribute('y2', '15');
    pointer.setAttribute('class', 'spifx-knob-ptr');

    svg.appendChild(bgArc);
    svg.appendChild(valArc);
    svg.appendChild(capOuter);
    svg.appendChild(capInner);
    svg.appendChild(pointer);
    btn.appendChild(svg);

    var lbl = document.createElement('span');
    lbl.className = 'spifx-knob-lbl';
    lbl.textContent = opts.label;

    var valEl = document.createElement('span');
    valEl.className = 'spifx-knob-val';

    wrap.appendChild(btn);
    wrap.appendChild(lbl);
    wrap.appendChild(valEl);

    var curVal = opts.def;

    function toNorm(v) {
      if (opts.log) {
        return clamp((Math.log(clamp(v, opts.min, opts.max)) - Math.log(opts.min)) / (Math.log(opts.max) - Math.log(opts.min)), 0, 1);
      }
      return clamp((v - opts.min) / (opts.max - opts.min), 0, 1);
    }

    function fromNorm(u) {
      u = clamp(u, 0, 1);
      if (opts.log) {
        return Math.exp(Math.log(opts.min) + u * (Math.log(opts.max) - Math.log(opts.min)));
      }
      return opts.min + u * (opts.max - opts.min);
    }

    function renderVal(v) {
      curVal = clamp(v, opts.min, opts.max);
      var u = toNorm(curVal);
      var deg = -135 + u * 270;
      var arcStart = opts.bipolar ? 0 : -135;
      var a0 = Math.min(arcStart, deg);
      var a1 = Math.max(arcStart, deg);
      if (Math.abs(a1 - a0) < 1) {
        valArc.setAttribute('d', '');
      } else {
        valArc.setAttribute('d', describeArc(32, 32, 25, a0, a1));
      }
      pointer.setAttribute('transform', 'rotate(' + deg.toFixed(1) + ' 32 32)');
      var txt = opts.format ? opts.format(curVal) : String(Math.round(curVal));
      valEl.textContent = txt;
      btn.setAttribute('aria-valuenow', String(Math.round(curVal * 100) / 100));
      btn.setAttribute('aria-valuetext', txt);
    }

    /* Pointer drag (smooth mouse + iPhone touch) */
    var dragging = false;
    var startY = 0;
    var startX = 0;
    var startNorm = 0;
    var lastTap = 0;

    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var now = Date.now();
      if (now - lastTap < 310) {
        lastTap = 0;
        renderVal(opts.def);
        if (opts.onChange) opts.onChange(curVal);
        return;
      }
      lastTap = now;
      dragging = true;
      startY = e.clientY;
      startX = e.clientX;
      startNorm = toNorm(curVal);
      btn.classList.add('spifx-dragging');
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    });

    btn.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      e.preventDefault();
      var dy = startY - e.clientY;
      var dx = (e.clientX - startX) * 0.35;
      var nextNorm = clamp(startNorm + (dy + dx) / 150, 0, 1);
      var nextVal = fromNorm(nextNorm);
      renderVal(nextVal);
      if (opts.onChange) opts.onChange(curVal);
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      btn.classList.remove('spifx-dragging');
      try { if (e && e.pointerId != null) btn.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    btn.addEventListener('pointerup', endDrag);
    btn.addEventListener('pointercancel', endDrag);

    btn.addEventListener('keydown', function (e) {
      var step = opts.step || ((opts.max - opts.min) / 24);
      var u = toNorm(curVal);
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
        e.preventDefault();
        renderVal(opts.log ? fromNorm(u + 0.04) : curVal + step);
        if (opts.onChange) opts.onChange(curVal);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
        e.preventDefault();
        renderVal(opts.log ? fromNorm(u - 0.04) : curVal - step);
        if (opts.onChange) opts.onChange(curVal);
      } else if (e.key === 'Home') {
        e.preventDefault();
        renderVal(opts.min);
        if (opts.onChange) opts.onChange(curVal);
      } else if (e.key === 'End') {
        e.preventDefault();
        renderVal(opts.max);
        if (opts.onChange) opts.onChange(curVal);
      }
    });

    renderVal(opts.def);
    return { wrap: wrap, btn: btn, set: renderVal, get: function () { return curVal; } };
  }

  /* ======================== 7. STYLES ======================== */
  var CSS = [
    /* Entry trigger buttons */
    '.spifx-trigger{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:6px!important;min-height:44px!important;min-width:44px!important;padding:0 13px!important;border-radius:10px!important;border:1.5px solid rgba(56,232,255,.55)!important;background:linear-gradient(180deg,rgba(18,36,72,.96),rgba(9,18,38,.96))!important;color:#dff8ff!important;font:800 13px/1 system-ui,-apple-system,sans-serif!important;letter-spacing:.02em!important;cursor:pointer!important;white-space:nowrap!important;touch-action:manipulation!important;-webkit-user-select:none!important;user-select:none!important;box-sizing:border-box!important}',
    '.spifx-trigger:hover{border-color:#38E8FF!important;color:#fff!important;box-shadow:0 0 14px rgba(56,232,255,.3)!important}',
    '.spifx-trigger.spifx-has-fx{border-color:#E8C55A!important;background:linear-gradient(180deg,rgba(212,175,55,.28),rgba(14,24,48,.96))!important;color:#FFF2BF!important}',
    '.spifx-dot{width:8px;height:8px;border-radius:999px;background:rgba(148,175,214,.38);display:inline-block;flex:none}',
    '.spifx-trigger.spifx-has-fx .spifx-dot{background:#38E8FF;box-shadow:0 0 8px #38E8FF}',
    '#sdPlayModeRow{flex-wrap:wrap!important}',
    '#sawDock .swm-menu > .spifx-menu-item{border-color:rgba(56,232,255,.55)!important;color:#dff8ff!important;min-height:44px!important}',

    /* Floating Pro Hardware Window */
    '#spIfxWin{position:fixed;z-index:99996;display:flex;flex-direction:column;border-radius:16px;border:1.5px solid var(--ifx-border,#38E8FF);background:var(--ifx-chassis,#0b1124);color:#eef4ff;box-shadow:0 24px 64px rgba(0,0,0,.78),0 0 28px var(--ifx-glow,rgba(56,232,255,.2));overflow:hidden;box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:calc(100vw - 12px);max-height:calc(100dvh - 16px)}',
    '#spIfxWin[hidden]{display:none!important}',
    '#spIfxWin *{box-sizing:border-box}',

    /* Header faceplate */
    '.spifx-hdr{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:var(--ifx-hdr);border-bottom:1px solid var(--ifx-pborder);position:relative;flex:none}',
    '.spifx-hdr-left{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 220px}',
    '.spifx-motif{width:38px;height:38px;border-radius:10px;border:1px solid var(--ifx-border);background:rgba(0,0,0,.38);display:flex;align-items:center;justify-content:center;flex:none;color:var(--ifx-accent);box-shadow:inset 0 0 12px var(--ifx-glow)}',
    '.spifx-title-col{min-width:0;display:flex;flex-direction:column;gap:2px}',
    '.spifx-badge{font:800 10px/1.1 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--ifx-accent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.spifx-inst-name{font:800 16px/1.15 system-ui,sans-serif;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.spifx-hdr-right{display:flex;flex-wrap:wrap;align-items:center;gap:6px}',
    '#spIfxInstSelect{min-height:44px;max-width:220px;padding:0 10px;border-radius:10px;border:1px solid var(--ifx-border);background:rgba(5,9,18,.88);color:#fff;font:700 12.5px/1 system-ui,sans-serif;cursor:pointer;outline:none}',
    '.spifx-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid var(--ifx-pborder);background:rgba(8,14,28,.84);color:#eef4ff;font:800 12px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap;touch-action:manipulation;-webkit-user-select:none;user-select:none}',
    '.spifx-btn:hover{border-color:var(--ifx-accent);color:#fff}',
    '.spifx-btn-accent{border-color:var(--ifx-accent);background:linear-gradient(180deg,rgba(var(--ifx-rgb),.32),rgba(var(--ifx-rgb),.12));color:#fff}',
    '.spifx-btn-close{border-color:rgba(248,113,113,.45);color:#fecaca;font-size:16px;padding:0 14px}',
    '.spifx-btn-close:hover{border-color:#f87171;background:rgba(248,113,113,.2);color:#fff}',

    /* Scrollable rack body */
    '.spifx-body{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:12px 14px 16px;display:flex;flex-direction:column;gap:12px}',

    /* Preset & Audition bar */
    '.spifx-preset-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;border-radius:12px;border:1px solid var(--ifx-pborder);background:rgba(0,0,0,.32)}',
    '.spifx-preset-lbl{font:800 10.5px/1 system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:var(--ifx-accent2);margin-right:2px}',
    '.spifx-preset-btn{min-height:44px;min-width:44px;padding:0 11px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#dce8ff;font:700 12px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;white-space:nowrap}',
    '.spifx-preset-btn:hover{border-color:var(--ifx-accent);color:#fff}',
    '.spifx-preset-btn.is-active{border-color:var(--ifx-accent);background:rgba(var(--ifx-rgb),.24);color:#fff;box-shadow:0 0 12px var(--ifx-glow)}',

    /* Top visualizer row (Live EQ Curve + Output Waveform/Meter) */
    '.spifx-vis-grid{display:grid;grid-template-columns:1.45fr 1fr;gap:10px}',
    '.spifx-vis-card{border-radius:12px;border:1px solid var(--ifx-pborder);background:linear-gradient(180deg,rgba(4,8,18,.92),rgba(2,5,12,.96));padding:8px 10px;display:flex;flex-direction:column;gap:6px;min-width:0}',
    '.spifx-vis-top{display:flex;align-items:center;justify-content:space-between;gap:6px}',
    '.spifx-vis-title{font:800 10.5px/1 system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:var(--ifx-accent2)}',
    '.spifx-vis-sub{font:700 10.5px/1 ui-monospace,SFMono-Regular,monospace;color:rgba(220,234,255,.72)}',
    '#spIfxEqSvg{display:block;width:100%;height:112px;border-radius:8px;background:rgba(0,0,0,.35)}',
    '#spIfxWaveCanvas{display:block;width:100%;height:112px;border-radius:8px;background:rgba(0,0,0,.35)}',

    /* 3 Rack Modules */
    '.spifx-modules{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}',
    '.spifx-mod{border-radius:13px;border:1px solid var(--ifx-pborder);background:var(--ifx-panel);padding:10px 11px 12px;display:flex;flex-direction:column;gap:10px;min-width:0;position:relative;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}',
    '.spifx-mod.is-bypassed{opacity:.58}',
    '.spifx-mod-hdr{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(255,255,255,.08);padding-bottom:7px}',
    '.spifx-mod-title{font:800 11.5px/1.1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#fff}',
    '.spifx-pwr{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:62px;padding:0 10px;border-radius:9px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.45);color:#cbd5e1;font:800 11px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.spifx-pwr[aria-pressed="true"]{border-color:var(--ifx-accent);color:#fff;background:rgba(var(--ifx-rgb),.2)}',
    '.spifx-led{width:8px;height:8px;border-radius:999px;background:#475569;display:inline-block}',
    '.spifx-pwr[aria-pressed="true"] .spifx-led{background:var(--ifx-led,#38E8FF);box-shadow:0 0 8px var(--ifx-led,#38E8FF)}',

    /* Rotary knobs grid */
    '.spifx-knobs{display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:8px 4px;align-items:start;justify-items:center}',
    '.spifx-knob-wrap{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:64px}',
    '.spifx-knob{width:56px;height:56px;min-width:48px;min-height:48px;display:flex;align-items:center;justify-content:center;cursor:ns-resize;touch-action:none;-webkit-user-select:none;user-select:none;border-radius:999px;outline:none}',
    '.spifx-knob:focus-visible{box-shadow:0 0 0 2px var(--ifx-accent)}',
    '.spifx-knob.spifx-dragging .spifx-knob-cap{filter:brightness(1.22)}',
    '.spifx-knob-svg{width:54px;height:54px;overflow:visible}',
    '.spifx-knob-track{fill:none;stroke:rgba(255,255,255,.14);stroke-width:4.2;stroke-linecap:round}',
    '.spifx-knob-arc{fill:none;stroke:var(--ifx-accent,#38E8FF);stroke-width:4.4;stroke-linecap:round;filter:drop-shadow(0 0 4px var(--ifx-glow))}',
    '.spifx-knob-cap{fill:var(--ifx-knob-cap,#162447);stroke:rgba(255,255,255,.22);stroke-width:1.4}',
    '.spifx-knob-core{fill:rgba(0,0,0,.35);stroke:rgba(255,255,255,.08);stroke-width:1}',
    '.spifx-knob-ptr{stroke:#fff;stroke-width:2.6;stroke-linecap:round}',
    '.spifx-knob-lbl{font:800 10px/1.15 system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:rgba(226,236,255,.82);text-align:center}',
    '.spifx-knob-val{font:700 11px/1.1 ui-monospace,SFMono-Regular,monospace;color:var(--ifx-accent2);text-align:center}',

    /* Mode selectors inside Time & Space */
    '.spifx-subrow{display:flex;flex-direction:column;gap:6px;padding-top:4px;border-top:1px solid rgba(255,255,255,.07)}',
    '.spifx-chips-row{display:flex;flex-wrap:wrap;align-items:center;gap:5px}',
    '.spifx-chips-lbl{font:800 10px/1 system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:rgba(210,224,248,.7);min-width:46px}',
    '.spifx-chip{min-height:44px;min-width:44px;padding:0 9px;border-radius:8px;border:1px solid rgba(255,255,255,.16);background:rgba(0,0,0,.35);color:#d7e4ff;font:700 11.5px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.spifx-chip.is-on{border-color:var(--ifx-accent);background:rgba(var(--ifx-rgb),.26);color:#fff}',

    /* Responsive iPhone / narrow viewport layout (zero horizontal overflow at 390px!) */
    '@media (max-width:960px){.spifx-modules{grid-template-columns:1fr}.spifx-vis-grid{grid-template-columns:1fr}}',
    '@media (max-width:600px){#spIfxWin{border-radius:14px}.spifx-hdr{padding:8px 10px}.spifx-body{padding:10px}.spifx-inst-name{font-size:14.5px}#spIfxInstSelect{max-width:100%;flex:1 1 160px}.spifx-knobs{grid-template-columns:repeat(3,minmax(0,1fr))}#spIfxEqSvg,#spIfxWaveCanvas{height:94px}}',
    '@media (prefers-reduced-motion:reduce){#spIfxWin *{transition:none!important;animation:none!important}}'
  ].join('\n');

  function injectStyles() {
    if ($('spIfxStyle')) return;
    var s = document.createElement('style');
    s.id = 'spIfxStyle';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ======================== 8. MOTIF SVG ICONS PER FAMILY ======================== */
  function motifSvg(kind) {
    if (kind === 'keys') {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M12 4v16M17 4v16"/><rect x="5.5" y="4" width="3" height="9" fill="currentColor"/><rect x="10.5" y="4" width="3" height="9" fill="currentColor"/><rect x="15.5" y="4" width="3" height="9" fill="currentColor"/></svg>';
    }
    if (kind === 'amp') {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="4" width="20" height="16" rx="2.5"/><line x1="2" y1="9" x2="22" y2="9"/><circle cx="7" cy="6.5" r="1" fill="currentColor"/><circle cx="11" cy="6.5" r="1" fill="currentColor"/><circle cx="17" cy="6.5" r="1.2" fill="currentColor"/><rect x="5" y="12" width="14" height="5" rx="1"/></svg>';
    }
    if (kind === 'sub') {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>';
    }
    if (kind === 'drums') {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><ellipse cx="12" cy="8" rx="8" ry="3.5"/><path d="M4 8v8c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V8"/><path d="M8 11.2v7.8M16 11.2v7.8"/></svg>';
    }
    if (kind === 'hall') {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 19V9a8 8 0 0 1 16 0v10"/><path d="M8 19v-8a4 4 0 0 1 8 0v8"/><line x1="2" y1="19" x2="22" y2="19"/></svg>';
    }
    if (kind === 'vocal') {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12h3l2.5-6 4 12 3.5-9 2 3H22"/></svg>';
  }

  /* ======================== 9. AUDITION ENGINE ======================== */
  var auditionTimeouts = [];
  function stopAudition() {
    while (auditionTimeouts.length) clearTimeout(auditionTimeouts.pop());
  }

  function playAudition() {
    stopAudition();
    var inst = getActiveInstrument();
    var fam = classifyInstrument(inst.kind, inst.name);
    var L = lab();
    try { if (L && typeof L.ac === 'function') L.ac(); } catch (e) {}
    syncActiveChains();

    if (inst.kind === 'kit' || fam === 'drums') {
      var hits = ['kick', 'hat', 'snare', 'hat'];
      hits.forEach(function (h, idx) {
        auditionTimeouts.push(setTimeout(function () {
          try { if (L && typeof L.perfDrum === 'function') L.perfDrum(h); } catch (e) {}
        }, idx * 170));
      });
      return;
    }

    var notes = fam === 'bass' ? [40, 47, 52] : [60, 64, 67, 72];
    var SP = window.galaSparkSoundPro;
    notes.forEach(function (midi, idx) {
      auditionTimeouts.push(setTimeout(function () {
        try {
          if (SP && typeof SP.noteOn === 'function') {
            var id = SP.noteOn(midi, 0.85, inst.name);
            auditionTimeouts.push(setTimeout(function () {
              try { if (SP.noteOff) SP.noteOff(id != null ? id : midi); } catch (e) {}
            }, fam === 'bass' ? 280 : 420));
          } else if (L && typeof L.perfKey === 'function') {
            L.perfKey(midi, inst.name);
          }
        } catch (e) {}
      }, idx * (fam === 'bass' ? 210 : 120)));
    });
  }

  /* ======================== 10. BUILD HARDWARE GUI WINDOW ======================== */
  var ui = {
    win: null,
    knobs: {},
    eqLine: null,
    eqArea: null,
    eqReadout: null,
    waveCanvas: null,
    waveReadout: null,
    rafId: 0,
    presetBtns: {},
    delayChips: {},
    reverbChips: {},
    pwrEq: null, pwrChar: null, pwrSpace: null,
    modEq: null, modChar: null, modSpace: null
  };

  function makePowerBtn(id, label, onToggle) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'spifx-pwr';
    b.setAttribute('aria-pressed', 'true');
    b.setAttribute('aria-label', 'Toggle ' + label);
    var led = document.createElement('span');
    led.className = 'spifx-led';
    led.setAttribute('aria-hidden', 'true');
    var txt = document.createElement('span');
    txt.textContent = 'ON';
    b.appendChild(led);
    b.appendChild(txt);
    b._txt = txt;
    b.addEventListener('click', onToggle);
    return b;
  }

  function setPowerBtn(btn, on, modEl) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (btn._txt) btn._txt.textContent = on ? 'ON' : 'OFF';
    if (modEl) modEl.classList.toggle('is-bypassed', !on);
  }

  function updateEqCurve() {
    var inst = getActiveInstrument();
    var st = getState(inst.kind, inst.name);
    if (ui.eqLine && ui.eqArea) {
      var paths = combinedEqCurvePaths(st, 360, 112);
      ui.eqLine.setAttribute('d', paths.line);
      ui.eqArea.setAttribute('d', paths.area);
    }
    if (ui.eqReadout) {
      var cutTxt = st.cutoff >= 1000 ? ((st.cutoff / 1000).toFixed(1) + ' kHz') : (Math.round(st.cutoff) + ' Hz');
      ui.eqReadout.textContent = 'LP ' + cutTxt + ' · Q ' + st.res.toFixed(1);
    }
  }

  function onParamMutate(markCustom) {
    var inst = getActiveInstrument();
    var st = getState(inst.kind, inst.name);
    if (markCustom) st.preset = 'Custom';
    syncActiveChains();
    persistStore();
    updateEqCurve();
    updatePresetHighlights(st);
    updateTriggerDots();
  }

  function updatePresetHighlights(st) {
    Object.keys(ui.presetBtns).forEach(function (name) {
      var b = ui.presetBtns[name];
      if (b) b.classList.toggle('is-active', st.preset === name);
    });
  }

  function populateInstSwitcher() {
    var sel = $('spIfxInstSelect');
    if (!sel) return;
    var active = getActiveInstrument();
    var activeKey = instKey(active.kind, active.name);
    var all = listAllInstruments();

    var groups = {
      piano: [], guitar: [], bass: [], drums: [], orchestral: [], synth: [], vocal: []
    };
    all.forEach(function (it) {
      var f = classifyInstrument(it.kind, it.name);
      if (!groups[f]) groups[f] = [];
      groups[f].push(it);
    });

    sel.innerHTML = '';
    ['piano', 'guitar', 'bass', 'drums', 'orchestral', 'synth', 'vocal'].forEach(function (fid) {
      if (!groups[fid].length) return;
      var og = document.createElement('optgroup');
      og.label = THEMES[fid].familyName;
      groups[fid].forEach(function (it) {
        var opt = document.createElement('option');
        opt.value = instKey(it.kind, it.name);
        opt.textContent = (it.kind === 'kit' ? '🥁 ' : '') + it.name;
        og.appendChild(opt);
      });
      sel.appendChild(og);
    });
    sel.value = activeKey;
  }

  function syncWindowToInstrument() {
    if (!ui.win) return;
    var inst = getActiveInstrument();
    var th = themeFor(inst.kind, inst.name);
    var st = getState(inst.kind, inst.name);

    ui.win.setAttribute('data-theme', th.id);
    ui.win.style.setProperty('--ifx-chassis', th.chassisBg);
    ui.win.style.setProperty('--ifx-hdr', th.headerBg);
    ui.win.style.setProperty('--ifx-panel', th.panelBg);
    ui.win.style.setProperty('--ifx-border', th.border);
    ui.win.style.setProperty('--ifx-pborder', th.panelBorder);
    ui.win.style.setProperty('--ifx-accent', th.accent);
    ui.win.style.setProperty('--ifx-accent2', th.accent2);
    ui.win.style.setProperty('--ifx-rgb', th.accentRgb);
    ui.win.style.setProperty('--ifx-glow', th.glow);
    ui.win.style.setProperty('--ifx-led', th.ledOn);
    ui.win.style.setProperty('--ifx-knob-cap', th.knobCap);

    var motif = $('spIfxMotif');
    if (motif) motif.innerHTML = motifSvg(th.motif);
    var badge = $('spIfxBadge');
    if (badge) badge.textContent = th.badge;
    var nameEl = $('spIfxInstName');
    if (nameEl) nameEl.textContent = inst.name + ' — ' + th.familyName;

    var sel = $('spIfxInstSelect');
    if (sel) {
      var k = instKey(inst.kind, inst.name);
      if (sel.value !== k) {
        populateInstSwitcher();
        sel.value = k;
      }
    }

    setPowerBtn(ui.pwrEq, st.eqOn, ui.modEq);
    setPowerBtn(ui.pwrChar, st.charOn, ui.modChar);
    setPowerBtn(ui.pwrSpace, st.spaceOn, ui.modSpace);

    ui.knobs.eqLow.set(st.eqLow);
    ui.knobs.eqMid.set(st.eqMid);
    ui.knobs.eqHigh.set(st.eqHigh);
    ui.knobs.cutoff.set(st.cutoff);
    ui.knobs.res.set(st.res);
    ui.knobs.drive.set(st.drive);
    ui.knobs.punch.set(st.punch);
    ui.knobs.width.set(st.width);
    ui.knobs.chorus.set(st.chorus);
    ui.knobs.delayMix.set(st.delayMix);
    ui.knobs.reverbMix.set(st.reverbMix);

    Object.keys(ui.delayChips).forEach(function (k) {
      ui.delayChips[k].classList.toggle('is-on', st.delaySync === k);
      ui.delayChips[k].setAttribute('aria-pressed', st.delaySync === k ? 'true' : 'false');
    });
    Object.keys(ui.reverbChips).forEach(function (k) {
      ui.reverbChips[k].classList.toggle('is-on', st.reverbSpace === k);
      ui.reverbChips[k].setAttribute('aria-pressed', st.reverbSpace === k ? 'true' : 'false');
    });

    updateEqCurve();
    updatePresetHighlights(st);
    syncActiveChains();
    updateTriggerDots();
  }

  function buildWindow() {
    if (ui.win) return ui.win;
    injectStyles();

    var w = document.createElement('section');
    w.id = 'spIfxWin';
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-label', 'Edit Sound & FX');
    w.hidden = true;

    /* Header */
    var hdr = document.createElement('header');
    hdr.className = 'spifx-hdr';

    var hdrLeft = document.createElement('div');
    hdrLeft.className = 'spifx-hdr-left';
    var motif = document.createElement('div');
    motif.id = 'spIfxMotif';
    motif.className = 'spifx-motif';
    motif.setAttribute('aria-hidden', 'true');
    var titleCol = document.createElement('div');
    titleCol.className = 'spifx-title-col';
    var badge = document.createElement('div');
    badge.id = 'spIfxBadge';
    badge.className = 'spifx-badge';
    var nameEl = document.createElement('div');
    nameEl.id = 'spIfxInstName';
    nameEl.className = 'spifx-inst-name';
    titleCol.appendChild(badge);
    titleCol.appendChild(nameEl);
    hdrLeft.appendChild(motif);
    hdrLeft.appendChild(titleCol);

    var hdrRight = document.createElement('div');
    hdrRight.className = 'spifx-hdr-right';

    var sel = document.createElement('select');
    sel.id = 'spIfxInstSelect';
    sel.setAttribute('aria-label', 'Switch Instrument');
    sel.addEventListener('change', function () {
      var val = sel.value || '';
      var parts = val.split('::');
      if (parts.length >= 2) {
        var kind = parts[0] === 'kit' ? 'kit' : 'voice';
        var nm = parts.slice(1).join('::');
        selectSparkInstrument(kind, nm);
        syncWindowToInstrument();
      }
    });

    var audBtn = document.createElement('button');
    audBtn.type = 'button';
    audBtn.id = 'spIfxAuditionBtn';
    audBtn.className = 'spifx-btn spifx-btn-accent';
    audBtn.textContent = '▶ Audition';
    audBtn.addEventListener('click', playAudition);

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.id = 'spIfxResetBtn';
    resetBtn.className = 'spifx-btn';
    resetBtn.textContent = 'Reset FX';
    resetBtn.addEventListener('click', function () {
      var inst = getActiveInstrument();
      STORE[instKey(inst.kind, inst.name)] = defaultState();
      syncWindowToInstrument();
      persistStore();
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'spIfxCloseBtn';
    closeBtn.className = 'spifx-btn spifx-btn-close';
    closeBtn.setAttribute('aria-label', 'Close Edit Sound & FX');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeWin);

    hdrRight.appendChild(sel);
    hdrRight.appendChild(audBtn);
    hdrRight.appendChild(resetBtn);
    hdrRight.appendChild(closeBtn);
    hdr.appendChild(hdrLeft);
    hdr.appendChild(hdrRight);
    w.appendChild(hdr);

    /* Body */
    var body = document.createElement('div');
    body.className = 'spifx-body';

    /* 1-Tap Presets Bar */
    var pBar = document.createElement('div');
    pBar.className = 'spifx-preset-bar';
    var pLbl = document.createElement('span');
    pLbl.className = 'spifx-preset-lbl';
    pLbl.textContent = 'FX Presets';
    pBar.appendChild(pLbl);
    PRESETS.forEach(function (pr) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'spifx-preset-btn';
      b.setAttribute('data-preset', pr.id);
      b.textContent = pr.name;
      b.addEventListener('click', function () {
        var inst = getActiveInstrument();
        var next = normalizeState(pr.state);
        next.preset = pr.name;
        STORE[instKey(inst.kind, inst.name)] = next;
        syncWindowToInstrument();
        persistStore();
      });
      ui.presetBtns[pr.name] = b;
      pBar.appendChild(b);
    });
    body.appendChild(pBar);

    /* Visualizers Row */
    var visGrid = document.createElement('div');
    visGrid.className = 'spifx-vis-grid';

    /* EQ & Filter Curve Card */
    var eqCard = document.createElement('div');
    eqCard.className = 'spifx-vis-card';
    var eqTop = document.createElement('div');
    eqTop.className = 'spifx-vis-top';
    var eqTitle = document.createElement('span');
    eqTitle.className = 'spifx-vis-title';
    eqTitle.textContent = 'Tone EQ & Filter Response';
    var eqSub = document.createElement('span');
    eqSub.className = 'spifx-vis-sub';
    eqSub.textContent = 'LP 18.0 kHz · Q 0.7';
    ui.eqReadout = eqSub;
    eqTop.appendChild(eqTitle);
    eqTop.appendChild(eqSub);

    var svgNS = 'http://www.w3.org/2000/svg';
    var eqSvg = document.createElementNS(svgNS, 'svg');
    eqSvg.id = 'spIfxEqSvg';
    eqSvg.setAttribute('viewBox', '0 0 360 112');
    eqSvg.setAttribute('preserveAspectRatio', 'none');
    eqSvg.setAttribute('aria-label', 'Live EQ and Filter Frequency Response Curve');
    eqSvg.innerHTML =
      '<defs><linearGradient id="spIfxEqGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="var(--ifx-accent)" stop-opacity="0.38"/>' +
      '<stop offset="100%" stop-color="var(--ifx-accent)" stop-opacity="0.02"/>' +
      '</linearGradient></defs>' +
      '<g stroke="rgba(255,255,255,0.09)" stroke-width="1">' +
      '<line x1="0" y1="56" x2="360" y2="56" stroke="rgba(255,255,255,0.2)" stroke-dasharray="4 4"/>' +
      '<line x1="84" y1="0" x2="84" y2="112"/><line x1="168" y1="0" x2="168" y2="112"/>' +
      '<line x1="252" y1="0" x2="252" y2="112"/><line x1="312" y1="0" x2="312" y2="112"/>' +
      '</g>' +
      '<g fill="rgba(210,224,248,0.45)" font-size="9" font-family="ui-monospace,monospace">' +
      '<text x="86" y="106">100</text><text x="170" y="106">500</text>' +
      '<text x="254" y="106">2k</text><text x="314" y="106">10k</text>' +
      '</g>';
    var eqArea = document.createElementNS(svgNS, 'path');
    eqArea.id = 'spIfxEqArea';
    eqArea.setAttribute('fill', 'url(#spIfxEqGrad)');
    var eqLine = document.createElementNS(svgNS, 'path');
    eqLine.id = 'spIfxEqLine';
    eqLine.setAttribute('fill', 'none');
    eqLine.setAttribute('stroke', 'var(--ifx-accent)');
    eqLine.setAttribute('stroke-width', '2.5');
    eqSvg.appendChild(eqArea);
    eqSvg.appendChild(eqLine);
    ui.eqArea = eqArea;
    ui.eqLine = eqLine;
    eqCard.appendChild(eqTop);
    eqCard.appendChild(eqSvg);

    /* Live Output Visualizer Card */
    var waveCard = document.createElement('div');
    waveCard.className = 'spifx-vis-card';
    var waveTop = document.createElement('div');
    waveTop.className = 'spifx-vis-top';
    var waveTitle = document.createElement('span');
    waveTitle.className = 'spifx-vis-title';
    waveTitle.textContent = 'Live Output & Meter';
    var waveSub = document.createElement('span');
    waveSub.className = 'spifx-vis-sub';
    waveSub.textContent = 'READY';
    ui.waveReadout = waveSub;
    waveTop.appendChild(waveTitle);
    waveTop.appendChild(waveSub);

    var waveCanvas = document.createElement('canvas');
    waveCanvas.id = 'spIfxWaveCanvas';
    waveCanvas.width = 320;
    waveCanvas.height = 112;
    ui.waveCanvas = waveCanvas;
    waveCard.appendChild(waveTop);
    waveCard.appendChild(waveCanvas);

    visGrid.appendChild(eqCard);
    visGrid.appendChild(waveCard);
    body.appendChild(visGrid);

    /* 3 Hardware Rack Modules */
    var mods = document.createElement('div');
    mods.className = 'spifx-modules';

    /* MODULE 1: Tone EQ & Filter */
    var modEq = document.createElement('div');
    modEq.className = 'spifx-mod';
    modEq.id = 'spIfxModEq';
    ui.modEq = modEq;
    var mEqHdr = document.createElement('div');
    mEqHdr.className = 'spifx-mod-hdr';
    var mEqT = document.createElement('span');
    mEqT.className = 'spifx-mod-title';
    mEqT.textContent = '1 · Tone EQ & Filter';
    ui.pwrEq = makePowerBtn('spIfxPwrEq', 'Tone EQ and Filter', function () {
      var inst = getActiveInstrument();
      var st = getState(inst.kind, inst.name);
      st.eqOn = !st.eqOn;
      setPowerBtn(ui.pwrEq, st.eqOn, ui.modEq);
      onParamMutate(false);
    });
    mEqHdr.appendChild(mEqT);
    mEqHdr.appendChild(ui.pwrEq);
    modEq.appendChild(mEqHdr);

    var eqKnobs = document.createElement('div');
    eqKnobs.className = 'spifx-knobs';
    ui.knobs.eqLow = createRotaryKnob({
      id: 'spIfxKnobEqLow', label: 'Low EQ', min: -12, max: 12, def: 0, bipolar: true, step: 0.5,
      format: function (v) { return (v > 0.05 ? '+' : '') + v.toFixed(1) + ' dB'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).eqLow = v; onParamMutate(true); }
    });
    ui.knobs.eqMid = createRotaryKnob({
      id: 'spIfxKnobEqMid', label: 'Mid EQ', min: -12, max: 12, def: 0, bipolar: true, step: 0.5,
      format: function (v) { return (v > 0.05 ? '+' : '') + v.toFixed(1) + ' dB'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).eqMid = v; onParamMutate(true); }
    });
    ui.knobs.eqHigh = createRotaryKnob({
      id: 'spIfxKnobEqHigh', label: 'High EQ', min: -12, max: 12, def: 0, bipolar: true, step: 0.5,
      format: function (v) { return (v > 0.05 ? '+' : '') + v.toFixed(1) + ' dB'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).eqHigh = v; onParamMutate(true); }
    });
    ui.knobs.cutoff = createRotaryKnob({
      id: 'spIfxKnobCutoff', label: 'Cutoff', min: 120, max: 18000, def: 18000, log: true,
      format: function (v) { return v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).cutoff = v; onParamMutate(true); }
    });
    ui.knobs.res = createRotaryKnob({
      id: 'spIfxKnobRes', label: 'Resonance', min: 0.5, max: 14, def: 0.7, log: true,
      format: function (v) { return 'Q ' + v.toFixed(1); },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).res = v; onParamMutate(true); }
    });
    [ui.knobs.eqLow, ui.knobs.eqMid, ui.knobs.eqHigh, ui.knobs.cutoff, ui.knobs.res].forEach(function (k) { eqKnobs.appendChild(k.wrap); });
    modEq.appendChild(eqKnobs);

    /* MODULE 2: Character & Dynamics */
    var modChar = document.createElement('div');
    modChar.className = 'spifx-mod';
    modChar.id = 'spIfxModChar';
    ui.modChar = modChar;
    var mChHdr = document.createElement('div');
    mChHdr.className = 'spifx-mod-hdr';
    var mChT = document.createElement('span');
    mChT.className = 'spifx-mod-title';
    mChT.textContent = '2 · Character & Dynamics';
    ui.pwrChar = makePowerBtn('spIfxPwrChar', 'Character and Dynamics', function () {
      var inst = getActiveInstrument();
      var st = getState(inst.kind, inst.name);
      st.charOn = !st.charOn;
      setPowerBtn(ui.pwrChar, st.charOn, ui.modChar);
      onParamMutate(false);
    });
    mChHdr.appendChild(mChT);
    mChHdr.appendChild(ui.pwrChar);
    modChar.appendChild(mChHdr);

    var chKnobs = document.createElement('div');
    chKnobs.className = 'spifx-knobs';
    ui.knobs.drive = createRotaryKnob({
      id: 'spIfxKnobDrive', label: 'Drive', min: 0, max: 100, def: 0, step: 2,
      format: function (v) { return Math.round(v) + '%'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).drive = v; onParamMutate(true); }
    });
    ui.knobs.punch = createRotaryKnob({
      id: 'spIfxKnobPunch', label: 'Punch', min: 0, max: 100, def: 0, step: 2,
      format: function (v) { return Math.round(v) + '%'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).punch = v; onParamMutate(true); }
    });
    ui.knobs.width = createRotaryKnob({
      id: 'spIfxKnobWidth', label: 'Width', min: 0, max: 100, def: 50, step: 2,
      format: function (v) { return Math.round(v) + '%'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).width = v; onParamMutate(true); }
    });
    [ui.knobs.drive, ui.knobs.punch, ui.knobs.width].forEach(function (k) { chKnobs.appendChild(k.wrap); });
    modChar.appendChild(chKnobs);

    /* MODULE 3: Time & Space FX */
    var modSpace = document.createElement('div');
    modSpace.className = 'spifx-mod';
    modSpace.id = 'spIfxModSpace';
    ui.modSpace = modSpace;
    var mSpHdr = document.createElement('div');
    mSpHdr.className = 'spifx-mod-hdr';
    var mSpT = document.createElement('span');
    mSpT.className = 'spifx-mod-title';
    mSpT.textContent = '3 · Time & Space FX';
    ui.pwrSpace = makePowerBtn('spIfxPwrSpace', 'Time and Space FX', function () {
      var inst = getActiveInstrument();
      var st = getState(inst.kind, inst.name);
      st.spaceOn = !st.spaceOn;
      setPowerBtn(ui.pwrSpace, st.spaceOn, ui.modSpace);
      onParamMutate(false);
    });
    mSpHdr.appendChild(mSpT);
    mSpHdr.appendChild(ui.pwrSpace);
    modSpace.appendChild(mSpHdr);

    var spKnobs = document.createElement('div');
    spKnobs.className = 'spifx-knobs';
    ui.knobs.chorus = createRotaryKnob({
      id: 'spIfxKnobChorus', label: 'Chorus', min: 0, max: 100, def: 0, step: 2,
      format: function (v) { return Math.round(v) + '%'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).chorus = v; onParamMutate(true); }
    });
    ui.knobs.delayMix = createRotaryKnob({
      id: 'spIfxKnobDelay', label: 'Delay', min: 0, max: 100, def: 0, step: 2,
      format: function (v) { return Math.round(v) + '%'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).delayMix = v; onParamMutate(true); }
    });
    ui.knobs.reverbMix = createRotaryKnob({
      id: 'spIfxKnobReverb', label: 'Reverb', min: 0, max: 100, def: 0, step: 2,
      format: function (v) { return Math.round(v) + '%'; },
      onChange: function (v) { var inst = getActiveInstrument(); getState(inst.kind, inst.name).reverbMix = v; onParamMutate(true); }
    });
    [ui.knobs.chorus, ui.knobs.delayMix, ui.knobs.reverbMix].forEach(function (k) { spKnobs.appendChild(k.wrap); });
    modSpace.appendChild(spKnobs);

    /* Delay Sync + Reverb Space selectors */
    var subRow = document.createElement('div');
    subRow.className = 'spifx-subrow';

    var delRow = document.createElement('div');
    delRow.className = 'spifx-chips-row';
    var delLbl = document.createElement('span');
    delLbl.className = 'spifx-chips-lbl';
    delLbl.textContent = 'Sync';
    delRow.appendChild(delLbl);
    ['1/8', '1/4', '3/8', '1/2'].forEach(function (sy) {
      var cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'spifx-chip';
      cb.textContent = sy;
      cb.setAttribute('aria-pressed', 'false');
      cb.addEventListener('click', function () {
        var inst = getActiveInstrument();
        getState(inst.kind, inst.name).delaySync = sy;
        syncWindowToInstrument();
        persistStore();
      });
      ui.delayChips[sy] = cb;
      delRow.appendChild(cb);
    });

    var revRow = document.createElement('div');
    revRow.className = 'spifx-chips-row';
    var revLbl = document.createElement('span');
    revLbl.className = 'spifx-chips-lbl';
    revLbl.textContent = 'Space';
    revRow.appendChild(revLbl);
    [['room', 'Room'], ['plate', 'Plate'], ['hall', 'Hall'], ['cosmic', 'Cosmic']].forEach(function (pair) {
      var cb = document.createElement('button');
      cb.type = 'button';
      cb.className = 'spifx-chip';
      cb.textContent = pair[1];
      cb.setAttribute('aria-pressed', 'false');
      cb.addEventListener('click', function () {
        var inst = getActiveInstrument();
        getState(inst.kind, inst.name).reverbSpace = pair[0];
        syncWindowToInstrument();
        persistStore();
      });
      ui.reverbChips[pair[0]] = cb;
      revRow.appendChild(cb);
    });

    subRow.appendChild(delRow);
    subRow.appendChild(revRow);
    modSpace.appendChild(subRow);

    mods.appendChild(modEq);
    mods.appendChild(modChar);
    mods.appendChild(modSpace);
    body.appendChild(mods);

    w.appendChild(body);
    document.body.appendChild(w);
    ui.win = w;
    return w;
  }

  /* ======================== 11. LIVE WAVEFORM & STEREO METER LOOP ======================== */
  function drawStaticVisualizer() {
    var c = ui.waveCanvas;
    if (!c) return;
    var g = c.getContext('2d');
    if (!g) return;
    var W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(W, H * 0.5); g.stroke();
    var inst = getActiveInstrument();
    var th = themeFor(inst.kind, inst.name);
    g.strokeStyle = th.accent;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(W - 36, H * 0.5); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(W - 26, 8, 8, H - 16);
    g.fillRect(W - 14, 8, 8, H - 16);
  }

  function startVisualizer() {
    if (ui.rafId) return;
    if (REDUCED_MOTION) { drawStaticVisualizer(); return; }
    var buf = null;
    function tick() {
      if (!ui.win || ui.win.hidden) { ui.rafId = 0; return; }
      var c = ui.waveCanvas;
      if (c) {
        var g = c.getContext('2d');
        var W = c.width, H = c.height;
        g.clearRect(0, 0, W, H);
        var inst = getActiveInstrument();
        var th = themeFor(inst.kind, inst.name);
        var waveW = W - 36;

        /* Center line */
        g.strokeStyle = 'rgba(255,255,255,0.1)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(waveW, H * 0.5); g.stroke();

        var an = activeAnalyser();
        var peak = 0;
        if (an) {
          if (!buf || buf.length !== an.fftSize) buf = new Float32Array(an.fftSize);
          an.getFloatTimeDomainData(buf);
          g.strokeStyle = th.accent;
          g.lineWidth = 2.2;
          g.beginPath();
          for (var i = 0; i < buf.length; i++) {
            var v = buf[i];
            var av = Math.abs(v);
            if (av > peak) peak = av;
            var x = (i / (buf.length - 1)) * waveW;
            var y = H * 0.5 - clamp(v * 2.2, -0.92, 0.92) * (H * 0.44);
            if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        } else {
          g.strokeStyle = th.accent;
          g.lineWidth = 2;
          g.beginPath(); g.moveTo(0, H * 0.5); g.lineTo(waveW, H * 0.5); g.stroke();
        }

        /* Stereo peak meter bars */
        var barH = H - 16;
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(W - 26, 8, 9, barH);
        g.fillRect(W - 14, 8, 9, barH);
        var lvl = clamp(peak * 2.4, 0, 1);
        var fillH = Math.round(lvl * barH);
        if (fillH > 0) {
          g.fillStyle = lvl > 0.85 ? '#f87171' : th.accent;
          g.fillRect(W - 26, 8 + (barH - fillH), 9, fillH);
          g.fillStyle = lvl > 0.85 ? '#fb923c' : th.accent2;
          g.fillRect(W - 14, 8 + (barH - Math.max(1, Math.round(fillH * 0.94))), 9, Math.max(1, Math.round(fillH * 0.94)));
        }
        if (ui.waveReadout) {
          var db = peak > 0.0005 ? (20 * Math.log10(peak)).toFixed(1) + ' dB' : 'READY';
          ui.waveReadout.textContent = db;
        }
      }
      ui.rafId = requestAnimationFrame(tick);
    }
    ui.rafId = requestAnimationFrame(tick);
  }

  function stopVisualizer() {
    if (ui.rafId) { cancelAnimationFrame(ui.rafId); ui.rafId = 0; }
  }

  /* ======================== 12. WINDOW PLACEMENT & ENTRY POINTS ======================== */
  function placeWindow() {
    var w = ui.win;
    if (!w || w.hidden) return;
    var vw = window.innerWidth || 1366;
    var vh = window.innerHeight || 768;
    var isPhone = vw <= 760;
    if (isPhone) {
      w.style.left = '6px';
      w.style.width = (vw - 12) + 'px';
      w.style.top = '48px';
      w.style.height = Math.max(340, vh - 110) + 'px';
    } else {
      var ww = Math.min(980, vw - 36);
      var wh = Math.min(680, vh - 82);
      w.style.width = ww + 'px';
      w.style.left = Math.round((vw - ww) / 2) + 'px';
      w.style.top = Math.max(48, Math.round((vh - wh) / 2)) + 'px';
      w.style.height = wh + 'px';
    }
  }

  function setExpanded(on) {
    ['spIfxDeskBtn', 'spIfxPlayBtn', 'spIfxKbBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    var mi = document.querySelector('.spifx-menu-item');
    if (mi) mi.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function isOpen() { return !!(ui.win && !ui.win.hidden); }

  function openWin(optKind, optName) {
    if (optName) selectSparkInstrument(optKind || 'voice', optName);
    buildWindow();
    var dock = $('sawDock');
    if (dock && dock.classList.contains('saw-open')) {
      var tog = $('sawDrawerToggle');
      if (tog) tog.click();
    }
    populateInstSwitcher();
    ui.win.hidden = false;
    placeWindow();
    syncWindowToInstrument();
    setExpanded(true);
    startVisualizer();
    try { $('spIfxCloseBtn').focus({ preventScroll: true }); } catch (e) {}
  }

  function closeWin() {
    stopAudition();
    stopVisualizer();
    if (ui.win) ui.win.hidden = true;
    setExpanded(false);
  }

  function toggleWin() {
    if (isOpen()) closeWin(); else openWin();
  }

  function makeTrigger(id, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'spifx-trigger';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'spIfxWin');
    b.setAttribute('aria-label', 'Edit Sound & FX for the current instrument');
    var dot = document.createElement('span');
    dot.className = 'spifx-dot';
    dot.setAttribute('aria-hidden', 'true');
    b.appendChild(dot);
    b.appendChild(document.createTextNode(label));
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleWin();
    });
    return b;
  }

  function updateTriggerDots() {
    var inst = getActiveInstrument();
    var mod = isModified(getState(inst.kind, inst.name));
    ['spIfxDeskBtn', 'spIfxPlayBtn', 'spIfxKbBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.classList.toggle('spifx-has-fx', mod);
    });
  }

  function placeButtons() {
    injectStyles();

    /* 0. Desktop Arranger toolbar (#sdTools) — 1-tap access right beside Windows */
    var sdTools = $('sdTools');
    if (sdTools) {
      var dockEl = $('sawDock');
      var dBtn = $('spIfxDeskBtn') || makeTrigger('spIfxDeskBtn', '🎛 Edit Sound & FX');
      if (dockEl && dockEl.parentNode === sdTools) {
        if (dockEl.nextSibling !== dBtn) sdTools.insertBefore(dBtn, dockEl.nextSibling);
      } else if (!dBtn.parentNode) {
        sdTools.insertBefore(dBtn, sdTools.firstChild);
      }
    }

    /* 1. Play view mode row (#sdPlayModeRow) */
    var playRow = $('sdPlayModeRow');
    if (playRow && !$('spIfxPlayBtn')) {
      playRow.appendChild(makeTrigger('spIfxPlayBtn', '🎛 Edit Sound & FX'));
    }

    /* 2. Keyboard active instrument header (next to #spk4KbNow) */
    var kbNow = $('spk4KbNow');
    if (kbNow && kbNow.parentNode && !$('spIfxKbBtn')) {
      kbNow.parentNode.insertBefore(makeTrigger('spIfxKbBtn', '🎛 Edit Sound & FX'), kbNow.nextSibling);
    }

    /* 3. Windows Menu (#sawDock > .swm-menu) */
    var dock = $('sawDock');
    if (dock) {
      var menu = dock.querySelector(':scope > .swm-menu');
      if (menu && !menu.querySelector('.spifx-menu-item')) {
        var mb = document.createElement('button');
        mb.type = 'button';
        mb.className = 'saw-win spifx-menu-item';
        mb.setAttribute('aria-pressed', 'false');
        mb.setAttribute('aria-label', 'Edit Sound & FX — per-instrument graphic FX rack');
        mb.textContent = '🎛 Edit Sound & FX';
        mb.addEventListener('click', function (e) {
          e.stopPropagation();
          setTimeout(function () { openWin(); }, 0);
        });
        menu.appendChild(mb);
      }
    }

    updateTriggerDots();
  }

  /* Watch instrument changes from anywhere in Spark (Keyboard rail, Sound Browser, Synth Banks, #playVoice) */
  var lastSeenInstKey = '';
  function watchInstrumentChanges() {
    var inst = getActiveInstrument();
    var k = instKey(inst.kind, inst.name);
    if (k !== lastSeenInstKey) {
      lastSeenInstKey = k;
      syncActiveChains();
      updateTriggerDots();
      if (isOpen()) syncWindowToInstrument();
    }
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) {
      closeWin();
      e.stopPropagation();
    }
  }, true);

  window.addEventListener('resize', placeWindow);

  /* ======================== 13. PUBLIC API & BOOT ======================== */
  window.sparkInstSoundFxV1 = {
    version: VERSION,
    open: openWin,
    close: closeWin,
    toggle: toggleWin,
    isOpen: isOpen,
    getState: getState,
    classifyInstrument: classifyInstrument,
    themeFor: themeFor,
    presets: PRESETS,
    themes: THEMES,
    audition: playAudition,
    syncActiveChains: syncActiveChains
  };

  function boot() {
    installAudioHook();
    placeButtons();
    setInterval(function () {
      placeButtons();
      watchInstrumentChanges();
    }, 450);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
