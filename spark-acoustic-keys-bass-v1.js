/* ================================================================
   SPARK ACOUSTIC INSTRUMENTS · KEYBOARDS · BASS EXPANSION v1.0.0 · Dec 26, 2026
   Trevor: "Can we make more options for acoustic instruments and keyboards"
           "And even more bass options"
   46 new studio instruments in 3 flagship collections:
     ACOUSTIC (20)  — guitars & plucked, orchestral strings/winds/brass, mallets & world
     KEYBOARDS (13) — acoustic pianos, vintage electric pianos, organs & classic keys
     BASS (13)      — acoustic & electric bass, modern & synth bass
   Physical-model style Web Audio recipes: harmonic spectra (PeriodicWave),
   per-partial decay, inharmonicity, unison/course detune, pick/hammer/breath/bow
   transients, body & formant resonances, FM tines, brass/filter envelopes,
   808 pitch-drop, slap pop, Reese beating, 303 resonant accent.
   Registered into Spark's INST library (galaSparkLab.registerInst) and routed
   through the Golden hook, so every instrument plays on the Keyboard, Chord Grid,
   Circle of Fifths, Arranger playback and 24-bit WAV export, and works with
   Edit Sound & FX and Play track selection.
   Self-contained, no network, no tracking, respects prefers-reduced-motion.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkAcousticKeysBassV1) return;

  var S = window.sparkAcousticKeysBassV1 = {
    version: '1.0.0',
    date: '2026-12-26',
    collections: [],
    presets: [],
    byName: {},
    registered: 0,
    skipped: [],
    errors: [],
    stats: { live: 0, sched: 0, offline: 0, preview: 0 }
  };

  function clamp(v, lo, hi) { v = +v; if (!isFinite(v)) v = lo; return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function oops(where, err) { S.errors.push(where + ': ' + (err && err.message ? err.message : String(err))); if (S.errors.length > 60) S.errors.shift(); }
  function lab() { return window.galaSparkLab || null; }

  /* Defensive guard: a feedback DelayNode left at delayTime 0 (e.g. the Mixer FX comb
     resonator built for a newly assigned track instrument) poisons the output with NaN.
     Give every delay we see a safe minimum of one render quantum until its owner sets it. */
  var seenDelays = [];
  function guardDelays() {
    try {
      var BAC = window.BaseAudioContext || window.AudioContext;
      if (!BAC || !BAC.prototype || typeof BAC.prototype.createDelay !== 'function' || BAC.prototype.createDelay.__akbGuard) return;
      var orig = BAC.prototype.createDelay;
      var wrapped = function () {
        var node = orig.apply(this, arguments);
        try {
          if (node && node.delayTime && !(node.delayTime.value > 0)) node.delayTime.value = 0.005;
          try { if (node && node.delayTime) node.delayTime.__akbIsDelay = true; } catch (e) {}
          seenDelays.push(node);
          if (seenDelays.length > 400) seenDelays.splice(0, 200);
        } catch (e) {}
        return node;
      };
      wrapped.__akbGuard = true;
      BAC.prototype.createDelay = wrapped;
    } catch (e) { oops('delay guard', e); }
  }
  (function guardDelayParam() {
    try {
      var P = window.AudioParam && window.AudioParam.prototype;
      if (!P || P.__akbDelayGuard) return;
      var d = Object.getOwnPropertyDescriptor(P, 'value');
      if (d && d.set) {
        Object.defineProperty(P, 'value', { configurable: true, enumerable: d.enumerable, get: function () { return d.get.call(this); },
          set: function (v) {
            try { if (!(v > 0) && this.__akbIsDelay) v = 0.005; } catch (e) {}
            return d.set.call(this, v);
          } });
      }
      ['setValueAtTime', 'setTargetAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime'].forEach(function (m) {
        var o = P[m];
        if (typeof o !== 'function') return;
        P[m] = function (v) {
          try { if (this.__akbIsDelay && !(v > 0)) { arguments[0] = 0.005; } } catch (e) {}
          return o.apply(this, arguments);
        };
      });
      P.__akbDelayGuard = true;
    } catch (e) { oops('delay param guard', e); }
  })();
  function sweepDelays() {
    for (var i = 0; i < seenDelays.length; i++) {
      try { var d = seenDelays[i]; if (d && d.delayTime && !(d.delayTime.value > 0)) d.delayTime.value = 0.005; } catch (e) {}
    }
  }
  guardDelays();

  /* ================================================================
     1. INSTRUMENT RECIPES
     spec fields (all optional):
       parts   [{ h:[a1..aN] | wave, ratio, det, gain, pan, dec, fm:{ratio,index,dec}, drop:{st,time}, atk }]
       amp     { a, d, s, r }   d = decay time-constant feel (seconds to ~sustain)
       flt     { type, cut, q, env (octaves), d, track, vel, lfo:{rate,depth,delay} }
       body    [[freq, Q, gainDb], ...]  fixed formant / body resonances
       noise   { g, type, f, q, dec, sweep }
       vib     { rate, depth (cents), delay }
       trem    { rate, depth }
       drive   amount 0..1 (soft saturation)
       gain    output trim
     ================================================================ */
  var COLLECTIONS = [
    {
      id: 'acoustic', name: 'Acoustic', icon: '\uD83C\uDFBB', accent: '#f2b84b',
      subtitle: 'Guitars, plucked strings, orchestra & mallets',
      groups: [
        { name: 'Acoustic Guitars & Plucked', items: [
          { name: 'Classical Nylon Guitar', tag: 'Warm fingerstyle nylon', fam: 'guitar', icon: '\uD83C\uDFB8', spec: {
            parts: [{ h: [1, 0.42, 0.26, 0.1, 0.06, 0.03, 0.02], dec: 1.7 }, { h: [1, 0.3, 0.1], ratio: 2, gain: 0.05, dec: 0.5 }],
            amp: { a: 0.004, d: 1.5, s: 0.0, r: 0.16 }, flt: { type: 'lowpass', cut: 2400, q: 0.7, env: 1.1, d: 0.35, track: 0.5, vel: 0.9 },
            body: [[105, 2.2, 5], [210, 2.5, 4], [420, 2, 2]], noise: { g: 0.1, type: 'bandpass', f: 1500, q: 1.2, dec: 0.025 }, gain: 1.0 } },
          { name: 'Dreadnought Steel', tag: 'Bright steel-string dreadnought', fam: 'guitar', icon: '\uD83E\uDE95', spec: {
            parts: [{ h: [1, 0.72, 0.55, 0.42, 0.32, 0.24, 0.18, 0.13, 0.1, 0.07, 0.05, 0.035], dec: 2.4 }],
            amp: { a: 0.003, d: 2.2, s: 0.0, r: 0.18 }, flt: { type: 'lowpass', cut: 4200, q: 0.8, env: 1.2, d: 0.6, track: 0.5, vel: 1.0 },
            body: [[100, 2, 4], [200, 2.2, 3.5], [380, 2, 2], [2500, 1.2, 2]], noise: { g: 0.16, type: 'highpass', f: 2200, q: 0.7, dec: 0.018 }, gain: 0.95 } },
          { name: '12-String Acoustic Guitar', tag: 'Chorused octave courses', fam: 'guitar', icon: '\uD83C\uDF1F', spec: {
            parts: [{ h: [1, 0.66, 0.5, 0.36, 0.26, 0.19, 0.13, 0.09, 0.06, 0.04], det: -7, gain: 0.55, dec: 2.2 },
                    { h: [1, 0.66, 0.5, 0.36, 0.26, 0.19, 0.13, 0.09, 0.06, 0.04], det: 7, gain: 0.55, dec: 2.2 },
                    { h: [1, 0.6, 0.42, 0.3, 0.2, 0.13, 0.08, 0.05], ratio: 2, det: 3, gain: 0.42, dec: 1.6 }],
            amp: { a: 0.003, d: 2.0, s: 0.0, r: 0.2 }, flt: { type: 'lowpass', cut: 4800, q: 0.8, env: 1.0, d: 0.55, track: 0.5, vel: 0.9 },
            body: [[110, 2, 3.5], [220, 2, 3], [3000, 1.2, 2]], noise: { g: 0.14, type: 'highpass', f: 2500, q: 0.7, dec: 0.02 }, gain: 0.9 } },
          { name: 'Grand Concert Harp', tag: 'Long ringing concert harp', fam: 'guitar', icon: '\uD83C\uDFBC', spec: {
            parts: [{ h: [1, 0.5, 0.3, 0.18, 0.1, 0.06, 0.035, 0.02], dec: 3.6 }, { h: [1], ratio: 2, gain: 0.08, dec: 1.8 }],
            amp: { a: 0.003, d: 3.2, s: 0.0, r: 0.45 }, flt: { type: 'lowpass', cut: 3800, q: 0.7, env: 0.8, d: 0.9, track: 0.4, vel: 0.8 },
            body: [[180, 2, 3], [520, 2, 2]], noise: { g: 0.05, type: 'bandpass', f: 2600, q: 1.5, dec: 0.015 }, gain: 1.0 } },
          { name: 'Studio Acoustic Mandolin', tag: 'Tremolo double courses', fam: 'guitar', icon: '\uD83C\uDFB6', spec: {
            parts: [{ h: [1, 0.8, 0.62, 0.5, 0.38, 0.3, 0.22, 0.16, 0.11, 0.08, 0.05], det: -9, gain: 0.55, dec: 1.1 },
                    { h: [1, 0.8, 0.62, 0.5, 0.38, 0.3, 0.22, 0.16, 0.11, 0.08, 0.05], det: 9, gain: 0.55, dec: 1.1 }],
            amp: { a: 0.002, d: 1.0, s: 0.0, r: 0.12 }, flt: { type: 'lowpass', cut: 5200, q: 0.9, env: 1.0, d: 0.3, track: 0.5, vel: 1.0 },
            body: [[240, 2.5, 3], [900, 2, 3], [2800, 1.5, 2.5]], noise: { g: 0.2, type: 'highpass', f: 3000, q: 0.7, dec: 0.012 }, gain: 0.95 } },
          { name: 'Island Ukulele', tag: 'Small, sweet & plucky', fam: 'guitar', icon: '\uD83C\uDF34', spec: {
            parts: [{ h: [1, 0.38, 0.3, 0.12, 0.09, 0.04, 0.03], dec: 0.95 }],
            amp: { a: 0.003, d: 0.85, s: 0.0, r: 0.12 }, flt: { type: 'lowpass', cut: 3200, q: 0.8, env: 0.9, d: 0.25, track: 0.4, vel: 0.8 },
            body: [[330, 3, 5], [560, 2.5, 3], [1200, 2, 2]], noise: { g: 0.12, type: 'bandpass', f: 2400, q: 1.2, dec: 0.014 }, gain: 1.05 } },
          { name: 'Folk Banjo', tag: 'Twangy 5-string banjo', fam: 'guitar', icon: '\uD83E\uDE95', spec: {
            parts: [{ h: [0.55, 0.9, 1, 0.85, 0.75, 0.62, 0.52, 0.42, 0.34, 0.27, 0.2, 0.15, 0.1, 0.07], dec: 0.8 }],
            amp: { a: 0.002, d: 0.7, s: 0.0, r: 0.1 }, flt: { type: 'lowpass', cut: 6000, q: 1.0, env: 0.8, d: 0.2, track: 0.5, vel: 1.0 },
            body: [[1800, 1.5, 4], [3500, 1.5, 3]], noise: { g: 0.24, type: 'highpass', f: 3500, q: 0.7, dec: 0.01 }, gain: 0.9 } },
          { name: 'Pizzicato Strings', tag: 'Section pizzicato snap', fam: 'strings', icon: '\uD83C\uDFBB', spec: {
            parts: [{ h: [1, 0.62, 0.45, 0.3, 0.22, 0.15, 0.1, 0.07, 0.045, 0.03], det: -6, gain: 0.5, dec: 0.55 },
                    { h: [1, 0.62, 0.45, 0.3, 0.22, 0.15, 0.1, 0.07, 0.045, 0.03], det: 6, gain: 0.5, dec: 0.55 }],
            amp: { a: 0.003, d: 0.5, s: 0.0, r: 0.1 }, flt: { type: 'lowpass', cut: 3400, q: 0.8, env: 0.9, d: 0.18, track: 0.5, vel: 0.9 },
            body: [[300, 1.5, 3], [1000, 1.5, 2]], noise: { g: 0.12, type: 'bandpass', f: 1800, q: 1.0, dec: 0.012 }, gain: 1.05 } }
        ] },
        { name: 'Orchestral Strings, Winds & Brass', items: [
          { name: 'Solo Cello', tag: 'Bowed cello with vibrato', fam: 'strings', icon: '\uD83C\uDFBB', spec: {
            parts: [{ h: [1, 0.8, 0.62, 0.5, 0.4, 0.32, 0.25, 0.2, 0.16, 0.12, 0.09, 0.07, 0.05, 0.04], dec: 0 }],
            amp: { a: 0.11, d: 0.4, s: 0.86, r: 0.24 }, flt: { type: 'lowpass', cut: 2600, q: 0.8, env: 0.5, d: 0.3, track: 0.45, vel: 0.6 },
            body: [[230, 2, 4], [450, 2.5, 3], [1500, 2, 2]], noise: { g: 0.035, type: 'bandpass', f: 2600, q: 0.8, dec: 0 },
            vib: { rate: 5.2, depth: 16, delay: 0.35 }, gain: 0.95 } },
          { name: 'Chamber String Ensemble', tag: 'Lush bowed ensemble', fam: 'strings', icon: '\uD83C\uDFBC', spec: {
            parts: [{ h: [1, 0.7, 0.55, 0.42, 0.33, 0.25, 0.19, 0.14, 0.1, 0.07, 0.05], det: -11, pan: -0.5, gain: 0.4, dec: 0 },
                    { h: [1, 0.7, 0.55, 0.42, 0.33, 0.25, 0.19, 0.14, 0.1, 0.07, 0.05], det: 0, gain: 0.4, dec: 0 },
                    { h: [1, 0.7, 0.55, 0.42, 0.33, 0.25, 0.19, 0.14, 0.1, 0.07, 0.05], det: 12, pan: 0.5, gain: 0.4, dec: 0 }],
            amp: { a: 0.24, d: 0.5, s: 0.9, r: 0.42 }, flt: { type: 'lowpass', cut: 3000, q: 0.7, env: 0.4, d: 0.5, track: 0.4, vel: 0.5 },
            body: [[280, 1.2, 3], [2400, 1.2, 2]], noise: { g: 0.03, type: 'bandpass', f: 3000, q: 0.7, dec: 0 },
            vib: { rate: 4.8, depth: 9, delay: 0.5 }, gain: 0.9 } },
          { name: 'Warm Viola', tag: 'Mellow alto strings', fam: 'strings', icon: '\uD83C\uDFBB', spec: {
            parts: [{ h: [1, 0.62, 0.5, 0.34, 0.28, 0.18, 0.14, 0.09, 0.06, 0.04], det: -4, gain: 0.55, dec: 0 },
                    { h: [1, 0.62, 0.5, 0.34, 0.28, 0.18, 0.14, 0.09, 0.06, 0.04], det: 5, gain: 0.55, dec: 0 }],
            amp: { a: 0.14, d: 0.4, s: 0.85, r: 0.28 }, flt: { type: 'lowpass', cut: 2100, q: 0.8, env: 0.4, d: 0.3, track: 0.4, vel: 0.5 },
            body: [[330, 2.2, 4], [700, 2, 2.5]], noise: { g: 0.03, type: 'bandpass', f: 2200, q: 0.8, dec: 0 },
            vib: { rate: 5.0, depth: 13, delay: 0.4 }, gain: 0.95 } },
          { name: 'Silver Concert Flute', tag: 'Airy breath & pure tone', fam: 'wind', icon: '\uD83C\uDFB5', spec: {
            parts: [{ h: [1, 0.16, 0.07, 0.03, 0.012], dec: 0 }],
            amp: { a: 0.06, d: 0.2, s: 0.9, r: 0.12 }, flt: { type: 'lowpass', cut: 5000, q: 0.7, env: 0.2, d: 0.2, track: 0.3, vel: 0.4 },
            noise: { g: 0.11, type: 'bandpass', f: 3200, q: 0.6, dec: 0 }, vib: { rate: 4.6, depth: 10, delay: 0.3 }, gain: 1.05 } },
          { name: 'Classic Alto Saxophone', tag: 'Breathy jazz alto', fam: 'wind', icon: '\uD83C\uDFB7', spec: {
            parts: [{ h: [1, 0.5, 0.72, 0.36, 0.5, 0.26, 0.3, 0.16, 0.14, 0.08, 0.06, 0.03], dec: 0 }],
            amp: { a: 0.045, d: 0.25, s: 0.85, r: 0.12 }, flt: { type: 'lowpass', cut: 2400, q: 1.0, env: 0.7, d: 0.25, track: 0.45, vel: 0.8 },
            body: [[800, 1.5, 3], [1600, 1.5, 2.5]], noise: { g: 0.07, type: 'bandpass', f: 2200, q: 0.7, dec: 0 },
            vib: { rate: 5.4, depth: 14, delay: 0.4 }, gain: 0.95 } },
          { name: 'Warm Trumpet', tag: 'Round brass, soft bite', fam: 'brass', icon: '\uD83C\uDFBA', spec: {
            parts: [{ h: [0.7, 1, 0.85, 0.7, 0.55, 0.42, 0.3, 0.22, 0.15, 0.1, 0.06, 0.04], dec: 0 }],
            amp: { a: 0.035, d: 0.2, s: 0.82, r: 0.1 }, flt: { type: 'lowpass', cut: 1500, q: 1.2, env: 1.5, d: 0.22, track: 0.5, vel: 1.1 },
            body: [[1200, 1.2, 3], [2400, 1.5, 2]], noise: { g: 0.05, type: 'bandpass', f: 2500, q: 0.8, dec: 0.05 },
            vib: { rate: 5.0, depth: 7, delay: 0.45 }, gain: 0.95 } },
          { name: 'Orchestral French Horn', tag: 'Dark, noble horn', fam: 'brass', icon: '\uD83C\uDFBA', spec: {
            parts: [{ h: [1, 0.8, 0.55, 0.38, 0.24, 0.15, 0.09, 0.05, 0.03], det: -3, gain: 0.55, dec: 0 },
                    { h: [1, 0.8, 0.55, 0.38, 0.24, 0.15, 0.09, 0.05, 0.03], det: 3, gain: 0.55, dec: 0 }],
            amp: { a: 0.09, d: 0.3, s: 0.85, r: 0.2 }, flt: { type: 'lowpass', cut: 850, q: 1.0, env: 1.2, d: 0.35, track: 0.45, vel: 0.9 },
            body: [[450, 1.5, 3]], gain: 1.05 } },
          { name: 'Woodwind Clarinet', tag: 'Hollow odd-harmonic reed', fam: 'wind', icon: '\uD83C\uDFB5', spec: {
            parts: [{ h: [1, 0.04, 0.62, 0.03, 0.36, 0.02, 0.2, 0.02, 0.1, 0.01, 0.05], dec: 0 }],
            amp: { a: 0.04, d: 0.2, s: 0.9, r: 0.1 }, flt: { type: 'lowpass', cut: 2600, q: 0.8, env: 0.4, d: 0.2, track: 0.4, vel: 0.6 },
            body: [[1500, 1.5, 2.5]], noise: { g: 0.035, type: 'bandpass', f: 2000, q: 0.8, dec: 0 },
            vib: { rate: 4.5, depth: 5, delay: 0.5 }, gain: 1.0 } }
        ] },
        { name: 'Acoustic Mallets & World', items: [
          { name: 'Wood Marimba', tag: 'Warm rosewood bars', fam: 'keys', icon: '\uD83E\uDEB5', spec: {
            parts: [{ h: [1, 0.02, 0.01, 0.22, 0.01, 0.005, 0.03], dec: 0.9 }, { h: [1], ratio: 9.2, gain: 0.04, dec: 0.08 }],
            amp: { a: 0.002, d: 0.8, s: 0.0, r: 0.15 }, flt: { type: 'lowpass', cut: 5000, q: 0.7, env: 0.3, d: 0.2, track: 0.4, vel: 0.6 },
            body: [[220, 2, 3]], noise: { g: 0.14, type: 'bandpass', f: 900, q: 1.5, dec: 0.012 }, gain: 1.1 } },
          { name: 'Jazz Vibraphone', tag: 'Metal bars & motor tremolo', fam: 'keys', icon: '\u2728', spec: {
            parts: [{ h: [1, 0.01, 0.005, 0.28, 0.0, 0.0, 0.0, 0.0, 0.06], dec: 3.2 }],
            amp: { a: 0.002, d: 3.0, s: 0.0, r: 0.35 }, flt: { type: 'lowpass', cut: 6000, q: 0.7, env: 0.2, d: 0.3, track: 0.3, vel: 0.5 },
            noise: { g: 0.08, type: 'bandpass', f: 1800, q: 2, dec: 0.008 }, trem: { rate: 4.6, depth: 0.45 }, gain: 1.05 } },
          { name: 'African Kalimba', tag: 'Thumb-piano tine pluck', fam: 'keys', icon: '\uD83E\uDD41', spec: {
            parts: [{ h: [1, 0.05, 0.02, 0.01], dec: 1.3 }, { h: [1], ratio: 5.4, gain: 0.22, dec: 0.18 }, { h: [1], ratio: 8.9, gain: 0.06, dec: 0.06 }],
            amp: { a: 0.002, d: 1.2, s: 0.0, r: 0.2 }, flt: { type: 'lowpass', cut: 6500, q: 0.7, env: 0.2, d: 0.2, track: 0.3, vel: 0.5 },
            body: [[400, 3, 3]], noise: { g: 0.1, type: 'bandpass', f: 3000, q: 2, dec: 0.006 }, gain: 1.05 } },
          { name: 'Music Box Celesta', tag: 'Delicate music-box bells', fam: 'keys', icon: '\uD83C\uDFB6', spec: {
            parts: [{ h: [1, 0.02, 0.08], dec: 2.2 }, { h: [1], ratio: 3.93, gain: 0.16, dec: 0.7 }, { h: [1], ratio: 2, gain: 0.12, dec: 1.2 }],
            amp: { a: 0.002, d: 2.0, s: 0.0, r: 0.3 }, flt: { type: 'lowpass', cut: 9000, q: 0.7, env: 0, d: 0.2, track: 0.2, vel: 0.4 },
            noise: { g: 0.05, type: 'highpass', f: 5000, q: 0.7, dec: 0.005 }, gain: 1.0 } }
        ] }
      ]
    },
    {
      id: 'keys', name: 'Keyboards', icon: '\uD83C\uDFB9', accent: '#7cc4ff',
      subtitle: 'Acoustic pianos, vintage electric pianos, organs',
      groups: [
        { name: 'Acoustic Pianos', items: [
          { name: 'Studio Upright Piano', tag: 'Close, woody upright', fam: 'keys', icon: '\uD83C\uDFB9', spec: {
            parts: [{ h: [1, 0.55, 0.32, 0.2, 0.12, 0.08, 0.05, 0.03, 0.02], det: -1.5, gain: 0.55, dec: 2.6, inh: 0.0004 },
                    { h: [1, 0.55, 0.32, 0.2, 0.12, 0.08, 0.05, 0.03, 0.02], det: 2.5, gain: 0.5, dec: 2.6, inh: 0.0004 }],
            amp: { a: 0.003, d: 2.4, s: 0.0, r: 0.2 }, flt: { type: 'lowpass', cut: 3000, q: 0.7, env: 1.3, d: 0.7, track: 0.55, vel: 1.2 },
            body: [[120, 1.5, 3], [600, 1.5, 1.5]], noise: { g: 0.1, type: 'bandpass', f: 1200, q: 0.8, dec: 0.014 }, gain: 1.0 } },
          { name: 'Felt Lo-Fi Piano', tag: 'Muted felt hammers, warm', fam: 'keys', icon: '\uD83C\uDF19', spec: {
            parts: [{ h: [1, 0.3, 0.1, 0.04, 0.015], det: -4, gain: 0.55, dec: 2.2 }, { h: [1, 0.3, 0.1, 0.04, 0.015], det: 5, gain: 0.5, dec: 2.2 }],
            amp: { a: 0.008, d: 2.0, s: 0.0, r: 0.3 }, flt: { type: 'lowpass', cut: 1300, q: 0.7, env: 0.6, d: 0.6, track: 0.4, vel: 0.7 },
            body: [[180, 1.5, 3]], noise: { g: 0.07, type: 'lowpass', f: 900, q: 0.7, dec: 0.03 },
            vib: { rate: 0.7, depth: 4, delay: 0 }, trem: { rate: 0.5, depth: 0.08 }, gain: 1.15 } },
          { name: 'Bright Pop Grand Piano', tag: 'Sparkling pop grand', fam: 'keys', icon: '\u2B50', spec: {
            parts: [{ h: [1, 0.7, 0.52, 0.4, 0.3, 0.23, 0.17, 0.13, 0.1, 0.07, 0.05, 0.035, 0.025], det: -1, gain: 0.55, dec: 3.4, inh: 0.0003 },
                    { h: [1, 0.7, 0.52, 0.4, 0.3, 0.23, 0.17, 0.13, 0.1, 0.07, 0.05, 0.035, 0.025], det: 2, gain: 0.5, dec: 3.4, inh: 0.0003 }],
            amp: { a: 0.002, d: 3.2, s: 0.0, r: 0.22 }, flt: { type: 'lowpass', cut: 5200, q: 0.7, env: 1.2, d: 0.9, track: 0.55, vel: 1.2 },
            body: [[100, 1.2, 2]], noise: { g: 0.12, type: 'highpass', f: 2500, q: 0.7, dec: 0.01 }, gain: 0.95 } },
          { name: 'Honky-Tonk Saloon Piano', tag: 'Detuned tack-piano saloon', fam: 'keys', icon: '\uD83E\uDD20', spec: {
            parts: [{ h: [1, 0.75, 0.6, 0.48, 0.38, 0.3, 0.23, 0.17, 0.12, 0.08, 0.05], det: -17, gain: 0.55, dec: 2.2 },
                    { h: [1, 0.75, 0.6, 0.48, 0.38, 0.3, 0.23, 0.17, 0.12, 0.08, 0.05], det: 19, gain: 0.55, dec: 2.2 }],
            amp: { a: 0.002, d: 2.0, s: 0.0, r: 0.18 }, flt: { type: 'lowpass', cut: 4600, q: 0.9, env: 1.1, d: 0.6, track: 0.5, vel: 1.1 },
            body: [[2200, 1.5, 3]], noise: { g: 0.14, type: 'highpass', f: 3000, q: 0.7, dec: 0.01 }, gain: 0.95 } }
        ] },
        { name: 'Vintage Electric Pianos', items: [
          { name: 'Rhodes MkI Suitcase', tag: 'Bell tine & bark', fam: 'keys', icon: '\uD83C\uDFB9', spec: {
            parts: [{ h: [1, 0.08, 0.03], dec: 3.0, fm: { ratio: 1, index: 1.6, dec: 0.35 } },
                    { h: [1], ratio: 1, gain: 0.25, dec: 0.5, fm: { ratio: 14, index: 2.2, dec: 0.12 } }],
            amp: { a: 0.003, d: 2.8, s: 0.0, r: 0.25 }, flt: { type: 'lowpass', cut: 3800, q: 0.7, env: 0.6, d: 0.5, track: 0.4, vel: 1.0 },
            trem: { rate: 4.2, depth: 0.22 }, gain: 1.0 } },
          { name: 'Wurlitzer 200A Electric Piano', tag: 'Reedy bark, driven', fam: 'keys', icon: '\uD83C\uDFB9', spec: {
            parts: [{ h: [1, 0.55, 0.62, 0.3, 0.34, 0.16, 0.18, 0.08, 0.08, 0.04], dec: 2.2 }],
            amp: { a: 0.003, d: 2.0, s: 0.0, r: 0.18 }, flt: { type: 'lowpass', cut: 2600, q: 1.0, env: 1.0, d: 0.4, track: 0.45, vel: 1.2 },
            body: [[900, 1.2, 2.5]], drive: 0.35, trem: { rate: 5.4, depth: 0.25 }, gain: 0.95 } },
          { name: 'DX Crystal Electric Piano', tag: 'Glassy FM tine keys', fam: 'keys', icon: '\uD83D\uDC8E', spec: {
            parts: [{ h: [1], dec: 2.6, fm: { ratio: 1, index: 2.4, dec: 1.1 } }, { h: [1], ratio: 2, gain: 0.12, dec: 1.2 }],
            amp: { a: 0.002, d: 2.4, s: 0.0, r: 0.25 }, flt: { type: 'lowpass', cut: 8000, q: 0.7, env: 0, d: 0.3, track: 0.2, vel: 0.5 }, gain: 0.95 } },
          { name: 'Funk Clavinet D6', tag: 'Percussive funky clav', fam: 'keys', icon: '\uD83D\uDD25', spec: {
            parts: [{ wave: 'sawtooth', dec: 1.2 }, { wave: 'square', ratio: 1, det: 4, gain: 0.3, dec: 1.0 }],
            amp: { a: 0.002, d: 1.1, s: 0.12, r: 0.06 }, flt: { type: 'bandpass', cut: 1800, q: 1.6, env: 1.0, d: 0.25, track: 0.6, vel: 1.0 },
            body: [[2500, 1.5, 3]], noise: { g: 0.1, type: 'highpass', f: 3000, q: 0.7, dec: 0.008 }, drive: 0.25, gain: 1.0 } }
        ] },
        { name: 'Organs & Classic Keys', items: [
          { name: 'Hammond B3 Jazz Organ', tag: 'Drawbars 888000000 + key click', fam: 'keys', icon: '\uD83C\uDFB9', spec: {
            parts: [{ h: [0.8, 0.8, 0.8, 0, 0.5, 0, 0, 0.25], dec: 0 }],
            amp: { a: 0.006, d: 0.1, s: 1.0, r: 0.05 }, flt: { type: 'lowpass', cut: 7000, q: 0.7, env: 0, d: 0.2, track: 0.1, vel: 0.2 },
            noise: { g: 0.12, type: 'bandpass', f: 3500, q: 1.5, dec: 0.008 }, drive: 0.2, trem: { rate: 6.2, depth: 0.06 }, gain: 0.9 } },
          { name: 'Gospel Drawbar Organ', tag: 'Full 888888888 drawbars', fam: 'keys', icon: '\u26EA', spec: {
            parts: [{ h: [0.8, 0.75, 0.8, 0.7, 0.75, 0.6, 0.55, 0.6, 0.6], dec: 0 }],
            amp: { a: 0.006, d: 0.1, s: 1.0, r: 0.06 }, flt: { type: 'lowpass', cut: 8000, q: 0.7, env: 0, d: 0.2, track: 0.1, vel: 0.2 },
            noise: { g: 0.12, type: 'bandpass', f: 4000, q: 1.5, dec: 0.008 }, drive: 0.3, gain: 0.85 } },
          { name: 'Cathedral Pipe Organ', tag: 'Principal chorus pipes', fam: 'keys', icon: '\uD83C\uDFF0', spec: {
            parts: [{ h: [1, 0.5, 0.35, 0.25, 0.12, 0.08, 0.05, 0.04], dec: 0 }, { h: [1, 0.4, 0.2, 0.1], ratio: 2, gain: 0.35, dec: 0 },
                    { h: [1, 0.3, 0.15], ratio: 4, gain: 0.18, dec: 0 }, { h: [1], ratio: 0.5, gain: 0.3, dec: 0 }],
            amp: { a: 0.05, d: 0.1, s: 1.0, r: 0.35 }, flt: { type: 'lowpass', cut: 5500, q: 0.7, env: 0, d: 0.2, track: 0.2, vel: 0.2 },
            noise: { g: 0.04, type: 'bandpass', f: 2500, q: 0.8, dec: 0 }, gain: 0.85 } },
          { name: 'Baroque Harpsichord', tag: 'Quill-plucked double strings', fam: 'keys', icon: '\uD83C\uDFBC', spec: {
            parts: [{ h: [0.6, 1, 0.8, 0.75, 0.6, 0.55, 0.45, 0.4, 0.32, 0.26, 0.2, 0.15, 0.1, 0.07], dec: 1.4 },
                    { h: [0.6, 1, 0.8, 0.75, 0.6, 0.55, 0.45, 0.4, 0.32, 0.26, 0.2, 0.15], ratio: 2, gain: 0.3, dec: 0.9 }],
            amp: { a: 0.002, d: 1.3, s: 0.0, r: 0.08 }, flt: { type: 'lowpass', cut: 6500, q: 0.8, env: 0.5, d: 0.4, track: 0.4, vel: 0.4 },
            noise: { g: 0.12, type: 'highpass', f: 4000, q: 0.7, dec: 0.006 }, gain: 0.9 } },
          { name: 'Parisian Accordion', tag: 'Musette reeds, beating chorus', fam: 'keys', icon: '\uD83C\uDFB9', spec: {
            parts: [{ h: [1, 0.7, 0.55, 0.42, 0.34, 0.26, 0.2, 0.15, 0.11, 0.08, 0.05], det: -13, gain: 0.5, dec: 0 },
                    { h: [1, 0.7, 0.55, 0.42, 0.34, 0.26, 0.2, 0.15, 0.11, 0.08, 0.05], det: 0, gain: 0.5, dec: 0 },
                    { h: [1, 0.7, 0.55, 0.42, 0.34, 0.26, 0.2, 0.15, 0.11, 0.08, 0.05], det: 14, gain: 0.5, dec: 0 }],
            amp: { a: 0.03, d: 0.15, s: 0.95, r: 0.08 }, flt: { type: 'lowpass', cut: 3400, q: 0.9, env: 0.3, d: 0.2, track: 0.4, vel: 0.4 },
            body: [[1100, 1.5, 3], [2600, 1.5, 2]], gain: 0.85 } }
        ] }
      ]
    },
    {
      id: 'bass', name: 'Bass', icon: '\uD83C\uDFB8', accent: '#ff8a65',
      subtitle: 'Upright, electric, 808 & synth basses',
      groups: [
        { name: 'Acoustic & Electric Bass', items: [
          { name: 'Jazz Upright Bass', tag: 'Woody upright thump', fam: 'bass', icon: '\uD83C\uDFBB', spec: {
            parts: [{ h: [1, 0.55, 0.3, 0.16, 0.08, 0.04, 0.02], dec: 1.6 }],
            amp: { a: 0.006, d: 1.4, s: 0.0, r: 0.16 }, flt: { type: 'lowpass', cut: 1100, q: 0.8, env: 1.0, d: 0.3, track: 0.4, vel: 0.9 },
            body: [[70, 2.5, 5], [140, 2.5, 4], [280, 2, 2]], noise: { g: 0.12, type: 'lowpass', f: 700, q: 0.8, dec: 0.03 }, gain: 1.15 } },
          { name: 'Fretless Jazz Bass', tag: 'Smooth mwah fretless', fam: 'bass', icon: '\uD83C\uDFB8', spec: {
            parts: [{ h: [1, 0.6, 0.38, 0.22, 0.13, 0.07, 0.04, 0.02], dec: 2.0 }],
            amp: { a: 0.012, d: 1.8, s: 0.25, r: 0.16 }, flt: { type: 'lowpass', cut: 900, q: 2.2, env: 1.3, d: 0.35, track: 0.4, vel: 1.0 },
            body: [[120, 2, 3]], vib: { rate: 4.8, depth: 8, delay: 0.35 }, gain: 1.1 } },
          { name: 'Fingerstyle P-Bass', tag: 'Classic fingered P-bass', fam: 'bass', icon: '\uD83C\uDFB8', spec: {
            parts: [{ h: [1, 0.7, 0.45, 0.3, 0.2, 0.13, 0.08, 0.05, 0.03], dec: 2.2 }],
            amp: { a: 0.004, d: 2.0, s: 0.3, r: 0.1 }, flt: { type: 'lowpass', cut: 1300, q: 0.9, env: 1.1, d: 0.35, track: 0.45, vel: 1.0 },
            body: [[90, 1.5, 3], [700, 1.2, 2]], noise: { g: 0.06, type: 'bandpass', f: 1400, q: 1, dec: 0.012 }, gain: 1.1 } },
          { name: 'Slap Funk Bass', tag: 'Thumb slap & pop', fam: 'bass', icon: '\uD83D\uDC4B', spec: {
            parts: [{ h: [1, 0.8, 0.65, 0.55, 0.45, 0.38, 0.3, 0.24, 0.18, 0.13, 0.09, 0.06], dec: 1.4 }],
            amp: { a: 0.002, d: 1.2, s: 0.15, r: 0.08 }, flt: { type: 'lowpass', cut: 2200, q: 1.4, env: 1.8, d: 0.16, track: 0.5, vel: 1.2 },
            body: [[800, 1.5, 2], [2800, 1.5, 4]], noise: { g: 0.3, type: 'bandpass', f: 3200, q: 1.2, dec: 0.018 }, drive: 0.2, gain: 1.0 } },
          { name: 'Picked Rock Bass', tag: 'Aggressive pick attack', fam: 'bass', icon: '\u26A1', spec: {
            parts: [{ wave: 'sawtooth', dec: 2.0 }, { h: [1], ratio: 0.5, gain: 0.25, dec: 2.0 }],
            amp: { a: 0.003, d: 1.8, s: 0.45, r: 0.08 }, flt: { type: 'lowpass', cut: 1500, q: 1.3, env: 1.4, d: 0.3, track: 0.5, vel: 1.1 },
            noise: { g: 0.12, type: 'highpass', f: 2500, q: 0.7, dec: 0.01 }, drive: 0.4, gain: 0.95 } },
          { name: 'Motown Flatwound Bass', tag: 'Round, muted flatwounds', fam: 'bass', icon: '\uD83C\uDFB5', spec: {
            parts: [{ h: [1, 0.35, 0.12, 0.05, 0.02], dec: 1.1 }],
            amp: { a: 0.006, d: 0.9, s: 0.1, r: 0.1 }, flt: { type: 'lowpass', cut: 650, q: 0.8, env: 0.6, d: 0.25, track: 0.35, vel: 0.7 },
            body: [[80, 1.5, 3]], gain: 1.2 } },
          { name: 'Muted Sub P-Bass', tag: 'Palm-muted subby P-bass', fam: 'bass', icon: '\uD83E\uDD2B', spec: {
            parts: [{ h: [1, 0.25, 0.08, 0.02], dec: 0.6 }, { h: [1], ratio: 0.5, gain: 0.3, dec: 0.6 }],
            amp: { a: 0.004, d: 0.5, s: 0.0, r: 0.08 }, flt: { type: 'lowpass', cut: 480, q: 0.8, env: 0.5, d: 0.15, track: 0.3, vel: 0.6 },
            noise: { g: 0.05, type: 'lowpass', f: 500, q: 0.7, dec: 0.015 }, gain: 1.25 } }
        ] },
        { name: 'Modern & Synth Bass', items: [
          { name: 'Deep 808 Sub Bass', tag: 'Pitch-drop 808 boom', fam: 'bass', icon: '\uD83D\uDCA5', spec: {
            parts: [{ h: [1, 0.12, 0.04], dec: 2.6, drop: { st: 14, time: 0.07 } }],
            amp: { a: 0.003, d: 2.4, s: 0.35, r: 0.25 }, flt: { type: 'lowpass', cut: 900, q: 0.7, env: 0, d: 0.2, track: 0.2, vel: 0.3 },
            drive: 0.3, gain: 1.2 } },
          { name: 'Moog Analog Bass', tag: 'Ladder-filter analog bass', fam: 'bass', icon: '\uD83C\uDF9B', spec: {
            parts: [{ wave: 'sawtooth', gain: 0.6, dec: 0 }, { wave: 'square', ratio: 0.5, gain: 0.45, dec: 0 }],
            amp: { a: 0.004, d: 0.5, s: 0.7, r: 0.1 }, flt: { type: 'lowpass', cut: 420, q: 4.5, env: 2.4, d: 0.28, track: 0.5, vel: 1.1 },
            drive: 0.25, gain: 1.0 } },
          { name: 'Punchy Reese Bass', tag: 'Detuned beating reese', fam: 'bass', icon: '\uD83C\uDF0A', spec: {
            parts: [{ wave: 'sawtooth', det: -16, gain: 0.55, dec: 0 }, { wave: 'sawtooth', det: 16, gain: 0.55, dec: 0 }, { h: [1], ratio: 0.5, gain: 0.35, dec: 0 }],
            amp: { a: 0.006, d: 0.3, s: 0.85, r: 0.12 }, flt: { type: 'lowpass', cut: 900, q: 1.6, env: 0.8, d: 0.4, track: 0.4, vel: 0.7 },
            drive: 0.35, gain: 0.95 } },
          { name: 'Acid 303 Bass', tag: 'Squelchy resonant 303', fam: 'bass', icon: '\uD83E\uDDEA', spec: {
            parts: [{ wave: 'sawtooth', dec: 0 }],
            amp: { a: 0.003, d: 0.35, s: 0.5, r: 0.07 }, flt: { type: 'lowpass', cut: 320, q: 12, env: 3.2, d: 0.22, track: 0.6, vel: 1.2 },
            drive: 0.45, gain: 0.9 } },
          { name: 'Funk Synth Bass', tag: 'Snappy octave synth funk', fam: 'bass', icon: '\uD83D\uDD7A', spec: {
            parts: [{ wave: 'square', gain: 0.55, dec: 0 }, { wave: 'sawtooth', ratio: 2, gain: 0.3, dec: 0 }],
            amp: { a: 0.003, d: 0.25, s: 0.55, r: 0.07 }, flt: { type: 'lowpass', cut: 700, q: 3.0, env: 2.2, d: 0.16, track: 0.55, vel: 1.2 },
            drive: 0.2, gain: 0.95 } },
          { name: 'House Pluck Bass', tag: 'Tight filtered house pluck', fam: 'bass', icon: '\uD83C\uDFE0', spec: {
            parts: [{ wave: 'sawtooth', gain: 0.6, dec: 0.5 }, { wave: 'square', ratio: 0.5, gain: 0.4, dec: 0.5 }],
            amp: { a: 0.002, d: 0.32, s: 0.0, r: 0.06 }, flt: { type: 'lowpass', cut: 500, q: 2.5, env: 2.6, d: 0.14, track: 0.5, vel: 1.1 },
            gain: 1.1 } }
        ] }
      ]
    }
  ];

  /* Existing instruments shown inside the new banks for quick access (not re-registered). */
  var EXISTING_LINKS = { bass: [{ name: 'Acoustic Upright Bass', tag: 'Spark acoustic upright', icon: '\uD83C\uDFBB', group: 'Acoustic & Electric Bass' }] };

  COLLECTIONS.forEach(function (c) {
    S.collections.push(c);
    c.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        it.collection = c.id; it.group = g.name; it.accent = c.accent;
        S.presets.push(it); S.byName[it.name] = it;
      });
    });
  });
  function owns(name) { return !!(name && Object.prototype.hasOwnProperty.call(S.byName, name)); }
  S.owns = owns;
  S.names = function () { return S.presets.map(function (p) { return p.name; }); };

  /* ================================================================
     2. DSP
     ================================================================ */
  var liveVoices = [];
  var voiceSeq = 0;
  var bendCents = 0;
  var pedal = false;
  var pendingConfirm = {};
  var waveCache = typeof WeakMap === 'function' ? new WeakMap() : null;

  function midiHz(m) {
    var a4 = 440;
    try { var SP = window.galaSparkSoundPro; if (SP && SP.settings && SP.settings().a4) a4 = SP.settings().a4; } catch (e) {}
    return a4 * Math.pow(2, (m - 69) / 12);
  }
  function isOffline(c) {
    return (typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext) || typeof c.startRendering === 'function';
  }
  function classifyCall(c, t) {
    if (isOffline(c)) return 'offline';
    var st = '';
    try { st = String(new Error().stack || ''); } catch (e) {}
    if (/scheduleStep|songScheduleStep|scheduleTakesAt/.test(st)) return 'scheduled';
    if (/perfKey|noteOn|SparkKeys|kbOn/.test(st)) return 'live';
    return (t > c.currentTime + 0.015) ? 'scheduled' : 'preview';
  }

  function periodic(c, h) {
    var key = h.join(',');
    var m = null;
    if (waveCache) { m = waveCache.get(c); if (!m) { m = {}; waveCache.set(c, m); } if (m[key]) return m[key]; }
    var real = new Float32Array(h.length + 1), imag = new Float32Array(h.length + 1);
    for (var i = 0; i < h.length; i++) imag[i + 1] = num(h[i], 0);
    var w = c.createPeriodicWave(real, imag, { disableNormalization: false });
    if (m) m[key] = w;
    return w;
  }
  var noiseCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function noiseBuffer(c) {
    if (noiseCache && noiseCache.has(c)) return noiseCache.get(c);
    var len = Math.floor(c.sampleRate * 1.5);
    var b = c.createBuffer(1, len, c.sampleRate);
    var d = b.getChannelData(0);
    var seed = 22222;
    for (var i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 1073741823.5) - 1; }
    if (noiseCache) noiseCache.set(c, b);
    return b;
  }
  var curveCache = {};
  function driveCurve(amount) {
    var k = Math.round(amount * 100);
    if (curveCache[k]) return curveCache[k];
    var n = 1024, curve = new Float32Array(n), amt = 1 + amount * 12;
    for (var i = 0; i < n; i++) { var x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(x * amt) / Math.tanh(amt); }
    curveCache[k] = curve;
    return curve;
  }

  function buildVoice(c, dest, preset, midi, vel, t, opts) {
    opts = opts || {};
    var sp = preset.spec;
    var f0 = clamp(midiHz(midi), 16, 12000);
    var A = sp.amp || {};
    var a = clamp(num(A.a, 0.005), 0.0015, 3);
    var d = clamp(num(A.d, 1.0), 0.02, 8);
    var s = clamp(num(A.s, 0), 0, 1);
    var r = clamp(num(A.r, 0.15), 0.02, 4);
    vel = clamp(vel, 0.05, 1.25);

    /* output chain: [drive] -> filter -> body peaks -> amp -> [trem] -> dest */
    var amp = c.createGain();
    var peak = clamp(0.30 * num(sp.gain, 1) * Math.pow(vel, 1.25), 0.004, 0.6);
    var sus = peak * s;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + a);
    if (s < 0.02) {
      /* natural decay to silence (plucked / struck) */
      amp.gain.setTargetAtTime(0, t + a, d / 4.6);
    } else {
      amp.gain.setTargetAtTime(sus, t + a, d / 3.2);
    }
    var tail = s < 0.02 ? (a + d * 1.6 + 0.05) : Infinity;

    var out = amp;
    if (sp.trem && sp.trem.depth > 0) {
      var tg = c.createGain();
      tg.gain.setValueAtTime(1, t);
      amp.connect(tg);
      var tl = c.createOscillator(); tl.type = 'sine'; tl.frequency.setValueAtTime(clamp(sp.trem.rate, 0.05, 20), t);
      var td = c.createGain(); td.gain.setValueAtTime(clamp(sp.trem.depth, 0, 0.9) * 0.5, t);
      tl.connect(td); td.connect(tg.gain);
      tl.start(t);
      out = tg;
      var tremOsc = tl;
    }
    out.connect(dest);

    var F = sp.flt || {};
    var flt = c.createBiquadFilter();
    flt.type = F.type || 'lowpass';
    var kt = Math.pow(f0 / 261.63, clamp(num(F.track, 0.4), 0, 1));
    var vs = 1 + (vel - 0.8) * clamp(num(F.vel, 0.6), 0, 2);
    var baseCut = clamp(num(F.cut, 3000) * kt * Math.max(0.25, vs), 30, 18000);
    var peakCut = clamp(baseCut * Math.pow(2, num(F.env, 0)), 30, 19000);
    flt.Q.setValueAtTime(clamp(num(F.q, 0.7), 0.1, 20), t);
    if (peakCut > baseCut * 1.01) {
      flt.frequency.setValueAtTime(peakCut, t);
      flt.frequency.setTargetAtTime(baseCut, t + a, clamp(num(F.d, 0.3), 0.01, 4) / 3);
    } else {
      flt.frequency.setValueAtTime(baseCut, t);
    }
    flt.connect(amp);

    var head = flt;
    if (sp.body && sp.body.length) {
      for (var bi = sp.body.length - 1; bi >= 0; bi--) {
        var b = sp.body[bi];
        var pk = c.createBiquadFilter();
        pk.type = 'peaking';
        pk.frequency.setValueAtTime(clamp(b[0], 20, 18000), t);
        pk.Q.setValueAtTime(clamp(b[1], 0.1, 18), t);
        pk.gain.setValueAtTime(clamp(b[2], -24, 18), t);
        pk.connect(head);
        head = pk;
      }
    }
    var input = head;
    if (sp.drive && sp.drive > 0 && typeof c.createWaveShaper === 'function') {
      var ws = c.createWaveShaper();
      ws.curve = driveCurve(clamp(sp.drive, 0, 1));
      ws.oversample = '2x';
      ws.connect(head);
      input = ws;
    }

    var nodes = [], oscs = [];
    if (tremOsc) nodes.push(tremOsc);

    var vibGain = null;
    if (sp.vib && sp.vib.depth > 0) {
      var vl = c.createOscillator(); vl.type = 'sine'; vl.frequency.setValueAtTime(clamp(sp.vib.rate, 0.05, 20), t);
      vibGain = c.createGain();
      var vd = clamp(sp.vib.delay, 0, 3);
      vibGain.gain.setValueAtTime(vd > 0 ? 0 : sp.vib.depth, t);
      if (vd > 0) vibGain.gain.linearRampToValueAtTime(sp.vib.depth, t + vd + 0.25);
      vl.connect(vibGain); vl.start(t); nodes.push(vl);
    }

    (sp.parts || []).forEach(function (p) {
      var ratio = num(p.ratio, 1);
      var pf = f0 * ratio;
      var o = c.createOscillator();
      if (p.h) { try { o.setPeriodicWave(periodic(c, p.h)); } catch (e) { o.type = 'triangle'; } }
      else o.type = p.wave || 'sawtooth';
      if (p.drop && p.drop.st) {
        o.frequency.setValueAtTime(clamp(pf * Math.pow(2, p.drop.st / 12), 10, 18000), t);
        o.frequency.exponentialRampToValueAtTime(clamp(pf, 10, 18000), t + Math.max(0.01, num(p.drop.time, 0.06)));
      } else {
        o.frequency.setValueAtTime(clamp(pf, 10, 20000), t);
      }
      var det = num(p.det, 0);
      if (p.inh) det += 0; /* inharmonicity handled per partial below */
      o.detune.setValueAtTime(det + bendCents, t);
      o._baseDet = det;
      if (vibGain) vibGain.connect(o.detune);
      var g = c.createGain();
      var pg = clamp(num(p.gain, 1), 0, 2);
      var pdec = num(p.dec, 0);
      g.gain.setValueAtTime(pg, t);
      if (pdec > 0) g.gain.setTargetAtTime(pg * 0.0008, t, pdec / 6.9);
      o.connect(g);
      var tailNode = g;
      if (p.pan && typeof c.createStereoPanner === 'function') {
        var pn = c.createStereoPanner(); pn.pan.setValueAtTime(clamp(p.pan, -1, 1), t); g.connect(pn); tailNode = pn;
      }
      tailNode.connect(input);
      if (p.fm && p.fm.index > 0) {
        var mo = c.createOscillator(); mo.type = 'sine';
        mo.frequency.setValueAtTime(clamp(pf * num(p.fm.ratio, 1), 0.1, 20000), t);
        var mg = c.createGain();
        var idx = pf * num(p.fm.index, 1) * (0.35 + 0.65 * vel);
        mg.gain.setValueAtTime(idx, t);
        mg.gain.setTargetAtTime(idx * 0.02, t, clamp(num(p.fm.dec, 0.3), 0.01, 4) / 3);
        mo.connect(mg); mg.connect(o.frequency);
        mo.start(t); nodes.push(mo);
      }
      o.start(t); oscs.push(o); nodes.push(o);
    });

    if (sp.noise && sp.noise.g > 0) {
      var N = sp.noise;
      var src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      src.loop = !(N.dec > 0);
      var nf = c.createBiquadFilter();
      nf.type = N.type || 'bandpass';
      nf.frequency.setValueAtTime(clamp(num(N.f, 2000) * Math.pow(f0 / 261.63, 0.35), 30, 18000), t);
      nf.Q.setValueAtTime(clamp(num(N.q, 1), 0.1, 18), t);
      var ng = c.createGain();
      var nAmt = N.g * (0.4 + 0.6 * vel);
      ng.gain.setValueAtTime(nAmt, t);
      if (N.dec > 0) ng.gain.setTargetAtTime(0, t, N.dec / 4.6);
      else ng.gain.setValueAtTime(nAmt * 0.8, t);
      src.connect(nf); nf.connect(ng); ng.connect(input);
      src.start(t);
      if (N.dec > 0) { try { src.stop(t + N.dec * 3 + 0.05); } catch (e) {} }
      nodes.push(src);
    }

    var oneShot = s < 0.02;
    var v = {
      id: ++voiceSeq, c: c, preset: preset, midi: midi, vel: vel, amp: amp, flt: flt,
      oscs: oscs, nodes: nodes, r: r, oneShot: oneShot,
      naturalEnd: oneShot ? t + tail : Infinity, endAt: oneShot ? t + tail : Infinity,
      released: false, sustained: false, held: false, src: opts.src || 'live', t0: t
    };
    if (oneShot) stopNodes(v, t + tail + 0.05);
    else if (sp.noise && !(sp.noise.dec > 0)) { /* sustained breath noise stops on release */ }
    return v;
  }

  function stopNodes(v, at) {
    if (!isFinite(at)) return;
    v.nodes.forEach(function (n) { try { n.stop(at); } catch (e) {} });
  }
  function rampOff(v, t, dur) {
    var g = v.amp.gain;
    var rel = Math.max(0.008, num(dur, 0.1));
    t = Math.max(t, 0);
    try {
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(t);
      else { var cur = g.value; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0, num(cur, 0)), t); }
      g.setTargetAtTime(0, t, rel / 4);
      g.linearRampToValueAtTime(0, t + rel + 0.02);
    } catch (e) { try { g.setTargetAtTime(0, t, rel / 4); } catch (e2) {} }
    v.endAt = Math.min(v.endAt, t + rel + 0.03);
    stopNodes(v, t + rel + 0.05);
  }
  function releaseVoice(v, fast) {
    if (!v || v.released) return;
    v.released = true; v.sustained = false;
    rampOff(v, v.c.currentTime, fast ? 0.012 : v.r);
  }
  function pruneLive() {
    liveVoices = liveVoices.filter(function (v) { try { return v.endAt > v.c.currentTime && !v.dead; } catch (e) { return false; } });
  }
  function stealIfFull() {
    pruneLive();
    while (liveVoices.length >= 28) {
      var victim = null;
      for (var i = 0; i < liveVoices.length && !victim; i++) if (liveVoices[i].released) victim = liveVoices[i];
      if (!victim) victim = liveVoices[0];
      if (!victim) break;
      releaseVoice(victim, true);
      liveVoices.splice(liveVoices.indexOf(victim), 1);
    }
  }

  function startLive(c, dest, preset, midi, vel, t, hold) {
    stealIfFull();
    liveVoices.forEach(function (v) { if (v.src === 'live' && v.midi === midi && !v.released) releaseVoice(v, true); });
    var v = buildVoice(c, dest, preset, midi, vel, t, { src: 'live' });
    liveVoices.push(v);
    S.stats.live++;
    if (!pendingConfirm[midi]) pendingConfirm[midi] = [];
    pendingConfirm[midi].push(v);
    var fallbackHold = Math.max(0.25, num(hold, 0.85));
    setTimeout(function () {
      var arr = pendingConfirm[midi];
      if (arr) { var idx = arr.indexOf(v); if (idx >= 0) arr.splice(idx, 1); }
      if (!v.held && !v.released) {
        v.released = true;
        rampOff(v, Math.max(v.c.currentTime + 0.005, t + fallbackHold), v.r);
      }
    }, 40);
    return v;
  }
  function confirmHeld(midi) {
    var arr = pendingConfirm[midi];
    if (!arr || !arr.length) return;
    arr.forEach(function (v) { v.held = true; });
    pendingConfirm[midi] = [];
  }
  function noteOffMidi(midi) {
    var arr = pendingConfirm[midi];
    if (arr && arr.length) { arr.forEach(function (v) { v.held = true; }); pendingConfirm[midi] = []; }
    liveVoices.forEach(function (v) {
      if (v.src !== 'live' || v.released) return;
      if (v.midi !== midi) return;
      if (pedal) { v.sustained = true; return; }
      releaseVoice(v, false);
    });
  }
  S.allOff = function (hard) { liveVoices.forEach(function (v) { releaseVoice(v, !!hard); }); pedal = false; };
  S.activeVoiceCount = function () { pruneLive(); return liveVoices.filter(function (v) { return !v.released; }).length; };

  /* ================================================================
     3. REGISTER + HOOK
     ================================================================ */
  function registerAll() {
    var L = lab();
    var G = window.galaGoldenV1;
    if (!L || typeof L.registerInst !== 'function' || !G || typeof G.hook !== 'function') return false;

    if (!S._hooked) {
      var origOwns = G.owns;
      var origHook = G.hook;
      G.owns = function (name) {
        return owns(name) || (typeof origOwns === 'function' ? origOwns.call(this, name) : false);
      };
      G.hook = function (c, dest, name, midi, t, hold, vol) {
        if (!owns(name)) return origHook.apply(this, arguments);
        try {
          var preset = S.byName[name];
          var kind = classifyCall(c, t);
          midi = Math.round(clamp(midi, 0, 127));
          t = Math.max(0, num(t, c.currentTime));
          var vel = clamp((vol == null ? 0.9 : vol) / 0.9, 0.05, 1.25);
          if (kind === 'live') { startLive(c, dest, preset, midi, Math.min(1.1, vel), t, hold); return; }
          if (kind === 'offline') S.stats.offline++; else if (kind === 'preview') S.stats.preview++; else S.stats.sched++;
          var v = buildVoice(c, dest, preset, midi, vel, t, { src: kind });
          if (kind !== 'offline') liveVoices.push(v);
          var end = t + Math.max(0.06, num(hold, 0.3));
          if (!v.oneShot || v.naturalEnd > end + v.r) {
            v.released = true;
            rampOff(v, end, v.r);
          }
        } catch (err) { oops('hook', err); }
      };
      S._hooked = true;
    }

    var existing = {};
    try { (L.instNames ? L.instNames() : []).forEach(function (n) { existing[n] = 1; }); } catch (e) {}
    var count = 0;
    S.presets.forEach(function (ins) {
      if (existing[ins.name]) { if (S.skipped.indexOf(ins.name) < 0) S.skipped.push(ins.name); return; }
      var sp = ins.spec;
      var def = { fam: ins.fam || 'keys', waves: [['triangle', 0, 0.5], ['sine', 0, 0.25]], a: num(sp.amp.a, 0.005), d: num(sp.amp.d, 0.8), s: num(sp.amp.s, 0), r: num(sp.amp.r, 0.15), fc: num(sp.flt && sp.flt.cut, 3000) };
      try {
        if (L.registerInst(ins.name, def, { license: 'Original Spark Acoustic \u00B7 Keyboards \u00B7 Bass Expansion \u2014 ' + ins.group })) count++;
      } catch (err) { oops('register ' + ins.name, err); }
    });
    S.registered = count;
    try { var SD = window.galaSparkDeepSpace; if (SD && typeof SD.renderBrowser === 'function') SD.renderBrowser(); } catch (e) {}
    hookNoteEvents();
    return count > 0 || S.skipped.length > 0;
  }

  function hookNoteEvents() {
    if (S._eventsHooked) return;
    var SP = window.galaSparkSoundPro;
    if (!SP || !SP.on) return;
    S._eventsHooked = true;
    SP.on('note', function (dd) {
      if (!dd) return;
      if (dd.on) { if (dd.src === 'kb' || dd.src === 'midi') confirmHeld(dd.sounding != null ? dd.sounding : dd.midi); }
      else noteOffMidi(dd.src === 'kb' ? dd.key : (dd.raw != null ? dd.raw : dd.midi));
    });
    SP.on('bend', function (dd) {
      bendCents = (dd && dd.cents) || 0;
      var now = 0;
      liveVoices.forEach(function (v) {
        if (v.released) return;
        now = v.c.currentTime;
        v.oscs.forEach(function (o) { try { o.detune.setTargetAtTime(o._baseDet + bendCents, now, 0.005); } catch (e) {} });
      });
    });
    SP.on('pedal', function (dd) {
      pedal = !!(dd && dd.on);
      if (!pedal) liveVoices.forEach(function (v) { if (v.sustained) releaseVoice(v, false); });
    });
    var origPanic = SP.panic;
    if (typeof origPanic === 'function' && !origPanic.__akb) {
      SP.panic = function () { try { S.allOff(true); } catch (e) {} return origPanic.apply(this, arguments); };
      SP.panic.__akb = true;
    }
  }

  /* ================================================================
     4. SELECTION — play the chosen instrument on the selected track
     ================================================================ */
  function tracksList() {
    var L = lab();
    try { if (L && typeof L.getTracks === 'function') return L.getTracks() || []; } catch (e) {}
    return [];
  }
  function selectedTrack() {
    try {
      var t = typeof window.__sparkActiveTrack === 'function' ? window.__sparkActiveTrack() : null;
      if (t) return t;
    } catch (e) {}
    try { var L = lab(); var a = L && L.armTrack && L.armTrack(); if (a) return a; } catch (e) {}
    var trs = tracksList();
    return trs.length ? trs[0] : null;
  }
  function currentInstrument() {
    try { var K = window.SparkKeys; if (K && K.getInstrument) { var gi = K.getInstrument(); if (gi && gi.name) return gi.name; } } catch (e) {}
    var pv = document.getElementById('playVoice');
    return pv ? pv.value : null;
  }
  S.currentInstrument = currentInstrument;

  function isBassName(name) {
    var p = S.byName[name];
    if (p) return p.collection === 'bass';
    return /bass|808|reese/i.test(String(name || ''));
  }

  function audition(name) {
    var L = lab();
    if (!L) return;
    try { if (L.ac) L.ac(); } catch (e) {}
    var bass = isBassName(name);
    var chordMode = false;
    try {
      var cb = document.getElementById('sdPlayModeChords');
      chordMode = !!(cb && cb.getAttribute('aria-pressed') === 'true');
      if (!chordMode && document.body.classList.contains('saw-chords')) chordMode = true;
    } catch (e) {}
    try {
      if (chordMode && !bass) {
        [60, 64, 67].forEach(function (m, i) { setTimeout(function () { try { L.perfKey(m, name); } catch (e) {} }, i * 18); });
      } else {
        L.perfKey(bass ? 40 : 60, name);
      }
    } catch (e) { oops('audition', e); }
  }

  S.select = function (name, opts) {
    opts = opts || {};
    var L = lab();
    var known = false;
    try { known = L && L.instNames && L.instNames().indexOf(name) >= 0; } catch (e) {}
    if (!known) return false;
    try {
      var K = window.SparkKeys;
      if (K && typeof K.selectInstrument === 'function') K.selectInstrument('voice', name);
      else if (K && typeof K.setInstrument === 'function') K.setInstrument('voice', name);
    } catch (e) { oops('select keys', e); }
    try {
      var pv = document.getElementById('playVoice');
      if (pv && pv.value !== name) { pv.value = name; }
    } catch (e) {}
    var tr = selectedTrack();
    if (tr && tr.role !== 'drums' && opts.assignTrack !== false) {
      try {
        if (tr.inst !== name) {
          tr.inst = name;
          try { if (L && typeof L.saveProj === 'function') L.saveProj(); } catch (e) {}
          try { var SD = window.galaSparkDeepSpace; if (SD && SD.renderArrange) SD.renderArrange(); } catch (e) {}
        }
      } catch (e) { oops('assign track', e); }
    }
    S.selected = name;
    if (opts.audition !== false) audition(name);
    refreshUI();
    try {
      var SDx = window.galaSparkDeepSpace;
      if (SDx && typeof SDx.toast === 'function' && opts.toast !== false) SDx.toast('\uD83C\uDFB5 ' + name + (tr && tr.role !== 'drums' ? ' \u00B7 ready to play on this track' : ''));
    } catch (e) {}
    return true;
  };

  /* ================================================================
     5. UI — bank browser in Play (Desktop keyboard + chords, iPhone Play)
     ================================================================ */
  var CSS = '' +
    'body.saw-play #spkKeysPanel > .akb-desk-keys{order:1!important}body #sdPlayMain > .akb-phone, body #sdPlayV > .akb-phone{order:-2!important}' +
    '.akb-bar,.akb-panel{flex:0 0 auto!important}' +
    'body.sdwf-desktop.saw-play #sdHost#sdHost > #spkKeysZone.akb-zone-open{flex:0 0 auto!important;height:auto!important;max-height:none!important;overflow:visible!important}' +
    '.akb-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:6px 0 4px;padding:4px 6px;border-radius:12px;background:linear-gradient(180deg,rgba(20,26,48,.85),rgba(10,14,30,.85));border:1px solid rgba(212,175,55,.28);max-width:100%;box-sizing:border-box}' +
    '.akb-bar .akb-lbl{font:600 11px/1.2 system-ui,-apple-system,sans-serif;letter-spacing:.08em;color:#d8c27a;text-transform:uppercase;padding:0 4px;white-space:nowrap}' +
    '.akb-pill{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#f3f0e6;font:600 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;touch-action:manipulation;-webkit-tap-highlight-color:transparent}' +
    '.akb-pill[aria-expanded="true"],.akb-pill.on{border-color:var(--akb-accent,#d4af37);background:rgba(212,175,55,.16);box-shadow:0 0 0 1px var(--akb-accent,#d4af37) inset}' +
    '.akb-pill .akb-cnt{font-size:11px;opacity:.75;padding:2px 6px;border-radius:8px;background:rgba(255,255,255,.08)}' +
    '.akb-now{margin-left:auto;font:500 12px/1.2 system-ui,-apple-system,sans-serif;color:#cfd6ea;max-width:46%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.akb-panel{margin:4px 0 8px;padding:8px;border-radius:14px;background:linear-gradient(180deg,rgba(14,18,36,.97),rgba(7,9,20,.98));border:1px solid rgba(212,175,55,.35);max-width:100%;box-sizing:border-box;max-height:min(52vh,440px);overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch}' +
    '.akb-panel[hidden]{display:none!important}' +
    '.akb-head{display:flex;align-items:center;gap:8px;margin:0 0 6px}' +
    '.akb-head h3{margin:0;font:700 15px/1.2 system-ui,-apple-system,sans-serif;color:#f6e7b0;flex:1}' +
    '.akb-head .akb-sub{font:500 12px/1.2 system-ui,-apple-system,sans-serif;color:#9aa4c2}' +
    '.akb-close{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#fff;font-size:16px;cursor:pointer}' +
    '.akb-group{margin:6px 0 2px;font:700 11px/1.2 system-ui,-apple-system,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#8fd3ff}' +
    '.akb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}' +
    '.akb-item{min-height:48px;padding:6px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.045);color:#f3f0e6;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:center;gap:2px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;min-width:0}' +
    '.akb-item .n{font:600 13px/1.2 system-ui,-apple-system,sans-serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.akb-item .t{font:500 11px/1.2 system-ui,-apple-system,sans-serif;color:#9aa4c2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.akb-item.on{border-color:var(--akb-accent,#d4af37);background:rgba(212,175,55,.18);box-shadow:0 0 0 1px var(--akb-accent,#d4af37) inset}' +
    '.akb-item:focus-visible,.akb-pill:focus-visible,.akb-close:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '@media (max-width:600px){.akb-bar{gap:5px;padding:4px}.akb-bar .akb-lbl{display:none}.akb-pill{flex:1 1 0;justify-content:center;padding:0 6px;font-size:13px}.akb-now{flex-basis:100%;max-width:100%;margin-left:0;padding:0 4px}.akb-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.akb-panel{max-height:46vh}}' +
    '@media (prefers-reduced-motion:no-preference){.akb-item,.akb-pill{transition:background .12s ease,border-color .12s ease}}';

  function injectCSS() {
    if (document.getElementById('akbCSS')) return;
    var st = document.createElement('style');
    st.id = 'akbCSS';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text != null) e.textContent = text;
    return e;
  }

  var mounts = []; /* { host, bar, panel, open } */
  var openCollection = null;

  function collectionItems(c) {
    var out = [];
    c.groups.forEach(function (g) {
      var items = g.items.slice();
      (EXISTING_LINKS[c.id] || []).forEach(function (x) { if (x.group === g.name) items.unshift(x); });
      out.push({ group: g.name, items: items });
    });
    return out;
  }
  function collectionCount(c) {
    var n = 0;
    collectionItems(c).forEach(function (g) { n += g.items.length; });
    return n;
  }

  function buildMount(host, key) {
    var bar = el('div', { class: 'akb-bar' + (key === 'desk-keys' ? ' akb-desk-keys' : (key === 'phone-play' ? ' akb-phone' : '')), 'data-akb': key, role: 'group', 'aria-label': 'Acoustic, Keyboards and Bass instrument banks' });
    bar.appendChild(el('span', { class: 'akb-lbl' }, 'Studio Banks'));
    COLLECTIONS.forEach(function (c) {
      var b = el('button', { type: 'button', class: 'akb-pill', 'data-akb-col': c.id, 'aria-expanded': 'false', 'aria-label': c.name + ' bank \u2014 ' + collectionCount(c) + ' instruments' });
      b.style.setProperty('--akb-accent', c.accent);
      b.appendChild(el('span', null, c.icon));
      b.appendChild(el('span', null, c.name));
      b.appendChild(el('span', { class: 'akb-cnt' }, String(collectionCount(c))));
      b.addEventListener('click', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        openCollection = (openCollection === c.id) ? null : c.id;
        refreshUI();
      });
      bar.appendChild(b);
    });
    var now = el('span', { class: 'akb-now', 'aria-live': 'polite' });
    bar.appendChild(now);
    var panel = el('div', { class: 'akb-panel' + (key === 'desk-keys' ? ' akb-desk-keys' : (key === 'phone-play' ? ' akb-phone' : '')), 'data-akb-panel': key, role: 'region', 'aria-label': 'Instrument bank' });
    panel.hidden = true;
    return { host: host, bar: bar, panel: panel, key: key };
  }

  function renderPanel(m) {
    var p = m.panel;
    p.innerHTML = '';
    if (!openCollection) { p.hidden = true; return; }
    var c = null;
    COLLECTIONS.forEach(function (x) { if (x.id === openCollection) c = x; });
    if (!c) { p.hidden = true; return; }
    p.hidden = false;
    p.style.setProperty('--akb-accent', c.accent);
    var head = el('div', { class: 'akb-head' });
    head.appendChild(el('h3', null, c.icon + ' ' + c.name + ' Bank'));
    head.appendChild(el('span', { class: 'akb-sub' }, 'Tap to play it on this track'));
    var x = el('button', { type: 'button', class: 'akb-close', 'aria-label': 'Close ' + c.name + ' bank' }, '\u2715');
    x.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); openCollection = null; refreshUI(); });
    head.appendChild(x);
    p.appendChild(head);
    var cur = currentInstrument();
    collectionItems(c).forEach(function (g) {
      p.appendChild(el('div', { class: 'akb-group' }, g.group));
      var grid = el('div', { class: 'akb-grid' });
      g.items.forEach(function (it) {
        var b = el('button', { type: 'button', class: 'akb-item' + (cur === it.name ? ' on' : ''), 'data-akb-inst': it.name, 'aria-pressed': cur === it.name ? 'true' : 'false', title: it.name + ' \u2014 ' + it.tag });
        b.style.setProperty('--akb-accent', c.accent);
        b.appendChild(el('span', { class: 'n' }, (it.icon ? it.icon + ' ' : '') + it.name));
        b.appendChild(el('span', { class: 't' }, it.tag || ''));
        b.addEventListener('click', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          S.select(it.name);
        });
        grid.appendChild(b);
      });
      p.appendChild(grid);
    });
  }

  function syncZoneOpen() {
    try {
      var zone = document.getElementById('spkKeysZone');
      if (!zone) return;
      var open = mounts.some(function (m) { return m.key === 'desk-keys' && m.panel && !m.panel.hidden && zone.contains(m.panel); });
      zone.classList.toggle('akb-zone-open', !!open);
    } catch (e) { oops('zone', e); }
  }

  function refreshUI() {
    var cur = currentInstrument();
    mounts.forEach(function (m) {
      if (!m.bar.isConnected) return;
      var pills = m.bar.querySelectorAll('.akb-pill');
      for (var i = 0; i < pills.length; i++) {
        var id = pills[i].getAttribute('data-akb-col');
        pills[i].setAttribute('aria-expanded', openCollection === id ? 'true' : 'false');
        var c = null; COLLECTIONS.forEach(function (x) { if (x.id === id) c = x; });
        var has = false;
        if (c) collectionItems(c).forEach(function (g) { g.items.forEach(function (it) { if (it.name === cur) has = true; }); });
        pills[i].classList.toggle('on', has);
      }
      var now = m.bar.querySelector('.akb-now');
      if (now) now.textContent = cur ? ('\u266A ' + cur) : '';
      renderPanel(m);
    });
    syncZoneOpen();
  }
  S.refreshUI = refreshUI;
  S.openBank = function (id) { openCollection = id || null; refreshUI(); };

  function visible(e) {
    if (!e) return false;
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function ensureMount(host, key, place) {
    if (!host) return;
    var existing = null;
    mounts.forEach(function (m) { if (m.key === key) existing = m; });
    if (existing && existing.bar.isConnected && existing.panel.isConnected) return;
    if (existing) mounts.splice(mounts.indexOf(existing), 1);
    var m = buildMount(host, key);
    place(host, m.bar, m.panel);
    mounts.push(m);
    refreshUI();
  }

  function placeUI() {
    injectCSS();
    /* Desktop keyboard window */
    var kbHead = document.querySelector('#spkKeysPanel .spk4-kb-head');
    if (kbHead && kbHead.parentElement) {
      ensureMount(kbHead.parentElement, 'desk-keys', function (h, bar, panel) {
        h.insertBefore(bar, kbHead.nextSibling);
        h.insertBefore(panel, bar.nextSibling);
      });
    }
    /* Desktop chord player */
    var ch = document.getElementById('sdChordHost');
    if (ch && document.body.classList.contains('sp2-desktop')) {
      ensureMount(ch, 'desk-chords', function (h, bar, panel) {
        h.insertBefore(bar, h.firstChild);
        h.insertBefore(panel, bar.nextSibling);
      });
    }
    /* iPhone Play */
    var row = document.getElementById('sdPlayModeRow');
    if (row && row.parentElement && !document.body.classList.contains('sp2-desktop')) {
      ensureMount(row.parentElement, 'phone-play', function (h, bar, panel) {
        h.insertBefore(bar, row.nextSibling);
        h.insertBefore(panel, bar.nextSibling);
      });
    }
  }

  /* Desktop stacking fix: the Play / Keyboard floating window (#sdHost) lives inside #sdApp, which is
     its own stacking context at z-index 70, while the dimmed window backdrop (#sdwfBackdrop, z 99990)
     is a direct child of <body>. The backdrop therefore painted OVER the whole Play window, dimming it
     and swallowing real pointer clicks. #sdApp is opaque and full-screen, so placing the backdrop just
     beneath #sdApp keeps the Play window (and these banks) bright and clickable. */
  function fixDesktopBackdrop() {
    try {
      if (document.getElementById('akbStackCSS')) return;
      var st = document.createElement('style');
      st.id = 'akbStackCSS';
      st.textContent = 'body.sdwf-desktop #sdwfBackdrop{z-index:69!important}';
      document.head.appendChild(st);
    } catch (e) { oops('backdrop', e); }
  }

  function boot() {
    var tries = 0;
    (function go() {
      var ok = false;
      try { ok = registerAll(); } catch (e) { oops('register', e); }
      try { placeUI(); } catch (e) { oops('ui', e); }
      try { fixDesktopBackdrop(); } catch (e) { oops('backdrop', e); }
      if (ok) {
        setInterval(function () { try { placeUI(); } catch (e) {} try { sweepDelays(); } catch (e) {} try { fixDesktopBackdrop(); } catch (e) {} }, 900);
        setInterval(sweepDelays, 120);
        return;
      }
      if (tries++ < 60) setTimeout(go, 300);
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
