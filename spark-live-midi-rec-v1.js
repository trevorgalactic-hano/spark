/* ============================================================================
   GALA♾️ SPARK LIVE INSTRUMENT MIDI RECORDER v1.0.0 · Dec 24, 2026
   Trevor's orders:
   - Non-blocking 4-click count-in (NO screen-covering overlay; small beat
     badge 1 -> 2 -> 3 -> 4 -> ● REC inside the Record button / transport bar).
   - Live MIDI recording for ALL instruments: Keyboard, Chord Player (wheel +
     diatonic pads + octave pads), Six-String Guitar, Drum Pads, and external
     Web MIDI keyboards.
   - Auto-arms the active/selected instrument track (never prompts for mic
     permission when recording an instrument), shows a live growing clip on the
     Arranger track, commits real MIDI notes with accurate timing & duration on
     Stop / Record-off, re-renders the Arranger immediately, and works seamlessly
     with the MIDI Editor and Play transport.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkLiveMidiRec) return;

  var BEATS = 4;
  var DRUM_ROWS = ['kick', 'snare', 'hat', 'clap'];

  var STATE = {
    phase: 'idle',          // 'idle' | 'countin' | 'recording'
    countBeat: 0,           // 1..4 during countin
    ciT0: 0,
    ciEnd: 0,
    ciPerfT0: 0,
    ciPerfEnd: 0,
    ciDur: 0.5,
    nextClickT: 0,
    clickIdx: 0,
    timer: null,
    raf: 0,
    recStartAudioT: 0,
    recStartPerfT: 0,
    recStartStep: 0,
    targetRowKey: null,
    targetKind: 'jam',
    targetIsDrums: false,
    startedTransport: false,
    parkedCountIn: null,
    openNotes: Object.create(null), // midi -> [{ midi, onAudioT, onPerfT, vel }]
    notes: [],                      // [{ midi, onAudioT, onPerfT, offAudioT, offPerfT, vel }]
    drums: [],
    preTakeSnap: null,                      // [{ name, onAudioT, onPerfT }]
    lastKeyStamp: Object.create(null),
    lastCommit: null,
    bus: null,
    busCtx: null,
    origRecHtml: Object.create(null)
  };

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function LAB() { return window.galaSparkLab || null; }

  function AC() {
    var L = LAB();
    if (L && typeof L.ac === 'function') {
      try {
        var c = L.ac();
        if (c) return c;
      } catch (e) {}
    }
    var a = window.galaSparkAnalyser;
    if (a && a.context) return a.context;
    var k = window.galaSparkTransportPackClock;
    if (k && k.ctx) return k.ctx;
    return null;
  }

  function wakeAudio() {
    var c = AC();
    if (c && c.state === 'suspended') {
      try { c.resume(); } catch (e) {}
    }
    return c;
  }

  function tempoNow() {
    var sd = SD();
    if (sd && typeof sd.tempo === 'function') {
      try {
        var t = +sd.tempo();
        if (t > 20 && t < 320) return t;
      } catch (e) {}
    }
    var L = LAB();
    if (L && typeof L.getP === 'function') {
      try {
        var p = L.getP();
        if (p && +p.tempo > 20) return +p.tempo;
      } catch (e) {}
    }
    return 120;
  }

  function beatSec() { return 60 / tempoNow(); }
  function stepSec() { return 60 / tempoNow() / 4; }

  function metroOn() {
    try {
      var tp = window.galaSparkTransportPack;
      if (tp && typeof tp.settings === 'function') {
        var s = tp.settings();
        if (s && typeof s.metro === 'boolean') return s.metro;
      }
    } catch (e) {}
    var b = $('spkTPMetro');
    return !!(b && b.getAttribute('aria-pressed') === 'true');
  }

  function ensureBus() {
    var c = AC();
    if (!c) return null;
    if (STATE.bus && STATE.busCtx === c) return STATE.bus;
    try {
      STATE.bus = c.createGain();
      STATE.bus.gain.value = 0.9;
      STATE.bus.connect(c.destination);
      STATE.busCtx = c;
    } catch (e) {
      STATE.bus = null;
    }
    return STATE.bus;
  }

  function clickAt(t, accent) {
    var c = AC();
    if (!c || !ensureBus()) return;
    try {
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(accent ? 1600 : 1000, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.32, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      o.connect(g);
      g.connect(STATE.bus);
      o.start(t);
      o.stop(t + 0.07);
    } catch (e) {}
  }

  function suppressPackClicks() {
    var k = window.galaSparkTransportPackClock;
    if (k && typeof k.setMetronome === 'function') {
      try { k.setMetronome(false); } catch (e) {}
    }
  }

  function restorePackClicks() {
    var k = window.galaSparkTransportPackClock;
    if (k && typeof k.setMetronome === 'function') {
      try { k.setMetronome(metroOn()); } catch (e) {}
    }
  }

  function toast(msg) {
    var sd = SD();
    if (sd && typeof sd.toast === 'function') {
      try { sd.toast(msg); } catch (e) {}
    }
  }

  /* ---------------- styles (non-blocking badge + live growing clip) ---------------- */
  function injectStyle() {
    if ($('sparkLiveMidiRecStyle')) return;
    var st = document.createElement('style');
    st.id = 'sparkLiveMidiRecStyle';
    st.textContent = [
      '#spkMetroCount{display:none!important;pointer-events:none!important}',
      '#sdRec[data-slmr-phase="countin"],#sdRecP[data-slmr-phase="countin"],#sp2Nav [data-nav="rec"][data-slmr-phase="countin"]{background:linear-gradient(180deg,#ffd968,#c9a227)!important;color:#08101e!important;border-color:#ffd968!important;box-shadow:0 0 0 2px rgba(255,217,104,.55),0 0 18px rgba(201,162,39,.55)!important}',
      '#sdRec[data-slmr-phase="recording"],#sdRecP[data-slmr-phase="recording"],#sp2Nav [data-nav="rec"][data-slmr-phase="recording"]{background:linear-gradient(180deg,#ff4d6d,#d91e43)!important;color:#fff!important;border-color:#ff8fa3!important;box-shadow:0 0 0 2px rgba(255,77,109,.55),0 0 20px rgba(255,77,109,.65)!important}',
      '.slmr-badge{display:inline-flex;align-items:center;justify-content:center;gap:4px;font-family:"Orbitron","Barlow",system-ui,sans-serif;font-weight:800;font-size:13px;line-height:1;letter-spacing:.04em;white-space:nowrap;pointer-events:none}',
      '.slmr-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#fff;animation:slmrPulse 0.9s ease-in-out infinite}',
      '@keyframes slmrPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.82)}}',
      '.slmr-live-clip{position:absolute;top:5px;bottom:5px;border-radius:8px;background:linear-gradient(180deg,rgba(255,77,109,.38),rgba(217,30,67,.20));border:1.5px solid #ff5c7a;box-shadow:0 0 14px rgba(255,77,109,.45);pointer-events:none;z-index:6;overflow:hidden;min-width:14px}',
      '.slmr-live-clip .slmr-lab{position:absolute;top:3px;left:6px;right:6px;font-size:10px;font-weight:700;color:#ffe5ea;letter-spacing:.05em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px rgba(0,0,0,.7)}',
      '.slmr-live-clip .slmr-tick{position:absolute;height:3.5px;border-radius:2px;background:#ffd968;box-shadow:0 0 4px rgba(255,217,104,.85)}',
      '#sdApp .head.slmr-rec-row,#sdApp .card.slmr-rec-row{box-shadow:inset 0 0 0 1.5px rgba(255,77,109,.85)!important}',
      '@media (prefers-reduced-motion:reduce){.slmr-dot{animation:none}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function paintRecButtons() {
    var targets = [
      { key: 'sdRec', el: $('sdRec') },
      { key: 'sdRecP', el: $('sdRecP') },
      { key: 'sp2NavRec', el: document.querySelector('#sp2Nav [data-nav="rec"]') }
    ];
    targets.forEach(function (t) {
      var b = t.el;
      if (!b) return;
      var id = t.key;
      if (STATE.origRecHtml[id] == null) STATE.origRecHtml[id] = b.innerHTML;
      if (STATE.phase === 'countin') {
        b.setAttribute('data-slmr-phase', 'countin');
        b.setAttribute('aria-pressed', 'true');
        b.setAttribute('aria-label', 'Count-in beat ' + STATE.countBeat + ' of ' + BEATS + ' — tap to cancel');
        b.classList.add('on');
        b.classList.remove('live');
        b.innerHTML = '<b class="slmr-badge" data-slmr-count="' + STATE.countBeat + '">' + STATE.countBeat + '</b>' + (id === 'sp2NavRec' ? '<span>Count ' + STATE.countBeat + '</span>' : '');
      } else if (STATE.phase === 'recording') {
        b.setAttribute('data-slmr-phase', 'recording');
        b.setAttribute('aria-pressed', 'true');
        b.setAttribute('aria-label', 'Recording MIDI — tap to stop and commit');
        b.classList.add('on', 'sdlr-rec-on', 'live');
        b.innerHTML = '<b class="slmr-badge"><i class="slmr-dot" aria-hidden="true"></i>REC</b>' + (id === 'sp2NavRec' ? '<span>Stop</span>' : '');
      } else {
        b.removeAttribute('data-slmr-phase');
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', id === 'sp2NavRec' ? 'Record' : 'Record with count-in');
        b.classList.remove('on', 'sdlr-rec-on', 'live');
        if (STATE.origRecHtml[id] != null) b.innerHTML = STATE.origRecHtml[id];
      }
    });
  }

  /* ---------------- track resolution & auto-arming ---------------- */
  function rows() {
    var sd = SD();
    return (sd && typeof sd.rows === 'function') ? sd.rows() : [];
  }

  function rowKey(r) {
    var sd = SD();
    return (sd && typeof sd.rowKey === 'function') ? sd.rowKey(r) : (r.kind + ':' + r.idx);
  }

  function findRow(key) {
    var sd = SD();
    return (sd && typeof sd.findRow === 'function') ? sd.findRow(key) : null;
  }

  function resolveTargetRow(wantDrums) {
    var rs = rows();
    var L = LAB();
    var sd = SD();
    var i, r;

    function matchesKind(row) {
      if (!row || row.kind === 'audio' || !row.tr) return false;
      if (wantDrums === true) return row.tr.role === 'drums';
      if (wantDrums === false) return row.tr.role !== 'drums';
      return true;
    }

    // 0. Explicitly selected layer in Continuous Arranger (always honored first)
    var ag = window.sparkArrangerGridV1;
    if (ag && typeof ag.getSelectedRow === 'function') {
      r = ag.getSelectedRow();
      if (r && r.kind !== 'audio' && r.tr) {
        if (wantDrums == null || matchesKind(r)) return r;
      }
    }
    // 1. Currently selected track in Arranger
    if (sd && sd.sel && sd.sel.rowKey) {
      r = findRow(sd.sel.rowKey);
      if (matchesKind(r)) return r;
    }
    // 2. Currently armed jam track
    if (L && typeof L.armTrack === 'function') {
      try {
        var armed = L.armTrack();
        if (armed) {
          for (i = 0; i < rs.length; i++) {
            if (rs[i].tr === armed && matchesKind(rs[i])) return rs[i];
          }
        }
      } catch (e) {}
    }
    // 3. Soloed layer
    if (sd && sd.layerSoloKey) {
      r = findRow(sd.layerSoloKey);
      if (matchesKind(r)) return r;
    }
    // 4. Matching SparkKeys selected instrument
    try {
      var gi = window.SparkKeys && SparkKeys.getInstrument && SparkKeys.getInstrument();
      if (gi && gi.name) {
        for (i = 0; i < rs.length; i++) {
          if (matchesKind(rs[i])) {
            if (gi.kind === 'kit' && rs[i].tr.role === 'drums') return rs[i];
            if (gi.kind !== 'kit' && rs[i].tr.inst === gi.name) return rs[i];
          }
        }
      }
    } catch (e) {}
    // 5. First matching non-audio track (prefer melodic if unspecified)
    if (wantDrums == null) {
      for (i = 0; i < rs.length; i++) {
        if (rs[i].kind !== 'audio' && rs[i].tr && rs[i].tr.role !== 'drums') return rs[i];
      }
    }
    for (i = 0; i < rs.length; i++) {
      if (matchesKind(rs[i])) return rs[i];
    }
    return null;
  }

  function autoArmRow(r) {
    if (!r || !r.tr) return;
    var L = LAB();
    var sd = SD();
    if (r.kind === 'jam' && L && typeof L.armTrack === 'function' && typeof L.toggleArm === 'function') {
      try {
        if (L.armTrack() !== r.tr) L.toggleArm(r.tr);
      } catch (e) {}
    }
    if (sd && (!sd.sel || sd.sel.rowKey !== rowKey(r))) {
      sd.sel = { rowKey: rowKey(r), a: 0, b: Math.min(16, sd.totalSteps ? sd.totalSteps() : 16) };
    }
  }

  function shouldUseMidiRecord() {
    var sd = SD();
    if (!sd) return false;
    // Only defer to mic recording if user explicitly selected an AUDIO take track AND is not in an instrument view
    if (sd.sel && sd.sel.rowKey && /^audio:/.test(sd.sel.rowKey)) {
      var inInstWindow = document.body.classList.contains('saw-play') ||
        document.body.classList.contains('saw-pads') ||
        sd.mainView === 'play' || sd.phoneView === 'play' || sd.phoneView === 'pads';
      if (!inInstWindow) return false;
    }
    return true;
  }

  /* ---------------- transport helpers ---------------- */
  function parkPackCountIn() {
    var sel = $('spkTPCount');
    if (sel && sel.value !== '0') {
      STATE.parkedCountIn = sel.value;
      sel.value = '0';
      try { sel.dispatchEvent(new Event('change')); } catch (e) {}
    }
  }

  function restorePackCountIn() {
    if (STATE.parkedCountIn != null) {
      var sel = $('spkTPCount');
      var val = STATE.parkedCountIn;
      STATE.parkedCountIn = null;
      if (sel) {
        sel.value = val;
        try { sel.dispatchEvent(new Event('change')); } catch (e) {}
      }
    }
  }

  function startTransportForTake() {
    var sd = SD();
    if (!sd) return;
    if (sd.anyPlaying && sd.anyPlaying()) {
      STATE.startedTransport = false;
      return;
    }
    parkPackCountIn();
    STATE.startedTransport = true;
    try { sd.click('stPlay'); } catch (e) {}
    setTimeout(restorePackCountIn, 120);
  }

  function stopTransportIfStarted() {
    var sd = SD();
    if (STATE.startedTransport && sd && sd.anyPlaying && sd.anyPlaying()) {
      try { sd.click('stStop'); } catch (e) {}
    }
    STATE.startedTransport = false;
  }

  /* ---------------- live growing clip indicator ---------------- */
  function clearLiveClip() {
    document.querySelectorAll('.slmr-live-clip').forEach(function (el) { el.remove(); });
    document.querySelectorAll('.slmr-rec-row').forEach(function (el) { el.classList.remove('slmr-rec-row'); });
  }

  function renderLiveClip() {
    if (STATE.phase !== 'recording') {
      clearLiveClip();
      return;
    }
    var sd = SD();
    if (!sd || !STATE.targetRowKey) return;
    var rk = STATE.targetRowKey;
    var ag = window.sparkArrangerGridV1;
    var ppb = sd.ppb || 72;
    var c = AC();
    var elapsed = c ? Math.max(0, c.currentTime - STATE.recStartAudioT) : Math.max(0, (performance.now() - STATE.recStartPerfT) / 1000);
    var count = STATE.notes.length + STATE.drums.length + Object.keys(STATE.openNotes).length;
    var x, w;
    if (ag && typeof ag.beatToPx === 'function') {
      var startB = STATE.recStartBeat != null ? STATE.recStartBeat : 0;
      var durB = Math.max(0.25, elapsed / beatSec());
      x = ag.beatToPx(startB);
      w = Math.max(16, ag.beatToPx(durB));
    } else {
      var total = sd.totalSteps ? sd.totalSteps() : 16;
      var curStepOffset = elapsed / stepSec();
      var a = STATE.targetKind === 'prod' ? STATE.recStartStep : 0;
      var b = STATE.targetKind === 'prod'
        ? Math.min(total, Math.max(a + 1, a + curStepOffset))
        : Math.min(16, Math.max(1, curStepOffset));
      x = (a / 16) * ppb;
      w = Math.max(16, ((b - a) / 16) * ppb);
    }

    document.querySelectorAll('#sdApp .head[data-row], #sdApp .card[data-row]').forEach(function (h) {
      h.classList.toggle('slmr-rec-row', h.getAttribute('data-row') === rk);
    });

    document.querySelectorAll('#sdApp .lane[data-row="' + rk + '"]').forEach(function (lane) {
      var clip = lane.querySelector('.slmr-live-clip');
      if (!clip) {
        clip = document.createElement('div');
        clip.className = 'slmr-live-clip';
        clip.setAttribute('aria-hidden', 'true');
        clip.innerHTML = '<div class="slmr-lab"></div>';
        lane.appendChild(clip);
      }
      clip.style.left = (x + 1) + 'px';
      clip.style.width = Math.max(16, w - 2) + 'px';
      var labEl = clip.querySelector('.slmr-lab');
      if (labEl) labEl.textContent = '● REC · ' + count + ' note' + (count === 1 ? '' : 's');
    });
  }

  function liveFrame() {
    if (STATE.phase !== 'recording') { STATE.raf = 0; return; }
    try { renderLiveClip(); } catch (e) {}
    STATE.raf = requestAnimationFrame(liveFrame);
  }

  /* ---------------- count-in & recording lifecycle ---------------- */
  function beginRecordingPhase() {
    var c = AC();
    var sd = SD();
    STATE.phase = 'recording';
    STATE.countBeat = 0;
    STATE.openNotes = Object.create(null);
    STATE.notes = [];
    STATE.drums = [];
    STATE.preTakeSnap = Object.create(null);
    rows().forEach(function (row) {
      if (row.kind !== 'audio' && row.tr) {
        STATE.preTakeSnap[rowKey(row)] = {
          events: Array.isArray(row.tr.events) ? JSON.parse(JSON.stringify(row.tr.events)) : null,
          drums: row.tr.drums ? JSON.parse(JSON.stringify(row.tr.drums)) : null
        };
      }
    });
    STATE.recStartAudioT = c ? c.currentTime : 0;
    STATE.recStartPerfT = performance.now();
    var ag0 = window.sparkArrangerGridV1;
    var agSt = ag0 && ag0.getState ? ag0.getState() : null;
    STATE.recStartBeat = agSt ? (agSt.playing ? agSt.playBeat : agSt.cursorBeat) : 0;
    if (STATE.targetKind === 'prod') {
      var cur = 0;
      try {
        if (sd && sd.anyPlaying && sd.anyPlaying() && LAB() && LAB().getSongStep) {
          cur = Math.max(0, Math.round(LAB().getSongStep()));
        } else if (sd) {
          cur = Math.max(0, Math.round(sd.cursor || 0));
        }
      } catch (e) {}
      STATE.recStartStep = cur;
    } else {
      STATE.recStartStep = 0;
    }

    startTransportForTake();
    paintRecButtons();
    if (sd && sd.renderRail) { try { sd.renderRail(); } catch (e) {} }
    if (!STATE.raf) STATE.raf = requestAnimationFrame(liveFrame);
    var r = findRow(STATE.targetRowKey);
    toast('● Recording MIDI into ' + (r ? r.name : 'active track') + ' — play now, tap Stop or Record to save.');
  }

  function tick() {
    if (STATE.phase === 'idle') return;
    var c = AC();
    var audioRunning = !!(c && c.state === 'running');
    var nowPerf = performance.now();
    if (audioRunning) {
      var now = c.currentTime;
      var on = metroOn();
      var guard = 0;
      if (STATE.nextClickT < now - 2) STATE.nextClickT = now;
      while (STATE.nextClickT < now + 0.12 && guard++ < 32) {
        if ((STATE.clickIdx < BEATS || on) && STATE.nextClickT >= now - 0.05) {
          clickAt(STATE.nextClickT, STATE.clickIdx % BEATS === 0);
        }
        STATE.clickIdx++;
        STATE.nextClickT += (STATE.clickIdx <= BEATS) ? STATE.ciDur : beatSec();
      }
    }
    suppressPackClicks();

    if (STATE.phase === 'countin') {
      var elapsedSec = audioRunning
        ? Math.max(0, c.currentTime - STATE.ciT0)
        : Math.max(0, (nowPerf - STATE.ciPerfT0) / 1000);
      // Also guarantee wall-clock progress if AudioContext stalls
      var wallElapsed = Math.max(0, (nowPerf - STATE.ciPerfT0) / 1000);
      if (wallElapsed > elapsedSec + 0.25) elapsedSec = wallElapsed;
      var bNum = Math.floor(elapsedSec / STATE.ciDur) + 1;
      if (bNum < 1) bNum = 1;
      if (bNum > BEATS) bNum = BEATS;
      if (bNum !== STATE.countBeat) {
        STATE.countBeat = bNum;
        paintRecButtons();
      }
      if (elapsedSec >= BEATS * STATE.ciDur) {
        beginRecordingPhase();
      }
    }
  }

  function start() {
    if (STATE.phase !== 'idle') return false;
    injectStyle();
    var c = wakeAudio();
    var r = resolveTargetRow(null);
    if (!r) {
      try { var add = $('addTrack'); if (add) add.click(); } catch (e) {}
      r = resolveTargetRow(null);
    }
    if (!r) {
      toast('Add a track first to record MIDI.');
      return false;
    }
    autoArmRow(r);
    STATE.targetRowKey = rowKey(r);
    STATE.targetKind = r.kind;
    STATE.targetIsDrums = !!(r.tr && r.tr.role === 'drums');

    STATE.phase = 'countin';
    STATE.countBeat = 1;
    STATE.ciDur = beatSec();
    STATE.ciT0 = (c ? c.currentTime : 0) + 0.06;
    STATE.ciEnd = STATE.ciT0 + BEATS * STATE.ciDur;
    STATE.ciPerfT0 = performance.now() + 60;
    STATE.ciPerfEnd = STATE.ciPerfT0 + BEATS * STATE.ciDur * 1000;
    STATE.nextClickT = STATE.ciT0;
    STATE.clickIdx = 0;

    paintRecButtons();
    if (STATE.timer) clearInterval(STATE.timer);
    STATE.timer = setInterval(tick, 25);
    tick();
    return true;
  }

  function cancel() {
    if (STATE.timer) { clearInterval(STATE.timer); STATE.timer = null; }
    if (STATE.raf) { cancelAnimationFrame(STATE.raf); STATE.raf = 0; }
    STATE.phase = 'idle';
    STATE.countBeat = 0;
    STATE.openNotes = Object.create(null);
    STATE.notes = [];
    STATE.drums = [];
    clearLiveClip();
    restorePackClicks();
    restorePackCountIn();
    paintRecButtons();
    toast('Count-in cancelled.');
  }

  function computeStep(onAudioT, onPerfT) {
    var sDur = stepSec();
    var elapsed = (onAudioT && STATE.recStartAudioT)
      ? (onAudioT - STATE.recStartAudioT)
      : ((onPerfT - STATE.recStartPerfT) / 1000);
    if (elapsed < 0) elapsed = 0;
    var raw = Math.round(elapsed / sDur);
    if (STATE.targetKind === 'prod') {
      var sd = SD();
      var total = (sd && sd.totalSteps) ? sd.totalSteps() : 64;
      return Math.max(0, Math.min(total - 1, STATE.recStartStep + raw));
    }
    return ((raw % 16) + 16) % 16;
  }

  function computeLen(onAudioT, offAudioT, onPerfT, offPerfT) {
    var sDur = stepSec();
    var dur = (offAudioT && onAudioT)
      ? (offAudioT - onAudioT)
      : ((offPerfT - onPerfT) / 1000);
    if (!isFinite(dur) || dur < 0) dur = sDur;
    return Math.max(1, Math.min(16, Math.round(dur / sDur)));
  }

  function commitTake(alsoStopTransport) {
    if (STATE.timer) { clearInterval(STATE.timer); STATE.timer = null; }
    if (STATE.raf) { cancelAnimationFrame(STATE.raf); STATE.raf = 0; }

    var c = AC();
    var nowAudio = c ? c.currentTime : 0;
    var nowPerf = performance.now();

    // Close any still-held notes
    Object.keys(STATE.openNotes).forEach(function (k) {
      var q = STATE.openNotes[k];
      if (!q) return;
      q.forEach(function (item) {
        STATE.notes.push({
          midi: item.midi,
          onAudioT: item.onAudioT,
          onPerfT: item.onPerfT,
          offAudioT: nowAudio,
          offPerfT: nowPerf,
          vel: item.vel
        });
      });
    });
    STATE.openNotes = Object.create(null);

    var capturedNotes = STATE.notes.slice();
    var capturedDrums = STATE.drums.slice();
    STATE.notes = [];
    STATE.drums = [];
    STATE.phase = 'idle';
    STATE.countBeat = 0;

    clearLiveClip();
    restorePackClicks();
    restorePackCountIn();
    paintRecButtons();
    if (alsoStopTransport) stopTransportIfStarted();

    var selTarget = findRow(STATE.targetRowKey);
    var agC = window.sparkArrangerGridV1;
    if (!selTarget && agC && agC.getSelectedRow) selTarget = agC.getSelectedRow();

    // If Continuous Arranger is active, commit a variable-length clip directly onto the selected layer!
    if (agC && typeof agC.commitRecordedClip === 'function' && selTarget && selTarget.kind !== 'audio' && (capturedNotes.length || capturedDrums.length)) {
      var bSecC = beatSec();
      var recDurSec = (nowAudio && STATE.recStartAudioT) ? Math.max(0.1, nowAudio - STATE.recStartAudioT) : Math.max(0.1, (nowPerf - STATE.recStartPerfT) / 1000);
      var recDurBeats = Math.max(0.25, recDurSec / bSecC);
      var startBeatC = STATE.recStartBeat != null ? STATE.recStartBeat : 0;
      var absNotes = capturedNotes.map(function (n) {
        var el = (n.onAudioT && STATE.recStartAudioT) ? Math.max(0, n.onAudioT - STATE.recStartAudioT) : Math.max(0, (n.onPerfT - STATE.recStartPerfT) / 1000);
        var dSec = (n.offAudioT && n.onAudioT) ? Math.max(0.05, n.offAudioT - n.onAudioT) : Math.max(0.05, (n.offPerfT - n.onPerfT) / 1000);
        return { beat: startBeatC + el / bSecC, midi: n.midi, len: Math.max(0.25, dSec / bSecC), vel: n.vel != null ? Math.round(Math.max(1, Math.min(127, n.vel <= 1 ? n.vel * 127 : n.vel))) : 100 };
      });
      var absDrums = capturedDrums.map(function (d) {
        var elD = (d.onAudioT && STATE.recStartAudioT) ? Math.max(0, d.onAudioT - STATE.recStartAudioT) : Math.max(0, (d.onPerfT - STATE.recStartPerfT) / 1000);
        return { beat: startBeatC + elD / bSecC, row: d.name || 'kick', vel: 115 };
      });
      var committed = agC.commitRecordedClip(selTarget, startBeatC, recDurBeats, absNotes, absDrums);
      var totalN = absNotes.length + absDrums.length;
      STATE.lastCommit = { added: totalN, addedMel: absNotes.length, addedDrums: absDrums.length, track: selTarget.name, rowKey: rowKey(selTarget), clipId: committed ? committed.id : null, startBeat: committed ? committed.startBeat : startBeatC, durationBeats: committed ? committed.durationBeats : recDurBeats };
      var sdC = SD();
      try { if (sdC && sdC.renderArrange) sdC.renderArrange(); } catch (e) {}
      try { if (sdC && sdC.renderMixer) sdC.renderMixer(); } catch (e) {}
      try { if (sdC && sdC.syncToggles) sdC.syncToggles(); } catch (e) {}
      toast('🎼 Recorded ' + totalN + ' note' + (totalN === 1 ? '' : 's') + ' into ' + selTarget.name + '.');
      return STATE.lastCommit;
    }

    var melTarget = selTarget;
    if (melTarget && melTarget.tr && melTarget.tr.role === 'drums') {
      melTarget = resolveTargetRow(false);
    }
    var drumTarget = selTarget;
    if (!drumTarget || !drumTarget.tr || drumTarget.tr.role !== 'drums') {
      drumTarget = resolveTargetRow(true);
    }

    var addedMel = 0;
    var addedDrums = 0;
    var touchedTrackName = '';

    if (capturedNotes.length && melTarget && melTarget.tr) {
      var tr = melTarget.tr;
      var snapM = STATE.preTakeSnap && STATE.preTakeSnap[rowKey(melTarget)];
      if (snapM && Array.isArray(snapM.events)) tr.events = JSON.parse(JSON.stringify(snapM.events));
      if (!Array.isArray(tr.events)) tr.events = [];
      var byKey = Object.create(null);
      tr.events.forEach(function (ev) { byKey[ev.step + ':' + ev.midi] = ev; });

      capturedNotes.forEach(function (n) {
        var st = computeStep(n.onAudioT, n.onPerfT);
        var len = computeLen(n.onAudioT, n.offAudioT, n.onPerfT, n.offPerfT);
        var key = st + ':' + n.midi;
        var existing = byKey[key];
        if (existing) {
          if (len > (existing.len || 1)) existing.len = len;
          if (n.vel != null) existing.vel = n.vel;
          addedMel++;
        } else {
          var ev = { step: st, midi: n.midi, len: len };
          if (n.vel != null) ev.vel = Math.round(Math.max(1, Math.min(127, n.vel <= 1 ? n.vel * 127 : n.vel)));
          tr.events.push(ev);
          byKey[key] = ev;
          addedMel++;
        }
      });
      tr.events.sort(function (a, b) { return a.step - b.step || a.midi - b.midi; });
      touchedTrackName = melTarget.name;
    }

    if (capturedDrums.length && drumTarget && drumTarget.tr && drumTarget.tr.drums) {
      var dtr = drumTarget.tr;
      var snapD = STATE.preTakeSnap && STATE.preTakeSnap[rowKey(drumTarget)];
      if (snapD && snapD.drums) dtr.drums = JSON.parse(JSON.stringify(snapD.drums));
      var isProdDrum = drumTarget.kind === 'prod';
      capturedDrums.forEach(function (d) {
        var st = computeStep(d.onAudioT, d.onPerfT);
        var arr = dtr.drums[d.name];
        if (!arr) return;
        if (isProdDrum) {
          if (arr.indexOf(st) < 0) { arr.push(st); addedDrums++; }
        } else if (Array.isArray(arr) && arr.length === 16) {
          var idx = ((st % 16) + 16) % 16;
          if (!arr[idx]) { arr[idx] = 1; addedDrums++; }
        }
      });
      if (!touchedTrackName) touchedTrackName = drumTarget.name;
    }

    var totalAdded = addedMel + addedDrums;
    STATE.lastCommit = {
      rowKey: melTarget ? rowKey(melTarget) : STATE.targetRowKey,
      trackName: touchedTrackName,
      notesAdded: addedMel,
      drumsAdded: addedDrums,
      totalAdded: totalAdded,
      at: Date.now()
    };

    var L = LAB();
    var sd = SD();
    try { if (L && L.saveProj) L.saveProj(); } catch (e) {}
    try { if (L && L.renderTracks) L.renderTracks(); } catch (e) {}
    try { if (sd && sd.renderArrange) sd.renderArrange(); } catch (e) {}
    try { if (sd && sd.renderMixer) sd.renderMixer(); } catch (e) {}
    try { if (sd && sd.renderRail) sd.renderRail(); } catch (e) {}
    try { if (sd && sd.syncToggles) sd.syncToggles(); } catch (e) {}

    if (totalAdded > 0) {
      toast('🎼 Recorded ' + totalAdded + ' MIDI note' + (totalAdded === 1 ? '' : 's') + ' into ' + (touchedTrackName || 'track') + '.');
    } else {
      toast('Recording stopped — no notes were played.');
    }
    return STATE.lastCommit;
  }

  function stop(alsoStopTransport) {
    if (STATE.phase === 'countin') { cancel(); return null; }
    if (STATE.phase === 'recording') { return commitTake(alsoStopTransport !== false); }
    return null;
  }

  /* ---------------- note capture hooks ---------------- */
  function captureNoteOn(midi, vel, fromKeys) {
    if (STATE.phase !== 'recording') return;
    midi = Math.round(+midi);
    if (!isFinite(midi) || midi < 0 || midi > 127) return;
    var nowPerf = performance.now();
    if (!fromKeys) {
      var prev = STATE.lastKeyStamp[midi] || 0;
      if (nowPerf - prev < 25) return; // deduplicate SparkKeys -> perfKey
    } else {
      STATE.lastKeyStamp[midi] = nowPerf;
    }
    var c = AC();
    var item = {
      midi: midi,
      onAudioT: c ? c.currentTime : 0,
      onPerfT: nowPerf,
      vel: vel != null ? vel : 0.9
    };
    if (!STATE.openNotes[midi]) STATE.openNotes[midi] = [];
    STATE.openNotes[midi].push(item);
  }

  function captureNoteOff(midi) {
    if (STATE.phase !== 'recording') return;
    midi = Math.round(+midi);
    var q = STATE.openNotes[midi];
    if (!q || !q.length) return;
    var item = q.shift();
    if (!q.length) delete STATE.openNotes[midi];
    var c = AC();
    STATE.notes.push({
      midi: item.midi,
      onAudioT: item.onAudioT,
      onPerfT: item.onPerfT,
      offAudioT: c ? c.currentTime : 0,
      offPerfT: performance.now(),
      vel: item.vel
    });
  }

  function captureOneShotNote(midi, vel) {
    if (STATE.phase !== 'recording') return;
    midi = Math.round(+midi);
    if (!isFinite(midi) || midi < 0 || midi > 127) return;
    var nowPerf = performance.now();
    var prev = STATE.lastKeyStamp[midi] || 0;
    if (nowPerf - prev < 25) return; // already captured by SparkKeys.noteOn
    var c = AC();
    var t = c ? c.currentTime : 0;
    STATE.notes.push({
      midi: midi,
      onAudioT: t,
      onPerfT: nowPerf,
      offAudioT: t + stepSec(),
      offPerfT: nowPerf + stepSec() * 1000,
      vel: vel != null ? vel : 0.9
    });
  }

  function captureDrum(name) {
    if (STATE.phase !== 'recording') return;
    if (!name || DRUM_ROWS.indexOf(name) < 0) return;
    var c = AC();
    STATE.drums.push({
      name: name,
      onAudioT: c ? c.currentTime : 0,
      onPerfT: performance.now()
    });
  }

  function installHooks() {
    // 1. SparkKeys.noteOn / noteOff (Keyboard, Chord Player wheel + pads + octave pads, Six-String Guitar, fallback MIDI)
    var SK = window.SparkKeys;
    if (SK && typeof SK.noteOn === 'function' && !SK.__slmrHooked) {
      SK.__slmrHooked = true;
      var oOn = SK.noteOn;
      var oOff = SK.noteOff;
      SK.noteOn = function (m) {
        captureNoteOn(m, 0.9, true);
        return oOn.apply(SK, arguments);
      };
      if (typeof oOff === 'function') {
        SK.noteOff = function (m) {
          captureNoteOff(m);
          return oOff.apply(SK, arguments);
        };
      }
    }

    // 2. galaSparkLab.perfKey / perfDrum (Drum Pads, kit mode, direct perfKey callers)
    var L = LAB();
    if (L && typeof L.perfKey === 'function' && !L.__slmrPerfKey) {
      L.__slmrPerfKey = true;
      var oPK = L.perfKey;
      L.perfKey = function (mRaw, instOverride) {
        if (STATE.phase === 'recording') captureOneShotNote(mRaw, 0.9);
        return oPK.apply(L, arguments);
      };
    }
    if (L && typeof L.perfDrum === 'function' && !L.__slmrPerfDrum) {
      L.__slmrPerfDrum = true;
      var oPD = L.perfDrum;
      L.perfDrum = function (name) {
        if (STATE.phase === 'recording') captureDrum(name);
        return oPD.apply(L, arguments);
      };
    }

    // 3. External Web MIDI via sparkSoundCore.engine.noteOn / noteOff
    var SC = window.sparkSoundCore;
    if (SC && SC.engine && typeof SC.engine.noteOn === 'function' && !SC.engine.__slmrHooked) {
      SC.engine.__slmrHooked = true;
      var oEOn = SC.engine.noteOn;
      var oEOff = SC.engine.noteOff;
      SC.engine.noteOn = function (m, vel, opts) {
        captureNoteOn(m, vel != null ? vel : 0.9, false);
        return oEOn.apply(SC.engine, arguments);
      };
      if (typeof oEOff === 'function') {
        SC.engine.noteOff = function (m) {
          captureNoteOff(m);
          return oEOff.apply(SC.engine, arguments);
        };
      }
    }
  }

  /* ---------------- Stop button interception ---------------- */
  window.addEventListener('click', function (e) {
    if (STATE.phase === 'idle') return;
    var t = e.target;
    var stopBtn = (t && t.closest) ? t.closest('#sdStop,#sdStopP,#stStop,#sdBack,#sdBackP') : null;
    if (!stopBtn) return;
    if (STATE.phase === 'countin') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    } else if (STATE.phase === 'recording') {
      commitTake(false); // let the clicked stop button stop transport itself
    }
  }, true);

  /* ---------------- Record button handler (called by SparkMetroRec capture) ---------------- */
  function handleRecordClick(btn, ev) {
    if (!btn || (btn.id !== 'sdRec' && btn.id !== 'sdRecP')) return false;
    if (STATE.phase === 'countin') {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); }
      cancel();
      return true;
    }
    if (STATE.phase === 'recording') {
      if (ev) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); }
      commitTake(true);
      return true;
    }
    if (!shouldUseMidiRecord()) return false;
    if (ev) { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); }
    start();
    return true;
  }

  /* Keep button badges painted cleanly across syncToggles() refreshes */
  function boot() {
    injectStyle();
    installHooks();
    setInterval(function () {
      installHooks();
      if (STATE.phase !== 'idle') paintRecButtons();
    }, 350);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.sparkLiveMidiRec = {
    version: '1.0.0',
    phase: function () { return STATE.phase; },
    countBeat: function () { return STATE.countBeat; },
    isRecording: function () { return STATE.phase === 'recording'; },
    isActive: function () { return STATE.phase !== 'idle'; },
    targetRowKey: function () { return STATE.targetRowKey; },
    capturedCount: function () { return STATE.notes.length + STATE.drums.length + Object.keys(STATE.openNotes).length; },
    lastCommit: function () { return STATE.lastCommit; },
    start: start,
    stop: stop,
    cancel: cancel,
    handleRecordClick: handleRecordClick
  };
})();
