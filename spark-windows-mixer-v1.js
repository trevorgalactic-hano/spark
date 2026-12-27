/* SPARK PROFESSIONAL · CLOSABLE WINDOWS, HIDE FIX, INLINE WINDOWS MENU, RESIZABLE BOTTOM MIXER · spark-windows-mixer-v1.js · Dec 24, 2026
   Trevor's orders (Dec 24, 2026):
     - "all windows should open in separate windows over arranger an can close out of windows"
     - "When I hid the instrument window the arranger window also hid can you fix that"
     - "See the big open space on the top by windows can you fix that an make arranger bigger"
     - "Mixer should be on the bottom and should be able to drag it to be bigger or smaller"
   Additive. Works with spark-arranger-workspace-v1.js (which now places the Windows menu inline in the Arranger toolbar).
   1. Every instrument / tool window floats over the Arranger with a consistent title bar and a "✕ Close" button (44 px);
      Escape closes the topmost open window and returns to the intact Arranger.
   2. Hide on the Sound Browser hides only the sidebar; the Arranger expands to fill the freed width; "Show Sounds" reopens it.
   3. The empty Windows row is removed on desktop, so the Arranger starts higher and is taller.
   4. Drum Pads open as a floating window over the Arranger; the Mixer docks at the bottom under the Arranger with a
      drag-to-resize handle (mouse, pen and touch), min ~140 px, max ~65% of the viewport, height kept in localStorage.
   No network, no tracking. prefers-reduced-motion respected. */
(function () {
  'use strict';
  if (window.sparkWindowsMixerV1) return;
  var M = window.sparkWindowsMixerV1 = { version: '1.0.0', errors: [] };
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  function isPhone() { return window.innerWidth <= 900; }
  function vis(e) { if (!e || e.hidden) return false; var r = e.getBoundingClientRect(); var s = getComputedStyle(e); if (!(r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity !== 0)) return false;
    if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
    for (var n = e.parentNode; n && n.nodeType === 1; n = n.parentNode) { var ps = getComputedStyle(n); if (ps.display === 'none' || ps.visibility === 'hidden') return false; var pr = n.getBoundingClientRect(); if (/hidden|clip|auto|scroll/.test(ps.overflowX + ps.overflowY) && (r.right <= pr.left + 1 || r.left >= pr.right - 1 || r.bottom <= pr.top + 1 || r.top >= pr.bottom - 1)) return false; }
    return true; }
  function oops(w, e) { M.errors.push(w + ': ' + (e && e.message || e)); }

  var CSS = [
    '/* Spark windows + mixer v1 */',
    '@media (min-width:901px){',
    ' body.saw-on #sdMain#sdMain{grid-template-rows:54px auto minmax(0,1fr) 0px!important}',
    ' body.saw-on.ssp-dock-collapsed #sdMain#sdMain{grid-template-rows:54px auto minmax(0,1fr) 0px!important}',
    ' body.saw-on #sdMain#sdMain > #sp2Steps{grid-row:1!important;grid-column:1!important}',
    ' body.saw-on #sdMain#sdMain > #sdTools{grid-row:2!important;grid-column:1!important}',
    ' body.saw-on #sdMain#sdMain #sdArr{grid-row:3!important;grid-column:1!important}',
    ' body.saw-on #sdMain#sdMain > #sdHost{grid-row:3/5!important;grid-column:1!important}',
    ' body.saw-on #sdMain#sdMain > #sdDock{grid-row:4!important;grid-column:1!important}',
    ' body.saw-on #sdMain#sdMain.view-mixer > #sdDock{grid-row:3/5!important}',
    ' body.saw-on #sdMain#sdMain > #sawDock{grid-row:2!important}',
    ' body.swm-mixer-open #sdMain#sdMain, body.swm-mixer-open.ssp-dock-collapsed #sdMain#sdMain, body.saw-on.swm-mixer-open #sdMain#sdMain{grid-template-rows:54px auto minmax(0,1fr) var(--swm-mixer-h,240px)!important}',
    ' body.swm-mixer-open #sdMain#sdMain > #sdDock{display:grid!important;grid-template-columns:minmax(0,1fr) 150px!important;position:relative!important;padding:14px 0 6px!important}',
    ' body.swm-mixer-open #sdDock > #sdPads{display:none!important}',
    ' body.swm-mixer-open.swm-pads-open #sdDock > #sdPads{display:none!important}',
    /* Hide on the Sound Browser: only the sidebar hides; the Arranger takes the freed width */
    ' body.ssp-browser-collapsed #sdApp{grid-template-columns:minmax(0,1fr)!important}',
    ' body.ssp-browser-collapsed #sdApp > #sdMain{grid-column:1/2!important;padding-left:54px!important}',
    '}',
    '#sspRestoreBrowser.swm-show{writing-mode:horizontal-tb!important;width:auto!important;min-width:44px!important;padding:10px 6px!important;font-size:12px!important}',
    '/* Windows menu inline in the toolbar; its list drops down over the Arranger */',
    '#sdTools > #sawDock, #sdPhoneTools > #sawDock{position:relative!important;flex:none!important;display:inline-flex!important;align-items:center!important;min-height:44px!important;max-height:none!important;height:auto!important;padding:0!important;margin:0 2px 0 0!important;border:0!important;background:none!important;overflow:visible!important;z-index:60!important}',
    '#sdTools > #sawDock #sawDrawerToggle, #sdPhoneTools > #sawDock #sawDrawerToggle{height:44px!important;min-height:44px!important;padding:0 12px!important;border-radius:10px!important;font-size:13px!important}',
    '#sdTools > #sawDock > .saw-label, #sdPhoneTools > #sawDock > .saw-label{display:none!important}',
    '#sdTools > #sawDock:not(.saw-open) > button.saw-win, #sdPhoneTools > #sawDock:not(.saw-open) > button.saw-win{display:none!important}',
    '#sdTools > #sawDock.saw-open, #sdPhoneTools > #sawDock.saw-open{flex-wrap:nowrap!important}',
    '#sdTools > #sawDock.saw-open > button.saw-win, #sdPhoneTools > #sawDock.saw-open > button.saw-win, #sdTools > #sawDock.saw-open > .swm-menu > button.saw-win{display:inline-flex!important}',
    '#sawDock > .swm-menu{display:none}',
    '#sawDock.saw-open > .swm-menu{display:grid;grid-template-columns:repeat(2,minmax(150px,1fr));gap:6px;position:absolute;top:calc(100% + 4px);left:0;z-index:99999;padding:8px;border-radius:12px;border:1px solid #C9A227;background:linear-gradient(180deg,#121a33,#0a1020);box-shadow:0 14px 34px rgba(0,0,0,.55);max-width:calc(100vw - 16px)}',
    '#sawDock.saw-open > .swm-menu > button.saw-win{display:inline-flex!important;justify-content:flex-start}',
    '@media (min-width:901px){#sdTools#sdTools{flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none}#sdTools#sdTools > *{flex:none!important}#sdTools#sdTools::-webkit-scrollbar{display:none}}',
    '#sawDock > .swm-menu{position:fixed!important}',
    '/* Dec 24 mobile fix: iPhone Safari clips the fixed Windows menu inside the horizontally scrolling #sdPhoneTools (overflow-x:auto + overflow-y:hidden). */',
    '@media (max-width:900px){html body.saw-on #sdPhoneTools:has(> #sawDock.saw-open){overflow:visible!important;overflow-x:visible!important;overflow-y:visible!important}#sdPhoneTools > #sawDock.saw-open > .swm-menu{position:absolute!important;top:calc(100% + 4px)!important;left:0!important;z-index:100000!important;max-height:calc(100dvh - 260px);overflow-y:auto;-webkit-overflow-scrolling:touch}}',
    '@media (max-width:900px){#sdPhoneTools > #sawDock{margin:0!important}#sdPhoneTools{overflow:visible!important}#sdPhoneTools > #sawDock.saw-open > .swm-menu{grid-template-columns:repeat(2,minmax(130px,1fr))}}',
    '/* consistent window title bars */',
    '.swm-bar{display:flex!important;align-items:center;gap:8px;box-sizing:border-box;flex:none;min-height:52px;padding:4px 6px 4px 14px;margin:0 0 6px;border-bottom:1px solid rgba(201,162,39,.45);background:linear-gradient(180deg,rgba(18,26,51,.96),rgba(10,16,32,.96));border-radius:12px 12px 0 0;color:#FFD968}',
    '.swm-bar .swm-title{flex:1;min-width:0;font:800 15px Orbitron,system-ui,sans-serif;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.swm-close{flex:none;display:inline-flex!important;align-items:center;justify-content:center;gap:6px;min-width:84px!important;min-height:44px!important;height:44px!important;padding:0 14px!important;border-radius:12px!important;border:1px solid #C9A227!important;background:rgba(60,48,10,.6)!important;color:#FFD968!important;font:800 14px system-ui,sans-serif!important;cursor:pointer;white-space:nowrap}',
    '.swm-close:focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
    '#sawChrome .saw-close{min-width:96px!important}',
    '/* Drum Pads floating window */',
    '#swmPadsWin{position:fixed;z-index:99990;display:flex;flex-direction:column;box-sizing:border-box;border:1.5px solid #C9A227;border-radius:14px;background:linear-gradient(180deg,#0a1020,#060a16);box-shadow:0 18px 50px rgba(0,0,0,.6);overflow:hidden}',
    '#swmPadsWin[hidden]{display:none!important}',
    '#swmPadsWin > #sdPads, #swmPadsWin > #sdPadsV{display:flex!important;flex:1 1 auto;min-height:0;overflow:auto;padding:10px!important}',
    '#swmPadsWin #sdPadGrid, #swmPadsWin #sdPadGridP{flex:1 1 auto}',
    '#swmPadsWin > #sdPadsV{flex-direction:column!important;gap:8px!important}',
    '#swmPadsWin > #sdPadsV > .hd{flex:none!important;display:flex!important;justify-content:space-between;align-items:center;padding:6px 8px!important}',
    '#swmPadsWin > #sdPadsV > .hd .hud-label{writing-mode:horizontal-tb!important}',
    '#swmPadsWin #sdPadGridP{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;grid-auto-rows:minmax(60px,1fr)!important;gap:8px!important;width:100%!important;min-height:0;overflow:auto;padding-bottom:4px!important}',
    '/* bottom Mixer */',
    '#swmMixHandle{position:absolute;left:0;right:0;top:0;height:14px;cursor:ns-resize;touch-action:none;z-index:5;display:flex;align-items:center;justify-content:center}',
    '#swmMixHandle::before{content:"";width:72px;height:5px;border-radius:3px;background:repeating-linear-gradient(90deg,#C9A227 0 6px,rgba(201,162,39,.35) 6px 10px);box-shadow:0 0 8px rgba(201,162,39,.35)}',
    '#swmMixHandle:hover::before, #swmMixHandle:focus-visible::before{background:#FFD968}',
    '#swmMixHandle:focus-visible{outline:2px solid #7deefc;outline-offset:-2px}',
    '#swmMixBar{position:absolute;right:160px;top:16px;z-index:6;display:flex;align-items:center;gap:8px}',
    'body.swm-mixer-open #sdDock{position:relative}',
    '#swmMixLabel{font:800 12px Orbitron,system-ui,sans-serif;letter-spacing:.08em;color:#FFD968;padding:0 6px}',
    '#swmMixerBtn{flex:none;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(201,162,39,.52);background:rgba(201,162,39,.14);color:#f2d479;font:700 13px system-ui,sans-serif;cursor:pointer;white-space:nowrap}',
    '#swmMixerBtn[aria-pressed="true"]{border-color:#C9A227;background:rgba(60,48,10,.6);color:#FFD968}',
    'body.swm-mixer-open #sspRestoreDock{display:none!important}',
    '#swmPhoneMix{position:fixed;left:0;right:0;z-index:99985;display:flex;flex-direction:column;box-sizing:border-box;border-top:1.5px solid #C9A227;background:linear-gradient(180deg,#0a1020,#060a16);box-shadow:0 -12px 30px rgba(0,0,0,.5);padding-top:14px}',
    '#swmPhoneMix[hidden]{display:none!important}',
    '@media (max-width:900px){body.swm-mixer-open #sdView>#sdArr{bottom:var(--swm-phone-mix-h,270px)!important}}',
    '#swmPhoneMix > #sdMix{display:flex!important;position:relative!important;inset:auto!important;flex:1 1 auto;min-height:0;overflow-x:auto;overflow-y:hidden;gap:8px;padding:4px 10px 8px!important}',
    '#swmPhoneMix > .swm-bar{margin:0!important;min-height:48px}',
    '@media (min-width:901px) and (max-height:760px){#sgpPanel{max-height:calc(100dvh - 12px)!important;padding:8px 14px!important}#sgpPanel > p:not(#sgpMsg):not(#sgfHint){display:none!important}#sgpPanel #sgfHint{margin:0 0 2px!important}#sgpPanel .sgp-row{margin-top:4px!important;margin-bottom:4px!important}#sgpPanel canvas#sgpCanvas{height:min(307px, calc(100dvh - 330px))!important;width:auto!important;max-width:100%!important;margin:0 auto!important;display:block!important}#sgpPanel > .swm-bar{margin-bottom:2px!important;min-height:48px}}',
    '@media (prefers-reduced-motion:reduce){.swm-bar *,#swmPadsWin *,#swmMixHandle{transition:none!important;animation:none!important}}'
  ].join('\n');
  function style() { if ($('swmStyle')) return; var s = el('style', { id: 'swmStyle' }); s.textContent = CSS; document.head.appendChild(s); }

  /* ---------------- Windows menu: dropdown list ---------------- */
  function menu() {
    var d = $('sawDock'); if (!d) return;
    var m = d.querySelector(':scope > .swm-menu');
    if (!m) { m = el('div', { class: 'swm-menu', role: 'group', 'aria-label': 'Spark windows' }); d.appendChild(m); }
    Array.prototype.slice.call(d.children).forEach(function (c) { if (c !== m && c.matches && c.matches('button.saw-win')) m.appendChild(c); });
    if (!m.querySelector('[data-swm="mixer"]')) {
      var b = el('button', { type: 'button', class: 'saw-win', 'data-swm': 'mixer', 'aria-pressed': 'false', 'aria-label': 'Mixer window (bottom)' });
      b.appendChild(el('span', { 'aria-hidden': 'true' }, '🎚')); b.appendChild(document.createTextNode('Mixer'));
      b.addEventListener('click', function () { toggleMixer(); closeMenu(); });
      var pads = m.querySelector('[data-saw="pads"]');
      if (pads) m.insertBefore(b, pads.nextSibling); else m.appendChild(b);
    }
    var pb = m.querySelector('[data-saw="pads"]');
    if (pb && !pb.__swmRenamed) { pb.__swmRenamed = true; pb.textContent = ''; pb.appendChild(el('span', { 'aria-hidden': 'true' }, '🥁')); pb.appendChild(document.createTextNode('Drum Pads')); pb.setAttribute('aria-label', 'Drum Pads window'); }
    Array.prototype.slice.call(d.children).forEach(function (c) { if (c !== m && c.matches && c.matches('button.saw-win')) m.appendChild(c); });
  }
  function placeMenu() {
    var d = $('sawDock'); if (!d) return;
    var m = d.querySelector(':scope > .swm-menu'); if (!m) return;
    if (!d.classList.contains('saw-open')) return;
    var r = d.getBoundingClientRect();
    m.style.top = Math.round(r.bottom + 4) + 'px';
    var left = Math.round(r.left);
    var w = m.getBoundingClientRect().width || 320;
    if (left + w > window.innerWidth - 8) left = Math.max(8, window.innerWidth - 8 - w);
    m.style.left = left + 'px';
  }
  function closeMenu() { var d = $('sawDock'); if (d && d.classList.contains('saw-open')) { d.classList.remove('saw-open'); var t = $('sawDrawerToggle'); if (t) { t.setAttribute('aria-expanded', 'false'); t.textContent = '⊞ Windows ▾'; } } }

  /* toolbar Mixer button */
  function mixerBtn() {
    if (isPhone()) return;
    var tools = $('sdTools'); if (!tools || $('swmMixerBtn')) return;
    var b = el('button', { type: 'button', id: 'swmMixerBtn', 'aria-pressed': 'false', 'aria-label': 'Show or hide the Mixer at the bottom' }, '🎚 Mixer');
    b.addEventListener('click', function () { toggleMixer(); });
    var dock = $('sawDock');
    if (dock && dock.parentNode === tools) tools.insertBefore(b, dock.nextSibling); else tools.insertBefore(b, tools.firstChild);
  }

  /* ---------------- Show Sounds label ---------------- */
  function showSoundsLabel() {
    var b = $('sspRestoreBrowser');
    if (b && b.textContent !== 'Show Sounds') { b.textContent = 'Show Sounds'; b.classList.add('swm-show'); b.style.writingMode = 'vertical-rl'; b.style.left = '2px'; }
  }

  /* ---------------- Drum Pads floating window ---------------- */
  var padsHome = null, padsNode = null;
  function padsWin() {
    var w = $('swmPadsWin');
    if (!w) {
      w = el('div', { id: 'swmPadsWin', role: 'dialog', 'aria-label': 'Drum Pads', hidden: '' });
      var bar = el('div', { class: 'swm-bar' });
      bar.appendChild(el('span', { class: 'swm-title' }, '🥁 Drum Pads'));
      var c = el('button', { type: 'button', class: 'swm-close', id: 'swmPadsClose', 'aria-label': 'Close Drum Pads and return to the Arranger' }, '✕ Close');
      c.addEventListener('click', closePads);
      bar.appendChild(c); w.appendChild(bar);
      document.body.appendChild(w);
    }
    return w;
  }
  function placePadsWin() {
    var w = $('swmPadsWin'); if (!w || w.hidden) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    if (isPhone()) { w.style.left = '6px'; w.style.right = '6px'; w.style.width = 'auto'; var nav = $('sp2Nav'); var nb = nav ? nav.getBoundingClientRect().top : vh - 70; w.style.top = '110px'; w.style.height = Math.max(260, nb - 118) + 'px'; return; }
    var arr = $('sdArr'), r = arr && arr.getBoundingClientRect();
    var width = Math.min(560, vw - 40), height = Math.min(420, vh - 160);
    var left = r && r.width > 100 ? Math.round(r.left + (r.width - width) / 2) : Math.round((vw - width) / 2);
    var top = r && r.height > 100 ? Math.round(r.top + Math.max(8, (r.height - height) / 2)) : 140;
    if (document.body.classList.contains('swm-mixer-open')) { var dk = $('sdDock'); if (dk && vis(dk)) { var dt = dk.getBoundingClientRect().top; if (top + height > dt - 6) top = Math.max(64, dt - 6 - height); } }
    w.style.left = left + 'px'; w.style.top = top + 'px'; w.style.width = width + 'px'; w.style.height = height + 'px';
  }
  function padsOpen() { return document.body.classList.contains('swm-pads-open'); }
  function openPads() {
    var w = padsWin();
    var node = isPhone() ? ($('sdPadsV') || $('sdPads')) : $('sdPads');
    if (node && node.parentNode !== w) { padsHome = { parent: node.parentNode, next: node.nextSibling }; padsNode = node; w.appendChild(node); }
    w.hidden = false;
    w.__swmNode = node;
    document.body.classList.add('swm-pads-open');
    placePadsWin();
  }
  function closePads() {
    var w = $('swmPadsWin');
    if (padsNode && padsHome && padsNode.parentNode === w) { if (padsHome.next && padsHome.next.parentNode === padsHome.parent) padsHome.parent.insertBefore(padsNode, padsHome.next); else padsHome.parent.appendChild(padsNode); }
    if (w) w.hidden = true;
    document.body.classList.remove('swm-pads-open');
    if (!isPhone() && !document.body.classList.contains('swm-mixer-open')) { try { if (window.sparkStudioPolishV1 && !document.body.classList.contains('ssp-dock-collapsed')) window.sparkStudioPolishV1.setDock(true); } catch (e) {} }
    if (isPhone() && $('sdApp') && $('sdApp').getAttribute('data-pv') === 'pads') { try { window.sparkArrangerWorkspaceV1 && document.querySelector('#sp2Nav [data-nav="arr"]') && document.querySelector('#sp2Nav [data-nav="arr"]').click(); } catch (e) {} }
  }
  /* desktop: whenever the old bottom dock is expanded by Drum Pads / Pads & Mixer, show the pads as a floating window instead */
  function keepPads() {
    var w = $('swmPadsWin'); if (!w || !padsOpen()) return;
    var node = isPhone() ? ($('sdPadsV') || $('sdPads')) : $('sdPads');
    if (node && node.parentNode !== w) {
      if (w.__swmNode && w.__swmNode !== node && w.__swmNode.parentNode === w) w.__swmNode.remove();
      padsHome = { parent: node.parentNode, next: node.nextSibling }; padsNode = node; w.__swmNode = node; w.appendChild(node);
    }
    if (w.hidden) w.hidden = false;
  }
  function watchDock() {
    try { keepPads(); } catch (e) { oops('keep', e); }
    if (isPhone()) return;
    var collapsed = document.body.classList.contains('ssp-dock-collapsed');
    if (!collapsed && !document.body.classList.contains('swm-mixer-open') && !padsOpen()) openPads();
    if (!collapsed && document.body.classList.contains('swm-mixer-open')) { /* mixer owns the dock */ }
  }

  /* ---------------- bottom Mixer ---------------- */
  var LS = 'spark.mixer.height.v1';
  function maxH() { return Math.round(window.innerHeight * 0.65); }
  function clampH(h) { return Math.max(140, Math.min(maxH(), Math.round(h))); }
  function storedH() { try { var v = parseInt(localStorage.getItem(LS), 10); if (v > 0) return clampH(v); } catch (e) {} return clampH(Math.round(window.innerHeight * 0.32)); }
  function setH(h, save) {
    h = clampH(h);
    document.documentElement.style.setProperty('--swm-mixer-h', h + 'px');
    var hd = $('swmMixHandle'); if (hd) { hd.setAttribute('aria-valuenow', String(h)); hd.setAttribute('aria-valuemax', String(maxH())); }
    if (save) { try { localStorage.setItem(LS, String(h)); } catch (e) {} }
    placePadsWin();
    return h;
  }
  function mixerOpen() { return document.body.classList.contains('swm-mixer-open'); }
  var phoneMixHome = null;
  function phoneMix() {
    var w = $('swmPhoneMix');
    if (!w) {
      w = el('div', { id: 'swmPhoneMix', role: 'dialog', 'aria-label': 'Mixer', hidden: '' });
      var hd = el('div', { id: 'swmMixHandle', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-label': 'Drag to resize Mixer', 'aria-valuemin': '140' });
      hd.title = 'Drag to resize Mixer';
      w.appendChild(hd);
      var bar = el('div', { class: 'swm-bar' });
      bar.appendChild(el('span', { class: 'swm-title' }, '🎚 Mixer'));
      var c = el('button', { type: 'button', class: 'swm-close', id: 'swmMixClose', 'aria-label': 'Close Mixer and return the Arranger to full height' }, '✕ Close');
      c.addEventListener('click', closeMixer);
      bar.appendChild(c); w.appendChild(bar);
      document.body.appendChild(w);
      var drag = null;
      hd.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); drag = { id: e.pointerId, y: e.clientY, h: w.getBoundingClientRect().height }; try { hd.setPointerCapture(e.pointerId); } catch (x) {} });
      hd.addEventListener('pointermove', function (e) { if (!drag || e.pointerId !== drag.id) return; e.preventDefault(); setH(drag.h + (drag.y - e.clientY), false); placePhoneMix(); });
      function end(e) { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; setH(w.getBoundingClientRect().height, true); placePhoneMix(); }
      hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
    }
    return w;
  }
  function placePhoneMix() {
    var w = $('swmPhoneMix'); if (!w || w.hidden) return;
    var nav = $('sp2Nav'); var nb = nav && vis(nav) ? nav.getBoundingClientRect().top : window.innerHeight;
    var h = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--swm-mixer-h'), 10) || storedH();
    h = Math.min(h, Math.round(nb - 200));
    w.style.bottom = Math.round(window.innerHeight - nb) + 'px';
    w.style.height = h + 'px';
    document.documentElement.style.setProperty('--swm-phone-mix-h', h + 'px');
  }
  function openPhoneMixer() {
    var w = phoneMix(), mx = $('sdMix');
    if (mx && mx.parentNode !== w) { phoneMixHome = { parent: mx.parentNode, next: mx.nextSibling }; w.appendChild(mx); }
    setH(storedH(), false);
    w.hidden = false;
    document.body.classList.add('swm-mixer-open');
    placePhoneMix();
  }
  function closePhoneMixer() {
    var w = $('swmPhoneMix'), mx = $('sdMix');
    if (w && mx && phoneMixHome && mx.parentNode === w) { if (phoneMixHome.next && phoneMixHome.next.parentNode === phoneMixHome.parent) phoneMixHome.parent.insertBefore(mx, phoneMixHome.next); else phoneMixHome.parent.appendChild(mx); }
    if (w) w.hidden = true;
    document.body.classList.remove('swm-mixer-open');
  }
  function mixerChrome() {
    var dk = $('sdDock'); if (!dk) return;
    if (!$('swmMixHandle')) {
      var hd = el('div', { id: 'swmMixHandle', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal', 'aria-label': 'Drag to resize Mixer', 'aria-valuemin': '140' });
      hd.title = 'Drag to resize Mixer';
      dk.appendChild(hd);
      var drag = null;
      hd.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        drag = { id: e.pointerId, y: e.clientY, h: dk.getBoundingClientRect().height };
        try { hd.setPointerCapture(e.pointerId); } catch (x) {}
      });
      hd.addEventListener('pointermove', function (e) { if (!drag || e.pointerId !== drag.id) return; e.preventDefault(); setH(drag.h + (drag.y - e.clientY), false); });
      function end(e) { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; setH(dk.getBoundingClientRect().height, true); }
      hd.addEventListener('pointerup', end); hd.addEventListener('pointercancel', end);
      hd.addEventListener('keydown', function (e) {
        var h = dk.getBoundingClientRect().height;
        if (e.key === 'ArrowUp') { e.preventDefault(); setH(h + 20, true); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); setH(h - 20, true); }
      });
    }
    if (!$('swmMixBar')) {
      var bar = el('div', { id: 'swmMixBar', role: 'group', 'aria-label': 'Mixer window controls' });
      bar.appendChild(el('span', { id: 'swmMixLabel' }, '🎚 MIXER'));
      var c = el('button', { type: 'button', class: 'swm-close', id: 'swmMixClose', 'aria-label': 'Close Mixer and return the Arranger to full height' }, '✕ Close');
      c.addEventListener('click', closeMixer);
      bar.appendChild(c);
      dk.appendChild(bar);
    }
  }
  function openMixer() {
    if (isPhone()) { openPhoneMixer(); return; }
    mixerChrome();
    setH(storedH(), false);
    document.body.classList.add('swm-mixer-open');
    try { if (window.sparkStudioPolishV1) window.sparkStudioPolishV1.setDock(false); } catch (e) { oops('mixer', e); }
    placePadsWin();
    document.body.classList.remove('ssp-dock-collapsed');
    syncMixerBtn();
  }
  function closeMixer() {
    if (!mixerOpen()) return;
    if (isPhone()) { closePhoneMixer(); syncMixerBtn(); return; }
    document.body.classList.remove('swm-mixer-open');
    if (!padsOpen() || true) { try { if (window.sparkStudioPolishV1) window.sparkStudioPolishV1.setDock(true); } catch (e) {} document.body.classList.add('ssp-dock-collapsed'); }
    syncMixerBtn();
  }
  function toggleMixer() { if (mixerOpen()) closeMixer(); else openMixer(); }
  function syncMixerBtn() { var b = $('swmMixerBtn'); if (b) b.setAttribute('aria-pressed', String(mixerOpen())); var m = document.querySelector('#sawDock [data-swm="mixer"]'); if (m) m.setAttribute('aria-pressed', String(mixerOpen())); }

  /* ---------------- consistent title bars + Close on every window ---------------- */
  function labRoot() { try { var l = window.galaSparkSoundLab; var r = l && l.root && l.root(); return r ? (r.shadowRoot || r) : null; } catch (e) { return null; } }
  function clickClose(p) {
    var c = Array.prototype.find.call(p.querySelectorAll('button'), function (b) { return !b.classList.contains('swm-close') && (/^\s*(Close|✕|×|✖)\s*$/.test(b.textContent) || /^Close/i.test(b.getAttribute('aria-label') || '') || /close/i.test(b.id || '')); });
    if (c) c.click(); else p.hidden = true;
  }
  function dress(p, title, root) {
    if (!p) return;
    var bar = p.querySelector(':scope > .swm-bar');
    if (!bar) {
      bar = el('div', { class: 'swm-bar' });
      bar.appendChild(el('span', { class: 'swm-title' }, title));
      var c = el('button', { type: 'button', class: 'swm-close', 'aria-label': 'Close ' + title.replace(/^\S+\s/, '') + ' and return to the Arranger' }, '✕ Close');
      c.addEventListener('click', function (e) { e.stopPropagation(); clickClose(p); });
      bar.appendChild(c);
      p.insertBefore(bar, p.firstChild);
      p.setAttribute('data-swm-dressed', '1');
    }
    /* hide the window's own small close control so there is one clear ✕ Close */
    Array.prototype.forEach.call(p.querySelectorAll('button'), function (b) {
      if (b.classList.contains('swm-close') || bar.contains(b)) return;
      var t = (b.textContent || '').trim(), a = b.getAttribute('aria-label') || '';
      if (/^(Close|✕|×|✖)$/.test(t) || /^Close\b/i.test(a)) { if (b.style.display !== 'none') b.style.setProperty('display', 'none', 'important'); b.setAttribute('data-swm-orig-close', '1'); }
    });
  }
  function shadowStyle(root) {
    if (!root || root.__swmStyled || !root.appendChild) return;
    var s = document.createElement('style'); s.textContent = CSS; root.appendChild(s); root.__swmStyled = true;
  }
  var WINS = [
    { id: 'sgpPanel', title: '🎸 Guitar Player' },
    { id: 'spmgPanel', title: '🪄 Magic Composer' },
    { id: 'spioBar', title: '🎧 Mic & Phones' },
    { id: 'spkMidiDrawer', title: '🎵 Pre-Made MIDI' },
    { id: 'ssvPanel', title: '🎼 Score' },
    { id: 'skaPanel', title: '💿 Album' },
    { id: 'ssaPanel', title: '⏱ Tempo & Automation' },
    { id: 'shwPanel', title: '🎛 Devices / I/O' },
    { id: 'spmPanel', title: '🎚 Pro Mixer' },
    { id: 'sksPanel', title: '🎹 Synthesizers' }
  ];
  function dressAll() {
    WINS.forEach(function (w) { var p = $(w.id); if (p && vis(p)) dress(p, w.title); });
    var lr = labRoot(); if (lr) { var lp = lr.getElementById('slPanel'); if (lp && !lp.hidden) { shadowStyle(lr); dress(lp, '✦ Sound Lab'); } }
    var sme = document.querySelector('#smeRoot, #smePanel, [data-sme-root]'); if (sme && vis(sme)) dress(sme, '🎹 MIDI Editor');
    var sc = $('sawChrome');
    if (sc && !sc.hidden) { var cb = $('sawChromeClose'); if (cb && cb.textContent !== '✕ Close') cb.textContent = '✕ Close'; }
  }

  /* ---------------- Escape closes the topmost window ---------------- */
  function zOf(e) { var z = 0; for (var n = e; n && n !== document.body; n = n.parentNode) { if (n.nodeType !== 1) continue; var v = parseInt(getComputedStyle(n).zIndex, 10); if (!isNaN(v)) z = Math.max(z, v); } return z; }
  function openWindows() {
    var out = [];
    function add(e, close, z) { if (e && vis(e)) out.push({ e: e, close: close, z: z == null ? zOf(e) : z }); }
    WINS.forEach(function (w) { var p = $(w.id); add(p, function () { clickClose(p); }); });
    var lr = labRoot(); if (lr) { var lp = lr.getElementById('slPanel'); add(lp, function () { try { window.galaSparkSoundLab.close(); } catch (e) { lp.hidden = true; } }); }
    if (document.body.classList.contains('saw-play')) add($('sawChrome'), function () { try { window.sparkArrangerWorkspaceV1.close(); } catch (e) {} }, 99997);
    if (document.body.classList.contains('saw-pads')) add($('sawChrome'), function () { try { window.sparkArrangerWorkspaceV1.close(); } catch (e) {} }, 99997);
    add($('swmPadsWin'), closePads);
    var sme = document.querySelector('#smeRoot, #smePanel, [data-sme-root]');
    if (sme) add(sme, function () { var b = $('smeDone') || $('smeBack'); if (b) b.click(); });
    if (mixerOpen()) add(isPhone() ? $('swmPhoneMix') : $('sdDock'), closeMixer, 1);
    return out;
  }
  document.addEventListener('click', function () { setTimeout(placeMenu, 0); }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (document.documentElement.classList.contains('spark-fresh-wall-locked')) return;
    var d = $('sawDock');
    if (d && d.classList.contains('saw-open')) { closeMenu(); e.stopPropagation(); return; }
    var list = openWindows();
    if (!list.length) return;
    list.sort(function (a, b) { return b.z - a.z; });
    try { list[0].close(); } catch (x) { oops('esc', x); }
    e.stopPropagation();
  }, true);
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || document.documentElement.classList.contains('spark-fresh-wall-locked')) return;
    var d = $('sawDock');
    if (d && d.classList.contains('saw-open')) { closeMenu(); e.stopPropagation(); return; }
    var list = openWindows();
    if (!list.length) return;
    list.sort(function (a, b) { return b.z - a.z; });
    try { list[0].close(); } catch (x) { oops('esc', x); }
    e.stopPropagation();
  }, true);

  /* ---------------- intercept Drum Pads requests ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#sawDock [data-saw="pads"]') : null;
    if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (padsOpen()) closePads(); else openPads();
    closeMenu();
  }, true);
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#sspRestoreDock, #sspCollapseDock') : null;
    if (!t || isPhone()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (t.id === 'sspRestoreDock') { if (padsOpen()) closePads(); else openPads(); }
    else { if (padsOpen()) closePads(); else if (mixerOpen()) closeMixer(); else openPads(); }
  }, true);

  /* ---------------- tick ---------------- */
  function tick() {
    try { style(); } catch (e) {}
    try { menu(); } catch (e) { oops('menu', e); }
    try { mixerBtn(); } catch (e) { oops('btn', e); }
    try { showSoundsLabel(); } catch (e) {}
    try { watchDock(); } catch (e) { oops('dock', e); }
    try { dressAll(); } catch (e) { oops('dress', e); }
    try { placeMenu(); } catch (e) {}
    try { syncMixerBtn(); } catch (e) {}
    try {
      var rb = $('sspRestoreDock'); if (rb && !isPhone()) { if (rb.textContent !== '🥁 Drum Pads') rb.textContent = '🥁 Drum Pads'; rb.hidden = padsOpen() || mixerOpen() ? true : rb.hidden; }
      var cb = $('sspCollapseDock'); if (cb && cb.textContent.indexOf('Pads & Mixer') >= 0) cb.textContent = cb.textContent.replace('Pads & Mixer', 'Drum Pads');
    } catch (e) {}
  }
  window.addEventListener('resize', function () { if (mixerOpen()) setH(parseInt(getComputedStyle(document.documentElement).getPropertyValue('--swm-mixer-h'), 10) || storedH(), false); placePadsWin(); if (isPhone()) placePhoneMix(); });
  function boot() { style(); tick(); setInterval(function () { if (window.galaSparkPlaying) return; tick(); }, 300); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  M.openPads = openPads; M.closePads = closePads; M.openMixer = openMixer; M.closeMixer = closeMixer; M.setMixerHeight = function (h) { return setH(h, true); };
  M.openWindows = function () { return openWindows().map(function (w) { return (w.e.id || w.e.className) + ' z' + w.z; }); };
})();
