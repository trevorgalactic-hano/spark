/* SPARK PROFESSIONAL · ARRANGER WORKSPACE v1.0.0 · Dec 24, 2026 · Milestone 2
   Trevor's order (Dec 24, 2026): "I need the arranger to be the main window an the other windows open".
   Additive. Nothing existing is removed; the existing tool buttons stay in the page (only visually moved out of the
   crowded top bar) and are still used to open their windows.
   - The Arranger (instrument layers + MIDI / audio arrangements) is the main window as soon as Spark opens, on desktop
     and iPhone. Pads & Mixer start collapsed under the arranger on desktop.
   - A "Windows" dock lists the tools: Play / Keyboard, Chords, Guitar, Pads & Mixer, Sound Lab, Score, Album,
     Tempo & Auto. Each opens as a clean floating window (desktop) or full-width sheet (iPhone) above the Arranger, with a
     44 px Close button; clicking the same Windows button again closes it; Escape closes the open window. Closing returns
     to the Arranger with no overlay left behind.
   - Play / Keyboard and Chords show Spark's own keyboard (with key-following options) and chord player / chord wheel in a
     window above the Arranger; Pads & Mixer shows the drum pads and mixer faders (desktop dock, iPhone Mix view) with Pro Mixer.
   - Top bar: the tool buttons move into the Windows dock so Transport, BPM, Key, Save and the menu fit at 1440 and 1280 px.
   Touch and desktop, controls 44 px, prefers-reduced-motion respected. No network, no tracking. */
(function(){
'use strict';
if (window.sparkArrangerWorkspaceV1) return;
var W = window.sparkArrangerWorkspaceV1 = { version: '1.1.0', errors: [] };
function $(id){ return document.getElementById(id); }
function el(tag, attrs, text){ var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
function isPhone(){ return document.documentElement.getAttribute('data-sp-layout') === 'mobile' || window.innerWidth <= 900; }
function vis(e){ if (!e || e.hidden) return false; var r = e.getBoundingClientRect(); var s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility !== 'hidden'; }
function locked(){ return document.documentElement.classList.contains('spark-fresh-wall-locked'); }
function oops(w, e){ W.errors.push(w + ': ' + (e && e.message || e)); }

var CSS = [
'/* Spark Arranger Workspace v1 */',
'body.saw-on #sdTop > #spmBtn, body.saw-on #sdTop > #sgpBtn, body.saw-on #sdTop > #ssvBtn, body.saw-on #sdTop > #sksBtn, body.saw-on #sdTop > #skaBtn, body.saw-on #sdTop > #ssaOpen,',
'body.saw-on #sdHdr > #spmBtnP, body.saw-on #sdHdr > #sgpBtnP, body.saw-on #sdHdr > #ssvBtnP, body.saw-on #sdHdr > #sksBtnP, body.saw-on #sdHdr > #skaBtnP, body.saw-on #sdHdr > #ssaOpen{display:none!important}',
'@media (min-width:901px){body.saw-on #sdMain#sdMain{grid-template-rows:54px 52px 48px minmax(0,1fr) 300px!important}',
' body.saw-on.ssp-dock-collapsed #sdMain#sdMain{grid-template-rows:54px 52px 48px minmax(0,1fr) 0px!important}',
' body.saw-on #sdMain#sdMain > #sp2Steps{grid-row:1!important;grid-column:1!important}',
' body.saw-on #sdMain#sdMain > #sawDock{grid-row:2!important;grid-column:1!important}',
' body.saw-on #sdMain#sdMain > #sdTools{grid-row:3!important;grid-column:1!important}',
' body.saw-on #sdMain#sdMain #sdArr{grid-row:4!important;grid-column:1!important}',
' body.saw-on #sdMain#sdMain > #sdHost{grid-row:4/6!important;grid-column:1!important}',
' body.saw-on #sdMain#sdMain > #sdDock{grid-row:5!important;grid-column:1!important}',
' body.saw-on #sdMain#sdMain.view-mixer > #sdDock{grid-row:4/6!important}',
' body.saw-on #sdMain#sdMain > #sdView{grid-column:1!important}',
'}',
'#sawDock{display:flex;align-items:center;gap:6px;box-sizing:border-box;min-height:52px;padding:4px 8px;border-bottom:1px solid rgba(201,162,39,.35);background:linear-gradient(180deg,rgba(10,16,36,.92),rgba(6,10,24,.88));overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch;position:relative;z-index:5}',
'#sawDock::-webkit-scrollbar{display:none}',
'#sawDock .saw-label{flex:none;font:800 11px Orbitron,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#7deefc;padding:0 6px 0 2px;white-space:nowrap}',
'#sawDock button.saw-win{flex:none;min-height:44px;min-width:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(125,238,252,.35);background:rgba(18,28,56,.8);color:#f5eeda;font:700 13px system-ui,sans-serif;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}',
'#sawDock button.saw-win[aria-pressed="true"]{border-color:#C9A227;background:rgba(60,48,10,.6);color:#FFD968;box-shadow:0 0 0 1px rgba(201,162,39,.5),0 0 14px rgba(201,162,39,.35)}',
'#sawDock button.saw-win:focus-visible,#sawChrome button:focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
'body.sp2-mobile #sawDock{flex:none;margin:6px 0 0;padding:3px 8px;border-top:1px solid rgba(201,162,39,.25)}',
'body.sp2-mobile #sawDock .saw-label{display:none}',
'body.sp2-mobile #sawDock button.saw-win{padding:0 10px;font-size:13px}',
'/* window chrome (title bar + Close) for windows built from existing Spark views */',
'#sawChrome{position:fixed;z-index:99997;display:flex;align-items:center;gap:8px;box-sizing:border-box;padding:6px 8px 6px 14px;min-height:56px;border:1.5px solid #C9A227;border-bottom:1px solid rgba(201,162,39,.45);border-radius:14px 14px 0 0;background:linear-gradient(180deg,#121a33,#0a1020);color:#FFD968;box-shadow:0 -2px 30px rgba(0,0,0,.35)}',
'#sawChrome[hidden]{display:none!important}',
'#sawChrome .saw-title{flex:1;min-width:0;font:800 16px Orbitron,system-ui,sans-serif;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'#sawChrome .saw-extra{flex:none;min-height:44px;min-width:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(125,238,252,.45);background:rgba(18,28,56,.85);color:#f5eeda;font:700 13px system-ui,sans-serif;cursor:pointer}',
'#sawChrome .saw-close{flex:none;min-height:44px;min-width:64px;padding:0 14px;border-radius:12px;border:1px solid #C9A227;background:rgba(60,48,10,.55);color:#FFD968;font:800 14px system-ui,sans-serif;cursor:pointer}',
'/* Play / Keyboard and Chords windows (desktop: the desktop Play host; iPhone: the phone Play view) */',
'@media (min-width:901px){',
' body.saw-play #sdMain.view-play #sdArr{display:grid!important}',
' body.saw-play #sdMain.view-play #sdDock{display:none!important}',
' body.saw-play #sdMain.view-play #sdHost{display:flex!important;position:fixed!important;left:var(--saw-x)!important;top:calc(var(--saw-y) + 56px)!important;width:var(--saw-w)!important;height:calc(var(--saw-h) - 56px)!important;z-index:99996!important;margin:0!important;padding:10px!important;box-sizing:border-box;background:linear-gradient(180deg,#0a1020,#060a16)!important;border:1.5px solid #C9A227;border-top:0;border-radius:0 0 14px 14px;overflow:auto!important;box-shadow:0 24px 60px rgba(0,0,0,.6)}',
' body.saw-play #sdHost > #sdLayerRail, body.saw-play #sdHost > #sdLayerReadout{display:none!important}',
' body.saw-play #sdHost > #spkKeysZone{flex:1 1 auto!important;width:auto!important;min-width:0!important;max-width:none!important;height:auto!important;overflow:visible!important}',
' body.saw-play #spkKeysPanel{display:flex!important;flex-direction:column!important;width:100%!important;max-width:none!important;height:auto!important;overflow:visible!important}',
' body.saw-play #spkKeysPanel > *{order:3}',
' body.saw-play #spkKeysPanel > .spk4-kb-head{order:0}',
' body.saw-play #spkKeysPanel > .saw-keys-panel{order:1}',
' body.saw-play #spkKeysPanel > #kfPanel{order:2}',
' body.saw-keys #sdHost > #sp2DeskPlay{display:none!important}',
' body.saw-chords #sdHost > #spkKeysZone{display:none!important}',
' body.saw-chords #sdHost > #sp2DeskPlay{display:flex!important;flex:1 1 auto!important;width:auto!important;min-width:0!important;max-width:none!important;flex-direction:column!important}',
' body.saw-chords #sp2DeskPlay > #sdPlayModeRow{display:none!important}',
' body.saw-chords #sp2DeskPlay > #sdChordHost{display:block!important;width:100%!important}',
'}',
'@media (max-width:900px){',
' body.saw-play #sdApp #sdView > #sdArr{display:block!important}',
' body.saw-play #sdPlayV{display:flex!important;position:fixed!important;left:var(--saw-x)!important;top:calc(var(--saw-y) + 56px)!important;width:var(--saw-w)!important;height:calc(var(--saw-h) - 56px)!important;z-index:99996!important;margin:0!important;padding:8px!important;box-sizing:border-box;background:linear-gradient(180deg,#0a1020,#060a16)!important;border:1.5px solid #C9A227;border-top:0;border-radius:0 0 14px 14px;overflow:auto!important;box-shadow:0 24px 60px rgba(0,0,0,.6)}',
' body.saw-play #sdPlayV #sdPlayRow{flex:none!important;height:auto!important;min-height:0!important}',
' body.saw-play #sdPlayV #sdPlayMain{height:auto!important;overflow:visible!important}',
' body.saw-play #sdPlayV #sdLayerRail, body.saw-play #sdPlayV #sdLayerReadout, body.saw-play #sdPlayV #sdPlayModeRow, body.saw-play #sdPlayV > .sdm-hd{display:none!important}',
' body.saw-play #sdPlayMain > #sdGtrRow, body.saw-play #sdPlayMain > #sgSwitch, body.saw-play #spkInstDock, body.saw-play #sdPlayMain > .sdm-hd, body.saw-play #sdPadGridPlay{display:none!important}',
' body.saw-window #sdTp, body.saw-window #sp2Tip{display:none!important}',
' body.saw-window #sawDock{position:relative;z-index:99998!important}',
' body.saw-play #spkKeysZone{width:100%!important;height:auto!important}',
' body.saw-play #spkKeysPanel{display:flex!important;flex-direction:column!important;width:100%!important;height:auto!important}',
' body.saw-play #spkKeysPanel > *{order:3}',
' body.saw-play #spkKeysPanel > .spk4-kb-head{order:0}',
' body.saw-play #spkKeysPanel > .saw-keys-panel{order:1}',
' body.saw-play #spkKeysPanel > #kfPanel{order:2}',
' body.saw-keys #sdPlayMain > #sdChordHost{display:none!important}',
' body.saw-chords #sdPlayMain > #sdKeysHost{display:none!important}',
' body.saw-chords #sdPlayMain > #sdChordHost{display:block!important}',
' body.saw-pads #sdApp #sdView > #sdArr{display:block!important}',
' body.saw-pads #sdApp #sdView > #sdMix{display:flex!important;position:fixed!important;left:var(--saw-x)!important;top:calc(var(--saw-y) + 56px)!important;width:var(--saw-w)!important;height:calc(var(--saw-h) - 56px)!important;right:auto!important;bottom:auto!important;z-index:99996!important;margin:0!important;padding:10px!important;box-sizing:border-box;background:linear-gradient(180deg,#0a1020,#060a16)!important;border:1.5px solid #C9A227;border-top:0;border-radius:0 0 14px 14px;overflow:auto!important;box-shadow:0 24px 60px rgba(0,0,0,.6)}',
'}',
'/* existing tool windows: never wider than the screen */',
'#sgpPanel, #sksPanel, #ssvPanel, #skaPanel, #ssaPanel, #spmPanel{max-width:calc(100vw - 16px)!important;box-sizing:border-box}',
'/* Score window sits cleanly below the Windows dock so both Close and dock toggle remain accessible */',
'body.saw-on #ssvPanel{top:var(--saw-dock-bottom,172px)!important;left:8px!important;right:8px!important;bottom:8px!important;max-height:calc(100dvh - var(--saw-dock-bottom,172px) - 8px)!important;z-index:99991!important}',
'body.saw-on #sawDock{z-index:99998}',
'/* iPhone Arranger lane space: keep tools bar and transport readout compact single-row strips */',
'@media (max-width:900px){body.saw-on #sdPhoneTools{flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding:4px 8px!important;gap:6px!important}body.saw-on #sdPhoneTools::-webkit-scrollbar{display:none}body.saw-on #sdPhoneTools > *{flex:none!important}body.saw-on #sdTp{padding:4px 8px!important;gap:4px!important}body.saw-on #sdTp .row1{flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none;-webkit-overflow-scrolling:touch;gap:6px!important;padding:2px 0!important}body.saw-on #sdTp .row1::-webkit-scrollbar{display:none}body.saw-on #sdTp .row1 > *{flex:none!important}body.saw-on #sdTp .row1 .meta{display:flex!important;flex-wrap:nowrap!important;align-items:center!important;gap:6px!important}body.saw-on #sdTp .btns{padding:2px 0!important;gap:6px!important}}',
'@media (prefers-reduced-motion:reduce){#sawDock *,#sawChrome *{transition:none!important;animation:none!important}}'
].join('\n');
function style(){ if ($('sawStyle')) return; var s = el('style', { id: 'sawStyle' }); s.textContent = CSS; document.head.appendChild(s); }

/* ---------------- Arranger first ---------------- */
var userMoved = false, bootAt = Date.now();
function arrangeIsMain(){
  if (isPhone()) { var app = $('sdApp'); return !!$('sdArr') && vis($('sdArr')) && (!app || app.getAttribute('data-pv') === 'arr' || document.body.classList.contains('saw-play') || document.body.classList.contains('saw-pads')); }
  var m = $('sdMain'); return !!m && !/view-(play|editor|mixer)/.test(m.className) && vis($('sdArr'));
}
function goArrange(){
  try {
    if (isPhone()) {
      var nav = document.querySelector('#sp2Nav [data-nav="arr"]');
      if (nav && nav.getAttribute('aria-pressed') !== 'true') nav.click();
      else if ($('sdApp') && $('sdApp').getAttribute('data-pv') !== 'arr') { var t = document.querySelector('#sdTabs [data-t="arr"], #sdSeg [data-v="arr"]'); if (t) t.click(); }
    } else {
      var b = document.querySelector('#sdTools [data-mv="arrange"]');
      if (b && b.getAttribute('aria-pressed') !== 'true') b.click();
    }
  } catch(e){ oops('arrange', e); }
}
function ensureArrangeOnOpen(){
  if (locked() || userMoved || current) return;
  if (Date.now() - bootAt > 12000) return;
  if (!arrangeIsMain()) goArrange();
}
document.addEventListener('pointerdown', function(e){
  var t = e.target && e.target.closest && e.target.closest('#sp2Nav [data-nav], #sdTools [data-mv], #sp2Steps button, #sdTabs button, #sdSeg button');
  if (t && !t.closest('#sawDock')) userMoved = true;
}, true);

/* ---------------- Windows dock ---------------- */
var TOOLS = [
  { id: 'keys', label: 'Play / Keyboard', icon: '🎹' },
  { id: 'chords', label: 'Chords', icon: '🎼' },
  { id: 'guitar', label: 'Guitar', icon: '🎸' },
  { id: 'pads', label: 'Pads & Mixer', icon: '🎚' },
  { id: 'sound', label: 'Sound Lab', icon: '✦' },
  { id: 'score', label: 'Score', icon: '🎼' },
  { id: 'album', label: 'Album', icon: '💿' },
  { id: 'tempo', label: 'Tempo & Auto', icon: '⏱' }
];
var current = null; /* id of the window opened from the dock */
function dock(){
  var d = $('sawDock');
  if (!d) {
    d = el('nav', { id: 'sawDock', 'aria-label': 'Windows — open Spark tools above the Arranger' });
    var tog = el('button', { type: 'button', id: 'sawDrawerToggle', 'aria-expanded': 'false', 'aria-label': 'Explore Spark windows' }, '⊞ Windows ▾');
    tog.addEventListener('click', function(e){
      e.stopPropagation();
      var open = d.classList.toggle('saw-open');
      tog.setAttribute('aria-expanded', open ? 'true' : 'false');
      tog.textContent = open ? '⊞ Windows ▴' : '⊞ Windows ▾';
    });
    d.appendChild(tog);
    d.addEventListener('click', function(e){
      var wb = e.target && e.target.closest ? e.target.closest('button.saw-win') : null;
      if (wb) {
        d.classList.remove('saw-open');
        tog.setAttribute('aria-expanded', 'false');
        tog.textContent = '⊞ Windows ▾';
      }
    });
    document.addEventListener('click', function(e){
      if (d.classList.contains('saw-open') && !d.contains(e.target)) {
        d.classList.remove('saw-open');
        tog.setAttribute('aria-expanded', 'false');
        tog.textContent = '⊞ Windows ▾';
      }
    });
    d.appendChild(el('span', { class: 'saw-label', 'aria-hidden': 'true' }, 'Windows'));
    TOOLS.forEach(function(t){
      var b = el('button', { type: 'button', class: 'saw-win', 'data-saw': t.id, 'aria-pressed': 'false', 'aria-label': t.label + ' window' });
      b.appendChild(el('span', { 'aria-hidden': 'true' }, t.icon)); b.appendChild(document.createTextNode(t.label));
      b.addEventListener('click', function(){ toggle(t.id); });
      d.appendChild(b);
    });
  }
  var phone = isPhone();
  if (phone) {
    var pt = $('sdPhoneTools'), steps = $('sp2Steps'), main = $('sdMain');
    if (pt) { if (d.parentNode !== pt) pt.insertBefore(d, pt.firstChild); }
    else if (steps && steps.parentNode) { if (d.previousSibling !== steps) steps.parentNode.insertBefore(d, steps.nextSibling); }
    else if (main && d.parentNode !== main) main.insertBefore(d, main.firstChild);
  } else {
    var tools = $('sdTools');
    /* Dec 24: Windows sits inline at the left of the Arranger toolbar row (no separate empty row) */
    if (tools && d.parentNode !== tools) tools.insertBefore(d, tools.firstChild);
  }
  document.body.classList.add('saw-on');
  try { var dr = d.getBoundingClientRect(); if (dr && dr.bottom > 40) document.documentElement.style.setProperty('--saw-dock-bottom', Math.round(dr.bottom + 6) + 'px'); } catch(e){}
  return d;
}

/* ---------------- chrome ---------------- */
function chrome(){
  var c = $('sawChrome');
  if (!c) {
    c = el('div', { id: 'sawChrome', role: 'group', hidden: '' });
    c.appendChild(el('span', { class: 'saw-title', id: 'sawChromeTitle' }, ''));
    var x = el('button', { type: 'button', class: 'saw-extra', id: 'sawChromeExtra', hidden: '' }, 'Pro Mixer');
    x.addEventListener('click', function(){ var b = $(isPhone() ? 'spmBtnP' : 'spmBtn') || $('spmBtn') || $('spmBtnP'); if (b) b.click(); });
    c.appendChild(x);
    var cl = el('button', { type: 'button', class: 'saw-close', id: 'sawChromeClose', 'aria-label': 'Close window and return to the Arranger' }, 'Close');
    cl.addEventListener('click', function(){ closeCurrent(); });
    c.appendChild(cl);
    document.body.appendChild(c);
  }
  return c;
}
function placeChrome(title, extra){
  var c = chrome(); c.hidden = false;
  $('sawChromeTitle').textContent = title;
  $('sawChromeExtra').hidden = !extra;
  var phone = isPhone(), vw = window.innerWidth, vh = window.innerHeight;
  var x, y, w, h;
  if (phone) {
    var dk = $('sawDock'), nv = $('sp2Nav');
    x = 6; y = dk ? Math.round(dk.getBoundingClientRect().bottom + 6) : 110; w = vw - 12;
    h = Math.max(300, (nv ? nv.getBoundingClientRect().top : vh - 70) - y - 6);
  } else {
    w = Math.min(1040, vw - 80); h = Math.min(720, vh - 150);
    var arr = $('sdArr'), r = arr && arr.getBoundingClientRect();
    x = r && r.width > 100 ? Math.round(r.left + (r.width - w) / 2) : Math.round((vw - w) / 2);
    y = Math.max(64, Math.round((r && r.height > 100 ? r.top : 120) + 8));
    if (y + h > vh - 8) h = vh - 8 - y;
  }
  var st = document.documentElement.style;
  st.setProperty('--saw-x', x + 'px'); st.setProperty('--saw-y', y + 'px'); st.setProperty('--saw-w', w + 'px'); st.setProperty('--saw-h', h + 'px');
  c.style.left = x + 'px'; c.style.top = y + 'px'; c.style.width = w + 'px';
}
function hideChrome(){ var c = $('sawChrome'); if (c) c.hidden = true; }

/* ---------------- helpers for existing windows ---------------- */
var PANELS = { guitar: 'sgpPanel', score: 'ssvPanel', album: 'skaPanel', tempo: 'ssaPanel', promix: 'spmPanel', synths: 'sksPanel' };
function panelOpen(id){ var p = $(PANELS[id] || id); return !!(p && !p.hidden && vis(p)); }
function clickBtn(ids){ for (var i = 0; i < ids.length; i++) { var b = $(ids[i]); if (b) { b.click(); return true; } } return false; }
function closePanel(id){
  var p = $(PANELS[id] || id); if (!p || p.hidden) return;
  var c = Array.prototype.find.call(p.querySelectorAll('button'), function(b){ return /^\s*(Close|✕|×)\s*$/.test(b.textContent) || /^Close/.test(b.getAttribute('aria-label') || ''); });
  if (c) c.click(); else p.hidden = true;
}
function labRoot(){ var l = window.galaSparkSoundLab; try { var r = l && l.root && l.root(); return r ? (r.shadowRoot || r) : null; } catch(e){ return null; } }
function labOpen(){ var r = labRoot(); var p = r && r.getElementById ? r.getElementById('slPanel') : null; return !!(p && !p.hidden); }
function labClose(){ try { if (labOpen()) window.galaSparkSoundLab.close(); } catch(e){ oops('lab', e); } }
function markKeysPanel(){
  var bed = $('spk4Bed'); if (!bed) return;
  var p = bed.closest('.spk4-panel'); if (p && !p.classList.contains('saw-keys-panel')) p.classList.add('saw-keys-panel');
}

/* ---------------- open / close ---------------- */
function isOpen(id){
  if (id === 'keys' || id === 'chords') return current === id && document.body.classList.contains('saw-play');
  if (id === 'pads') { if (isPhone()) return document.body.classList.contains('saw-pads'); return (!document.body.classList.contains('ssp-dock-collapsed') && vis($('sdDock'))) || panelOpen('promix'); }
  if (id === 'sound') return labOpen();
  return panelOpen(id);
}
function closeAll(except){
  ['guitar', 'score', 'album', 'tempo', 'promix', 'synths'].forEach(function(k){ if (k !== except && panelOpen(k)) closePanel(k); });
  if (except !== 'sound') labClose();
  if (document.body.classList.contains('saw-play') && except !== 'keys' && except !== 'chords') closePlay();
  if (document.body.classList.contains('saw-pads') && except !== 'pads') closePads();
  if (!isPhone() && except !== 'pads' && window.sparkStudioPolishV1 && !document.body.classList.contains('ssp-dock-collapsed')) { try { window.sparkStudioPolishV1.setDock(true); } catch(e){} }
}
function openPlay(mode){
  var phone = isPhone();
  if (phone) {
    var nav = document.querySelector('#sp2Nav [data-nav="play"]'); if (nav) nav.click();
  } else {
    var b = document.querySelector('#sdTools [data-mv="play"]'); if (b) b.click();
  }
  if (phone && mode === 'keys') setTimeout(function(){
    if (current !== 'keys') return;
    var kh = $('sdKeysHost');
    if (kh && getComputedStyle(kh).display === 'none') { var kb = Array.prototype.find.call(document.querySelectorAll('#sgSwitch button.sg-sw'), function(b){ return /Keyboard/.test(b.textContent); }); if (kb) kb.click(); }
    var mk = $('sdPlayModeKeys'); if (mk && mk.getAttribute('aria-pressed') !== 'true') mk.click();
    markKeysPanel();
  }, 120);
  var m = $(mode === 'chords' ? 'sdPlayModeChords' : 'sdPlayModeKeys'); if (m && m.getAttribute('aria-pressed') !== 'true') m.click();
  document.body.classList.add('saw-play', 'saw-window', mode === 'chords' ? 'saw-chords' : 'saw-keys');
  document.body.classList.remove(mode === 'chords' ? 'saw-keys' : 'saw-chords');
  markKeysPanel();
  var title = mode === 'chords' ? '🎼 Chords — chord player and chord wheel' : '🎹 Play / Keyboard';
  placeChrome(title, false);
  setTimeout(function(){ markKeysPanel(); if (current === 'keys' || current === 'chords') placeChrome($('sawChromeTitle').textContent, false); }, 250);
}
function closePlay(){
  if (!document.body.classList.contains('saw-play')) return;
  document.body.classList.remove('saw-play', 'saw-window', 'saw-keys', 'saw-chords');
  hideChrome();
  goArrange();
  if (isPhone() && $('sdApp') && $('sdApp').getAttribute('data-pv') !== 'arr') { try { $('sdApp').setAttribute('data-pv', 'arr'); } catch(e){} }
}
function openPads(){
  if (isPhone()) {
    var nav = document.querySelector('#sp2Nav [data-nav="mix"]'); if (nav) nav.click();
    document.body.classList.add('saw-pads', 'saw-window');
    placeChrome('🎚 Pads & Mixer', true);
  } else {
    try { if (window.sparkStudioPolishV1) window.sparkStudioPolishV1.setDock(false); } catch(e){ oops('dock', e); }
    document.body.classList.remove('ssp-dock-collapsed');
  }
}
function closePads(){
  if (document.body.classList.contains('saw-pads')) {
    document.body.classList.remove('saw-pads', 'saw-window');
    hideChrome();
    goArrange();
    if ($('sdApp') && $('sdApp').getAttribute('data-pv') !== 'arr') { try { $('sdApp').setAttribute('data-pv', 'arr'); } catch(e){} }
  }
  if (!isPhone()) { try { if (window.sparkStudioPolishV1) window.sparkStudioPolishV1.setDock(true); } catch(e){} }
}
function openTool(id){
  closeAll(id);
  if (!arrangeIsMain() && id !== 'keys' && id !== 'chords') goArrange();
  if (id === 'keys' || id === 'chords') openPlay(id);
  else if (id === 'pads') openPads();
  else if (id === 'sound') { try { window.galaSparkSoundLab.open(); } catch(e){ oops('lab', e); } }
  else if (id === 'guitar') clickBtn(isPhone() ? ['sgpBtnP', 'sgpBtn'] : ['sgpBtn', 'sgpBtnP']);
  else if (id === 'score') clickBtn(isPhone() ? ['ssvBtnP', 'ssvBtn'] : ['ssvBtn', 'ssvBtnP']);
  else if (id === 'album') clickBtn(isPhone() ? ['skaBtnP', 'skaBtn'] : ['skaBtn', 'skaBtnP']);
  else if (id === 'tempo') clickBtn(['ssaOpen']);
  current = id;
  sync();
}
function closeTool(id){
  if (id === 'keys' || id === 'chords') closePlay();
  else if (id === 'pads') { closePads(); if (panelOpen('promix')) closePanel('promix'); }
  else if (id === 'sound') labClose();
  else closePanel(id);
  current = null;
  sync();
}
function closeCurrent(){
  if (current) closeTool(current);
  else { closeAll(null); hideChrome(); sync(); }
  if (!arrangeIsMain()) goArrange();
}
function toggle(id){
  if (isOpen(id)) closeTool(id);
  else openTool(id);
}
function sync(){
  /* if the user closed a window with its own Close button, clear the dock state */
  if (current && !isOpen(current)) {
    if ((current === 'keys' || current === 'chords') && document.body.classList.contains('saw-play')) closePlay();
    if (current === 'pads' && isPhone() && document.body.classList.contains('saw-pads')) closePads();
    current = null;
  }
  if (!current && !document.body.classList.contains('saw-play') && !document.body.classList.contains('saw-pads')) hideChrome();
  document.querySelectorAll('#sawDock button.saw-win').forEach(function(b){
    var id = b.getAttribute('data-saw');
    b.setAttribute('aria-pressed', String(current === id && isOpen(id)));
  });
}
document.addEventListener('keydown', function(e){
  if (e.key !== 'Escape' || locked()) return;
  if (current || document.body.classList.contains('saw-play') || document.body.classList.contains('saw-pads')) { e.stopPropagation(); closeCurrent(); }
}, true);
window.addEventListener('resize', function(){
  dock();
  if (current === 'keys' || current === 'chords') placeChrome($('sawChromeTitle').textContent, false);
  else if (current === 'pads' && isPhone()) placeChrome($('sawChromeTitle').textContent, true);
});

function tick(){
  try { dock(); } catch(e){ oops('dock', e); }
  try { ensureArrangeOnOpen(); } catch(e){ oops('arrange', e); }
  try { sync(); } catch(e){ oops('sync', e); }
}
function boot(){ style(); tick(); setInterval(function(){ if (window.galaSparkPlaying) return; tick(); }, 600); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
W.open = openTool; W.close = closeCurrent; W.toggle = toggle; W.current = function(){ return current; }; W.arrangeIsMain = arrangeIsMain;
})();
