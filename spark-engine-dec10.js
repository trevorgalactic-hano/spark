/* ================================================================
   SPARK ENGINE DEC10 v1.3.0 · Dec 10, 2026 · Trevor's order (Spark engine upgrade for spark.trevorgalactic.com)
   Additive rung, loads after the Spark Engine v1 integration and the Dec 7 rungs. Same-origin, no network use.
   1. RECORDING: browser voice processing (echo cancellation, noise suppression, auto gain) is turned off for every
      microphone request (classic engine too; Engine v1 already asked for raw audio). Engine v1 takes start exactly on a
      bar line of the running transport (sample-accurate, through the recorder's own startTime), and the round-trip
      latency is compensated: a loopback calibration or a manual value if the musician set one, otherwise the browser's
      own reported output + input latency (shown as "estimated"). A small Latency panel sits under the record button.
   2. TAKE AUTOSAVE (built, switched OFF in this drop until crash recovery is tested — JOURNAL_ON): while an Engine v1 take records, its raw 32-bit float audio is written to this device's IndexedDB
      ('sparkTakeJournalV1') about once a second. After a reload or a crash, an unfinished take is rebuilt and put back
      on the take list as "Recovered take", then handed to Safe Takes. Finished takes are kept by Safe Takes as before.
   3. WAV FORMAT: 16-bit / 24-bit / 32-bit float control next to both .WAV export buttons (setting 'sparkWavBitsV1',
      default 24-bit). The Dec 7 rung v1.3.0 uses it after Spark Master and the true-peak limiter. The last Engine v1
      float render is kept for that pipeline so a 24-bit or float file is never made from 16-bit samples.
   4. iPHONE / SAFARI AUDIO: the AudioContext is resumed and unlocked (one silent sample) on the first tap or key;
      the audio session is set to "playback" where the browser supports navigator.audioSession, so the ring/silent
      switch does not mute Spark ("play-and-record" while the mic is open); after a system interruption or a trip to
      the background the context is resumed when the page is visible again, and if the system needs a tap, a 44 px
      "Tap to resume sound" button appears.
   5. ENGINE FALLBACK: if Engine v1 cannot start here (files missing, clock or recorder worklet failed), that is
      remembered on this device ('spark.engine.fallback') so the next visit opens the classic engine, and the
      integration's own per-action fallbacks keep this visit working. ?engine=v1 tries v1 again.
   6. COUNT-IN DOWNBEAT (v1.1.0, measured fix): with Engine v1 the transport pack's count-in ran on its own clock and the
      song then started on a fresh clock "now", so the first note landed one 16th (156.25 ms at 96 BPM) after the bar.
      Now the count-in hands over 150 ms early and Engine v1's transport starts exactly on the count-in's downbeat.
   7. ONE PROJECT FORMAT (v1.2.0): sparkEngineDec10.project is the page adapter for SparkEngineV1.project
      (/spark-engine-v1/spark-project.js, no DOM): capture() / saveLocal() / exportFile() / downloadFile() / openFile().
      A song saved on a phone opens on a desktop (and back) from one .sparkproject file; take audio stays 32-bit float.
      Opening first autosaves the current song as a project on this device, so nothing is lost.
   8. EXPORT PROGRESS + SPEED (v1.3.0, r2): a full production .WAV was slow, not hung (measured ~7 min for a 100 s song,
      ~97% of it inside one offline render, because every note of the song was built into the offline graph before rendering).
      Engine v1 exports now build notes just in time while the same single offline render runs (OfflineAudioContext.suspend
      windows), and every .WAV export shows its stage and percent with a 44 px Cancel, and ends with a clear message.
   Everything runs on this device. Nothing is collected, tracked, uploaded or shared. Controls are 44 px; nothing animates.
   ================================================================ */
(function(){
'use strict';
if (window.sparkEngineDec10) return;
var D = window.sparkEngineDec10 = { version: '1.3.0', revisions: ['1.0.0', '1.1.0', '1.2.0', '1.3.0'], date: 'Dec 10, 2026', order: "Trevor's order", errors: [], log: [] };
function oops(w, e){ D.errors.push(w + ': ' + (e && e.message || e)); }
function note(w){ D.log.push({ t: Math.round(performance.now()), w: w }); if (D.log.length > 200) D.log.shift(); }
function $(id){ return document.getElementById(id); }
function lab(){ return window.galaSparkLab || null; }
function choice(){ return window.sparkEngineChoiceV1 || { engine: 'classic', reason: 'selector not loaded' }; }
function integ(){ return window.galaSparkEngineV1Integration || null; }
function ctxNow(){
  try{ var B = window.galaSparkEngineBridge; var c = B && B.context && B.context(); if (c) return c; }catch(e){}
  try{ var L = lab(); return L && L.ac ? L.ac() : null; }catch(e){ return null; }
}
var LS = null; try{ LS = window.localStorage; }catch(e){}

/* ---------------- style (44 px targets, no motion) ---------------- */
(function(){
  var st = document.createElement('style'); st.id = 'sparkEngineDec10Style';
  st.textContent = '.d10-fmt{display:inline-flex;align-items:center;gap:6px;margin:4px 6px;font-size:14px;min-height:44px}' +
    '.d10-fmt select,.d10-lat select,.d10-lat input{min-height:44px;min-width:44px;font-size:15px;padding:0 8px;border-radius:8px}' +
    '.d10-lat{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:6px 0;font-size:14px}' +
    '.d10-lat button,.d10-resume{min-height:44px;min-width:44px;padding:0 14px;font-size:15px;border-radius:10px;cursor:pointer}' +
    '.d10-lat input{width:88px}' +
    '.d10-resume{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;background:#C9A227;color:#0c0f13;border:0;font-weight:700}' +
    '#d11Exp{position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:99998;width:min(92vw,520px);background:#11161d;color:#f3f1ea;border:1px solid #C9A227;border-radius:12px;padding:10px 12px;font-size:15px;box-shadow:0 6px 24px rgba(0,0,0,.5)}' +
    '#d11Exp[hidden]{display:none}#d11Exp .d11-row{display:flex;align-items:center;gap:10px;justify-content:space-between}' +
    '#d11Cancel{min-height:44px;min-width:88px;font-size:15px;border-radius:10px;border:1px solid #C9A227;background:transparent;color:#f3f1ea;cursor:pointer}' +
    '#d11Exp .d11-bar{height:6px;background:#2a313b;border-radius:3px;margin-top:8px;overflow:hidden}#d11Bar{display:block;height:100%;width:0;background:#C9A227;transition:width .3s linear}' +
    '@media (prefers-reduced-motion: reduce){.d10-fmt *,.d10-lat *,.d10-resume,#d11Bar{transition:none!important;animation:none!important}}';
  (document.head || document.documentElement).appendChild(st);
})();

/* ---------------- 1a. raw microphone for every capture (both engines) ---------------- */
(function(){
  var md = navigator.mediaDevices; if (!md || typeof md.getUserMedia !== 'function' || md.__d10Raw) return;
  var orig = md.getUserMedia.bind(md);
  md.getUserMedia = function(c){
    try{
      if (c && c.audio){
        var a = (c.audio === true) ? {} : Object.assign({}, c.audio);
        ['echoCancellation', 'noiseSuppression', 'autoGainControl'].forEach(function(k){ if (!(k in a)) a[k] = false; });
        if (!('latency' in a)) a.latency = { ideal: 0 };
        c = Object.assign({}, c, { audio: a });
        D.lastMicConstraints = a;
      }
    }catch(e){}
    return orig(c).then(function(s){
      try{ var t = s.getAudioTracks()[0]; if (t && t.getSettings){ var g = t.getSettings(); D.lastMicSettings = { echoCancellation: g.echoCancellation, noiseSuppression: g.noiseSuppression, autoGainControl: g.autoGainControl, latency: g.latency, sampleRate: g.sampleRate, channelCount: g.channelCount }; } }catch(e){}
      return s;
    });
  };
  md.__d10Raw = true;
})();

/* ---------------- 4. iPhone / Safari audio unlock, session, interruptions ---------------- */
var A = D.audio = { unlocked: false, resumes: 0, interruptions: 0, states: [], session: null, needTap: false };
function setSession(type){ try{ if (navigator.audioSession && navigator.audioSession.type !== type){ navigator.audioSession.type = type; } A.session = navigator.audioSession ? navigator.audioSession.type : 'not supported'; }catch(e){ A.session = 'error: ' + (e && e.message); } }
var watched = null, runningBeforeHide = false;
function watch(c){
  if (!c || watched === c) return; watched = c;
  try{ c.addEventListener('statechange', function(){
    A.states.push({ t: Math.round(performance.now()), s: c.state, hidden: document.hidden }); if (A.states.length > 50) A.states.shift();
    if (c.state === 'interrupted'){ A.interruptions++; }
    if ((c.state === 'interrupted' || c.state === 'suspended') && !document.hidden && A.wasRunning && !A.ourSuspend){ tryResume('statechange'); }
    if (c.state === 'running'){ A.wasRunning = true; hideTap(); }
  }); }catch(e){}
}
function unlock(){
  var c = ctxNow(); if (!c) return;
  watch(c);
  if (!A.sessionSet){ A.sessionSet = true; setSession(D.micOpen ? 'play-and-record' : 'playback'); }
  if (c.state !== 'running'){ try{ c.resume().then(function(){ A.resumes++; hideTap(); }, function(){}); }catch(e){} }
  if (!A.unlocked){ try{ var b = c.createBuffer(1, 1, c.sampleRate), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); A.unlocked = true; }catch(e){ oops('unlock', e); } }
}
['pointerdown', 'touchend', 'mousedown', 'keydown'].forEach(function(ev){ document.addEventListener(ev, function(){ unlock(); if (A.needTap) tryResume('gesture'); }, { capture: true, passive: true }); });
var tapBtn = null;
function showTap(){
  A.needTap = true; if (tapBtn) return;
  tapBtn = document.createElement('button'); tapBtn.type = 'button'; tapBtn.className = 'd10-resume'; tapBtn.id = 'd10Resume';
  tapBtn.textContent = '\ud83d\udd0a Tap to resume sound'; tapBtn.setAttribute('aria-live', 'polite');
  tapBtn.addEventListener('click', function(){ tryResume('button'); });
  document.body.appendChild(tapBtn);
}
function hideTap(){ A.needTap = false; if (tapBtn){ tapBtn.remove(); tapBtn = null; } }
function tryResume(why){
  var c = ctxNow(); if (!c || c.state === 'running' || c.state === 'closed'){ if (c && c.state === 'running') hideTap(); return; }
  var p; try{ p = c.resume(); }catch(e){ p = Promise.reject(e); }
  Promise.resolve(p).then(function(){ setTimeout(function(){ if (c.state === 'running'){ A.resumes++; note('resumed (' + why + ')'); hideTap(); } else showTap(); }, 120); }, function(){ showTap(); });
}
D.tryResume = tryResume;
document.addEventListener('visibilitychange', function(){
  var c = ctxNow(); if (!c) return;
  if (document.hidden){ runningBeforeHide = (c.state === 'running'); return; }
  if (runningBeforeHide || A.wasRunning) tryResume('visible');
});
window.addEventListener('pageshow', function(e){ if (e.persisted) tryResume('pageshow'); });
window.addEventListener('focus', function(){ if (A.wasRunning) tryResume('focus'); });

/* ---------------- 3. WAV format control + Engine v1 float render stash ---------------- */
D.wavBits = function(){ var b = 24; try{ b = +(LS && LS.getItem('sparkWavBitsV1')) || 24; }catch(e){} return (b === 16 || b === 32) ? b : 24; };
D.setWavBits = function(b){ b = (+b === 16 || +b === 32) ? +b : 24; try{ LS && LS.setItem('sparkWavBitsV1', String(b)); }catch(e){} syncFmt(); return b; };
function syncFmt(){ document.querySelectorAll('select.d10-fmt-sel').forEach(function(s){ s.value = String(D.wavBits()); }); }
function addFmt(btnId){
  var b = $(btnId); if (!b || $(btnId + 'D10Fmt')) return;
  var l = document.createElement('label'); l.className = 'd10-fmt'; l.id = btnId + 'D10Fmt';
  l.innerHTML = '<span>WAV</span><select class="d10-fmt-sel" aria-label="WAV format for this export"><option value="16">16-bit</option><option value="24">24-bit</option><option value="32">32-bit float</option></select>';
  b.insertAdjacentElement('afterend', l);
  l.querySelector('select').addEventListener('change', function(e){ D.setWavBits(e.target.value); });
}
var lastV1 = null;
(function(){
  var E = window.SparkEngineV1; if (!E || typeof E.renderOffline !== 'function' || E.__d10Stash) return;
  var orig = E.renderOffline;
  E.renderOffline = function(){ return Promise.resolve(orig.apply(this, arguments)).then(function(r){ try{ if (r && r.buffer) lastV1 = { buffer: r.buffer, at: Date.now() }; }catch(e){} return r; }); };
  E.__d10Stash = true;
})();
D.lastV1Render = function(){ return (lastV1 && Date.now() - lastV1.at < 180000) ? lastV1 : null; };

/* ---------------- 5. Engine v1 start failures -> remember the fallback ---------------- */
function recordFallback(reason){
  if (choice().engine !== 'v1' || D.fallbackRecorded) return;
  D.fallbackRecorded = reason;
  try{ LS && LS.setItem('spark.engine.fallback', JSON.stringify({ reason: String(reason).slice(0, 160), at: new Date().toISOString() })); }catch(e){}
  note('fallback recorded: ' + reason);
  try{ var m = $('micMsg') || $('recMsg'); if (m) m.textContent = 'Spark Engine v1 could not start on this device (' + reason + '). This visit keeps working on the classic paths; the next visit opens the classic engine. Add ?engine=v1 to try v1 again.'; }catch(e){}
}
D.recordFallback = recordFallback;
var fbPoll = 0, fbTimer = setInterval(function(){
  var I = integ(); fbPoll++;
  if (I && I.flag && /missing|failed|unavailable/i.test(I.reason || '')) { recordFallback(I.reason); clearInterval(fbTimer); }
  if (fbPoll > 90) clearInterval(fbTimer);
}, 2000);

/* ---------------- 1b/2. Engine v1 recorder: bar-aligned start, latency, journal ---------------- */
var R = D.rec = { takes: 0, aligned: 0, lastAlign: null, offsetSource: null, journal: { writes: 0, bytes: 0, recovered: 0, errors: 0 } };
function barAlignedStart(c){
  var I = integ(), k = I && I.clock; if (!k || !k.playing || !c) return undefined;
  try{
    var bpb = (k.meter && k.meter.beatsPerBar) || 4, pos = k.position, now = c.currentTime, lp = k.loop, beat;
    beat = Math.ceil((pos - 1e-6) / bpb) * bpb; if (beat < pos - 1e-6) beat += bpb;
    if (lp && beat >= lp.end - 1e-9) beat = lp.start;
    var t = k.beatsToTime(beat);
    if (!(t > now + 0.03)){ beat += bpb; if (lp && beat >= lp.end - 1e-9) beat = lp.start; t = k.beatsToTime(beat); if (!(t > now + 0.03)) t += (60 / k.bpm) * bpb; }
    R.lastAlign = { beat: beat, time: t, leadMs: Math.round((t - now) * 1000), mode: I.mode || null };
    return t;
  }catch(e){ oops('align', e); return undefined; }
}
D.barAlignedStart = barAlignedStart;
function estimateOffset(rec){
  var c = rec.ctx, out = 0, inp = 0;
  try{ out = (+c.outputLatency || 0) || (+c.baseLatency || 0); }catch(e){}
  try{ var t = rec._stream && rec._stream.getAudioTracks()[0], g = t && t.getSettings ? t.getSettings() : {}; if (+g.latency > 0) inp = +g.latency; }catch(e){}
  return { seconds: out + inp, ms: (out + inp) * 1000, outputMs: out * 1000, inputMs: inp * 1000 };
}
D.estimateOffset = estimateOffset;
/* --- journal (IndexedDB) --- */
/* Frozen OFF for the Dec 10 drop: crash recovery (restoreJournal) is not tested yet. Writes were measured (0 errors); see NOTES 'Next'. */
var JOURNAL_ON = false; D.journalOn = JOURNAL_ON;
var JDB = 'sparkTakeJournalV1';
function jOpen(){ return new Promise(function(res, rej){ if (!window.indexedDB){ rej(new Error('no IndexedDB')); return; }
  var r = indexedDB.open(JDB, 1);
  r.onupgradeneeded = function(){ var db = r.result; if (!db.objectStoreNames.contains('takes')) db.createObjectStore('takes', { keyPath: 'jid' }); if (!db.objectStoreNames.contains('chunks')){ var s = db.createObjectStore('chunks', { keyPath: 'k', autoIncrement: true }); s.createIndex('jid', 'jid'); } };
  r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; }); }
function jTx(stores, mode, fn){ return jOpen().then(function(db){ return new Promise(function(res, rej){ var t = db.transaction(stores, mode), out = fn(t); t.oncomplete = function(){ db.close(); res(out && out.result !== undefined ? out.result : out); }; t.onerror = t.onabort = function(){ db.close(); rej(t.error); }; }); }); }
D.journalOpen = jOpen;
function jBegin(j){ return jTx(['takes'], 'readwrite', function(t){ t.objectStore('takes').put({ jid: j.jid, sr: j.sr, ch: j.ch, offFrames: j.offFrames, startedAt: j.startedAt, state: 'recording', name: j.name }); }); }
function jFlush(j){
  if (!j.pending.length) return Promise.resolve();
  var parts = j.pending; j.pending = [];
  var frames = 0; parts.forEach(function(p){ frames += p[0].length; });
  var data = []; for (var c = 0; c < j.ch; c++){ var a = new Float32Array(frames), o = 0; parts.forEach(function(p){ var src = p[Math.min(c, p.length - 1)]; a.set(src, o); o += src.length; }); data.push(a); }
  var seq = j.seq++;
  return jTx(['chunks'], 'readwrite', function(t){ t.objectStore('chunks').add({ jid: j.jid, seq: seq, frames: frames, data: data }); })
    .then(function(){ R.journal.writes++; R.journal.bytes += frames * j.ch * 4; }).catch(function(e){ R.journal.errors++; oops('journal write', e); });
}
function jMark(jid, state){ return jTx(['takes'], 'readwrite', function(t){ var st = t.objectStore('takes'), g = st.get(jid); g.onsuccess = function(){ if (g.result){ g.result.state = state; st.put(g.result); } }; }).catch(function(e){ oops('journal mark', e); }); }
function jDelete(jid){ return jTx(['takes', 'chunks'], 'readwrite', function(t){ t.objectStore('takes').delete(jid); var idx = t.objectStore('chunks').index('jid'), c = idx.openCursor(IDBKeyRange.only(jid)); c.onsuccess = function(){ var cur = c.result; if (cur){ cur.delete(); cur.continue(); } }; }).catch(function(e){ oops('journal delete', e); }); }
D.journalDelete = jDelete;
function jReadAll(){ return jTx(['takes', 'chunks'], 'readonly', function(t){ var out = { takes: [], chunks: [] }; var a = t.objectStore('takes').getAll(); a.onsuccess = function(){ out.takes = a.result || []; }; var b = t.objectStore('chunks').getAll(); b.onsuccess = function(){ out.chunks = b.result || []; }; return out; }); }
D.journalRead = jReadAll;
function hookRecorder(rec){
  if (!rec || rec.__d10) return rec; rec.__d10 = true;
  /* latency: calibrated / manual if set, otherwise the browser-reported round trip, labelled "estimated" */
  var oGet = rec.getOffset;
  rec.getOffset = function(){ var o = oGet.apply(this, arguments); if (o && o.source === 'none' && !D.noEstimate){ var e = estimateOffset(this); o = Object.assign({}, o, { seconds: e.seconds, ms: e.ms, source: 'estimated', estimate: e }); } R.offsetSource = o && o.source; return o; };
  /* bar-aligned start: computed when the recorder really starts (after any count-in hold), not at the tap */
  var oRec = rec.record;
  rec.record = function(o){
    o = Object.assign({}, o || {});
    if (o.startTime === undefined && typeof o.startBeat !== 'number' && !D.noAlign){
      var cached, done = false, self = this;
      Object.defineProperty(o, 'startTime', { configurable: true, enumerable: true, get: function(){ if (!done){ done = true; cached = barAlignedStart(self.ctx); if (cached !== undefined) R.aligned++; } return cached; } });
    }
    return oRec.call(this, o);
  };
  /* journal: tee the worklet's chunks of a real take (not calibration captures) into IndexedDB */
  var oMsg = rec._onSessionMessage, J = null, jt = null;
  rec._onSessionMessage = function(m){
    var s = this._session, isTake = JOURNAL_ON && s && !s.internal && m && s.id === m.id;
    var r = oMsg.apply(this, arguments);
    try{
      if (isTake && m.type === 'started'){
        var off = this.getOffset(), sr = this.ctx.sampleRate;
        J = { jid: 'take-' + Date.now() + '-' + m.id, sr: sr, ch: this.channels, offFrames: Math.max(0, Math.round((off && off.seconds || 0) * sr)), startedAt: new Date().toISOString(), pending: [], seq: 0, name: 'Recovered take' };
        D.micOpen = true; setSession('play-and-record');
        jBegin(J).catch(function(e){ R.journal.errors++; oops('journal begin', e); });
        clearInterval(jt); var JJ = J; jt = setInterval(function(){ jFlush(JJ); }, 1000);
      } else if (isTake && m.type === 'chunk' && J){ J.pending.push(m.channels); }
      else if (isTake && m.type === 'done' && J){
        clearInterval(jt); var JD = J; J = null; R.takes++;
        jFlush(JD).then(function(){ return jMark(JD.jid, 'done'); }).then(function(){ setTimeout(function(){ jDelete(JD.jid); }, 4000); });
      }
    }catch(e){ oops('journal', e); }
    return r;
  };
  var oClose = rec.close;
  if (typeof oClose === 'function') rec.close = function(){ D.micOpen = false; setSession('playback'); return oClose.apply(this, arguments); };
  D.recorder = rec;
  setTimeout(buildLatencyPanel, 0);
  return rec;
}
(function(){
  var E = window.SparkEngineV1; if (!E || !E.recorder || typeof E.recorder.init !== 'function' || E.recorder.__d10) return;
  var oInit = E.recorder.init;
  E.recorder.init = function(){
    return Promise.resolve(oInit.apply(this, arguments)).then(function(inst){ return hookRecorder(inst); }, function(err){
      var code = err && err.code; if (code === 'unsupported' || code === 'worklet-load-failed' || code === 'worklet-timeout') recordFallback('recorder ' + code);
      throw err;
    });
  };
  E.recorder.__d10 = true;
})();
/* restore an unfinished take after a reload / crash */
function restoreJournal(){
  return jReadAll().then(function(all){
    var L = lab(); if (!L || !all.takes.length) return 0;
    var n = 0;
    all.takes.forEach(function(tk){
      var parts = all.chunks.filter(function(c){ return c.jid === tk.jid; }).sort(function(a, b){ return a.seq - b.seq; });
      var frames = 0; parts.forEach(function(p){ frames += p.frames; });
      var keep = frames - (tk.offFrames || 0);
      if (keep < Math.round(0.05 * tk.sr)){ jDelete(tk.jid); return; }
      var buf;
      try{ buf = new AudioBuffer({ length: keep, numberOfChannels: tk.ch, sampleRate: tk.sr }); }
      catch(e){ try{ buf = (L.ac ? L.ac() : new (window.AudioContext || window.webkitAudioContext)()).createBuffer(tk.ch, keep, tk.sr); }catch(e2){ oops('restore buffer', e2); return; } }
      for (var c = 0; c < tk.ch; c++){
        var dst = new Float32Array(frames), o = 0; parts.forEach(function(p){ var s = p.data[Math.min(c, p.data.length - 1)]; dst.set(s, o); o += s.length; });
        buf.copyToChannel(dst.subarray(tk.offFrames || 0), c, 0);
      }
      var layers = L.getAudioLayers();
      var name = (tk.state === 'done' ? 'Recovered take ' : 'Recovered take (unfinished) ') + String(tk.startedAt || '').slice(11, 16);
      var layer = { name: name, kind: 'vocal', buffer: buf, vol: 0.9, mute: false, solo: false, ts: 0, te: buf.duration, sparkTakeRecovered: { jid: tk.jid, frames: keep, state: tk.state } };
      layers.push(layer); try{ L.eqOf(layer); L.fxOf(layer); }catch(e){}
      n++; R.journal.recovered++;
      jDelete(tk.jid);
    });
    if (n){ try{ L.persistTakes && L.persistTakes(); }catch(e){} try{ L.renderTracks && L.renderTracks(); }catch(e){}
      try{ var m = $('micMsg'); if (m) m.textContent = '\ud83d\udcbe ' + n + ' take' + (n > 1 ? 's' : '') + ' recovered from this device after the page closed while recording.'; }catch(e){} }
    D.recoveredOnLoad = n; return n;
  }).catch(function(e){ oops('journal restore', e); return 0; });
}
D.restoreJournal = restoreJournal;
/* --- Latency panel (Engine v1 only) --- */
function fmtMs(x){ return (x == null || !isFinite(x)) ? '\u2014' : x.toFixed(1) + ' ms'; }
function buildLatencyPanel(){
  if (choice().engine !== 'v1') return;
  var mic = $('micBtn'); if (!mic || $('d10Lat')) { refreshLat(); return; }
  var p = document.createElement('div'); p.className = 'd10-lat'; p.id = 'd10Lat'; p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Recording latency');
  p.innerHTML = '<span id="d10LatTxt">Latency: open the mic once to measure.</span>' +
    '<button type="button" class="btn" id="d10Cal">Calibrate latency</button>' +
    '<label>Manual <input id="d10Man" type="number" inputmode="decimal" step="0.1" min="0" max="500" aria-label="Manual latency in milliseconds"> ms</label>' +
    '<button type="button" class="btn" id="d10Auto">Use automatic</button>' +
    '<span class="sp-hint" id="d10CalMsg" role="status" aria-live="polite"></span>';
  var host = mic.closest('p') || mic.parentNode; host.insertAdjacentElement('afterend', p);
  $('d10Cal').addEventListener('click', calibrateNow);
  $('d10Man').addEventListener('change', function(e){ var r = D.recorder, v = +e.target.value; if (!r || !(v >= 0)) return; try{ r.setManualOffsetMs(v); refreshLat(); }catch(x){ oops('manual', x); } });
  $('d10Auto').addEventListener('click', function(){ var r = D.recorder; if (!r) return; try{ r.clearOffset(); }catch(x){} refreshLat(); });
  refreshLat();
}
function refreshLat(){
  var t = $('d10LatTxt'), r = D.recorder; if (!t) return;
  if (!r || r.state === 'closed'){ t.textContent = 'Latency: open the mic once to measure.'; return; }
  var o = r.getOffset(); t.textContent = 'Latency compensation: ' + fmtMs(o.ms != null ? o.ms : o.seconds * 1000) + ' (' + o.source + ')';
}
D.refreshLat = refreshLat;
function calibrateNow(){
  var r = D.recorder, msg = $('d10CalMsg'); if (!r){ if (msg) msg.textContent = 'Record one take first so the mic is open, then calibrate.'; return; }
  if (r.state !== 'open'){ if (msg) msg.textContent = 'Stop recording first.'; return; }
  if (msg) msg.textContent = 'Listening for 6 clicks\u2026 hold the mic near the speaker (or connect output to input) and keep quiet.';
  r.calibrate({ clicks: 6 }).then(function(res){
    D.lastCalibration = res;
    if (msg) msg.textContent = res.reliable ? ('Measured ' + res.ms.toFixed(1) + ' ms (spread ' + res.spreadMs.toFixed(2) + ' ms). Applied.') : ('Not applied: ' + res.reason + '.');
    refreshLat();
  }).catch(function(e){ if (msg) msg.textContent = 'Calibration failed: ' + (e && e.message || e); });
}
D.calibrateNow = calibrateNow;

/* ---------------- 6. Count-in downbeat (Engine v1) — v1.1.0 ---------------- */
var CI = D.countIn = { lead: 0.15, pendingT: 0, aligned: 0, missed: 0, last: null };
function v1On(){ var I = integ(); return !!(I && I.flag); }
function hookClock(k){
  if (!k || k.__d10ci || typeof k.play !== 'function') return k; k.__d10ci = true;
  var oPlay = k.play;
  k.play = function(atTime, o){
    var bars = o && o.countInBars ? Math.round(+o.countInBars) : 0;
    if (bars > 0 && v1On()){
      var r = oPlay.apply(this, arguments);
      if (typeof r === 'number' && isFinite(r)){ CI.pendingT = r; CI.owner = k; return r - CI.lead; }   /* the count-in hands over early */
      return r;
    }
    if (atTime == null && !bars && CI.pendingT && k !== CI.owner && v1On()){
      var c = ctxNow(), now = c ? c.currentTime : 0, T = CI.pendingT; CI.pendingT = 0;
      if (T > now + 0.004 && T < now + 0.6){ CI.aligned++; CI.last = { t: T, leadMs: Math.round((T - now) * 1000) }; return oPlay.call(this, T, o); }
      CI.missed++; CI.last = { t: T, lateMs: Math.round((now - T) * 1000) };
    }
    return oPlay.apply(this, arguments);
  };
  return k;
}
(function(){
  var E = window.SparkEngineV1; if (!E || typeof E.createClock !== 'function' || E.createClock.__d10) return;
  var oC = E.createClock;
  E.createClock = function(){ var k = oC.apply(this, arguments); try{ hookClock(k); }catch(e){ oops('clock hook', e); } return k; };
  E.createClock.__d10 = true;
  try{ var I = integ(); if (I && I.clock) hookClock(I.clock); if (window.galaSparkTransportPackClock) hookClock(window.galaSparkTransportPackClock); }catch(e){}
})();

/* ---------------- 7. Project adapter (page <-> SparkEngineV1.project) — v1.2.0 ---------------- */
var PJ = D.project = { opened: null, errors: [] };
function PX(){ return window.SparkEngineV1 && window.SparkEngineV1.project; }
function surface(){ try{ return window.matchMedia('(max-width:900px)').matches ? 'mobile' : 'desktop'; }catch(e){ return 'other'; } }
PJ.capture = function(o){
  o = o || {}; var L = window.galaSparkLab, X = PX(); if (!L || !X) throw new Error('Spark is not ready');
  try{ L.saveProj && L.saveProj(); }catch(e){}
  var dj = null; try{ dj = JSON.parse(localStorage.getItem('galaSparkDJV1') || 'null'); }catch(e){}
  if (!dj){ dj = { P: L.getP(), tracks: L.getTracks() }; }
  if (!dj.prod){ try{ var SG = L.getSONG && L.getSONG(); if (SG && SG.tracks && SG.tracks.length) dj.prod = { tracks: SG.tracks, totalSteps: SG.totalSteps, sections: SG.sections }; }catch(e){} }   /* Spark only saves a production once its mixer layers load; a project keeps it always */
  var st = X.fromLegacy(dj), tp = null; try{ tp = window.galaSparkTransportPack && window.galaSparkTransportPack.settings(); }catch(e){}
  st.name = o.name || (dj.P && dj.P.name) || 'Spark song'; st.savedOn = surface(); st.wavBits = D.wavBits(); if (o.id) st.id = o.id;
  if (tp){ st.countInBars = tp.countIn || 0; st.loop = { on: !!tp.loop, startBar: tp.loopA || 1, endBar: tp.loopB || 2 }; }
  st.takes = (L.getAudioLayers() || []).filter(function(A){ return A && A.buffer; }).map(function(A){
    var b = A.buffer, ch = []; for (var c = 0; c < b.numberOfChannels; c++) ch.push(new Float32Array(b.getChannelData(c)));
    var tk = A.sparkTake && A.sparkTake.offset;
    return { name: A.name, kind: A.kind, vol: A.vol, mute: A.mute, solo: A.solo, ts: A.ts, te: A.te, eq: A.eq, fx: A.fx, mixAuto: A.mixAuto, mixFilter: A.mixFilter,
      sampleRate: b.sampleRate, channels: ch, timing: tk ? { offsetMs: tk.seconds != null ? tk.seconds * 1000 : null, offsetSource: tk.source || null } : null };
  });
  return X.create(st);
};
PJ.saveLocal = function(o){ var r = PJ.capture(o); return PX().save(r.doc, r.audio).then(function(){ return r.doc; }); };
PJ.exportFile = function(o){ var r = PJ.capture(o); return PX().pack(r.doc, r.audio); };
PJ.downloadFile = function(o){
  var bytes = PJ.exportFile(o), name = (JSON.parse(new TextDecoder().decode(bytes.subarray(16, 16 + new DataView(bytes.buffer).getUint32(12, true)))).name || 'spark-song').replace(/[^\w\- ]+/g, '').trim() || 'spark-song';
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })); a.download = name + '.sparkproject';
  document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 4000); return bytes.length;
};
function clearSafeTakes(){ return new Promise(function(res){ try{ var r = indexedDB.open('sparkTakesDB'); r.onsuccess = function(){ var db = r.result; if (!db.objectStoreNames.contains('takes')){ db.close(); res(false); return; } var t = db.transaction(['takes'], 'readwrite'); t.objectStore('takes').clear(); t.oncomplete = function(){ db.close(); res(true); }; t.onerror = function(){ db.close(); res(false); }; }; r.onerror = function(){ res(false); }; }catch(e){ res(false); } }); }
/* open a project: bytes (.sparkproject) or { doc, audio }. o.reload === false skips the page reload (the caller reloads). */
PJ.openFile = function(input, o){
  o = o || {}; var X = PX(); var p;
  try{ p = (input && input.doc) ? input : X.unpack(input); }catch(e){ return Promise.reject(e); }
  var v = X.validate(p.doc); if (!v.ok) return Promise.reject(new Error('invalid project: ' + v.errors.join('; ')));
  var before; try{ before = PJ.capture({ name: 'Autosave before opening ' + p.doc.name }); }catch(e){ before = null; }
  return (before ? X.save(before.doc, before.audio).catch(function(e){ PJ.errors.push('autosave: ' + e); }) : Promise.resolve())
    .then(function(){ return X.save(p.doc, p.audio); })
    .then(function(){
      localStorage.setItem('galaSparkDJV1', JSON.stringify(X.toLegacy(p.doc)));
      localStorage.setItem('galaSparkTakesV1', '[]');
      try{ var tp = JSON.parse(localStorage.getItem('sparkTransportPackV1') || '{}') || {}; tp.countIn = p.doc.transport.countInBars || 0; var lp = p.doc.transport.loop || {}; tp.loop = !!lp.on; tp.loopA = lp.startBar || 1; tp.loopB = lp.endBar || 2; localStorage.setItem('sparkTransportPackV1', JSON.stringify(tp)); }catch(e){}
      if (p.doc.render && p.doc.render.wavBits) D.setWavBits(p.doc.render.wavBits);
      localStorage.setItem('spark.project.open', p.doc.id);
      return clearSafeTakes();
    }).then(function(){
      PJ.autosavedAs = before ? before.doc.id : null;
      if (o.reload !== false) location.reload();
      else {
        /* The caller will reload to replace the live song. Check the incoming project now;
           the reloaded page announces the restored live project through the same hook. */
        try {
          if (window.sparkProjectsV1 && window.sparkProjectsV1.notifyLoaded) window.sparkProjectsV1.notifyLoaded(X.toLegacy(p.doc), 'engine-open-file');
        } catch (e) {}
      }
      return p.doc.id;
    });
};
var openTries = 0;
function finishOpen(){
  var id = null; try{ id = localStorage.getItem('spark.project.open'); }catch(e){}
  if (!id) return;
  if (!PX() || !window.galaSparkLab || PJ.opening){ if (++openTries < 30) setTimeout(finishOpen, 500); return; }
  PJ.opening = true;
  PX().load(id).then(function(p){ PJ.opening = false;
    var L = window.galaSparkLab; if (!p.doc || !L){ localStorage.removeItem('spark.project.open'); return; }
    var c = ctxNow() || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
    var byKey = {}; p.audio.forEach(function(a){ byKey[a.key] = a; });
    var layers = L.getAudioLayers(); layers.length = 0;
    p.doc.takes.forEach(function(t){
      var a = byKey[PX().audioKeyOf(t)]; if (!a || !a.channels.length || !a.channels[0].length) return;
      var b = c.createBuffer(a.channels.length, a.channels[0].length, a.sampleRate); a.channels.forEach(function(x, i){ b.copyToChannel(x, i, 0); });
      var A = { name: t.name, kind: t.kind || 'vocal', buffer: b, vol: t.vol, mute: !!t.mute, solo: !!t.solo, ts: t.ts || 0, te: t.te || b.duration, eq: t.eq || null, fx: t.fx || null, mixAuto: t.mixAuto, mixFilter: t.mixFilter };
      if (t.timing) A.sparkTake = { offset: { seconds: (t.timing.offsetMs || 0) / 1000, source: t.timing.offsetSource } };
      layers.push(A); try{ L.eqOf(A); L.fxOf(A); }catch(e){}
    });
    try{ L.persistTakes(); }catch(e){} try{ L.renderTracks(); }catch(e){}
    localStorage.removeItem('spark.project.open');
    PJ.opened = { id: id, name: p.doc.name, takes: layers.length, savedOn: p.doc.savedOn };
    note('opened project ' + p.doc.name);
    /* The page load normally announced this project already. If it has not, announce now
       through the same central hook. */
    try {
      var projects = window.sparkProjectsV1;
      if (projects && projects.notifyLoaded && !projects.getLoadCount()) projects.notifyLoaded(null, 'engine-open-file');
    } catch (e) {}
  }).catch(function(e){ PJ.opening = false; PJ.errors.push('open: ' + e); if (++openTries < 30) setTimeout(finishOpen, 500); });
}

/* ---------------- 8. Export: just-in-time offline scheduling, progress, cancel, clear end — v1.3.0 ---------------- */
var X8 = D.exportJob = { jit: true, windowSec: 2, leadSec: 0.6, job: null, history: [] };
function xNow(){ return Math.round(performance.now()); }
function xUI(){
  var p = $('d11Exp'); if (p) return p;
  p = document.createElement('div'); p.id = 'd11Exp'; p.setAttribute('role', 'status'); p.setAttribute('aria-live', 'polite'); p.hidden = true;
  p.innerHTML = '<div class="d11-row"><span id="d11Prog">Exporting…</span><button type="button" id="d11Cancel">Cancel</button></div><div class="d11-bar"><i id="d11Bar"></i></div>';
  document.body.appendChild(p);
  $('d11Cancel').addEventListener('click', function(){ xCancel(); });
  return p;
}
function xSet(stage, pct, final){
  var j = X8.job; if (!j && !final) return;
  var p = xUI(), t = $('d11Prog'), bar = $('d11Bar'), c = $('d11Cancel');
  var shown = (j && !final && j.noteUntil > xNow()) ? j.note : stage;
  var label = shown + (pct != null ? ' — ' + Math.max(0, Math.min(100, Math.round(pct))) + '%' : '');
  t.textContent = label; bar.style.width = (pct != null ? Math.max(0, Math.min(100, pct)) : (final ? 100 : 0)) + '%';
  p.hidden = false; c.hidden = !!final;
  if (j){ j.stage = stage; j.pct = pct; j.last = xNow(); j.stages.push({ t: xNow() - j.t0, stage: stage, pct: pct == null ? null : Math.round(pct) }); }
  if (final){ var jj = X8.job; if (jj){ jj.done = stage; X8.history.push(jj); if (X8.history.length > 10) X8.history.shift(); } X8.job = null; clearInterval(X8.dog); clearTimeout(X8.hideT); X8.hideT = setTimeout(function(){ if (!X8.job) p.hidden = true; }, 8000); }
}
function xStart(kind){
  if (X8.job) return false;
  clearTimeout(X8.hideT);
  var rm0 = ($('recMsg') || {}).textContent;
  X8.job = { rm0: rm0, kind: kind, t0: xNow(), last: xNow(), stage: 'start', stages: [], cancelled: false, name: kind === 'song' ? 'spark-full-production.wav' : 'spark-digital-jam.wav' };
  xSet('Exporting the ' + (kind === 'song' ? 'production' : 'jam') + ' .WAV: preparing', 0);
  clearInterval(X8.dog);
  X8.dog = setInterval(function(){
    var j = X8.job; if (!j){ clearInterval(X8.dog); return; }
    var c7 = (window.galaSparkDec7 && window.galaSparkDec7.classicCeiling) || [];
    if (j.rawSeen && c7.length > j.c7n){ var r = c7[c7.length - 1], fm = (r.bits === 32 ? '32-bit float' : r.bits + '-bit') + ' WAV';
      if (r.error) xSet('⚠️ ' + j.name + ' saved as a ' + fm + ' without the true-peak master (' + String(r.error).slice(0, 80) + ').', 100, true);
      else xSet('⬇ ' + j.name + ' saved: ' + fm + ', true peak ≤ −1 dBTP', 100, true); return; }
    var rm = $('recMsg'); if (rm && /render hit a snag/.test(rm.textContent || '') && rm.textContent !== j.rm0){ xSet('⚠️ The .WAV render failed in this browser. Nothing was saved. The .MIDI and audio-record exports still work.', null, true); return; }
    if (xNow() - j.last > 120000){ xSet('⚠️ The export stopped making progress for 2 minutes and was ended. Nothing was saved. Try again, or export the jam .WAV.', null, true); }
  }, 500);
  return true;
}
function xCancel(){ var j = X8.job; if (!j) return; j.cancelled = true; xSet('Export cancelled. Nothing was saved.', null, true); }
D.exportCancel = xCancel;
/* start a job on every .WAV export tap (any route: the buttons, the shell, the Spark menu) */
window.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#wavBtn,#songWavBtn') : null; if (!b || b.__spkV1Bypass || b.__d11Inner) return;
  var song = b.id === 'songWavBtn', L = window.galaSparkLab;
  var hasSong = false; try{ var S = L && L.getSONG && L.getSONG(); hasSong = !!(S && S.tracks && S.tracks.length); }catch(x){}
  /* MILESTONE 1 (Dec 24, 2026, QA B1): no produced SONG -> still export the current arrangement as the production .WAV (see exportWav in index.html), with progress shown. */
  if (song && !hasSong){ xStart('song'); return; }
  if (X8.job){ e.preventDefault(); e.stopImmediatePropagation(); X8.job.note = 'One export at a time: the ' + (X8.job.kind === 'song' ? 'production' : 'jam') + ' .WAV is still exporting. Cancel it to start another'; X8.job.noteUntil = xNow() + 4000; xSet(X8.job.stage, X8.job.pct); return; }   /* one export at a time, said on screen */
  xStart(song ? 'song' : 'jam');
}, true);
/* the raw render download: drop it when cancelled, otherwise it moves on to Spark Master + true peak (Dec 7 rung) */
(function(){
  var inner = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function(){
    var j = X8.job, n = this.download || '';
    if (j && /^spark-(digital-jam|full-production)\.wav$/.test(n)){
      if (j.cancelled) return;
      if (!j.rawSeen && (this.__sparkMastered || !window.sparkTruePeakV1 || !/^blob:/.test(this.href || ''))){ xSet('⬇ ' + j.name + ' saved (WAV).', 100, true); return inner.apply(this, arguments); }
      if (!j.rawSeen){ j.rawSeen = true; j.c7n = ((window.galaSparkDec7 && window.galaSparkDec7.classicCeiling) || []).length; xSet('Mastering (Spark Master), then the true-peak limiter', 92); }
    }
    return inner.apply(this, arguments);
  };
})();
/* Engine v1: run the integration's schedule just in time inside the one offline render */
function jitWrap(project){
  var B = window.galaSparkEngineBridge, orig = project && project.schedule;
  if (!X8.jit || !B || typeof orig !== 'function' || typeof OfflineAudioContext === 'undefined' || !OfflineAudioContext.prototype.suspend) return project;
  return Object.assign({}, project, { schedule: function(o){
    var q = [], cap = null, saved = { w: B.withOffline, s: B.scheduleStep, g: B.songScheduleStep, k: B.scheduleTakesAt };
    try{
      B.withOffline = function(ctx, dest, fn){ cap = { ctx: ctx, dest: dest }; return fn(); };
      B.scheduleStep = function(st, t){ q.push([t, 0, st]); };
      B.songScheduleStep = function(st, t){ q.push([t, 1, st]); };
      B.scheduleTakesAt = function(t){ q.push([t, 2, 0]); };
      orig(o);
    } finally { B.withOffline = saved.w; B.scheduleStep = saved.s; B.songScheduleStep = saved.g; B.scheduleTakesAt = saved.k; }
    if (!cap){ return; }
    q.sort(function(a, b){ return a[0] - b[0] || a[1] - b[1]; });
    var ctx = cap.ctx, i = 0, dur = ctx.length / ctx.sampleRate, W = X8.windowSec, lead = X8.leadSec, n = q.length;
    function runUntil(tEnd){
      if (X8.job && X8.job.cancelled){ i = n; return; }
      saved.w.call(B, ctx, cap.dest, function(){ while (i < n && q[i][0] < tEnd){ var it = q[i++]; if (it[1] === 0) saved.s.call(B, it[2], it[0]); else if (it[1] === 1) saved.g.call(B, it[2], it[0]); else saved.k.call(B, it[0]); } });
    }
    runUntil(W + lead);
    var jit = X8.lastJit = { events: n, windows: 0, dur: dur };
    for (var k = 1; k * W < dur; k++){ (function(at){ ctx.suspend(at).then(function(){ runUntil(at + W + lead); jit.windows++; if (X8.job) xSet('Rendering the ' + (X8.job.kind === 'song' ? 'production' : 'jam') + ' (Spark Engine v1)', 90 * at / dur); return ctx.resume(); }).catch(function(e){ oops('jit suspend', e); }); })(k * W); }
  } });
}
(function(){
  var E = window.SparkEngineV1; if (!E || typeof E.renderOffline !== 'function' || E.renderOffline.__d11) return;
  var o = E.renderOffline;
  E.renderOffline = function(project, opts){
    if (X8.job){ project = jitWrap(project); var s0 = project && project.schedule; if (typeof s0 === 'function') project = Object.assign({}, project, { schedule: function(o){ try{ o.ctx.__d11 = true; }catch(e){} return s0.apply(this, arguments); } }); xSet('Rendering the ' + (X8.job.kind === 'song' ? 'production' : 'jam') + ' (Spark Engine v1)', 1); }
    return o.call(this, project, opts).then(function(r){ if (X8.job && !X8.job.cancelled) xSet('Rendered; encoding', 90); return r; }, function(err){ if (X8.job && !X8.job.cancelled) xSet('Engine v1 render failed; trying the classic export', 2); throw err; });
  };
  E.renderOffline.__d11 = true;
})();
/* classic engine: progress windows on its one offline render (it builds the whole song first, so no speed-up here) */
(function(){
  if (typeof OfflineAudioContext === 'undefined' || !OfflineAudioContext.prototype.suspend) return;
  var oSR = OfflineAudioContext.prototype.startRendering;
  OfflineAudioContext.prototype.startRendering = function(){
    var j = X8.job, ctx = this;
    if (j && !j.rawSeen && !ctx.__d11 && ctx.length / ctx.sampleRate > 3){   /* Engine v1 renders are marked __d11 in their schedule step; this covers the classic engine and the classic fallback */
      ctx.__d11 = true; var dur = ctx.length / ctx.sampleRate, W = Math.max(1, dur / 40);
      xSet('Rendering the ' + (j.kind === 'song' ? 'production' : 'jam') + ' (classic engine)', 1);
      for (var k = 1; k * W < dur; k++){ (function(at){ ctx.suspend(at).then(function(){ if (X8.job) xSet('Rendering the ' + (X8.job.kind === 'song' ? 'production' : 'jam') + ' (classic engine)', 90 * at / dur); return ctx.resume(); }).catch(function(){}); })(k * W); }
    }
    return oSR.apply(this, arguments);
  };
})();

/* ---------------- start ---------------- */
function init(){
  addFmt('wavBtn'); addFmt('songWavBtn'); syncFmt();
  buildLatencyPanel();
  if (JOURNAL_ON) setTimeout(restoreJournal, 1500);
  setTimeout(finishOpen, 300);
  D.ready = true;
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
