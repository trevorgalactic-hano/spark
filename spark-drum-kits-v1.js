/* ================================================================
   SPARK EXPANDED DRUM KIT LIBRARY v1.0.0 · Dec 25, 2026
   Trevor: "Can we add more drum kits lots of drum kits to choose from"

   - 28 new studio-grade drum kits in five musical categories, added to
     the engine's DSM-1 recipe table (galaSparkLab.drumKits). The 11
     existing kits (Spark Kit, Boom 808, Drive 909, Studio Acoustic,
     Pop Punch, Arena Rock, Lo-Fi Dust, Funk Pocket, House Floor,
     Trap Night, Vintage Machine) keep their names and recipes
     value-for-value, so saved songs sound identical.
   - Each new kit carries its own synthesis recipe for all 16 pads
     (kick pitch sweep + click + sub drive, 808 boom, snare body /
     wires / crack / rim, clap bursts, metallic FM / six-square hats
     and cymbals, tuned toms, cowbell, log drum, congas, shakers,
     taiko, brush sweeps) plus a kit bus (EQ, drive, compression,
     bit/sample reduction, room / plate / spring / hall / gated reverb).
   - Kits are marked with a hidden (non-enumerable) flag so the
     engine's playDrum routes them to this synthesizer on every path:
     Drum Pads, MIDI Editor preview, Arranger playback, jam / song
     playback and offline WAV export (live and OfflineAudioContext).
   - Per-track kit: a drum track remembers its kit in tr.drumKit
     (saved with the project). Playback of that track uses its own
     kit; tracks without one keep following the project kit exactly
     as before.
   - Drum Pads kit picker: category chips, grouped kit list,
     Previous / Next kit, kit + category badge (44px+ targets,
     non-selectable), on the desktop pads and the iPhone pads /
     Drum Pads window.
   Zero tracking, zero network, original synthesis only.
   ================================================================ */
(function () {
  'use strict';
  if (window.sparkDrumKitsV1) return;

  var CATS = [
    { id: 'classic', label: 'Classic Machines' },
    { id: 'hiphop', label: 'Hip-Hop, Trap & R&B' },
    { id: 'pop', label: 'Pop & Electronic' },
    { id: 'acoustic', label: 'Acoustic & Band' },
    { id: 'world', label: 'World & Cinematic' },
    { id: 'spark', label: 'Spark Collection' }
  ];
  var LEGACY_CAT = {
    'Spark Kit': 'spark', 'Boom 808': 'hiphop', 'Drive 909': 'classic', 'Studio Acoustic': 'acoustic',
    'Pop Punch': 'pop', 'Arena Rock': 'acoustic', 'Lo-Fi Dust': 'hiphop', 'Funk Pocket': 'acoustic',
    'House Floor': 'pop', 'Trap Night': 'hiphop', 'Vintage Machine': 'classic'
  };
  var PIECES = ['kick', 'snare', 'hat', 'ohat', 'clap', 'tom', 'shaker', 'timpani', 'rim', 'cowbell', 'crash', 'ride', 'conga', 'sub808', 'zap'];

  /* ---------------- recipe builders ---------------- */
  function O(wave, f0, f1, dur, peak, o) { o = o || {}; o.k = 'o'; o.w = wave; o.f0 = f0; o.f1 = f1 == null ? f0 : f1; o.d = dur; o.p = peak; return o; }
  function N(dur, peak, type, freq, o) { o = o || {}; o.k = 'n'; o.d = dur; o.p = peak; o.ft = type; o.ff = freq; return o; }
  function M(freqs, hp, dur, peak, o) { o = o || {}; o.k = 'm'; o.fr = freqs; o.hp = hp; o.d = dur; o.p = peak; return o; }
  function FM(fc, ratio, index, dur, peak, o) { o = o || {}; o.k = 'fm'; o.fc = fc; o.r = ratio; o.i = index; o.d = dur; o.p = peak; return o; }
  function MD(freqs, dur, peak, o) { o = o || {}; o.k = 'md'; o.modes = freqs; o.d = dur; o.p = peak; return o; }

  /* Kicks */
  function kickStd(f0, f1, sweep, dur, peak, click, clickF) {
    var a = [O('sine', f0, f1, dur, peak, { pt: sweep, c: 'punch' })];
    if (click) a.push(N(0.012, click, 'highpass', clickF || 2500));
    return a;
  }
  function kick808(f0, f1, sweep, dur, peak, drive, click) {
    var a = [O('sine', f0, f1, dur, peak, { pt: sweep, c: 'soft', dr: drive || 0 })];
    if (click) a.push(N(0.008, click, 'bandpass', 1800, { q: 1.2 }));
    return a;
  }
  function kickAcoustic(f0, f1, dur, peak, beater, shell) {
    return [O('sine', f0, f1, dur, peak, { pt: 0.045, c: 'punch' }),
      N(0.018, beater, 'bandpass', 3200, { q: 0.9 }),
      N(dur * 0.6, shell || 0.08, 'bandpass', 180, { q: 1.4 })];
  }
  /* Snares */
  function snare(body, wires, crack, o) {
    o = o || {};
    var a = [];
    (o.bodies || [body]).forEach(function (b, i) { a.push(O('triangle', b, b * (o.drop || 0.62), o.bd || 0.09, (o.bp == null ? 0.28 : o.bp) * (i ? 0.6 : 1))); });
    a.push(N(o.wd || 0.16, wires, 'highpass', o.wf || 1800, { atk: o.wa }));
    if (crack) a.push(N(o.cd || 0.05, crack, 'bandpass', o.cf || 3500, { q: 0.8 }));
    if (o.extra) a = a.concat(o.extra);
    return a;
  }
  function clap(peak, f, bursts, tail, spread) {
    var a = [];
    for (var i = 0; i < bursts; i++) a.push(N(0.018, peak * (i === bursts - 1 ? 1 : 0.8), 'bandpass', f, { q: 1.1, dl: i * (spread || 0.011) }));
    a.push(N(tail, peak * 0.75, 'bandpass', f * 0.92, { q: 0.9, dl: bursts * (spread || 0.011) }));
    return a;
  }
  function hatMetal(base, hp, dur, peak, bright) {
    var r = [1, 1.4471, 1.6170, 1.9265, 2.5028, 2.6637];
    return [M(r.map(function (x) { return Math.round(base * x); }), hp, dur, peak, { bq: bright || 0 })];
  }
  function hatNoise(dur, peak, hp) { return [N(dur, peak, 'highpass', hp)]; }
  function tom(f0, f1, dur, peak, skin) {
    var a = [O('sine', f0, f1, dur, peak, { pt: dur * 0.5 })];
    if (skin) a.push(N(0.02, skin, 'bandpass', 2400, { q: 0.8 }));
    return a;
  }
  function shaker(dur, peak, hp, atk) { return [N(dur, peak, 'highpass', hp, { atk: atk == null ? 0.012 : atk })]; }
  function rim(f, peak, wood) { return [O('square', f, f * 0.55, 0.035, peak * 0.7), N(0.03, peak, 'bandpass', wood || 3600, { q: 1.5 })]; }
  function cowbell(f1, f2, dur, peak, lp) { return [O('square', f1, f1 * 0.99, dur, peak, { lp: lp }), O('square', f2, f2 * 0.99, dur, peak, { lp: lp })]; }
  function crash(dur, peak, hp, metal) {
    var a = [N(dur, peak, 'highpass', hp), N(dur * 0.5, peak * 0.5, 'bandpass', hp * 1.9, { q: 0.7 })];
    if (metal) a.push(M([metal, metal * 1.4471, metal * 1.617, metal * 1.9265, metal * 2.5028, metal * 2.6637], hp, dur * 0.8, peak * 0.35));
    return a;
  }
  function ride(dur, peak, hp, ping) { return [N(dur, peak, 'highpass', hp), O('triangle', ping, ping, dur * 0.8, peak * 0.4), O('triangle', ping * 0.65, ping * 0.65, dur * 0.8, peak * 0.35), FM(ping * 1.31, 1.41, 0.6, dur * 0.6, peak * 0.25)]; }
  function conga(f0, f1, dur, peak, slap) {
    var a = [O('sine', f0, f1, dur, peak, { pt: 0.06 }), MD([[f0 * 1.6, 0.25, dur * 0.5], [f0 * 2.3, 0.12, dur * 0.3]], dur, peak)];
    if (slap) a.push(N(0.025, slap, 'bandpass', 2200, { q: 1 }));
    return a;
  }
  function logDrum(f0, f1, dur, peak) {
    return [O('sine', f0, f1, dur, peak, { pt: 0.05, c: 'soft' }), O('triangle', f0 * 2.76, f1 * 2.7, dur * 0.35, peak * 0.22), N(0.012, peak * 0.25, 'bandpass', 1500, { q: 1.2 })];
  }
  function taiko(f0, f1, dur, peak) {
    return [O('sine', f0, f1, dur, peak, { pt: 0.12, c: 'punch' }), MD([[f0 * 1.59, 0.3, dur * 0.6], [f0 * 2.14, 0.18, dur * 0.4], [f0 * 2.65, 0.1, dur * 0.3]], dur, peak), N(0.03, peak * 0.3, 'bandpass', 900, { q: 0.7 }), N(dur * 0.5, peak * 0.12, 'lowpass', 300)];
  }
  function brush(dur, peak, f, atk) { return [N(dur, peak, 'bandpass', f, { q: 0.6, atk: atk }), N(dur * 0.4, peak * 0.4, 'highpass', f * 1.8, { atk: atk * 0.6 })]; }
  function zap(f0, f1, dur, peak, wave) { return [O(wave || 'sawtooth', f0, f1, dur, peak), O('sine', f0 * 0.5, f1 * 0.5, dur, peak * 0.8)]; }

  /* ---------------- the 28 kits ---------------- */
  var K = {};
  function kit(name, cat, genre, bus, v) { v.bus = bus; K[name] = { cat: cat, genre: genre, v: v }; }

  /* ===== Classic Machines ===== */
  kit('TR-808 Classic', 'classic', 'Classic Machines · analog', { drive: 1.2, low: 1.5, high: 0.5 }, {
    kick: kick808(150, 48, 0.06, 0.55, 0.95, 0.8, 0.12),
    sub808: kick808(110, 36, 0.09, 1.6, 0.95, 1.2, 0),
    snare: snare(180, 0.42, 0.18, { bodies: [180, 330], wd: 0.18, wf: 2200, cf: 4200 }),
    hat: hatMetal(205, 7000, 0.05, 0.5), ohat: hatMetal(205, 7000, 0.42, 0.42),
    clap: clap(0.42, 1100, 3, 0.16),
    tom: tom(160, 80, 0.32, 0.55, 0.05), timpani: tom(110, 55, 0.6, 0.75, 0.04),
    shaker: [M([3100, 4500, 6200, 7900, 9100, 10800], 5000, 0.07, 0.16)],
    rim: rim(1700, 0.26, 4500), cowbell: cowbell(540, 800, 0.55, 0.17, 6000),
    crash: crash(1.6, 0.26, 4500, 320), ride: [M([205, 297, 332, 395, 513, 546].map(function (x) { return x * 3; }), 6000, 0.9, 0.16)],
    conga: conga(340, 200, 0.24, 0.55, 0.12), zap: zap(2400, 120, 0.25, 0.2)
  });
  kit('TR-909 Club', 'classic', 'Classic Machines · club', { drive: 1.6, high: 1.5, comp: 3 }, {
    kick: [O('sine', 230, 52, 0.34, 1.0, { pt: 0.035, c: 'punch', dr: 2.2 }), N(0.01, 0.35, 'highpass', 3500), O('sine', 60, 50, 0.3, 0.3)],
    sub808: kick808(120, 40, 0.07, 1.1, 0.95, 2.0, 0.1),
    snare: snare(185, 0.5, 0.3, { bodies: [185, 330], wd: 0.2, wf: 1500, cf: 3000, bp: 0.3 }),
    hat: hatMetal(300, 7800, 0.045, 0.52, 1), ohat: hatMetal(300, 7400, 0.38, 0.44, 1),
    clap: clap(0.5, 1400, 3, 0.14),
    tom: tom(220, 110, 0.26, 0.55, 0.12), timpani: tom(130, 65, 0.5, 0.75, 0.08),
    shaker: shaker(0.07, 0.18, 6500), rim: rim(1900, 0.28, 5000), cowbell: cowbell(560, 845, 0.4, 0.16, 7000),
    crash: crash(1.8, 0.28, 4000, 380), ride: ride(0.8, 0.14, 8500, 5200),
    conga: conga(360, 215, 0.2, 0.5, 0.15), zap: zap(3000, 90, 0.22, 0.22)
  });
  kit('LinnDrum 80s Pop', 'classic', 'Classic Machines · 8-bit samples', { bits: 8, hold: 2, lp: 9500, high: -1, room: { type: 'plate', time: 1.1, mix: 0.16 } }, {
    kick: [O('sine', 120, 50, 0.26, 0.9, { pt: 0.04, c: 'punch' }), N(0.02, 0.22, 'bandpass', 2000)],
    sub808: kick808(100, 42, 0.06, 0.8, 0.85, 0.6, 0),
    snare: snare(200, 0.46, 0.22, { wd: 0.17, wf: 2000, cf: 3800 }),
    hat: hatNoise(0.05, 0.26, 6500), ohat: hatNoise(0.3, 0.22, 6200),
    clap: clap(0.46, 1250, 3, 0.2, 0.013),
    tom: tom(190, 120, 0.28, 0.55, 0.1), timpani: tom(120, 70, 0.5, 0.7, 0.06),
    shaker: shaker(0.08, 0.17, 5500), rim: [O('triangle', 900, 700, 0.04, 0.3), N(0.025, 0.2, 'bandpass', 2800)],
    cowbell: cowbell(587, 845, 0.35, 0.16, 5000),
    crash: crash(1.4, 0.26, 3800), ride: ride(0.7, 0.13, 7500, 4800),
    conga: conga(330, 210, 0.22, 0.55, 0.14), zap: zap(1800, 200, 0.3, 0.2, 'square')
  });
  kit('Oberheim DMX Electro', 'classic', 'Classic Machines · electro', { bits: 12, hold: 1, mid: 1.5, drive: 1.3, room: { type: 'gated', time: 0.32, mix: 0.2 } }, {
    kick: [O('sine', 140, 46, 0.3, 0.95, { pt: 0.05, c: 'punch', dr: 1 }), N(0.015, 0.25, 'bandpass', 2600)],
    sub808: kick808(105, 40, 0.07, 0.9, 0.9, 1.0, 0),
    snare: snare(210, 0.5, 0.28, { wd: 0.15, wf: 2400, cf: 4500, bp: 0.32 }),
    hat: hatNoise(0.04, 0.27, 8000), ohat: hatNoise(0.26, 0.22, 7600),
    clap: clap(0.5, 1500, 4, 0.18, 0.009),
    tom: tom(240, 130, 0.24, 0.55, 0.12), timpani: tom(140, 75, 0.45, 0.7, 0.06),
    shaker: shaker(0.06, 0.18, 7000), rim: rim(2100, 0.28, 5200), cowbell: cowbell(600, 880, 0.3, 0.16),
    crash: crash(1.2, 0.27, 4600), ride: ride(0.6, 0.13, 9000, 5600),
    conga: conga(380, 240, 0.18, 0.52, 0.16), zap: zap(3200, 150, 0.2, 0.22, 'square')
  });
  kit('CR-78 Vintage', 'classic', 'Classic Machines · vintage analog', { lp: 7000, low: -1, mid: 1, room: { type: 'spring', time: 0.9, mix: 0.14 } }, {
    kick: [O('sine', 95, 55, 0.16, 0.8, { pt: 0.03 }), N(0.01, 0.1, 'lowpass', 1200)],
    sub808: [O('sine', 80, 45, 0.5, 0.8)],
    snare: [N(0.12, 0.62, 'bandpass', 1500, { q: 0.8 }), N(0.08, 0.3, 'highpass', 4000)],
    hat: hatMetal(260, 6000, 0.035, 0.6), ohat: hatMetal(260, 5800, 0.2, 0.5),
    clap: clap(0.3, 1000, 2, 0.1),
    tom: tom(170, 120, 0.2, 0.45), timpani: tom(100, 70, 0.4, 0.6),
    shaker: shaker(0.06, 0.14, 5000, 0.006), rim: [O('sine', 1200, 900, 0.03, 0.3), N(0.02, 0.15, 'bandpass', 3000)],
    cowbell: cowbell(520, 780, 0.25, 0.14, 4500),
    crash: [M([420, 608, 679, 809, 1051, 1119], 3500, 1.1, 0.22)], ride: [M([540, 780, 873, 1040, 1351, 1438], 4500, 0.6, 0.14)],
    conga: conga(300, 230, 0.16, 0.45, 0.08), zap: [O('sine', 1500, 300, 0.2, 0.2)]
  });

  /* ===== Hip-Hop, Trap & R&B ===== */
  kit('Atlanta Trap 808', 'hiphop', 'Hip-Hop · trap', { drive: 2.4, low: 3, high: 1, comp: 3 }, {
    kick: [O('sine', 190, 44, 0.45, 1.0, { pt: 0.05, c: 'punch', dr: 1.5 }), N(0.008, 0.3, 'highpass', 4000)],
    sub808: [O('sine', 130, 34, 2.2, 1.0, { pt: 0.08, c: 'soft', dr: 3.2 }), O('sine', 68, 68, 1.8, 0.18), N(0.006, 0.12, 'bandpass', 2500)],
    snare: snare(220, 0.5, 0.32, { wd: 0.13, wf: 2600, cf: 4800, bp: 0.22 }),
    hat: hatMetal(320, 9000, 0.03, 0.5, 1), ohat: hatMetal(320, 8600, 0.22, 0.42, 1),
    clap: clap(0.52, 1650, 3, 0.15),
    tom: tom(170, 60, 0.35, 0.55, 0.06), timpani: tom(100, 40, 0.8, 0.8, 0.04),
    shaker: shaker(0.05, 0.16, 7500), rim: rim(2200, 0.28, 5500), cowbell: cowbell(560, 845, 0.3, 0.15),
    crash: crash(1.3, 0.26, 5000, 400), ride: ride(0.5, 0.12, 9500, 6000),
    conga: conga(360, 220, 0.18, 0.5, 0.12), zap: zap(3500, 80, 0.3, 0.22)
  });
  kit('Golden Era Boom Bap', 'hiphop', 'Hip-Hop · 90s sampled', { bits: 12, hold: 2, lp: 8500, low: 2, mid: 1, drive: 1.8, comp: 4, room: { type: 'room', time: 0.45, mix: 0.12 } }, {
    kick: [O('sine', 105, 46, 0.28, 0.95, { pt: 0.05, c: 'punch', dr: 1.2 }), N(0.02, 0.2, 'bandpass', 1800), N(0.12, 0.1, 'lowpass', 250)],
    sub808: kick808(95, 40, 0.07, 0.9, 0.9, 1.5, 0),
    snare: snare(190, 0.52, 0.34, { wd: 0.2, wf: 1400, cf: 3200, bp: 0.34, bd: 0.11 }),
    hat: hatNoise(0.045, 0.22, 6000), ohat: hatNoise(0.24, 0.18, 5600),
    clap: clap(0.4, 1150, 3, 0.17),
    tom: tom(180, 100, 0.26, 0.5, 0.1), timpani: tom(110, 60, 0.5, 0.7, 0.06),
    shaker: shaker(0.08, 0.15, 4800), rim: rim(1500, 0.26, 3200), cowbell: cowbell(540, 800, 0.3, 0.14, 4500),
    crash: crash(1.2, 0.24, 3600), ride: ride(0.6, 0.12, 7000, 4400),
    conga: conga(320, 210, 0.2, 0.5, 0.12), zap: zap(1600, 150, 0.25, 0.18)
  });
  kit('Modern R&B Silk', 'hiphop', 'R&B · smooth', { low: 1.5, high: -1.5, lp: 12000, comp: 2, room: { type: 'plate', time: 1.4, mix: 0.18 } }, {
    kick: [O('sine', 120, 45, 0.32, 0.85, { pt: 0.05, c: 'soft' }), N(0.012, 0.1, 'bandpass', 2200)],
    sub808: [O('sine', 100, 38, 1.4, 0.9, { pt: 0.08, c: 'soft', dr: 0.6 })],
    snare: snare(200, 0.36, 0.14, { wd: 0.16, wf: 2200, cf: 3600, bp: 0.24 }),
    hat: hatMetal(280, 7500, 0.04, 0.9), ohat: hatMetal(280, 7200, 0.28, 0.75),
    clap: clap(0.4, 1300, 3, 0.2, 0.012),
    tom: tom(190, 110, 0.26, 0.45, 0.05), timpani: tom(115, 62, 0.55, 0.65, 0.03),
    shaker: shaker(0.09, 0.14, 6000, 0.02), rim: [O('sine', 1600, 1100, 0.03, 0.26), N(0.02, 0.14, 'bandpass', 3800)],
    cowbell: cowbell(540, 800, 0.3, 0.12, 4000),
    crash: crash(1.6, 0.2, 4200), ride: ride(0.7, 0.1, 8000, 5000),
    conga: conga(330, 215, 0.22, 0.45, 0.08), zap: [O('sine', 2000, 200, 0.3, 0.18)]
  });
  kit('Neo-Soul Pocket', 'hiphop', 'R&B · neo-soul live', { mid: 1, high: -1, drive: 1.2, room: { type: 'room', time: 0.7, mix: 0.16 } }, {
    kick: kickAcoustic(100, 50, 0.24, 0.82, 0.14, 0.1),
    sub808: kick808(95, 42, 0.07, 0.8, 0.8, 0.4, 0),
    snare: snare(175, 0.4, 0.2, { wd: 0.19, wf: 1500, cf: 2800, bp: 0.3, extra: [N(0.03, 0.12, 'bandpass', 900, { q: 2 })] }),
    hat: [N(0.05, 0.18, 'highpass', 6000), M([300, 434, 485, 578, 751, 799], 6500, 0.05, 0.06)],
    ohat: [N(0.3, 0.16, 'highpass', 5600), M([300, 434, 485, 578, 751, 799], 6000, 0.28, 0.05)],
    clap: clap(0.34, 1050, 3, 0.18),
    tom: tom(170, 105, 0.3, 0.5, 0.12), timpani: tom(105, 62, 0.55, 0.68, 0.08),
    shaker: shaker(0.1, 0.15, 4500, 0.02), rim: [O('triangle', 1100, 800, 0.045, 0.3), N(0.03, 0.18, 'bandpass', 2400, { q: 2 })],
    cowbell: cowbell(530, 790, 0.3, 0.12),
    crash: crash(1.7, 0.22, 3800, 300), ride: ride(0.9, 0.12, 7000, 4200),
    conga: conga(310, 205, 0.24, 0.5, 0.1), zap: zap(1400, 180, 0.25, 0.16)
  });
  kit('UK Drill Heavy', 'hiphop', 'Hip-Hop · UK drill', { drive: 2.8, low: 3.5, high: 0.5, comp: 4 }, {
    kick: [O('sine', 160, 42, 0.4, 1.0, { pt: 0.04, c: 'punch', dr: 1.8 }), N(0.008, 0.28, 'highpass', 3800)],
    sub808: [O('triangle', 120, 36, 1.7, 0.95, { pt: 0.14, c: 'soft', dr: 3.6, lp: 900 }), O('sine', 36, 36, 1.5, 0.35)],
    snare: snare(230, 0.5, 0.36, { wd: 0.12, wf: 2800, cf: 5000, bp: 0.2 }),
    hat: hatMetal(340, 9500, 0.028, 0.5, 1), ohat: hatMetal(340, 9000, 0.2, 0.42, 1),
    clap: clap(0.5, 1700, 3, 0.13, 0.009),
    tom: tom(160, 55, 0.34, 0.55), timpani: tom(95, 38, 0.85, 0.8),
    shaker: shaker(0.05, 0.16, 8000), rim: rim(2300, 0.3, 5800), cowbell: cowbell(570, 850, 0.28, 0.14),
    crash: crash(1.2, 0.25, 5200), ride: ride(0.45, 0.12, 9800, 6200),
    conga: conga(370, 230, 0.17, 0.5, 0.14), zap: zap(3800, 70, 0.32, 0.22, 'square')
  });
  kit('Lo-Fi Dusty Vinyl', 'hiphop', 'Hip-Hop · lo-fi', { bits: 10, hold: 3, lp: 5200, hp: 45, low: 1, mid: -1, drive: 1.4, room: { type: 'room', time: 0.5, mix: 0.1 } }, {
    kick: [O('sine', 90, 48, 0.2, 0.75, { pt: 0.04, c: 'soft' }), N(0.015, 0.08, 'lowpass', 1500)],
    sub808: [O('sine', 85, 42, 0.7, 0.75, { pt: 0.06, c: 'soft' })],
    snare: snare(170, 0.34, 0.12, { wd: 0.15, wf: 1200, cf: 2400, bp: 0.22 }),
    hat: hatNoise(0.045, 0.16, 4200), ohat: hatNoise(0.2, 0.13, 4000),
    clap: clap(0.3, 950, 2, 0.14),
    tom: tom(160, 95, 0.22, 0.42, 0.06), timpani: tom(95, 55, 0.45, 0.6, 0.04),
    shaker: shaker(0.09, 0.12, 3500, 0.02), rim: [O('triangle', 1000, 750, 0.035, 0.22), N(0.02, 0.12, 'bandpass', 2200)],
    cowbell: cowbell(520, 780, 0.25, 0.11, 3500),
    crash: crash(1.0, 0.18, 3200), ride: ride(0.5, 0.09, 5500, 3800),
    conga: conga(300, 200, 0.2, 0.42, 0.07), zap: [O('triangle', 1200, 200, 0.22, 0.16)],
    vinyl: true
  });
  kit('Phonk Cowbell', 'hiphop', 'Hip-Hop · phonk', { drive: 3.0, low: 2, mid: 1.5, bits: 12, comp: 4 }, {
    kick: [O('sine', 150, 45, 0.36, 0.95, { pt: 0.045, c: 'punch', dr: 2 }), N(0.008, 0.25, 'highpass', 3500)],
    sub808: [O('sine', 115, 36, 1.5, 0.95, { pt: 0.08, c: 'soft', dr: 3.4 })],
    snare: snare(210, 0.48, 0.3, { wd: 0.14, wf: 2400, cf: 4400 }),
    hat: hatMetal(330, 9200, 0.03, 0.5, 1), ohat: hatMetal(330, 8800, 0.2, 0.4, 1),
    clap: clap(0.48, 1550, 3, 0.14),
    tom: tom(170, 65, 0.3, 0.52), timpani: tom(100, 42, 0.75, 0.78),
    shaker: shaker(0.05, 0.15, 7500), rim: rim(2100, 0.28, 5400),
    cowbell: [O('square', 540, 535, 0.42, 0.22, { lp: 5000 }), O('square', 800, 792, 0.42, 0.22, { lp: 5000 }), O('square', 1080, 1070, 0.3, 0.08, { lp: 5000 })],
    crash: crash(1.2, 0.25, 4800), ride: ride(0.5, 0.12, 9200, 5800),
    conga: conga(350, 220, 0.18, 0.5, 0.12), zap: zap(3000, 90, 0.28, 0.22, 'square')
  });

  /* ===== Pop & Electronic ===== */
  kit('Billboard Pop Punch', 'pop', 'Pop · radio punch', { drive: 1.5, high: 2, low: 1, comp: 5, room: { type: 'plate', time: 0.9, mix: 0.12 } }, {
    kick: [O('sine', 170, 46, 0.24, 1.0, { pt: 0.03, c: 'punch', dr: 1.2 }), N(0.012, 0.38, 'highpass', 4200)],
    sub808: kick808(110, 40, 0.07, 1.0, 0.9, 1.0, 0.08),
    snare: snare(200, 0.5, 0.36, { wd: 0.17, wf: 2000, cf: 4000, bp: 0.32, extra: clap(0.22, 1300, 2, 0.1) }),
    hat: hatMetal(310, 8500, 0.04, 0.48, 1), ohat: hatMetal(310, 8200, 0.3, 0.4, 1),
    clap: clap(0.52, 1400, 3, 0.18),
    tom: tom(210, 105, 0.22, 0.52, 0.12), timpani: tom(120, 62, 0.48, 0.75, 0.06),
    shaker: shaker(0.07, 0.18, 6200), rim: rim(2000, 0.28, 5000), cowbell: cowbell(560, 840, 0.3, 0.14),
    crash: crash(1.7, 0.28, 4400, 360), ride: ride(0.7, 0.13, 8800, 5400),
    conga: conga(350, 220, 0.19, 0.5, 0.14), zap: zap(2800, 120, 0.24, 0.2)
  });
  kit('Synthwave Retrowave', 'pop', 'Electronic · 80s synthwave', { drive: 1.4, mid: 1, room: { type: 'gated', time: 0.38, mix: 0.34 } }, {
    kick: [O('sine', 135, 44, 0.32, 0.95, { pt: 0.045, c: 'punch', dr: 1 }), N(0.012, 0.2, 'bandpass', 2800)],
    sub808: kick808(105, 40, 0.07, 0.9, 0.9, 1.2, 0),
    snare: snare(195, 0.52, 0.3, { wd: 0.22, wf: 1700, cf: 3400, bp: 0.3 }),
    hat: hatMetal(290, 7600, 0.05, 0.5), ohat: hatMetal(290, 7300, 0.36, 0.44),
    clap: clap(0.46, 1300, 3, 0.2),
    tom: [O('sine', 200, 90, 0.34, 0.55, { pt: 0.15 }), O('sine', 400, 180, 0.2, 0.12)], timpani: tom(120, 55, 0.6, 0.75),
    shaker: shaker(0.08, 0.16, 5800), rim: rim(1800, 0.26, 4600), cowbell: cowbell(550, 820, 0.36, 0.15),
    crash: crash(1.9, 0.27, 4000, 340), ride: ride(0.8, 0.13, 8000, 5000),
    conga: conga(340, 210, 0.22, 0.5, 0.12), zap: zap(2600, 100, 0.3, 0.22)
  });
  kit('Deep House Club', 'pop', 'Electronic · deep house', { low: 2, high: -0.5, drive: 1.3, comp: 3, room: { type: 'room', time: 0.6, mix: 0.1 } }, {
    kick: [O('sine', 125, 48, 0.36, 0.98, { pt: 0.05, c: 'punch', dr: 0.8 }), N(0.008, 0.14, 'bandpass', 2400)],
    sub808: kick808(100, 40, 0.08, 1.2, 0.9, 0.6, 0),
    snare: snare(190, 0.4, 0.2, { wd: 0.15, wf: 1900, cf: 3300 }),
    hat: hatMetal(300, 8000, 0.04, 0.8), ohat: hatMetal(300, 7000, 0.46, 0.72),
    clap: clap(0.52, 1200, 4, 0.2, 0.012),
    tom: tom(190, 95, 0.26, 0.48, 0.08), timpani: tom(110, 58, 0.52, 0.7),
    shaker: shaker(0.1, 0.2, 5600, 0.018), rim: rim(1700, 0.26, 4200), cowbell: cowbell(540, 800, 0.32, 0.14),
    crash: crash(1.6, 0.24, 4200), ride: ride(0.75, 0.12, 8200, 5100),
    conga: conga(330, 205, 0.22, 0.5, 0.1), zap: zap(2200, 140, 0.26, 0.2)
  });
  kit('Berlin Techno', 'pop', 'Electronic · techno', { drive: 2.2, low: 1.5, high: 1, comp: 4, room: { type: 'room', time: 0.35, mix: 0.14 } }, {
    kick: [O('sine', 260, 50, 0.42, 1.0, { pt: 0.03, c: 'punch', dr: 3.0 }), N(0.014, 0.4, 'bandpass', 2000, { q: 0.7 }), O('sine', 55, 48, 0.38, 0.3)],
    sub808: kick808(110, 42, 0.06, 0.9, 0.9, 2.4, 0.1),
    snare: snare(200, 0.46, 0.3, { wd: 0.13, wf: 2500, cf: 4200 }),
    hat: hatMetal(350, 9000, 0.035, 0.48, 1), ohat: hatMetal(350, 8500, 0.3, 0.42, 1),
    clap: clap(0.5, 1500, 3, 0.15),
    tom: tom(230, 100, 0.24, 0.55, 0.14), timpani: tom(130, 60, 0.46, 0.75, 0.08),
    shaker: shaker(0.06, 0.18, 7000), rim: [M([800, 1157, 1294, 1541, 2002, 2131], 3000, 0.06, 0.24)],
    cowbell: cowbell(580, 860, 0.26, 0.15),
    crash: crash(1.5, 0.27, 4800, 420), ride: [M([350, 506, 566, 674, 876, 932].map(function (x) { return x * 2.2; }), 7000, 0.7, 0.16)],
    conga: conga(370, 230, 0.17, 0.5, 0.15), zap: zap(3400, 80, 0.2, 0.22, 'square')
  });
  kit('Future Bass Crisp', 'pop', 'Electronic · future bass', { high: 3, low: 1, comp: 3, room: { type: 'plate', time: 1.2, mix: 0.16 } }, {
    kick: [O('sine', 180, 50, 0.2, 0.95, { pt: 0.028, c: 'punch' }), N(0.01, 0.34, 'highpass', 5000)],
    sub808: kick808(110, 42, 0.06, 0.9, 0.9, 0.8, 0.1),
    snare: snare(230, 0.5, 0.38, { wd: 0.14, wf: 3000, cf: 5200, bp: 0.24, extra: clap(0.26, 1600, 2, 0.12) }),
    hat: hatNoise(0.03, 0.24, 10000), ohat: hatNoise(0.2, 0.2, 9500),
    clap: clap(0.54, 1800, 3, 0.16, 0.009),
    tom: tom(240, 120, 0.2, 0.5, 0.12), timpani: tom(130, 68, 0.42, 0.72),
    shaker: shaker(0.05, 0.18, 8500), rim: rim(2400, 0.28, 6000), cowbell: cowbell(600, 880, 0.26, 0.14),
    crash: crash(1.6, 0.27, 5500, 450), ride: ride(0.55, 0.12, 10000, 6400),
    conga: conga(380, 240, 0.16, 0.5, 0.15), zap: zap(4200, 150, 0.22, 0.22)
  });
  kit('UK Garage 2-Step', 'pop', 'Electronic · UK garage', { high: 1.5, mid: -0.5, drive: 1.3, comp: 3, room: { type: 'room', time: 0.4, mix: 0.1 } }, {
    kick: [O('sine', 140, 50, 0.2, 0.92, { pt: 0.03, c: 'punch', dr: 1 }), N(0.01, 0.26, 'highpass', 3800)],
    sub808: [O('sine', 100, 40, 0.8, 0.88, { pt: 0.06, c: 'soft', dr: 1 })],
    snare: snare(215, 0.48, 0.3, { wd: 0.12, wf: 2600, cf: 4600, bp: 0.24 }),
    hat: hatMetal(320, 8800, 0.032, 0.55), ohat: hatMetal(320, 8400, 0.24, 0.46),
    clap: clap(0.48, 1550, 3, 0.13, 0.009),
    tom: tom(220, 115, 0.2, 0.5, 0.1), timpani: tom(125, 64, 0.44, 0.7),
    shaker: shaker(0.06, 0.2, 6800, 0.008), rim: [O('triangle', 1300, 950, 0.03, 0.3), N(0.02, 0.2, 'bandpass', 3200, { q: 2 })],
    cowbell: cowbell(560, 835, 0.26, 0.13),
    crash: crash(1.3, 0.24, 5000), ride: ride(0.5, 0.11, 9200, 5800),
    conga: conga(360, 225, 0.17, 0.5, 0.13), zap: zap(3000, 130, 0.2, 0.2)
  });
  kit('Liquid Drum & Bass', 'pop', 'Electronic · liquid DnB', { high: 2, drive: 1.6, comp: 5, room: { type: 'plate', time: 1.0, mix: 0.14 } }, {
    kick: [O('sine', 150, 52, 0.18, 0.95, { pt: 0.025, c: 'punch', dr: 1.4 }), N(0.01, 0.3, 'highpass', 4500)],
    sub808: [O('sine', 100, 44, 0.6, 0.85, { pt: 0.05, c: 'soft', dr: 1 })],
    snare: snare(220, 0.54, 0.38, { wd: 0.16, wf: 2200, cf: 4800, bp: 0.3 }),
    hat: hatMetal(330, 9200, 0.03, 0.5, 1), ohat: hatMetal(330, 8800, 0.22, 0.42, 1),
    clap: clap(0.46, 1600, 3, 0.13),
    tom: tom(230, 120, 0.18, 0.5, 0.12), timpani: tom(130, 66, 0.4, 0.7),
    shaker: shaker(0.05, 0.17, 7600), rim: rim(2200, 0.28, 5600), cowbell: cowbell(580, 860, 0.24, 0.13),
    crash: crash(1.5, 0.26, 5200, 420), ride: ride(0.6, 0.13, 9500, 6000),
    conga: conga(370, 235, 0.16, 0.48, 0.14), zap: zap(3600, 120, 0.18, 0.2)
  });

  /* ===== Acoustic & Band ===== */
  kit('Studio Maple Acoustic', 'acoustic', 'Acoustic · maple studio', { high: 1, room: { type: 'room', time: 0.8, mix: 0.2 } }, {
    kick: kickAcoustic(105, 52, 0.26, 0.88, 0.24, 0.1),
    sub808: kickAcoustic(90, 44, 0.5, 0.85, 0.12, 0.12),
    snare: snare(180, 0.46, 0.26, { bodies: [180, 330], wd: 0.2, wf: 1600, cf: 3300, bp: 0.32, extra: [N(0.04, 0.1, 'bandpass', 800, { q: 2 })] }),
    hat: [M([296, 428, 479, 570, 741, 788], 7000, 0.06, 0.36), N(0.04, 0.18, 'highpass', 8000)],
    ohat: [M([296, 428, 479, 570, 741, 788], 6500, 0.38, 0.324), N(0.3, 0.162, 'highpass', 7500)],
    clap: clap(0.36, 1100, 3, 0.16),
    tom: tom(165, 110, 0.36, 0.55, 0.16), timpani: tom(98, 70, 0.7, 0.75, 0.1),
    shaker: shaker(0.1, 0.16, 4800, 0.02), rim: [O('triangle', 1200, 850, 0.04, 0.3), N(0.025, 0.22, 'bandpass', 2600, { q: 2.2 })],
    cowbell: cowbell(540, 800, 0.3, 0.13),
    crash: crash(2.0, 0.26, 3800, 310), ride: ride(1.0, 0.13, 7000, 4300),
    conga: conga(320, 210, 0.24, 0.52, 0.12), zap: zap(1500, 200, 0.22, 0.16)
  });
  kit('Stadium Arena Rock', 'acoustic', 'Rock · stadium', { drive: 1.6, low: 1.5, comp: 3, room: { type: 'hall', time: 2.2, mix: 0.26 } }, {
    kick: [O('sine', 120, 44, 0.34, 1.0, { pt: 0.04, c: 'punch', dr: 1.2 }), N(0.016, 0.3, 'bandpass', 3000), N(0.14, 0.1, 'lowpass', 220)],
    sub808: kickAcoustic(85, 40, 0.6, 0.9, 0.1, 0.14),
    snare: snare(170, 0.56, 0.36, { bodies: [170, 320], wd: 0.26, wf: 1400, cf: 3000, bp: 0.36, bd: 0.13 }),
    hat: [M([290, 420, 469, 559, 726, 772], 6500, 0.08, 0.396)], ohat: [M([290, 420, 469, 559, 726, 772], 6000, 0.5, 0.396)],
    clap: clap(0.44, 1100, 3, 0.22),
    tom: tom(150, 85, 0.46, 0.62, 0.18), timpani: tom(90, 55, 0.9, 0.85, 0.12),
    shaker: shaker(0.11, 0.16, 4200, 0.02), rim: rim(1400, 0.28, 3000), cowbell: cowbell(540, 800, 0.36, 0.15),
    crash: crash(2.6, 0.3, 3400, 290), ride: ride(1.2, 0.15, 6500, 4000),
    conga: conga(310, 200, 0.26, 0.52, 0.12), zap: zap(1400, 160, 0.26, 0.18)
  });
  kit('Indie Garage Kit', 'acoustic', 'Rock · indie garage', { drive: 2.0, mid: 2, high: -0.5, lp: 11000, room: { type: 'room', time: 0.55, mix: 0.18 } }, {
    kick: kickAcoustic(110, 55, 0.2, 0.85, 0.3, 0.08),
    sub808: kickAcoustic(92, 46, 0.45, 0.8, 0.14, 0.1),
    snare: snare(190, 0.5, 0.3, { wd: 0.18, wf: 1700, cf: 3100, bp: 0.3, extra: [O('square', 380, 300, 0.05, 0.06)] }),
    hat: [N(0.06, 0.22, 'highpass', 6200), M([310, 449, 501, 597, 776, 826], 7000, 0.05, 0.08)],
    ohat: [N(0.34, 0.2, 'highpass', 5800)],
    clap: clap(0.36, 1150, 2, 0.15),
    tom: tom(175, 115, 0.3, 0.55, 0.2), timpani: tom(100, 68, 0.6, 0.72, 0.12),
    shaker: shaker(0.09, 0.15, 4600), rim: rim(1500, 0.28, 3400), cowbell: cowbell(545, 805, 0.3, 0.14),
    crash: crash(1.6, 0.28, 3600, 330), ride: ride(0.8, 0.13, 7200, 4500),
    conga: conga(330, 215, 0.22, 0.5, 0.13), zap: zap(1700, 180, 0.22, 0.18, 'square')
  });
  kit('Metal Double-Kick', 'acoustic', 'Metal · double kick', { drive: 2.2, high: 3, mid: -1.5, low: 1, comp: 4, room: { type: 'room', time: 0.6, mix: 0.12 } }, {
    kick: [O('sine', 190, 58, 0.14, 1.0, { pt: 0.02, c: 'punch', dr: 1.6 }), N(0.012, 0.5, 'highpass', 3800), N(0.006, 0.3, 'bandpass', 6000)],
    sub808: kickAcoustic(90, 48, 0.4, 0.85, 0.2, 0.08),
    snare: snare(210, 0.56, 0.42, { bodies: [210, 340], wd: 0.17, wf: 2200, cf: 4200, bp: 0.3 }),
    hat: [M([330, 478, 534, 636, 826, 879], 8500, 0.04, 0.432, { bq: 1 })], ohat: [M([330, 478, 534, 636, 826, 879], 8000, 0.26, 0.396, { bq: 1 })],
    clap: clap(0.4, 1400, 3, 0.14),
    tom: tom(190, 110, 0.32, 0.6, 0.22), timpani: tom(95, 58, 0.7, 0.82, 0.16),
    shaker: shaker(0.07, 0.16, 6000), rim: rim(1900, 0.3, 4800), cowbell: cowbell(560, 830, 0.3, 0.15),
    crash: crash(2.4, 0.3, 4200, 380), ride: ride(1.0, 0.15, 8000, 5200),
    conga: conga(340, 220, 0.2, 0.5, 0.14), zap: zap(2000, 150, 0.2, 0.18)
  });
  kit('Nashville Country', 'acoustic', 'Country · Nashville', { high: 1.5, room: { type: 'room', time: 0.6, mix: 0.14 } }, {
    kick: kickAcoustic(100, 54, 0.2, 0.82, 0.26, 0.07),
    sub808: kickAcoustic(88, 46, 0.42, 0.8, 0.12, 0.1),
    snare: snare(195, 0.46, 0.3, { wd: 0.16, wf: 2000, cf: 3600, bp: 0.28 }),
    hat: [M([305, 441, 493, 588, 763, 812], 7500, 0.05, 0.36), N(0.03, 0.144, 'highpass', 9000)],
    ohat: [M([305, 441, 493, 588, 763, 812], 7000, 0.3, 0.324)],
    clap: clap(0.36, 1200, 3, 0.15),
    tom: tom(180, 120, 0.28, 0.52, 0.16), timpani: tom(105, 72, 0.55, 0.7, 0.1),
    shaker: shaker(0.08, 0.18, 5200, 0.014), rim: [O('triangle', 1250, 900, 0.035, 0.32), N(0.02, 0.24, 'bandpass', 2800, { q: 2.4 })],
    cowbell: cowbell(550, 815, 0.3, 0.14),
    crash: crash(1.8, 0.25, 4000, 320), ride: ride(0.9, 0.13, 7500, 4600),
    conga: conga(325, 212, 0.22, 0.5, 0.12), zap: zap(1600, 200, 0.2, 0.16)
  });
  kit('Jazz Cafe Brushes', 'acoustic', 'Jazz · brushes', { high: -1, mid: 0.5, room: { type: 'room', time: 1.0, mix: 0.24 } }, {
    kick: [O('sine', 90, 52, 0.18, 0.62, { pt: 0.04, c: 'soft' }), N(0.012, 0.08, 'lowpass', 1400)],
    sub808: [O('sine', 80, 44, 0.5, 0.65, { pt: 0.05, c: 'soft' })],
    snare: brush(0.34, 0.4, 2600, 0.05).concat([O('triangle', 180, 150, 0.08, 0.1)]),
    hat: [N(0.035, 0.288, 'bandpass', 6500, { q: 1.2 }), M([320, 463, 517, 616, 801, 852], 8000, 0.03, 0.108)],
    ohat: brush(0.3, 0.26, 5200, 0.03),
    clap: brush(0.22, 0.3, 1800, 0.03),
    tom: brush(0.26, 0.34, 1400, 0.03).concat([O('sine', 160, 120, 0.22, 0.3)]),
    timpani: brush(0.4, 0.3, 900, 0.04).concat([O('sine', 95, 70, 0.5, 0.45)]),
    shaker: brush(0.16, 0.22, 4200, 0.04),
    rim: [O('triangle', 1100, 850, 0.03, 0.24), N(0.02, 0.14, 'bandpass', 2500, { q: 2 })],
    cowbell: cowbell(530, 790, 0.24, 0.1, 4000),
    crash: brush(1.4, 0.24, 5000, 0.08), ride: brush(0.7, 0.2, 4600, 0.02).concat([O('triangle', 3800, 3800, 0.4, 0.05)]),
    conga: brush(0.2, 0.26, 1600, 0.025).concat([O('sine', 300, 220, 0.16, 0.25)]),
    zap: brush(0.2, 0.2, 3000, 0.02)
  });
  kit('Tight Funk Pocket', 'acoustic', 'Funk · tight pocket', { drive: 1.4, mid: 1.5, high: 1, comp: 4, room: { type: 'room', time: 0.3, mix: 0.08 } }, {
    kick: [O('sine', 150, 55, 0.15, 0.92, { pt: 0.025, c: 'punch', dr: 1 }), N(0.012, 0.3, 'bandpass', 3400)],
    sub808: kickAcoustic(95, 48, 0.36, 0.8, 0.16, 0.08),
    snare: snare(215, 0.52, 0.36, { wd: 0.12, wf: 2400, cf: 4200, bp: 0.3 }),
    hat: [M([315, 456, 509, 607, 788, 839], 8200, 0.035, 0.396)], ohat: [M([315, 456, 509, 607, 788, 839], 7800, 0.18, 0.36)],
    clap: clap(0.42, 1450, 3, 0.12),
    tom: tom(220, 140, 0.18, 0.52, 0.18), timpani: tom(120, 76, 0.4, 0.7, 0.1),
    shaker: shaker(0.06, 0.2, 6400, 0.008), rim: [O('triangle', 1400, 1000, 0.03, 0.32), N(0.02, 0.24, 'bandpass', 3400, { q: 2.4 })],
    cowbell: cowbell(560, 830, 0.26, 0.14),
    crash: crash(1.3, 0.25, 4400, 350), ride: ride(0.6, 0.12, 8400, 5400),
    conga: conga(350, 225, 0.18, 0.52, 0.14), zap: zap(2200, 180, 0.18, 0.18)
  });

  /* ===== World & Cinematic ===== */
  kit('Afrobeat Log Drum', 'world', 'World · amapiano / afrobeat', { low: 2.5, drive: 1.6, room: { type: 'room', time: 0.5, mix: 0.1 } }, {
    kick: [O('sine', 110, 46, 0.3, 0.9, { pt: 0.05, c: 'punch', dr: 1 }), N(0.01, 0.16, 'bandpass', 2600)],
    sub808: [O('sine', 95, 38, 1.1, 0.9, { pt: 0.07, c: 'soft', dr: 1.2 })],
    snare: snare(200, 0.42, 0.24, { wd: 0.14, wf: 2200, cf: 3800 }),
    hat: hatMetal(310, 8600, 0.035, 0.5), ohat: hatMetal(310, 8200, 0.24, 0.42),
    clap: clap(0.42, 1400, 3, 0.14),
    tom: logDrum(150, 95, 0.42, 0.6),
    timpani: logDrum(95, 58, 0.7, 0.8),
    shaker: shaker(0.08, 0.2, 5600, 0.012), rim: [O('sine', 1800, 1400, 0.05, 0.3), MD([[2700, 0.3, 0.06], [4100, 0.2, 0.04]], 0.06, 0.3)],
    cowbell: cowbell(560, 830, 0.28, 0.13),
    crash: crash(1.4, 0.24, 4600), ride: ride(0.6, 0.12, 8600, 5400),
    conga: logDrum(230, 150, 0.36, 0.62),
    zap: zap(2400, 160, 0.22, 0.18)
  });
  kit('Reggaeton Dembow', 'world', 'World · dembow', { drive: 1.8, low: 2.5, comp: 3 }, {
    kick: [O('sine', 135, 46, 0.3, 0.98, { pt: 0.04, c: 'punch', dr: 1.4 }), N(0.01, 0.26, 'highpass', 3600)],
    sub808: [O('sine', 105, 38, 1.2, 0.92, { pt: 0.07, c: 'soft', dr: 1.8 })],
    snare: snare(210, 0.46, 0.3, { wd: 0.13, wf: 2500, cf: 4400 }),
    hat: hatMetal(320, 9000, 0.03, 0.5), ohat: hatMetal(320, 8600, 0.22, 0.42),
    clap: clap(0.5, 1500, 3, 0.14),
    tom: tom(200, 105, 0.22, 0.52, 0.12), timpani: tom(115, 60, 0.5, 0.72),
    shaker: shaker(0.06, 0.18, 6600), rim: [O('sine', 900, 820, 0.06, 0.34), O('sine', 1800, 1700, 0.03, 0.1), N(0.015, 0.16, 'bandpass', 3000)],
    cowbell: cowbell(560, 830, 0.28, 0.14),
    crash: crash(1.4, 0.25, 4800), ride: ride(0.55, 0.12, 9000, 5600),
    conga: conga(350, 225, 0.2, 0.55, 0.16), zap: zap(2800, 120, 0.22, 0.2)
  });
  kit('Latin Percussion', 'world', 'World · latin hand percussion', { high: 1.5, mid: 1, room: { type: 'room', time: 0.7, mix: 0.16 } }, {
    kick: [O('sine', 100, 55, 0.2, 0.8, { pt: 0.04 }), N(0.014, 0.16, 'bandpass', 2400)],
    sub808: [O('sine', 90, 46, 0.5, 0.78)],
    snare: [O('sine', 330, 300, 0.12, 0.4), MD([[520, 0.3, 0.08], [760, 0.2, 0.05]], 0.12, 0.4), N(0.03, 0.3, 'bandpass', 3000, { q: 1 })],
    hat: shaker(0.05, 0.2, 7000, 0.006), ohat: shaker(0.22, 0.18, 6200, 0.02),
    clap: clap(0.36, 1300, 2, 0.12),
    tom: conga(240, 175, 0.3, 0.6, 0.1),
    timpani: conga(150, 110, 0.45, 0.7, 0.08),
    shaker: shaker(0.11, 0.2, 5000, 0.025),
    rim: [O('sine', 2500, 2300, 0.04, 0.26), O('sine', 2650, 2450, 0.035, 0.2, { dl: 0.012 })],
    cowbell: [O('square', 560, 555, 0.5, 0.16, { lp: 5500 }), O('square', 845, 838, 0.5, 0.16, { lp: 5500 }), O('sine', 845, 845, 0.5, 0.06)],
    crash: crash(1.5, 0.22, 4400), ride: [O('sine', 2100, 2050, 0.5, 0.12), M([600, 868, 970, 1156, 1502, 1598], 5000, 0.5, 0.1)],
    conga: conga(360, 250, 0.22, 0.58, 0.2),
    zap: [O('sine', 1200, 600, 0.3, 0.2), N(0.2, 0.08, 'bandpass', 1800, { atk: 0.05 })]
  });
  kit('Dub Reggae Roots', 'world', 'World · dub / roots', { low: 2, high: -2, lp: 7500, drive: 1.3, room: { type: 'spring', time: 1.3, mix: 0.22 } }, {
    kick: [O('sine', 95, 42, 0.36, 0.95, { pt: 0.06, c: 'soft', dr: 0.8 }), N(0.012, 0.1, 'lowpass', 1600)],
    sub808: [O('sine', 85, 36, 1.0, 0.9, { pt: 0.07, c: 'soft', dr: 0.8 })],
    snare: snare(175, 0.42, 0.22, { wd: 0.2, wf: 1300, cf: 2600, bp: 0.32, extra: [O('triangle', 350, 260, 0.08, 0.1)] }),
    hat: hatNoise(0.045, 0.18, 5600), ohat: hatNoise(0.26, 0.16, 5200),
    clap: clap(0.34, 1000, 2, 0.16),
    tom: tom(150, 90, 0.34, 0.55, 0.12), timpani: tom(90, 55, 0.7, 0.75, 0.08),
    shaker: shaker(0.1, 0.15, 4200, 0.02), rim: [O('triangle', 1050, 800, 0.05, 0.32), N(0.03, 0.2, 'bandpass', 2200, { q: 2 })],
    cowbell: cowbell(530, 790, 0.3, 0.12, 4000),
    crash: crash(1.8, 0.2, 3200), ride: ride(0.9, 0.11, 6000, 3800),
    conga: conga(300, 200, 0.26, 0.55, 0.1), zap: [O('sine', 1000, 150, 0.3, 0.18)]
  });
  kit('Cinematic Taiko Epic', 'world', 'Cinematic · taiko ensemble', { low: 3, drive: 1.5, comp: 2, room: { type: 'hall', time: 3.0, mix: 0.34 } }, {
    kick: taiko(85, 42, 0.9, 1.0),
    sub808: taiko(62, 32, 1.6, 1.0),
    snare: [O('sine', 190, 140, 0.2, 0.4), MD([[300, 0.3, 0.14], [430, 0.2, 0.1]], 0.2, 0.4), N(0.16, 0.4, 'bandpass', 1800, { q: 0.7 }), N(0.03, 0.3, 'highpass', 3000)],
    hat: [MD([[3200, 0.3, 0.12], [4700, 0.25, 0.1], [6100, 0.2, 0.08]], 0.14, 0.24), N(0.03, 0.1, 'highpass', 7000)],
    ohat: crash(1.2, 0.18, 4000, 300),
    clap: clap(0.4, 1100, 4, 0.24, 0.014),
    tom: taiko(130, 75, 0.7, 0.8),
    timpani: [O('sine', 98, 82, 1.2, 0.85, { pt: 0.08, c: 'soft' }), MD([[147, 0.35, 0.9], [190, 0.2, 0.6], [240, 0.12, 0.4]], 1.2, 0.85), N(0.03, 0.16, 'lowpass', 700)],
    shaker: shaker(0.12, 0.14, 4500, 0.03),
    rim: [MD([[1200, 0.4, 0.08], [2300, 0.25, 0.05]], 0.1, 0.3), N(0.015, 0.2, 'bandpass', 2600)],
    cowbell: [MD([[540, 0.4, 0.5], [800, 0.35, 0.45], [1320, 0.15, 0.25]], 0.5, 0.22)],
    crash: crash(3.2, 0.3, 3000, 260), ride: crash(2.0, 0.2, 3600, 300),
    conga: taiko(200, 140, 0.5, 0.7),
    zap: [O('sine', 800, 60, 0.6, 0.3), N(0.4, 0.12, 'lowpass', 500, { atk: 0.02 })]
  });

  /* ---------------- registration ---------------- */
  function lab() { return window.galaSparkLab || null; }
  var registered = [];
  function register() {
    var L = lab(); if (!L || !L.drumKits) return false;
    Object.keys(K).forEach(function (name) {
      if (L.drumKits[name] && !L.drumKits[name].__sdk2) return; /* never overwrite an existing kit */
      var v = K[name].v, table = {};
      PIECES.forEach(function (p) { if (v[p]) table[p] = v[p]; });
      Object.defineProperty(table, '__sdk2', { value: true, enumerable: false });
      Object.defineProperty(table, '__bus', { value: v.bus || {}, enumerable: false });
      Object.defineProperty(table, '__vinyl', { value: !!v.vinyl, enumerable: false });
      L.drumKits[name] = table;
      if (registered.indexOf(name) < 0) registered.push(name);
    });
    return true;
  }
  register();

  function categoryOf(name) {
    var L = lab(); if (L && L.drumKits && L.drumKits[name] && L.drumKits[name].__cat) return L.drumKits[name].__cat;
    if (K[name]) return K[name].cat;
    if (LEGACY_CAT[name]) return LEGACY_CAT[name];
    return 'spark';
  }
  function catLabel(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].label; return id; }
  function genreOf(name) { return K[name] ? K[name].genre : catLabel(categoryOf(name)); }
  function allKits() { var L = lab(); return L && L.drumKits ? Object.keys(L.drumKits) : []; }
  function isKit(name) { var L = lab(); return !!(name && L && L.drumKits && L.drumKits[name]); }

  /* ---------------- synthesis ---------------- */
  var CURVES = {}, IRS = {}, NOISE = {};
  function curve(kind, amt) {
    var key = kind + ':' + amt; if (CURVES[key]) return CURVES[key];
    var n = 2048, c = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = i * 2 / (n - 1) - 1, y;
      if (kind === 'punch') y = Math.tanh(x * (1 + amt)) / Math.tanh(1 + amt);
      else if (kind === 'soft') y = Math.tanh(x * (1 + amt * 0.6)) / Math.tanh(1 + amt * 0.6);
      else y = Math.tanh(x * amt) / Math.tanh(amt);
      c[i] = y;
    }
    CURVES[key] = c; return c;
  }
  function bitsCurve(bits) {
    var key = 'bits:' + bits; if (CURVES[key]) return CURVES[key];
    var n = 4096, c = new Float32Array(n), steps = Math.pow(2, bits - 1);
    for (var i = 0; i < n; i++) { var x = i * 2 / (n - 1) - 1; c[i] = Math.round(x * steps) / steps; }
    CURVES[key] = c; return c;
  }
  function noiseBuffer(ctx) {
    var k = ctx.sampleRate; if (NOISE[k] && NOISE[k].ctx === ctx) return NOISE[k].buf;
    var b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2), ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    NOISE[k] = { ctx: ctx, buf: b }; return b;
  }
  function impulse(ctx, type, time) {
    var key = ctx.sampleRate + ':' + type + ':' + time;
    if (IRS[key] && IRS[key].ctx === ctx) return IRS[key].buf;
    var sr = ctx.sampleRate, len = Math.max(1, Math.ceil(sr * time)), buf = ctx.createBuffer(2, len, sr);
    var seed = 12345 + Math.round(time * 1000) + type.length * 77;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; }
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0;
      for (var i = 0; i < len; i++) {
        var x = i / len, e, w = rnd();
        if (type === 'gated') e = x < 0.85 ? 1 - x * 0.25 : (1 - x) / 0.15 * 0.8;
        else if (type === 'spring') { e = Math.pow(1 - x, 2.2) * (0.6 + 0.4 * Math.sin(i / sr * 2 * Math.PI * 38 + ch)); }
        else if (type === 'hall') e = Math.pow(1 - x, 1.6) * Math.min(1, i / (sr * 0.03));
        else if (type === 'plate') e = Math.pow(1 - x, 2.0);
        else e = Math.pow(1 - x, 3.0);
        var damp = type === 'plate' ? 0.75 : type === 'hall' ? 0.45 : 0.55;
        lp += (w - lp) * damp;
        var v = (type === 'plate' ? w * 0.5 + lp * 0.5 : lp) * e;
        if (type === 'spring') v += (i % Math.round(sr * 0.023) < 3 ? w * 0.25 * e : 0);
        if (type !== 'gated' && type !== 'plate' && i < sr * 0.004) v *= i / (sr * 0.004);
        d[i] = v;
      }
    }
    IRS[key] = { ctx: ctx, buf: buf }; return buf;
  }

  function envGain(ctx, t, peak, atk, dur) {
    var g = ctx.createGain();
    atk = Math.max(0.001, atk || 0.002);
    dur = Math.max(atk + 0.008, dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }
  function chainOut(ctx, nodes, dest) {
    for (var i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    nodes[nodes.length - 1].connect(dest);
  }
  function voiceFilters(ctx, L) {
    var f = [];
    if (L.lp) { var a = ctx.createBiquadFilter(); a.type = 'lowpass'; a.frequency.value = L.lp; f.push(a); }
    if (L.hp) { var b = ctx.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = L.hp; f.push(b); }
    return f;
  }

  function renderLayer(ctx, L, t0, vol, dest, nb) {
    var t = t0 + (L.dl || 0), end = t + L.d + 0.06;
    if (L.k === 'o') {
      var o = ctx.createOscillator(); o.type = L.w || 'sine';
      o.frequency.setValueAtTime(Math.max(1, L.f0), t);
      if (L.f1 !== L.f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, L.f1), t + Math.max(0.004, L.pt || L.d));
      var g = envGain(ctx, t, L.p * vol, L.atk || 0.002, L.d);
      var nodes = [o].concat(voiceFilters(ctx, L));
      if (L.bp) { var bpf = ctx.createBiquadFilter(); bpf.type = 'bandpass'; bpf.frequency.value = L.bp; if (L.bq) bpf.Q.value = L.bq; nodes.push(bpf); }
      if (L.dr) { var ws = ctx.createWaveShaper(); ws.curve = curve(L.c || 'soft', L.dr); nodes.push(ws); }
      nodes.push(g); chainOut(ctx, nodes, dest);
      o.start(t); o.stop(end);
    } else if (L.k === 'n') {
      var s = ctx.createBufferSource(); s.buffer = nb || noiseBuffer(ctx);
      var f = ctx.createBiquadFilter(); f.type = L.ft || 'highpass'; f.frequency.value = L.ff || 4000; if (L.q) f.Q.value = L.q;
      var gn = envGain(ctx, t, L.p * vol, L.atk || 0.001, L.d);
      s.connect(f); f.connect(gn); gn.connect(dest);
      var buf = s.buffer;
      var off = ((t * 7.13) % 1.2);
      // Wrap to the actual buffer duration so every noise layer starts inside its buffer.
      if (!isFinite(off)) off = 0;
      off = ((off % buf.duration) + buf.duration) % buf.duration;
      try { s.start(t, off); } catch (e) { s.start(t); }
      s.stop(end);
    } else if (L.k === 'm') {
      var mix = ctx.createGain(); mix.gain.value = 1 / Math.sqrt(L.fr.length);
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = L.hp || 7000;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = (L.hp || 7000) * 1.25; bp.Q.value = 0.6;
      var gm = envGain(ctx, t, L.p * vol, 0.001, L.d);
      mix.connect(hp); hp.connect(bp); bp.connect(gm); gm.connect(dest);
      L.fr.forEach(function (fr) {
        var so = ctx.createOscillator(); so.type = 'square'; so.frequency.value = fr;
        so.connect(mix); so.start(t); so.stop(end);
      });
    } else if (L.k === 'fm') {
      var car = ctx.createOscillator(); car.type = 'sine'; car.frequency.setValueAtTime(L.fc, t);
      if (L.f1 && L.f1 !== L.fc) car.frequency.exponentialRampToValueAtTime(Math.max(1, L.f1), t + L.d);
      var mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = L.fc * (L.r || 1.4);
      var mg = ctx.createGain(); mg.gain.setValueAtTime(L.fc * (L.i || 1), t); mg.gain.exponentialRampToValueAtTime(Math.max(1, L.fc * (L.i || 1) * 0.05), t + L.d);
      mod.connect(mg); mg.connect(car.frequency);
      var gf = envGain(ctx, t, L.p * vol, 0.001, L.d);
      car.connect(gf); gf.connect(dest);
      car.start(t); mod.start(t); car.stop(end); mod.stop(end);
    } else if (L.k === 'md') {
      L.modes.forEach(function (m) {
        var mo = ctx.createOscillator(); mo.type = 'sine'; mo.frequency.value = m[0];
        var gg = envGain(ctx, t, L.p * m[1] * vol, 0.001, m[2] || L.d);
        mo.connect(gg); gg.connect(dest); mo.start(t); mo.stop(t + (m[2] || L.d) + 0.06);
      });
    }
  }

  function buildBus(ctx, kitTable, dest) {
    var bus = kitTable.__bus || {};
    var input = ctx.createGain();
    var node = input;
    function add(n) { node.connect(n); node = n; }
    if (bus.hp) { var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = bus.hp; add(hp); }
    if (bus.low) { var lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 110; lo.gain.value = bus.low; add(lo); }
    if (bus.mid) { var md = ctx.createBiquadFilter(); md.type = 'peaking'; md.frequency.value = 900; md.Q.value = 0.8; md.gain.value = bus.mid; add(md); }
    if (bus.high) { var hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 6500; hi.gain.value = bus.high; add(hi); }
    if (bus.lp) { var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = bus.lp; add(lp); }
    if (bus.drive && bus.drive > 1) { var ws = ctx.createWaveShaper(); ws.curve = curve('bus', bus.drive); ws.oversample = '2x'; add(ws); var mk = ctx.createGain(); mk.gain.value = 1 / Math.pow(bus.drive, 0.35); add(mk); }
    if (bus.bits) {
      var bq = ctx.createWaveShaper(); bq.curve = bitsCurve(bus.bits); add(bq);
      if (bus.hold && bus.hold > 1 && !ctx.__sdkNoHold) {
        /* sample-rate reduction via a tiny averaging is not available offline reliably; use gentle lowpass instead */
        var srl = ctx.createBiquadFilter(); srl.type = 'lowpass'; srl.frequency.value = ctx.sampleRate / (2 * bus.hold) * 0.9; add(srl);
      }
    }
    if (bus.comp && ctx.createDynamicsCompressor) {
      var cp = ctx.createDynamicsCompressor();
      cp.threshold.value = -18; cp.ratio.value = bus.comp; cp.attack.value = 0.003; cp.release.value = 0.12; cp.knee.value = 6;
      add(cp);
      var cg = ctx.createGain(); cg.gain.value = 1 + (bus.comp - 1) * 0.08; add(cg);
    }
    node.connect(dest);
    if (bus.room && bus.room.mix > 0 && ctx.createConvolver) {
      try {
        var cv = ctx.createConvolver(); cv.buffer = impulse(ctx, bus.room.type || 'room', bus.room.time || 0.6);
        var wet = ctx.createGain(); wet.gain.value = bus.room.mix;
        var pre = ctx.createBiquadFilter(); pre.type = 'highpass'; pre.frequency.value = 160;
        node.connect(pre); pre.connect(cv); cv.connect(wet); wet.connect(dest);
      } catch (e) {}
    }
    return input;
  }

  var stats = { played: 0, byKit: {} };
  function play(kitName, piece, t, vol, ctx, dest, nb) {
    var L = lab(); var kits = L && L.drumKits; if (!kits || !ctx) return false;
    var table = kits[kitName];
    if (!table || !table.__sdk2) return false;
    var rec = table[piece];
    if (!rec) { var sp = kits['Spark Kit']; rec = sp && sp[piece]; if (!rec) return true; 
      /* fall back to the original Spark Kit recipe through the legacy renderer is not possible here; synthesize a neutral hit */
      rec = [N(0.1, 0.3, 'bandpass', 2000)];
    }
    vol = vol == null ? 1 : vol;
    var busIn = buildBus(ctx, table, dest || ctx.destination);
    /* Hi-hat chokeGroup: closed hat cleanly chokes any ringing open hat on this AudioContext */
    if (!play._ohat) play._ohat = new WeakMap();
    var targetIn = busIn;
    if (piece === 'hat') {
      var prevG = play._ohat.get(ctx);
      if (prevG) { try { prevG.gain.cancelScheduledValues(t); prevG.gain.setValueAtTime(Math.max(0.0001, prevG.gain.value), t); prevG.gain.exponentialRampToValueAtTime(0.0001, t + 0.012); } catch (_ce) {} }
    } else if (piece === 'ohat') {
      var hg = ctx.createGain(); hg.gain.setValueAtTime(1, t); hg.connect(busIn); play._ohat.set(ctx, hg); targetIn = hg;
    }
    for (var i = 0; i < rec.length; i++) { try { renderLayer(ctx, rec[i], t, vol, targetIn, nb); } catch (e) { if (window.console) console.warn('drum kit layer', kitName, piece, e); } }
    if (table.__vinyl) { try { renderLayer(ctx, N(0.05, 0.025 * vol, 'bandpass', 3000, { q: 0.5 }), t, 1, busIn, nb); } catch (e2) {} }
    stats.played++; stats.byKit[kitName] = (stats.byKit[kitName] || 0) + 1;
    return true;
  }

  /* ---------------- per-track kit ---------------- */
  function trackKit(tr) {
    if (!tr || tr.role !== 'drums') return null;
    if (tr.drumKit && isKit(tr.drumKit)) return tr.drumKit;
    return null;
  }
  function kitForDest(dest, ctx) {
    try {
      if (!dest) return null;
      var L = window.galaSparkAlbumBridgeV11; if (!L || !L.chainOf) return null;
      var lists = [];
      var LB = lab();
      try { var a = LB.getTracks && LB.getTracks(); if (Array.isArray(a)) lists.push(a); } catch (e) {}
      try { var S = LB.getSONG && LB.getSONG(); if (S && Array.isArray(S.tracks)) lists.push(S.tracks); } catch (e2) {}
      try { var b = LB.getAudioLayers && LB.getAudioLayers(); if (Array.isArray(b)) lists.push(b); } catch (e3) {}
      for (var i = 0; i < lists.length; i++) for (var j = 0; j < lists[i].length; j++) {
        var tr = lists[i][j]; if (!tr || tr.role !== 'drums' || !tr.drumKit) continue;
        var c = L.chainOf(tr);
        if (c && c.input === dest && (!ctx || c.ctx === ctx)) return trackKit(tr);
      }
    } catch (e4) {}
    return null;
  }

  function selectedRow() {
    try { var AG = window.sparkArrangerGridV1; if (AG && AG.getSelectedRow) { var r = AG.getSelectedRow(); if (r && r.tr) return r; } } catch (e) {}
    return null;
  }
  function save() { try { var L = lab(); if (L && L.saveProj) L.saveProj(); } catch (e) {} }

  /* Remember the kit on the drum track it was chosen for. */
  var pendingAddKit = null;
  function rememberOnTrack(name, tr) {
    if (!isKit(name)) return;
    if (!tr) { var r = selectedRow(); tr = r && r.tr; }
    if (tr && tr.role === 'drums' && tr.drumKit !== name) { tr.drumKit = name; save(); }
  }

  window.sparkDrumKitsV1 = {
    version: '1.0.0',
    play: play,
    kitForDest: kitForDest,
    trackKit: trackKit,
    kits: allKits,
    newKits: function () { return registered.slice(); },
    categories: function () { return CATS.map(function (c) { return { id: c.id, label: c.label }; }); },
    categoryOf: categoryOf,
    genreOf: genreOf,
    stats: stats,
    setTrackKit: function (name, tr) { rememberOnTrack(name, tr); syncUI(); },
    select: function (name, opts) { return chooseKit(name, opts); },
    refresh: function () { syncUI(); }
  };

  /* ================================================================
     UI: Drum Pads kit picker
     ================================================================ */
  var filter = 'all';
  function currentKit() { try { var L = lab(); return (L && L.getDrumKit && L.getDrumKit()) || 'Spark Kit'; } catch (e) { return 'Spark Kit'; } }

  function chooseKit(name, opts) {
    opts = opts || {};
    if (!isKit(name)) return currentKit();
    var L = lab();
    try { if (L && L.setDrumKit) L.setDrumKit(name); } catch (e) {}
    if (opts.remember !== false) rememberOnTrack(name, opts.track);
    try { var SD = window.galaSparkDeepSpace; if (SD && SD.renderPads) SD.renderPads(); } catch (e2) {}
    syncUI();
    if (opts.preview !== false) previewKit();
    return name;
  }
  function previewKit() {
    try { var L = lab(); if (L && L.ac) L.ac(); if (L && L.perfDrum) { L.perfDrum('kick'); setTimeout(function () { try { L.perfDrum('snare'); } catch (e) {} }, 140); } } catch (e) {}
  }
  function visibleKits() {
    var ks = allKits();
    if (filter === 'all') return ks;
    return ks.filter(function (k) { return categoryOf(k) === filter; });
  }
  function step(dir) {
    var list = visibleKits(); if (!list.length) list = allKits();
    var cur = currentKit(), i = list.indexOf(cur);
    if (i < 0) i = dir > 0 ? -1 : 0;
    var n = list[(i + dir + list.length) % list.length];
    chooseKit(n);
  }

  function injectCSS() {
    if (document.getElementById('sdkKitsStyle')) return;
    var s = document.createElement('style'); s.id = 'sdkKitsStyle';
    s.textContent = [
      '.sdk-picker{display:flex;flex-direction:column;gap:6px;width:100%;box-sizing:border-box;padding:6px 4px 4px;flex:none;',
      '-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important;-webkit-tap-highlight-color:transparent}',
      '.sdk-picker *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}',
      '.sdk-picker ::selection{background:transparent}',
      '.sdk-row{display:flex;align-items:center;gap:6px;width:100%;min-width:0}',
      '.sdk-btn{flex:none;min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(201,162,39,.55);background:rgba(18,28,56,.85);color:#FFD968;font:700 18px/1 inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0 10px;touch-action:manipulation}',
      '.sdk-btn:focus-visible,.sdk-chip:focus-visible,.sdk-sel:focus-visible{outline:2px solid #8DEBFA;outline-offset:2px}',
      '.sdk-sel{flex:1 1 auto;min-width:0;min-height:44px;height:44px;border-radius:10px;border:1px solid rgba(141,235,250,.45);background-color:rgba(18,28,56,.9);color:#F3EAD8;font:600 14px/1.2 inherit;padding:0 28px 0 10px;color-scheme:dark;',
      '-webkit-appearance:none;appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'10\' height=\'6\' viewBox=\'0 0 10 6\'%3E%3Cpath d=\'M1 1l4 4 4-4\' fill=\'none\' stroke=\'%238DEBFA\' stroke-width=\'1.6\' stroke-linecap=\'round\' stroke-linejoin=\'round\'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;background-size:10px 6px;text-overflow:ellipsis}',
      '.sdk-sel optgroup{background:#0B1328;color:#FFD968;font-weight:700}',
      '.sdk-sel option{background:#0B1328;color:#F3EAD8}',
      '.sdk-badge{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:24px;font:700 13px/1.2 inherit;color:#FFD968}',
      '.sdk-badge .sdk-count{color:#8DEBFA;font-weight:600;font-size:12px}',
      '.sdk-badge .sdk-cat{display:inline-block;padding:3px 8px;border-radius:999px;border:1px solid rgba(141,235,250,.45);color:#8DEBFA;font-size:11px;font-weight:700;letter-spacing:.02em}',
      '.sdk-chips{display:flex;flex-wrap:wrap;gap:6px;padding:2px 0 4px;max-width:100%}',
      '.sdk-chip{flex:none;min-width:44px;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(201,162,39,.45);background:rgba(18,28,56,.7);color:#F3EAD8;font:700 12px/1 inherit;cursor:pointer;white-space:nowrap;touch-action:manipulation}',
      '.sdk-chip[aria-pressed="true"]{background:linear-gradient(180deg,#FFD968,#C9A227);color:#1a1204;border-color:#FFD968}',
      '#sdPads > .sdk-picker,#sdPadsV > .sdk-picker{order:0}',
      '#swmPadsWin .sdk-picker{padding:4px 2px}',
      '#sdKitSel.sdk-native-hidden{position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;opacity:0!important;pointer-events:none!important}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function makePicker(hostId) {
    var p = document.createElement('div');
    p.className = 'sdk-picker'; p.setAttribute('data-sdk-for', hostId);
    p.setAttribute('role', 'group'); p.setAttribute('aria-label', 'Drum kit library');
    var badge = document.createElement('div'); badge.className = 'sdk-badge';
    var bn = document.createElement('span'); bn.className = 'sdk-name';
    var bc = document.createElement('span'); bc.className = 'sdk-cat';
    var bk = document.createElement('span'); bk.className = 'sdk-count';
    badge.appendChild(bn); badge.appendChild(bc); badge.appendChild(bk);
    var row = document.createElement('div'); row.className = 'sdk-row';
    var prev = document.createElement('button'); prev.type = 'button'; prev.className = 'sdk-btn sdk-prev'; prev.textContent = '◀'; prev.setAttribute('aria-label', 'Previous drum kit');
    var next = document.createElement('button'); next.type = 'button'; next.className = 'sdk-btn sdk-next'; next.textContent = '▶'; next.setAttribute('aria-label', 'Next drum kit');
    var sel = document.createElement('select'); sel.className = 'sdk-sel'; sel.setAttribute('aria-label', 'Drum kit');
    row.appendChild(prev); row.appendChild(sel); row.appendChild(next);
    var chips = document.createElement('div'); chips.className = 'sdk-chips'; chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Drum kit categories');
    [{ id: 'all', label: 'All Kits' }].concat(CATS).forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sdk-chip'; b.setAttribute('data-sdk-cat', c.id); b.textContent = c.label;
      b.addEventListener('click', function () { filter = c.id; syncUI(); });
      chips.appendChild(b);
    });
    p.appendChild(badge); p.appendChild(row); p.appendChild(chips);
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    sel.addEventListener('change', function () { chooseKit(sel.value); });
    ['pointerdown', 'mousedown', 'touchstart'].forEach(function (ev) { p.addEventListener(ev, function (e) { if (e.target && e.target.closest && e.target.closest('button')) { try { var L = lab(); if (L && L.ac) L.ac(); } catch (x) {} } }, { passive: true }); });
    p.addEventListener('selectstart', function (e) { e.preventDefault(); });
    p.addEventListener('contextmenu', function (e) { if (!(e.target && e.target.tagName === 'SELECT')) e.preventDefault(); });
    return p;
  }

  function fillSelect(sel, cur) {
    var ks = allKits();
    var sig = ks.join('|') + '#' + filter;
    if (sel.getAttribute('data-sdk-sig') !== sig) {
      sel.innerHTML = '';
      var groups = filter === 'all' ? CATS : CATS.filter(function (c) { return c.id === filter; });
      groups.forEach(function (c) {
        var names = ks.filter(function (k) { return categoryOf(k) === c.id; });
        if (!names.length) return;
        var og = document.createElement('optgroup'); og.label = c.label;
        names.forEach(function (n) { var o = document.createElement('option'); o.value = n; o.textContent = n; og.appendChild(o); });
        sel.appendChild(og);
      });
      if (filter !== 'all' && ks.indexOf(cur) >= 0 && categoryOf(cur) !== filter) {
        var o2 = document.createElement('option'); o2.value = cur; o2.textContent = cur + ' (current)'; sel.insertBefore(o2, sel.firstChild);
      }
      sel.setAttribute('data-sdk-sig', sig);
    }
    if (sel.value !== cur) sel.value = cur;
  }

  function ensurePicker(hostId) {
    var host = document.getElementById(hostId); if (!host) return null;
    var p = host.querySelector(':scope > .sdk-picker');
    if (!p) {
      injectCSS();
      p = makePicker(hostId);
      var hd = host.querySelector(':scope > .hd');
      if (hd && hd.nextSibling) host.insertBefore(p, hd.nextSibling); else if (hd) host.appendChild(p); else host.insertBefore(p, host.firstChild);
    }
    return p;
  }

  function syncNativeSelects() {
    var ks = allKits();
    var sels = document.querySelectorAll('#sdKitSel, select.sp176-kitSel');
    Array.prototype.forEach.call(sels, function (sel) {
      var have = {}; Array.prototype.forEach.call(sel.options, function (o) { have[o.value] = 1; });
      ks.forEach(function (k) { if (!have[k]) { var o = document.createElement('option'); o.value = k; o.textContent = k; sel.appendChild(o); } });
      var cur = currentKit(); if (sel.value !== cur && ks.indexOf(cur) >= 0) sel.value = cur;
      if (sel.id === 'sdKitSel') { sel.classList.add('sdk-native-hidden'); sel.setAttribute('tabindex', '-1'); sel.setAttribute('aria-hidden', 'true'); }
    });
  }

  var syncing = false;
  function syncUI() {
    if (syncing) return; syncing = true;
    try {
      register();
      var cur = currentKit(), total = allKits().length;
      ['sdPads', 'sdPadsV'].forEach(function (id) {
        var p = ensurePicker(id); if (!p) return;
        p.querySelector('.sdk-name').textContent = '🥁 ' + cur;
        p.querySelector('.sdk-cat').textContent = genreOf(cur);
        p.querySelector('.sdk-count').textContent = total + ' kits';
        fillSelect(p.querySelector('.sdk-sel'), cur);
        Array.prototype.forEach.call(p.querySelectorAll('.sdk-chip'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sdk-cat') === filter ? 'true' : 'false'); });
      });
      syncNativeSelects();
      /* the pads header ("Pads · kit") can lag behind when a kit is added from the browser; keep it truthful */
      var shownKit = cur; try { var LB = window.sparkLibraryBrowserV1; if (LB && LB.currentDrumKit) shownKit = LB.currentDrumKit() || cur; } catch (eH) {}
      ['sdPadsKit', 'sdPadsVKit'].forEach(function (id) { var e = document.getElementById(id); var want = 'Pads · ' + shownKit; if (e && e.textContent !== want) e.textContent = want; });
    } catch (e) { if (window.console) console.warn('drum kit picker', e); }
    syncing = false;
  }

  /* native selects (DSM-1 row picker, legacy pads select) also remember the kit on the selected drum track */
  document.addEventListener('change', function (e) {
    var t = e.target; if (!t) return;
    if (t.id === 'sdKitSel' || (t.classList && t.classList.contains('sp176-kitSel'))) {
      setTimeout(function () { rememberOnTrack(t.value); syncUI(); }, 0);
    }
  }, true);

  /* Selecting a drum track loads that track's kit into Drum Pads. */
  function followSelectedTrack() {
    try {
      var r = selectedRow(); if (!r || !r.tr || r.tr.role !== 'drums') return;
      var k = trackKit(r.tr);
      if (k && k !== currentKit()) { var L = lab(); if (L && L.setDrumKit) L.setDrumKit(k); try { var SD = window.galaSparkDeepSpace; if (SD && SD.renderPads) SD.renderPads(); } catch (e) {} }
      syncUI();
    } catch (e2) {}
  }
  document.addEventListener('pointerup', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('#sdHeads .head, #sdHeads [data-row], .sd-head, [data-row]')) setTimeout(followSelectedTrack, 80);
  }, true);

  /* Adding a kit from the Instruments browser: the new drum track keeps that kit. */
  /* Double-click / double-tap a kit in the Instruments browser (desktop sidebar or mobile
     Instruments picker) adds a Drums track loaded with that kit: stamp the kit on the new track. */
  var knownTracks = typeof WeakSet === 'function' ? new WeakSet() : null;
  function drumTracks() {
    var out = [];
    try { window.galaSparkDeepSpace.rows().forEach(function (r) { if (r.tr && r.kind !== 'audio') out.push(r.tr); }); } catch (e) {}
    return out;
  }
  function snapshotTracks() { if (!knownTracks) return; drumTracks().forEach(function (tr) { knownTracks.add(tr); }); }
  function stampNewDrumTracks(name) {
    if (!knownTracks || !isKit(name)) return;
    drumTracks().forEach(function (tr) {
      if (knownTracks.has(tr)) return;
      knownTracks.add(tr);
      if (tr.role === 'drums') {
        if (!tr.drumKit) { tr.drumKit = name; save(); }
        if (window.innerWidth <= 900) openPhonePadsWindow();
      }
    });
  }
  /* iPhone: adding a kit from the mobile Instruments picker shows the pads view only briefly
     before returning to the Arranger; open the floating Drum Pads window so the new kit's pads are in front. */
  function openPhonePadsWindow() {
    [700, 1400, 2300].forEach(function (ms) {
      setTimeout(function () {
        try {
          var M = window.sparkWindowsMixerV1;
          if (M && typeof M.openPads === 'function' && !document.body.classList.contains('swm-pads-open')) M.openPads();
          syncUI();
        } catch (e) {}
      }, ms);
    });
  }
  function kitFromBrowserEvent(e) {
    var t = e.target; if (!t || !t.closest) return null;
    var b = t.closest('[data-smi-kind="kit"], [data-spk4-kind="kit"], [data-kind="kit"]');
    if (!b) return null;
    var name = b.getAttribute('data-smi-inst') || b.getAttribute('data-spk4-name') || b.getAttribute('data-inst');
    return isKit(name) ? name : null;
  }
  function addButtonKit(e) {
    var t = e.target; if (!t || !t.closest) return null;
    var b = t.closest('[data-smi-add]'); if (!b) return null;
    var name = b.getAttribute('data-smi-add');
    return isKit(name) ? name : null;
  }
  document.addEventListener('pointerdown', function (e) { if (kitFromBrowserEvent(e) || addButtonKit(e)) snapshotTracks(); }, true);
  /* mobile Instruments picker: the "+ Track" button beside a kit adds that kit as a Drums track */
  document.addEventListener('click', function (e) {
    var name = addButtonKit(e); if (!name) return;
    [120, 400, 900].forEach(function (ms) { setTimeout(function () { stampNewDrumTracks(name); syncUI(); }, ms); });
  }, true);
  var lastKitTap = { name: null, at: 0 };
  document.addEventListener('click', function (e) {
    var name = kitFromBrowserEvent(e); if (!name) return;
    /* single clicks only preview (no track is added), so stamping on every kit click is safe:
       only a newly added Drums track gets the kit. */
    [120, 400, 900].forEach(function (ms) { setTimeout(function () { stampNewDrumTracks(name); syncUI(); }, ms); });
  }, true);
  document.addEventListener('dblclick', function (e) {
    var name = kitFromBrowserEvent(e); if (!name) return;
    [120, 400, 900].forEach(function (ms) { setTimeout(function () { stampNewDrumTracks(name); syncUI(); }, ms); });
  }, true);
  setTimeout(snapshotTracks, 1500);

  function boot() {
    register();
    syncUI();
    var n = 0, iv = setInterval(function () { syncUI(); if (++n > 30) clearInterval(iv); }, 400);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { if (!syncing) { clearTimeout(mo._t); mo._t = setTimeout(syncUI, 120); } });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    /* wrap setDrumKit so every kit change refreshes the picker */
    var L = lab();
    if (L && L.setDrumKit && !L.setDrumKit.__sdk) {
      var o = L.setDrumKit;
      var w = function () { var r = o.apply(this, arguments); try { syncUI(); } catch (e) {} return r; };
      w.__sdk = true; L.setDrumKit = w;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', function () { setTimeout(boot, 300); });
})();
