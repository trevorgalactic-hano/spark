/* SPARK KEY FOLLOW v1.0.0 · Dec 23, 2026 · Trevor's orders:
   "when the user selects a different key, every chord player must update its chords to that key" and
   "add keyboard options so the keyboard can play in the different key settings".
   Additive rung. Reads Spark's own #keySel / #scaleSel and the engine's scale table. No tracking.
   1. Chord wheel: SparkKeys.getSongKey() only refreshes when the Keyboard/Chord Player view is rebuilt, so the
      gold "your song's key" wedge stayed on C. This rung keeps SparkKeys' song key in step with #keySel/#scaleSel
      and rebuilds the wheel (and the Chord Player pads) when the key changes.
   2. Keyboard options on the Play keyboard: Key readout, note labels (Note names / Scale degrees / Off),
      play mode (All notes / Snap to key / Scale keys), and "Show only keys in the key". */
(function(){
'use strict';
if (window.sparkKeyFollowV1) return;
var SCALES = {'Major':[0,2,4,5,7,9,11],'Natural Minor':[0,2,3,5,7,8,10],'Dorian':[0,2,3,5,7,9,10],'Phrygian':[0,1,3,5,7,8,10],'Lydian':[0,2,4,6,7,9,11],'Mixolydian':[0,2,4,5,7,9,10],'Locrian':[0,1,3,5,6,8,10],'Major Pentatonic':[0,2,4,7,9],'Minor Pentatonic':[0,3,5,7,10]};
var SHARP = ['C','C\u266f','D','D\u266f','E','F','F\u266f','G','G\u266f','A','A\u266f','B'];
var FLAT  = ['C','D\u266d','D','E\u266d','E','F','G\u266d','G','A\u266d','A','B\u266d','B'];
var FLAT_MAJOR = {1:1,3:1,5:1,8:1,10:1}, FLAT_MINOR = {0:1,2:1,5:1,7:1};
var LS = 'sparkKeyFollowV1';
/* Dec 24, 2026: Diatonic Mode right on the Keyboard — all 7 diatonic modes. Values are Spark's saved scale names. */
var MODES = [['Major','Ionian (Major)'],['Dorian','Dorian'],['Phrygian','Phrygian'],['Lydian','Lydian'],['Mixolydian','Mixolydian'],['Natural Minor','Aeolian (Natural Minor)'],['Locrian','Locrian']];
var DIA_LS = 'sparkKbDiatonicV1', diaOn = false, diaPrevMode = null;
try { diaOn = localStorage.getItem(DIA_LS) === '1'; } catch (e) {}
if (diaOn) { diaPrevMode = opt.mode; opt.mode = 'scale'; }
function isMode(n){ return MODES.some(function(m){ return m[0] === n; }); }
function modeLabel(n){ for (var i = 0; i < MODES.length; i++) if (MODES[i][0] === n) return MODES[i][1]; return n; }
function setSongScale(name){
  var ss = $('scaleSel'); if (!ss || !SCALES[name]) return;
  if (ss.value !== name) { ss.value = name; try { ss.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} }
  setTimeout(onKey, 0);
}
var opt = { labels: 'names', mode: 'all', onlyInKey: false };
try { var sv = JSON.parse(localStorage.getItem(LS) || 'null'); if (sv) { if (sv.labels) opt.labels = sv.labels; if (sv.mode) opt.mode = sv.mode; opt.onlyInKey = !!sv.onlyInKey; } } catch (e) {}
function save(){ try { localStorage.setItem(LS, JSON.stringify(opt)); } catch (e) {} }
function $(id){ return document.getElementById(id); }

function keyInfo(){
  var ks = $('keySel'), ss = $('scaleSel');
  var root = ks ? parseInt(ks.value, 10) : 0; if (!(root >= 0 && root < 12)) root = 0;
  var scale = ss && SCALES[ss.value] ? ss.value : 'Major';
  var iv = SCALES[scale];
  var minorish = iv[2] === 3;
  var pcs = iv.map(function(i){ return (root + i) % 12; });
  var flats = minorish ? !!FLAT_MINOR[root] : !!FLAT_MAJOR[root];
  return { root: root, scale: scale, iv: iv, pcs: pcs, minorish: minorish, names: flats ? FLAT : SHARP };
}
function inKey(m){ return keyInfo().pcs.indexOf(((m % 12) + 12) % 12) >= 0; }
function snap(m){
  var K = keyInfo(), pc = ((m % 12) + 12) % 12;
  if (K.pcs.indexOf(pc) >= 0) return m;
  for (var d = 1; d <= 6; d++){
    if (K.pcs.indexOf((pc - d + 12) % 12) >= 0) return m - d;
    if (K.pcs.indexOf((pc + d) % 12) >= 0) return m + d;
  }
  return m;
}
function degreeOf(m){
  var K = keyInfo(), rel = (((m - K.root) % 12) + 12) % 12, i = K.iv.indexOf(rel);
  if (i >= 0) return String(i + 1);
  /* outside the key: flat or sharp of the nearest lower degree */
  for (var d = 1; d < 12; d++){ var j = K.iv.indexOf((rel - d + 12) % 12); if (j >= 0) return (d === 1 ? '\u266f' : '') + (j + 1); }
  return '';
}
function keyName(){ var K = keyInfo(); return K.names[K.root] + ' ' + K.scale; }

/* ---------------- 1. chord players follow the key ---------------- */
function syncSparkKeys(){
  var SK = window.SparkKeys; if (!SK || typeof SK.setSongKey !== 'function' || typeof SK.getSongKey !== 'function') return;
  var K = keyInfo(), want = K.minorish ? 'minor' : 'major', cur = SK.getSongKey();
  if (!cur || cur.root !== K.root || cur.mode !== want) { try { SK.setSongKey(K.root, want); } catch (e) {} }
}
function refreshChordPlayers(){
  syncSparkKeys();
  var host = $('sdChordHost');
  if (host && !host.hidden) {
    var seg = $('sp2ChordSeg');
    var circleBtn = seg && seg.querySelector('[data-cv="circle"]');
    var chordsBtn = seg && seg.querySelector('[data-cv="chords"]');
    var onChords = chordsBtn && chordsBtn.getAttribute('aria-pressed') === 'true';
    var pm = $('sdPlayModeChords');
    if (pm) { try { pm.click(); } catch (e) {} }          /* cpSetMode(true) rebuilds the wheel from the song key */
    if (onChords && chordsBtn) { try { chordsBtn.click(); } catch (e) {} }
    else if (!onChords && circleBtn && circleBtn.getAttribute('aria-pressed') !== 'true') { try { circleBtn.click(); } catch (e) {} }
  }
}

/* ---------------- 2. keyboard options ---------------- */
var panel = null, status = null;
function bed(){ return $('spk4Bed'); }
function keyEls(){ var b = bed(); return b ? [].slice.call(b.querySelectorAll('[data-midi]')) : []; }

function applyKeyboard(){
  var b = bed(); if (!b) return;
  var K = keyInfo();
  keyEls().forEach(function(el){
    var m = +el.dataset.midi;
    if (el.dataset.kfOrig == null && isFinite(m)) el.dataset.kfOrig = String(m);
    var pc = ((m % 12) + 12) % 12, isIn = K.pcs.indexOf(pc) >= 0;
    /* gold dot follows the real song scale (all six scales Spark offers) */
    var dot = el.querySelector('.dot');
    if (isIn && !dot) { dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true'); el.appendChild(dot); }
    if (!isIn && dot) dot.remove();
    el.classList.toggle('kf-out', !isIn);
    el.classList.toggle('kf-hide', opt.onlyInKey && !isIn);
    el.classList.toggle('kf-tonic', pc === K.root);
    /* labels */
    var lab = el.querySelector('.lab');
    if (!lab && el.classList.contains('bkey')) { lab = document.createElement('span'); lab.className = 'lab kf-blab'; el.appendChild(lab); }
    if (lab) {
      if (el.dataset.kfLab == null) el.dataset.kfLab = lab.textContent;
      if (opt.labels === 'off') lab.textContent = '';
      else if (diaOn) { var dg = isIn ? degreeOf(m) : ''; lab.textContent = ''; if (dg) { var a = document.createElement('b'); a.className = 'dm-deg'; a.textContent = dg; var b2 = document.createElement('i'); b2.className = 'dm-note'; b2.textContent = K.names[pc]; lab.appendChild(a); lab.appendChild(b2); } else if (opt.labels !== 'off') lab.textContent = K.names[pc]; }
      else if (opt.labels === 'degrees') lab.textContent = degreeOf(m);
      else lab.textContent = (m % 12 === 0 ? K.names[0] + (Math.floor(m / 12) - 1) : K.names[pc]);
    }
    var nm = K.names[pc] + (Math.floor(m / 12) - 1);
    el.setAttribute('aria-label', 'Play ' + nm + (isIn ? ', in ' + keyName() : ', outside ' + keyName()));
  });
  b.classList.toggle('kf-scalekeys', opt.mode === 'scale');
  if (status) status.textContent = diaOn ? ('Diatonic Mode on \u00b7 ' + K.names[K.root] + ' ' + modeLabel(K.scale) + ' \u00b7 the white keys play the mode\u2019s scale degrees in order') : 'Keyboard key: ' + keyName() + ' \u00b7 ' + (opt.mode === 'snap' ? 'Snap to key on' : opt.mode === 'scale' ? 'Scale keys: computer keys A\u2013K play the scale' : 'All notes');
  var ro = $('kfKeyReadout'); if (ro) ro.textContent = diaOn ? (K.names[K.root] + ' ' + modeLabel(K.scale)) : keyName();
  paintDiatonic();
}

/* Scale keys: lay the selected scale out on the white keys, left to right, starting on the tonic. */
function scaleLayout(){
  var b = bed(); if (!b) return;
  var whites = [].slice.call(b.querySelectorAll('.wkey'));
  var blacks = [].slice.call(b.querySelectorAll('.bkey'));
  if (opt.mode !== 'scale') {
    keyEls().forEach(function(el){ if (el.dataset.kfOrig != null) el.dataset.midi = el.dataset.kfOrig; });
    blacks.forEach(function(el){ el.classList.remove('kf-scalehide'); });
    return;
  }
  var K = keyInfo();
  var first = whites.length ? +(whites[0].dataset.kfOrig || whites[0].dataset.midi) : 60;
  /* tonic at or above the first white key */
  var tonic = first + (((K.root - first) % 12) + 12) % 12;
  whites.forEach(function(el, i){
    var oct = Math.floor(i / K.iv.length), idx = i % K.iv.length;
    el.dataset.midi = String(tonic + 12 * oct + K.iv[idx]);
  });
  blacks.forEach(function(el){ el.classList.add('kf-scalehide'); });
}

/* Snap to key: rewrite the pressed key's midi for the duration of the engine's own handler. */
function remapTarget(e){
  if (opt.mode !== 'snap') return null;
  var el = e.target;
  while (el && !(el.dataset && el.dataset.midi)) el = el.parentElement;
  if (!el || !bed() || !bed().contains(el)) return null;
  var m = +el.dataset.midi, s = snap(m);
  if (s === m) return null;
  remapTarget.m = m;
  el.dataset.midi = String(s);
  return el;
}
function installSnap(){
  var b = bed(); if (!b || b.__kfSnap) return; b.__kfSnap = true;
  var pending = [];
  function restore(){ pending.forEach(function(p){ p.el.dataset.midi = p.m; }); pending = []; }
  b.addEventListener('pointerdown', function(e){ var el = remapTarget(e); if (el) { pending.push({ el: el, m: String(remapTarget.m) }); } }, true);
  b.addEventListener('click', function(e){ var el = remapTarget(e); if (el) pending.push({ el: el, m: String(remapTarget.m) }); }, true);
  window.addEventListener('pointermove', function(e){
    if (opt.mode !== 'snap') return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    while (el && !(el.dataset && el.dataset.midi)) el = el.parentElement;
    if (!el || !b.contains(el)) return;
    var m = +(el.dataset.kfOrig != null ? el.dataset.kfOrig : el.dataset.midi), s = snap(m);
    if (s !== m && !pending.some(function(p){ return p.el === el; })) { pending.push({ el: el, m: String(m) }); el.dataset.midi = String(s); }
  }, true);
  ['pointerdown', 'click'].forEach(function(t){ b.addEventListener(t, function(){ setTimeout(restore, 0); }); });
  window.addEventListener('pointermove', function(){ setTimeout(restore, 0); });
  window.addEventListener('pointerup', function(){ setTimeout(restore, 0); });
}

/* computer keyboard in Scale keys mode: A S D F G H J K L play scale degrees */
var held = {};
function installComputerKeys(){
  var order = ['a','s','d','f','g','h','j','k','l',';',"'"];
  window.addEventListener('keydown', function(e){
    if (opt.mode !== 'scale' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    var k = e.key.toLowerCase(), i = order.indexOf(k); if (i < 0) return;
    var whites = [].slice.call((bed() || document).querySelectorAll('.wkey'));
    if (!whites.length || !whites[0].offsetParent) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var el = whites[Math.min(i, whites.length - 1)];
    held[k] = el; el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 900 + i }));
  }, true);
  window.addEventListener('keyup', function(e){
    var k = e.key.toLowerCase(); if (!held[k]) return;
    var el = held[k]; delete held[k];
    e.stopImmediatePropagation();
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 900 + order.indexOf(k) }));
  }, true);
}

function mkBtn(label, group, val, title){
  var b = document.createElement('button'); b.type = 'button'; b.className = 'kf-btn'; b.textContent = label;
  b.setAttribute('data-kf-group', group); b.setAttribute('data-kf-val', val); if (title) b.title = title;
  b.addEventListener('click', function(){
    if (group === 'only') opt.onlyInKey = !opt.onlyInKey; else opt[group] = val;
    save(); refreshAll(); paintOptions();
  });
  return b;
}
function paintOptions(){
  if (!panel) return;
  panel.querySelectorAll('[data-kf-group]').forEach(function(b){
    var g = b.getAttribute('data-kf-group'), on = g === 'only' ? opt.onlyInKey : opt[g] === b.getAttribute('data-kf-val');
    b.setAttribute('aria-pressed', String(!!on));
  });
}
function buildPanel(){
  var b = bed(); if (!b || $('kfPanel')) { panel = $('kfPanel'); return; }
  panel = document.createElement('div'); panel.id = 'kfPanel'; panel.className = 'spk4-panel kf-panel';
  panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', 'Keyboard options');
  var head = document.createElement('div'); head.className = 'kf-row kf-head';
  head.innerHTML = '<strong>\u2328 Keyboard options</strong><span class="kf-key">Key: <b id="kfKeyReadout"></b></span>';
  panel.appendChild(head);
  function row(label, items){
    var r = document.createElement('div'); r.className = 'kf-row';
    var l = document.createElement('span'); l.className = 'kf-lab'; l.textContent = label; r.appendChild(l);
    var g = document.createElement('span'); g.className = 'kf-seg'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
    items.forEach(function(it){ g.appendChild(mkBtn(it[0], it[1], it[2], it[3])); });
    r.appendChild(g); panel.appendChild(r);
  }
  row('Play mode', [['All notes', 'mode', 'all', 'Every key plays its own note'], ['Snap to key', 'mode', 'snap', 'Keys outside the song key play the nearest note in the key'], ['Scale keys', 'mode', 'scale', 'Only the notes of the song key, laid out left to right']]);
  row('Labels', [['Note names', 'labels', 'names'], ['Scale degrees', 'labels', 'degrees'], ['No labels', 'labels', 'off']]);
  row('Show', [['Only keys in the key', 'only', 'x', 'Dim and disable keys outside the song key']]);
  status = document.createElement('p'); status.className = 'kf-status'; status.setAttribute('aria-live', 'polite'); panel.appendChild(status);
  var host = b.closest('.spk4-panel') || b.parentElement;
  host.parentElement.insertBefore(panel, host); panel.__kfHost = host;
  paintOptions();
  buildDiatonic(panel);
}

var diaBox = null;
function paintDiatonic(){
  if (!diaBox) return;
  var K = keyInfo();
  var t = diaBox.querySelector('[data-dm-toggle]'); if (t) t.setAttribute('aria-pressed', String(diaOn));
  var sel = diaBox.querySelector('[data-dm-modes]'); if (sel) sel.hidden = !diaOn;
  diaBox.querySelectorAll('[data-dm-mode]').forEach(function(b){ b.setAttribute('aria-pressed', String(diaOn && b.getAttribute('data-dm-mode') === K.scale)); });
}
function setDiatonic(on){
  if (on === diaOn) return;
  diaOn = on;
  try { localStorage.setItem(DIA_LS, on ? '1' : '0'); } catch (e) {}
  if (on) {
    diaPrevMode = opt.mode; opt.mode = 'scale';
    var K = keyInfo();
    if (!isMode(K.scale)) setSongScale(/Minor/.test(K.scale) ? 'Natural Minor' : 'Major');
  } else {
    opt.mode = diaPrevMode || 'all'; diaPrevMode = null;
  }
  save(); refreshAll(); paintOptions(); paintDiatonic();
}
function buildDiatonic(panel){
  diaBox = document.createElement('div'); diaBox.className = 'dm-box'; diaBox.setAttribute('role', 'group'); diaBox.setAttribute('aria-label', 'Diatonic Mode');
  var t = document.createElement('button'); t.type = 'button'; t.className = 'kf-btn dm-toggle'; t.setAttribute('data-dm-toggle', '');
  t.textContent = '\uD83C\uDFBC Diatonic Mode'; t.title = 'Open the keyboard in any of the 7 diatonic modes';
  t.addEventListener('click', function(){ setDiatonic(!diaOn); });
  diaBox.appendChild(t);
  var sel = document.createElement('div'); sel.className = 'dm-modes'; sel.setAttribute('data-dm-modes', ''); sel.setAttribute('role', 'group'); sel.setAttribute('aria-label', 'Choose a diatonic mode');
  MODES.forEach(function(m){
    var b = document.createElement('button'); b.type = 'button'; b.className = 'kf-btn dm-mode'; b.setAttribute('data-dm-mode', m[0]); b.textContent = m[1];
    b.addEventListener('click', function(){ setSongScale(m[0]); });
    sel.appendChild(b);
  });
  diaBox.appendChild(sel);
  panel.insertBefore(diaBox, panel.firstChild.nextSibling);
  paintDiatonic();
}
function refreshAll(){ if (diaOn && opt.mode !== 'scale') opt.mode = 'scale'; if (panel && panel.__kfHost && panel.nextElementSibling !== panel.__kfHost) panel.__kfHost.parentElement.insertBefore(panel, panel.__kfHost); scaleLayout(); applyKeyboard(); }
function onKey(){ refreshChordPlayers(); refreshAll(); }

function css(){
  if ($('kfStyle')) return;
  var s = document.createElement('style'); s.id = 'kfStyle';
  s.textContent = '#kfPanel{margin:6px 0;padding:8px;border:1px solid rgba(201,162,39,.45);border-radius:12px;background:rgba(16,19,28,.85)}'
    + '.kf-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}.kf-head{justify-content:space-between;color:#f5eeda}.kf-key b{color:#C9A227}'
    + '.kf-lab{flex:1 0 100%;color:#9fb6bd;font-size:.85rem}.kf-seg{display:flex;flex-wrap:wrap;gap:6px}'
    + '.kf-btn{min-height:44px;min-width:44px;padding:8px 12px;border-radius:10px;border:1.5px solid rgba(57,213,232,.5);background:#10131c;color:#f5eeda;font:inherit;cursor:pointer;touch-action:manipulation}'
    + '.kf-btn[aria-pressed="true"]{background:#C9A227;color:#10131c;border-color:#C9A227}.kf-status{margin:4px 2px 0;color:#9fb6bd;font-size:.85rem}'
    + '#spk4Bed .kf-tonic>.lab{color:#C9A227;font-weight:700}#spk4Bed .kf-hide{opacity:.18;pointer-events:none}'
    + '#spk4Bed .kf-scalehide{display:none!important}#spk4Bed .bkey .kf-blab{position:absolute;bottom:6px;left:0;right:0;text-align:center;font-size:10px;color:#10131c;pointer-events:none}'
    + '#spk4Bed.kf-scalekeys .wkey .lab{font-weight:600}'
    + '#kfPanel .kf-btn{border:1.5px solid rgba(57,213,232,.5)!important;background:#10131c!important;color:#f5eeda!important}'
    + '#kfPanel .kf-btn[aria-pressed="true"]{background:#C9A227!important;color:#10131c!important;border-color:#C9A227!important}'
    + '.dm-box{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}.dm-toggle{font-weight:700}'
    + '.dm-modes{display:flex;flex-wrap:wrap;gap:6px}.dm-modes[hidden]{display:none!important}'
    + '.dm-mode[aria-pressed="true"]{background:#C9A227;color:#10131c;border-color:#C9A227}'
    + '#spk4Bed .dm-deg{display:block;font-size:13px;line-height:1.1;font-weight:700;color:#3b3526}'
    + '#spk4Bed .dm-note{display:block;font-style:normal;font-size:10px;line-height:1.1;font-weight:500;color:#7a725c}'
    + '#spk4Bed .bkey .dm-deg{color:#f5eeda}#spk4Bed .bkey .dm-note{color:#cfd8e6}'
    + '#spk4Bed .kf-tonic .dm-deg{color:#8a6d12}'
    /* Dec 24, 2026 (Trevor): keyboard keys never turn or stay highlighted when clicked/tapped — they just play */
    + '#spk4Bed,#spk4Bed *{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'
    + '#spkKeysPanel #spk4Bed .wkey.on,#spkKeysPanel #spk4Bed .wkey:active{background:linear-gradient(180deg,#fdfbf4 0%,#f6f2e7 78%,#ddd6c2 100%)!important;box-shadow:inset 0 -8px 12px rgba(20,24,36,.18)!important}'
    + '#spkKeysPanel #spk4Bed .bkey.on,#spkKeysPanel #spk4Bed .bkey:active{background:linear-gradient(180deg,#232c4d 0%,#0a0f22 75%,#05081a 100%)!important;box-shadow:0 8px 14px rgba(0,0,0,.6), inset 0 -6px 8px rgba(57,213,232,.12)!important}'
    + '#spkKeysPanel #spk4Bed [data-midi]{box-shadow:none}'
    + '#spkKeysPanel #spk4Bed .wkey{box-shadow:inset 0 -8px 12px rgba(20,24,36,.18)!important}'
    + '#spkKeysPanel #spk4Bed .bkey{box-shadow:0 8px 14px rgba(0,0,0,.6), inset 0 -6px 8px rgba(57,213,232,.12)!important}'
    + '@media (prefers-reduced-motion:reduce){#kfPanel *{transition:none!important}}';
  document.head.appendChild(s);
}

function boot(){
  css();
  ['keySel', 'scaleSel'].forEach(function(id){ var s = $(id); if (s) s.addEventListener('change', function(){ setTimeout(onKey, 0); }); });
  var tries = 0;
  (function wait(){
    if (bed()) { buildPanel(); installSnap(); installComputerKeys(); refreshAll(); syncSparkKeys();
      /* the keyboard rebuilds itself on octave change: re-apply options after */
      new MutationObserver(function(){ if (!bed().__kfBusy) { bed().__kfBusy = true; setTimeout(function(){ bed().__kfBusy = false; refreshAll(); }, 0); } }).observe(bed(), { childList: true, subtree: false });
      var w = $('spk4Whites'); if (w) new MutationObserver(function(){ setTimeout(refreshAll, 0); }).observe(w, { childList: true });
      return; }
    if (++tries < 80) setTimeout(wait, 250);
  })();
  /* projects that load a saved key, and key changes made without a change event */
  var last = '';
  setInterval(function(){ var K = keyInfo(), sig = K.root + '|' + K.scale; if (sig !== last) { if (last) onKey(); else { syncSparkKeys(); refreshAll(); } last = sig; } }, 500);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

window.sparkKeyFollowV1 = { version: '1.0.0', keyInfo: keyInfo, options: function(){ return JSON.parse(JSON.stringify(opt)); }, refresh: onKey, snap: snap, diatonic: function(){ return { on: diaOn }; }, modes: MODES.map(function(m){ return m[0]; }) };
})();
