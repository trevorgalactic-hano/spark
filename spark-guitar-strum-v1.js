/* SPARK PROFESSIONAL · GUITAR CHORD STRUMMING · spark-guitar-strum-v1.js · Dec 24, 2026
   Trevor's order (Dec 24, 2026): "Can we make it so you can strum chords on the guitar player".
   Additive companion to spark-guitar-player-v1.js (Six-String Guitar player). Adds:
     - Diatonic chord bar behaviour: tapping a chord HOLDS its six-string shape (the neck shows the fretted voicing)
       without auto-strumming, plus a Diatonic Mode selector (Ionian, Dorian, Phrygian, Lydian, Mixolydian,
       Aeolian, Locrian) synced both ways with Spark's Scale selector, so the chords follow key + mode.
     - Interactive swipe / drag strumming across the six strings with finger, mouse or pen. Each string sounds
       exactly when the pointer crosses it, so slow swipes arpeggiate and fast swipes give a crisp strum; velocity
       follows swipe speed. Low E -> high E is a down-strum, high E -> low E is an up-strum. touch-action: none keeps
       iPhone Safari from scrolling while strumming. A tap on one string still plucks just that string.
     - One-tap "↓ Strum" / "↑ Upstrum" buttons and a "Palm Mute" toggle (short, damped chord).
     - Audio through SparkKeys (the selected layer's instrument, kept audible after Stop by spark-ios-audio-fix-v1.js)
       and live MIDI recording through the SparkKeys hook in spark-live-midi-rec-v1.js (staggered note-on / note-off).
   No network, no tracking. Controls are at least 44px; prefers-reduced-motion is respected. */
(function () {
  'use strict';
  if (window.sparkGuitarStrumV1) return;
  var S = window.sparkGuitarStrumV1 = { version: '1.0.0', log: [], errors: [], palmMute: false, lastGesture: null };
  var MODES = [
    ['Major', 'Ionian (Major)'], ['Dorian', 'Dorian'], ['Phrygian', 'Phrygian'], ['Lydian', 'Lydian'],
    ['Mixolydian', 'Mixolydian'], ['Natural Minor', 'Aeolian (Natural Minor)'], ['Locrian', 'Locrian']
  ];
  var MODE_NAME = { Major: 'Ionian', Dorian: 'Dorian', Phrygian: 'Phrygian', Lydian: 'Lydian', Mixolydian: 'Mixolydian', 'Natural Minor': 'Aeolian', Locrian: 'Locrian' };
  var OPEN = [40, 45, 50, 55, 59, 64];
  var STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];
  var FRETS_SHOWN = 12;
  var cv = null, panel = null, wired = false;
  var releaseTimers = {};

  function GP() { return window.sparkGuitarPlayerV1; }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function held() { var g = GP(); return g && g.held ? g.held : null; }
  function shape() { var h = held(); return h && h.shape ? h.shape : [0, 0, 0, 0, 0, 0]; }
  function midiOf(s) { var f = shape()[s]; return f < 0 ? null : OPEN[s] + f; }
  function now() { return performance.now(); }
  function logEvent(ev) { ev.t = Math.round(now()); S.log.push(ev); if (S.log.length > 400) S.log.shift(); }

  /* ---------------- geometry (same layout as the guitar drawing) ---------------- */
  function geo() {
    var w = cv._w || cv.clientWidth, h = cv._h || cv.clientHeight;
    var nutX = Math.round(w * 0.13), bridgeX = Math.round(w * 0.86);
    var top = Math.round(h * 0.2), bot = Math.round(h * 0.8);
    return { w: w, h: h, nutX: nutX, bridgeX: bridgeX, top: top, bot: bot, gap: (bot - top) / 5 };
  }
  function stringY(g, s) { return g.bot - s * g.gap; } /* low E (s = 0) at the bottom */
  function localY(clientY) { return clientY - cv.getBoundingClientRect().top; }
  function nearestString(y, g) { var best = 0, bd = 1e9; for (var s = 0; s < 6; s++) { var d = Math.abs(stringY(g, s) - y); if (d < bd) { bd = d; best = s; } } return best; }

  /* ---------------- audio ---------------- */
  function wake() {
    try { var F = window.sparkIosAudioFixV1; if (F && typeof F.restoreOutput === 'function') F.restoreOutput('guitar-strum'); } catch (e) {}
  }
  function velocityFromSpeed(pxPerMs, gap) {
    /* gap = pixels between neighbouring strings; a slow finger (< ~0.15 gap/ms) plays softly, a fast flick plays hard */
    var v = 0.45 + Math.min(1, pxPerMs / 2.2) * 0.55; /* ~0.45 slow drag … 1.0 fast flick (>= 2.2 px/ms) */
    return Math.round(Math.max(0.35, Math.min(1, v)) * 100) / 100;
  }
  function playString(s, vel, how, dir) {
    var m = midiOf(s);
    var muted = !!S.palmMute;
    logEvent({ string: s, midi: m, vel: vel, how: how, dir: dir || 0, palmMute: muted });
    var g = GP();
    try { if (g && g.vibrate) g.vibrate(s); } catch (e) {}
    if (m == null) return;
    var K = window.SparkKeys;
    if (!K || !K.noteOn) { S.errors.push('SparkKeys missing'); return; }
    try {
      /* retrigger cleanly when the same pitch is still ringing from the previous strum */
      if (K.active && K.active.has && K.active.has(m)) { try { K.noteOff && K.noteOff(m); } catch (e) {} }
      if (releaseTimers[m]) { clearTimeout(releaseTimers[m]); releaseTimers[m] = 0; }
      try { K.noteOn(m, vel); } catch (e) { K.noteOn(m); }
    } catch (e) { S.errors.push(String(e && e.message || e)); }
    var dur = muted ? 170 : 1700;
    releaseTimers[m] = setTimeout(function () { releaseTimers[m] = 0; try { K.noteOff && K.noteOff(m); } catch (e) {} }, dur);
  }

  /* one-tap strums: staggered low->high (down) or high->low (up) */
  function strum(dir, vel) {
    wake();
    dir = dir < 0 ? -1 : 1;
    vel = vel || 0.9;
    var order = [0, 1, 2, 3, 4, 5]; if (dir < 0) order.reverse();
    var gap = S.palmMute ? 22 : 34, k = 0;
    order.forEach(function (s) {
      if (midiOf(s) == null) { try { GP().vibrate(s); } catch (e) {} return; }
      setTimeout(function () { playString(s, vel, dir > 0 ? 'button-down' : 'button-up', dir); }, k * gap);
      k++;
    });
    try { if (!reduced() && GP().animateStrum) GP().animateStrum(dir); } catch (e) {}
    S.lastGesture = { type: dir > 0 ? 'button-down' : 'button-up', strings: order.filter(function (s) { return midiOf(s) != null; }) };
    say((held() ? held().name : '') + (dir > 0 ? ' ↓ down-strum' : ' ↑ up-strum') + (S.palmMute ? ' (palm mute)' : ''));
  }

  /* ---------------- pointer strumming ---------------- */
  var P = null;
  function onDown(ev) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    wake();
    try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
    var g = geo(), y = localY(ev.clientY);
    P = { id: ev.pointerId, g: g, y0: y, lastY: y, lastT: now(), moved: 0, crossed: [], speed: 0, scrollX: window.scrollX, scrollY: window.scrollY };
  }
  function onMove(ev) {
    if (!P || ev.pointerId !== P.id) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    var g = P.g, y = localY(ev.clientY), t = now();
    var dy = y - P.lastY;
    P.moved = Math.max(P.moved, Math.abs(y - P.y0));
    if (Math.abs(dy) < 0.5) return;
    var dt = Math.max(1, t - P.lastT);
    var inst = Math.abs(dy) / dt;
    P.speed = P.speed ? P.speed * 0.5 + inst * 0.5 : inst;
    var a = P.lastY, b = y;
    var hits = [];
    for (var s = 0; s < 6; s++) {
      var sy = stringY(g, s);
      if ((a < sy && sy <= b) || (b <= sy && sy < a)) hits.push({ s: s, sy: sy });
    }
    /* sound strings in the order the pointer reaches them */
    hits.sort(function (p, q) { return dy > 0 ? p.sy - q.sy : q.sy - p.sy; });
    var vel = velocityFromSpeed(P.speed, g.gap);
    hits.forEach(function (h) {
      var dir = dy > 0 ? -1 : 1; /* moving up the screen = toward the high E = down-strum (low -> high) */
      playString(h.s, vel, 'swipe', dir);
      P.crossed.push(h.s);
    });
    P.lastY = y; P.lastT = t;
  }
  function onUp(ev) {
    if (!P || (ev && ev.pointerId !== P.id)) return;
    if (ev) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    var g = P.g;
    if (!P.crossed.length && P.moved < Math.max(6, g.gap * 0.35)) {
      /* tap: pluck the single nearest string */
      var s = nearestString(P.y0, g);
      playString(s, 0.85, 'tap', 0);
      S.lastGesture = { type: 'tap', strings: [s] };
    } else if (P.crossed.length) {
      var first = P.crossed[0], last = P.crossed[P.crossed.length - 1];
      var down = last >= first;
      S.lastGesture = { type: down ? 'swipe-down' : 'swipe-up', strings: P.crossed.slice(), speed: Math.round(P.speed * 1000) / 1000 };
      say((held() ? held().name : '') + (down ? ' ↓ down-strum' : ' ↑ up-strum') + ' · ' + P.crossed.length + ' string' + (P.crossed.length === 1 ? '' : 's') + (S.palmMute ? ' (palm mute)' : ''));
    }
    try { cv.releasePointerCapture(P.id); } catch (e) {}
    P = null;
  }

  /* ---------------- UI ---------------- */
  function say(t) { var m = document.getElementById('sgpMsg'); if (m) m.textContent = t; }
  function style() {
    if (document.getElementById('sparkGuitarStrumStyle')) return;
    var st = document.createElement('style'); st.id = 'sparkGuitarStrumStyle';
    st.textContent = '#sgpPanel canvas#sgpCanvas{touch-action:none!important;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
      '#sgpStrumBar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}' +
      '#sgpStrumBar button{min-height:44px;min-width:44px}' +
      '#sgpPalm[aria-pressed="true"]{background:#c9a227;color:#0c1017;border-color:#c9a227}' +
      '#sgpModeWrap{display:inline-flex;align-items:center;gap:6px;min-height:44px}' +
      '#sgpMode{min-height:44px;min-width:44px;border-radius:10px;border:1px solid #3b4a63;background:#162033;color:#f3ead8;font:inherit;padding:4px 8px;max-width:100%}' +
      '#sgpChords.sgs-bar{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:2px;scrollbar-width:thin}' +
      '#sgpChords.sgs-bar .sgp-chord{flex:1 0 auto}' +
      '#sgpPanel .sgp-row:first-child{align-items:center}' +
      '#sgpModeWrap{flex:0 1 auto;min-width:0}' +
      '#sgpMode{max-width:170px;padding:4px 6px}' +
      '#sgpPanel .sgp-row:first-child > #sgpClose{margin-left:auto}' +
      '#sgpChords.sgs-bar .sgp-chord{flex:1 1 0;min-width:44px;padding-left:4px;padding-right:4px}' +
      '@media (min-width:481px){#sgpPanel .sgp-row:first-child{flex-wrap:nowrap}#sgpMode{max-width:160px}}' +
      '@media (max-width:480px){#sgpChords.sgs-bar{gap:5px}#sgpChords.sgs-bar .sgp-chord{min-width:44px;font-size:14px}#sgpMode{max-width:220px}}' +
      '#sgpStrumHint{font-size:13px;color:#9fb3cc;margin:4px 0}' +
      '@media (max-width:480px){#sgpStrumHint{font-size:12px}}' +
      '@media (prefers-reduced-motion:reduce){#sgpPanel *{transition:none!important;animation:none!important}}';
    document.head.appendChild(st);
  }
  function scaleSel() { return document.getElementById('scaleSel'); }
  function syncModeSelect() {
    var sel = document.getElementById('sgpMode'), ss = scaleSel(); if (!sel || !ss) return;
    var v = ss.value;
    var known = MODES.some(function (m) { return m[0] === v; });
    var extra = sel.querySelector('option[data-extra]');
    if (!known) {
      if (!extra) { extra = document.createElement('option'); extra.setAttribute('data-extra', '1'); sel.appendChild(extra); }
      extra.value = v; extra.textContent = v;
    } else if (extra) extra.remove();
    sel.value = v;
  }
  function setMode(v) {
    var ss = scaleSel(); if (!ss) return;
    ss.value = v;
    ss.dispatchEvent(new Event('change', { bubbles: true }));
    syncModeSelect();
  }
  function holdChord(i) {
    var g = GP(); if (!g) return;
    g.choose(i, true);
    var h = held();
    if (h) say('Holding ' + h.name + ' (' + h.roman + '). Swipe across the strings to strum, or tap ↓ Strum / ↑ Upstrum.');
  }
  function buildUI() {
    panel = document.getElementById('sgpPanel');
    cv = document.getElementById('sgpCanvas');
    if (!panel || !cv || wired) return !!wired;
    wired = true;
    style();
    cv.style.touchAction = 'none';
    cv.setAttribute('aria-label', 'Six-string guitar showing the held chord. Swipe up from the low E to the high E for a down-strum, swipe down for an up-strum, or tap one string to pluck it.');

    /* mode selector next to the key readout */
    var keyEl = document.getElementById('sgpKey');
    if (keyEl && !document.getElementById('sgpMode')) {
      var wrap = document.createElement('label'); wrap.id = 'sgpModeWrap';
      var lab = document.createElement('span'); lab.textContent = 'Mode'; wrap.appendChild(lab);
      var sel = document.createElement('select'); sel.id = 'sgpMode'; sel.setAttribute('aria-label', 'Diatonic mode for the guitar chords');
      MODES.forEach(function (m) { var o = document.createElement('option'); o.value = m[0]; o.textContent = m[1]; sel.appendChild(o); });
      sel.addEventListener('change', function () { setMode(sel.value); });
      wrap.appendChild(sel);
      keyEl.parentNode.insertBefore(wrap, keyEl.nextSibling);
    }

    /* instructions */
    var p = panel.querySelector('p:not(#sgpMsg)');
    if (p) p.textContent = 'Tap a chord to hold its shape. Swipe up across the strings (low E → high E) for a down-strum, swipe down for an up-strum, or tap one string to pluck it. Slow swipes arpeggiate, fast swipes strum.';
    var chords = document.getElementById('sgpChords');
    if (chords) { chords.classList.add('sgs-bar'); chords.setAttribute('aria-label', 'Diatonic chords in the selected key and mode'); }

    /* chord buttons hold the shape instead of auto-strumming */
    if (chords) chords.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.sgp-chord') : null;
      if (!b) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      holdChord(+b.getAttribute('data-degree'));
    }, true);

    /* strum controls: reuse the existing down / up buttons, add Palm Mute */
    var down = document.getElementById('sgpDown'), up = document.getElementById('sgpUp');
    var row = down ? down.parentNode : null;
    if (down) { down.textContent = '↓ Strum'; down.setAttribute('aria-label', 'Strum down (low E to high E)'); }
    if (up) { up.textContent = '↑ Upstrum'; up.setAttribute('aria-label', 'Strum up (high E to low E)'); }
    if (row) {
      row.id = 'sgpStrumBar';
      [[down, 1], [up, -1]].forEach(function (pair) {
        var b = pair[0]; if (!b) return;
        b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopImmediatePropagation(); strum(pair[1]); }, true);
      });
      if (!document.getElementById('sgpPalm')) {
        var pm = document.createElement('button'); pm.type = 'button'; pm.id = 'sgpPalm'; pm.textContent = 'Palm Mute';
        pm.setAttribute('aria-pressed', 'false'); pm.setAttribute('aria-label', 'Palm mute: short, damped strums');
        pm.addEventListener('click', function () {
          S.palmMute = !S.palmMute; pm.setAttribute('aria-pressed', S.palmMute ? 'true' : 'false');
          say(S.palmMute ? 'Palm mute on: strums are short and damped.' : 'Palm mute off: strums ring out.');
        });
        row.appendChild(pm);
      }
    }

    /* pointer strumming takes over the canvas (capture phase, before the original handlers) */
    cv.addEventListener('pointerdown', onDown, true);
    cv.addEventListener('pointermove', onMove, true);
    cv.addEventListener('pointerup', onUp, true);
    cv.addEventListener('pointercancel', onUp, true);
    cv.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
    cv.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false, capture: true });

    var ss = scaleSel(); if (ss) ss.addEventListener('change', function () { setTimeout(syncModeSelect, 0); });
    setInterval(function () { if (panel && !panel.hidden) syncModeSelect(); }, 700);
    syncModeSelect();
    return true;
  }
  function boot() {
    var n = 0;
    (function w() { if (!buildUI() && n++ < 80) setTimeout(w, 250); })();
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('#sawDock [data-saw="guitar"], #sgpBtn, #sgpBtnP') : null;
      if (t) setTimeout(function () { buildUI(); syncModeSelect(); }, 60);
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  S.strum = strum;
  S.playString = playString;
  S.midiOf = midiOf;
  S.shape = shape;
  S.stringYs = function () { if (!cv) return []; var g = geo(), r = cv.getBoundingClientRect(), out = []; for (var s = 0; s < 6; s++) out.push(r.top + stringY(g, s)); return out; };
  S.modeName = function () { var ss = scaleSel(); return ss ? (MODE_NAME[ss.value] || ss.value) : ''; };
})();
