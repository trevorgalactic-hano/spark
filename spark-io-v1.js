/* ================================================================
   SPARK IO v1 — headphones, microphones and live vocal monitoring
   (Trevor's order, Dec 4, 2026: work with external headphones and
   microphones; play through the headphones, record from the
   device you're on; turn on monitor levels and hear your vocals
   while you record.)
   A compact AUDIO IO bar for Spark: pick any microphone the
   device offers (built-in, headset, USB — the browser lists them
   all), pick the headphone/output where the browser allows it,
   and flip MONITOR to hear yourself live through a level meter
   and a monitor fader while Spark's recorder captures the take.
   Music mode: echo cancellation, noise suppression and auto gain
   are turned OFF for the monitor/record path so a voice records
   the way it really sounds. Pure insertion on the lab's doors.
   ================================================================ */
(function(){
"use strict";
if(window.galaSparkIOV1) return;
var lab = window.galaSparkLab || null;

var state = { stream: null, src: null, monGain: null, analyser: null, monOn: false, raf: 0 };
function ac(){ var a = lab && lab.ac; if(typeof a === 'function') a = a(); if(a && a.createMediaStreamSource) return a; return state._ac || (state._ac = new (window.AudioContext || window.webkitAudioContext)()); }

var css = document.createElement('style');
css.textContent = [
 '#spioBar{position:fixed;left:50%;transform:translateX(-50%);bottom:86px;z-index:9400;background:#0c1017;border:1px solid rgba(201,162,39,.45);border-radius:14px;padding:10px 12px;color:#e8eef4;font:13px/1.45 system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);max-width:min(94vw,560px)}',
 '#spioBar h4{margin:0 0 6px;font-size:12px;letter-spacing:.12em;color:#C9A227}',
 '#spioBar select{background:#131a24;color:#e8eef4;border:1px solid rgba(57,213,232,.35);border-radius:8px;padding:6px;max-width:170px}',
 '#spioBar .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px}',
 '#spioBar button{background:#1a2432;color:#e8eef4;border:1px solid rgba(57,213,232,.4);border-radius:9px;padding:7px 10px;cursor:pointer;min-height:36px}',
 '#spioBar button.on{background:#C9A227;color:#14100a;border-color:#C9A227;font-weight:700}',
 '#spioMeter{width:130px;height:10px;background:#131a24;border-radius:5px;overflow:hidden}',
 '#spioMeterFill{height:100%;width:0%;background:linear-gradient(90deg,#39d5e8,#C9A227,#e5484d);transition:width .05s}',
 '#spioBtn{position:fixed;left:50%;transform:translateX(-50%);bottom:44px;z-index:9400;background:#0c1017;color:#C9A227;border:1px solid rgba(201,162,39,.55);border-radius:999px;padding:8px 14px;font:600 12.5px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.45)}',
 '#spioMsg{font-size:11.5px;color:#9fb4c4;min-height:14px}'
].join('\n');
document.head.appendChild(css);

var btn = document.createElement('button');
btn.id = 'spioBtn'; btn.type = 'button'; btn.textContent = '🎧 MIC & PHONES';
var bar = document.createElement('div');
bar.id = 'spioBar'; bar.style.display = 'none';
bar.innerHTML = '<h4>🎧 AUDIO IO — MIC, PHONES & MONITOR</h4>'
  + '<div class="row"><label>Mic <select id="spioMic"><option value="">Default microphone</option></select></label>'
  + '<label>Phones <select id="spioOut"><option value="">Default output</option></select></label></div>'
  + '<div class="row"><label>MIDI <select id="spioMidi"><option value="">All MIDI inputs</option></select></label><button id="spioMidiBtn" type="button">🎹 CONNECT MIDI</button></div>'
  + '<div class="row"><button id="spioMon" type="button">🎙️ MONITOR: OFF</button>'
  + '<label>Level <input id="spioLvl" type="range" min="0" max="100" value="80" style="width:90px"></label>'
  + '<div id="spioMeter"><div id="spioMeterFill"></div></div></div>'
  + '<div class="row" id="spioMsg">Pick a mic — headsets and USB mics appear after you allow microphone access once.</div>';
function mount(){
  if(!document.body){ setTimeout(mount, 300); return; }
  document.body.appendChild(btn); document.body.appendChild(bar);
  btn.addEventListener('click', function(){
    var open = bar.style.display !== 'none';
    bar.style.display = open ? 'none' : 'block';
    if(!open) refreshDevices();
  });
  bar.querySelector('#spioMon').addEventListener('click', toggleMonitor);
  bar.querySelector('#spioMidiBtn').addEventListener('click', connectMidi);
  bar.querySelector('#spioLvl').addEventListener('input', function(){
    if(state.monGain) state.monGain.gain.value = this.value / 100 * 1.2;
  });
  bar.querySelector('#spioOut').addEventListener('change', pickOutput);
}
mount();

function msg(t){ var m = bar.querySelector('#spioMsg'); if(m) m.textContent = t; }

async function refreshDevices(){
  try{
    var devs = await navigator.mediaDevices.enumerateDevices();
    var mic = bar.querySelector('#spioMic'), out = bar.querySelector('#spioOut');
    var curM = mic.value, curO = out.value;
    mic.innerHTML = '<option value="">Default microphone</option>';
    out.innerHTML = '<option value="">Default output</option>';
    devs.forEach(function(d, i){
      var o = document.createElement('option'); o.value = d.deviceId;
      if(d.kind === 'audioinput'){ o.textContent = d.label || ('Microphone ' + (mic.length)); mic.appendChild(o); }
      if(d.kind === 'audiooutput'){ o.textContent = d.label || ('Output ' + (out.length)); out.appendChild(o); }
    });
    mic.value = curM; out.value = curO;
  }catch(e){ msg('Device list unavailable in this browser.'); }
}
if(navigator.mediaDevices && navigator.mediaDevices.addEventListener){
  navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
}

async function pickOutput(){
  var id = bar.querySelector('#spioOut').value;
  var ctx = ac();
  try{
    if(id && typeof ctx.setSinkId === 'function'){ await ctx.setSinkId(id); msg('Playback now routes to the selected headphones/output.'); }
    else if(id){ msg('This browser keeps output on the system default — set your headphones as the device default and Spark will play there.'); }
  }catch(e){ msg('Output switch was refused by the browser; system default stays.'); }
}

async function toggleMonitor(){
  var b = bar.querySelector('#spioMon');
  if(state.monOn){ stopMonitor(); b.textContent = '🎙️ MONITOR: OFF'; b.classList.remove('on'); msg('Monitor off.'); return; }
  try{
    var micId = bar.querySelector('#spioMic').value;
    var constraints = { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } };
    if(micId) constraints.audio.deviceId = { exact: micId };
    state.stream = await navigator.mediaDevices.getUserMedia(constraints);
    var ctx = ac(); if(ctx.state === 'suspended') ctx.resume();
    state.src = ctx.createMediaStreamSource(state.stream);
    state.monGain = ctx.createGain();
    state.monGain.gain.value = (bar.querySelector('#spioLvl').value / 100) * 1.2;
    state.analyser = ctx.createAnalyser(); state.analyser.fftSize = 512;
    state.src.connect(state.monGain); state.monGain.connect(state.analyser); state.analyser.connect(ctx.destination);
    state.monOn = true;
    b.textContent = '🎙️ MONITOR: ON'; b.classList.add('on');
    msg('You are hearing yourself live. Headphones keep it clean — speakers can feed back.');
    refreshDevices();
    var data = new Uint8Array(state.analyser.fftSize);
    (function tick(){
      if(!state.monOn) return;
      state.analyser.getByteTimeDomainData(data);
      var peak = 0; for(var i = 0; i < data.length; i++){ var d = Math.abs(data[i] - 128) / 128; if(d > peak) peak = d; }
      var f = bar.querySelector('#spioMeterFill'); if(f) f.style.width = Math.min(100, peak * 140) + '%';
      state.raf = requestAnimationFrame(tick);
    })();
  }catch(e){
    msg('Microphone access was not granted — allow the mic for this site and your voice will monitor here.');
  }
}
function stopMonitor(){
  state.monOn = false;
  if(state.raf) cancelAnimationFrame(state.raf);
  try{ if(state.src) state.src.disconnect(); if(state.monGain) state.monGain.disconnect(); if(state.analyser) state.analyser.disconnect(); }catch(e){}
  if(state.stream){ state.stream.getTracks().forEach(function(t){ t.stop(); }); }
  state.stream = state.src = state.monGain = state.analyser = null;
  var f = bar.querySelector('#spioMeterFill'); if(f) f.style.width = '0%';
}

/* --- external MIDI: keyboards and boards (Trevor, Dec 4, 2026) ---
   Plug in any MIDI keyboard or board and play Spark's instruments
   with it. Notes route to the same keys engine the on-screen piano
   uses; devices appear and disappear live as they are plugged in. */
var midiAccess = null, midiWanted = '';
async function connectMidi(){
  if(!navigator.requestMIDIAccess){ msg('This browser has no Web MIDI — Chrome and Edge play MIDI boards with Spark.'); return; }
  try{
    midiAccess = await navigator.requestMIDIAccess({ sysex: false });
    midiAccess.onstatechange = refreshMidi;
    refreshMidi();
  }catch(e){ msg('MIDI access was not granted — the on-screen keys still play everything.'); }
}
function refreshMidi(){
  var sel = bar.querySelector('#spioMidi'); if(!sel || !midiAccess) return;
  var cur = sel.value;
  sel.innerHTML = '<option value="">All MIDI inputs</option>';
  var names = [];
  midiAccess.inputs.forEach(function(inp){
    var o = document.createElement('option'); o.value = inp.id; o.textContent = inp.name || 'MIDI device';
    sel.appendChild(o); names.push(inp.name || 'MIDI device');
    inp.onmidimessage = onMidiMessage;
  });
  sel.value = cur;
  if(names.length) msg('🎹 MIDI connected: ' + names.join(' · ') + ' — play your board and Spark answers.');
}
function onMidiMessage(e){
  var sel = bar.querySelector('#spioMidi');
  if(sel && sel.value && e.target && e.target.id !== sel.value) return;
  var d = e.data; if(!d || d.length < 3) return;
  var cmd = d[0] & 0xF0, note = d[1], vel = d[2];
  try{
    if(!window.SparkKeys) return;
    if(cmd === 0x90 && vel > 0){ SparkKeys.noteOn(note); }
    else if(cmd === 0x80 || (cmd === 0x90 && vel === 0)){ SparkKeys.noteOff(note); }
  }catch(err){}
}

window.galaSparkIOV1 = { version: '1.1.0', refreshDevices: refreshDevices, toggleMonitor: toggleMonitor, connectMidi: connectMidi };
})();
