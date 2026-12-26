/* ================================================================
   SPARK DRUM KIT PATTERN BUILDER v1.0.0 · Dec 25, 2026
   Trevor: "Can you make a pattern builder for drum kits use pads or pattern builder"

   - Pads | Pattern Builder switcher inside the Drum Kit / Drum Pads workspace
     (desktop Drum Pads window #sdPads and iPhone Drum Pads window #sdPadsV).
     Works with the Drum Pads kit picker and all 42 drum kits.
   - Studio step sequencer: 8 lanes (Kick, Snare, Clap, Closed Hat, Open Hat,
     Tom, Rim, Crash) mapped to the real pad voices, audition label, per-lane
     Mute + Clear, 16 (1 bar) or 32 (2 bars) steps grouped in 4-step beats,
     tap cycles off -> hit -> accent -> off, drag painting, BPM-synced preview
     with a moving playhead through galaSparkLab.perfDrum (the live pad voice
     path, so the active kit is heard), swing 0-65%, 8 genre presets,
     Randomize, Clear.
   - + Add to Arranger writes a real MIDI drum clip (clip notes carry the drum
     row names Arranger playback, MIDI Editor, loop drag and WAV export use)
     on the active Drums track, creating one when needed. Swing is baked into
     the note positions.
   - Pattern state persists in localStorage. Zero tracking, zero network.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkDrumPatternBuilderV1) return;

  var LS_KEY = 'sparkDrumPatternV1';
  var LANES = [
    { row: 'kick', label: 'Kick', color: '#FFD968' },
    { row: 'snare', label: 'Snare', color: '#8DEBFA' },
    { row: 'clap', label: 'Clap', color: '#F3EAD8' },
    { row: 'hat', label: 'Closed Hat', color: '#8DEBFA' },
    { row: 'ohat', label: 'Open Hat', color: '#8DEBFA' },
    { row: 'tom', label: 'Tom', color: '#FFD968' },
    { row: 'rim', label: 'Rim', color: '#F3EAD8' },
    { row: 'crash', label: 'Crash', color: '#FFD968' }
  ];
  /* preset strings: '.' off, 'x' hit, 'X' accent. 16 steps each. */
  var PRESETS = {
    'Trap':      { swing: 0,  p: { kick: 'X.....x...X.....', snare: '........X.......', clap: '........X.......', hat: 'x.xxx.x.xxx.xxxx', ohat: '..............x.', sub: null, rim: '..........x.....', crash: 'X...............' } },
    'Boom Bap':  { swing: 54, p: { kick: 'X.....x..X......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.', crash: '................' } },
    'House':     { swing: 0,  p: { kick: 'X...X...X...X...', clap: '....X.......X...', hat: '..x...x...x...x.', ohat: '..x...x...x...x.', crash: 'X...............' } },
    'Pop':       { swing: 0,  p: { kick: 'X.......X..x....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'R&B':       { swing: 30, p: { kick: 'X.....x.....x...', snare: '....x.......x...', rim: '....X.......X...', hat: 'x.xxx.x.xxx.x.xx', ohat: '..............x.' } },
    'Drill':     { swing: 0,  p: { kick: 'X......x..X.....', snare: '........X.......', hat: 'x.x.xxx.x.x.xxx.', rim: '..........x...x.', crash: 'X...............' } },
    'Reggaeton': { swing: 0,  p: { kick: 'X...X...X...X...', snare: '...x..x....x..x.', rim: '...X..X....X..X.', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'Synthwave': { swing: 0,  p: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.', tom: '..............x.', crash: 'X...............' } }
  };
  var PRESET_NAMES = Object.keys(PRESETS);

  function lab() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function currentKit() { try { var L = lab(); return (L && L.getDrumKit && L.getDrumKit()) || 'Spark Kit'; } catch (e) { return 'Spark Kit'; } }
  function tempo() { try { var s = SD(); var t = s && s.tempo ? +s.tempo() : 0; if (t >= 30 && t <= 300) return t; } catch (e) {} try { return +lab().getP().tempo || 96; } catch (e2) { return 96; } }
  function toast(msg) { try { var s = SD(); if (s && s.toast) { s.toast(msg, 2800); return; } } catch (e) {} }

  /* ---------------- state ---------------- */
  function emptySteps() { var a = []; for (var l = 0; l < 8; l++) { var r = []; for (var s = 0; s < 32; s++) r.push(0); a.push(r); } return a; }
  var state = { mode: 'pads', len: 16, swing: 0, preset: '', steps: emptySteps(), mute: [0, 0, 0, 0, 0, 0, 0, 0] };
  function load() {
    try {
      var raw = localStorage.getItem(LS_KEY); if (!raw) return;
      var o = JSON.parse(raw); if (!o) return;
      if (o.mode === 'pattern' || o.mode === 'pads') state.mode = o.mode;
      state.len = o.len === 32 ? 32 : 16;
      state.swing = clamp(Math.round(+o.swing || 0), 0, 65);
      state.preset = typeof o.preset === 'string' ? o.preset : '';
      if (Array.isArray(o.steps)) for (var l = 0; l < 8; l++) if (Array.isArray(o.steps[l])) for (var s = 0; s < 32; s++) state.steps[l][s] = clamp(o.steps[l][s] | 0, 0, 2);
      if (Array.isArray(o.mute)) for (var m = 0; m < 8; m++) state.mute[m] = o.mute[m] ? 1 : 0;
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ mode: state.mode, len: state.len, swing: state.swing, preset: state.preset, steps: state.steps, mute: state.mute })); } catch (e) {}
  }
  load();

  function loadPreset(name) {
    var P = PRESETS[name]; if (!P) return false;
    state.steps = emptySteps();
    LANES.forEach(function (ln, li) {
      var str = P.p[ln.row] || '';
      for (var s = 0; s < 16; s++) { var ch = str.charAt(s); state.steps[li][s] = ch === 'X' ? 2 : ch === 'x' ? 1 : 0; }
    });
    state.swing = P.swing || 0;
    state.preset = name;
    state.mute = [0, 0, 0, 0, 0, 0, 0, 0];
    save(); renderAll();
    return true;
  }
  function randomize() {
    var dens = [0.3, 0.16, 0.08, 0.6, 0.1, 0.08, 0.08, 0.04];
    for (var l = 0; l < 8; l++) for (var s = 0; s < state.len; s++) {
      var p = dens[l];
      if (l === 0 && s % 8 === 0) p = 0.85;
      if ((l === 1 || l === 2) && s % 8 === 4) p = 0.8;
      if (l === 3 && s % 2 === 0) p = 0.8;
      var r = Math.random();
      state.steps[l][s] = r < p ? (Math.random() < 0.3 || s % 4 === 0 ? 2 : 1) : 0;
    }
    state.preset = 'Random';
    save(); renderAll();
  }

  /* ---------------- audio preview ---------------- */
  var stats = { hits: 0, byKit: {}, lastKit: null, added: 0 };
  function hit(row, accent) {
    try {
      var L = lab(); if (!L) return;
      var c = L.ac && L.ac();
      var kit = currentKit();
      stats.hits++; stats.byKit[kit] = (stats.byKit[kit] || 0) + 1; stats.lastKit = kit;
      if (L.perfDrum) L.perfDrum(row);
      if (accent && c) {
        /* accent: a second voice layer a few ms later lifts the hit */
        var B = window.galaSparkAlbumBridgeV11;
        try { if (B && B.playDrum) B.playDrum(row, c.currentTime + 0.004, 0.55); } catch (e) {}
      }
    } catch (e2) {}
  }

  var play = { on: false, timer: null, raf: null, nextStep: 0, nextTime: 0, queue: [], startTime: 0, stepDur: 0.125 };
  function swingDelay(step) {
    if (step % 2 === 0) return 0;
    return (state.swing / 100) * play.stepDur * 0.66;
  }
  function scheduler() {
    var L = lab(); var c = L && L.ac && L.ac(); if (!c) return;
    while (play.nextTime < c.currentTime + 0.12) {
      var s = play.nextStep;
      var t = play.nextTime + swingDelay(s);
      var fired = [];
      for (var l = 0; l < 8; l++) {
        var v = state.steps[l][s];
        if (v && !state.mute[l]) fired.push([LANES[l].row, v === 2]);
      }
      play.queue.push({ step: s, time: play.nextTime });
      (function (list, when) {
        var wait = Math.max(0, (when - c.currentTime) * 1000);
        setTimeout(function () { if (!play.on) return; list.forEach(function (f) { hit(f[0], f[1]); }); }, wait);
      })(fired, t);
      play.nextTime += play.stepDur;
      play.nextStep = (s + 1) % state.len;
    }
  }
  function drawPlayhead() {
    if (!play.on) return;
    var L = lab(); var c = L && L.ac && L.ac();
    var cur = -1;
    if (c) {
      while (play.queue.length > 1 && play.queue[1].time <= c.currentTime) play.queue.shift();
      if (play.queue.length && play.queue[0].time <= c.currentTime + 0.01) cur = play.queue[0].step;
    }
    document.querySelectorAll('.sdpb-step.sdpb-now').forEach(function (e) { if (+e.getAttribute('data-step') !== cur) e.classList.remove('sdpb-now'); });
    if (cur >= 0) document.querySelectorAll('.sdpb-step[data-step="' + cur + '"]').forEach(function (e) { e.classList.add('sdpb-now'); });
    play.raf = requestAnimationFrame(drawPlayhead);
  }
  function startPlay() {
    if (play.on) return;
    var L = lab(); var c = null; try { c = L && L.ac && L.ac(); } catch (e) {}
    if (!c) return;
    try { if (c.state === 'suspended' && c.resume) c.resume(); } catch (e2) {}
    play.on = true;
    play.stepDur = 60 / tempo() / 4;
    play.nextStep = 0;
    play.nextTime = c.currentTime + 0.06;
    play.queue = [];
    scheduler();
    play.timer = setInterval(scheduler, 25);
    play.raf = requestAnimationFrame(drawPlayhead);
    renderAll();
  }
  function stopPlay() {
    play.on = false;
    clearInterval(play.timer); play.timer = null;
    if (play.raf) cancelAnimationFrame(play.raf); play.raf = null;
    play.queue = [];
    document.querySelectorAll('.sdpb-step.sdpb-now').forEach(function (e) { e.classList.remove('sdpb-now'); });
    renderAll();
  }

  /* ---------------- add to arranger ---------------- */
  function rows() { try { var s = SD(); return s && s.rows ? s.rows() : []; } catch (e) { return []; } }
  function rkey(r) { var s = SD(); try { return s && s.rowKey ? s.rowKey(r) : r.kind + ':' + r.idx; } catch (e) { return r.kind + ':' + r.idx; } }
  function findDrumRow() {
    var rs = rows(), ag = AG();
    try {
      var sel = ag && ag.getSelectedRow && ag.getSelectedRow();
      if (sel && sel.tr && sel.tr.role === 'drums' && sel.kind !== 'audio') {
        for (var i = 0; i < rs.length; i++) if (rs[i].tr === sel.tr) return rs[i];
      }
    } catch (e) {}
    for (var j = 0; j < rs.length; j++) if (rs[j].kind !== 'audio' && rs[j].tr && rs[j].tr.role === 'drums') return rs[j];
    return null;
  }
  function patternNotes() {
    var notes = [];
    var stepBeats = 0.25;
    var sd = (state.swing / 100) * stepBeats * 0.66;
    for (var l = 0; l < 8; l++) {
      if (state.mute[l]) continue;
      for (var s = 0; s < state.len; s++) {
        var v = state.steps[l][s]; if (!v) continue;
        var b = s * stepBeats + (s % 2 ? sd : 0);
        notes.push({ beat: Math.round(b * 10000) / 10000, len: 0.25, row: LANES[l].row, vel: v === 2 ? 124 : 96, midi: midiOf(LANES[l].row) });
      }
    }
    notes.sort(function (a, b) { return a.beat - b.beat; });
    return notes;
  }
  function midiOf(row) { return { kick: 36, snare: 38, clap: 39, hat: 42, ohat: 46, tom: 45, rim: 37, crash: 49 }[row] || 36; }

  function addToArranger() {
    var ag = AG(); if (!ag) { toast('Arranger is still loading. Try again in a moment.'); return null; }
    var notes = patternNotes();
    if (!notes.length) { toast('Pattern is empty. Tap some steps or load a preset first.'); return null; }
    var kit = currentKit();
    var r = findDrumRow();
    var created = false;
    if (!r) {
      try { var IC = window.sparkInstCategoriesV1; if (IC && IC.addTrack) IC.addTrack('kit', kit); } catch (e) {}
      r = findDrumRow(); created = !!r;
    }
    if (!r) { toast('Could not find or create a Drums track.'); return null; }
    var tr = r.tr;
    if (!tr.drums || typeof tr.drums !== 'object') tr.drums = {};
    var grid = r.kind === 'jam' && Array.isArray(tr.drums.kick);
    LANES.forEach(function (ln) { if (!Array.isArray(tr.drums[ln.row])) tr.drums[ln.row] = grid ? new Array(16).fill(0) : []; });
    if (!tr.drumKit) tr.drumKit = kit;

    var clips = ag.ensureClips(r) || [];
    var start = 0;
    clips.forEach(function (c) { start = Math.max(start, (c.startBeat || 0) + (c.durationBeats || 0)); });
    var bpb = 4; try { bpb = ag.getMeter().beatsPerBar || 4; } catch (e) {}
    start = Math.ceil(start / bpb - 1e-6) * bpb;
    var dur = state.len * 0.25;
    var clip = ag.createClip(r, start, dur, notes);
    if (clip) {
      clip.name = '🥁 ' + (state.preset && state.preset !== 'Random' ? state.preset + ' ' : '') + 'Pattern · ' + (tr.drumKit || kit);
      clip.notes = notes.map(function (n) { return Object.assign({}, n); });
      try { ag.syncTrackFromClips(r); } catch (e) {}
    }
    try { var s = SD(); if (s && s.renderArrange) s.renderArrange(); } catch (e) {}
    try { lab().saveProj && lab().saveProj(); } catch (e) {}
    try { ag.ensureTimelineBars && ag.ensureTimelineBars(); } catch (e) {}
    stats.added++;
    var bars = state.len === 32 ? '2-bar' : '1-bar';
    toast('🥁 Added ' + bars + ' drum pattern (' + notes.length + ' hits) to ' + (r.name || 'Drums') + (created ? ' · new Drums track' : ''));
    return clip;
  }

  /* ---------------- UI ---------------- */
  var HOSTS = ['sdPads', 'sdPadsV'];
  function injectCSS() {
    if (document.getElementById('sdpbStyles')) return;
    var st = document.createElement('style'); st.id = 'sdpbStyles';
    st.textContent = [
      '.sdpb-switch{display:flex;gap:4px;width:100%;box-sizing:border-box;padding:4px;margin:4px 0 2px;border-radius:12px;border:1px solid rgba(201,162,39,.5);background:rgba(6,10,22,.85);flex:none}',
      '.sdpb-switch button{flex:1 1 0;min-height:44px;min-width:44px;border-radius:9px;border:1px solid transparent;background:transparent;color:#F3EAD8;font:700 14px/1 inherit;cursor:pointer;touch-action:manipulation;letter-spacing:.02em}',
      '.sdpb-switch button[aria-pressed="true"]{background:linear-gradient(180deg,#FFD968,#C9A227);color:#1a1204;border-color:#FFD968;box-shadow:0 0 14px rgba(255,217,104,.35)}',
      '.sdpb-switch button[data-sdpb-mode="pattern"][aria-pressed="true"]{background:linear-gradient(180deg,#8DEBFA,#22B8CF);color:#04141a;border-color:#8DEBFA;box-shadow:0 0 14px rgba(141,235,250,.4)}',
      '.sdpb-switch button:focus-visible,.sdpb * button:focus-visible,.sdpb select:focus-visible,.sdpb input:focus-visible{outline:2px solid #8DEBFA;outline-offset:2px}',
      '.sdpb,.sdpb *,.sdpb-switch,.sdpb-switch *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}',
      '.sdpb{display:none;flex-direction:column;gap:6px;flex:1 1 auto;min-height:0;min-width:0;width:100%;box-sizing:border-box;color:#F3EAD8;overflow:hidden}',
      '.sdpb-on > .sdpb{display:flex}',
      '#sdPads.sdpb-on > #sdPadGrid, #sdPadsV.sdpb-on > #sdPadGridP, #sdPads.sdpb-on > .grid, #sdPadsV.sdpb-on > .pg{display:none!important}',
      '.sdpb-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;flex:none;min-width:0}',
      '.sdpb-btn{flex:none;min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(201,162,39,.55);background:rgba(18,28,56,.9);color:#FFD968;font:700 13px/1 inherit;cursor:pointer;touch-action:manipulation;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:4px}',
      '.sdpb-btn[aria-pressed="true"]{background:linear-gradient(180deg,#FFD968,#C9A227);color:#1a1204}',
      '.sdpb-play{border-color:rgba(141,235,250,.7);color:#8DEBFA;min-width:128px}',
      '.sdpb-play[aria-pressed="true"]{background:linear-gradient(180deg,#8DEBFA,#22B8CF);color:#04141a;border-color:#8DEBFA}',
      '.sdpb-add{background:linear-gradient(180deg,#FFD968,#C9A227);color:#1a1204;border-color:#FFD968;font-weight:800}',
      '.sdpb-seg{display:inline-flex;border-radius:10px;border:1px solid rgba(141,235,250,.45);overflow:hidden;flex:none}',
      '.sdpb-seg button{min-height:44px;min-width:64px;border:0;background:rgba(18,28,56,.9);color:#F3EAD8;font:700 12px/1 inherit;cursor:pointer;padding:0 10px;touch-action:manipulation}',
      '.sdpb-seg button[aria-pressed="true"]{background:linear-gradient(180deg,#8DEBFA,#22B8CF);color:#04141a}',
      '.sdpb-sel{flex:1 1 120px;min-width:110px;max-width:220px;min-height:44px;height:44px;border-radius:10px;border:1px solid rgba(201,162,39,.55);background:#0B1328;color:#F3EAD8;font:600 13px/1.2 inherit;padding:0 8px;color-scheme:dark}',
      '.sdpb-swing{display:inline-flex;align-items:center;gap:6px;min-height:44px;flex:1 1 150px;min-width:140px;font:700 12px/1 inherit;color:#8DEBFA}',
      '.sdpb-swing input{flex:1 1 auto;min-width:60px;height:44px;accent-color:#FFD968;cursor:pointer}',
      '.sdpb-swing output{min-width:34px;text-align:right;color:#FFD968}',
      '.sdpb-kit{font:700 12px/1.2 inherit;color:#8DEBFA;flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
      '.sdpb-scroll{flex:1 1 auto;min-height:0;overflow:auto;border-radius:10px;border:1px solid rgba(141,235,250,.25);background:rgba(4,7,16,.75);padding:4px;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '.sdpb-grid{display:grid;gap:3px;min-width:max-content;touch-action:pan-x pan-y}',
      '.sdpb-lane{display:contents}',
      '.sdpb-lh{position:sticky;left:0;z-index:2;display:flex;gap:3px;background:#070c1a;padding-right:3px}',
      '.sdpb-aud{flex:1 1 auto;min-width:74px;min-height:36px;border-radius:7px;border:1px solid rgba(201,162,39,.45);background:rgba(18,28,56,.9);color:#F3EAD8;font:700 11px/1 inherit;cursor:pointer;text-align:left;padding:0 6px;touch-action:manipulation;border-left:3px solid var(--lc,#FFD968)}',
      '.sdpb-mini{flex:none;width:30px;min-height:36px;border-radius:7px;border:1px solid rgba(141,235,250,.35);background:rgba(18,28,56,.7);color:#8DEBFA;font:700 11px/1 inherit;cursor:pointer;padding:0;touch-action:manipulation}',
      '.sdpb-mini[aria-pressed="true"]{background:#8a2b2b;color:#fff;border-color:#ff7b7b}',
      '.sdpb-muted .sdpb-step{opacity:.35}',
      '.sdpb-num{height:18px;display:flex;align-items:center;justify-content:center;font:700 10px/1 inherit;color:rgba(243,234,216,.55)}',
      '.sdpb-corner{position:sticky;left:0;z-index:3;background:#070c1a;height:18px}',
      '.sdpb-step{width:var(--sdpb-sw,34px);height:36px;border-radius:6px;border:1px solid rgba(141,235,250,.22);background:rgba(20,30,58,.75);cursor:pointer;padding:0;touch-action:manipulation;position:relative}',
      '.sdpb-step.sdpb-b0{background:rgba(30,44,80,.9)}',
      '.sdpb-step.sdpb-gap{margin-left:4px}',
      '.sdpb-step[data-v="1"]{background:linear-gradient(180deg,#3fd3e6,#1b8fa3);border-color:#8DEBFA;box-shadow:0 0 8px rgba(141,235,250,.45)}',
      '.sdpb-step[data-v="2"]{background:linear-gradient(180deg,#FFE58A,#D4A72C);border-color:#FFF1B8;box-shadow:0 0 12px rgba(255,217,104,.75)}',
      '.sdpb-step.sdpb-now{outline:2px solid #fff;outline-offset:-1px;box-shadow:0 0 14px rgba(255,255,255,.8)}',
      '.sdpb-foot{flex:none;font:600 11px/1.3 inherit;color:rgba(243,234,216,.65)}',
      '@media (max-width:900px){.sdpb-grid{--sdpb-sw:28px}.sdpb-aud{min-width:66px}.sdpb-mini{width:28px}.sdpb-btn{padding:0 10px}.sdpb-play{min-width:110px}',
      ' #sdPadsV.sdpb-on > .sdk-picker .sdk-chips, #sdPadsV.sdpb-on > .sdk-picker .sdk-badge, #swmPadsWin > #sdPadsV.sdpb-on > .hd, #sdPadsV.sdpb-on > .hd.sdpb-x{display:none!important}',
      ' #sdPadsV.sdpb-on > .sdk-picker{padding:2px 4px!important;gap:2px!important}',
      ' #sdPadsV.sdpb-on .sdpb-foot{display:none}',
      ' #sdPadsV.sdpb-on .sdpb{gap:4px}',
      ' #sdPadsV.sdpb-on .sdpb-switch{margin:2px 0}',
      ' body.sdpb-pattern-open #swmPadsWin{top:calc(96px + env(safe-area-inset-top,0px))!important}',
      '}',
      '@media (min-width:901px){#sdPads.sdpb-on > .sdk-picker .sdk-chips{display:none} body.sdpb-pattern-open #swmPadsWin{width:min(1040px,calc(100vw - 32px))!important;height:min(660px,calc(100vh - 80px))!important;left:max(16px,calc((100vw - min(1040px,calc(100vw - 32px)))/2))!important;top:64px!important}}',
      '@media (prefers-reduced-motion:reduce){.sdpb *,.sdpb-switch *{transition:none!important;animation:none!important}.sdpb-step[data-v]{box-shadow:none}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, label) { var b = el('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); return b; }

  function ensureSwitch(host) {
    var sw = host.querySelector(':scope > .sdpb-switch');
    if (sw) return sw;
    sw = el('div', 'sdpb-switch'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Drum Kit mode');
    [['pads', 'Pads'], ['pattern', 'Pattern Builder']].forEach(function (m) {
      var b = btn('', m[1]); b.setAttribute('data-sdpb-mode', m[0]);
      b.addEventListener('click', function () { setMode(m[0]); });
      sw.appendChild(b);
    });
    var picker = host.querySelector(':scope > .sdk-picker');
    if (picker && picker.nextSibling) host.insertBefore(sw, picker.nextSibling);
    else if (picker) host.appendChild(sw);
    else { var hd = host.querySelector(':scope > .hd'); if (hd && hd.nextSibling) host.insertBefore(sw, hd.nextSibling); else host.appendChild(sw); }
    return sw;
  }

  function buildPanel(host) {
    var p = host.querySelector(':scope > .sdpb');
    if (p) return p;
    p = el('div', 'sdpb'); p.setAttribute('data-sdpb-for', host.id);
    p.setAttribute('role', 'region'); p.setAttribute('aria-label', 'Drum Pattern Builder');

    var bar1 = el('div', 'sdpb-bar');
    var playB = btn('sdpb-btn sdpb-play', '▶ Play Pattern', 'Play pattern'); playB.setAttribute('data-sdpb', 'play');
    playB.addEventListener('click', function () { if (play.on) stopPlay(); else startPlay(); });
    var seg = el('div', 'sdpb-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Pattern length');
    [16, 32].forEach(function (n) {
      var b = btn('', n + ' Steps'); b.setAttribute('data-sdpb-len', String(n)); b.title = n === 16 ? '1 bar' : '2 bars';
      b.addEventListener('click', function () { state.len = n; if (play.on) { stopPlay(); } save(); renderAll(); });
      seg.appendChild(b);
    });
    var addB = btn('sdpb-btn sdpb-add', '+ Add to Arranger', 'Add pattern to Arranger'); addB.setAttribute('data-sdpb', 'add');
    addB.addEventListener('click', function () { addToArranger(); });
    bar1.appendChild(playB); bar1.appendChild(seg); bar1.appendChild(addB);

    var bar2 = el('div', 'sdpb-bar');
    var sel = el('select', 'sdpb-sel'); sel.setAttribute('aria-label', 'Genre pattern preset'); sel.setAttribute('data-sdpb', 'preset');
    var o0 = el('option', '', 'Genre Presets'); o0.value = ''; sel.appendChild(o0);
    PRESET_NAMES.forEach(function (n) { var o = el('option', '', n); o.value = n; sel.appendChild(o); });
    sel.addEventListener('change', function () { if (sel.value) loadPreset(sel.value); });
    var rnd = btn('sdpb-btn', '🎲 Randomize', 'Randomize pattern'); rnd.setAttribute('data-sdpb', 'random');
    rnd.addEventListener('click', function () { randomize(); });
    var clr = btn('sdpb-btn', 'Clear', 'Clear pattern'); clr.setAttribute('data-sdpb', 'clear');
    clr.addEventListener('click', function () { state.steps = emptySteps(); state.preset = ''; save(); renderAll(); });
    var sw = el('label', 'sdpb-swing'); sw.appendChild(el('span', '', 'Swing'));
    var rng = el('input'); rng.type = 'range'; rng.min = '0'; rng.max = '65'; rng.step = '1'; rng.setAttribute('aria-label', 'Swing'); rng.setAttribute('data-sdpb', 'swing');
    rng.addEventListener('input', function () { state.swing = clamp(parseInt(rng.value, 10) || 0, 0, 65); save(); renderAll(); });
    var out = el('output', '', '0%');
    sw.appendChild(rng); sw.appendChild(out);
    bar2.appendChild(sel); bar2.appendChild(rnd); bar2.appendChild(clr); bar2.appendChild(sw);

    var kitLine = el('div', 'sdpb-kit'); kitLine.setAttribute('data-sdpb', 'kit');

    var scroll = el('div', 'sdpb-scroll');
    var grid = el('div', 'sdpb-grid'); grid.setAttribute('data-sdpb', 'grid');
    scroll.appendChild(grid);
    var foot = el('div', 'sdpb-foot', 'Tap a step: hit → accent → off · drag to paint · tap a lane name to audition the active kit');

    p.appendChild(bar1); p.appendChild(bar2); p.appendChild(kitLine); p.appendChild(scroll); p.appendChild(foot);
    host.appendChild(p);
    buildGrid(grid);
    wirePaint(grid);
    return p;
  }

  function buildGrid(grid) {
    grid.innerHTML = '';
    grid.appendChild(el('div', 'sdpb-corner'));
    for (var s = 0; s < 32; s++) {
      var n = el('div', 'sdpb-num' + (s > 0 && s % 4 === 0 ? ' sdpb-gap' : ''), String(s + 1));
      n.setAttribute('data-num', String(s));
      grid.appendChild(n);
    }
    LANES.forEach(function (ln, li) {
      var lh = el('div', 'sdpb-lh'); lh.setAttribute('data-lane', String(li));
      var aud = btn('sdpb-aud', ln.label, 'Audition ' + ln.label); aud.style.setProperty('--lc', ln.color); aud.setAttribute('data-sdpb', 'aud');
      aud.addEventListener('click', function () { hit(ln.row, false); aud.classList.add('sdpb-lit'); setTimeout(function () { aud.classList.remove('sdpb-lit'); }, 120); });
      var mu = btn('sdpb-mini sdpb-mute', 'M', 'Mute ' + ln.label); mu.setAttribute('aria-pressed', 'false'); mu.setAttribute('data-sdpb', 'mute');
      mu.addEventListener('click', function () { state.mute[li] = state.mute[li] ? 0 : 1; save(); renderAll(); });
      var cl = btn('sdpb-mini sdpb-lclear', '✕', 'Clear ' + ln.label); cl.setAttribute('data-sdpb', 'lclear');
      cl.addEventListener('click', function () { for (var k = 0; k < 32; k++) state.steps[li][k] = 0; save(); renderAll(); });
      lh.appendChild(aud); lh.appendChild(mu); lh.appendChild(cl);
      grid.appendChild(lh);
      for (var s2 = 0; s2 < 32; s2++) {
        var b = btn('sdpb-step' + (Math.floor(s2 / 4) % 2 === 0 ? ' sdpb-b0' : '') + (s2 > 0 && s2 % 4 === 0 ? ' sdpb-gap' : ''));
        b.setAttribute('data-lane', String(li)); b.setAttribute('data-step', String(s2)); b.setAttribute('data-v', '0');
        grid.appendChild(b);
      }
    });
  }

  function wirePaint(grid) {
    var paint = null;
    function cellAt(x, y) {
      var e = document.elementFromPoint(x, y);
      var c = e && e.closest ? e.closest('.sdpb-step') : null;
      return c && grid.contains(c) ? c : null;
    }
    function apply(c, v) {
      var li = +c.getAttribute('data-lane'), s = +c.getAttribute('data-step');
      if (state.steps[li][s] === v) return;
      state.steps[li][s] = v; state.preset = state.preset === 'Random' ? 'Random' : '';
      if (v) hit(LANES[li].row, v === 2);
      save(); renderAll();
    }
    grid.addEventListener('pointerdown', function (e) {
      var c = e.target.closest && e.target.closest('.sdpb-step'); if (!c) return;
      e.preventDefault();
      var li = +c.getAttribute('data-lane'), s = +c.getAttribute('data-step');
      var nv = (state.steps[li][s] + 1) % 3;
      paint = { v: nv, id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, last: c };
      apply(c, nv);
    });
    grid.addEventListener('pointermove', function (e) {
      if (!paint || e.pointerId !== paint.id) return;
      if (!paint.moved && Math.abs(e.clientX - paint.x) + Math.abs(e.clientY - paint.y) < 8) return;
      paint.moved = true;
      var c = cellAt(e.clientX, e.clientY);
      if (c && c !== paint.last) { paint.last = c; apply(c, paint.v); }
    });
    function end() { paint = null; }
    grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', end);
    grid.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var c = e.target.closest && e.target.closest('.sdpb-step'); if (!c) return;
      e.preventDefault();
      var li = +c.getAttribute('data-lane'), s = +c.getAttribute('data-step');
      apply(c, (state.steps[li][s] + 1) % 3);
    });
  }

  function renderPanel(p) {
    var playB = p.querySelector('.sdpb-play');
    playB.textContent = play.on ? '■ Stop' : '▶ Play Pattern';
    playB.setAttribute('aria-pressed', play.on ? 'true' : 'false');
    playB.setAttribute('aria-label', play.on ? 'Stop pattern' : 'Play pattern');
    p.querySelectorAll('[data-sdpb-len]').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-sdpb-len') === state.len ? 'true' : 'false'); });
    var sel = p.querySelector('.sdpb-sel');
    sel.value = PRESETS[state.preset] ? state.preset : '';
    var rng = p.querySelector('[data-sdpb="swing"]'); if (rng.value !== String(state.swing)) rng.value = String(state.swing);
    p.querySelector('.sdpb-swing output').textContent = state.swing + '%';
    var hits = 0; for (var l = 0; l < 8; l++) for (var s = 0; s < state.len; s++) if (state.steps[l][s]) hits++;
    p.querySelector('[data-sdpb="kit"]').textContent = '🥁 Kit: ' + currentKit() + ' · ' + tempo() + ' BPM · ' + (state.len === 32 ? '2 bars' : '1 bar') + ' · ' + hits + ' hits' + (state.preset ? ' · ' + state.preset : '');
    var grid = p.querySelector('.sdpb-grid');
    grid.style.gridTemplateColumns = 'auto repeat(' + state.len + ', var(--sdpb-sw, 34px))';
    grid.querySelectorAll('[data-num]').forEach(function (n) { n.style.display = +n.getAttribute('data-num') < state.len ? '' : 'none'; });
    grid.querySelectorAll('.sdpb-step').forEach(function (c) {
      var li = +c.getAttribute('data-lane'), s = +c.getAttribute('data-step');
      c.style.display = s < state.len ? '' : 'none';
      var v = String(state.steps[li][s]);
      if (c.getAttribute('data-v') !== v) c.setAttribute('data-v', v);
      c.setAttribute('aria-label', LANES[li].label + ' step ' + (s + 1) + ': ' + (v === '2' ? 'accent' : v === '1' ? 'hit' : 'off'));
      c.setAttribute('aria-pressed', v !== '0' ? 'true' : 'false');
    });
    LANES.forEach(function (ln, li) {
      var lh = grid.querySelector('.sdpb-lh[data-lane="' + li + '"]'); if (!lh) return;
      lh.querySelector('.sdpb-mute').setAttribute('aria-pressed', state.mute[li] ? 'true' : 'false');
      grid.querySelectorAll('.sdpb-step[data-lane="' + li + '"]').forEach(function (c) { c.classList.toggle('sdpb-muted', !!state.mute[li]); });
    });
  }

  function renderAll() {
    HOSTS.forEach(function (id) {
      var host = document.getElementById(id); if (!host) return;
      var sw = host.querySelector(':scope > .sdpb-switch');
      if (sw) sw.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sdpb-mode') === state.mode ? 'true' : 'false'); });
      host.classList.toggle('sdpb-on', state.mode === 'pattern');
      var p = host.querySelector(':scope > .sdpb');
      if (p && state.mode === 'pattern') renderPanel(p);
    });
    var win = document.getElementById('swmPadsWin');
    var inWin = !!(win && !win.hidden && HOSTS.some(function (id) { var h = document.getElementById(id); return h && h.parentNode === win; }));
    document.body.classList.toggle('sdpb-pattern-open', state.mode === 'pattern' && inWin);
  }

  function setMode(m) {
    state.mode = m === 'pattern' ? 'pattern' : 'pads';
    if (state.mode === 'pads' && play.on) stopPlay();
    save(); sync();
  }

  var syncing = false;
  function sync() {
    if (syncing) return; syncing = true;
    try {
      injectCSS();
      HOSTS.forEach(function (id) {
        var host = document.getElementById(id); if (!host) return;
        ensureSwitch(host);
        buildPanel(host);
      });
      renderAll();
    } catch (e) { if (window.console) console.warn('pattern builder', e); }
    syncing = false;
  }

  function boot() {
    sync();
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { clearTimeout(mo._t); mo._t = setTimeout(sync, 150); });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    setInterval(sync, 1500);
    window.addEventListener('resize', function () { setTimeout(sync, 100); });
    /* kit changes (picker select, Prev/Next, category list, track follow) refresh the kit line promptly */
    ['click', 'change', 'pointerup'].forEach(function (ev) { document.addEventListener(ev, function () { setTimeout(sync, 60); setTimeout(sync, 350); }, true); });
    var tries = 0, wi = setInterval(function () {
      var L = lab(); tries++;
      if (L && L.setDrumKit && !L.setDrumKit.__sdpb) {
        var o = L.setDrumKit;
        var w = function () { var r = o.apply(this, arguments); try { setTimeout(sync, 30); } catch (e) {} return r; };
        w.__sdpb = true; L.setDrumKit = w;
      }
      if ((L && L.setDrumKit && L.setDrumKit.__sdpb) || tries > 60) clearInterval(wi);
    }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', function () { setTimeout(sync, 500); });

  window.sparkDrumPatternBuilderV1 = {
    version: '1.0.0',
    state: function () { return JSON.parse(JSON.stringify(state)); },
    setMode: setMode,
    loadPreset: loadPreset,
    randomize: randomize,
    play: startPlay,
    stop: stopPlay,
    isPlaying: function () { return play.on; },
    addToArranger: addToArranger,
    notes: patternNotes,
    lanes: LANES.map(function (l) { return l.row; }),
    presets: PRESET_NAMES.slice(),
    stats: stats,
    sync: sync
  };
})();
