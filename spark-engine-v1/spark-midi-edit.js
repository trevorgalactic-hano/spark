/* ================================================================
   GALA♾️ SPARK MIDI EDITOR ENGINE v1.0.0 · Dec 23, 2026 · Trevor's order
   Per-layer / per-instrument MIDI note editing for Spark Professional:
     - addNote, moveNote, resizeNote, deleteNote, setVelocity, quantize
     - Full undo/redo history per track
     - Stored in shared project format (Mobile & Desktop)
     - Schedules identically onto live AudioContext and OfflineAudioContext
     - Human-made music only: edits existing/user-entered notes; zero
       generated composition.
   Zero DOM, zero UI, zero network. Works in Browser, Worker, and Node.
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.midiEdit && NS.midiEdit.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";

  var GRIDS = {
    '1/4': 1.0,
    '1/8': 0.5,
    '1/16': 0.25,
    '1/32': 0.125,
    '1/8T': 1 / 3,
    '1/16T': 1 / 6
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function uid(p) { return (p || 'n') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function midiToHz(pitch) { return 440 * Math.pow(2, (pitch - 69) / 12); }

  function sortNotes(notes) {
    notes.sort(function (a, b) { return (a.startBeat - b.startBeat) || (a.pitch - b.pitch); });
    return notes;
  }

  function createTrack(opts) {
    opts = opts || {};
    return {
      format: 'spark-midi-track',
      version: 1,
      id: opts.id || uid('mtrk'),
      layerId: opts.layerId || opts.id || uid('lyr'),
      instrument: String(opts.instrument || 'Grand Piano'),
      channel: clamp(Math.round(num(opts.channel, 0)), 0, 15),
      mute: !!opts.mute,
      notes: Array.isArray(opts.notes) ? sortNotes(opts.notes.map(normalizeNote)) : [],
      _undo: [],
      _redo: []
    };
  }

  function normalizeNote(n) {
    return {
      id: (n && n.id) || uid('note'),
      pitch: clamp(Math.round(num(n && n.pitch, 60)), 0, 127),
      startBeat: Math.max(0, num(n && n.startBeat, 0)),
      durationBeats: Math.max(0.03125, num(n && n.durationBeats, 0.5)),
      velocity: clamp(Math.round(num(n && n.velocity, 100)), 1, 127),
      mute: !!(n && n.mute)
    };
  }

  function pushUndo(track) {
    if (!Array.isArray(track._undo)) track._undo = [];
    if (!Array.isArray(track._redo)) track._redo = [];
    track._undo.push(clone(track.notes));
    if (track._undo.length > 64) track._undo.shift();
    track._redo.length = 0;
  }

  function addNote(track, noteInput) {
    pushUndo(track);
    var n = normalizeNote(noteInput);
    track.notes.push(n);
    sortNotes(track.notes);
    return n;
  }

  function findNote(track, noteId) {
    return (track.notes || []).find(function (n) { return n.id === noteId; }) || null;
  }

  function moveNote(track, noteId, deltaOrAbs) {
    var n = findNote(track, noteId);
    if (!n) return null;
    pushUndo(track);
    if (deltaOrAbs.startBeat !== undefined) n.startBeat = Math.max(0, num(deltaOrAbs.startBeat, n.startBeat));
    else if (deltaOrAbs.deltaBeats !== undefined) n.startBeat = Math.max(0, n.startBeat + num(deltaOrAbs.deltaBeats, 0));
    if (deltaOrAbs.pitch !== undefined) n.pitch = clamp(Math.round(num(deltaOrAbs.pitch, n.pitch)), 0, 127);
    else if (deltaOrAbs.deltaPitch !== undefined) n.pitch = clamp(Math.round(n.pitch + num(deltaOrAbs.deltaPitch, 0)), 0, 127);
    sortNotes(track.notes);
    return n;
  }

  function resizeNote(track, noteId, durationBeats) {
    var n = findNote(track, noteId);
    if (!n) return null;
    pushUndo(track);
    n.durationBeats = Math.max(0.03125, num(durationBeats, n.durationBeats));
    return n;
  }

  function deleteNote(track, noteId) {
    var idx = (track.notes || []).findIndex(function (n) { return n.id === noteId; });
    if (idx < 0) return false;
    pushUndo(track);
    track.notes.splice(idx, 1);
    return true;
  }

  function setVelocity(track, noteId, velocity) {
    var n = findNote(track, noteId);
    if (!n) return null;
    pushUndo(track);
    n.velocity = clamp(Math.round(num(velocity, n.velocity)), 1, 127);
    return n;
  }

  /* Quantize selected noteIds (or all notes if noteIds omitted) to a beat grid.
     opts: { grid: '1/16'|'1/8'|'1/4'|'1/32'|'1/8T'|'1/16T' or number in beats,
             strength: 0..1 (default 1), quantizeDuration: bool (default false),
             noteIds: string[] | null } */
  function quantize(track, opts) {
    opts = opts || {};
    var step = typeof opts.grid === 'number' ? Math.max(0.03125, opts.grid) : (GRIDS[opts.grid || '1/16'] || 0.25);
    var strength = clamp(num(opts.strength, 1.0), 0, 1);
    var qDur = !!opts.quantizeDuration;
    var filter = Array.isArray(opts.noteIds) ? new Set(opts.noteIds) : null;

    pushUndo(track);
    var moved = 0;
    for (var i = 0; i < track.notes.length; i++) {
      var n = track.notes[i];
      if (filter && !filter.has(n.id)) continue;
      var snapped = Math.round(n.startBeat / step) * step;
      var nextStart = Math.max(0, +(n.startBeat + (snapped - n.startBeat) * strength).toFixed(6));
      if (Math.abs(nextStart - n.startBeat) > 1e-9) { n.startBeat = nextStart; moved++; }
      if (qDur) {
        var snappedDur = Math.max(step, Math.round(n.durationBeats / step) * step);
        n.durationBeats = +(n.durationBeats + (snappedDur - n.durationBeats) * strength).toFixed(6);
      }
    }
    sortNotes(track.notes);
    return { moved: moved, gridBeats: step, strength: strength };
  }

  function undo(track) {
    if (!track._undo || !track._undo.length) return false;
    if (!Array.isArray(track._redo)) track._redo = [];
    track._redo.push(clone(track.notes));
    track.notes = track._undo.pop();
    return true;
  }

  function redo(track) {
    if (!track._redo || !track._redo.length) return false;
    if (!Array.isArray(track._undo)) track._undo = [];
    track._undo.push(clone(track.notes));
    track.notes = track._redo.pop();
    return true;
  }

  function serialize(track) {
    return {
      format: 'spark-midi-track',
      version: 1,
      id: track.id,
      layerId: track.layerId,
      instrument: track.instrument,
      channel: track.channel,
      mute: !!track.mute,
      notes: clone(track.notes || [])
    };
  }

  function validate(track) {
    var errs = [];
    if (!track || track.format !== 'spark-midi-track' || track.version !== 1) errs.push('invalid midi track header');
    if (!Array.isArray(track && track.notes)) errs.push('notes must be array');
    return { ok: errs.length === 0, errors: errs };
  }

  /* Schedule MIDI notes onto a live AudioContext OR OfflineAudioContext.
     Uses opts.triggerNote(ctx, dest, note, startTimeSec, durSec) if supplied
     (for Spark's own instrument engine), otherwise renders a clean velocity-
     sensitive polyphonic synth voice so live playback === offline export. */
  function scheduleTrack(ctx, dest, track, opts) {
    opts = opts || {};
    if (!track || track.mute || !Array.isArray(track.notes) || !track.notes.length) return 0;
    var bpm = num(opts.bpm, 120);
    var secPerBeat = 60 / bpm;
    var t0 = num(opts.when, ctx.currentTime || 0);
    var fromBeat = num(opts.fromBeat, 0);
    var toBeat = opts.toBeat !== undefined ? num(opts.toBeat, Infinity) : Infinity;
    var gainScale = num(opts.gain, 0.22);
    var count = 0;

    for (var i = 0; i < track.notes.length; i++) {
      var n = track.notes[i];
      if (n.mute) continue;
      if (n.startBeat < fromBeat - 1e-9 || n.startBeat >= toBeat - 1e-9) continue;
      var st = t0 + (n.startBeat - fromBeat) * secPerBeat;
      var dur = Math.max(0.02, n.durationBeats * secPerBeat);

      if (typeof opts.triggerNote === 'function') {
        opts.triggerNote(ctx, dest, n, st, dur);
      } else {
        var osc = ctx.createOscillator();
        var env = ctx.createGain();
        var velG = (n.velocity / 127) * gainScale;
        osc.type = opts.waveform || 'triangle';
        osc.frequency.setValueAtTime(midiToHz(n.pitch), st);
        env.gain.setValueAtTime(0.0001, st);
        env.gain.linearRampToValueAtTime(velG, st + 0.008);
        env.gain.setValueAtTime(velG * 0.85, Math.max(st + 0.01, st + dur - 0.03));
        env.gain.exponentialRampToValueAtTime(0.0001, st + dur + 0.04);
        osc.connect(env);
        env.connect(dest);
        osc.start(st);
        osc.stop(st + dur + 0.05);
      }
      count++;
    }
    return count;
  }

  NS.midiEdit = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    GRIDS: GRIDS,
    midiToHz: midiToHz,
    createTrack: createTrack,
    addNote: addNote,
    moveNote: moveNote,
    resizeNote: resizeNote,
    deleteNote: deleteNote,
    setVelocity: setVelocity,
    quantize: quantize,
    undo: undo,
    redo: redo,
    serialize: serialize,
    validate: validate,
    scheduleTrack: scheduleTrack
  };
  NS.modules = NS.modules || {};
  NS.modules.midiEdit = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = NS.midiEdit;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
