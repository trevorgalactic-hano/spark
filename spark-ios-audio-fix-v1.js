/* SPARK iOS AUDIO FIX v1.0.0 · Dec 24, 2026 · HB-70
   "I'm playing the instrument but not hearing any sound" (iPhone Safari, Silent Mode off, Safari audio icon showing).

   ROOT CAUSE (measured): Spark Engine v1 splices its mixer into the live output after the master:
     masterGain -> master analyser -> transport STOP gate -> Engine v1 mixer (… -> master "silence" gain) -> speakers.
   Pressing STOP (■) — or stopping a layer preview from the LAYERS rail — calls mixer.master.silence(30)
   (index.html, sparkEngineV1Integration: click on #stStop/#stPause). The mixer is only un-silenced by a click on
   #stPlay / #tpPlay / #songPlayBtn. Live instruments (Chord Player pads, Keyboard keys, Chord wheel, Guitar,
   drum pads) re-open the transport gate (spark-instruments-dec7 reopenGate) but never un-silence the Engine v1
   mixer, so after any Stop the notes are triggered (pads light up, oscillators start, AudioContext is "running",
   Safari shows the audio icon) while the output is multiplied by 0.

   FIX (additive, no existing file edited): on every user gesture that is not itself a Stop/Pause press, and
   whenever a live note is triggered through lab.perfKey / perfDrum / perfSparky, if nothing is playing:
     1. un-silence the Engine v1 mixer master (the actual cause),
     2. re-open the transport STOP gate if it is closed,
     3. resume every live AudioContext that is suspended/interrupted (iOS), and keep the iOS audio session
        on "playback" so the Ring/Silent switch does not mute Spark.
   Load AFTER spark-hardware-io-v1.js:  <script src="/spark-ios-audio-fix-v1.js"></script>
*/
(function () {
  'use strict';
  if (window.sparkIosAudioFixV1) return;
  var F = window.sparkIosAudioFixV1 = { version: '1.0.0', date: 'Dec 24, 2026', unsilenced: 0, gatesOpened: 0, resumes: 0, log: [] };
  var STOPSEL = '#stStop,#stPause,#sdStop,#sdStopP,[aria-label="Stop"],[aria-label="Pause"]';

  /* track every live AudioContext (covers contexts created after this file loads; earlier ones are reached via the lab) */
  var ctxs = [];
  try {
    if (typeof Reflect !== 'undefined' && Reflect.construct) {
      ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
        var O = window[n]; if (typeof O !== 'function' || O.__siafTracked) return;
        var W = function () { var c = Reflect.construct(O, Array.prototype.slice.call(arguments), new.target || O); try { ctxs.push(c); } catch (e) {} return c; };
        try { Object.setPrototypeOf(W, O); W.prototype = O.prototype; W.__siafTracked = true; window[n] = W; } catch (e) {}
      });
    }
  } catch (e) {}
  function allContexts() {
    var list = ctxs.slice();
    try { var L = window.galaSparkLab, a = L && L.ac; if (typeof a === 'function') a = a(); if (a && list.indexOf(a) < 0) list.push(a); } catch (e) {}
    try { var b = window.galaSparkEngineBridge, c = b && b.context && b.context(); if (c && list.indexOf(c) < 0) list.push(c); } catch (e) {}
    try { var an = window.galaSparkAnalyser; if (an && an.context && list.indexOf(an.context) < 0) list.push(an.context); } catch (e) {}
    return list;
  }
  function resumeAll() {
    allContexts().forEach(function (c) {
      try { if (c && c.state !== 'running' && c.state !== 'closed') { var p = c.resume(); if (p && p.catch) p.catch(function () {}); F.resumes++; } } catch (e) {}
    });
  }
  function setPlaybackSession() {
    try {
      if (!navigator.audioSession) return;
      var mic = false; try { mic = !!(window.sparkEngineDec10 && window.sparkEngineDec10.micOpen); } catch (e) {}
      if (!mic && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    } catch (e) {}
  }
  function anyPlaying() {
    try { if (window.galaSparkPlaying) return true; } catch (e) {}
    try { var L = window.galaSparkLab; if (L && L.isSongPlaying && L.isSongPlaying()) return true; } catch (e) {}
    return false;
  }
  function mixer() { try { var I = window.galaSparkEngineV1Integration; return I && I.mixer ? I.mixer : null; } catch (e) { return null; } }
  function gate() { try { var tp = window.galaSparkTransportPack; return tp && tp.gate ? tp.gate() : null; } catch (e) { return null; } }

  function restoreOutput(why) {
    resumeAll();
    if (anyPlaying()) return;               /* while the transport plays, STOP semantics stay exactly as they are */
    var m = mixer();
    try {
      if (m && m.master && typeof m.master.unsilence === 'function') {
        var s = m.master.output;            /* the mixer's "silence" gain is its master output node */
        if (!s || s.gain.value < 0.999) { m.master.unsilence(8); F.unsilenced++; F.log.push({ why: why, what: 'mixer', at: Math.round(performance.now()) }); }
      }
    } catch (e) {}
    try {
      var g = gate();
      if (g && g.gain.value < 0.999) {
        var t = g.context.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(1, t + 0.005);
        F.gatesOpened++; F.log.push({ why: why, what: 'gate', at: Math.round(performance.now()) });
      }
    } catch (e) {}
    if (F.log.length > 60) F.log.splice(0, F.log.length - 60);
  }
  F.restoreOutput = restoreOutput;
  F.status = function () {
    var m = mixer(), g = gate();
    return { mixerSilence: m && m.master && m.master.output ? +m.master.output.gain.value.toFixed(4) : null, gate: g ? +g.gain.value.toFixed(4) : null,
      contexts: allContexts().map(function (c) { return c.state; }), unsilenced: F.unsilenced, gatesOpened: F.gatesOpened };
  };

  function isStop(e) { var t = e && e.target; return !!(t && t.closest && t.closest(STOPSEL)); }
  function onGesture(e) { setPlaybackSession(); if (isStop(e)) { resumeAll(); return; } restoreOutput(e.type); }
  ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, onGesture, { capture: true, passive: true });
  });
  /* a Stop press must still silence playback: re-check shortly after it, and do nothing else */
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { resumeAll(); } });
  window.addEventListener('pageshow', function () { resumeAll(); });

  /* live-note hooks: any programmatic/MIDI note also restores the output */
  function hookLab() {
    var L = window.galaSparkLab; if (!L) return false;
    var done = true;
    ['perfKey', 'perfDrum', 'perfSparky'].forEach(function (fn) {
      var o = L[fn]; if (typeof o !== 'function') { done = false; return; }
      if (o.__siaf) return;
      var w = function () { try { restoreOutput(fn); } catch (e) {} return o.apply(this, arguments); };
      w.__siaf = true; L[fn] = w;
    });
    return done;
  }
  if (!hookLab()) { var n = 0, iv = setInterval(function () { if (hookLab() || ++n > 40) clearInterval(iv); }, 250); }
})();
