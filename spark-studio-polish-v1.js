/* SPARK PROFESSIONAL · STUDIO POLISH v1.0.0 · Dec 23, 2026
   Trevor's orders (Dec 23, 2026):
     "Remove the clutter the windows should collapse and the arranger should just be instruments layers and midi / sound arrangements."
     "Give the instrument editors cool controls and graphics."
     "And give the synthesizers unique cool graphics for using."
     "Tambourine." (a playable tambourine in the acoustic instruments)
   Additive. Nothing existing is removed; panels are hidden only while collapsed and can be reopened.
   - Collapsible windows: Sounds browser, the dock (pads + mixer strips), each tool panel in "All Spark tools", and the
     added Spark windows (Album, Synths, Score, Pro Mixer, Guitar Player). Collapse state is remembered on this device.
   - Arranger: in Arrange the dock (drum pads and mixer channel strips) starts collapsed, so the arranger shows the
     instrument layers and their MIDI / audio arrangements. Mixer and pads stay one tap away.
   - Instrument editors (MIDI piano roll, sheet music, per-layer MIDI) get a polished graphite/gold control style.
   - Synthesizers: each synth gets its own face — Aurora (northern lights), Ember (warm tubes), Tide (deep water) — and the
     four rack synths (Nova Analog, Prism FM, Galaxy Wave, Pulsar Bass) get their own face colours in the Sound Lab.
   - Acoustic Tambourine: plays the original synthesized tambourine voice and is listed with the acoustic hand percussion.
   Touch and desktop, controls 44 px, prefers-reduced-motion respected. No network, no tracking. */
(function(){
'use strict';
if (window.sparkStudioPolishV1) return;
var P = window.sparkStudioPolishV1 = { version: '1.0.0', errors: [] };
var KEY = 'sparkStudioPanelsV1';
function readState(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ return {}; } }
function writeState(s){ try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} }
var state = readState();
function isPhone(){ return document.documentElement.getAttribute('data-sp-layout') === 'mobile' || window.innerWidth < 760; }
function el(tag, attrs, text){ var e = document.createElement(tag); if (attrs) Object.keys(attrs).forEach(function(k){ e.setAttribute(k, attrs[k]); }); if (text != null) e.textContent = text; return e; }

/* ---------------- styles ---------------- */
function style(){
  if (document.getElementById('sparkStudioPolishStyle')) return;
  var st = el('style', { id: 'sparkStudioPolishStyle' });
  st.textContent = [
    '.ssp-collapse{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(201,162,39,.6);background:#101826;color:#f1d27a;font:700 13px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 10px;touch-action:manipulation}',
    '.ssp-collapse:focus-visible{outline:3px solid #39d5e8;outline-offset:2px}',
    '.ssp-restore{position:fixed;z-index:9000;min-width:44px;min-height:44px;border-radius:12px;border:1px solid #c9a227;background:rgba(13,19,32,.94);color:#f1d27a;font:700 13px system-ui,sans-serif;cursor:pointer;padding:0 12px;box-shadow:0 6px 18px rgba(0,0,0,.45)}',
    '.ssp-restore[hidden]{display:none}',
    '#sspRestoreBrowser{left:6px;top:50%;transform:translateY(-50%);writing-mode:vertical-rl;padding:12px 0;width:44px}',
    '#sspRestoreDock{right:12px;bottom:60px}',
    'body.ssp-browser-collapsed #sdBrowser{display:none!important}',
    'body.ssp-dock-collapsed #sdDock{display:none!important}',
    'body.ssp-dock-collapsed #sdMain#sdMain{grid-template-rows:54px 48px minmax(0,1fr) 0px!important}',
    'body.ssp-dock-collapsed #sdMain#sdMain.view-mixer #sdDock{display:grid!important}',
    '.ssp-panel-collapsed > :not(.ssp-panel-head):not(style):not(script){display:none!important}',
    '.ssp-panel-head{display:flex;align-items:center;gap:8px;min-height:44px}',
    /* instrument editor controls */
    '#midiEditorPanel .me-btn, #midiEditorPanel button, #spsSwitch button, #splmBanner button, .splm-btn, #ssvPanel button, #ssvPanel select{border-radius:10px!important}',
    '#midiEditorPanel button:not(.ssp-collapse), #splmBanner button{background:linear-gradient(180deg,#1d2740,#111827)!important;border:1px solid rgba(141,235,250,.35)!important;color:#e8f6ff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 2px 6px rgba(0,0,0,.35)}',
    '#midiEditorPanel button[aria-pressed="true"], #midiEditorPanel button.on, #spsSwitch button[aria-selected="true"]{background:linear-gradient(180deg,#f1d27a,#b8912a)!important;color:#0c1017!important;border-color:#f1d27a!important;box-shadow:0 0 12px rgba(241,210,122,.45)}',
    '#spsSwitch{background:linear-gradient(90deg,rgba(57,213,232,.12),rgba(201,162,39,.12));border:1px solid rgba(201,162,39,.35);border-radius:12px;padding:4px}',
    '.splm-btn{min-width:44px!important;min-height:44px!important;height:44px!important;background:linear-gradient(180deg,#22304d,#121a2b)!important;border:1px solid rgba(201,162,39,.7)!important;color:#f1d27a!important;font-weight:700!important}',
    '#sdApp .card .splm-btn{min-height:44px!important}',
    '#splmBanner{border-left:4px solid #c9a227;background:linear-gradient(90deg,rgba(201,162,39,.16),rgba(13,19,32,.6));border-radius:10px;padding:6px 10px}',
    '#midiEditorPanel canvas, #midiEditorPanel .me-roll{filter:drop-shadow(0 0 0 rgba(0,0,0,0))}',
    /* synthesizer faces */
    '.sks-face{position:relative;border-radius:14px;padding:10px 12px 12px;margin:12px 0 4px;overflow:hidden;border:1px solid rgba(255,255,255,.12)}',
    '.sks-face h3{margin:0 0 2px!important;font-size:17px!important;letter-spacing:.06em}',
    '.sks-face .sks-tag{font-size:12px;opacity:.85;margin:0 0 8px}',
    '.sks-face canvas.sks-art{display:block;width:100%;height:64px;border-radius:10px;margin:0 0 8px;background:rgba(0,0,0,.25)}',
    '.sks-face .sks-knobs{display:flex;gap:14px;margin:0 0 8px}',
    '.sks-face .sks-knob{width:44px;height:44px;border-radius:50%;position:relative;box-shadow:inset 0 2px 4px rgba(255,255,255,.25),0 3px 8px rgba(0,0,0,.5)}',
    '.sks-face .sks-knob::after{content:"";position:absolute;left:50%;top:5px;width:3px;height:14px;margin-left:-1.5px;border-radius:2px;background:#fff;transform-origin:50% 17px;transform:rotate(var(--rot,0deg))}',
    '.sks-face .sks-knobwrap{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;opacity:.9}',
    '.sks-face .sks-leds{display:flex;gap:6px;position:absolute;right:12px;top:12px}',
    '.sks-face .sks-led{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.25)}',
    '.sks-face .sks-led.on{background:var(--led,#fff);box-shadow:0 0 8px var(--led,#fff)}',
    '.sks-face[data-face="aurora"]{background:linear-gradient(160deg,#041b2d 0%,#0b3b4a 45%,#1d2a5a 100%);--led:#6dffcf}',
    '.sks-face[data-face="aurora"] h3{color:#9dffdf!important}',
    '.sks-face[data-face="aurora"] .sks-knob{background:radial-gradient(circle at 35% 30%,#b9fff0,#1f7d78 60%,#0a2f36)}',
    '.sks-face[data-face="aurora"] button[data-inst]{border-color:#6dffcf!important;color:#d8fff3!important;background:rgba(6,40,52,.85)!important}',
    '.sks-face[data-face="aurora"] button[aria-pressed="true"]{background:linear-gradient(180deg,#9dffdf,#3fc9a4)!important;color:#04201a!important}',
    '.sks-face[data-face="ember"]{background:linear-gradient(160deg,#2a0d06 0%,#5a1f0b 50%,#2b1408 100%);--led:#ffb347}',
    '.sks-face[data-face="ember"] h3{color:#ffc27a!important}',
    '.sks-face[data-face="ember"] .sks-knob{background:radial-gradient(circle at 35% 30%,#ffe0b0,#b5531d 60%,#3a1406)}',
    '.sks-face[data-face="ember"] button[data-inst]{border-color:#ff9d4d!important;color:#ffe2c4!important;background:rgba(50,18,8,.85)!important}',
    '.sks-face[data-face="ember"] button[aria-pressed="true"]{background:linear-gradient(180deg,#ffc27a,#e0662a)!important;color:#2a0d06!important}',
    '.sks-face[data-face="tide"]{background:linear-gradient(160deg,#03122b 0%,#07315c 50%,#0a4a6e 100%);--led:#5cc8ff}',
    '.sks-face[data-face="tide"] h3{color:#8fdcff!important}',
    '.sks-face[data-face="tide"] .sks-knob{background:radial-gradient(circle at 35% 30%,#d6f1ff,#1d6fa8 60%,#06243f)}',
    '.sks-face[data-face="tide"] button[data-inst]{border-color:#5cc8ff!important;color:#dcf3ff!important;background:rgba(4,26,52,.85)!important}',
    '.sks-face[data-face="tide"] button[aria-pressed="true"]{background:linear-gradient(180deg,#8fdcff,#2a86c9)!important;color:#03122b!important}',
    '.sks-face button[data-inst]{min-height:44px!important;border-radius:12px!important}',
    '[data-ssp-rack]{border-radius:12px;padding:6px 10px;margin:4px 0}',
    '[data-ssp-rack="nova"]{background:linear-gradient(135deg,rgba(255,90,160,.22),rgba(40,10,40,.4));border-left:4px solid #ff5aa0}',
    '[data-ssp-rack="prism"]{background:linear-gradient(135deg,rgba(170,120,255,.22),rgba(20,10,50,.4));border-left:4px solid #aa78ff}',
    '[data-ssp-rack="galaxy"]{background:linear-gradient(135deg,rgba(90,200,255,.22),rgba(5,20,45,.4));border-left:4px solid #5ac8ff}',
    '[data-ssp-rack="pulsar"]{background:linear-gradient(135deg,rgba(255,220,90,.22),rgba(45,30,5,.4));border-left:4px solid #ffdc5a}',
    '@media (prefers-reduced-motion:reduce){.ssp-collapse,.ssp-restore,.sks-face *{transition:none!important;animation:none!important}}'
  ].join('\n');
  document.head.appendChild(st);
}

/* ---------------- acoustic tambourine ---------------- */
function tambourine(){
  var L = window.galaSparkLab, G = window.galaGoldenV1, R = window.galaSparkSynthRack;
  if (!L || !G || !R || typeof G.hook !== 'function' || !R.owns || !R.owns('Symphony Tambourine')) return false;
  if (G.__sspTamb) return true;
  try { L.registerInst('Acoustic Tambourine', { fam: 'spark-acoustic', waves: [['triangle',0,0.5]], a: 0.002, d: 0.3, s: 0, r: 0.2, fc: 7000 }, { license: 'Original synthesized Spark voice — acoustic tambourine' }); } catch(e){ P.errors.push('tamb register ' + e.message); }
  var h = G.hook;
  G.hook = function(c, dest, name){ if (name === 'Acoustic Tambourine') { var a = Array.prototype.slice.call(arguments); a[2] = 'Symphony Tambourine'; return h.apply(this, a); } return h.apply(this, arguments); };
  G.__sspTamb = true;
  if (!R.__sspTamb && typeof R.acoustic === 'function') {
    var oa = R.acoustic;
    R.acoustic = function(){ var g = oa.apply(this, arguments); g.forEach(function(s){ if (s.id === 'handperc' && !s.instruments.some(function(i){ return i.name === 'Acoustic Tambourine'; })) s.instruments.push({ name: 'Acoustic Tambourine', clef: 'percussion', range: [0, 127] }); }); return g; };
    R.__sspTamb = true;
  }
  var oi = R.info;
  if (oi && !R.__sspTambInfo) { R.info = function(n){ if (n === 'Acoustic Tambourine') return { name: n, group: 'handperc', groupName: 'Hand Percussion', family: 'acoustic', clef: 'percussion', range: [0, 127] }; return oi.apply(this, arguments); }; R.__sspTambInfo = true; }
  P.tambourine = true;
  return true;
}

/* ---------------- collapsible windows ---------------- */
function restoreBtn(id, label, onClick){
  var b = document.getElementById(id);
  if (!b) { b = el('button', { type: 'button', id: id, class: 'ssp-restore' }, label); b.addEventListener('click', onClick); document.body.appendChild(b); }
  return b;
}
function setBrowser(collapsed){
  state.browser = !!collapsed; writeState(state);
  document.body.classList.toggle('ssp-browser-collapsed', !!collapsed && !isPhone());
  var rb = restoreBtn('sspRestoreBrowser', 'Sounds ▸', function(){ setBrowser(false); });
  rb.hidden = !collapsed || isPhone();
  rb.setAttribute('aria-label', 'Show the Sounds browser');
  var cb = document.getElementById('sspCollapseBrowser'); if (cb) cb.setAttribute('aria-expanded', String(!collapsed));
}
function setDock(collapsed){
  state.dock = !!collapsed; writeState(state);
  document.body.classList.toggle('ssp-dock-collapsed', !!collapsed && !isPhone());
  var rb = restoreBtn('sspRestoreDock', '▴ Pads & Mixer', function(){ setDock(false); });
  rb.hidden = !collapsed || isPhone();
  rb.setAttribute('aria-label', 'Show the drum pads and mixer');
  var cb = document.getElementById('sspCollapseDock'); if (cb) { cb.setAttribute('aria-expanded', String(!collapsed)); cb.textContent = collapsed ? '▴ Pads & Mixer' : '▾ Pads & Mixer'; }
}
function placeCollapseControls(){
  var br = document.getElementById('sdBrowser');
  if (br && !document.getElementById('sspCollapseBrowser')) {
    var b = el('button', { type: 'button', id: 'sspCollapseBrowser', class: 'ssp-collapse', 'aria-label': 'Collapse the Sounds browser', title: 'Collapse the Sounds browser' }, '◂ Hide');
    b.addEventListener('click', function(){ setBrowser(true); });
    var tabs = document.getElementById('sdTabs');
    if (tabs && tabs.parentNode === br) tabs.parentNode.insertBefore(b, tabs.nextSibling); else br.insertBefore(b, br.firstChild);
  }
  var tools = document.getElementById('sdTools');
  if (tools && !document.getElementById('sspCollapseDock')) {
    var d = el('button', { type: 'button', id: 'sspCollapseDock', class: 'ssp-collapse', title: 'Collapse or show the drum pads and mixer under the arranger' }, '▾ Pads & Mixer');
    d.addEventListener('click', function(){ setDock(!state.dock); });
    tools.appendChild(d);
  }
}
function currentView(){
  var on = document.querySelector('#sdTools [data-mv][aria-pressed="true"], #sp2Nav button[aria-current="page"], #sp2Nav button.on');
  if (on) return (on.getAttribute('data-mv') || on.innerText || '').toLowerCase().replace(/[^a-z]/g, '');
  return 'arrange';
}
var lastView = null;
function followView(){
  var v = currentView();
  if (v !== lastView) {
    if (lastView !== null || state.dock == null) {
      if (/mixer/.test(v)) setDock(false);
      else if (/arrange/.test(v) && state.dockUser == null) setDock(true);
    }
    lastView = v;
  }
}
/* tool panels inside All Spark tools: add a collapse toggle to each sp174 head */
function toolPanels(){
  document.querySelectorAll('[id^="sp174Head-"]').forEach(function(h){
    if (h.__ssp) return; h.__ssp = true;
    var id = h.id.replace('sp174Head-', '');
    var b = el('button', { type: 'button', class: 'ssp-collapse ssp-tool', 'aria-label': 'Collapse or expand this panel', 'data-ssp-tool': id }, '▾');
    b.style.marginLeft = '6px';
    b.addEventListener('click', function(e){
      e.stopPropagation();
      var panel = h.parentElement; if (!panel) return;
      var c = panel.classList.toggle('ssp-user-collapsed');
      b.textContent = c ? '▸' : '▾'; b.setAttribute('aria-expanded', String(!c));
      state.tools = state.tools || {}; state.tools[id] = c; writeState(state);
      applyTool(panel, id);
    });
    h.appendChild(b);
    var panel = h.parentElement;
    if (state.tools && state.tools[id]) { panel.classList.add('ssp-user-collapsed'); b.textContent = '▸'; }
    applyTool(panel, id);
  });
}
function applyTool(panel, id){
  if (!panel) return;
  var c = panel.classList.contains('ssp-user-collapsed');
  Array.prototype.forEach.call(panel.children, function(ch){ if (ch.id === 'sp174Head-' + id || ch.tagName === 'STYLE' || ch.tagName === 'SCRIPT') return; if (c) { if (ch.dataset.sspPrev == null) ch.dataset.sspPrev = ch.style.display || ''; ch.style.display = 'none'; } else if (ch.dataset.sspPrev != null) { ch.style.display = ch.dataset.sspPrev; delete ch.dataset.sspPrev; } });
}
/* added Spark windows: a collapse button in each header that folds the body */
var WINDOWS = [['skaPanel', 'Album'], ['sksPanel', 'Synths'], ['ssvPanel', 'Score'], ['spmPanel', 'Pro Mixer'], ['sgpPanel', 'Guitar Player']];
function windows(){
  WINDOWS.forEach(function(w){
    var p = document.getElementById(w[0]); if (!p || p.__ssp) return; p.__ssp = true;
    var close = Array.prototype.find.call(p.querySelectorAll('button'), function(b){ return /^Close$/.test(b.textContent.trim()); });
    var b = el('button', { type: 'button', class: 'ssp-collapse', 'aria-label': 'Collapse or expand the ' + w[1] + ' window', 'aria-expanded': 'true', 'data-ssp-window': w[0] }, '▾');
    b.addEventListener('click', function(){
      var c = p.classList.toggle('ssp-win-collapsed');
      Array.prototype.forEach.call(p.children, function(ch){ if (ch.contains(b) || ch.tagName === 'STYLE') return; ch.style.display = c ? 'none' : ''; });
      b.textContent = c ? '▸' : '▾'; b.setAttribute('aria-expanded', String(!c));
    });
    if (close && close.parentNode) close.parentNode.insertBefore(b, close); else p.insertBefore(b, p.firstChild);
  });
}

/* ---------------- synthesizer faces ---------------- */
var FACES = {
  aurora: { tag: 'Northern-lights glass, pads and air', knobs: ['Glow', 'Shimmer', 'Space'], art: 'aurora' },
  ember: { tag: 'Warm tube drive, leads and stabs', knobs: ['Heat', 'Drive', 'Tone'], art: 'ember' },
  tide: { tag: 'Deep water pads, bells and bass', knobs: ['Depth', 'Flow', 'Tide'], art: 'tide' }
};
function art(cv, kind){
  var w = cv.clientWidth || 380, h = 64, dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = w * dpr; cv.height = h * dpr; var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (kind === 'aurora') {
    ['rgba(109,255,207,.55)', 'rgba(120,160,255,.45)', 'rgba(200,120,255,.35)'].forEach(function(col, k){
      c.beginPath(); c.moveTo(0, h);
      for (var x = 0; x <= w; x += 4) c.lineTo(x, 30 + Math.sin(x / 38 + k * 1.7) * 12 + Math.sin(x / 13 + k) * 4 + k * 6);
      c.lineTo(w, h); c.closePath(); c.fillStyle = col; c.fill();
    });
    c.fillStyle = 'rgba(255,255,255,.8)'; for (var i = 0; i < 18; i++) { c.beginPath(); c.arc((i * 53) % w, (i * 17) % 26, 1, 0, 7); c.fill(); }
  } else if (kind === 'ember') {
    for (var j = 0; j < 7; j++) {
      var x0 = 20 + j * (w - 40) / 6;
      var g = c.createRadialGradient(x0, 40, 2, x0, 40, 22); g.addColorStop(0, 'rgba(255,230,170,.95)'); g.addColorStop(0.4, 'rgba(255,120,40,.6)'); g.addColorStop(1, 'rgba(255,60,10,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x0, 40, 22, 0, 7); c.fill();
      c.strokeStyle = 'rgba(255,200,140,.8)'; c.lineWidth = 1.5; c.beginPath(); for (var y = 8; y < 30; y += 3) { var xx = x0 + Math.sin(y / 3 + j) * 3; if (y === 8) c.moveTo(xx, y); else c.lineTo(xx, y); } c.stroke();
    }
  } else {
    ['rgba(92,200,255,.6)', 'rgba(60,140,230,.5)', 'rgba(160,230,255,.35)'].forEach(function(col, k){
      c.beginPath(); c.moveTo(0, h);
      for (var x = 0; x <= w; x += 4) c.lineTo(x, 26 + k * 12 + Math.sin(x / 26 + k * 2) * 6);
      c.lineTo(w, h); c.closePath(); c.fillStyle = col; c.fill();
    });
  }
}
function synthFaces(){
  var p = document.getElementById('sksPanel'); if (!p || p.__sspFaces) return;
  var heads = Array.prototype.filter.call(p.querySelectorAll('h3'), function(h){ return /Synth$/.test(h.textContent.trim()); });
  if (heads.length < 3) return;
  p.__sspFaces = true;
  heads.forEach(function(h){
    var id = h.textContent.trim().split(' ')[0].toLowerCase(), f = FACES[id]; if (!f) return;
    var face = el('section', { class: 'sks-face', 'data-face': id, 'aria-label': h.textContent.trim() });
    var row = h.nextElementSibling;
    h.parentNode.insertBefore(face, h);
    face.appendChild(h);
    var leds = el('div', { class: 'sks-leds', 'aria-hidden': 'true' }); for (var i = 0; i < 3; i++) leds.appendChild(el('span', { class: 'sks-led' + (i === 0 ? ' on' : '') })); face.appendChild(leds);
    face.appendChild(el('p', { class: 'sks-tag' }, f.tag));
    var cv = el('canvas', { class: 'sks-art', 'aria-hidden': 'true' }); face.appendChild(cv);
    var kn = el('div', { class: 'sks-knobs', 'aria-hidden': 'true' });
    f.knobs.forEach(function(k, i){ var w = el('div', { class: 'sks-knobwrap' }); var kb = el('div', { class: 'sks-knob' }); kb.style.setProperty('--rot', (-120 + i * 95) + 'deg'); w.appendChild(kb); w.appendChild(el('span', null, k)); kn.appendChild(w); });
    face.appendChild(kn);
    if (row) face.appendChild(row);
    requestAnimationFrame(function(){ art(cv, f.art); });
    face.addEventListener('click', function(e){ var b = e.target.closest('[data-inst]'); if (!b) return; face.querySelectorAll('.sks-led').forEach(function(l, i){ l.classList.toggle('on', i <= (Array.prototype.indexOf.call(face.querySelectorAll('[data-inst]'), b) % 3)); }); });
  });
  P.synthFaces = heads.length;
}
function rackFaces(){
  var lab = window.galaSparkSoundLab; if (!lab || !lab.root) return;
  var root; try { root = lab.root(); } catch(e){ return; }
  if (!root) return;
  var scope = root.shadowRoot || root;
  scope.querySelectorAll('button, h3, h4, .sr-syn > *').forEach(function(e){
    if (e.__sspRack) return;
    var t = (e.textContent || '').trim();
    var m = /^(Nova Analog|Prism FM|Galaxy Wave|Pulsar Bass)$/.exec(t);
    if (!m) return;
    e.__sspRack = true; e.setAttribute('data-ssp-rack', m[1].split(' ')[0].toLowerCase());
  });
}

function tick(){
  try { tambourine(); } catch(e){ P.errors.push(String(e.message || e)); }
  try { placeCollapseControls(); followView(); } catch(e){ P.errors.push(String(e.message || e)); }
  try { toolPanels(); windows(); } catch(e){ P.errors.push(String(e.message || e)); }
  try { synthFaces(); rackFaces(); } catch(e){ P.errors.push(String(e.message || e)); }
  try {
    document.querySelectorAll('.splm-btn').forEach(function(b){ if (!b.style.minHeight) b.style.minHeight = '44px'; });
  } catch(e){}
}
function boot(){
  style();
  if (state.dock == null) state.dock = true; /* arranger starts with pads & mixer collapsed */
  setBrowser(!!state.browser); setDock(!!state.dock);
  document.addEventListener('click', function(e){
    var d = e.target.closest && e.target.closest('#sspCollapseDock'); if (d) { state.dockUser = true; writeState(state); }
  }, true);
  window.addEventListener('resize', function(){ setBrowser(!!state.browser); setDock(!!state.dock); });
  tick(); setInterval(tick, 800);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
P.state = function(){ return JSON.parse(JSON.stringify(state)); };
P.setDock = setDock; P.setBrowser = setBrowser;
})();
