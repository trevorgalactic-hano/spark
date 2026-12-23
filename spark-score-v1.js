/* SPARK PROFESSIONAL · SHEET MUSIC + ORCHESTRA SCORE · spark-score-v1.js · Spark Design, Dec 23, 2026
   Additive rung beside the existing MIDI editor (piano roll). Adds a MIDI | Sheet music switch inside #midiEditorPanel.
   Both views edit the SAME notes: the sheet reads window.galaSparkMidiEditor.getState() and writes through the editor's own
   placeNote / stretchNote / eraseNote / clearAll, so the piano roll redraws and the draft (galaSparkMidiEdV1) saves exactly as before.
   Orchestra score: several parts, each a saved MIDI pattern in the editor's own saved-pattern library (galaSparkCustomV1, kind 'midi').
   A part is shown by loading its pattern into the editor; leaving it saves it back. No new audio: parts play through the editor's
   own ▶ HEAR IT with the part's existing Spark instrument.
   New storage key: localStorage "sparkScoreV1" {v:1, view:'midi'|'sheet', layout:'part'|'score', parts:[{name, voice, section, clef}], active}
   — the score's part list and view choices only; notes stay in the editor's own storage. No network, no tracking. */
(function(){
'use strict';
if (window.sparkScore) return;
var KEY = 'sparkScoreV1';
var panel = document.getElementById('midiEditorPanel');
if (!panel) return;
function $(id){ return document.getElementById(id); }
function API(){ return window.galaSparkMidiEditor; }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function layoutMode(){ return document.documentElement.getAttribute('data-sp-layout') || 'desktop'; }
function readState(){ try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
function songKey(){ try { var P = window.galaSparkLab.getP(); return { key: ((+P.key) % 12 + 12) % 12, scale: P.scale || 'Major' }; } catch (e) { return { key: 0, scale: 'Major' }; } }

var SECTIONS = [
  { id: 'strings', name: 'Strings', items: [['Violin 1', 'Violin', 'treble'], ['Violin 2', 'Violin', 'treble'], ['Viola', 'Viola', 'alto'], ['Cello', 'Cello', 'bass'], ['Contrabass', 'Contrabass', 'bass'], ['Orchestral Strings', 'Orchestral Strings', 'treble']] },
  { id: 'woodwinds', name: 'Woodwinds', items: [['Flute', 'Flute', 'treble'], ['Oboe', 'Oboe', 'treble'], ['Clarinet', 'Clarinet', 'treble'], ['Bassoon', 'Bassoon', 'bass']] },
  { id: 'brass', name: 'Brass', items: [['Trumpet', 'Trumpet', 'treble'], ['French Horn', 'French Horn', 'treble'], ['Trombone', 'Trombone', 'bass'], ['Tuba', 'Tuba', 'bass']] },
  { id: 'perc', name: 'Percussion & keys', items: [['Timpani', 'Timpani', 'bass'], ['Harp', 'Harp', 'treble'], ['Concert Grand', 'Concert Grand', 'treble']] }
];
var DEFAULT_PARTS = [
  { name: 'Score · Violin', voice: 'Violin', section: 'strings', clef: 'treble' },
  { name: 'Score · Viola', voice: 'Viola', section: 'strings', clef: 'alto' },
  { name: 'Score · Cello', voice: 'Cello', section: 'strings', clef: 'bass' },
  { name: 'Score · Flute', voice: 'Flute', section: 'woodwinds', clef: 'treble' }
];
var S = readState() || {};
S.v = 1; S.view = S.view === 'sheet' ? 'sheet' : 'midi';
S.layout = (S.layout === 'part' || S.layout === 'score') ? S.layout : (layoutMode() === 'mobile' ? 'part' : 'score');
if (!Array.isArray(S.parts) || !S.parts.length) S.parts = JSON.parse(JSON.stringify(DEFAULT_PARTS));
if (typeof S.active !== 'number') S.active = -1;
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

/* ---------------- music theory for notation ---------------- */
var LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
var LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
var MAJ_FIFTHS = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 8: -4, 3: -3, 10: -2, 5: -1 };
var MAJ_TONIC_LETTER = { 0: 0, 7: 4, 2: 1, 9: 5, 4: 2, 11: 6, 6: 3, 1: 3, 8: 0, 3: 4, 10: 1, 5: 5 };
var SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6], FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];
function keySig(){
  var k = songKey(), tonic = k.key, minor = /minor/i.test(k.scale);
  var maj = minor ? (tonic + 3) % 12 : tonic;
  var f = MAJ_FIFTHS[maj]; if (f == null) f = 0;
  var acc = [0, 0, 0, 0, 0, 0, 0];
  if (f > 0) for (var i = 0; i < f; i++) acc[SHARP_ORDER[i]] = 1;
  if (f < 0) for (var j = 0; j < -f; j++) acc[FLAT_ORDER[j]] = -1;
  var tl = MAJ_TONIC_LETTER[maj]; if (minor) tl = (tl + 5) % 7;
  return { fifths: f, acc: acc, tonicLetter: tl, minor: minor };
}
var CLEF = {
  treble: { bottomDia: 4 * 7 + 2, glyph: '\uD834\uDD1E', name: 'Treble clef' },
  bass:   { bottomDia: 2 * 7 + 4, glyph: '\uD834\uDD22', name: 'Bass clef' },
  alto:   { bottomDia: 3 * 7 + 3, glyph: '\uD834\uDD21', name: 'Alto clef' }
};
function spell(midi, ks, preferLetter){
  var pc = ((midi % 12) + 12) % 12, oct = Math.floor(midi / 12) - 1;
  if (preferLetter != null) {
    var L = preferLetter, d = pc - LETTER_PC[L]; if (d > 6) d -= 12; if (d < -6) d += 12;
    if (Math.abs(d) <= 2) { var o = oct; if (L === 0 && pc >= 10) o = oct - 1; if (L === 6 && pc <= 1) o = oct + 1; return { letter: L, acc: d, oct: o, dia: o * 7 + L }; }
  }
  var order = ks.fifths < 0 ? [0, -1, 1] : [0, 1, -1];
  for (var a = 0; a < order.length; a++) for (var l = 0; l < 7; l++) {
    if (((LETTER_PC[l] + order[a]) % 12 + 12) % 12 === pc) {
      var oo = oct; if (l === 0 && pc >= 10) oo = oct - 1; if (l === 6 && pc <= 1) oo = oct + 1;
      return { letter: l, acc: order[a], oct: oo, dia: oo * 7 + l };
    }
  }
  return { letter: 0, acc: 0, oct: oct, dia: oct * 7 };
}
function noteName(midi){ var N = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']; return N[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1); }

/* durations in 16th-note steps */
var DURS = [
  { steps: 16, name: 'Whole', rest: true }, { steps: 8, name: 'Half', rest: true }, { steps: 4, name: 'Quarter', rest: true },
  { steps: 2, name: 'Eighth', rest: true }, { steps: 1, name: 'Sixteenth', rest: true }
];
function splitDur(len){ var out = [], left = len; [16, 8, 4, 2, 1].forEach(function(d){ while (left >= d) { out.push(d); left -= d; } }); return out; }

/* ---------------- state helpers ---------------- */
function ed(){ var a = API(); return a && a.getState ? a.getState() : null; }
function notesOf(){ var e = ed(); return e ? e.notes.map(function(n, i){ return { step: n.step, midi: n.midi, len: n.len, i: i }; }) : []; }
function savedPatterns(){ var a = API(); try { return a && a.savedPatterns ? a.savedPatterns() : []; } catch (e) { return []; } }
function patternByName(nm){ var l = savedPatterns(); for (var i = 0; i < l.length; i++) if (l[i] && l[i].name === nm) return l[i]; return null; }
function partNotes(idx){
  var e = ed(); if (!e) return [];
  if (idx === S.active || S.active < 0) return e.notes.map(function(n){ return { step: n.step, midi: n.midi, len: n.len }; });
  var p = patternByName(S.parts[idx].name);
  return p && Array.isArray(p.notes) ? p.notes.map(function(n){ return { step: n.step, midi: n.midi, len: n.len }; }) : [];
}
function partSteps(idx){
  var e = ed(); if (!e) return 16;
  if (idx === S.active || S.active < 0) return e.steps;
  var p = patternByName(S.parts[idx].name);
  return p && [16, 32, 64].indexOf(p.steps) >= 0 ? p.steps : e.steps;
}
function setVoice(v){
  var sel = $('meVoice'); if (!sel) return;
  for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === v || sel.options[i].textContent === v) { sel.value = sel.options[i].value; sel.dispatchEvent(new Event('change', { bubbles: true })); return; }
}
function voiceExists(v){ var sel = $('meVoice'); if (!sel) return false; for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === v) return true; return false; }
function saveActivePart(){
  var a = API(), e = ed(); if (!a || !e || S.active < 0 || !S.parts[S.active]) return;
  var nm = S.parts[S.active].name, nameEl = $('meName');
  e.name = nm; if (nameEl) nameEl.value = nm;
  try { a.savePattern(); } catch (x) {}
}
function activatePart(idx){
  var a = API(), e = ed(); if (!a || !e || !S.parts[idx]) return;
  if (S.active >= 0 && S.active !== idx) saveActivePart();
  if (S.active < 0 && idx >= 0) { /* first time: keep whatever is on the roll by saving it under its own name */ try { a.savePattern(); } catch (x) {} }
  S.active = idx; save();
  var p = S.parts[idx];
  if (patternByName(p.name)) { try { a.loadPatternByName(p.name); } catch (x) {} }
  else {
    try { a.clearAll(); } catch (x) {}
    e.name = p.name; var nameEl = $('meName'); if (nameEl) nameEl.value = p.name;
    try { a.savePattern(); } catch (x) {}
  }
  setVoice(p.voice);
  sel = null;
  render();
  status('Part: ' + p.name.replace(/^Score · /, '') + ' — played by ' + p.voice + '.');
}

/* ---------------- editing ---------------- */
var dur = 4, tool = 'note', sel = null; /* sel = {step, midi} */
function findNote(step, midi){ var e = ed(); if (!e) return -1; for (var i = 0; i < e.notes.length; i++) if (e.notes[i].step === step && e.notes[i].midi === midi) return i; return -1; }
function selectedIndex(){ if (!sel) return -1; return findNote(sel.step, sel.midi); }
function ensureActive(){
  if (S.layout === 'score' && S.active < 0) { activatePart(0); }
  if (S.layout === 'score' && S.active >= 0) return true;
  return true;
}
function placeAt(step, midi){
  var a = API(), e = ed(); if (!a || !e) return;
  step = Math.max(0, Math.min(e.steps - 1, step));
  if (tool === 'erase') { var hit = noteStartingIn(step, midi); if (hit >= 0) { a.eraseNote(hit); status('Erased a note.'); } sel = null; render(); return; }
  var n = a.placeNote(step, midi);
  if (n) {
    var want = Math.min(dur, e.steps - n.step);
    if (n.len !== want) a.stretchNote(e.notes.indexOf(n), want);
    sel = { step: n.step, midi: n.midi };
    status(noteName(n.midi) + ' · ' + durName(want) + ' · step ' + (n.step + 1));
    try { window.galaSparkLab.perfKey(n.midi, e.voice); } catch (x) {}
  }
  render();
}
function noteStartingIn(step, midi){
  var e = ed(); if (!e) return -1;
  for (var i = 0; i < e.notes.length; i++) { var n = e.notes[i]; if (n.midi === midi && step >= n.step && step < n.step + n.len) return i; }
  return -1;
}
function durName(s){ for (var i = 0; i < DURS.length; i++) if (DURS[i].steps === s) return DURS[i].name.toLowerCase() + ' note'; return s + ' steps'; }
function deleteSelected(){ var a = API(), i = selectedIndex(); if (i < 0) { status('Tap a note first, then Delete.'); return; } a.eraseNote(i); sel = null; status('Note deleted.'); render(); }
function setSelectedDuration(d){
  var a = API(), e = ed(), i = selectedIndex();
  dur = d;
  if (i >= 0) { var n = e.notes[i]; a.stretchNote(i, Math.min(d, e.steps - n.step)); status('Note length: ' + durName(d) + '.'); }
  render();
}

/* ---------------- drawing ---------------- */
var SP = 11; /* staff space px */
function svgEl(n, at){ var x = document.createElementNS('http://www.w3.org/2000/svg', n); for (var k in at) x.setAttribute(k, at[k]); return x; }
function drawPart(svg, idx, y0, opt){
  var ks = keySig(), p = S.parts[idx] || { clef: 'treble', name: 'MIDI editor', voice: '' };
  var clef = CLEF[p.clef] || CLEF.treble;
  var steps = partSteps(idx), bars = Math.max(1, Math.round(steps / 16));
  var notes = partNotes(idx).slice().sort(function(a, b){ return a.step - b.step || a.midi - b.midi; });
  var editable = opt.editable;
  var left = 14, x = left;
  var top = y0 + 34; /* top staff line */
  var bottom = top + 4 * SP;
  function yOf(dia){ return bottom - (dia - clef.bottomDia) * SP / 2; }
  var g = svgEl('g', { 'class': 'sps-part' + (editable ? ' editable' : ''), 'data-part': idx });
  svg.appendChild(g);
  /* part label */
  var lab = svgEl('text', { x: left, y: y0 + 16, 'class': 'sps-label' });
  lab.textContent = (p.name || '').replace(/^Score · /, '') + (p.voice ? ' · ' + p.voice : '') + (opt.active ? '  ● editing' : '');
  g.appendChild(lab);
  /* clef */
  var cl = svgEl('text', { x: x, y: p.clef === 'treble' ? bottom + SP * 0.9 : (p.clef === 'bass' ? top + SP * 1.05 : bottom - SP * 0.05), 'class': 'sps-clef', 'font-size': p.clef === 'treble' ? SP * 4.2 : SP * 3.3 });
  cl.textContent = clef.glyph; g.appendChild(cl);
  x += SP * 3.4;
  /* key signature */
  var sharpDia = { treble: [38, 35, 39, 36, 33, 37, 34], bass: [24, 21, 25, 22, 19, 23, 20], alto: [31, 28, 32, 29, 26, 30, 27] }[p.clef];
  var flatDia = { treble: [34, 37, 33, 36, 32, 35, 31], bass: [20, 23, 19, 22, 18, 21, 17], alto: [27, 30, 26, 29, 25, 28, 24] }[p.clef];
  var n = Math.abs(ks.fifths);
  for (var k = 0; k < n; k++) {
    var dd = ks.fifths > 0 ? sharpDia[k] : flatDia[k];
    var t = svgEl('text', { x: x, y: yOf(dd) + SP * 0.38, 'class': 'sps-acc', 'font-size': SP * 2.4 });
    t.textContent = ks.fifths > 0 ? '♯' : '♭'; g.appendChild(t);
    x += SP * 1.05;
  }
  if (n) x += SP * 0.4;
  /* time signature 4/4 */
  ['4', '4'].forEach(function(ch, j){ var ts = svgEl('text', { x: x + SP * 0.7, y: top + SP * (j ? 3.45 : 1.45), 'class': 'sps-time', 'text-anchor': 'middle', 'font-size': SP * 2.1 }); ts.textContent = ch; g.appendChild(ts); });
  x += SP * 2.2;
  var musicX = x;
  var barW = opt.barW;
  var totalW = musicX + bars * barW + 12;
  /* staff lines */
  for (var l = 0; l < 5; l++) g.appendChild(svgEl('line', { x1: left - 4, x2: totalW - 8, y1: top + l * SP, y2: top + l * SP, 'class': 'sps-line' }));
  function sx(step){ var b = Math.floor(step / 16); return musicX + b * barW + SP * 1.2 + (step - b * 16) / 16 * (barW - SP * 2.0); }
  /* bar lines + numbers */
  for (var b = 0; b <= bars; b++) {
    var bx = musicX + b * barW;
    g.appendChild(svgEl('line', { x1: bx, x2: bx, y1: top, y2: bottom, 'class': 'sps-bar', 'stroke-width': b === bars ? 3 : 1.2 }));
    if (b < bars) { var bn = svgEl('text', { x: bx + 3, y: top - SP * 1.1, 'class': 'sps-barnum' }); bn.textContent = String(b + 1); g.appendChild(bn); }
  }
  /* beat guides (subtle) */
  for (var bb = 0; bb < bars; bb++) for (var q = 1; q < 4; q++) { var gx = sx(bb * 16 + q * 4) - SP * 0.6; g.appendChild(svgEl('line', { x1: gx, x2: gx, y1: bottom + SP * 2.2, y2: bottom + SP * 2.8, 'class': 'sps-beat' })); }
  /* events per step: chord = same start */
  var byStart = {};
  notes.forEach(function(nt){ (byStart[nt.step] = byStart[nt.step] || []).push(nt); });
  var occupied = []; for (var s = 0; s < steps; s++) occupied.push(false);
  notes.forEach(function(nt){ for (var s2 = nt.step; s2 < Math.min(steps, nt.step + nt.len); s2++) occupied[s2] = true; });
  Object.keys(byStart).map(Number).sort(function(a, b){ return a - b; }).forEach(function(st){
    var chord = byStart[st];
    var maxLen = Math.max.apply(null, chord.map(function(c){ return c.len; }));
    var pieces = splitDur(maxLen);
    var at = st;
    pieces.forEach(function(d, pi){
      var cx = sx(at) + (pi ? SP * 0.2 : 0);
      var shown = [];
      chord.forEach(function(c){
        var sp = spell(c.midi, ks);
        var cy = yOf(sp.dia);
        /* ledger lines */
        for (var lg = clef.bottomDia - 2; lg >= sp.dia; lg -= 2) g.appendChild(svgEl('line', { x1: cx - SP * 1.05, x2: cx + SP * 1.05, y1: yOf(lg), y2: yOf(lg), 'class': 'sps-line' }));
        for (var lg2 = clef.bottomDia + 10; lg2 <= sp.dia; lg2 += 2) g.appendChild(svgEl('line', { x1: cx - SP * 1.05, x2: cx + SP * 1.05, y1: yOf(lg2), y2: yOf(lg2), 'class': 'sps-line' }));
        var head = svgEl('ellipse', { cx: cx, cy: cy, rx: SP * 0.68, ry: SP * 0.5, transform: 'rotate(-18 ' + cx + ' ' + cy + ')', 'class': 'sps-head' + (d >= 8 ? ' open' : '') + (c === chord[0] && sel && sel.step === c.step && sel.midi === c.midi && editable ? ' sel' : '') });
        g.appendChild(head);
        var keyAcc = ks.acc[sp.letter];
        if (sp.acc !== keyAcc) { var ac = svgEl('text', { x: cx - SP * 1.75, y: cy + SP * 0.38, 'class': 'sps-acc', 'font-size': SP * 2.1 }); ac.textContent = sp.acc === 0 ? '♮' : (sp.acc > 0 ? '♯' : '♭'); g.appendChild(ac); }
        if (d < 16) { var up = sp.dia < clef.bottomDia + 4; var sx0 = up ? cx + SP * 0.62 : cx - SP * 0.62; g.appendChild(svgEl('line', { x1: sx0, x2: sx0, y1: cy, y2: up ? cy - SP * 3.2 : cy + SP * 3.2, 'class': 'sps-stem' }));
          var flags = d === 2 ? 1 : (d === 1 ? 2 : 0);
          for (var f = 0; f < flags; f++) { var fy = up ? cy - SP * 3.2 + f * SP * 0.9 : cy + SP * 3.2 - f * SP * 0.9; g.appendChild(svgEl('path', { d: up ? 'M' + sx0 + ' ' + fy + ' q ' + SP * 1.2 + ' ' + SP * 0.6 + ' ' + SP * 0.9 + ' ' + SP * 2 : 'M' + sx0 + ' ' + fy + ' q ' + SP * 1.2 + ' -' + SP * 0.6 + ' ' + SP * 0.9 + ' -' + SP * 2, 'class': 'sps-flag' })); } }
        if (pi > 0) { var dot = svgEl('path', { d: '', 'class': '' }); }
        shown.push(c);
      });
      if (pi > 0) { var tie = svgEl('path', { d: 'M' + (sx(st) + SP) + ' ' + (bottom + SP * 1.6) + ' Q ' + ((sx(st) + cx) / 2) + ' ' + (bottom + SP * 2.6) + ' ' + (cx - SP * 0.4) + ' ' + (bottom + SP * 1.6), 'class': 'sps-tie' }); g.appendChild(tie); }
      at += d;
    });
  });
  /* rests in gaps */
  var s3 = 0;
  while (s3 < steps) {
    if (occupied[s3]) { s3++; continue; }
    var e3 = s3; while (e3 < steps && !occupied[e3]) e3++;
    var pos = s3;
    while (pos < e3) {
      var barEnd = (Math.floor(pos / 16) + 1) * 16, room = Math.min(e3, barEnd) - pos, d2 = 1;
      var opts = [16, 8, 4, 2, 1];
      for (var oi = 0; oi < opts.length; oi++) { if (opts[oi] <= room && (opts[oi] === 16 ? pos % 16 === 0 : (opts[oi] >= 4 ? pos % opts[oi] === 0 : true))) { d2 = opts[oi]; break; } }
      drawRest(g, sx(pos), top, d2);
      pos += d2;
    }
    s3 = e3;
  }
  /* hit targets: every step × staff position (editable part only) */
  if (editable) {
    var hit = svgEl('g', { 'class': 'sps-hits' });
    var loDia = clef.bottomDia - 8, hiDia = clef.bottomDia + 16;
    for (var st4 = 0; st4 < steps; st4++) {
      var x1 = st4 % 16 === 0 ? musicX + Math.floor(st4 / 16) * barW : (sx(st4) + sx(st4 - 1)) / 2;
      var x2 = (st4 + 1) % 16 === 0 ? musicX + Math.floor(st4 / 16 + 1) * barW : (sx(st4) + sx(st4 + 1)) / 2;
      for (var dia = loDia; dia <= hiDia; dia++) {
        var yy = yOf(dia);
        var r = svgEl('rect', { x: x1, y: yy - SP / 4, width: Math.max(2, x2 - x1), height: SP / 2, 'class': 'sps-hit', 'data-step': st4, 'data-dia': dia, 'data-part': idx });
        hit.appendChild(r);
      }
    }
    g.appendChild(hit);
  }
  g.setAttribute('data-clef-bottom', clef.bottomDia);
  return { width: totalW, height: (bottom + SP * 4) - y0, bottom: bottom };
}
function drawRest(g, x, top, d){
  var cx = x + SP * 0.3;
  if (d >= 16) g.appendChild(svgEl('rect', { x: cx - SP * 0.55, y: top + SP, width: SP * 1.1, height: SP * 0.5, 'class': 'sps-rest' }));
  else if (d >= 8) g.appendChild(svgEl('rect', { x: cx - SP * 0.55, y: top + SP * 1.5, width: SP * 1.1, height: SP * 0.5, 'class': 'sps-rest' }));
  else if (d >= 4) { var t = svgEl('text', { x: cx, y: top + SP * 3.1, 'class': 'sps-restglyph', 'text-anchor': 'middle', 'font-size': SP * 2.6 }); t.textContent = '\uD834\uDD3D'; g.appendChild(t); }
  else { var t2 = svgEl('text', { x: cx, y: top + SP * 3.0, 'class': 'sps-restglyph', 'text-anchor': 'middle', 'font-size': SP * 2.6 }); t2.textContent = d === 2 ? '\uD834\uDD3E' : '\uD834\uDD3F'; g.appendChild(t2); }
}
function diaToMidi(dia, ks){
  var L = ((dia % 7) + 7) % 7, oct = Math.floor(dia / 7);
  return (oct + 1) * 12 + LETTER_PC[L] + ks.acc[L];
}

/* ---------------- UI ---------------- */
var ui = {}, built = false;
function status(t){ if (ui.status) ui.status.textContent = t || ''; }
function build(){
  if (built) return; built = true;
  var sw = document.createElement('div'); sw.id = 'spsSwitch'; sw.className = 'sps-switch'; sw.setAttribute('role', 'tablist'); sw.setAttribute('aria-label', 'MIDI editor or sheet music');
  sw.innerHTML = '<button type="button" role="tab" data-sps-view="midi" data-spark-step="editor-view-midi">🎹 MIDI</button><button type="button" role="tab" data-sps-view="sheet" data-spark-step="editor-view-sheet">🎼 Sheet music</button>';
  var h2 = panel.querySelector('h2');
  if (h2 && h2.nextSibling) panel.insertBefore(sw, h2.nextSibling); else panel.insertBefore(sw, panel.firstChild);
  var box = document.createElement('div'); box.id = 'spsSheet'; box.className = 'sps-sheet'; box.hidden = true;
  /* the Song Window sits between the hint and .me-wrap, so the sheet goes straight after the MIDI | Sheet music switch */
  if (sw.nextSibling) panel.insertBefore(box, sw.nextSibling); else panel.appendChild(box);
  box.innerHTML =
    '<div class="sps-tools" role="toolbar" aria-label="Sheet music tools">' +
      '<div class="sps-group" role="group" aria-label="Note length">' + DURS.map(function(d){ return '<button type="button" class="sps-dur" data-dur="' + d.steps + '" data-spark-step="sheet-duration-' + d.name.toLowerCase() + '" aria-pressed="false" title="' + d.name + ' note">' + durGlyph(d.steps) + '<small>' + d.name + '</small></button>'; }).join('') + '</div>' +
      '<div class="sps-group" role="group" aria-label="Tool"><button type="button" data-tool="note" data-spark-step="sheet-tool-note" aria-pressed="true">✏️ Note</button><button type="button" data-tool="erase" data-spark-step="sheet-tool-erase" aria-pressed="false">🧽 Erase</button><button type="button" data-spark-step="sheet-delete" data-act="delete">🗑 Delete</button></div>' +
      '<div class="sps-group" role="group" aria-label="Selected note pitch"><button type="button" data-act="down" data-spark-step="sheet-pitch-down" aria-label="Move selected note down one staff step">▼ Lower</button><button type="button" data-act="up" data-spark-step="sheet-pitch-up" aria-label="Move selected note up one staff step">▲ Higher</button></div>' +
      '<div class="sps-group" role="group" aria-label="Hear and save"><button type="button" data-act="play" data-spark-step="sheet-play">▶ Hear it</button><button type="button" data-act="stop" data-spark-step="sheet-stop">⏹ Stop</button></div>' +
      '<div class="sps-group sps-layout" role="group" aria-label="Score layout"><button type="button" data-layout="part" data-spark-step="sheet-layout-part" aria-pressed="false">Single part</button><button type="button" data-layout="score" data-spark-step="sheet-layout-score" aria-pressed="false">Orchestra score</button></div>' +
      '<label class="sps-clefsel">Clef <select data-spark-step="sheet-clef" aria-label="Clef for this part"><option value="treble">Treble</option><option value="alto">Alto</option><option value="bass">Bass</option></select></label>' +
    '</div>' +
    '<p class="sps-help">Tap a line or space on the staff to write a note of the chosen length. Tap a written note to select it, then change its length, move it, or delete it. Everything you write here also appears in the MIDI piano roll, and the other way round.</p>' +
    '<div class="sps-parts" id="spsParts"></div>' +
    '<div class="sps-scroll" id="spsScroll"><svg id="spsSvg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Sheet music"></svg></div>' +
    '<p class="sps-status" id="spsStatus" role="status" aria-live="polite"></p>';
  ui.sw = sw; ui.box = box; ui.svg = $('spsSvg'); ui.status = $('spsStatus'); ui.parts = $('spsParts');
  sw.addEventListener('click', function(e){ var b = e.target.closest('[data-sps-view]'); if (b) setView(b.getAttribute('data-sps-view')); });
  box.addEventListener('click', onBox);
  ui.svg.addEventListener('click', onSvg);
  ui.svg.addEventListener('keydown', onSvgKey);
  setView(S.view, true);
}
function durGlyph(d){
    var open = d >= 8, flags = d === 2 ? 1 : (d === 1 ? 2 : 0);
    var g = '<svg aria-hidden="true" class="sps-dg" width="22" height="30" viewBox="0 0 22 30">';
    g += '<ellipse cx="8" cy="23" rx="6" ry="4.3" transform="rotate(-18 8 23)" fill="' + (open ? 'none' : 'currentColor') + '" stroke="currentColor" stroke-width="' + (open ? 2 : 1) + '"/>';
    if (d < 16) g += '<line x1="13.6" x2="13.6" y1="22" y2="3" stroke="currentColor" stroke-width="1.6"/>';
    for (var f = 0; f < flags; f++) g += '<path d="M13.6 ' + (3 + f * 6) + ' q 7 3 5 10" fill="none" stroke="currentColor" stroke-width="1.8"/>';
    return g + '</svg>';
  }
function setView(v, quiet){
  S.view = v === 'sheet' ? 'sheet' : 'midi'; save();
  var wrap = panel.querySelector('.me-wrap');
  if (wrap) wrap.hidden = S.view === 'sheet';
  ui.box.hidden = S.view !== 'sheet';
  ui.sw.querySelectorAll('[data-sps-view]').forEach(function(b){ var on = b.getAttribute('data-sps-view') === S.view; b.setAttribute('aria-selected', String(on)); b.classList.toggle('on', on); });
  panel.setAttribute('data-sps-view', S.view);
  if (S.view === 'sheet') { if (S.layout === 'score' && S.active < 0) activatePart(0); else render(); }
  if (!quiet) status(S.view === 'sheet' ? 'Sheet music. Tap the staff to write notes.' : '');
}
function renderParts(){
  var h = '';
  if (S.layout === 'score') {
    h += '<div class="sps-partlist" role="group" aria-label="Orchestra parts">';
    S.parts.forEach(function(p, i){ h += '<button type="button" class="sps-partbtn' + (i === S.active ? ' on' : '') + '" data-part-pick="' + i + '" data-spark-step="score-part-' + (i + 1) + '" aria-pressed="' + (i === S.active) + '">' + esc(p.name.replace(/^Score · /, '')) + '</button>'; });
    h += '<button type="button" class="sps-partbtn add" data-act="add-part" data-spark-step="score-add-part">＋ Add part</button>';
    if (S.parts.length > 1) h += '<button type="button" class="sps-partbtn" data-act="remove-part" data-spark-step="score-remove-part">－ Remove this part</button>';
    h += '</div>';
  } else {
    h += '<div class="sps-partlist"><span class="sps-nowpart">Part: ' + esc(((S.parts[S.active] || {}).name || (ed() || {}).name || 'MIDI editor').replace(/^Score · /, '')) + '</span>';
    if (S.active >= 0) S.parts.forEach(function(p, i){ h += '<button type="button" class="sps-partbtn' + (i === S.active ? ' on' : '') + '" data-part-pick="' + i + '" aria-pressed="' + (i === S.active) + '">' + esc(p.name.replace(/^Score · /, '')) + '</button>'; });
    h += '</div>';
  }
  ui.parts.innerHTML = h;
}
function render(){
  if (!built || S.view !== 'sheet') return;
  var svg = ui.svg; while (svg.firstChild) svg.removeChild(svg.firstChild);
  var mobile = layoutMode() === 'mobile';
  SP = mobile ? 12 : 11;
  var barW = mobile ? 230 : 270;
  var list = S.layout === 'score' ? S.parts.map(function(_, i){ return i; }) : [S.active];
  var y = 6, maxW = 0;
  list.forEach(function(idx, j){
    var editable = S.layout !== 'score' || idx === S.active;
    var r = drawPart(svg, idx, y, { editable: editable, active: S.layout === 'score' && idx === S.active, barW: barW });
    y += r.height + 10; maxW = Math.max(maxW, r.width);
    if (S.layout === 'score' && j < list.length - 1) svg.appendChild(svgEl('line', { x1: 6, x2: 6, y1: y - r.height - 10, y2: y - 10, 'class': 'sps-bracket' }));
  });
  svg.setAttribute('width', maxW); svg.setAttribute('height', y); svg.setAttribute('viewBox', '0 0 ' + maxW + ' ' + y);
  ui.box.querySelectorAll('[data-dur]').forEach(function(b){ var on = +b.getAttribute('data-dur') === dur; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
  ui.box.querySelectorAll('[data-tool]').forEach(function(b){ var on = b.getAttribute('data-tool') === tool; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
  ui.box.querySelectorAll('[data-layout]').forEach(function(b){ var on = b.getAttribute('data-layout') === S.layout; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); });
  var cs = ui.box.querySelector('[data-spark-step="sheet-clef"]'); if (cs) cs.value = (S.parts[S.active] || {}).clef || 'treble';
  renderParts();
}
function onSvg(e){
  var r = e.target.closest && e.target.closest('.sps-hit'); if (!r) return;
  var idx = +r.getAttribute('data-part');
  if (S.layout === 'score' && idx !== S.active) { activatePart(idx); return; }
  var step = +r.getAttribute('data-step'), dia = +r.getAttribute('data-dia');
  var ks = keySig();
  var midi = diaToMidi(dia, ks);
  /* tapping an existing notehead selects it (unless erasing) */
  var e2 = ed();
  if (tool !== 'erase' && e2) {
    for (var i = 0; i < e2.notes.length; i++) { var n = e2.notes[i]; if (step >= n.step && step < n.step + n.len && Math.abs(n.midi - midi) <= 1 && spell(n.midi, ks).dia === dia) { sel = { step: n.step, midi: n.midi }; status('Selected ' + noteName(n.midi) + ' · ' + durName(n.len) + '.'); render(); return; } }
    var exact = findNote(step, midi); if (exact >= 0) { sel = { step: step, midi: midi }; render(); return; }
  }
  placeAt(step, midi);
}
function onSvgKey(e){
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); }
}
function moveSelected(dir){
  var a = API(), e = ed(), i = selectedIndex(); if (i < 0) { status('Tap a note first, then move it.'); return; }
  var n = e.notes[i], ks = keySig(), sp = spell(n.midi, ks);
  var m = diaToMidi(sp.dia + dir, ks);
  if (a.moveNote(i, n.step, m)) { var nn = e.notes.filter(function(x){ return x.step === n.step; }); sel = null; for (var k = 0; k < e.notes.length; k++) if (e.notes[k].step === n.step && Math.abs(e.notes[k].midi - m) <= 2) sel = { step: n.step, midi: e.notes[k].midi }; status('Moved to ' + noteName(sel ? sel.midi : m) + '.'); }
  render();
}
function onBox(e){
  var b = e.target.closest('button'); if (!b) return;
  if (b.hasAttribute('data-dur')) { setSelectedDuration(+b.getAttribute('data-dur')); return; }
  if (b.hasAttribute('data-tool')) { tool = b.getAttribute('data-tool'); render(); return; }
  if (b.hasAttribute('data-layout')) { S.layout = b.getAttribute('data-layout'); save(); if (S.layout === 'score' && S.active < 0) activatePart(0); render(); return; }
  if (b.hasAttribute('data-part-pick')) { activatePart(+b.getAttribute('data-part-pick')); return; }
  var act = b.getAttribute('data-act'), a = API();
  if (act === 'delete') deleteSelected();
  else if (act === 'up') moveSelected(1);
  else if (act === 'down') moveSelected(-1);
  else if (act === 'play') { try { a.playPattern(1); status('Playing.'); } catch (x) {} }
  else if (act === 'stop') { try { a.stopPlayback(); status('Stopped.'); } catch (x) {} }
  else if (act === 'add-part') addPart();
  else if (act === 'remove-part') removePart();
}
function addPart(){
  var used = S.parts.map(function(p){ return p.name; });
  var opts = '';
  SECTIONS.forEach(function(sec){ opts += '<optgroup label="' + esc(sec.name) + '">' + sec.items.map(function(it){ return '<option value="' + esc(it[0]) + '|' + esc(it[1]) + '|' + it[2] + '|' + sec.id + '">' + esc(it[0]) + (voiceExists(it[1]) ? '' : ' (sound not on this page)') + '</option>'; }).join('') + '</optgroup>'; });
  var d = document.createElement('div'); d.className = 'sps-dlg'; d.id = 'spsDlg';
  d.innerHTML = '<div class="box" role="dialog" aria-modal="true" aria-labelledby="spsDlgT"><h2 id="spsDlgT">Add an orchestra part</h2><label>Instrument <select id="spsAddSel" data-spark-step="score-add-instrument">' + opts + '</select></label><div class="row"><button type="button" data-x="cancel">Cancel</button><button type="button" class="gold" data-x="ok" data-spark-step="score-add-confirm">Add part</button></div></div>';
  document.body.appendChild(d);
  d.addEventListener('click', function(e){
    var x = e.target.closest('[data-x]'); if (!x && e.target !== d) return;
    if (x && x.getAttribute('data-x') === 'ok') {
      var v = $('spsAddSel').value.split('|'), nm = 'Score · ' + v[0], k = 2;
      while (used.indexOf(nm) >= 0) nm = 'Score · ' + v[0] + ' ' + (k++);
      S.parts.push({ name: nm, voice: v[1], section: v[3], clef: v[2] }); save();
      d.remove(); activatePart(S.parts.length - 1); return;
    }
    d.remove();
  });
}
function removePart(){
  if (S.active < 0 || S.parts.length < 2) return;
  var p = S.parts[S.active];
  saveActivePart();
  S.parts.splice(S.active, 1); S.active = -1; save();
  activatePart(Math.min(0, S.parts.length - 1));
  status('Removed ' + p.name.replace(/^Score · /, '') + ' from the score. Its saved MIDI pattern stays in “Open a saved MIDI”.');
}
panel.addEventListener('change', function(e){
  if (e.target && e.target.matches && e.target.matches('[data-spark-step="sheet-clef"]')) { if (S.active >= 0 && S.parts[S.active]) { S.parts[S.active].clef = e.target.value; save(); render(); } }
});

/* keep the sheet in sync with edits made in the piano roll */
var lastSig = '';
setInterval(function(){
  if (!built) { if (API()) build(); return; }
  if (S.view !== 'sheet') return;
  var e = ed(); if (!e) return;
  var sig = e.steps + '|' + e.name + '|' + JSON.stringify(e.notes) + '|' + JSON.stringify(songKey()) + '|' + layoutMode();
  if (sig !== lastSig) { lastSig = sig; render(); }
}, 300);

function boot(){ if (API()) build(); else setTimeout(boot, 300); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
window.sparkScore = { version: '1.0.0', state: function(){ return JSON.parse(JSON.stringify(S)); }, setView: function(v){ build(); setView(v); }, render: render, key: KEY };
})();
