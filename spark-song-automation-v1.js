/* SPARK SONG AUTOMATION v1.0.0 · Dec 23, 2026 · Trevor's orders:
   "users must be able to change the tempo in the middle of a song, at a chosen bar, and playback and recording must follow those tempo changes"
   "automate the recording and effects levels ... over the course of a song, on touch and desktop".
   Additive rung. Uses Spark's own tempo control (the #tempo slider path), the studio position clock (SD.posSteps),
   the per-layer chains (EQ / FX amount) and the microphone stream. Saved on this device only. No tracking. */
(function(){
'use strict';
if (window.sparkSongAutomationV1) return;
var LS = 'sparkSongAutomationV1';
var S = { tempo: [], fx: {}, rec: [], recOn: false };
try { var sv = JSON.parse(localStorage.getItem(LS) || 'null'); if (sv) { S.tempo = sv.tempo || []; S.fx = sv.fx || {}; S.rec = sv.rec || []; S.recOn = !!sv.recOn; } } catch (e) {}
function save(){ try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }
function $(id){ return document.getElementById(id); }
function lab(){ return window.galaSparkLab || null; }
function SD(){ return window.galaSparkDeepSpace || null; }
function curTempo(){ try { return +lab().getP().tempo || 96; } catch (e) { return 96; } }
function setTempo(v){
  var t = $('tempo'); if (!t) return;
  v = Math.round(+v); v = Math.max(+t.min || 70, Math.min(+t.max || 170, v));
  if (+t.value === v) return;
  t.value = String(v); t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
  ['sdTempo', 'sdTempoP'].forEach(function(id){ var e = $(id); if (e) e.value = String(v); });
}
function playing(){ var d = SD(); try { return !!(d && d.anyPlaying && d.anyPlaying()); } catch (e) { return false; } }
function posSteps(){ var d = SD(); try { return d && d.posSteps ? +d.posSteps() || 0 : 0; } catch (e) { return 0; } }

/* ---------------- tempo map ---------------- */
var baseTempo = null, appliedIdx = -2, wasPlaying = false;
S.tempo.sort(function(a, b){ return a.bar - b.bar; });
function tempoForBar(bar){
  var t = baseTempo == null ? curTempo() : baseTempo, idx = -1;
  for (var i = 0; i < S.tempo.length; i++) { if (S.tempo[i].bar <= bar) { t = S.tempo[i].bpm; idx = i; } }
  return { bpm: t, idx: idx };
}
function tempoTick(){
  var on = playing() || recording() || transportRec();
  if (on && !wasPlaying) { if (baseTempo == null) baseTempo = curTempo(); appliedIdx = -2; }
  if (!on && wasPlaying) { if (S.tempo.length && baseTempo != null) setTempo(baseTempo); appliedIdx = -2; }
  wasPlaying = on;
  if (!on || !S.tempo.length) return;
  var bar = Math.floor(posSteps() / 16) + 1;
  var want = tempoForBar(bar);
  if (want.idx !== appliedIdx) { appliedIdx = want.idx; setTempo(want.bpm); }
}

/* ---------------- recording detection + position ---------------- */
var recState = { active: false, t0: 0, startStep: 0, ctx: null };
function recording(){
    if (recState.active && recState.tracks && !recState.tracks.some(function(t){ return t.readyState === 'live'; })) recState.active = false;
    if (recState.active && mediaRecording()) recState.sawRec = true;
    if (recState.active && recState.sawRec && !mediaRecording()) recState.active = false;
    if (recState.active && !recState.sawRec && recState.ctx && recState.ctx.currentTime - recState.t0 > 20 && !playing()) recState.active = false;
    return recState.active;
  }
  var mrLive = [];
  function mediaRecording(){
    if (mrLive.some(function(r){ return r.state === 'recording' || r.state === 'paused'; })) return true;
    try { if (v1recs.some(function(r){ return r && (r.isRecording || r.state === 'recording'); })) return true; } catch (e) {}
    if (transportRec()) return true;
    return false;
  }
  function hookRecorders(){
    var MR = window.MediaRecorder; if (!MR || !MR.prototype || MR.prototype.__ssaHook) return;
    var st = MR.prototype.start, sp = MR.prototype.stop;
    MR.prototype.start = function(){ if (mrLive.indexOf(this) < 0) mrLive.push(this); if (recState.active) recState.sawRec = true; return st.apply(this, arguments); };
    MR.prototype.stop = function(){ var r = sp.apply(this, arguments); mrLive = mrLive.filter(function(x){ return x !== this; }, this); return r; };
    MR.prototype.__ssaHook = true;
    var E = window.SparkEngineV1;
    if (E && E.recorder && typeof E.recorder.init === 'function' && !E.recorder.__ssaHook) {
      var oi = E.recorder.init;
      E.recorder.init = function(){ var self = this, a = arguments; return Promise.resolve(oi.apply(self, a)).then(function(r){ if (r && v1recs.indexOf(r) < 0) v1recs.push(r); return r; }); };
      E.recorder.__ssaHook = true;
    }
  }
  var v1recs = [];
function transportRec(){ try { var b = $('sdRec') || $('sdRecP'); return !!(b && (b.getAttribute('aria-pressed') === 'true' || /stop/i.test(b.textContent))); } catch (e) { return false; } }
function songSecondsAtStep(step){
  /* seconds from song start to `step`, honoring the tempo map */
  var sec = 0, base = baseTempo == null ? curTempo() : baseTempo;
  for (var s = 0; s < step; s++) {
    var bar = Math.floor(s / 16) + 1, t = base;
    for (var i = 0; i < S.tempo.length; i++) if (S.tempo[i].bar <= bar) t = S.tempo[i].bpm;
    sec += 60 / t / 4;
  }
  return sec;
}
function songStepAtSeconds(sec){
  var s = 0, acc = 0, base = baseTempo == null ? curTempo() : baseTempo;
  while (acc < sec && s < 16 * 2000) {
    var bar = Math.floor(s / 16) + 1, t = base;
    for (var i = 0; i < S.tempo.length; i++) if (S.tempo[i].bar <= bar) t = S.tempo[i].bpm;
    acc += 60 / t / 4; if (acc <= sec) s++;
  }
  return s;
}
function autoStep(){
  if (recState.active && recState.ctx) return recState.startStep + songStepAtSeconds(Math.max(0, recState.ctx.currentTime - recState.t0));
  return posSteps();
}

/* ---------------- microphone level (recording level) ---------------- */
var micGains = [];
function recValueAt(step){
  var pts = S.rec; if (!pts.length) return 1;
  if (step <= pts[0][0]) return pts[0][1];
  for (var i = 1; i < pts.length; i++) { if (step <= pts[i][0]) { var a = pts[i-1], b = pts[i]; return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (step - a[0]) / (b[0] - a[0]); } }
  return pts[pts.length - 1][1];
}
function hookMic(){
  var md = navigator.mediaDevices; if (!md || typeof md.getUserMedia !== 'function' || md.__ssaMic) return;
  var orig = md.getUserMedia.bind(md);
  md.getUserMedia = function(c){
    return orig(c).then(function(stream){
      try {
        if (!S.recOn || !S.rec.length || !c || !c.audio) return stream;
        var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return stream;
        var ctx = null; try { ctx = lab() && lab().ac ? lab().ac() : null; } catch (e) {}
        if (!ctx || !ctx.createMediaStreamDestination) ctx = new AC();
        var src = ctx.createMediaStreamSource(stream), g = ctx.createGain(), dst = ctx.createMediaStreamDestination();
        src.connect(g); g.connect(dst);
        var out = dst.stream;
        stream.getAudioTracks().forEach(function(t){ var stop = t.stop.bind(t); t.stop = function(){ stop(); try { src.disconnect(); g.disconnect(); } catch (e) {} micGains = micGains.filter(function(x){ return x !== g; }); recState.active = false; }; });
        micGains.push(g);
        recState = { active: true, tracks: stream.getAudioTracks(), t0: ctx.currentTime, startStep: playing() ? posSteps() : 0, ctx: ctx };
        g.gain.value = recValueAt(recState.startStep);
        sparkSongAutomationV1._dbg = function(){ return { wasPlaying: wasPlaying, baseTempo: baseTempo, appliedIdx: appliedIdx, fxActive: fxActive, fxBase: fxBase, on: playing() || recording() || transportRec(), parts: [playing(), recording(), transportRec(), recState.active, recState.sawRec, mediaRecording(), v1recs.length, mrLive.map(function(r){ return r.state; }), (recState.tracks||[]).map(function(t){ return t.readyState; })] }; }; SSA.micRouted = (SSA.micRouted || 0) + 1;
        return out;
      } catch (e) { return stream; }
    });
  };
  md.__ssaMic = true;
}
function micTick(){
  if (!micGains.length || !S.recOn) return;
  var v = recValueAt(autoStep());
  micGains.forEach(function(g){ try { g.gain.setTargetAtTime(v, g.context.currentTime, 0.02); } catch (e) {} });
}

/* ---------------- effects level automation ---------------- */
function owners(){
  var L = lab(); if (!L) return [];
  var a = []; try { a = a.concat(L.getTracks() || []); } catch (e) {}
  try { a = a.concat(L.getAudioLayers() || []); } catch (e) {}
  return a;
}
function ownerName(o){ if (!o) return ''; if (o.name) return String(o.name); return String(o.inst || 'Layer') + (o.role ? ' (' + o.role + ')' : ''); }
function fxValueAt(pts, step){
  if (!pts || !pts.length) return null;
  if (step <= pts[0][0]) return pts[0][1];
  for (var i = 1; i < pts.length; i++) { if (step <= pts[i][0]) { var a = pts[i-1], b = pts[i]; return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (step - a[0]) / (b[0] - a[0]); } }
  return pts[pts.length - 1][1];
}
var fxBase = {}, fxActive = {};
function fxTick(){
  var L = lab(), d = SD(); if (!L || !d || !d.tapFor) return;
  var on = playing() || recording();
  var step = autoStep();
  owners().forEach(function(o){
    var nm = ownerName(o), pts = S.fx[nm];
    if (!pts || !pts.length) return;
    if (!on) {
      if (fxActive[nm] != null && fxBase[nm] != null) { try { var fx0 = L.fxOf(o); fx0.amt = fxBase[nm]; L.applyChainFxAmt && L.applyChainFxAmt(o); } catch (e) {} }
      delete fxActive[nm]; return;
    }
    try {
      var fx = L.fxOf(o); if (!fx) return;
      if (fxActive[nm] == null) fxBase[nm] = fx.amt;
      var v = fxValueAt(pts, step); if (v == null) return;
      fxActive[nm] = v;
      fx.amt = v;
      if (L.applyChainFxAmt) L.applyChainFxAmt(o);
    } catch (e) {}
  });
}

/* ---------------- panel ---------------- */
var panel = null;
function btn(label, fn, cls){ var b = document.createElement('button'); b.type = 'button'; b.className = 'ssa-btn' + (cls ? ' ' + cls : ''); b.textContent = label; b.addEventListener('click', fn); return b; }
function num(val, min, max, label, step){ var i = document.createElement('input'); i.type = 'number'; i.value = val; i.min = min; i.max = max; if (step) i.step = step; i.className = 'ssa-num'; i.setAttribute('aria-label', label); return i; }
function render(){
  if (!panel) return;
  var body = panel.querySelector('.ssa-body'); body.innerHTML = '';
  /* tempo */
  var t = document.createElement('section'); t.className = 'ssa-sec';
  t.innerHTML = '<h3>Tempo changes</h3><p class="ssa-hint">Add a new tempo at a bar. Playback and recording follow it, and the song returns to its starting tempo when it stops.</p>';
  var row = document.createElement('div'); row.className = 'ssa-row';
  var bar = num(5, 1, 999, 'Bar where the tempo changes'), bpm = num(Math.min(170, curTempo() + 20), 70, 170, 'New tempo in BPM');
  row.appendChild(document.createTextNode('At bar ')); row.appendChild(bar); row.appendChild(document.createTextNode(' tempo ')); row.appendChild(bpm);
  row.appendChild(btn('Add tempo change', function(){
    var b = Math.max(1, Math.round(+bar.value)), v = Math.max(70, Math.min(170, Math.round(+bpm.value)));
    if (baseTempo == null && !playing()) baseTempo = curTempo();
    S.tempo = S.tempo.filter(function(x){ return x.bar !== b; }); S.tempo.push({ bar: b, bpm: v }); S.tempo.sort(function(a, c){ return a.bar - c.bar; });
    appliedIdx = -2; save(); render();
  }));
  t.appendChild(row);
  var list = document.createElement('ul'); list.className = 'ssa-list'; list.id = 'ssaTempoList';
  var li0 = document.createElement('li'); li0.textContent = 'Bar 1 · ' + (baseTempo == null ? curTempo() : baseTempo) + ' BPM (starting tempo)'; list.appendChild(li0);
  S.tempo.forEach(function(x){ var li = document.createElement('li'); li.textContent = 'Bar ' + x.bar + ' · ' + x.bpm + ' BPM ';
    li.appendChild(btn('Remove', function(){ S.tempo = S.tempo.filter(function(y){ return y !== x; }); appliedIdx = -2; save(); render(); }, 'ssa-small')); list.appendChild(li); });
  t.appendChild(list); body.appendChild(t);

  /* recording level */
  var r = document.createElement('section'); r.className = 'ssa-sec';
  r.innerHTML = '<h3>Recording level automation</h3><p class="ssa-hint">Set the microphone recording level at chosen bars. The level glides between points while you record.</p>';
  var lab1 = document.createElement('label'); lab1.className = 'ssa-check';
  var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = S.recOn; cb.id = 'ssaRecOn';
  cb.addEventListener('change', function(){ S.recOn = cb.checked; save(); });
  lab1.appendChild(cb); lab1.appendChild(document.createTextNode(' Automate the recording level'));
  r.appendChild(lab1);
  var rr = document.createElement('div'); rr.className = 'ssa-row';
  var rb = num(1, 1, 999, 'Bar for the recording level'), rl = num(100, 0, 150, 'Recording level percent');
  rr.appendChild(document.createTextNode('At bar ')); rr.appendChild(rb); rr.appendChild(document.createTextNode(' level % ')); rr.appendChild(rl);
  rr.appendChild(btn('Add recording level point', function(){
    var st = (Math.max(1, Math.round(+rb.value)) - 1) * 16, v = Math.max(0, Math.min(150, +rl.value)) / 100;
    S.rec = S.rec.filter(function(p){ return p[0] !== st; }); S.rec.push([st, v]); S.rec.sort(function(a, b){ return a[0] - b[0]; });
    if (!S.recOn) S.recOn = true; save(); render();
  }));
  r.appendChild(rr);
  var rl2 = document.createElement('ul'); rl2.className = 'ssa-list'; rl2.id = 'ssaRecList';
  S.rec.forEach(function(p){ var li = document.createElement('li'); li.textContent = 'Bar ' + (Math.floor(p[0] / 16) + 1) + ' · ' + Math.round(p[1] * 100) + '% ';
    li.appendChild(btn('Remove', function(){ S.rec = S.rec.filter(function(q){ return q !== p; }); save(); render(); }, 'ssa-small')); rl2.appendChild(li); });
  r.appendChild(rl2); body.appendChild(r);

  /* effects level */
  var f = document.createElement('section'); f.className = 'ssa-sec';
  f.innerHTML = '<h3>Effects level automation</h3><p class="ssa-hint">Set a layer\'s effect amount at chosen bars. During playback the effect amount glides between points; the layer\'s own setting returns when playback stops.</p>';
  var fr = document.createElement('div'); fr.className = 'ssa-row';
  var sel = document.createElement('select'); sel.id = 'ssaFxLayer'; sel.className = 'ssa-num'; sel.setAttribute('aria-label', 'Layer for effects automation');
  owners().forEach(function(o){ var op = document.createElement('option'); op.value = ownerName(o); op.textContent = ownerName(o); sel.appendChild(op); });
  var fb = num(1, 1, 999, 'Bar for the effects level'), fl = num(50, 0, 100, 'Effects level percent');
  fr.appendChild(sel); fr.appendChild(document.createTextNode(' at bar ')); fr.appendChild(fb); fr.appendChild(document.createTextNode(' effect % ')); fr.appendChild(fl);
  fr.appendChild(btn('Add effects level point', function(){
    var nm = sel.value; if (!nm) return;
    var st = (Math.max(1, Math.round(+fb.value)) - 1) * 16, v = Math.max(0, Math.min(100, +fl.value)) / 100;
    var pts = S.fx[nm] || []; pts = pts.filter(function(p){ return p[0] !== st; }); pts.push([st, v]); pts.sort(function(a, b){ return a[0] - b[0]; }); S.fx[nm] = pts;
    save(); render();
  }));
  f.appendChild(fr);
  var fl2 = document.createElement('ul'); fl2.className = 'ssa-list'; fl2.id = 'ssaFxList';
  Object.keys(S.fx).forEach(function(nm){ (S.fx[nm] || []).forEach(function(p){ var li = document.createElement('li'); li.textContent = nm + ' · Bar ' + (Math.floor(p[0] / 16) + 1) + ' · ' + Math.round(p[1] * 100) + '% ';
    li.appendChild(btn('Remove', function(){ S.fx[nm] = S.fx[nm].filter(function(q){ return q !== p; }); if (!S.fx[nm].length) delete S.fx[nm]; save(); render(); }, 'ssa-small')); fl2.appendChild(li); }); });
  f.appendChild(fl2); body.appendChild(f);
  var live = document.createElement('p'); live.className = 'ssa-live'; live.id = 'ssaLive'; live.setAttribute('aria-live', 'polite'); body.appendChild(live);
}
function build(){
  if ($('ssaPanel')) { panel = $('ssaPanel'); return; }
  panel = document.createElement('div'); panel.id = 'ssaPanel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Tempo changes and automation');
  panel.innerHTML = '<div class="ssa-head"><strong>Tempo & Automation</strong><button type="button" class="ssa-btn ssa-close" aria-label="Close Tempo and Automation">✕</button></div><div class="ssa-body"></div>';
  panel.querySelector('.ssa-close').addEventListener('click', function(){ panel.hidden = true; });
  document.body.appendChild(panel);
  var top = document.querySelector('#sdTop, .sd-top, header') || document.body;
  var ob = btn('Tempo & Auto', function(){ panel.hidden = !panel.hidden; if (!panel.hidden) render(); });
  ob.id = 'ssaOpen';
  var anchor = [...document.querySelectorAll('button')].find(function(b){ return b.textContent.trim() === 'Album' && b.getBoundingClientRect().width; });
  if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(ob, anchor.nextSibling); else top.appendChild(ob);
  render();
}
function css(){
  var s = document.createElement('style'); s.id = 'ssaStyle';
  s.textContent = '#ssaOpen{min-height:44px;min-width:44px}'
    + '#ssaPanel{position:fixed;right:12px;top:64px;z-index:99980;width:min(94vw,460px);max-height:calc(100vh - 90px);overflow:auto;background:#0c1017;border:1.5px solid #C9A227;border-radius:16px;padding:12px;color:#e8eef4;font:14px/1.45 inherit;box-shadow:0 18px 50px rgba(0,0,0,.6)}'
    + '#ssaPanel .ssa-head{display:flex;justify-content:space-between;align-items:center;color:#C9A227;font-size:1.05rem}'
    + '#ssaPanel h3{margin:10px 0 4px;font-size:.98rem;color:#ffd968}#ssaPanel .ssa-hint{margin:0 0 6px;color:#9fb6bd;font-size:.84rem}'
    + '#ssaPanel .ssa-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}'
    + '.ssa-btn{min-height:44px;min-width:44px;padding:8px 12px;border-radius:10px;border:1.5px solid rgba(57,213,232,.5);background:#10131c;color:#f5eeda;font:inherit;cursor:pointer;touch-action:manipulation}'
    + '.ssa-small{min-height:44px;padding:4px 10px;font-size:.85rem}'
    + '.ssa-num{min-height:44px;min-width:64px;padding:6px 8px;border-radius:10px;border:1px solid rgba(57,213,232,.35);background:#080d1e;color:#eef4ff;font:inherit;font-size:16px}'
    + '#ssaPanel .ssa-list{list-style:none;margin:6px 0 0;padding:0}#ssaPanel .ssa-list li{display:flex;align-items:center;gap:8px;min-height:44px;border-bottom:1px solid rgba(255,255,255,.06)}'
    + '#ssaPanel .ssa-check{display:flex;align-items:center;gap:8px;min-height:44px}#ssaPanel .ssa-check input{width:28px;height:28px}'
    + '#ssaPanel .ssa-live{color:#9fb6bd;font-size:.84rem}';
  document.head.appendChild(s);
}
function liveText(){
  var e = $('ssaLive'); if (!e || !panel || panel.hidden) return;
  var st = autoStep();
  e.textContent = 'Now: bar ' + (Math.floor(st / 16) + 1) + ' · ' + curTempo() + ' BPM' + (recording() ? ' · recording' : playing() ? ' · playing' : '');
}
function boot(){
  css(); hookMic(); hookRecorders();
  var tries = 0; (function w(){ if (lab() && SD()) { build(); return; } if (++tries < 80) setTimeout(w, 250); })();
  setInterval(function(){ try { tempoTick(); micTick(); fxTick(); liveText(); } catch (e) {} }, 40);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
var SSA = window.sparkSongAutomationV1 = { version: '1.0.0', state: function(){ return JSON.parse(JSON.stringify(S)); }, baseTempo: function(){ return baseTempo; },
  recording: recording, songSecondsAtStep: songSecondsAtStep, recValueAt: recValueAt, micGains: function(){ return micGains.map(function(g){ return g.gain.value; }); } };
})();
