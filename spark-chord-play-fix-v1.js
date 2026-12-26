/* SPARK CHORD PLAY FIX v1.0.0 · Dec 25, 2026 · HB-94
   "I was clicking the chord player but the chords weren't playing" (Trevor, iPhone).

   ROOT CAUSE: on iPhone Safari (WebKit touch) a tap on the Circle of Fifths wheel can be delivered with the
   <svg> itself as the event target instead of the wedge <path> under the finger (the same WebKit behaviour the
   Octave Player already works around for opening its panel). Muse's wheel plays a chord from a 'pointerdown'
   listener on each wedge <path> (and the centre <circle>), and those listeners only run when the path/circle is
   the target or an ancestor of it. When the target is the <svg>, the tap reaches no wedge: no chord sounds,
   although the Octave Player panel still opens (it finds the wedge by geometry).

   FIX (additive): when a pointer press inside the chord wheel has the <svg> (or a non-wedge child) as its target,
   find the wedge / centre under the finger with the wheel's own geometry (viewBox 0 0 340 340, centre 170,170;
   outer major ring r 116-164, inner minor ring r 70-112, centre r 66) and deliver the same pointerdown to that
   wedge, then deliver pointerup / pointercancel to it on release, so tap, hold-to-latch and tap-again-to-release
   behave exactly as a direct wedge press. Presses whose target already is a wedge or the centre are untouched.
   Also: desktop Chord Player grid keeps all 7 chord columns (incl. vii°) inside its panel instead of letting the
   fixed 84px columns spill under the Layers readout panel on the right, where those pads could not be tapped. */
(function () {
  'use strict';
  if (window.sparkChordPlayFixV1) return;
  var F = window.sparkChordPlayFixV1 = { version: '1.0.0', forwarded: 0, log: [] };
  var active = {}; /* pointerId -> wedge/centre element that received the forwarded press */

  function wheelShowing() {
    var grid = document.getElementById('sdChordGrid');
    var host = document.getElementById('sdChordHost');
    if (!grid || grid.hidden || !host || host.hidden) return null;
    var svg = grid.querySelector('svg');
    if (!svg || !svg.getClientRects().length) return null;
    return svg;
  }
  function isWedge(t) {
    var n = t && t.tagName ? String(t.tagName).toLowerCase() : '';
    return n === 'path' || n === 'circle';
  }
  function wedgeAt(svg, cx0, cy0) {
    try {
      var sr = svg.getBoundingClientRect(), vb = svg.viewBox && svg.viewBox.baseVal;
      var vw = (vb && vb.width) || 340, vh = (vb && vb.height) || 340, sc = Math.min(sr.width / vw, sr.height / vh);
      if (!(sc > 0)) return null;
      var ox = sr.left + (sr.width - vw * sc) / 2, oy = sr.top + (sr.height - vh * sc) / 2;
      var ux = (cx0 - ox) / sc - (vb ? vb.x : 0), uy = (cy0 - oy) / sc - (vb ? vb.y : 0);
      var dx = ux - 170, dy = uy - 170, rad = Math.sqrt(dx * dx + dy * dy);
      if (rad <= 66) return svg.querySelector('circle');
      var ang = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
      var idx = Math.floor(ang / 30), paths = svg.querySelectorAll('path');
      var ring = (rad >= 113 && rad <= 167) ? 0 : (rad >= 67 && rad < 113) ? 1 : -1;
      if (ring < 0 || paths.length < 24) return null;
      return paths[ring * 12 + idx] || null;
    } catch (e) { return null; }
  }
  function forward(type, el, e) {
    try {
      var ev = new PointerEvent(type, {
        bubbles: true, cancelable: true, composed: true, view: window,
        clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY,
        pointerId: e.pointerId, pointerType: e.pointerType || 'touch', isPrimary: e.isPrimary !== false,
        button: e.button, buttons: e.buttons, pressure: e.pressure || 0,
        width: e.width || 1, height: e.height || 1
      });
      el.dispatchEvent(ev);
      return true;
    } catch (x) { return false; }
  }
  document.addEventListener('pointerdown', function (e) {
    try {
      if (e.__sparkChordForward) return;
      var t = e.target;
      var svg = wheelShowing(); if (!svg) return;
      if (!t || !(t === svg || (svg.contains(t) && !isWedge(t) && !(t.closest && t.closest('path,circle'))))) return;
      if (typeof e.clientX !== 'number') return;
      var w = wedgeAt(svg, e.clientX, e.clientY);
      if (!w) return;
      active[e.pointerId] = w;
      F.forwarded++;
      F.log.push({ at: Math.round(performance.now()), target: String(t.tagName), to: String(w.tagName), type: e.pointerType });
      if (F.log.length > 40) F.log.shift();
      forward('pointerdown', w, e);
    } catch (x) {}
  }, true);
  function end(e) {
    try {
      var w = active[e.pointerId]; if (!w) return;
      delete active[e.pointerId];
      if (e.target === w) return; /* the release already reached the wedge itself */
      forward(e.type === 'pointercancel' ? 'pointercancel' : 'pointerup', w, e);
    } catch (x) {}
  }
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);

  var css = '@media (min-width:901px){' +
    'html body #sdApp #sdChordHost #sp2ChordPlayer{max-width:100%;min-width:0;overflow-x:auto}' +
    'html body #sdApp #sdChordHost #sp2ChordPlayer .sp2-cvgrid{grid-template-columns:56px repeat(7,minmax(44px,1fr));width:100%;max-width:100%;box-sizing:border-box}' +
    'html body #sdApp #sdChordHost #sp2ChordPlayer .sp2-cvgrid .sp2-cvpad{min-width:0!important}' +
    '}';
  function inject() {
    if (document.getElementById('sparkChordPlayFixCss')) return;
    var st = document.createElement('style'); st.id = 'sparkChordPlayFixCss'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }
  inject();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject);
})();
