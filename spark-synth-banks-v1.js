/* ================================================================
   SPARK SYNTHESIZER & PAD BANKS v1.0.0 · Dec 25, 2026
   6 Dedicated Pro Synthesizer Engines — 41 Studio Instruments & Pads:
     1. Nova Analog Poly         (7 instruments)
     2. HyperSaw Studio          (7 instruments)
     3. Nebula Pad Engine        (8 instruments)
     4. Prism FM Matrix          (7 instruments)
     5. Gravity Sub & Bass       (6 instruments)
     6. Lo-Fi Tape & Organic     (6 instruments)
   Real Web Audio multi-oscillator unison, FM matrix, resonant filter
   envelope, LFO modulation, stereo width, live Tone Controls, and
   click-free ADSR. Works across Keyboard, Chord Player, Arpeggiator,
   MIDI, Arranger playback, Save/My Songs, and 24-bit WAV export.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkSynthBanksV1) return;

  var S = window.sparkSynthBanksV1 = {
    version: '1.0.0',
    date: '2026-12-25',
    engines: [],
    presets: [],
    byName: {},
    tone: {},
    activeEngineId: 'nova-poly',
    activePresetName: 'Warm Juno Pad',
    registered: 0,
    errors: [],
    stats: { live: 0, sched: 0, offline: 0 }
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function oops(where, err) { S.errors.push(where + ': ' + (err && err.message ? err.message : String(err))); }

  /* ---------------- 6 Synthesizer Engines & 41 Presets ---------------- */
  var ENGINES = [
    {
      id: 'nova-poly',
      name: 'Nova Analog Poly',
      short: 'Nova Poly',
      icon: '\u25C8',
      accent: '#f59e0b',
      subtitle: 'Classic Analog Polysynth Bank',
      instruments: [
        {
          name: 'Warm Juno Pad', tag: 'Chorus Saw \u00B7 Lush', fam: 'pad',
          patch: {
            waves: [['sawtooth', -11, 0.34, 0, -0.45], ['sawtooth', 11, 0.34, 0, 0.45], ['triangle', 0, 0.24, 1, 0]],
            sub: 0.22,
            flt: { type: 'lowpass', cutoff: 1450, q: 1.4, env: 0.9, a: 0.55, d: 1.1, s: 0.65, r: 1.2 },
            amp: { a: 0.42, d: 0.9, s: 0.82, r: 1.25 },
            lfo: { rate: 0.38, depth: 0.28, target: 'filter', delay: 0.2 },
            gain: 0.78
          }
        },
        {
          name: 'Prophet Brass', tag: 'Dual Saw \u00B7 Punchy', fam: 'brass',
          patch: {
            waves: [['sawtooth', -7, 0.42, 0, -0.3], ['sawtooth', 7, 0.42, 0, 0.3], ['square', 0, 0.14, -1, 0]],
            sub: 0.12,
            flt: { type: 'lowpass', cutoff: 1200, q: 2.6, env: 2.6, a: 0.045, d: 0.38, s: 0.48, r: 0.25 },
            amp: { a: 0.032, d: 0.32, s: 0.72, r: 0.24 },
            lfo: { rate: 5.2, depth: 0.08, target: 'pitch', delay: 0.35 },
            gain: 0.82
          }
        },
        {
          name: 'Velvet Poly Keys', tag: 'Soft Poly \u00B7 Warm', fam: 'keys',
          patch: {
            waves: [['triangle', -4, 0.46, 0, -0.25], ['sawtooth', 5, 0.24, 0, 0.25], ['sine', 0, 0.28, 1, 0]],
            sub: 0.08,
            flt: { type: 'lowpass', cutoff: 2300, q: 1.1, env: 1.4, a: 0.008, d: 0.65, s: 0.35, r: 0.45 },
            amp: { a: 0.008, d: 0.75, s: 0.42, r: 0.42 },
            lfo: { rate: 0.6, depth: 0.1, target: 'filter', delay: 0.1 },
            gain: 0.82
          }
        },
        {
          name: 'Detuned Analog Strings', tag: '4-Voice Ensemble', fam: 'strings',
          patch: {
            waves: [['sawtooth', -14, 0.25, 0, -0.6], ['sawtooth', -5, 0.25, 0, -0.2], ['sawtooth', 6, 0.25, 0, 0.2], ['sawtooth', 15, 0.25, 0, 0.6]],
            sub: 0.16,
            flt: { type: 'lowpass', cutoff: 2100, q: 1.0, env: 0.7, a: 0.65, d: 1.0, s: 0.78, r: 1.1 },
            amp: { a: 0.52, d: 0.8, s: 0.86, r: 1.15 },
            lfo: { rate: 4.4, depth: 0.14, target: 'pitch', delay: 0.45 },
            gain: 0.76
          }
        },
        {
          name: 'Vintage Saw Lead', tag: 'Resonant \u00B7 Classic', fam: 'lead',
          patch: {
            waves: [['sawtooth', -3, 0.48, 0, -0.15], ['sawtooth', 8, 0.34, 0, 0.15], ['square', 0, 0.18, -1, 0]],
            sub: 0.18,
            flt: { type: 'lowpass', cutoff: 1950, q: 3.4, env: 2.1, a: 0.006, d: 0.28, s: 0.55, r: 0.22 },
            amp: { a: 0.007, d: 0.24, s: 0.76, r: 0.2 },
            lfo: { rate: 5.6, depth: 0.15, target: 'pitch', delay: 0.3 },
            gain: 0.84
          }
        },
        {
          name: 'Soft Sine Bell', tag: 'Pure Analog Bell', fam: 'keys',
          patch: {
            waves: [['sine', 0, 0.58, 0, 0], ['sine', 4, 0.24, 1, -0.25], ['triangle', -3, 0.16, 2, 0.25]],
            sub: 0,
            flt: { type: 'lowpass', cutoff: 5400, q: 0.8, env: 1.1, a: 0.003, d: 0.9, s: 0.15, r: 0.8 },
            amp: { a: 0.004, d: 1.15, s: 0.08, r: 0.85 },
            lfo: { rate: 3.8, depth: 0.06, target: 'tremolo', delay: 0.25 },
            gain: 0.84
          }
        },
        {
          name: 'Dreamy Chorus EP', tag: 'Chorused Tine EP', fam: 'keys',
          patch: {
            waves: [['sine', -6, 0.42, 0, -0.4], ['sine', 6, 0.42, 0, 0.4], ['triangle', 0, 0.22, 1, 0]],
            sub: 0.05,
            fm: { ratio: 3.0, index: 110, decay: 0.28 },
            flt: { type: 'lowpass', cutoff: 3100, q: 0.9, env: 1.2, a: 0.004, d: 0.55, s: 0.3, r: 0.5 },
            amp: { a: 0.005, d: 1.05, s: 0.34, r: 0.55 },
            lfo: { rate: 1.8, depth: 0.12, target: 'tremolo', delay: 0.1 },
            gain: 0.82
          }
        }
      ]
    },
    {
      id: 'hypersaw',
      name: 'HyperSaw Studio',
      short: 'HyperSaw',
      icon: '\u26A1',
      accent: '#22d3ee',
      subtitle: 'Modern Lead & Pluck Synth Bank',
      instruments: [
        {
          name: 'Festival Supersaw', tag: '5-Voice Wide Stack', fam: 'lead',
          patch: {
            waves: [['sawtooth', -22, 0.24, 0, -0.7], ['sawtooth', -10, 0.26, 0, -0.35], ['sawtooth', 0, 0.3, 0, 0], ['sawtooth', 10, 0.26, 0, 0.35], ['sawtooth', 22, 0.24, 0, 0.7]],
            sub: 0.22,
            flt: { type: 'lowpass', cutoff: 3800, q: 1.5, env: 1.8, a: 0.008, d: 0.35, s: 0.7, r: 0.32 },
            amp: { a: 0.01, d: 0.3, s: 0.82, r: 0.34 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.8
          }
        },
        {
          name: 'Future Bass Chords', tag: 'Bright Swell Stack', fam: 'lead',
          patch: {
            waves: [['sawtooth', -16, 0.28, 0, -0.55], ['sawtooth', 0, 0.32, 0, 0], ['sawtooth', 16, 0.28, 0, 0.55], ['triangle', 4, 0.22, 1, 0]],
            sub: 0.26,
            flt: { type: 'lowpass', cutoff: 1100, q: 2.2, env: 3.1, a: 0.085, d: 0.42, s: 0.62, r: 0.35 },
            amp: { a: 0.04, d: 0.35, s: 0.8, r: 0.36 },
            lfo: { rate: 4.0, depth: 0.14, target: 'filter', delay: 0.05 },
            gain: 0.82
          }
        },
        {
          name: 'Silk Pluck', tag: 'Crisp Modern Pluck', fam: 'arp',
          patch: {
            waves: [['sawtooth', -5, 0.38, 0, -0.3], ['sawtooth', 5, 0.38, 0, 0.3], ['triangle', 0, 0.28, 1, 0]],
            sub: 0,
            flt: { type: 'lowpass', cutoff: 780, q: 3.2, env: 3.8, a: 0.002, d: 0.21, s: 0.05, r: 0.18 },
            amp: { a: 0.003, d: 0.28, s: 0.02, r: 0.2 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.86
          }
        },
        {
          name: 'Crystal Arp Lead', tag: 'Shimmering Octave', fam: 'arp',
          patch: {
            waves: [['square', -4, 0.32, 0, -0.35], ['sawtooth', 6, 0.34, 1, 0.35], ['sine', 0, 0.26, 2, 0]],
            sub: 0,
            flt: { type: 'lowpass', cutoff: 3200, q: 2.4, env: 2.4, a: 0.003, d: 0.24, s: 0.22, r: 0.22 },
            amp: { a: 0.003, d: 0.34, s: 0.16, r: 0.24 },
            lfo: { rate: 6.2, depth: 0.08, target: 'pitch', delay: 0.15 },
            gain: 0.82
          }
        },
        {
          name: 'Neon Stabs', tag: 'Tight Synth Chord', fam: 'lead',
          patch: {
            waves: [['sawtooth', -9, 0.36, 0, -0.4], ['sawtooth', 9, 0.36, 0, 0.4], ['square', 700, 0.18, 0, 0]],
            sub: 0.15,
            flt: { type: 'lowpass', cutoff: 1400, q: 3.8, env: 3.0, a: 0.003, d: 0.19, s: 0.12, r: 0.16 },
            amp: { a: 0.004, d: 0.24, s: 0.14, r: 0.16 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.85
          }
        },
        {
          name: 'Glide Mono Lead', tag: 'Cutting Solo Lead', fam: 'lead',
          patch: {
            waves: [['sawtooth', 0, 0.52, 0, 0], ['square', -8, 0.32, 0, -0.2], ['sawtooth', 8, 0.26, 1, 0.2]],
            sub: 0.24,
            pitchDrop: { semitones: -2.0, time: 0.055 },
            flt: { type: 'lowpass', cutoff: 2600, q: 4.2, env: 2.2, a: 0.006, d: 0.26, s: 0.65, r: 0.18 },
            amp: { a: 0.006, d: 0.2, s: 0.84, r: 0.18 },
            lfo: { rate: 5.8, depth: 0.18, target: 'pitch', delay: 0.22 },
            gain: 0.84
          }
        },
        {
          name: 'Trance Anthem Stack', tag: 'Soaring Wide Lead', fam: 'lead',
          patch: {
            waves: [['sawtooth', -26, 0.22, 0, -0.75], ['sawtooth', -12, 0.26, 0, -0.4], ['sawtooth', 12, 0.26, 0, 0.4], ['sawtooth', 26, 0.22, 0, 0.75], ['sawtooth', 0, 0.22, 1, 0]],
            sub: 0.25,
            flt: { type: 'lowpass', cutoff: 4400, q: 1.8, env: 1.9, a: 0.012, d: 0.45, s: 0.76, r: 0.45 },
            amp: { a: 0.014, d: 0.35, s: 0.84, r: 0.48 },
            lfo: { rate: 0.5, depth: 0.15, target: 'filter', delay: 0.1 },
            gain: 0.78
          }
        }
      ]
    },
    {
      id: 'nebula-pad',
      name: 'Nebula Pad Engine',
      short: 'Nebula Pads',
      icon: '\u2726',
      accent: '#a78bfa',
      subtitle: 'Atmospheric & Cosmic Pads Bank',
      instruments: [
        {
          name: 'Cosmic Shimmer Pad', tag: 'Octave + 5th Air', fam: 'pad',
          patch: {
            waves: [['sawtooth', -12, 0.26, 0, -0.6], ['sawtooth', 12, 0.26, 0, 0.6], ['sine', 700, 0.2, 0, -0.3], ['triangle', 5, 0.22, 1, 0.3]],
            sub: 0.2,
            flt: { type: 'lowpass', cutoff: 1850, q: 1.6, env: 1.4, a: 0.85, d: 1.4, s: 0.72, r: 1.6 },
            amp: { a: 0.65, d: 1.2, s: 0.84, r: 1.65 },
            lfo: { rate: 0.28, depth: 0.35, target: 'filter', delay: 0.2 },
            gain: 0.78
          }
        },
        {
          name: 'Deep Space Drone', tag: 'Dark Sub Cavern', fam: 'pad',
          patch: {
            waves: [['sawtooth', -15, 0.3, -1, -0.5], ['sawtooth', 15, 0.3, -1, 0.5], ['triangle', 0, 0.32, 0, 0]],
            sub: 0.42,
            flt: { type: 'lowpass', cutoff: 620, q: 3.4, env: 1.5, a: 1.1, d: 1.8, s: 0.55, r: 1.8 },
            amp: { a: 0.85, d: 1.4, s: 0.88, r: 1.9 },
            lfo: { rate: 0.18, depth: 0.45, target: 'filter', delay: 0.1 },
            gain: 0.82
          }
        },
        {
          name: 'Angelic Choir Pad', tag: 'Vocal Formant Air', fam: 'pad',
          patch: {
            waves: [['sawtooth', -8, 0.3, 0, -0.45], ['sawtooth', 8, 0.3, 0, 0.45], ['sine', 0, 0.36, 0, 0], ['sine', 1200, 0.16, 0, 0]],
            sub: 0.1,
            flt: { type: 'bandpass', cutoff: 1350, q: 1.6, env: 0.8, a: 0.6, d: 1.1, s: 0.75, r: 1.3 },
            amp: { a: 0.52, d: 0.9, s: 0.85, r: 1.4 },
            lfo: { rate: 4.6, depth: 0.14, target: 'pitch', delay: 0.4 },
            gain: 0.92
          }
        },
        {
          name: 'Glass Cathedral Pad', tag: 'FM Crystal Swell', fam: 'pad',
          patch: {
            waves: [['sine', -6, 0.36, 0, -0.5], ['sine', 6, 0.36, 0, 0.5], ['triangle', 0, 0.24, 1, 0]],
            sub: 0.12,
            fm: { ratio: 3.0, index: 160, decay: 1.2 },
            flt: { type: 'lowpass', cutoff: 3400, q: 1.3, env: 1.2, a: 0.5, d: 1.3, s: 0.68, r: 1.7 },
            amp: { a: 0.45, d: 1.1, s: 0.78, r: 1.8 },
            lfo: { rate: 0.32, depth: 0.22, target: 'filter', delay: 0.2 },
            gain: 0.8
          }
        },
        {
          name: 'Warm Tape Swell', tag: 'Slow Analog Bloom', fam: 'pad',
          patch: {
            waves: [['triangle', -10, 0.36, 0, -0.4], ['sawtooth', 10, 0.26, 0, 0.4], ['sine', 0, 0.32, -1, 0]],
            sub: 0.24,
            flt: { type: 'lowpass', cutoff: 1150, q: 1.2, env: 1.0, a: 0.95, d: 1.3, s: 0.66, r: 1.4 },
            amp: { a: 0.78, d: 1.0, s: 0.84, r: 1.45 },
            lfo: { rate: 0.7, depth: 0.16, target: 'pitch', delay: 0.15 },
            gain: 0.82
          }
        },
        {
          name: 'Aurora Borealis Pad', tag: 'Wide Shimmer Drift', fam: 'pad',
          patch: {
            waves: [['triangle', -14, 0.28, 0, -0.65], ['triangle', 14, 0.28, 0, 0.65], ['sine', -5, 0.22, 1, -0.3], ['sine', 7, 0.22, 2, 0.3]],
            sub: 0.14,
            flt: { type: 'lowpass', cutoff: 2900, q: 1.8, env: 1.3, a: 0.7, d: 1.4, s: 0.74, r: 1.6 },
            amp: { a: 0.58, d: 1.1, s: 0.82, r: 1.65 },
            lfo: { rate: 0.42, depth: 0.32, target: 'filter', delay: 0.15 },
            gain: 0.8
          }
        },
        {
          name: 'Velvet Sub-Pad', tag: 'Silky Low Foundation', fam: 'pad',
          patch: {
            waves: [['sine', 0, 0.48, 0, 0], ['triangle', -9, 0.28, 0, -0.4], ['triangle', 9, 0.28, 0, 0.4]],
            sub: 0.46,
            flt: { type: 'lowpass', cutoff: 900, q: 0.9, env: 0.8, a: 0.48, d: 1.0, s: 0.72, r: 1.2 },
            amp: { a: 0.36, d: 0.9, s: 0.86, r: 1.25 },
            lfo: { rate: 0.25, depth: 0.22, target: 'filter', delay: 0.1 },
            gain: 0.84
          }
        },
        {
          name: 'Midnight Cloud Pad', tag: 'Pillowy Long Tail', fam: 'pad',
          patch: {
            waves: [['sine', -7, 0.38, 0, -0.5], ['sine', 7, 0.38, 0, 0.5], ['triangle', 0, 0.24, 1, 0]],
            sub: 0.2,
            flt: { type: 'lowpass', cutoff: 1280, q: 0.8, env: 0.6, a: 0.75, d: 1.3, s: 0.76, r: 1.75 },
            amp: { a: 0.62, d: 1.2, s: 0.84, r: 1.85 },
            lfo: { rate: 0.22, depth: 0.18, target: 'tremolo', delay: 0.3 },
            gain: 0.82
          }
        }
      ]
    },
    {
      id: 'prism-fm',
      name: 'Prism FM Matrix',
      short: 'Prism FM',
      icon: '\u25C7',
      accent: '#38bdf8',
      subtitle: 'FM & Glass Keys Bank',
      instruments: [
        {
          name: 'DX Crystal Rhodes', tag: '2-Op FM Tine EP', fam: 'keys',
          patch: {
            waves: [['sine', 0, 0.56, 0, 0], ['sine', 4, 0.24, 1, 0.25]],
            sub: 0,
            fm: { ratio: 14.0, index: 220, decay: 0.18 },
            flt: { type: 'lowpass', cutoff: 5800, q: 0.7, env: 0.9, a: 0.002, d: 0.45, s: 0.3, r: 0.45 },
            amp: { a: 0.003, d: 1.1, s: 0.28, r: 0.5 },
            lfo: { rate: 3.6, depth: 0.08, target: 'tremolo', delay: 0.2 },
            gain: 0.86
          }
        },
        {
          name: 'Metallic Kalimba', tag: 'Percussive FM Pluck', fam: 'perc',
          patch: {
            waves: [['sine', 0, 0.62, 0, 0], ['triangle', 3, 0.22, 1, -0.2]],
            sub: 0,
            fm: { ratio: 3.5, index: 380, decay: 0.12 },
            flt: { type: 'lowpass', cutoff: 6400, q: 1.2, env: 1.4, a: 0.002, d: 0.18, s: 0.04, r: 0.22 },
            amp: { a: 0.002, d: 0.46, s: 0.01, r: 0.26 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.88
          }
        },
        {
          name: 'Ice Harp', tag: 'Crystalline FM Harp', fam: 'keys',
          patch: {
            waves: [['sine', -4, 0.46, 0, -0.35], ['sine', 4, 0.34, 1, 0.35]],
            sub: 0,
            fm: { ratio: 2.0, index: 260, decay: 0.32 },
            flt: { type: 'lowpass', cutoff: 7200, q: 1.0, env: 1.1, a: 0.002, d: 0.55, s: 0.08, r: 0.65 },
            amp: { a: 0.003, d: 0.95, s: 0.04, r: 0.7 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.84
          }
        },
        {
          name: 'FM Marimba', tag: 'Woody Hollow Mallet', fam: 'perc',
          patch: {
            waves: [['sine', 0, 0.68, 0, 0]],
            sub: 0,
            fm: { ratio: 4.0, index: 240, decay: 0.065 },
            flt: { type: 'lowpass', cutoff: 4200, q: 0.8, env: 1.2, a: 0.002, d: 0.14, s: 0.02, r: 0.18 },
            amp: { a: 0.002, d: 0.34, s: 0.01, r: 0.18 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.9
          }
        },
        {
          name: 'Glass Organ', tag: 'Harmonic FM Drawbar', fam: 'keys',
          patch: {
            waves: [['sine', 0, 0.44, 0, -0.2], ['sine', 3, 0.28, 1, 0.2], ['sine', -3, 0.18, 2, 0]],
            sub: 0.15,
            fm: { ratio: 2.0, index: 140, decay: 2.5 },
            flt: { type: 'lowpass', cutoff: 4800, q: 0.9, env: 0.4, a: 0.015, d: 0.3, s: 0.82, r: 0.25 },
            amp: { a: 0.016, d: 0.2, s: 0.84, r: 0.24 },
            lfo: { rate: 5.5, depth: 0.12, target: 'tremolo', delay: 0.1 },
            gain: 0.8
          }
        },
        {
          name: 'Bell Choir', tag: 'Tubular FM Shimmer', fam: 'keys',
          patch: {
            waves: [['sine', -5, 0.42, 0, -0.45], ['sine', 5, 0.42, 0, 0.45]],
            sub: 0,
            fm: { ratio: 2.756, index: 310, decay: 0.65 },
            flt: { type: 'lowpass', cutoff: 6800, q: 1.1, env: 1.0, a: 0.004, d: 0.9, s: 0.22, r: 1.1 },
            amp: { a: 0.005, d: 1.35, s: 0.16, r: 1.2 },
            lfo: { rate: 3.2, depth: 0.1, target: 'tremolo', delay: 0.25 },
            gain: 0.82
          }
        },
        {
          name: 'Electric Clav', tag: 'Snappy FM Funk Bite', fam: 'keys',
          patch: {
            waves: [['sawtooth', 0, 0.42, 0, 0], ['square', 3, 0.26, 0, 0.15]],
            sub: 0,
            fm: { ratio: 1.0, index: 340, decay: 0.14 },
            flt: { type: 'lowpass', cutoff: 2100, q: 3.4, env: 2.8, a: 0.002, d: 0.18, s: 0.15, r: 0.12 },
            amp: { a: 0.002, d: 0.3, s: 0.14, r: 0.12 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.84
          }
        }
      ]
    },
    {
      id: 'gravity-bass',
      name: 'Gravity Sub & Bass',
      short: 'Gravity Bass',
      icon: '\u25C9',
      accent: '#fb7185',
      subtitle: 'Modern Bass Synth Bank',
      instruments: [
        {
          name: 'Deep 808 Sub Glide', tag: 'Seismic Punch 808', fam: 'bass',
          patch: {
            waves: [['sine', 0, 0.72, -1, 0], ['triangle', 0, 0.24, -1, 0]],
            sub: 0.3,
            pitchDrop: { semitones: 14, time: 0.042 },
            flt: { type: 'lowpass', cutoff: 340, q: 1.4, env: 1.6, a: 0.002, d: 0.14, s: 0.3, r: 0.22 },
            amp: { a: 0.004, d: 0.85, s: 0.58, r: 0.28 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.94
          }
        },
        {
          name: 'Reese Neuro Bass', tag: 'Beating Dual Saw', fam: 'bass',
          patch: {
            waves: [['sawtooth', -18, 0.44, -1, -0.35], ['sawtooth', 18, 0.44, -1, 0.35]],
            sub: 0.48,
            flt: { type: 'lowpass', cutoff: 520, q: 3.2, env: 1.8, a: 0.015, d: 0.5, s: 0.55, r: 0.22 },
            amp: { a: 0.012, d: 0.4, s: 0.84, r: 0.24 },
            lfo: { rate: 1.4, depth: 0.38, target: 'filter', delay: 0.05 },
            gain: 0.88
          }
        },
        {
          name: 'Acid 303 Squelch', tag: 'Q11 Resonant Acid', fam: 'bass',
          patch: {
            waves: [['sawtooth', 0, 0.62, -1, 0], ['square', 3, 0.2, -1, 0]],
            sub: 0.2,
            flt: { type: 'lowpass', cutoff: 360, q: 10.5, env: 3.8, a: 0.003, d: 0.22, s: 0.18, r: 0.12 },
            amp: { a: 0.003, d: 0.28, s: 0.52, r: 0.14 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.86
          }
        },
        {
          name: 'Moog Ladder Bass', tag: 'Fat 3-Osc Analog', fam: 'bass',
          patch: {
            waves: [['sawtooth', -5, 0.42, -1, -0.15], ['sawtooth', 5, 0.42, -1, 0.15], ['square', 0, 0.26, -1, 0]],
            sub: 0.44,
            flt: { type: 'lowpass', cutoff: 440, q: 3.8, env: 2.5, a: 0.004, d: 0.26, s: 0.32, r: 0.15 },
            amp: { a: 0.004, d: 0.36, s: 0.68, r: 0.16 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.9
          }
        },
        {
          name: 'Punchy House Bass', tag: 'FM Knock Low-End', fam: 'bass',
          patch: {
            waves: [['sine', 0, 0.66, -1, 0], ['triangle', 0, 0.26, 0, 0]],
            sub: 0.35,
            fm: { ratio: 2.0, index: 320, decay: 0.085 },
            pitchDrop: { semitones: 7, time: 0.025 },
            flt: { type: 'lowpass', cutoff: 620, q: 2.2, env: 2.6, a: 0.002, d: 0.16, s: 0.22, r: 0.12 },
            amp: { a: 0.003, d: 0.28, s: 0.38, r: 0.13 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.92
          }
        },
        {
          name: 'Analog Funk Bass', tag: 'Rubbery Filter Bark', fam: 'bass',
          patch: {
            waves: [['square', 0, 0.46, -1, 0], ['sawtooth', 4, 0.36, -1, 0.12]],
            sub: 0.32,
            flt: { type: 'lowpass', cutoff: 480, q: 5.2, env: 3.2, a: 0.004, d: 0.21, s: 0.24, r: 0.14 },
            amp: { a: 0.004, d: 0.32, s: 0.56, r: 0.14 },
            lfo: { rate: 0, depth: 0, target: 'off', delay: 0 },
            gain: 0.88
          }
        }
      ]
    },
    {
      id: 'lofi-tape',
      name: 'Lo-Fi Tape & Organic',
      short: 'Lo-Fi Tape',
      icon: '\u25CE',
      accent: '#34d399',
      subtitle: 'Warm Texture Synth Bank',
      instruments: [
        {
          name: 'Dusty Cassette Pad', tag: 'Tape Drift \u00B7 Warm', fam: 'pad',
          patch: {
            waves: [['triangle', -8, 0.38, 0, -0.4], ['sawtooth', 9, 0.22, 0, 0.4], ['sine', 0, 0.28, -1, 0]],
            sub: 0.16,
            flt: { type: 'lowpass', cutoff: 1050, q: 1.3, env: 0.7, a: 0.5, d: 1.1, s: 0.65, r: 1.1 },
            amp: { a: 0.38, d: 0.9, s: 0.8, r: 1.15 },
            lfo: { rate: 1.15, depth: 0.24, target: 'pitch', delay: 0.05 },
            gain: 0.82
          }
        },
        {
          name: 'Wobbly Rhodes Pad', tag: 'Wow & Flutter EP', fam: 'pad',
          patch: {
            waves: [['sine', -6, 0.42, 0, -0.35], ['triangle', 6, 0.34, 0, 0.35], ['sine', 0, 0.18, 1, 0]],
            sub: 0.08,
            fm: { ratio: 3.0, index: 85, decay: 0.35 },
            flt: { type: 'lowpass', cutoff: 1650, q: 1.0, env: 0.9, a: 0.18, d: 0.9, s: 0.55, r: 0.9 },
            amp: { a: 0.14, d: 0.95, s: 0.62, r: 0.95 },
            lfo: { rate: 1.45, depth: 0.26, target: 'pitch', delay: 0.05 },
            gain: 0.82
          }
        },
        {
          name: 'Vinyl Flute Synth', tag: 'Breathy Organic Lead', fam: 'wind',
          patch: {
            waves: [['triangle', 0, 0.54, 0, 0], ['sine', 4, 0.28, 1, 0.18]],
            sub: 0,
            flt: { type: 'lowpass', cutoff: 1950, q: 1.5, env: 0.8, a: 0.09, d: 0.35, s: 0.72, r: 0.32 },
            amp: { a: 0.075, d: 0.3, s: 0.78, r: 0.34 },
            lfo: { rate: 4.8, depth: 0.16, target: 'pitch', delay: 0.22 },
            gain: 0.84
          }
        },
        {
          name: 'Warm Mellotron Strings', tag: 'Vintage Tape Choir', fam: 'strings',
          patch: {
            waves: [['sawtooth', -9, 0.28, 0, -0.45], ['triangle', 8, 0.34, 0, 0.45], ['sine', 0, 0.26, 0, 0]],
            sub: 0.14,
            flt: { type: 'bandpass', cutoff: 1200, q: 1.1, env: 0.6, a: 0.35, d: 0.8, s: 0.74, r: 0.85 },
            amp: { a: 0.28, d: 0.7, s: 0.82, r: 0.88 },
            lfo: { rate: 1.3, depth: 0.18, target: 'pitch', delay: 0.1 },
            gain: 0.92
          }
        },
        {
          name: 'Nostalgia Keys', tag: 'Intimate Soft Lo-Fi', fam: 'keys',
          patch: {
            waves: [['triangle', -5, 0.48, 0, -0.25], ['sine', 5, 0.38, 0, 0.25]],
            sub: 0.06,
            flt: { type: 'lowpass', cutoff: 1550, q: 1.0, env: 1.1, a: 0.01, d: 0.65, s: 0.28, r: 0.48 },
            amp: { a: 0.01, d: 0.8, s: 0.3, r: 0.52 },
            lfo: { rate: 1.1, depth: 0.18, target: 'pitch', delay: 0.08 },
            gain: 0.84
          }
        },
        {
          name: 'Dream Harp', tag: 'Silky Organic Pluck', fam: 'keys',
          patch: {
            waves: [['triangle', -4, 0.46, 0, -0.35], ['sine', 4, 0.36, 1, 0.35]],
            sub: 0,
            flt: { type: 'lowpass', cutoff: 2600, q: 1.1, env: 1.5, a: 0.004, d: 0.48, s: 0.12, r: 0.62 },
            amp: { a: 0.005, d: 0.88, s: 0.06, r: 0.68 },
            lfo: { rate: 0.9, depth: 0.12, target: 'pitch', delay: 0.12 },
            gain: 0.84
          }
        }
      ]
    }
  ];

  function defaultTone() {
    return { cutoff: 1.0, resonance: 0.0, attack: 1.0, release: 1.0, detune: 0.0 };
  }

  ENGINES.forEach(function (eng) {
    S.engines.push(eng);
    S.tone[eng.id] = defaultTone();
    eng.instruments.forEach(function (ins) {
      ins.engineId = eng.id;
      ins.engineName = eng.name;
      ins.accent = eng.accent;
      S.presets.push(ins);
      S.byName[ins.name] = ins;
    });
  });

  function owns(name) { return !!(name && Object.prototype.hasOwnProperty.call(S.byName, name)); }
  S.owns = owns;

  /* ---------------- Web Audio DSP Engine ---------------- */
  var liveVoices = [];
  var voiceSeq = 0;
  var bendCents = 0;
  var pedal = false;
  var pendingConfirm = {};

  function midiHz(m) {
    var a4 = 440;
    try {
      var SP = window.galaSparkSoundPro;
      if (SP && SP.settings && SP.settings().a4) a4 = SP.settings().a4;
    } catch (e) {}
    return a4 * Math.pow(2, (m - 69) / 12);
  }

  function isOffline(c) {
    return (typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext) || typeof c.startRendering === 'function';
  }

  function classify(c, t) {
    if (isOffline(c)) return 'offline';
    var st = '';
    try { st = String(new Error().stack || ''); } catch (e) {}
    if (/scheduleStep|songScheduleStep|scheduleTakesAt/.test(st)) return 'scheduled';
    if (/perfKey|noteOn|SparkKeys/.test(st)) return 'live';
    return (t > c.currentTime + 0.015) ? 'scheduled' : 'preview';
  }

  function getTone(engineId) {
    return S.tone[engineId] || defaultTone();
  }

  function buildVoice(c, dest, preset, midi, vel, t, opts) {
    opts = opts || {};
    var p = preset.patch;
    var tone = getTone(preset.engineId);
    var baseFreq = midiHz(midi);

    var a = clamp(num(p.amp.a, 0.01) * tone.attack, 0.003, 3.0);
    var d = clamp(num(p.amp.d, 0.35), 0.02, 4.0);
    var s = clamp(num(p.amp.s, 0.6), 0, 1);
    var r = clamp(num(p.amp.r, 0.25) * tone.release, 0.03, 4.0);

    var flt = c.createBiquadFilter();
    flt.type = p.flt.type || 'lowpass';
    var qVal = clamp(num(p.flt.q, 1.0) + tone.resonance, 0.3, 18);
    flt.Q.setValueAtTime(qVal, t);

    var kt = Math.pow(2, (midi - 60) / 12 * 0.25);
    var velScale = 0.45 + 0.55 * clamp(vel, 0.05, 1.2);
    var baseCut = clamp(num(p.flt.cutoff, 2000) * tone.cutoff * kt * velScale, 70, 18000);
    var peakCut = clamp(baseCut * Math.pow(2, num(p.flt.env, 1.0) * 0.65 * clamp(vel, 0.2, 1.2)), 90, 18500);
    var susCut = clamp(baseCut + (peakCut - baseCut) * clamp(num(p.flt.s, 0.4), 0, 1), 70, 18000);
    var fa = clamp(num(p.flt.a, 0.01), 0.002, 2.5);
    var fd = clamp(num(p.flt.d, 0.3), 0.02, 3.5);

    flt.frequency.setValueAtTime(baseCut, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(70, peakCut), t + fa);
    flt.frequency.exponentialRampToValueAtTime(Math.max(70, susCut), t + fa + fd);

    var amp = c.createGain();
    var peakGain = clamp(0.28 * num(p.gain, 0.8) * Math.pow(clamp(vel, 0.05, 1.2), 1.3), 0.01, 0.5);
    var susGain = Math.max(0.0004, peakGain * s);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peakGain, t + a);
    amp.gain.exponentialRampToValueAtTime(susGain, t + a + d);

    var oneShot = s < 0.025;
    if (oneShot) {
      amp.gain.linearRampToValueAtTime(0, t + a + d + 0.02);
    }

    flt.connect(amp);
    amp.connect(dest);

    var nodes = [];
    var oscs = [];
    var waves = p.waves && p.waves.length ? p.waves : [['sawtooth', 0, 0.5, 0, 0]];
    var normScale = 1 / Math.max(1, Math.sqrt(waves.length) * 0.88);
    var extraDetune = num(tone.detune, 0);

    var lfoOsc = null, lfoGain = null;
    if (p.lfo && p.lfo.target && p.lfo.target !== 'off' && p.lfo.depth > 0 && p.lfo.rate > 0) {
      lfoOsc = c.createOscillator();
      lfoOsc.type = 'sine';
      lfoOsc.frequency.setValueAtTime(p.lfo.rate, t);
      lfoGain = c.createGain();
      var lfoDelay = Math.max(0, num(p.lfo.delay, 0));
      var targetDepth = 0;
      if (p.lfo.target === 'filter') {
        targetDepth = baseCut * p.lfo.depth * 0.55;
        lfoGain.gain.setValueAtTime(0, t);
        lfoGain.gain.linearRampToValueAtTime(targetDepth, t + lfoDelay + 0.15);
        lfoGain.connect(flt.frequency);
      } else if (p.lfo.target === 'pitch') {
        targetDepth = p.lfo.depth * 36;
        lfoGain.gain.setValueAtTime(0, t);
        lfoGain.gain.linearRampToValueAtTime(targetDepth, t + lfoDelay + 0.25);
      } else if (p.lfo.target === 'tremolo') {
        targetDepth = peakGain * p.lfo.depth * 0.35;
        lfoGain.gain.setValueAtTime(0, t);
        lfoGain.gain.linearRampToValueAtTime(targetDepth, t + lfoDelay + 0.2);
        lfoGain.connect(amp.gain);
      }
      lfoOsc.connect(lfoGain);
      lfoOsc.start(t);
      nodes.push(lfoOsc);
    }

    var fmMod = null, fmGain = null;
    if (p.fm && p.fm.index > 0) {
      fmMod = c.createOscillator();
      fmMod.type = 'sine';
      fmMod.frequency.setValueAtTime(baseFreq * num(p.fm.ratio, 2.0), t);
      fmGain = c.createGain();
      var fmIdx = num(p.fm.index, 120) * (0.5 + 0.5 * clamp(vel, 0.1, 1.2));
      fmGain.gain.setValueAtTime(fmIdx, t);
      fmGain.gain.exponentialRampToValueAtTime(Math.max(1, fmIdx * 0.04), t + clamp(num(p.fm.decay, 0.25), 0.03, 3.0));
      fmMod.connect(fmGain);
      fmMod.start(t);
      nodes.push(fmMod);
    }

    waves.forEach(function (w, idx) {
      var o = c.createOscillator();
      o.type = w[0] || 'sawtooth';
      var oct = num(w[3], 0);
      var freq = baseFreq * Math.pow(2, oct);
      if (p.pitchDrop && p.pitchDrop.semitones) {
        var startFreq = freq * Math.pow(2, p.pitchDrop.semitones / 12);
        o.frequency.setValueAtTime(clamp(startFreq, 20, 18000), t);
        o.frequency.exponentialRampToValueAtTime(clamp(freq, 20, 18000), t + Math.max(0.01, num(p.pitchDrop.time, 0.04)));
      } else {
        o.frequency.setValueAtTime(freq, t);
      }
      var spreadSign = waves.length > 1 ? ((idx % 2 === 0 ? -1 : 1) * (0.5 + (idx / waves.length))) : 0;
      var baseDet = num(w[1], 0) + spreadSign * extraDetune;
      o._baseDet = baseDet;
      o._origDet = num(w[1], 0);
      o._spreadSign = spreadSign;
      o.detune.setValueAtTime(baseDet + bendCents, t);

      if (lfoGain && p.lfo && p.lfo.target === 'pitch') {
        lfoGain.connect(o.detune);
      }
      if (fmGain && idx === 0) {
        fmGain.connect(o.frequency);
      }

      var og = c.createGain();
      og.gain.setValueAtTime(num(w[2], 0.4) * normScale, t);
      o.connect(og);

      var panVal = num(w[4], 0);
      if (panVal !== 0 && typeof c.createStereoPanner === 'function') {
        var panner = c.createStereoPanner();
        panner.pan.setValueAtTime(clamp(panVal, -1, 1), t);
        og.connect(panner);
        panner.connect(flt);
      } else {
        og.connect(flt);
      }

      o.start(t);
      oscs.push(o);
      nodes.push(o);
    });

    if (p.sub && p.sub > 0) {
      var subO = c.createOscillator();
      subO.type = 'sine';
      var subFreq = baseFreq * 0.5;
      if (p.pitchDrop && p.pitchDrop.semitones) {
        subO.frequency.setValueAtTime(clamp(subFreq * Math.pow(2, p.pitchDrop.semitones / 12), 18, 8000), t);
        subO.frequency.exponentialRampToValueAtTime(clamp(subFreq, 18, 8000), t + Math.max(0.01, num(p.pitchDrop.time, 0.04)));
      } else {
        subO.frequency.setValueAtTime(subFreq, t);
      }
      subO._baseDet = 0;
      subO._origDet = 0;
      subO._spreadSign = 0;
      subO.detune.setValueAtTime(bendCents, t);
      var subG = c.createGain();
      subG.gain.setValueAtTime(p.sub * 0.52, t);
      subO.connect(subG);
      subG.connect(flt);
      subO.start(t);
      oscs.push(subO);
      nodes.push(subO);
    }

    var naturalEnd = oneShot ? (t + a + d + 0.03) : Infinity;
    var v = {
      id: ++voiceSeq,
      c: c,
      preset: preset,
      engineId: preset.engineId,
      midi: midi,
      vel: vel,
      amp: amp,
      flt: flt,
      oscs: oscs,
      nodes: nodes,
      a: a, d: d, s: s, r: r,
      oneShot: oneShot,
      naturalEnd: naturalEnd,
      endAt: naturalEnd,
      released: false,
      sustained: false,
      held: false,
      src: opts.src || 'live'
    };
    if (oneShot) stopNodes(v, naturalEnd + 0.02);
    return v;
  }

  function stopNodes(v, at) {
    v.nodes.forEach(function (n) { try { n.stop(at); } catch (e) {} });
  }

  function rampOff(v, t, dur) {
    var g = v.amp.gain;
    var rel = Math.max(0.008, dur);
    try {
      if (typeof g.cancelAndHoldAtTime === 'function') {
        g.cancelAndHoldAtTime(t);
      } else {
        var cur = g.value;
        g.cancelScheduledValues(t);
        g.setValueAtTime(Math.max(0.0001, cur), t);
      }
      g.exponentialRampToValueAtTime(0.0003, t + rel);
      g.linearRampToValueAtTime(0, t + rel + 0.012);
    } catch (e) {
      try { g.setTargetAtTime(0, t, rel / 4); } catch (e2) {}
    }
    v.endAt = Math.min(v.endAt, t + rel + 0.015);
    stopNodes(v, t + rel + 0.03);
  }

  function releaseVoice(v, fast) {
    if (!v || v.released) return;
    v.released = true;
    v.sustained = false;
    var now = v.c.currentTime;
    rampOff(v, now, fast ? 0.008 : v.r);
  }

  function pruneLive() {
    liveVoices = liveVoices.filter(function (v) {
      try { return v.endAt > v.c.currentTime; } catch (e) { return false; }
    });
  }

  function stealIfFull() {
    pruneLive();
    while (liveVoices.length >= 24) {
      var victim = liveVoices.find(function (v) { return v.released; }) ||
                   liveVoices.find(function (v) { return v.sustained; }) ||
                   liveVoices[0];
      if (!victim) break;
      releaseVoice(victim, true);
      liveVoices.splice(liveVoices.indexOf(victim), 1);
    }
  }

  function startLive(c, dest, preset, midi, vel, t, hold) {
    stealIfFull();
    liveVoices.forEach(function (v) {
      if (v.src === 'live' && v.midi === midi && !v.released) releaseVoice(v, true);
    });
    var v = buildVoice(c, dest, preset, midi, vel, t, { src: 'live' });
    liveVoices.push(v);
    S.stats.live++;

    if (!pendingConfirm[midi]) pendingConfirm[midi] = [];
    pendingConfirm[midi].push(v);

    var fallbackHold = Math.max(0.18, num(hold, 0.85));
    setTimeout(function () {
      var arr = pendingConfirm[midi];
      if (arr) {
        var idx = arr.indexOf(v);
        if (idx >= 0) arr.splice(idx, 1);
      }
      if (!v.held && !v.released) {
        var endAt = Math.max(v.c.currentTime + 0.01, t + fallbackHold);
        v.released = true;
        rampOff(v, endAt, v.r);
      }
    }, 35);
    return v;
  }

  function confirmHeld(midi) {
    var arr = pendingConfirm[midi];
    if (!arr || !arr.length) return;
    arr.forEach(function (v) { v.held = true; });
    pendingConfirm[midi] = [];
  }

  function noteOffMidi(midi) {
    liveVoices.forEach(function (v) {
      if (v.src !== 'live' || v.released) return;
      if (v.midi !== midi && v.rawKey !== midi && v.key !== midi) return;
      if (pedal) { v.sustained = true; return; }
      releaseVoice(v, false);
    });
  }

  function allLiveOff(hard) {
    liveVoices.forEach(function (v) { if (hard || v.src === 'live') releaseVoice(v, !!hard); });
    pedal = false;
  }

  function applyLiveTone(engineId) {
    var tone = getTone(engineId);
    liveVoices.forEach(function (v) {
      if (v.released || v.engineId !== engineId) return;
      try {
        var now = v.c.currentTime;
        var p = v.preset.patch;
        var kt = Math.pow(2, (v.midi - 60) / 12 * 0.25);
        var cut = clamp(num(p.flt.cutoff, 2000) * tone.cutoff * kt, 70, 18000);
        v.flt.frequency.setTargetAtTime(cut, now, 0.025);
        v.flt.Q.setTargetAtTime(clamp(num(p.flt.q, 1.0) + tone.resonance, 0.3, 18), now, 0.025);
        v.r = clamp(num(p.amp.r, 0.25) * tone.release, 0.03, 4.0);
        v.oscs.forEach(function (o) {
          var d = o._origDet + o._spreadSign * tone.detune;
          o._baseDet = d;
          o.detune.setTargetAtTime(d + bendCents, now, 0.02);
        });
      } catch (e) {}
    });
  }

  S.setTone = function (engineId, key, val) {
    if (!S.tone[engineId]) S.tone[engineId] = defaultTone();
    S.tone[engineId][key] = Number(val);
    applyLiveTone(engineId);
    return S.tone[engineId];
  };

  S.resetTone = function (engineId) {
    S.tone[engineId] = defaultTone();
    applyLiveTone(engineId);
    return S.tone[engineId];
  };

  S.activeVoiceCount = function () {
    pruneLive();
    return liveVoices.filter(function (v) { return !v.released; }).length;
  };

  /* ---------------- Register with Spark & Hook galaGoldenV1 ---------------- */
  function registerAll() {
    var lab = window.galaSparkLab;
    var G = window.galaGoldenV1;
    if (!lab || typeof lab.registerInst !== 'function' || !G || typeof G.hook !== 'function') return false;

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
          var kind = classify(c, t);
          midi = Math.round(clamp(midi, 0, 127));
          var vel = clamp((vol == null ? 0.9 : vol) / 0.9, 0.05, 1.25);
          if (kind === 'live') {
            startLive(c, dest, preset, midi, Math.min(1, vel), t, hold);
            return;
          }
          if (kind === 'offline') S.stats.offline++; else S.stats.sched++;
          var v = buildVoice(c, dest, preset, midi, vel, t, { src: kind });
          if (kind !== 'offline') liveVoices.push(v);
          var end = t + Math.max(0.06, num(hold, 0.3));
          if (!v.oneShot || v.naturalEnd > end + v.r) {
            v.released = true;
            rampOff(v, end, v.r);
          } else {
            v.endAt = v.naturalEnd;
          }
        } catch (err) {
          oops('hook', err);
        }
      };
      S._hooked = true;
    }

    var count = 0;
    S.presets.forEach(function (ins) {
      var p = ins.patch;
      var fallbackWaves = p.waves.slice(0, 3).map(function (w) { return [w[0], w[1], w[2]]; });
      var def = {
        fam: ins.fam || 'lead',
        waves: fallbackWaves,
        a: p.amp.a,
        d: p.amp.d,
        s: p.amp.s,
        r: p.amp.r,
        fc: p.flt.cutoff
      };
      try {
        if (lab.registerInst(ins.name, def, { license: 'Original Spark Synth Bank — ' + ins.engineName })) {
          count++;
        }
      } catch (err) {
        oops('register ' + ins.name, err);
      }
    });
    S.registered = count;

    try {
      var SD = window.galaSparkDeepSpace;
      if (SD && typeof SD.renderBrowser === 'function') SD.renderBrowser();
    } catch (e) {}

    hookNoteEvents();
    return count > 0;
  }

  function hookNoteEvents() {
    if (S._eventsHooked) return;
    S._eventsHooked = true;
    var SP = window.galaSparkSoundPro;
    if (SP && SP.on) {
      SP.on('note', function (d) {
        if (!d) return;
        if (d.on) {
          if (d.src === 'kb' || d.src === 'midi') {
            confirmHeld(d.sounding != null ? d.sounding : d.midi);
          }
        } else {
          noteOffMidi(d.src === 'kb' ? d.key : (d.raw != null ? d.raw : d.midi));
        }
      });
      SP.on('bend', function (d) {
        bendCents = (d && d.cents) || 0;
        liveVoices.forEach(function (v) {
          if (v.released) return;
          var now = v.c.currentTime;
          v.oscs.forEach(function (o) { try { o.detune.setTargetAtTime(o._baseDet + bendCents, now, 0.005); } catch (e) {} });
        });
      });
      SP.on('pedal', function (d) {
        pedal = !!(d && d.on);
        if (!pedal) {
          liveVoices.forEach(function (v) { if (v.sustained) releaseVoice(v, false); });
        }
      });
      var origPanic = SP.panic;
      if (typeof origPanic === 'function') {
        SP.panic = function () {
          try { allLiveOff(true); } catch (e) {}
          return origPanic.apply(this, arguments);
        };
      }
    }

    function bindRecorder() {
      var K = window.SparkKeys;
      if (!K || !K.recorder || K.recorder.__synthBanks) return !!(K && K.recorder);
      var origNote = K.recorder.note;
      if (typeof origNote !== 'function') return false;
      K.recorder.note = function (isOn, m) {
        try {
          if (isOn) confirmHeld(m); else noteOffMidi(m);
        } catch (e) { oops('rec', e); }
        return origNote.apply(this, arguments);
      };
      K.recorder.__synthBanks = true;
      return true;
    }
    if (!bindRecorder()) {
      var iv = setInterval(function () { if (bindRecorder()) clearInterval(iv); }, 400);
      setTimeout(function () { clearInterval(iv); }, 20000);
    }
  }

  /* ---------------- Select & Audition Helpers ---------------- */
  function selectPreset(name, doAudition) {
    var preset = S.byName[name];
    if (!preset) return false;
    S.activeEngineId = preset.engineId;
    S.activePresetName = preset.name;

    try {
      if (window.SparkKeys && typeof window.SparkKeys.selectInstrument === 'function') {
        window.SparkKeys.selectInstrument('voice', name);
      } else {
        var pv = document.getElementById('playVoice');
        if (pv) {
          pv.value = name;
          pv.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    } catch (e) { oops('select', e); }

    try {
      var lab = window.galaSparkLab;
      var arm = lab && lab.armTrack ? lab.armTrack() : null;
      if (arm && arm.role !== 'drums' && arm.inst !== name) {
        arm.inst = name;
        if (lab.saveProj) lab.saveProj();
        if (lab.renderTracks) lab.renderTracks();
      }
    } catch (e) {}

    if (doAudition) auditionPreset(name);
    updateUiState();
    return true;
  }

  function auditionPreset(name) {
    var preset = S.byName[name];
    if (!preset) return false;
    try {
      var lab = window.galaSparkLab;
      var c = lab && lab.ac ? lab.ac() : null;
      if (!c) return false;
      if (c.state === 'suspended' && c.resume) c.resume();
      var dest = null;
      try {
        var arm = lab.armTrack && lab.armTrack();
        if (arm && arm.role !== 'drums' && lab.chainDest) dest = lab.chainDest(arm);
      } catch (e) {}
      if (!dest) {
        try { if (lab.chainDest) dest = lab.chainDest({ name: 'Synth Banks Preview', spsLive: true }); } catch (e) {}
      }
      if (!dest) dest = c.destination;

      var t = c.currentTime + 0.01;
      var isBass = preset.fam === 'bass';
      var isPad = preset.fam === 'pad' || preset.fam === 'strings';
      var notes = isBass ? [36] : (isPad ? [60, 64, 67] : [60, 67]);
      var dur = isPad ? 0.85 : (isBass ? 0.45 : 0.38);

      notes.forEach(function (m, i) {
        var nt = t + (isPad ? 0 : i * 0.06);
        var v = buildVoice(c, dest, preset, m, 0.82, nt, { src: 'preview' });
        liveVoices.push(v);
        S.stats.sched++;
        if (!v.oneShot) { v.released = true; rampOff(v, nt + dur, Math.min(v.r, 0.7)); }
      });
      return true;
    } catch (e) {
      oops('audition', e);
      return false;
    }
  }

  S.select = selectPreset;
  S.audition = auditionPreset;

  /* ---------------- Pro Synth Rack / Bank Browser UI ---------------- */
  function $(id) { return document.getElementById(id); }

  function injectStyles() {
    if ($('spSynthBanksCss')) return;
    var st = document.createElement('style');
    st.id = 'spSynthBanksCss';
    st.textContent = [
      'html body #spSbWin:not([hidden]),html body.sd-on #spSbWin:not([hidden]){display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important}',
      '#spSbWin{position:fixed;z-index:100020;background:linear-gradient(180deg,#0c1224 0%,#070b18 100%);color:#f3ecd8;border:1px solid rgba(201,162,39,.55);border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.78),0 0 0 1px rgba(125,238,252,.15);display:flex;flex-direction:column;overflow:hidden;font-family:system-ui,-apple-system,sans-serif;box-sizing:border-box}',
      '#spSbWin[hidden]{display:none!important}',
      '#spSbWin *{box-sizing:border-box}',
      '.spsb-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px;border-bottom:1px solid rgba(201,162,39,.32);background:rgba(15,23,46,.92);flex:none}',
      '.spsb-title-wrap{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}',
      '.spsb-title{margin:0;font-size:15px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#FFD968;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.spsb-badge{font-size:12px;font-weight:600;color:#7deefc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.spsb-close{min-width:44px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(201,162,39,.5);background:rgba(30,38,66,.9);color:#ffe9a8;font-size:14px;font-weight:700;cursor:pointer;flex:none}',
      '.spsb-close:hover{background:rgba(201,162,39,.22)}',
      '.spsb-body{flex:1;overflow-y:auto;overflow-x:hidden;padding:12px 14px;display:flex;flex-direction:column;gap:12px;-webkit-overflow-scrolling:touch}',
      '.spsb-engines{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
      '.spsb-eng{min-height:54px;min-width:44px;padding:8px 10px;border-radius:12px;border:1px solid rgba(148,163,184,.28);background:rgba(16,24,48,.86);color:#e6eefc;cursor:pointer;display:flex;align-items:center;gap:8px;text-align:left;transition:border-color .15s,background .15s,transform .1s}',
      '.spsb-eng:hover{border-color:var(--eng-accent,#7deefc);background:rgba(24,36,68,.95)}',
      '.spsb-eng[aria-selected="true"]{border-color:var(--eng-accent,#FFD968);background:linear-gradient(135deg,rgba(28,40,76,.98),rgba(14,20,42,.98));box-shadow:0 0 0 1px var(--eng-accent,#FFD968),0 6px 18px rgba(0,0,0,.35)}',
      '.spsb-eng-ico{width:28px;height:28px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:#070b18;background:var(--eng-accent,#7deefc);flex:none}',
      '.spsb-eng-meta{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}',
      '.spsb-eng-name{font-size:12.5px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.spsb-eng-cnt{font-size:11px;color:#9eb6d4;white-space:nowrap}',
      '.spsb-bank-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.spsb-bank-title{margin:0;font-size:14px;font-weight:800;color:#fff;display:flex;align-items:center;gap:8px}',
      '.spsb-bank-sub{font-size:12px;color:#9eb6d4}',
      '.spsb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '.spsb-card{display:flex;align-items:stretch;border-radius:11px;border:1px solid rgba(148,163,184,.24);background:rgba(15,22,42,.9);overflow:hidden;min-height:52px}',
      '.spsb-card.is-active{border-color:var(--eng-accent,#FFD968);background:linear-gradient(135deg,rgba(44,36,14,.85),rgba(18,26,52,.95));box-shadow:0 0 0 1px var(--eng-accent,#FFD968)}',
      '.spsb-pick{flex:1;min-width:0;min-height:48px;padding:8px 10px;border:0;background:transparent;color:#f4f0e4;text-align:left;cursor:pointer;display:flex;flex-direction:column;justify-content:center;gap:2px}',
      '.spsb-pick-name{font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.spsb-pick-tag{font-size:11px;color:#9eb6d4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.spsb-card.is-active .spsb-pick-name{color:#FFD968}',
      '.spsb-prev{width:44px;min-width:44px;min-height:48px;border:0;border-left:1px solid rgba(148,163,184,.18);background:rgba(125,238,252,.08);color:#7deefc;font-size:14px;cursor:pointer;flex:none;display:inline-flex;align-items:center;justify-content:center}',
      '.spsb-prev:hover{background:rgba(125,238,252,.2)}',
      '.spsb-tone{border-radius:12px;border:1px solid rgba(125,238,252,.25);background:rgba(10,16,34,.92);padding:10px 12px;display:flex;flex-direction:column;gap:8px}',
      '.spsb-tone-top{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.spsb-tone-lbl{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#7deefc}',
      '.spsb-reset{min-height:44px;min-width:44px;padding:0 12px;border-radius:9px;border:1px solid rgba(201,162,39,.45);background:rgba(36,30,14,.8);color:#FFD968;font-size:12px;font-weight:700;cursor:pointer}',
      '.spsb-sliders{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}',
      '.spsb-sl{display:flex;flex-direction:column;gap:4px;min-width:0}',
      '.spsb-sl-row{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#cbd5e1;gap:4px}',
      '.spsb-sl-val{color:#7deefc;font-weight:700;font-variant-numeric:tabular-nums}',
      '.spsb-sl input[type="range"]{width:100%;min-height:36px;accent-color:#FFD968;cursor:pointer;margin:0}',
      '.spsb-trigger{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(201,162,39,.6);background:linear-gradient(180deg,rgba(42,34,14,.92),rgba(18,24,48,.94));color:#FFD968;font-size:13px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;flex:none}',
      '.spsb-trigger[aria-expanded="true"]{border-color:#7deefc;color:#7deefc;box-shadow:0 0 0 1px rgba(125,238,252,.45)}',
      '@media (max-width:760px){',
      '  .spsb-engines{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}',
      '  .spsb-grid{grid-template-columns:1fr;gap:6px}',
      '  .spsb-sliders{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
      '  .spsb-head{padding:8px 10px}',
      '  .spsb-body{padding:10px}',
      '}',
      '@media (prefers-reduced-motion:reduce){#spSbWin *,.spsb-trigger{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function formatToneVal(key, val) {
    if (key === 'cutoff' || key === 'attack' || key === 'release') return Math.round(val * 100) + '%';
    if (key === 'resonance') return (val >= 0 ? '+' : '') + val.toFixed(1);
    if (key === 'detune') return Math.round(val) + 'c';
    return String(val);
  }

  function buildWindow() {
    if ($('spSbWin')) return $('spSbWin');
    injectStyles();
    var w = document.createElement('section');
    w.id = 'spSbWin';
    w.hidden = true;
    w.setAttribute('role', 'dialog');
    w.setAttribute('aria-label', 'Spark Synth Banks — 6 Synthesizers, 41 Instruments & Pads');

    var head = document.createElement('div');
    head.className = 'spsb-head';
    var tw = document.createElement('div');
    tw.className = 'spsb-title-wrap';
    var h = document.createElement('h2');
    h.className = 'spsb-title';
    h.textContent = 'Synth Banks \u00B7 6 Engines \u00B7 41 Sounds';
    var badge = document.createElement('div');
    badge.id = 'spSbBadge';
    badge.className = 'spsb-badge';
    badge.setAttribute('role', 'status');
    tw.appendChild(h);
    tw.appendChild(badge);
    var cl = document.createElement('button');
    cl.type = 'button';
    cl.id = 'spSbClose';
    cl.className = 'spsb-close';
    cl.textContent = '\u2715 Close';
    cl.addEventListener('click', closeWin);
    head.appendChild(tw);
    head.appendChild(cl);
    w.appendChild(head);

    var body = document.createElement('div');
    body.className = 'spsb-body';

    var engStrip = document.createElement('div');
    engStrip.id = 'spSbEngines';
    engStrip.className = 'spsb-engines';
    engStrip.setAttribute('role', 'tablist');
    engStrip.setAttribute('aria-label', 'Synthesizer Engines');

    ENGINES.forEach(function (eng) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'spsb-eng';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-sb-eng', eng.id);
      b.setAttribute('aria-selected', 'false');
      b.style.setProperty('--eng-accent', eng.accent);
      b.innerHTML = '<span class="spsb-eng-ico" aria-hidden="true">' + eng.icon + '</span>' +
        '<span class="spsb-eng-meta"><span class="spsb-eng-name">' + eng.name + '</span>' +
        '<span class="spsb-eng-cnt">' + eng.instruments.length + ' instruments</span></span>';
      b.addEventListener('click', function () {
        S.activeEngineId = eng.id;
        renderBank();
      });
      engStrip.appendChild(b);
    });
    body.appendChild(engStrip);

    var bankHead = document.createElement('div');
    bankHead.className = 'spsb-bank-head';
    var bhTitle = document.createElement('h3');
    bhTitle.id = 'spSbBankTitle';
    bhTitle.className = 'spsb-bank-title';
    var bhSub = document.createElement('span');
    bhSub.id = 'spSbBankSub';
    bhSub.className = 'spsb-bank-sub';
    bankHead.appendChild(bhTitle);
    bankHead.appendChild(bhSub);
    body.appendChild(bankHead);

    var grid = document.createElement('div');
    grid.id = 'spSbGrid';
    grid.className = 'spsb-grid';
    grid.setAttribute('role', 'tabpanel');
    body.appendChild(grid);

    var toneBox = document.createElement('div');
    toneBox.className = 'spsb-tone';
    var tTop = document.createElement('div');
    tTop.className = 'spsb-tone-top';
    var tLbl = document.createElement('span');
    tLbl.className = 'spsb-tone-lbl';
    tLbl.textContent = 'Live Synth Tone Controls';
    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.id = 'spSbReset';
    resetBtn.className = 'spsb-reset';
    resetBtn.textContent = 'Reset Patch';
    resetBtn.addEventListener('click', function () {
      S.resetTone(S.activeEngineId);
      renderToneControls();
    });
    tTop.appendChild(tLbl);
    tTop.appendChild(resetBtn);
    toneBox.appendChild(tTop);

    var slWrap = document.createElement('div');
    slWrap.id = 'spSbSliders';
    slWrap.className = 'spsb-sliders';

    var SLIDERS = [
      { key: 'cutoff',    label: 'Cutoff',   min: 0.25, max: 2.5, step: 0.05 },
      { key: 'resonance', label: 'Resonance', min: -3,   max: 10,  step: 0.5  },
      { key: 'attack',    label: 'Attack',   min: 0.2,  max: 3.0, step: 0.05 },
      { key: 'release',   label: 'Release',  min: 0.2,  max: 3.0, step: 0.05 },
      { key: 'detune',    label: 'Detune',   min: 0,    max: 24,  step: 1    }
    ];
    SLIDERS.forEach(function (cfg) {
      var wrap = document.createElement('label');
      wrap.className = 'spsb-sl';
      var row = document.createElement('span');
      row.className = 'spsb-sl-row';
      var nm = document.createElement('span');
      nm.textContent = cfg.label;
      var val = document.createElement('span');
      val.className = 'spsb-sl-val';
      val.setAttribute('data-sb-val', cfg.key);
      row.appendChild(nm);
      row.appendChild(val);
      var inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(cfg.min);
      inp.max = String(cfg.max);
      inp.step = String(cfg.step);
      inp.setAttribute('data-sb-ctrl', cfg.key);
      inp.setAttribute('aria-label', cfg.label);
      inp.addEventListener('input', function () {
        var v = parseFloat(inp.value);
        S.setTone(S.activeEngineId, cfg.key, v);
        val.textContent = formatToneVal(cfg.key, v);
      });
      wrap.appendChild(row);
      wrap.appendChild(inp);
      slWrap.appendChild(wrap);
    });
    toneBox.appendChild(slWrap);
    body.appendChild(toneBox);

    w.appendChild(body);
    document.body.appendChild(w);
    renderBank();
    return w;
  }

  function renderToneControls() {
    var tone = getTone(S.activeEngineId);
    ['cutoff', 'resonance', 'attack', 'release', 'detune'].forEach(function (k) {
      var inp = document.querySelector('#spSbSliders input[data-sb-ctrl="' + k + '"]');
      var val = document.querySelector('#spSbSliders [data-sb-val="' + k + '"]');
      if (inp) inp.value = String(tone[k]);
      if (val) val.textContent = formatToneVal(k, tone[k]);
    });
  }

  function renderBank() {
    var eng = ENGINES.find(function (e) { return e.id === S.activeEngineId; }) || ENGINES[0];
    document.querySelectorAll('#spSbEngines [data-sb-eng]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-sb-eng') === eng.id));
    });
    var bt = $('spSbBankTitle');
    var bs = $('spSbBankSub');
    if (bt) {
      bt.textContent = eng.icon + ' ' + eng.name;
      bt.style.color = eng.accent;
    }
    if (bs) bs.textContent = eng.subtitle + ' (' + eng.instruments.length + ' presets)';

    var grid = $('spSbGrid');
    if (grid) {
      grid.innerHTML = '';
      eng.instruments.forEach(function (ins) {
        var card = document.createElement('div');
        card.className = 'spsb-card' + (S.activePresetName === ins.name ? ' is-active' : '');
        card.style.setProperty('--eng-accent', eng.accent);
        card.setAttribute('data-sb-preset', ins.name);

        var pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'spsb-pick';
        pick.setAttribute('aria-pressed', String(S.activePresetName === ins.name));
        pick.innerHTML = '<span class="spsb-pick-name">' + ins.name + '</span>' +
          '<span class="spsb-pick-tag">' + ins.tag + '</span>';
        pick.addEventListener('click', function () {
          selectPreset(ins.name, true);
        });

        var prev = document.createElement('button');
        prev.type = 'button';
        prev.className = 'spsb-prev';
        prev.setAttribute('aria-label', 'Preview ' + ins.name);
        prev.textContent = '\u25B6';
        prev.addEventListener('click', function (e) {
          e.stopPropagation();
          auditionPreset(ins.name);
        });

        card.appendChild(pick);
        card.appendChild(prev);
        grid.appendChild(card);
      });
    }
    renderToneControls();
    updateBadge();
  }

  function updateBadge() {
    var badge = $('spSbBadge');
    if (!badge) return;
    var preset = S.byName[S.activePresetName];
    if (preset) {
      badge.textContent = preset.engineName + ' \u00B7 ' + preset.name;
    } else {
      badge.textContent = 'Select a synthesizer & instrument';
    }
  }

  function updateUiState() {
    updateBadge();
    if ($('spSbWin') && !$('spSbWin').hidden) {
      renderBank();
    }
  }

  function placeWindow() {
    var w = $('spSbWin');
    if (!w || w.hidden) return;
    var vw = window.innerWidth || 1366;
    var vh = window.innerHeight || 768;
    var isPhone = vw <= 760;
    if (isPhone) {
      w.style.left = '8px';
      w.style.width = (vw - 16) + 'px';
      w.style.top = '52px';
      w.style.height = Math.max(300, vh - 118) + 'px';
    } else {
      var ww = Math.min(760, vw - 40);
      var wh = Math.min(620, vh - 96);
      w.style.width = ww + 'px';
      w.style.left = Math.round((vw - ww) / 2) + 'px';
      w.style.top = Math.max(58, Math.round((vh - wh) / 2)) + 'px';
      w.style.height = wh + 'px';
    }
  }

  function setExpanded(on) {
    ['spSbPlayBtn', 'spSbDeskBtn', 'spSbMobBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    var mi = document.querySelector('.spsb-menu-item');
    if (mi) mi.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function isOpen() {
    var w = $('spSbWin');
    return !!(w && !w.hidden);
  }

  function openWin() {
    var w = buildWindow();
    var dock = $('sawDock');
    if (dock && dock.classList.contains('saw-open')) {
      var tog = $('sawDrawerToggle');
      if (tog) tog.click();
    }
    w.hidden = false;
    placeWindow();
    renderBank();
    setExpanded(true);
    try { $('spSbClose').focus({ preventScroll: true }); } catch (e) {}
  }

  function closeWin() {
    var w = $('spSbWin');
    if (w) w.hidden = true;
    setExpanded(false);
  }

  function toggleWin() {
    if (isOpen()) closeWin(); else openWin();
  }

  S.open = openWin;
  S.close = closeWin;
  S.toggle = toggleWin;
  S.isOpen = isOpen;

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) {
      closeWin();
      e.stopPropagation();
    }
  }, true);

  window.addEventListener('resize', placeWindow);

  /* ---------------- Place Entry Buttons Everywhere ---------------- */
  function makeTrigger(id, label) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'spsb-trigger';
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', 'spSbWin');
    b.setAttribute('aria-label', 'Synth Banks — 6 Synthesizers and 41 Instruments & Pads');
    b.textContent = label;
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleWin();
    });
    return b;
  }

  function placeButtons() {
    injectStyles();

    /* 1. Play / Keyboard Header */
    var playRow = $('sdPlayModeRow');
    if (playRow && !$('spSbPlayBtn')) {
      playRow.appendChild(makeTrigger('spSbPlayBtn', '\uD83C\uDF9B Synth Banks'));
    }

    /* 2. Windows Menu (#sawDock > .swm-menu) */
    var dock = $('sawDock');
    if (dock) {
      var menu = dock.querySelector(':scope > .swm-menu');
      if (menu && !menu.querySelector('.spsb-menu-item')) {
        var mb = document.createElement('button');
        mb.type = 'button';
        mb.className = 'saw-win spsb-menu-item';
        mb.setAttribute('aria-pressed', 'false');
        mb.setAttribute('aria-label', 'Synth Banks — 6 Synthesizers, 41 Instruments & Pads');
        mb.textContent = '\uD83C\uDF9B Synth Banks';
        mb.addEventListener('click', function (e) {
          e.stopPropagation();
          setTimeout(openWin, 0);
        });
        menu.appendChild(mb);
      }
    }

    /* 3. Sound Lab header (if present) */
    var slTabs = document.querySelector('#spSlTabs, .sl-tabs');
    if (slTabs && !$('spSbSlBtn')) {
      var sb = makeTrigger('spSbSlBtn', '\uD83C\uDF9B Synth Banks');
      slTabs.appendChild(sb);
    }
  }

  function boot() {
    var tries = 0;
    (function go() {
      var ok = registerAll();
      placeButtons();
      if (ok) {
        buildWindow();
        setInterval(placeButtons, 900);
        return;
      }
      if (tries++ < 50) setTimeout(go, 300);
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
