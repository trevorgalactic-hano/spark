/* ================================================================
   SPARK SYMPHONY SCORE VIEW v1.0.0 · Dec 23, 2026
   Trevor: "All the different instruments so someone could compose a symphony and it can be in midi or sheet music."
           "Build in midi or sheet music." Edits in one view are reflected in the other.
   Additive view over the Spark Instruments & Sound core (/spark-synth-rack-v1.js, window.galaSparkSynthRack):
   - Orchestra parts (strings, woodwinds, brass, percussion) and the new synthesizers, selectable per part.
   - MIDI view: piano roll. Sheet-music view: staff notation from the core's notation() (clefs, key signature, rests, ties).
   - Both views read and write the SAME score parts, so an edit in either view shows in the other immediately.
   - Play the score, record playing from the keyboard into the selected part, export / import a standard MIDI file.
   No network use. Controls 44 px. No animation.
   ================================================================ */
(function(){
'use strict';
if (window.sparkSymphonyViewV1) return;
var V = window.sparkSymphonyViewV1 = { version: '1.0.0', errors: [] };
function R(){ return window.galaSparkSynthRack || null; }
function SC(){ var r = R(); return r && r.score; }
function el(tag, attrs, text){ var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
function btn(label, fn, attrs){ var b = el('button', Object.assign({ type: 'button' }, attrs || {}), label); b.addEventListener('click', fn); return b; }
var panel, view = 'sheet', partId = null, tool = 'write', noteLen = 4, lowMidi = 48;

function style(){
  var st = el('style', { id: 'sparkSymphonyViewStyle' });
  st.textContent = '#ssvBtn,#ssvBtnP{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid #C9A227;background:#141826;color:#FFD968;font:inherit;cursor:pointer;flex:none}' +
    '#ssvPanel{position:fixed;z-index:99991;inset:8px;background:#0b0e16;color:#e8e2cc;border:1px solid #C9A227;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;font-size:14px}' +
    '#ssvPanel[hidden]{display:none}#ssvPanel .ssv-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}' +
    '#ssvPanel button,#ssvPanel select,#ssvPanel input{min-height:44px;min-width:44px;padding:4px 10px;border-radius:9px;border:1px solid #C9A227;background:#1b1b26;color:#ffe9a8;font:inherit;cursor:pointer}' +
    '#ssvPanel button[aria-pressed="true"]{background:#C9A227;color:#0b1026;font-weight:700}' +
    '#ssvBody{flex:1;display:flex;gap:8px;min-height:0}#ssvParts{flex:0 0 220px;overflow:auto;border:1px solid rgba(201,162,39,.4);border-radius:10px;padding:6px}' +
    '#ssvParts button{display:block;width:100%;text-align:left;margin:0 0 4px}' +
    '#ssvView{flex:1;overflow:auto;border:1px solid rgba(57,213,232,.4);border-radius:10px;background:#070a12;touch-action:manipulation}' +
    '#ssvView canvas{display:block}' +
    '@media (max-width:700px){#ssvBody{flex-direction:column}#ssvParts{flex:0 0 auto;max-height:150px}}' +
    '@media (prefers-reduced-motion:reduce){#ssvPanel *{transition:none!important;animation:none!important}}';
  document.head.appendChild(st);
}
function score(){ var s = SC(); return s ? s.get() : null; }
function part(){ var s = score(); if (!s) return null; var p = s.parts.filter(function(x){ return x.id === partId; })[0]; if (!p) { p = s.parts[0]; partId = p && p.id; } return p || null; }

function build(){
  if (panel) return;
  panel = el('div', { id: 'ssvPanel', role: 'dialog', 'aria-label': 'Symphony score' }); panel.hidden = true;
  var head = el('div', { class: 'ssv-row' });
  head.appendChild(el('strong', null, 'Symphony Score'));
  var bs = btn('Sheet music', function(){ view = 'sheet'; refresh(); }, { id: 'ssvSheet', 'aria-pressed': 'true' });
  var bm = btn('MIDI piano roll', function(){ view = 'midi'; refresh(); }, { id: 'ssvMidi', 'aria-pressed': 'false' });
  head.appendChild(bs); head.appendChild(bm);
  var tw = btn('Write notes', function(){ tool = 'write'; refresh(); }, { id: 'ssvWrite' });
  var te = btn('Erase notes', function(){ tool = 'erase'; refresh(); }, { id: 'ssvErase' });
  head.appendChild(tw); head.appendChild(te);
  var len = el('select', { id: 'ssvLen', 'aria-label': 'Note length' });
  [['16', 'Sixteenth'], ['8', 'Eighth'], ['4', 'Quarter'], ['2', 'Half'], ['1', 'Whole']].forEach(function(o){ var op = el('option', { value: o[0] }, o[1]); if (o[0] === '4') op.selected = true; len.appendChild(op); });
  len.addEventListener('change', function(){ noteLen = Math.round(16 / +len.value); });
  head.appendChild(len);
  head.appendChild(btn('Play score', function(){ try { lab0(); SC().play(false); } catch(e){} }, { id: 'ssvPlay' }));
  head.appendChild(btn('Stop', function(){ try { SC().stop(); } catch(e){} }));
  var rec = btn('Record keyboard into part', function(){ var s = SC(); var on = s.armedRecord && s.armedRecord(); s.armRecord(on ? null : partId); refresh(); }, { id: 'ssvRec' });
  head.appendChild(rec);
  head.appendChild(btn('Export .MIDI', exportMidi, { id: 'ssvExport' }));
  head.appendChild(btn('Import .MIDI', importMidi, { id: 'ssvImport' }));
  var bars = el('input', { type: 'number', id: 'ssvBars', min: '1', max: '128', 'aria-label': 'Bars' }); bars.style.width = '76px';
  bars.addEventListener('change', function(){ SC().setBars(+bars.value); refresh(); });
  head.appendChild(el('label', { for: 'ssvBars' }, 'Bars')); head.appendChild(bars);
  head.appendChild(btn('Close', function(){ panel.hidden = true; }));
  panel.appendChild(head);
  var msg = el('p', { id: 'ssvMsg', role: 'status', 'aria-live': 'polite' }); msg.style.margin = '0'; panel.appendChild(msg);
  var body = el('div', { id: 'ssvBody' });
  body.appendChild(el('div', { id: 'ssvParts', 'aria-label': 'Score parts' }));
  var vw = el('div', { id: 'ssvView' }); var cv = el('canvas', { id: 'ssvCanvas' }); vw.appendChild(cv); body.appendChild(vw);
  panel.appendChild(body);
  document.body.appendChild(panel);
  cv.addEventListener('pointerdown', onTap);
  try { R().on('score', function(){ if (!panel.hidden) refresh(); }); } catch(e){}
}
function lab0(){ try { window.galaSparkLab.ac(); } catch(e){} }
function say(t){ var m = document.getElementById('ssvMsg'); if (m) m.textContent = t; }
function download(bytes, name, type){ var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
function exportMidi(){ try { var b = SC().exportMidi(); download(b, 'spark-symphony-score.mid', 'audio/midi'); say('Symphony score exported as a standard MIDI file.'); V.lastMidiBytes = b.byteLength || b.length; } catch(e){ say('MIDI export failed: ' + e.message); } }
function importMidi(){ var i = el('input', { type: 'file', accept: '.mid,.midi,audio/midi' }); i.style.display = 'none'; document.body.appendChild(i);
  i.addEventListener('change', function(){ var f = i.files[0]; if (!f) return; f.arrayBuffer().then(function(buf){ try { SC().importMidi(buf); say('MIDI file imported into the symphony score.'); refresh(); } catch(e){ say('That MIDI file could not be imported: ' + e.message); } i.remove(); }); });
  i.click(); }

function renderParts(){
  var box = document.getElementById('ssvParts'); box.innerHTML = '';
  var s = score(); if (!s) return;
  s.parts.forEach(function(p, i){
    var b = btn((i + 1) + '. ' + p.instrument + ' (' + p.notes.length + ')', function(){ partId = p.id; refresh(); }, { 'data-part': p.id, 'aria-pressed': String(p.id === partId) });
    box.appendChild(b);
  });
  var sel = el('select', { id: 'ssvAddInst', 'aria-label': 'Instrument for new part' });
  var r = R(); var groups = [];
  try { (r.orchestra() || []).forEach(function(g){ groups.push(g); }); } catch(e){}
  try { (r.acoustic ? r.acoustic() || [] : []).forEach(function(g){ groups.push({ name: 'Acoustic · ' + g.name, instruments: g.instruments }); }); } catch(e){}
  try { (r.synths() || []).forEach(function(g){ groups.push({ name: g.name, instruments: g.instruments }); }); } catch(e){}
  groups.forEach(function(g){ var og = el('optgroup', { label: g.name }); (g.instruments || []).forEach(function(ins){ og.appendChild(el('option', { value: ins.name }, ins.name)); }); sel.appendChild(og); });
  box.appendChild(sel);
  box.appendChild(btn('Add part', function(){ SC().addPart(sel.value); refresh(); }, { id: 'ssvAddPart' }));
  var p = part();
  if (p) {
    var ch = sel.cloneNode(true); ch.id = 'ssvPartInst'; ch.setAttribute('aria-label', 'Instrument of the selected part'); ch.value = p.instrument;
    ch.addEventListener('change', function(){ SC().setInstrument(p.id, ch.value); refresh(); });
    box.appendChild(el('div', null, 'Selected part instrument')); box.appendChild(ch);
    box.appendChild(btn('Remove selected part', function(){ SC().removePart(p.id); partId = null; refresh(); }));
  }
}
var CELL = 22, ROWH = 12, LEFT = 70, TOP = 20, ROWS = 48;
var STEPW = 26, STAFFGAP = 9;
var hits = [];
function refresh(){
  if (!panel || panel.hidden) return;
  part();
  document.getElementById('ssvSheet').setAttribute('aria-pressed', String(view === 'sheet'));
  document.getElementById('ssvMidi').setAttribute('aria-pressed', String(view === 'midi'));
  document.getElementById('ssvWrite').setAttribute('aria-pressed', String(tool === 'write'));
  document.getElementById('ssvErase').setAttribute('aria-pressed', String(tool === 'erase'));
  var s = SC(); var rb = document.getElementById('ssvRec'); if (rb && s.armedRecord) rb.setAttribute('aria-pressed', String(s.armedRecord() === partId && !!partId));
  var b = document.getElementById('ssvBars'); var sc = score(); if (sc) b.value = sc.bars;
  renderParts();
  if (view === 'midi') drawMidi(); else drawSheet();
  V.view = view; V.partId = partId;
}
V.refresh = refresh;

function drawMidi(){
  var cv = document.getElementById('ssvCanvas'), s = score(), p = part(); if (!s || !p) return;
  var total = SC().totalSteps(), spb = SC().stepsPerBar();
  var p0 = part(); var notes = p0.notes;
  var lo = 48; if (notes.length) { lo = Math.min.apply(null, notes.map(function(n){ return n.midi; })) - 6; }
  lowMidi = Math.max(0, Math.min(127 - ROWS, lo));
  cv.width = LEFT + total * CELL; cv.height = TOP + ROWS * ROWH + 10;
  var g = cv.getContext('2d'); g.fillStyle = '#070a12'; g.fillRect(0, 0, cv.width, cv.height);
  for (var r = 0; r < ROWS; r++) { var m = lowMidi + ROWS - 1 - r, y = TOP + r * ROWH; var black = [1, 3, 6, 8, 10].indexOf(m % 12) >= 0;
    g.fillStyle = black ? '#0d1220' : '#121829'; g.fillRect(LEFT, y, total * CELL, ROWH - 1);
    if (m % 12 === 0) { g.fillStyle = '#7deefc'; g.font = '10px sans-serif'; g.fillText('C' + (Math.floor(m / 12) - 1), 8, y + ROWH - 2); } }
  for (var st = 0; st <= total; st++) { var x = LEFT + st * CELL; g.strokeStyle = st % spb === 0 ? '#C9A227' : (st % 4 === 0 ? '#334' : '#1c2233'); g.beginPath(); g.moveTo(x, TOP); g.lineTo(x, TOP + ROWS * ROWH); g.stroke();
    if (st % spb === 0 && st < total) { g.fillStyle = '#C9A227'; g.font = '11px sans-serif'; g.fillText(String(st / spb + 1), x + 3, 14); } }
  hits = [];
  notes.forEach(function(n){ var r = lowMidi + ROWS - 1 - n.midi; if (r < 0 || r >= ROWS) return; var x = LEFT + n.step * CELL, y = TOP + r * ROWH;
    g.fillStyle = '#FFD968'; g.fillRect(x + 1, y + 1, Math.max(3, n.len * CELL - 2), ROWH - 2); hits.push({ n: n }); });
  g.fillStyle = '#bfe8c8'; g.font = '12px sans-serif';
}
function midiFromY(y){ var r = Math.floor((y - TOP) / ROWH); return lowMidi + ROWS - 1 - r; }

var LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
function staffPos(midi, clef, fifths){
  var sp = SC().spell(midi, fifths || 0); var d = sp.letter + 7 * sp.oct;
  var ref = clef === 'bass' ? (4 + 7 * 3) : clef === 'alto' ? (3 + 7 * 4) : (2 + 7 * 4); /* bottom line: bass G2, alto F3, treble E4 */
  return { pos: d - ref, spell: sp };
}
function midiForStaff(pos, clef, fifths){
  var ref = clef === 'bass' ? (4 + 7 * 3) : clef === 'alto' ? (3 + 7 * 4) : (2 + 7 * 4);
  var d = pos + ref, letter = ((d % 7) + 7) % 7, oct = Math.floor(d / 7);
  var acc = 0; if (fifths > 0) { var so = [3, 0, 4, 1, 5, 2, 6]; if (so.indexOf(letter) < fifths) acc = 1; }
  if (fifths < 0) { var fo = [6, 2, 5, 1, 4, 0, 3]; if (fo.indexOf(letter) < -fifths) acc = -1; }
  return 12 * (oct + 1) + LETTER_PC[letter] + acc;
}
function drawSheet(){
  var cv = document.getElementById('ssvCanvas'), s = score(), p = part(); if (!s || !p) return;
  var nota = SC().notation(p.id); if (!nota) return;
  var spb = nota.stepsPerBar, bars = nota.bars.length, perLine = Math.max(1, Math.min(4, Math.floor(((document.getElementById('ssvView').clientWidth || 800) - 20) / (LEFT + spb * STEPW + 20))));
  var lines = Math.ceil(bars / perLine), lineH = 150;
  cv.width = 20 + LEFT + perLine * (spb * STEPW + 20); cv.height = lines * lineH + 20;
  var g = cv.getContext('2d'); g.fillStyle = '#f6f1e3'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#111'; g.strokeStyle = '#111';
  hits = [];
  var fifths = 0; try { var ks = nota.keySignature; fifths = typeof ks === 'number' ? ks : (ks && (ks.fifths != null ? ks.fifths : 0)) || 0; } catch(e){}
  for (var b = 0; b < bars; b++) {
    var li = Math.floor(b / perLine), bi = b % perLine;
    var x0 = 10 + LEFT + bi * (spb * STEPW + 20), top = 20 + li * lineH + 50;
    for (var l = 0; l < 5; l++) { var y = top + l * STAFFGAP; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + spb * STEPW, y); g.stroke(); }
    g.font = '22px serif'; g.fillText(nota.clef === 'bass' ? '\uD834\uDD22' : nota.clef === 'alto' ? '\uD834\uDD21' : '\uD834\uDD1E', x0 - 60, top + (nota.clef === 'bass' ? 2.6 : 3.6) * STAFFGAP);
    if (bi === 0) { g.font = '12px sans-serif'; g.fillText(p.instrument.replace('Symphony ', ''), x0 - 64, top - 26); }
    g.font = '10px sans-serif'; g.fillText(String(b + 1), x0 + 2, top - 8);
    g.beginPath(); g.moveTo(x0 + spb * STEPW, top); g.lineTo(x0 + spb * STEPW, top + 4 * STAFFGAP); g.stroke();
    /* click map for this bar: every step and staff position */
    hits.push({ bar: b, x0: x0, top: top, spb: spb, clef: nota.clef, fifths: fifths, start: b * spb });
    nota.bars[b].events.forEach(function(ev){
      var x = x0 + (ev.step - b * spb) * STEPW + 8;
      if (ev.rest) { g.fillStyle = '#111'; var ry = top + 2 * STAFFGAP; if (ev.value === 'whole' || ev.steps >= 16) g.fillRect(x, top + STAFFGAP, 10, 4); else if (ev.steps >= 8) g.fillRect(x, top + 2 * STAFFGAP - 4, 10, 4); else { g.font = '18px serif'; g.fillText('\uD834\uDD3D', x, ry + 8); } return; }
      ev.notes.forEach(function(nn){
        var written = nn.written != null ? nn.written : nn.midi;
        var sp = staffPos(written, nota.clef, fifths), y = top + 4 * STAFFGAP - sp.pos * (STAFFGAP / 2);
        g.fillStyle = '#111';
        for (var lp = -2; lp >= sp.pos; lp -= 2) { var ly = top + 4 * STAFFGAP - lp * (STAFFGAP / 2); g.beginPath(); g.moveTo(x - 7, ly); g.lineTo(x + 9, ly); g.stroke(); }
        for (var hp = 10; hp <= sp.pos; hp += 2) { var hy = top + 4 * STAFFGAP - hp * (STAFFGAP / 2); g.beginPath(); g.moveTo(x - 7, hy); g.lineTo(x + 9, hy); g.stroke(); }
        g.beginPath(); g.ellipse(x, y, 6, 4.3, -0.3, 0, Math.PI * 2); if (ev.steps >= 8) { g.lineWidth = 1.6; g.stroke(); } else g.fill();
        if (ev.steps < 16) { g.beginPath(); g.moveTo(x + 5.5, y); g.lineTo(x + 5.5, y - 28); g.stroke(); }
        if (ev.dotted) { g.beginPath(); g.arc(x + 10, y - 2, 1.6, 0, Math.PI * 2); g.fill(); }
        if (sp.spell && sp.spell.acc) { g.font = '14px serif'; g.fillText(sp.spell.alter < 0 ? '\u266D' : '\u266F', x - 17, y + 5); }
        hits.push({ note: nn, x: x, y: y, step: ev.step });
      });
    });
  }
}
function onTap(e){
  var cv = document.getElementById('ssvCanvas'), rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) * (cv.width / rc.width), y = (e.clientY - rc.top) * (cv.height / rc.height);
  var p = part(); if (!p) return; var s = SC();
  if (view === 'midi') {
    if (x < LEFT || y < TOP) return;
    var step = Math.floor((x - LEFT) / CELL), midi = midiFromY(y);
    if (step < 0 || step >= s.totalSteps() || midi < 0 || midi > 127) return;
    var ex = p.notes.filter(function(n){ return n.midi === midi && step >= n.step && step < n.step + n.len; })[0];
    if (tool === 'erase' || ex) { if (ex) s.removeNote(p.id, ex.step, ex.midi); }
    else { s.addNote(p.id, step, midi, noteLen); try { s.hearNote(p.id, midi); } catch(er){} }
  } else {
    var hit = hits.filter(function(h){ return h.note && Math.abs(h.x - x) < 10 && Math.abs(h.y - y) < 8; })[0];
    if (hit) { if (tool === 'erase') { s.removeNote(p.id, hit.step, hit.note.midi); } else { try { s.hearNote(p.id, hit.note.midi); } catch(er){} } refresh(); return; }
    if (tool === 'erase') return;
    var bar = hits.filter(function(h){ return h.bar != null && x >= h.x0 && x <= h.x0 + h.spb * STEPW; })[0]; if (!bar) return;
    var stp = bar.start + Math.max(0, Math.min(bar.spb - 1, Math.floor((x - bar.x0 - 8) / STEPW + 0.5)));
    var pos = Math.round((bar.top + 4 * STAFFGAP - y) / (STAFFGAP / 2));
    var m = midiForStaff(pos, bar.clef, bar.fifths);
    var info = null; try { info = R().info(p.instrument); } catch(er){}
    if (info && info.written) m -= info.written;
    if (m < 0 || m > 127) return;
    s.addNote(p.id, stp, m, noteLen); try { s.hearNote(p.id, m); } catch(er){}
  }
  refresh();
}
function place(){
  var a = document.getElementById('sksBtn') || document.getElementById('skaBtn') || document.getElementById('sdExport');
  if (a && !document.getElementById('ssvBtn')) { var b = btn('Score', function(){ open(); }, { id: 'ssvBtn', 'aria-haspopup': 'dialog' }); a.parentNode.insertBefore(b, a); }
  var m = document.getElementById('sksBtnP') || document.getElementById('skaBtnP') || document.getElementById('sdMenuP');
  if (m && !document.getElementById('ssvBtnP')) { var b2 = btn('Score', function(){ open(); }, { id: 'ssvBtnP', 'aria-haspopup': 'dialog' }); m.parentNode.insertBefore(b2, m); }
}
function open(){ build(); panel.hidden = false; refresh(); }
V.open = open;
function boot(){ style(); var n = 0; (function w(){ place(); if ((!document.getElementById('ssvBtn') || !document.getElementById('ssvBtnP')) && n++ < 40) setTimeout(w, 500); })(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
