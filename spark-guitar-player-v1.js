/* SPARK PROFESSIONAL · SIX-STRING GUITAR PLAYER · spark-guitar-player-v1.js · Dec 23, 2026
   Trevor's order (Dec 23, 2026): "Make a guitar player that looks like your playing a six string guitar in the player for playing but plays the chords in the selected key."
   Additive. Draws a six-string acoustic guitar (headstock, neck, frets, fret markers, sound hole, bridge) with a fretting hand
   whose fingers sit on the chord shape and a strumming hand that sweeps the strings. Each chord button strums the matching
   diatonic chord of the key and scale currently selected in Spark (Key / Scale selectors). Strumming across the strings by
   finger, mouse or pen plays the held chord. Notes go through SparkKeys, the same path as the existing Strings player.
   Works with touch and desktop; every control is at least 44px. No network, no tracking. */
(function(){
'use strict';
if (window.sparkGuitarPlayerV1) return;
var G = window.sparkGuitarPlayerV1 = { version: '1.0.0', errors: [], log: [] };
var OPEN = [40, 45, 50, 55, 59, 64];
var NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
var FLAT = { 1:'D♭', 3:'E♭', 6:'G♭', 8:'A♭', 10:'B♭' };
var SCALES = {
  'Major':            { iv:[0,2,4,5,7,9,11], q:['maj','min','min','maj','maj','min','dim'] },
  'Natural Minor':    { iv:[0,2,3,5,7,8,10], q:['min','dim','maj','min','min','maj','maj'] },
  'Dorian':           { iv:[0,2,3,5,7,9,10], q:['min','min','maj','maj','min','dim','maj'] },
  'Mixolydian':       { iv:[0,2,4,5,7,9,10], q:['maj','min','dim','maj','min','min','maj'] },
  'Phrygian':         { iv:[0,1,3,5,7,8,10], q:['min','maj','maj','min','dim','maj','min'] },
  'Lydian':           { iv:[0,2,4,6,7,9,11], q:['maj','maj','min','dim','maj','min','min'] },
  'Locrian':          { iv:[0,1,3,5,6,8,10], q:['dim','maj','min','min','maj','maj','min'] },
  'Major Pentatonic': { iv:[0,2,4,5,7,9,11], q:['maj','min','min','maj','maj','min','dim'] },
  'Minor Pentatonic': { iv:[0,2,3,5,7,8,10], q:['min','dim','maj','min','min','maj','maj'] }
};
var ROMAN = { maj:['I','II','III','IV','V','VI','VII'], min:['i','ii','iii','iv','v','vi','vii'] };
var SUF = { maj:'', min:'m', dim:'dim' };
var held = null, panel = null, lastKeySig = '', strumDir = 1;

function lab(){ return window.galaSparkLab; }
function theory(){
  var P = null; try { P = lab().getP(); } catch(e){}
  var k = P && P.key != null ? (+P.key % 12 + 12) % 12 : 0;
  var s = P && SCALES[P.scale] ? P.scale : 'Major';
  var ks = document.getElementById('keySel'), ss = document.getElementById('scaleSel');
  if (ks && ks.value !== '' && !isNaN(+ks.value)) k = (+ks.value % 12 + 12) % 12;
  if (ss && SCALES[ss.value]) s = ss.value;
  return { key: k, scale: s };
}
function keyName(k, scale){ var minorish = /Minor|Dorian|Phrygian|Locrian/.test(scale); return (minorish && FLAT[k]) ? FLAT[k] : NAMES[k]; }
function noteName(pc, scale){ pc = (pc % 12 + 12) % 12; var minorish = /Minor|Dorian|Phrygian|Locrian/.test(scale); return (minorish && FLAT[pc]) ? FLAT[pc] : NAMES[pc]; }

/* chord shapes: SIX-STRING voicings (Dec 24, 2026, chord strumming) — every diatonic chord sounds on all six
   strings so a strum across the guitar rings the full chord. Standard low-E-root barre shapes (E-form / Em-form)
   where they fit inside the 12 frets shown; compact low-position six-string voicings with the root in the bass otherwise
   (D# major, D# minor) and for diminished chords. Index = root pitch class. */
var SIX = {
  maj: [[8,10,10,9,8,8],[9,11,11,10,9,9],[10,12,12,11,10,10],[11,10,8,8,8,11],[0,2,2,1,0,0],[1,3,3,2,1,1],[2,4,4,3,2,2],[3,5,5,4,3,3],[4,6,6,5,4,4],[5,7,7,6,5,5],[6,8,8,7,6,6],[7,9,9,8,7,7]],
  min: [[8,10,10,8,8,8],[9,11,11,9,9,9],[10,12,12,10,10,10],[11,9,8,8,11,11],[0,2,2,0,0,0],[1,3,3,1,1,1],[2,4,4,2,2,2],[3,5,5,3,3,3],[4,6,6,4,4,4],[5,7,7,5,5,5],[6,8,8,6,6,6],[7,9,9,7,7,7]],
  dim: [[8,6,4,5,4,8],[9,7,5,6,5,9],[10,8,6,7,6,10],[11,9,7,8,7,11],[0,1,2,3,5,3],[1,2,3,1,0,1],[2,3,4,2,1,2],[3,1,5,3,2,3],[4,2,0,1,3,4],[5,3,1,2,1,5],[6,4,2,3,2,6],[7,5,3,4,3,7]]
};
function shapeFor(rootPc, q){
  var t = SIX[q] || SIX.maj;
  return t[((rootPc % 12) + 12) % 12].slice();
}
function chordsInKey(){
  var t = theory(), S = SCALES[t.scale], out = [];
  for (var d = 0; d < 7; d++) {
    var pc = (t.key + S.iv[d]) % 12, q = S.q[d];
    var rn = ROMAN[q === 'maj' ? 'maj' : 'min'][d] + (q === 'dim' ? '°' : '');
    out.push({ degree: d, pc: pc, quality: q, name: noteName(pc, t.scale) + SUF[q], roman: rn, shape: shapeFor(pc, q) });
  }
  return out;
}
function notesOf(shape){ var out = []; shape.forEach(function(f, s){ if (f >= 0) out.push(OPEN[s] + f); }); return out; }
function chordTones(c){ var iv = c.quality === 'maj' ? [0,4,7] : c.quality === 'min' ? [0,3,7] : [0,3,6]; return iv.map(function(i){ return (c.pc + i) % 12; }); }

/* ---------------- sound ---------------- */
function play(midi, delayMs){
  var K = window.SparkKeys; if (!K || !K.noteOn) { G.errors.push('SparkKeys missing'); return; }
  setTimeout(function(){
    try { K.noteOn(midi); } catch(e){ G.errors.push(String(e.message || e)); }
    setTimeout(function(){ try { K.noteOff && K.noteOff(midi); } catch(e){} }, 1600);
  }, delayMs || 0);
  G.log.push(midi); if (G.log.length > 200) G.log.shift();
}
function pluckString(s, delayMs){
  if (!held) return;
  var f = held.shape[s]; if (f < 0) { vibrate(s); return; }
  play(OPEN[s] + f, delayMs);
  vibrate(s);
}
function strum(dir){
  if (!held) return;
  var order = [0,1,2,3,4,5]; if (dir < 0) order.reverse();
  var k = 0;
  order.forEach(function(s){ if (held.shape[s] < 0) return; pluckString(s, k * 38); k++; });
  animateStrum(dir);
  say(held.name + ' strummed · ' + notesOf(held.shape).map(function(m){ return NAMES[m % 12] + (Math.floor(m / 12) - 1); }).join(' '));
}
function choose(i, silent){
  var list = chordsInKey(); held = list[i] || list[0];
  G.held = { name: held.name, roman: held.roman, shape: held.shape.slice(), notes: notesOf(held.shape), key: theory() };
  draw(); renderChords();
  if (!silent) strum(1);
}

/* ---------------- drawing ---------------- */
var cv = null, ctx = null, strumAnim = null;
var FRETS_SHOWN = 12;
function reduced(){ try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch(e){ return false; } }
function sizeCanvas(){
  if (!cv) return;
  var w = Math.max(280, cv.parentNode.clientWidth || 600), h = Math.round(Math.min(330, Math.max(210, w * 0.42)));
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.style.width = w + 'px'; cv.style.height = h + 'px';
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cv._w = w; cv._h = h;
}
function geo(){
  var w = cv._w, h = cv._h;
  var nutX = Math.round(w * 0.13), bridgeX = Math.round(w * 0.86);
  var top = Math.round(h * 0.2), bot = Math.round(h * 0.8);
  return { w: w, h: h, nutX: nutX, bridgeX: bridgeX, top: top, bot: bot, gap: (bot - top) / 5 };
}
function fretX(g, f){ /* position of fret wire f */
  var L = g.bridgeX - g.nutX; return g.nutX + L * (1 - Math.pow(2, -f / 12)) / (1 - Math.pow(2, -FRETS_SHOWN / 12)) * 0.92;
}
function stringY(g, s){ return g.bot - s * g.gap; } /* low E at the bottom, as seen facing the player */
function draw(){
  if (!cv || !ctx) return;
  var g = geo(), W = g.w, H = g.h, i;
  ctx.clearRect(0, 0, W, H);
  /* body */
  var bx = g.bridgeX - W * 0.04, by = H / 2, br = H * 0.46;
  var body = ctx.createRadialGradient(bx - br * 0.2, by - br * 0.3, br * 0.1, bx, by, br * 1.2);
  body.addColorStop(0, '#d9a35b'); body.addColorStop(0.7, '#a86a2e'); body.addColorStop(1, '#6d3f17');
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(bx + br * 0.25, by, br * 1.05, br, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f1d7a6'; ctx.lineWidth = 2; ctx.stroke();
  /* sound hole */
  ctx.fillStyle = '#1a0f07'; ctx.beginPath(); ctx.arc(bx + br * 0.05, by, br * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8c98a'; ctx.lineWidth = 3; ctx.stroke();
  /* headstock */
  ctx.fillStyle = '#3a2414'; roundRect(4, g.top - 18, g.nutX - 6, g.bot - g.top + 36, 8); ctx.fill();
  ctx.fillStyle = '#d8d2c4';
  for (i = 0; i < 3; i++) { var ty = g.top + (g.bot - g.top) * (i + 0.5) / 3; ctx.beginPath(); ctx.arc(14, ty - 8, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(g.nutX - 12, ty + 8, 4, 0, Math.PI * 2); ctx.fill(); }
  /* neck / fretboard */
  var fb = ctx.createLinearGradient(0, g.top, 0, g.bot);
  fb.addColorStop(0, '#4a2c17'); fb.addColorStop(0.5, '#5e3a1e'); fb.addColorStop(1, '#3e2412');
  ctx.fillStyle = fb; ctx.fillRect(g.nutX, g.top - 10, fretX(g, FRETS_SHOWN) - g.nutX, g.bot - g.top + 20);
  /* nut and frets */
  ctx.fillStyle = '#efe6d2'; ctx.fillRect(g.nutX - 3, g.top - 10, 5, g.bot - g.top + 20);
  for (i = 1; i <= FRETS_SHOWN; i++) { var x = fretX(g, i); ctx.fillStyle = '#c9c3b4'; ctx.fillRect(x - 1.5, g.top - 10, 3, g.bot - g.top + 20); }
  /* fret markers */
  ctx.fillStyle = 'rgba(240,230,200,.75)';
  [3,5,7,9].forEach(function(f){ ctx.beginPath(); ctx.arc((fretX(g, f - 1) + fretX(g, f)) / 2, H / 2, 4, 0, Math.PI * 2); ctx.fill(); });
  ctx.beginPath(); ctx.arc((fretX(g, 11) + fretX(g, 12)) / 2, H / 2 - g.gap * 1.2, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc((fretX(g, 11) + fretX(g, 12)) / 2, H / 2 + g.gap * 1.2, 4, 0, Math.PI * 2); ctx.fill();
  /* bridge */
  ctx.fillStyle = '#2a1a0e'; ctx.fillRect(g.bridgeX + W * 0.04, g.top - 8, 8, g.bot - g.top + 16);
  /* strings */
  var endX = g.bridgeX + W * 0.045;
  for (i = 0; i < 6; i++) {
    var y = stringY(g, i), vib = vibUntil[i] && vibUntil[i] > Date.now();
    ctx.strokeStyle = i < 3 ? '#d8c48a' : '#e9e9ee'; ctx.lineWidth = 3.2 - i * 0.42;
    ctx.beginPath(); ctx.moveTo(g.nutX - 2, y);
    if (vib && !reduced()) { for (var xx = g.nutX; xx < endX; xx += 6) ctx.lineTo(xx, y + Math.sin(xx / 5 + Date.now() / 30) * 1.6); }
    else ctx.lineTo(endX, y);
    ctx.stroke();
  }
  if (!held) return;
  /* muted / open marks at the nut */
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  held.shape.forEach(function(f, s){
    var y = stringY(g, s);
    if (f < 0) { ctx.fillStyle = '#ff8a8a'; ctx.fillText('✕', g.nutX - 12, y); }
    else if (f === 0) { ctx.strokeStyle = '#9ff0c0'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(g.nutX - 12, y, 5, 0, Math.PI * 2); ctx.stroke(); }
  });
  /* fretting hand: palm behind the neck, fingers on the fretted notes */
  var fretted = held.shape.filter(function(f){ return f > 0; });
  if (fretted.length) {
    var fmin = Math.min.apply(null, fretted), fmax = Math.max.apply(null, fretted);
    var hx = (fretX(g, fmax - 1) + fretX(g, fmax)) / 2;
    ctx.fillStyle = 'rgba(232,184,140,.55)';
    ctx.beginPath(); ctx.ellipse(hx + 6, g.bot + 34, (fretX(g, fmax) - fretX(g, fmin - 1)) * 0.9 + 26, 22, 0, 0, Math.PI * 2); ctx.fill();
    var sorted = fretted.slice().sort(function(a, b){ return a - b; }), fingerNo = {};
    sorted.forEach(function(f, k){ if (!(f in fingerNo)) fingerNo[f] = Math.min(4, Object.keys(fingerNo).length + 1); });
    var barre = fmin > 0 && held.shape.filter(function(f){ return f === fmin; }).length >= 3 && held.shape.some(function(f, s){ return f >= 0; }) && held.shape.filter(function(f){ return f === fmin; }).length >= 3;
    if (barre && fmin === Math.min.apply(null, held.shape.filter(function(f){ return f >= 0 && f > 0; }).concat([99]))) {
      var bxx = (fretX(g, fmin - 1) + fretX(g, fmin)) / 2;
      ctx.fillStyle = 'rgba(232,184,140,.9)'; roundRect(bxx - 7, g.top - 6, 14, g.bot - g.top + 12, 7); ctx.fill();
      ctx.fillStyle = '#3a2414'; ctx.fillText('1', bxx, g.top - 16);
    }
    held.shape.forEach(function(f, s){
      if (f <= 0) return;
      if (barre && f === fmin) return;
      var x = (fretX(g, f - 1) + fretX(g, f)) / 2, y = stringY(g, s);
      ctx.fillStyle = '#e8b88c'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a5a36'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#2a1a0e'; ctx.fillText(String(fingerNo[f] || 1), x, y + 0.5);
    });
  }
  /* strumming hand over the sound hole */
  var sx = bx + br * 0.05, sy = by, off = strumAnim ? strumAnim.off : 0;
  ctx.save(); ctx.translate(sx, sy + off); ctx.rotate(-0.35);
  ctx.fillStyle = 'rgba(232,184,140,.92)';
  ctx.beginPath(); ctx.ellipse(0, 10, 17, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f0e6'; ctx.beginPath(); ctx.moveTo(-5, -8); ctx.lineTo(5, -8); ctx.lineTo(0, -20); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function roundRect(x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
var vibUntil = [];
function vibrate(s){ vibUntil[s] = Date.now() + 450; draw(); setTimeout(draw, 470); }
function animateStrum(dir){
  if (reduced()) { draw(); return; }
  var t0 = Date.now(), dur = 260;
  (function step(){
    var p = Math.min(1, (Date.now() - t0) / dur);
    strumAnim = { off: (dir > 0 ? -1 : 1) * (0.5 - p) * 90 };
    draw();
    if (p < 1) requestAnimationFrame(step); else { strumAnim = null; draw(); }
  })();
}

/* ---------------- panel ---------------- */
function el(tag, attrs, text){ var e = document.createElement(tag); if (attrs) Object.keys(attrs).forEach(function(k){ e.setAttribute(k, attrs[k]); }); if (text != null) e.textContent = text; return e; }
function btn(label, fn, attrs){ var b = el('button', Object.assign({ type: 'button' }, attrs || {}), label); b.addEventListener('click', fn); return b; }
function say(t){ var m = document.getElementById('sgpMsg'); if (m) m.textContent = t; }
function style(){
  if (document.getElementById('sparkGuitarPlayerStyle')) return;
  var st = el('style', { id: 'sparkGuitarPlayerStyle' });
  st.textContent = '#sgpBtn,#sgpBtnP{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid #c9a227;background:#101826;color:#f1d27a;font:inherit;cursor:pointer;flex:none}' +
    '#sgpPanel{position:fixed;z-index:2147483000;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,96vw);max-height:92vh;overflow:auto;background:#0d1320;color:#f3ead8;border:1px solid #c9a227;border-radius:16px;padding:14px;box-shadow:0 20px 60px rgba(0,0,0,.6);font:15px/1.4 system-ui,sans-serif}' +
    '#sgpPanel[hidden]{display:none}#sgpPanel h2{margin:0;font-size:19px;color:#f1d27a}' +
    '#sgpPanel .sgp-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0}' +
    '#sgpPanel button{min-height:44px;min-width:44px;padding:6px 12px;border-radius:10px;border:1px solid #3b4a63;background:#162033;color:#f3ead8;font:inherit;cursor:pointer;touch-action:manipulation}' +
    '#sgpPanel .sgp-chord{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:64px;min-height:56px;line-height:1.15}' +
    '#sgpPanel .sgp-chord small{color:#9fb3cc;font-size:12px}#sgpPanel .sgp-chord.on{background:#c9a227;color:#0c1017;border-color:#c9a227}#sgpPanel .sgp-chord.on small{color:#0c1017}' +
    '#sgpPanel canvas{display:block;width:100%;border-radius:12px;background:radial-gradient(ellipse at center,#1a2233,#0a0f18);touch-action:none;cursor:pointer}' +
    '#sgpKey{font-weight:700;color:#8debfa}#sgpHeld{font-weight:700;color:#f1d27a}' +
    '@media (prefers-reduced-motion:reduce){#sgpPanel *{transition:none!important;animation:none!important}}';
  document.head.appendChild(st);
}
function renderChords(){
  var box = document.getElementById('sgpChords'); if (!box) return;
  var t = theory(), list = chordsInKey();
  box.innerHTML = '';
  list.forEach(function(c, i){
    var b = btn('', function(){ choose(i); }, { class: 'sgp-chord' + (held && held.degree === i ? ' on' : ''), 'data-degree': i, 'aria-label': 'Play ' + c.name + ' chord, ' + c.roman + ' in ' + keyName(t.key, t.scale) + ' ' + t.scale, 'aria-pressed': held && held.degree === i ? 'true' : 'false' });
    b.appendChild(el('span', null, c.name)); b.appendChild(el('small', null, c.roman));
    box.appendChild(b);
  });
  var k = document.getElementById('sgpKey'); if (k) k.textContent = 'Key: ' + keyName(t.key, t.scale) + ' ' + t.scale;
  var hd = document.getElementById('sgpHeld'); if (hd) hd.textContent = held ? 'Holding ' + held.name + ' (' + held.roman + ')' : '';
  lastKeySig = t.key + '|' + t.scale;
}
function build(){
  if (panel) return;
  panel = el('div', { id: 'sgpPanel', role: 'dialog', 'aria-label': 'Six-string guitar player' }); panel.hidden = true;
  var h = el('div', { class: 'sgp-row' }); h.appendChild(el('h2', null, '🎸 Guitar Player'));
  h.appendChild(el('span', { id: 'sgpKey' })); h.appendChild(el('span', { id: 'sgpHeld' }));
  var sp = el('span'); sp.style.flex = '1'; h.appendChild(sp);
  h.appendChild(btn('Close', function(){ panel.hidden = true; }, { id: 'sgpClose' }));
  panel.appendChild(h);
  panel.appendChild(el('p', null, 'Tap a chord to hold it and strum it. The chords follow the key and scale selected in Spark. Drag across the strings to strum by hand, or tap one string to pick it.'));
  var ch = el('div', { class: 'sgp-row', id: 'sgpChords', role: 'group', 'aria-label': 'Chords in the selected key' }); panel.appendChild(ch);
  var wrap = el('div'); cv = el('canvas', { id: 'sgpCanvas', 'aria-label': 'Six-string guitar showing the chord being played' }); wrap.appendChild(cv); panel.appendChild(wrap);
  var r = el('div', { class: 'sgp-row' });
  r.appendChild(btn('▼ Strum down', function(){ strum(1); }, { id: 'sgpDown' }));
  r.appendChild(btn('▲ Strum up', function(){ strum(-1); }, { id: 'sgpUp' }));
  panel.appendChild(r);
  var m = el('p', { id: 'sgpMsg', role: 'status', 'aria-live': 'polite' }); panel.appendChild(m);
  document.body.appendChild(panel);
  /* strum by hand across strings */
  var down = false, lastS = null, lastY = null;
  function stringAt(ev){
    var rc = cv.getBoundingClientRect(), g = geo(), y = ev.clientY - rc.top, best = 0, bd = 1e9;
    for (var s = 0; s < 6; s++) { var d = Math.abs(stringY(g, s) - y); if (d < bd) { bd = d; best = s; } }
    return { s: best, y: y, x: ev.clientX - rc.left, g: g };
  }
  cv.addEventListener('pointerdown', function(ev){
    ev.preventDefault(); down = true; try { cv.setPointerCapture(ev.pointerId); } catch(e){}
    var p = stringAt(ev); lastS = p.s; lastY = p.y;
    if (p.x < p.g.nutX) return;
    pluckString(p.s);
  });
  cv.addEventListener('pointermove', function(ev){
    if (!down) return;
    var p = stringAt(ev);
    if (p.s !== lastS) {
      var dir = p.s < lastS ? 1 : -1; /* moving down the screen goes toward lower strings */
      var a = lastS, b = p.s, step = b > a ? 1 : -1;
      for (var s = a + step; step > 0 ? s <= b : s >= b; s += step) pluckString(s);
      lastS = p.s; strumDir = dir;
    }
    lastY = p.y;
  });
  function up(){ down = false; lastS = null; }
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  window.addEventListener('resize', function(){ if (!panel.hidden) { sizeCanvas(); draw(); } });
  ['keySel', 'scaleSel'].forEach(function(id){ var s = document.getElementById(id); if (s) s.addEventListener('change', onKeyChange); });
}
function onKeyChange(){
  var t = theory(); if (t.key + '|' + t.scale === lastKeySig) return;
  var d = held ? held.degree : 0;
  var list = chordsInKey(); held = list[d];
  G.held = { name: held.name, roman: held.roman, shape: held.shape.slice(), notes: notesOf(held.shape), key: t };
  if (panel && !panel.hidden) { renderChords(); draw(); say('Key changed to ' + keyName(t.key, t.scale) + ' ' + t.scale + '. The chords now follow this key.'); }
  else lastKeySig = t.key + '|' + t.scale;
}
setInterval(function(){ if (panel && !panel.hidden) onKeyChange(); }, 700);
function open(){ build(); panel.hidden = false; if (!held || lastKeySig !== theory().key + '|' + theory().scale) { var d = held ? held.degree : 0; held = chordsInKey()[d]; G.held = { name: held.name, roman: held.roman, shape: held.shape.slice(), notes: notesOf(held.shape), key: theory() }; } sizeCanvas(); renderChords(); draw(); }
function place(){
  var a = document.getElementById('spmBtn') || document.getElementById('ssvBtn') || document.getElementById('skaBtn') || document.getElementById('sdExport');
  if (a && !document.getElementById('sgpBtn')) { var b = btn('Guitar Player', function(){ open(); }, { id: 'sgpBtn', 'aria-haspopup': 'dialog' }); a.parentNode.insertBefore(b, a.nextSibling); }
  var m = document.getElementById('spmBtnP') || document.getElementById('ssvBtnP') || document.getElementById('skaBtnP') || document.getElementById('sdMenuP');
  if (m && !document.getElementById('sgpBtnP')) { var b2 = btn('Guitar', function(){ open(); }, { id: 'sgpBtnP', 'aria-haspopup': 'dialog', 'aria-label': 'Guitar Player' }); m.parentNode.insertBefore(b2, m.nextSibling); }
}
function boot(){ style(); var n = 0; (function w(){ place(); if ((!document.getElementById('sgpBtn') || !document.getElementById('sgpBtnP')) && n++ < 40) setTimeout(w, 500); })(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
G.vibrate = vibrate; G.animateStrum = animateStrum; G.isOpen = function(){ return !!(panel && !panel.hidden); };
G.open = open; G.chordsInKey = chordsInKey; G.theory = theory; G.strum = strum; G.choose = choose; G.chordTones = chordTones; G.notesOf = notesOf;
})();
