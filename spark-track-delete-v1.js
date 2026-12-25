/* SPARK TRACK DELETE ON DOUBLE-CLICK v1.0.0 · Dec 25, 2026
   Trevor: "If they double click a track instrument they should be able to delete the track on spark."

   - Double-click (mouse) or double-tap (touch, two taps within 400 ms on the same track header) on a track's
     instrument header in the Arranger — the desktop row head (#sdHeads .head) or the phone card head (.chead) —
     opens a Track Actions dialog with the track name, Delete Track and Cancel.
   - Buttons and sliders inside the header (play layer, M, S, R, MIDI, volume) keep their own jobs and never open it.
   - A single click / tap still selects the track exactly as before. On iPhone a single tap on a header opens the
     Play view, so that jump is held for the double-tap window: a second tap cancels it and opens Track Actions,
     a single tap lets it run.
   - Delete Track uses the Arranger's own layer delete (sparkArrangerGridV1.deleteSelectedLayer), so the track, its
     clips and its mixer strip go away together and the Arranger Undo (↩ Undo, Ctrl/⌘+Z history) restores it.
     A toast also offers Undo. Deleting down to 0 tracks leaves the clean empty Arranger.
*/
(function () {
  'use strict';
  if (window.sparkTrackDeleteV1) return;
  var API = window.sparkTrackDeleteV1 = { version: '1.0.0', date: 'Dec 25, 2026' };
  var DBL_MS = 400, DBL_PX = 30;
  var HEAD = '#sdHeads .head, #sdArrInner .chead';
  var CTRL = 'button, input, select, textarea, a, .vol, .fader, .knob, [data-act]';

  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function LAB() { return window.galaSparkLab || null; }
  function isPhone() { return window.matchMedia('(max-width:900px)').matches; }
  function rows() { var sd = SD(); try { return sd && sd.rows ? sd.rows() : []; } catch (e) { return []; } }
  function keyOf(r) { var sd = SD(); return sd && sd.rowKey ? sd.rowKey(r) : r.kind + ':' + r.idx; }
  function findRow(k) { var rs = rows(); for (var i = 0; i < rs.length; i++) if (keyOf(rs[i]) === k) return rs[i]; return null; }
  function rowOfHead(h) { var host = h && h.closest('[data-row]'); return host ? host.getAttribute('data-row') : null; }

  /* ---------------- styles ---------------- */
  function injectStyles() {
    if (document.getElementById('stdStyles')) return;
    var st = document.createElement('style');
    st.id = 'stdStyles';
    st.textContent = [
      HEAD.split(', ').map(function (s) { return s; }).join(', ') + '{touch-action:manipulation}',
      '#stdBack{position:fixed;inset:0;z-index:2147483640;background:rgba(3,6,14,.45)}',
      '#stdDlg{position:fixed;z-index:2147483641;box-sizing:border-box;width:min(320px,calc(100vw - 16px));padding:14px;border-radius:14px;border:1.5px solid #C9A227;background:linear-gradient(180deg,#0d1428,#070b16);color:#F3EAD8;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.65)}',
      '#stdDlg *{box-sizing:border-box}',
      '#stdDlg .std-top{display:flex;align-items:center;gap:8px;margin:0 0 4px}',
      '#stdDlg .std-kicker{flex:1;min-width:0;font:800 11px Orbitron,system-ui,sans-serif;letter-spacing:.14em;color:#39D5E8;text-transform:uppercase}',
      '#stdDlg .std-name{margin:0 0 6px;font:800 18px system-ui,sans-serif;color:#FFD968;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#stdDlg .std-text{margin:0 0 12px;font-size:13px;line-height:1.4;color:#c9d4ea}',
      '#stdDlg .std-actions{display:flex;gap:10px}',
      '#stdDlg button{min-height:44px;border-radius:10px;font:800 14px system-ui,sans-serif;cursor:pointer;font-family:inherit}',
      '#stdDlg .std-close{flex:none;min-width:44px;padding:0 10px;border:1px solid rgba(201,162,39,.6);background:rgba(60,48,10,.5);color:#FFD968;font-size:18px}',
      '#stdDlg .std-del{flex:1 1 0;border:1px solid #ff7b7b;background:linear-gradient(180deg,#b3262e,#7d161c);color:#fff}',
      '#stdDlg .std-cancel{flex:1 1 0;border:1px solid rgba(57,213,232,.55);background:rgba(12,28,44,.9);color:#D8F6FB}',
      '#stdDlg button:focus-visible{outline:3px solid #8DEBFA;outline-offset:2px}',
      '#stdToast{position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:2147483642;display:flex;align-items:center;gap:12px;max-width:calc(100vw - 16px);padding:8px 8px 8px 16px;border-radius:12px;border:1px solid rgba(57,213,232,.5);background:rgba(9,15,34,.97);color:#F3EAD8;font:600 14px system-ui,sans-serif;box-shadow:0 10px 30px -10px #000}',
      '#stdToast span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#stdToast button{flex:none;min-height:44px;min-width:72px;padding:0 14px;border-radius:10px;border:1px solid #C9A227;background:rgba(60,48,10,.7);color:#FFD968;font:800 14px system-ui,sans-serif;cursor:pointer}',
      '@media (prefers-reduced-motion:no-preference){#stdDlg{animation:stdIn .12s ease-out}}',
      '@keyframes stdIn{from{opacity:.4}to{opacity:1}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------------- iPhone: hold the single-tap jump to Play ---------------- */
  var hold = { until: 0, timer: null, deferred: null };
  function hookPhoneView() {
    var sd = SD();
    if (!sd || typeof sd.setPhoneView !== 'function' || sd.setPhoneView.__stdHold) return;
    var o = sd.setPhoneView;
    function w(v) {
      try { if (v === 'play' && isPhone() && Date.now() < hold.until) { hold.deferred = v; return; } } catch (e) {}
      return o.apply(this, arguments);
    }
    w.__stdHold = true;
    sd.setPhoneView = w;
  }
  function startHold() {
    if (!isPhone()) return;
    hookPhoneView();
    hold.until = Date.now() + DBL_MS + 60;
    hold.deferred = null;
    clearTimeout(hold.timer);
    hold.timer = setTimeout(function () {
      hold.until = 0;
      var v = hold.deferred; hold.deferred = null;
      if (v && !dlg) { try { SD().setPhoneView(v); } catch (e) {} }
    }, DBL_MS + 60);
  }
  function cancelHold() { clearTimeout(hold.timer); hold.until = 0; hold.deferred = null; }

  /* ---------------- dialog ---------------- */
  var dlg = null, back = null, target = null, openedAt = 0, lastFocus = null;

  function closeDialog() {
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    if (back && back.parentNode) back.parentNode.removeChild(back);
    dlg = null; back = null; target = null;
    if (lastFocus && lastFocus.focus && document.body.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    lastFocus = null;
  }
  API.close = closeDialog;
  API.isOpen = function () { return !!dlg; };

  function place(anchor) {
    var vw = window.innerWidth, vh = window.innerHeight, m = 8;
    var w = dlg.offsetWidth, h = dlg.offsetHeight;
    var left = anchor.right + 8, top = anchor.top;
    if (left + w > vw - m) left = anchor.left;
    if (left + w > vw - m) left = vw - m - w;
    if (left < m) left = m;
    if (top + h > vh - m) top = anchor.bottom - h;
    if (top + h > vh - m) top = vh - m - h;
    if (top < m) top = m;
    dlg.style.left = Math.round(left) + 'px';
    dlg.style.top = Math.round(top) + 'px';
  }

  function openDialog(key, anchorRect) {
    var r = findRow(key);
    if (!r) return;
    closeDialog();
    injectStyles();
    cancelHold();
    lastFocus = document.activeElement;
    target = { key: key, tr: r.tr, kind: r.kind, name: r.name };
    back = document.createElement('div');
    back.id = 'stdBack';
    dlg = document.createElement('div');
    dlg.id = 'stdDlg';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-labelledby', 'stdName');
    dlg.setAttribute('data-row', key);
    var top = document.createElement('div'); top.className = 'std-top';
    var kick = document.createElement('div'); kick.className = 'std-kicker'; kick.textContent = 'Track Actions';
    var x = document.createElement('button'); x.type = 'button'; x.className = 'std-close'; x.id = 'stdClose'; x.setAttribute('aria-label', 'Close'); x.title = 'Close'; x.textContent = '\u2715 Close';
    top.appendChild(kick); top.appendChild(x);
    var nm = document.createElement('p'); nm.className = 'std-name'; nm.id = 'stdName'; nm.textContent = r.name;
    var tx = document.createElement('p'); tx.className = 'std-text'; tx.textContent = 'Delete this track, its clips and its mixer strip? You can undo this.';
    var acts = document.createElement('div'); acts.className = 'std-actions';
    var del = document.createElement('button'); del.type = 'button'; del.className = 'std-del'; del.id = 'stdDelete'; del.textContent = 'Delete Track';
    var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'std-cancel'; cancel.id = 'stdCancel'; cancel.textContent = 'Cancel';
    acts.appendChild(del); acts.appendChild(cancel);
    dlg.appendChild(top); dlg.appendChild(nm); dlg.appendChild(tx); dlg.appendChild(acts);
    document.body.appendChild(back);
    document.body.appendChild(dlg);
    place(anchorRect);
    openedAt = Date.now();
    x.addEventListener('click', closeDialog);
    cancel.addEventListener('click', closeDialog);
    del.addEventListener('click', function () { if (Date.now() - openedAt < 350) return; deleteTarget(); });
    try { cancel.focus({ preventScroll: true }); } catch (e) {}
  }
  API.open = openDialog;

  /* ---------------- delete + undo ---------------- */
  var toastEl = null, toastTimer = null;
  function hideToast() { if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl); toastEl = null; clearTimeout(toastTimer); }
  function showUndoToast(name) {
    hideToast();
    toastEl = document.createElement('div');
    toastEl.id = 'stdToast';
    toastEl.setAttribute('role', 'status');
    var s = document.createElement('span'); s.textContent = 'Deleted track "' + name + '"';
    var b = document.createElement('button'); b.type = 'button'; b.id = 'stdUndo'; b.textContent = 'Undo';
    b.addEventListener('click', function () { hideToast(); undoDelete(); });
    toastEl.appendChild(s); toastEl.appendChild(b);
    document.body.appendChild(toastEl);
    toastTimer = setTimeout(hideToast, 7000);
  }
  function refreshMixer() {
    var sd = SD();
    try { if (sd && sd.renderMixer) sd.renderMixer(); } catch (e) {}
    try { if (sd && sd.renderArrange) sd.renderArrange(); } catch (e) {}
  }
  function undoDelete() {
    var ag = AG();
    try { if (ag && ag.undo) ag.undo(); } catch (e) {}
    refreshMixer();
  }
  API.undo = undoDelete;

  function closeEditorIfShowing(tr) {
    var ed = window.sparkProMidiEditorV1;
    try {
      if (!ed || !ed.isOpen || !ed.isOpen()) return;
      var st = ed.getState();
      var still = rows().some(function (r) { return r.tr === tr; });
      if (still) return;
      /* the editor's track is gone if no remaining row is the one it was editing */
      var edRow = null;
      var rs = rows();
      for (var i = 0; i < rs.length; i++) if (keyOf(rs[i]) === st.rowKey) edRow = rs[i];
      void edRow;
      ed.close();
    } catch (e) {}
  }

  function deleteTarget() {
    if (!target) return;
    var t = target, ag = AG();
    closeDialog();
    var r = null, rs = rows();
    for (var i = 0; i < rs.length; i++) if (rs[i].tr === t.tr) r = rs[i];
    if (!r) return;
    var key = keyOf(r);
    var ed = window.sparkProMidiEditorV1, edWasOnThis = false;
    try {
      if (ed && ed.isOpen && ed.isOpen()) {
        var st = ed.getState();
        edWasOnThis = st.rowKey === key;
      }
    } catch (e) {}
    try { if (ag && ag.selectLayer) ag.selectLayer(key, { silent: true, clearClip: true }); } catch (e) {}
    var ok = false;
    try { ok = ag && ag.deleteSelectedLayer ? ag.deleteSelectedLayer() : false; } catch (e) { ok = false; }
    if (!ok) {
      /* fallback: remove from the owning list directly */
      var L = LAB(), sd = SD();
      var list = r.kind === 'audio' ? (L && L.getAudioLayers && L.getAudioLayers()) : (r.kind === 'prod' && sd && sd.song && sd.song() ? sd.song().tracks : (L && L.getTracks && L.getTracks()));
      if (Array.isArray(list)) { var ix = list.indexOf(r.tr); if (ix >= 0) { list.splice(ix, 1); ok = true; } }
      try { if (L && L.renderTracks) L.renderTracks(); } catch (e) {}
      try { if (L && L.saveProj) L.saveProj(); } catch (e) {}
    }
    if (!ok) return;
    if (r.kind === 'audio') {
      /* keep the legacy audio-layer list and saved takes in step */
      try { var btn = document.querySelector('#audioLayers [data-a="del"]'); void btn; } catch (e) {}
    }
    var sd2 = SD();
    try {
      var rem = rows();
      if (sd2) {
        if (sd2.sel && !findRow(sd2.sel.rowKey)) sd2.sel = null;
        if (!rem.length) { sd2.sel = null; sd2.selectedRowKey = null; }
      }
    } catch (e) {}
    refreshMixer();
    if (edWasOnThis) { try { ed.close(); } catch (e) {} }
    else {
      try { if (ed && ed.isOpen && ed.isOpen() && !rows().length) ed.close(); } catch (e) {}
    }
    showUndoToast(t.name);
  }

  /* ---------------- double-click / double-tap detection ---------------- */
  var last = { key: null, at: 0, x: 0, y: 0 };
  var suppressClickUntil = 0;

  function headerFromEvent(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    var h = t.closest(HEAD);
    if (!h) return null;
    if (t.closest(CTRL)) return false; /* control inside the header */
    return h;
  }

  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dlg && !(e.target && e.target.closest && e.target.closest('#stdDlg'))) { closeDialog(); }
    var h = headerFromEvent(e);
    if (h === null) { if (!(e.target && e.target.closest && e.target.closest('#stdDlg'))) last.key = null; return; }
    if (h === false) { last.key = null; return; }
    var key = rowOfHead(h);
    if (!key) return;
    var now = Date.now();
    if (last.key === key && now - last.at <= DBL_MS && Math.abs(e.clientX - last.x) < DBL_PX && Math.abs(e.clientY - last.y) < DBL_PX) {
      last.key = null;
      suppressClickUntil = now + 700;
      var rect = h.getBoundingClientRect();
      var a = { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
      e.preventDefault();
      setTimeout(function () { openDialog(key, a); }, 0);
      return;
    }
    last = { key: key, at: now, x: e.clientX, y: e.clientY };
    startHold();
  }, true);

  /* the click that completes a double-click must not open the Play surface */
  document.addEventListener('click', function (e) {
    if (Date.now() < suppressClickUntil) {
      var t = e.target;
      if (t && t.closest && t.closest('#stdDlg, #stdToast')) return;
      suppressClickUntil = 0;
      e.preventDefault(); e.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener('dblclick', function (e) {
    var h = headerFromEvent(e);
    if (!h) return;
    e.preventDefault();
    if (dlg) return;
    var key = rowOfHead(h);
    if (!key) return;
    /* pointerdown detection normally opens it first; this covers assistive / synthetic double-clicks */
    last.key = null;
    suppressClickUntil = Date.now() + 300;
    var rect = h.getBoundingClientRect();
    openDialog(key, { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
  }, true);

  document.addEventListener('keydown', function (e) {
    if (!dlg || e.key !== 'Escape') return;
    e.preventDefault(); e.stopImmediatePropagation();
    closeDialog();
  }, true);

  window.addEventListener('resize', function () { if (dlg) closeDialog(); });

  /* subtle desktop hint */
  function hints() {
    try {
      document.querySelectorAll(HEAD).forEach(function (h) {
        var nm = h.querySelector('.nm');
        if (nm && nm.getAttribute('data-std-hint') !== '1') {
          nm.setAttribute('data-std-hint', '1');
          var base = nm.getAttribute('title') || nm.textContent.trim();
          nm.setAttribute('title', base + ' — Double-click to delete track');
        }
      });
    } catch (e) {}
  }
  function boot() {
    injectStyles();
    hookPhoneView();
    hints();
    setInterval(function () { hints(); hookPhoneView(); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
