/* SPARK RETIRE LEGACY TOOLS v1.0.0 · Dec 26, 2026 · HB-69
   - Also removes the TREVOR GALACTIC section (header, Wallet, Radio, Fairy, Genie) from the ☰ menu.
   - Removes the legacy "🧰 All Spark tools" buttons/entries (Sounds sidebar #sdAllTools, browser footer
     [data-alltools], status bar #sdStTools, ☰ menu "All Spark tools (whole previous workspace)", iPhone More sheet).
   - Adds "✍️ Song Writer" to the ⊞ Windows menu (desktop + iPhone) and opens the existing Song Writer
     (#songWriterPanel, same engine, same saving) as a bounded floating window on top of the Arranger,
     with ✕ Close and Escape. Underlying audio / MIDI modules are untouched. */
(function () {
  'use strict';
  if (window.sparkRetireLegacyToolsV1) return;

  var DRAFT_KEY = 'sparkSongWriterDraftV1';
  var state = { open: false, home: null, next: null, lastFocus: null };

  function $(id) { return document.getElementById(id); }
  function isPhone() { return window.innerWidth <= 900 || document.body.classList.contains('sp2-mobile'); }

  /* ---------------- styles ---------------- */
  var css = [
    /* legacy All Spark tools chrome */
    '#sdAllTools,#sdStTools,[data-alltools],#sdToolsMenu [data-mi="all"],#sp2More [data-more="tools"],.srt-hide-legacy{display:none!important}',
    /* Trevor Galactic section of the ☰ menu (header + Wallet, Radio, Fairy, Genie) */
    '#sdToolsMenu [data-mi="wallet"],#sdToolsMenu [data-mi="radio"],#sdToolsMenu [data-mi="fairy"],#sdToolsMenu [data-mi="genie"],#sdToolsMenu .srt-hide-tg{display:none!important}',
    /* Song Writer window */
    '#srtSongWin{position:fixed;z-index:100050;display:none;flex-direction:column;box-sizing:border-box;border-radius:16px;border:1.5px solid #C9A227;background:linear-gradient(180deg,#0d1430,#070b1c);color:#f5eeda;box-shadow:0 24px 64px rgba(0,0,0,.78),0 0 26px rgba(201,162,39,.22);overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}',
    '#srtSongWin.srt-open{display:flex}',
    '.srt-head{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px 8px 16px;border-bottom:1px solid rgba(201,162,39,.4);background:rgba(10,16,36,.96)}',
    '.srt-title{font:800 14px Orbitron,system-ui,sans-serif;letter-spacing:.06em;color:#FFD968;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#srtSongClose{flex:none;min-height:44px;min-width:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;font:700 14px system-ui,sans-serif;cursor:pointer}',
    '#srtSongClose:hover{background:rgba(255,255,255,.16)}',
    '#srtSongClose:focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
    '.srt-body{flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 16px 18px;box-sizing:border-box}',
    '#srtSongWin #songWriterPanel{display:block!important;position:static!important;width:auto!important;max-width:100%!important;margin:0!important;padding:0!important;border:none!important;box-shadow:none!important;background:transparent!important;color:#f5eeda!important;transform:none!important;visibility:visible!important;opacity:1!important;height:auto!important;max-height:none!important;overflow:visible!important}',
    '#srtSongWin #songWriterPanel>*{max-width:100%;box-sizing:border-box}',
    '#srtSongWin #songWriterPanel h2{color:#FFE28A!important;font-size:clamp(1rem,2vw,1.25rem)!important;margin:0 0 8px!important}',
    '#srtSongWin #songWriterPanel h3,#srtSongWin #songWriterPanel strong{color:#FFE28A!important}',
    '#srtSongWin #songWriterPanel .sp-hint,#srtSongWin #songWriterPanel p,#srtSongWin #songWriterPanel label{color:#e8e2d2!important}',
    '#srtSongWin #songWriterPanel .btn{min-height:44px}',
    '#srtSongWin #songWriterPanel select{min-height:44px;background:#0b1124;color:#f5eeda;border:1px solid rgba(201,162,39,.5);border-radius:8px}',
    '#srtSongWin #songWriterPanel .sp-btnrow{display:flex;flex-wrap:wrap;gap:8px}',
    '#srtSongWin #songPrint{display:none!important}',
    '#srtSongWin .sw-line{color:#f3ead8!important}',
    '#srtSongWin .sw-line .srt-text{outline:none;border-radius:6px;padding:1px 4px;cursor:text;display:inline;min-width:2ch}',
    '#srtSongWin .sw-line .srt-text:hover{background:rgba(125,238,252,.08)}',
    '#srtSongWin .sw-line .srt-text:focus{background:rgba(125,238,252,.14);box-shadow:0 0 0 2px rgba(125,238,252,.55)}',
    '.srt-draft{margin-top:14px;padding-top:12px;border-top:1px solid rgba(201,162,39,.3)}',
    '.srt-draft label{display:block;font-weight:700;color:#FFE28A;margin-bottom:6px}',
    '#srtLyricsDraft{display:block;width:100%;box-sizing:border-box;min-height:150px;resize:vertical;padding:10px 12px;border-radius:10px;border:1px solid rgba(125,238,252,.4);background:#060a18;color:#f5eeda;font:500 15px/1.5 system-ui,sans-serif}',
    '#srtLyricsDraft:focus{outline:none;box-shadow:0 0 0 2px rgba(125,238,252,.6)}',
    '.srt-draft-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:6px}',
    '#srtDraftStatus{font-size:13px;color:#9fe8f5}',
    '#srtUseWritten{min-height:40px;padding:0 12px;border-radius:9px;border:1px solid rgba(201,162,39,.55);background:rgba(60,48,10,.5);color:#FFD968;font:700 13px system-ui,sans-serif;cursor:pointer}',
    '@media (max-width:900px){#srtSongWin{border-radius:14px}.srt-body{padding:10px 12px 16px}#srtSongWin #songWriterPanel .btn{font-size:13px}}',
    '@media print{#srtSongWin #songPrint{display:block!important}}'
  ].join('\n');
  function injectCss() {
    if ($('srtStyles')) return;
    var s = document.createElement('style'); s.id = 'srtStyles'; s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------------- retire legacy chrome ---------------- */
  function hideLegacy() {
    ['sdAllTools', 'sdStTools'].forEach(function (id) { var b = $(id); if (b) { b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; } });
    document.querySelectorAll('[data-alltools], #sdToolsMenu [data-mi="all"], #sp2More [data-more="tools"]').forEach(function (b) { b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; });
    document.querySelectorAll('#sdToolsMenu .grp').forEach(function (g) { if (/all spark tools/i.test(g.textContent || '')) g.classList.add('srt-hide-legacy'); });
    document.querySelectorAll('#sdToolsMenu .grp').forEach(function (g) { if (/^\s*trevor galactic\s*$/i.test(g.textContent || '')) g.classList.add('srt-hide-tg'); });
    /* any other visible control literally labelled "All Spark tools" */
    document.querySelectorAll('button, a[role="button"], [role="menuitem"]').forEach(function (b) {
      if (b.closest('#srtSongWin')) return;
      var t = (b.textContent || '').replace(/\s+/g, ' ').trim();
      if (/^(🧰\s*)?All Spark tools(\s*\(.*\))?$/i.test(t)) { b.classList.add('srt-hide-legacy'); b.setAttribute('aria-hidden', 'true'); b.tabIndex = -1; }
    });
  }

  /* ---------------- Windows menu entry ---------------- */
  function closeWindowsMenu() {
    var d = $('sawDock');
    if (d && d.classList.contains('saw-open')) {
      d.classList.remove('saw-open');
      var t = $('sawDrawerToggle');
      if (t) { t.setAttribute('aria-expanded', 'false'); t.textContent = '⊞ Windows ▾'; }
    }
  }
  function mountMenuItem() {
    var d = $('sawDock'); if (!d) return;
    var m = d.querySelector(':scope > .swm-menu') || d;
    if (m.querySelector('#srtSongMenuBtn')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'srtSongMenuBtn'; b.className = 'saw-win srt-menu-item';
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Song Writer — words and lyrics for your song');
    b.textContent = '✍️ Song Writer';
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      closeWindowsMenu();
      setTimeout(function () { if (state.open) closeSongWriter(); else openSongWriter(); }, 0);
    });
    var dl = m.querySelector('.sdl-menu-item');
    if (dl) m.insertBefore(b, dl); else m.appendChild(b);
  }
  function syncMenuBtn() { var b = $('srtSongMenuBtn'); if (b) b.setAttribute('aria-pressed', String(state.open)); }

  /* ---------------- Song Writer window ---------------- */
  function ensureWindow() {
    var w = $('srtSongWin');
    if (w) return w;
    w = document.createElement('section');
    w.id = 'srtSongWin'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'false'); w.setAttribute('aria-label', 'Song Writer');
    var head = document.createElement('div'); head.className = 'srt-head';
    var title = document.createElement('span'); title.className = 'srt-title'; title.textContent = '✍️ Song Writer';
    var x = document.createElement('button'); x.type = 'button'; x.id = 'srtSongClose'; x.textContent = '✕ Close';
    x.setAttribute('aria-label', 'Close Song Writer (Esc)'); x.title = 'Close Song Writer (Esc)';
    x.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); closeSongWriter(); });
    head.appendChild(title); head.appendChild(x);
    var body = document.createElement('div'); body.className = 'srt-body';
    w.appendChild(head); w.appendChild(body);
    document.body.appendChild(w);
    return w;
  }

  function layout() {
    var w = $('srtSongWin'); if (!w || !state.open) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    var top, bottom, left, width;
    if (isPhone()) {
      var pt = $('sdPhoneTools');
      top = 8;
      try { if (pt) { var pr = pt.getBoundingClientRect(); if (pr.height > 0 && pr.bottom > 0) top = Math.round(pr.bottom + 6); } } catch (e) {}
      var nav = document.querySelector('#sp2Nav, .sp2-nav, nav.sp2-bottom');
      bottom = 8;
      try { if (nav) { var nr = nav.getBoundingClientRect(); if (nr.height > 0 && nr.top < vh) bottom = Math.round(vh - nr.top + 6); } } catch (e) {}
      if (bottom < 70) bottom = 76; /* keep clear of the iPhone bottom nav */
      left = 6; width = vw - 12;
    } else {
      var tools = $('sdTools');
      top = 64;
      try { if (tools) { var tr = tools.getBoundingClientRect(); if (tr.height > 0) top = Math.round(tr.bottom + 8); } } catch (e) {}
      var st = $('sdStatus');
      bottom = 12;
      try { if (st) { var sr = st.getBoundingClientRect(); if (sr.height > 0 && sr.top < vh && sr.top > vh * 0.5) bottom = Math.round(vh - sr.top + 8); } } catch (e) {}
      width = Math.min(880, vw - 48);
      left = Math.round((vw - width) / 2);
    }
    var height = Math.max(220, vh - top - bottom);
    w.style.top = top + 'px'; w.style.left = left + 'px'; w.style.width = width + 'px'; w.style.height = height + 'px';
  }

  /* lyrics editing */
  function persistSong() {
    var song = window.galaSparkLyrics; if (!song) return;
    try { var raw = window.localStorage.getItem('galaSparkDJV1'); var o = raw ? JSON.parse(raw) : {}; o.song = song; window.localStorage.setItem('galaSparkDJV1', JSON.stringify(o)); } catch (e) {}
    try { var tp = $('tempo'); if (tp) tp.dispatchEvent(new window.Event('input', { bubbles: true })); } catch (e) {}
  }
  function lineTextOf(p) {
    var s = p.querySelector('.srt-text');
    return (s ? s.textContent : '').replace(/\s+/g, ' ').trim();
  }
  function commitLine(p) {
    var song = window.galaSparkLyrics; if (!song || !song.parts) return;
    var sec = p.closest('.sw-sec'); if (!sec) return;
    var i = parseInt(sec.getAttribute('data-part'), 10);
    var lines = Array.prototype.slice.call(sec.querySelectorAll('.sw-line'));
    var j = lines.indexOf(p);
    if (!song.parts[i] || j < 0) return;
    var txt = lineTextOf(p);
    if (song.parts[i].lines[j] !== txt) { song.parts[i].lines[j] = txt; persistSong(); setStatus('Lyrics saved on this device.'); }
  }
  function makeLinesEditable() {
    var box = $('swSong'); if (!box) return;
    box.querySelectorAll('.sw-line').forEach(function (p) {
      if (p.querySelector(':scope > .srt-text')) return;
      var span = document.createElement('span');
      span.className = 'srt-text';
      span.setAttribute('contenteditable', 'true');
      span.setAttribute('role', 'textbox');
      span.setAttribute('aria-label', 'Lyric line — click to edit');
      span.spellcheck = true;
      var nodes = Array.prototype.slice.call(p.childNodes);
      var placed = false;
      nodes.forEach(function (n) {
        if (n.nodeType === 1 && n.tagName === 'BUTTON') return;
        if (!placed) { p.insertBefore(span, n); placed = true; }
        span.appendChild(n);
      });
      if (!placed) p.insertBefore(span, p.firstChild);
      span.addEventListener('blur', function () { commitLine(p); });
      span.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); span.blur(); }
        e.stopPropagation(); /* typing must never trigger musical typing / shortcuts */
      });
      span.addEventListener('keyup', function (e) { e.stopPropagation(); });
      span.addEventListener('keypress', function (e) { e.stopPropagation(); });
    });
  }
  function setStatus(t) { var s = $('srtDraftStatus'); if (s) s.textContent = t || ''; }
  function writtenText() {
    var song = window.galaSparkLyrics; if (!song || !song.parts) return '';
    var out = [];
    if (song.title) out.push(song.title, '');
    song.parts.forEach(function (p) { out.push('[' + p.name + ']'); (p.lines || []).forEach(function (l) { out.push(l); }); out.push(''); });
    return out.join('\n').trim();
  }
  function ensureDraft() {
    var panel = $('songWriterPanel'); if (!panel || $('srtLyricsDraft')) return;
    var wrap = document.createElement('div'); wrap.className = 'srt-draft';
    var lab = document.createElement('label'); lab.htmlFor = 'srtLyricsDraft'; lab.textContent = '📝 Your lyrics — type or edit freely (saved on this device)';
    var ta = document.createElement('textarea'); ta.id = 'srtLyricsDraft'; ta.placeholder = 'Write your lyrics here…'; ta.spellcheck = true;
    try { ta.value = window.localStorage.getItem(DRAFT_KEY) || ''; } catch (e) {}
    var row = document.createElement('div'); row.className = 'srt-draft-row';
    var use = document.createElement('button'); use.type = 'button'; use.id = 'srtUseWritten'; use.textContent = '↧ Copy written song into my lyrics';
    var st = document.createElement('span'); st.id = 'srtDraftStatus'; st.setAttribute('aria-live', 'polite');
    row.appendChild(use); row.appendChild(st);
    wrap.appendChild(lab); wrap.appendChild(ta); wrap.appendChild(row);
    var pr = $('songPrint');
    if (pr && pr.parentNode === panel) panel.insertBefore(wrap, pr); else panel.appendChild(wrap);
    var timer = null;
    function saveDraft() { try { window.localStorage.setItem(DRAFT_KEY, ta.value); setStatus('Lyrics saved on this device.'); } catch (e) {} }
    ta.addEventListener('input', function () { setStatus('Saving…'); clearTimeout(timer); timer = setTimeout(saveDraft, 300); });
    ta.addEventListener('blur', saveDraft);
    ['keydown', 'keyup', 'keypress'].forEach(function (ev) { ta.addEventListener(ev, function (e) { e.stopPropagation(); }); });
    use.addEventListener('click', function () {
      var t = writtenText();
      if (!t) { setStatus('Write a song first with ✍️ WRITE MY SONG.'); return; }
      ta.value = t; saveDraft();
    });
  }

  function openSongWriter() {
    injectCss();
    var panel = $('songWriterPanel'); if (!panel) return;
    var w = ensureWindow();
    if (!state.open) {
      state.home = panel.parentNode; state.next = panel.nextSibling;
      state.lastFocus = document.activeElement;
    }
    w.querySelector('.srt-body').appendChild(panel);
    panel.classList.remove('ef-closed');
    ensureDraft();
    makeLinesEditable();
    state.open = true;
    w.classList.add('srt-open');
    document.body.classList.add('srt-song-open');
    layout();
    syncMenuBtn();
    try { $('srtSongClose').focus({ preventScroll: true }); } catch (e) {}
  }
  function closeSongWriter() {
    var w = $('srtSongWin'); var panel = $('songWriterPanel');
    if (panel && state.home) {
      try {
        if (state.next && state.next.parentNode === state.home) state.home.insertBefore(panel, state.next);
        else state.home.appendChild(panel);
      } catch (e) { try { state.home.appendChild(panel); } catch (x) {} }
    }
    state.open = false;
    if (w) w.classList.remove('srt-open');
    document.body.classList.remove('srt-song-open');
    syncMenuBtn();
    try { if (state.lastFocus && state.lastFocus.focus && document.contains(state.lastFocus)) state.lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }

  /* Escape closes Song Writer first */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.open) { e.preventDefault(); e.stopPropagation(); closeSongWriter(); }
  }, true);

  /* ☰ menu "✍️ Song writer (words)" opens the new Song Writer window instead of the legacy sheet */
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#sdToolsMenu [data-mi="sec:words"]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var m = $('sdToolsMenu'), mask = $('sdMenuMask');
    if (m) m.classList.remove('open'); if (mask) mask.classList.remove('open');
    ['sdToolsBtn', 'sdMenuP'].forEach(function (id) { var x = $(id); if (x) x.setAttribute('aria-expanded', 'false'); });
    setTimeout(openSongWriter, 0);
  }, true);

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 250); });

  function tick() { injectCss(); hideLegacy(); mountMenuItem(); if (state.open) { makeLinesEditable(); layout(); } }
  var pending = false;
  var deferredTick = false;
  setInterval(function () { if (deferredTick && !window.galaSparkPlaying) { deferredTick = false; schedule(); } }, 1000);
  function schedule() { if (window.galaSparkPlaying) { deferredTick = true; return; } if (pending) return; pending = true; setTimeout(function () { pending = false; try { tick(); } catch (e) {} }, 80); }

  function init() {
    tick();
    [400, 1200, 2500, 4500].forEach(function (t) { setTimeout(tick, t); });
    try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    var box = $('swSong');
    if (box) { try { new MutationObserver(function () { if (state.open) makeLinesEditable(); }).observe(box, { childList: true, subtree: true }); } catch (e) {} }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  window.sparkRetireLegacyToolsV1 = { open: openSongWriter, close: closeSongWriter, isOpen: function () { return state.open; }, version: '1.0.0' };
})();
