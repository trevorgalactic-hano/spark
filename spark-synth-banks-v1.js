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

  /* HB-98: a track can carry a synth ENGINE name (e.g. "Nova Analog Poly") instead of one of its voice
     presets. Engine names are not registered instruments, so Chord Grid / Keyboard / wheel notes were silent.
     Resolve an engine name to that engine's default (first) preset when sounding notes. */
  var engineByName = {};
  ENGINES.forEach(function (eng) { if (eng.instruments && eng.instruments.length) engineByName[eng.name] = eng.instruments[0]; });
  function resolvePreset(name) {
    if (owns(name)) return S.byName[name];
    if (name && Object.prototype.hasOwnProperty.call(engineByName, name)) return engineByName[name];
    return null;
  }
  S.resolvePreset = function (name) { var p = resolvePreset(name); return p ? p.name : null; };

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

  var scopeAnalyser = null;
  var scopeBuf = null;
  var lastAudioPeakAt = 0;

  function tapAnalyser(c, node) {
    try {
      var an = c.__spSbAnalyser;
      if (!an && typeof c.createAnalyser === 'function') {
        an = c.createAnalyser();
        an.fftSize = 1024;
        an.smoothingTimeConstant = 0.78;
        var silent = c.createGain();
        silent.gain.value = 0;
        an.connect(silent);
        silent.connect(c.destination);
        c.__spSbAnalyser = an;
      }
      if (an) {
        node.connect(an);
        scopeAnalyser = an;
        if (!scopeBuf || scopeBuf.length !== an.fftSize) {
          scopeBuf = new Float32Array(an.fftSize);
        }
        lastAudioPeakAt = performance.now();
      }
    } catch (e) {}
  }

  S.getScopeMetrics = function () {
    var rms = 0, peak = 0;
    if (scopeAnalyser && scopeBuf) {
      try {
        if (typeof scopeAnalyser.getFloatTimeDomainData === 'function') {
          scopeAnalyser.getFloatTimeDomainData(scopeBuf);
          var sum = 0;
          for (var i = 0; i < scopeBuf.length; i++) {
            var v = scopeBuf[i];
            var av = v < 0 ? -v : v;
            if (av > peak) peak = av;
            sum += v * v;
          }
          rms = Math.sqrt(sum / scopeBuf.length);
        }
      } catch (e) {}
    }
    return {
      activeVoices: S.activeVoiceCount(),
      rms: rms,
      peak: peak,
      hasAnalyser: !!scopeAnalyser
    };
  };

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
    if (!isOffline(c)) tapAnalyser(c, amp);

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
    if (typeof syncVisualsAfterTone === 'function') syncVisualsAfterTone();
    return S.tone[engineId];
  };

  S.resetTone = function (engineId) {
    S.tone[engineId] = defaultTone();
    applyLiveTone(engineId);
    if (typeof syncVisualsAfterTone === 'function') syncVisualsAfterTone();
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
        return !!resolvePreset(name) || (typeof origOwns === 'function' ? origOwns.call(this, name) : false);
      };
      G.hook = function (c, dest, name, midi, t, hold, vol) {
        var preset = resolvePreset(name);
        if (!preset) return origHook.apply(this, arguments);
        try {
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

    /* HB-98: register each synth ENGINE name as an alias of its default preset so playTone (which bails out
       on unknown instrument names before the Golden hook) can sound tracks that carry the engine name. */
    ENGINES.forEach(function (eng) {
      var ins = engineByName[eng.name];
      if (!ins || !ins.patch) return;
      try {
        if (lab.getInst && lab.getInst(eng.name)) return;
        var p = ins.patch;
        lab.registerInst(eng.name, {
          fam: ins.fam || 'lead',
          waves: p.waves.slice(0, 3).map(function (w) { return [w[0], w[1], w[2]]; }),
          a: p.amp.a, d: p.amp.d, s: p.amp.s, r: p.amp.r, fc: p.flt.cutoff
        }, { license: 'Original Spark Synth Bank — ' + eng.name + ' (engine default: ' + ins.name + ')', alias: true });
      } catch (err) { oops('register engine ' + eng.name, err); }
    });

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

  /* ---------------- Flagship Hardware Synth GUI v2.0 ---------------- */
  function $(id) { return document.getElementById(id); }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        el.setAttribute(k, String(attrs[k]));
      });
    }
    return el;
  }

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  function getActiveEngine() {
    return ENGINES.find(function (e) { return e.id === S.activeEngineId; }) || ENGINES[0];
  }

  function getDisplayPreset() {
    var p = S.byName[S.activePresetName];
    if (p && p.engineId === S.activeEngineId) return p;
    var eng = getActiveEngine();
    return (eng && eng.instruments && eng.instruments[0]) ? S.byName[eng.instruments[0].name] : S.presets[0];
  }

  function fmtHz(hz) {
    if (hz >= 1000) return (hz / 1000).toFixed(hz >= 10000 ? 1 : 2) + ' kHz';
    return Math.round(hz) + ' Hz';
  }

  function fmtTime(sec) {
    if (sec >= 1.0) return sec.toFixed(2) + ' s';
    return Math.round(sec * 1000) + ' ms';
  }

  function formatKnobReadout(key, val, preset) {
    var p = preset && preset.patch ? preset.patch : null;
    if (key === 'cutoff') {
      var baseCut = p && p.flt ? num(p.flt.cutoff, 2000) : 2000;
      return fmtHz(clamp(baseCut * val, 70, 18000));
    }
    if (key === 'resonance') {
      var baseQ = p && p.flt ? num(p.flt.q, 1.0) : 1.0;
      return 'Q ' + clamp(baseQ + val, 0.3, 18).toFixed(1);
    }
    if (key === 'attack') {
      var baseA = p && p.amp ? num(p.amp.a, 0.02) : 0.02;
      return fmtTime(clamp(baseA * val, 0.003, 3.0));
    }
    if (key === 'release') {
      var baseR = p && p.amp ? num(p.amp.r, 0.3) : 0.3;
      return fmtTime(clamp(baseR * val, 0.03, 4.0));
    }
    if (key === 'detune') {
      return '+' + Math.round(val) + ' ct';
    }
    return String(val);
  }

  function famPillText(ins, eng) {
    if (eng && eng.id === 'prism-fm') return 'FM';
    if (eng && eng.id === 'lofi-tape') return 'TAPE';
    var f = String(ins.fam || 'synth').toUpperCase();
    if (f === 'STRINGS') return 'STR';
    return f;
  }

  function injectStyles() {
    if (!$('spSynthGuiCssLink')) {
      var link = document.createElement('link');
      link.id = 'spSynthGuiCssLink';
      link.rel = 'stylesheet';
      link.href = '/spark-synth-gui-v1.css';
      (document.head || document.documentElement).appendChild(link);
    }
    if (!$('spSynthBanksCss')) {
      var st = document.createElement('style');
      st.id = 'spSynthBanksCss';
      st.textContent = '#spSbWin[hidden]{display:none!important}';
      (document.head || document.documentElement).appendChild(st);
    }
  }

  /* ---------------- Quick Audition Strip Audio (Hold & Tap, Zero Stuck Notes) ---------------- */
  var auditionHeld = {};
  var lastPointerAudAt = 0;

  function resolveAudioDest() {
    var lab = window.galaSparkLab;
    var c = lab && lab.ac ? lab.ac() : null;
    if (!c) return null;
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
    return { c: c, dest: dest };
  }

  function stopAuditionKey(keyId, minHoldMs) {
    var rec = auditionHeld[keyId];
    if (!rec) return;
    delete auditionHeld[keyId];
    if (rec.safetyTimer) clearTimeout(rec.safetyTimer);
    if (rec.btn) rec.btn.classList.remove('is-down');
    var elapsed = performance.now() - rec.downAt;
    var waitSec = (minHoldMs && elapsed < minHoldMs) ? ((minHoldMs - elapsed) / 1000) : 0;
    rec.voices.forEach(function (v) {
      if (v.released) return;
      v.released = true;
      var at = v.c.currentTime + waitSec;
      rampOff(v, at, Math.min(v.r, 1.1));
    });
  }

  function startAuditionNotes(keyId, midis, btn, autoReleaseSec) {
    stopAuditionKey(keyId, 0);
    var preset = getDisplayPreset();
    if (!preset) return false;
    var ad = resolveAudioDest();
    if (!ad) return false;
    var c = ad.c, dest = ad.dest;
    var t = c.currentTime + 0.008;
    var voices = [];
    midis.forEach(function (m, i) {
      var nt = t + i * 0.018;
      var v = buildVoice(c, dest, preset, m, 0.86, nt, { src: 'audition' });
      liveVoices.push(v);
      voices.push(v);
      S.stats.live++;
    });
    if (btn) btn.classList.add('is-down');
    var rec = {
      voices: voices,
      btn: btn,
      downAt: performance.now(),
      safetyTimer: setTimeout(function () {
        stopAuditionKey(keyId, 0);
      }, autoReleaseSec ? Math.round(autoReleaseSec * 1000) : 3800)
    };
    auditionHeld[keyId] = rec;
    if (autoReleaseSec) {
      voices.forEach(function (v) {
        if (!v.oneShot) {
          v.released = true;
          rampOff(v, t + autoReleaseSec, Math.min(v.r, 0.9));
        }
      });
    }
    return true;
  }

  function getAuditionChordMidis(preset) {
    var fam = preset ? preset.fam : 'pad';
    if (fam === 'bass') return [36, 43, 48];
    if (fam === 'pad' || fam === 'strings') return [48, 55, 60, 64, 67, 71];
    return [48, 52, 55, 59, 60];
  }

  /* ---------------- Dynamic Engine Hardware Motif Widget ---------------- */
  function renderEngineMotif() {
    var box = $('spSbMotif');
    if (!box) return;
    var eng = getActiveEngine();
    var preset = getDisplayPreset();
    var p = preset && preset.patch ? preset.patch : {};

    if (eng.id === 'prism-fm') {
      var ratio = p.fm && p.fm.ratio ? Number(p.fm.ratio).toFixed(1) : '2.0';
      var idx = p.fm && p.fm.index ? Math.round(p.fm.index) : 180;
      box.innerHTML =
        '<svg class="spsb-motif-svg" width="54" height="18" viewBox="0 0 54 18" aria-hidden="true">' +
        '<rect x="1" y="2" width="18" height="14" rx="3" fill="rgba(56,189,248,.18)" stroke="#38bdf8" stroke-width="1.2"/>' +
        '<text x="10" y="12" text-anchor="middle" fill="#e0f2fe" font-size="7.5" font-weight="800">OP2</text>' +
        '<line x1="20" y1="9" x2="32" y2="9" stroke="#38bdf8" stroke-width="1.4"/>' +
        '<polygon points="31,6 35,9 31,12" fill="#38bdf8"/>' +
        '<rect x="35" y="2" width="18" height="14" rx="3" fill="rgba(224,242,254,.16)" stroke="#bae6fd" stroke-width="1.2"/>' +
        '<text x="44" y="12" text-anchor="middle" fill="#ffffff" font-size="7.5" font-weight="800">OP1</text>' +
        '</svg>' +
        '<span>' + ratio + '× · IDX ' + idx + '</span>';
    } else if (eng.id === 'lofi-tape') {
      box.innerHTML =
        '<svg class="spsb-motif-svg" width="46" height="20" viewBox="0 0 46 20" aria-hidden="true">' +
        '<rect x="1" y="2" width="44" height="16" rx="4" fill="rgba(217,160,91,.12)" stroke="#d9a05b" stroke-width="1.1"/>' +
        '<line x1="13" y1="15" x2="33" y2="15" stroke="#d9a05b" stroke-width="1.1" opacity=".7"/>' +
        '<g class="spsb-reel"><circle cx="13" cy="10" r="5" fill="none" stroke="#f3d5a5" stroke-width="1.2"/>' +
        '<line x1="13" y1="5" x2="13" y2="15" stroke="#f3d5a5" stroke-width="1"/>' +
        '<line x1="8" y1="10" x2="18" y2="10" stroke="#f3d5a5" stroke-width="1"/></g>' +
        '<g class="spsb-reel"><circle cx="33" cy="10" r="5" fill="none" stroke="#f3d5a5" stroke-width="1.2"/>' +
        '<line x1="33" y1="5" x2="33" y2="15" stroke="#f3d5a5" stroke-width="1"/>' +
        '<line x1="28" y1="10" x2="38" y2="10" stroke="#f3d5a5" stroke-width="1"/></g>' +
        '</svg>' +
        '<span>TAPE DECK</span>';
    } else if (eng.id === 'gravity-bass') {
      box.innerHTML =
        '<span class="spsb-motif-dot"></span>' +
        '<span>SUB PRESSURE</span>' +
        '<span class="spsb-pressure-track"><span id="spSbPressureFill" class="spsb-pressure-fill"></span></span>';
    } else if (eng.id === 'hypersaw') {
      box.innerHTML =
        '<svg class="spsb-motif-svg" width="24" height="14" viewBox="0 0 24 14" aria-hidden="true">' +
        '<polyline points="1,12 7,2 7,12 14,2 14,12 21,2 21,12" fill="none" stroke="#22d3ee" stroke-width="1.5"/>' +
        '<polyline points="3,12 9,4 9,12 16,4 16,12 23,4" fill="none" stroke="#facc15" stroke-width="1" opacity=".8"/>' +
        '</svg>' +
        '<span>SUPERSAW STACK</span>';
    } else if (eng.id === 'nebula-pad') {
      box.innerHTML =
        '<svg class="spsb-motif-svg" width="20" height="16" viewBox="0 0 20 16" aria-hidden="true">' +
        '<ellipse cx="10" cy="8" rx="8.5" ry="4" transform="rotate(-18 10 8)" fill="none" stroke="#a78bfa" stroke-width="1.2"/>' +
        '<circle cx="10" cy="8" r="3" fill="#38bdf8"/>' +
        '</svg>' +
        '<span>COSMIC PAD</span>';
    } else {
      box.innerHTML =
        '<span class="spsb-motif-dot"></span>' +
        '<span>ANALOG POLY · 8-VOICE</span>';
    }
  }

  /* ---------------- Interactive Filter Response Curve SVG ---------------- */
  function renderFilterCurve() {
    var svg = $('spSbFilterSvg');
    var lbl = $('spSbFilterVal');
    if (!svg) return;
    var eng = getActiveEngine();
    var preset = getDisplayPreset();
    var tone = getTone(S.activeEngineId);
    var p = preset && preset.patch ? preset.patch : {};
    var fc = clamp(num(p.flt && p.flt.cutoff, 2000) * tone.cutoff, 70, 18000);
    var q = clamp(num(p.flt && p.flt.q, 1.0) + tone.resonance, 0.3, 18);
    var accent = eng.accent || '#f59e0b';

    if (lbl) lbl.textContent = fmtHz(fc) + ' · Q ' + q.toFixed(1);

    var W = 220, H = 86, padL = 6, padR = 6, padT = 10, padB = 8;
    var usableW = W - padL - padR;
    var usableH = H - padT - padB;
    var minF = Math.log10(40), maxF = Math.log10(20000);

    var pts = [];
    var peakX = padL, peakY = H - padB;
    var bestDb = -999;

    for (var i = 0; i <= 48; i++) {
      var frac = i / 48;
      var f = Math.pow(10, minF + frac * (maxF - minF));
      var r = f / fc;
      var mag = 1 / Math.sqrt(Math.pow(1 - r * r, 2) + Math.pow(r / q, 2));
      var db = 20 * Math.log10(Math.max(0.015, mag));
      db = clamp(db, -30, 18);
      var x = padL + frac * usableW;
      var y = padT + ((18 - db) / 48) * usableH;
      pts.push(x.toFixed(1) + ',' + y.toFixed(1));
      if (db > bestDb) { bestDb = db; peakX = x; peakY = y; }
    }

    var fcFrac = clamp((Math.log10(fc) - minF) / (maxF - minF), 0, 1);
    var fcX = (padL + fcFrac * usableW).toFixed(1);
    var lineD = 'M ' + pts.join(' L ');
    var fillD = lineD + ' L ' + (W - padR) + ',' + (H - padB) + ' L ' + padL + ',' + (H - padB) + ' Z';

    svg.innerHTML =
      '<defs>' +
      '<linearGradient id="spSbFltGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + accent + '" stop-opacity="0.42"/>' +
      '<stop offset="100%" stop-color="' + accent + '" stop-opacity="0.02"/>' +
      '</linearGradient></defs>' +
      '<line x1="6" y1="' + (padT + (18 / 48) * usableH).toFixed(1) + '" x2="214" y2="' + (padT + (18 / 48) * usableH).toFixed(1) + '" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3,3"/>' +
      '<line x1="' + fcX + '" y1="6" x2="' + fcX + '" y2="78" stroke="' + accent + '" stroke-opacity="0.45" stroke-dasharray="2,3"/>' +
      '<path d="' + fillD + '" fill="url(#spSbFltGrad)"/>' +
      '<path d="' + lineD + '" fill="none" stroke="' + accent + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<circle cx="' + peakX.toFixed(1) + '" cy="' + peakY.toFixed(1) + '" r="3.4" fill="#ffffff" stroke="' + accent + '" stroke-width="1.8"/>';
  }

  /* ---------------- Interactive ADSR Envelope Curve SVG ---------------- */
  function renderAdsrCurve() {
    var svg = $('spSbAdsrSvg');
    var lbl = $('spSbAdsrVal');
    if (!svg) return;
    var eng = getActiveEngine();
    var preset = getDisplayPreset();
    var tone = getTone(S.activeEngineId);
    var p = preset && preset.patch ? preset.patch : {};
    var a = clamp(num(p.amp && p.amp.a, 0.02) * tone.attack, 0.003, 3.0);
    var d = clamp(num(p.amp && p.amp.d, 0.35), 0.02, 4.0);
    var s = clamp(num(p.amp && p.amp.s, 0.65), 0, 1);
    var r = clamp(num(p.amp && p.amp.r, 0.3) * tone.release, 0.03, 4.0);
    var accent = eng.accent || '#f59e0b';

    if (lbl) lbl.textContent = 'A ' + fmtTime(a) + ' · R ' + fmtTime(r);

    var W = 220, H = 86, padL = 10, padR = 10, padT = 12, padB = 10;
    var usableW = W - padL - padR;
    var baseY = H - padB;
    var topY = padT;
    var susY = baseY - s * (baseY - topY);

    var aW = clamp(Math.sqrt(a / 3.0) * usableW * 0.34, 8, usableW * 0.34);
    var dW = clamp(Math.sqrt(d / 4.0) * usableW * 0.24, 10, usableW * 0.24);
    var rW = clamp(Math.sqrt(r / 4.0) * usableW * 0.32, 10, usableW * 0.32);
    var sW = Math.max(18, usableW - aW - dW - rW);

    var x0 = padL;
    var xA = x0 + aW;
    var xD = xA + dW;
    var xS = xD + sW;
    var xR = Math.min(W - padR, xS + rW);

    var lineD = 'M ' + x0.toFixed(1) + ',' + baseY +
      ' L ' + xA.toFixed(1) + ',' + topY +
      ' Q ' + (xA + dW * 0.35).toFixed(1) + ',' + susY.toFixed(1) + ' ' + xD.toFixed(1) + ',' + susY.toFixed(1) +
      ' L ' + xS.toFixed(1) + ',' + susY.toFixed(1) +
      ' Q ' + (xS + (xR - xS) * 0.35).toFixed(1) + ',' + baseY + ' ' + xR.toFixed(1) + ',' + baseY;
    var fillD = lineD + ' L ' + x0.toFixed(1) + ',' + baseY + ' Z';

    svg.innerHTML =
      '<defs>' +
      '<linearGradient id="spSbAdsrGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + accent + '" stop-opacity="0.4"/>' +
      '<stop offset="100%" stop-color="' + accent + '" stop-opacity="0.02"/>' +
      '</linearGradient></defs>' +
      '<line x1="8" y1="' + baseY + '" x2="212" y2="' + baseY + '" stroke="rgba(255,255,255,0.1)"/>' +
      '<line x1="' + xA.toFixed(1) + '" y1="' + topY + '" x2="' + xA.toFixed(1) + '" y2="' + baseY + '" stroke="rgba(255,255,255,0.08)" stroke-dasharray="2,3"/>' +
      '<line x1="' + xS.toFixed(1) + '" y1="' + susY.toFixed(1) + '" x2="' + xS.toFixed(1) + '" y2="' + baseY + '" stroke="rgba(255,255,255,0.08)" stroke-dasharray="2,3"/>' +
      '<path d="' + fillD + '" fill="url(#spSbAdsrGrad)"/>' +
      '<path d="' + lineD + '" fill="none" stroke="' + accent + '" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<circle cx="' + xA.toFixed(1) + '" cy="' + topY + '" r="3.2" fill="#ffffff" stroke="' + accent + '" stroke-width="1.6"/>' +
      '<circle cx="' + xD.toFixed(1) + '" cy="' + susY.toFixed(1) + '" r="3.0" fill="#ffffff" stroke="' + accent + '" stroke-width="1.6"/>' +
      '<circle cx="' + xS.toFixed(1) + '" cy="' + susY.toFixed(1) + '" r="3.0" fill="#ffffff" stroke="' + accent + '" stroke-width="1.6"/>' +
      '<circle cx="' + xR.toFixed(1) + '" cy="' + baseY + '" r="2.8" fill="' + accent + '"/>';
  }

  /* ---------------- Live Oscilloscope & Stereo Energy Canvas ---------------- */
  var scopeRaf = 0;
  var scopePhase = 0;

  function drawScopeFrame() {
    var cv = $('spSbScope');
    if (!cv) return;
    var rect = cv.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(120, Math.round((rect.width || 280) * dpr));
    var h = Math.max(60, Math.round((rect.height || 86) * dpr));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var eng = getActiveEngine();
    var preset = getDisplayPreset();
    var accent = eng.accent || '#f59e0b';
    var m = S.getScopeMetrics();
    var isLive = m.rms > 0.0012 || m.activeVoices > 0;
    var win = $('spSbWin');
    if (win) win.classList.toggle('is-playing', isLive);

    var pFill = $('spSbPressureFill');
    if (pFill) {
      var pct = isLive ? clamp(Math.round(18 + Math.min(1, m.peak * 2.2) * 82), 18, 100) : 18;
      pFill.style.width = pct + '%';
    }

    var sv = $('spSbScopeVal');
    if (sv) {
      if (isLive) {
        sv.textContent = 'LIVE · ' + Math.max(1, m.activeVoices) + ' VOICE' + (m.activeVoices === 1 ? '' : 'S');
      } else {
        var primaryWave = (preset && preset.patch && preset.patch.waves && preset.patch.waves[0]) ? preset.patch.waves[0][0] : 'saw';
        sv.textContent = 'READY · ' + String(primaryWave).slice(0, 3).toUpperCase();
      }
    }

    ctx.clearRect(0, 0, w, h);

    // Subtle OLED graticule grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w - 18 * dpr, h * 0.5);
    for (var gx = 1; gx < 6; gx++) {
      var x = (gx / 6) * (w - 18 * dpr);
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    var plotW = w - 20 * dpr;
    var midY = h * 0.5;
    ctx.beginPath();

    if (m.rms > 0.0012 && scopeBuf) {
      // Trigger on rising zero-crossing for rock-solid oscilloscope lock
      var start = 0;
      for (var k = 1; k < scopeBuf.length * 0.5; k++) {
        if (scopeBuf[k - 1] <= 0 && scopeBuf[k] > 0) { start = k; break; }
      }
      var samples = Math.min(256, scopeBuf.length - start);
      var gainVis = clamp(0.42 / Math.max(0.14, m.peak), 0.9, 2.8);
      for (var i = 0; i < samples; i++) {
        var px = (i / (samples - 1)) * plotW;
        var py = midY - clamp(scopeBuf[start + i] * gainVis, -0.92, 0.92) * (h * 0.42);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
    } else {
      // Calibrated preview waveform of the active preset's primary oscillator
      scopePhase += reducedMotion() ? 0 : (isLive ? 0.16 : 0.025);
      var wt = (preset && preset.patch && preset.patch.waves && preset.patch.waves[0]) ? preset.patch.waves[0][0] : 'sawtooth';
      var hasFm = !!(preset && preset.patch && preset.patch.fm && preset.patch.fm.index > 0);
      var ampScale = isLive ? 0.34 : 0.22;
      var steps = 96;
      for (var j = 0; j <= steps; j++) {
        var frac = j / steps;
        var ph = frac * Math.PI * 4 + scopePhase;
        var yv = Math.sin(ph);
        if (hasFm) {
          yv = Math.sin(ph + 1.15 * Math.sin(ph * 2.0));
        } else if (wt === 'sawtooth') {
          var cyc = ((ph / (Math.PI * 2)) % 1 + 1) % 1;
          yv = 1 - 2 * cyc;
        } else if (wt === 'square') {
          yv = Math.sin(ph) >= 0 ? 0.85 : -0.85;
        } else if (wt === 'triangle') {
          yv = (2 / Math.PI) * Math.asin(Math.sin(ph));
        }
        var sx = frac * plotW;
        var sy = midY - yv * (h * ampScale);
        if (j === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.0 * dpr;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 7 * dpr;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Dual Stereo L/R Energy Bars on right edge
    var barX = plotW + 5 * dpr;
    var barW = 4.5 * dpr;
    var barH = h - 12 * dpr;
    var lvl = isLive ? clamp(Math.max(0.22, m.peak * 1.9), 0.08, 1) : 0.07;
    var lvlR = isLive ? clamp(lvl * 0.92, 0.08, 1) : 0.07;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(barX, 6 * dpr, barW, barH);
    ctx.fillRect(barX + barW + 2.5 * dpr, 6 * dpr, barW, barH);
    ctx.fillStyle = accent;
    ctx.fillRect(barX, 6 * dpr + barH * (1 - lvl), barW, barH * lvl);
    ctx.fillRect(barX + barW + 2.5 * dpr, 6 * dpr + barH * (1 - lvlR), barW, barH * lvlR);
  }

  function startScopeLoop() {
    if (scopeRaf) return;
    drawScopeFrame();
    if (reducedMotion()) return;
    (function tick() {
      if (!isOpen()) { scopeRaf = 0; return; }
      drawScopeFrame();
      scopeRaf = requestAnimationFrame(tick);
    })();
  }

  function stopScopeLoop() {
    if (scopeRaf) {
      cancelAnimationFrame(scopeRaf);
      scopeRaf = 0;
    }
  }

  /* ---------------- Tactile SVG Rotary Knobs ---------------- */
  var KNOBS = [
    { key: 'cutoff',    label: 'Cutoff',    min: 0.25, max: 2.5, step: 0.05, def: 1.0 },
    { key: 'resonance', label: 'Resonance', min: -3,   max: 10,  step: 0.5,  def: 0   },
    { key: 'attack',    label: 'Attack',    min: 0.2,  max: 3.0, step: 0.05, def: 1.0 },
    { key: 'release',   label: 'Release',   min: 0.2,  max: 3.0, step: 0.05, def: 1.0 },
    { key: 'detune',    label: 'Detune',    min: 0,    max: 24,  step: 1,    def: 0   }
  ];

  function polarXY(cx, cy, r, deg) {
    var rad = (deg - 90) * Math.PI / 180;
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
  }

  function describeArc(cx, cy, r, startDeg, endDeg) {
    var s = polarXY(cx, cy, r, startDeg);
    var e = polarXY(cx, cy, r, endDeg);
    var large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return 'M ' + s[0].toFixed(2) + ' ' + s[1].toFixed(2) + ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + e[0].toFixed(2) + ' ' + e[1].toFixed(2);
  }

  function updateSingleKnobVisual(cfg, val) {
    var btn = document.querySelector('#spSbKnobs [data-sb-knob="' + cfg.key + '"]');
    var valEl = document.querySelector('#spSbKnobs [data-sb-val="' + cfg.key + '"]');
    var preset = getDisplayPreset();
    var text = formatKnobReadout(cfg.key, val, preset);
    if (valEl) valEl.textContent = text;
    if (!btn) return;
    var norm = clamp((val - cfg.min) / (cfg.max - cfg.min), 0, 1);
    var deg = -135 + norm * 270;
    btn.setAttribute('aria-valuenow', String(val));
    btn.setAttribute('aria-valuetext', text);
    var arc = btn.querySelector('.spsb-knob-arc');
    if (arc) {
      arc.setAttribute('d', norm <= 0.005 ? '' : describeArc(32, 32, 26, -135, deg));
    }
    var ptr = btn.querySelector('.spsb-knob-ptr');
    if (ptr) {
      ptr.setAttribute('transform', 'rotate(' + deg.toFixed(1) + ' 32 32)');
    }
  }

  function buildKnobCell(cfg) {
    var cell = document.createElement('div');
    cell.className = 'spsb-knob-cell';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'spsb-knob-btn';
    btn.setAttribute('role', 'slider');
    btn.setAttribute('data-sb-knob', cfg.key);
    btn.setAttribute('aria-label', cfg.label + ' knob (drag up or down, double-click to reset)');
    btn.setAttribute('aria-valuemin', String(cfg.min));
    btn.setAttribute('aria-valuemax', String(cfg.max));
    btn.setAttribute('aria-valuenow', String(cfg.def));

    var trackD = describeArc(32, 32, 26, -135, 135);
    btn.innerHTML =
      '<svg class="spsb-knob-svg" viewBox="0 0 64 64" aria-hidden="true">' +
      '<defs><radialGradient id="spKnobCap_' + cfg.key + '" cx="38%" cy="32%" r="65%">' +
      '<stop offset="0%" stop-color="#3a455d"/><stop offset="65%" stop-color="#1b2233"/><stop offset="100%" stop-color="#0d111b"/>' +
      '</radialGradient></defs>' +
      '<path d="' + trackD + '" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4.2" stroke-linecap="round"/>' +
      '<path class="spsb-knob-arc" d="" fill="none" stroke="var(--eng-accent)" stroke-width="4.2" stroke-linecap="round"/>' +
      '<circle cx="32" cy="32" r="20" fill="url(#spKnobCap_' + cfg.key + ')" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>' +
      '<circle cx="32" cy="32" r="16.5" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1"/>' +
      '<g class="spsb-knob-ptr" transform="rotate(0 32 32)">' +
      '<line x1="32" y1="15.5" x2="32" y2="23.5" stroke="var(--eng-accent-2)" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="32" cy="17" r="1.6" fill="#ffffff"/>' +
      '</g></svg>';

    // Smooth vertical/horizontal drag (Mouse & Touch) + double-tap reset
    var drag = null;
    var lastTapAt = 0;

    function snapVal(raw) {
      var clamped = clamp(raw, cfg.min, cfg.max);
      var stepped = Math.round((clamped - cfg.min) / cfg.step) * cfg.step + cfg.min;
      return Number(clamp(stepped, cfg.min, cfg.max).toFixed(3));
    }

    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      var now = performance.now();
      if (now - lastTapAt < 320) {
        lastTapAt = 0;
        S.setTone(S.activeEngineId, cfg.key, cfg.def);
        return;
      }
      lastTapAt = now;
      var curTone = getTone(S.activeEngineId);
      drag = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startVal: num(curTone[cfg.key], cfg.def)
      };
      btn.classList.add('is-dragging');
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
    });

    btn.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      var deltaPx = (drag.startY - e.clientY) + (e.clientX - drag.startX) * 0.5;
      var range = cfg.max - cfg.min;
      var next = snapVal(drag.startVal + (deltaPx / 140) * range);
      S.setTone(S.activeEngineId, cfg.key, next);
    });

    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      drag = null;
      btn.classList.remove('is-dragging');
      try { if (e) btn.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    btn.addEventListener('pointerup', endDrag);
    btn.addEventListener('pointercancel', endDrag);

    btn.addEventListener('dblclick', function (e) {
      e.preventDefault();
      S.setTone(S.activeEngineId, cfg.key, cfg.def);
    });

    btn.addEventListener('keydown', function (e) {
      var cur = num(getTone(S.activeEngineId)[cfg.key], cfg.def);
      var next = null;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') next = snapVal(cur + cfg.step);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') next = snapVal(cur - cfg.step);
      else if (e.key === 'Home') next = cfg.min;
      else if (e.key === 'End') next = cfg.max;
      if (next !== null) {
        e.preventDefault();
        S.setTone(S.activeEngineId, cfg.key, next);
      }
    });

    var nm = document.createElement('span');
    nm.className = 'spsb-knob-name';
    nm.textContent = cfg.label;

    var valEl = document.createElement('span');
    valEl.className = 'spsb-knob-val';
    valEl.setAttribute('data-sb-val', cfg.key);

    cell.appendChild(btn);
    cell.appendChild(nm);
    cell.appendChild(valEl);
    return cell;
  }

  function renderToneControls() {
    var tone = getTone(S.activeEngineId);
    KNOBS.forEach(function (cfg) {
      updateSingleKnobVisual(cfg, num(tone[cfg.key], cfg.def));
    });
    renderFilterCurve();
    renderAdsrCurve();
  }

  function syncVisualsAfterTone() {
    if ($('spSbWin') && !$('spSbWin').hidden) {
      renderToneControls();
      if (reducedMotion()) drawScopeFrame();
    }
  }

  /* ---------------- Build Hardware Synth Rack Window ---------------- */
  function buildWindow() {
    if ($('spSbWin')) return $('spSbWin');
    injectStyles();
    var w = document.createElement('section');
    w.id = 'spSbWin';
    w.hidden = true;
    w.setAttribute('role', 'dialog');
    w.setAttribute('data-engine', S.activeEngineId);
    w.setAttribute('aria-label', 'Spark Hardware Synthesizers — 6 Engines, 41 Instruments & Pads');

    /* Header */
    var head = document.createElement('div');
    head.className = 'spsb-head';
    var tw = document.createElement('div');
    tw.className = 'spsb-title-wrap';
    var tc = document.createElement('div');
    tc.className = 'spsb-title-col';
    var h = document.createElement('h2');
    h.className = 'spsb-title';
    h.textContent = 'Spark Pro Synth Rack · 6 Engines';
    var badge = document.createElement('div');
    badge.id = 'spSbBadge';
    badge.className = 'spsb-badge';
    badge.setAttribute('role', 'status');
    tc.appendChild(h);
    tc.appendChild(badge);
    tw.appendChild(tc);

    var hr = document.createElement('div');
    hr.className = 'spsb-head-right';
    var motif = document.createElement('div');
    motif.id = 'spSbMotif';
    motif.className = 'spsb-motif';
    var cl = document.createElement('button');
    cl.type = 'button';
    cl.id = 'spSbClose';
    cl.className = 'spsb-close';
    cl.textContent = '✕ Close';
    cl.addEventListener('click', closeWin);
    hr.appendChild(motif);
    hr.appendChild(cl);

    head.appendChild(tw);
    head.appendChild(hr);
    w.appendChild(head);

    /* Body */
    var body = document.createElement('div');
    body.className = 'spsb-body';

    /* 1. 6 Synthesizer Engine Selector Tabs */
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
      b.style.setProperty('--tab-accent', eng.accent);
      b.innerHTML =
        '<span class="spsb-eng-led" aria-hidden="true"></span>' +
        '<span class="spsb-eng-meta">' +
        '<span class="spsb-eng-name">' + eng.short + '</span>' +
        '<span class="spsb-eng-cnt">' + eng.instruments.length + ' sounds</span>' +
        '</span>';
      b.addEventListener('click', function () {
        S.activeEngineId = eng.id;
        renderBank();
      });
      engStrip.appendChild(b);
    });
    body.appendChild(engStrip);

    /* 2. OLED Visual Display Deck (Oscilloscope + Filter Curve + ADSR Curve) */
    var disp = document.createElement('div');
    disp.className = 'spsb-displays';

    var scScope = document.createElement('div');
    scScope.className = 'spsb-screen spsb-screen-scope';
    scScope.innerHTML =
      '<div class="spsb-screen-hd"><span>Oscilloscope</span><span id="spSbScopeVal" class="spsb-screen-val">READY</span></div>' +
      '<div class="spsb-scope-wrap"><canvas id="spSbScope" class="spsb-scope-canvas" aria-label="Live Synthesizer Oscilloscope"></canvas></div>';

    var scFlt = document.createElement('div');
    scFlt.className = 'spsb-screen';
    scFlt.innerHTML =
      '<div class="spsb-screen-hd"><span>Filter</span><span id="spSbFilterVal" class="spsb-screen-val">1.45 kHz</span></div>' +
      '<svg id="spSbFilterSvg" class="spsb-curve-svg" viewBox="0 0 220 86" preserveAspectRatio="none" aria-label="Live Filter Response Curve"></svg>';

    var scAdsr = document.createElement('div');
    scAdsr.className = 'spsb-screen';
    scAdsr.innerHTML =
      '<div class="spsb-screen-hd"><span>ADSR</span><span id="spSbAdsrVal" class="spsb-screen-val">A 420ms</span></div>' +
      '<svg id="spSbAdsrSvg" class="spsb-curve-svg" viewBox="0 0 220 86" preserveAspectRatio="none" aria-label="Live ADSR Envelope Curve"></svg>';

    disp.appendChild(scScope);
    disp.appendChild(scFlt);
    disp.appendChild(scAdsr);
    body.appendChild(disp);

    /* 3. Tactile SVG Rotary Knobs + Quick Audition Strip */
    var toneBox = document.createElement('div');
    toneBox.className = 'spsb-tone';

    var tTop = document.createElement('div');
    tTop.className = 'spsb-tone-top';
    var tLbl = document.createElement('span');
    tLbl.className = 'spsb-tone-lbl';
    tLbl.innerHTML = '<span>Tone Sculpting Console</span><span class="spsb-tone-hint">Drag dials up/down · Double-tap to reset</span>';
    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.id = 'spSbReset';
    resetBtn.className = 'spsb-reset';
    resetBtn.textContent = 'Reset Patch';
    resetBtn.addEventListener('click', function () {
      S.resetTone(S.activeEngineId);
    });
    tTop.appendChild(tLbl);
    tTop.appendChild(resetBtn);
    toneBox.appendChild(tTop);

    var knobRow = document.createElement('div');
    knobRow.id = 'spSbKnobs';
    knobRow.className = 'spsb-knobs';
    KNOBS.forEach(function (cfg) {
      knobRow.appendChild(buildKnobCell(cfg));
    });
    toneBox.appendChild(knobRow);

    /* Quick Audition Strip */
    var audBar = document.createElement('div');
    audBar.id = 'spSbAudition';
    audBar.className = 'spsb-audition-bar';
    var audLbl = document.createElement('span');
    audLbl.className = 'spsb-audition-lbl';
    audLbl.textContent = 'Quick Audition';
    var audKeys = document.createElement('div');
    audKeys.className = 'spsb-audition-keys';

    var AUD_NOTES = [
      { id: 'c3', label: 'C3', midi: 48 },
      { id: 'e3', label: 'E3', midi: 52 },
      { id: 'g3', label: 'G3', midi: 55 },
      { id: 'b3', label: 'B3', midi: 59 },
      { id: 'c4', label: 'C4', midi: 60 }
    ];

    AUD_NOTES.forEach(function (kn) {
      var kb = document.createElement('button');
      kb.type = 'button';
      kb.className = 'spsb-aud-key';
      kb.setAttribute('data-sb-aud', kn.id);
      kb.setAttribute('aria-label', 'Audition note ' + kn.label);
      kb.textContent = kn.label;

      kb.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        lastPointerAudAt = performance.now();
        var preset = getDisplayPreset();
        var m = (preset && preset.fam === 'bass') ? (kn.midi - 12) : kn.midi;
        startAuditionNotes(kn.id, [m], kb, 0);
      });
      function upNote() { stopAuditionKey(kn.id, 220); }
      kb.addEventListener('pointerup', upNote);
      kb.addEventListener('pointercancel', upNote);
      kb.addEventListener('pointerleave', upNote);
      kb.addEventListener('click', function () {
        if (performance.now() - lastPointerAudAt < 250) return;
        var preset = getDisplayPreset();
        var m = (preset && preset.fam === 'bass') ? (kn.midi - 12) : kn.midi;
        startAuditionNotes(kn.id, [m], kb, 0.45);
      });
      audKeys.appendChild(kb);
    });

    var chBtn = document.createElement('button');
    chBtn.type = 'button';
    chBtn.className = 'spsb-aud-key spsb-aud-chord';
    chBtn.setAttribute('data-sb-aud', 'chord');
    chBtn.setAttribute('aria-label', 'Audition synth chord');
    chBtn.textContent = '♫ Chord';
    chBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      lastPointerAudAt = performance.now();
      startAuditionNotes('chord', getAuditionChordMidis(getDisplayPreset()), chBtn, 0);
    });
    function upChord() { stopAuditionKey('chord', 380); }
    chBtn.addEventListener('pointerup', upChord);
    chBtn.addEventListener('pointercancel', upChord);
    chBtn.addEventListener('pointerleave', upChord);
    chBtn.addEventListener('click', function () {
      if (performance.now() - lastPointerAudAt < 250) return;
      startAuditionNotes('chord', getAuditionChordMidis(getDisplayPreset()), chBtn, 0.65);
    });
    audKeys.appendChild(chBtn);

    audBar.appendChild(audLbl);
    audBar.appendChild(audKeys);
    toneBox.appendChild(audBar);
    body.appendChild(toneBox);

    /* 4. LED Preset Bank Matrix */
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

    w.appendChild(body);
    document.body.appendChild(w);
    renderBank();
    return w;
  }

  function renderBank() {
    var eng = getActiveEngine();
    var w = $('spSbWin');
    if (w) {
      w.setAttribute('data-engine', eng.id);
    }

    document.querySelectorAll('#spSbEngines [data-sb-eng]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-sb-eng') === eng.id));
    });

    var bt = $('spSbBankTitle');
    var bs = $('spSbBankSub');
    if (bt) bt.textContent = eng.icon + ' ' + eng.name;
    if (bs) bs.textContent = eng.subtitle + ' · ' + eng.instruments.length + ' Studio Presets';

    var grid = $('spSbGrid');
    if (grid) {
      grid.innerHTML = '';
      eng.instruments.forEach(function (ins, idx) {
        var isAct = S.activePresetName === ins.name;
        var card = document.createElement('div');
        card.className = 'spsb-card' + (isAct ? ' is-active' : '');
        card.setAttribute('data-sb-preset', ins.name);

        var numStr = (idx + 1 < 10 ? '0' : '') + (idx + 1);
        var pill = famPillText(ins, eng);

        var pick = document.createElement('button');
        pick.type = 'button';
        pick.className = 'spsb-pick';
        pick.setAttribute('aria-pressed', String(isAct));
        pick.innerHTML =
          '<span class="spsb-led-col" aria-hidden="true">' +
          '<span class="spsb-pad-led"></span>' +
          '<span class="spsb-pad-num">' + numStr + '</span>' +
          '</span>' +
          '<span class="spsb-pick-info">' +
          '<span class="spsb-pick-top">' +
          '<span class="spsb-pick-name">' + ins.name + '</span>' +
          '<span class="spsb-fam-pill">' + pill + '</span>' +
          '</span>' +
          '<span class="spsb-pick-tag">' + ins.tag + '</span>' +
          '</span>';
        pick.addEventListener('click', function () {
          selectPreset(ins.name, true);
        });

        var prev = document.createElement('button');
        prev.type = 'button';
        prev.className = 'spsb-prev';
        prev.setAttribute('aria-label', 'Preview ' + ins.name);
        prev.textContent = '▶';
        prev.addEventListener('click', function (e) {
          e.stopPropagation();
          auditionPreset(ins.name);
        });

        card.appendChild(pick);
        card.appendChild(prev);
        grid.appendChild(card);
      });
    }

    renderEngineMotif();
    renderToneControls();
    updateBadge();
    if ($('spSbWin') && !$('spSbWin').hidden) drawScopeFrame();
  }

  function updateBadge() {
    var badge = $('spSbBadge');
    if (!badge) return;
    var preset = S.byName[S.activePresetName];
    if (preset) {
      badge.textContent = preset.engineName + ' · ' + preset.name;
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
      w.style.top = '48px';
      w.style.height = Math.max(320, vh - 108) + 'px';
    } else {
      var ww = Math.min(920, vw - 36);
      var wh = Math.min(696, vh - 68);
      w.style.width = ww + 'px';
      w.style.left = Math.round((vw - ww) / 2) + 'px';
      w.style.top = Math.max(34, Math.round((vh - wh) / 2)) + 'px';
      w.style.height = wh + 'px';
    }
  }

  function setExpanded(on) {
    ['spSbPlayBtn', 'spSbDeskBtn', 'spSbMobBtn', 'spSbSlBtn'].forEach(function (id) {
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
    startScopeLoop();
    try { $('spSbClose').focus({ preventScroll: true }); } catch (e) {}
  }

  function closeWin() {
    Object.keys(auditionHeld).forEach(function (k) { stopAuditionKey(k, 0); });
    stopScopeLoop();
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
      playRow.appendChild(makeTrigger('spSbPlayBtn', '🎛 Synth Banks'));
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
        mb.textContent = '🎛 Synth Banks';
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
      var sb = makeTrigger('spSbSlBtn', '🎛 Synth Banks');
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
