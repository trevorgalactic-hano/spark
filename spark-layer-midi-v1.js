/* SPARK PROFESSIONAL · MIDI + SHEET MUSIC FOR EACH ARRANGE LAYER · spark-layer-midi-v1.js · Spark Design, Dec 23, 2026
   Additive rung. Every MIDI layer / instrument track in Arrange (desktop track heads, iPhone track cards) gets a "MIDI" button.
   It opens the existing MIDI editor (with its MIDI | Sheet music switch) loaded with THAT layer's own notes, and while it is
   linked, every edit made in the piano roll or on the sheet is written back to that same layer only:
   - the layer's notes inside the edited range are replaced by the editor's notes (shifted back to the layer's timeline);
   - notes outside the range, and every other layer, are left untouched.
   Drum layers: hits are shown as notes (kick 36, snare 38, hat 42, clap 39, plus any other drum rows) and written back as hits.
   Link state lives in sessionStorage "sparkLayerMidiLinkV1" so it survives the editor's own reloads within the tab. No network. */
(function(){
'use strict';
if (window.sparkLayerMidi) return;
var LKEY = 'sparkLayerMidiLinkV1';
var SD = null;
function lab(){ return window.galaSparkLab; }
function API(){ return window.galaSparkMidiEditor; }
function readLink(){ try { return JSON.parse(sessionStorage.getItem(LKEY) || 'null'); } catch (e) { return null; } }
function writeLink(l){ try { if (l) sessionStorage.setItem(LKEY, JSON.stringify(l)); else sessionStorage.removeItem(LKEY); } catch (e) {} }
var GM = { kick: 36, snare: 38, hat: 42, clap: 39 };
var GMREV = { 36: 'kick', 38: 'snare', 42: 'hat', 39: 'clap' };
var link = readLink(), lastSig = null, applying = false;

function rows(){ SD = SD || window.galaSparkDeepSpace; return SD && SD.rows ? SD.rows() : []; }
function findRow(key){ SD = SD || window.galaSparkDeepSpace; return SD && SD.findRow ? SD.findRow(key) : null; }
function save(){ var L = lab(); try { L && L.saveProj && L.saveProj(); } catch (e) {} try { SD.renderArrange(); } catch (e) {} }
function isDrums(r){ return r && r.tr && r.tr.role === 'drums' && r.tr.drums; }
function drumMidi(row){ if (GM[row] != null) return GM[row]; var m = /^m(\d+)$/.exec(row); return m ? +m[1] : 36; }
function drumRow(midi, tr){ if (GMREV[midi]) return GMREV[midi]; var k = Object.keys(tr.drums || {}); for (var i = 0; i < k.length; i++) if (drumMidi(k[i]) === midi) return k[i]; return 'm' + midi; }
function gridDrums(tr, kind){ return tr.role === 'drums' && kind === 'jam' && tr.drums && Array.isArray(tr.drums.kick); }

function layerNotes(r, a, b){
  var tr = r.tr, out = [];
  if (isDrums(r)) {
    Object.keys(tr.drums).forEach(function(row){
      var arr = tr.drums[row] || [];
      if (gridDrums(tr, r.kind)) arr.forEach(function(v, s){ var st = s; if (v && st >= a && st < b) out.push({ step: st - a, midi: drumMidi(row), len: 1 }); });
      else arr.forEach(function(s){ if (s >= a && s < b) out.push({ step: s - a, midi: drumMidi(row), len: 1 }); });
    });
  } else (tr.events || []).forEach(function(e){ if (e.step >= a && e.step < b) out.push({ step: e.step - a, midi: e.midi, len: Math.max(1, Math.min(e.len || 1, b - e.step)), vel: e.vel }); });
  return out.sort(function(x, y){ return x.step - y.step || x.midi - y.midi; });
}
function layerRange(r){
  SD = SD || window.galaSparkDeepSpace;
  var total = 16; try { total = SD.totalSteps ? SD.totalSteps() : 16; } catch (e) {}
  if (r.kind === 'jam') total = 16;
  return { a: 0, b: Math.max(16, total) };
}
function writeBack(l, notes){
  var r = findRow(l.rowKey); if (!r || r.kind === 'audio') return false;
  var tr = r.tr, a = l.a, b = l.b;
  applying = true;
  try {
    if (isDrums(r)) {
      var grid = gridDrums(tr, r.kind);
      Object.keys(tr.drums).forEach(function(row){
        if (grid) { var arr = tr.drums[row] || []; for (var s = a; s < b; s++) if (s % 16 < arr.length) arr[s % 16] = 0; }
        else tr.drums[row] = (tr.drums[row] || []).filter(function(s){ return !(s >= a && s < b); });
      });
      notes.forEach(function(n){
        var s = n.step + a; if (s < a || s >= b) return;
        var row = drumRow(n.midi, tr);
        if (!tr.drums[row]) tr.drums[row] = grid ? new Array(16).fill(0) : [];
        if (grid) tr.drums[row][s % 16] = 1; else if (tr.drums[row].indexOf(s) < 0) tr.drums[row].push(s);
      });
    } else {
      var keep = (tr.events || []).filter(function(e){ return !(e.step >= a && e.step < b); });
      notes.forEach(function(n){
        var s = n.step + a; if (s < a || s >= b) return;
        var ev = { step: s, midi: n.midi, len: Math.max(1, Math.min(n.len || 1, b - s)) };
        if (n.vel != null) ev.vel = n.vel;
        keep.push(ev);
      });
      tr.events = keep;
    }
    save();
  } finally { applying = false; }
  return true;
}
function sig(notes){ return JSON.stringify(notes.map(function(n){ return [n.step, n.midi, n.len]; })); }

function openLayer(rowKey, view){
  var r = findRow(rowKey); if (!r) return false;
  if (r.kind === 'audio') { try { SD.toast('That is an audio take. Audio is edited in the Mixer, not the MIDI editor.'); } catch (e) {} return false; }
  var api = API(); if (!api) return false;
  if (link) flush();
  var rg = layerRange(r), notes = layerNotes(r, rg.a, rg.b);
  var len = rg.b - rg.a, steps = len <= 16 ? 16 : (len <= 32 ? 32 : 64);
  var e = api.getState(); if (!e) return false;
  var nm = (r.name + ' · layer').slice(0, 48);
  e.name = nm; e.steps = steps; e.sel = -1;
  e.notes = notes.filter(function(n){ return n.step < steps; }).map(function(n){ return { step: n.step, midi: n.midi, len: Math.max(1, Math.min(n.len, steps - n.step)) }; });
  var mv = document.getElementById('meVoice'), cand = r.tr.inst || r.name;
  if (mv) for (var i = 0; i < mv.options.length; i++) if (mv.options[i].value === cand) { e.voice = cand; mv.value = cand; break; }
  var nameEl = document.getElementById('meName'); if (nameEl) nameEl.value = nm;
  try { localStorage.setItem('galaSparkMidiEdV1', JSON.stringify({ name: e.name, voice: e.voice, steps: e.steps, notes: e.notes, arr: e.arr || [] })); } catch (x) {}
  try { api.savePattern(); api.loadPatternByName(nm); } catch (x) {}
  link = { rowKey: rowKey, a: rg.a, b: Math.min(rg.b, rg.a + steps), name: r.name, kind: r.kind }; writeLink(link);
  lastSig = sig(e.notes);
  try { if (window.sparkScore && view) sparkScore.setView(view); } catch (x) {}
  var t = document.querySelector('[data-mv="editor"]'); if (t && t.offsetParent) t.click();
  try { SD.openTools(null, 'midiEditorPanel'); } catch (x) {}
  setTimeout(function(){
    var panel = document.getElementById('midiEditorPanel');
    if (panel && panel.classList.contains('sp174-closed')) { var h = document.getElementById('sp174Head-editor'); if (h) h.click(); }
    var sw = document.getElementById('spsSwitch'); if (sw) { try { sw.scrollIntoView({ block: 'start' }); } catch (x) {} }
    banner();
  }, 120);
  banner();
  try { SD.toast('Opened ' + r.name + ' in the MIDI editor. Edits go back to ' + r.name + ' only.'); } catch (x) {}
  return true;
}
function flush(){
  var api = API(), e = api && api.getState(); if (!link || !e) return;
  var s = sig(e.notes);
  if (s !== lastSig) { writeBack(link, e.notes); lastSig = s; banner(); }
}
function banner(){
  var sw = document.getElementById('spsSwitch'); if (!sw) return;
  var b = document.getElementById('splmBanner');
  if (!b) { b = document.createElement('div'); b.id = 'splmBanner'; b.className = 'splm-banner'; b.setAttribute('role', 'status'); sw.parentNode.insertBefore(b, sw.nextSibling); }
  if (!link) { b.hidden = true; return; }
  var r = findRow(link.rowKey);
  if (!r) { link = null; writeLink(null); b.hidden = true; return; }
  b.hidden = false;
  b.innerHTML = '<span>Editing layer <b></b> — changes go to this layer only.</span><button type="button" data-splm="unlink" data-spark-step="layer-midi-unlink">Stop editing this layer</button>';
  b.querySelector('b').textContent = r.name;
}
document.addEventListener('click', function(e){
  var u = e.target.closest && e.target.closest('[data-splm="unlink"]');
  if (u) { flush(); link = null; writeLink(null); banner(); return; }
  var btn = e.target.closest && e.target.closest('[data-splm-open]');
  if (btn) { e.preventDefault(); e.stopPropagation(); openLayer(btn.getAttribute('data-splm-open'), btn.getAttribute('data-splm-view') || null); }
}, true);

/* buttons on arrange track heads (desktop) and cards (iPhone) */
function placeButtons(){
  document.querySelectorAll('#sdApp .head[data-row], #sdApp .card[data-row]').forEach(function(h){
    var key = h.getAttribute('data-row');
    if (/^audio:/.test(key)) return;
    if (h.querySelector('[data-splm-open]')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'splm-btn';
    b.setAttribute('data-splm-open', key); b.setAttribute('data-spark-step', 'layer-midi-open');
    var nm = (h.querySelector('.nm') || {}).textContent || 'layer';
    b.setAttribute('aria-label', 'Open MIDI and sheet music for ' + nm.trim()); b.title = 'MIDI / sheet music for this layer';
    b.textContent = '🎹 MIDI';
    var host = h.querySelector('.r2') || h.querySelector('.chead') || h;
    host.appendChild(b);
  });
}

setInterval(function(){
  try { placeButtons(); } catch (e) {}
  try {
    if (!link || applying) return;
    var api = API(), e = api && api.getState(); if (!e) return;
    /* if the editor was loaded with something else (a clip, a saved pattern), drop the link */
    if (e.name && link.name && e.name !== (link.name + ' · layer').slice(0, 48)) { link = null; writeLink(null); banner(); return; }
    var s = sig(e.notes);
    if (lastSig === null) { lastSig = sig(layerNotes(findRow(link.rowKey) || { tr: {} }, link.a, link.b)); }
    if (s !== lastSig) {
      /* the layer may have changed elsewhere? editor is the source while linked */
      writeBack(link, e.notes); lastSig = s;
    }
    banner();
  } catch (x) {}
}, 350);

window.sparkLayerMidi = { version: '1.0.0', open: openLayer, link: function(){ return link ? JSON.parse(JSON.stringify(link)) : null; }, flush: flush,
  unlink: function(){ link = null; writeLink(null); banner(); } };
})();
