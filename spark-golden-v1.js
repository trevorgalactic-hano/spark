/* ================================================================
   SPARK GOLDEN ENGINE v1 (GLD-1) - Golden, the Synthesizer by Spark
   Spark Instruments & Sound (TNT), Dec 3, 2026. Trevor approved the
   plan: "build Golden Engine v1 now, starting with the license ledger."
   Every sound here is original synthesis made live in the browser:
   no samples, no recordings, no third-party audio. Every preset
   object carries a `license` field; see SOUND-LICENSE.md.

   Pure insertion. It uses only the engine's published doors on
   window.galaSparkLab: ac, chainDest, saveCustomVoice, armTrack,
   saveProj, renderTracks.
   - saveCustomVoice registers each preset NAME everywhere voices
     appear (play-voice select, bank grid, layer pickers, MIDI list).
     It also stores a single-oscillator fallback recipe, so a layer
     using a Golden preset plays, saves, and rides .jam even with no
     engine hook. The full patch rides in the same registry entry
     (the `golden` field in galaSparkCustomV1), so no new storage key.
   - Live panel playback runs the full v1 voice and is routed through
     lab.chainDest(owner) into the master chain (EQ, analyser, mix
     recorder), plus a per-context safety bus (trim + limiter).
   - OPTIONAL Hook B (see HANDOFF-MUSE.md) is one guarded line in
     playTone that hands Golden names to window.galaGoldenV1.voice,
     so sequenced layers and .WAV renders use the full v1 sound.
   ================================================================ */
(function(){
"use strict";
var lab = window.galaSparkLab || null;
if(!lab || !lab.saveCustomVoice || !lab.ac) return;
if(window.galaGoldenV1) return;

var VERSION = '1.0.0';
var AUTHOR = 'Trevor Galactic / Spark team (TNT)';
var CREATED = '2026-12-03';
function lic(id){ return {type:'original-synthesis', author:AUTHOR, created:CREATED, samples:'none', ledger:'SOUND-LICENSE.md#'+id}; }

/* ---------------- patch shape ----------------
   osc: {wave, oct (-2..2), detune (cents), level (0..1)}
   uni: {voices 1..4, spread cents}  sub: 0..1 (sine, one octave down)
   flt: {type lowpass|highpass|bandpass, cutoff Hz, q, env (octaves 0..5), a,d,s,r}
   amp: {a,d,s,r}  lfo: {rate Hz, depth 0..1, target off|pitch|filter|amp}
   gain: 0..1 ; fb: single-osc fallback for the engine's own voice    */
function P(o1,o2,uni,sub,flt,amp,lfo,gain){ return {o1:o1,o2:o2,uni:uni,sub:sub,flt:flt,amp:amp,lfo:lfo,gain:gain}; }
function O(w,oct,det,lvl){ return {wave:w,oct:oct,detune:det,level:lvl}; }
var PRESETS = [
 {name:'Golden Lead', id:'GLD1-01', fb:{wave:'sawtooth',a:0.006,d:0.55,s:0.35,fc:4200}, license:lic('GLD1-01'),
  patch:P(O('sawtooth',0,0,0.6),O('square',0,7,0.35),{voices:2,spread:10},0,{type:'lowpass',cutoff:2400,q:3,env:1.6,a:0.004,d:0.35,s:0.45,r:0.2},{a:0.006,d:0.5,s:0.55,r:0.18},{rate:5.5,depth:0.15,target:'pitch'},0.8)},
 {name:'Golden Pad', id:'GLD1-02', fb:{wave:'triangle',a:0.35,d:0.9,s:0.7,fc:1600}, license:lic('GLD1-02'),
  patch:P(O('sawtooth',0,-8,0.45),O('triangle',1,6,0.35),{voices:3,spread:18},0.15,{type:'lowpass',cutoff:1100,q:1.2,env:1.2,a:0.8,d:1.2,s:0.6,r:1.2},{a:0.45,d:1,s:0.8,r:1.1},{rate:0.25,depth:0.35,target:'filter'},0.7)},
 {name:'Golden Pluck', id:'GLD1-03', fb:{wave:'square',a:0.003,d:0.22,s:0,fc:2600}, license:lic('GLD1-03'),
  patch:P(O('square',0,0,0.55),O('sawtooth',1,4,0.3),{voices:1,spread:0},0,{type:'lowpass',cutoff:900,q:6,env:3.2,a:0.001,d:0.18,s:0,r:0.12},{a:0.002,d:0.28,s:0,r:0.12},{rate:0,depth:0,target:'off'},0.85)},
 {name:'Golden Bass', id:'GLD1-04', fb:{wave:'sawtooth',a:0.005,d:0.45,s:0.25,fc:700}, license:lic('GLD1-04'),
  patch:P(O('sawtooth',-1,0,0.6),O('square',-1,-5,0.35),{voices:1,spread:0},0.6,{type:'lowpass',cutoff:420,q:4,env:2.2,a:0.002,d:0.25,s:0.25,r:0.1},{a:0.004,d:0.4,s:0.6,r:0.1},{rate:0,depth:0,target:'off'},0.9)},
 {name:'Golden Bells', id:'GLD1-05', fb:{wave:'sine',a:0.002,d:1.4,s:0,fc:6400}, license:lic('GLD1-05'),
  patch:P(O('sine',0,0,0.6),O('sine',2,3,0.3),{voices:1,spread:0},0,{type:'lowpass',cutoff:5200,q:0.8,env:0.8,a:0.001,d:1,s:0.3,r:0.8},{a:0.002,d:1.5,s:0,r:0.9},{rate:4,depth:0.12,target:'amp'},0.75)},
 {name:'Golden Nebula Pad', id:'GLD1-06', fb:{wave:'sawtooth',a:0.9,d:1.2,s:0.75,fc:1300}, license:lic('GLD1-06'),
  patch:P(O('sawtooth',0,-12,0.4),O('sawtooth',0,12,0.4),{voices:4,spread:24},0.2,{type:'lowpass',cutoff:800,q:2.5,env:1.8,a:1.5,d:2,s:0.5,r:1.8},{a:1.1,d:1.5,s:0.85,r:1.8},{rate:0.18,depth:0.5,target:'filter'},0.6)},
 {name:'Golden Supernova Lead', id:'GLD1-07', fb:{wave:'sawtooth',a:0.01,d:0.4,s:0.6,fc:5200}, license:lic('GLD1-07'),
  patch:P(O('sawtooth',0,0,0.55),O('sawtooth',1,-9,0.4),{voices:3,spread:16},0.2,{type:'lowpass',cutoff:3200,q:5,env:1.4,a:0.01,d:0.4,s:0.6,r:0.25},{a:0.01,d:0.3,s:0.75,r:0.25},{rate:6,depth:0.25,target:'pitch'},0.75)},
 {name:'Golden Orbit Arp', id:'GLD1-08', fb:{wave:'square',a:0.002,d:0.16,s:0.05,fc:3000}, license:lic('GLD1-08'),
  patch:P(O('square',0,0,0.6),O('triangle',1,0,0.5),{voices:1,spread:0},0,{type:'bandpass',cutoff:1600,q:1.2,env:1.2,a:0.001,d:0.16,s:0.25,r:0.1},{a:0.002,d:0.2,s:0.2,r:0.1},{rate:7,depth:0.2,target:'filter'},1)},
 {name:'Golden Event Horizon Bass', id:'GLD1-09', fb:{wave:'square',a:0.004,d:0.6,s:0.5,fc:500}, license:lic('GLD1-09'),
  patch:P(O('square',-1,0,0.5),O('sawtooth',-2,6,0.4),{voices:2,spread:8},0.8,{type:'lowpass',cutoff:260,q:8,env:2.6,a:0.003,d:0.45,s:0.3,r:0.15},{a:0.004,d:0.6,s:0.7,r:0.15},{rate:0.5,depth:0.2,target:'filter'},0.85)},
 {name:'Golden Stardust Keys', id:'GLD1-10', fb:{wave:'triangle',a:0.003,d:0.8,s:0.15,fc:3400}, license:lic('GLD1-10'),
  patch:P(O('triangle',0,0,0.55),O('sine',1,2,0.35),{voices:2,spread:6},0.1,{type:'lowpass',cutoff:2600,q:1,env:1.2,a:0.002,d:0.7,s:0.25,r:0.4},{a:0.003,d:0.9,s:0.2,r:0.45},{rate:3.5,depth:0.15,target:'amp'},0.8)}
];
var REG = {};            /* name -> {patch, license, factory} */
PRESETS.forEach(function(p){ REG[p.name] = {patch:p.patch, license:p.license, factory:true, id:p.id}; });

function clone(o){ return JSON.parse(JSON.stringify(o)); }
function num(v, lo, hi, d){ v = +v; if(!isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); }
var WAVES = ['sine','triangle','sawtooth','square'], FTYPES = ['lowpass','highpass','bandpass'], LTGT = ['off','pitch','filter','amp'];
function sane(p){
  p = p || {}; var q = clone(p);
  function osc(o){ o = o || {}; return {wave:WAVES.indexOf(o.wave)>=0?o.wave:'sawtooth', oct:Math.round(num(o.oct,-2,2,0)), detune:num(o.detune,-100,100,0), level:num(o.level,0,1,0.5)}; }
  q.o1 = osc(q.o1); q.o2 = osc(q.o2);
  q.uni = {voices:Math.round(num(q.uni&&q.uni.voices,1,4,1)), spread:num(q.uni&&q.uni.spread,0,50,0)};
  q.sub = num(q.sub,0,1,0);
  var f = q.flt || {};
  q.flt = {type:FTYPES.indexOf(f.type)>=0?f.type:'lowpass', cutoff:num(f.cutoff,40,16000,2000), q:num(f.q,0.1,18,1), env:num(f.env,0,5,1), a:num(f.a,0.001,4,0.01), d:num(f.d,0.01,4,0.3), s:num(f.s,0,1,0.5), r:num(f.r,0.01,4,0.2)};
  var a = q.amp || {};
  q.amp = {a:num(a.a,0.001,4,0.01), d:num(a.d,0.01,4,0.3), s:num(a.s,0,1,0.6), r:num(a.r,0.01,4,0.2)};
  var l = q.lfo || {};
  q.lfo = {rate:num(l.rate,0,20,0), depth:num(l.depth,0,1,0), target:LTGT.indexOf(l.target)>=0?l.target:'off'};
  q.gain = num(q.gain,0,1,0.8);
  return q;
}

/* ---------------- safety bus + voice manager (per context) ---------------- */
var POLY = 12;                       /* polyphony cap per context */
var CTXS = (typeof WeakMap === 'function') ? new WeakMap() : null;
var stats = {voices:0, stolen:0, hookCalls:0, panelNotes:0};
function ctxState(ctx){
  var s = CTXS && CTXS.get(ctx);
  if(!s){ s = {active:[], buses:(typeof Map==='function')? new Map() : null}; if(CTXS) CTXS.set(ctx, s); }
  return s;
}
function busFor(ctx, dest){
  var s = ctxState(ctx), b = s.buses && s.buses.get(dest);
  if(b) return b;
  var trim = ctx.createGain(); trim.gain.value = 0.7;          /* headroom trim */
  var lim = ctx.createDynamicsCompressor();                     /* brick-ish limiter */
  lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
  /* the Web Audio compressor adds automatic makeup gain, so a soft-clip
     ceiling (0.95 * tanh) follows it: the bus output can never exceed -0.45 dBFS */
  var clip = ctx.createWaveShaper(), N = 2048, curve = new Float32Array(N);
  for(var i = 0; i < N; i++){ var x = (i / (N - 1)) * 2 - 1; curve[i] = 0.95 * Math.tanh(x * 1.6) / Math.tanh(1.6); }
  clip.curve = curve; clip.oversample = '2x';
  trim.connect(lim); lim.connect(clip); clip.connect(dest);
  b = {input:trim, limiter:lim, clip:clip};
  if(s.buses) s.buses.set(dest, b);
  return b;
}
function mf(m){ return 440 * Math.pow(2, (m - 69) / 12); }

/* voice(ctx, dest, nameOrPatch, midi, t, holdSeconds, vol) -> voice handle */
function voice(ctx, dest, which, midi, t, hold, vol){
  if(!ctx || !dest) return null;
  var reg = typeof which === 'string' ? REG[which] : null;
  var p = sane(reg ? reg.patch : which);
  t = Math.max(t || 0, ctx.currentTime); hold = Math.max(0.05, hold || 0.3); vol = vol == null ? 1 : vol;
  var st = ctxState(ctx);
  st.active = st.active.filter(function(v){ return v.end > t; });
  while(st.active.length >= POLY){ var old = st.active.shift(); old.kill(t); stats.stolen++; }
  var bus = busFor(ctx, dest);
  var f0 = mf(midi), A = p.amp, F = p.flt;
  var end = t + hold + A.r, stopAt = end + 0.05;
  var vca = ctx.createGain(), trem = ctx.createGain(), flt = ctx.createBiquadFilter(), nodes = [vca, trem, flt], oscs = [];
  trem.gain.value = 1;
  flt.type = F.type; flt.Q.value = F.q;
  /* filter envelope: cutoff -> cutoff*2^env, decay to sustain, release back to cutoff */
  var c0 = F.cutoff, cPk = Math.min(18000, c0 * Math.pow(2, F.env)), cS = c0 + (cPk - c0) * F.s;
  flt.frequency.setValueAtTime(c0, t);
  flt.frequency.linearRampToValueAtTime(cPk, t + F.a);
  flt.frequency.linearRampToValueAtTime(Math.max(c0, cS), t + F.a + F.d);
  flt.frequency.setValueAtTime(Math.max(c0, cS), Math.max(t + F.a + F.d, t + hold));
  flt.frequency.linearRampToValueAtTime(c0, t + hold + F.r);
  /* amp envelope */
  var peak = 0.32 * p.gain * vol, sus = Math.max(0.0002, peak * A.s);
  vca.gain.setValueAtTime(0.0001, t);
  vca.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + A.a);
  vca.gain.exponentialRampToValueAtTime(sus, t + A.a + A.d);
  vca.gain.setValueAtTime(sus, Math.max(t + A.a + A.d, t + hold));
  vca.gain.exponentialRampToValueAtTime(0.0001, end);
  flt.connect(vca); vca.connect(trem); trem.connect(bus.input);
  /* oscillators: 2 osc x unison + optional sub */
  var n = p.uni.voices, norm = 1 / Math.sqrt(n);
  [p.o1, p.o2].forEach(function(o){
    if(o.level <= 0) return;
    for(var u = 0; u < n; u++){
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.wave; osc.frequency.value = f0 * Math.pow(2, o.oct);
      osc.detune.value = o.detune + (n > 1 ? p.uni.spread * (u / (n - 1) - 0.5) * 2 : 0);
      g.gain.value = o.level * norm;
      osc.connect(g); g.connect(flt); oscs.push(osc); nodes.push(osc, g);
    }
  });
  if(p.sub > 0){ var so = ctx.createOscillator(), sg = ctx.createGain(); so.type = 'sine'; so.frequency.value = f0 / 2; sg.gain.value = p.sub * 0.6; so.connect(sg); sg.connect(flt); oscs.push(so); nodes.push(so, sg); }
  /* LFO */
  var L = p.lfo;
  if(L.target !== 'off' && L.rate > 0 && L.depth > 0){
    var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.type = 'sine'; lfo.frequency.value = L.rate;
    lfo.connect(lg); nodes.push(lfo, lg); oscs.push(lfo);
    if(L.target === 'pitch'){ lg.gain.value = L.depth * 50; oscs.forEach(function(o){ if(o !== lfo) lg.connect(o.detune); }); }
    else if(L.target === 'filter'){ lg.gain.value = L.depth * 1800; lg.connect(flt.detune); }
    else { trem.gain.value = 1 - L.depth * 0.5; lg.gain.value = L.depth * 0.5; lg.connect(trem.gain); }
  }
  oscs.forEach(function(o){ o.start(t); o.stop(stopAt); });
  var h = {start:t, end:end, nodes:nodes.length, kill:function(at){
    at = Math.max(at, ctx.currentTime);
    try{ vca.gain.cancelScheduledValues(at); vca.gain.setTargetAtTime(0.0001, at, 0.006); }catch(e){}
    oscs.forEach(function(o){ try{ o.stop(at + 0.04); }catch(e){} });
    h.end = at + 0.04;
  }};
  st.active.push(h); stats.voices++;
  return h;
}

/* ---------------- registration through the custom-voice door ---------------- */
function register(name, rec){
  REG[name] = rec;
  var fb = rec.fb || fallbackOf(rec.patch);
  lab.saveCustomVoice({name:name, wave:fb.wave, a:fb.a, d:fb.d, s:fb.s, fc:fb.fc, golden:{v:VERSION, patch:rec.patch}, license:rec.license});
}
function fallbackOf(p){ p = sane(p); var o = p.o1.level >= p.o2.level ? p.o1 : p.o2;
  return {wave:o.wave, a:p.amp.a, d:p.amp.d, s:p.amp.s, fc:Math.round(Math.min(16000, p.flt.cutoff * Math.pow(2, p.flt.env * 0.5)))}; }
PRESETS.forEach(function(p){ REG[p.name].fb = p.fb; register(p.name, REG[p.name]); });
/* user patches saved on this device earlier (same registry, read-only here) */
try{
  var saved = JSON.parse(localStorage.getItem('galaSparkCustomV1') || '[]');
  if(Array.isArray(saved)) saved.forEach(function(c){
    if(c && c.golden && c.golden.patch && !REG[c.name]) REG[c.name] = {patch:sane(c.golden.patch), license:c.license || null, factory:false};
  });
}catch(e){}

/* ---------------- live output owner (routes into master chain) ---------------- */
var OWNER = {id:'golden-v1-live'};
function liveDest(){ var ctx = lab.ac(); if(!ctx) return null; var d = lab.chainDest ? lab.chainDest(OWNER) : null; return d || ctx.destination; }

/* ---------------- panel ----------------
   Built on Spark Design's "Deep Space" system v0.2 (pending Trevor's
   approval): spark-shared.css (tokens + primitives) and the orbital
   knob from spark-shared.js. Both are loaded from the shared files
   themselves, never copied. They sit in the panel's own shadow root:
   the shared sheet carries global resets (* margin/padding, button,
   html/body) that must not touch the rest of the live page, so its
   :root token block is re-scoped to :host. The rest of the site keeps
   its styles, and the panel gets the exact design tokens. */
var SELF = document.currentScript || null;
var BASE = (SELF && SELF.getAttribute('data-shared-base')) || (SELF && SELF.src ? SELF.src.replace(/[^\/]*$/, '') : '/');
var PANEL_CSS = ''
+':host{display:block;margin:18px 0;color:var(--text);font-family:var(--font-ui)}'
+'.gld1{padding:18px;border-radius:var(--r-lg)}'
+'.gld1 .space-tint{position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(600px 260px at 12% 0%,var(--nebula-cyan),transparent 70%),radial-gradient(520px 260px at 100% 100%,var(--nebula-gold),transparent 70%),radial-gradient(520px 240px at 70% 0%,var(--nebula-violet),transparent 70%)}'
+'.gld1 > *{position:relative}'
+'.gld1 .brand .word{font-size:20px}'
+'.gld1 .gsub{color:var(--text-2);margin:8px 0 14px;font-size:14px;line-height:1.4}'
+'.gld1 .gpre{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}'
+'.gld1 button,.gld1 select,.gld1 input[type=text]{min-height:var(--touch);min-width:var(--touch);font-family:var(--font-ui);font-size:14px;font-weight:600;color:var(--text);background:var(--bg-3);border:1px solid var(--edge-soft);border-radius:var(--r-md);padding:0 12px}'
+'.gld1 select{padding:0 8px}'
+'.gld1 .gpbtn[aria-pressed=true]{background:linear-gradient(180deg,var(--gold-hi),var(--gold));color:var(--bg-0);border-color:var(--gold-hi);box-shadow:var(--glow-gold)}'
+'.gld1 button:hover{border-color:var(--edge-cyan)}'
+'.gld1 button:focus-visible,.gld1 select:focus-visible,.gld1 input:focus-visible,.gld1 .gknob:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}'
+'.gld1 .grow{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin-bottom:12px}'
+'.gld1 fieldset{border:0;margin:0;padding:10px 10px 8px}'
+'.gld1 legend{float:left;width:100%;margin-bottom:8px}'
+'.gld1 .gctl{clear:both;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-start}'
+'.gld1 .gk{display:flex;flex-direction:column;align-items:center;width:62px;font-size:11px;font-weight:600;color:var(--text-2);text-align:center;gap:2px}'
+'.gld1 .gknob{width:var(--touch);height:var(--touch);border-radius:50%;cursor:ns-resize;touch-action:none;display:flex;align-items:center;justify-content:center}'
+'.gld1 .gval{font-size:11px}'
+'.gld1 .gsel{display:flex;flex-direction:column;font-size:11px;font-weight:600;color:var(--text-2);gap:2px}'
+'.gld1 .gkeys{display:flex;gap:4px;flex-wrap:wrap;margin:10px 0}'
+'.gld1 .gkeys button{width:48px;height:72px;padding:0;background:linear-gradient(180deg,var(--text),#E6D9B8);color:var(--bg-0);border-color:var(--edge-gold);font-weight:700}'
+'.gld1 .gkeys button.blk{background:linear-gradient(180deg,var(--bg-4),var(--bg-1));color:var(--gold-hi);height:56px}'
+'.gld1 .gkeys button.lit{background:linear-gradient(180deg,var(--gold-hi),var(--gold));color:var(--bg-0);box-shadow:var(--glow-gold)}'
+'.gld1 .gfoot{display:flex;flex-wrap:wrap;gap:8px;align-items:center}'
+'.gld1 .gmsg{color:var(--text-2);font-size:14px;min-height:1.2em;margin:8px 0 0}'
+'.gld1 .glic{color:var(--text-3);font-size:12px;font-weight:600;margin-top:6px}'
+'.gld1 .gknob,.gld1 button{transition:box-shadow .2s ease,background .2s ease}'
+'@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}';

var shared = {css:null, knobSVG:null};
function loadShared(){
  function txt(u){ return fetch(u, {credentials:'same-origin'}).then(function(r){ if(!r.ok) throw new Error(u + ' ' + r.status); return r.text(); }); }
  return Promise.all([
    txt(BASE + 'spark-shared.css').then(function(c){ shared.css = c.replace(/:root\s*\{/g, ':host{'); }).catch(function(e){ shared.err = String(e); }),
    /* isolated scope: the shared file's top-level names (PROJECT, TRACKS, hash...) never become page globals */
    txt(BASE + 'spark-shared.js').then(function(j){ shared.knobSVG = (new Function(j + '\n;return typeof knobSVG==="function"?knobSVG:null;'))(); }).catch(function(e){ shared.err = String(e); })
  ]);
}
function knobArt(n, color, unipolar){
  if(shared.knobSVG) return shared.knobSVG(n, 44, color, unipolar);
  return '<svg width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="2"/></svg>'; /* design file missing: plain ring */
}

var cur = {name:PRESETS[0].name, patch:clone(PRESETS[0].patch)};
var host = null, root = null, msgEl = null, ctrls = [];
function el(tag, cls, txt){ var e = document.createElement(tag); if(cls) e.className = cls; if(txt != null) e.textContent = txt; return e; }
function say(t){ if(msgEl) msgEl.textContent = t; }
function get(path){ var o = cur.patch, ps = path.split('.'); for(var i = 0; i < ps.length; i++) o = o[ps[i]]; return o; }
function set(path, v){ var o = cur.patch, ps = path.split('.'); for(var i = 0; i < ps.length - 1; i++) o = o[ps[i]]; o[ps[ps.length - 1]] = v; }

/* orbital knob control: Design's knobSVG art + slider semantics, keyboard and drag */
function knob(label, path, min, max, step, fmt, opt){
  opt = opt || {};
  var w = el('div', 'gk'), k = el('div', 'gknob'), val = el('div', 'gval hud-read');
  var color = opt.color || '#22D3EE', bip = !!opt.bipolar, log = !!opt.log;
  k.tabIndex = 0; k.setAttribute('role', 'slider'); k.setAttribute('aria-label', label);
  k.setAttribute('aria-valuemin', min); k.setAttribute('aria-valuemax', max);
  function toN(v){ return log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min); }
  function fromN(n){ n = Math.max(0, Math.min(1, n)); var v = log ? min * Math.pow(max / min, n) : min + n * (max - min); return step ? Math.round(v / step) * step : v; }
  function show(){ var v = get(path), n = toN(v); k.innerHTML = knobArt(bip ? n * 2 - 1 : n, color, !bip); val.textContent = fmt(v); k.setAttribute('aria-valuenow', +(+v).toFixed(4)); k.setAttribute('aria-valuetext', fmt(v)); }
  function put(v){ set(path, Math.max(min, Math.min(max, v))); show(); }
  k.addEventListener('keydown', function(e){
    var n = toN(get(path)), d = e.shiftKey ? 0.1 : 0.02, h = true;
    if(e.key === 'ArrowUp' || e.key === 'ArrowRight') put(fromN(n + d));
    else if(e.key === 'ArrowDown' || e.key === 'ArrowLeft') put(fromN(n - d));
    else if(e.key === 'PageUp') put(fromN(n + 0.1)); else if(e.key === 'PageDown') put(fromN(n - 0.1));
    else if(e.key === 'Home') put(min); else if(e.key === 'End') put(max); else h = false;
    if(h) e.preventDefault();
  });
  var y0 = 0, n0 = 0, dragging = false;
  k.addEventListener('pointerdown', function(e){ dragging = true; y0 = e.clientY; n0 = toN(get(path)); try{ k.setPointerCapture(e.pointerId); }catch(x){} k.focus(); e.preventDefault(); });
  k.addEventListener('pointermove', function(e){ if(dragging) put(fromN(n0 + (y0 - e.clientY) / 160)); });
  k.addEventListener('pointerup', function(){ dragging = false; });
  k.addEventListener('pointercancel', function(){ dragging = false; });
  w.appendChild(k); w.appendChild(el('div', null, label)); w.appendChild(val);
  ctrls.push(show); return w;
}
function select(label, path, opts){
  var w = el('label', 'gsel'), s = el('select'); w.appendChild(el('span', null, label));
  opts.forEach(function(o){ var op = el('option', null, o); op.value = o; s.appendChild(op); });
  s.addEventListener('change', function(){ set(path, isNaN(+s.value) ? s.value : +s.value); });
  w.appendChild(s); ctrls.push(function(){ s.value = String(get(path)); }); return w;
}
function group(title, kids){ var f = el('fieldset', 'glass'), lg = el('legend', 'hud-label', title), c = el('div', 'gctl'); f.appendChild(lg); kids.forEach(function(k){ c.appendChild(k); }); f.appendChild(c); return f; }
function pct(v){ return Math.round(v * 100) + '%'; }
function sec(v){ return v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s'; }
function hz(v){ return v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz'; }
function cents(v){ return Math.round(v) + ' ct'; }
function refresh(){ ctrls.forEach(function(f){ f(); }); }

var preBtns = [];
function loadPreset(name){
  var r = REG[name]; if(!r) return;
  cur = {name:name, patch:sane(r.patch)}; refresh();
  preBtns.forEach(function(b){ b.setAttribute('aria-pressed', b.getAttribute('data-gld') === name ? 'true' : 'false'); });
  var lic = root && root.querySelector('.glic');
  if(lic) lic.textContent = 'License: ' + (r.license ? r.license.type + ' · ' + r.license.author + (r.id ? ' · ledger ' + r.id : '') : 'original synthesis made on this device');
}
function playNote(m){
  var ctx = lab.ac(); if(!ctx) return;
  voice(ctx, liveDest(), cur.patch, m, ctx.currentTime + 0.005, 0.45, 0.9); stats.panelNotes++;
}
function addPresetButton(pre, name, onClick){
  var b = el('button', 'gpbtn', name.replace(/^Golden (✦ )?/, '')); b.type = 'button'; b.setAttribute('data-gld', name); b.setAttribute('aria-pressed', 'false'); b.title = name;
  b.addEventListener('click', onClick); preBtns.push(b); pre.appendChild(b); return b;
}
function pickPreset(name){
  if(!lab.ac()) return;
  loadPreset(name);
  var pv = document.getElementById('playVoice'); if(pv) pv.value = name;
  var armed = lab.armTrack ? lab.armTrack() : null;
  if(armed && armed.role !== 'drums'){ armed.inst = name; if(lab.saveProj) lab.saveProj(); if(lab.renderTracks) lab.renderTracks(); say(name + ' is now on your armed layer, and it saves with your project and .jam.'); }
  else say(name + ' loaded. Play the keys below, or arm a layer and tap again to put it on that layer.');
  playNote(60);
}

function build(){
  if(document.getElementById('gld1Panel')) return;
  var anchor = document.querySelector('.sp180-golden') || document.getElementById('bankGrid');
  if(!anchor || !anchor.parentNode) return;
  host = el('section'); host.id = 'gld1Panel'; host.setAttribute('aria-label', 'Golden Engine v1 synthesizer');
  var sr = host.attachShadow ? host.attachShadow({mode:'open'}) : host;
  var st = el('style'); st.id = 'galaGoldenV1Style'; st.textContent = (shared.css || '') + '\n' + PANEL_CSS; sr.appendChild(st);
  root = el('div', 'gld1 glass edge-gold hud-brackets'); root.appendChild(el('div', 'space-tint'));
  var brand = el('div', 'brand'), gala = el('span', 'gala', 'GALA♾️ · SPARK'), word = el('span', 'word', 'GOLDEN ENGINE v1');
  brand.appendChild(gala); brand.appendChild(word); root.appendChild(brand);
  root.appendChild(el('p', 'gsub', 'The Synthesizer by Spark. Two oscillators, unison, sub, a filter with its own envelope, an LFO and a 12-voice safety limit. Pick a preset, shape it, play the keys. Every sound is made live in your browser.'));
  var pre = el('div', 'gpre'); pre.setAttribute('role', 'group'); pre.setAttribute('aria-label', 'Golden presets');
  Object.keys(REG).forEach(function(name){ addPresetButton(pre, name, function(){ pickPreset(name); }); });
  root.appendChild(pre);
  var row = el('div', 'grow'), G = '#D4AF37', C = '#22D3EE';
  row.appendChild(group('Osc 1', [select('Wave', 'o1.wave', WAVES), select('Octave', 'o1.oct', ['-2','-1','0','1','2']), knob('Detune', 'o1.detune', -100, 100, 1, cents, {bipolar:true}), knob('Level', 'o1.level', 0, 1, 0.01, pct)]));
  row.appendChild(group('Osc 2', [select('Wave', 'o2.wave', WAVES), select('Octave', 'o2.oct', ['-2','-1','0','1','2']), knob('Detune', 'o2.detune', -100, 100, 1, cents, {bipolar:true}), knob('Level', 'o2.level', 0, 1, 0.01, pct)]));
  row.appendChild(group('Unison · Sub', [select('Voices', 'uni.voices', ['1','2','3','4']), knob('Spread', 'uni.spread', 0, 50, 1, cents), knob('Sub', 'sub', 0, 1, 0.01, pct)]));
  row.appendChild(group('Filter', [select('Type', 'flt.type', FTYPES), knob('Cutoff', 'flt.cutoff', 40, 16000, 0, hz, {log:true, color:G}), knob('Resonance', 'flt.q', 0.1, 18, 0.1, function(v){ return v.toFixed(1); }, {color:G}), knob('Env amt', 'flt.env', 0, 5, 0.1, function(v){ return v.toFixed(1) + ' oct'; }, {color:G})]));
  row.appendChild(group('Filter envelope', [knob('Attack', 'flt.a', 0.001, 4, 0, sec, {log:true, color:G}), knob('Decay', 'flt.d', 0.01, 4, 0, sec, {log:true, color:G}), knob('Sustain', 'flt.s', 0, 1, 0.01, pct, {color:G}), knob('Release', 'flt.r', 0.01, 4, 0, sec, {log:true, color:G})]));
  row.appendChild(group('Amp envelope', [knob('Attack', 'amp.a', 0.001, 4, 0, sec, {log:true}), knob('Decay', 'amp.d', 0.01, 4, 0, sec, {log:true}), knob('Sustain', 'amp.s', 0, 1, 0.01, pct), knob('Release', 'amp.r', 0.01, 4, 0, sec, {log:true})]));
  row.appendChild(group('LFO', [select('Target', 'lfo.target', LTGT), knob('Rate', 'lfo.rate', 0, 20, 0.05, function(v){ return v.toFixed(2) + ' Hz'; }, {color:'#A78BFA'}), knob('Depth', 'lfo.depth', 0, 1, 0.01, pct, {color:'#A78BFA'})]));
  row.appendChild(group('Output', [knob('Volume', 'gain', 0, 1, 0.01, pct, {color:G})]));
  root.appendChild(row);
  var keys = el('div', 'gkeys'); keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', 'Golden keyboard, C4 to C5');
  ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B','C'].forEach(function(nm, i){
    var b = el('button', nm.length > 1 ? 'blk' : '', nm); b.type = 'button'; b.setAttribute('aria-label', 'Play ' + nm + (i === 12 ? '5' : '4'));
    b.addEventListener('pointerdown', function(e){ e.preventDefault(); playNote(60 + i); b.classList.add('lit'); setTimeout(function(){ b.classList.remove('lit'); }, 160); });
    b.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); playNote(60 + i); } });
    keys.appendChild(b);
  });
  root.appendChild(keys);
  var foot = el('div', 'gfoot'), nm = el('input'); nm.type = 'text'; nm.id = 'gld1Name'; nm.value = 'My Golden Sound'; nm.setAttribute('aria-label', 'Name your Golden sound'); nm.maxLength = 40;
  var save = el('button', null, '💾 SAVE MY GOLDEN SOUND'); save.type = 'button'; save.id = 'gld1Save';
  save.addEventListener('click', function(){
    var n = 'Golden ✦ ' + (nm.value || 'My Sound').replace(/[^\w \-'.]/g, '').trim().slice(0, 40);
    if(REG[n] && REG[n].factory){ say('That name belongs to a factory preset. Pick another name.'); return; }
    register(n, {patch:sane(cur.patch), license:{type:'original-synthesis', author:'User, made on this device with Golden Engine v1', created:new Date().toISOString().slice(0, 10), samples:'none'}, factory:false});
    if(!preBtns.some(function(b){ return b.getAttribute('data-gld') === n; })) addPresetButton(pre, n, function(){ pickPreset(n); });
    loadPreset(n); say('Saved "' + n + '". It is in every voice list now and saves on this device.');
  });
  var reset = el('button', null, '⟲ RESET PRESET'); reset.type = 'button';
  reset.addEventListener('click', function(){ loadPreset(cur.name); say('Back to ' + cur.name + '.'); });
  foot.appendChild(nm); foot.appendChild(save); foot.appendChild(reset); root.appendChild(foot);
  msgEl = el('p', 'gmsg'); msgEl.setAttribute('aria-live', 'polite'); root.appendChild(msgEl);
  root.appendChild(el('p', 'glic', ''));
  sr.appendChild(root);
  if(anchor.classList && anchor.classList.contains('sp180-golden')) anchor.parentNode.insertBefore(host, anchor.nextSibling);
  else anchor.parentNode.insertBefore(host, anchor);
  loadPreset(cur.name);
}
var READY = loadShared().then(build, build).then(function(){ return {panel:!!document.getElementById('gld1Panel'), sharedCss:!!shared.css, sharedKnob:!!shared.knobSVG, sharedError:shared.err || null, base:BASE}; });


/* ---- import-rights note, next to "GRAB A VOICE MEMO" (SPK-158, m4a/mp3/wav) ----
   Trevor, Dec 3, 2026, 7:22 AM CT, exact wording. Additive: the rung inserts
   a matching .sp-hint beside the existing control. It does not edit the
   editor-first script. */
var IMPORT_NOTE = 'Only bring in audio you made or have the rights to use. It stays on this device.';
function mountImportNote(){
  if(document.getElementById('gld1ImportNote')) return true;
  var btn = document.getElementById('efMemoBtn');
  if(!btn) return false;
  var note = document.createElement('p');
  note.className = 'sp-hint';
  note.id = 'gld1ImportNote';
  note.textContent = IMPORT_NOTE;
  var row = btn.parentNode;
  if(row && row.parentNode) row.parentNode.insertBefore(note, row.nextSibling);
  else btn.parentNode.insertBefore(note, btn.nextSibling);
  return true;
}
if(!mountImportNote() && typeof MutationObserver === 'function'){
  var mo = new MutationObserver(function(){ if(mountImportNote()) mo.disconnect(); });
  mo.observe(document.documentElement, {childList:true, subtree:true});
}

window.galaGoldenV1 = {
  version: VERSION,
  ready: READY,
  importNote: IMPORT_NOTE,
  presets: function(){ return PRESETS.map(function(p){ return {name:p.name, id:p.id, license:clone(p.license)}; }); },
  names: function(){ return Object.keys(REG); },
  owns: function(name){ return !!REG[name]; },
  patchOf: function(name){ return REG[name] ? clone(REG[name].patch) : null; },
  /* Hook B entry point: called from playTone with the engine's own ctx/dest */
  hook: function(ctx, dest, name, midi, t, hold, vol){ stats.hookCalls++; return voice(ctx, dest, name, midi, t, hold, vol); },
  voice: voice,
  activeVoices: function(ctx){ ctx = ctx || lab.ac(); if(!ctx) return 0; var s = ctxState(ctx), now = ctx.currentTime; return s.active.filter(function(v){ return v.end > now; }).length; },
  polyphony: POLY,
  stats: function(){ return clone(stats); }
};
})();
