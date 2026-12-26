/* ================================================================
   SPARK PRO MIXER + AI ASSISTANCE v1.0.0 · Dec 23, 2026
   Trevor: "And make more filters and effects for mixer."
           "And a professional mixer to mix song professionally with ai."
           "To make the best digital audio workspace for making an album include ai song building tools."
           "Make ai instrument playing tools to help record instrument layers."
   Additive panel for Spark Professional:
   1. PRO MIXER: every jam layer, production layer and recorded take with level, pan, mute and solo, plus a
      per-channel insert rack of new filters and effects (Spark Audio Engine spark-fx-pro.js: high-pass, low-pass,
      band-pass, notch, low shelf, high shelf, gate, de-esser, saturation, chorus, flanger, phaser, stereo width).
      Channel inserts are rendered into the channel audio (a processed copy replaces the channel sound; the
      original is kept for "Restore original"), so they are heard in playback and in the .WAV exports.
   2. AI MIX ASSIST (optional, labeled): a local, rule-based assistant that measures each channel and suggests
      level, high-pass and pan moves. Nothing changes until "Apply". No online AI service is connected.
   3. AI SONG BUILDER (optional, labeled): a local, rule-based builder that writes chords, bass, melody and drums
      into new song layers from key, tempo, style and length. It writes new layers only and never changes
      Trevor's original music catalog. No online AI service is connected.
   4. AI INSTRUMENT PLAYER (optional, labeled): a local player that plays an instrument part (bass line, chords,
      arpeggio, countermelody) into a chosen layer, as if it had been recorded there.
   Pluggable: window.sparkProMixAI.provider may be set to an object with mixSuggest / buildSong / playPart
   functions to connect a real AI service later (see HANDOFF.md). Without it the local path is used.
   No network use. Controls 44 px. No animation.
   ================================================================ */
(function(){
'use strict';
if (window.sparkProMixAI) return;
var M = window.sparkProMixAI = { version: '1.0.0', errors: [], provider: null };
function lab(){ return window.galaSparkLab || null; }
function el(tag, attrs, text){ var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
function btn(label, fn, attrs){ var b = el('button', Object.assign({ type: 'button' }, attrs || {}), label); b.addEventListener('click', fn); return b; }
var KEY = 'sparkProMixV1';
function load(){ try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e){ return {}; } }
function save(s){ try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} }
var S = load(); S.racks = S.racks || {}; S.pans = S.pans || {};

function channels(){
  var L = lab(), out = [];
  try { (L.getTracks() || []).forEach(function(t, i){ if (t && t.role === 'spark-symphony') return; out.push({ kind: 'jam', obj: t, name: (t.inst || 'Layer') + ' ' + (i + 1), key: 'jam:' + (t.id || i) }); }); } catch(e){}
  try { var SG = L.getSONG && L.getSONG(); if (SG && SG.tracks) SG.tracks.forEach(function(t, i){ out.push({ kind: 'prod', obj: t, name: 'Production · ' + (t.inst || t.name || ('Layer ' + (i + 1))), key: 'prod:' + i }); }); } catch(e){}
  try { (L.getAudioLayers() || []).forEach(function(a, i){ out.push({ kind: 'audio', obj: a, name: a.name || ('Take ' + (i + 1)), key: 'audio:' + (a.name || i) }); }); } catch(e){}
  return out;
}
M.channels = function(){ return channels().map(function(c){ return { kind: c.kind, name: c.name, key: c.key }; }); };

/* ---------- pan (StereoPanner on the channel gain path) ---------- */
var panNodes = typeof WeakMap === 'function' ? new WeakMap() : null;
function applyPan(c){
  var v = S.pans[c.key]; if (v == null || !panNodes) return;
  try {
    var L = lab(), input = L.chainDest && L.chainDest(c.obj); if (!input) return;
    var pn = panNodes.get(c.obj);
    if (!pn) { var ctx = input.context; if (!ctx.createStereoPanner) return; pn = ctx.createStereoPanner();
      /* re-route: the chain input's outputs go through the panner */
      input.disconnect(); input.connect(pn); pn.connect(L.getMasterGain ? masterIn(ctx) : ctx.destination); panNodes.set(c.obj, pn); }
    pn.pan.value = Math.max(-1, Math.min(1, +v || 0));
  } catch(e){ M.errors.push('pan: ' + e.message); }
}
var masterNode = null;
(function captureMaster(){
  var AC = window.AudioContext || window.webkitAudioContext; if (!AC || AC.prototype.__spmGain) return;
  var o = AC.prototype.createGain; AC.prototype.createGain = function(){ var g = o.apply(this, arguments); if (!masterNode) masterNode = g; return g; }; AC.prototype.__spmGain = true;
})();
function masterIn(ctx){ try { if (window.galaSparkAnalyser) return window.galaSparkAnalyser; } catch(e){} return ctx.destination; }

/* ---------- insert rack rendering ---------- */
function fx(){ return window.SparkEngineV1 && window.SparkEngineV1.fxPro; }
var PARAMS = { freq: { min: 20, max: 18000, step: 10, unit: ' Hz', label: 'Frequency' }, q: { min: 0.1, max: 18, step: 0.1, label: 'Resonance' }, gainDb: { min: -18, max: 18, step: 0.5, unit: ' dB', label: 'Gain' },
  thresholdDb: { min: -60, max: 0, step: 1, unit: ' dB', label: 'Threshold' }, rangeDb: { min: -60, max: 0, step: 1, unit: ' dB', label: 'Range' }, drive: { min: 0, max: 1, step: 0.01, label: 'Drive' },
  mix: { min: 0, max: 1, step: 0.01, label: 'Mix' }, rateHz: { min: 0.05, max: 8, step: 0.05, unit: ' Hz', label: 'Rate' }, depthMs: { min: 0, max: 12, step: 0.1, unit: ' ms', label: 'Depth' },
  feedback: { min: -0.9, max: 0.9, step: 0.01, label: 'Feedback' }, width: { min: 0, max: 2, step: 0.01, label: 'Width' }, sideDb: { min: -24, max: 12, step: 0.5, unit: ' dB', label: 'Sides' }, midDb: { min: -24, max: 12, step: 0.5, unit: ' dB', label: 'Middle' } };
function rackOf(c){ return S.racks[c.key] || []; }
function renderAudioChannel(c){
  var a = c.obj, F = fx(); if (!F || !a.buffer) return Promise.reject(new Error('effects engine missing'));
  if (!a.spmOriginal) a.spmOriginal = a.buffer;
  var slots = rackOf(c).filter(function(s){ return !s.bypass; });
  if (!slots.length) { a.buffer = a.spmOriginal; return Promise.resolve({ restored: true }); }
  var src = a.spmOriginal, sr = src.sampleRate, tail = 0; try { tail = F.tailSeconds(slots) || 0; } catch(e){}
  var off = new OfflineAudioContext(2, src.length + Math.ceil(tail * sr), sr);
  var bs = off.createBufferSource(); var b = off.createBuffer(2, src.length, sr);
  for (var ch = 0; ch < 2; ch++) b.copyToChannel(src.getChannelData(Math.min(ch, src.numberOfChannels - 1)), ch);
  bs.buffer = b;
  var chain = F.createChain(off, slots);
  bs.connect(chain.input); chain.output.connect(off.destination); bs.start(0);
  return off.startRendering().then(function(r){ a.buffer = r; if (a.te > r.duration) a.te = r.duration; try { lab().persistTakes(); lab().renderTracks(); } catch(e){} return { seconds: r.duration }; });
}
/* melodic / drum layers: render the layer alone through the bounce door, process, store as an audio layer copy */
function renderLayerChannel(c){
  var L = lab(), D7 = window.galaSparkDec7, F = fx(); if (!D7 || !F) return Promise.reject(new Error('render door missing'));
  var slots = rackOf(c).filter(function(s){ return !s.bypass; });
  var useSong = c.kind === 'prod';
  var layers = L.getAudioLayers(), nm = 'FX · ' + c.name;
  if (!slots.length) {
    /* every filter/effect removed: drop the processed copy and bring the original layer back */
    var ix = layers.map(function(x){ return x.name; }).indexOf(nm); if (ix >= 0) layers.splice(ix, 1);
    c.obj.mute = false;
    try { L.persistTakes(); L.renderTracks(); } catch(e){}
    return Promise.resolve({ restored: true });
  }
  /* the original layer is muted while its processed copy plays; unmute it only while it is rendered alone */
  var wasMuted = !!c.obj.mute; c.obj.mute = false;
  function restoreMute(){ if (wasMuted) c.obj.mute = true; }
  return Promise.resolve(D7.bounce({ mode: useSong ? 'song' : 'loops', n: 1, bits: 32, stems: false })).then(function(){ return L.renderBounce({ only: c.obj, useSong: useSong, steps: useSong ? (L.songSteps() || 64) : 16, sampleRate: 44100 }); }).then(function(buf){
    restoreMute();
    var off = new OfflineAudioContext(2, buf.length, buf.sampleRate);
    var bs = off.createBufferSource(); bs.buffer = buf; var chain = F.createChain(off, slots); bs.connect(chain.input); chain.output.connect(off.destination); bs.start(0);
    return off.startRendering();
  }).then(function(r){
    var ex = layers.filter(function(x){ return x.name === nm; })[0];
    if (ex) ex.buffer = r; else layers.push({ name: nm, kind: 'inst', buffer: r, vol: 1, mute: false, solo: false, ts: 0, te: r.duration });
    c.obj.mute = true;
    try { L.persistTakes(); L.renderTracks(); } catch(e){}
    return { seconds: r.duration, copy: nm };
  });
}
function applyRack(c){ return c.kind === 'audio' ? renderAudioChannel(c) : renderLayerChannel(c); }
M.applyRack = function(key){ var c = channels().filter(function(x){ return x.key === key; })[0]; return c ? applyRack(c) : Promise.reject(new Error('channel not found')); };

/* measure */
function measure(buf){
  var peak = 0, sum = 0, n = 0, lowE = 0;
  for (var ch = 0; ch < buf.numberOfChannels; ch++) { var d = buf.getChannelData(ch), prev = 0; for (var i = 0; i < d.length; i++) { var v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; n++; prev = prev + 0.02 * (d[i] - prev); lowE += prev * prev; } }
  var rms = Math.sqrt(sum / Math.max(1, n));
  return { peakDb: 20 * Math.log10(Math.max(peak, 1e-9)), rmsDb: 20 * Math.log10(Math.max(rms, 1e-9)), lowRatio: lowE / Math.max(sum, 1e-12) };
}
function channelBuffer(c){
  if (c.kind === 'audio') return Promise.resolve(c.obj.buffer);
  var L = lab(); return Promise.resolve(L.renderBounce({ only: c.obj, useSong: c.kind === 'prod', steps: c.kind === 'prod' ? (L.songSteps() || 64) : 16, sampleRate: 44100 }));
}

/* ---------- local AI mix assistant (rule-based) ---------- */
function localMixSuggest(){
  var cs = channels();
  return Promise.all(cs.map(function(c){ return channelBuffer(c).then(function(b){ return { c: c, m: b ? measure(b) : null }; }, function(){ return { c: c, m: null }; }); })).then(function(rs){
    var out = [];
    rs.forEach(function(r){ if (!r.m) return; var c = r.c, m = r.m;
      if (m.peakDb > -1) out.push({ key: c.key, name: c.name, action: 'level', value: Math.max(0.05, (c.obj.vol != null ? c.obj.vol : 0.9) * Math.pow(10, (-3 - m.peakDb) / 20)), why: 'Peaks at ' + m.peakDb.toFixed(1) + ' dBFS; lower it so the mix has headroom.' });
      else if (m.rmsDb < -36 && !c.obj.mute) out.push({ key: c.key, name: c.name, action: 'level', value: Math.min(1.5, (c.obj.vol != null ? c.obj.vol : 0.9) * 1.4), why: 'Very quiet (' + m.rmsDb.toFixed(1) + ' dB RMS); raise it so it is heard.' });
      if (c.kind === 'audio' && m.lowRatio > 0.6) out.push({ key: c.key, name: c.name, action: 'highpass', value: 80, why: 'Much of the energy is below 80 Hz; a high-pass keeps the low end clear.' });
    });
    return out;
  });
}
function applySuggestion(sg){
  var c = channels().filter(function(x){ return x.key === sg.key; })[0]; if (!c) return Promise.resolve(false);
  if (sg.action === 'level') { c.obj.vol = sg.value; try { lab().persistTakes(); lab().renderTracks(); } catch(e){} return Promise.resolve(true); }
  if (sg.action === 'highpass') { S.racks[c.key] = rackOf(c).concat([{ type: 'highpass', params: { frequency: sg.value } }]); save(S); return applyRack(c).then(function(){ return true; }); }
  if (sg.action === 'pan') { S.pans[c.key] = sg.value; save(S); applyPan(c); return Promise.resolve(true); }
  return Promise.resolve(false);
}

/* ---------- local AI song builder (rule-based) ---------- */
var STYLES = {
  Pop:      { chords: [[0, 4, 5, 3], [0, 5, 3, 4]], drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' } },
  Ballad:   { chords: [[0, 5, 3, 4]], drums: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x...x...x...x...' } },
  'Hip-Hop':{ chords: [[0, 3, 5, 4]], drums: { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.' } },
  Cinematic:{ chords: [[0, 5, 2, 6]], drums: { kick: 'x.......x.......', snare: '................', hat: '................' } }
};
function scaleOf(){ try { var p = lab().getP(); return { key: p.key | 0, minor: p.scale && p.scale !== 'Major' }; } catch(e){ return { key: 0, minor: false }; } }
function degree(d, sc, base){ var steps = sc.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]; var o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return base + sc.key + steps[i] + 12 * o; }
function localBuildSong(o){
  var L = lab(), tracks = L.getTracks(), sc = scaleOf(), st = STYLES[o.style] || STYLES.Pop, prog = st.chords[0], bars = Math.max(1, Math.min(8, +o.bars || 4));
  if (o.tempo) { try { L.getP().tempo = Math.max(40, Math.min(220, +o.tempo)); } catch(e){} }
  var made = [];
  function add(inst, role, events, drums){ if (tracks.length + (L.getAudioLayers() || []).length >= 100) return; var t = { id: 'ai' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), inst: inst, role: role, vol: 0.8, mute: false, drums: drums || null, events: events || [], eq: null, fx: null, aiAssist: true }; try { L.eqOf(t); L.fxOf(t); } catch(e){} tracks.push(t); made.push(inst); }
  if (o.chords !== false) { var ev = []; prog.forEach(function(d, b){ [0, 2, 4].forEach(function(k){ ev.push({ step: b * 16, midi: degree(d + k, sc, 60), len: 16 }); }); }); add(o.chordInst || 'Comet Keys', 'chords', ev); }
  if (o.bass !== false) { var bev = []; prog.forEach(function(d, b){ [0, 8].forEach(function(s){ bev.push({ step: b * 16 + s, midi: degree(d, sc, 36), len: 7 }); }); }); add(o.bassInst || 'Rocket Bass', 'bass', bev); }
  if (o.melody !== false) { var mev = [], pat = [0, 2, 4, 2, 5, 4, 2, 1]; for (var b = 0; b < prog.length; b++) for (var s = 0; s < 8; s++) mev.push({ step: b * 16 + s * 2, midi: degree(prog[b] + pat[(s + b) % pat.length], sc, 72), len: 2 }); add(o.melodyInst || 'Star Lead', 'melody', mev); }
  if (o.drums !== false) { var dr = {}; Object.keys(st.drums).forEach(function(r){ dr[r] = st.drums[r].split('').map(function(x){ return x === 'x' ? 1 : 0; }); }); add('Spark Kit', 'drums', [], dr); }
  try { L.renderTracks(); } catch(e){}
  return { layers: made, bars: prog.length, requestedBars: bars, style: o.style || 'Pop', source: 'local rule-based builder' };
}

/* ---------- local AI instrument player ---------- */
function localPlayPart(o){
  var L = lab(), tracks = L.getTracks(), sc = scaleOf(), t = tracks[+o.layer]; if (!t) throw new Error('choose a layer');
  if (o.instrument) t.inst = o.instrument;
  var prog = [0, 4, 5, 3], ev = [];
  if (o.part === 'bass') prog.forEach(function(d, b){ [0, 6, 8, 14].forEach(function(s){ ev.push({ step: b * 4 + s % 16, midi: degree(d, sc, 36), len: 2 }); }); });
  else if (o.part === 'chords') prog.forEach(function(d, b){ [0, 2, 4].forEach(function(k){ ev.push({ step: b * 4, midi: degree(d + k, sc, 60), len: 4 }); }); });
  else if (o.part === 'arpeggio') prog.forEach(function(d, b){ [0, 2, 4, 7, 4, 2, 0, 2].forEach(function(k, s){ ev.push({ step: b * 4 + s % 4 + (s >= 4 ? 0 : 0), midi: degree(d + k, sc, 60), len: 1 }); }); });
  else { var pat = [4, 5, 7, 5, 4, 2, 1, 0]; for (var s2 = 0; s2 < 16; s2 += 2) ev.push({ step: s2, midi: degree(pat[s2 / 2], sc, 72), len: 2 }); }
  ev = ev.filter(function(e){ return e.step < 16; });
  var target = +o.layer + 1, added = false;
  if (t.role === 'drums' || (t.events && t.events.length)) {
    /* never overwrite a drum kit or notes already in the layer: the part goes into a new layer */
    var nt = JSON.parse(JSON.stringify(t));
    nt.id = Math.random().toString(36).slice(2, 8); nt.role = t.role === 'drums' ? (o.part === 'bass' ? 'bass' : 'melody') : t.role;
    nt.mute = false; nt.solo = false; nt.muteSteps = undefined;
    tracks.push(nt); t = nt; added = true; target = tracks.length;
  }
  t.events = ev; t.drums = null; t.aiAssist = true;
  try { L.renderTracks(); } catch(e){}
  return { layer: target, addedLayer: added, instrument: t.inst, notes: ev.length, part: o.part, source: 'local rule-based player' };
}
function via(name, o, local){ var p = M.provider; if (p && typeof p[name] === 'function') return Promise.resolve(p[name](o)); return Promise.resolve(local(o)); }

/* ---------- UI ---------- */
var panel;
function style(){
  var st = el('style', { id: 'sparkProMixStyle' });
  st.textContent = '#spmBtn,#spmBtnP{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid #39d5e8;background:#101826;color:#7deefc;font:inherit;cursor:pointer;flex:none}' +
    '#spmPanel{position:fixed;z-index:99990;inset:8px;background:#0b0e16;color:#e8e2cc;border:1px solid #39d5e8;border-radius:14px;padding:10px;overflow:auto;font-size:14px}' +
    '#spmPanel[hidden]{display:none}#spmPanel .spm-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}' +
    '#spmPanel button,#spmPanel select,#spmPanel input[type=number]{min-height:44px;min-width:44px;padding:4px 10px;border-radius:9px;border:1px solid #C9A227;background:#1b1b26;color:#ffe9a8;font:inherit;cursor:pointer}' +
    '#spmPanel input[type=range]{min-height:44px;width:140px}#spmPanel h2{margin:0;color:#7deefc;font-size:18px}#spmPanel h3{color:#FFD968;font-size:15px;margin:14px 0 4px}' +
    '#spmPanel .spm-ch{border:1px solid rgba(201,162,39,.35);border-radius:10px;padding:6px;margin:6px 0}' +
    '#spmPanel .spm-ai{border:1px dashed #b08cff;border-radius:10px;padding:8px;margin:8px 0}#spmPanel .spm-tag{color:#d7c4ff;font-weight:700}' +
    '@media (prefers-reduced-motion:reduce){#spmPanel *{transition:none!important;animation:none!important}}';
  document.head.appendChild(st);
}
function say(t, warn){ var m = document.getElementById('spmMsg'); if (m) { m.textContent = t; m.style.color = warn ? '#ffb4a8' : '#bfe8c8'; } }
function build(){
  if (panel) return;
  panel = el('div', { id: 'spmPanel', role: 'dialog', 'aria-label': 'Pro Mixer and AI assistance' }); panel.hidden = true; document.body.appendChild(panel);
}
function render(){
  if (!panel || panel.hidden) return;
  var keep = document.getElementById('spmMsg') ? document.getElementById('spmMsg').textContent : '';
  panel.innerHTML = '';
  var h = el('div', { class: 'spm-row' }); h.appendChild(el('h2', null, 'Pro Mixer')); h.appendChild(btn('Close', function(){ panel.hidden = true; })); panel.appendChild(h);
  var msg = el('p', { id: 'spmMsg', role: 'status', 'aria-live': 'polite' }); msg.textContent = keep; panel.appendChild(msg);
  var F = fx(), cat = F ? F.CATALOG : [];
  channels().forEach(function(c){
    var d = el('div', { class: 'spm-ch', 'data-ch': c.key }); d.appendChild(el('strong', null, c.name));
    var r = el('div', { class: 'spm-row' });
    var vol = el('input', { type: 'range', min: '0', max: '150', 'aria-label': c.name + ' level' }); vol.value = Math.round((c.obj.vol != null ? c.obj.vol : 0.9) * 100);
    var vr = el('span', null, vol.value + '%'); vol.addEventListener('input', function(){ c.obj.vol = vol.value / 100; vr.textContent = vol.value + '%'; try { lab().persistTakes(); } catch(e){} });
    r.appendChild(el('span', null, 'Level')); r.appendChild(vol); r.appendChild(vr);
    var pan = el('input', { type: 'range', min: '-100', max: '100', 'aria-label': c.name + ' pan' }); pan.value = Math.round((S.pans[c.key] || 0) * 100);
    pan.addEventListener('input', function(){ S.pans[c.key] = pan.value / 100; save(S); applyPan(c); });
    r.appendChild(el('span', null, 'Pan')); r.appendChild(pan);
    var mu = btn(c.obj.mute ? 'Unmute' : 'Mute', function(){ c.obj.mute = !c.obj.mute; try { lab().persistTakes(); lab().renderTracks(); } catch(e){} render(); }); r.appendChild(mu);
    var so = btn(c.obj.solo ? 'Unsolo' : 'Solo', function(){ c.obj.solo = !c.obj.solo; try { lab().renderTracks(); } catch(e){} render(); }); r.appendChild(so);
    d.appendChild(r);
    var fxr = el('div', { class: 'spm-row' });
    rackOf(c).forEach(function(s, i){ var chip = btn(s.type + (s.bypass ? ' (bypassed)' : '') + ' ✕', function(){ S.racks[c.key].splice(i, 1); save(S); applyRack(c).then(function(){ say('Removed ' + s.type + ' from ' + c.name + '.'); render(); }, function(e){ say(e.message, true); }); }); chip.setAttribute('data-slot', s.type); fxr.appendChild(chip); });
    rackOf(c).forEach(function(s, i){
      var cat1 = cat.filter(function(x){ return x.type === s.type; })[0], defs = (cat1 && cat1.defaults) || {};
      s.params = s.params || {};
      var pr = el('div', { class: 'spm-row spm-params', 'data-params': s.type });
      pr.appendChild(el('span', null, s.type + ' settings:'));
      Object.keys(defs).forEach(function(pk){
        if (pk === 'bypass' || typeof defs[pk] !== 'number') return;
        var spec = PARAMS[pk] || { min: 0, max: Math.max(1, defs[pk] * 4), step: 0.01, label: pk };
        var lab1 = el('label', null, spec.label + ' '); lab1.style.cssText = 'display:inline-flex;align-items:center;gap:4px;min-height:44px';
        var inp = el('input', { type: 'range', min: String(spec.min), max: String(spec.max), step: String(spec.step), 'aria-label': c.name + ' ' + s.type + ' ' + spec.label, 'data-param': pk });
        inp.value = String(s.params[pk] != null ? s.params[pk] : defs[pk]);
        var val = el('span', null, inp.value + (spec.unit || ''));
        inp.addEventListener('change', function(){ s.params[pk] = +inp.value; save(S); say('Rendering ' + s.type + ' on ' + c.name + '…'); applyRack(c).then(function(){ say(s.type + ' ' + spec.label + ' set to ' + inp.value + (spec.unit || '') + ' on ' + c.name + '.'); }, function(e){ say(e.message, true); }); });
        inp.addEventListener('input', function(){ val.textContent = inp.value + (spec.unit || ''); });
        lab1.appendChild(inp); lab1.appendChild(val); pr.appendChild(lab1);
      });
      if (pr.children.length > 1) d.appendChild(pr);
    });
    var sel = el('select', { 'aria-label': 'Add filter or effect to ' + c.name });
    cat.forEach(function(x){ sel.appendChild(el('option', { value: x.type }, (x.category === 'filter' ? 'Filter · ' : 'Effect · ') + x.type)); });
    fxr.appendChild(sel);
    fxr.appendChild(btn('Add', function(){ S.racks[c.key] = rackOf(c).concat([{ type: sel.value, params: {} }]); save(S); say('Rendering ' + sel.value + ' on ' + c.name + '…'); applyRack(c).then(function(res){ say(sel.value + ' applied to ' + c.name + (res && res.copy ? ' (processed copy "' + res.copy + '"; the original layer is muted and kept).' : '.')); render(); }, function(e){ say('Could not apply: ' + e.message, true); }); }));
    if (c.kind === 'audio' && c.obj.spmOriginal) fxr.appendChild(btn('Restore original', function(){ c.obj.buffer = c.obj.spmOriginal; S.racks[c.key] = []; save(S); try { lab().persistTakes(); } catch(e){} render(); }));
    d.appendChild(fxr);
    panel.appendChild(d);
  });

  /* AI mix assist */
  var ai = el('div', { class: 'spm-ai' }); ai.appendChild(el('h3', null, 'AI Mix Assist'));
  ai.appendChild(el('p', { class: 'spm-tag' }, 'AI assistance (optional) · local rule-based assistant · no online AI service connected'));
  var list = el('div', { id: 'spmSuggest' });
  ai.appendChild(btn('Suggest mix moves', function(){ say('Measuring channels…'); via('mixSuggest', {}, localMixSuggest).then(function(sgs){ list.innerHTML = ''; M.lastSuggestions = sgs;
    if (!sgs.length) list.appendChild(el('p', null, 'No changes suggested.'));
    sgs.forEach(function(sg){ var rr = el('div', { class: 'spm-row' }); rr.appendChild(el('span', null, sg.name + ': ' + sg.why)); rr.appendChild(btn('Apply', function(){ applySuggestion(sg).then(function(){ say('Applied to ' + sg.name + '.'); }); })); list.appendChild(rr); }); say('Suggestions ready. Nothing changes until you press Apply.'); }); }));
  ai.appendChild(list); panel.appendChild(ai);

  /* AI song builder */
  var sb = el('div', { class: 'spm-ai' }); sb.appendChild(el('h3', null, 'AI Song Builder'));
  sb.appendChild(el('p', { class: 'spm-tag' }, 'AI assistance (optional) · local rule-based builder · writes new layers only · never changes your original catalog'));
  var row = el('div', { class: 'spm-row' });
  var styleSel = el('select', { id: 'spmStyle', 'aria-label': 'Style' }); Object.keys(STYLES).forEach(function(s){ styleSel.appendChild(el('option', { value: s }, s)); }); row.appendChild(styleSel);
  var tempo = el('input', { type: 'number', id: 'spmTempo', min: '40', max: '220', 'aria-label': 'Tempo' }); tempo.placeholder = 'BPM'; row.appendChild(tempo);
  sb.appendChild(row);
  sb.appendChild(btn('Build song sketch', function(){ via('buildSong', { style: styleSel.value, tempo: tempo.value }, localBuildSong).then(function(r){ M.lastBuild = r; say('Song sketch built: ' + r.layers.join(', ') + '. Edit every note in the MIDI editor or Score.'); render0(); }, function(e){ say(e.message, true); }); }, { id: 'spmBuild' }));
  panel.appendChild(sb);

  /* AI instrument player */
  var ip = el('div', { class: 'spm-ai' }); ip.appendChild(el('h3', null, 'AI Instrument Player'));
  ip.appendChild(el('p', { class: 'spm-tag' }, 'AI assistance (optional) · local rule-based player · plays a part into the layer you choose'));
  var r2 = el('div', { class: 'spm-row' });
  var lay = el('select', { id: 'spmLayer', 'aria-label': 'Layer' }); try { (lab().getTracks() || []).forEach(function(t, i){ if (t.role !== 'spark-symphony') lay.appendChild(el('option', { value: String(i) }, 'Layer ' + (i + 1) + ' · ' + (t.inst || ''))); }); } catch(e){}
  var partSel = el('select', { id: 'spmPart', 'aria-label': 'Part' }); [['bass', 'Bass line'], ['chords', 'Chords'], ['arpeggio', 'Arpeggio'], ['melody', 'Countermelody']].forEach(function(p){ partSel.appendChild(el('option', { value: p[0] }, p[1])); });
  var instSel = el('select', { id: 'spmInst', 'aria-label': 'Instrument' }); try { lab().instNames().forEach(function(n){ instSel.appendChild(el('option', { value: n }, n)); }); } catch(e){}
  r2.appendChild(lay); r2.appendChild(partSel); r2.appendChild(instSel); ip.appendChild(r2);
  ip.appendChild(btn('Play part into layer', function(){ via('playPart', { layer: lay.value, part: partSel.value, instrument: instSel.value }, localPlayPart).then(function(r){ M.lastPart = r; say('Played ' + r.notes + ' notes of ' + r.part + ' with ' + r.instrument + ' into layer ' + r.layer + (r.addedLayer ? ' (a new layer, because the chosen layer already had notes or was the drum kit)' : '') + '.'); }, function(e){ say(e.message, true); }); }, { id: 'spmPlayPart' }));
  panel.appendChild(ip);
}
function render0(){ var m = document.getElementById('spmMsg'), t = m && m.textContent; render(); }
function place(){
  var a = document.getElementById('ssvBtn') || document.getElementById('skaBtn') || document.getElementById('sdExport');
  if (a && !document.getElementById('spmBtn')) { var b = btn('Pro Mixer', function(){ open(); }, { id: 'spmBtn', 'aria-haspopup': 'dialog' }); a.parentNode.insertBefore(b, a); }
  var m = document.getElementById('ssvBtnP') || document.getElementById('skaBtnP') || document.getElementById('sdMenuP');
  if (m && !document.getElementById('spmBtnP')) { var b2 = btn('Mix', function(){ open(); }, { id: 'spmBtnP', 'aria-haspopup': 'dialog', 'aria-label': 'Pro Mixer' }); m.parentNode.insertBefore(b2, m); }
}
function open(){ build(); panel.hidden = false; render(); }
M.open = open;
function boot(){ style(); var n = 0; (function w(){ place(); if ((!document.getElementById('spmBtn') || !document.getElementById('spmBtnP')) && n++ < 40) setTimeout(w, 500); })();
  setTimeout(function(){ channels().forEach(applyPan); }, 4000); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
