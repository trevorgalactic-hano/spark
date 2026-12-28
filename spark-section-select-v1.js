/* =============================================================================
   SPARK ARRANGER SECTION SELECT (MARQUEE) TOOL v1.0.0 · Dec 26, 2026
   - Toolbar toggle button (⬚ Section) on Desktop & iPhone (≥44px tap target)
   - Drag-select whole bar sections across one or multiple tracks (mouse + touch)
   - Click anywhere on the Arranger bar ruler to position the playhead cleanly
     at that bar and paste right at the playhead (📌 Paste at Bar X / ⌘V / Ctrl+V)
   - Floating viewport-bounded Section Action Bar:
     All Tracks | Copy | Paste at Bar X | Duplicate | Cut | Delete | Clear
   - Persistent Paste Pill after copying so you can click a bar and paste anytime
   - Clean clip/MIDI/drum/audio slicing, automation point copy/paste,
     timeline auto-expansion, and full Undo/Redo compatibility
   ============================================================================= */
(function () {
  'use strict';
  if (window.sparkSectionSelectV1) return;

  var VERSION = '1.0.0';
  var active = false;
  var selection = null;   /* { startBar, endBar, trackKeys: string[] } (1-based inclusive bars) */
  var clipboard = null;   /* { bars, durBeats, startBar, endBar, entries: [...] } */
  var drag = null;
  var lastPlayheadBeat = null;
  var booted = false;
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function LAB() { return window.galaSparkLab || null; }
  function isPhone() { return window.matchMedia('(max-width:900px)').matches; }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function round4(x) { return Math.round(x * 10000) / 10000; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function uid(p) { return (p || 'sec') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }

  function getBeatsPerBar() {
    var ag = AG();
    if (ag && typeof ag.getMeter === 'function') {
      var m = ag.getMeter();
      if (m && m.beatsPerBar) return m.beatsPerBar;
    }
    return 4;
  }

  function pxPerBeat() {
    var ag = AG();
    if (ag && typeof ag.pxPerBeat === 'function') return ag.pxPerBeat();
    var sd = SD();
    var ppb = (sd && sd.ppb) || (isPhone() ? 60 : 72);
    return ppb / getBeatsPerBar();
  }

  function beatToPx(beat) { return beat * pxPerBeat(); }
  function pxToBeat(px) { return Math.max(0, px / pxPerBeat()); }

  function getRows() {
    var sd = SD();
    if (sd && typeof sd.rows === 'function') return sd.rows() || [];
    return [];
  }

  function getRowKey(r) {
    var sd = SD();
    if (sd && typeof sd.rowKey === 'function') return sd.rowKey(r);
    return r ? (r.key || r.id || String(r.idx || 0)) : '';
  }

  function findRowByKey(rk) {
    var rs = getRows();
    for (var i = 0; i < rs.length; i++) {
      if (getRowKey(rs[i]) === rk) return rs[i];
    }
    return null;
  }

  function getPlayheadBeat() {
    var sd = SD();
    if (sd && isFinite(+sd.cursor) && +sd.cursor >= 0) {
      return +sd.cursor / 4;
    }
    var ag = AG();
    if (ag && typeof ag.getState === 'function') {
      var st = ag.getState();
      if (st && isFinite(+st.cursorBeat)) return +st.cursorBeat;
    }
    return lastPlayheadBeat != null ? lastPlayheadBeat : 0;
  }

  function getPlayheadBar() {
    var bpb = getBeatsPerBar();
    var beat = Math.max(0, getPlayheadBeat());
    return Math.floor((beat + 1e-4) / bpb) + 1;
  }

  function setPlayheadBeat(beat) {
    var bpb = getBeatsPerBar();
    var safeBeat = Math.max(0, round3(beat));
    lastPlayheadBeat = safeBeat;
    var step = round3(safeBeat * 4);
    var sd = SD();
    var ag = AG();
    if (ag && typeof ag.ensureTimelineBars === 'function') {
      var barNum = Math.floor(safeBeat / bpb) + 1;
      var curBars = (ag.getState && ag.getState().totalBars) || 16;
      if (barNum + 3 > curBars) {
        try { ag.ensureTimelineBars(barNum + 4, { live: true }); } catch (e) {}
      }
    }
    if (sd) {
      sd.cursor = step;
      if (typeof sd.movePlayhead === 'function') {
        try { sd.movePlayhead(step); } catch (e) {}
      }
    }
    var ph = $('sdPlayhead');
    if (ph) {
      ph.style.left = beatToPx(safeBeat).toFixed(2) + 'px';
    }
    var bar = Math.floor((safeBeat + 1e-4) / bpb) + 1;
    var rem = safeBeat - (bar - 1) * bpb;
    var beatInBar = Math.floor(rem + 1e-4) + 1;
    var posHtml = bar + '.' + beatInBar + '.1';
    ['sdPosBig', 'sdPosBigP'].forEach(function (id) {
      var el = $(id);
      if (el) el.innerHTML = posHtml;
    });
    updateUI();
    return bar;
  }

  function setPlayheadBar(bar) {
    var b = Math.max(1, Math.floor(+bar || 1));
    return setPlayheadBeat((b - 1) * getBeatsPerBar());
  }

  function toast(msg, ms) {
    var t = $('sssToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'sssToast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2400);
  }

  /* HB-116: turning Section Select OFF removes its "Section Select ON" banner immediately. */
  function hideOnToast() {
    clearTimeout(toastTimer);
    toastTimer = null;
    var t = $('sssToast');
    if (t && /Section Select ON/.test(t.textContent || '')) {
      t.classList.remove('show');
      t.textContent = '';
    }
  }

  function markUndoUserActivity() {
    try { window.dispatchEvent(new Event('change')); } catch (e) {}
  }

  function isTypingTarget(t) {
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    if (tag === 'input') {
      var type = (t.getAttribute('type') || 'text').toLowerCase();
      if (/^(range|checkbox|radio|button|submit|color)$/.test(type)) return false;
      return true;
    }
    if (tag === 'textarea' || tag === 'select' || t.isContentEditable) return true;
    if (t.closest && t.closest('[contenteditable="true"], .sw-modal, #swModal')) return true;
    return false;
  }

  function isOtherModalOrEditorOpen() {
    var app = $('sdApp');
    if (app) {
      var pv = app.getAttribute('data-pv');
      if (isPhone() && pv && pv !== 'arr') return true;
    }
    /* Check if MIDI Editor / Song Writer / open modal is active */
    var ed = $('sdEd') || $('sdMidiEditor');
    if (ed && ed.offsetParent !== null && !ed.hidden && getComputedStyle(ed).display !== 'none') {
      var arr = $('sdArr');
      if (!arr || arr.offsetParent === null) return true;
    }
    var sw = document.querySelector('#swWindow, #sparkSongWriterWin, .sw-open');
    if (sw && sw.offsetParent !== null && getComputedStyle(sw).display !== 'none') return true;
    return false;
  }

  /* ======================== CSS ======================== */
  function injectCSS() {
    if ($('sssCSS')) return;
    var st = document.createElement('style');
    st.id = 'sssCSS';
    st.textContent = [
      '.sss-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:44px;height:44px;padding:0 11px;border-radius:10px;border:1px solid rgba(34,211,238,.42);background:linear-gradient(180deg,rgba(16,28,52,.92),rgba(10,18,36,.95));color:#d8f4ff;font:700 12.5px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;white-space:nowrap;flex:none;transition:background .15s,border-color .15s,color .15s,box-shadow .15s;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
      '.sss-btn:hover{border-color:#22D3EE;color:#fff}',
      '.sss-btn.on{color:#fff;border-color:#22D3EE;background:linear-gradient(180deg,rgba(34,211,238,.34),rgba(14,116,144,.42));box-shadow:0 0 0 1px rgba(34,211,238,.48),0 0 14px rgba(34,211,238,.32)}',
      '.sss-btn:focus-visible{outline:2px solid #8DEBFA;outline-offset:2px}',
      '#sdApp.sss-active #sdLanes .lane, #sdApp.sss-active #sdArrInner .lane{cursor:crosshair!important;user-select:none!important;-webkit-user-select:none!important;touch-action:none!important}',
      '#sdApp.sss-active #sdLanes .lane .clip, #sdApp.sss-active #sdArrInner .lane .clip{pointer-events:none!important}',
      '#sdApp.sss-active #sdRulerScroll, #sdApp.sss-has-clip #sdRulerScroll{cursor:pointer!important}',
      '#sdApp.sss-active #sdRuler .bar:hover, #sdApp.sss-has-clip #sdRuler .bar:hover{background:rgba(34,211,238,.14)}',
      '.sss-lane-hl{position:absolute;top:0;bottom:0;pointer-events:none;z-index:26;background:linear-gradient(180deg,rgba(34,211,238,.23),rgba(212,175,55,.15));border-left:2px solid #22D3EE;border-right:2px solid #22D3EE;box-sizing:border-box}',
      '.sss-lane-hl.sss-hl-top{border-top:2px solid #22D3EE;box-shadow:inset 0 6px 14px -6px rgba(34,211,238,.55)}',
      '.sss-lane-hl.sss-hl-bot{border-bottom:2px solid #22D3EE;box-shadow:inset 0 -6px 14px -6px rgba(34,211,238,.55)}',
      '.sss-hl-badge{position:absolute;top:3px;left:5px;padding:2px 7px;border-radius:6px;background:rgba(6,14,30,.92);border:1px solid rgba(34,211,238,.72);color:#9BF3FF;font:700 10.5px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.02em;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.45)}',
      '#sssActionBar{position:fixed;z-index:9600;display:none;align-items:center;flex-wrap:wrap;gap:6px;padding:8px 10px;border-radius:14px;background:rgba(9,14,28,.96);border:1px solid rgba(34,211,238,.72);box-shadow:0 12px 34px rgba(0,0,0,.64),0 0 18px rgba(34,211,238,.24);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);max-width:calc(100vw - 16px);box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#sssActionBar.show{display:flex}',
      '#sssActionBar .sss-lbl{padding:4px 9px;border-radius:8px;background:rgba(34,211,238,.14);border:1px solid rgba(34,211,238,.36);color:#9BF3FF;font:700 12px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;white-space:nowrap}',
      '#sssActionBar .sss-ab{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:38px;padding:0 10px;border-radius:9px;border:1px solid rgba(148,163,184,.34);background:linear-gradient(180deg,#1a2440,#10172b);color:#eef6ff;font:700 12px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s,transform .08s;-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
      '#sssActionBar .sss-ab:hover:not(:disabled){border-color:#22D3EE;background:linear-gradient(180deg,#24345c,#15203b);color:#fff}',
      '#sssActionBar .sss-ab:active:not(:disabled){transform:translateY(1px)}',
      '#sssActionBar .sss-ab:disabled{opacity:.38;cursor:not-allowed}',
      '#sssActionBar .sss-ab.sss-primary{border-color:rgba(212,175,55,.8);background:linear-gradient(180deg,rgba(212,175,55,.28),rgba(161,126,28,.34));color:#FFF1B8}',
      '#sssActionBar .sss-ab.sss-primary:hover:not(:disabled){border-color:#FFE58A;background:linear-gradient(180deg,rgba(212,175,55,.42),rgba(161,126,28,.46));color:#fff}',
      '#sssActionBar .sss-ab.sss-danger{border-color:rgba(248,113,113,.5);color:#fecaca}',
      '#sssActionBar .sss-ab.sss-danger:hover:not(:disabled){border-color:#f87171;background:rgba(153,27,27,.45);color:#fff}',
      '#sssActionBar .sss-ab.sss-close{min-width:36px;padding:0 9px;color:#cbd5e1}',
      '#sssPastePill{position:fixed;z-index:9550;left:50%;bottom:16px;transform:translateX(-50%);display:none;align-items:center;gap:6px;padding:6px 8px 6px 10px;border-radius:999px;background:rgba(9,14,28,.96);border:1px solid rgba(212,175,55,.82);box-shadow:0 10px 28px rgba(0,0,0,.6),0 0 14px rgba(212,175,55,.22);max-width:calc(100vw - 16px);box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
      '#sssPastePill.show{display:flex}',
      '#sssPastePill .sss-pp-go{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 12px;border-radius:999px;border:1px solid rgba(212,175,55,.7);background:linear-gradient(180deg,rgba(212,175,55,.32),rgba(161,126,28,.38));color:#FFF1B8;font:700 12.5px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:calc(100vw - 74px)}',
      '#sssPastePill .sss-pp-go:hover{border-color:#FFE58A;color:#fff}',
      '#sssPastePill .sss-pp-x{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:999px;border:1px solid rgba(148,163,184,.3);background:rgba(30,41,59,.7);color:#cbd5e1;font:700 13px/1 system-ui,sans-serif;cursor:pointer;flex:none}',
      '#sssToast{position:fixed;left:50%;top:72px;transform:translate(-50%,-6px);z-index:2147483001;padding:8px 14px;border-radius:999px;background:rgba(10,16,30,.96);border:1px solid rgba(34,211,238,.75);color:#ccf6ff;font:700 13px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;pointer-events:none;opacity:0;transition:opacity .18s,transform .18s;box-shadow:0 6px 22px rgba(0,0,0,.5);white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis}',
      '#sssToast.show{opacity:1;transform:translate(-50%,0)}',
      '@media (max-width:900px){',
      '  #sssActionBar{padding:7px 8px;gap:5px;justify-content:center}',
      '  #sssActionBar .sss-ab{min-height:40px;padding:0 9px;font-size:12px}',
      '  #sssActionBar .sss-lbl{font-size:11.5px;padding:4px 8px}',
      '  #sssToast{top:118px}',
      '}',
      '@media (prefers-reduced-motion:reduce){.sss-btn,#sssActionBar .sss-ab,#sssToast{transition:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ======================== TOOLBAR BUTTONS ======================== */
  function mountButtons() {
    var tools = $('sdTools');
    if (tools) {
      var b = $('sssSecBtn');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.id = 'sssSecBtn';
        b.className = 'sss-btn';
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', 'Section Select: drag across bars and tracks to copy, paste, duplicate, or cut whole sections');
        b.title = 'Section Select: drag across bars & tracks to copy/paste whole sections';
        b.innerHTML = '<span aria-hidden="true">⬚</span> Section';
        b.addEventListener('click', function (e) {
          e.preventDefault();
          setActive(!active);
        });
      }
      /* Mount once near the front of #sdTools (never ping-pong with other MutationObservers) */
      if (b.parentNode !== tools) {
        var saw = $('sawDock');
        var desiredAfter = (saw && saw.parentNode === tools) ? saw.nextSibling : tools.firstChild;
        tools.insertBefore(b, desiredAfter);
      }
    }

    var ph = $('sdgPhoneBar');
    if (ph && !$('sssSecBtnP')) {
      var p = document.createElement('button');
      p.type = 'button';
      p.id = 'sssSecBtnP';
      p.className = 'sss-btn';
      p.setAttribute('aria-pressed', 'false');
      p.setAttribute('aria-label', 'Section Select: drag across bars and tracks to copy or paste whole sections');
      p.innerHTML = '<span aria-hidden="true">⬚</span> Section';
      var autoP = $('satAutoBtnP');
      if (autoP && autoP.parentNode === ph) ph.insertBefore(p, autoP.nextSibling);
      else ph.insertBefore(p, ph.firstChild);
      p.addEventListener('click', function (e) {
        e.preventDefault();
        setActive(!active);
      });
    }
    paintButtons();
  }

  function paintButtons() {
    ['sssSecBtn', 'sssSecBtnP'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.classList.toggle('on', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    var app = $('sdApp');
    if (app) {
      app.classList.toggle('sss-active', active);
      app.classList.toggle('sss-has-clip', !!clipboard);
    }
  }

  /* ======================== FLOATING ACTION BAR & PASTE PILL ======================== */
  function ensureActionBar() {
    var bar = $('sssActionBar');
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'sssActionBar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Arranger section actions');
    bar.innerHTML =
      '<span class="sss-lbl" id="sssSelLabel">Bars 1–4</span>' +
      '<button type="button" class="sss-ab" data-sss="all" title="Expand selection to every track in the song">All Tracks</button>' +
      '<button type="button" class="sss-ab" data-sss="copy" title="Copy section (Ctrl+C / ⌘C)">📋 Copy</button>' +
      '<button type="button" class="sss-ab sss-primary" data-sss="paste" id="sssBarPasteBtn" title="Paste copied section at playhead (Ctrl+V / ⌘V)">📌 Paste at Bar 1</button>' +
      '<button type="button" class="sss-ab" data-sss="dup" title="Duplicate section right after selection (Ctrl+D / ⌘D)"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="9" height="9" rx="1.5"/><path d="M3 11H2.5A1.5 1.5 0 0 1 1 9.5v-7A1.5 1.5 0 0 1 2.5 1h7A1.5 1.5 0 0 1 11 2.5V3"/></svg> Duplicate</button>' +
      '<button type="button" class="sss-ab" data-sss="cut" title="Cut section (Ctrl+X / ⌘X)">✂️ Cut</button>' +
      '<button type="button" class="sss-ab sss-danger" data-sss="del" title="Delete section (Delete / Backspace)">🗑 Delete</button>' +
      '<button type="button" class="sss-ab sss-close" data-sss="clear" aria-label="Clear section selection" title="Clear selection (Esc)">✕</button>';
    bar.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-sss]') : null;
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      var act = btn.getAttribute('data-sss');
      if (act === 'all') selectAllTracks();
      else if (act === 'copy') copy();
      else if (act === 'paste') paste();
      else if (act === 'dup') duplicate();
      else if (act === 'cut') cut();
      else if (act === 'del') deleteSelection();
      else if (act === 'clear') clear();
    });
    document.body.appendChild(bar);
    return bar;
  }

  function ensurePastePill() {
    var pill = $('sssPastePill');
    if (pill) return pill;
    pill = document.createElement('div');
    pill.id = 'sssPastePill';
    pill.innerHTML =
      '<button type="button" class="sss-pp-go" id="sssPastePillBtn">📌 Paste at Bar 1</button>' +
      '<button type="button" class="sss-pp-x" id="sssPastePillX" aria-label="Dismiss copied section" title="Clear copied section">✕</button>';
    pill.querySelector('#sssPastePillBtn').addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      paste();
    });
    pill.querySelector('#sssPastePillX').addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      clipboard = null;
      updateUI();
    });
    document.body.appendChild(pill);
    return pill;
  }

  function positionActionBar() {
    var bar = $('sssActionBar');
    if (!bar || !bar.classList.contains('show')) return;
    var vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    var vh = window.innerHeight || document.documentElement.clientHeight || 720;
    var rect = bar.getBoundingClientRect();
    var bw = Math.min(rect.width || 560, vw - 16);
    var bh = rect.height || 54;

    if (isPhone()) {
      var leftP = Math.max(8, Math.round((vw - bw) / 2));
      var topP = Math.max(68, Math.round(vh - bh - 14));
      bar.style.left = leftP + 'px';
      bar.style.top = topP + 'px';
      return;
    }

    /* Desktop: try to center over the selection highlight, clamped cleanly inside viewport */
    var targetLeft = Math.round((vw - bw) / 2);
    var targetTop = Math.round(vh - bh - 20);
    var firstHl = document.querySelector('#sdArr .sss-lane-hl.sss-hl-top');
    var lastHl = document.querySelector('#sdArr .sss-lane-hl.sss-hl-bot') || firstHl;
    if (firstHl && lastHl) {
      var r1 = firstHl.getBoundingClientRect();
      var r2 = lastHl.getBoundingClientRect();
      if (r1.width > 0 && r2.bottom > 0) {
        targetLeft = Math.round((r1.left + r1.right) / 2 - bw / 2);
        var belowY = Math.round(r2.bottom + 12);
        var aboveY = Math.round(r1.top - bh - 12);
        if (belowY + bh <= vh - 12) targetTop = belowY;
        else if (aboveY >= 68) targetTop = aboveY;
        else targetTop = Math.round(vh - bh - 16);
      }
    }
    targetLeft = clamp(targetLeft, 10, Math.max(10, vw - bw - 10));
    targetTop = clamp(targetTop, 68, Math.max(68, vh - bh - 12));
    bar.style.left = targetLeft + 'px';
    bar.style.top = targetTop + 'px';
  }

  /* ======================== MARQUEE OVERLAY RENDERING ======================== */
  function clearHighlightDOM() {
    document.querySelectorAll('#sdArr .sss-lane-hl').forEach(function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
  }

  function renderHighlight() {
    clearHighlightDOM();
    if (!selection || !selection.trackKeys || !selection.trackKeys.length) return;
    var bpb = getBeatsPerBar();
    var leftPx = beatToPx((selection.startBar - 1) * bpb);
    var widthPx = Math.max(12, beatToPx((selection.endBar - selection.startBar + 1) * bpb));
    var keySet = {};
    selection.trackKeys.forEach(function (k) { keySet[k] = true; });

    var lanes = Array.prototype.slice.call(
      document.querySelectorAll(isPhone() ? '#sdArrInner .lane[data-row]' : '#sdLanes .lane[data-row]')
    );
    var matched = lanes.filter(function (ln) { return !!keySet[ln.getAttribute('data-row')]; });
    var barText = selection.startBar === selection.endBar
      ? ('Bar ' + selection.startBar)
      : ('Bars ' + selection.startBar + '–' + selection.endBar);

    matched.forEach(function (ln, idx) {
      var hl = document.createElement('div');
      hl.className = 'sss-lane-hl' +
        (idx === 0 ? ' sss-hl-top' : '') +
        (idx === matched.length - 1 ? ' sss-hl-bot' : '');
      hl.style.left = leftPx.toFixed(1) + 'px';
      hl.style.width = widthPx.toFixed(1) + 'px';
      if (idx === 0) {
        var badge = document.createElement('span');
        badge.className = 'sss-hl-badge';
        badge.textContent = barText;
        hl.appendChild(badge);
      }
      ln.appendChild(hl);
    });
  }

  function updateUI() {
    paintButtons();
    renderHighlight();

    var bar = ensureActionBar();
    var pill = ensurePastePill();
    var phBar = getPlayheadBar();

    if (selection && selection.trackKeys && selection.trackKeys.length) {
      var barTxt = selection.startBar === selection.endBar
        ? ('Bar ' + selection.startBar)
        : ('Bars ' + selection.startBar + '–' + selection.endBar);
      var trkTxt = selection.trackKeys.length === 1 ? '1 track' : (selection.trackKeys.length + ' tracks');
      var lbl = $('sssSelLabel');
      if (lbl) lbl.textContent = barTxt + ' · ' + trkTxt;

      var pasteBtn = $('sssBarPasteBtn');
      if (pasteBtn) {
        pasteBtn.disabled = !clipboard;
        pasteBtn.textContent = '📌 Paste at Bar ' + phBar;
      }

      bar.classList.add('show');
      pill.classList.remove('show');
      requestAnimationFrame(positionActionBar);
    } else {
      bar.classList.remove('show');
      if (clipboard) {
        var cBars = clipboard.startBar === clipboard.endBar
          ? ('Bar ' + clipboard.startBar)
          : ('Bars ' + clipboard.startBar + '–' + clipboard.endBar);
        var cTrk = clipboard.entries.length === 1 ? '1 track' : (clipboard.entries.length + ' tracks');
        var pBtn = $('sssPastePillBtn');
        if (pBtn) pBtn.textContent = '📌 Paste at Bar ' + phBar + ' (' + cBars + ' · ' + cTrk + ')';
        pill.classList.add('show');
      } else {
        pill.classList.remove('show');
      }
    }
  }

  /* ======================== CLIP / NOTE / AUTOMATION SLICING ======================== */
  function getClipNotes(c) {
    if (!c) return [];
    if (Array.isArray(c.notes) && c.notes.length) {
      return c.notes.map(function (n) { return Object.assign({}, n); });
    }
    if (c.looped && Array.isArray(c.loopBaseNotes) && c.loopBaseNotes.length) {
      var L = Math.max(0.25, +c.loopLenBeats || +c.durationBeats || 4);
      var dur = +c.durationBeats || L;
      var out = [];
      for (var off = 0; off < dur - 1e-4; off += L) {
        c.loopBaseNotes.forEach(function (n) {
          var b = round3(off + (+n.beat || 0));
          if (b < dur - 1e-4) {
            out.push(Object.assign({}, n, { beat: b, len: round3(Math.min(+n.len || 0.25, dur - b)) }));
          }
        });
      }
      return out;
    }
    return [];
  }

  function sliceClipForRange(c, r, rangeStart, rangeEnd, normalizeOrigin) {
    var cStart = +c.startBeat || 0;
    var cDur = +c.durationBeats || 0;
    var cEnd = cStart + cDur;
    var ovStart = Math.max(cStart, rangeStart);
    var ovEnd = Math.min(cEnd, rangeEnd);
    if (ovEnd - ovStart <= 1e-4) return null;

    var sliceDur = round3(ovEnd - ovStart);
    var outStart = normalizeOrigin ? round3(ovStart - rangeStart) : round3(ovStart);

    if (r.kind === 'audio' || c.kind === 'audio') {
      return {
        id: uid('sec'),
        name: c.name || r.name || 'Audio',
        kind: 'audio',
        startBeat: outStart,
        durationBeats: sliceDur,
        offsetBeat: round3((+c.offsetBeat || 0) + (ovStart - cStart)),
        color: c.color,
        looped: false
      };
    }

    var notes = getClipNotes(c);
    var slicedNotes = [];
    notes.forEach(function (n) {
      var absB = cStart + (+n.beat || 0);
      if (absB >= ovStart - 1e-4 && absB < ovEnd - 1e-4) {
        var newBeat = round3(Math.max(0, absB - ovStart));
        var maxLen = Math.max(0.0625, ovEnd - absB);
        var newLen = round3(Math.max(0.0625, Math.min(+n.len || 0.25, maxLen)));
        var copyN = Object.assign({}, n, { beat: newBeat, len: newLen });
        slicedNotes.push(copyN);
      }
    });

    return {
      id: uid('sec'),
      name: c.name || r.name || 'Clip',
      kind: c.kind || r.kind || 'midi',
      startBeat: outStart,
      durationBeats: sliceDur,
      notes: slicedNotes,
      color: c.color,
      looped: false
    };
  }

  function extractAutomationSlice(tr, rangeStart, rangeEnd) {
    if (!tr || !tr.automation || !tr.automation.lanes) return null;
    var out = {};
    var any = false;
    Object.keys(tr.automation.lanes).forEach(function (pid) {
      var ln = tr.automation.lanes[pid];
      if (!ln || !Array.isArray(ln.pts) || !ln.pts.length) return;
      var pts = [];
      ln.pts.forEach(function (p) {
        if (!p || !isFinite(+p.t) || !isFinite(+p.v)) return;
        if (+p.t >= rangeStart - 1e-4 && +p.t <= rangeEnd + 1e-4) {
          pts.push({ t: round4(Math.max(0, +p.t - rangeStart)), v: +p.v });
        }
      });
      if (pts.length) {
        out[pid] = { on: ln.on !== false, pts: pts };
        any = true;
      }
    });
    return any ? out : null;
  }

  function removeAutomationRange(tr, rangeStart, rangeEnd) {
    if (!tr || !tr.automation || !tr.automation.lanes) return;
    Object.keys(tr.automation.lanes).forEach(function (pid) {
      var ln = tr.automation.lanes[pid];
      if (!ln || !Array.isArray(ln.pts) || !ln.pts.length) return;
      ln.pts = ln.pts.filter(function (p) {
        return !p || +p.t < rangeStart - 1e-4 || +p.t > rangeEnd + 1e-4;
      });
    });
  }

  function insertAutomationSlice(tr, autoSlice, targetBeat) {
    if (!tr || !autoSlice) return;
    if (!tr.automation || typeof tr.automation !== 'object') {
      tr.automation = { v: 1, sel: 'volume', lanes: {} };
    }
    if (!tr.automation.lanes || typeof tr.automation.lanes !== 'object') {
      tr.automation.lanes = {};
    }
    Object.keys(autoSlice).forEach(function (pid) {
      var src = autoSlice[pid];
      if (!src || !Array.isArray(src.pts) || !src.pts.length) return;
      if (!tr.automation.lanes[pid]) {
        tr.automation.lanes[pid] = { on: src.on !== false, pts: [] };
      }
      var dst = tr.automation.lanes[pid];
      if (!Array.isArray(dst.pts)) dst.pts = [];
      src.pts.forEach(function (p) {
        dst.pts.push({ t: round4(targetBeat + (+p.t || 0)), v: +p.v });
      });
      dst.pts.sort(function (a, b) { return a.t - b.t; });
    });
  }

  /* ======================== CORE ACTIONS ======================== */
  function setActive(on) {
    active = !!on;
    updateUI();
    if (active) {
      toast('⬚ Section Select ON — drag across bars & tracks, or click the bar ruler to move playhead');
    } else {
      hideOnToast();
    }
    return active;
  }

  function selectRange(startBar, endBar, trackKeys) {
    var rs = getRows();
    if (!rs.length) return null;
    var a = Math.max(1, Math.floor(+startBar || 1));
    var b = Math.max(a, Math.floor(+endBar || a));
    var keys;
    if (Array.isArray(trackKeys) && trackKeys.length) {
      keys = trackKeys.filter(function (k) { return !!findRowByKey(k); });
    } else {
      keys = rs.map(getRowKey);
    }
    if (!keys.length) return null;
    selection = { startBar: a, endBar: b, trackKeys: keys };
    updateUI();
    return Object.assign({}, selection, { trackKeys: selection.trackKeys.slice() });
  }

  function selectAllTracks() {
    var rs = getRows();
    if (!rs.length) return null;
    var a = selection ? selection.startBar : 1;
    var b = selection ? selection.endBar : 4;
    selection = { startBar: a, endBar: b, trackKeys: rs.map(getRowKey) };
    updateUI();
    toast('Selected all ' + rs.length + ' tracks (Bars ' + a + '–' + b + ')');
    return selection;
  }

  function clear() {
    selection = null;
    updateUI();
  }

  function copy() {
    if (!selection || !selection.trackKeys.length) {
      toast('Drag across bars & tracks to select a section first');
      return null;
    }
    var ag = AG();
    var bpb = getBeatsPerBar();
    var startBeat = (selection.startBar - 1) * bpb;
    var endBeat = selection.endBar * bpb;
    var durBeats = endBeat - startBeat;
    var allRows = getRows();
    var entries = [];
    var totalClips = 0;

    selection.trackKeys.forEach(function (rk) {
      var r = findRowByKey(rk);
      if (!r || !r.tr) return;
      var rowIndex = allRows.indexOf(r);
      var clips = (ag && typeof ag.ensureClips === 'function') ? ag.ensureClips(r) : (r.tr.sdClips || []);
      var copiedClips = [];
      clips.forEach(function (c) {
        var sl = sliceClipForRange(c, r, startBeat, endBeat, true);
        if (sl) {
          copiedClips.push(sl);
          totalClips++;
        }
      });
      var autoSlice = extractAutomationSlice(r.tr, startBeat, endBeat);
      entries.push({
        rowKey: rk,
        rowIndex: rowIndex,
        kind: r.kind,
        name: r.name || '',
        clips: copiedClips,
        automation: autoSlice
      });
    });

    clipboard = {
      bars: selection.endBar - selection.startBar + 1,
      durBeats: durBeats,
      startBar: selection.startBar,
      endBar: selection.endBar,
      entries: entries
    };
    updateUI();
    var barWord = clipboard.bars === 1 ? '1-bar' : (clipboard.bars + '-bar');
    toast('📋 Copied ' + barWord + ' section (' + entries.length + (entries.length === 1 ? ' track' : ' tracks') + ', ' + totalClips + (totalClips === 1 ? ' clip' : ' clips') + ') — click a bar on the ruler & Paste');
    return clipboard;
  }

  function paste(targetBar) {
    if (!clipboard || !clipboard.entries || !clipboard.entries.length) {
      toast('Nothing copied yet — select a section and click Copy');
      return false;
    }
    markUndoUserActivity();
    var ag = AG();
    var sd = SD();
    var bpb = getBeatsPerBar();
    var tBar = targetBar != null ? Math.max(1, Math.floor(+targetBar)) : getPlayheadBar();
    var targetBeat = (tBar - 1) * bpb;
    var allRows = getRows();
    var pastedTracks = 0;
    var pastedClips = 0;

    /* Ensure timeline can fit the pasted section */
    var neededEndBar = Math.ceil((targetBeat + clipboard.durBeats) / bpb);
    if (ag && typeof ag.ensureTimelineBars === 'function') {
      var curBars = (ag.getState && ag.getState().totalBars) || 16;
      if (neededEndBar + 2 > curBars) {
        try { ag.ensureTimelineBars(neededEndBar + 4); } catch (e) {}
      }
    }

    clipboard.entries.forEach(function (entry) {
      var r = findRowByKey(entry.rowKey);
      if (!r && entry.rowIndex >= 0 && entry.rowIndex < allRows.length) {
        r = allRows[entry.rowIndex];
      }
      if (!r || !r.tr) return;
      var clips = (ag && typeof ag.ensureClips === 'function') ? ag.ensureClips(r) : (r.tr.sdClips = r.tr.sdClips || []);
      var addedHere = false;

      entry.clips.forEach(function (c) {
        var newClip = Object.assign({}, c, {
          id: uid('sec'),
          startBeat: round3(targetBeat + (+c.startBeat || 0)),
          notes: Array.isArray(c.notes) ? c.notes.map(function (n) { return Object.assign({}, n); }) : undefined
        });
        if (newClip.notes === undefined) delete newClip.notes;
        clips.push(newClip);
        pastedClips++;
        addedHere = true;
      });

      clips.sort(function (a, b) { return (+a.startBeat || 0) - (+b.startBeat || 0); });

      if (entry.automation) {
        insertAutomationSlice(r.tr, entry.automation, targetBeat);
        addedHere = true;
      }

      if (ag && typeof ag.syncTrackFromClips === 'function') {
        try { ag.syncTrackFromClips(r); } catch (e) {}
      }
      if (addedHere) pastedTracks++;
    });

    /* Refresh Arranger & Automation overlays */
    if (sd && typeof sd.renderArrange === 'function') {
      try { sd.renderArrange(); } catch (e) {}
    }
    try { if (LAB() && typeof LAB().saveProj === 'function') LAB().saveProj(); } catch (e) {}
    setPlayheadBar(tBar);
    updateUI();

    var barWord = clipboard.bars === 1 ? '1-bar' : (clipboard.bars + '-bar');
    toast('📌 Pasted ' + barWord + ' section (' + Math.max(pastedTracks, clipboard.entries.length) + (clipboard.entries.length === 1 ? ' track' : ' tracks') + ') at Bar ' + tBar);
    return { targetBar: tBar, pastedClips: pastedClips, pastedTracks: pastedTracks };
  }

  function duplicate() {
    if (!selection || !selection.trackKeys.length) {
      toast('Select a section to duplicate');
      return false;
    }
    var nextBar = selection.endBar + 1;
    var copied = copy();
    if (!copied) return false;
    var res = paste(nextBar);
    if (res) {
      selection = {
        startBar: nextBar,
        endBar: nextBar + copied.bars - 1,
        trackKeys: selection.trackKeys.slice()
      };
      updateUI();
    }
    return res;
  }

  function deleteSelection(silent) {
    if (!selection || !selection.trackKeys.length) {
      if (!silent) toast('Select a section to delete');
      return false;
    }
    markUndoUserActivity();
    var ag = AG();
    var sd = SD();
    var bpb = getBeatsPerBar();
    var startBeat = (selection.startBar - 1) * bpb;
    var endBeat = selection.endBar * bpb;
    var affected = 0;

    selection.trackKeys.forEach(function (rk) {
      var r = findRowByKey(rk);
      if (!r || !r.tr) return;
      var clips = (ag && typeof ag.ensureClips === 'function') ? ag.ensureClips(r) : (r.tr.sdClips || []);
      var nextClips = [];

      clips.forEach(function (c) {
        var cStart = +c.startBeat || 0;
        var cDur = +c.durationBeats || 0;
        var cEnd = cStart + cDur;

        /* Outside selection: keep intact */
        if (cEnd <= startBeat + 1e-4 || cStart >= endBeat - 1e-4) {
          nextClips.push(c);
          return;
        }
        affected++;
        /* Fully inside selection: drop */
        if (cStart >= startBeat - 1e-4 && cEnd <= endBeat + 1e-4) {
          return;
        }
        /* Partial overlap: keep left and/or right pieces cleanly sliced */
        if (cStart < startBeat - 1e-4) {
          var leftPiece = sliceClipForRange(c, r, cStart, startBeat, false);
          if (leftPiece) nextClips.push(leftPiece);
        }
        if (cEnd > endBeat + 1e-4) {
          var rightPiece = sliceClipForRange(c, r, endBeat, cEnd, false);
          if (rightPiece) nextClips.push(rightPiece);
        }
      });

      r.tr.sdClips = nextClips;
      removeAutomationRange(r.tr, startBeat, endBeat);
      if (ag && typeof ag.syncTrackFromClips === 'function') {
        try { ag.syncTrackFromClips(r); } catch (e) {}
      }
    });

    if (sd && typeof sd.renderArrange === 'function') {
      try { sd.renderArrange(); } catch (e) {}
    }
    try { if (LAB() && typeof LAB().saveProj === 'function') LAB().saveProj(); } catch (e) {}
    updateUI();
    if (!silent) {
      toast('🗑 Cleared Bars ' + selection.startBar + '–' + selection.endBar + ' (' + selection.trackKeys.length + (selection.trackKeys.length === 1 ? ' track' : ' tracks') + ')');
    }
    return { affected: affected };
  }

  function cut() {
    if (!selection || !selection.trackKeys.length) {
      toast('Select a section to cut');
      return false;
    }
    var copied = copy();
    if (!copied) return false;
    deleteSelection(true);
    toast('✂️ Cut Bars ' + copied.startBar + '–' + copied.endBar + ' — click a bar on the ruler & Paste');
    return copied;
  }

  /* ======================== POINTER & RULER HANDLERS ======================== */
  function getVisibleLanes() {
    return Array.prototype.slice.call(
      document.querySelectorAll(isPhone() ? '#sdArrInner .lane[data-row]' : '#sdLanes .lane[data-row]')
    );
  }

  function rowIndexFromClientY(clientY, lanes) {
    if (!lanes.length) return 0;
    for (var i = 0; i < lanes.length; i++) {
      var r = lanes[i].getBoundingClientRect();
      if (clientY >= r.top && clientY <= r.bottom) return i;
    }
    var first = lanes[0].getBoundingClientRect();
    if (clientY < first.top) return 0;
    return lanes.length - 1;
  }

  function updateDragSelection(clientX, clientY) {
    if (!drag) return;
    var lanes = drag.lanes;
    if (!lanes.length) return;
    var refRect = lanes[0].getBoundingClientRect();
    var curBeat = pxToBeat(clientX - refRect.left);
    var curRow = rowIndexFromClientY(clientY, lanes);
    var bpb = getBeatsPerBar();

    var rawMin = Math.min(drag.startBeat, curBeat);
    var rawMax = Math.max(drag.startBeat, curBeat);
    var startBar = Math.max(1, Math.floor(rawMin / bpb) + 1);
    var endBar = Math.max(startBar, Math.floor(Math.max(rawMin, rawMax - 0.05) / bpb) + 1);

    var r0 = Math.min(drag.startRow, curRow);
    var r1 = Math.max(drag.startRow, curRow);
    var keys = [];
    for (var i = r0; i <= r1; i++) {
      var k = lanes[i].getAttribute('data-row');
      if (k) keys.push(k);
    }
    if (!keys.length) return;
    selection = { startBar: startBar, endBar: endBar, trackKeys: keys };
    renderHighlight();
  }

  function installListeners() {
    /* Prevent iOS Safari scroll when touch-dragging in Section Select mode */
    document.addEventListener('touchstart', function (e) {
      if (!active) return;
      var lane = e.target && e.target.closest ? e.target.closest('#sdArr .lane[data-row]') : null;
      if (lane && e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
    }, { capture: true, passive: false });

    /* Capture-phase pointerdown:
       1. Ruler click -> snap playhead to clicked bar when Section mode ON or clipboard exists
       2. Lane drag -> marquee section selection when Section mode ON */
    document.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      var target = e.target;
      if (!target || !target.closest) return;
      if (target.closest('#sssActionBar, #sssPastePill, #sdTools, #sdgPhoneBar')) return;

      /* 1. Ruler click: move playhead cleanly to clicked bar */
      var ruScroll = target.closest('#sdRulerScroll');
      if (ruScroll) {
        if (AG() && typeof AG().seekTo === 'function') {
          requestAnimationFrame(updateUI);
          return;
        }
        if (target.closest('.loop')) return;
        var ru = $('sdRuler');
        if (ru) {
          var rect = ru.getBoundingClientRect();
          var rawBeat = pxToBeat(e.clientX - rect.left);
          var bpb = getBeatsPerBar();
          if (active || clipboard) {
            /* Snap cleanly to bar start so clicking Bar 5 lands at Bar 5.1.1 */
            var barIdx = Math.max(0, Math.floor(rawBeat / bpb));
            setPlayheadBeat(barIdx * bpb);
            e.preventDefault();
            e.stopImmediatePropagation();
          } else {
            /* Normal ruler click: let grid handle it, then refresh our readout */
            requestAnimationFrame(updateUI);
          }
        }
        return;
      }

      /* 2. Lane drag in Section Select mode */
      if (!active) return;
      if (target.closest('#sdHeads .head, #sdArrInner .chead, button, input, select')) return;
      var lane = target.closest('#sdArr .lane[data-row]');
      if (!lane) return;

      var lanes = getVisibleLanes();
      var startRow = lanes.indexOf(lane);
      if (startRow < 0) return;
      var laneRect = lane.getBoundingClientRect();
      var startBeat = pxToBeat(e.clientX - laneRect.left);

      e.preventDefault();
      e.stopImmediatePropagation();

      drag = {
        pointerId: e.pointerId,
        startBeat: startBeat,
        startRow: startRow,
        lanes: lanes
      };
      updateDragSelection(e.clientX, e.clientY);
    }, true);

    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (drag.pointerId != null && e.pointerId !== drag.pointerId) return;
      updateDragSelection(e.clientX, e.clientY);
    }, true);

    function finishDrag(e) {
      if (!drag) return;
      if (e && drag.pointerId != null && e.pointerId !== drag.pointerId) return;
      if (e) updateDragSelection(e.clientX, e.clientY);
      drag = null;
      updateUI();
    }
    window.addEventListener('pointerup', finishDrag, true);
    window.addEventListener('pointercancel', finishDrag, true);

    /* Keyboard shortcuts */
    window.addEventListener('keydown', function (e) {
      if (isTypingTarget(e.target) || isOtherModalOrEditorOpen()) return;
      var k = (e.key || '').toLowerCase();

      if (k === 'escape') {
        if (selection) {
          e.preventDefault();
          clear();
          return;
        }
        if (active) {
          e.preventDefault();
          setActive(false);
          return;
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        if (k === 'c' && selection) {
          e.preventDefault();
          e.stopImmediatePropagation();
          copy();
          return;
        }
        if (k === 'v' && clipboard) {
          e.preventDefault();
          e.stopImmediatePropagation();
          paste();
          return;
        }
        if (k === 'd' && selection) {
          e.preventDefault();
          e.stopImmediatePropagation();
          duplicate();
          return;
        }
        if (k === 'x' && selection) {
          e.preventDefault();
          e.stopImmediatePropagation();
          cut();
          return;
        }
      }

      if ((k === 'delete' || k === 'backspace') && selection && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        deleteSelection();
      }
    }, true);

    /* Re-position action bar on resize / scroll & re-render highlight after Arranger re-renders */
    window.addEventListener('resize', function () {
      if (selection) {
        renderHighlight();
        positionActionBar();
      }
    });

    document.addEventListener('spark:history-restored', function () {
      requestAnimationFrame(updateUI);
    });
  }

  function hookRenderArrange() {
    var sd = SD();
    if (!sd || typeof sd.renderArrange !== 'function' || sd.renderArrange.__sssWrapped) return;
    var orig = sd.renderArrange;
    sd.renderArrange = function () {
      var res = orig.apply(this, arguments);
      try {
        mountButtons();
        if (selection) {
          renderHighlight();
          requestAnimationFrame(positionActionBar);
        }
      } catch (e) {}
      return res;
    };
    sd.renderArrange.__sssWrapped = true;
  }

  function boot() {
    if (booted) return;
    booted = true;
    active = false; /* HB-116: Section Select always starts OFF on page load */
    injectCSS();
    installListeners();
    mountButtons();
    hookRenderArrange();

    /* Keep buttons mounted & renderArrange hooked as Spark boots asynchronously */
    var tries = 0;
    var iv = setInterval(function () {
      tries++;
      mountButtons();
      hookRenderArrange();
      if (($('sssSecBtn') && $('sssSecBtnP') && SD() && SD().renderArrange && SD().renderArrange.__sssWrapped) || tries > 40) {
        clearInterval(iv);
      }
    }, 350);

    /* Observe Arranger container rebuilds */
    ['sdLanes', 'sdArrInner', 'sdTools', 'sdView'].forEach(function (id) {
      var el = $(id);
      if (!el || !window.MutationObserver) return;
      var mo = new MutationObserver(function () {
        mountButtons();
        if (selection && !document.querySelector('#sdArr .sss-lane-hl')) {
          renderHighlight();
        }
      });
      mo.observe(el, { childList: true });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* ======================== PUBLIC API ======================== */
  window.sparkSectionSelectV1 = {
    version: VERSION,
    setActive: setActive,
    isActive: function () { return active; },
    selectRange: selectRange,
    selectAllTracks: selectAllTracks,
    copy: copy,
    paste: paste,
    duplicate: duplicate,
    cut: cut,
    deleteSelection: deleteSelection,
    clear: clear,
    setPlayheadBar: setPlayheadBar,
    getPlayheadBar: getPlayheadBar,
    state: function () {
      return {
        active: active,
        playheadBar: getPlayheadBar(),
        selection: selection ? {
          startBar: selection.startBar,
          endBar: selection.endBar,
          trackKeys: selection.trackKeys.slice()
        } : null,
        clipboard: clipboard ? {
          bars: clipboard.bars,
          durBeats: clipboard.durBeats,
          startBar: clipboard.startBar,
          endBar: clipboard.endBar,
          trackCount: clipboard.entries.length,
          clipCount: clipboard.entries.reduce(function (sum, e) { return sum + e.clips.length; }, 0)
        } : null
      };
    }
  };
})();
