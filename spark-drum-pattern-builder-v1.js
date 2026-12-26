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
  /* preset strings: '.' off, 'x' hit, 'X' accent. 16 steps each; 'a'/'b'/'c' = 2x/3x/4x roll. */
  var PRESET_GROUPS = [
    { label: 'Hip-Hop / Trap', names: ['Trap Bounce', 'Dark Trap Rolls', 'Boom Bap 90s', 'UK Drill', 'Phonk Cowbell', 'Lo-Fi Chill'] },
    { label: 'Pop / R&B', names: ['Pop Radio', 'R&B Slow Jam', 'Neo-Soul Pocket', 'Synthwave 80s', 'Disco Funk', 'Electro Pop'] },
    { label: 'Dance / Club', names: ['House 4-on-Floor', 'Deep House', 'Tech House', 'Techno Drive', 'Jersey Club', 'Drum & Bass'] },
    { label: 'Global / Acoustic', names: ['Afrobeats Groove', 'Reggaeton Dembow', 'Dancehall', 'Latin Bossa', 'Classic Rock', 'Half-Time Stadium'] }
  ];
  var PRESETS = {
    'Trap Bounce':     { swing: 0,  p: { kick: 'X.....x...X...x.', snare: '........X.......', clap: '........X.......', hat: 'x.xxx.x.xxx.xxcx', ohat: '..............x.', rim: '..........x.....', crash: 'X...............' } },
    'Dark Trap Rolls': { swing: 0,  p: { kick: 'X......x..X....x', snare: '........X.......', clap: '........x.......', hat: 'xxbxxxaxxxxcxxbx', rim: '...........x...x', crash: 'X...............' } },
    'Boom Bap 90s':    { swing: 54, p: { kick: 'X.....x..X....x.', snare: '....X.......X..x', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' } },
    'UK Drill':        { swing: 0,  p: { kick: 'X......x..X.....', snare: '........X.......', hat: 'x.x.xxx.x.x.xxbx', rim: '..........x...x.', crash: 'X...............' } },
    'Phonk Cowbell':   { swing: 10, p: { kick: 'X.....x...X.....', snare: '........X.......', clap: '........X.......', hat: 'x.x.x.x.x.x.x.x.', rim: 'X..x.X..x.X..x.X', crash: 'X...............' } },
    'Lo-Fi Chill':     { swing: 58, p: { kick: 'X......x..X.....', snare: '....x.......x...', rim: '....X.......X...', hat: 'x.x.x.xxx.x.x.xx', ohat: '..........x.....' } },
    'Pop Radio':       { swing: 0,  p: { kick: 'X.......X..x....', snare: '....X.......X...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'R&B Slow Jam':    { swing: 32, p: { kick: 'X.....x.....x...', snare: '....x.......x...', rim: '....X.......X...', hat: 'x.xxx.x.xxx.x.xx', ohat: '..............x.' } },
    'Neo-Soul Pocket': { swing: 46, p: { kick: 'X......x..x.....', snare: '....X.......X.x.', hat: 'x.xxx.xxx.xxx.xx', rim: '.......x.......x', ohat: '..........x.....' } },
    'Synthwave 80s':   { swing: 0,  p: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.', tom: '..............xx', crash: 'X...............' } },
    'Disco Funk':      { swing: 8,  p: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.', clap: '....x.......x...' } },
    'Electro Pop':     { swing: 0,  p: { kick: 'X...x...X...x..x', snare: '....X.......X...', clap: '....X.......X...', hat: 'x.x.x.x.x.x.x.xa', crash: 'X...............' } },
    'House 4-on-Floor':{ swing: 0,  p: { kick: 'X...X...X...X...', clap: '....X.......X...', hat: '..x...x...x...x.', ohat: '..x...x...x...x.', crash: 'X...............' } },
    'Deep House':      { swing: 14, p: { kick: 'X...X...X...X...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.', rim: '.......x.......x' } },
    'Tech House':      { swing: 6,  p: { kick: 'X...X...X...X...', clap: '....X.......X...', hat: '..x...x...x...x.', ohat: '..x...x...x...x.', rim: '...x..x....x..x.', tom: '..............x.' } },
    'Techno Drive':    { swing: 0,  p: { kick: 'X...X...X...X...', hat: '..x...x...x...x.', ohat: '..X...X...X...X.', rim: '....x.......x...', crash: 'X...............' } },
    'Jersey Club':     { swing: 0,  p: { kick: 'X..X..x.X..X..x.', clap: '...X..x....X..x.', snare: '...x.......x....', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'Drum & Bass':     { swing: 0,  p: { kick: 'X.........X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..........x.....', crash: 'X...............' } },
    'Afrobeats Groove':{ swing: 12, p: { kick: 'X.....x...x..x..', rim: '..x.X..x.x..X..x', hat: 'x.xxx.xxx.xxx.xx', ohat: '..........x.....', tom: '..............x.' } },
    'Reggaeton Dembow':{ swing: 0,  p: { kick: 'X...X...X...X...', snare: '...x..x....x..x.', rim: '...X..X....X..X.', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'Dancehall':       { swing: 0,  p: { kick: '...X.......X....', snare: '...X.......X....', rim: '......x.......x.', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'Latin Bossa':     { swing: 0,  p: { kick: 'X.....x.X.....x.', rim: 'x..x..x.x..x..x.', hat: 'x.x.x.x.x.x.x.x.', tom: '..............x.' } },
    'Classic Rock':    { swing: 0,  p: { kick: 'X.......X.X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'Half-Time Stadium':{ swing: 0, p: { kick: 'X.......X..x....', snare: '........X.......', tom: '.............xxx', crash: 'X...............' } },
    'Trap':      { alias: 'Trap Bounce', swing: 0,  p: { kick: 'X.....x...X.....', snare: '........X.......', clap: '........X.......', hat: 'x.xxx.x.xxx.xxxx', ohat: '..............x.', rim: '..........x.....', crash: 'X...............' } },
    'Boom Bap':  { alias: 'Boom Bap 90s', swing: 54, p: { kick: 'X.....x..X......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..............x.' } },
    'House':     { alias: 'House 4-on-Floor', swing: 0,  p: { kick: 'X...X...X...X...', clap: '....X.......X...', hat: '..x...x...x...x.', ohat: '..x...x...x...x.', crash: 'X...............' } },
    'Pop':       { alias: 'Pop Radio', swing: 0,  p: { kick: 'X.......X..x....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'R&B':       { alias: 'R&B Slow Jam', swing: 30, p: { kick: 'X.....x.....x...', snare: '....x.......x...', rim: '....X.......X...', hat: 'x.xxx.x.xxx.x.xx', ohat: '..............x.' } },
    'Drill':     { alias: 'UK Drill', swing: 0,  p: { kick: 'X......x..X.....', snare: '........X.......', hat: 'x.x.xxx.x.x.xxx.', rim: '..........x...x.', crash: 'X...............' } },
    'Reggaeton': { alias: 'Reggaeton Dembow', swing: 0,  p: { kick: 'X...X...X...X...', snare: '...x..x....x..x.', rim: '...X..X....X..X.', hat: 'x.x.x.x.x.x.x.x.', crash: 'X...............' } },
    'Synthwave': { alias: 'Synthwave 80s', swing: 0,  p: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.', tom: '..............x.', crash: 'X...............' } }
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
  function onesArr(v) { var a = []; for (var l = 0; l < 8; l++) { var r = []; for (var s = 0; s < 32; s++) r.push(v); a.push(r); } return a; }
  var STYLES = ['Any', 'Trap / Drill', 'Boom Bap / Hip-Hop', 'Pop / R&B', 'House / Club', 'Afro / Latin', 'Rock / Funk'];
  var DENSITIES = ['Minimal', 'Groove', 'Busy'];
  var state = { mode: 'pads', len: 16, swing: 0, preset: '', steps: emptySteps(), mute: [0, 0, 0, 0, 0, 0, 0, 0],
    reps: onesArr(1), pitch: onesArr(0), lock: [0, 0, 0, 0, 0, 0, 0, 0], style: 'Any', density: 'Groove' };
  var selStep = null; /* selected step { l, s } for the Step Editor */
  var undoStack = [];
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
      if (Array.isArray(o.reps)) for (var rl = 0; rl < 8; rl++) if (Array.isArray(o.reps[rl])) for (var rs = 0; rs < 32; rs++) state.reps[rl][rs] = clamp(o.reps[rl][rs] | 0 || 1, 1, 4);
      if (Array.isArray(o.pitch)) for (var pl = 0; pl < 8; pl++) if (Array.isArray(o.pitch[pl])) for (var ps = 0; ps < 32; ps++) state.pitch[pl][ps] = clamp(o.pitch[pl][ps] | 0, -12, 12);
      if (Array.isArray(o.lock)) for (var lk = 0; lk < 8; lk++) state.lock[lk] = o.lock[lk] ? 1 : 0;
      if (STYLES.indexOf(o.style) >= 0) state.style = o.style;
      if (DENSITIES.indexOf(o.density) >= 0) state.density = o.density;
    } catch (e) {}
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify({ mode: state.mode, len: state.len, swing: state.swing, preset: state.preset, steps: state.steps, mute: state.mute, reps: state.reps, pitch: state.pitch, lock: state.lock, style: state.style, density: state.density })); } catch (e) {}
  }
  load();

  function snapshot() { return JSON.stringify({ steps: state.steps, reps: state.reps, pitch: state.pitch, swing: state.swing, preset: state.preset, mute: state.mute }); }
  function pushUndo() { undoStack.push(snapshot()); if (undoStack.length > 40) undoStack.shift(); }
  function undoPattern() {
    if (!undoStack.length) { toast('Nothing to undo in Pattern Builder.'); renderAll(); return false; }
    var o = JSON.parse(undoStack.pop());
    state.steps = o.steps; state.reps = o.reps || onesArr(1); state.pitch = o.pitch || onesArr(0);
    state.swing = o.swing || 0; state.preset = o.preset || ''; if (o.mute) state.mute = o.mute;
    save(); renderAll();
    return true;
  }

  function loadPreset(name) {
    var P = PRESETS[name]; if (!P) return false;
    pushUndo();
    state.steps = emptySteps(); state.reps = onesArr(1); state.pitch = onesArr(0);
    LANES.forEach(function (ln, li) {
      var str = P.p[ln.row] || '';
      for (var s = 0; s < 16; s++) {
        var ch = str.charAt(s);
        var roll = ch === 'a' ? 2 : ch === 'b' ? 3 : ch === 'c' ? 4 : 0;
        state.steps[li][s] = ch === 'X' ? 2 : (ch === 'x' || roll) ? 1 : 0;
        if (roll) state.reps[li][s] = roll;
        if (state.len === 32) { state.steps[li][s + 16] = state.steps[li][s]; state.reps[li][s + 16] = state.reps[li][s]; }
      }
    });
    selStep = null;
    state.swing = P.swing || 0;
    state.preset = name;
    state.mute = [0, 0, 0, 0, 0, 0, 0, 0];
    save(); renderAll();
    return true;
  }
  /* ---------------- smart randomizer ---------------- */
  function laneIndex(row) { for (var i = 0; i < LANES.length; i++) if (LANES[i].row === row) return i; return -1; }
  function clearLane(li) { for (var k = 0; k < 32; k++) { state.steps[li][k] = 0; state.reps[li][k] = 1; state.pitch[li][k] = 0; } }
  function put(row, s, v, reps) {
    var li = laneIndex(row); if (li < 0 || s < 0 || s >= state.len) return;
    state.steps[li][s] = v; state.reps[li][s] = reps || 1; state.pitch[li][s] = 0;
  }
  function chance(p) { return Math.random() < p; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  var STYLE_GEN = {
    'Trap / Drill': function (o, d, drill) {
      put('kick', o + 0, 2);
      [3, 6, 7, 10, 11, 14].forEach(function (s) { if (chance([0.2, 0.45, 0.7][d])) put('kick', o + s, 1); });
      put('snare', o + 8, 2); put('clap', o + 8, 2);
      for (var s = 0; s < 16; s++) {
        var on = drill ? (s % 2 === 0 || chance(0.45)) : (s % 2 === 0 || d === 2 || chance(0.35));
        if (d === 0 && s % 2) on = false;
        if (on) put('hat', o + s, s % 4 === 0 ? 2 : 1);
      }
      if (d >= 1) { var rs = pick([7, 11, 13, 15]); state.reps[laneIndex('hat')][o + rs] = pick(d === 2 ? [3, 4] : [2, 3]); state.steps[laneIndex('hat')][o + rs] = 1; }
      if (d === 2) { var rs2 = pick([3, 5, 14]); state.reps[laneIndex('hat')][o + rs2] = 2; state.steps[laneIndex('hat')][o + rs2] = 1; }
      if (chance(0.5)) put('ohat', o + 14, 1);
      if (d >= 1 && chance(0.6)) put('rim', o + pick([6, 10, 11]), 1);
      if (o === 0) put('crash', 0, 2);
    },
    'Boom Bap / Hip-Hop': function (o, d) {
      put('kick', o + 0, 2);
      [6, 7, 10].forEach(function (s) { if (chance([0.35, 0.6, 0.8][d])) put('kick', o + s, s === 10 ? 2 : 1); });
      if (d === 2 && chance(0.5)) put('kick', o + 13, 1);
      put('snare', o + 4, 2); put('snare', o + 12, 2);
      if (d === 2 && chance(0.5)) put('snare', o + 15, 1);
      for (var s = 0; s < 16; s += (d === 0 ? 4 : 2)) put('hat', o + s, s % 4 === 0 ? 2 : 1);
      if (d === 2) for (var q = 1; q < 16; q += 4) if (chance(0.5)) put('hat', o + q, 1);
      if (chance(0.4)) put('ohat', o + 14, 1);
    },
    'Pop / R&B': function (o, d) {
      put('kick', o + 0, 2);
      [8, 10, 11].forEach(function (s) { if (chance(s === 8 ? 0.7 : [0.15, 0.4, 0.6][d])) put('kick', o + s, 1); });
      put('snare', o + 4, 2); put('snare', o + 12, 2);
      if (d >= 1 && chance(0.5)) { put('clap', o + 4, 1); put('clap', o + 12, 1); }
      for (var s = 0; s < 16; s += (d === 2 ? 1 : 2)) put('hat', o + s, s % 4 === 0 ? 2 : 1);
      if (d === 2 && chance(0.5)) put('rim', o + pick([7, 14, 15]), 1);
      if (o === 0 && chance(0.6)) put('crash', 0, 2);
    },
    'House / Club': function (o, d) {
      for (var k = 0; k < 16; k += 4) put('kick', o + k, 2);
      put('clap', o + 4, 2); put('clap', o + 12, 2);
      for (var s = 2; s < 16; s += 4) { put('ohat', o + s, 1); if (d === 2) put('hat', o + s, 1); }
      if (d >= 1) for (var h = 0; h < 16; h += 2) if (chance(d === 2 ? 0.8 : 0.5)) put('hat', o + h, h % 4 === 0 ? 1 : 2);
      if (d === 2) [3, 7, 11, 15].forEach(function (s) { if (chance(0.4)) put('rim', o + s, 1); });
      if (o === 0) put('crash', 0, 2);
    },
    'Afro / Latin': function (o, d) {
      var dembow = chance(0.5);
      if (dembow) { for (var k = 0; k < 16; k += 4) put('kick', o + k, 2); [3, 6, 11, 14].forEach(function (s) { put('rim', o + s, 1); put('snare', o + s, 1); }); }
      else { put('kick', o + 0, 2); [6, 10, 13].forEach(function (s) { if (chance([0.4, 0.65, 0.85][d])) put('kick', o + s, 1); }); [2, 5, 8, 11, 14].forEach(function (s) { if (chance(0.7)) put('rim', o + s, s === 5 || s === 11 ? 2 : 1); }); }
      for (var s = 0; s < 16; s += (d === 0 ? 2 : 1)) put('hat', o + s, s % 4 === 0 ? 2 : 1);
      if (d >= 1 && chance(0.5)) put('tom', o + pick([12, 14, 15]), 1);
      if (d === 2 && chance(0.5)) put('ohat', o + 10, 1);
    },
    'Rock / Funk': function (o, d) {
      put('kick', o + 0, 2);
      [8, 10].forEach(function (s) { if (chance(s === 8 ? 0.75 : 0.4)) put('kick', o + s, 1); });
      put('snare', o + 4, 2); put('snare', o + 12, 2);
      if (d === 2 && chance(0.4)) put('snare', o + 15, 1);
      for (var s = 0; s < 16; s += (d === 2 ? 1 : 2)) put('hat', o + s, s % 4 === 0 ? 2 : 1);
      if (d >= 1 && chance(0.4)) put('tom', o + 14, 1);
      if (o === 0 && chance(0.6)) put('crash', 0, 2);
    }
  };
  var STYLE_SWING = { 'Any': 0, 'Trap / Drill': 0, 'Boom Bap / Hip-Hop': 54, 'Pop / R&B': 16, 'House / Club': 4, 'Afro / Latin': 8, 'Rock / Funk': 0 };

  function buildRandom() {
    pushUndo();
    var style = state.style;
    var d = Math.max(0, DENSITIES.indexOf(state.density));
    var locked = state.lock.slice();
    var saved = locked.map(function (lk, li) { return lk ? { s: state.steps[li].slice(), r: state.reps[li].slice(), p: state.pitch[li].slice() } : null; });
    for (var l = 0; l < 8; l++) if (!locked[l]) clearLane(l);
    var bars = state.len / 16;
    for (var b = 0; b < bars; b++) {
      var st = style === 'Any' ? pick(STYLES.slice(1)) : style;
      STYLE_GEN[st](b * 16, d, st === 'Trap / Drill' && chance(0.4));
    }
    for (var r = 0; r < 8; r++) if (saved[r]) { state.steps[r] = saved[r].s; state.reps[r] = saved[r].r; state.pitch[r] = saved[r].p; }
    if (style !== 'Any') state.swing = STYLE_SWING[style] || 0;
    state.preset = 'Random · ' + style + ' · ' + state.density;
    selStep = null;
    save(); renderAll();
  }

  function variation() {
    pushUndo();
    var changed = 0;
    for (var l = 0; l < 8; l++) {
      if (state.lock[l]) continue;
      var row = LANES[l].row;
      for (var s = 0; s < state.len; s++) {
        var v = state.steps[l][s];
        if (row === 'hat' || row === 'ohat') {
          if (v && chance(0.18)) { state.reps[l][s] = state.reps[l][s] > 1 ? 1 : pick([2, 3]); changed++; }
          else if (v && chance(0.12)) { state.steps[l][s] = v === 2 ? 1 : 2; changed++; }
          else if (!v && chance(0.08) && s % 2 === 1) { state.steps[l][s] = 1; changed++; }
        } else if (row === 'kick') {
          if (v && s % 4 !== 0 && chance(0.3)) { state.steps[l][s] = 0; state.reps[l][s] = 1; changed++; }
          else if (!v && chance(0.12) && (s % 2 === 0 || s % 4 === 3)) { state.steps[l][s] = 1; changed++; }
        } else if (row === 'snare' || row === 'clap') {
          if (v && s % 8 !== 4 && chance(0.3)) { state.steps[l][s] = 0; changed++; }
          else if (!v && chance(0.08) && s % 2 === 1) { state.steps[l][s] = 1; changed++; }
          else if (v && chance(0.15)) { state.reps[l][s] = 2; changed++; }
        } else {
          if (v && chance(0.35)) { state.steps[l][s] = 0; changed++; }
          else if (!v && chance(0.06)) { state.steps[l][s] = 1; changed++; }
        }
      }
    }
    state.preset = (state.preset ? state.preset.replace(/ · Variation$/, '') : 'Beat') + ' · Variation';
    save(); renderAll();
    return changed;
  }
  function randomize() { buildRandom(); }

  /* ---------------- per-step pitch engine ----------------
     Drum voices are synthesized (oscillators + filtered noise). While a pitched hit is
     triggered, frequency AudioParams of oscillators / filters created for it are scaled by
     2^(semitones/12). Preview calls are pitched directly; Arranger playback / WAV export go
     through galaSparkAlbumBridgeV11.playDrum, where the note being scheduled is tracked by
     wrapping Array.prototype.forEach only for arrays that contain pitched Pattern Builder notes. */
  var pitchSemis = 0;
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function noteLabel(midi) { return NOTE_NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1); }
  function installPitchEngine() {
    if (window.__sdpbPitchEngine) return;
    var B = window.BaseAudioContext;
    if (!B) return;
    window.__sdpbPitchEngine = true;
    function scaleParam(p) {
      if (!p || p.__sdpb) return;
      p.__sdpb = true;
      ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime'].forEach(function (m) {
        var o = p[m]; if (!o) return;
        p[m] = function (v) { if (pitchSemis) v = v * Math.pow(2, pitchSemis / 12); return o.apply(this, [v].concat(Array.prototype.slice.call(arguments, 1))); };
      });
      var st = p.setTargetAtTime;
      if (st) p.setTargetAtTime = function (v) { if (pitchSemis) v = v * Math.pow(2, pitchSemis / 12); return st.apply(this, [v].concat(Array.prototype.slice.call(arguments, 1))); };
      try {
        var d = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
        if (d && d.set) Object.defineProperty(p, 'value', { configurable: true, enumerable: d.enumerable, get: function () { return d.get.call(this); }, set: function (v) { d.set.call(this, pitchSemis ? v * Math.pow(2, pitchSemis / 12) : v); } });
      } catch (e) {}
    }
    ['createOscillator', 'createBiquadFilter'].forEach(function (m) {
      var o = B.prototype[m]; if (!o) return;
      B.prototype[m] = function () { var n = o.apply(this, arguments); if (pitchSemis) { try { scaleParam(n.frequency); } catch (e) {} } return n; };
    });
    var of = Array.prototype.forEach;
    Array.prototype.forEach = function (cb, thisArg) {
      var a = this;
      if (a && a.length && a.__sdpbPitched && typeof cb === 'function') {
        return of.call(a, function (n, i, arr) {
          var prev = pitchSemis;
          if (n && typeof n === 'object' && n.row && n.sdpbPitch) pitchSemis = clamp(n.pitch | 0, -12, 12);
          try { return cb.call(thisArg, n, i, arr); } finally { pitchSemis = prev; }
        }, thisArg);
      }
      return of.call(a, cb, thisArg);
    };
  }
  function withPitch(semis, fn) {
    var prev = pitchSemis;
    pitchSemis = clamp(semis | 0, -12, 12);
    try { return fn(); } finally { pitchSemis = prev; }
  }
  /* mark clip note arrays that carry pitched Pattern Builder notes (live + saved projects) */
  function markPitchedClips() {
    try {
      var sd = SD(); if (!sd || !sd.rows) return;
      sd.rows().forEach(function (r) {
        var clips = r && r.tr && r.tr.sdClips; if (!Array.isArray(clips)) return;
        clips.forEach(function (c) {
          if (!c || !Array.isArray(c.notes) || c.notes.__sdpbPitched) return;
          for (var i = 0; i < c.notes.length; i++) { var n = c.notes[i]; if (n && n.sdpbPitch && n.pitch) { try { Object.defineProperty(c.notes, '__sdpbPitched', { value: true, configurable: true }); } catch (e) { c.notes.__sdpbPitched = true; } break; } }
          ['_loopBaseNotes'].forEach(function (k) { var b = c[k]; if (Array.isArray(b) && !b.__sdpbPitched && b.some(function (n) { return n && n.sdpbPitch && n.pitch; })) { try { Object.defineProperty(b, '__sdpbPitched', { value: true, configurable: true }); } catch (e) { b.__sdpbPitched = true; } } });
        });
      });
    } catch (e) {}
  }

  /* ---------------- audio preview ---------------- */
  var stats = { hits: 0, byKit: {}, lastKit: null, added: 0 };
  function hit(row, accent, semis) {
    if (semis) { installPitchEngine(); return withPitch(semis, function () { return hitRaw(row, accent); }); }
    return hitRaw(row, accent);
  }
  function hitRaw(row, accent) {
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
        if (v && !state.mute[l]) fired.push([LANES[l].row, v === 2, state.pitch[l][s] || 0, clamp(state.reps[l][s] || 1, 1, 4)]);
      }
      play.queue.push({ step: s, time: play.nextTime });
      (function (list, when, sd) {
        list.forEach(function (f) {
          var reps = f[3];
          for (var k = 0; k < reps; k++) {
            var wait = Math.max(0, (when + (k * sd) / reps - c.currentTime) * 1000);
            (function (f, k) {
              setTimeout(function () { if (!play.on) return; hit(f[0], f[1] && k === 0, f[2]); }, wait);
            })(f, k);
          }
        });
      })(fired, t, play.stepDur);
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
      var selRow = ag && ag.getSelectedRow && ag.getSelectedRow();
      if (selRow && selRow.tr && selRow.tr.role === 'drums' && selRow.kind !== 'audio') {
        for (var i = 0; i < rs.length; i++) if (rs[i].tr === selRow.tr) return rs[i];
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
        var reps = clamp(state.reps[l][s] || 1, 1, 4);
        var pit = clamp(state.pitch[l][s] || 0, -12, 12);
        for (var k = 0; k < reps; k++) {
          var nb = { beat: Math.round((b + (k * stepBeats) / reps) * 10000) / 10000, len: Math.round((stepBeats / reps) * 10000) / 10000, row: LANES[l].row, vel: v === 2 && k === 0 ? 124 : (reps > 1 && k > 0 ? 84 : 96), midi: midiOf(LANES[l].row) + pit };
          if (reps > 1) nb.roll = reps;
          if (pit) { nb.pitch = pit; nb.sdpbPitch = 1; }
          notes.push(nb);
        }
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
    installPitchEngine(); markPitchedClips();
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
      ' #sdPadsV.sdpb-on .sdpb{overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch}',
      ' #sdPadsV.sdpb-on .sdpb-scroll{flex:none;height:250px;min-height:250px}',
      ' #sdPadsV.sdpb-on .sdpb-bar{gap:5px}',
      ' #sdPadsV.sdpb-on .sdpb-switch{margin:2px 0}',
      ' body.sdpb-pattern-open #swmPadsWin{top:calc(96px + env(safe-area-inset-top,0px))!important}',
      '}',
      '@media (min-width:901px){#sdPads.sdpb-on > .sdk-picker .sdk-chips,#sdPads.sdpb-on > .sdk-picker .sdk-badge,#sdPads.sdpb-on > .hd{display:none!important}#sdPads.sdpb-on > .sdk-picker{padding:2px 4px!important}#sdPads.sdpb-on .sdpb-foot{display:none}#sdPads.sdpb-on .sdpb{gap:4px} body.sdpb-pattern-open #swmPadsWin{width:min(1040px,calc(100vw - 32px))!important;height:min(690px,calc(100vh - 104px))!important;left:max(16px,calc((100vw - min(1040px,calc(100vw - 32px)))/2))!important;top:64px!important}}',
      '.sdpb-rbar{border:1px solid rgba(141,235,250,.35);border-radius:12px;padding:5px;background:rgba(8,14,30,.7)}',
      '.sdpb-rlabel{font:800 12px/1 inherit;color:#8DEBFA;letter-spacing:.03em;flex:none;padding:0 4px}',
      '.sdpb-build{border-color:#8DEBFA;color:#8DEBFA}',
      '.sdpb-mini.sdpb-lock{font-size:12px}',
      '.sdpb-mini.sdpb-lock[aria-pressed="true"]{background:linear-gradient(180deg,#FFD968,#C9A227);color:#1a1204;border-color:#FFD968}',
      '.sdpb-step .sdpb-badge{position:absolute;right:1px;top:0;font:800 9px/1 inherit;color:#04141a;background:#F3EAD8;border-radius:4px;padding:1px 2px;pointer-events:none}',
      '.sdpb-step .sdpb-pb{position:absolute;left:2px;bottom:1px;font:800 8px/1 inherit;color:#fff;pointer-events:none;text-shadow:0 0 3px #000}',
      '.sdpb-step.sdpb-sel{outline:2px solid #FFD968;outline-offset:1px;box-shadow:0 0 12px rgba(255,217,104,.8)}',
      '.sdpb-editor{border:1px solid rgba(255,217,104,.45);border-radius:12px;padding:4px 6px;background:rgba(8,14,30,.7)}',
      '.sdpb-editor .sdpb-seg button{min-width:46px}',
      '.sdpb-read{min-width:76px;text-align:center;font:800 13px/1 inherit;color:#FFD968;flex:none}',
      '.sdpb-estep{flex:1 1 120px;min-width:0;font:700 12px/1.2 inherit;color:#F3EAD8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '@media (max-width:900px){.sdpb-rlabel{width:100%}}',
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
    var presetSel = el('select', 'sdpb-sel'); presetSel.setAttribute('aria-label', 'Studio preset pattern'); presetSel.setAttribute('data-sdpb', 'preset');
    var o0 = el('option', '', 'Studio Presets (24)'); o0.value = ''; presetSel.appendChild(o0);
    PRESET_GROUPS.forEach(function (g) {
      var og = document.createElement('optgroup'); og.label = g.label;
      g.names.forEach(function (n) { var o = el('option', '', n); o.value = n; og.appendChild(o); });
      presetSel.appendChild(og);
    });
    presetSel.setAttribute('aria-label', 'Studio preset pattern');
    presetSel.addEventListener('change', function () { if (presetSel.value) loadPreset(presetSel.value); });
    var rnd = btn('sdpb-btn', '🎲 Randomize', 'Randomize pattern'); rnd.setAttribute('data-sdpb', 'random');
    rnd.textContent = '🎲 Build Random Pattern'; rnd.setAttribute('aria-label', 'Build random pattern');
    rnd.classList.add('sdpb-build');
    rnd.addEventListener('click', function () { buildRandom(); });
    var clr = btn('sdpb-btn', 'Clear', 'Clear pattern'); clr.setAttribute('data-sdpb', 'clear');
    clr.addEventListener('click', function () { pushUndo(); state.steps = emptySteps(); state.reps = onesArr(1); state.pitch = onesArr(0); state.preset = ''; selStep = null; save(); renderAll(); });
    var sw = el('label', 'sdpb-swing'); sw.appendChild(el('span', '', 'Swing'));
    var rng = el('input'); rng.type = 'range'; rng.min = '0'; rng.max = '65'; rng.step = '1'; rng.setAttribute('aria-label', 'Swing'); rng.setAttribute('data-sdpb', 'swing');
    rng.addEventListener('input', function () { state.swing = clamp(parseInt(rng.value, 10) || 0, 0, 65); save(); renderAll(); });
    var out = el('output', '', '0%');
    sw.appendChild(rng); sw.appendChild(out);
    bar2.appendChild(presetSel); bar2.appendChild(clr); bar2.appendChild(sw);

    var rbar = el('div', 'sdpb-bar sdpb-rbar'); rbar.setAttribute('role', 'group'); rbar.setAttribute('aria-label', 'Smart Randomizer Pattern Builder');
    rbar.appendChild(el('span', 'sdpb-rlabel', '🎲 Smart Randomizer'));
    var styleSel = el('select', 'sdpb-sel sdpb-style'); styleSel.setAttribute('aria-label', 'Randomizer style / vibe'); styleSel.setAttribute('data-sdpb', 'style');
    STYLES.forEach(function (n) { var o = el('option', '', n); o.value = n; styleSel.appendChild(o); });
    styleSel.addEventListener('change', function () { if (STYLES.indexOf(styleSel.value) >= 0) state.style = styleSel.value; save(); renderAll(); });
    var dens = el('div', 'sdpb-seg'); dens.setAttribute('role', 'group'); dens.setAttribute('aria-label', 'Randomizer density');
    DENSITIES.forEach(function (n) {
      var b = btn('', n); b.setAttribute('data-sdpb-density', n);
      b.addEventListener('click', function () { state.density = n; save(); renderAll(); });
      dens.appendChild(b);
    });
    var vary = btn('sdpb-btn', '✨ Variation', 'Make a variation of the current beat'); vary.setAttribute('data-sdpb', 'variation');
    vary.addEventListener('click', function () { variation(); });
    var undoB = btn('sdpb-btn', '↩ Undo', 'Undo last pattern change'); undoB.setAttribute('data-sdpb', 'undo');
    undoB.addEventListener('click', function () { undoPattern(); });
    rbar.appendChild(styleSel); rbar.appendChild(dens); rbar.appendChild(rnd); rbar.appendChild(vary); rbar.appendChild(undoB);

    var ed = el('div', 'sdpb-bar sdpb-editor'); ed.setAttribute('role', 'group'); ed.setAttribute('aria-label', 'Step Editor');
    var estep = el('span', 'sdpb-estep', 'Step Editor · tap a step'); estep.setAttribute('data-sdpb', 'estep');
    var rseg = el('div', 'sdpb-seg'); rseg.setAttribute('role', 'group'); rseg.setAttribute('aria-label', 'Notes per hit');
    [1, 2, 3, 4].forEach(function (n) {
      var b = btn('', n + '×'); b.setAttribute('data-sdpb-reps', String(n)); b.setAttribute('aria-label', n + (n === 1 ? ' note per hit' : ' notes per hit'));
      b.addEventListener('click', function () { if (!selActive()) return; state.reps[selStep.l][selStep.s] = n; save(); renderAll(); });
      rseg.appendChild(b);
    });
    var pm = btn('sdpb-btn sdpb-pminus', '−', 'Pitch down one semitone'); pm.setAttribute('data-sdpb', 'pminus');
    var pr = el('output', 'sdpb-read', '0 st'); pr.setAttribute('data-sdpb', 'pread'); pr.setAttribute('aria-label', 'Step pitch');
    var pp = btn('sdpb-btn sdpb-pplus', '+', 'Pitch up one semitone'); pp.setAttribute('data-sdpb', 'pplus');
    var p0 = btn('sdpb-btn sdpb-preset0', '0', 'Reset pitch'); p0.setAttribute('data-sdpb', 'preset0');
    function nudge(d) {
      if (!selActive()) return;
      state.pitch[selStep.l][selStep.s] = d === 0 ? 0 : clamp((state.pitch[selStep.l][selStep.s] || 0) + d, -12, 12);
      hit(LANES[selStep.l].row, false, state.pitch[selStep.l][selStep.s]);
      save(); renderAll();
    }
    pm.addEventListener('click', function () { nudge(-1); });
    pp.addEventListener('click', function () { nudge(1); });
    p0.addEventListener('click', function () { nudge(0); });
    ed.appendChild(estep); ed.appendChild(rseg); ed.appendChild(pm); ed.appendChild(pr); ed.appendChild(pp); ed.appendChild(p0);

    var kitLine = el('div', 'sdpb-kit'); kitLine.setAttribute('data-sdpb', 'kit');

    var scroll = el('div', 'sdpb-scroll');
    var grid = el('div', 'sdpb-grid'); grid.setAttribute('data-sdpb', 'grid');
    scroll.appendChild(grid);
    var foot = el('div', 'sdpb-foot', 'Tap a step: hit → accent → off · drag to paint · tap a lane name to audition the active kit');

    p.appendChild(bar1); p.appendChild(bar2); p.appendChild(rbar); p.appendChild(ed); p.appendChild(kitLine); p.appendChild(scroll); p.appendChild(foot);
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
      cl.addEventListener('click', function () { pushUndo(); clearLane(li); save(); renderAll(); });
      var lk = btn('sdpb-mini sdpb-lock', '🔒', 'Lock ' + ln.label + ' while randomizing'); lk.setAttribute('aria-pressed', 'false'); lk.setAttribute('data-sdpb', 'lock');
      lk.addEventListener('click', function () { state.lock[li] = state.lock[li] ? 0 : 1; save(); renderAll(); });
      lh.appendChild(aud); lh.appendChild(mu); lh.appendChild(cl); lh.appendChild(lk);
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
      if (!v) { state.reps[li][s] = 1; state.pitch[li][s] = 0; }
      if (v) hit(LANES[li].row, v === 2, state.pitch[li][s] || 0);
      save(); renderAll();
    }
    grid.addEventListener('click', function (e) {
      var c = e.target.closest && e.target.closest('.sdpb-step'); if (!c) return;
      var l = +c.getAttribute('data-lane'), st = +c.getAttribute('data-step');
      if (!selStep || selStep.l !== l || selStep.s !== st) { selStep = { l: l, s: st }; renderAll(); }
    });
    grid.addEventListener('pointerdown', function (e) {
      var c = e.target.closest && e.target.closest('.sdpb-step'); if (!c) return;
      e.preventDefault();
      var li = +c.getAttribute('data-lane'), s = +c.getAttribute('data-step');
      var nv = (state.steps[li][s] + 1) % 3;
      selStep = { l: li, s: s };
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
      selStep = { l: li, s: s };
      apply(c, (state.steps[li][s] + 1) % 3);
    });
  }

  function selActive() { return !!(selStep && selStep.s < state.len && state.steps[selStep.l][selStep.s]); }
  function renderEditor(p) {
    var on = selActive();
    var label = p.querySelector('[data-sdpb="estep"]');
    if (selStep) label.textContent = 'Step ' + (selStep.s + 1) + ' · ' + LANES[selStep.l].label + (on ? '' : ' (off)');
    else label.textContent = 'Step Editor · tap a step';
    var reps = on ? (state.reps[selStep.l][selStep.s] || 1) : 0;
    p.querySelectorAll('[data-sdpb-reps]').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-sdpb-reps') === reps ? 'true' : 'false'); b.disabled = !on; });
    var pt = on ? (state.pitch[selStep.l][selStep.s] || 0) : 0;
    var m = on ? midiOf(LANES[selStep.l].row) : 0;
    p.querySelector('[data-sdpb="pread"]').textContent = on ? ((pt > 0 ? '+' : '') + pt + ' st · ' + noteLabel(m + pt)) : '—';
    ['pminus', 'pplus', 'preset0'].forEach(function (k) { p.querySelector('[data-sdpb="' + k + '"]').disabled = !on; });
    p.querySelector('.sdpb-editor').classList.toggle('sdpb-ed-off', !on);
  }

  function renderPanel(p) {
    var playB = p.querySelector('.sdpb-play');
    playB.textContent = play.on ? '■ Stop' : '▶ Play Pattern';
    playB.setAttribute('aria-pressed', play.on ? 'true' : 'false');
    playB.setAttribute('aria-label', play.on ? 'Stop pattern' : 'Play pattern');
    p.querySelectorAll('[data-sdpb-len]').forEach(function (b) { b.setAttribute('aria-pressed', +b.getAttribute('data-sdpb-len') === state.len ? 'true' : 'false'); });
    var presetSel = p.querySelector('.sdpb-sel');
    presetSel.value = PRESETS[state.preset] ? (PRESETS[state.preset].alias || state.preset) : '';
    var stSel = p.querySelector('[data-sdpb="style"]'); if (stSel && stSel.value !== state.style) stSel.value = state.style;
    p.querySelectorAll('[data-sdpb-density]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sdpb-density') === state.density ? 'true' : 'false'); });
    var ub = p.querySelector('[data-sdpb="undo"]'); if (ub) ub.disabled = !undoStack.length;
    renderEditor(p);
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
      var rp = state.reps[li][s] || 1, pt = state.pitch[li][s] || 0;
      var badge = c.querySelector('.sdpb-badge');
      if (v !== '0' && rp > 1) { if (!badge) { badge = el('span', 'sdpb-badge'); c.appendChild(badge); } if (badge.textContent !== rp + '×') badge.textContent = rp + '×'; }
      else if (badge) badge.remove();
      var pb = c.querySelector('.sdpb-pb');
      if (v !== '0' && pt) { var txt = (pt > 0 ? '+' : '') + pt; if (!pb) { pb = el('span', 'sdpb-pb'); c.appendChild(pb); } if (pb.textContent !== txt) pb.textContent = txt; }
      else if (pb) pb.remove();
      c.classList.toggle('sdpb-sel', !!(selStep && selStep.l === li && selStep.s === s));
    });
    LANES.forEach(function (ln, li) {
      var lh = grid.querySelector('.sdpb-lh[data-lane="' + li + '"]'); if (!lh) return;
      lh.querySelector('.sdpb-mute').setAttribute('aria-pressed', state.mute[li] ? 'true' : 'false');
      var lkb = lh.querySelector('.sdpb-lock'); lkb.setAttribute('aria-pressed', state.lock[li] ? 'true' : 'false');
      lkb.setAttribute('aria-label', (state.lock[li] ? 'Unlock ' : 'Lock ') + ln.label + ' while randomizing');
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
    installPitchEngine();
    setInterval(markPitchedClips, 1000);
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
    version: '1.1.0',
    state: function () { return JSON.parse(JSON.stringify(state)); },
    setMode: setMode,
    loadPreset: loadPreset,
    randomize: randomize,
    buildRandom: buildRandom,
    variation: variation,
    undoPattern: undoPattern,
    undoDepth: function () { return undoStack.length; },
    setStyle: function (v) { if (STYLES.indexOf(v) >= 0) state.style = v; save(); renderAll(); },
    setDensity: function (v) { if (DENSITIES.indexOf(v) >= 0) state.density = v; save(); renderAll(); },
    setLock: function (li, on) { state.lock[li] = on ? 1 : 0; save(); renderAll(); },
    selectStep: function (l, s) { selStep = { l: l, s: s }; renderAll(); },
    presetGroups: function () { return JSON.parse(JSON.stringify(PRESET_GROUPS)); },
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
