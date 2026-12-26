/* ============================================================================
   SPARK PENCIL DELETE v1.0.0 · Dec 25, 2026
   Trevor's order: "If they pencil ✏️ on a note added they should also be able
   to delete it with the pencil".
   With a Pencil tool active, tapping / clicking an existing note deletes it;
   tapping an empty spot still adds a note exactly as before.
     1. Full-screen MIDI Editor  ✏️ Draw   (#smeRoot, spark-midi-editor-v1.js)
     2. Legacy MIDI piano roll   ✏️ PLACE NOTES (#midiEditorPanel)
     3. Sheet music view         ✏️ Note   (spark-score-v1.js)
   Tap vs drag: in the MIDI Editor the pencil can still drag an existing note to
   move it or drag its edge to resize it. The note is deleted only when the
   pointer is released without moving beyond the tap threshold (mouse ≤ 6px,
   touch / pen ≤ 10px) and the note's beat / pitch / length did not change.
   Deletion goes through the editor's own Delete action (deleteSelected /
   eraseNote), so the clip data, the piano roll, the Arranger clip preview and
   the editor's Undo / Redo history (↩ Undo, ⌘Z) all update exactly as they do
   for the 🗑 Delete button.
   Ghost-tap guard: only Pointer Events are used (one pointerdown + pointerup per
   tap, never the legacy mouse events iOS synthesises after a touch), a second
   pointerdown within 350ms at the same spot is ignored, and a compatibility
   mouse pointer right after a touch is ignored, so a tap can never delete and
   re-add (or add and delete) a note in one go.
   Additive, standalone: no existing file is edited except one <script> tag.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkPencilDeleteV1) return;

  var stats = { smeDeleted: 0, legacyDeleted: 0, sheetDeleted: 0, ghostsIgnored: 0, dragsKept: 0 };
  var cand = null;           /* pending pencil-on-note gesture */
  var lastTouchAt = 0;       /* time of last touch/pen pointer event */
  var lastTouchPt = null;
  var lastDelete = null;     /* {x, y, t, kind} of last pencil delete */

  function now() { return Date.now(); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function isTouchLike(e) { return e.pointerType === 'touch' || e.pointerType === 'pen'; }
  function threshold(touch) { return touch ? 10 : 6; }

  /* Ghost compatibility mouse events after a touch: ignore mouse pointers that
     arrive within 800ms and 40px of the last touch. */
  function isGhostMouse(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return false;
    if (!lastTouchAt || now() - lastTouchAt > 800) return false;
    if (lastTouchPt && dist(e.clientX, e.clientY, lastTouchPt.x, lastTouchPt.y) > 40) return false;
    return true;
  }
  function noteTouch(e) { if (isTouchLike(e)) { lastTouchAt = now(); lastTouchPt = { x: e.clientX, y: e.clientY }; } }

  /* A second press at the same spot right after a pencil delete is a duplicate
     (double-fire); swallow it so the deleted note is not re-added. */
  function isDuplicateAfterDelete(e, kind) {
    if (!lastDelete || lastDelete.kind !== kind) return false;
    if (now() - lastDelete.t > 350) return false;
    return dist(e.clientX, e.clientY, lastDelete.x, lastDelete.y) <= 12;
  }

  /* ======================= 1. Full-screen MIDI Editor ======================= */
  function sme() { return window.sparkProMidiEditorV1 || null; }
  function smeState() { var a = sme(); try { return a && a.getState ? a.getState() : null; } catch (e) { return null; } }
  function smeNoteById(st, id) { for (var i = 0; i < st.notes.length; i++) if (st.notes[i].id === id) return st.notes[i]; return null; }

  function smeDown(e) {
    var root = document.getElementById('smeRoot');
    if (!root || root.hidden || !root.contains(e.target)) return false;
    var st = smeState();
    if (!st || !st.open) return false;
    if (st.mode !== 'draw' || st.pan) return false;
    if (e.button != null && e.button > 0) return false;
    if (e.shiftKey || e.metaKey || e.ctrlKey || st.multi) return false; /* additive selection stays selection */
    var t = e.target;
    if (!(t && t.closest && t.closest('.sme-grid'))) return false;
    var noteEl = t.closest('.sme-note');
    var id = noteEl ? noteEl.getAttribute('data-id') : null;
    if (!id) {
      /* Tap in the invisible resize zone just past a note end is treated by the
         editor as that note; only count it when the point is on the note body. */
      return false;
    }
    var n = smeNoteById(st, id);
    if (!n) return false;
    if (isDuplicateAfterDelete(e, 'sme')) {
      stats.ghostsIgnored++;
      e.preventDefault(); e.stopImmediatePropagation();
      cand = null;
      return true;
    }
    cand = {
      kind: 'sme', id: id, pid: e.pointerId, x: e.clientX, y: e.clientY, touch: isTouchLike(e), moved: false,
      beat: n.beat, len: n.len, midi: n.midi, row: n.row, count: st.notes.length
    };
    return true;
  }

  function smeFinish(e) {
    var c = cand; cand = null;
    if (!c || c.kind !== 'sme') return;
    if (e && c.pid != null && e.pointerId !== c.pid) { cand = c; return; }
    var api = sme(), st = smeState();
    if (!api || !st || !st.open || st.mode !== 'draw') return;
    var moved = c.moved || (e && dist(e.clientX, e.clientY, c.x, c.y) > threshold(c.touch));
    var n = smeNoteById(st, c.id);
    if (!n) return;
    var changed = Math.abs(n.beat - c.beat) > 1e-6 || Math.abs(n.len - c.len) > 1e-6 || n.midi !== c.midi || n.row !== c.row;
    if (moved || changed || st.notes.length !== c.count) { stats.dragsKept++; return; }
    /* Make sure exactly this note is selected, then use the editor's own Delete. */
    if (!(st.selected && st.selected.length === 1 && st.selected[0] === c.id)) {
      var el = document.querySelector('#smeGrid .sme-note[data-id="' + c.id + '"]');
      if (!n.sel && el) {
        /* fall through: deleteSelected removes selected notes; if not selected, select via a no-op is not possible,
           so remove by selecting all? Never. Instead rely on the editor selecting the pressed note (it always does). */
      }
      st = smeState();
      if (!(st.selected && st.selected.length === 1 && st.selected[0] === c.id)) return;
    }
    try { api.deleteSelected(); } catch (err) { return; }
    stats.smeDeleted++;
    lastDelete = { x: c.x, y: c.y, t: now(), kind: 'sme' };
    var s2 = document.getElementById('smeStatus');
    if (s2) s2.textContent = '✏️ Deleted ' + (st.drums ? (n.row || 'note') : noteName(n.midi)) + ' with the pencil · ↩ Undo brings it back';
  }

  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function noteName(m) { m = +m || 0; return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

  /* ======================= 2. Legacy MIDI piano roll ======================= */
  function legacyState() { var a = window.galaSparkMidiEditor; try { return a && a.getState ? a.getState() : null; } catch (e) { return null; } }
  function legacyDown(e) {
    var t = e.target;
    if (!(t && t.closest)) return false;
    var noteEl = t.closest('#meRoll .me-note');
    if (!noteEl) return false;
    var ED = legacyState();
    if (!ED || ED.tool !== 'place') return false;
    if (e.button != null && e.button > 0) return false;
    var ni = parseInt(noteEl.getAttribute('data-ni'), 10);
    var n = ED.notes && ED.notes[ni];
    if (!n) return false;
    if (isDuplicateAfterDelete(e, 'legacy')) { stats.ghostsIgnored++; e.preventDefault(); e.stopImmediatePropagation(); cand = null; return true; }
    cand = { kind: 'legacy', ni: ni, pid: e.pointerId, x: e.clientX, y: e.clientY, touch: isTouchLike(e), moved: false, step: n.step, midi: n.midi, len: n.len, count: ED.notes.length };
    return true;
  }
  function legacyFinish(e) {
    var c = cand; cand = null;
    if (!c || c.kind !== 'legacy') return;
    if (e && c.pid != null && e.pointerId !== c.pid) { cand = c; return; }
    var api = window.galaSparkMidiEditor, ED = legacyState();
    if (!api || !ED || ED.tool !== 'place') return;
    if (c.moved || (e && dist(e.clientX, e.clientY, c.x, c.y) > threshold(c.touch))) { stats.dragsKept++; return; }
    var n = ED.notes[c.ni];
    if (!n || n.step !== c.step || n.midi !== c.midi || ED.notes.length !== c.count) return;
    try { api.eraseNote(c.ni); } catch (err) { return; }
    stats.legacyDeleted++;
    lastDelete = { x: c.x, y: c.y, t: now(), kind: 'legacy' };
  }

  /* ======================= 3. Sheet music ✏️ Note ======================= */
  var LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
  var MAJ_FIFTHS = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1 };
  var SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6], FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];
  function songKey() { try { var P = window.galaSparkLab.getP(); return { key: ((+P.key) % 12 + 12) % 12, scale: P.scale || 'Major' }; } catch (e) { return { key: 0, scale: 'Major' }; } }
  function keySig() {
    var k = songKey(), minor = /minor/i.test(k.scale);
    var maj = minor ? (k.key + 3) % 12 : k.key;
    var f = MAJ_FIFTHS[maj]; if (f == null) f = 0;
    var acc = [0, 0, 0, 0, 0, 0, 0];
    if (f > 0) for (var i = 0; i < f; i++) acc[SHARP_ORDER[i]] = 1;
    if (f < 0) for (var j = 0; j < -f; j++) acc[FLAT_ORDER[j]] = -1;
    return { fifths: f, acc: acc };
  }
  function spellDia(midi, ks) {
    var pc = ((midi % 12) + 12) % 12, oct = Math.floor(midi / 12) - 1;
    var order = ks.fifths < 0 ? [0, -1, 1] : [0, 1, -1];
    for (var a = 0; a < order.length; a++) for (var l = 0; l < 7; l++) {
      if (((LETTER_PC[l] + order[a]) % 12 + 12) % 12 === pc) {
        var oo = oct; if (l === 0 && pc >= 10) oo = oct - 1; if (l === 6 && pc <= 1) oo = oct + 1;
        return oo * 7 + l;
      }
    }
    return oct * 7;
  }
  function diaToMidi(dia, ks) { var L = ((dia % 7) + 7) % 7, oct = Math.floor(dia / 7); return (oct + 1) * 12 + LETTER_PC[L] + ks.acc[L]; }

  function sheetClick(e) {
    var t = e.target;
    if (!(t && t.closest)) return;
    var hit = t.closest('.sps-hit');
    if (!hit) return;
    var btn = document.querySelector('[data-spark-step="sheet-tool-note"]');
    if (!btn || btn.getAttribute('aria-pressed') !== 'true') return;
    var api = window.galaSparkMidiEditor, ED = legacyState();
    if (!api || !ED || !api.eraseNote) return;
    try {
      var ss = window.sparkScore && window.sparkScore.state && window.sparkScore.state();
      if (ss && ss.layout === 'score' && +hit.getAttribute('data-part') !== ss.active) return; /* tapping another part activates it */
    } catch (x) {}
    if (isDuplicateAfterDelete(e, 'sheet')) { stats.ghostsIgnored++; e.preventDefault(); e.stopImmediatePropagation(); return; }
    var step = +hit.getAttribute('data-step'), dia = +hit.getAttribute('data-dia');
    var ks = keySig(), midi = diaToMidi(dia, ks), idx = -1;
    for (var i = 0; i < ED.notes.length; i++) {
      var n = ED.notes[i];
      if (step >= n.step && step < n.step + n.len && Math.abs(n.midi - midi) <= 1 && spellDia(n.midi, ks) === dia) { idx = i; break; }
    }
    if (idx < 0) for (var j = 0; j < ED.notes.length; j++) if (ED.notes[j].step === step && ED.notes[j].midi === midi) { idx = j; break; }
    if (idx < 0) return; /* empty spot: the sheet adds a note as before */
    e.preventDefault(); e.stopImmediatePropagation();
    try { api.eraseNote(idx); } catch (err) { return; }
    stats.sheetDeleted++;
    lastDelete = { x: e.clientX, y: e.clientY, t: now(), kind: 'sheet' };
    try { if (window.sparkScore && window.sparkScore.render) window.sparkScore.render(); } catch (x2) {}
  }

  /* ======================= wiring ======================= */
  window.addEventListener('pointerdown', function (e) {
    noteTouch(e);
    if (isGhostMouse(e)) {
      var root = document.getElementById('smeRoot');
      if (lastDelete && now() - lastDelete.t < 800 && ((root && root.contains(e.target)) || (e.target.closest && e.target.closest('#meRoll')))) {
        stats.ghostsIgnored++; e.preventDefault(); e.stopImmediatePropagation();
      }
      return;
    }
    if (cand && cand.pid !== e.pointerId) { /* second finger: abandon pencil delete */ cand = null; return; }
    if (smeDown(e)) return;
    legacyDown(e);
  }, true);

  window.addEventListener('pointermove', function (e) {
    if (!cand || (cand.pid != null && e.pointerId !== cand.pid)) return;
    if (dist(e.clientX, e.clientY, cand.x, cand.y) > threshold(cand.touch)) cand.moved = true;
  }, true);

  window.addEventListener('pointerup', function (e) {
    noteTouch(e);
    if (!cand) return;
    if (cand.kind === 'sme') smeFinish(e);
    else if (cand.kind === 'legacy') legacyFinish(e);
  }, false);

  window.addEventListener('pointercancel', function () { cand = null; }, true);

  /* Swallow compatibility mouse events that follow a touch on the grids. */
  ['mousedown', 'mouseup', 'click'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (!lastTouchAt || now() - lastTouchAt > 800) return;
      var t = e.target;
      if (!(t && t.closest)) return;
      if (t.closest('#smeGrid') || t.closest('#meRoll')) {
        if (lastDelete && now() - lastDelete.t < 800) { stats.ghostsIgnored++; e.preventDefault(); e.stopImmediatePropagation(); }
      }
    }, true);
  });

  document.addEventListener('click', sheetClick, true);

  function labelPencil() {
    var b = document.getElementById('smeModeDraw');
    if (b && !b.getAttribute('data-pencil-delete')) {
      b.setAttribute('data-pencil-delete', '1');
      b.title = 'Pencil: tap an empty spot to add a note, drag to draw a longer note, tap an existing note to delete it';
    }
    var p = document.getElementById('meToolPlace');
    if (p && !p.getAttribute('data-pencil-delete')) {
      p.setAttribute('data-pencil-delete', '1');
      p.title = 'Pencil: tap an empty square to add a note, tap an existing note to delete it';
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', labelPencil); else labelPencil();
  setInterval(labelPencil, 1500);

  window.sparkPencilDeleteV1 = { version: '1.0.0', stats: function () { return JSON.parse(JSON.stringify(stats)); } };
})();
