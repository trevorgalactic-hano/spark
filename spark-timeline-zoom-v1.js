/* ============================================================================
   SPARK ARRANGER TIMELINE WIDTH ZOOM v1.0.0 · Dec 26, 2026 · HB-111
   Smooth horizontal Arranger timeline zoom (visual width only).
   - Changes only the view scale (SD.ppb, px per bar). MIDI clips, notes, loops
     and automation breakpoints keep their exact musical timing and duration.
   - Range: ~20 px/bar (song overview) .. 320 px/bar (detailed editing);
     100% = the existing comfortable bar width (desktop 72, iPhone 120).
   - Controls: − / readout pill (click = reset 100%) / + / Fit, placed at the
     front of the Arranger toolbar (desktop #sdTools, iPhone #sdgPhoneBar).
   - Ctrl/Cmd + wheel & trackpad pinch over the timeline, Ctrl/Cmd + = / − / 0.
   - Keeps the focal point (pointer, playhead, or viewport centre) anchored.
   Zero tracking, 44px touch targets, prefers-reduced-motion respected.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkTimelineZoomV1) return;

  var MIN_BAR_PX = 20;
  var MAX_BAR_PX = 320;
  var STEP = 1.25;
  var VERSION = '1.0.0';

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace; }
  function isPhone() {
    var sd = SD();
    if (sd && typeof sd.isPhone === 'function') { try { return !!sd.isPhone(); } catch (e) {} }
    return window.innerWidth <= 900 || document.body.classList.contains('sp2-mobile');
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function currentPpb() {
    var sd = SD();
    return (sd && sd.ppb) ? sd.ppb : (isPhone() ? 120 : 72);
  }

  var basePpb = 0;          /* px per bar at 100% */
  var lastSetPpb = 0;

  function beatsPerBar() {
    try {
      var ag = window.sparkArrangerGridV1;
      if (ag && typeof ag.getMeter === 'function') { var m = ag.getMeter(); if (m && m.beatsPerBar) return m.beatsPerBar; }
    } catch (e) {}
    var sd = SD();
    if (sd && sd.meter && sd.meter.beatsPerBar) return sd.meter.beatsPerBar;
    return 4;
  }

  function captureBase() {
    if (basePpb) return basePpb;
    var sd = SD();
    if (!sd || !sd.ppb) return 0;
    basePpb = sd.ppb;
    lastSetPpb = sd.ppb;
    return basePpb;
  }

  function minPpb() { return Math.min(MIN_BAR_PX, (basePpb || MIN_BAR_PX) * 0.25); }
  function maxPpb() { return Math.max(MAX_BAR_PX, (basePpb || 0) * 4); }

  /* ---------- scroll container & geometry ---------- */
  function scroller() {
    var arr = $('sdArr');
    if (arr && /(auto|scroll)/.test(getComputedStyle(arr).overflowX) && arr.clientWidth > 0) return arr;
    var ls = $('sdLanesScroll');
    if (ls && ls.clientWidth > 0) return ls;
    return arr || ls;
  }

  /* Width of the visible timeline area (right of the sticky track-header column). */
  function visibleTimelineWidth() {
    var rs = $('sdRulerScroll');
    if (rs && rs.clientWidth > 0 && rs.getClientRects().length) {
      var rr = rs.getBoundingClientRect();
      var sc0 = scroller();
      var right = Math.min(rr.right, window.innerWidth, sc0 ? sc0.getBoundingClientRect().right : window.innerWidth);
      var left = Math.max(rr.left, 0);
      var heads = document.querySelectorAll('#sdArr .chead, #sdArr .head');
      for (var i = 0; i < heads.length; i++) {
        if (!heads[i].getClientRects().length) continue;
        var hr = heads[i].getBoundingClientRect();
        if (hr.right > left && hr.left < right && hr.right < right) left = hr.right;
      }
      if (right - left > 40) return right - left;
    }
    var sc = scroller(), ru = $('sdRuler');
    if (!sc) return 0;
    var off = (ru && sc) ? Math.max(0, ru.getBoundingClientRect().left - sc.getBoundingClientRect().left + sc.scrollLeft) : 0;
    off = Math.max(0, off - sc.scrollLeft);
    return Math.max(40, sc.clientWidth - off);
  }

  function playheadBeat() {
    var sd = SD();
    if (!sd) return 0;
    var ag = window.sparkArrangerGridV1;
    try {
      if (ag && typeof ag.getState === 'function') {
        var st = ag.getState();
        if (st) return st.playing ? (st.playBeat || 0) : (st.cursorBeat || 0);
      }
    } catch (e) {}
    return (sd.cursor || 0) / 4;
  }

  /* Choose focal clientX: explicit pointer, else playhead if visible, else viewport centre. */
  function focalClientX(pointerX) {
    var sc = scroller(), ru = $('sdRuler');
    if (!sc || !ru) return null;
    var sr = sc.getBoundingClientRect();
    var rs = $('sdRulerScroll');
    var visL = (rs && rs.getClientRects().length) ? rs.getBoundingClientRect().left : sr.left;
    var visR = (rs && rs.getClientRects().length) ? Math.min(sr.right, rs.getBoundingClientRect().right) : sr.right;
    if (visR <= visL) visR = sr.right;
    if (typeof pointerX === 'number' && pointerX >= visL && pointerX <= visR) return pointerX;
    var ppbBeat = currentPpb() / beatsPerBar();
    var phX = ru.getBoundingClientRect().left + playheadBeat() * ppbBeat;
    if (phX >= visL && phX <= visR) return phX;
    return (visL + visR) / 2;
  }

  function anchorFor(pointerX) {
    var ru = $('sdRuler'), sc = scroller();
    if (!ru || !sc) return null;
    var fx = focalClientX(pointerX);
    if (fx == null) return null;
    var beat = (fx - ru.getBoundingClientRect().left) / (currentPpb() / beatsPerBar());
    return { fx: fx, beat: beat, scroll0: sc.scrollLeft };
  }

  function restoreAnchor(a) {
    if (!a) return;
    var ru = $('sdRuler'), sc = scroller();
    if (!ru || !sc) return;
    var want = a.beat * (currentPpb() / beatsPerBar());
    var have = a.fx - ru.getBoundingClientRect().left;
    var delta = want - have; /* scroll right when the anchored beat moved right */
    if (Math.abs(delta) > 0.5) sc.scrollLeft = Math.max(0, sc.scrollLeft + delta);
    var rs = $('sdRulerScroll');
    if (rs && rs !== sc && $('sdLanesScroll') === sc) rs.scrollLeft = sc.scrollLeft;
  }

  /* ---------- core ---------- */
  function rerender() {
    var sd = SD();
    if (!sd) return;
    try { if (typeof sd.renderArrange === 'function') sd.renderArrange(); } catch (e) {}
    try {
      if (typeof sd.movePlayhead === 'function') {
        var b = playheadBeat();
        sd.movePlayhead(b * 4);
      }
    } catch (e) {}
    /* Section Select positions the playhead with style.left; keep it on the same beat after a zoom */
    try {
      var ph = $('sdPlayhead');
      if (ph && ph.style.left !== '') {
        var pb = Math.max(0, (sd.cursor || 0) / 4);
        ph.style.left = (pb * (currentPpb() / beatsPerBar())).toFixed(2) + 'px';
      }
      var phd = $('sdPhead');
      if (phd && phd.style.left !== '') {
        var pb2 = Math.max(0, (sd.cursor || 0) / 4);
        phd.style.left = (pb2 * (currentPpb() / beatsPerBar()) - 8).toFixed(2) + 'px';
      }
    } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('spark-timeline-zoom', { detail: { zoom: getZoom(), barWidth: currentPpb() } })); } catch (e) {}
  }

  function setPpb(ppb, pointerX, opts) {
    var sd = SD();
    if (!sd) return getZoom();
    captureBase();
    ppb = clamp(ppb, minPpb(), maxPpb());
    ppb = Math.round(ppb * 100) / 100;
    if (Math.abs(ppb - currentPpb()) < 0.01) { updateUI(); return getZoom(); }
    var anchor = (opts && opts.keepScroll) ? null : anchorFor(pointerX);
    sd.ppb = ppb;
    lastSetPpb = ppb;
    rerender();
    restoreAnchor(anchor);
    updateUI();
    return getZoom();
  }

  function getZoom() {
    captureBase();
    return basePpb ? currentPpb() / basePpb : 1;
  }
  function getBarWidth() { return currentPpb(); }
  function setZoom(z, pointerX) {
    captureBase();
    z = +z;
    if (!isFinite(z) || z <= 0) return getZoom();
    if (z > 10) z = z / 100; /* allow setZoom(200) to mean 200% */
    return setPpb(basePpb * z, pointerX);
  }
  function zoomIn(pointerX) { return setPpb(currentPpb() * STEP, pointerX); }
  function zoomOut(pointerX) { return setPpb(currentPpb() / STEP, pointerX); }
  function resetZoom() { captureBase(); return setPpb(basePpb); }

  function songEndBeat() {
    var sd = SD();
    var end = 0;
    try {
      var ag = window.sparkArrangerGridV1;
      sd.rows().forEach(function (r) {
        var clips = (ag && ag.ensureClips) ? ag.ensureClips(r) : (r.tr.sdClips || []);
        (clips || []).forEach(function (c) { end = Math.max(end, (c.startBeat || 0) + (c.durationBeats || 0)); });
      });
    } catch (e) {}
    return end;
  }

  function fitSong() {
    captureBase();
    var bpb = beatsPerBar();
    var endBeat = songEndBeat();
    var bars = Math.max(4, Math.ceil(endBeat / bpb - 1e-6));
    if (!endBeat) {
      try { bars = Math.max(4, SD().totalBars ? SD().totalBars() : 32); } catch (e) { bars = 32; }
    }
    var w = visibleTimelineWidth();
    var target = (w - 8) / (bars + 0.25);
    var sd = SD();
    if (!sd) return getZoom();
    var anchor = null;
    sd.ppb = clamp(Math.round(target * 100) / 100, minPpb(), maxPpb());
    lastSetPpb = sd.ppb;
    rerender();
    var sc = scroller();
    if (sc) { sc.scrollLeft = 0; var rs = $('sdRulerScroll'); if (rs) rs.scrollLeft = 0; }
    void anchor;
    updateUI();
    return getZoom();
  }

  /* ---------- UI ---------- */
  function css() {
    if ($('stzStyle')) return;
    var st = document.createElement('style');
    st.id = 'stzStyle';
    st.textContent = [
      '.stz-group{display:inline-flex;align-items:center;gap:4px;flex:none;padding:0 2px}',
      '.stz-btn{min-width:44px;min-height:44px;height:44px;padding:0 8px;border-radius:8px;font:700 18px/1 system-ui,-apple-system,"Segoe UI",sans-serif;',
      '  color:var(--text,#eef4ff);background:rgba(18,28,56,.85);border:1px solid var(--edge-soft,rgba(140,170,255,.32));cursor:pointer;',
      '  display:inline-flex;align-items:center;justify-content:center;flex:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
      '.stz-btn:hover{border-color:rgba(212,175,55,.7)}',
      '.stz-btn:focus-visible,.stz-pill:focus-visible,.stz-fit:focus-visible{outline:2px solid #d4af37;outline-offset:2px}',
      '.stz-pill{min-width:58px;min-height:44px;height:44px;padding:0 8px;border-radius:999px;font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;',
      '  color:#f6e7b0;background:rgba(212,175,55,.14);border:1px solid rgba(212,175,55,.55);cursor:pointer;flex:none;',
      '  display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;touch-action:manipulation}',
      '.stz-fit{min-width:44px;min-height:44px;height:44px;padding:0 10px;border-radius:8px;font:700 12px/1 system-ui,-apple-system,"Segoe UI",sans-serif;',
      '  color:var(--text,#eef4ff);background:rgba(18,28,56,.85);border:1px solid var(--edge-soft,rgba(140,170,255,.32));cursor:pointer;flex:none;',
      '  display:inline-flex;align-items:center;justify-content:center;touch-action:manipulation}',
      '.stz-slider{width:84px;min-height:44px;height:44px;accent-color:#d4af37;flex:none;margin:0 2px;cursor:pointer}',
      '@media (max-width:900px){.stz-slider{display:none}.stz-group{gap:3px}}',
      '@media (prefers-reduced-motion:reduce){.stz-btn,.stz-pill,.stz-fit{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function groupHTML(suffix) {
    return '<div class="stz-group" id="stzGroup' + suffix + '" role="group" aria-label="Arranger timeline width zoom">' +
      '<button type="button" class="stz-btn" id="stzOut' + suffix + '" aria-label="Zoom out timeline width" title="Zoom out (Ctrl/Cmd + −)">−</button>' +
      '<button type="button" class="stz-pill" id="stzRead' + suffix + '" aria-label="Timeline zoom 100%. Click to reset to 100%" title="Timeline width zoom — click to reset to 100%">100%</button>' +
      '<button type="button" class="stz-btn" id="stzIn' + suffix + '" aria-label="Zoom in timeline width" title="Zoom in (Ctrl/Cmd + =)">+</button>' +
      '<button type="button" class="stz-fit" id="stzFit' + suffix + '" aria-label="Fit whole song in view" title="Fit song">Fit</button>' +
      (suffix ? '' : '<input type="range" class="stz-slider" id="stzSlider" min="0" max="1000" value="500" aria-label="Timeline width zoom slider" title="Timeline width zoom">') +
      '</div>';
  }

  function mount() {
    css();
    var tools = $('sdTools');
    if (tools && !$('stzGroup')) {
      var d = document.createElement('div');
      d.innerHTML = groupHTML('');
      var g = d.firstChild;
      tools.insertBefore(g, tools.firstChild);
      wire(g, '');
    }
    /* Other modules reorder toolbar children after boot: keep the group pinned at the front */
    var g0 = $('stzGroup');
    if (tools && g0 && g0.parentNode === tools && tools.firstChild !== g0) tools.insertBefore(g0, tools.firstChild);
    var pb = $('sdgPhoneBar');
    if (pb && !$('stzGroupP')) {
      var d2 = document.createElement('div');
      d2.innerHTML = groupHTML('P');
      var g2 = d2.firstChild;
      pb.insertBefore(g2, pb.firstChild);
      wire(g2, 'P');
    }
    var gp = $('stzGroupP');
    if (pb && gp && gp.parentNode === pb && pb.firstChild !== gp) pb.insertBefore(gp, pb.firstChild);
    /* Keep the legacy off-screen zoom buttons consistent with the new range */
    ['sdgZoomOut', 'sdgZoomOutP', 'sdgZoomIn', 'sdgZoomInP'].forEach(function (id) {
      var b = $(id);
      if (!b || b.__stz) return;
      b.__stz = true;
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (/Out/.test(id)) zoomOut(); else zoomIn();
      }, true);
    });
  }

  function sliderToPpb(v) {
    /* logarithmic slider: 0 -> min, 1000 -> max, position of 100% kept natural */
    var lo = Math.log(minPpb()), hi = Math.log(maxPpb());
    return Math.exp(lo + (hi - lo) * (v / 1000));
  }
  function ppbToSlider(p) {
    var lo = Math.log(minPpb()), hi = Math.log(maxPpb());
    return Math.round(clamp((Math.log(p) - lo) / (hi - lo), 0, 1) * 1000);
  }

  function wire(g, suffix) {
    var out = $('stzOut' + suffix), inn = $('stzIn' + suffix), pill = $('stzRead' + suffix), fit = $('stzFit' + suffix);
    if (out) out.addEventListener('click', function () { zoomOut(); });
    if (inn) inn.addEventListener('click', function () { zoomIn(); });
    if (pill) pill.addEventListener('click', function () { resetZoom(); });
    if (fit) fit.addEventListener('click', function () { fitSong(); });
    var sl = $('stzSlider');
    if (sl && !suffix) sl.addEventListener('input', function () { setPpb(sliderToPpb(+sl.value)); });
  }

  function pct() { return Math.round(getZoom() * 100); }

  function updateUI() {
    if (!basePpb) return;
    var p = pct();
    ['', 'P'].forEach(function (s) {
      var pill = $('stzRead' + s);
      if (pill) {
        var t = p + '%';
        if (pill.textContent !== t) pill.textContent = t;
        pill.setAttribute('aria-label', 'Timeline zoom ' + t + '. Click to reset to 100%');
      }
      var o = $('stzOut' + s), i = $('stzIn' + s);
      if (o) o.disabled = currentPpb() <= minPpb() + 0.01;
      if (i) i.disabled = currentPpb() >= maxPpb() - 0.01;
    });
    var sl = $('stzSlider');
    if (sl && document.activeElement !== sl) sl.value = String(ppbToSlider(currentPpb()));
    else if (sl && !sl.__stzDrag) sl.value = String(ppbToSlider(currentPpb()));
  }

  /* ---------- wheel / pinch ---------- */
  function overTimeline(t) {
    if (!t || !t.closest) return false;
    if (t.closest('#sdTools, #sdgPhoneBar, #sdHeads, #sdHeadsScroll, #sdRulerHead')) return false;
    return !!t.closest('#sdLanesScroll, #sdRulerScroll, #sdArr, #sdLanes');
  }

  function onWheel(e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (!overTimeline(e.target)) return;
    e.preventDefault();
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    if (!dy) return;
    /* smooth: exponential in delta, pinch deltas are small */
    var factor = Math.exp(-dy * (e.ctrlKey && !e.metaKey ? 0.01 : 0.004));
    factor = clamp(factor, 0.5, 2);
    setPpb(currentPpb() * factor, e.clientX);
  }

  /* Safari trackpad pinch */
  var gestureStart = 0, gesturePpb = 0;
  function onGestureStart(e) {
    if (!overTimeline(e.target)) return;
    e.preventDefault();
    gestureStart = e.scale || 1;
    gesturePpb = currentPpb();
    gestureX = e.clientX;
  }
  var gestureX = 0;
  function onGestureChange(e) {
    if (!gesturePpb) return;
    e.preventDefault();
    setPpb(gesturePpb * ((e.scale || 1) / gestureStart), typeof e.clientX === 'number' ? e.clientX : gestureX);
  }
  function onGestureEnd() { gesturePpb = 0; }

  /* ---------- keyboard ---------- */
  function editable(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toLowerCase();
    if (tag === 'input') {
      var type = (el.getAttribute('type') || 'text').toLowerCase();
      return !/^(range|checkbox|radio|button|submit|color)$/.test(type);
    }
    return tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
  }
  function arrangerVisible() {
    var app = $('sdApp') || $('sdArr');
    var arr = $('sdArr');
    return !!(arr && arr.getClientRects().length && app);
  }
  function onKey(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    var k = e.key;
    var code = e.code || '';
    var zoomInKey = k === '=' || k === '+' || code === 'Equal' || code === 'NumpadAdd';
    var zoomOutKey = k === '-' || k === '_' || code === 'Minus' || code === 'NumpadSubtract';
    var resetKey = (k === '0' || code === 'Digit0' || code === 'Numpad0') && !e.shiftKey;
    if (!zoomInKey && !zoomOutKey && !resetKey) return;
    if (editable(e.target) || editable(document.activeElement)) return;
    if (!arrangerVisible()) return;
    e.preventDefault();
    e.stopPropagation();
    if (resetKey) resetZoom();
    else if (zoomInKey) zoomIn();
    else zoomOut();
  }

  /* If something else changes ppb (legacy slider), just refresh the readout. */
  function watch() {
    setInterval(function () {
      mount();
      if (!basePpb) { captureBase(); updateUI(); return; }
      if (Math.abs(currentPpb() - lastSetPpb) > 0.01) { lastSetPpb = currentPpb(); updateUI(); }
    }, 500);
  }

  function boot() {
    mount();
    /* capture the default after all boot-time ppb adjustments have run */
    setTimeout(function () { captureBase(); updateUI(); }, 1200);
    window.addEventListener('wheel', onWheel, { passive: false, capture: true });
    window.addEventListener('gesturestart', onGestureStart, { passive: false });
    window.addEventListener('gesturechange', onGestureChange, { passive: false });
    window.addEventListener('gestureend', onGestureEnd, { passive: false });
    window.addEventListener('keydown', onKey, true);
    watch();
  }

  window.sparkTimelineZoomV1 = {
    version: VERSION,
    getZoom: getZoom,
    setZoom: function (z) { return setZoom(z); },
    zoomIn: function () { return zoomIn(); },
    zoomOut: function () { return zoomOut(); },
    resetZoom: resetZoom,
    fitSong: fitSong,
    getBarWidth: getBarWidth,
    getBaseBarWidth: function () { captureBase(); return basePpb; },
    getRange: function () { captureBase(); return { minBarPx: minPpb(), maxBarPx: maxPpb(), baseBarPx: basePpb }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
