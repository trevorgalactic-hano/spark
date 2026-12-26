/* =============================================================================
   SPARK FILE MENU v1.0.0 · Dec 26, 2026 · HB-112
   - "📁 File ▾" button in the Arranger toolbar, directly left of "⊞ Windows ▾"
     (desktop #sdTools and iPhone #sdPhoneTools).
   - Dropdown (fixed, above the Arranger, closes on outside click / Escape):
       New Song · My Songs (Open…) · Save Song · Save a Copy (Duplicate) ·
       Import Audio / MIDI… · Export Song (.WAV)
   - Uses the existing My Songs store (window.sparkProjectsV1): New Song saves the
     current song first, then creates a fresh project, so nothing is ever lost.
   - Keyboard: Alt+Shift+N or Cmd/Ctrl+Alt+N starts a New Song (not while typing).
   - Zero tracking, >= 44px touch targets, prefers-reduced-motion respected.
   ============================================================================= */
(function () {
  'use strict';
  if (window.sparkFileMenuV1) return;

  var BTN_ID = 'sfmBtn';
  var MENU_ID = 'sfmMenu';
  var TOAST_ID = 'sfmToast';
  var open = false;

  function $(id) { return document.getElementById(id); }
  function P() { return window.sparkProjectsV1 || null; }
  function isPhone() { return window.matchMedia && window.matchMedia('(max-width:900px)').matches; }

  var CSS = [
    '#' + BTN_ID + '{flex:none!important;display:inline-flex!important;align-items:center;justify-content:center;gap:6px;height:44px!important;min-height:44px!important;min-width:44px;padding:0 12px!important;margin:0 4px 0 0!important;border-radius:10px!important;border:1px solid rgba(201,162,39,.52)!important;background:rgba(201,162,39,.14)!important;color:#f2d479!important;font:700 13px system-ui,sans-serif!important;white-space:nowrap;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}',
    '#' + BTN_ID + '[aria-expanded="true"]{border-color:#C9A227!important;background:rgba(60,48,10,.6)!important;color:#FFD968!important}',
    '#' + BTN_ID + ':focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
    '#' + MENU_ID + '{position:fixed;z-index:100010;display:none;flex-direction:column;gap:2px;min-width:260px;max-width:calc(100vw - 16px);padding:6px;box-sizing:border-box;border-radius:12px;border:1px solid #C9A227;background:linear-gradient(180deg,#121a33,#0a1020);box-shadow:0 16px 40px rgba(0,0,0,.62);color:#f4f6fb;font:600 14px system-ui,sans-serif}',
    '#' + MENU_ID + '.sfm-open{display:flex}',
    '#' + MENU_ID + ' .sfm-item{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 12px;box-sizing:border-box;border:0;border-radius:8px;background:transparent;color:#f4f6fb;font:600 14px system-ui,sans-serif;text-align:left;cursor:pointer;white-space:nowrap;touch-action:manipulation}',
    '#' + MENU_ID + ' .sfm-item:hover,#' + MENU_ID + ' .sfm-item:focus-visible{background:rgba(201,162,39,.22);color:#FFD968;outline:none}',
    '#' + MENU_ID + ' .sfm-item.sfm-primary{color:#FFD968;font-weight:800}',
    '#' + MENU_ID + ' .sfm-ico{flex:none;width:22px;text-align:center}',
    '#' + MENU_ID + ' .sfm-label{flex:1 1 auto}',
    '#' + MENU_ID + ' .sfm-key{flex:none;font:600 11.5px system-ui,sans-serif;color:#aeb8cc;letter-spacing:.02em}',
    '#' + MENU_ID + ' .sfm-sep{height:1px;margin:4px 6px;background:rgba(201,162,39,.35)}',
    '#' + TOAST_ID + '{position:fixed;left:50%;transform:translateX(-50%);bottom:max(24px,env(safe-area-inset-bottom,0px));z-index:100020;display:none;max-width:min(92vw,560px);padding:12px 16px;border-radius:12px;border:1px solid #C9A227;background:rgba(10,16,32,.97);color:#f4f6fb;font:600 14px system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.55);text-align:center}',
    '#' + TOAST_ID + '.sfm-show{display:block}',
    '@media (prefers-reduced-motion:no-preference){#' + MENU_ID + '.sfm-open{animation:sfmIn .12s ease-out}#' + TOAST_ID + '.sfm-show{animation:sfmIn .12s ease-out}@keyframes sfmIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}#' + TOAST_ID + '.sfm-show{animation-name:sfmInT}@keyframes sfmInT{from{opacity:0}to{opacity:1}}}',
    '@media (prefers-reduced-motion:reduce){#' + MENU_ID + ',#' + TOAST_ID + '{animation:none!important;transition:none!important}}'
  ].join('\n');

  function injectStyles() {
    if ($('sfmStyle')) return;
    var s = document.createElement('style');
    s.id = 'sfmStyle';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ---------------- toast ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $(TOAST_ID);
    if (!t) {
      t = document.createElement('div');
      t.id = TOAST_ID;
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('sfm-show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('sfm-show'); }, 3200);
  }

  /* ---------------- button placement ---------------- */
  function ensureButton() {
    var dock = $('sawDock');
    if (!dock || !dock.parentNode) return null;
    var b = $(BTN_ID);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = BTN_ID;
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-controls', MENU_ID);
      b.setAttribute('aria-label', 'File menu');
      b.title = 'File — New Song, My Songs, Save, Import, Export';
      b.innerHTML = '<span aria-hidden="true">📁</span><span>File</span><span aria-hidden="true">▾</span>';
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (open) closeMenu(); else openMenu();
      });
    }
    if (b.nextSibling !== dock || b.parentNode !== dock.parentNode) {
      dock.parentNode.insertBefore(b, dock);
    }
    return b;
  }

  /* ---------------- menu ---------------- */
  var ITEMS = [
    { id: 'sfmNew', act: 'new', ico: '✨', label: 'New Song', key: 'Alt+Shift+N', primary: true },
    { sep: true },
    { id: 'sfmOpen', act: 'open', ico: '📂', label: 'My Songs (Open…)' },
    { id: 'sfmSave', act: 'save', ico: '💾', label: 'Save Song' },
    { id: 'sfmCopy', act: 'copy', ico: '📑', label: 'Save a Copy (Duplicate)' },
    { sep: true },
    { id: 'sfmImport', act: 'import', ico: '📥', label: 'Import Audio / MIDI…' },
    { id: 'sfmExport', act: 'export', ico: '⬇', label: 'Export Song (.WAV)' }
  ];

  function ensureMenu() {
    var m = $(MENU_ID);
    if (m) return m;
    m = document.createElement('div');
    m.id = MENU_ID;
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', 'File');
    ITEMS.forEach(function (it) {
      if (it.sep) {
        var s = document.createElement('div');
        s.className = 'sfm-sep';
        s.setAttribute('role', 'separator');
        m.appendChild(s);
        return;
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.id = it.id;
      b.className = 'sfm-item' + (it.primary ? ' sfm-primary' : '');
      b.setAttribute('role', 'menuitem');
      b.setAttribute('data-sfm-act', it.act);
      b.innerHTML = '<span class="sfm-ico" aria-hidden="true"></span><span class="sfm-label"></span>' + (it.key ? '<span class="sfm-key"></span>' : '');
      b.querySelector('.sfm-ico').textContent = it.ico;
      b.querySelector('.sfm-label').textContent = it.label;
      if (it.key) b.querySelector('.sfm-key').textContent = it.key;
      b.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        runAction(it.act);
      });
      m.appendChild(b);
    });
    m.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(m.querySelectorAll('.sfm-item'));
      var i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
      else if (e.key === 'Tab') { closeMenu(); }
    });
    document.body.appendChild(m);
    return m;
  }

  function positionMenu() {
    var m = $(MENU_ID), b = $(BTN_ID);
    if (!m || !b) return;
    var r = b.getBoundingClientRect();
    var mw = m.offsetWidth, mh = m.offsetHeight;
    var left = Math.round(r.left);
    if (left + mw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - 8 - mw);
    var top = Math.round(r.bottom + 4);
    if (top + mh > window.innerHeight - 8) top = Math.max(8, Math.round(r.top - 4 - mh));
    m.style.left = left + 'px';
    m.style.top = top + 'px';
  }

  function closeWindowsMenu() {
    try {
      var d = $('sawDock');
      if (d && d.classList.contains('saw-open')) {
        var t = $('sawDrawerToggle');
        if (t) t.click();
      }
    } catch (e) {}
  }

  function openMenu() {
    ensureButton();
    var m = ensureMenu();
    closeWindowsMenu();
    open = true;
    m.classList.add('sfm-open');
    var b = $(BTN_ID);
    if (b) b.setAttribute('aria-expanded', 'true');
    positionMenu();
    var first = $('sfmNew');
    if (first && !isPhone()) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
  }

  function closeMenu(refocus) {
    open = false;
    var m = $(MENU_ID);
    if (m) m.classList.remove('sfm-open');
    var b = $(BTN_ID);
    if (b) {
      b.setAttribute('aria-expanded', 'false');
      if (refocus) { try { b.focus({ preventScroll: true }); } catch (e) {} }
    }
  }

  /* ---------------- actions (all via existing My Songs store) ---------------- */
  function listTitles() {
    var p = P();
    try { return p ? p.list().map(function (m) { return String(m.title || ''); }) : []; } catch (e) { return []; }
  }

  function freshTitle() {
    var titles = listTitles();
    if (titles.indexOf('Untitled Song') < 0) return 'Untitled Song';
    var n = 2;
    while (titles.indexOf('Untitled Song ' + n) >= 0) n++;
    return 'Untitled Song ' + n;
  }

  function activeTitle() {
    var p = P();
    try { var a = p && p.getActive(); return a && a.title ? a.title : 'Untitled Song'; } catch (e) { return 'Untitled Song'; }
  }

  /* Keep the user on the Arranger view they were working in (iPhone can jump to Play on re-render). */
  function captureView() {
    var sd = window.galaSparkDeepSpace;
    try { return sd ? { phone: sd.phoneView, main: sd.mainView } : null; } catch (e) { return null; }
  }
  function restoreView(v) {
    if (!v) return;
    var sd = window.galaSparkDeepSpace;
    if (!sd) return;
    try {
      if (isPhone() && v.phone === 'arr' && sd.phoneView !== 'arr' && typeof sd.setPhoneView === 'function') sd.setPhoneView('arr');
    } catch (e) {}
  }

  function resetTransportAndHistory() {
    var sd = window.galaSparkDeepSpace;
    try { if (sd && typeof sd.stop === 'function') sd.stop(); } catch (e) {}
    try {
      var ag = window.sparkArrangerGridV1;
      if (ag && typeof ag.stopPlayback === 'function') ag.stopPlayback();
    } catch (e) {}
    try { if (sd) { sd.cursor = 0; if (typeof sd.movePlayhead === 'function') sd.movePlayhead(0); } } catch (e) {}
    try { if (window.sparkUndoRedoV1 && typeof window.sparkUndoRedoV1.reset === 'function') window.sparkUndoRedoV1.reset(); } catch (e) {}
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }

  function newSong() {
    var p = P();
    if (!p || typeof p.createProject !== 'function') { toast('My Songs is still loading. Please try again in a moment.'); return null; }
    var prevId = null, prevTitle = '';
    try { prevId = p.getActiveId(); prevTitle = activeTitle(); } catch (e) {}
    try { if (p.isOpen && p.isOpen()) p.close(); } catch (e) {}
    var title = freshTitle();
    var view = captureView();
    var meta = null;
    try {
      // createProject saves the active song into My Songs before creating the fresh one.
      meta = p.createProject({ title: title, bpm: 120, key: 0, scale: 'Major' });
    } catch (e) { meta = null; }
    if (!meta) { toast('Could not start a new song. Your current song is unchanged.'); return null; }
    resetTransportAndHistory();
    restoreView(view);
    setTimeout(function () { resetTransportAndHistory(); restoreView(view); }, 120);
    setTimeout(function () { restoreView(view); }, 450);
    var saved = false;
    try { saved = !!prevId && p.list().some(function (m) { return m.id === prevId; }); } catch (e) {}
    toast('New song “' + meta.title + '” created' + (saved ? ' · “' + prevTitle + '” saved in My Songs' : ''));
    return { previousId: prevId, previousTitle: prevTitle, previousSaved: saved, id: meta.id, title: meta.title };
  }

  function saveSong() {
    var p = P();
    if (!p) { toast('My Songs is still loading. Please try again in a moment.'); return false; }
    var snap = null;
    try { snap = p.saveActiveNow({ forceDirty: true, pushNow: true }); } catch (e) {}
    toast(snap ? 'Saved “' + activeTitle() + '” to My Songs' : 'Could not save the song right now.');
    return !!snap;
  }

  function saveCopy() {
    var p = P();
    if (!p) { toast('My Songs is still loading. Please try again in a moment.'); return null; }
    var id = null;
    try { id = p.getActiveId(); } catch (e) {}
    var view = captureView();
    var copy = null;
    try { copy = id ? p.duplicateProject(id) : null; } catch (e) { copy = null; }
    if (!copy) { toast('Could not save a copy right now.'); return null; }
    try { p.openProject(copy.id); } catch (e) {}
    resetTransportAndHistory();
    restoreView(view);
    setTimeout(function () { restoreView(view); }, 300);
    toast('Saved a copy “' + copy.title + '” and switched to it');
    return copy;
  }

  function openMySongs() {
    var p = P();
    if (!p) { toast('My Songs is still loading. Please try again in a moment.'); return false; }
    try { p.open(); return true; } catch (e) { return false; }
  }

  function importFiles() {
    var b = $('spimpBtn');
    if (b) { b.click(); return true; }
    toast('Import is not available yet. Please try again in a moment.');
    return false;
  }

  function exportWav() {
    var sd = window.galaSparkDeepSpace;
    var b = $('sdExport');
    try {
      if (b) { b.click(); toast('Exporting song as .WAV…'); return true; }
      if (sd && typeof sd.exportWav === 'function') { sd.exportWav(); toast('Exporting song as .WAV…'); return true; }
    } catch (e) {}
    toast('WAV export is not available yet.');
    return false;
  }

  function runAction(act) {
    if (act === 'new') return newSong();
    if (act === 'open') return openMySongs();
    if (act === 'save') return saveSong();
    if (act === 'copy') return saveCopy();
    if (act === 'import') return importFiles();
    if (act === 'export') return exportWav();
    return null;
  }

  /* ---------------- global events ---------------- */
  document.addEventListener('pointerdown', function (e) {
    if (!open) return;
    var t = e.target;
    if (t && t.closest && (t.closest('#' + MENU_ID) || t.closest('#' + BTN_ID))) return;
    closeMenu();
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      closeMenu(true);
      return;
    }
    var k = e.key || '';
    var isN = k === 'N' || k === 'n' || e.code === 'KeyN';
    if (!isN || !e.altKey) return;
    var combo = (e.shiftKey && !e.metaKey && !e.ctrlKey) || ((e.metaKey || e.ctrlKey) && !e.shiftKey);
    if (!combo) return;
    var t = e.target;
    var tag = t && t.tagName ? t.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
    e.preventDefault();
    if (open) closeMenu();
    newSong();
  }, true);

  window.addEventListener('resize', function () { if (open) positionMenu(); ensureButton(); });
  window.addEventListener('scroll', function () { if (open) positionMenu(); }, true);

  function boot() {
    injectStyles();
    ensureButton();
    ensureMenu();
    var tries = 0;
    var iv = setInterval(function () {
      ensureButton();
      tries++;
      if (tries > 40) clearInterval(iv);
    }, 400);
    // Keep the File button directly left of Windows if the toolbar is rebuilt.
    try {
      var mo = new MutationObserver(function () { ensureButton(); });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  window.sparkFileMenuV1 = {
    version: '1.0.0',
    open: openMenu,
    close: function () { closeMenu(); },
    isOpen: function () { return open; },
    newSong: newSong,
    saveSong: saveSong,
    saveCopy: saveCopy,
    openMySongs: openMySongs,
    importFiles: importFiles,
    exportWav: exportWav
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
