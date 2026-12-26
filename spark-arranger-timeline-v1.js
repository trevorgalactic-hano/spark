/* =============================================================================
   SPARK ARRANGER TIMELINE v1.0.0 · Dec 25, 2026 (HB-85)
   Trevor's requests:
   - [t515u] The Arranger keeps opening more sections as you scroll, so the song
     can get longer (auto-expand lives in spark-arranger-grid-v1.js; this module
     keeps it wired and exposes it).
   - [t516u] Drag a looped section bigger: Loop on the clip options bar turns the
     clip into a loop; dragging its right edge extends the looped length.
   - [t517u] The floating clip options bar (Edit MIDI | Duplicate | Loop | Delete)
     opens on double-click / double-tap and closes when you click or tap back on
     the track, on another track, on the clip, or press Escape.
   - [t518u] Drag to shorten / trim a section without moving the MIDI.
   Zero tracking, professional UI, prefers-reduced-motion respected.
   ============================================================================== */
(function () {
  'use strict';
  if (window.sparkArrangerTimelineV1) return;

  var open = false;
  var openedAt = 0;
  var openClipId = null;

  function AG() { return window.sparkArrangerGridV1 || null; }
  function SD() { return window.galaSparkDeepSpace || null; }

  function bar() { return document.getElementById('sp2RegionBar');
  }

  function findRowByKey(k) {
    var sd = SD();
    if (!sd || !sd.rows) return null;
    var rs = sd.rows();
    for (var i = 0; i < rs.length; i++) if (sd.rowKey(rs[i]) === k) return rs[i];
    return null;
  }

  function place() {
    /* rgPlace runs on a 300 ms interval; trigger a reposition by dispatching resize */
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }

  function openOptionsForClipEl(c) {
    if (!c) return false;
    var rk = c.getAttribute('data-row');
    var cid = c.getAttribute('data-clip-id');
    var ag = AG();
    var r = findRowByKey(rk);
    if (!ag || !r) return false;
    try {
      ag.selectLayer(rk, { keepClip: true, silent: true });
      var sd = SD();
      var clip = null;
      var list = ag.ensureClips(r) || [];
      for (var i = 0; i < list.length; i++) if (list[i].id === cid) clip = list[i];
      if (!clip) return false;
      var st = ag.getState();
      if (st.selectedClipId !== cid) {
        /* selectLayer keeps an existing clip only if it belongs to the row; force it */
        ag.selectLayer(rk, { clearClip: true, silent: true });
      }
      /* Make sure the grid's selected clip is this clip */
      if (sd) {
        sd.selectedRowKey = rk;
        sd.sel = {
          rowKey: rk,
          clipId: cid,
          a: Math.round(clip.startBeat * 4 * 1000) / 1000,
          b: Math.round((clip.startBeat + clip.durationBeats) * 4 * 1000) / 1000
        };
      }
      forceSelect(rk, cid);
    } catch (e) { return false; }
    open = true;
    openedAt = Date.now();
    openClipId = cid;
    var b = bar();
    if (b) b.hidden = false;
    place();
    return true;
  }

  /* The grid keeps its selected clip private; selecting via a synthetic pointerdown on the
     clip body would start a drag, so instead use the public API when available. */
  function forceSelect(rk, cid) {
    var ag = AG();
    if (ag && typeof ag.selectClip === 'function') {
      try { ag.selectClip(rk, cid); } catch (e) {}
    }
  }

  function closeOptions() {
    if (!open) {
      var b0 = bar();
      if (b0 && !b0.hidden) b0.hidden = true;
      return;
    }
    open = false;
    openClipId = null;
    var b = bar();
    if (b) b.hidden = true;
    place();
  }

  function closeTrackActions() {
    var td = window.sparkTrackDeleteV1;
    try { if (td && td.isOpen && td.isOpen() && typeof td.close === 'function') td.close(); } catch (e) {}
  }

  window.sparkArrangerTimelineV1 = {
    version: '1.0.0',
    isOptionsOpen: function () { return open; },
    openOptionsForClipEl: openOptionsForClipEl,
    closeOptions: closeOptions,
    getOpenClipId: function () { return openClipId; }
  };

  function inArranger(t) {
    return !!(t && t.closest && t.closest('#sdArr, #sdView'));
  }

  /* Close on click / tap back on the track. Use click so the double-click that opens the
     bar (its second click fires before dblclick) does not immediately close it: ignore
     clicks within a short window after opening. */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sp2RegionBar')) return;
    if (!open) return;
    if (Date.now() - openedAt < 500) return;
    if (inArranger(t) || t.closest('#sdHeads, .lane, .clip')) closeOptions();
    else if (!t.closest('#smeRoot, #spkClipMenu')) closeOptions();
  }, false);

  /* Touch taps do not always produce click on elements with touch-action none quickly;
     pointerup on the arranger also dismisses (after the guard window). */
  document.addEventListener('pointerup', function (e) {
    if (!open) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sp2RegionBar')) return;
    if (Date.now() - openedAt < 500) return;
    if (inArranger(t)) closeOptions();
  }, false);

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) closeOptions();
  }, true);

  /* Keep the Loop button state fresh */
  var style = document.createElement('style');
  style.id = 'satStyles';
  style.textContent = '#sp2RegionBar [data-rg="loop"][aria-pressed="true"]{background:rgba(255,209,102,.22);border-color:#FFD166;color:#FFE3A1}';
  document.head.appendChild(style);
})();
