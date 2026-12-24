/* SPARK PROFESSIONAL · MUSICAL TYPING OCTAVE · spark-typing-octave-v1.js · Dec 24, 2026
   Trevor's order (Dec 24, 2026): "Can you make it so you can move up and down Octaves with musical typing."
   Additive. Standard DAW musical typing: Z = octave down, X = octave up. Shifts the Keyboard's musical-typing
   octave (SparkKeys base, the same octave the ◀ OCT / OCT ▶ buttons change) within Spark's supported range
   (base C1 = 24 … C6 = 84), updates the visible Keyboard octave label and keys, and shows a small "Z/X Oct" hint
   with the active octave. Ignored while typing in an <input>, <textarea>, <select> or editable element, with
   Ctrl/Cmd/Alt held, and while the Chord Player or Sound Lab keyboard is showing (they already use Z / X for
   their own octave). No network, no tracking. */
(function () {
  'use strict';
  if (window.sparkTypingOctaveV1) return;
  var T = window.sparkTypingOctaveV1 = { version: '1.0.0', shifts: [], errors: [] };
  var MIN_BASE = 24, MAX_BASE = 84;
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function nameOf(m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function base() { try { return window.SparkKeys && typeof SparkKeys.base === 'number' ? SparkKeys.base : null; } catch (e) { return null; } }

  function editable(t) {
    if (!t || !t.tagName) return false;
    var tag = t.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') { var ty = (t.type || 'text').toLowerCase(); return ['button', 'checkbox', 'radio', 'range', 'file', 'submit', 'reset', 'color'].indexOf(ty) < 0; }
    return t.isContentEditable === true;
  }
  function visible(el) { if (!el || el.hidden) return false; var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; }
  function otherOctaveOwner() {
    /* Chord Player showing: spark-design-dec10 already maps Z / X to the chord octave */
    try {
      var pl = document.getElementById('sp2ChordPlayer'), host = document.getElementById('sdChordHost');
      if (pl && !pl.hidden && host && !host.hidden && pl.getClientRects().length && document.body.classList.contains('saw-chords')) return true;
    } catch (e) {}
    /* Sound Lab keyboard showing: spark-sound-lab maps Z / X to its own octave */
    try { var sl = document.getElementById('sparkSoundLab') || document.querySelector('.ssl-panel, #sslPanel'); if (sl && visible(sl)) return true; } catch (e) {}
    /* MIDI editor open: leave its keys alone */
    try { var me = document.getElementById('smeRoot'); if (me && visible(me)) return true; } catch (e) {}
    return false;
  }

  function ensureHint() {
    var lab = document.getElementById('spk4OctLabel');
    if (!lab || document.getElementById('spk4ZxHint')) return;
    var h = document.createElement('span');
    h.id = 'spk4ZxHint'; h.textContent = 'Z/X Oct';
    h.title = 'Ctrl+K: toggle Musical Typing Keyboard · Z = octave down, X = octave up';
    h.setAttribute('aria-hidden', 'true');
    lab.parentNode.insertBefore(h, lab.nextSibling);
    if (!document.getElementById('sparkTypingOctaveStyle')) {
      var st = document.createElement('style'); st.id = 'sparkTypingOctaveStyle';
      st.textContent = '#spk4ZxHint{display:inline-flex;align-items:center;min-height:22px;padding:1px 7px;margin-left:4px;border-radius:6px;border:1px solid rgba(201,162,39,.55);color:#f1d27a;font-size:11px;font-weight:700;letter-spacing:.03em;white-space:nowrap;opacity:.85;transition:opacity .2s,background .2s}' +
        '#spk4ZxHint.flash{opacity:1;background:rgba(201,162,39,.28)}' +
        '.spk4-panel.controls{flex-wrap:wrap}' +
        '@media (prefers-reduced-motion:reduce){#spk4ZxHint{transition:none!important}}';
      document.head.appendChild(st);
    }
  }
  var flashT = 0;
  function flash(dir, b) {
    ensureHint();
    var h = document.getElementById('spk4ZxHint');
    if (h) {
      h.textContent = 'Z/X Oct · ' + nameOf(b);
      h.classList.add('flash');
      clearTimeout(flashT); flashT = setTimeout(function () { h.classList.remove('flash'); }, 900);
    }
    var lab = document.getElementById('spk4OctLabel');
    if (lab) lab.setAttribute('data-zx-octave', nameOf(b));
  }

  function shift(dir) {
    var b = base(); if (b == null) return false;
    var btn = document.getElementById(dir < 0 ? 'spk4OctDown' : 'spk4OctUp');
    if (!btn) return false;
    if (dir < 0 && !(b > MIN_BASE)) { flash(-1, b); return false; }
    if (dir > 0 && !(b < MAX_BASE)) { flash(1, b); return false; }
    btn.click(); /* same path as the on-screen ◀ OCT / OCT ▶ buttons: releases notes, rebuilds and repaints the keys */
    var nb = base();
    T.shifts.push({ dir: dir, from: b, to: nb });
    flash(dir, nb);
    return nb !== b;
  }

  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    if (k !== 'z' && k !== 'x') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.shiftKey) return;
    if (editable(e.target) || editable(document.activeElement)) return;
    if (otherOctaveOwner()) return;
    e.preventDefault();
    shift(k === 'z' ? -1 : 1);
  }, false);

  function boot() { ensureHint(); var n = 0; (function w() { if (!document.getElementById('spk4ZxHint') && n++ < 40) setTimeout(function () { ensureHint(); w(); }, 300); })(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();


  function toggleMusicalTypingKeyboard() {
    var W = window.sparkArrangerWorkspaceV1 || window.sparkArrangerWorkspaceV1 || window.galaSparkArrangerWorkspace;
    if (W && typeof W.toggle === 'function') {
      W.toggle('keys');
      setTimeout(ensureHint, 60);
      return true;
    }
    var dockBtn = document.querySelector('#sawDock button[data-saw="keys"], #sawDock button[data-win="keys"], #sawDock button.saw-win');
    if (dockBtn) {
      dockBtn.click();
      setTimeout(ensureHint, 60);
      return true;
    }
    return false;
  }

  /* Ctrl+K (Windows/Linux) or Cmd+K (Mac): toggle on-screen Musical Typing Keyboard (capture phase so Edge/Chrome address bar doesn't hijack it) */
  window.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if ((e.key || '').toLowerCase() !== 'k') return;
    if (editable(e.target) || editable(document.activeElement)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    toggleMusicalTypingKeyboard();
  }, true);

  T.toggleKeyboard = toggleMusicalTypingKeyboard;
  T.shift = shift;
  T.base = base;
})();
