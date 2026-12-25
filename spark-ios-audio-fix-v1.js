/* SPARK iOS AUDIO FIX v1.1.0 · Dec 25, 2026 · HB-70 + HB-81
   "I'm playing the instrument but not hearing any sound" (iPhone Safari).

   ROOT CAUSE 1 (HB-70, measured): Spark Engine v1 splices its mixer into the live output after the master:
     masterGain -> master analyser -> transport STOP gate -> Engine v1 mixer (… -> master "silence" gain) -> speakers.
   Pressing STOP (■) calls mixer.master.silence(30). Live instruments re-open the transport gate but the Engine v1
   mixer is only un-silenced by a click on #stPlay / #tpPlay / #songPlayBtn, so after any Stop the notes are
   triggered while the output is multiplied by 0.

   ROOT CAUSE 2 (HB-81, iPhone hardware routing): on iOS Safari the Web Audio output follows the page's audio
   session, which defaults to "ambient". Ambient audio is silenced by the iPhone Ring/Silent switch (and follows
   the ringer volume), while media apps keep playing. Nothing in Spark played an HTMLMediaElement, so on a real
   iPhone with the Silent switch on, every note was generated (AudioContext "running", pads lighting up) but the
   speaker stayed silent. Also, several wake paths only resumed state === "suspended" and ignored the iOS
   "interrupted" state (after app switches, screen lock, calls or notifications), and sparkIosAudioFixV1.wake(),
   which the MIDI Editor and Arranger playback call, did not exist.

   FIX (additive):
     1. un-silence the Engine v1 mixer master and re-open the transport STOP gate on live-instrument gestures/notes,
     2. keep the iOS audio session on "playback" (init + every gesture) and, inside the first user gestures, play a
        tiny silent WAV through a hidden <audio playsinline> element, which moves iOS hardware routing to the media
        playback channel so the Ring/Silent switch no longer mutes Spark,
     3. resume every live AudioContext that is suspended or interrupted on touchstart / pointerdown / touchend /
        pointerup / click / mousedown / keydown and when the page becomes visible again; lab.ac() also resumes an
        interrupted context,
     4. provide sparkIosAudioFixV1.wake() for the MIDI Editor and Arranger playback.
   Load AFTER spark-hardware-io-v1.js:  <script src="/spark-ios-audio-fix-v1.js"><\/script>
*/
(function () {
  'use strict';
  if (window.sparkIosAudioFixV1) return;
  var F = window.sparkIosAudioFixV1 = { version: '1.1.0', date: 'Dec 25, 2026', unsilenced: 0, gatesOpened: 0, resumes: 0, silentPlays: 0, log: [] };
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
  function micOpen() { try { return !!(window.sparkEngineDec10 && window.sparkEngineDec10.micOpen); } catch (e) { return false; } }
  function setPlaybackSession() {
    try {
      if (!navigator.audioSession) return;
      if (!micOpen() && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
      F.session = navigator.audioSession.type;
    } catch (e) {}
  }
  setPlaybackSession();

  /* Silent WAV through a hidden <audio playsinline>: forces the iOS audio session onto the media playback route. */
  var SILENT_WAV = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
  var silentEl = null, gestureSeen = false;
  function silentAudio() {
    if (silentEl) return silentEl;
    try {
      var a = document.createElement('audio');
      a.id = 'sparkIosSilentUnlock';
      a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', ''); a.setAttribute('x-webkit-airplay', 'deny');
      a.setAttribute('aria-hidden', 'true'); a.preload = 'auto';
      a.src = SILENT_WAV;
      a.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:0';
      (document.body || document.documentElement).appendChild(a);
      silentEl = a;
    } catch (e) {}
    return silentEl;
  }
  function playSilent(inGesture) {
    if (!inGesture && !gestureSeen) return;       /* never call play() outside a user gesture (avoids autoplay errors) */
    if (micOpen()) return;                        /* while recording, leave the play-and-record session alone */
    var a = silentAudio(); if (!a) return;
    try {
      if (!a.paused && !a.ended) return;
      try { a.currentTime = 0; } catch (e0) {}
      var p = a.play();
      F.silentPlays++;
      if (p && p.catch) p.catch(function () {});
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
      contexts: allContexts().map(function (c) { return c.state; }), unsilenced: F.unsilenced, gatesOpened: F.gatesOpened,
      session: (function () { try { return navigator.audioSession ? navigator.audioSession.type : 'not supported'; } catch (e) { return 'error'; } })(),
      silentPlays: F.silentPlays, silentEl: !!silentEl };
  };

  function isStop(e) { var t = e && e.target; return !!(t && t.closest && t.closest(STOPSEL)); }
  function onGesture(e) {
    var trusted = !e || e.isTrusted !== false;
    if (trusted) gestureSeen = true;
    setPlaybackSession();
    playSilent(trusted);
    if (isStop(e)) { resumeAll(); return; }
    restoreOutput(e.type);
  }
  ['pointerdown', 'touchstart', 'touchend', 'pointerup', 'click', 'mousedown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, onGesture, { capture: true, passive: true });
  });
  function onVisible() { if (!document.hidden) { setPlaybackSession(); resumeAll(); } }
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pageshow', function () { setPlaybackSession(); resumeAll(); });
  window.addEventListener('focus', function () { resumeAll(); });

  /* public wake: called by the MIDI Editor (audition / clip playback) and Arranger playback */
  F.wake = function () {
    try { setPlaybackSession(); } catch (e) {}
    try { resumeAll(); } catch (e) {}
    try { restoreOutput('wake'); } catch (e) {}
  };

  /* lab.ac() resumes only "suspended"; iOS also uses "interrupted" */
  function hookAc() {
    var L = window.galaSparkLab; if (!L || typeof L.ac !== 'function') return false;
    if (L.ac.__siafAc) return true;
    var o = L.ac;
    var w = function () {
      var c = o.apply(this, arguments);
      try { if (c && (c.state === 'interrupted' || c.state === 'suspended')) { var p = c.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
      return c;
    };
    w.__siafAc = true; L.ac = w;
    return true;
  }


  /* HB-81 ROOT CAUSE 3: the Drum Pads window (#swmPadsWin, opened from Windows / Drum Pads) moves #sdPads /
     #sdPadsV outside #sdApp. The pad handler is SD.app 'pointerdown' -> hidden source pad click, so pads in that
     window lit up but never played. Forward those presses to the same source pad, exactly once. */
  document.addEventListener('pointerdown', function (e) {
    try {
      var p = e.target && e.target.closest && e.target.closest('#swmPadsWin button.pad[data-pad], #swmPadsWin button.pad[data-ppad]');
      if (!p) return;
      var app = window.galaSparkDeepSpace && window.galaSparkDeepSpace.app;
      if (app && app.contains(p)) return;          /* still inside the app: the original handler plays it */
      var src = document.getElementById('pads'); if (!src) return;
      var attr = p.getAttribute('data-pad') != null ? p.getAttribute('data-pad') : p.getAttribute('data-ppad');
      var b = src.querySelectorAll('button')[+attr]; if (!b) return;
      try { e.preventDefault(); } catch (e0) {}
      try { var L = window.galaSparkLab; if (L && L.ac) L.ac(); } catch (e1) {}
      try { restoreOutput('padsWindow'); } catch (e2) {}
      b.click();
      F.padWindowHits = (F.padWindowHits || 0) + 1;
      p.classList.add('hit'); setTimeout(function () { p.classList.remove('hit'); }, 140);
    } catch (e3) {}
  }, { capture: true, passive: false });

  /* live-note hooks: any programmatic/MIDI note also restores the output */
  function hookLab() {
    var L = window.galaSparkLab; if (!L) return false;
    var done = hookAc();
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
