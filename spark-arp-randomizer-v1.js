/* SPARK ARPEGGIATOR & RANDOMIZER v1.0.0 · Dec 25, 2026
   Studio-grade BPM-synced Arpeggiator + Musical Randomizer for Spark Professional.
   - Works with all melodic instruments (Keyboard, Piano, Synth, Bass, Strings, Brass, Winds, Guitar, Chord Pads).
     Automatically bypasses drum kits so Drum Pads are untouched.
   - Patterns: Up, Down, Up-Down, Down-Up, Random, As-Played (Order), Chord Pulse.
   - Rate (BPM-synced): 1/4, 1/8, 1/8T, 1/16, 1/16T, 1/32.
   - Octave Range: 1–4 octaves. Gate Length: 15%–100%. Swing: 0%–65%.
   - Velocity Feel: Flat, Accent 1st, Crescendo, Humanize.
   - Latch / Hold mode with zero-stray-note release on Stop, Panic, mode switch, track switch, or Arp Off.
   - Live play + Arranger MIDI recording: emits actual arpeggiated notes through Spark's active instrument engine
     and live MIDI recorder (sparkLiveMidiRec) so recorded clips and WAV export reproduce them faithfully.
   - Musical Randomizer: Randomize Arp, Randomize Idea (Melody / Chords / Bassline) locked to Key & Scale,
     instant Preview, Insert to Track at playhead, and Undo Last Randomize.
   - Strictly professional UI, >= 44px touch targets, user-select: none, prefers-reduced-motion support,
     zero horizontal overflow on iPhone (390x844) and Desktop (1366x768), zero tracking/analytics. */
(function () {
  'use strict';
  if (window.sparkArpRandomizerV1) return;

  var VERSION = '1.0.0';
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (attrs[k] != null) e.setAttribute(k, String(attrs[k]));
      }
    }
    if (text != null) e.textContent = text;
    return e;
  }
  function isPhone() { return window.innerWidth <= 900; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /* ======================== CONSTANTS ======================== */
  var NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var PATTERNS = [
    { id: 'up', label: 'Up' },
    { id: 'down', label: 'Down' },
    { id: 'updown', label: 'Up-Down' },
    { id: 'downup', label: 'Down-Up' },
    { id: 'random', label: 'Random' },
    { id: 'order', label: 'As-Played' },
    { id: 'chord', label: 'Chord Pulse' }
  ];
  var RATES = [
    { id: '1/4', label: '1/4', beats: 1.0 },
    { id: '1/8', label: '1/8', beats: 0.5 },
    { id: '1/8T', label: '1/8T', beats: 1 / 3 },
    { id: '1/16', label: '1/16', beats: 0.25 },
    { id: '1/16T', label: '1/16T', beats: 1 / 6 },
    { id: '1/32', label: '1/32', beats: 0.125 }
  ];
  var VEL_MODES = [
    { id: 'flat', label: 'Flat' },
    { id: 'accent1', label: 'Accent 1st' },
    { id: 'crescendo', label: 'Crescendo' },
    { id: 'humanize', label: 'Humanize' }
  ];
  var SCALES = {
    'Major': [0, 2, 4, 5, 7, 9, 11],
    'Natural Minor': [0, 2, 3, 5, 7, 8, 10],
    'Pentatonic Major': [0, 2, 4, 7, 9],
    'Pentatonic Minor': [0, 3, 5, 7, 10],
    'Dorian': [0, 2, 3, 5, 7, 9, 10],
    'Mixolydian': [0, 2, 4, 5, 7, 9, 10],
    'Harmonic Minor': [0, 2, 3, 5, 7, 8, 11]
  };
  var SCALE_NAMES = Object.keys(SCALES);
  var IDEA_STYLES = [
    { id: 'melody', label: 'Melody' },
    { id: 'chords', label: 'Chords' },
    { id: 'bassline', label: 'Bassline' }
  ];
  var KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16 };

  /* ======================== STATE ======================== */
  var state = {
    enabled: false,
    pattern: 'up',
    rate: '1/8',
    octaves: 2,
    gate: 70,          // 15..100 %
    swing: 0,          // 0..65 %
    velMode: 'accent1',
    latch: false,
    panelOpen: false,
    ideaStyle: 'melody',
    ideaKey: 0,        // 0=C .. 11=B
    ideaScale: 'Major',
    ideaBars: 2,
    lastIdea: null,    // { style, key, scale, bars, notes: [{ beat, midi, len, vel }] }
    previewing: false
  };

  var undoStack = [];  // [{ type: 'arp'|'idea'|'insert', ... }]
  var eventLog = [];   // ring buffer of emitted arp note events

  /* Held & latched note tracking */
  var physicalHeld = new Set();     // notes currently held down by user
  var activePool = [];              // ordered list of unique MIDI notes feeding the arp
  var arpTimer = null;
  var stepIndex = 0;
  var lastRandomMidi = -1;
  var activeGateTimers = new Map(); // midi -> timeoutId
  var activeEmitted = new Set();    // MIDI notes currently sounding from arp
  var isArpEmitting = false;        // re-entrancy guard when calling origNoteOn/Off
  var previewTimers = [];
  var previewNotes = new Set();
  var bedPointers = new Map();      // pointerId -> midi for #spk4Bed capture
  var typedHeld = {};               // key -> midi for musical typing capture
  var lastInstKey = '';

  /* Wrapped engine references */
  var origSKNoteOn = null;
  var origSKNoteOff = null;
  var origSKReleaseAll = null;
  var origSCEngineOn = null;
  var origSCEngineOff = null;

  /* ======================== HELPERS ======================== */
  function getTempo() {
    try {
      var sd = window.sparkDesignDec10;
      if (sd && typeof sd.tempo === 'function') {
        var t = +sd.tempo();
        if (t > 20 && t < 320) return t;
      }
    } catch (e) {}
    try {
      var L = window.galaSparkLab;
      if (L && typeof L.getP === 'function') {
        var p = L.getP();
        if (p && +p.tempo > 20 && +p.tempo < 320) return +p.tempo;
      }
    } catch (e) {}
    var elBpm = $('spk4RecBpm');
    if (elBpm) {
      var v = parseInt(elBpm.value, 10);
      if (v > 20 && v < 320) return v;
    }
    return 120;
  }

  function getRateBeats() {
    for (var i = 0; i < RATES.length; i++) {
      if (RATES[i].id === state.rate) return RATES[i].beats;
    }
    return 0.5;
  }

  function isDrumMode() {
    try {
      var SK = window.SparkKeys;
      if (SK && typeof SK.getInstrument === 'function') {
        var inst = SK.getInstrument();
        if (inst && inst.kind === 'kit') return true;
      }
    } catch (e) {}
    try {
      var g = window.sparkArrangerGridV1;
      if (g && typeof g.getState === 'function') {
        var gs = g.getState();
        if (gs && gs.activePlayerMode === 'drums') return true;
      }
    } catch (e) {}
    return false;
  }

  function arpShouldIntercept() {
    return state.enabled && !isDrumMode();
  }

  function midiName(m) {
    return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  }

  function syncKeyFromSpark() {
    try {
      var ks = $('keySel');
      if (ks) {
        var v = parseInt(ks.value, 10);
        if (v >= 0 && v < 12) state.ideaKey = v;
      }
      var ss = $('scaleSel');
      if (ss && ss.value && SCALES[ss.value]) {
        state.ideaScale = ss.value;
      }
    } catch (e) {}
  }

  /* ======================== ENGINE EMISSION ======================== */
  function emitNoteOn(midi, vel01) {
    var m = clamp(Math.round(midi), 21, 108);
    // Ensure SparkKeys.active doesn't ignore a retriggered note
    if (activeEmitted.has(m)) emitNoteOff(m);
    isArpEmitting = true;
    try {
      if (origSKNoteOn) {
        origSKNoteOn.call(window.SparkKeys, m);
      } else if (window.SparkKeys && typeof window.SparkKeys.noteOn === 'function') {
        window.SparkKeys.noteOn(m);
      } else if (window.galaSparkLab && typeof window.galaSparkLab.perfKey === 'function') {
        window.galaSparkLab.perfKey(m);
      }
      activeEmitted.add(m);
    } catch (e) {
    } finally {
      isArpEmitting = false;
    }
    var ev = {
      midi: m,
      name: midiName(m),
      vel: Math.round(clamp(vel01, 0.2, 1.0) * 127),
      pattern: state.pattern,
      rate: state.rate,
      bpm: getTempo(),
      at: Date.now()
    };
    eventLog.push(ev);
    if (eventLog.length > 120) eventLog.shift();
    flashStepUi(ev);
  }

  function emitNoteOff(midi) {
    var m = clamp(Math.round(midi), 21, 108);
    var t = activeGateTimers.get(m);
    if (t) {
      clearTimeout(t);
      activeGateTimers.delete(m);
    }
    if (!activeEmitted.has(m)) return;
    activeEmitted.delete(m);
    isArpEmitting = true;
    try {
      if (origSKNoteOff) {
        origSKNoteOff.call(window.SparkKeys, m);
      } else if (window.SparkKeys && typeof window.SparkKeys.noteOff === 'function') {
        window.SparkKeys.noteOff(m);
      }
    } catch (e) {
    } finally {
      isArpEmitting = false;
    }
  }

  function releaseAllEmitted() {
    activeGateTimers.forEach(function (tid) { clearTimeout(tid); });
    activeGateTimers.clear();
    Array.from(activeEmitted).forEach(function (m) { emitNoteOff(m); });
    activeEmitted.clear();
    isArpEmitting = true;
    try {
      if (origSKReleaseAll) origSKReleaseAll.call(window.SparkKeys);
    } catch (e) {
    } finally {
      isArpEmitting = false;
    }
  }

  function stopArp(clearAll) {
    if (arpTimer) {
      clearTimeout(arpTimer);
      arpTimer = null;
    }
    if (clearAll !== false) {
      physicalHeld.clear();
      activePool = [];
      bedPointers.clear();
      typedHeld = {};
    }
    stepIndex = 0;
    lastRandomMidi = -1;
    releaseAllEmitted();
    paintHeldKeys();
    updateStatusDisplay();
  }

  /* ======================== ARP SEQUENCE BUILDER ======================== */
  function buildSequence() {
    if (!activePool.length) return [];
    var baseNotes = activePool.slice();
    var octs = clamp(state.octaves | 0, 1, 4);

    if (state.pattern === 'chord') {
      // Chord Pulse: each step is an array of notes shifted by octave
      var chords = [];
      for (var oc = 0; oc < octs; oc++) {
        var grp = baseNotes.map(function (n) { return clamp(n + oc * 12, 21, 108); });
        chords.push(grp);
      }
      return chords;
    }

    var sorted = baseNotes.slice().sort(function (a, b) { return a - b; });
    var expanded = [];
    if (state.pattern === 'order') {
      for (var o = 0; o < octs; o++) {
        for (var i = 0; i < baseNotes.length; i++) {
          var m = baseNotes[i] + o * 12;
          if (m <= 108) expanded.push(m);
        }
      }
      return expanded;
    }

    for (var o2 = 0; o2 < octs; o2++) {
      for (var j = 0; j < sorted.length; j++) {
        var m2 = sorted[j] + o2 * 12;
        if (m2 <= 108) expanded.push(m2);
      }
    }
    if (expanded.length <= 1) return expanded;

    if (state.pattern === 'up') return expanded;
    if (state.pattern === 'down') return expanded.slice().reverse();
    if (state.pattern === 'updown') {
      var back = expanded.slice(1, expanded.length - 1).reverse();
      return expanded.concat(back);
    }
    if (state.pattern === 'downup') {
      var rev = expanded.slice().reverse();
      var fwd = rev.slice(1, rev.length - 1).reverse();
      return rev.concat(fwd);
    }
    // random uses expanded pool directly
    return expanded;
  }

  function computeVelocity(idx, seqLen) {
    var pos = seqLen > 0 ? (idx % seqLen) : 0;
    if (state.velMode === 'flat') return 0.90;
    if (state.velMode === 'accent1') return pos === 0 ? 1.0 : 0.72;
    if (state.velMode === 'crescendo') {
      if (seqLen <= 1) return 0.92;
      return 0.58 + 0.42 * (pos / (seqLen - 1));
    }
    if (state.velMode === 'humanize') {
      return 0.70 + Math.random() * 0.28;
    }
    return 0.90;
  }

  /* ======================== ARP SCHEDULER ======================== */
  function fireStep() {
    arpTimer = null;
    if (!state.enabled || !activePool.length || isDrumMode()) {
      stopArp(true);
      return;
    }

    var seq = buildSequence();
    if (!seq.length) {
      stopArp(true);
      return;
    }

    var bpm = getTempo();
    var stepBeats = getRateBeats();
    var baseStepMs = (60000 / bpm) * stepBeats;
    var swingFrac = clamp(state.swing, 0, 65) / 100;
    // Odd step starts slightly late, even step starts on grid
    var isEvenStep = (stepIndex % 2) === 0;
    var nextDelayMs = isEvenStep
      ? baseStepMs * (1 + swingFrac * 0.5)
      : Math.max(25, baseStepMs * (1 - swingFrac * 0.5));

    var gateFrac = clamp(state.gate, 15, 100) / 100;
    var gateMs = Math.max(28, Math.round(nextDelayMs * gateFrac * (gateFrac >= 0.99 ? 0.98 : 1)));
    var vel = computeVelocity(stepIndex, seq.length);

    if (state.pattern === 'chord') {
      var chordNotes = seq[stepIndex % seq.length];
      chordNotes.forEach(function (m) {
        emitNoteOn(m, vel);
        var tid = setTimeout(function () { emitNoteOff(m); }, gateMs);
        activeGateTimers.set(m, tid);
      });
    } else {
      var noteMidi;
      if (state.pattern === 'random') {
        if (seq.length === 1) {
          noteMidi = seq[0];
        } else {
          var tries = 0;
          do {
            noteMidi = seq[Math.floor(Math.random() * seq.length)];
            tries++;
          } while (noteMidi === lastRandomMidi && tries < 6);
        }
        lastRandomMidi = noteMidi;
      } else {
        noteMidi = seq[stepIndex % seq.length];
      }
      emitNoteOn(noteMidi, vel);
      var tid2 = setTimeout(function () { emitNoteOff(noteMidi); }, gateMs);
      activeGateTimers.set(noteMidi, tid2);
    }

    stepIndex++;
    arpTimer = setTimeout(fireStep, Math.max(25, Math.round(nextDelayMs)));
  }

  function startArpIfNeeded() {
    if (!arpTimer && activePool.length && state.enabled && !isDrumMode()) {
      stepIndex = 0;
      fireStep();
    }
  }

  /* ======================== INPUT HANDLING ======================== */
  function arpNoteDown(midi) {
    var m = clamp(Math.round(midi), 21, 108);
    if (state.latch && physicalHeld.size === 0 && activePool.length > 0) {
      // Starting a new chord while latched replaces the previous latched chord cleanly
      activePool = [];
      stepIndex = 0;
    }
    physicalHeld.add(m);
    if (activePool.indexOf(m) === -1) activePool.push(m);
    paintHeldKeys();
    updateStatusDisplay();
    startArpIfNeeded();
  }

  function arpNoteUp(midi) {
    var m = clamp(Math.round(midi), 21, 108);
    physicalHeld.delete(m);
    if (!state.latch) {
      var idx = activePool.indexOf(m);
      if (idx !== -1) activePool.splice(idx, 1);
      if (!activePool.length) {
        stopArp(false);
        return;
      }
    }
    paintHeldKeys();
    updateStatusDisplay();
  }

  function paintHeldKeys() {
    try {
      var bed = $('spk4Bed');
      if (!bed) return;
      bed.querySelectorAll('.sar-held').forEach(function (k) { k.classList.remove('sar-held'); });
      if (!state.enabled || !activePool.length) return;
      var SK = window.SparkKeys;
      if (SK && typeof SK.el === 'function') {
        activePool.forEach(function (m) {
          var keyEl = SK.el(m);
          if (keyEl) keyEl.classList.add('sar-held');
        });
      }
    } catch (e) {}
  }

  /* ======================== HOOK SPARKKEYS & KEYBOARD ======================== */
  function installEngineHooks() {
    var SK = window.SparkKeys;
    if (SK && typeof SK.noteOn === 'function' && !SK.__sarHooked) {
      SK.__sarHooked = true;
      origSKNoteOn = SK.noteOn;
      origSKNoteOff = SK.noteOff;
      origSKReleaseAll = SK.releaseAll;

      SK.noteOn = function (m) {
        if (!isArpEmitting && arpShouldIntercept()) {
          arpNoteDown(m);
          return;
        }
        return origSKNoteOn.apply(SK, arguments);
      };

      if (typeof origSKNoteOff === 'function') {
        SK.noteOff = function (m) {
          if (!isArpEmitting && arpShouldIntercept()) {
            arpNoteUp(m);
            return;
          }
          return origSKNoteOff.apply(SK, arguments);
        };
      }

      if (typeof origSKReleaseAll === 'function') {
        SK.releaseAll = function () {
          if (!isArpEmitting) stopArp(true);
          return origSKReleaseAll.apply(SK, arguments);
        };
      }
    }

    var SC = window.sparkSoundCore;
    if (SC && SC.engine && typeof SC.engine.noteOn === 'function' && !SC.engine.__sarHooked) {
      SC.engine.__sarHooked = true;
      origSCEngineOn = SC.engine.noteOn;
      origSCEngineOff = SC.engine.noteOff;
      SC.engine.noteOn = function (m, vel, opts) {
        if (!isArpEmitting && arpShouldIntercept()) {
          arpNoteDown(m);
          return;
        }
        return origSCEngineOn.apply(SC.engine, arguments);
      };
      if (typeof origSCEngineOff === 'function') {
        SC.engine.noteOff = function (m) {
          if (!isArpEmitting && arpShouldIntercept()) {
            arpNoteUp(m);
            return;
          }
          return origSCEngineOff.apply(SC.engine, arguments);
        };
      }
    }
  }

  function midiFromBedPoint(x, y) {
    var elAt = document.elementFromPoint(x, y);
    while (elAt && !(elAt.dataset && elAt.dataset.midi)) elAt = elAt.parentElement;
    return elAt ? +elAt.dataset.midi : null;
  }

  function installKeyboardCapture() {
    var bed = $('spk4Bed');
    if (bed && !bed.__sarCapture) {
      bed.__sarCapture = true;
      bed.addEventListener('pointerdown', function (e) {
        if (!arpShouldIntercept()) return;
        var m = midiFromBedPoint(e.clientX, e.clientY);
        if (m == null) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        bedPointers.set(e.pointerId, m);
        arpNoteDown(m);
      }, true);
    }

    if (!window.__sarWinCapture) {
      window.__sarWinCapture = true;
      window.addEventListener('pointermove', function (e) {
        if (!bedPointers.has(e.pointerId)) return;
        var m = midiFromBedPoint(e.clientX, e.clientY);
        var prev = bedPointers.get(e.pointerId);
        if (m === prev) return;
        e.stopImmediatePropagation();
        if (prev != null) arpNoteUp(prev);
        if (m == null) {
          bedPointers.set(e.pointerId, null);
        } else {
          bedPointers.set(e.pointerId, m);
          arpNoteDown(m);
        }
      }, true);

      function endBedPointer(e) {
        if (!bedPointers.has(e.pointerId)) return;
        var prev = bedPointers.get(e.pointerId);
        bedPointers.delete(e.pointerId);
        e.stopImmediatePropagation();
        if (prev != null) {
          var still = false;
          bedPointers.forEach(function (v) { if (v === prev) still = true; });
          if (!still) arpNoteUp(prev);
        }
      }
      window.addEventListener('pointerup', endBedPointer, true);
      window.addEventListener('pointercancel', endBedPointer, true);

      // Musical typing capture when Arp is ON
      window.addEventListener('keydown', function (e) {
        if (!arpShouldIntercept()) return;
        if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
        if (isPhone() && document.body.getAttribute('data-spk-view') !== 'keyboard') return;
        var k = e.key.toLowerCase();
        if (!(k in KEYMAP)) return;
        var base = (window.SparkKeys && typeof window.SparkKeys.base === 'number') ? window.SparkKeys.base : 60;
        var m = base + KEYMAP[k];
        e.stopImmediatePropagation();
        typedHeld[k] = m;
        arpNoteDown(m);
      }, true);

      window.addEventListener('keyup', function (e) {
        var k = e.key.toLowerCase();
        if (k in typedHeld) {
          var m = typedHeld[k];
          delete typedHeld[k];
          e.stopImmediatePropagation();
          arpNoteUp(m);
        }
      }, true);

      // Clean zero-stray-note release on Stop / Back / Play mode change / Chord view change
      document.addEventListener('spark-play-mode-change', function () {
        stopArp(true);
        stopIdeaPreview();
      });

      window.addEventListener('click', function (e) {
        var t = e.target && e.target.closest ? e.target.closest('#sdStop,#sdStopP,#stStop,#sdBack,#sdBackP,#sp2ChordSeg [data-cv]') : null;
        if (t) {
          stopArp(true);
          stopIdeaPreview();
        }
      }, true);

      window.addEventListener('blur', function () {
        if (!state.latch) stopArp(true);
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && state.panelOpen) {
          closePanel();
          e.stopPropagation();
        }
      }, true);
    }
  }

  /* ======================== RANDOMIZER ENGINE ======================== */
  function snapshotArp() {
    return {
      pattern: state.pattern,
      rate: state.rate,
      octaves: state.octaves,
      gate: state.gate,
      swing: state.swing,
      velMode: state.velMode
    };
  }

  function applyArpSnapshot(snap) {
    if (!snap) return;
    state.pattern = snap.pattern;
    state.rate = snap.rate;
    state.octaves = snap.octaves;
    state.gate = snap.gate;
    state.swing = snap.swing;
    state.velMode = snap.velMode;
    syncUi();
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function randomizeArp() {
    var prev = snapshotArp();
    undoStack.push({ type: 'arp', prev: prev });
    if (undoStack.length > 40) undoStack.shift();

    var musicalRates = ['1/8', '1/8', '1/16', '1/16', '1/8T', '1/4', '1/16T'];
    var musicalOcts = [1, 2, 2, 3, 3, 4];
    var tries = 0;
    do {
      state.pattern = pick(PATTERNS).id;
      state.rate = pick(musicalRates);
      state.octaves = pick(musicalOcts);
      state.gate = Math.round((30 + Math.random() * 60) / 5) * 5;
      state.swing = Math.random() < 0.45 ? 0 : Math.round((8 + Math.random() * 34) / 2) * 2;
      state.velMode = pick(VEL_MODES).id;
      tries++;
    } while (
      tries < 6 &&
      state.pattern === prev.pattern &&
      state.rate === prev.rate &&
      state.octaves === prev.octaves
    );

    syncUi();
    setNotice('Randomized Arp: ' + patternLabel(state.pattern) + ' · ' + state.rate + ' · ' + state.octaves + ' Oct · Gate ' + state.gate + '%');
    return snapshotArp();
  }

  function patternLabel(id) {
    for (var i = 0; i < PATTERNS.length; i++) if (PATTERNS[i].id === id) return PATTERNS[i].label;
    return id;
  }

  function scaleMidis(rootPc, scaleName, lowMidi, highMidi) {
    var ints = SCALES[scaleName] || SCALES['Major'];
    var out = [];
    for (var m = lowMidi; m <= highMidi; m++) {
      var rel = ((m - rootPc) % 12 + 12) % 12;
      if (ints.indexOf(rel) !== -1) out.push(m);
    }
    return out;
  }

  function buildDiatonicChord(scalePcs, degree, baseOctMidi, rootPc) {
    var len = scalePcs.length;
    var notes = [];
    for (var step = 0; step < 3; step++) {
      var idx = degree + step * 2;
      var octShift = Math.floor(idx / len) * 12;
      var pc = (rootPc + scalePcs[idx % len]) % 12;
      var m = baseOctMidi + pc + octShift;
      if (m < baseOctMidi) m += 12;
      while (m > 79) m -= 12;
      while (m < 48) m += 12;
      notes.push(m);
    }
    notes.sort(function (a, b) { return a - b; });
    return notes;
  }

  function generateIdeaNotes(style, rootPc, scaleName, bars) {
    var totalBeats = bars * 4;
    var scalePcs = SCALES[scaleName] || SCALES['Major'];
    var notes = [];

    if (style === 'chords') {
      var progs = scalePcs.length >= 7
        ? [[0, 4, 5, 3], [0, 3, 4, 0], [0, 5, 3, 4], [1, 4, 0, 5], [0, 2, 5, 3]]
        : [[0, 2, 3, 1], [0, 3, 2, 4], [0, 1, 3, 2]];
      var prog = pick(progs);
      var rhythm = pick([
        [{ off: 0, len: 3.75, vel: 96 }],
        [{ off: 0, len: 1.75, vel: 100 }, { off: 2, len: 1.75, vel: 88 }],
        [{ off: 0, len: 1.25, vel: 102 }, { off: 1.5, len: 1.0, vel: 84 }, { off: 3, len: 0.75, vel: 92 }]
      ]);
      for (var b = 0; b < bars; b++) {
        var deg = prog[b % prog.length] % scalePcs.length;
        var chord = buildDiatonicChord(scalePcs, deg, 48, rootPc);
        rhythm.forEach(function (hit) {
          chord.forEach(function (m, ci) {
            notes.push({
              beat: +(b * 4 + hit.off).toFixed(3),
              midi: m,
              len: hit.len,
              vel: clamp(hit.vel - ci * 4, 65, 118)
            });
          });
        });
      }
      return notes;
    }

    if (style === 'bassline') {
      var bassPool = scaleMidis(rootPc, scaleName, 36, 55);
      var bProgs = scalePcs.length >= 7
        ? [[0, 4, 5, 3], [0, 3, 4, 4], [0, 5, 1, 4]]
        : [[0, 2, 3, 1], [0, 3, 2, 4]];
      var bProg = pick(bProgs);
      var groove = pick([
        [0, 1.5, 2, 3.5],
        [0, 1, 2.5, 3],
        [0, 0.75, 1.5, 2, 3, 3.5]
      ]);
      for (var bb = 0; bb < bars; bb++) {
        var bDeg = bProg[bb % bProg.length] % scalePcs.length;
        var rootNote = 36 + ((rootPc + scalePcs[bDeg]) % 12);
        var fifthNote = rootNote + 7;
        var octNote = rootNote + 12;
        groove.forEach(function (off, gi) {
          var m = rootNote;
          if (gi === groove.length - 1 && Math.random() < 0.65 && bassPool.length) {
            // Passing tone from scale
            m = pick(bassPool);
          } else if (gi > 0 && Math.random() < 0.35) {
            m = Math.random() < 0.6 ? fifthNote : octNote;
          }
          // Ensure strictly in scale
          if (bassPool.length && bassPool.indexOf(m) === -1) {
            m = bassPool.reduce(function (best, cand) {
              return Math.abs(cand - m) < Math.abs(best - m) ? cand : best;
            }, bassPool[0]);
          }
          var nextOff = gi + 1 < groove.length ? groove[gi + 1] : 4;
          var len = Math.max(0.25, Math.min(1.0, (nextOff - off) * 0.85));
          notes.push({
            beat: +(bb * 4 + off).toFixed(3),
            midi: clamp(m, 33, 58),
            len: +len.toFixed(3),
            vel: gi === 0 ? 112 : (84 + Math.floor(Math.random() * 18))
          });
        });
      }
      return notes;
    }

    // Melody: phrase-based stepwise motion + musical leaps + motif repetition
    var pool = scaleMidis(rootPc, scaleName, 60, 81);
    if (!pool.length) pool = [60, 62, 64, 67, 69, 72];
    var curIdx = Math.floor(pool.length / 3);
    var curBeat = 0;
    var stepDurs = [0.5, 0.5, 0.5, 1.0, 0.25, 0.75];
    while (curBeat < totalBeats - 0.01) {
      var isStrong = Math.abs(curBeat - Math.round(curBeat)) < 0.01 && (Math.round(curBeat) % 2 === 0);
      // Occasional musical rest on weak beats
      if (!isStrong && notes.length > 0 && Math.random() < 0.16) {
        curBeat += 0.5;
        continue;
      }
      var dur = pick(stepDurs);
      if (curBeat + dur > totalBeats) dur = totalBeats - curBeat;
      if (dur < 0.25) break;

      if (notes.length === 0 || (curBeat >= totalBeats - 1 && Math.random() < 0.7)) {
        // Anchor start/end near tonic or 5th
        var tonic = 60 + rootPc;
        var bestI = 0, bestD = 99;
        for (var pi = 0; pi < pool.length; pi++) {
          var d = Math.abs(pool[pi] - tonic);
          if (d < bestD) { bestD = d; bestI = pi; }
        }
        curIdx = bestI;
      } else {
        var delta = pick([-2, -1, -1, 0, 1, 1, 2, 3, -3]);
        curIdx = clamp(curIdx + delta, 0, pool.length - 1);
      }

      notes.push({
        beat: +curBeat.toFixed(3),
        midi: pool[curIdx],
        len: +(dur * 0.88).toFixed(3),
        vel: isStrong ? (98 + Math.floor(Math.random() * 14)) : (78 + Math.floor(Math.random() * 18))
      });
      curBeat = +(curBeat + dur).toFixed(3);
    }
    return notes;
  }

  function randomizeIdea() {
    var prevIdea = state.lastIdea ? JSON.parse(JSON.stringify(state.lastIdea)) : null;
    undoStack.push({ type: 'idea', prevIdea: prevIdea });
    if (undoStack.length > 40) undoStack.shift();

    stopIdeaPreview();
    var notes = generateIdeaNotes(state.ideaStyle, state.ideaKey, state.ideaScale, state.ideaBars);
    state.lastIdea = {
      style: state.ideaStyle,
      key: state.ideaKey,
      scale: state.ideaScale,
      bars: state.ideaBars,
      notes: notes
    };
    syncUi();
    setNotice('Generated ' + state.ideaStyle + ' in ' + NOTE_NAMES[state.ideaKey] + ' ' + state.ideaScale + ' (' + notes.length + ' notes, ' + state.ideaBars + ' bars)');
    return state.lastIdea;
  }

  /* ======================== IDEA PREVIEW ======================== */
  function stopIdeaPreview() {
    previewTimers.forEach(function (t) { clearTimeout(t); });
    previewTimers = [];
    Array.from(previewNotes).forEach(function (m) { emitNoteOff(m); });
    previewNotes.clear();
    state.previewing = false;
    syncUi();
  }

  function previewIdea() {
    if (state.previewing) {
      stopIdeaPreview();
      return false;
    }
    if (!state.lastIdea || !state.lastIdea.notes || !state.lastIdea.notes.length) {
      randomizeIdea();
    }
    var idea = state.lastIdea;
    if (!idea || !idea.notes.length) return false;

    stopArp(true);
    state.previewing = true;
    syncUi();

    var msPerBeat = 60000 / getTempo();
    var maxEnd = 0;
    idea.notes.forEach(function (n) {
      var startMs = Math.round(n.beat * msPerBeat);
      var endMs = Math.round((n.beat + Math.max(0.15, n.len)) * msPerBeat);
      if (endMs > maxEnd) maxEnd = endMs;
      previewTimers.push(setTimeout(function () {
        if (!state.previewing) return;
        previewNotes.add(n.midi);
        emitNoteOn(n.midi, (n.vel || 96) / 127);
      }, startMs));
      previewTimers.push(setTimeout(function () {
        previewNotes.delete(n.midi);
        emitNoteOff(n.midi);
      }, endMs));
    });
    previewTimers.push(setTimeout(function () {
      stopIdeaPreview();
    }, maxEnd + 120));
    setNotice('Previewing ' + idea.style + ' (' + idea.notes.length + ' notes at ' + Math.round(getTempo()) + ' BPM)');
    return true;
  }

  /* ======================== INSERT IDEA TO TRACK ======================== */
  function findMelodicRow() {
    var g = window.sparkArrangerGridV1;
    if (!g || typeof g.getSelectedRow !== 'function') return null;
    var row = g.getSelectedRow();
    if (row && row.kind !== 'audio' && row.tr && row.tr.role !== 'drums') return row;
    // Try to find a melodic track in the project
    try {
      var L = window.galaSparkLab;
      var P = L && typeof L.getP === 'function' ? L.getP() : null;
      if (P && Array.isArray(P.tracks)) {
        for (var i = 0; i < P.tracks.length; i++) {
          var tr = P.tracks[i];
          if (tr && tr.role !== 'drums' && tr.kind !== 'audio') {
            var key = 'tr:' + (tr.id != null ? tr.id : i);
            if (typeof g.selectLayer === 'function') {
              g.selectLayer(key);
              var sel = g.getSelectedRow();
              if (sel && sel.tr && sel.tr.role !== 'drums') return sel;
            }
          }
        }
      }
    } catch (e) {}
    return row && row.kind !== 'audio' ? row : null;
  }

  function insertIdeaToTrack() {
    if (!state.lastIdea || !state.lastIdea.notes || !state.lastIdea.notes.length) {
      randomizeIdea();
    }
    var g = window.sparkArrangerGridV1;
    if (!g || typeof g.createClip !== 'function') {
      setNotice('Arranger is still loading — try again in a moment.');
      return null;
    }
    var row = findMelodicRow();
    if (!row) {
      setNotice('Select a melodic instrument track in the Arranger first.');
      return null;
    }
    var gs = typeof g.getState === 'function' ? g.getState() : { cursorBeat: 0 };
    var startBeat = gs && typeof gs.cursorBeat === 'number' ? gs.cursorBeat : 0;
    var durBeats = state.lastIdea.bars * 4;
    var notesCopy = state.lastIdea.notes.map(function (n) {
      return { beat: n.beat, midi: n.midi, len: n.len, vel: n.vel };
    });

    var clip = g.createClip(row, startBeat, durBeats, notesCopy);
    if (clip) {
      clip.name = 'Rand ' + state.lastIdea.style.charAt(0).toUpperCase() + state.lastIdea.style.slice(1) + ' (' + NOTE_NAMES[state.lastIdea.key] + ')';
      try { if (typeof g.syncTrackFromClips === 'function') g.syncTrackFromClips(row); } catch (e) {}
      undoStack.push({ type: 'insert', clipId: clip.id, trackName: row.name || 'Track' });
      if (undoStack.length > 40) undoStack.shift();
      syncUi();
      setNotice('Inserted ' + notesCopy.length + '-note ' + state.lastIdea.style + ' clip onto ' + (row.name || 'track') + ' at beat ' + (startBeat + 1));
    }
    return clip;
  }

  /* ======================== UNDO ======================== */
  function undoLast() {
    if (!undoStack.length) return false;
    var item = undoStack.pop();
    if (item.type === 'arp') {
      applyArpSnapshot(item.prev);
      setNotice('Undid Arp randomization.');
      return true;
    }
    if (item.type === 'idea') {
      stopIdeaPreview();
      state.lastIdea = item.prevIdea;
      syncUi();
      setNotice('Undid Idea randomization.');
      return true;
    }
    if (item.type === 'insert') {
      var g = window.sparkArrangerGridV1;
      if (g && typeof g.undo === 'function') {
        g.undo();
      }
      syncUi();
      setNotice('Undid clip insertion on ' + (item.trackName || 'track') + '.');
      return true;
    }
    syncUi();
    return false;
  }

  /* ======================== CSS & UI ======================== */
  var CSS = [
    /* Play mode row wrapping cleanly on iPhone with >=44px targets */
    '#sdPlayModeRow{flex-wrap:wrap!important;align-items:stretch!important}',
    '#sdPlayModeRow > button{min-height:44px!important}',
    '#sarPlayArpBtn,#sarPlayOpenBtn,#sarDeskBtn{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;height:44px;padding:0 12px;border-radius:10px;border:1.5px solid rgba(57,213,232,.55);background:linear-gradient(180deg,#121c36,#0a1022);color:#d9f7fc;font:800 13px system-ui,-apple-system,sans-serif;white-space:nowrap;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}',
    '#sarPlayArpBtn[aria-pressed="true"],#sarDeskBtn.sar-on{border-color:#C9A227;background:linear-gradient(180deg,#E2B93B,#B88E1A);color:#0b0f1b;box-shadow:0 0 14px rgba(201,162,39,.4)}',
    '#sarPlayOpenBtn[aria-expanded="true"]{border-color:#39D5E8;background:rgba(57,213,232,.22);color:#ffffff}',
    '#sarPlayArpBtn{flex:1 1 112px}',
    '#sarPlayOpenBtn{flex:1 1 124px}',
    '#sawDock .swm-menu > .sar-menu-item{border-color:rgba(57,213,232,.55)!important;color:#d9f7fc!important;font-weight:800!important;min-height:44px!important}',
    /* Held key indicator on keyboard */
    '#spk4Bed .sar-held{box-shadow:inset 0 0 0 3px #39D5E8!important}',
    /* Floating Arpeggiator & Randomizer Studio Panel */
    '#sarWin{position:fixed;z-index:100020;display:flex;flex-direction:column;box-sizing:border-box;width:min(560px,calc(100vw - 20px));max-width:calc(100vw - 12px);max-height:calc(100dvh - 76px);border:1.5px solid #C9A227;border-radius:16px;background:linear-gradient(180deg,#0d152a,#070c19);box-shadow:0 20px 56px rgba(0,0,0,.72);color:#edf2ff;font-family:system-ui,-apple-system,sans-serif;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}',
    '#sarWin[hidden]{display:none!important}',
    '#sarWin *,#sarWin *::before,#sarWin *::after{box-sizing:border-box;-webkit-user-select:none;user-select:none}',
    '#sarWin .sar-bar{display:flex;align-items:center;gap:8px;flex:none;min-height:48px;padding:4px 8px 4px 14px;border-bottom:1px solid rgba(201,162,39,.4);background:linear-gradient(180deg,rgba(20,30,58,.98),rgba(11,18,36,.98))}',
    '#sarWin .sar-title{flex:1;min-width:0;font:800 15px Orbitron,system-ui,sans-serif;letter-spacing:.03em;color:#FFD968;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#sarWin .sar-led{width:10px;height:10px;border-radius:50%;background:rgba(255,255,255,.18);flex:none;transition:background .08s,box-shadow .08s}',
    '#sarWin .sar-led.lit{background:#39D5E8;box-shadow:0 0 10px #39D5E8}',
    '#sarClose{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:82px;min-height:44px;height:44px;padding:0 14px;border-radius:11px;border:1px solid #C9A227;background:rgba(68,52,12,.68);color:#FFD968;font:800 14px system-ui,sans-serif;cursor:pointer;touch-action:manipulation}',
    '#sarWin .sar-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:9px 10px;display:flex;flex-direction:column;gap:8px}',
    '#sarWin .sar-card{border:1px solid rgba(201,162,39,.28);border-radius:12px;background:rgba(15,24,46,.78);padding:9px 10px;display:flex;flex-direction:column;gap:7px}',
    '#sarWin .sar-sec-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
    '#sarWin .sar-sec-title{font:800 12px Orbitron,system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:#FFD968}',
    '#sarWin .sar-bpm{font:700 12px system-ui,sans-serif;color:#39D5E8;padding:4px 9px;border-radius:999px;background:rgba(57,213,232,.12);border:1px solid rgba(57,213,232,.35)}',
    '#sarWin .sar-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}',
    '#sarWin .sar-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
    '#sarWin .sar-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
    '#sarWin .sar-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(24,36,68,.88);color:#e8eefc;font:700 13px system-ui,sans-serif;cursor:pointer;touch-action:manipulation;text-align:center}',
    '#sarWin .sar-btn[aria-pressed="true"],#sarWin .sar-btn.sar-active{border-color:#C9A227;background:linear-gradient(180deg,#E2B93B,#B88E1A);color:#0b0f1b;font-weight:800}',
    '#sarWin .sar-btn.sar-cyan[aria-pressed="true"],#sarWin .sar-btn.sar-cyan.sar-active{border-color:#39D5E8;background:linear-gradient(180deg,#4CE4F7,#1AA3B8);color:#06121b;font-weight:800}',
    '#sarWin .sar-btn.sar-gold{border-color:#C9A227;background:linear-gradient(180deg,rgba(201,162,39,.34),rgba(128,98,18,.32));color:#FFE48F}',
    '#sarWin .sar-btn.sar-danger{border-color:rgba(244,96,108,.55);background:rgba(120,24,36,.5);color:#ffd5da}',
    '#sarWin .sar-btn:disabled{opacity:.42;cursor:not-allowed}',
    '#sarWin .sar-field{display:flex;flex-direction:column;gap:4px;min-width:0}',
    '#sarWin .sar-label{font:700 11px system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#a8b8dc;display:flex;justify-content:space-between;align-items:center}',
    '#sarWin .sar-label strong{color:#39D5E8;font-size:12px}',
    '#sarWin select.sar-sel{width:100%;min-height:44px;height:44px;padding:0 10px;border-radius:10px;border:1px solid rgba(201,162,39,.4);background:#0d1630;color:#f3f6ff;font:700 13px system-ui,sans-serif;cursor:pointer;touch-action:manipulation}',
    '#sarWin .sar-range-wrap{display:flex;align-items:center;min-height:44px;padding:0 4px}',
    '#sarWin input[type="range"].sar-range{width:100%;height:44px;margin:0;accent-color:#C9A227;cursor:pointer;touch-action:manipulation}',
    '#sarWin .sar-octs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}',
    '#sarWin .sar-roll{height:44px;border-radius:10px;border:1px solid rgba(57,213,232,.25);background:rgba(6,11,24,.92);position:relative;overflow:hidden}',
    '#sarWin .sar-roll-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:600 12px system-ui,sans-serif;color:#7e90b8;padding:0 10px;text-align:center}',
    '#sarWin .sar-roll-note{position:absolute;height:6px;border-radius:3px;background:linear-gradient(90deg,#39D5E8,#FFD968);min-width:5px}',
    '#sarWin .sar-status{font:600 12px system-ui,sans-serif;color:#b8c8ea;padding:8px 10px;border-radius:10px;background:rgba(8,14,30,.85);border:1px solid rgba(255,255,255,.08);min-height:36px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
    '#sarWin .sar-notice{color:#FFE28A;font-weight:700}',
    '@media (max-width:900px){#sarWin{left:6px!important;right:6px!important;width:auto!important;top:56px!important;max-height:calc(100dvh - 128px)!important;border-radius:14px}#sarWin .sar-grid3{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}#sarWin .sar-btn{padding:0 8px;font-size:12px}}',
    '@media (prefers-reduced-motion:reduce){#sarWin,#sarWin *{transition:none!important;animation:none!important}}'
  ].join('\n');

  function injectCss() {
    if ($('sparkArpRandomizerCss')) return;
    var st = document.createElement('style');
    st.id = 'sparkArpRandomizerCss';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  var ui = {};
  var ledTimer = null;

  function flashStepUi(ev) {
    if (ui.led) {
      ui.led.classList.add('lit');
      if (ledTimer) clearTimeout(ledTimer);
      ledTimer = setTimeout(function () { if (ui.led) ui.led.classList.remove('lit'); }, 90);
    }
    if (ui.liveReadout) {
      ui.liveReadout.textContent = 'Step: ' + ev.name + ' · Vel ' + ev.vel;
    }
  }

  function setNotice(msg) {
    if (ui.notice) ui.notice.textContent = msg;
  }

  function updateStatusDisplay() {
    if (!ui.liveReadout) return;
    if (isDrumMode()) {
      ui.liveReadout.textContent = 'Bypassed on Drum Kit (melodic instruments only)';
    } else if (!state.enabled) {
      ui.liveReadout.textContent = 'Arp Off · Enable Arp and play any key or chord';
    } else if (!activePool.length) {
      ui.liveReadout.textContent = state.latch ? 'Latch Ready · Tap a chord to hold & arpeggiate' : 'Arp Ready · Hold keys or chord pads';
    } else {
      ui.liveReadout.textContent = 'Active: ' + activePool.map(midiName).join(' · ');
    }
  }

  function renderIdeaRoll() {
    if (!ui.roll) return;
    ui.roll.innerHTML = '';
    var idea = state.lastIdea;
    if (!idea || !idea.notes || !idea.notes.length) {
      ui.roll.appendChild(el('div', { class: 'sar-roll-empty' }, 'Tap Randomize Idea to generate a scale-locked Melody, Chords, or Bassline'));
      return;
    }
    var totalBeats = idea.bars * 4;
    var minM = 127, maxM = 0;
    idea.notes.forEach(function (n) {
      if (n.midi < minM) minM = n.midi;
      if (n.midi > maxM) maxM = n.midi;
    });
    var span = Math.max(12, maxM - minM + 4);
    idea.notes.forEach(function (n) {
      var leftPct = clamp((n.beat / totalBeats) * 100, 0, 98);
      var widthPct = clamp((n.len / totalBeats) * 100, 1.5, 100 - leftPct);
      var topPct = clamp(86 - ((n.midi - minM) / span) * 76, 6, 86);
      var bar = el('div', { class: 'sar-roll-note' });
      bar.style.left = leftPct.toFixed(2) + '%';
      bar.style.width = widthPct.toFixed(2) + '%';
      bar.style.top = topPct.toFixed(1) + '%';
      ui.roll.appendChild(bar);
    });
  }

  function buildPanel() {
    if ($('sarWin')) return $('sarWin');
    var win = el('div', { id: 'sarWin', role: 'dialog', 'aria-label': 'Arpeggiator and Randomizer', hidden: '' });

    // Top bar
    var bar = el('div', { class: 'sar-bar' });
    ui.led = el('span', { class: 'sar-led', 'aria-hidden': 'true' });
    bar.appendChild(ui.led);
    bar.appendChild(el('span', { class: 'sar-title' }, 'Arpeggiator & Randomizer'));
    var closeBtn = el('button', { type: 'button', id: 'sarClose', 'aria-label': 'Close Arpeggiator and Randomizer' }, '✕ Close');
    closeBtn.addEventListener('click', closePanel);
    bar.appendChild(closeBtn);
    win.appendChild(bar);

    var body = el('div', { class: 'sar-body' });

    /* ---- Card 1: BPM-Synced Arpeggiator ---- */
    var arpCard = el('div', { class: 'sar-card' });
    var arpHead = el('div', { class: 'sar-sec-head' });
    arpHead.appendChild(el('span', { class: 'sar-sec-title' }, 'BPM-Synced Arpeggiator'));
    ui.bpmBadge = el('span', { class: 'sar-bpm', id: 'sarBpmBadge' }, Math.round(getTempo()) + ' BPM');
    arpHead.appendChild(ui.bpmBadge);
    arpCard.appendChild(arpHead);

    // Primary toggles: Arp On/Off, Latch/Hold, Panic
    var topRow = el('div', { class: 'sar-grid3' });
    ui.arpToggle = el('button', { type: 'button', id: 'sarArpToggle', class: 'sar-btn', 'aria-pressed': 'false' }, '⚡ Arp: OFF');
    ui.arpToggle.addEventListener('click', function () { setEnabled(!state.enabled); });

    ui.latchToggle = el('button', { type: 'button', id: 'sarLatchToggle', class: 'sar-btn sar-cyan', 'aria-pressed': 'false' }, '🔒 Latch: OFF');
    ui.latchToggle.addEventListener('click', function () { setLatch(!state.latch); });

    ui.panicBtn = el('button', { type: 'button', id: 'sarPanicBtn', class: 'sar-btn sar-danger' }, '■ Release');
    ui.panicBtn.addEventListener('click', function () {
      stopArp(true);
      stopIdeaPreview();
      setNotice('All arpeggiated notes released.');
    });

    topRow.appendChild(ui.arpToggle);
    topRow.appendChild(ui.latchToggle);
    topRow.appendChild(ui.panicBtn);
    arpCard.appendChild(topRow);

    // Pattern + Rate + Velocity Feel selects
    var selGrid = el('div', { class: 'sar-grid3' });

    var patField = el('div', { class: 'sar-field' });
    patField.appendChild(el('label', { class: 'sar-label', for: 'sarPatternSel' }, 'Pattern'));
    ui.patternSel = el('select', { id: 'sarPatternSel', class: 'sar-sel', 'aria-label': 'Arpeggiator pattern' });
    PATTERNS.forEach(function (p) { ui.patternSel.appendChild(el('option', { value: p.id }, p.label)); });
    ui.patternSel.addEventListener('change', function () { state.pattern = ui.patternSel.value; stepIndex = 0; syncUi(); });
    patField.appendChild(ui.patternSel);

    var rateField = el('div', { class: 'sar-field' });
    rateField.appendChild(el('label', { class: 'sar-label', for: 'sarRateSel' }, 'Rate'));
    ui.rateSel = el('select', { id: 'sarRateSel', class: 'sar-sel', 'aria-label': 'Arpeggiator rate' });
    RATES.forEach(function (r) { ui.rateSel.appendChild(el('option', { value: r.id }, r.label)); });
    ui.rateSel.addEventListener('change', function () { state.rate = ui.rateSel.value; syncUi(); });
    rateField.appendChild(ui.rateSel);

    var velField = el('div', { class: 'sar-field' });
    velField.appendChild(el('label', { class: 'sar-label', for: 'sarVelSel' }, 'Velocity'));
    ui.velSel = el('select', { id: 'sarVelSel', class: 'sar-sel', 'aria-label': 'Velocity feel' });
    VEL_MODES.forEach(function (v) { ui.velSel.appendChild(el('option', { value: v.id }, v.label)); });
    ui.velSel.addEventListener('change', function () { state.velMode = ui.velSel.value; syncUi(); });
    velField.appendChild(ui.velSel);

    selGrid.appendChild(patField);
    selGrid.appendChild(rateField);
    selGrid.appendChild(velField);
    arpCard.appendChild(selGrid);

    // Octave Range buttons (1-4)
    var octField = el('div', { class: 'sar-field' });
    octField.appendChild(el('span', { class: 'sar-label' }, 'Octave Range'));
    var octRow = el('div', { class: 'sar-octs' });
    ui.octBtns = {};
    [1, 2, 3, 4].forEach(function (n) {
      var b = el('button', { type: 'button', id: 'sarOct' + n, class: 'sar-btn', 'data-oct': n, 'aria-pressed': 'false' }, n + ' Oct');
      b.addEventListener('click', function () { state.octaves = n; syncUi(); });
      ui.octBtns[n] = b;
      octRow.appendChild(b);
    });
    octField.appendChild(octRow);
    arpCard.appendChild(octField);

    // Gate & Swing sliders
    var sliderGrid = el('div', { class: 'sar-grid2' });

    var gateField = el('div', { class: 'sar-field' });
    var gateLab = el('label', { class: 'sar-label', for: 'sarGateRange' });
    gateLab.appendChild(el('span', null, 'Gate Length'));
    ui.gateVal = el('strong', { id: 'sarGateVal' }, '70%');
    gateLab.appendChild(ui.gateVal);
    gateField.appendChild(gateLab);
    var gateWrap = el('div', { class: 'sar-range-wrap' });
    ui.gateRange = el('input', { type: 'range', id: 'sarGateRange', class: 'sar-range', min: '15', max: '100', step: '5', value: '70', 'aria-label': 'Gate length percent' });
    ui.gateRange.addEventListener('input', function () { state.gate = parseInt(ui.gateRange.value, 10) || 70; syncUi(); });
    gateWrap.appendChild(ui.gateRange);
    gateField.appendChild(gateWrap);

    var swingField = el('div', { class: 'sar-field' });
    var swingLab = el('label', { class: 'sar-label', for: 'sarSwingRange' });
    swingLab.appendChild(el('span', null, 'Swing'));
    ui.swingVal = el('strong', { id: 'sarSwingVal' }, '0%');
    swingLab.appendChild(ui.swingVal);
    swingField.appendChild(swingLab);
    var swingWrap = el('div', { class: 'sar-range-wrap' });
    ui.swingRange = el('input', { type: 'range', id: 'sarSwingRange', class: 'sar-range', min: '0', max: '65', step: '1', value: '0', 'aria-label': 'Swing percent' });
    ui.swingRange.addEventListener('input', function () { state.swing = parseInt(ui.swingRange.value, 10) || 0; syncUi(); });
    swingWrap.appendChild(ui.swingRange);
    swingField.appendChild(swingWrap);

    sliderGrid.appendChild(gateField);
    sliderGrid.appendChild(swingField);
    arpCard.appendChild(sliderGrid);

    // Randomize Arp + Undo row
    var arpRandRow = el('div', { class: 'sar-grid2' });
    ui.randArpBtn = el('button', { type: 'button', id: 'sarRandArpBtn', class: 'sar-btn sar-gold' }, '🎲 Randomize Arp');
    ui.randArpBtn.addEventListener('click', randomizeArp);

    ui.undoBtn = el('button', { type: 'button', id: 'sarUndoBtn', class: 'sar-btn', disabled: '' }, '↶ Undo Last Randomize');
    ui.undoBtn.addEventListener('click', undoLast);

    arpRandRow.appendChild(ui.randArpBtn);
    arpRandRow.appendChild(ui.undoBtn);
    arpCard.appendChild(arpRandRow);
    body.appendChild(arpCard);

    /* ---- Card 2: Musical Randomizer (Idea Generator) ---- */
    var ideaCard = el('div', { class: 'sar-card' });
    var ideaHead = el('div', { class: 'sar-sec-head' });
    ideaHead.appendChild(el('span', { class: 'sar-sec-title' }, 'Musical Idea Randomizer'));
    ideaCard.appendChild(ideaHead);

    // Style pills: Melody / Chords / Bassline
    var styleRow = el('div', { class: 'sar-grid3' });
    ui.styleBtns = {};
    IDEA_STYLES.forEach(function (st) {
      var b = el('button', { type: 'button', id: 'sarStyle_' + st.id, class: 'sar-btn sar-cyan', 'aria-pressed': 'false' }, st.label);
      b.addEventListener('click', function () { state.ideaStyle = st.id; syncUi(); });
      ui.styleBtns[st.id] = b;
      styleRow.appendChild(b);
    });
    ideaCard.appendChild(styleRow);

    // Key + Scale + Bars selects
    var theoryGrid = el('div', { class: 'sar-grid3' });

    var keyField = el('div', { class: 'sar-field' });
    keyField.appendChild(el('label', { class: 'sar-label', for: 'sarKeySel' }, 'Key'));
    ui.keySel = el('select', { id: 'sarKeySel', class: 'sar-sel', 'aria-label': 'Musical key' });
    NOTE_NAMES.forEach(function (nm, idx) { ui.keySel.appendChild(el('option', { value: idx }, nm)); });
    ui.keySel.addEventListener('change', function () { state.ideaKey = parseInt(ui.keySel.value, 10) || 0; syncUi(); });
    keyField.appendChild(ui.keySel);

    var scaleField = el('div', { class: 'sar-field' });
    scaleField.appendChild(el('label', { class: 'sar-label', for: 'sarScaleSel' }, 'Scale'));
    ui.scaleSel = el('select', { id: 'sarScaleSel', class: 'sar-sel', 'aria-label': 'Musical scale' });
    SCALE_NAMES.forEach(function (sc) { ui.scaleSel.appendChild(el('option', { value: sc }, sc)); });
    ui.scaleSel.addEventListener('change', function () { state.ideaScale = ui.scaleSel.value; syncUi(); });
    scaleField.appendChild(ui.scaleSel);

    var barsField = el('div', { class: 'sar-field' });
    barsField.appendChild(el('label', { class: 'sar-label', for: 'sarBarsSel' }, 'Length'));
    ui.barsSel = el('select', { id: 'sarBarsSel', class: 'sar-sel', 'aria-label': 'Idea length in bars' });
    ui.barsSel.appendChild(el('option', { value: '2' }, '2 Bars'));
    ui.barsSel.appendChild(el('option', { value: '4' }, '4 Bars'));
    ui.barsSel.addEventListener('change', function () { state.ideaBars = parseInt(ui.barsSel.value, 10) || 2; syncUi(); });
    barsField.appendChild(ui.barsSel);

    theoryGrid.appendChild(keyField);
    theoryGrid.appendChild(scaleField);
    theoryGrid.appendChild(barsField);
    ideaCard.appendChild(theoryGrid);

    // Visual piano roll preview
    ui.roll = el('div', { class: 'sar-roll', id: 'sarIdeaRoll', 'aria-label': 'Generated idea note preview' });
    ideaCard.appendChild(ui.roll);

    // Actions: Randomize Idea, Preview, Insert to Track
    var ideaActRow = el('div', { class: 'sar-grid3' });
    ui.randIdeaBtn = el('button', { type: 'button', id: 'sarRandIdeaBtn', class: 'sar-btn sar-gold' }, '🎲 Randomize Idea');
    ui.randIdeaBtn.addEventListener('click', randomizeIdea);

    ui.previewIdeaBtn = el('button', { type: 'button', id: 'sarPreviewIdeaBtn', class: 'sar-btn sar-cyan', 'aria-pressed': 'false' }, '▶ Preview');
    ui.previewIdeaBtn.addEventListener('click', previewIdea);

    ui.insertIdeaBtn = el('button', { type: 'button', id: 'sarInsertIdeaBtn', class: 'sar-btn' }, '＋ Insert to Track');
    ui.insertIdeaBtn.addEventListener('click', insertIdeaToTrack);

    ideaActRow.appendChild(ui.randIdeaBtn);
    ideaActRow.appendChild(ui.previewIdeaBtn);
    ideaActRow.appendChild(ui.insertIdeaBtn);
    ideaCard.appendChild(ideaActRow);
    body.appendChild(ideaCard);

    // Status bar
    var statusEl = el('div', { class: 'sar-status' });
    ui.liveReadout = el('span', { id: 'sarLiveReadout' }, 'Arp Off');
    ui.notice = el('span', { id: 'sarNotice', class: 'sar-notice' }, '');
    statusEl.appendChild(ui.liveReadout);
    statusEl.appendChild(ui.notice);
    body.appendChild(statusEl);

    win.appendChild(body);
    document.body.appendChild(win);
    placePanel();
    var b = win.querySelector('.sar-body');
    if (b) b.scrollTop = 0;
    syncUi();
    return win;
  }

  function placePanel() {
    var win = $('sarWin');
    if (!win || win.hidden) return;
    if (isPhone()) return; // handled by @media CSS
    var vw = window.innerWidth;
    var w = Math.min(560, vw - 24);
    win.style.width = w + 'px';
    win.style.left = Math.max(12, Math.round(vw - w - 16)) + 'px';
    win.style.right = 'auto';
    win.style.top = '58px';
  }

  function openPanel() {
    injectCss();
    syncKeyFromSpark();
    var win = buildPanel();
    state.panelOpen = true;
    win.hidden = false;
    // Close Windows dropdown if open
    var d = $('sawDock');
    if (d && d.classList.contains('saw-open')) {
      var t = $('sawDrawerToggle');
      if (t) t.click();
    }
    placePanel();
    syncUi();
  }

  function closePanel() {
    state.panelOpen = false;
    var win = $('sarWin');
    if (win) win.hidden = true;
    syncUi();
  }

  function togglePanel() {
    if (state.panelOpen) closePanel(); else openPanel();
  }

  function setEnabled(on) {
    var next = !!on;
    if (state.enabled === next) return;
    state.enabled = next;
    if (!next) {
      stopArp(true);
    } else {
      // Clear any currently ringing non-arp live notes cleanly
      try {
        if (window.sparkChordPadsFixV1 && typeof window.sparkChordPadsFixV1.releaseLive === 'function') {
          window.sparkChordPadsFixV1.releaseLive('arp-enable');
        }
      } catch (e) {}
    }
    syncUi();
  }

  function setLatch(on) {
    var next = !!on;
    state.latch = next;
    if (!next && physicalHeld.size === 0) {
      stopArp(true);
    }
    syncUi();
  }

  function syncUi() {
    if (ui.bpmBadge) ui.bpmBadge.textContent = Math.round(getTempo()) + ' BPM';
    if (ui.arpToggle) {
      ui.arpToggle.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
      ui.arpToggle.textContent = state.enabled ? '⚡ Arp: ON' : '⚡ Arp: OFF';
    }
    if (ui.latchToggle) {
      ui.latchToggle.setAttribute('aria-pressed', state.latch ? 'true' : 'false');
      ui.latchToggle.textContent = state.latch ? '🔒 Latch: ON' : '🔒 Latch: OFF';
    }
    if (ui.patternSel) ui.patternSel.value = state.pattern;
    if (ui.rateSel) ui.rateSel.value = state.rate;
    if (ui.velSel) ui.velSel.value = state.velMode;
    if (ui.octBtns) {
      [1, 2, 3, 4].forEach(function (n) {
        if (ui.octBtns[n]) ui.octBtns[n].setAttribute('aria-pressed', state.octaves === n ? 'true' : 'false');
      });
    }
    if (ui.gateRange) ui.gateRange.value = String(state.gate);
    if (ui.gateVal) ui.gateVal.textContent = state.gate + '%';
    if (ui.swingRange) ui.swingRange.value = String(state.swing);
    if (ui.swingVal) ui.swingVal.textContent = state.swing + '%';

    if (ui.undoBtn) ui.undoBtn.disabled = undoStack.length === 0;
    if (ui.styleBtns) {
      IDEA_STYLES.forEach(function (st) {
        if (ui.styleBtns[st.id]) ui.styleBtns[st.id].setAttribute('aria-pressed', state.ideaStyle === st.id ? 'true' : 'false');
      });
    }
    if (ui.keySel) ui.keySel.value = String(state.ideaKey);
    if (ui.scaleSel) ui.scaleSel.value = state.ideaScale;
    if (ui.barsSel) ui.barsSel.value = String(state.ideaBars);
    if (ui.previewIdeaBtn) {
      ui.previewIdeaBtn.setAttribute('aria-pressed', state.previewing ? 'true' : 'false');
      ui.previewIdeaBtn.textContent = state.previewing ? '■ Stop' : '▶ Preview';
    }
    renderIdeaRoll();
    updateStatusDisplay();

    // Sync toolbar buttons
    var playArp = $('sarPlayArpBtn');
    if (playArp) {
      playArp.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
      playArp.textContent = state.enabled ? '⚡ Arp: ON' : '⚡ Arp: OFF';
    }
    var playOpen = $('sarPlayOpenBtn');
    if (playOpen) {
      playOpen.setAttribute('aria-expanded', state.panelOpen ? 'true' : 'false');
    }
    var deskBtn = $('sarDeskBtn');
    if (deskBtn) {
      deskBtn.classList.toggle('sar-on', state.enabled);
      deskBtn.setAttribute('aria-expanded', state.panelOpen ? 'true' : 'false');
      deskBtn.textContent = state.enabled ? '⚡ Arp: ON' : '⚡ Arp & Rand';
    }
  }

  /* ======================== TOOLBAR & MENU MOUNTING ======================== */
  function mountButtons() {
    // 1. Instrument / Play mode toolbar (#sdPlayModeRow) — visible on both Desktop & iPhone
    var playRow = $('sdPlayModeRow');
    if (playRow) {
      if (!$('sarPlayArpBtn')) {
        var bArp = el('button', {
          type: 'button',
          id: 'sarPlayArpBtn',
          'aria-pressed': state.enabled ? 'true' : 'false',
          'aria-label': 'Toggle Arpeggiator on or off'
        }, state.enabled ? '⚡ Arp: ON' : '⚡ Arp: OFF');
        bArp.addEventListener('click', function (e) {
          e.stopPropagation();
          setEnabled(!state.enabled);
        });
        playRow.appendChild(bArp);
      }
      if (!$('sarPlayOpenBtn')) {
        var bOpen = el('button', {
          type: 'button',
          id: 'sarPlayOpenBtn',
          'aria-expanded': state.panelOpen ? 'true' : 'false',
          'aria-controls': 'sarWin',
          'aria-label': 'Open Arpeggiator and Randomizer panel'
        }, '🎲 Arp & Rand');
        bOpen.addEventListener('click', function (e) {
          e.stopPropagation();
          togglePanel();
        });
        playRow.appendChild(bOpen);
      }
    }

    // 2. Desktop Arranger toolbar (#sdTools)
    var tools = $('sdTools');
    if (tools && !$('sarDeskBtn')) {
      var dBtn = el('button', {
        type: 'button',
        id: 'sarDeskBtn',
        'aria-expanded': state.panelOpen ? 'true' : 'false',
        'aria-controls': 'sarWin',
        'aria-label': 'Open Arpeggiator and Randomizer'
      }, '⚡ Arp & Rand');
      dBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        togglePanel();
      });
      var mix = $('swmMixerBtn');
      if (mix && mix.parentNode === tools) tools.insertBefore(dBtn, mix.nextSibling);
      else tools.appendChild(dBtn);
    }

    // 3. Windows ▾ dropdown menu (#sawDock > .swm-menu) — Desktop & iPhone
    var dock = $('sawDock');
    var menu = dock && dock.querySelector(':scope > .swm-menu');
    if (menu && !menu.querySelector('.sar-menu-item')) {
      var mBtn = el('button', {
        type: 'button',
        class: 'saw-win sar-menu-item',
        'aria-pressed': 'false',
        'aria-label': 'Open Arpeggiator and Randomizer'
      }, '⚡ Arp & Randomizer');
      mBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        setTimeout(openPanel, 0);
      });
      menu.appendChild(mBtn);
    }
  }

  function checkInstrumentSwitch() {
    try {
      var SK = window.SparkKeys;
      var inst = SK && typeof SK.getInstrument === 'function' ? SK.getInstrument() : null;
      var key = inst ? (inst.kind + ':' + inst.name) : '';
      if (lastInstKey && key && key !== lastInstKey) {
        stopArp(true);
      }
      lastInstKey = key;
    } catch (e) {}
  }

  /* ======================== PUBLIC API ======================== */
  window.sparkArpRandomizerV1 = {
    version: VERSION,
    getState: function () {
      return {
        enabled: state.enabled,
        pattern: state.pattern,
        rate: state.rate,
        octaves: state.octaves,
        gate: state.gate,
        swing: state.swing,
        velMode: state.velMode,
        latch: state.latch,
        panelOpen: state.panelOpen,
        ideaStyle: state.ideaStyle,
        ideaKey: state.ideaKey,
        ideaScale: state.ideaScale,
        ideaBars: state.ideaBars,
        lastIdea: state.lastIdea ? JSON.parse(JSON.stringify(state.lastIdea)) : null,
        previewing: state.previewing,
        bpm: getTempo(),
        activePool: activePool.slice(),
        activeEmittedCount: activeEmitted.size,
        undoDepth: undoStack.length
      };
    },
    setEnabled: setEnabled,
    setLatch: setLatch,
    setPattern: function (p) { state.pattern = p; stepIndex = 0; syncUi(); },
    setRate: function (r) { state.rate = r; syncUi(); },
    setOctaves: function (o) { state.octaves = clamp(o | 0, 1, 4); syncUi(); },
    setGate: function (g) { state.gate = clamp(g | 0, 15, 100); syncUi(); },
    setSwing: function (s) { state.swing = clamp(s | 0, 0, 65); syncUi(); },
    setVelMode: function (v) { state.velMode = v; syncUi(); },
    open: openPanel,
    close: closePanel,
    toggle: togglePanel,
    stop: function () { stopArp(true); stopIdeaPreview(); },
    randomizeArp: randomizeArp,
    randomizeIdea: randomizeIdea,
    previewIdea: previewIdea,
    stopPreview: stopIdeaPreview,
    insertIdea: insertIdeaToTrack,
    undo: undoLast,
    getLog: function () { return eventLog.slice(); },
    clearLog: function () { eventLog.length = 0; }
  };

  function tick() {
    injectCss();
    installEngineHooks();
    installKeyboardCapture();
    mountButtons();
    checkInstrumentSwitch();
    if (ui.bpmBadge && state.panelOpen) {
      ui.bpmBadge.textContent = Math.round(getTempo()) + ' BPM';
    }
  }

  function boot() {
    tick();
    setInterval(tick, 350);
    window.addEventListener('resize', placePanel);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
