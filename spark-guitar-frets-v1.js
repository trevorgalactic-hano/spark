/* SPARK PROFESSIONAL · GUITAR FRETBOARD NOTES · spark-guitar-frets-v1.js · Dec 24, 2026
   Trevor's order (Dec 24, 2026): "They should play different notes if you move up or down the guitar strings".
   Additive companion to spark-guitar-player-v1.js and spark-guitar-strum-v1.js (Six-String Guitar player). Adds:
     - A "Fretboard Notes | Chord Strum" mode pill in the guitar header. Fretboard Notes is the default.
     - Fretboard Notes: the neck is divided into real playable frets (open string 0 + frets 1-12) on all six strings,
       standard tuning E2=40, A2=45, D3=50, G3=55, B3=59, E4=64. Tapping a fret plays openMidi + fret, lights that
       fret cell and shows its note badge. Sliding along a string plays each new fret as the pointer crosses into it
       (glissando), never repeating the same pitch. Moving to another string plays that string's fret under the pointer.
       Notes go through SparkKeys.noteOn, so they are recorded as exact MIDI notes while Recording is active.
     - Chord Strum: the existing swipe / drag strumming, chord buttons, ↓ Strum / ↑ Upstrum and Palm Mute work as before.
       The chord buttons and strum buttons stay visible in both modes.
   Pointer events on the guitar panel are handled in the capture phase before the strum handlers; in Fretboard mode the
   strum handlers are not reached, in Chord Strum mode events pass through untouched.
   No network, no tracking. Controls are at least 44px; prefers-reduced-motion is respected. */
(function () {
  'use strict';
  if (window.sparkGuitarFretsV1) return;
  var F = window.sparkGuitarFretsV1 = { version: '1.0.0', mode: 'frets', log: [], errors: [] };
  var OPEN = [40, 45, 50, 55, 59, 64];
  var STRING_NAMES = ['low E', 'A', 'D', 'G', 'B', 'high E'];
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var FRETS = 12;
  var panel = null, cv = null, ov = null, octx = null, wired = false;
  var hover = null, active = null, activeUntil = 0;
  var releaseTimers = {};
  var P = null;

  function noteName(m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }
  function now() { return performance.now(); }
  function logEvent(ev) { ev.t = Math.round(now()); F.log.push(ev); if (F.log.length > 400) F.log.shift(); }

  /* geometry identical to the guitar drawing */
  function geo() {
    var r = cv.getBoundingClientRect();
    var w = cv._w || cv.clientWidth || r.width, h = cv._h || cv.clientHeight || r.height;
    var nutX = Math.round(w * 0.13), bridgeX = Math.round(w * 0.86);
    var top = Math.round(h * 0.2), bot = Math.round(h * 0.8);
    return { w: w, h: h, sx: r.width / (w || 1), sy: r.height / (h || 1), nutX: nutX, bridgeX: bridgeX, top: top, bot: bot, gap: (bot - top) / 5 };
  }
  function fretX(g, f) { var L = g.bridgeX - g.nutX; return g.nutX + L * (1 - Math.pow(2, -f / 12)) / (1 - Math.pow(2, -FRETS / 12)) * 0.92; }
  function stringY(g, s) { return g.bot - s * g.gap; }
  function local(ev) { var r = cv.getBoundingClientRect(), g = geo(); return { x: (ev.clientX - r.left) / (g.sx || 1), y: (ev.clientY - r.top) / (g.sy || 1), g: g }; }
  function fretAt(x, g) {
    var openLeft = Math.max(0, g.nutX - Math.max(34, g.w * 0.12));
    if (x < openLeft) return -1;
    if (x < g.nutX + 1) return 0;
    if (x > fretX(g, FRETS) + 2) return -1;
    for (var f = 1; f <= FRETS; f++) if (x < fretX(g, f)) return f;
    return FRETS;
  }
  function stringAt(y, g) {
    if (y < g.top - g.gap * 0.6 || y > g.bot + g.gap * 0.6) return -1;
    var best = 0, bd = 1e9;
    for (var s = 0; s < 6; s++) { var d = Math.abs(stringY(g, s) - y); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function cellAt(ev) { var p = local(ev); return { s: stringAt(p.y, p.g), f: fretAt(p.x, p.g), g: p.g }; }

  /* ---------------- audio ---------------- */
  function wake() { try { var A = window.sparkIosAudioFixV1; if (A && typeof A.restoreOutput === 'function') A.restoreOutput('guitar-frets'); } catch (e) {} }
  function playCell(s, f, how) {
    var m = OPEN[s] + f;
    logEvent({ string: s, fret: f, midi: m, how: how });
    active = { s: s, f: f }; activeUntil = Date.now() + 900;
    var K = window.SparkKeys;
    if (!K || !K.noteOn) { F.errors.push('SparkKeys missing'); drawOverlay(); return; }
    try {
      if (K.active && K.active.has && K.active.has(m)) { try { K.noteOff && K.noteOff(m); } catch (e) {} }
      if (releaseTimers[m]) { clearTimeout(releaseTimers[m]); releaseTimers[m] = 0; }
      try { K.noteOn(m, 0.85); } catch (e) { K.noteOn(m); }
    } catch (e) { F.errors.push(String(e && e.message || e)); }
    releaseTimers[m] = setTimeout(function () { releaseTimers[m] = 0; try { K.noteOff && K.noteOff(m); } catch (e) {} }, 1500);
    var msg = document.getElementById('sgpMsg');
    if (msg) msg.textContent = STRING_NAMES[s] + ' string · ' + (f === 0 ? 'open' : 'fret ' + f) + ' · ' + noteName(m);
    drawOverlay();
  }

  /* ---------------- overlay drawing ---------------- */
  function ensureOverlay() {
    if (ov && ov.parentNode) return;
    var wrap = cv.parentNode;
    if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    ov = document.createElement('canvas'); ov.id = 'sgfOverlay'; ov.setAttribute('aria-hidden', 'true');
    wrap.appendChild(ov); octx = ov.getContext('2d');
  }
  function sizeOverlay() {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = cv.clientWidth, h = cv.clientHeight;
    if (ov.width !== Math.round(w * dpr) || ov.height !== Math.round(h * dpr)) { ov.width = Math.round(w * dpr); ov.height = Math.round(h * dpr); }
    ov.style.width = w + 'px'; ov.style.height = h + 'px';
    ov.style.left = cv.offsetLeft + 'px'; ov.style.top = cv.offsetTop + 'px';
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: w, h: h, dpr: dpr };
  }
  function cellRect(g, s, f) {
    var x0, x1;
    if (f === 0) { x0 = Math.max(0, g.nutX - Math.max(34, g.w * 0.12)); x1 = g.nutX - 3; }
    else { x0 = fretX(g, f - 1) + 1.5; x1 = fretX(g, f) - 1.5; }
    var y = stringY(g, s), hh = Math.max(10, g.gap * 0.86);
    return { x: x0 * g.sx, y: (y - hh / 2) * g.sy, w: (x1 - x0) * g.sx, h: hh * g.sy };
  }
  function drawOverlay() {
    if (!cv || panel.hidden) return;
    ensureOverlay();
    var z = sizeOverlay();
    octx.clearRect(0, 0, z.w, z.h);
    var on = F.mode === 'frets';
    ov.style.display = on ? 'block' : 'none';
    if (!on) return;
    var g = geo();
    /* subtle playable-area guides: open-string zone and string lanes */
    octx.save();
    var openL = Math.max(0, g.nutX - Math.max(34, g.w * 0.12));
    octx.strokeStyle = 'rgba(125,238,252,.28)'; octx.lineWidth = 1;
    octx.strokeRect(openL * g.sx + 0.5, (g.top - g.gap * 0.5) * g.sy, (g.nutX - 4 - openL) * g.sx, (g.bot - g.top + g.gap) * g.sy);
    if (active && Date.now() > activeUntil) active = null;
    function paint(c, fill, stroke) {
      var r = cellRect(g, c.s, c.f);
      octx.fillStyle = fill; octx.strokeStyle = stroke; octx.lineWidth = 1.5;
      var rr = Math.min(6, r.h / 3);
      octx.beginPath();
      octx.moveTo(r.x + rr, r.y); octx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rr); octx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rr);
      octx.arcTo(r.x, r.y + r.h, r.x, r.y, rr); octx.arcTo(r.x, r.y, r.x + r.w, r.y, rr); octx.closePath();
      octx.fill(); octx.stroke();
      return r;
    }
    function badge(c, r, strong) {
      var m = OPEN[c.s] + c.f, t = noteName(m);
      var fs = Math.max(9, Math.min(13, r.h * 0.62));
      octx.font = '800 ' + fs + 'px system-ui,sans-serif';
      var tw = octx.measureText(t).width + 8, bh = fs + 5;
      var bx = r.x + r.w / 2 - tw / 2, by = r.y - bh - 2;
      if (by < 0) by = r.y + r.h + 2;
      octx.fillStyle = strong ? '#FFD968' : 'rgba(10,16,32,.9)';
      octx.strokeStyle = '#C9A227'; octx.lineWidth = 1;
      octx.beginPath(); octx.rect(bx, by, tw, bh); octx.fill(); octx.stroke();
      octx.fillStyle = strong ? '#0c1017' : '#f5eeda'; octx.textAlign = 'center'; octx.textBaseline = 'middle';
      octx.fillText(t, bx + tw / 2, by + bh / 2 + 0.5);
    }
    if (hover && (!active || hover.s !== active.s || hover.f !== active.f)) { var hr = paint(hover, 'rgba(125,238,252,.16)', 'rgba(125,238,252,.7)'); badge(hover, hr, false); }
    if (active) { var ar = paint(active, 'rgba(255,217,104,.42)', '#FFD968'); badge(active, ar, true); }
    octx.restore();
  }

  /* ---------------- pointer handling (panel capture, runs before the canvas strum handlers) ---------------- */
  function isFrets() { return F.mode === 'frets'; }
  function onCanvas(e) { return e.target === cv || e.target === ov; }
  function swallow(e) { e.preventDefault(); e.stopImmediatePropagation(); }
  function onDown(e) {
    if (!onCanvas(e) || !isFrets()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swallow(e);
    wake();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    var c = cellAt(e);
    P = { id: e.pointerId, s: c.s, f: c.f };
    if (c.s >= 0 && c.f >= 0) playCell(c.s, c.f, 'tap');
  }
  function onMove(e) {
    if (!onCanvas(e)) { if (hover && !P) { hover = null; drawOverlay(); } return; }
    if (!isFrets()) return;
    if (!P || e.pointerId !== P.id) {
      if (e.pointerType === 'mouse') { var hc = cellAt(e); var nh = (hc.s >= 0 && hc.f >= 0) ? { s: hc.s, f: hc.f } : null; if (!!nh !== !!hover || (nh && hover && (nh.s !== hover.s || nh.f !== hover.f))) { hover = nh; drawOverlay(); } }
      return;
    }
    swallow(e);
    var c = cellAt(e);
    if (c.s < 0 || c.f < 0) return;
    if (c.s === P.s && c.f === P.f) return; /* same fret cell: never repeat the same pitch */
    var how = c.s === P.s ? 'slide' : 'string-change';
    P.s = c.s; P.f = c.f;
    playCell(c.s, c.f, how);
  }
  function onUp(e) {
    if (!isFrets()) return;
    if (P && e.pointerId === P.id) { swallow(e); try { cv.releasePointerCapture(P.id); } catch (x) {} P = null; }
    else if (onCanvas(e)) swallow(e);
  }
  function onLeave() { if (hover) { hover = null; drawOverlay(); } }

  /* ---------------- UI ---------------- */
  function setMode(m) {
    F.mode = m === 'strum' ? 'strum' : 'frets';
    panel.setAttribute('data-sgf-mode', F.mode);
    var a = document.getElementById('sgfModeFrets'), b = document.getElementById('sgfModeStrum');
    if (a) a.setAttribute('aria-pressed', F.mode === 'frets' ? 'true' : 'false');
    if (b) b.setAttribute('aria-pressed', F.mode === 'strum' ? 'true' : 'false');
    var hint = document.getElementById('sgfHint');
    if (hint) hint.textContent = F.mode === 'frets'
      ? 'Fretboard Notes: tap any fret on any string to play that note, or slide along a string to play each fret you cross. Switch to Chord Strum to swipe across the strings.'
      : 'Chord Strum: tap a chord to hold its shape, then swipe across the strings, or use ↓ Strum / ↑ Upstrum.';
    hover = null;
    drawOverlay();
  }
  function style() {
    if (document.getElementById('sparkGuitarFretsStyle')) return;
    var st = document.createElement('style'); st.id = 'sparkGuitarFretsStyle';
    st.textContent = [
      '#sgfModePill{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:12px;border:1px solid rgba(201,162,39,.6);background:rgba(10,16,32,.75);flex:none}',
      '#sgfModePill button{min-height:40px;min-width:44px;padding:0 10px;border-radius:9px;border:1px solid transparent;background:transparent;color:#f5eeda;font:700 12.5px system-ui,sans-serif;cursor:pointer;white-space:nowrap}',
      '#sgfModePill button[aria-pressed="true"]{background:linear-gradient(180deg,#f1d27a,#b8912a);color:#0c1017;border-color:#f1d27a}',
      '#sgfModePill button:focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
      '#sgfOverlay{position:absolute;pointer-events:none;z-index:3;background:transparent!important;border-radius:12px}',
      '#sgfHint{font-size:12.5px;color:#9fb3cc;margin:2px 0 4px}',
      '#sgpPanel[data-sgf-mode="frets"] #sgpCanvas{cursor:pointer}',
      '@media (max-width:480px){#sgfModePill button{padding:0 8px;font-size:12px}#sgpPanel .sgp-row:first-child{flex-wrap:wrap}}',
      '@media (prefers-reduced-motion:reduce){#sgpPanel #sgfModePill *{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }
  function build() {
    panel = document.getElementById('sgpPanel'); cv = document.getElementById('sgpCanvas');
    if (!panel || !cv || wired) return !!wired;
    wired = true;
    style();
    var pill = document.createElement('div'); pill.id = 'sgfModePill'; pill.setAttribute('role', 'group'); pill.setAttribute('aria-label', 'Guitar playing mode');
    var bf = document.createElement('button'); bf.type = 'button'; bf.id = 'sgfModeFrets'; bf.textContent = 'Fretboard Notes'; bf.title = 'Play and slide fret by fret along each string';
    var bs = document.createElement('button'); bs.type = 'button'; bs.id = 'sgfModeStrum'; bs.textContent = 'Chord Strum'; bs.title = 'Strum the selected chord across the strings';
    bf.addEventListener('click', function () { setMode('frets'); });
    bs.addEventListener('click', function () { setMode('strum'); });
    pill.appendChild(bf); pill.appendChild(bs);
    var close = document.getElementById('sgpClose');
    var head = panel.querySelector('.sgp-row');
    if (close && close.parentNode === head) head.insertBefore(pill, close); else head.appendChild(pill);
    var hint = document.createElement('p'); hint.id = 'sgfHint';
    var p = panel.querySelector('p:not(#sgpMsg)');
    if (p && p.parentNode) p.parentNode.insertBefore(hint, p.nextSibling); else panel.appendChild(hint);

    panel.addEventListener('pointerdown', onDown, true);
    panel.addEventListener('pointermove', onMove, true);
    panel.addEventListener('pointerup', onUp, true);
    panel.addEventListener('pointercancel', onUp, true);
    panel.addEventListener('pointerleave', onLeave, true);
    ['mousedown', 'mouseup', 'click'].forEach(function (t) { panel.addEventListener(t, function (e) { if (isFrets() && onCanvas(e)) swallow(e); }, true); });
    panel.addEventListener('touchstart', function (e) { if (isFrets() && onCanvas(e) && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
    panel.addEventListener('touchmove', function (e) { if (isFrets() && onCanvas(e) && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
    window.addEventListener('resize', function () { if (!panel.hidden) drawOverlay(); });
    setInterval(function () { if (!panel.hidden && F.mode === 'frets') drawOverlay(); else if (ov) ov.style.display = 'none'; }, 400);
    ensureOverlay();
    setMode('frets');
    cv.setAttribute('aria-label', 'Six-string guitar. In Fretboard Notes mode, tap a fret or slide along a string to play notes. In Chord Strum mode, swipe across the strings to strum the held chord.');
    return true;
  }
  function boot() { var n = 0; (function w() { if (!build() && n++ < 120) setTimeout(w, 250); })(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  F.setMode = setMode;
  F.cellCenter = function (s, f) {
    if (!cv) return null;
    var g = geo(), r = cv.getBoundingClientRect(), rc = cellRect(g, s, f);
    return { x: r.left + rc.x + rc.w / 2, y: r.top + rc.y + rc.h / 2 };
  };
  F.midi = function (s, f) { return OPEN[s] + f; };
  F.noteName = noteName;
})();
