/* ============================================================================
   SPARK OPTIONAL AUTO-CORRECT v1.0.0 · Dec 25, 2026
   - Optional Timing Auto-Correct (MIDI Auto-Quantize, strictly OFF by default):
     Grid (1/4, 1/8, 1/8T, 1/16, 1/16T, 1/32), Strength (0-100%), Swing (0-65%),
     Auto-Quantize on Record, One-tap Quantize Selected Clip + Undo Quantize.
   - Quick Top-Level Pitch Auto-Correct Toggle (strictly OFF by default):
     Toggles active track's Auto-Tune (track.mfx.autotune.on) in sync with
     Spark Mixer FX Rack (#smfxWin) and Mixer strip FX badges, with quick open
     to the full Auto-Tune FX Modes panel.
   - Strictly professional UI, zero tracking, >= 44px touch targets,
     user-select: none, prefers-reduced-motion respected, 0px overflow.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkAutoCorrectV1) return;

  var VERSION = '1.0.0';
  var UNDO_LIMIT = 30;

  var GRIDS = [
    { id: '1/4',   label: '1/4',   beats: 1.0 },
    { id: '1/8',   label: '1/8',   beats: 0.5 },
    { id: '1/8T',  label: '1/8T',  beats: 1 / 3 },
    { id: '1/16',  label: '1/16',  beats: 0.25 },
    { id: '1/16T', label: '1/16T', beats: 1 / 6 },
    { id: '1/32',  label: '1/32',  beats: 0.125 }
  ];

  // Strictly OFF by default so Trevor plays with 100% natural human feel unless enabled
  var state = {
    timingOn: false,
    grid: '1/16',
    strength: 100,
    swing: 0,
    panelOpen: false
  };

  var undoStack = [];
  var ui = { win: null, els: {} };

  function $(id) { return document.getElementById(id); }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function MFX() { return window.sparkMixerFxRackV1 || null; }
  function LAB() { return window.galaSparkLab || null; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round4(x) { return Math.round(x * 10000) / 10000; }

  function gridMeta(id) {
    for (var i = 0; i < GRIDS.length; i++) {
      if (GRIDS[i].id === id) return GRIDS[i];
    }
    return GRIDS[3]; // 1/16
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (attrs[k] === false || attrs[k] == null) continue;
        if (k === 'class') n.className = attrs[k];
        else if (k === 'style') n.style.cssText = attrs[k];
        else n.setAttribute(k, String(attrs[k]));
      }
    }
    if (text != null) n.textContent = text;
    return n;
  }

  function toast(msg) {
    try {
      var t = $('sdToast') || document.querySelector('.sd-toast');
      if (t) {
        t.textContent = msg;
        t.classList.add('on');
        clearTimeout(t.__sacT);
        t.__sacT = setTimeout(function () { t.classList.remove('on'); }, 2400);
      }
    } catch (e) {}
  }

  /* ======================== ACTIVE TRACK & CLIP HELPERS ======================== */
  function getActiveRow() {
    var ag = AG();
    if (ag && typeof ag.getSelectedRow === 'function') {
      var r = ag.getSelectedRow();
      if (r && r.tr) return r;
    }
    var L = LAB();
    if (L && typeof L.getTracks === 'function') {
      var trs = L.getTracks() || [];
      if (trs.length) return { tr: trs[0], name: trs[0].name || 'Track 1', color: trs[0].color || '#39D5E8', key: 'tr:0' };
    }
    return null;
  }

  function getActiveClipInfo() {
    var ag = AG();
    if (!ag) return null;
    if (typeof ag.getSelectedClip === 'function') {
      var sel = ag.getSelectedClip();
      if (sel && sel.clip && sel.row) return sel;
    }
    var row = getActiveRow();
    if (row && typeof ag.ensureClips === 'function') {
      var clips = ag.ensureClips(row) || [];
      if (clips.length) return { row: row, clip: clips[0] };
    }
    return null;
  }

  function getActivePitchOn() {
    var row = getActiveRow();
    if (!row || !row.tr) return false;
    var mfx = MFX();
    if (mfx && typeof mfx.getState === 'function') {
      var st = mfx.getState(row.tr);
      return !!(st && !st.bypass && st.autotune && st.autotune.on);
    }
    return !!(row.tr.mfx && !row.tr.mfx.bypass && row.tr.mfx.autotune && row.tr.mfx.autotune.on);
  }

  /* ======================== QUANTIZE MATH ======================== */
  function quantizeBeat(beat, gridId, strengthPct, swingPct) {
    var b = Math.max(0, +beat || 0);
    var step = gridMeta(gridId).beats;
    var str = clamp(+strengthPct || 0, 0, 100) / 100;
    var sw = clamp(+swingPct || 0, 0, 65) / 100;
    if (str <= 0) return round4(b);

    var idx = Math.round(b / step);
    var target = idx * step;
    // Apply musical swing to odd grid subdivisions (e.g. 2nd, 4th 1/16th)
    if (sw > 0 && (Math.abs(idx) % 2 === 1)) {
      target += step * sw * 0.5;
    }
    if (target < 0) target = 0;
    return round4(b + (target - b) * str);
  }

  function quantizeNotesArray(notes, opts) {
    if (!Array.isArray(notes) || !notes.length) return { changed: 0 };
    var g = (opts && opts.grid) || state.grid;
    var str = (opts && opts.strength != null) ? opts.strength : state.strength;
    var sw = (opts && opts.swing != null) ? opts.swing : state.swing;
    var changed = 0;
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      if (!n || typeof n.beat !== 'number') continue;
      var nextB = quantizeBeat(n.beat, g, str, sw);
      if (Math.abs(nextB - n.beat) > 0.0001) {
        n.beat = nextB;
        changed++;
      }
    }
    return { changed: changed };
  }

  function persistAndRedraw(row) {
    var ag = AG();
    if (ag && row && typeof ag.syncTrackFromClips === 'function') {
      try { ag.syncTrackFromClips(row); } catch (e) {}
    }
    var L = LAB();
    if (L && typeof L.saveProj === 'function') {
      try { L.saveProj(); } catch (e) {}
    }
    try {
      if (window.sparkMidiEditorV1 && typeof window.sparkMidiEditorV1.refresh === 'function') {
        window.sparkMidiEditorV1.refresh();
      }
    } catch (e) {}
  }

  function quantizeClip(row, clip, opts) {
    if (!row || !clip || !Array.isArray(clip.notes) || !clip.notes.length) {
      return { ok: false, reason: 'no_notes', changed: 0 };
    }
    var before = JSON.parse(JSON.stringify(clip.notes));
    var res = quantizeNotesArray(clip.notes, opts);
    undoStack.push({
      row: row,
      clipId: clip.id,
      clip: clip,
      notes: before,
      label: (clip.name || row.name || 'Clip')
    });
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    persistAndRedraw(row);
    syncUi();
    return { ok: true, changed: res.changed, total: clip.notes.length, clipId: clip.id };
  }

  function quantizeSelectedClip(opts) {
    var info = getActiveClipInfo();
    if (!info) {
      toast('Select a MIDI clip in the Arranger to quantize.');
      return { ok: false, reason: 'no_clip', changed: 0 };
    }
    var res = quantizeClip(info.row, info.clip, opts);
    if (res.ok) {
      toast('⏱ Quantized ' + res.total + ' notes (' + ((opts && opts.grid) || state.grid) + ' · ' + Math.round((opts && opts.strength != null) ? opts.strength : state.strength) + '%)');
    } else {
      toast('Selected clip has no MIDI notes to quantize.');
    }
    return res;
  }

  function undoQuantize() {
    if (!undoStack.length) return { ok: false, reason: 'empty' };
    var snap = undoStack.pop();
    if (snap && snap.clip && Array.isArray(snap.notes)) {
      snap.clip.notes = JSON.parse(JSON.stringify(snap.notes));
      persistAndRedraw(snap.row);
      syncUi();
      toast('↩ Restored original timing on ' + (snap.label || 'clip'));
      return { ok: true, clipId: snap.clipId, restored: snap.notes.length };
    }
    syncUi();
    return { ok: false, reason: 'missing_clip' };
  }

  /* ======================== HOOK LIVE MIDI RECORDING ======================== */
  function hookCommitRecordedClip() {
    var ag = AG();
    if (!ag || typeof ag.commitRecordedClip !== 'function' || ag.commitRecordedClip.__sacWrapped) return false;
    var orig = ag.commitRecordedClip;
    var wrapped = function (r, startBeat, durationBeats, notes, drums) {
      var clip = orig.apply(this, arguments);
      if (clip && state.timingOn && Array.isArray(clip.notes) && clip.notes.length) {
        quantizeClip(r, clip, { grid: state.grid, strength: state.strength, swing: state.swing });
      }
      return clip;
    };
    wrapped.__sacWrapped = true;
    ag.commitRecordedClip = wrapped;
    return true;
  }

  /* ======================== QUICK PITCH AUTO-CORRECT ======================== */
  function togglePitchAutoCorrect(forceVal) {
    var row = getActiveRow();
    if (!row || !row.tr) {
      toast('No track selected for Pitch Auto-Correct.');
      return false;
    }
    var mfx = MFX();
    var cur = getActivePitchOn();
    var next = (forceVal === undefined) ? !cur : !!forceVal;
    if (mfx && typeof mfx.setState === 'function') {
      var patch = { autotune: { on: next } };
      if (next && row.tr.mfx && row.tr.mfx.bypass) patch.bypass = false;
      mfx.setState(row.tr, patch);
    } else {
      row.tr.mfx = row.tr.mfx || {};
      row.tr.mfx.autotune = row.tr.mfx.autotune || {};
      row.tr.mfx.autotune.on = next;
    }
    syncUi();
    toast('🎤 Pitch Auto-Correct ' + (next ? 'ON' : 'OFF') + ' · ' + (row.name || 'Track'));
    return next;
  }

  function openAutoTuneRack() {
    var row = getActiveRow();
    var mfx = MFX();
    if (!mfx) return false;
    closePanel();
    if (row && row.tr && typeof mfx.openForTrack === 'function') {
      return mfx.openForTrack(row.tr, row.key || null, row.name || row.tr.name || 'Track', row.color || '#39D5E8');
    }
    return false;
  }

  /* ======================== STYLES ======================== */
  function injectCss() {
    if ($('sacStyleV1')) return;
    var st = document.createElement('style');
    st.id = 'sacStyleV1';
    st.textContent = [
      '.sac-pill{min-height:44px;height:44px;padding:0 11px;border-radius:9px;border:1px solid rgba(140,170,255,.32);background:rgba(16,28,56,.88);color:#e6f4ff;font:700 12px/1 system-ui,-apple-system,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:5px;flex:none;white-space:nowrap;user-select:none;-webkit-user-select:none;transition:border-color .15s,background .15s,color .15s}',
      '.sac-pill:hover{border-color:rgba(57,213,232,.65)}',
      '.sac-pill[aria-pressed="true"],.sac-pill.sac-on{border-color:#22D3EE!important;background:rgba(34,211,238,.20)!important;color:#8cf4ff!important;box-shadow:0 0 12px rgba(34,211,238,.22)}',
      '.sac-pill.sac-pitch-on{border-color:#F2D479!important;background:rgba(242,212,121,.20)!important;color:#FFE79B!important;box-shadow:0 0 12px rgba(242,212,121,.22)}',
      '.sac-fx-mini{min-height:44px;height:44px;min-width:44px;padding:0 10px;border-radius:9px;border:1px solid rgba(242,212,121,.45);background:rgba(242,212,121,.12);color:#f2d479;font:800 12px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;flex:none;white-space:nowrap;user-select:none;-webkit-user-select:none}',
      '.sac-fx-mini:hover{background:rgba(242,212,121,.22);border-color:#f2d479}',
      '#sdPlayModeRow .sac-pill,#sdgPhoneBar .sac-pill{min-height:44px;height:44px;padding:0 9px;font-size:12px}',
      '#sawDock .swm-menu > .sac-menu-item{border-color:rgba(57,213,232,.55)!important;color:#d9f7fc!important;font-weight:800!important;min-height:44px!important}',
      '#sacWin{position:fixed;z-index:10025;width:420px;max-width:calc(100vw - 20px);max-height:calc(100vh - 84px);overflow-y:auto;border-radius:14px;background:linear-gradient(180deg,rgba(10,18,38,.98),rgba(6,11,25,.98));border:1px solid rgba(57,213,232,.42);box-shadow:0 20px 56px rgba(0,0,0,.68);color:#eaf4ff;font-family:system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none}',
      '#sacWin[hidden]{display:none!important}',
      '.sac-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(140,170,255,.18);background:rgba(15,27,54,.85);border-radius:14px 14px 0 0}',
      '.sac-title{font:800 14px/1.2 system-ui,sans-serif;color:#eef6ff;display:flex;align-items:center;gap:7px}',
      '.sac-close{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(140,170,255,.28);background:rgba(20,34,68,.85);color:#eef6ff;font:700 16px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none}',
      '.sac-close:hover{border-color:#22D3EE;color:#7deefc}',
      '.sac-body{padding:12px;display:flex;flex-direction:column;gap:12px}',
      '.sac-card{padding:12px;border-radius:12px;background:rgba(13,24,48,.78);border:1px solid rgba(140,170,255,.2);display:flex;flex-direction:column;gap:10px}',
      '.sac-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.sac-card-title{font:800 13px/1.2 system-ui,sans-serif;color:#7deefc}',
      '.sac-card-sub{font:500 11.5px/1.35 system-ui,sans-serif;color:rgba(216,232,255,.74)}',
      '.sac-toggle{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(140,170,255,.35);background:rgba(18,30,60,.9);color:#dbeaff;font:800 12.5px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;user-select:none;-webkit-user-select:none}',
      '.sac-toggle[aria-pressed="true"]{border-color:#22D3EE;background:rgba(34,211,238,.22);color:#8ff6ff}',
      '.sac-grid-row{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}',
      '.sac-grid-btn{min-height:44px;border-radius:9px;border:1px solid rgba(140,170,255,.28);background:rgba(14,25,52,.9);color:#dbeaff;font:800 12px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none}',
      '.sac-grid-btn[aria-pressed="true"]{border-color:#22D3EE;background:rgba(34,211,238,.24);color:#8ff6ff}',
      '.sac-param{display:flex;flex-direction:column;gap:4px}',
      '.sac-param-top{display:flex;align-items:center;justify-content:space-between;font:700 12px/1.2 system-ui,sans-serif;color:#dbeaff}',
      '.sac-param-val{color:#7deefc;font-variant-numeric:tabular-nums}',
      '.sac-range{width:100%;min-height:44px;accent-color:#22D3EE;cursor:pointer;margin:0}',
      '.sac-actions{display:grid;grid-template-columns:1fr auto;gap:8px}',
      '.sac-btn-primary{min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #22D3EE;background:linear-gradient(180deg,rgba(34,211,238,.28),rgba(34,211,238,.14));color:#eafcff;font:800 12.5px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;user-select:none;-webkit-user-select:none}',
      '.sac-btn-primary:hover{background:linear-gradient(180deg,rgba(34,211,238,.38),rgba(34,211,238,.20))}',
      '.sac-btn-sec{min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(140,170,255,.32);background:rgba(18,30,60,.85);color:#dbeaff;font:700 12.5px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;user-select:none;-webkit-user-select:none}',
      '.sac-btn-sec:disabled{opacity:.42;cursor:not-allowed}',
      '.sac-pitch-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.sac-pitch-row .sac-toggle{flex:1;min-width:160px}',
      '.sac-pitch-row .sac-toggle[aria-pressed="true"]{border-color:#F2D479;background:rgba(242,212,121,.22);color:#FFE79B}',
      '.sac-status{font:600 11.5px/1.35 system-ui,sans-serif;color:rgba(180,224,255,.82)}',
      '@media (max-width:480px){.sac-grid-row{grid-template-columns:repeat(3,1fr)}.sac-actions{grid-template-columns:1fr}}',
      '@media (prefers-reduced-motion:reduce){.sac-pill,.sac-toggle,.sac-grid-btn,.sac-btn-primary{transition:none!important}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  /* ======================== FLOATING POPOVER / PANEL ======================== */
  function buildPanel() {
    if (ui.win) return ui.win;
    injectCss();

    var win = el('div', { id: 'sacWin', role: 'dialog', 'aria-label': 'Auto-Correct Controls', hidden: 'true' });

    var head = el('div', { class: 'sac-head' });
    head.appendChild(el('div', { class: 'sac-title' }, '⏱ Auto-Correct (Timing & Pitch)'));
    var closeBtn = el('button', { type: 'button', class: 'sac-close', id: 'sacCloseBtn', 'aria-label': 'Close Auto-Correct panel' }, '✕');
    closeBtn.addEventListener('click', closePanel);
    head.appendChild(closeBtn);
    win.appendChild(head);

    var body = el('div', { class: 'sac-body' });

    // Card 1: Timing Auto-Correct (MIDI Auto-Quantize)
    var tCard = el('div', { class: 'sac-card', id: 'sacTimingCard' });
    var tHead = el('div', { class: 'sac-card-head' });
    var tTitleW = el('div', null);
    tTitleW.appendChild(el('div', { class: 'sac-card-title' }, '⏱ Timing Auto-Correct (MIDI Quantize)'));
    tTitleW.appendChild(el('div', { class: 'sac-card-sub' }, 'Optional — OFF by default for natural human feel'));
    var recToggle = el('button', { type: 'button', class: 'sac-toggle', id: 'sacRecToggle', 'aria-pressed': 'false' }, 'Auto-Quantize on Record: OFF');
    recToggle.addEventListener('click', function () {
      state.timingOn = !state.timingOn;
      syncUi();
    });
    tHead.appendChild(tTitleW);
    tHead.appendChild(recToggle);
    tCard.appendChild(tHead);

    // Grid buttons
    tCard.appendChild(el('div', { class: 'sac-param-top' }, 'Quantize Grid'));
    var gridRow = el('div', { class: 'sac-grid-row', id: 'sacGridBtns', role: 'group', 'aria-label': 'Quantize grid' });
    var gridBtns = {};
    GRIDS.forEach(function (g) {
      var gb = el('button', { type: 'button', class: 'sac-grid-btn', 'data-sac-grid': g.id, 'aria-pressed': state.grid === g.id ? 'true' : 'false' }, g.label);
      gb.addEventListener('click', function () {
        state.grid = g.id;
        syncUi();
      });
      gridBtns[g.id] = gb;
      gridRow.appendChild(gb);
    });
    tCard.appendChild(gridRow);

    // Strength slider
    var strWrap = el('div', { class: 'sac-param' });
    var strTop = el('div', { class: 'sac-param-top' });
    strTop.appendChild(el('label', { for: 'sacStrength' }, 'Strength'));
    var strVal = el('span', { class: 'sac-param-val', id: 'sacStrengthVal' }, '100%');
    strTop.appendChild(strVal);
    var strInput = el('input', { type: 'range', class: 'sac-range', id: 'sacStrength', min: '0', max: '100', step: '1', value: String(state.strength) });
    strInput.addEventListener('input', function () {
      state.strength = clamp(parseInt(strInput.value, 10) || 0, 0, 100);
      syncUi();
    });
    strWrap.appendChild(strTop);
    strWrap.appendChild(strInput);
    tCard.appendChild(strWrap);

    // Swing slider
    var swWrap = el('div', { class: 'sac-param' });
    var swTop = el('div', { class: 'sac-param-top' });
    swTop.appendChild(el('label', { for: 'sacSwing' }, 'Swing'));
    var swVal = el('span', { class: 'sac-param-val', id: 'sacSwingVal' }, '0%');
    swTop.appendChild(swVal);
    var swInput = el('input', { type: 'range', class: 'sac-range', id: 'sacSwing', min: '0', max: '65', step: '1', value: String(state.swing) });
    swInput.addEventListener('input', function () {
      state.swing = clamp(parseInt(swInput.value, 10) || 0, 0, 65);
      syncUi();
    });
    swWrap.appendChild(swTop);
    swWrap.appendChild(swInput);
    tCard.appendChild(swWrap);

    // One-tap Quantize Selected Clip + Undo Quantize
    var actRow = el('div', { class: 'sac-actions' });
    var qClipBtn = el('button', { type: 'button', class: 'sac-btn-primary', id: 'sacQuantClipBtn' }, '⏱ Quantize Selected Clip');
    qClipBtn.addEventListener('click', function () { quantizeSelectedClip(); });
    var undoBtn = el('button', { type: 'button', class: 'sac-btn-sec', id: 'sacUndoBtn', disabled: 'true' }, '↩ Undo Quantize');
    undoBtn.addEventListener('click', function () { undoQuantize(); });
    actRow.appendChild(qClipBtn);
    actRow.appendChild(undoBtn);
    tCard.appendChild(actRow);

    var clipStatus = el('div', { class: 'sac-status', id: 'sacClipStatus' }, 'Ready');
    tCard.appendChild(clipStatus);
    body.appendChild(tCard);

    // Card 2: Quick Pitch Auto-Correct (Active Track)
    var pCard = el('div', { class: 'sac-card', id: 'sacPitchCard' });
    var pTitleW = el('div', null);
    pTitleW.appendChild(el('div', { class: 'sac-card-title' }, '🎤 Quick Pitch Auto-Correct'));
    var pitchSub = el('div', { class: 'sac-card-sub', id: 'sacPitchTrackSub' }, 'Active track — OFF by default');
    pTitleW.appendChild(pitchSub);
    pCard.appendChild(pTitleW);

    var pRow = el('div', { class: 'sac-pitch-row' });
    var pitchToggle = el('button', { type: 'button', class: 'sac-toggle', id: 'sacPanelPitchToggle', 'aria-pressed': 'false' }, '🎤 Pitch Auto-Correct: OFF');
    pitchToggle.addEventListener('click', function () { togglePitchAutoCorrect(); });
    var openFxBtn = el('button', { type: 'button', class: 'sac-fx-mini', id: 'sacOpenAtFxBtn' }, '🎛 Auto-Tune FX Modes');
    openFxBtn.addEventListener('click', openAutoTuneRack);
    pRow.appendChild(pitchToggle);
    pRow.appendChild(openFxBtn);
    pCard.appendChild(pRow);
    body.appendChild(pCard);

    win.appendChild(body);
    document.body.appendChild(win);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.panelOpen) {
        e.stopPropagation();
        closePanel();
      }
    }, true);

    ui.win = win;
    ui.els = {
      recToggle: recToggle,
      gridBtns: gridBtns,
      strInput: strInput,
      strVal: strVal,
      swInput: swInput,
      swVal: swVal,
      qClipBtn: qClipBtn,
      undoBtn: undoBtn,
      clipStatus: clipStatus,
      pitchSub: pitchSub,
      pitchToggle: pitchToggle,
      openFxBtn: openFxBtn
    };
    return win;
  }

  function placePanel() {
    var win = ui.win;
    if (!win) return;
    var vw = window.innerWidth || 1024;
    var w = Math.min(420, vw - 20);
    win.style.width = w + 'px';
    win.style.left = Math.max(10, Math.round((vw - w) / 2)) + 'px';
    win.style.top = (vw <= 640 ? '54px' : '64px');
  }

  function openPanel() {
    var win = buildPanel();
    state.panelOpen = true;
    win.hidden = false;
    var d = $('sawDock');
    if (d && d.classList.contains('saw-open')) {
      var t = $('sawDrawerToggle');
      if (t) t.click();
    }
    placePanel();
    syncUi();
  }

  function closePanel() {
    state.panelOpen = false;
    if (ui.win) ui.win.hidden = true;
    syncUi();
  }

  function togglePanel() {
    if (state.panelOpen) closePanel(); else openPanel();
  }

  /* ======================== TOOLBAR MOUNTING (DESKTOP + IPHONE) ======================== */
  function makeTimingPill(id) {
    var b = el('button', {
      type: 'button',
      id: id,
      class: 'sac-pill',
      'aria-pressed': 'false',
      'aria-expanded': 'false',
      'aria-controls': 'sacWin',
      'aria-label': 'Timing Auto-Correct options'
    }, '⏱ Auto-Correct: OFF');
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePanel();
    });
    return b;
  }

  function makePitchPill(id) {
    var b = el('button', {
      type: 'button',
      id: id,
      class: 'sac-pill',
      'aria-pressed': 'false',
      'aria-label': 'Toggle Pitch Auto-Correct for active track'
    }, '🎤 Pitch: OFF');
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePitchAutoCorrect();
    });
    return b;
  }

  function mountButtons() {
    injectCss();

    // 1. Desktop Arranger toolbar (#sdTools)
    var tools = $('sdTools');
    if (tools) {
      var anchor = $('sarDeskBtn') || $('swmMixerBtn');
      if (!$('sacTimingBtn')) {
        var tb = makeTimingPill('sacTimingBtn');
        if (anchor && anchor.parentNode === tools) tools.insertBefore(tb, anchor.nextSibling);
        else tools.appendChild(tb);
      }
      if (!$('sacPitchBtn')) {
        var pb = makePitchPill('sacPitchBtn');
        var tbtn = $('sacTimingBtn');
        if (tbtn && tbtn.parentNode === tools) tools.insertBefore(pb, tbtn.nextSibling);
        else tools.appendChild(pb);
      }
      if (!$('sacPitchFxBtn')) {
        var fxBtn = el('button', {
          type: 'button',
          id: 'sacPitchFxBtn',
          class: 'sac-fx-mini',
          title: 'Open Auto-Tune FX Modes for active track',
          'aria-label': 'Open Auto-Tune FX Modes'
        }, '🎛 AT FX');
        fxBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          openAutoTuneRack();
        });
        var pbtn = $('sacPitchBtn');
        if (pbtn && pbtn.parentNode === tools) tools.insertBefore(fxBtn, pbtn.nextSibling);
        else tools.appendChild(fxBtn);
      }
    }

    // 2. iPhone Arranger compact toolbar (#sdgPhoneBar)
    var phoneBar = $('sdgPhoneBar');
    if (phoneBar) {
      if (!$('sacPhoneTimingBtn')) phoneBar.appendChild(makeTimingPill('sacPhoneTimingBtn'));
      if (!$('sacPhonePitchBtn')) phoneBar.appendChild(makePitchPill('sacPhonePitchBtn'));
    }

    // 3. Play mode toolbar (#sdPlayModeRow) — Desktop & iPhone
    var playRow = $('sdPlayModeRow');
    if (playRow) {
      if (!$('sacPlayTimingBtn')) playRow.appendChild(makeTimingPill('sacPlayTimingBtn'));
      if (!$('sacPlayPitchBtn')) playRow.appendChild(makePitchPill('sacPlayPitchBtn'));
    }

    // 4. Windows dropdown menu (#sawDock > .swm-menu)
    var dock = $('sawDock');
    var menu = dock && dock.querySelector(':scope > .swm-menu');
    if (menu && !menu.querySelector('.sac-menu-item')) {
      var mBtn = el('button', {
        type: 'button',
        class: 'saw-win sac-menu-item',
        'aria-label': 'Open Auto-Correct options'
      }, '⏱ Auto-Correct');
      mBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        setTimeout(openPanel, 0);
      });
      menu.appendChild(mBtn);
    }
  }

  /* ======================== SYNC UI ======================== */
  function syncUi() {
    var timingLabel = state.timingOn ? ('⏱ Auto-Correct: ' + state.grid) : '⏱ Auto-Correct: OFF';
    var pitchOn = getActivePitchOn();
    var pitchLabel = pitchOn ? '🎤 Pitch: ON' : '🎤 Pitch: OFF';
    var row = getActiveRow();
    var trackName = row ? (row.name || (row.tr && row.tr.name) || 'Track') : 'Track';

    ['sacTimingBtn', 'sacPhoneTimingBtn', 'sacPlayTimingBtn'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.textContent = timingLabel;
      b.setAttribute('aria-pressed', state.timingOn ? 'true' : 'false');
      b.setAttribute('aria-expanded', state.panelOpen ? 'true' : 'false');
      b.classList.toggle('sac-on', state.timingOn);
    });

    ['sacPitchBtn', 'sacPhonePitchBtn', 'sacPlayPitchBtn'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.textContent = pitchLabel;
      b.setAttribute('aria-pressed', pitchOn ? 'true' : 'false');
      b.classList.toggle('sac-pitch-on', pitchOn);
      b.title = 'Pitch Auto-Correct (' + trackName + ')';
    });

    var E = ui.els;
    if (E && E.recToggle) {
      E.recToggle.textContent = state.timingOn ? 'Auto-Quantize on Record: ON' : 'Auto-Quantize on Record: OFF';
      E.recToggle.setAttribute('aria-pressed', state.timingOn ? 'true' : 'false');
      GRIDS.forEach(function (g) {
        if (E.gridBtns[g.id]) E.gridBtns[g.id].setAttribute('aria-pressed', state.grid === g.id ? 'true' : 'false');
      });
      E.strInput.value = String(state.strength);
      E.strVal.textContent = Math.round(state.strength) + '%';
      E.swInput.value = String(state.swing);
      E.swVal.textContent = Math.round(state.swing) + '%';
      E.undoBtn.disabled = undoStack.length === 0;

      var info = getActiveClipInfo();
      if (info && info.clip) {
        var nCnt = Array.isArray(info.clip.notes) ? info.clip.notes.length : 0;
        E.clipStatus.textContent = 'Target clip: ' + (info.clip.name || info.row.name) + ' (' + nCnt + ' notes)';
      } else {
        E.clipStatus.textContent = 'No MIDI clip selected yet — record or create a clip first.';
      }

      E.pitchSub.textContent = 'Active track: ' + trackName + ' (OFF by default)';
      E.pitchToggle.textContent = pitchOn ? ('🎤 Pitch Auto-Correct: ON (' + trackName + ')') : ('🎤 Pitch Auto-Correct: OFF (' + trackName + ')');
      E.pitchToggle.setAttribute('aria-pressed', pitchOn ? 'true' : 'false');
    }
  }

  /* ======================== BOOT & PUBLIC API ======================== */
  function wire() {
    mountButtons();
    hookCommitRecordedClip();
    syncUi();
  }

  function init() {
    wire();
    setTimeout(wire, 400);
    setTimeout(wire, 1200);
    window.addEventListener('spark:mfx-updated', syncUi);
    window.addEventListener('resize', function () {
      if (state.panelOpen) placePanel();
    });
    document.addEventListener('click', function () {
      setTimeout(syncUi, 60);
    }, true);
    setInterval(function () {
      if (!$('sacTimingBtn') && $('sdTools')) mountButtons();
      if (!$('sacPhoneTimingBtn') && $('sdgPhoneBar')) mountButtons();
      hookCommitRecordedClip();
      syncUi();
    }, 1500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.sparkAutoCorrectV1 = {
    version: VERSION,
    GRIDS: GRIDS,
    getState: function () {
      return {
        timingOn: state.timingOn,
        grid: state.grid,
        strength: state.strength,
        swing: state.swing,
        panelOpen: state.panelOpen,
        pitchOn: getActivePitchOn(),
        undoCount: undoStack.length
      };
    },
    setTimingOn: function (on) { state.timingOn = !!on; syncUi(); return state.timingOn; },
    setGrid: function (g) { state.grid = gridMeta(g).id; syncUi(); return state.grid; },
    setStrength: function (v) { state.strength = clamp(Math.round(+v || 0), 0, 100); syncUi(); return state.strength; },
    setSwing: function (v) { state.swing = clamp(Math.round(+v || 0), 0, 65); syncUi(); return state.swing; },
    quantizeBeat: quantizeBeat,
    quantizeNotes: quantizeNotesArray,
    quantizeSelectedClip: quantizeSelectedClip,
    undoQuantize: undoQuantize,
    togglePitchAutoCorrect: togglePitchAutoCorrect,
    openPanel: openPanel,
    closePanel: closePanel,
    openAutoTuneRack: openAutoTuneRack,
    syncUi: syncUi
  };
})();
