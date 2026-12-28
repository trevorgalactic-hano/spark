/* SPARK SONG LOOP / CYCLE REGION v1.0.0 · Dec 25, 2026 · HB-93
   Draggable Song Loop / Cycle bar on the Arranger bar ruler.
   - Transport Loop (#sdLoop / #sdLoopP) turns the song loop on/off; the gold cycle bar appears on the ruler.
   - Left / right handles resize (snapped to bars, min 1 bar); body drag slides the whole region;
     sweeping horizontally on the empty ruler selects a brand-new region.
   - Playback (continuous Arranger engine) starts inside the region and wraps loopEnd -> loopStart. */
(function () {
  'use strict';
  if (window.sparkSongLoopRegionV1) return;

  var KEY = 'sparkSongLoopRegionV1';
  var S = { on: false, a: 1, b: 5, touched: false };
  try {
    var sv = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (sv && sv.a >= 1 && sv.b >= sv.a) { S.a = sv.a | 0; S.b = sv.b | 0; S.touched = true; }
  } catch (e) {}

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace; }
  function AG() { return window.sparkArrangerGridV1; }
  function bpb() { try { return AG().getMeter().beatsPerBar || 4; } catch (e) { return 4; } }
  function ppb() { var sd = SD(); return (sd && sd.ppb) || 72; }
  function totalBars() { try { return AG().getState().totalBars || 32; } catch (e) { return 32; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ a: S.a, b: S.b })); } catch (e) {} }

  /* ---------- transport settings overlay: the Arranger playback engine reads tp.loop / loopA / loopB ---------- */
  function overlay(s) {
    if (!s) s = { metro: false, countIn: 0 };
    s.loop = !!S.on;
    s.loopA = S.a;
    s.loopB = S.b;
    return s;
  }
  function hookSettings() {
    var tp = window.galaSparkTransportPack;
    if (tp && typeof tp.settings === 'function' && !tp.__sslHooked) {
      var orig = tp.settings;
      tp.settings = function () { var s = null; try { s = orig.apply(this, arguments); } catch (e) {} return overlay(s); };
      tp.__sslHooked = true;
    }
    var sd = SD();
    if (sd && typeof sd.tpSettings === 'function' && !sd.__sslHooked) {
      var o2 = sd.tpSettings;
      sd.tpSettings = function () { var s = null; try { s = o2.apply(this, arguments); } catch (e) {} return overlay(s); };
      sd.__sslHooked = true;
    }
  }

  /* ---------- styles ---------- */
  function injectStyles() {
    if ($('sslStyleV1')) return;
    var st = document.createElement('style');
    st.id = 'sslStyleV1';
    st.textContent = [
      '/* legacy thin loop strip is replaced by the gold cycle bar */',
      '#sdRuler > #sdLoopBar, #sdRuler > #sdLoopBg{display:none!important}',
      '#sdRuler.ssl-on{touch-action:none!important}',
      '#sdRulerScroll.ssl-on{touch-action:none!important}',
      '#sslCycle{position:absolute;top:0;height:14px;bottom:auto;z-index:5;box-sizing:border-box;border-radius:6px;',
      '  background:linear-gradient(180deg,rgba(255,220,120,.55),rgba(212,175,55,.34) 55%,rgba(170,128,24,.42));',
      '  border:1.5px solid #f1cf6a;box-shadow:0 0 12px rgba(241,207,106,.55),inset 0 0 8px rgba(255,226,140,.25);',
      '  cursor:grab;touch-action:none!important;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;overflow:visible}',
      '@media (pointer:coarse){#sslCycle{height:18px}#sdRuler .bar b{top:21px}}',
      '#sslCycle.drag{cursor:grabbing;box-shadow:0 0 18px rgba(255,226,140,.85),inset 0 0 8px rgba(255,226,140,.35)}',
      '#sslCycle .ssl-h{position:absolute;top:0;bottom:0;width:44px;touch-action:none!important;cursor:ew-resize;z-index:3;display:flex;align-items:center}',
      '#sslCycle .ssl-h.a{left:0;justify-content:flex-start;padding-left:2px}',
      '#sslCycle .ssl-h.b{right:0;justify-content:flex-end;padding-right:2px}',
      '#sslCycle .ssl-h i{display:block;width:9px;height:100%;border-radius:4px;background:linear-gradient(180deg,#fff1bf,#e2b93f 50%,#a67f1c);',
      '  box-shadow:0 0 8px rgba(255,220,120,.8);border:1px solid #fff3c4;box-sizing:border-box;position:relative}',
      '#sslCycle .ssl-h i:after{content:"";position:absolute;left:3px;top:20%;bottom:20%;width:1px;background:rgba(40,28,4,.7);box-shadow:2px 0 0 rgba(40,28,4,.7)}',
      '#sslCycle .ssl-lab{display:none;position:absolute;left:46px;top:50%;transform:translateY(-50%);z-index:2;white-space:nowrap;pointer-events:none;',
      '  font:700 11px/1 var(--font-brand,system-ui),system-ui,sans-serif;letter-spacing:.03em;color:#1a1204;background:linear-gradient(180deg,#ffe9a3,#e6bd4a);',
      '  padding:3px 7px;border-radius:8px;border:1px solid #fff0b8;box-shadow:0 1px 6px rgba(0,0,0,.55);max-width:none}',
      '#sslCycle.narrow .ssl-lab{font-size:10px;padding:2px 5px}',
      '.ssl-bound{position:absolute;top:0;bottom:0;width:0;border-left:1.5px solid rgba(241,207,106,.75);box-shadow:0 0 8px rgba(241,207,106,.45);pointer-events:none;z-index:3}',
      '.ssl-bound.end{border-left-style:solid}',
      '.ssl-tint{position:absolute;top:0;bottom:0;background:linear-gradient(180deg,rgba(212,175,55,.07),rgba(212,175,55,.035));pointer-events:none;z-index:2;',
      '  border-left:1px solid rgba(241,207,106,.35);border-right:1px solid rgba(241,207,106,.35);box-sizing:border-box}',
      '#sdLoop.ssl-loop-on, #sdLoopP.ssl-loop-on{opacity:1!important}',
      '@media (max-width:900px){#sslCycle .ssl-lab{font-size:10px;padding:2px 6px}#sslCycle .ssl-h i{width:10px}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------- DOM ---------- */
  var cycle = null;
  function ensureCycle() {
    var ru = $('sdRuler');
    if (!ru) return null;
    if (!cycle || !cycle.isConnected || cycle.parentNode !== ru) {
      cycle = ru.querySelector('#sslCycle');
      if (!cycle) {
        cycle = document.createElement('div');
        cycle.id = 'sslCycle';
        cycle.setAttribute('role', 'group');
        cycle.setAttribute('aria-label', 'Song loop region');
        cycle.innerHTML = '<span class="ssl-h a" data-ssl="a" aria-label="Loop start handle"><i></i></span>' +
          '<span class="ssl-lab" id="sslLab"></span>' +
          '<span class="ssl-h b" data-ssl="b" aria-label="Loop end handle"><i></i></span>';
        ru.appendChild(cycle);
      }
    }
    return cycle;
  }

  function laneHosts() {
    var out = [];
    var phone = false;
    try { phone = matchMedia('(max-width:900px)').matches; } catch (e) {}
    if (!phone) { var l = $('sdLanes'); if (l && l.getBoundingClientRect().width > 0) out.push(l); }
    if (!out.length) {
      var inner = $('sdArrInner');
      if (inner) inner.querySelectorAll('.card .lane').forEach(function (ln) { out.push(ln); });
      if (!out.length) { var l2 = $('sdLanes'); if (l2) out.push(l2); }
    }
    return out;
  }

  function clearBounds() {
    document.querySelectorAll('.ssl-bound, .ssl-tint').forEach(function (e) { e.remove(); });
  }

  function label() {
    var n = S.b - S.a + 1;
    return '\u21bb Bars ' + S.a + '\u2013' + S.b + ' (' + n + ' bar' + (n === 1 ? '' : 's') + ')';
  }

  function render() {
    hookSettings();
    var ru = $('sdRuler'), rs = $('sdRulerScroll');
    if (!ru) return;
    var c = ensureCycle();
    if (!c) return;
    var p = ppb(), B = bpb();
    var pxPerBeat = p / B; /* sd.ppb is pixels per BAR in this ruler */
    void pxPerBeat;
    if (!S.on) {
      c.style.display = 'none';
      ru.classList.remove('ssl-on'); if (rs) rs.classList.remove('ssl-on');
      clearBounds();
    } else {
      c.style.display = 'block';
      ru.classList.add('ssl-on'); if (rs) rs.classList.add('ssl-on');
      var left = (S.a - 1) * p, width = (S.b - S.a + 1) * p;
      c.style.left = left + 'px';
      c.style.width = width + 'px';
      c.classList.toggle('narrow', width < 150);
      var lab = c.querySelector('.ssl-lab');
      var txt = label();
      if (lab && lab.textContent !== txt) lab.textContent = txt;
      if (lab) {
        var rsEl = $('sdRulerScroll');
        var visL = 0, visR = width;
        if (rsEl) {
          var rr = ru.getBoundingClientRect(), sr = rsEl.getBoundingClientRect();
          /* visible slice of the ruler in ruler-content coordinates */
          /* visible slice = ruler viewport (#sdRulerScroll clips on desktop) intersected with the screen */
          var vLeft = Math.max(0, sr.left, -rr.left) ;
          var vRight = Math.min(sr.right, innerWidth) - rr.left;
          vLeft = vLeft - rr.left;
          visL = Math.max(0, vLeft - left);
          visR = Math.min(width, vRight - left);
        }
        var visW = Math.max(0, visR - visL);
        if (lab.textContent !== txt) lab.textContent = txt;
        if (lab.offsetWidth > visW - 24) { txt = '\u21bb ' + S.a + '\u2013' + S.b; lab.textContent = txt; }
        if (lab.offsetWidth > visW - 8) { txt = '\u21bb'; lab.textContent = txt; }
        var lw = lab.offsetWidth || 90;
        var want = visL + 14;
        var maxL = visR - lw - 14;
        if (want > maxL) want = Math.max(visL + 4, maxL);
        if (width < lw + 16) want = Math.max(2, (width - lw) / 2);
        lab.style.left = Math.round(want) + 'px';
      }
      c.setAttribute('aria-label', 'Song loop region, bars ' + S.a + ' to ' + S.b);
      /* boundary lines + tint down through the lanes */
      var hosts = laneHosts();
      var want = hosts.length;
      var have = document.querySelectorAll('.ssl-tint').length;
      var sameHosts = have === want && hosts.every(function (h) { return h.querySelector(':scope > .ssl-tint'); });
      if (!sameHosts) {
        clearBounds();
        hosts.forEach(function (h) {
          if (getComputedStyle(h).position === 'static') h.style.position = 'relative';
          var t = document.createElement('div'); t.className = 'ssl-tint';
          var a = document.createElement('div'); a.className = 'ssl-bound start';
          var b = document.createElement('div'); b.className = 'ssl-bound end';
          h.appendChild(t); h.appendChild(a); h.appendChild(b);
        });
      }
      hosts.forEach(function (h) {
        var t = h.querySelector(':scope > .ssl-tint'), a = h.querySelector(':scope > .ssl-bound.start'), b = h.querySelector(':scope > .ssl-bound.end');
        if (t) { t.style.left = left + 'px'; t.style.width = width + 'px'; }
        if (a) a.style.left = left + 'px';
        if (b) b.style.left = (left + width) + 'px';
      });
    }
    syncButtons();
  }

  function syncButtons() {
    ['sdLoop', 'sdLoopP'].forEach(function (id) {
      var b = $(id); if (!b) return;
      var want = String(!!S.on);
      if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
      b.classList.toggle('on', !!S.on);
      b.classList.toggle('ssl-loop-on', !!S.on);
      if (b.getAttribute('data-sp-off') === 'true') b.setAttribute('data-sp-off', 'false');
      if (b.style.opacity === '0.6') b.style.opacity = '';
      var t = S.on ? ('Song loop ON — ' + label().replace('\u21bb ', '') + '. Drag the gold top strip of the ruler or Shift-drag to choose the looped section.') : 'Song loop — repeat a section of the song. Drag the top strip of the ruler or Shift-drag to choose the section.';
      if (b.title !== t) b.title = t;
    });
  }

  /* ---------- playback ---------- */
  function region() { var B = bpb(); return { start: (S.a - 1) * B, end: S.b * B }; }
  function setCursor(beat) {
    var ag = AG(), sd = SD();
    try { ag.getState(); } catch (e) {}
    /* Use the ruler's own pointer handler path by setting via public state is not exposed; move visually and rely on sd.cursor. */
    if (sd) { sd.cursor = beat * 4; if (sd.movePlayhead) { try { sd.movePlayhead(beat * 4); } catch (e) {} } }
  }
  function repositionIfOutside() {
    var ag = AG(); if (!ag || !S.on) return;
    var st = ag.getState();
    var R = region();
    if (st.playing) return; /* live wrap handled below */
    if (st.cursorBeat < R.start - 1e-6 || st.cursorBeat >= R.end - 1e-6) {
      pendingStart = R.start;
    }
  }
  var pendingStart = null;

  function hookPlay() {
    var sd = SD(), ag = AG();
    if (!sd || !ag || sd.__sslPlayHooked || typeof sd.play !== 'function') return;
    var origPlay = sd.play;
    sd.play = function () {
      var st = ag.getState();
      if (S.on && !st.playing) {
        var R = region();
        var cur = st.cursorBeat;
        if (cur < R.start - 1e-6 || cur >= R.end - 1e-6) {
          cursorOverride = R.start;
        }
      }
      var r = origPlay.apply(this, arguments);
      cursorOverride = null;
      return r;
    };
    sd.__sslPlayHooked = true;
    if (typeof ag.startPlayback === 'function' && !ag.__sslStartHooked) {
      var origStart = ag.startPlayback;
      ag.startPlayback = function (fromBeat) {
        if (S.on) {
          var R = region();
          var f = fromBeat != null ? fromBeat : ag.getState().cursorBeat;
          if (f < R.start - 1e-6 || f >= R.end - 1e-6) fromBeat = R.start;
        }
        return origStart.call(this, fromBeat);
      };
      ag.__sslStartHooked = true;
    }
  }
  var cursorOverride = null;

  /* The engine starts from STATE.cursorBeat, which is internal. Keep it in sync by clicking the ruler is invasive;
     instead, wrap startPlayback (exported) and route sd.play through it when a jump is needed. */

  function hookPlay2() {
    var sd = SD(), ag = AG();
    if (!sd || !ag || sd.__sslPlay2 || typeof ag.startPlayback !== 'function') return;
    var origPlay = sd.play;
    sd.play = function () {
      var st = ag.getState();
      if (st.playing) return origPlay.apply(this, arguments);
      if (S.on) {
        var R = region();
        if (st.cursorBeat < R.start - 1e-6 || st.cursorBeat >= R.end - 1e-6) {
          ag.startPlayback(R.start);
          return;
        }
      }
      return origPlay.apply(this, arguments);
    };
    sd.__sslPlay2 = true;
  }

  /* Live guard: if the region moves while playing, or playhead sits before loop start, keep playback inside the region. */
  function liveGuard() {
    if (!S.on) return;
    var ag = AG(); if (!ag) return;
    var st;
    try { st = ag.getState(); } catch (e) { return; }
    if (!st.playing) return;
    var R = region();
    if (st.playBeat >= R.end - 1e-3 || st.playBeat < R.start - 0.05) {
      try { ag.stopPlayback(); ag.startPlayback(R.start); } catch (e) {}
    }
  }

  /* ---------- toggle ---------- */
  function setOn(on) {
    S.on = !!on;
    hookSettings();
    render();
    var sd = SD();
    if (sd && sd.renderLoop) { try { sd.renderLoop(); } catch (e) {} }
    syncButtons();
    if (S.on) {
      try {
        var c = ensureCycle();
        if (c && c.scrollIntoView) {
          var r = c.getBoundingClientRect();
          if (r.right < 0 || r.left > innerWidth) c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      } catch (e) {}
    }
  }
  function toggle() { setOn(!S.on); }

  window.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('#sdLoop, #sdLoopP');
    if (!t) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggle();
  }, true);

  /* ---------- drag & select ---------- */
  var drag = null;
  function beatAt(clientX) {
    var ru = $('sdRuler');
    var rect = ru.getBoundingClientRect();
    return (clientX - rect.left) / ppb() * bpb();
  }
  function barOf(beat) { return Math.floor(beat / bpb() + 1e-6) + 1; }
  function nearestBarLine(beat) { return Math.round(beat / bpb()); } /* returns bar line index (0 = start) */

  function maybeExpand(endBar) {
    try {
      var tot = totalBars();
      if (endBar >= tot - 2 && AG().ensureTimelineBars) AG().ensureTimelineBars(endBar + 6, { live: true });
    } catch (e) {}
  }

  function setRegion(a, b, opts) {
    a = Math.max(1, a | 0); b = Math.max(a, b | 0);
    S.a = a; S.b = b; S.touched = true;
    save();
    maybeExpand(b);
    render();
  }

  function onDown(e) {
    if (!S.on) return;
    if (e.button != null && e.button !== 0) return;
    var rs = e.target && e.target.closest && e.target.closest('#sdRulerScroll');
    if (!rs) return;
    /* The top strip (or Shift-drag) edits the cycle. The rest of the ruler moves the playhead. */
    var topStrip = (e.clientY - rs.getBoundingClientRect().top) < (window.matchMedia('(pointer:coarse)').matches ? 18 : 14);
    if (!topStrip && !e.shiftKey) return;
    var h = e.target.closest('[data-ssl]');
    var body = e.target.closest('#sslCycle');
    var beat = beatAt(e.clientX);
    if (h) {
      drag = { mode: h.getAttribute('data-ssl') === 'a' ? 'start' : 'end', id: e.pointerId, x0: e.clientX, a0: S.a, b0: S.b, moved: false };
    } else if (body) {
      drag = { mode: 'move', id: e.pointerId, x0: e.clientX, beat0: beat, a0: S.a, b0: S.b, moved: false };
    } else {
      drag = { mode: 'sweep', id: e.pointerId, x0: e.clientX, beat0: beat, a0: S.a, b0: S.b, moved: false, anchorBar: Math.max(1, barOf(beat)) };
    }
    if (drag.mode !== 'sweep') {
      e.stopImmediatePropagation();
      if (e.cancelable && e.pointerType !== 'mouse') { try { e.preventDefault(); } catch (x) {} }
      try { (body || rs).setPointerCapture(e.pointerId); } catch (x) {}
      if (cycle) cycle.classList.add('drag');
    }
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x0;
    if (!drag.moved && Math.abs(dx) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      if (drag.mode === 'sweep') {
        e.stopImmediatePropagation();
        try { $('sdRulerScroll').setPointerCapture(e.pointerId); } catch (x) {}
        if (cycle) cycle.classList.add('drag');
      }
    }
    if (e.cancelable) { try { e.preventDefault(); } catch (x) {} }
    var beat = beatAt(e.clientX);
    if (drag.mode === 'start') {
      var line = nearestBarLine(beat); /* bar line index; start bar = line + 1 */
      var a = Math.max(1, Math.min(drag.b0, line + 1));
      if (a !== S.a) setRegion(a, S.b);
    } else if (drag.mode === 'end') {
      var lineB = nearestBarLine(beat); /* end bar inclusive = line index */
      var b = Math.max(S.a, lineB);
      if (b < 1) b = 1;
      maybeExpand(Math.max(b, barOf(beat)));
      if (b !== S.b) setRegion(S.a, b);
    } else if (drag.mode === 'move') {
      var dBars = Math.round((beat - drag.beat0) / bpb());
      var len = drag.b0 - drag.a0;
      var na = Math.max(1, drag.a0 + dBars);
      maybeExpand(na + len);
      if (na !== S.a || na + len !== S.b) setRegion(na, na + len);
    } else if (drag.mode === 'sweep') {
      var cur = Math.max(1, barOf(beat));
      maybeExpand(cur);
      var a2 = Math.min(drag.anchorBar, cur), b2 = Math.max(drag.anchorBar, cur);
      if (a2 !== S.a || b2 !== S.b) setRegion(a2, b2);
    }
  }
  function onUp(e) {
    if (!drag || (e.pointerId != null && e.pointerId !== drag.id)) return;
    var wasSweepTap = drag.mode === 'sweep' && !drag.moved;
    var wasBodyTap = (drag.mode === 'move') && !drag.moved;
    drag = null;
    if (cycle) cycle.classList.remove('drag');
    if (!wasSweepTap) { e.stopImmediatePropagation(); }
    void wasBodyTap;
    render();
  }

  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointercancel', function (e) { if (drag) { drag = null; if (cycle) cycle.classList.remove('drag'); } }, true);
  /* iOS Safari: stop the ruler drag from turning into a scroll while the song loop is on */
  window.addEventListener('touchstart', function (e) {
    if (!S.on) return;
    var rs = e.target && e.target.closest && e.target.closest('#sdRulerScroll');
    if (rs && e.cancelable) { try { e.preventDefault(); } catch (x) {} }
  }, { capture: true, passive: false });
  window.addEventListener('touchmove', function (e) {
    if (!S.on || !drag) return;
    var rs = e.target && e.target.closest && e.target.closest('#sdRulerScroll');
    if ((rs || drag.moved) && e.cancelable) { try { e.preventDefault(); } catch (x) {} }
  }, { capture: true, passive: false });

  /* ---------- keep in sync with rerenders ---------- */
  var raf = 0;
  function queue() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; render(); }); }
  function observe() {
    var ru = $('sdRuler');
    if (ru && !ru.__sslObs) {
      new MutationObserver(function () { if (!cycle || cycle.parentNode !== ru) queue(); }).observe(ru, { childList: true });
      ru.__sslObs = true;
    }
    var lanes = $('sdLanes'), inner = $('sdArrInner');
    [lanes, inner].forEach(function (h) {
      if (h && !h.__sslObs) { new MutationObserver(function () { if (S.on) queue(); }).observe(h, { childList: true }); h.__sslObs = true; }
    });
  }

  function boot() {
    injectStyles();
    hookSettings();
    hookPlay2();
    observe();
    render();
    setInterval(function () { hookSettings(); hookPlay2(); observe(); syncButtons(); if (S.on && (!cycle || !cycle.isConnected)) render(); liveGuard(); }, 250);
    window.addEventListener('resize', queue);
    document.addEventListener('scroll', function () { if (S.on) queue(); }, { capture: true, passive: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.sparkSongLoopRegionV1 = {
    version: '1.0.0',
    get: function () { var R = region(); return { on: S.on, startBar: S.a, endBar: S.b, loopStartBeat: R.start, loopEndBeat: R.end }; },
    setOn: setOn,
    setRegion: function (a, b) { setRegion(a, b); },
    toggle: toggle
  };
})();
