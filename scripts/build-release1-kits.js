#!/usr/bin/env node
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
const KITS_DIR = path.join(ROOT, 'kits');
const LICENSE = 'Royalty-free for Spark users, original by Spark Instruments & Sound';
const RELEASE_NUM = 1;
const RELEASE_NAME = 'Release 1 — Essentials & Galactic';
const TODAY = '2026-12-30';
const GM_NOTES = { kick: 36, snare: 38, clap: 39, hat: 42, ohat: 46, tom: 45, crash: 49, ride: 51, rim: 37, shaker: 70, cowbell: 56, conga: 63, timpani: 41, sub808: 35, zap: 81 };
const PIECES = Object.keys(GM_NOTES);
// Emit the field names read by the spark-drum-kits-v1.js renderer.
const addTiming = (layer, extra) => {
  for (const [key, value] of Object.entries(extra || {})) {
    if (key === 'delay') layer.dl = value;
    else if (key === 'att') layer.atk = value;
    else layer[key] = value;
  }
  return layer;
};
const O = (w, f0, f1, d, p, extra) => {
  const e = Object.assign({}, extra || {});
  const layer = { k: 'o', w, f0, f1, d, p };
  if (e.f) {
    if (e.f === 'lowpass') layer.lp = e.ff;
    else if (e.f === 'highpass') layer.hp = e.ff;
    else if (e.f === 'bandpass') { layer.bp = e.ff; if (e.q) layer.bq = e.q; }
    else throw new Error('Unsupported oscillator filter: ' + e.f);
    delete e.f; delete e.ff; delete e.q;
  }
  return addTiming(layer, e);
};
const N = (d, p, f, ff, extra) => addTiming({ k: 'n', d, p, ft: f, ff }, extra);
const METAL_RATIOS = [1, 1.4471, 1.617, 1.9265, 2.5028, 2.6637];
const M = (f0, d, p, extra) => {
  const e = Object.assign({}, extra || {});
  const hp = e.ff || 7000;
  delete e.ff;
  return addTiming({ k: 'm', fr: METAL_RATIOS.map(r => Number((f0 * r).toFixed(2))), hp, d, p }, e);
};
const makeInst = (id, name, category, fam, waves, a, d, s, r, fc, vib) => ({ id, name, kind: 'instrument', type: 'synth', category, polyphony: 16, gain: 0, pan: 0, envelope: { attack: a, release: r }, recipe: { fam, waves, a, d, s, r, fc, vib: vib || 0 }, license: LICENSE });
function makeDrumKit(id, name, category, genre, bus, vinyl, overrides) {
  const base = {
    kick: [O('sine', 155, 42, 0.26, 0.85), O('triangle', 95, 38, 0.12, 0.35), N(0.015, 0.22, 'highpass', 1800)],
    snare: [O('triangle', 220, 125, 0.12, 0.55), N(0.18, 0.65, 'bandpass', 2400, { q: 1.2 }), N(0.09, 0.35, 'highpass', 4800)],
    clap: [N(0.025, 0.55, 'bandpass', 1600, { q: 1.6 }), N(0.028, 0.5, 'bandpass', 1750, { delay: 0.011, q: 1.6 }), N(0.14, 0.45, 'bandpass', 1500, { delay: 0.022, q: 1.1 })],
    hat: [M(320, 0.055, 0.32, { ff: 7800 }), N(0.048, 0.34, 'highpass', 8200)],
    ohat: [M(320, 0.34, 0.34, { ff: 7400 }), N(0.32, 0.32, 'highpass', 7600)],
    tom: [O('sine', 195, 92, 0.28, 0.72), O('triangle', 145, 78, 0.14, 0.25)],
    crash: [M(410, 0.85, 0.32, { ff: 5800 }), N(0.9, 0.38, 'highpass', 5200)],
    ride: [M(520, 0.55, 0.28, { ff: 6800 }), N(0.45, 0.2, 'bandpass', 7800, { q: 2.2 })],
    rim: [O('triangle', 840, 420, 0.032, 0.58), N(0.024, 0.35, 'bandpass', 3200, { q: 2.5 })],
    shaker: [N(0.075, 0.28, 'bandpass', 6500, { q: 2.0, att: 0.012 })],
    cowbell: [O('square', 540, 540, 0.16, 0.32, { f: 'bandpass', ff: 840, q: 3.5 }), O('square', 800, 800, 0.14, 0.28, { f: 'bandpass', ff: 840, q: 3.5 })],
    conga: [O('sine', 310, 195, 0.18, 0.65), N(0.02, 0.22, 'bandpass', 1400, { q: 1.8 })],
    timpani: [O('sine', 135, 88, 0.58, 0.75), O('triangle', 202, 132, 0.32, 0.22)],
    sub808: [O('sine', 110, 36, 0.72, 0.85), O('triangle', 74, 36, 0.35, 0.22)],
    zap: [O('sawtooth', 1600, 110, 0.14, 0.42, { f: 'lowpass', ff: 3400 })]
  };
  const srcBus = bus || { eq: { low: 1, mid: 0, high: 1 }, drive: 0.15, comp: 2.5 };
  const outBus = Object.assign({}, srcBus);
  if (srcBus.eq) {
    delete outBus.eq;
    for (const band of ['low', 'mid', 'high']) if (srcBus.eq[band]) outBus[band] = srcBus.eq[band];
  }
  // Generator drive is a fraction; the renderer expects a saturation multiplier above 1.
  if (srcBus.drive > 0 && srcBus.drive <= 1) outBus.drive = Number((1 + srcBus.drive * 2).toFixed(2));
  return { id, name, category, genre, bus: outBus, vinyl: !!vinyl, chokeGroups: { hihat: ['hat', 'ohat'] }, pieces: Object.assign({}, base, overrides || {}), license: LICENSE };
}
const drumClip = (id, title, bpm, key, mode, lengthBeats, targetSound, pattern) => ({ id, title, category: 'drum-loop', bpm, key, mode, meter: [4, 4], lengthBeats, targetSound, license: LICENSE, notes: pattern.map(([beat, row, vel]) => ({ beat, durBeats: 0.25, note: GM_NOTES[row] || 36, vel: vel || 112, row })) });
const melClip = (id, title, category, bpm, key, mode, lengthBeats, targetSound, notes) => ({ id, title, category, bpm, key, mode, meter: [4, 4], lengthBeats, targetSound, license: LICENSE, notes: notes.map(([beat, note, durBeats, vel]) => ({ beat, durBeats, note, vel: vel || 100 })) });
function chordClip(id, title, bpm, key, mode, lengthBeats, targetSound, chords) { const notes = []; for (const [beat, durBeats, mids, vel] of chords) for (const m of mids) notes.push({ beat, durBeats, note: m, vel: vel || 92 }); return { id, title, category: 'chords', bpm, key, mode, meter: [4, 4], lengthBeats, targetSound, license: LICENSE, notes }; }
function buildKitJson(spec) {
  const sounds = [];
  for (const inst of spec.instruments) sounds.push(inst);
  for (const dk of spec.drumKits) for (const piece of PIECES) if (dk.pieces[piece]) sounds.push({ id: dk.id + '-' + piece, name: dk.name + ' — ' + piece, kind: 'drum', type: 'synth', drumKitId: dk.id, drumKitName: dk.name, pad: piece, note: GM_NOTES[piece], chokeGroup: (piece === 'hat' || piece === 'ohat') ? 'hihat' : undefined, gain: 0, pan: 0, recipe: dk.pieces[piece], license: LICENSE });
  return { schemaVersion: '1.0.0', id: spec.id, version: '1.0.1', release: RELEASE_NUM, releaseName: RELEASE_NAME, title: spec.title, name: spec.title, category: spec.category, description: spec.description, defaultKey: spec.defaultKey, defaultTempo: spec.defaultTempo, license: LICENSE, sounds, instruments: spec.instruments, drumKits: spec.drumKits, clips: spec.clips };
}
const KIT_SPECS = [
  {
    id: 'trap', title: 'Trap', category: 'Hip-Hop & Trap',
    description: 'Hard-hitting 808s, dark bells, leads, pads, 5 studio trap drum kits, and 28 royalty-free MIDI loops & progressions.',
    defaultKey: 'Cm', defaultTempo: 140, tags: ['trap', '808', 'hip-hop', 'drill', 'dark'],
    instruments: [
      makeInst('trap-sub-808', 'Trap Sub 808', 'bass', 'bass', [['sine', 0, 0.9], ['triangle', -1200, 0.25]], 0.004, 0.45, 0.65, 0.48, 280),
      makeInst('trap-punch-808', 'Trap Punch 808', 'bass', 'bass', [['sine', 0, 0.85], ['sawtooth', 0, 0.22]], 0.002, 0.26, 0.55, 0.34, 420),
      makeInst('trap-distorted-808', 'Trap Distorted 808', 'bass', 'bass', [['sawtooth', 0, 0.52], ['square', -1200, 0.38], ['sine', 0, 0.5]], 0.003, 0.32, 0.6, 0.36, 760),
      makeInst('trap-drill-glide-808', 'Trap Drill Glide 808', 'bass', 'bass', [['sine', 0, 0.82], ['triangle', 700, 0.26], ['sawtooth', 0, 0.18]], 0.008, 0.38, 0.72, 0.45, 520),
      makeInst('trap-dark-piano', 'Trap Dark Piano', 'keys', 'keys', [['triangle', 0, 0.65], ['sawtooth', 4, 0.22], ['sine', 1200, 0.18]], 0.006, 0.52, 0.22, 0.65, 1650),
      makeInst('trap-haunted-bell', 'Trap Haunted Bell', 'bells', 'bells', [['sine', 0, 0.6], ['triangle', 1200, 0.42], ['sine', 2400, 0.24]], 0.004, 0.78, 0.14, 0.95, 4200, 0.08),
      makeInst('trap-ice-pluck', 'Trap Ice Pluck', 'guitar', 'guitar', [['sawtooth', -5, 0.45], ['triangle', 1200, 0.35]], 0.003, 0.24, 0.08, 0.28, 2900),
      makeInst('trap-flute-lead', 'Trap Flute Lead', 'winds', 'winds', [['sine', 0, 0.68], ['triangle', 1200, 0.22]], 0.045, 0.18, 0.72, 0.24, 2400, 0.22),
      makeInst('trap-brass-hit', 'Trap Brass Hit', 'winds', 'winds', [['sawtooth', -7, 0.48], ['sawtooth', 7, 0.48], ['square', -1200, 0.25]], 0.018, 0.28, 0.58, 0.26, 2100),
      makeInst('trap-night-pad', 'Trap Night Pad', 'synth', 'synth', [['sawtooth', -9, 0.38], ['triangle', 9, 0.42], ['sine', -1200, 0.35]], 0.32, 0.55, 0.76, 0.85, 1150, 0.12),
      makeInst('trap-choir-atmo', 'Trap Choir Atmosphere', 'synth', 'synth', [['sine', -6, 0.46], ['triangle', 6, 0.42], ['sine', 1200, 0.22]], 0.28, 0.48, 0.78, 0.92, 1450, 0.18),
      makeInst('trap-acid-lead', 'Trap Acid Lead', 'synth', 'synth', [['sawtooth', 0, 0.55], ['square', 5, 0.32]], 0.008, 0.22, 0.52, 0.22, 3200, 0.1),
      makeInst('trap-harp-pluck', 'Trap Harp Pluck', 'guitar', 'guitar', [['triangle', 0, 0.68], ['sine', 1200, 0.3]], 0.004, 0.46, 0.1, 0.54, 3400),
      makeInst('trap-string-stacc', 'Trap String Staccato', 'strings', 'strings', [['sawtooth', -8, 0.42], ['sawtooth', 8, 0.42]], 0.014, 0.22, 0.28, 0.24, 2600),
      makeInst('trap-velvet-keys', 'Trap Velvet Keys', 'keys', 'keys', [['sine', 0, 0.66], ['triangle', 3, 0.34]], 0.012, 0.42, 0.48, 0.52, 1950, 0.06)
    ],
    drumKits: [
      makeDrumKit('trap-atl-midnight', 'Trap: ATL Midnight', 'hiphop', 'Trap', { eq: { low: 4, mid: -1, high: 2 }, drive: 0.28, comp: 3.6, room: { type: 'room', time: 0.32, mix: 0.08 } }, false, { kick: [O('sine', 160, 40, 0.28, 0.92), N(0.014, 0.25, 'highpass', 2200)], snare: [O('triangle', 240, 145, 0.1, 0.52), N(0.15, 0.72, 'bandpass', 2900, { q: 1.5 })], hat: [M(360, 0.042, 0.34, { ff: 9200 }), N(0.038, 0.38, 'highpass', 9600)], sub808: [O('sine', 115, 34, 0.85, 0.9), O('triangle', 68, 34, 0.42, 0.28)] }),
      makeDrumKit('trap-dark-drill', 'Trap: Dark Drill', 'hiphop', 'Drill', { eq: { low: 5, mid: 0, high: 3 }, drive: 0.36, comp: 4.0 }, false, { kick: [O('sine', 180, 44, 0.22, 0.92), O('triangle', 120, 48, 0.09, 0.38)], snare: [O('triangle', 270, 165, 0.09, 0.48), N(0.14, 0.76, 'highpass', 3600)], rim: [O('triangle', 980, 490, 0.028, 0.68), N(0.022, 0.42, 'bandpass', 3800, { q: 2.8 })], sub808: [O('sine', 130, 38, 0.92, 0.92), O('sawtooth', 76, 38, 0.38, 0.22, { f: 'lowpass', ff: 340 })] }),
      makeDrumKit('trap-neon-808', 'Trap: Neon 808', 'hiphop', 'Modern Trap', { eq: { low: 3, mid: 1, high: 3 }, drive: 0.22, comp: 3.2, room: { type: 'plate', time: 0.45, mix: 0.1 } }, false, { kick: [O('sine', 148, 36, 0.34, 0.9)], clap: [N(0.022, 0.62, 'bandpass', 1900, { q: 1.8 }), N(0.026, 0.54, 'bandpass', 2100, { delay: 0.01, q: 1.6 }), N(0.17, 0.48, 'bandpass', 1750, { delay: 0.02, q: 1.2 })], hat: [M(390, 0.048, 0.3, { ff: 8600 }), N(0.045, 0.36, 'highpass', 8800)] }),
      makeDrumKit('trap-phonk-grit', 'Trap: Phonk Grit', 'hiphop', 'Phonk Trap', { eq: { low: 4, mid: 2, high: 1 }, drive: 0.48, comp: 4.2 }, true, { cowbell: [O('square', 560, 560, 0.22, 0.46, { f: 'bandpass', ff: 880, q: 4.0 }), O('square', 845, 845, 0.19, 0.4, { f: 'bandpass', ff: 880, q: 4.0 })], kick: [O('sine', 170, 42, 0.25, 0.92), O('sawtooth', 90, 42, 0.12, 0.26, { f: 'lowpass', ff: 280 })], snare: [O('triangle', 205, 118, 0.13, 0.58), N(0.17, 0.68, 'bandpass', 2100, { q: 1.3 })] }),
      makeDrumKit('trap-melodic-bounce', 'Trap: Melodic Bounce', 'hiphop', 'Melodic Trap', { eq: { low: 3, mid: 0, high: 2 }, drive: 0.18, comp: 3.0, room: { type: 'room', time: 0.4, mix: 0.11 } }, false, { kick: [O('sine', 150, 43, 0.24, 0.88), N(0.012, 0.18, 'highpass', 2400)], snare: [O('triangle', 250, 150, 0.11, 0.5), N(0.16, 0.65, 'bandpass', 3100, { q: 1.4 })], ohat: [M(350, 0.28, 0.32, { ff: 8200 }), N(0.26, 0.3, 'highpass', 8400)] })
    ],
    clips: [
      drumClip('trap-drum-01', 'Midnight Hi-Hat Roll', 140, 'C', 'minor', 8, 'Trap: ATL Midnight', [[0,'kick',122],[0,'hat',95],[0.5,'hat',85],[1,'hat',95],[1.25,'hat',75],[1.5,'hat',90],[1.75,'hat',80],[2,'snare',118],[2,'clap',105],[2.5,'hat',90],[3,'hat',95],[3.5,'kick',115],[4,'hat',95],[4.5,'hat',85],[5,'kick',120],[5.5,'hat',90],[6,'snare',118],[6,'clap',108],[6.5,'hat',92],[6.75,'hat',78],[7,'hat',96],[7.25,'hat',82],[7.5,'ohat',100]]),
      drumClip('trap-drum-02', 'Drill Slide Pocket', 140, 'C', 'minor', 8, 'Trap: Dark Drill', [[0,'kick',124],[0,'hat',92],[0.75,'hat',86],[1.5,'hat',95],[2,'snare',116],[2.25,'hat',82],[3,'snare',120],[3.5,'hat',90],[4,'kick',122],[4.75,'hat',88],[5.5,'kick',114],[6,'hat',94],[6.5,'rim',108],[7,'snare',120],[7.5,'ohat',98]]),
      drumClip('trap-drum-03', 'Half-Time Heavy 808', 140, 'C', 'minor', 8, 'Trap: Neon 808', [[0,'kick',125],[0,'sub808',118],[0.5,'hat',88],[1,'hat',94],[1.5,'hat',84],[2,'clap',118],[2,'hat',92],[2.5,'hat',86],[3,'kick',116],[3.5,'hat',90],[4,'hat',92],[4.5,'kick',118],[5,'hat',94],[5.5,'ohat',98],[6,'clap',120],[6,'snare',112],[6.5,'hat',88],[7,'hat',92],[7.5,'rim',102]]),
      drumClip('trap-drum-04', 'Phonk Cowbell Bounce', 140, 'C', 'minor', 8, 'Trap: Phonk Grit', [[0,'kick',124],[0,'cowbell',110],[0.5,'hat',86],[1,'cowbell',105],[1.5,'hat',90],[2,'snare',118],[2.5,'cowbell',108],[3,'kick',116],[3.5,'hat',88],[4,'kick',122],[4,'cowbell',112],[4.5,'hat',86],[5,'cowbell',104],[5.5,'kick',112],[6,'snare',120],[6.5,'cowbell',108],[7,'hat',94],[7.5,'ohat',96]]),
      drumClip('trap-drum-05', 'Triplet Hat Rush', 140, 'C', 'minor', 8, 'Trap: ATL Midnight', [[0,'kick',122],[0,'hat',96],[0.5,'hat',86],[1,'hat',92],[1.5,'hat',86],[2,'snare',118],[2.5,'hat',92],[2.75,'hat',82],[3,'hat',95],[3.25,'hat',80],[3.5,'kick',118],[4,'hat',96],[4.5,'hat',86],[5,'kick',116],[5.5,'hat',90],[6,'snare',120],[6.5,'hat',90],[7,'hat',94],[7.25,'hat',80],[7.5,'hat',92],[7.75,'hat',84]]),
      drumClip('trap-drum-06', 'Sparse Club Knock', 140, 'C', 'minor', 8, 'Trap: Melodic Bounce', [[0,'kick',124],[0,'crash',92],[1,'hat',90],[2,'clap',118],[3,'hat',90],[3.5,'ohat',96],[4,'kick',120],[5,'hat',90],[5.5,'kick',112],[6,'clap',120],[7,'hat',92],[7.5,'rim',104]]),
      drumClip('trap-drum-07', 'Double-Time Build', 140, 'C', 'minor', 8, 'Trap: Neon 808', [[0,'kick',120],[0.5,'hat',88],[1,'kick',116],[1.5,'hat',88],[2,'snare',116],[2.5,'hat',90],[3,'snare',112],[3.5,'hat',92],[4,'kick',122],[4.5,'snare',108],[5,'kick',118],[5.5,'snare',112],[6,'snare',118],[6.5,'snare',116],[7,'snare',120],[7.5,'clap',122]]),
      drumClip('trap-drum-08', 'Dark Rim & Shaker', 140, 'C', 'minor', 8, 'Trap: Melodic Bounce', [[0,'kick',120],[0,'shaker',86],[1,'rim',102],[1.5,'shaker',82],[2,'clap',116],[2.5,'shaker',86],[3,'kick',114],[3.5,'shaker',84],[4,'shaker',88],[4.5,'kick',118],[5,'rim',104],[5.5,'shaker',84],[6,'clap',118],[6.5,'shaker',86],[7,'ohat',94],[7.5,'rim',100]]),
      melClip('trap-bass-01', '808 Bounce C Minor', 'bass', 140, 'C', 'minor', 8, 'Trap Sub 808', [[0,36,1.5,118],[2.5,36,1.0,112],[3.5,39,0.5,108],[4,41,1.5,116],[6.5,43,1.0,114],[7.5,39,0.5,106]]),
      melClip('trap-bass-02', 'Dark Half-Step 808', 'bass', 140, 'C', 'minor', 8, 'Trap Punch 808', [[0,36,2.0,120],[3,36,1.0,112],[4,37,2.0,118],[6.5,36,1.5,114]]),
      melClip('trap-bass-03', 'Drill Octave Slide', 'bass', 140, 'C', 'minor', 8, 'Trap Drill Glide 808', [[0,36,1.25,118],[1.5,48,0.5,112],[2.5,36,1.0,114],[4,43,1.25,116],[5.5,55,0.5,110],[6.5,44,1.25,114]]),
      melClip('trap-bass-04', 'Grit Sub Stomp', 'bass', 140, 'C', 'minor', 8, 'Trap Distorted 808', [[0,36,1.0,120],[1.5,36,0.75,114],[3,39,1.0,116],[4,41,1.0,118],[5.5,41,0.75,112],[7,43,1.0,116]]),
      melClip('trap-bass-05', 'Melodic i-VI-VII 808', 'bass', 140, 'C', 'minor', 8, 'Trap Sub 808', [[0,36,2.0,116],[2,36,1.5,110],[4,32,2.0,116],[6,34,2.0,116]]),
      melClip('trap-bass-06', 'Syncopated Club 808', 'bass', 140, 'C', 'minor', 8, 'Trap Punch 808', [[0,36,1.0,120],[1.5,43,0.75,110],[2.5,39,1.0,114],[4,36,1.0,118],[5.5,41,0.75,112],[6.5,39,1.25,114]]),
      melClip('trap-mel-01', 'Haunted Bell Motif', 'melody', 140, 'C', 'minor', 8, 'Trap Haunted Bell', [[0,72,0.5,102],[0.5,75,0.5,96],[1,79,1.0,104],[2,75,0.5,94],[2.5,74,0.5,92],[3,72,1.0,98],[4,72,0.5,102],[4.5,75,0.5,96],[5,80,1.0,106],[6,79,1.0,100],[7,74,1.0,94]]),
      melClip('trap-mel-02', 'Midnight Flute Hook', 'melody', 140, 'C', 'minor', 8, 'Trap Flute Lead', [[0,72,1.0,98],[1.5,75,0.5,92],[2,79,1.5,104],[3.5,77,0.5,94],[4,75,1.5,100],[6,74,1.0,96],[7,72,1.0,98]]),
      melClip('trap-mel-03', 'Ice Pluck Arp', 'melody', 140, 'C', 'minor', 8, 'Trap Ice Pluck', [[0,60,0.5,96],[0.5,63,0.5,92],[1,67,0.5,98],[1.5,72,0.5,102],[2,67,0.5,94],[2.5,63,0.5,90],[3,67,1.0,96],[4,68,0.5,98],[4.5,72,0.5,94],[5,75,0.5,102],[5.5,79,0.5,104],[6,75,1.0,96],[7,74,1.0,92]]),
      melClip('trap-mel-04', 'Dark Piano Top Line', 'melody', 140, 'C', 'minor', 8, 'Trap Dark Piano', [[0,72,1.5,100],[1.5,74,0.5,92],[2,75,1.5,102],[3.5,74,0.5,90],[4,72,1.0,98],[5,67,1.0,94],[6,68,1.0,96],[7,67,1.0,94]]),
      melClip('trap-mel-05', 'Harp Counterline', 'melody', 140, 'C', 'minor', 8, 'Trap Harp Pluck', [[0,67,0.5,94],[1,72,0.5,98],[1.5,75,0.5,96],[2.5,74,0.5,92],[3,72,1.0,96],[4,68,0.5,94],[5,72,0.5,98],[5.5,77,0.5,100],[6.5,75,0.5,94],[7,74,1.0,92]]),
      melClip('trap-mel-06', 'Acid Lead Riff', 'melody', 140, 'C', 'minor', 8, 'Trap Acid Lead', [[0,60,0.75,104],[0.75,63,0.75,100],[1.5,67,0.5,106],[2.5,66,0.5,98],[3,67,1.0,104],[4,72,1.0,108],[5.5,70,0.5,98],[6,67,1.0,102],[7,63,1.0,96]]),
      chordClip('trap-chd-01', 'i - VI - III - VII (Dark Anthem)', 140, 'C', 'minor', 8, 'Trap Dark Piano', [[0,2,[48,51,55],94],[2,2,[44,48,51],92],[4,2,[51,55,58],94],[6,2,[46,50,53],92]]),
      chordClip('trap-chd-02', 'i - v - VI - v (Midnight)', 140, 'C', 'minor', 8, 'Trap Night Pad', [[0,2,[48,51,55,60],90],[2,2,[43,46,50,55],88],[4,2,[44,48,51,56],90],[6,2,[43,46,50,55],88]]),
      chordClip('trap-chd-03', 'i - bII (Phrygian Tension)', 140, 'C', 'minor', 8, 'Trap Brass Hit', [[0,4,[48,51,55],98],[4,4,[49,53,56],98]]),
      chordClip('trap-chd-04', 'i - iv - VI - V', 140, 'C', 'minor', 8, 'Trap Velvet Keys', [[0,2,[48,51,55],92],[2,2,[53,56,60],92],[4,2,[44,48,51],90],[6,2,[43,47,50],94]]),
      chordClip('trap-chd-05', 'i7 - VI7 - iv7 - V7', 140, 'C', 'minor', 8, 'Trap Choir Atmosphere', [[0,2,[48,51,55,58],88],[2,2,[44,48,51,55],88],[4,2,[41,44,48,51],88],[6,2,[43,47,50,53],90]]),
      chordClip('trap-chd-06', 'i - VII - VI - VII', 140, 'C', 'minor', 8, 'Trap String Staccato', [[0,2,[48,51,55],96],[2,2,[46,50,53],94],[4,2,[44,48,51],94],[6,2,[46,50,53],96]]),
      chordClip('trap-chd-07', 'i - III - iv - VI', 140, 'C', 'minor', 8, 'Trap Dark Piano', [[0,2,[48,51,55],92],[2,2,[51,55,58],92],[4,2,[53,56,60],92],[6,2,[44,48,51],90]]),
      chordClip('trap-chd-08', 'Suspended Dark Drone', 140, 'C', 'minor', 8, 'Trap Night Pad', [[0,4,[48,53,55,60],88],[4,4,[48,50,55,58],88]])
    ]
  },
  {
    id: 'lofi', title: 'Lo-fi', category: 'Lo-Fi & Chill',
    description: 'Dusty electric pianos, warm tape basses, mellow jazz guitar, vinyl pads, 5 lo-fi drum kits, and 28 chill MIDI clips.',
    defaultKey: 'F', defaultTempo: 82, tags: ['lofi', 'chill', 'study', 'jazz', 'vinyl'],
    instruments: [
      makeInst('lofi-dusty-rhodes', 'Lo-Fi Dusty Rhodes', 'keys', 'keys', [['sine', 0, 0.72], ['triangle', 1200, 0.22], ['sine', 4, 0.28]], 0.008, 0.65, 0.42, 0.58, 1750, 0.14),
      makeInst('lofi-tape-piano', 'Lo-Fi Tape Piano', 'keys', 'keys', [['triangle', -4, 0.62], ['sine', 4, 0.45]], 0.012, 0.55, 0.26, 0.62, 1380, 0.18),
      makeInst('lofi-wurlitzer-warm', 'Lo-Fi Wurlitzer Warm', 'keys', 'keys', [['triangle', 0, 0.58], ['square', 1200, 0.14], ['sine', 0, 0.42]], 0.006, 0.48, 0.36, 0.42, 1920, 0.2),
      makeInst('lofi-sub-tape-bass', 'Lo-Fi Sub Tape Bass', 'bass', 'bass', [['sine', 0, 0.88], ['triangle', 0, 0.28]], 0.01, 0.36, 0.7, 0.32, 340),
      makeInst('lofi-upright-jazz-bass', 'Lo-Fi Upright Jazz Bass', 'bass', 'bass', [['triangle', 0, 0.74], ['sine', -1200, 0.36]], 0.012, 0.32, 0.35, 0.28, 480),
      makeInst('lofi-mellow-fretless', 'Lo-Fi Mellow Fretless Bass', 'bass', 'bass', [['sine', -3, 0.65], ['triangle', 3, 0.45]], 0.018, 0.38, 0.62, 0.36, 620, 0.12),
      makeInst('lofi-jazz-hollow-gtr', 'Lo-Fi Jazz Hollow Guitar', 'guitar', 'guitar', [['triangle', 0, 0.68], ['sine', 1200, 0.2], ['sawtooth', 0, 0.14]], 0.008, 0.44, 0.24, 0.38, 1520, 0.08),
      makeInst('lofi-nylon-pluck', 'Lo-Fi Nylon Pluck', 'guitar', 'guitar', [['triangle', 0, 0.7], ['sine', 700, 0.22]], 0.005, 0.38, 0.14, 0.36, 1850),
      makeInst('lofi-vinyl-pad', 'Lo-Fi Vinyl Pad', 'synth', 'synth', [['triangle', -8, 0.44], ['sine', 8, 0.48], ['sawtooth', 0, 0.16]], 0.38, 0.6, 0.78, 0.92, 980, 0.16),
      makeInst('lofi-rain-cloud-pad', 'Lo-Fi Rain Cloud Pad', 'synth', 'synth', [['sine', -5, 0.5], ['triangle', 5, 0.42], ['sine', 1200, 0.18]], 0.45, 0.65, 0.8, 1.05, 1120, 0.2),
      makeInst('lofi-soft-sine-lead', 'Lo-Fi Soft Sine Lead', 'synth', 'synth', [['sine', 0, 0.78], ['triangle', 5, 0.24]], 0.03, 0.25, 0.72, 0.34, 1800, 0.24),
      makeInst('lofi-muted-trumpet', 'Lo-Fi Muted Trumpet', 'winds', 'winds', [['sawtooth', 0, 0.36], ['triangle', 0, 0.52]], 0.038, 0.22, 0.68, 0.25, 1480, 0.22),
      makeInst('lofi-warm-strings', 'Lo-Fi Warm Strings', 'strings', 'strings', [['sawtooth', -7, 0.34], ['triangle', 7, 0.48]], 0.26, 0.45, 0.76, 0.72, 1320, 0.14),
      makeInst('lofi-kalimba-sparkle', 'Lo-Fi Kalimba Sparkle', 'bells', 'bells', [['sine', 0, 0.72], ['triangle', 1900, 0.25]], 0.004, 0.42, 0.08, 0.48, 2800),
      makeInst('lofi-vibraphone-chill', 'Lo-Fi Vibraphone Chill', 'bells', 'bells', [['sine', 0, 0.74], ['sine', 1200, 0.28]], 0.006, 0.72, 0.22, 0.82, 2400, 0.3)
    ],
    drumKits: [
      makeDrumKit('lofi-dusty-cassette', 'Lo-Fi: Dusty Cassette', 'hiphop', 'Lo-Fi', { eq: { low: 2, mid: 1, high: -4 }, drive: 0.26, comp: 3.2, bits: 11, room: { type: 'room', time: 0.38, mix: 0.12 } }, true, { kick: [O('sine', 122, 46, 0.22, 0.84), N(0.018, 0.15, 'lowpass', 900)], snare: [O('triangle', 190, 115, 0.12, 0.5), N(0.16, 0.52, 'bandpass', 1700, { q: 1.1 })], hat: [N(0.048, 0.28, 'bandpass', 5800, { q: 1.6 })] }),
      makeDrumKit('lofi-rainy-coffee', 'Lo-Fi: Rainy Coffee Shop', 'hiphop', 'Chillhop', { eq: { low: 1, mid: 0, high: -3 }, drive: 0.18, comp: 2.6, room: { type: 'room', time: 0.5, mix: 0.16 } }, true, { kick: [O('sine', 112, 44, 0.25, 0.8)], rim: [O('triangle', 740, 380, 0.036, 0.56), N(0.025, 0.28, 'bandpass', 2400, { q: 2.0 })], shaker: [N(0.09, 0.26, 'bandpass', 5200, { q: 1.8, att: 0.018 })] }),
      makeDrumKit('lofi-boombap-vinyl', 'Lo-Fi: Boom-Bap Vinyl', 'hiphop', 'Boom-Bap', { eq: { low: 3, mid: 1, high: -2 }, drive: 0.32, comp: 3.6, bits: 12 }, true, { kick: [O('sine', 138, 48, 0.24, 0.9), O('triangle', 88, 44, 0.11, 0.34)], snare: [O('triangle', 215, 130, 0.13, 0.58), N(0.19, 0.64, 'bandpass', 2200, { q: 1.2 })] }),
      makeDrumKit('lofi-midnight-study', 'Lo-Fi: Midnight Study', 'hiphop', 'Study Beats', { eq: { low: 1, mid: -1, high: -5 }, drive: 0.14, comp: 2.4, room: { type: 'room', time: 0.45, mix: 0.14 } }, true, { kick: [O('sine', 105, 42, 0.24, 0.78)], snare: [O('triangle', 175, 108, 0.11, 0.45), N(0.14, 0.46, 'bandpass', 1550, { q: 1.0 })] }),
      makeDrumKit('lofi-warm-mpc', 'Lo-Fi: Warm MPC', 'hiphop', 'Dusty MPC', { eq: { low: 3, mid: 2, high: -3 }, drive: 0.28, comp: 3.4, bits: 12 }, true, { kick: [O('sine', 132, 46, 0.23, 0.88), N(0.015, 0.2, 'bandpass', 1100, { q: 1.2 })], clap: [N(0.028, 0.48, 'bandpass', 1350, { q: 1.4 }), N(0.13, 0.4, 'bandpass', 1250, { delay: 0.016, q: 1.1 })] })
    ],
    clips: [
      drumClip('lofi-drum-01', 'Dusty Swing Pocket', 82, 'F', 'major', 8, 'Lo-Fi: Dusty Cassette', [[0,'kick',114],[0,'hat',82],[0.5,'hat',72],[1,'snare',108],[1.5,'hat',78],[2,'hat',80],[2.5,'kick',106],[3,'snare',110],[3.5,'hat',74],[4,'kick',112],[4.5,'hat',76],[5,'snare',108],[5.5,'hat',74],[6,'kick',104],[6.5,'kick',108],[7,'snare',112],[7.5,'ohat',84]]),
      drumClip('lofi-drum-02', 'Rainy Rim Groove', 82, 'F', 'major', 8, 'Lo-Fi: Rainy Coffee Shop', [[0,'kick',108],[0,'shaker',78],[0.5,'shaker',68],[1,'rim',102],[1.5,'shaker',74],[2,'shaker',76],[2.75,'kick',100],[3,'rim',104],[3.5,'shaker',72],[4,'kick',108],[4.5,'shaker',74],[5,'rim',102],[5.5,'shaker',72],[6.5,'kick',102],[7,'rim',106],[7.5,'shaker',76]]),
      drumClip('lofi-drum-03', 'Boom-Bap Head Nod', 82, 'F', 'major', 8, 'Lo-Fi: Boom-Bap Vinyl', [[0,'kick',118],[0,'hat',86],[0.5,'hat',74],[1,'snare',114],[1.5,'hat',80],[2,'kick',108],[2.5,'hat',78],[3,'snare',116],[3.5,'hat',76],[4,'kick',118],[4.5,'hat',78],[5,'snare',114],[5.75,'kick',104],[6.5,'kick',110],[7,'snare',116],[7.5,'ohat',86]]),
      drumClip('lofi-drum-04', 'Study Brush Pulse', 82, 'F', 'major', 8, 'Lo-Fi: Midnight Study', [[0,'kick',104],[0,'hat',74],[1,'snare',98],[1.5,'hat',70],[2,'hat',74],[2.5,'kick',98],[3,'snare',100],[4,'kick',104],[4.5,'hat',72],[5,'snare',98],[6,'hat',74],[6.5,'kick',100],[7,'snare',102],[7.5,'shaker',72]]),
      drumClip('lofi-drum-05', 'MPC Off-Grid Shuffle', 82, 'F', 'major', 8, 'Lo-Fi: Warm MPC', [[0,'kick',116],[0,'hat',82],[0.75,'hat',74],[1,'clap',106],[1.75,'hat',76],[2.5,'kick',108],[3,'snare',112],[3.75,'hat',74],[4,'kick',114],[4.75,'hat',76],[5,'clap',108],[5.5,'kick',102],[6.5,'kick',108],[7,'snare',114],[7.5,'ohat',82]]),
      drumClip('lofi-drum-06', 'Lazy Half-Time Chill', 82, 'F', 'major', 8, 'Lo-Fi: Dusty Cassette', [[0,'kick',112],[0,'hat',78],[1,'hat',74],[2,'snare',110],[3,'hat',76],[3.5,'kick',104],[4,'hat',78],[5,'kick',106],[6,'snare',110],[7,'hat',76],[7.5,'rim',94]]),
      drumClip('lofi-drum-07', 'Jazz Ride Swing', 82, 'F', 'major', 8, 'Lo-Fi: Rainy Coffee Shop', [[0,'kick',104],[0,'ride',84],[0.75,'ride',72],[1,'rim',100],[1,'ride',82],[2,'ride',84],[2.75,'ride',74],[3,'rim',102],[3,'ride',82],[4,'kick',104],[4,'ride',84],[4.75,'ride',72],[5,'rim',100],[6,'ride',84],[6.5,'kick',98],[7,'rim',104],[7.5,'ride',76]]),
      drumClip('lofi-drum-08', 'Warm Vinyl Fill', 82, 'F', 'major', 8, 'Lo-Fi: Warm MPC', [[0,'kick',114],[0,'hat',80],[1,'snare',110],[2,'hat',78],[2.5,'kick',106],[3,'snare',112],[4,'kick',114],[5,'snare',110],[6,'tom',102],[6.5,'tom',98],[7,'snare',112],[7.5,'clap',106]]),
      melClip('lofi-bass-01', 'Warm Tape Root Walk', 'bass', 82, 'F', 'major', 8, 'Lo-Fi Sub Tape Bass', [[0,41,1.75,104],[2,43,1.75,100],[4,45,1.75,102],[6,48,1.75,104]]),
      melClip('lofi-bass-02', 'Jazz ii-V-I Upright', 'bass', 82, 'F', 'major', 8, 'Lo-Fi Upright Jazz Bass', [[0,43,1.5,102],[1.5,45,0.5,94],[2,48,1.5,104],[3.5,46,0.5,94],[4,41,2.0,106],[6,45,1.0,98],[7,43,1.0,96]]),
      melClip('lofi-bass-03', 'Fretless Pocket', 'bass', 82, 'F', 'major', 8, 'Lo-Fi Mellow Fretless Bass', [[0,41,1.5,102],[2.5,41,1.0,96],[3.5,43,0.5,94],[4,46,1.5,104],[6,48,1.5,102]]),
      melClip('lofi-bass-04', 'Dusty Octave Bounce', 'bass', 82, 'F', 'major', 8, 'Lo-Fi Sub Tape Bass', [[0,41,1.0,106],[1.5,53,0.5,94],[2,43,1.0,102],[3.5,48,0.5,96],[4,45,1.0,104],[5.5,43,0.5,94],[6,41,1.75,104]]),
      melClip('lofi-bass-05', 'Midnight Minor Turn', 'bass', 82, 'F', 'major', 8, 'Lo-Fi Upright Jazz Bass', [[0,38,2.0,104],[2,43,2.0,102],[4,48,2.0,104],[6,41,2.0,106]]),
      melClip('lofi-bass-06', 'Chill Syncopation', 'bass', 82, 'F', 'major', 8, 'Lo-Fi Mellow Fretless Bass', [[0,41,1.25,104],[1.5,45,0.75,96],[2.5,48,1.25,102],[4,46,1.25,102],[5.5,43,0.75,96],[6.5,41,1.25,104]]),
      melClip('lofi-mel-01', 'Rhodes Rainy Motif', 'melody', 82, 'F', 'major', 8, 'Lo-Fi Dusty Rhodes', [[0,69,1.0,92],[1,72,0.5,88],[1.5,74,1.0,94],[2.5,72,0.5,86],[3,69,1.0,90],[4,67,1.5,92],[6,65,1.5,90]]),
      melClip('lofi-mel-02', 'Hollow Guitar Lick', 'melody', 82, 'F', 'major', 8, 'Lo-Fi Jazz Hollow Guitar', [[0,65,0.75,90],[0.75,69,0.75,92],[1.5,72,1.0,96],[3,70,1.0,90],[4,69,1.5,94],[6,67,1.0,88],[7,65,1.0,90]]),
      melClip('lofi-mel-03', 'Kalimba Daydream', 'melody', 82, 'F', 'major', 8, 'Lo-Fi Kalimba Sparkle', [[0,77,0.5,92],[0.5,74,0.5,86],[1,72,0.5,90],[1.5,69,0.5,86],[2,72,1.0,92],[3,74,1.0,90],[4,77,0.5,94],[4.5,76,0.5,88],[5,72,1.0,92],[6.5,69,1.5,88]]),
      melClip('lofi-mel-04', 'Muted Trumpet Solo', 'melody', 82, 'F', 'major', 8, 'Lo-Fi Muted Trumpet', [[0.5,69,1.5,94],[2.5,72,1.0,96],[4,74,1.5,98],[5.5,72,0.5,90],[6,69,1.75,92]]),
      melClip('lofi-mel-05', 'Tape Piano Nostalgia', 'melody', 82, 'F', 'major', 8, 'Lo-Fi Tape Piano', [[0,72,1.5,90],[1.5,70,0.5,84],[2,69,1.5,92],[3.5,67,0.5,84],[4,65,2.0,90],[6,67,1.0,86],[7,69,1.0,88]]),
      melClip('lofi-mel-06', 'Vibraphone Late Night', 'melody', 82, 'F', 'major', 8, 'Lo-Fi Vibraphone Chill', [[0,72,1.0,90],[1.5,76,1.0,92],[3,74,1.0,90],[4,72,1.5,92],[6,69,1.0,88],[7,72,1.0,90]]),
      chordClip('lofi-chd-01', 'Fmaj7 - Dm7 - Gm7 - C9', 82, 'F', 'major', 8, 'Lo-Fi Dusty Rhodes', [[0,2,[53,57,60,64],88],[2,2,[50,53,57,60],86],[4,2,[55,58,62,65],88],[6,2,[48,52,58,62],86]]),
      chordClip('lofi-chd-02', 'Gm7 - C7 - Fmaj7 - Am7', 82, 'F', 'major', 8, 'Lo-Fi Tape Piano', [[0,2,[55,58,62,65],86],[2,2,[48,52,55,58],86],[4,2,[53,57,60,64],88],[6,2,[57,60,64,67],86]]),
      chordClip('lofi-chd-03', 'Bbmaj7 - Am7 - Gm7 - Fmaj7', 82, 'F', 'major', 8, 'Lo-Fi Wurlitzer Warm', [[0,2,[58,62,65,69],88],[2,2,[57,60,64,67],86],[4,2,[55,58,62,65],86],[6,2,[53,57,60,64],88]]),
      chordClip('lofi-chd-04', 'Dm9 - Gm9 (Two-Chord Drift)', 82, 'F', 'major', 8, 'Lo-Fi Vinyl Pad', [[0,4,[50,53,57,60,64],84],[4,4,[55,58,62,65,69],84]]),
      chordClip('lofi-chd-05', 'Fmaj9 - Bbmaj7 - Am7 - C13', 82, 'F', 'major', 8, 'Lo-Fi Dusty Rhodes', [[0,2,[53,57,60,64,67],86],[2,2,[58,62,65,69],86],[4,2,[57,60,64,67],84],[6,2,[48,52,58,69],86]]),
      chordClip('lofi-chd-06', 'Am7 - Dm7 - Gm7 - C7', 82, 'F', 'major', 8, 'Lo-Fi Jazz Hollow Guitar', [[0,2,[57,60,64,67],86],[2,2,[50,53,57,60],86],[4,2,[55,58,62,65],86],[6,2,[48,52,55,58],86]]),
      chordClip('lofi-chd-07', 'Fmaj7 - A7 - Dm7 - Bbmaj7', 82, 'F', 'major', 8, 'Lo-Fi Tape Piano', [[0,2,[53,57,60,64],86],[2,2,[57,61,64,67],86],[4,2,[50,53,57,60],86],[6,2,[58,62,65,69],86]]),
      chordClip('lofi-chd-08', 'Rainy Cloud Voicings', 82, 'F', 'major', 8, 'Lo-Fi Rain Cloud Pad', [[0,4,[53,57,60,64],82],[4,4,[55,58,62,65],82]])
    ]
  },
  {
    id: 'synthwave-80s', title: '80s Synthwave', category: 'Synthwave & Retro',
    description: 'Lush analog polysynths, neon brass, rolling octave basses, gated 80s drums, 5 retro drum kits, and 28 synthwave MIDI clips.',
    defaultKey: 'Am', defaultTempo: 118, tags: ['synthwave', '80s', 'retro', 'outrun', 'analog'],
    instruments: [
      makeInst('sw80-juno-poly', 'Synthwave Juno Polysynth', 'synth', 'synth', [['sawtooth', -8, 0.44], ['sawtooth', 8, 0.44], ['square', -1200, 0.24]], 0.018, 0.36, 0.68, 0.48, 2400, 0.12),
      makeInst('sw80-neon-brass', 'Synthwave Neon Brass', 'winds', 'winds', [['sawtooth', -9, 0.48], ['sawtooth', 9, 0.48], ['triangle', 0, 0.25]], 0.035, 0.3, 0.72, 0.34, 2800, 0.1),
      makeInst('sw80-analog-saw-lead', 'Synthwave Analog Saw Lead', 'synth', 'synth', [['sawtooth', -6, 0.5], ['sawtooth', 6, 0.5]], 0.01, 0.24, 0.74, 0.28, 3600, 0.18),
      makeInst('sw80-outrun-arp', 'Synthwave Outrun Arp Pluck', 'synth', 'synth', [['sawtooth', 0, 0.55], ['square', 1200, 0.22]], 0.004, 0.2, 0.14, 0.22, 3200),
      makeInst('sw80-chorus-pad', 'Synthwave Chorus Pad', 'synth', 'synth', [['sawtooth', -12, 0.36], ['sawtooth', 12, 0.36], ['triangle', 0, 0.4]], 0.35, 0.55, 0.8, 0.92, 1650, 0.16),
      makeInst('sw80-horizon-pad', 'Synthwave Horizon Pad', 'synth', 'synth', [['triangle', -10, 0.45], ['sine', 10, 0.45], ['sawtooth', 1200, 0.18]], 0.42, 0.62, 0.82, 1.05, 1480, 0.14),
      makeInst('sw80-fm-ep', 'Synthwave FM Electric Piano', 'keys', 'keys', [['sine', 0, 0.66], ['sine', 1200, 0.34], ['triangle', 2400, 0.14]], 0.004, 0.62, 0.32, 0.55, 3400, 0.12),
      makeInst('sw80-dx-glass-keys', 'Synthwave DX Glass Keys', 'keys', 'keys', [['sine', 0, 0.6], ['triangle', 1200, 0.38], ['sine', 1900, 0.2]], 0.005, 0.54, 0.26, 0.62, 3800, 0.08),
      makeInst('sw80-rolling-bass', 'Synthwave Rolling Octave Bass', 'bass', 'bass', [['sawtooth', 0, 0.58], ['square', -1200, 0.42]], 0.004, 0.18, 0.48, 0.16, 1250),
      makeInst('sw80-moog-sub', 'Synthwave Moog Sub Bass', 'bass', 'bass', [['sawtooth', -4, 0.48], ['triangle', 4, 0.48], ['sine', -1200, 0.45]], 0.006, 0.28, 0.66, 0.26, 680),
      makeInst('sw80-slap-synth-bass', 'Synthwave Slap Synth Bass', 'bass', 'bass', [['square', 0, 0.46], ['sawtooth', 1200, 0.32], ['sine', 0, 0.4]], 0.003, 0.16, 0.34, 0.18, 2200),
      makeInst('sw80-chorus-guitar', 'Synthwave Chorus Guitar', 'guitar', 'guitar', [['sawtooth', -8, 0.38], ['triangle', 8, 0.48]], 0.006, 0.42, 0.28, 0.42, 2600, 0.14),
      makeInst('sw80-solina-strings', 'Synthwave Solina Strings', 'strings', 'strings', [['sawtooth', -11, 0.38], ['sawtooth', 11, 0.38], ['triangle', 1200, 0.2]], 0.24, 0.42, 0.82, 0.72, 2100, 0.22),
      makeInst('sw80-arcade-bell', 'Synthwave Arcade Bell', 'bells', 'bells', [['square', 0, 0.32], ['sine', 1200, 0.55], ['triangle', 2400, 0.24]], 0.003, 0.46, 0.14, 0.52, 4200),
      makeInst('sw80-keytar-lead', 'Synthwave Retro Keytar Lead', 'synth', 'synth', [['sawtooth', 0, 0.54], ['square', 7, 0.36]], 0.008, 0.2, 0.76, 0.26, 3800, 0.24)
    ],
    drumKits: [
      makeDrumKit('sw80-gated-80s', 'Synthwave: Gated 80s', 'classic', '80s Synthwave', { eq: { low: 3, mid: 1, high: 3 }, drive: 0.24, comp: 3.6, room: { type: 'gated', time: 0.52, mix: 0.26 } }, false, { kick: [O('sine', 152, 44, 0.26, 0.9), N(0.016, 0.26, 'bandpass', 2800, { q: 1.5 })], snare: [O('triangle', 235, 130, 0.14, 0.62), N(0.28, 0.78, 'bandpass', 2200, { q: 0.9 })], tom: [O('sine', 210, 95, 0.36, 0.76), O('triangle', 165, 82, 0.18, 0.3)] }),
      makeDrumKit('sw80-linn-classic', 'Synthwave: Linn Classic', 'classic', '80s Machine', { eq: { low: 2, mid: 2, high: 2 }, drive: 0.2, comp: 3.2, bits: 12, room: { type: 'plate', time: 0.48, mix: 0.18 } }, false, { kick: [O('sine', 142, 48, 0.22, 0.88), N(0.014, 0.24, 'bandpass', 2100, { q: 1.4 })], clap: [N(0.024, 0.6, 'bandpass', 1750, { q: 1.6 }), N(0.024, 0.54, 'bandpass', 1900, { delay: 0.012, q: 1.5 }), N(0.18, 0.5, 'bandpass', 1650, { delay: 0.024, q: 1.0 })] }),
      makeDrumKit('sw80-outrun-909', 'Synthwave: Outrun 909', 'pop', 'Outrun 909', { eq: { low: 4, mid: 0, high: 3 }, drive: 0.28, comp: 3.8, room: { type: 'plate', time: 0.42, mix: 0.14 } }, false, { kick: [O('sine', 172, 44, 0.28, 0.92), N(0.012, 0.3, 'highpass', 2600)], hat: [M(420, 0.052, 0.36, { ff: 8400 }), N(0.05, 0.36, 'highpass', 8800)], ohat: [M(420, 0.38, 0.38, { ff: 7800 }), N(0.36, 0.34, 'highpass', 8000)] }),
      makeDrumKit('sw80-neon-arcade', 'Synthwave: Neon Arcade', 'pop', 'Retro Electronic', { eq: { low: 2, mid: 1, high: 4 }, drive: 0.22, comp: 3.0, bits: 10 }, false, { zap: [O('sawtooth', 2200, 140, 0.18, 0.5, { f: 'lowpass', ff: 4200 })], snare: [O('triangle', 260, 140, 0.12, 0.54), N(0.2, 0.68, 'highpass', 3000)] }),
      makeDrumKit('sw80-vhs-club', 'Synthwave: VHS Club', 'classic', 'Italo / VHS', { eq: { low: 3, mid: 0, high: 1 }, drive: 0.3, comp: 3.4, room: { type: 'gated', time: 0.46, mix: 0.22 } }, true, { kick: [O('sine', 148, 42, 0.25, 0.9)], snare: [O('triangle', 220, 122, 0.15, 0.6), N(0.24, 0.72, 'bandpass', 2000, { q: 1.0 })] })
    ],
    clips: [
      drumClip('sw80-drum-01', 'Outrun Four-on-the-Floor', 118, 'A', 'minor', 8, 'Synthwave: Gated 80s', [[0,'kick',122],[0,'hat',86],[0.5,'hat',82],[1,'kick',118],[1,'snare',120],[1.5,'ohat',94],[2,'kick',122],[2,'hat',86],[2.5,'hat',82],[3,'kick',118],[3,'snare',120],[3.5,'ohat',94],[4,'kick',122],[4.5,'hat',82],[5,'kick',118],[5,'snare',120],[5.5,'ohat',94],[6,'kick',122],[6.5,'hat',82],[7,'kick',118],[7,'snare',120],[7.5,'tom',108]]),
      drumClip('sw80-drum-02', 'Gated Power Beat', 118, 'A', 'minor', 8, 'Synthwave: Gated 80s', [[0,'kick',124],[0,'crash',98],[0.5,'hat',86],[1,'snare',122],[1.5,'hat',86],[2,'kick',120],[2.5,'kick',116],[3,'snare',122],[3.5,'hat',88],[4,'kick',124],[4.5,'hat',86],[5,'snare',122],[5.5,'hat',86],[6,'kick',120],[6.5,'tom',112],[7,'snare',122],[7.5,'tom',114]]),
      drumClip('sw80-drum-03', 'Linn Disco Drive', 118, 'A', 'minor', 8, 'Synthwave: Linn Classic', [[0,'kick',120],[0.5,'ohat',92],[1,'kick',118],[1,'clap',116],[1.5,'ohat',92],[2,'kick',120],[2.5,'ohat',92],[3,'kick',118],[3,'clap',116],[3.5,'ohat',92],[4,'kick',120],[4.5,'ohat',92],[5,'kick',118],[5,'clap',116],[5.5,'ohat',92],[6,'kick',120],[6.5,'ohat',92],[7,'kick',118],[7,'clap',118],[7.5,'cowbell',102]]),
      drumClip('sw80-drum-04', 'Neon 909 Pulse', 118, 'A', 'minor', 8, 'Synthwave: Outrun 909', [[0,'kick',124],[0.5,'hat',88],[1,'kick',120],[1,'snare',116],[1.5,'hat',88],[2,'kick',124],[2.5,'ohat',96],[3,'kick',120],[3,'snare',116],[3.5,'hat',88],[4,'kick',124],[4.5,'hat',88],[5,'kick',120],[5,'snare',116],[5.5,'hat',88],[6,'kick',124],[6.5,'ohat',96],[7,'kick',120],[7,'snare',118],[7.5,'clap',112]]),
      drumClip('sw80-drum-05', 'Arcade Tom Fill', 118, 'A', 'minor', 8, 'Synthwave: Neon Arcade', [[0,'kick',120],[0.5,'hat',84],[1,'snare',118],[2,'kick',118],[2.5,'zap',98],[3,'snare',118],[4,'kick',120],[5,'snare',118],[6,'tom',114],[6.25,'tom',108],[6.5,'tom',114],[7,'tom',116],[7.5,'snare',120]]),
      drumClip('sw80-drum-06', 'VHS Slow Cruiser', 118, 'A', 'minor', 8, 'Synthwave: VHS Club', [[0,'kick',120],[0,'hat',82],[1,'hat',80],[2,'snare',120],[2,'clap',108],[3,'hat',82],[3.5,'kick',114],[4,'hat',82],[5,'kick',116],[6,'snare',120],[7,'hat',84],[7.5,'ohat',92]]),
      drumClip('sw80-drum-07', 'Midnight Highway Ride', 118, 'A', 'minor', 8, 'Synthwave: Linn Classic', [[0,'kick',122],[0,'ride',88],[0.5,'ride',80],[1,'snare',118],[1,'ride',88],[1.5,'ride',80],[2,'kick',120],[2,'ride',88],[2.5,'kick',114],[3,'snare',118],[3,'ride',88],[4,'kick',122],[4,'ride',88],[5,'snare',118],[5,'ride',88],[6,'kick',120],[6.5,'ride',84],[7,'snare',120],[7.5,'crash',96]]),
      drumClip('sw80-drum-08', 'Electro Clap Stomp', 118, 'A', 'minor', 8, 'Synthwave: Outrun 909', [[0,'kick',122],[0.5,'shaker',82],[1,'clap',118],[1.5,'shaker',82],[2,'kick',120],[2.5,'shaker',84],[3,'clap',118],[3.5,'rim',104],[4,'kick',122],[4.5,'shaker',82],[5,'clap',118],[5.5,'kick',112],[6,'kick',120],[6.5,'ohat',94],[7,'clap',120],[7.5,'snare',114]]),
      melClip('sw80-bass-01', 'Rolling 8th-Note Am', 'bass', 118, 'A', 'minor', 8, 'Synthwave Rolling Octave Bass', [[0,45,0.4,114],[0.5,45,0.4,104],[1,45,0.4,112],[1.5,45,0.4,104],[2,41,0.4,114],[2.5,41,0.4,104],[3,41,0.4,112],[3.5,41,0.4,104],[4,48,0.4,114],[4.5,48,0.4,104],[5,48,0.4,112],[5.5,48,0.4,104],[6,43,0.4,114],[6.5,43,0.4,104],[7,43,0.4,112],[7.5,43,0.4,104]]),
      melClip('sw80-bass-02', 'Octave Disco Pump', 'bass', 118, 'A', 'minor', 8, 'Synthwave Rolling Octave Bass', [[0,45,0.4,116],[0.5,57,0.4,106],[1,45,0.4,114],[1.5,57,0.4,106],[2,41,0.4,116],[2.5,53,0.4,106],[3,41,0.4,114],[3.5,53,0.4,106],[4,43,0.4,116],[4.5,55,0.4,106],[5,43,0.4,114],[5.5,55,0.4,106],[6,40,0.4,116],[6.5,52,0.4,106],[7,40,0.4,114],[7.5,52,0.4,106]]),
      melClip('sw80-bass-03', 'Moog Midnight Sub', 'bass', 118, 'A', 'minor', 8, 'Synthwave Moog Sub Bass', [[0,45,2.0,114],[2,41,2.0,112],[4,43,2.0,112],[6,40,2.0,114]]),
      melClip('sw80-bass-04', 'Slap Funk 80s', 'bass', 118, 'A', 'minor', 8, 'Synthwave Slap Synth Bass', [[0,45,0.5,118],[0.75,45,0.5,106],[1.5,57,0.5,112],[2,48,0.75,114],[3,43,0.75,112],[4,41,0.5,116],[4.75,41,0.5,106],[5.5,53,0.5,112],[6,43,1.0,114],[7,40,1.0,114]]),
      melClip('sw80-bass-05', 'Driving Pedaltone', 'bass', 118, 'A', 'minor', 8, 'Synthwave Rolling Octave Bass', [[0,45,0.4,114],[0.5,45,0.4,102],[1,45,0.4,110],[1.5,45,0.4,102],[2,45,0.4,114],[2.5,45,0.4,102],[3,45,0.4,110],[3.5,48,0.4,106],[4,41,0.4,114],[4.5,41,0.4,102],[5,41,0.4,110],[5.5,41,0.4,102],[6,43,0.4,114],[6.5,43,0.4,102],[7,45,0.8,116]]),
      melClip('sw80-bass-06', 'Neon Syncopated Pulse', 'bass', 118, 'A', 'minor', 8, 'Synthwave Moog Sub Bass', [[0,45,1.0,116],[1.5,45,0.5,106],[2,48,1.0,114],[3.5,43,0.5,108],[4,41,1.0,116],[5.5,41,0.5,106],[6,43,1.5,114]]),
      melClip('sw80-mel-01', 'Outrun Sunset Lead', 'melody', 118, 'A', 'minor', 8, 'Synthwave Analog Saw Lead', [[0,69,1.0,104],[1,72,0.5,98],[1.5,76,1.5,108],[3,74,1.0,100],[4,72,1.0,102],[5,71,1.0,98],[6,69,2.0,104]]),
      melClip('sw80-mel-02', 'Neon Arp Sequence', 'melody', 118, 'A', 'minor', 8, 'Synthwave Outrun Arp Pluck', [[0,69,0.5,98],[0.5,72,0.5,94],[1,76,0.5,100],[1.5,81,0.5,104],[2,76,0.5,96],[2.5,72,0.5,92],[3,76,0.5,98],[3.5,72,0.5,92],[4,65,0.5,98],[4.5,69,0.5,94],[5,72,0.5,100],[5.5,77,0.5,104],[6,74,0.5,98],[6.5,71,0.5,94],[7,67,1.0,98]]),
      melClip('sw80-mel-03', 'Keytar Hero Riff', 'melody', 118, 'A', 'minor', 8, 'Synthwave Retro Keytar Lead', [[0,76,0.75,106],[0.75,79,0.75,104],[1.5,81,1.0,110],[2.5,79,0.5,100],[3,76,1.0,104],[4,74,1.0,102],[5,72,1.0,100],[6,74,0.5,102],[6.5,76,1.5,108]]),
      melClip('sw80-mel-04', 'Arcade Bell Counter', 'melody', 118, 'A', 'minor', 8, 'Synthwave Arcade Bell', [[0,81,0.5,96],[1,76,0.5,92],[1.5,79,0.5,96],[2.5,76,0.5,90],[3,72,1.0,94],[4,77,0.5,96],[5,76,0.5,92],[5.5,74,0.5,94],[6.5,71,1.5,92]]),
      melClip('sw80-mel-05', 'FM EP Dreamy Hook', 'melody', 118, 'A', 'minor', 8, 'Synthwave FM Electric Piano', [[0,72,1.5,96],[1.5,74,0.5,90],[2,76,1.5,98],[3.5,74,0.5,90],[4,72,1.5,96],[5.5,71,0.5,90],[6,69,2.0,96]]),
      melClip('sw80-mel-06', 'Chorus Guitar Top', 'melody', 118, 'A', 'minor', 8, 'Synthwave Chorus Guitar', [[0,69,0.5,96],[0.5,76,0.5,94],[1,72,1.0,98],[2,74,0.5,94],[2.5,76,1.5,100],[4,72,1.0,96],[5,71,1.0,94],[6,69,2.0,98]]),
      chordClip('sw80-chd-01', 'Am - F - C - G (Outrun Anthem)', 118, 'A', 'minor', 8, 'Synthwave Juno Polysynth', [[0,2,[57,60,64],94],[2,2,[53,57,60],94],[4,2,[48,52,55,60],94],[6,2,[55,59,62],94]]),
      chordClip('sw80-chd-02', 'Am - G - F - E (Neon Drama)', 118, 'A', 'minor', 8, 'Synthwave Neon Brass', [[0,2,[57,60,64],98],[2,2,[55,59,62],96],[4,2,[53,57,60],96],[6,2,[52,56,59],98]]),
      chordClip('sw80-chd-03', 'F - G - Am - C (Heroic)', 118, 'A', 'minor', 8, 'Synthwave Chorus Pad', [[0,2,[53,57,60],90],[2,2,[55,59,62],90],[4,2,[57,60,64],92],[6,2,[60,64,67],92]]),
      chordClip('sw80-chd-04', 'Am7 - Dm7 - G7 - Cmaj7', 118, 'A', 'minor', 8, 'Synthwave FM Electric Piano', [[0,2,[57,60,64,67],92],[2,2,[50,53,57,60],92],[4,2,[55,59,62,65],92],[6,2,[48,52,55,59],92]]),
      chordClip('sw80-chd-05', 'Am - Em - F - G', 118, 'A', 'minor', 8, 'Synthwave Solina Strings', [[0,2,[57,60,64],90],[2,2,[52,55,59],88],[4,2,[53,57,60],90],[6,2,[55,59,62],92]]),
      chordClip('sw80-chd-06', 'Dm - Am - F - G', 118, 'A', 'minor', 8, 'Synthwave Juno Polysynth', [[0,2,[50,53,57],94],[2,2,[57,60,64],94],[4,2,[53,57,60],94],[6,2,[55,59,62],94]]),
      chordClip('sw80-chd-07', '80s Brass Stabs', 118, 'A', 'minor', 8, 'Synthwave Neon Brass', [[0,0.75,[57,60,64],102],[1.5,0.5,[57,60,64],96],[2,0.75,[53,57,60],102],[4,0.75,[55,59,62],102],[5.5,0.5,[55,59,62],96],[6,1.25,[57,60,64],104]]),
      chordClip('sw80-chd-08', 'Horizon Lush Swells', 118, 'A', 'minor', 8, 'Synthwave Horizon Pad', [[0,4,[57,60,64,67],86],[4,4,[53,57,60,64],86]])
    ]
  },
  {
    id: 'cinematic', title: 'Cinematic', category: 'Cinematic & Film',
    description: 'Orchestral strings, heroic horns, cathedral choir, felt piano, trailer impacts, 5 cinematic percussion kits, and 28 film-score MIDI clips.',
    defaultKey: 'Dm', defaultTempo: 96, tags: ['cinematic', 'orchestral', 'film', 'trailer', 'epic'],
    instruments: [
      makeInst('cin-epic-strings', 'Cinematic Epic Strings', 'strings', 'strings', [['sawtooth', -10, 0.42], ['sawtooth', 10, 0.42], ['triangle', -1200, 0.3]], 0.28, 0.5, 0.82, 0.95, 2200, 0.16),
      makeInst('cin-spiccato-strings', 'Cinematic Spiccato Strings', 'strings', 'strings', [['sawtooth', -6, 0.48], ['sawtooth', 6, 0.48]], 0.012, 0.18, 0.16, 0.2, 2900),
      makeInst('cin-solo-cello', 'Cinematic Solo Cello', 'strings', 'strings', [['sawtooth', 0, 0.52], ['triangle', -1200, 0.34]], 0.14, 0.36, 0.78, 0.52, 1480, 0.24),
      makeInst('cin-french-horns', 'Cinematic French Horn Section', 'winds', 'winds', [['sawtooth', -7, 0.46], ['triangle', 7, 0.48], ['sine', -1200, 0.28]], 0.09, 0.35, 0.76, 0.58, 1650, 0.1),
      makeInst('cin-low-brass-braam', 'Cinematic Low Brass Braam', 'winds', 'winds', [['sawtooth', -9, 0.55], ['square', -1200, 0.38], ['sawtooth', 9, 0.48]], 0.06, 0.55, 0.74, 0.75, 1180),
      makeInst('cin-woodwind-ens', 'Cinematic Woodwind Ensemble', 'winds', 'winds', [['triangle', -5, 0.5], ['sine', 5, 0.5], ['sine', 1200, 0.2]], 0.08, 0.3, 0.74, 0.42, 2100, 0.18),
      makeInst('cin-felt-piano', 'Cinematic Felt Grand Piano', 'keys', 'keys', [['sine', 0, 0.68], ['triangle', 3, 0.36]], 0.014, 0.68, 0.24, 0.85, 1420),
      makeInst('cin-celesta-shimmer', 'Cinematic Celesta Shimmer', 'bells', 'bells', [['sine', 0, 0.66], ['sine', 1200, 0.36], ['triangle', 2400, 0.18]], 0.004, 0.65, 0.12, 0.88, 4400),
      makeInst('cin-orch-harp', 'Cinematic Orchestral Harp', 'guitar', 'guitar', [['triangle', 0, 0.72], ['sine', 1200, 0.28]], 0.005, 0.58, 0.12, 0.72, 3200),
      makeInst('cin-sub-impact', 'Cinematic Sub Impact Bass', 'bass', 'bass', [['sine', 0, 0.92], ['triangle', -1200, 0.32]], 0.008, 0.62, 0.64, 0.78, 260),
      makeInst('cin-pulse-bass', 'Cinematic Pulse Bass', 'bass', 'bass', [['sawtooth', 0, 0.55], ['sine', -1200, 0.48]], 0.006, 0.22, 0.52, 0.22, 920),
      makeInst('cin-cathedral-choir', 'Cinematic Cathedral Choir', 'synth', 'synth', [['sine', -7, 0.48], ['triangle', 7, 0.46], ['sine', 1200, 0.22]], 0.38, 0.6, 0.84, 1.15, 1520, 0.2),
      makeInst('cin-tension-drone', 'Cinematic Tension Drone', 'synth', 'synth', [['sawtooth', -14, 0.38], ['triangle', 14, 0.42], ['sine', -1200, 0.4]], 0.5, 0.7, 0.85, 1.25, 840, 0.12),
      makeInst('cin-horizon-pad', 'Cinematic Horizon Pad', 'synth', 'synth', [['triangle', -8, 0.48], ['sine', 8, 0.48], ['sine', 1200, 0.24]], 0.45, 0.65, 0.84, 1.18, 1380, 0.16),
      makeInst('cin-heroic-lead', 'Cinematic Heroic Lead', 'synth', 'synth', [['sawtooth', -5, 0.48], ['triangle', 5, 0.46]], 0.04, 0.3, 0.78, 0.45, 2800, 0.2)
    ],
    drumKits: [
      makeDrumKit('cin-epic-taiko', 'Cinematic: Epic Taiko', 'world', 'Cinematic Taiko', { eq: { low: 5, mid: 1, high: 0 }, drive: 0.24, comp: 3.4, room: { type: 'hall', time: 1.4, mix: 0.32 } }, false, { kick: [O('sine', 115, 38, 0.46, 0.94), O('triangle', 84, 42, 0.24, 0.42)], tom: [O('sine', 160, 74, 0.44, 0.86), O('triangle', 118, 62, 0.22, 0.36)], timpani: [O('sine', 128, 78, 0.72, 0.88), O('triangle', 192, 118, 0.4, 0.28)] }),
      makeDrumKit('cin-hybrid-trailer', 'Cinematic: Hybrid Trailer', 'world', 'Trailer Hybrid', { eq: { low: 5, mid: 0, high: 3 }, drive: 0.38, comp: 4.0, room: { type: 'hall', time: 1.5, mix: 0.3 } }, false, { kick: [O('sine', 140, 32, 0.52, 0.95), N(0.025, 0.32, 'bandpass', 1800, { q: 1.2 })], snare: [O('triangle', 200, 105, 0.18, 0.65), N(0.32, 0.8, 'bandpass', 2100, { q: 0.9 })], sub808: [O('sine', 92, 28, 1.1, 0.92)] }),
      makeDrumKit('cin-concert-orch', 'Cinematic: Concert Orchestra', 'acoustic', 'Orchestral', { eq: { low: 2, mid: 0, high: 1 }, drive: 0.08, comp: 2.2, room: { type: 'hall', time: 1.6, mix: 0.35 } }, false, { kick: [O('sine', 92, 40, 0.52, 0.86)], snare: [O('triangle', 230, 145, 0.11, 0.48), N(0.16, 0.62, 'highpass', 2600)], crash: [M(390, 1.2, 0.36, { ff: 5400 }), N(1.25, 0.42, 'highpass', 4800)] }),
      makeDrumKit('cin-tension-pulse', 'Cinematic: Tension Pulse', 'world', 'Thriller Score', { eq: { low: 3, mid: 1, high: 2 }, drive: 0.22, comp: 3.0, room: { type: 'hall', time: 1.1, mix: 0.26 } }, false, { rim: [O('triangle', 920, 440, 0.03, 0.64), N(0.02, 0.38, 'bandpass', 3600, { q: 2.6 })], shaker: [N(0.065, 0.32, 'bandpass', 6200, { q: 2.2 })] }),
      makeDrumKit('cin-action-perc', 'Cinematic: Action Percussion', 'world', 'Action Score', { eq: { low: 4, mid: 2, high: 2 }, drive: 0.32, comp: 3.6, room: { type: 'hall', time: 1.2, mix: 0.28 } }, false, { kick: [O('sine', 148, 42, 0.34, 0.92), O('triangle', 105, 48, 0.14, 0.38)], tom: [O('sine', 185, 86, 0.32, 0.82)], conga: [O('sine', 290, 175, 0.2, 0.72), N(0.022, 0.28, 'bandpass', 1500, { q: 1.6 })] })
    ],
    clips: [
      drumClip('cin-drum-01', 'Epic Taiko March', 96, 'D', 'minor', 8, 'Cinematic: Epic Taiko', [[0,'kick',124],[0,'timpani',118],[1,'tom',108],[1.5,'tom',102],[2,'kick',120],[2.5,'tom',106],[3,'snare',114],[3.5,'tom',110],[4,'kick',124],[4,'timpani',118],[5,'tom',108],[5.5,'tom',104],[6,'kick',122],[6.5,'tom',112],[7,'tom',116],[7.5,'crash',104]]),
      drumClip('cin-drum-02', 'Trailer Impact Hits', 96, 'D', 'minor', 8, 'Cinematic: Hybrid Trailer', [[0,'kick',127],[0,'sub808',122],[0,'crash',102],[2,'snare',118],[4,'kick',127],[4,'sub808',122],[6,'snare',120],[7,'tom',114],[7.5,'kick',122]]),
      drumClip('cin-drum-03', 'Thriller Clockwork', 96, 'D', 'minor', 8, 'Cinematic: Tension Pulse', [[0,'kick',114],[0,'rim',98],[0.5,'shaker',82],[1,'rim',102],[1.5,'shaker',80],[2,'kick',112],[2,'rim',98],[2.5,'shaker',82],[3,'rim',104],[3.5,'shaker',84],[4,'kick',116],[4,'rim',98],[4.5,'shaker',82],[5,'rim',102],[5.5,'shaker',80],[6,'kick',114],[6.5,'rim',106],[7,'rim',108],[7.5,'snare',112]]),
      drumClip('cin-drum-04', 'Orchestral Timpani Roll', 96, 'D', 'minor', 8, 'Cinematic: Concert Orchestra', [[0,'timpani',116],[0,'crash',96],[2,'timpani',108],[3,'timpani',110],[4,'timpani',118],[5.5,'timpani',104],[6,'timpani',108],[6.5,'timpani',112],[7,'timpani',116],[7.5,'timpani',120]]),
      drumClip('cin-drum-05', 'Action Chase Ostinato', 96, 'D', 'minor', 8, 'Cinematic: Action Percussion', [[0,'kick',122],[0.5,'conga',98],[1,'tom',112],[1.5,'conga',94],[2,'kick',120],[2.5,'tom',108],[3,'snare',116],[3.5,'conga',98],[4,'kick',122],[4.5,'conga',98],[5,'tom',112],[5.5,'tom',106],[6,'kick',120],[6.5,'tom',114],[7,'snare',118],[7.5,'tom',116]]),
      drumClip('cin-drum-06', 'Snare Military Cadence', 96, 'D', 'minor', 8, 'Cinematic: Concert Orchestra', [[0,'kick',116],[0,'snare',108],[0.5,'snare',96],[1,'snare',110],[2,'kick',116],[2,'snare',108],[2.5,'snare',96],[3,'snare',112],[3.5,'snare',100],[4,'kick',118],[4,'snare',110],[5,'snare',112],[6,'kick',118],[6.5,'snare',104],[7,'snare',114],[7.5,'snare',116]]),
      drumClip('cin-drum-07', 'Deep Sub Swell Pulse', 96, 'D', 'minor', 8, 'Cinematic: Hybrid Trailer', [[0,'sub808',120],[0,'shaker',78],[1,'shaker',76],[2,'kick',114],[2,'shaker',78],[3,'shaker',76],[4,'sub808',122],[4,'shaker',80],[5,'shaker',78],[6,'kick',118],[7,'tom',110],[7.5,'crash',98]]),
      drumClip('cin-drum-08', 'Heroic Battle Finale', 96, 'D', 'minor', 8, 'Cinematic: Epic Taiko', [[0,'kick',126],[0,'crash',106],[1,'snare',116],[1.5,'kick',118],[2,'tom',118],[3,'snare',118],[3.5,'tom',114],[4,'kick',126],[4,'timpani',120],[5,'snare',118],[5.5,'kick',118],[6,'tom',120],[6.5,'tom',118],[7,'snare',122],[7.5,'crash',108]]),
      melClip('cin-bass-01', 'Trailer Pulse Dm', 'bass', 96, 'D', 'minor', 8, 'Cinematic Pulse Bass', [[0,38,0.4,114],[0.5,38,0.4,104],[1,38,0.4,110],[1.5,38,0.4,104],[2,34,0.4,114],[2.5,34,0.4,104],[3,34,0.4,110],[3.5,34,0.4,104],[4,36,0.4,114],[4.5,36,0.4,104],[5,36,0.4,110],[5.5,36,0.4,104],[6,33,0.4,114],[6.5,33,0.4,104],[7,33,0.8,116]]),
      melClip('cin-bass-02', 'Deep Sub Impact Pedals', 'bass', 96, 'D', 'minor', 8, 'Cinematic Sub Impact Bass', [[0,38,4.0,118],[4,34,2.0,116],[6,36,2.0,116]]),
      melClip('cin-bass-03', 'Cello Low Ostinato', 'bass', 96, 'D', 'minor', 8, 'Cinematic Solo Cello', [[0,38,1.0,108],[1,45,0.5,100],[1.5,41,0.5,102],[2,38,1.0,108],[3,43,1.0,104],[4,34,1.0,108],[5,41,0.5,100],[5.5,38,0.5,102],[6,36,2.0,108]]),
      melClip('cin-bass-04', 'Low Brass Braam Hit', 'bass', 96, 'D', 'minor', 8, 'Cinematic Low Brass Braam', [[0,38,3.5,122],[4,34,1.75,118],[6,33,1.75,120]]),
      melClip('cin-bass-05', 'Heroic Ascending Bass', 'bass', 96, 'D', 'minor', 8, 'Cinematic Pulse Bass', [[0,38,2.0,114],[2,41,2.0,114],[4,43,2.0,116],[6,45,2.0,118]]),
      melClip('cin-bass-06', 'Dark Suspense Pedal', 'bass', 96, 'D', 'minor', 8, 'Cinematic Sub Impact Bass', [[0,38,2.0,116],[2,38,1.5,110],[3.5,39,0.5,108],[4,38,2.5,116],[6.5,33,1.5,114]]),
      melClip('cin-mel-01', 'French Horn Hero Theme', 'melody', 96, 'D', 'minor', 8, 'Cinematic French Horn Section', [[0,62,1.5,104],[1.5,65,0.5,98],[2,69,2.0,110],[4,67,1.0,102],[5,65,1.0,100],[6,64,1.0,98],[7,62,1.0,104]]),
      melClip('cin-mel-02', 'Spiccato Action Run', 'melody', 96, 'D', 'minor', 8, 'Cinematic Spiccato Strings', [[0,62,0.5,102],[0.5,65,0.5,98],[1,69,0.5,104],[1.5,65,0.5,96],[2,62,0.5,102],[2.5,65,0.5,98],[3,67,0.5,104],[3.5,65,0.5,96],[4,70,0.5,106],[4.5,69,0.5,100],[5,65,0.5,98],[5.5,69,0.5,102],[6,67,0.5,100],[6.5,64,0.5,96],[7,62,1.0,104]]),
      melClip('cin-mel-03', 'Felt Piano Elegy', 'melody', 96, 'D', 'minor', 8, 'Cinematic Felt Grand Piano', [[0,69,1.5,92],[1.5,67,0.5,86],[2,65,1.5,94],[3.5,64,0.5,86],[4,62,2.0,94],[6,65,1.0,90],[7,64,1.0,88]]),
      melClip('cin-mel-04', 'Celesta Wonder Motif', 'melody', 96, 'D', 'minor', 8, 'Cinematic Celesta Shimmer', [[0,74,0.5,94],[0.5,77,0.5,90],[1,81,1.0,98],[2,79,0.5,92],[2.5,77,0.5,88],[3,76,1.0,92],[4,74,0.5,94],[4.5,77,0.5,90],[5,82,1.0,98],[6,81,2.0,96]]),
      melClip('cin-mel-05', 'Solo Cello Lament', 'melody', 96, 'D', 'minor', 8, 'Cinematic Solo Cello', [[0,50,2.0,102],[2,53,1.5,104],[3.5,52,0.5,96],[4,50,1.5,102],[5.5,48,0.5,96],[6,45,2.0,100]]),
      melClip('cin-mel-06', 'Harp Arpeggio Mist', 'melody', 96, 'D', 'minor', 8, 'Cinematic Orchestral Harp', [[0,62,0.5,92],[0.5,65,0.5,88],[1,69,0.5,94],[1.5,74,0.5,96],[2,69,0.5,90],[2.5,65,0.5,86],[3,69,1.0,92],[4,58,0.5,92],[4.5,62,0.5,88],[5,65,0.5,94],[5.5,70,0.5,96],[6,67,1.0,92],[7,64,1.0,90]]),
      chordClip('cin-chd-01', 'Dm - Bb - F - C (Epic Hero)', 96, 'D', 'minor', 8, 'Cinematic Epic Strings', [[0,2,[50,53,57,62],96],[2,2,[46,50,53,58],96],[4,2,[53,57,60,65],96],[6,2,[48,52,55,60],96]]),
      chordClip('cin-chd-02', 'Dm - C - Bb - A (Dramatic)', 96, 'D', 'minor', 8, 'Cinematic French Horn Section', [[0,2,[50,53,57],98],[2,2,[48,52,55],96],[4,2,[46,50,53],96],[6,2,[45,49,52],98]]),
      chordClip('cin-chd-03', 'Dm - Gm - Bb - A7', 96, 'D', 'minor', 8, 'Cinematic Cathedral Choir', [[0,2,[50,53,57,62],90],[2,2,[55,58,62,67],90],[4,2,[46,50,53,58],90],[6,2,[45,49,52,55],92]]),
      chordClip('cin-chd-04', 'Bb - C - Dm (Rising Triumph)', 96, 'D', 'minor', 8, 'Cinematic Epic Strings', [[0,2,[46,50,53,58],94],[2,2,[48,52,55,60],96],[4,4,[50,53,57,62],100]]),
      chordClip('cin-chd-05', 'Dm - F - Gm - C', 96, 'D', 'minor', 8, 'Cinematic Felt Grand Piano', [[0,2,[50,53,57],90],[2,2,[53,57,60],90],[4,2,[55,58,62],90],[6,2,[48,52,55],90]]),
      chordClip('cin-chd-06', 'Dm9 - Bbmaj7 (Atmospheric)', 96, 'D', 'minor', 8, 'Cinematic Horizon Pad', [[0,4,[50,53,57,60,64],86],[4,4,[46,50,53,57],86]]),
      chordClip('cin-chd-07', 'Suspense Tritone Shift', 96, 'D', 'minor', 8, 'Cinematic Tension Drone', [[0,4,[50,53,57],88],[4,4,[50,56,61],88]]),
      chordClip('cin-chd-08', 'Woodwind Chorale', 96, 'D', 'minor', 8, 'Cinematic Woodwind Ensemble', [[0,2,[50,57,62],90],[2,2,[53,60,65],90],[4,2,[55,62,67],92],[6,2,[52,57,64],92]])
    ]
  },
  {
    id: 'galactic-space', title: 'Galactic Space', category: 'Galactic & Electronic',
    description: 'Signature Trevor Galactic cosmic pads, quantum pulses, warp basses, astral keys, 5 futuristic drum kits, and 28 interstellar MIDI clips.',
    defaultKey: 'Em', defaultTempo: 124, tags: ['galactic', 'space', 'electronic', 'futuristic', 'cosmic'],
    instruments: [
      makeInst('gal-nebula-pad', 'Galactic Nebula Pad', 'synth', 'synth', [['triangle', -12, 0.44], ['sine', 12, 0.46], ['sawtooth', 1200, 0.18]], 0.45, 0.65, 0.84, 1.2, 1650, 0.2),
      makeInst('gal-time-traveler', 'Galactic Time Traveler Drone', 'synth', 'synth', [['sawtooth', -15, 0.36], ['triangle', 15, 0.42], ['sine', -1200, 0.44]], 0.55, 0.72, 0.86, 1.35, 960, 0.14),
      makeInst('gal-starlight-shimmer', 'Galactic Starlight Shimmer', 'synth', 'synth', [['sine', 0, 0.52], ['sine', 1200, 0.36], ['triangle', 2400, 0.22]], 0.28, 0.55, 0.78, 1.05, 3600, 0.24),
      makeInst('gal-quantum-pulse', 'Galactic Quantum Pulse', 'synth', 'synth', [['square', -5, 0.4], ['sawtooth', 5, 0.42]], 0.008, 0.22, 0.46, 0.26, 2800, 0.12),
      makeInst('gal-supernova-lead', 'Galactic Supernova Lead', 'synth', 'synth', [['sawtooth', -7, 0.5], ['sawtooth', 7, 0.5], ['sine', 1200, 0.22]], 0.012, 0.26, 0.76, 0.36, 3800, 0.22),
      makeInst('gal-laser-pluck', 'Galactic Laser Pluck', 'guitar', 'guitar', [['sawtooth', 0, 0.52], ['triangle', 1200, 0.34]], 0.003, 0.2, 0.1, 0.24, 3500),
      makeInst('gal-warp-sub', 'Galactic Warp Sub Bass', 'bass', 'bass', [['sine', 0, 0.9], ['triangle', -1200, 0.3]], 0.006, 0.38, 0.72, 0.42, 320),
      makeInst('gal-orbit-acid', 'Galactic Orbit Acid Bass', 'bass', 'bass', [['sawtooth', 0, 0.6], ['square', 0, 0.3]], 0.004, 0.2, 0.44, 0.18, 1650),
      makeInst('gal-gravity-reese', 'Galactic Gravity Reese Bass', 'bass', 'bass', [['sawtooth', -14, 0.5], ['sawtooth', 14, 0.5], ['sine', -1200, 0.4]], 0.015, 0.35, 0.78, 0.38, 720),
      makeInst('gal-crystal-keys', 'Galactic Crystal Keys', 'keys', 'keys', [['sine', 0, 0.62], ['triangle', 1200, 0.36], ['sine', 1900, 0.2]], 0.005, 0.58, 0.26, 0.68, 3900, 0.1),
      makeInst('gal-astral-ep', 'Galactic Astral Electric Piano', 'keys', 'keys', [['sine', -4, 0.62], ['triangle', 4, 0.38], ['sine', 1200, 0.22]], 0.008, 0.56, 0.42, 0.62, 2400, 0.16),
      makeInst('gal-cosmic-bell', 'Galactic Cosmic Bell', 'bells', 'bells', [['sine', 0, 0.6], ['triangle', 1200, 0.38], ['sine', 2400, 0.26]], 0.004, 0.8, 0.14, 1.05, 4500, 0.16),
      makeInst('gal-zerog-strings', 'Galactic Zero-G Strings', 'strings', 'strings', [['sawtooth', -10, 0.4], ['triangle', 10, 0.46], ['sine', 1200, 0.2]], 0.32, 0.52, 0.82, 0.98, 2100, 0.18),
      makeInst('gal-solar-brass', 'Galactic Solar Brass', 'winds', 'winds', [['sawtooth', -8, 0.48], ['sawtooth', 8, 0.48], ['triangle', -1200, 0.26]], 0.04, 0.32, 0.76, 0.42, 2500, 0.12),
      makeInst('gal-star-choir', 'Galactic Star Choir', 'synth', 'synth', [['sine', -8, 0.48], ['triangle', 8, 0.46], ['sine', 1200, 0.24]], 0.4, 0.62, 0.84, 1.18, 1780, 0.22)
    ],
    drumKits: [
      makeDrumKit('gal-zerog-elec', 'Galactic: Zero-G Electronic', 'pop', 'Futuristic Electronic', { eq: { low: 4, mid: 0, high: 4 }, drive: 0.22, comp: 3.4, room: { type: 'plate', time: 0.65, mix: 0.18 } }, false, { kick: [O('sine', 168, 38, 0.28, 0.92), N(0.012, 0.26, 'highpass', 3000)], snare: [O('triangle', 260, 140, 0.12, 0.54), N(0.18, 0.72, 'highpass', 3400)], zap: [O('sawtooth', 2600, 120, 0.16, 0.48, { f: 'lowpass', ff: 4800 })] }),
      makeDrumKit('gal-pulsar-808', 'Galactic: Pulsar 808', 'hiphop', 'Cosmic 808', { eq: { low: 5, mid: -1, high: 3 }, drive: 0.3, comp: 3.6, room: { type: 'hall', time: 0.8, mix: 0.16 } }, false, { kick: [O('sine', 150, 34, 0.36, 0.94)], sub808: [O('sine', 120, 32, 0.95, 0.92), O('triangle', 64, 32, 0.45, 0.28)] }),
      makeDrumKit('gal-starship-909', 'Galactic: Starship 909', 'classic', 'Space 909', { eq: { low: 4, mid: 1, high: 3 }, drive: 0.26, comp: 3.6, room: { type: 'plate', time: 0.55, mix: 0.14 } }, false, { kick: [O('sine', 176, 44, 0.26, 0.92), N(0.01, 0.28, 'highpass', 2800)], hat: [M(440, 0.05, 0.34, { ff: 9000 }), N(0.046, 0.36, 'highpass', 9200)], ohat: [M(440, 0.36, 0.36, { ff: 8400 }), N(0.34, 0.34, 'highpass', 8600)] }),
      makeDrumKit('gal-nebula-acoustic', 'Galactic: Nebula Acoustic', 'acoustic', 'Space Acoustic', { eq: { low: 2, mid: 1, high: 2 }, drive: 0.12, comp: 2.6, room: { type: 'hall', time: 0.9, mix: 0.22 } }, false, { kick: [O('sine', 128, 48, 0.24, 0.86), N(0.018, 0.22, 'bandpass', 1900, { q: 1.4 })], snare: [O('triangle', 225, 138, 0.13, 0.58), N(0.18, 0.66, 'bandpass', 2600, { q: 1.1 })] }),
      makeDrumKit('gal-supernova-rock', 'Galactic: Supernova Rock', 'acoustic', 'Space Rock', { eq: { low: 4, mid: 2, high: 2 }, drive: 0.32, comp: 3.6, room: { type: 'hall', time: 0.85, mix: 0.2 } }, false, { kick: [O('sine', 148, 46, 0.26, 0.92), N(0.016, 0.28, 'bandpass', 2600, { q: 1.3 })], snare: [O('triangle', 215, 128, 0.15, 0.64), N(0.22, 0.74, 'bandpass', 2300, { q: 1.0 })], crash: [M(430, 1.0, 0.36, { ff: 5800 }), N(1.05, 0.42, 'highpass', 5200)] })
    ],
    clips: [
      drumClip('gal-drum-01', 'Zero-G Four-on-the-Floor', 124, 'E', 'minor', 8, 'Galactic: Zero-G Electronic', [[0,'kick',122],[0.5,'ohat',94],[1,'kick',120],[1,'clap',116],[1.5,'ohat',94],[2,'kick',122],[2.5,'ohat',94],[3,'kick',120],[3,'clap',116],[3.5,'ohat',94],[4,'kick',122],[4.5,'ohat',94],[5,'kick',120],[5,'clap',116],[5.5,'ohat',94],[6,'kick',122],[6.5,'zap',98],[7,'kick',120],[7,'clap',118],[7.5,'ohat',96]]),
      drumClip('gal-drum-02', 'Starship 909 Groove', 124, 'E', 'minor', 8, 'Galactic: Starship 909', [[0,'kick',124],[0,'hat',88],[0.5,'hat',82],[1,'kick',120],[1,'snare',116],[1.5,'hat',86],[2,'kick',124],[2.5,'ohat',94],[3,'kick',120],[3,'snare',116],[3.5,'hat',86],[4,'kick',124],[4.5,'hat',84],[5,'kick',120],[5,'snare',116],[5.5,'hat',86],[6,'kick',124],[6.5,'ohat',94],[7,'kick',120],[7,'snare',118],[7.5,'rim',104]]),
      drumClip('gal-drum-03', 'Pulsar 808 Drift', 124, 'E', 'minor', 8, 'Galactic: Pulsar 808', [[0,'kick',124],[0,'sub808',118],[0.5,'hat',86],[1,'hat',90],[2,'clap',116],[2.5,'hat',86],[3,'kick',114],[3.5,'hat',88],[4,'hat',90],[4.5,'kick',118],[5,'hat',88],[5.5,'ohat',94],[6,'clap',118],[6.5,'hat',86],[7,'zap',96],[7.5,'hat',90]]),
      drumClip('gal-drum-04', 'Supernova Arena Rock', 124, 'E', 'minor', 8, 'Galactic: Supernova Rock', [[0,'kick',124],[0,'crash',100],[0.5,'hat',90],[1,'snare',120],[1.5,'hat',88],[2,'kick',120],[2.5,'kick',116],[3,'snare',120],[3.5,'hat',90],[4,'kick',124],[4.5,'hat',90],[5,'snare',120],[5.5,'hat',88],[6,'kick',120],[6.5,'tom',112],[7,'snare',122],[7.5,'tom',114]]),
      drumClip('gal-drum-05', 'Nebula Live Pocket', 124, 'E', 'minor', 8, 'Galactic: Nebula Acoustic', [[0,'kick',118],[0,'ride',88],[0.5,'ride',80],[1,'snare',114],[1,'ride',86],[2,'kick',116],[2,'ride',88],[2.5,'ride',82],[3,'snare',114],[3.5,'kick',110],[4,'kick',118],[4,'ride',88],[5,'snare',114],[5.5,'ride',82],[6,'kick',116],[6.5,'ride',84],[7,'snare',116],[7.5,'ohat',90]]),
      drumClip('gal-drum-06', 'Quantum Breakbeat', 124, 'E', 'minor', 8, 'Galactic: Zero-G Electronic', [[0,'kick',122],[0,'hat',88],[0.5,'hat',82],[1,'snare',118],[1.5,'hat',84],[2,'hat',86],[2.5,'kick',118],[3,'snare',118],[3.5,'hat',86],[4,'kick',122],[4.5,'hat',84],[5,'snare',118],[5.75,'kick',112],[6.5,'kick',116],[7,'snare',120],[7.5,'zap',98]]),
      drumClip('gal-drum-07', 'Orbit Shaker & Rim', 124, 'E', 'minor', 8, 'Galactic: Nebula Acoustic', [[0,'kick',114],[0,'shaker',84],[0.5,'shaker',78],[1,'rim',104],[1.5,'shaker',80],[2,'kick',114],[2.5,'shaker',82],[3,'rim',106],[3.5,'shaker',80],[4,'kick',114],[4.5,'shaker',82],[5,'rim',104],[5.5,'shaker',80],[6,'kick',114],[6.5,'conga',98],[7,'rim',108],[7.5,'ohat',92]]),
      drumClip('gal-drum-08', 'Warp Speed Build', 124, 'E', 'minor', 8, 'Galactic: Starship 909', [[0,'kick',120],[1,'kick',120],[2,'kick',122],[3,'kick',122],[4,'kick',122],[4.5,'snare',108],[5,'kick',122],[5.5,'snare',112],[6,'snare',116],[6.5,'snare',118],[7,'snare',120],[7.5,'crash',106]]),
      melClip('gal-bass-01', 'Warp Sub Em Glide', 'bass', 124, 'E', 'minor', 8, 'Galactic Warp Sub Bass', [[0,40,2.0,118],[2,43,2.0,114],[4,48,2.0,116],[6,47,2.0,114]]),
      melClip('gal-bass-02', 'Orbit Acid 16ths', 'bass', 124, 'E', 'minor', 8, 'Galactic Orbit Acid Bass', [[0,40,0.4,114],[0.5,40,0.4,104],[1,52,0.4,112],[1.5,40,0.4,104],[2,43,0.4,114],[2.5,43,0.4,104],[3,55,0.4,112],[3.5,43,0.4,104],[4,48,0.4,114],[4.5,48,0.4,104],[5,47,0.4,112],[5.5,45,0.4,106],[6,43,0.4,114],[6.5,42,0.4,106],[7,40,0.8,116]]),
      melClip('gal-bass-03', 'Gravity Reese Swell', 'bass', 124, 'E', 'minor', 8, 'Galactic Gravity Reese Bass', [[0,40,3.5,116],[4,36,2.0,116],[6,38,2.0,116]]),
      melClip('gal-bass-04', 'Cosmic Octave Drive', 'bass', 124, 'E', 'minor', 8, 'Galactic Warp Sub Bass', [[0,40,0.5,116],[0.5,52,0.5,108],[1,40,0.5,114],[1.5,52,0.5,108],[2,36,0.5,116],[2.5,48,0.5,108],[3,36,0.5,114],[3.5,48,0.5,108],[4,38,0.5,116],[4.5,50,0.5,108],[5,38,0.5,114],[5.5,50,0.5,108],[6,43,1.0,116],[7,42,1.0,114]]),
      melClip('gal-bass-05', 'Starlight Syncopation', 'bass', 124, 'E', 'minor', 8, 'Galactic Orbit Acid Bass', [[0,40,0.75,116],[0.75,43,0.75,110],[1.5,47,0.5,112],[2.5,40,1.0,114],[4,48,0.75,116],[4.75,47,0.75,110],[5.5,43,0.5,112],[6.5,42,1.25,114]]),
      melClip('gal-bass-06', 'Deep Space Pedal', 'bass', 124, 'E', 'minor', 8, 'Galactic Gravity Reese Bass', [[0,40,4.0,116],[4,40,2.0,114],[6,43,1.0,112],[7,42,1.0,114]]),
      melClip('gal-mel-01', 'Supernova Anthem Lead', 'melody', 124, 'E', 'minor', 8, 'Galactic Supernova Lead', [[0,76,1.0,104],[1,79,0.5,100],[1.5,83,1.5,108],[3,81,1.0,102],[4,79,1.0,102],[5,78,1.0,98],[6,76,2.0,104]]),
      melClip('gal-mel-02', 'Laser Pluck Constellation', 'melody', 124, 'E', 'minor', 8, 'Galactic Laser Pluck', [[0,64,0.5,98],[0.5,67,0.5,94],[1,71,0.5,100],[1.5,76,0.5,104],[2,71,0.5,96],[2.5,67,0.5,92],[3,71,1.0,98],[4,72,0.5,98],[4.5,76,0.5,96],[5,79,0.5,102],[5.5,83,0.5,104],[6,78,1.0,98],[7,76,1.0,96]]),
      melClip('gal-mel-03', 'Cosmic Bell Signal', 'melody', 124, 'E', 'minor', 8, 'Galactic Cosmic Bell', [[0,76,1.0,96],[1.5,79,0.5,92],[2,83,1.5,100],[4,81,1.0,96],[5,79,1.0,94],[6,78,2.0,96]]),
      melClip('gal-mel-04', 'Crystal Keys Orbit', 'melody', 124, 'E', 'minor', 8, 'Galactic Crystal Keys', [[0,71,0.75,96],[0.75,74,0.75,94],[1.5,76,1.0,100],[3,79,1.0,98],[4,76,1.0,96],[5,74,1.0,94],[6,71,2.0,96]]),
      melClip('gal-mel-05', 'Quantum Pulse Sequence', 'melody', 124, 'E', 'minor', 8, 'Galactic Quantum Pulse', [[0,64,0.5,100],[0.5,71,0.5,96],[1,67,0.5,98],[1.5,74,0.5,102],[2,64,0.5,100],[2.5,71,0.5,96],[3,76,1.0,104],[4,72,0.5,100],[4.5,76,0.5,98],[5,79,0.5,102],[5.5,76,0.5,98],[6,74,1.0,100],[7,71,1.0,98]]),
      melClip('gal-mel-06', 'Astral EP Melody', 'melody', 124, 'E', 'minor', 8, 'Galactic Astral Electric Piano', [[0,76,1.5,94],[1.5,74,0.5,88],[2,71,1.5,96],[3.5,74,0.5,90],[4,76,1.5,96],[5.5,79,0.5,94],[6,78,2.0,94]]),
      chordClip('gal-chd-01', 'Em - C - G - D (Galactic Anthem)', 124, 'E', 'minor', 8, 'Galactic Nebula Pad', [[0,2,[52,55,59,64],92],[2,2,[48,52,55,60],92],[4,2,[55,59,62,67],92],[6,2,[50,54,57,62],92]]),
      chordClip('gal-chd-02', 'Em9 - Cmaj7 - Am9 - B7', 124, 'E', 'minor', 8, 'Galactic Astral Electric Piano', [[0,2,[52,55,59,62,66],90],[2,2,[48,52,55,59],90],[4,2,[57,60,64,67,71],90],[6,2,[47,51,54,57],92]]),
      chordClip('gal-chd-03', 'C - D - Em (Lift-Off)', 124, 'E', 'minor', 8, 'Galactic Solar Brass', [[0,2,[48,52,55,60],96],[2,2,[50,54,57,62],98],[4,4,[52,55,59,64],100]]),
      chordClip('gal-chd-04', 'Em - G - D - A', 124, 'E', 'minor', 8, 'Galactic Zero-G Strings', [[0,2,[52,55,59],92],[2,2,[55,59,62],92],[4,2,[50,54,57],92],[6,2,[57,61,64],94]]),
      chordClip('gal-chd-05', 'Starlight Shimmer Swells', 124, 'E', 'minor', 8, 'Galactic Starlight Shimmer', [[0,4,[52,59,64,67],88],[4,4,[48,55,60,64],88]]),
      chordClip('gal-chd-06', 'Em - Bm - C - D', 124, 'E', 'minor', 8, 'Galactic Star Choir', [[0,2,[52,55,59],90],[2,2,[47,50,54],88],[4,2,[48,52,55],90],[6,2,[50,54,57],92]]),
      chordClip('gal-chd-07', 'Time Traveler Drone Chords', 124, 'E', 'minor', 8, 'Galactic Time Traveler Drone', [[0,4,[52,59,64],88],[4,4,[50,57,62],88]]),
      chordClip('gal-chd-08', 'Quantum Crystal Stabs', 124, 'E', 'minor', 8, 'Galactic Crystal Keys', [[0,0.75,[52,55,59,64],96],[1.5,0.5,[52,55,59,64],90],[2,0.75,[48,52,55,60],96],[4,0.75,[55,59,62,67],96],[5.5,0.5,[55,59,62,67],90],[6,1.25,[50,54,57,62],98]])
    ]
  }
];
const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const manifestKits = [];
const creditLines = [
  '# Spark Sound Credits & License Ledger (SOUND-CREDITS.md)', '',
  'Owner: Spark Instruments & Sound (Totally New Technologies) for Trevor Galactic (Trevor Hanold).',
  'Updated: ' + TODAY + ' (America/Chicago).', '',
  'Every sound and MIDI clip in Spark Sound Kit Library Release 1 is 100% original Web Audio synthesis and original MIDI composition created by Spark Instruments & Sound. Zero third-party or unlicensed audio samples are used.', '',
  'License for all Release 1 sounds and MIDI clips: ' + LICENSE, '',
  'User-imported kits (created via Import Your Own Kit) are stored locally on the user device only, never uploaded, and clearly labeled as the user own sounds.', ''
];
for (const spec of KIT_SPECS) {
  const kitObj = buildKitJson(spec);
  const dir = path.join(KITS_DIR, spec.id);
  fs.mkdirSync(dir, { recursive: true });
  const relPath = spec.id + '/kit.json';
  const fullPath = path.join(KITS_DIR, relPath);
  const jsonStr = JSON.stringify(kitObj, null, 2) + '\n';
  fs.writeFileSync(fullPath, jsonStr, 'utf8');
  const buf = Buffer.from(jsonStr, 'utf8');
  const bytes = buf.length;
  const sha256 = sha256Hex(buf);
  const counts = {
    instruments: kitObj.instruments.length,
    drumKits: kitObj.drumKits.length,
    midiDrums: kitObj.clips.filter(c => c.category === 'drum-loop').length,
    midiBass: kitObj.clips.filter(c => c.category === 'bass').length,
    midiMelodies: kitObj.clips.filter(c => c.category === 'melody').length,
    midiChords: kitObj.clips.filter(c => c.category === 'chords').length
  };
  // Lightweight catalog metadata: lets pickers search kits that are not downloaded.
  const inventory = {
    instruments: kitObj.instruments.map(i => ({ name: i.name, category: i.category, type: i.type })),
    drumKits: kitObj.drumKits.map(d => ({ name: d.name }))
  };
  manifestKits.push({ id: spec.id, version: '1.0.1', release: RELEASE_NUM, releaseName: RELEASE_NAME, title: spec.title, name: spec.title, category: spec.category, description: spec.description, defaultKey: spec.defaultKey, defaultTempo: spec.defaultTempo, path: relPath, files: [{ path: relPath, bytes, sha256 }], totalBytes: bytes, sizeBytes: bytes, license: LICENSE, counts, inventory, tags: spec.tags });
  creditLines.push('## Release 1 Kit: ' + spec.title + ' (kits/' + relPath + ', ' + bytes + ' bytes, sha256 ' + sha256.slice(0, 12) + ')');
  creditLines.push('- Source: Original Web Audio synthesis & original MIDI composition by Spark Instruments & Sound');
  creditLines.push('- License: ' + LICENSE);
  creditLines.push('- Melodic Instruments (' + counts.instruments + '): ' + kitObj.instruments.map(i => i.name).join(', '));
  creditLines.push('- Full Drum Kits (' + counts.drumKits + ', 15 pieces each incl. hi-hat chokeGroup): ' + kitObj.drumKits.map(d => d.name).join(', '));
  creditLines.push('- MIDI Clips (' + kitObj.clips.length + '): ' + counts.midiDrums + ' drum loops, ' + counts.midiBass + ' bass lines, ' + counts.midiMelodies + ' melodies, ' + counts.midiChords + ' chord progressions (default ' + spec.defaultKey + ', ' + spec.defaultTempo + ' BPM)');
  creditLines.push('');
}
const manifest = { schemaVersion: '1.0.0', libraryVersion: '1.0.0', release: RELEASE_NUM, releaseName: RELEASE_NAME, updatedAt: TODAY, releases: [{ id: 'release-1', version: RELEASE_NUM, title: RELEASE_NAME, date: TODAY, status: 'available' }], kits: manifestKits };
fs.writeFileSync(path.join(KITS_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
fs.writeFileSync(path.join(ROOT, 'SOUND-CREDITS.md'), creditLines.join('\n'), 'utf8');
console.log('Generated Release 1 kits:');
for (const k of manifestKits) console.log(' -', k.id.padEnd(16), k.title.padEnd(16), (k.totalBytes + ' B').padStart(8), 'inst:', k.counts.instruments, 'drums:', k.counts.drumKits, 'midi:', k.counts.midiDrums + '/' + k.counts.midiBass + '/' + k.counts.midiMelodies + '/' + k.counts.midiChords, 'sha256:', k.files[0].sha256.slice(0, 12));
