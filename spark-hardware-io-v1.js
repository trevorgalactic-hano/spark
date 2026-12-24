/* ================================================================
   SPARK HARDWARE I/O v1.0.0 · Dec 24, 2026
   External Microphone / Audio Interface + External MIDI Keyboard support.
   - Devices / I/O window opened from the Arranger "Windows" dock.
   - Live audioinput list (enumerateDevices) with hot-plug refresh (devicechange).
   - "Refresh / Enable Mic" reveals real device names after permission.
   - "Studio Raw (External Mic)": echoCancellation / noiseSuppression / autoGainControl OFF,
     mono, 48 kHz, exact selected deviceId, safe fallback if a browser rejects a constraint.
   - Wraps navigator.mediaDevices.getUserMedia (outermost) so every Spark recording path
     (vocal take, instrument take, record over production, Engine v1 recorder, punch-in/comping)
     uses the selected external mic + Studio Raw constraints.
   - Live input meter + dB / clip indicator + input gain trim + Direct Monitor (OFF by default).
   - Web MIDI: hot-plug list by name + manufacturer, input + channel filters, live activity
     readout (note, velocity, sustain CC64, mod CC1, pitch bend), sustain-aware recording
     length, Panic / All Notes Off. Honest browser compatibility notice (iOS Safari).
   Additive only. No network, no tracking. Controls >= 44 px. prefers-reduced-motion respected.
   ================================================================ */
(function () {
'use strict';
if (window.sparkHardwareIOV1) return;
var VERSION = '1.0.0';
var H = window.sparkHardwareIOV1 = { version: VERSION, errors: [], log: { gum: [], midi: [], notes: [] } };
function oops(w, e) { H.errors.push(w + ': ' + (e && e.message || e)); }
function $(id) { return document.getElementById(id); }
var KEY = 'sparkHardwareIOV1';
var S = { micId: '', studioRaw: true, gainDb: 0, midiIn: '', midiCh: 0, micPref: '', outMode: 'default', outId: '' };
try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv) { S.micId = sv.micId || ''; S.studioRaw = sv.studioRaw !== false; S.gainDb = +sv.gainDb || 0; S.midiIn = sv.midiIn || ''; S.midiCh = sv.midiCh | 0; S.micPref = sv.micPref || ''; S.outMode = sv.outMode || 'default'; S.outId = sv.outId || ''; } } catch (e) {}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

/* ======================= MICROPHONE / AUDIO INTERFACE ======================= */
var md = navigator.mediaDevices || null;
var pendingPlugs = [];
var micInputs = [], micLabelsVisible = false, micPermission = 'unknown';
var EXT_RE = /usb|scarlett|focusrite|interface|external|headset|lightning|shure|rode|røde|behringer|presonus|motu|audient|steinberg|zoom|tascam|mackie|m-audio|alesis|apogee|universal audio|ssl|blue|yeti|anker|saramonic|rode|line|digital|aggregate|blackhole|loopback/i;
var BUILTIN_RE = /built-?in|internal|macbook|iphone microphone|ipad microphone|default/i;
function isExternalLabel(label) { label = String(label || ''); if (!label) return false; if (EXT_RE.test(label)) return true; return !BUILTIN_RE.test(label) && micInputs.length > 1; }
var BT_RE = /bluetooth|airpods|air pods|beats|buds|hands-?free|wireless|galaxy buds|pixel buds|bose|jabra|sony wh|sony wf|jbl|skullcandy/i;
var WIRED_OUT_RE = /headphone|headset|earphone|wired|usb|dac|lightning|aux|jack|external/i;
var SPEAKER_RE = /speaker|built-?in output|internal speaker/i;
function isBtLabel(label) { return BT_RE.test(String(label || '')); }
function isBuiltinLabel(label) { label = String(label || ''); return !!label && BUILTIN_RE.test(label) && !isBtLabel(label); }
function micKind(d) { if (!d) return ''; if (!d.label) return 'unknown'; if (isBtLabel(d.label)) return 'bluetooth'; if (isBuiltinLabel(d.label) || d.deviceId === 'default') return 'device'; return isExternalLabel(d.label) ? 'external' : 'device'; }
function findMicFor(pref) {
  var real = micInputs.filter(function (d) { return d.deviceId !== 'communications'; });
  if (pref === 'device') {
    var b = real.filter(function (d) { return d.deviceId !== 'default' && isBuiltinLabel(d.label); });
    if (b.length) return b[0].deviceId;
    return '';
  }
  if (pref === 'bluetooth') { var t = real.filter(function (d) { return isBtLabel(d.label); }); return t.length ? t[t.length - 1].deviceId : null; }
  if (pref === 'external') { var x = real.filter(function (d) { return d.deviceId !== 'default' && d.label && !isBtLabel(d.label) && !isBuiltinLabel(d.label) && isExternalLabel(d.label); }); return x.length ? x[x.length - 1].deviceId : null; }
  return null;
}
function currentPrefFromSelection() { if (!S.micId) return ''; var d = micInputs.filter(function (x) { return x.deviceId === S.micId; })[0]; return d && d.label ? micKind(d) : ''; }
function micLabelOf(id) { for (var i = 0; i < micInputs.length; i++) if (micInputs[i].deviceId === id) return micInputs[i].label; return ''; }

function enumerateMics() {
  if (!md || !md.enumerateDevices) return Promise.resolve([]);
  return md.enumerateDevices().then(function (devs) {
    var prev = micInputs.map(function (d) { return d.deviceId; });
    micInputs = devs.filter(function (d) { return d.kind === 'audioinput'; }).map(function (d, i) { return { deviceId: d.deviceId, label: d.label || '', groupId: d.groupId || '', index: i }; });
    micLabelsVisible = micInputs.some(function (d) { return !!d.label; });
    /* hot-plug: a newly appeared external mic becomes the selected input (only once names are visible) */
    var added = micInputs.filter(function (d) { return prev.length && prev.indexOf(d.deviceId) < 0 && d.deviceId !== 'default' && d.deviceId !== 'communications'; });
    added.forEach(function (d) { if (pendingPlugs.indexOf(d.deviceId) < 0) pendingPlugs.push(d.deviceId); });
    /* names are hidden until permission: judge a pending plug once its label is visible */
    var ext = micInputs.filter(function (d) { return pendingPlugs.indexOf(d.deviceId) >= 0 && isExternalLabel(d.label); });
    micInputs.forEach(function (d) { if (d.label) { var k = pendingPlugs.indexOf(d.deviceId); if (k >= 0) pendingPlugs.splice(k, 1); } });
    if (ext.length) {
      H.lastHotPlug = ext[ext.length - 1].label;
      /* an explicit "iPhone / Device Mic" choice is never overridden by a plugged-in device */
      if (S.micPref !== 'device') { S.micId = ext[ext.length - 1].deviceId; S.micPref = isBtLabel(H.lastHotPlug) ? 'bluetooth' : 'external'; save(); syncLegacyMic(); }
    }
    /* a chosen Bluetooth / External source that shows up later (or whose name is revealed later) is picked up */
    if (S.micPref === 'bluetooth' || S.micPref === 'external') {
      var cur = micInputs.filter(function (d) { return d.deviceId === S.micId; })[0];
      if (!S.micId || !cur || (cur.label && micKind(cur) !== S.micPref)) { var f = findMicFor(S.micPref); if (f) { S.micId = f; save(); syncLegacyMic(); } }
    }
    if (S.micPref === 'device') { var fb = findMicFor('device'); if (S.micId && !micInputs.some(function (d) { return d.deviceId === S.micId && isBuiltinLabel(d.label); })) { S.micId = fb; save(); syncLegacyMic(); } }
    try { enumerateOutputs(devs); } catch (e) { oops('outputs', e); }
    if (S.micId && !micInputs.some(function (d) { return d.deviceId === S.micId; })) { S.micId = ''; save(); syncLegacyMic(); }
    renderMic();
    return micInputs;
  }, function (e) { oops('enumerate', e); return []; });
}
function syncLegacyMic() {
  try { var lab = window.galaSparkLab; if (lab && lab.setMicDevice) lab.setMicDevice(S.micId || ''); } catch (e) {}
  try { var sel = $('micSel'); if (sel && sel.value !== (S.micId || '')) { sel.value = S.micId || ''; } } catch (e) {}
  try { var io = $('spioMic'); if (io && io.value !== (S.micId || '')) io.value = S.micId || ''; } catch (e) {}
}

/* ---- getUserMedia wrapper: every Spark mic request uses the selected device + Studio Raw ---- */
var rawGUM = null;
function cloneAudio(a) { if (a === true || a == null) return {}; var r = {}; for (var k in a) r[k] = a[k]; return r; }
function requestedDevice(a) {
  if (!a || a === true) return '';
  var d = a.deviceId; if (!d) return '';
  if (typeof d === 'string') return d;
  if (d.exact) return Array.isArray(d.exact) ? d.exact[0] : d.exact;
  if (d.ideal) return Array.isArray(d.ideal) ? d.ideal[0] : d.ideal;
  return '';
}
function buildConstraints(c) {
  var a = cloneAudio(c.audio);
  var dev = S.micId || requestedDevice(c.audio);
  if (dev) a.deviceId = { exact: dev }; else delete a.deviceId;
  if (S.studioRaw) {
    a.echoCancellation = false; a.noiseSuppression = false; a.autoGainControl = false;
    if (!('channelCount' in a)) a.channelCount = 1;
    if (!('sampleRate' in a)) a.sampleRate = 48000;
  }
  var out = {}; for (var k in c) out[k] = c[k]; out.audio = a;
  return { c: out, dev: dev };
}
function isConstraintErr(e) { var n = e && e.name; return n === 'OverconstrainedError' || n === 'ConstraintNotSatisfiedError' || n === 'NotFoundError' || n === 'TypeError'; }
function installMicWrapper() {
  if (!md || typeof md.getUserMedia !== 'function' || md.__sparkHWIO) return;
  rawGUM = md.getUserMedia.bind(md);
  md.getUserMedia = function (c) {
    if (!c || !c.audio) return rawGUM(c);
    var b;
    try { b = buildConstraints(c); } catch (e) { return rawGUM(c); }
    H.log.gum.push(JSON.parse(JSON.stringify(b.c))); if (H.log.gum.length > 20) H.log.gum.shift();
    H.lastConstraints = b.c.audio;
    return rawGUM(b.c).catch(function (err) {
      if (!isConstraintErr(err)) throw err;
      /* fallback 1: keep the device but drop the ideal sampleRate / channelCount hints */
      var a1 = cloneAudio(b.c.audio); delete a1.sampleRate; delete a1.channelCount;
      var c1 = {}; for (var k in b.c) c1[k] = b.c[k]; c1.audio = a1;
      H.fallbacks = (H.fallbacks || 0) + 1;
      return rawGUM(c1).catch(function (err2) {
        if (!isConstraintErr(err2) || !b.dev) throw err2;
        /* fallback 2: the exact device refused — ask for it as a preference, keep Studio Raw */
        var a2 = cloneAudio(a1); a2.deviceId = { ideal: b.dev };
        var c2 = {}; for (var k2 in c1) c2[k2] = c1[k2]; c2.audio = a2;
        return rawGUM(c2).catch(function (err3) {
          if (!isConstraintErr(err3)) throw err3;
          var a3 = cloneAudio(a1); delete a3.deviceId;
          var c3 = {}; for (var k3 in c1) c3[k3] = c1[k3]; c3.audio = a3;
          return rawGUM(c3);
        });
      });
    }).then(function (stream) {
      micPermission = 'granted';
      try {
        var t = stream.getAudioTracks()[0];
        if (t && t.getSettings) { var g = t.getSettings(); H.lastSettings = { deviceId: g.deviceId, label: t.label, echoCancellation: g.echoCancellation, noiseSuppression: g.noiseSuppression, autoGainControl: g.autoGainControl, sampleRate: g.sampleRate, channelCount: g.channelCount }; }
      } catch (e) {}
      enumerateMics();
      return applyTrim(stream);
    });
  };
  md.__sparkHWIO = true;
}

/* ---- input gain trim (applied to Spark's recorded mic streams when not 0 dB) ---- */
var trimCtx = null, trimNodes = [];
function dbToGain(db) { return Math.pow(10, db / 20); }
function applyTrim(stream) {
  if (!S.gainDb || !stream || !stream.getAudioTracks || !stream.getAudioTracks().length) return stream;
  try {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return stream;
    if (!trimCtx || trimCtx.state === 'closed') trimCtx = new AC();
    var src = trimCtx.createMediaStreamSource(stream), g = trimCtx.createGain(), dst = trimCtx.createMediaStreamDestination();
    g.gain.value = dbToGain(S.gainDb); src.connect(g); g.connect(dst);
    var out = dst.stream, raw = stream.getAudioTracks();
    out.getAudioTracks().forEach(function (t) {
      var stop = t.stop.bind(t);
      t.stop = function () { stop(); raw.forEach(function (r) { try { r.stop(); } catch (e) {} }); try { src.disconnect(); g.disconnect(); } catch (e) {} trimNodes = trimNodes.filter(function (n) { return n !== g; }); };
    });
    g.__raw = raw; trimNodes.push(g);
    return out;
  } catch (e) { oops('trim', e); return stream; }
}

/* ---- live input meter + monitor (own stream, opened by "Refresh / Enable Mic" or Test) ---- */
var mon = { stream: null, raw: null, src: null, gain: null, analyser: null, monGain: null, on: false, raf: 0, clipUntil: 0, peakDb: -Infinity, ctx: null };
function monContext() {
  var lab = window.galaSparkLab, a = lab && lab.ac; if (typeof a === 'function') { try { a = a(); } catch (e) { a = null; } }
  if (a && a.createMediaStreamSource) return a;
  if (!mon.ctx) mon.ctx = new (window.AudioContext || window.webkitAudioContext)();
  return mon.ctx;
}
function stopInput() {
  mon.on = false;
  if (mon.raf) cancelAnimationFrame(mon.raf); mon.raf = 0;
  try { if (mon.src) mon.src.disconnect(); if (mon.gain) mon.gain.disconnect(); if (mon.analyser) mon.analyser.disconnect(); if (mon.monGain) mon.monGain.disconnect(); } catch (e) {}
  if (mon.raw) mon.raw.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
  mon.stream = mon.raw = mon.src = mon.gain = mon.analyser = mon.monGain = null;
  setMonitorBtn(false);
  paintMeter(0, -Infinity, false);
  renderMicStatus();
}
function startInput() {
  if (!md || !md.getUserMedia) { micMsg('Microphone access is not available in this browser (it needs https).'); return Promise.resolve(false); }
  if (mon.raw) { mon.raw.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); }
  var wasMonitor = mon.monitorOn;
  return md.getUserMedia({ audio: true, video: false }).then(function (stream) {
    mon.stream = stream;
    /* meter the untouched device signal where the trim wrapper replaced it */
    var ctx = monContext(); if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    mon.src = ctx.createMediaStreamSource(stream);
    mon.gain = ctx.createGain(); mon.gain.gain.value = dbToGain(S.gainDb);
    mon.analyser = ctx.createAnalyser(); mon.analyser.fftSize = 1024;
    mon.monGain = ctx.createGain(); mon.monGain.gain.value = wasMonitor ? 1 : 0;
    mon.src.connect(mon.gain); mon.gain.connect(mon.analyser);
    mon.gain.connect(mon.monGain); mon.monGain.connect(ctx.destination);
    mon.raw = stream;
    mon.on = true;
    micPermission = 'granted';
    setMonitorBtn(!!wasMonitor);
    meterLoop();
    return enumerateMics().then(function () { renderMicStatus(); return true; });
  }, function (err) {
    micPermission = err && err.name === 'NotAllowedError' ? 'denied' : 'error';
    micMsg(micPermission === 'denied' ? 'Microphone access was not allowed. Allow the microphone for spark.trevorgalactic.com in your browser settings, then press Refresh / Enable Mic again.' : 'Could not open the microphone (' + (err && err.name || 'error') + '). Check that it is plugged in.');
    renderMicStatus();
    return false;
  });
}
function meterLoop() {
  if (!mon.on || !mon.analyser) return;
  var buf = new Float32Array(mon.analyser.fftSize);
  mon.analyser.getFloatTimeDomainData(buf);
  var peak = 0, sum = 0;
  for (var i = 0; i < buf.length; i++) { var v = Math.abs(buf[i]); if (v > peak) peak = v; sum += buf[i] * buf[i]; }
  var rms = Math.sqrt(sum / buf.length);
  var db = rms > 0 ? 20 * Math.log10(rms) : -Infinity;
  if (peak >= 0.999) mon.clipUntil = Date.now() + 1500;
  paintMeter(peak, db, Date.now() < mon.clipUntil);
  mon.raf = requestAnimationFrame(meterLoop);
}
function setMonitor(on) {
  mon.monitorOn = !!on;
  if (mon.monGain && mon.ctx !== undefined) { try { mon.monGain.gain.setTargetAtTime(on ? 1 : 0, mon.monGain.context.currentTime, 0.01); } catch (e) { mon.monGain.gain.value = on ? 1 : 0; } }
  setMonitorBtn(!!on);
  if (on && !mon.on) startInput();
}
function setMonitorBtn(on) { var b = $('shwMonitor'); if (!b) return; b.setAttribute('aria-pressed', String(!!on)); b.textContent = on ? '🎧 Direct Monitor: ON' : '🎧 Direct Monitor: OFF'; }

/* ======================= MIDI KEYBOARDS ======================= */
var midiSupported = typeof navigator.requestMIDIAccess === 'function';
var MA = null, midiStatus = midiSupported ? 'idle' : 'unsupported', midiInputs = [];
var act = { note: '—', vel: '—', sustain: 'Off', mod: 0, bend: 0, count: 0 };
var sustainDown = false, heldByKey = {}, sustainedCaps = [];
var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function noteName(m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); }
function SP() { return window.galaSparkSoundPro || window.galaSparkSoundCore || null; }

function connectMidi(userGesture) {
  if (!midiSupported) { midiStatus = 'unsupported'; renderMidi(); return Promise.resolve(false); }
  if (MA) return Promise.resolve(true);
  midiStatus = 'asking'; renderMidi();
  return navigator.requestMIDIAccess({ sysex: false }).then(function (acc) {
    MA = acc; midiStatus = 'ready';
    acc.addEventListener ? acc.addEventListener('statechange', refreshMidiInputs) : (acc.onstatechange = refreshMidiInputs);
    refreshMidiInputs();
    try { var sp = SP(); if (sp && sp.midi && !sp.midi.connected) sp.midi.connect(); } catch (e) {}
    return true;
  }, function () { midiStatus = 'denied'; renderMidi(); return false; });
}
function refreshMidiInputs() {
  if (!MA) return;
  var list = [];
  MA.inputs.forEach(function (inp) {
    list.push({ id: inp.id, name: inp.name || 'MIDI device', manufacturer: inp.manufacturer || '', state: inp.state, connection: inp.connection });
    if (!inp.__shw) {
      inp.__shw = true;
      if (inp.addEventListener) inp.addEventListener('midimessage', onMidiMessage); else inp.onmidimessage = onMidiMessage;
    }
  });
  midiInputs = list;
  if (S.midiIn && !list.some(function (d) { return d.id === S.midiIn; })) { /* keep choice; device may return */ }
  renderMidi();
}
function passes(e, ch) {
  if (S.midiIn && e.target && e.target.id !== S.midiIn) return false;
  if (S.midiCh && ch !== S.midiCh) return false;
  return true;
}
function coreHandlesMidi() { var sp = SP(); return !!(sp && sp.midi && sp.midi.connected && sp.engine); }
function isRecording() {
  if (!window.galaSparkPlaying) return false;
  try { var lab = window.galaSparkLab; var a = lab && lab.armTrack && lab.armTrack(); return !!(a && a.role !== 'drums'); } catch (e) { return false; }
}
function fallbackNoteOn(m, vel) {
  var sp = SP();
  if (sp && sp.engine) { sp.engine.noteOn(m, vel / 127, { src: 'hwmidi', key: m }); return; }
  try { if (window.SparkKeys) SparkKeys.noteOn(m); } catch (e) {}
}
function fallbackNoteOff(m) {
  var sp = SP();
  if (sp && sp.engine) { sp.engine.noteOff(m, 'hwmidi'); return; }
  try { if (window.SparkKeys) SparkKeys.noteOff(m); } catch (e) {}
}
function onMidiMessage(e) {
  var d = e.data; if (!d || !d.length) return;
  var st = d[0]; if (st >= 0xF0) return;
  var cmd = st & 0xF0, ch = (st & 0x0F) + 1, a = d[1] | 0, b = d.length > 2 ? d[2] | 0 : 0;
  if (!passes(e, ch)) return;
  act.count++;
  var sp = SP(), core = coreHandlesMidi();
  try {
    if (cmd === 0x90 && b > 0) {
      act.note = noteName(a) + ' (' + a + ')'; act.vel = String(b);
      heldByKey[a] = { t0: performance.now(), rec: isRecording() };
      H.log.notes.push({ on: true, midi: a, vel: b, ch: ch, core: core, t: Date.now() });
      if (!core) fallbackNoteOn(a, b);
    } else if (cmd === 0x80 || (cmd === 0x90 && b === 0)) {
      H.log.notes.push({ on: false, midi: a, ch: ch, sustain: sustainDown, t: Date.now() });
      if (sustainDown) {
        var h = heldByKey[a]; if (h && h.rec) sustainedCaps.push({ midi: a, t0: h.t0 });
      } else delete heldByKey[a];
      if (!core) { if (!sustainDown) fallbackNoteOff(a); else fallbackSustained.push(a); }
    } else if (cmd === 0xB0) {
      if (a === 64) {
        var down = b >= 64; act.sustain = down ? 'Down' : 'Off';
        if (sustainDown && !down) pedalReleased();
        sustainDown = down;
        if (!core && sp && sp.engine) sp.engine.setPedal(down);
      } else if (a === 1) {
        act.mod = b; if (!core && sp && sp.engine) sp.engine.setMod(b / 127);
      } else if (a === 123 || a === 120) {
        panic(false);
      }
    } else if (cmd === 0xE0) {
      var v14 = (b << 7) | a; act.bend = +(((v14 - 8192) / 8192)).toFixed(2);
      if (!core && sp && sp.engine) sp.engine.setBend((v14 - 8192) / 8192);
    }
  } catch (err) { oops('midi', err); }
  if (H.log.notes.length > 60) H.log.notes.shift();
  H.log.midi.push([st, a, b]); if (H.log.midi.length > 40) H.log.midi.shift();
  renderActivity();
}
var fallbackSustained = [];
function pedalReleased() {
  var sp = SP();
  fallbackSustained.forEach(function (m) { fallbackNoteOff(m); }); fallbackSustained = [];
  if (!coreHandlesMidi() && sp && sp.engine) sp.engine.setPedal(false);
  /* sustain-aware recording: extend recorded notes that were held by the pedal until the pedal lifts */
  if (sustainedCaps.length) {
    try {
      var lab = window.galaSparkLab, t = lab && lab.armTrack && lab.armTrack();
      var tempo = (lab && lab.getP && lab.getP().tempo) || 96, sd = 60 / tempo / 4;
      if (t && t.events) {
        sustainedCaps.forEach(function (c) {
          var heldSteps = (performance.now() - c.t0) / 1000 / sd;
          for (var i = t.events.length - 1; i >= 0; i--) { var ev = t.events[i]; if (ev.midi === c.midi) { ev.len = Math.max(ev.len || 1, Math.min(64, Math.round(heldSteps) || 1)); break; } }
        });
        try { lab.saveProj(); lab.renderTracks(); } catch (e) {}
      }
    } catch (e) { oops('sustain-rec', e); }
    H.sustainExtensions = (H.sustainExtensions || 0) + sustainedCaps.length;
    sustainedCaps = [];
  }
  heldByKey = {};
}
function panic(fromButton) {
  var sp = SP();
  try { if (sp && sp.engine) sp.engine.allOff(true); } catch (e) {}
  try { if (window.SparkKeys && SparkKeys.recorder && SparkKeys.recorder.closeAll) SparkKeys.recorder.closeAll(); } catch (e) {}
  sustainDown = false; heldByKey = {}; sustainedCaps = []; fallbackSustained = [];
  act.sustain = 'Off'; act.note = fromButton ? 'All notes off' : act.note;
  renderActivity();
}

/* ======================= UI ======================= */
var CSS = [
'#shwPanel{position:fixed;z-index:99992;left:8px;right:8px;bottom:8px;top:var(--saw-dock-bottom,172px);overflow:auto;-webkit-overflow-scrolling:touch;background:#0b1020;color:#f1f4fa;border:1px solid rgba(201,162,39,.55);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.6);padding:12px;font:15px/1.45 system-ui,-apple-system,sans-serif;box-sizing:border-box}',
'#shwPanel[hidden]{display:none!important}',
'#shwPanel *{box-sizing:border-box}',
'#shwPanel .shw-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap}',
'#shwPanel h2{margin:0;font-size:18px;color:#FFD968}',
'#shwPanel .shw-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px}',
'#shwPanel section.shw-card{background:#111833;border:1px solid rgba(125,238,252,.25);border-radius:14px;padding:12px;min-width:0}',
'#shwPanel h3{margin:0 0 8px;font-size:16px;color:#7deefc}',
'#shwPanel label.shw-l{display:block;font-weight:600;margin:10px 0 4px}',
'#shwPanel select,#shwPanel button{min-height:44px;min-width:44px;border-radius:10px;font:600 15px system-ui,sans-serif}',
'#shwPanel select{width:100%;max-width:100%;background:#0b1020;color:#f1f4fa;border:1px solid rgba(125,238,252,.45);padding:0 10px}',
'#shwPanel button{background:#1a2446;color:#f1f4fa;border:1px solid rgba(125,238,252,.45);padding:0 14px;cursor:pointer}',
'#shwPanel button[aria-pressed="true"]{background:#C9A227;color:#14100a;border-color:#C9A227}',
'#shwPanel button.shw-close{background:#C9A227;color:#14100a;border-color:#C9A227;font-weight:800;min-width:88px}',
'#shwPanel button:focus-visible,#shwPanel select:focus-visible,#shwPanel input:focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
'#shwPanel .shw-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}',
'#shwPanel input[type=range]{width:100%;height:44px;margin:0;accent-color:#C9A227}',
'#shwPanel .shw-status{margin:8px 0 0;color:#c9d4e6;font-size:14px;overflow-wrap:anywhere}',
'#shwPanel .shw-meter{position:relative;height:18px;border-radius:9px;background:#070b16;border:1px solid rgba(255,255,255,.15);overflow:hidden;margin-top:8px}',
'#shwMeterFill{height:100%;width:0;background:linear-gradient(90deg,#39d5e8 0%,#39d5e8 70%,#C9A227 88%,#e5484d 100%)}',
'#shwClip.shw-lit{color:#fff;background:#e5484d;border-color:#e5484d}',
'#shwClip{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.25);font-weight:700}',
'#shwPanel .shw-readout{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-top:8px}',
'#shwPanel .shw-readout div{background:#070b16;border-radius:10px;padding:8px 10px;min-height:44px}',
'#shwPanel .shw-readout span{display:block;font-size:12px;color:#9fb4c4;letter-spacing:.06em;text-transform:uppercase}',
'#shwPanel .shw-readout b{font-size:16px;color:#FFD968}',
'#shwPanel .shw-compat{margin-top:10px;padding:10px;border-radius:10px;background:#070b16;border-left:4px solid #C9A227;font-size:14px}',
'#shwPanel ul.shw-list{margin:6px 0 0;padding-left:20px;font-size:14px;color:#c9d4e6}',
'#shwPanel .shw-quick button{flex:1 1 auto;min-height:44px;min-width:44px}',
'#shwPanel span.shw-l{display:block;font-weight:600;margin:10px 0 4px}',
'#shwPanel select:disabled{opacity:.7}',
'@media (prefers-reduced-motion:reduce){#shwPanel *,#shwMeterFill{transition:none!important;animation:none!important}}'
].join('\n');
function style() { if ($('shwStyle')) return; var s = document.createElement('style'); s.id = 'shwStyle'; s.textContent = CSS; document.head.appendChild(s); }

var panel = null, isOpenFlag = false;
function build() {
  if (panel) return panel;
  style();
  panel = document.createElement('div');
  panel.id = 'shwPanel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Devices / I/O — external microphone and MIDI keyboard');
  var chOpts = '<option value="0">All Channels</option>'; for (var c = 1; c <= 16; c++) chOpts += '<option value="' + c + '">Channel ' + c + '</option>';
  panel.innerHTML =
    '<div class="shw-head"><h2>🎛 Devices / I/O</h2><button type="button" class="shw-close" id="shwClose" aria-label="Close Devices / I/O and return to the Arranger">Close</button></div>' +
    '<div class="shw-grid">' +
    '<section class="shw-card" aria-labelledby="shwMicH"><h3 id="shwMicH">🎙️ Microphone / Audio Input (iPhone, External &amp; Bluetooth)</h3>' +
      '<span class="shw-l" id="shwMicSrcL">Recording microphone</span><div class="shw-row shw-quick" role="group" aria-labelledby="shwMicSrcL">' +
      '<button type="button" id="shwSrcDevice" aria-pressed="false">📱 iPhone / Device Mic</button>' +
      '<button type="button" id="shwSrcExternal" aria-pressed="false">🎙️ External Mic</button>' +
      '<button type="button" id="shwSrcBluetooth" aria-pressed="false">🎧 Bluetooth Mic</button></div>' +
      '<label class="shw-l" for="shwMicSel">Microphone input</label><select id="shwMicSel"><option value="">System default microphone</option></select>' +
      '<div class="shw-row"><button type="button" id="shwMicRefresh">🔄 Refresh / Enable Mic</button>' +
      '<button type="button" id="shwRaw" aria-pressed="true">🎚️ Studio Raw (External Mic): ON</button></div>' +
      '<p class="shw-status" id="shwRawNote">Studio Raw turns off echo cancellation, noise suppression and auto gain, and asks for mono 48 kHz, so vocals and acoustic instruments record cleanly.</p>' +
      '<label class="shw-l" for="shwGain">Input gain trim: <b id="shwGainVal">0 dB</b></label><input type="range" id="shwGain" min="-24" max="24" step="1" value="0" aria-label="Input gain trim in decibels">' +
      '<div class="shw-meter" role="meter" aria-label="Input level" id="shwMeter" aria-valuemin="-60" aria-valuemax="0"><div id="shwMeterFill"></div></div>' +
      '<div class="shw-row"><span id="shwDb">Level: — dB</span><span id="shwClip">CLIP: no</span></div>' +
      '<div class="shw-row"><button type="button" id="shwMonitor" aria-pressed="false">🎧 Direct Monitor: OFF</button><span class="shw-status">Use headphones for monitor</span></div>' +
      '<p class="shw-status" id="shwMicMsg" role="status">Plug in a USB-C / Lightning mic or audio interface, then press Refresh / Enable Mic to show its name.</p>' +
      '<ul class="shw-list" id="shwMicList" aria-label="Detected audio inputs"></ul>' +
    '</section>' +
    '<section class="shw-card" aria-labelledby="shwOutH"><h3 id="shwOutH">🎧 Headphones &amp; Bluetooth Output</h3>' +
      '<span class="shw-l" id="shwOutModeL">Listen through</span><div class="shw-row shw-quick" role="group" aria-labelledby="shwOutModeL">' +
      '<button type="button" id="shwOutDefault" aria-pressed="true">🔊 System Default</button>' +
      '<button type="button" id="shwOutWired" aria-pressed="false">🎧 Wired Headphones</button>' +
      '<button type="button" id="shwOutBluetooth" aria-pressed="false">🔵 Bluetooth</button></div>' +
      '<label class="shw-l" for="shwOutSel">Audio output</label><select id="shwOutSel"><option value="">System default output</option></select>' +
      '<p class="shw-status" id="shwOutStatus" role="status"></p>' +
      '<p class="shw-compat" id="shwOutNote"></p>' +
      '<ul class="shw-list" id="shwOutList" aria-label="Detected audio outputs"></ul>' +
    '</section>' +
    '<section class="shw-card" aria-labelledby="shwMidiH"><h3 id="shwMidiH">🎹 External MIDI Keyboard (USB &amp; Bluetooth)</h3>' +
      '<div class="shw-row"><button type="button" id="shwMidiConnect">🎹 Connect MIDI Keyboards</button><button type="button" id="shwPanic">⛔ Panic / All Notes Off</button></div>' +
      '<label class="shw-l" for="shwMidiIn">MIDI input</label><select id="shwMidiIn"><option value="">All Connected MIDI Keyboards</option></select>' +
      '<label class="shw-l" for="shwMidiCh">MIDI channel</label><select id="shwMidiCh">' + chOpts + '</select>' +
      '<div class="shw-readout" aria-live="polite" id="shwActivity">' +
        '<div><span>Last note</span><b id="shwActNote">—</b></div><div><span>Velocity</span><b id="shwActVel">—</b></div>' +
        '<div><span>Sustain (CC64)</span><b id="shwActSus">Off</b></div><div><span>Mod wheel (CC1)</span><b id="shwActMod">0</b></div>' +
        '<div><span>Pitch bend</span><b id="shwActBend">0.00</b></div><div><span>Messages</span><b id="shwActCount">0</b></div></div>' +
      '<p class="shw-status" id="shwMidiStatus" role="status"></p>' +
      '<ul class="shw-list" id="shwMidiList" aria-label="Connected MIDI keyboards"></ul>' +
      '<p class="shw-compat" id="shwCompat"></p>' +
    '</section></div>';
  document.body.appendChild(panel);
  $('shwClose').addEventListener('click', function () { close(); });
  $('shwMicRefresh').addEventListener('click', function () { startInput(); });
  $('shwMicSel').addEventListener('change', function () { S.micId = this.value || ''; S.micPref = !S.micId ? '' : currentPrefFromSelection(); save(); syncLegacyMic(); if (mon.on) startInput(); renderMicStatus(); });
  $('shwRaw').addEventListener('click', function () { S.studioRaw = !S.studioRaw; save(); renderRaw(); if (mon.on) startInput(); });
  $('shwGain').addEventListener('input', function () {
    S.gainDb = Math.max(-24, Math.min(24, +this.value || 0)); save();
    $('shwGainVal').textContent = (S.gainDb > 0 ? '+' : '') + S.gainDb + ' dB';
    if (mon.gain) mon.gain.gain.value = dbToGain(S.gainDb);
    trimNodes.forEach(function (g) { try { g.gain.value = dbToGain(S.gainDb); } catch (e) {} });
  });
  $('shwMonitor').addEventListener('click', function () { setMonitor(!mon.monitorOn); });
  $('shwMidiConnect').addEventListener('click', function () { connectMidi(true); });
  $('shwSrcDevice').addEventListener('click', function () { chooseMicSource('device'); });
  $('shwSrcExternal').addEventListener('click', function () { chooseMicSource('external'); });
  $('shwSrcBluetooth').addEventListener('click', function () { chooseMicSource('bluetooth'); });
  $('shwOutDefault').addEventListener('click', function () { chooseOutput('default'); });
  $('shwOutWired').addEventListener('click', function () { chooseOutput('wired'); });
  $('shwOutBluetooth').addEventListener('click', function () { chooseOutput('bluetooth'); });
  $('shwOutSel').addEventListener('change', function () {
    S.outId = this.value || '';
    var d = outInputs.filter(function (x) { return x.deviceId === S.outId; })[0];
    S.outMode = !S.outId ? 'default' : (d && isBtLabel(d.label) ? 'bluetooth' : (d && WIRED_OUT_RE.test(d.label) && !SPEAKER_RE.test(d.label) ? 'wired' : 'custom'));
    save(); applyOutput();
  });
  $('shwPanic').addEventListener('click', function () { panic(true); });
  $('shwMidiIn').addEventListener('change', function () { S.midiIn = this.value || ''; save(); try { var sp = SP(); if (sp && sp.midi) sp.midi.select(S.midiIn); } catch (e) {} renderMidi(); });
  $('shwMidiCh').addEventListener('change', function () { S.midiCh = this.value | 0; save(); try { var sp = SP(); if (sp && sp.midi) sp.midi.channel(S.midiCh); } catch (e) {} renderMidi(); });
  /* keep in sync if the older mic pickers change */
  var legacy = $('micSel'); if (legacy) legacy.addEventListener('change', function () { if (legacy.value !== S.micId && (!legacy.value || micInputs.some(function (d) { return d.deviceId === legacy.value; }))) { S.micId = legacy.value; save(); renderMic(); } });
  $('shwGain').value = S.gainDb; $('shwGainVal').textContent = (S.gainDb > 0 ? '+' : '') + S.gainDb + ' dB';
  $('shwMidiCh').value = String(S.midiCh || 0);
  renderRaw();
  return panel;
}
function micMsg(t) { var m = $('shwMicMsg'); if (m) m.textContent = t; }
function renderRaw() { var b = $('shwRaw'); if (!b) return; b.setAttribute('aria-pressed', String(S.studioRaw)); b.textContent = '🎚️ Studio Raw (External Mic): ' + (S.studioRaw ? 'ON' : 'OFF'); }
function renderMic() {
  if (!panel) return;
  var sel = $('shwMicSel'), cur = S.micId;
  sel.innerHTML = '<option value="">System default microphone</option>';
  var ul = $('shwMicList'); ul.innerHTML = '';
  micInputs.forEach(function (d, i) {
    var name = d.label || ('Microphone ' + (i + 1) + ' (name hidden until mic access is allowed)');
    if (d.deviceId !== 'communications') { var o = document.createElement('option'); o.value = d.deviceId; o.textContent = name; sel.appendChild(o); }
    var li = document.createElement('li'); li.textContent = name + (isBtLabel(d.label) ? ' — Bluetooth' : (d.deviceId !== 'default' && isBuiltinLabel(d.label) ? ' — built-in' : (isExternalLabel(d.label) ? ' — external' : ''))); ul.appendChild(li);
  });
  sel.value = cur; if (sel.value !== cur) sel.value = '';
  renderMicQuick();
  renderMicStatus();
}
function renderMicStatus() {
  if (!panel) return;
  var lab = S.micId ? (micLabelOf(S.micId) || 'selected microphone') : 'System default microphone';
  var t = 'Recording input: ' + lab + (mon.on ? ' · input live, meter running.' : ' · press Refresh / Enable Mic to start the live meter.');
  if (!micLabelsVisible && micInputs.length) t += ' Device names appear after you allow microphone access once.';
  if (H.lastHotPlug) t += ' New device detected: ' + H.lastHotPlug + (S.micPref === 'device' ? ' (your iPhone / Device Mic choice stays selected).' : '.');
  if (micSrcNote) t += ' ' + micSrcNote;
  if (micPermission !== 'denied') micMsg(t);
}
function paintMeter(peak, db, clip) {
  var f = $('shwMeterFill'); if (!f) return;
  var pct = db === -Infinity ? 0 : Math.max(0, Math.min(100, (db + 60) / 60 * 100));
  if (peak > 0 && db === -Infinity) pct = 0;
  var pdb = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
  pct = pdb === -Infinity ? 0 : Math.max(0, Math.min(100, (pdb + 60) / 60 * 100));
  f.style.width = pct.toFixed(1) + '%';
  $('shwDb').textContent = 'Level: ' + (db === -Infinity ? '—' : db.toFixed(1)) + ' dB' + (pdb === -Infinity ? '' : ' · peak ' + pdb.toFixed(1) + ' dB');
  var c = $('shwClip'); c.textContent = clip ? 'CLIP: yes' : 'CLIP: no'; c.classList.toggle('shw-lit', !!clip);
}
function isIOS() { var ua = navigator.userAgent || ''; return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function renderMidi() {
  if (!panel) return;
  midiSupported = typeof navigator.requestMIDIAccess === 'function';
  if (!midiSupported) midiStatus = 'unsupported';
  var sel = $('shwMidiIn'); sel.innerHTML = '<option value="">All Connected MIDI Keyboards</option>';
  var ul = $('shwMidiList'); ul.innerHTML = '';
  var names = [];
  midiInputs.forEach(function (d) {
    var label = d.name + (d.manufacturer ? ' — ' + d.manufacturer : '');
    var o = document.createElement('option'); o.value = d.id; o.textContent = label; sel.appendChild(o);
    var li = document.createElement('li'); li.textContent = label + (d.state === 'disconnected' ? ' (disconnected)' : ''); ul.appendChild(li);
    if (d.state !== 'disconnected') names.push(d.name);
  });
  sel.value = S.midiIn || ''; if (sel.selectedIndex < 0) sel.value = '';
  sel.disabled = !midiSupported; $('shwMidiCh').disabled = !midiSupported;
  var st = $('shwMidiStatus'), cp = $('shwCompat');
  var compatTail = ' USB-C / Lightning external microphones and audio interfaces work right here in Safari.';
  if (!midiSupported) {
    st.textContent = 'Web MIDI is not available in this browser.';
    cp.textContent = (isIOS() ? 'This browser (such as standard iOS Safari) does not support Web MIDI. ' : 'This browser does not support Web MIDI. ') +
      'USB / Bluetooth MIDI keyboards require Chrome, Edge, Opera or Firefox on desktop/Android, or a Web MIDI browser on iOS, until the native App Store version.' + compatTail;
  } else if (midiStatus === 'denied') {
    st.textContent = 'MIDI access was not granted. Allow MIDI for this site and press Connect MIDI Keyboards again.';
    cp.textContent = 'USB and Bluetooth MIDI keyboards connect through Web MIDI in Chrome, Edge, Opera and Firefox.' + compatTail;
  } else if (MA && names.length) {
    st.textContent = 'Connected: ' + names.join(', ');
    cp.textContent = 'Play your keyboard: notes sound with Spark’s active instrument and record into the armed Arranger layer while the jam is playing.' + compatTail;
  } else if (MA) {
    st.textContent = 'Ready — plug in a USB or Bluetooth MIDI keyboard.';
    cp.textContent = 'Keyboards appear here automatically when plugged in (USB or paired Bluetooth MIDI).' + compatTail;
  } else {
    st.textContent = 'Press Connect MIDI Keyboards to let Spark see your USB or Bluetooth MIDI keyboard.';
    cp.textContent = 'Web MIDI is supported in this browser. USB and Bluetooth MIDI keyboards work in Chrome, Edge, Opera and Firefox on desktop/Android.' + compatTail;
  }
}
function renderActivity() {
  if (!panel) return;
  $('shwActNote').textContent = act.note; $('shwActVel').textContent = act.vel; $('shwActSus').textContent = act.sustain;
  $('shwActMod').textContent = String(act.mod); $('shwActBend').textContent = (act.bend > 0 ? '+' : '') + act.bend.toFixed(2); $('shwActCount').textContent = String(act.count);
}

/* ---- Windows dock button ---- */
function dockBtn() {
  var d = $('sawDock'); if (!d) return null;
  var b = d.querySelector('button[data-saw="devices"]');
  if (!b) {
    b = document.createElement('button'); b.type = 'button'; b.className = 'saw-win';
    b.setAttribute('data-saw', 'devices'); b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Devices / I/O window');
    var ic = document.createElement('span'); ic.setAttribute('aria-hidden', 'true'); ic.textContent = '🎛';
    b.appendChild(ic); b.appendChild(document.createTextNode('Devices / I/O'));
    b.addEventListener('click', function (e) { e.stopPropagation(); if (isOpenFlag) close(); else open(); });
    d.appendChild(b);
  }
  var want = String(isOpenFlag);
  if (b.getAttribute('aria-pressed') !== want) b.setAttribute('aria-pressed', want);
  return b;
}
function open() {
  build();
  try { var W = window.sparkArrangerWorkspaceV1; if (W && W.close) W.close(); } catch (e) {}
  panel.hidden = false; isOpenFlag = true;
  try { var dk = $('sawDock'); if (dk) document.documentElement.style.setProperty('--saw-dock-bottom', Math.round(dk.getBoundingClientRect().bottom + 6) + 'px'); } catch (e) {}
  dockBtn();
  enumerateMics(); enumerateOutputs(); renderMidi(); renderActivity();
  if (midiSupported && !MA) {
    /* connect without prompting when permission was already granted; otherwise wait for the Connect button */
    try {
      if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'midi', sysex: false }).then(function (p) { if (p && p.state === 'granted') connectMidi(false); }, function () {});
    } catch (e) {}
  }
}
function close() {
  if (!panel) return;
  panel.hidden = true; isOpenFlag = false;
  if (mon.monitorOn) setMonitor(false);
  stopInput();
  dockBtn();
}
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpenFlag) { e.stopPropagation(); close(); } }, true);
/* opening any other Windows-dock tool closes Devices */
document.addEventListener('click', function (e) {
  if (!isOpenFlag) return;
  var b = e.target && e.target.closest && e.target.closest('#sawDock button.saw-win');
  if (b && b.getAttribute('data-saw') !== 'devices') close();
}, true);

/* ======================= MIC QUICK SOURCES (Dec 24 follow-up) ======================= */
var micSrcNote = '';
function chooseMicSource(pref) {
  S.micPref = pref;
  var id = findMicFor(pref);
  if (pref === 'device') { S.micId = id || ''; micSrcNote = id ? '' : 'Using the default device microphone (the built-in iPhone / device mic unless the system routes another mic as default).'; }
  else if (id) { S.micId = id; micSrcNote = ''; }
  else {
    micSrcNote = micLabelsVisible ? ('No ' + (pref === 'bluetooth' ? 'Bluetooth mic / headset' : 'external USB-C / Lightning mic or audio interface') + ' found — connect it and it appears here automatically. Recording stays on ' + (S.micId ? (micLabelOf(S.micId) || 'the selected microphone') : 'the device microphone') + '.') : ('Press Refresh / Enable Mic once so Spark can see device names, then pick ' + (pref === 'bluetooth' ? 'Bluetooth Mic' : 'External Mic') + ' again.');
    if (micLabelsVisible) S.micPref = currentPrefFromSelection();
  }
  save(); syncLegacyMic(); renderMic();
  if (mon.on) startInput();
}
function renderMicQuick() {
  if (!panel) return;
  var pref = S.micPref;
  if (!pref) pref = currentPrefFromSelection();
  if (!pref && !S.micId) pref = 'device';
  [['shwSrcDevice', 'device'], ['shwSrcExternal', 'external'], ['shwSrcBluetooth', 'bluetooth']].forEach(function (p) { var b = $(p[0]); if (b) b.setAttribute('aria-pressed', String(pref === p[1])); });
}

/* ======================= AUDIO OUTPUT (headphones / Bluetooth / speaker) ======================= */
var outInputs = [], outSupported = false, liveCtxs = [], sinkLog = [];
function sinkSupported() {
  var AC = window.AudioContext || window.webkitAudioContext;
  return !!((AC && AC.prototype && typeof AC.prototype.setSinkId === 'function') || (window.HTMLMediaElement && HTMLMediaElement.prototype && typeof HTMLMediaElement.prototype.setSinkId === 'function'));
}
(function trackContexts() {
  if (typeof Reflect === 'undefined' || !Reflect.construct) return;
  ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
    var O = window[n]; if (typeof O !== 'function' || O.__shwTracked) return;
    var W = function () { var c = Reflect.construct(O, Array.prototype.slice.call(arguments), new.target || O); try { liveCtxs.push(c); if (S.outId && typeof c.setSinkId === 'function') c.setSinkId(S.outId).catch(function () {}); } catch (e) {} return c; };
    try { Object.setPrototypeOf(W, O); W.prototype = O.prototype; W.__shwTracked = true; window[n] = W; } catch (e) { oops('trackCtx', e); }
  });
})();
function allContexts() {
  var list = liveCtxs.slice();
  try { var lab = window.galaSparkLab, a = lab && lab.ac; if (typeof a === 'function') a = a(); if (a && list.indexOf(a) < 0) list.push(a); } catch (e) {}
  [mon.ctx, trimCtx].forEach(function (c) { if (c && list.indexOf(c) < 0) list.push(c); });
  return list.filter(function (c) { return c && c.state !== 'closed'; });
}
function enumerateOutputs(devs) {
  outSupported = sinkSupported();
  var set = function (ds) {
    outInputs = ds.filter(function (d) { return d.kind === 'audiooutput'; }).map(function (d) { return { deviceId: d.deviceId, label: d.label || '', groupId: d.groupId || '' }; });
    if (S.outId && outInputs.length && !outInputs.some(function (d) { return d.deviceId === S.outId; })) { S.outId = ''; save(); applyOutput(); }
    else if (!S.outId && (S.outMode === 'wired' || S.outMode === 'bluetooth') && outSupported) { var m = matchOutput(S.outMode); if (m) { S.outId = m; save(); applyOutput(); } }
    renderOutputs();
  };
  if (devs) { set(devs); return Promise.resolve(outInputs); }
  if (!md || !md.enumerateDevices) return Promise.resolve([]);
  return md.enumerateDevices().then(function (ds) { set(ds); return outInputs; }, function () { return []; });
}
function matchOutput(mode) {
  var real = outInputs.filter(function (d) { return d.deviceId !== 'default' && d.deviceId !== 'communications'; });
  if (mode === 'bluetooth') { var b = real.filter(function (d) { return isBtLabel(d.label); }); if (!b.length) b = outInputs.filter(function (d) { return isBtLabel(d.label); }); return b.length ? b[b.length - 1].deviceId : ''; }
  if (mode === 'wired') {
    var w = real.filter(function (d) { return d.label && !isBtLabel(d.label) && WIRED_OUT_RE.test(d.label) && !SPEAKER_RE.test(d.label); });
    if (!w.length) w = real.filter(function (d) { return d.label && !isBtLabel(d.label) && !SPEAKER_RE.test(d.label); });
    return w.length ? w[0].deviceId : '';
  }
  return '';
}
function chooseOutput(mode) {
  S.outMode = mode;
  S.outId = mode === 'default' ? '' : matchOutput(mode);
  save(); applyOutput();
}
function applyOutput() {
  var id = S.outId || '';
  var jobs = [];
  if (sinkSupported()) {
    allContexts().forEach(function (c) { if (typeof c.setSinkId === 'function') { try { jobs.push(Promise.resolve(c.setSinkId(id)).then(function () { sinkLog.push({ kind: 'context', id: id, ok: true }); }, function (e) { sinkLog.push({ kind: 'context', id: id, ok: false, err: e && e.name }); })); } catch (e) {} } });
    if (window.HTMLMediaElement && typeof HTMLMediaElement.prototype.setSinkId === 'function') {
      Array.prototype.forEach.call(document.querySelectorAll('audio,video'), function (m) { try { jobs.push(Promise.resolve(m.setSinkId(id)).then(function () { sinkLog.push({ kind: 'media', id: id, ok: true }); }, function (e) { sinkLog.push({ kind: 'media', id: id, ok: false, err: e && e.name }); })); } catch (e) {} });
    }
  }
  if (sinkLog.length > 60) sinkLog.splice(0, sinkLog.length - 60);
  return Promise.all(jobs).then(function () { renderOutputs(); });
}
function outLabelOf(id) { for (var i = 0; i < outInputs.length; i++) if (outInputs[i].deviceId === id) return outInputs[i].label; return ''; }
function renderOutputs() {
  if (!panel) return;
  outSupported = sinkSupported();
  var sel = $('shwOutSel'); sel.innerHTML = '<option value="">System default output</option>';
  var ul = $('shwOutList'); ul.innerHTML = '';
  outInputs.forEach(function (d, i) {
    if (d.deviceId === 'communications') return;
    var name = d.label || ('Output ' + (i + 1) + ' (name hidden until audio access is allowed)');
    var o = document.createElement('option'); o.value = d.deviceId; o.textContent = name; sel.appendChild(o);
    var li = document.createElement('li'); li.textContent = name + (isBtLabel(d.label) ? ' — Bluetooth' : ''); ul.appendChild(li);
  });
  sel.value = S.outId || ''; if (sel.value !== (S.outId || '')) sel.value = '';
  sel.disabled = !outSupported;
  [['shwOutDefault', 'default'], ['shwOutWired', 'wired'], ['shwOutBluetooth', 'bluetooth']].forEach(function (p) { $(p[0]).setAttribute('aria-pressed', String(S.outMode === p[1])); });
  var modeName = S.outMode === 'wired' ? 'Wired Headphones' : (S.outMode === 'bluetooth' ? 'Bluetooth' : (S.outMode === 'custom' ? 'Selected output' : 'System Default'));
  var st = $('shwOutStatus'), note = $('shwOutNote');
  if (outSupported) {
    if (S.outMode === 'default') st.textContent = 'Output: System Default — Spark plays through whatever output your device is using.';
    else if (S.outId) st.textContent = 'Output: ' + modeName + ' → ' + (outLabelOf(S.outId) || 'selected output') + '. Spark playback is routed there.';
    else st.textContent = 'Output: ' + modeName + ' selected, but no matching output is listed yet. Connect it (or allow audio access with Refresh / Enable Mic) and Spark routes to it automatically; until then playback uses the system default.';
  } else {
    st.textContent = 'Output mode: ' + modeName + '. This browser lets the device, not web pages, choose the speaker, headphones or Bluetooth output.';
  }
  var lines = [];
  if (S.outMode === 'bluetooth') lines.push('Bluetooth adds delay and can echo your own voice: keep Direct Monitor OFF on Bluetooth and listen to playback only.');
  if (!outSupported) lines.push('On iPhone Safari, switch audio output between Bluetooth, headphones and speaker with the AirPlay / Audio button in iPhone Control Center.');
  lines.push('Spark records from whichever microphone you pick above — including the iPhone / Device Mic while you listen on Bluetooth or headphones.');
  note.textContent = lines.join(' ');
}
try { if (window.HTMLMediaElement && window.MutationObserver) new MutationObserver(function (muts) { if (!S.outId || typeof HTMLMediaElement.prototype.setSinkId !== 'function') return; muts.forEach(function (mu) { Array.prototype.forEach.call(mu.addedNodes || [], function (n) { if (!n || n.nodeType !== 1) return; var els = []; if (/^(AUDIO|VIDEO)$/.test(n.tagName)) els.push(n); if (n.querySelectorAll) els = els.concat(Array.prototype.slice.call(n.querySelectorAll('audio,video'))); els.forEach(function (m) { try { m.setSinkId(S.outId).catch(function () {}); } catch (e) {} }); }); }); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}

if (md && md.addEventListener) md.addEventListener('devicechange', function () { enumerateMics(); });
else if (md) md.ondevicechange = function () { enumerateMics(); };
installMicWrapper();

function boot() {
  build(); dockBtn(); enumerateMics().then(function () { syncLegacyMic(); enumerateOutputs(); if (S.outId) applyOutput(); }); renderMidi();
  setInterval(function () { try { installMicWrapper(); dockBtn(); } catch (e) {} }, 800);
  try {
    var d0 = $('sawDock');
    if (d0 && window.MutationObserver) new MutationObserver(function () { dockBtn(); }).observe(d0, { attributes: true, subtree: true, childList: true, attributeFilter: ['aria-pressed'] });
  } catch (e) {}
  /* if a MIDI permission was already granted, pick up keyboards quietly */
  if (midiSupported) { try { if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'midi', sysex: false }).then(function (p) { if (p && p.state === 'granted') connectMidi(false); }, function () {}); } catch (e) {} }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

H.open = open; H.close = close; H.isOpen = function () { return isOpenFlag; };
H.mic = {
  refresh: enumerateMics, enable: startInput, stop: stopInput,
  inputs: function () { return micInputs.slice(); },
  select: function (id) { S.micId = id || ''; save(); syncLegacyMic(); renderMic(); },
  selected: function () { return S.micId; },
  setStudioRaw: function (on) { S.studioRaw = !!on; save(); renderRaw(); }, studioRaw: function () { return S.studioRaw; },
  setGainDb: function (db) { S.gainDb = +db || 0; save(); }, gainDb: function () { return S.gainDb; },
  monitor: function () { return !!mon.monitorOn; }, live: function () { return !!mon.on; },
  chooseSource: chooseMicSource, source: function () { return S.micPref; }
};
H.output = { outputs: function () { return outInputs.slice(); }, supported: sinkSupported, mode: function () { return S.outMode; }, selected: function () { return S.outId; }, choose: chooseOutput, apply: applyOutput, sinkLog: function () { return sinkLog.slice(); }, contexts: function () { return allContexts().length; } };
H.midi = {
  connect: connectMidi, supported: function () { return typeof navigator.requestMIDIAccess === 'function'; }, status: function () { return midiStatus; },
  inputs: function () { return midiInputs.slice(); }, activity: function () { return JSON.parse(JSON.stringify(act)); },
  select: function (id) { S.midiIn = id || ''; save(); renderMidi(); }, channel: function (ch) { S.midiCh = ch | 0; save(); renderMidi(); },
  sustain: function () { return sustainDown; }, panic: function () { panic(true); }, handle: onMidiMessage
};
})();
