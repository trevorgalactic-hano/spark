/* ================================================================
   GALA♾️ SPARK MIDI REGION ENGINE v1.2.0 · Dec 23, 2026 · Trevor's order
   "Double click to edit midi split or loop options"
   Per layer / per instrument MIDI region editing, UI-independent:
     - regions: the MIDI track is divided into regions at split points (beats)
     - splitRegion(track, atBeat): adds a region boundary at the playhead or a clicked position
     - splitNotes(track, atBeat, noteIds?): cuts every (or every selected) note crossing that beat in two
     - setLoop(track, {enabled, startBeat, endBeat, regionStartBeat, regionEndBeat, count})
     - playbackNotes(track): the note list the engine plays/exports, with region loops expanded
     - importLayerNotes(track, layerTrack, kind): copies a layer's EXISTING notes into its MIDI track
       (never generates notes) so they can be split / looped by the engine
   Stored in the shared project format as track.regions / track.splits / track.loop (Mobile & Desktop).
   Undo/redo shares the MIDI editor's per-track history.
   Human-made music only: splits and repeats notes the user already wrote. Zero DOM, zero network.
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.midiRegion && NS.midiRegion.version === '1.2.0') return;
  var VERSION = '1.2.0', DATE = 'Dec 23, 2026', ORDER = "Trevor's order";
  var EPS = 1e-6;

  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function uid(p) { return (p || 'r') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function r6(x) { return +(+x).toFixed(6); }

  function snapshot(track) {
    return { notes: clone(track.notes || []), splits: clone(track.splits || []), regions: clone(track.regions || []), loop: track.loop ? clone(track.loop) : null };
  }
  function pushUndo(track) {
    if (!Array.isArray(track._undo)) track._undo = [];
    if (!Array.isArray(track._redo)) track._redo = [];
    track._undo.push(snapshot(track));
    if (track._undo.length > 64) track._undo.shift();
    track._redo.length = 0;
  }
  function isSnap(s) { return s && !Array.isArray(s) && Array.isArray(s.notes); }
  /* Undo that also restores splits / regions / loop when the snapshot carries them; otherwise defers to midiEdit. */
  function undo(track) {
    if (!track._undo || !track._undo.length) return false;
    var top = track._undo[track._undo.length - 1];
    if (!isSnap(top)) return NS.midiEdit ? NS.midiEdit.undo(track) : false;
    track._undo.pop();
    if (!Array.isArray(track._redo)) track._redo = [];
    track._redo.push(snapshot(track));
    applySnap(track, top);
    return true;
  }
  function redo(track) {
    if (!track._redo || !track._redo.length) return false;
    var top = track._redo[track._redo.length - 1];
    if (!isSnap(top)) return NS.midiEdit ? NS.midiEdit.redo(track) : false;
    track._redo.pop();
    if (!Array.isArray(track._undo)) track._undo = [];
    track._undo.push(snapshot(track));
    applySnap(track, top);
    return true;
  }
  function applySnap(track, s) {
    track.notes = clone(s.notes);
    track.splits = clone(s.splits || []);
    track.regions = clone(s.regions || []);
    track.loop = s.loop ? clone(s.loop) : null;
  }

  function contentEnd(track) {
    var e = 0;
    (track.notes || []).forEach(function (n) { e = Math.max(e, n.startBeat + n.durationBeats); });
    if (track.loop && num(track.loop.regionEndBeat, 0) > e) e = track.loop.regionEndBeat;
    (track.splits || []).forEach(function (s) { if (s > e) e = s; });
    return e;
  }

  /* Regions = [0, end] divided at the split points. */
  function regionsOf(track) {
    var end = contentEnd(track);
    var splits = (track.splits || []).filter(function (s) { return s > EPS && s < end - EPS; }).sort(function (a, b) { return a - b; });
    var out = [], a = 0;
    splits.forEach(function (s) { out.push({ id: 'rg-' + r6(a) + '-' + r6(s), startBeat: r6(a), endBeat: r6(s) }); a = s; });
    out.push({ id: 'rg-' + r6(a) + '-' + r6(end), startBeat: r6(a), endBeat: r6(end) });
    track.regions = out;
    return out;
  }
  function regionAt(track, beat) {
    var rs = regionsOf(track);
    for (var i = 0; i < rs.length; i++) if (beat >= rs[i].startBeat - EPS && beat < rs[i].endBeat - EPS) return rs[i];
    return rs[rs.length - 1];
  }

  /* Split the region at a beat: adds a boundary. Notes are not changed unless opts.splitNotes is true. */
  function splitRegion(track, atBeat, opts) {
    opts = opts || {};
    atBeat = r6(Math.max(0, num(atBeat, 0)));
    var end = contentEnd(track);
    if (!(atBeat > EPS) || !(atBeat < end - EPS)) return { ok: false, reason: 'split point must be inside the MIDI region', atBeat: atBeat, regions: regionsOf(track) };
    pushUndo(track);
    if (!Array.isArray(track.splits)) track.splits = [];
    if (track.splits.indexOf(atBeat) < 0) track.splits.push(atBeat);
    track.splits.sort(function (a, b) { return a - b; });
    var cut = 0;
    if (opts.splitNotes) cut = splitNotesInPlace(track, atBeat, opts.noteIds);
    return { ok: true, atBeat: atBeat, notesSplit: cut, regions: regionsOf(track) };
  }
  function unsplitRegion(track, atBeat) {
    atBeat = r6(num(atBeat, -1));
    if (!Array.isArray(track.splits) || track.splits.indexOf(atBeat) < 0) return false;
    pushUndo(track);
    track.splits = track.splits.filter(function (s) { return s !== atBeat; });
    regionsOf(track);
    return true;
  }

  function splitNotesInPlace(track, atBeat, noteIds) {
    var filter = Array.isArray(noteIds) ? noteIds : null;
    var add = [], cut = 0;
    (track.notes || []).forEach(function (n) {
      if (filter && filter.indexOf(n.id) < 0) return;
      var e = n.startBeat + n.durationBeats;
      if (n.startBeat < atBeat - EPS && e > atBeat + EPS) {
        var right = clone(n);
        right.id = uid('note');
        right.startBeat = atBeat;
        right.durationBeats = r6(e - atBeat);
        right.splitFrom = n.id;
        n.durationBeats = r6(atBeat - n.startBeat);
        add.push(right);
        cut++;
      }
    });
    add.forEach(function (n) { track.notes.push(n); });
    track.notes.sort(function (a, b) { return (a.startBeat - b.startBeat) || (a.pitch - b.pitch); });
    return cut;
  }
  /* Cut the selected notes (or all notes) crossing atBeat into two notes. */
  function splitNotes(track, atBeat, noteIds) {
    atBeat = r6(Math.max(0, num(atBeat, 0)));
    pushUndo(track);
    var cut = splitNotesInPlace(track, atBeat, noteIds);
    if (!cut) { track._undo.pop(); }
    return { notesSplit: cut, atBeat: atBeat };
  }

  /* Loop options for the MIDI region.
     loop: { enabled, startBeat, endBeat (the loop range, in source beats),
             regionStartBeat, regionEndBeat (where on the timeline the loop plays; default = the region holding startBeat),
             count (optional max repeats) } */
  function setLoop(track, o) {
    o = o || {};
    pushUndo(track);
    var prev = track.loop || {};
    var start = Math.max(0, num(o.startBeat, num(prev.startBeat, 0)));
    var end = num(o.endBeat, num(prev.endBeat, start + 4));
    if (!(end > start + EPS)) end = start + 1;
    var reg = regionAt(track, start);
    var rs = num(o.regionStartBeat, num(prev.regionStartBeat, reg.startBeat));
    var re = num(o.regionEndBeat, num(prev.regionEndBeat, Math.max(reg.endBeat, end)));
    if (!(re > rs + EPS)) re = rs + (end - start);
    track.loop = {
      enabled: o.enabled !== undefined ? !!o.enabled : (prev.enabled !== undefined ? !!prev.enabled : true),
      startBeat: r6(start), endBeat: r6(end),
      regionStartBeat: r6(Math.max(0, rs)), regionEndBeat: r6(re),
      count: o.count !== undefined ? (o.count == null ? null : Math.max(1, Math.round(o.count))) : (prev.count == null ? null : prev.count)
    };
    regionsOf(track);
    return clone(track.loop);
  }
  function clearLoop(track) {
    if (!track.loop) return false;
    pushUndo(track);
    track.loop = null;
    return true;
  }
  function loopActive(track) {
    var l = track && track.loop;
    return !!(l && l.enabled && num(l.endBeat, 0) > num(l.startBeat, 0) + EPS && num(l.regionEndBeat, 0) > num(l.regionStartBeat, 0) + EPS);
  }

  /* Notes as played: outside the looped region unchanged; inside it, the loop range repeated from regionStart.
     A repeated note is clipped at the loop-range end and at the region end. */
  function playbackNotes(track) {
    var notes = track.notes || [];
    if (!loopActive(track)) return notes;
    var l = track.loop, ls = l.startBeat, le = l.endBeat, len = le - ls, rs = l.regionStartBeat, re = l.regionEndBeat;
    var out = [];
    notes.forEach(function (n) {
      var e = n.startBeat + n.durationBeats;
      if (e <= rs + EPS || n.startBeat >= re - EPS) { out.push(n); return; }
      if (n.startBeat < rs - EPS) { var c = clone(n); c.durationBeats = r6(rs - n.startBeat); out.push(c); }   /* head before the region */
      if (e > re + EPS && n.startBeat >= re - EPS) out.push(n);
    });
    var inside = notes.filter(function (n) { return n.startBeat >= ls - EPS && n.startBeat < le - EPS; });
    var reps = Math.ceil((re - rs) / len - EPS);
    if (l.count != null) reps = Math.min(reps, l.count);
    for (var k = 0; k < reps; k++) {
      var off = rs + k * len;
      inside.forEach(function (n) {
        var st = off + (n.startBeat - ls);
        if (st >= re - EPS) return;
        var end = Math.min(st + n.durationBeats, off + len, re);
        var c = clone(n);
        c.id = n.id + '@' + k;
        c.startBeat = r6(st);
        c.durationBeats = r6(Math.max(0.03125, end - st));
        c.loopIteration = k;
        out.push(c);
      });
    }
    out.sort(function (a, b) { return (a.startBeat - b.startBeat) || (a.pitch - b.pitch); });
    return out;
  }

  /* Copy a layer's EXISTING notes (jam events / drum rows, production events / drum step lists) into a MIDI track.
     steps -> beats: 1 step = 1/4 beat. Drum rows map to GM-style pitches used by the album engine
     (kick 36, snare 38, hat 42, clap 39). Existing notes only; nothing is generated. */
  var DRUM_PITCH = { kick: 36, snare: 38, hat: 42, clap: 39 };
  function layerNotes(layerTrack, kind) {
    var out = [];
    if (!layerTrack) return out;
    if (layerTrack.role === 'drums' && layerTrack.drums) {
      Object.keys(layerTrack.drums).forEach(function (row) {
        var arr = layerTrack.drums[row] || [], pitch = DRUM_PITCH[row];
        if (pitch == null) return;
        if (arr.length && typeof arr[0] === 'boolean') arr.forEach(function (v, s) { if (v) out.push({ pitch: pitch, startBeat: s / 4, durationBeats: 0.25, velocity: 102 }); });
        else arr.forEach(function (s) { if (typeof s === 'number') out.push({ pitch: pitch, startBeat: s / 4, durationBeats: 0.25, velocity: 102 }); });
      });
    } else (layerTrack.events || []).forEach(function (e) {
      out.push({ pitch: e.midi, startBeat: e.step / 4, durationBeats: Math.max(0.0625, (e.len || 1) / 4), velocity: e.vel != null ? e.vel : 102 });
    });
    out.sort(function (a, b) { return (a.startBeat - b.startBeat) || (a.pitch - b.pitch); });
    return out;
  }
  function importLayerNotes(track, layerTrack, kind) {
    var src = layerNotes(layerTrack, kind);
    if (!src.length) return 0;
    pushUndo(track);
    src.forEach(function (n) {
      track.notes.push({ id: uid('note'), pitch: Math.max(0, Math.min(127, Math.round(n.pitch))), startBeat: r6(n.startBeat), durationBeats: r6(n.durationBeats), velocity: Math.max(1, Math.min(127, Math.round(n.velocity))), mute: false, fromLayer: true });
    });
    track.notes.sort(function (a, b) { return (a.startBeat - b.startBeat) || (a.pitch - b.pitch); });
    track.importedFromLayer = true;
    return src.length;
  }

  /* Shared project format: keep regions / splits / loop beside the v1.0 serialized fields. */
  function serializeExtra(track, doc) {
    doc = doc || {};
    doc.splits = clone(track.splits || []);
    doc.regions = clone(regionsOf(track));
    doc.loop = track.loop ? clone(track.loop) : null;
    if (track.importedFromLayer) doc.importedFromLayer = true;
    doc.regionVersion = VERSION;
    return doc;
  }
  function restoreExtra(track, doc) {
    if (!doc) return track;
    track.splits = Array.isArray(doc.splits) ? clone(doc.splits) : [];
    track.loop = doc.loop ? clone(doc.loop) : null;
    if (doc.importedFromLayer) track.importedFromLayer = true;
    regionsOf(track);
    return track;
  }

  NS.midiRegion = {
    version: VERSION, date: DATE, order: ORDER,
    regionsOf: regionsOf, regionAt: regionAt, contentEnd: contentEnd,
    splitRegion: splitRegion, unsplitRegion: unsplitRegion, splitNotes: splitNotes,
    setLoop: setLoop, clearLoop: clearLoop, loopActive: loopActive,
    playbackNotes: playbackNotes,
    layerNotes: layerNotes, importLayerNotes: importLayerNotes,
    serializeExtra: serializeExtra, restoreExtra: restoreExtra,
    undo: undo, redo: redo
  };
})(typeof window !== 'undefined' ? window : globalThis);
