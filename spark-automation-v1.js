/* ============================================================================
   SPARK TRACK AUTOMATION v1.0.0 · Dec 25, 2026
   Trevor's order: "Can you make a way to automate volume and other fx layers
   over the tracks with a pencil"
   - ✏️ Auto toggle in the Arranger toolbar (desktop #sdgDeskGroup + iPhone
     #sdgPhoneBar) and keyboard shortcut A (when not typing).
   - Per-track Automation parameter selector (Volume, Pan, Filter, Reverb,
     Delay, Drive), Pencil / Select tool, lane Enable / Bypass, Fade In,
     Fade Out, Clear.
   - SVG automation curve overlay drawn directly over each track's clips.
   - Pencil: tap = add breakpoint, drag = freehand curve (Douglas-Peucker
     thinning), tap an existing breakpoint = delete it, drag a breakpoint =
     move it (time + value) with a live readout.
   - Real-time modulation during playback through a transparent per-track
     insert (gain, stereo panner, low-pass filter, drive, delay send, reverb
     send) placed in front of the track's existing chain; offline WAV renders
     get the same curves scheduled on the audio timeline.
   - track.automation is stored on the track object, so it saves with the
     project / My Songs; edits join Spark's Undo history.
   Additive standalone module. Zero tracking.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkAutomationV1) return;

  var VERSION = '1.0.0';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var PARAMS = [
    { id: 'volume', label: 'Volume', short: 'Vol', color: '#FFD166' },
    { id: 'pan',    label: 'Pan',    short: 'Pan', color: '#4DD8FF' },
    { id: 'filter', label: 'Filter', short: 'Filt', color: '#B18CFF' },
    { id: 'reverb', label: 'Reverb', short: 'Rev', color: '#5CE1A6' },
    { id: 'delay',  label: 'Delay',  short: 'Dly', color: '#FF8A5C' },
    { id: 'drive',  label: 'Drive',  short: 'Drv', color: '#FF5C8A' }
  ];
  var PARAM_IDS = PARAMS.map(function (p) { return p.id; });
  function paramDef(id) { for (var i = 0; i < PARAMS.length; i++) if (PARAMS[i].id === id) return PARAMS[i]; return PARAMS[0]; }

  var UI = {
    on: false,
    tool: 'pencil',
    undo: [],
    redo: [],
    drawing: null,
    tip: null,
    lastApplied: {},
    wasPlaying: false,
    raf: 0,
    reduced: false
  };
  try { UI.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function LAB() { return window.galaSparkLab || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function BR() { return window.galaSparkAlbumBridgeV11 || null; }
  function isPhone() { return window.matchMedia('(max-width:900px)').matches; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function r4(x) { return Math.round(x * 10000) / 10000; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function rows() {
    var sd = SD();
    try { return (sd && typeof sd.rows === 'function') ? (sd.rows() || []) : []; } catch (e) { return []; }
  }
  function rowKey(r) {
    var sd = SD();
    try { return (sd && typeof sd.rowKey === 'function') ? sd.rowKey(r) : (r.kind + ':' + r.idx); } catch (e) { return r.kind + ':' + r.idx; }
  }
  function findRow(key) {
    var rs = rows();
    for (var i = 0; i < rs.length; i++) if (rowKey(rs[i]) === key) return rs[i];
    return null;
  }
  function meter() {
    var ag = AG();
    try { if (ag && ag.getMeter) return ag.getMeter(); } catch (e) {}
    return { beatsPerBar: 4, unit: 1 };
  }
  function pxPerBeat() {
    var ag = AG();
    try { if (ag && ag.pxPerBeat) return ag.pxPerBeat(); } catch (e) {}
    var sd = SD();
    return ((sd && sd.ppb) || 72) / meter().beatsPerBar;
  }
  function beatSec() {
    var t = 96;
    try { var L = LAB(); if (L && L.getP) t = +L.getP().tempo || 96; } catch (e) {}
    return 60 / t;
  }
  function gridBeats() {
    var ag = AG();
    try { if (ag && ag.getGridBeats) return +ag.getGridBeats() || 0; } catch (e) {}
    return 0;
  }
  function totalBeats() {
    var ag = AG();
    try { if (ag && ag.getState) return Math.max(4, ag.getState().totalBars * meter().beatsPerBar); } catch (e) {}
    return 128;
  }
  function saveProj() {
    try { var L = LAB(); if (L && typeof L.saveProj === 'function') L.saveProj(); } catch (e) {}
    try { if (typeof window.sparkPersistTakes === 'function') window.sparkPersistTakes(); } catch (e) {}
  }
  function rerender() {
    var sd = SD();
    try { if (sd && typeof sd.renderArrange === 'function') sd.renderArrange(); } catch (e) {}
    scheduleDecorate();
  }

  /* ======================= DATA MODEL ======================= */
  function autoOf(tr, create) {
    if (!tr || typeof tr !== 'object') return null;
    var a = tr.automation;
    if (!a || typeof a !== 'object') {
      if (!create) return null;
      a = tr.automation = { v: 1, sel: 'volume', lanes: {} };
    }
    if (!a.lanes || typeof a.lanes !== 'object') a.lanes = {};
    if (PARAM_IDS.indexOf(a.sel) < 0) a.sel = 'volume';
    return a;
  }
  function laneOf(tr, pid, create) {
    var a = autoOf(tr, create);
    if (!a) return null;
    var ln = a.lanes[pid];
    if (!ln || typeof ln !== 'object') {
      if (!create) return null;
      ln = a.lanes[pid] = { on: true, pts: [] };
    }
    if (!Array.isArray(ln.pts)) ln.pts = [];
    if (ln.on === undefined) ln.on = true;
    return ln;
  }
  function sortPts(pts) { pts.sort(function (a, b) { return a.t - b.t; }); return pts; }
  function cleanPts(pts) {
    var out = [];
    sortPts(pts);
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      if (!p || !isFinite(p.t) || !isFinite(p.v)) continue;
      p.t = Math.max(0, r4(p.t));
      if (out.length && Math.abs(out[out.length - 1].t - p.t) < 1e-3) out[out.length - 1] = p;
      else out.push(p);
    }
    return out;
  }
  function laneActive(ln) { return !!(ln && ln.on !== false && ln.pts && ln.pts.length); }
  function trackHasAutomation(tr) {
    var a = autoOf(tr, false);
    if (!a) return [];
    return PARAM_IDS.filter(function (pid) { var ln = a.lanes[pid]; return ln && ln.pts && ln.pts.length; });
  }
  function defNorm(pid) { return pid === 'pan' ? 0 : (pid === 'volume' || pid === 'filter') ? 1 : 0; }

  /* value interpolation: returns normalized lane value or null if lane inactive */
  function evalLane(ln, beat) {
    if (!laneActive(ln)) return null;
    var pts = ln.pts;
    if (beat <= pts[0].t) return pts[0].v;
    var last = pts[pts.length - 1];
    if (beat >= last.t) return last.v;
    var lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (pts[mid].t <= beat) lo = mid; else hi = mid; }
    var a = pts[lo], b = pts[hi];
    var f = (beat - a.t) / Math.max(1e-6, b.t - a.t);
    return a.v + (b.v - a.v) * f;
  }
  function normToY(pid, v) { /* 0 top .. 1 bottom */
    if (pid === 'pan') return (1 - clamp(v, -1, 1)) / 2;
    return 1 - clamp(v, 0, 1);
  }
  function yToNorm(pid, y) {
    y = clamp(y, 0, 1);
    if (pid === 'pan') return r4(1 - 2 * y);
    return r4(1 - y);
  }
  function clampNorm(pid, v) { return pid === 'pan' ? clamp(v, -1, 1) : clamp(v, 0, 1); }
  function filterHz(v) { return 40 * Math.pow(500, clamp(v, 0, 1)); } /* 40 Hz .. 20 kHz */
  function fmtValue(pid, v) {
    if (pid === 'pan') {
      var n = Math.round(Math.abs(v) * 100);
      if (n === 0) return 'Pan: C';
      return 'Pan: ' + (v < 0 ? 'L ' : 'R ') + n + '%';
    }
    if (pid === 'filter') {
      var hz = filterHz(v);
      return 'Filter: ' + (hz >= 1000 ? (hz / 1000).toFixed(hz >= 10000 ? 1 : 2) + ' kHz' : Math.round(hz) + ' Hz');
    }
    return paramDef(pid).label + ': ' + Math.round(clamp(v, 0, 1) * 100) + '%';
  }
  function fmtBeat(beat) {
    var m = meter();
    var bar = Math.floor(beat / m.beatsPerBar + 1e-6) + 1;
    var b = beat - (bar - 1) * m.beatsPerBar;
    return 'Bar ' + bar + ' · ' + (Math.round((b / (m.unit || 1)) * 100) / 100 + 1);
  }

  /* ======================= UNDO ======================= */
  function snapshotAll() {
    return rows().map(function (r) {
      return { tr: r.tr, key: rowKey(r), data: r.tr && r.tr.automation ? JSON.parse(JSON.stringify(r.tr.automation)) : null };
    });
  }
  function pushUndo(label) {
    UI.undo.push({ label: label, snap: snapshotAll(), at: Date.now() });
    if (UI.undo.length > 60) UI.undo.shift();
    UI.redo.length = 0;
    try {
      var ag = AG();
      if (ag && typeof ag.undo === 'function' && !ag.__satWrapped) {
        /* marker only */
      }
    } catch (e) {}
    window.__satLastEditAt = Date.now();
  }
  function restoreSnap(snap) {
    snap.forEach(function (s) {
      var tr = s.tr;
      if (!tr || rows().indexOf(findRow(s.key)) < 0) {
        var r = findRow(s.key);
        if (r) tr = r.tr;
      }
      if (!tr) return;
      if (s.data) tr.automation = JSON.parse(JSON.stringify(s.data));
      else delete tr.automation;
    });
    saveProj();
    scheduleDecorate();
    applyAllNow(true);
  }
  function undoAuto() {
    if (!UI.undo.length) return false;
    var e = UI.undo.pop();
    UI.redo.push({ label: e.label, snap: snapshotAll() });
    restoreSnap(e.snap);
    toast('↩ Undid: ' + e.label);
    return true;
  }
  function redoAuto() {
    if (!UI.redo.length) return false;
    var e = UI.redo.pop();
    UI.undo.push({ label: e.label, snap: snapshotAll(), at: Date.now() });
    restoreSnap(e.snap);
    toast('↪ Redid: ' + e.label);
    return true;
  }
  function toast(msg) {
    var t = $('satToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'satToast';
      t.setAttribute('role', 'status');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t.__h);
    t.__h = setTimeout(function () { t.classList.remove('show'); }, 1600);
  }

  /* ======================= STYLES ======================= */
  function injectStyles() {
    if ($('satStyleV1')) return;
    var st = document.createElement('style');
    st.id = 'satStyleV1';
    st.textContent = [
      '.sat-btn{min-height:44px;height:44px;padding:0 12px;border-radius:8px;font:700 12px system-ui,sans-serif;color:var(--text,#eef4ff);background:rgba(18,28,56,.78);border:1px solid rgba(140,170,255,.28);cursor:pointer;display:inline-flex;align-items:center;gap:5px;flex:none;white-space:nowrap;touch-action:manipulation}',
      '.sat-btn:hover{border-color:rgba(255,209,102,.7)}',
      '.sat-btn.on{color:#1a1206;border-color:#FFD166;background:linear-gradient(180deg,#ffe29a,#e8b53c);box-shadow:0 0 14px rgba(255,209,102,.45)}',
      '#sdgPhoneBar .sat-btn{height:44px;min-height:44px}',
      '/* header controls */',
      '.sat-ctrls{display:flex;flex-wrap:wrap;align-items:center;gap:3px;margin-top:3px;position:relative;z-index:3}',
      '.sat-ctrls select,.sat-ctrls button{min-height:44px;height:44px;border-radius:8px;border:1px solid rgba(140,170,255,.3);background:rgba(10,16,36,.9);color:#e8efff;font:700 11px system-ui,sans-serif;padding:0 6px;cursor:pointer;touch-action:manipulation;box-sizing:border-box}',
      '.sat-ctrls button{min-width:44px;display:inline-flex;align-items:center;justify-content:center;gap:3px}',
      '.sat-ctrls .sat-psel{flex:1 1 84px;min-width:70px;border-left:4px solid var(--satc,#FFD166);font-size:12px}',
      '.sat-ctrls button.on{border-color:var(--satc,#FFD166);background:rgba(255,255,255,.1);box-shadow:0 0 8px var(--satc,#FFD166) inset}',
      '.sat-ctrls button.byp{opacity:.7;text-decoration:line-through}',
      '.sat-ctrls .sat-dot{width:9px;height:9px;border-radius:50%;background:var(--satc,#FFD166);box-shadow:0 0 7px var(--satc,#FFD166);display:inline-block}',
      '#sdApp .head.sat-has{height:auto!important;min-height:170px!important;padding-bottom:4px!important}',
      '#sdApp #sdLanes .lane.sat-tall{height:auto!important}',
      '#sdApp.sat-on #sdHeads .head, #sdApp.sat-on #sdLanes .lane{min-height:170px!important}',
      'body.sp2-mobile #sdApp .card > .chead > .sat-ctrls{grid-column:1 / span 6!important;display:grid!important;grid-template-columns:repeat(2,minmax(44px,1fr))!important;gap:3px!important;margin:2px 0 0!important;width:100%}',
      'body.sp2-mobile #sdApp .card > .chead > .sat-ctrls .sat-psel{grid-column:1 / span 2;width:100%;min-width:0;font-size:11px;padding:0 2px}',
      'body.sp2-mobile #sdApp .card > .chead > .sat-ctrls button{min-width:0;width:100%;padding:0 1px;font-size:11px}',
      'body.sp2-mobile #sdApp.sat-on .card > .lane, body.sp2-mobile #sdApp.sat-on .card > .chead, body.sp2-mobile #sdApp.sat-on .sd-cards .card{min-height:326px!important}',
      'body.sp2-mobile #sdApp.sat-on .card > .chead{align-content:start!important;overflow:hidden!important}',
      '/* overlays */',
      '.sat-ov{position:absolute;left:0;top:0;height:100%;width:100%;z-index:4;pointer-events:none;overflow:visible;display:block}',
      '.sat-ov.live{pointer-events:auto;touch-action:none;cursor:crosshair;-webkit-user-select:none;user-select:none}',
      '.sat-ov.live.select-tool{cursor:default}',
      '#sdApp .lane{position:relative}',
      '.sat-ov .ghost{fill:none;stroke-width:1.4;opacity:.38;stroke-dasharray:5 4}',
      '.sat-ov .fill{opacity:.2}',
      '.sat-ov .curve{fill:none;stroke-width:2.4;stroke-linejoin:round;stroke-linecap:round}',
      '.sat-ov .curve.glow{stroke-width:7;opacity:.22}',
      '.sat-ov .bp{stroke:#0a0f22;stroke-width:1.6}',
      '.sat-ov .bp.hit{fill:transparent;stroke:none}',
      '.sat-ov.off .curve,.sat-ov.off .fill{opacity:.35}',
      '.sat-ov .pdot{stroke:#fff;stroke-width:1.5}',
      '.sat-hint{position:absolute;right:6px;top:4px;z-index:4;pointer-events:none;display:flex;gap:3px;align-items:center;padding:2px 6px;border-radius:999px;background:rgba(6,10,24,.72);border:1px solid rgba(255,255,255,.12);font:700 9px system-ui,sans-serif;color:#dfe8ff;letter-spacing:.04em}',
      '.sat-hint i{width:7px;height:7px;border-radius:50%;display:inline-block}',
      '.sat-lbl{position:absolute;left:6px;top:3px;z-index:4;pointer-events:none;font:800 10px system-ui,sans-serif;letter-spacing:.06em;padding:1px 6px;border-radius:6px;background:rgba(6,10,24,.66);text-transform:uppercase}',
      '#satTip{position:fixed;z-index:99999;pointer-events:none;display:none;padding:6px 10px;border-radius:9px;background:rgba(8,12,28,.94);border:1px solid var(--satc,#FFD166);color:#fff;font:800 12px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.5),0 0 12px var(--satc,#FFD166);white-space:nowrap}',
      '#satTip.show{display:block}',
      '#satTip small{display:block;font-weight:600;color:#aebbe0;font-size:10px;margin-top:1px}',
      '#satToast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%) translateY(8px);z-index:99999;padding:9px 14px;border-radius:10px;background:rgba(8,12,28,.95);border:1px solid rgba(255,209,102,.6);color:#fff;font:700 13px system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s}',
      '#satToast.show{opacity:1;transform:translateX(-50%) translateY(0)}',
      'body.sp2-mobile #sdApp.sat-on .sd-cards .card{grid-template-columns:150px minmax(0,1fr)!important;width:calc(100% + 150px)!important}',
      'body.sp2-mobile #sdApp.sat-on .card > .chead{width:150px!important;min-width:150px!important}',
      'body.sp2-mobile #sdApp.sat-on #sdArrInner{padding-right:150px!important}',
      'body.sp2-mobile #sdApp.sat-on #sdArrInner > #sdRulerScroll{margin-left:150px!important;width:calc(100% - 150px)!important}',
      'body.sp2-mobile #sdApp.sat-on #sdArrInner > #sdPlayhead, body.sp2-mobile #sdApp.sat-on #sdArrInner > #sdSplitGuide{margin-left:150px!important}',
      'body.sp2-mobile #sdApp.sat-on #sdArrInner::before{width:150px}',
      '@media (prefers-reduced-motion: reduce){#satToast{transition:none}.sat-ov *{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ======================= TOOLBAR ======================= */
  function mountButtons() {
    var desk = $('sdgDeskGroup') || $('sdTools');
    if (desk && !$('satAutoBtn')) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'satAutoBtn'; b.className = 'sat-btn';
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-label', 'Automation: draw volume and FX curves over tracks with a pencil');
      b.title = 'Automation (A): pencil-draw Volume, Pan, Filter, Reverb, Delay and Drive over tracks';
      b.innerHTML = '<span aria-hidden="true">✏️</span> Auto';
      var redo = $('sdRedo');
      if (redo && redo.parentNode) redo.parentNode.insertBefore(b, redo.nextSibling);
      else { var undo = $('sdgUndo'); if (undo && undo.parentNode === desk) desk.insertBefore(b, undo.nextSibling); else desk.appendChild(b); }
      b.addEventListener('click', function (e) { e.preventDefault(); toggleMode(); });
    }
    var ph = $('sdgPhoneBar');
    if (ph && !$('satAutoBtnP')) {
      var p = document.createElement('button');
      p.type = 'button'; p.id = 'satAutoBtnP'; p.className = 'sat-btn';
      p.setAttribute('aria-pressed', 'false');
      p.setAttribute('aria-label', 'Automation: draw volume and FX curves over tracks with a pencil');
      p.innerHTML = '<span aria-hidden="true">✏️</span> Auto';
      ph.insertBefore(p, ph.firstChild);
      p.addEventListener('click', function (e) { e.preventDefault(); toggleMode(); });
    }
  }
  function paintButtons() {
    ['satAutoBtn', 'satAutoBtnP'].forEach(function (id) {
      var b = $(id); if (!b) return;
      b.classList.toggle('on', UI.on);
      b.setAttribute('aria-pressed', UI.on ? 'true' : 'false');
    });
    var app = $('sdApp');
    if (app) app.classList.toggle('sat-on', UI.on);
  }
  function toggleMode(force) {
    UI.on = force == null ? !UI.on : !!force;
    if (UI.on) UI.tool = 'pencil';
    paintButtons();
    scheduleDecorate();
    if (UI.on) toast('✏️ Automation on — draw Volume & FX curves over the tracks');
  }

  /* ======================= HEADER CONTROLS + OVERLAYS ======================= */
  var decorateQueued = false;
  function scheduleDecorate() {
    if (decorateQueued) return;
    decorateQueued = true;
    requestAnimationFrame(function () { decorateQueued = false; try { decorate(); } catch (e) { console.warn('[automation]', e); } });
  }

  function controlsHTML(r, rk) {
    var a = autoOf(r.tr, false);
    var sel = a ? a.sel : 'volume';
    var pd = paramDef(sel);
    var ln = laneOf(r.tr, sel, false);
    var enabled = !ln || ln.on !== false;
    var opts = PARAMS.map(function (p) {
      var l = laneOf(r.tr, p.id, false);
      var has = l && l.pts.length ? ' •' : '';
      return '<option value="' + p.id + '"' + (p.id === sel ? ' selected' : '') + '>' + p.label + has + '</option>';
    }).join('');
    return '<div class="sat-ctrls" data-row="' + esc(rk) + '" style="--satc:' + pd.color + '">' +
      '<select class="sat-psel" data-sat="param" aria-label="Automation parameter for ' + esc(r.name) + '">' + opts + '</select>' +
      '<button type="button" data-sat="tool" class="' + (UI.tool === 'pencil' ? 'on' : '') + '" aria-pressed="' + (UI.tool === 'pencil') + '" aria-label="' + (UI.tool === 'pencil' ? 'Pencil tool active' : 'Select tool active') + '" title="Pencil draws; tap a breakpoint to delete. Select moves breakpoints.">' + (UI.tool === 'pencil' ? '✏️' : '⬚') + '</button>' +
      '<button type="button" data-sat="bypass" class="' + (enabled ? 'on' : 'byp') + '" aria-pressed="' + enabled + '" aria-label="' + (enabled ? 'Automation enabled' : 'Automation bypassed') + '" title="Enable / bypass this automation lane">' + (enabled ? 'On' : 'Byp') + '</button>' +
      '<button type="button" data-sat="fin" aria-label="Fade in" title="Fade in">◢ In</button>' +
      '<button type="button" data-sat="fout" aria-label="Fade out" title="Fade out">◣ Out</button>' +
      '<button type="button" data-sat="clear" aria-label="Clear automation lane" title="Clear this automation lane">✕</button>' +
      '</div>';
  }

  function laneFor(rk) {
    var list = document.querySelectorAll('#sdApp .lane[data-row]');
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-row') === rk && list[i].offsetParent !== null) return list[i];
    }
    for (var j = 0; j < list.length; j++) if (list[j].getAttribute('data-row') === rk) return list[j];
    return null;
  }
  function headFor(rk) {
    var sel = isPhone() ? '#sdArrInner .card[data-row]' : '#sdHeads .head[data-row]';
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) if (list[i].getAttribute('data-row') === rk) return isPhone() ? list[i].querySelector('.chead') : list[i];
    return null;
  }

  function decorate() {
    mountButtons();
    paintButtons();
    var rs = rows();
    var phone = isPhone();
    rs.forEach(function (r) {
      if (!r || !r.tr) return;
      var rk = rowKey(r);
      var head = headFor(rk);
      var lane = laneFor(rk);
      if (head) {
        var host = phone ? head : head;
        var c = host.querySelector(':scope > .sat-ctrls');
        if (UI.on) {
          var html = controlsHTML(r, rk);
          if (!c) { host.insertAdjacentHTML('beforeend', html); }
          else if (c.__html !== html) { c.outerHTML = html; }
          c = host.querySelector(':scope > .sat-ctrls');
          if (c) c.__html = html;
          if (!phone) head.classList.add('sat-has');
        } else {
          if (c) c.remove();
          head.classList.remove('sat-has');
        }
      }
      if (lane) drawLane(lane, r, rk);
    });
    syncHeights();
  }

  function syncHeights() {
    if (isPhone()) return;
    var heads = document.querySelectorAll('#sdHeads .head[data-row]');
    heads.forEach(function (h) {
      var rk = h.getAttribute('data-row');
      var lane = null;
      var ls = document.querySelectorAll('#sdLanes .lane[data-row]');
      for (var i = 0; i < ls.length; i++) if (ls[i].getAttribute('data-row') === rk) lane = ls[i];
      if (!lane) return;
      if (UI.on) {
        var hh = Math.max(170, h.getBoundingClientRect().height);
        lane.classList.add('sat-tall');
        lane.style.height = hh + 'px';
        h.style.height = hh + 'px';
      } else {
        lane.classList.remove('sat-tall');
        lane.style.height = '';
        h.style.height = '';
      }
    });
    var lanes = $('sdLanes');
    if (lanes && UI.on) {
      var sum = 0;
      lanes.querySelectorAll(':scope > .lane').forEach(function (l) { sum += l.getBoundingClientRect().height; });
      if (sum) lanes.style.height = sum + 'px';
    } else if (lanes && lanes.__satGrew) {
      lanes.style.height = (rows().length * 74) + 'px';
    }
    if (lanes) lanes.__satGrew = UI.on;
  }

  function laneWidthPx(lane) {
    var w = parseFloat(lane.style.width);
    if (!w || !isFinite(w)) w = lane.scrollWidth || lane.getBoundingClientRect().width;
    return w;
  }

  function pathFor(pid, pts, ppb, H, W, ext) {
    if (!pts.length) return '';
    var pad = 5, h = Math.max(10, H - pad * 2);
    function X(t) { return t * ppb; }
    function Y(v) { return pad + normToY(pid, v) * h; }
    var d = 'M0,' + Y(pts[0].v).toFixed(1) + ' L' + X(pts[0].t).toFixed(1) + ',' + Y(pts[0].v).toFixed(1);
    for (var i = 1; i < pts.length; i++) d += ' L' + X(pts[i].t).toFixed(1) + ',' + Y(pts[i].v).toFixed(1);
    d += ' L' + Math.max(W, X(pts[pts.length - 1].t)).toFixed(1) + ',' + Y(pts[pts.length - 1].v).toFixed(1);
    return d;
  }

  function drawLane(lane, r, rk) {
    var svg = lane.querySelector(':scope > svg.sat-ov');
    var hint = lane.querySelector(':scope > .sat-hint');
    var lbl = lane.querySelector(':scope > .sat-lbl');
    var has = trackHasAutomation(r.tr);
    if (!UI.on && !has.length) {
      if (svg) svg.remove();
      if (hint) hint.remove();
      if (lbl) lbl.remove();
      return;
    }
    var W = laneWidthPx(lane);
    var H = lane.clientHeight || lane.getBoundingClientRect().height || 74;
    if (!svg) {
      svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('class', 'sat-ov');
      svg.setAttribute('aria-hidden', 'true');
      lane.appendChild(svg);
    }
    svg.style.width = W + 'px';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.classList.toggle('live', UI.on);
    svg.classList.toggle('select-tool', UI.tool !== 'pencil');
    svg.setAttribute('data-row', rk);
    var a = autoOf(r.tr, false);
    var sel = a ? a.sel : 'volume';
    var ppb = pxPerBeat();
    var parts = [];
    var pad = 5, h = Math.max(10, H - pad * 2);

    if (!UI.on) {
      /* subtle hint: thin lines for active lanes + badge */
      has.forEach(function (pid) {
        var ln = a.lanes[pid];
        var col = paramDef(pid).color;
        parts.push('<path class="ghost" d="' + pathFor(pid, ln.pts, ppb, H, W) + '" stroke="' + col + '"' + (ln.on === false ? ' opacity=".15"' : '') + '/>');
      });
      svg.innerHTML = parts.join('');
      svg.classList.remove('off');
      if (lbl) lbl.remove();
      if (!hint) { hint = document.createElement('div'); hint.className = 'sat-hint'; lane.appendChild(hint); }
      hint.innerHTML = '<span>AUTO</span>' + has.map(function (pid) { return '<i title="' + paramDef(pid).label + '" style="background:' + paramDef(pid).color + '"></i>'; }).join('');
      return;
    }
    if (hint) hint.remove();

    /* automation mode: ghost other lanes, selected lane prominent */
    if (a) PARAM_IDS.forEach(function (pid) {
      if (pid === sel) return;
      var ln = a.lanes[pid];
      if (ln && ln.pts.length) parts.push('<path class="ghost" d="' + pathFor(pid, ln.pts, ppb, H, W) + '" stroke="' + paramDef(pid).color + '"/>');
    });
    var pd = paramDef(sel);
    var lnS = laneOf(r.tr, sel, false);
    var pts = lnS ? lnS.pts : [];
    var bypassed = lnS && lnS.on === false;
    if (sel === 'pan') {
      var yc = pad + 0.5 * h;
      parts.push('<line x1="0" x2="' + W + '" y1="' + yc + '" y2="' + yc + '" stroke="rgba(255,255,255,.18)" stroke-dasharray="3 5"/>');
    }
    if (pts.length) {
      var d = pathFor(sel, pts, ppb, H, W);
      var baseY = sel === 'pan' ? pad + 0.5 * h : H;
      var x0 = 0, x1 = W;
      parts.push('<path class="fill" d="' + d + ' L' + x1 + ',' + baseY + ' L' + x0 + ',' + baseY + ' Z" fill="' + pd.color + '"/>');
      parts.push('<path class="curve glow" d="' + d + '" stroke="' + pd.color + '"/>');
      parts.push('<path class="curve" d="' + d + '" stroke="' + pd.color + '"/>');
      pts.forEach(function (p, i) {
        var x = p.t * ppb, y = pad + normToY(sel, p.v) * h;
        parts.push('<circle class="bp" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="5" fill="' + pd.color + '" data-i="' + i + '"/>');
      });
    } else {
      var dv = defNorm(sel);
      var yd = pad + normToY(sel, dv) * h;
      parts.push('<line x1="0" x2="' + W + '" y1="' + yd + '" y2="' + yd + '" stroke="' + pd.color + '" stroke-opacity=".35" stroke-dasharray="6 6" stroke-width="1.5"/>');
    }
    parts.push('<circle class="pdot" r="6" fill="' + pd.color + '" cx="-20" cy="-20" data-sat-pdot="1"/>');
    svg.innerHTML = parts.join('');
    svg.classList.toggle('off', !!bypassed);
    if (!lbl) { lbl = document.createElement('div'); lbl.className = 'sat-lbl'; lane.appendChild(lbl); }
    lbl.style.color = pd.color;
    var n = pts.length;
    lbl.textContent = pd.label + (bypassed ? ' · bypassed' : '') + (n ? ' · ' + n + ' pt' + (n === 1 ? '' : 's') : ' · draw with ✏️');
  }

  /* ======================= POINTER DRAWING ======================= */
  function tip() {
    if (!UI.tip) {
      var t = document.createElement('div');
      t.id = 'satTip';
      document.body.appendChild(t);
      UI.tip = t;
    }
    return UI.tip;
  }
  function showTip(x, y, main, sub, color) {
    var t = tip();
    t.style.setProperty('--satc', color);
    t.innerHTML = esc(main) + (sub ? '<small>' + esc(sub) + '</small>' : '');
    t.classList.add('show');
    var w = t.offsetWidth || 120;
    var left = clamp(x + 14, 6, window.innerWidth - w - 6);
    var top = y - 52;
    if (top < 6) top = y + 18;
    t.style.left = left + 'px';
    t.style.top = top + 'px';
  }
  function hideTip() { if (UI.tip) UI.tip.classList.remove('show'); }

  function laneGeom(lane) {
    var rect = lane.getBoundingClientRect();
    return { rect: rect, ppb: pxPerBeat(), H: rect.height };
  }
  function evBeat(g, e) { return Math.max(0, (e.clientX - g.rect.left) / g.ppb); }
  function evNorm(g, e, pid) {
    var pad = 5, h = Math.max(10, g.H - pad * 2);
    return yToNorm(pid, (e.clientY - g.rect.top - pad) / h);
  }
  function hitBreakpoint(g, e, pid, pts) {
    var pad = 5, h = Math.max(10, g.H - pad * 2);
    var rad = e.pointerType === 'touch' ? 20 : 11;
    var best = -1, bd = Infinity;
    for (var i = 0; i < pts.length; i++) {
      var x = g.rect.left + pts[i].t * g.ppb;
      var y = g.rect.top + pad + normToY(pid, pts[i].v) * h;
      var d = Math.hypot(e.clientX - x, e.clientY - y);
      if (d <= rad && d < bd) { bd = d; best = i; }
    }
    return best;
  }

  /* Douglas-Peucker on pixel space */
  function simplify(points, eps) {
    if (points.length < 3) return points.slice();
    var keep = new Array(points.length).fill(false);
    keep[0] = keep[points.length - 1] = true;
    var stack = [[0, points.length - 1]];
    while (stack.length) {
      var seg = stack.pop(), s = seg[0], e = seg[1];
      var ax = points[s].x, ay = points[s].y, bx = points[e].x, by = points[e].y;
      var dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
      var maxD = -1, idx = -1;
      for (var i = s + 1; i < e; i++) {
        var d = Math.abs(dy * points[i].x - dx * points[i].y + bx * ay - by * ax) / len;
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > eps && idx > 0) { keep[idx] = true; stack.push([s, idx], [idx, e]); }
    }
    return points.filter(function (_, i) { return keep[i]; });
  }

  function onPointerDown(e) {
    if (!UI.on) return;
    var svg = e.target && e.target.closest && e.target.closest('svg.sat-ov.live');
    if (!svg) return;
    if (e.button != null && e.button > 0) return;
    var rk = svg.getAttribute('data-row');
    var r = findRow(rk);
    if (!r || !r.tr) return;
    var lane = svg.parentNode;
    var a = autoOf(r.tr, true);
    var pid = a.sel;
    var ln = laneOf(r.tr, pid, true);
    var g = laneGeom(lane);
    var hit = hitBreakpoint(g, e, pid, ln.pts);
    UI.drawing = {
      id: e.pointerId, rk: rk, tr: r.tr, pid: pid, lane: lane, svg: svg,
      hit: hit, tool: UI.tool, moved: false,
      sx: e.clientX, sy: e.clientY,
      stroke: [], snapshotTaken: false,
      startBeat: evBeat(g, e)
    };
    try { svg.setPointerCapture(e.pointerId); } catch (x) {}
    e.preventDefault();
    e.stopPropagation();
    var v = hit >= 0 ? ln.pts[hit].v : evNorm(g, e, pid);
    showTip(e.clientX, e.clientY, fmtValue(pid, v), fmtBeat(hit >= 0 ? ln.pts[hit].t : evBeat(g, e)), paramDef(pid).color);
  }

  function ensureSnap(D, label) {
    if (!D.snapshotTaken) { pushUndo(label); D.snapshotTaken = true; }
  }

  function onPointerMove(e) {
    var D = UI.drawing;
    if (!D || e.pointerId !== D.id) return;
    e.preventDefault();
    e.stopPropagation();
    var dist = Math.hypot(e.clientX - D.sx, e.clientY - D.sy);
    if (!D.moved && dist < (e.pointerType === 'touch' ? 7 : 4)) return;
    D.moved = true;
    var g = laneGeom(D.lane);
    var pid = D.pid;
    var ln = laneOf(D.tr, pid, true);
    var beat = evBeat(g, e), v = evNorm(g, e, pid);
    if (D.hit >= 0) {
      ensureSnap(D, 'Move automation point');
      var p = ln.pts[D.hit];
      if (!p) return;
      var gb = gridBeats();
      var nb = beat;
      if (gb > 0 && !e.altKey) nb = Math.round(nb / gb) * gb;
      var prev = ln.pts[D.hit - 1], next = ln.pts[D.hit + 1];
      if (prev) nb = Math.max(nb, prev.t + 0.001);
      if (next) nb = Math.min(nb, next.t - 0.001);
      p.t = Math.max(0, r4(nb));
      p.v = clampNorm(pid, v);
      showTip(e.clientX, e.clientY, fmtValue(pid, p.v), fmtBeat(p.t), paramDef(pid).color);
    } else if (D.tool === 'pencil') {
      ensureSnap(D, 'Draw ' + paramDef(pid).label + ' automation');
      if (!D.stroke.length) D.stroke.push({ t: D.startBeat, v: evNormStart(D, g, pid) });
      var lastS = D.stroke[D.stroke.length - 1];
      if (beat >= lastS.t) D.stroke.push({ t: beat, v: v });
      else {
        /* drawing backwards: keep monotonic time */
        D.stroke.push({ t: beat, v: v });
      }
      previewStroke(D, g);
      showTip(e.clientX, e.clientY, fmtValue(pid, v), fmtBeat(beat), paramDef(pid).color);
    } else {
      showTip(e.clientX, e.clientY, fmtValue(pid, v), fmtBeat(beat), paramDef(pid).color);
    }
    var rr = findRow(D.rk);
    if (rr && D.hit >= 0) drawLane(D.lane, rr, D.rk);
  }
  function evNormStart(D, g, pid) {
    var pad = 5, h = Math.max(10, g.H - pad * 2);
    return yToNorm(pid, (D.sy - g.rect.top - pad) / h);
  }

  function previewStroke(D, g) {
    var svg = D.svg;
    var old = svg.querySelector('path.sat-preview');
    if (old) old.remove();
    var pad = 5, h = Math.max(10, g.H - pad * 2);
    var d = D.stroke.map(function (p, i) { return (i ? 'L' : 'M') + (p.t * g.ppb).toFixed(1) + ',' + (pad + normToY(D.pid, p.v) * h).toFixed(1); }).join(' ');
    var path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('class', 'sat-preview');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#ffffff');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-dasharray', '2 3');
    svg.appendChild(path);
  }

  function onPointerUp(e) {
    var D = UI.drawing;
    if (!D || (e.pointerId != null && e.pointerId !== D.id)) return;
    UI.drawing = null;
    hideTip();
    var g = laneGeom(D.lane);
    var pid = D.pid;
    var ln = laneOf(D.tr, pid, true);
    var changed = false;
    if (!D.moved) {
      if (D.hit >= 0) {
        if (D.tool === 'pencil') {
          ensureSnap(D, 'Delete automation point');
          ln.pts.splice(D.hit, 1);
          changed = true;
        }
      } else if (D.tool === 'pencil') {
        ensureSnap(D, 'Add ' + paramDef(pid).label + ' automation point');
        var beat = D.startBeat;
        var gb = gridBeats();
        if (gb > 0) beat = Math.round(beat / gb) * gb;
        var v = evNormStart(D, g, pid);
        ln.pts.push({ t: Math.max(0, r4(beat)), v: clampNorm(pid, v) });
        ln.pts = cleanPts(ln.pts);
        changed = true;
      }
    } else if (D.hit >= 0) {
      changed = D.snapshotTaken;
      ln.pts = cleanPts(ln.pts);
    } else if (D.tool === 'pencil' && D.stroke.length) {
      var ppb = g.ppb, pad = 5, h = Math.max(10, g.H - pad * 2);
      var pix = D.stroke.map(function (p) { return { x: p.t * ppb, y: normToY(pid, p.v) * h, t: p.t, v: p.v }; });
      pix.sort(function (a, b) { return a.t - b.t; });
      var simp = simplify(pix, 2.2);
      var t0 = pix[0].t, t1 = pix[pix.length - 1].t;
      ln.pts = ln.pts.filter(function (p) { return p.t < t0 - 1e-3 || p.t > t1 + 1e-3; });
      simp.forEach(function (p) { ln.pts.push({ t: Math.max(0, r4(p.t)), v: clampNorm(pid, p.v) }); });
      ln.pts = cleanPts(ln.pts);
      changed = true;
    }
    if (!changed && D.snapshotTaken) {
      /* nothing */
    }
    if (changed) {
      ln.on = ln.on !== false;
      saveProj();
      applyAllNow(true);
    } else if (D.snapshotTaken) {
      /* revert unused snapshot */
      UI.undo.pop();
    }
    var rr = findRow(D.rk);
    if (rr) drawLane(D.lane, rr, D.rk);
    scheduleDecorate();
  }

  /* ======================= HEADER CONTROL EVENTS ======================= */
  function onCtrlClick(e) {
    var b = e.target && e.target.closest && e.target.closest('.sat-ctrls [data-sat]');
    if (!b || b.tagName === 'SELECT') return;
    var wrap = b.closest('.sat-ctrls');
    var rk = wrap.getAttribute('data-row');
    var r = findRow(rk);
    if (!r || !r.tr) return;
    e.preventDefault();
    e.stopPropagation();
    var act = b.getAttribute('data-sat');
    var a = autoOf(r.tr, true);
    var pid = a.sel;
    var ln = laneOf(r.tr, pid, true);
    if (act === 'tool') {
      UI.tool = UI.tool === 'pencil' ? 'select' : 'pencil';
    } else if (act === 'bypass') {
      pushUndo('Bypass ' + paramDef(pid).label + ' automation');
      ln.on = ln.on === false;
      saveProj();
    } else if (act === 'fin' || act === 'fout') {
      pushUndo((act === 'fin' ? 'Fade in ' : 'Fade out ') + paramDef(pid).label);
      var end = contentEndBeat(r);
      var span = Math.min(end, meter().beatsPerBar * 4);
      var hi = pid === 'pan' ? 0 : (pid === 'volume' || pid === 'filter' ? 1 : 0.8);
      var lo = pid === 'pan' ? 0 : 0;
      if (pid === 'filter') lo = 0.25;
      ln.pts = ln.pts.filter(function (p) { return act === 'fin' ? p.t > span + 1e-3 : p.t < end - span - 1e-3; });
      if (act === 'fin') { ln.pts.push({ t: 0, v: lo }, { t: r4(span), v: hi }); }
      else { ln.pts.push({ t: r4(Math.max(0, end - span)), v: hi }, { t: r4(end), v: lo }); }
      ln.pts = cleanPts(ln.pts);
      ln.on = true;
      saveProj();
    } else if (act === 'clear') {
      if (ln.pts.length) {
        pushUndo('Clear ' + paramDef(pid).label + ' automation');
        ln.pts = [];
        saveProj();
      }
    }
    applyAllNow(true);
    scheduleDecorate();
  }
  function contentEndBeat(r) {
    var end = 0;
    try {
      var ag = AG();
      var clips = ag && ag.ensureClips ? ag.ensureClips(r) : (r.tr.sdClips || []);
      (clips || []).forEach(function (c) { end = Math.max(end, (+c.startBeat || 0) + (+c.durationBeats || 0)); });
    } catch (e) {}
    if (end <= 0) end = meter().beatsPerBar * 8;
    return end;
  }
  function onCtrlChange(e) {
    var s = e.target && e.target.closest && e.target.closest('.sat-ctrls select[data-sat="param"]');
    if (!s) return;
    var rk = s.closest('.sat-ctrls').getAttribute('data-row');
    var r = findRow(rk);
    if (!r || !r.tr) return;
    var a = autoOf(r.tr, true);
    if (PARAM_IDS.indexOf(s.value) >= 0) a.sel = s.value;
    try { s.blur(); } catch (x) {} /* keep keyboard Undo / Redo and A shortcut available */
    e.stopPropagation();
    scheduleDecorate();
  }

  /* ======================= KEYBOARD ======================= */
  function typing(el) {
    if (!el) return false;
    var t = (el.tagName || '').toLowerCase();
    return t === 'input' || t === 'textarea' || t === 'select' || el.isContentEditable;
  }
  function onKey(e) {
    if (typing(e.target)) return;
    var mod = e.metaKey || e.ctrlKey;
    if (!mod && !e.altKey && (e.key === 'a' || e.key === 'A')) {
      var app = $('sdApp');
      if (!app || !app.getClientRects().length) return;
      if (e.shiftKey) return;
      e.preventDefault();
      toggleMode();
      return;
    }
    if (mod && (e.key === 'z' || e.key === 'Z' || e.key === 'y' || e.key === 'Y') && window.sparkUndoRedoV1) return; /* shared deep history handles it */
    if (mod && (e.key === 'z' || e.key === 'Z')) {
      if (e.shiftKey) {
        if (UI.redo.length && redoIsLatest()) { e.preventDefault(); e.stopImmediatePropagation(); redoAuto(); }
      } else if (UI.undo.length && undoIsLatest()) {
        e.preventDefault(); e.stopImmediatePropagation(); undoAuto();
      }
    } else if (mod && (e.key === 'y' || e.key === 'Y')) {
      if (UI.redo.length && redoIsLatest()) { e.preventDefault(); e.stopImmediatePropagation(); redoAuto(); }
    }
  }
  function undoIsLatest() {
    var last = UI.undo[UI.undo.length - 1];
    if (!last) return false;
    return !(window.__satOtherEditAt && window.__satOtherEditAt > last.at);
  }
  function redoIsLatest() { return UI.redo.length > 0; }

  /* ======================= AUDIO ENGINE ======================= */
  var INSERTS = new WeakMap(); /* owner -> Map(ctx -> insert) */
  var BUF_OWNER = new WeakMap(); /* AudioBuffer -> audio layer */
  var GAIN_BUF = new WeakMap(); /* GainNode -> AudioBuffer */

  function makeDriveCurve(amount) {
    var n = 2048, curve = new Float32Array(n);
    var k = 1 + clamp(amount, 0, 1) * 30;
    var norm = Math.tanh(k);
    for (var i = 0; i < n; i++) { var x = (i * 2) / n - 1; curve[i] = Math.tanh(k * x) / norm; }
    return curve;
  }
  var IR_CACHE = (typeof WeakMap === 'function') ? new WeakMap() : null;
  function makeIR(ctx) {
    if (IR_CACHE && ctx) {
      var cached = IR_CACHE.get(ctx);
      if (cached) return cached;
    }
    var sr = ctx.sampleRate || 44100, dur = 2.4, len = Math.floor(sr * dur);
    var buf = ctx.createBuffer(2, len, sr);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6) * 0.6;
    }
    if (IR_CACHE && ctx) IR_CACHE.set(ctx, buf);
    return buf;
  }
  function buildInsert(ctx, dest) {
    var ins = { ctx: ctx, dest: dest, input: ctx.createGain(), output: ctx.createGain(), offline: false };
    try { ins.offline = typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; } catch (e) {}
    var driveDry = ctx.createGain(), driveWet = ctx.createGain();
    driveDry.gain.value = 1; driveWet.gain.value = 0;
    var filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 20000; filt.Q.value = 0.9;
    var dlyWet = ctx.createGain(); dlyWet.gain.value = 0;
    var revWet = ctx.createGain(); revWet.gain.value = 0;
    var pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    var vol = ctx.createGain();
    var sum = ctx.createGain();

    ins.input.connect(driveDry); driveDry.connect(filt);
    filt.connect(sum);
    if (pan) { sum.connect(pan); pan.connect(vol); } else { sum.connect(vol); }
    vol.connect(ins.output);
    ins.output.connect(dest);
    ins.n = { drive: null, driveDry: driveDry, driveWet: driveWet, filt: filt, dly: null, dlyFb: null, dlyWet: dlyWet, rev: null, revWet: revWet, sum: sum, pan: pan, vol: vol };
    ins.ensureDrive = function () {
      if (ins.n.drive) return;
      var drive = ctx.createWaveShaper();
      drive.curve = makeDriveCurve(0.7);
      try { drive.oversample = '2x'; } catch (e) {}
      ins.input.connect(drive); drive.connect(driveWet); driveWet.connect(filt);
      ins.n.drive = drive;
    };
    ins.ensureDelay = function () {
      if (ins.n.dly) return;
      var dly = ctx.createDelay(2.0);
      dly.delayTime.value = 60 / 96 * 0.75;
      var dlyFb = ctx.createGain(); dlyFb.gain.value = 0.35;
      filt.connect(dly); dly.connect(dlyFb); dlyFb.connect(dly); dly.connect(dlyWet); dlyWet.connect(sum);
      ins.n.dly = dly; ins.n.dlyFb = dlyFb;
    };
    ins.ensureReverb = function () {
      if (ins.n.rev) return;
      var rev = ctx.createConvolver();
      try { rev.buffer = makeIR(ctx); } catch (e) {}
      filt.connect(rev); rev.connect(revWet); revWet.connect(sum);
      ins.n.rev = rev;
    };
    ins.last = {};
    return ins;
  }
  function insertFor(ctx, dest, owner) {
    if (!ctx || !dest || !owner || typeof owner !== 'object') return null;
    var m = INSERTS.get(owner);
    var ins = m ? m.get(ctx) : null;
    if (ins && ins.dest !== dest) {
      try { ins.output.disconnect(); } catch (e) {}
      try { ins.output.connect(dest); ins.dest = dest; } catch (e) { ins = null; }
    }
    if (!ins) {
      ins = buildInsert(ctx, dest);
      if (!m) { m = new WeakMap(); INSERTS.set(owner, m); }
      m.set(ctx, ins);
      if (isOffline(ctx) && trackHasAutomation(owner).length) {
        try { scheduleOffline(ins, owner, totalBeats(), beatSec(), 0.02); } catch (e) {}
      }
    }
    return ins;
  }
  function existingInserts(owner) {
    var out = [];
    var m = INSERTS.get(owner);
    if (!m) return out;
    var ctxs = [];
    try { var b = BR(); if (b && b.context) ctxs.push(b.context()); } catch (e) {}
    try { var L = LAB(); if (L && L.ac) ctxs.push(L.ac()); } catch (e) {}
    ctxs.forEach(function (c) { if (c && m.get(c) && out.indexOf(m.get(c)) < 0) out.push(m.get(c)); });
    return out;
  }

  function installHook() {
    if (window.__satHookInstalled) return;
    var prev = window.__sparkTrackFxDest;
    window.__sparkTrackFxDest = function (ctx, realChainInput, owner, isSong) {
      var next = realChainInput;
      if (typeof prev === 'function') {
        try { var res = prev(ctx, realChainInput, owner, isSong); if (res) next = res; } catch (e) {}
      }
      try {
        if (owner && typeof owner === 'object') {
          var ins = insertFor(ctx, next, owner);
          if (ins) return ins.input;
        }
      } catch (e) {}
      return next;
    };
    window.__satHookInstalled = true;

    /* audio clips: BufferSource -> Gain -> master. Route that gain through the layer's insert. */
    try {
      var proto = AudioNode.prototype;
      var origConnect = proto.connect;
      proto.connect = function (dest) {
        try {
          if (dest && this.context) {
            if (typeof AudioBufferSourceNode !== 'undefined' && this instanceof AudioBufferSourceNode && dest instanceof GainNode && this.buffer) {
              GAIN_BUF.set(dest, this.buffer);
            } else if (this instanceof GainNode && GAIN_BUF.has(this)) {
              var buf = GAIN_BUF.get(this);
              var owner = ownerForBuffer(buf);
              if (owner) {
                var ins = insertFor(this.context, dest, owner);
                if (ins && ins.input !== dest) {
                  var args = Array.prototype.slice.call(arguments, 1);
                  return origConnect.apply(this, [ins.input].concat(args));
                }
              }
            }
          }
        } catch (e) {}
        return origConnect.apply(this, arguments);
      };
    } catch (e) {}
  }
  function ownerForBuffer(buf) {
    if (!buf) return null;
    if (BUF_OWNER.has(buf)) return BUF_OWNER.get(buf);
    var found = null;
    try {
      var L = LAB();
      var list = L && L.getAudioLayers ? L.getAudioLayers() : [];
      for (var i = 0; i < list.length; i++) if (list[i] && list[i].buffer === buf) { found = list[i]; break; }
    } catch (e) {}
    if (found) BUF_OWNER.set(buf, found);
    return found;
  }

  /* current values to apply for a track at beat; returns {pid: normalized or null} */
  function valuesAt(tr, beat) {
    var out = {};
    var a = autoOf(tr, false);
    PARAM_IDS.forEach(function (pid) {
      var ln = a && a.lanes[pid];
      out[pid] = laneActive(ln) ? evalLane(ln, beat) : null;
    });
    return out;
  }
  function applyToInsert(ins, vals, smooth) {
    if (!ins) return;
    var ctx = ins.ctx, now = ctx.currentTime, tc = smooth ? 0.025 : 0.005;
    var n = ins.n;
    function set(param, v, key) {
      if (!param) return;
      if (ins.last[key] != null && Math.abs(ins.last[key] - v) < 1e-4) return;
      ins.last[key] = v;
      try { param.cancelScheduledValues(now); param.setTargetAtTime(v, now, tc); } catch (e) { try { param.value = v; } catch (x) {} }
    }
    set(n.vol.gain, vals.volume == null ? 1 : clamp(vals.volume, 0, 1), 'vol');
    if (n.pan) set(n.pan.pan, vals.pan == null ? 0 : clamp(vals.pan, -1, 1), 'pan');
    var hz = vals.filter == null ? 20000 : filterHz(vals.filter);
    set(n.filt.frequency, hz, 'filt');
    var rv = vals.reverb == null ? 0 : clamp(vals.reverb, 0, 1) * 0.9;
    if (rv > 0.0005 && ins.ensureReverb) ins.ensureReverb();
    set(n.revWet.gain, rv, 'rev');
    var dv = vals.delay == null ? 0 : clamp(vals.delay, 0, 1) * 0.8;
    if (dv > 0.0005 && ins.ensureDelay) ins.ensureDelay();
    set(n.dlyWet.gain, dv, 'dly');
    if (vals.delay != null && n.dly) { try { n.dly.delayTime.setTargetAtTime(clamp(beatSec() * 0.75, 0.02, 1.9), now, 0.05); } catch (e) {} }
    var dr = vals.drive == null ? 0 : clamp(vals.drive, 0, 1);
    if (dr > 0.0005 && ins.ensureDrive) ins.ensureDrive();
    set(n.driveWet.gain, dr, 'drw');
    set(n.driveDry.gain, 1 - dr * 0.6, 'drd');
  }
  function neutral() { return { volume: null, pan: null, filter: null, reverb: null, delay: null, drive: null }; }

  function playbackState() {
    var ag = AG();
    try { if (ag && ag.getState) { var s = ag.getState(); return { playing: !!s.playing, beat: s.playing ? s.playBeat : s.cursorBeat }; } } catch (e) {}
    return { playing: !!window.galaSparkPlaying, beat: (+window.galaSparkSongStep || 0) / 4 };
  }

  function applyAllNow(force) {
    var ps = playbackState();
    rows().forEach(function (r) {
      if (!r || !r.tr) return;
      var vals = ps.playing ? valuesAt(r.tr, ps.beat) : neutral();
      existingInserts(r.tr).forEach(function (ins) { if (force) ins.last = {}; applyToInsert(ins, vals, true); });
      UI.lastApplied[rowKey(r)] = vals;
    });
  }

  function updateDots(ps) {
    var ppb = pxPerBeat();
    document.querySelectorAll('svg.sat-ov circle[data-sat-pdot]').forEach(function (dot) {
      var svg = dot.parentNode;
      var rk = svg.getAttribute('data-row');
      var r = findRow(rk);
      if (!r || !UI.on) { dot.setAttribute('cx', -20); return; }
      var a = autoOf(r.tr, false);
      var pid = a ? a.sel : 'volume';
      var ln = laneOf(r.tr, pid, false);
      if (!laneActive(ln)) { dot.setAttribute('cx', -20); return; }
      var H = +svg.getAttribute('height') || 74, pad = 5, h = Math.max(10, H - pad * 2);
      var v = evalLane(ln, ps.beat);
      dot.setAttribute('cx', (ps.beat * ppb).toFixed(1));
      dot.setAttribute('cy', (pad + normToY(pid, v) * h).toFixed(1));
      dot.setAttribute('fill', paramDef(pid).color);
    });
  }

  function engineFrame() {
    UI.raf = requestAnimationFrame(engineFrame);
    var ps = playbackState();
    if (ps.playing) {
      rows().forEach(function (r) {
        if (!r || !r.tr) return;
        var vals = valuesAt(r.tr, ps.beat);
        existingInserts(r.tr).forEach(function (ins) { applyToInsert(ins, vals, true); });
        UI.lastApplied[rowKey(r)] = vals;
      });
      UI.wasPlaying = true;
    } else if (UI.wasPlaying) {
      UI.wasPlaying = false;
      /* restore neutral so no track is left muted or filtered after stop */
      rows().forEach(function (r) {
        if (!r || !r.tr) return;
        existingInserts(r.tr).forEach(function (ins) { applyToInsert(ins, neutral(), true); });
        UI.lastApplied[rowKey(r)] = neutral();
      });
    }
    if (UI.on) updateDots(ps);
  }

  /* Offline WAV render: schedule curves on the audio timeline. */
  function scheduleOffline(ins, tr, beats, bSec, t0) {
    var a = autoOf(tr, false);
    if (!a || !ins) return;
    var n = ins.n;
    var step = 0.0625;
    function curve(param, pid, map) {
      var ln = a.lanes[pid];
      if (!laneActive(ln) || !param) return;
      var count = Math.max(2, Math.ceil(beats / step) + 1);
      var arr = new Float32Array(count);
      for (var i = 0; i < count; i++) arr[i] = map(evalLane(ln, Math.min(beats, i * step)));
      try { param.setValueCurveAtTime(arr, t0, beats * bSec); } catch (e) {}
    }
    curve(n.vol.gain, 'volume', function (v) { return clamp(v, 0, 1); });
    if (n.pan) curve(n.pan.pan, 'pan', function (v) { return clamp(v, -1, 1); });
    curve(n.filt.frequency, 'filter', function (v) { return filterHz(v); });
    curve(n.revWet.gain, 'reverb', function (v) { return clamp(v, 0, 1) * 0.9; });
    curve(n.dlyWet.gain, 'delay', function (v) { return clamp(v, 0, 1) * 0.8; });
    curve(n.driveWet.gain, 'drive', function (v) { return clamp(v, 0, 1); });
    curve(n.driveDry.gain, 'drive', function (v) { return 1 - clamp(v, 0, 1) * 0.6; });
  }
  function isOffline(ctx) {
    try { return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; } catch (e) { return false; }
  }
  var OFFLINE = null; /* { owners: [midi track objects in row order], idx: 0 } */
  function installOfflineHook() {
    var ag = AG();
    if (!ag || typeof ag.renderTimelineBuffer !== 'function' || ag.__satOffline) return;
    var orig = ag.renderTimelineBuffer;
    ag.renderTimelineBuffer = function () {
      try {
        OFFLINE = { owners: rows().filter(function (r) { return r && r.tr && r.kind !== 'audio'; }).map(function (r) { return r.tr; }), idx: 0 };
      } catch (e) { OFFLINE = null; }
      var p;
      try { p = orig.apply(this, arguments); }
      finally { /* cleared when render resolves */ }
      if (p && typeof p.then === 'function') return p.then(function (res) { OFFLINE = null; return res; }, function (err) { OFFLINE = null; throw err; });
      OFFLINE = null;
      return p;
    };
    ag.__satOffline = true;
    var br = BR();
    if (br && typeof br.withVoice === 'function' && !br.__satWithVoice) {
      var ow = br.withVoice;
      br.withVoice = function (ctx, dest, fn) {
        if (OFFLINE && isOffline(ctx)) {
          var owner = OFFLINE.owners[OFFLINE.idx++];
          if (owner && trackHasAutomation(owner).length) {
            try {
              var ins = buildInsert(ctx, dest);
              scheduleOffline(ins, owner, totalBeats(), beatSec(), 0.02);
              return ow.call(this, ctx, ins.input, fn);
            } catch (e) {}
          }
        }
        return ow.call(this, ctx, dest, fn);
      };
      br.__satWithVoice = true;
    }
  }

  /* ======================= BOOT ======================= */
  function wire() {
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
    document.addEventListener('pointerup', onPointerUp, true);
    document.addEventListener('pointercancel', onPointerUp, true);
    document.addEventListener('click', onCtrlClick, true);
    document.addEventListener('change', onCtrlChange, true);
    document.addEventListener('pointerdown', function (e) {
      var t = e.target;
      if (t && t.closest && (t.closest('.sat-ctrls') || t.closest('svg.sat-ov') || t.closest('.sat-btn'))) return;
      window.__satOtherEditAt = Date.now();
    }, true);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('#sdgUndo, #sdgUndoP');
      if (b && !window.sparkUndoRedoV1 && UI.undo.length && undoIsLatest()) { e.preventDefault(); e.stopImmediatePropagation(); undoAuto(); }
    }, true);

    var mo = new MutationObserver(function () { scheduleDecorate(); });
    ['sdHeads', 'sdLanes', 'sdArrInner', 'sdTools', 'sdView'].forEach(function (id) {
      var el = $(id);
      if (el) mo.observe(el, { childList: true, subtree: id === 'sdArrInner' || id === 'sdTools' || id === 'sdView' });
    });
    window.addEventListener('resize', scheduleDecorate);
  }

  function boot() {
    injectStyles();
    installHook();
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      mountButtons();
      installOfflineHook();
      var ready = $('sdgDeskGroup') || $('sdgPhoneBar');
      if ((ready && AG()) || tries > 150) {
        clearInterval(t);
        wire();
        scheduleDecorate();
        if (!UI.raf) UI.raf = requestAnimationFrame(engineFrame);
      }
    }, 120);
  }

  window.sparkAutomationV1 = {
    version: VERSION,
    params: PARAM_IDS.slice(),
    isOn: function () { return UI.on; },
    setOn: function (v) { toggleMode(!!v); },
    tool: function () { return UI.tool; },
    setTool: function (t) { UI.tool = t === 'select' ? 'select' : 'pencil'; scheduleDecorate(); },
    rows: function () {
      return rows().map(function (r) {
        var a = autoOf(r.tr, false);
        return { key: rowKey(r), name: r.name, kind: r.kind, sel: a ? a.sel : 'volume', lanes: a ? JSON.parse(JSON.stringify(a.lanes)) : {} };
      });
    },
    select: function (key, pid) { var r = findRow(key); if (!r) return false; autoOf(r.tr, true).sel = pid; scheduleDecorate(); return true; },
    setPoints: function (key, pid, pts) {
      var r = findRow(key); if (!r || PARAM_IDS.indexOf(pid) < 0) return false;
      pushUndo('Set automation');
      var ln = laneOf(r.tr, pid, true);
      ln.pts = cleanPts(pts.map(function (p) { return { t: +p.t, v: clampNorm(pid, +p.v) }; }));
      saveProj(); scheduleDecorate(); return true;
    },
    evaluate: function (key, pid, beat) { var r = findRow(key); if (!r) return null; return evalLane(laneOf(r.tr, pid, false), beat); },
    applied: function () { return JSON.parse(JSON.stringify(UI.lastApplied)); },
    engine: function (key) {
      var r = findRow(key); if (!r) return null;
      var ins = existingInserts(r.tr);
      return ins.map(function (i) {
        return {
          vol: i.n.vol.gain.value, pan: i.n.pan ? i.n.pan.pan.value : null, filterHz: i.n.filt.frequency.value,
          reverb: i.n.revWet.gain.value, delay: i.n.dlyWet.gain.value, drive: i.n.driveWet.gain.value
        };
      });
    },
    playback: playbackState,
    undo: undoAuto,
    redo: redoAuto,
    undoDepth: function () { return UI.undo.length; },
    refresh: scheduleDecorate
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
