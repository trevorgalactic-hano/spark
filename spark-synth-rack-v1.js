/* =====================================================================
   SPARK SYNTH RACK + ORCHESTRA v1  (spark-synth-rack-v1.js)
   Spark Instruments & Sound, TNT · Dec 23, 2026 · Spark Professional album build.
   UI-FREE CORE: no DOM in this file (views live in spark-synth-rack-ui-v1.js).

   - 4 new synthesizers, each with 8 selectable instruments: Nova Analog (subtractive),
     Prism FM (FM / bell keys), Galaxy Wave (wavetable / additive), Pulsar Bass (bass).
   - The Spark Symphony orchestra: strings, woodwinds, brass, percussion (26 parts),
     original synthesis (oscillators, periodic waves, generated noise).
   - Every instrument is registered as an ordinary Spark voice name (lab.registerInst),
     so it is selectable everywhere Spark voices are chosen (playing-voice list, bank,
     layer instrument selects, MIDI editor voice).
   - Playback rides Spark's own voice door: Golden Engine v1's published Hook B
     (playTone -> galaGoldenV1.hook). Names owned here are routed to this core; every
     other name goes to Golden unchanged. Live notes are gated (note off, sustain
     pedal, pitch bend, mod wheel); song / jam / WAV-render notes are one-shots of the
     scheduled length.
   - Symphony score: MIDI-note parts stored in the project (one reserved track entry,
     role "spark-symphony", which Spark's own engine never schedules), so it saves and
     reloads with the song. Sheet-music view edits the same parts.
   All sounds are original work by Trevor Galactic / Spark team (TNT). No samples.
   ===================================================================== */
(function(){
"use strict";
if(window.galaSparkSynthRack) return;
var VERSION='1.0.0';
var lab=window.galaSparkLab||null, G=window.galaGoldenV1||null, SP=window.galaSparkSoundPro||null;
if(!lab||!G||typeof G.hook!=='function'||typeof lab.registerInst!=='function') return;

var LST={};
var RACK=window.galaSparkSynthRack={ version:VERSION, log:{live:0,sched:0,stolen:0,errors:[],routes:[]} };
function emit(type,detail){ (LST[type]||[]).slice().forEach(function(f){ try{ f(detail); }catch(e){ oops('listener',e); } }); (LST['*']||[]).slice().forEach(function(f){ try{ f(type,detail); }catch(e){} }); }
RACK.on=function(type,fn){ (LST[type]=LST[type]||[]).push(fn); return function(){ var a=LST[type]||[]; var i=a.indexOf(fn); if(i>=0) a.splice(i,1); }; };
function oops(where,e){ RACK.log.errors.push(where+': '+String(e&&e.message||e)); if(RACK.log.errors.length>40) RACK.log.errors.shift(); }
function clamp(v,a,b){ v=+v; if(!isFinite(v)) v=a; return Math.max(a,Math.min(b,v)); }
function hz(m){ var a4=440; try{ a4=(SP&&SP.settings().a4)||440; }catch(e){} return a4*Math.pow(2,(m-69)/12); }
function A(){ try{ return lab.ac(); }catch(e){ return null; } }

/* ---------------------------------------------------------------- SYNTHESIZERS */
/* type: analog | fm | wave | bass
   env: [attack, decay, sustain, release]; fenv: filter envelope amount in octaves; fdec: filter decay s
   analog/bass: oscs [[wave, detuneCents, gain, octaveShift]], cut, q, sub (sine one octave down), noise
   fm: ratio (mod:carrier), index, indexDecay (s, 0 = held), fb (modulator feedback), car (carrier wave)
   wave: harmonics [[n, amp]...], wt (second spectrum to morph to), morph (0..1 LFO rate Hz or static) */
var SYNTHS=[
 { id:'analog', name:'Nova Analog', kind:'Subtractive analog-style polysynth', desc:'Two detuned oscillators, resonant low-pass filter with its own envelope, and a sub oscillator.',
   instruments:[
    { name:'Nova Supersaw Lead', type:'analog', oscs:[['sawtooth',-9,0.5,0],['sawtooth',9,0.5,0],['sawtooth',0,0.35,0]], cut:3800, q:1.2, fenv:1.2, fdec:0.25, env:[0.006,0.2,0.75,0.16], gain:0.9 },
    { name:'Nova Warm Pad', type:'analog', oscs:[['sawtooth',-7,0.45,0],['sawtooth',7,0.45,0],['triangle',0,0.3,-1]], cut:1100, q:0.8, fenv:1.4, fdec:1.2, env:[0.55,0.8,0.85,0.9], gain:0.85 },
    { name:'Nova Poly Brass', type:'analog', oscs:[['sawtooth',-5,0.5,0],['square',5,0.25,0]], cut:900, q:1.0, fenv:2.4, fdec:0.22, env:[0.05,0.25,0.7,0.18], gain:0.9 },
    { name:'Nova Square Pluck', type:'analog', oscs:[['square',0,0.5,0],['sawtooth',6,0.3,0]], cut:1400, q:2.0, fenv:2.6, fdec:0.12, env:[0.003,0.28,0.0,0.1], gain:0.95 },
    { name:'Nova Pulse Keys', type:'analog', oscs:[['square',0,0.45,0],['square',-1200,0.18,0]], cut:2200, q:0.9, fenv:1.6, fdec:0.35, env:[0.004,0.6,0.3,0.2], gain:0.95 },
    { name:'Nova Sync Lead', type:'analog', oscs:[['sawtooth',0,0.5,0],['sawtooth',700,0.35,0],['square',0,0.2,1]], cut:3200, q:3.0, fenv:1.8, fdec:0.3, env:[0.005,0.2,0.7,0.14], gain:0.85 },
    { name:'Nova Soft Strings', type:'analog', oscs:[['sawtooth',-11,0.4,0],['sawtooth',11,0.4,0],['sawtooth',3,0.3,0]], cut:1900, q:0.6, fenv:0.8, fdec:0.9, env:[0.3,0.5,0.85,0.6], vib:5.2, gain:0.85 },
    { name:'Nova Resonant Sweep', type:'analog', oscs:[['sawtooth',-6,0.45,0],['square',6,0.35,-1]], cut:420, q:7.0, fenv:3.6, fdec:1.6, env:[0.4,1.0,0.8,0.8], gain:0.8 }
   ]},
 { id:'fm', name:'Prism FM', kind:'FM / bell-keys synth', desc:'Two-operator FM with a modulation index envelope: bells, tines, mallets and glassy keys.',
   instruments:[
    { name:'Prism Glass Bell', type:'fm', ratio:3.5, index:420, indexDecay:1.4, env:[0.002,2.2,0.0,0.5], gain:0.95 },
    { name:'Prism Tine Keys', type:'fm', ratio:1, index:260, indexDecay:0.5, env:[0.003,1.1,0.18,0.25], gain:1.0 },
    { name:'Prism Tubular Bell', type:'fm', ratio:1.414, index:600, indexDecay:2.6, env:[0.002,3.2,0.0,0.8], gain:0.85 },
    { name:'Prism FM E-Piano', type:'fm', ratio:1, index:180, indexDecay:0.35, fb:0.2, env:[0.003,1.4,0.22,0.3], gain:1.0 },
    { name:'Prism Marimba FM', type:'fm', ratio:4, index:300, indexDecay:0.08, env:[0.002,0.45,0.0,0.12], gain:1.0 },
    { name:'Prism Music Box', type:'fm', ratio:7, index:220, indexDecay:0.5, env:[0.001,0.9,0.0,0.25], gain:0.9 },
    { name:'Prism FM Brass', type:'fm', ratio:1, index:520, indexDecay:0.0, fAttack:0.08, env:[0.06,0.3,0.75,0.16], gain:0.8 },
    { name:'Prism Digital Pad', type:'fm', ratio:2, index:120, indexDecay:0.0, env:[0.5,0.8,0.85,0.9], vib:4.8, gain:0.9 }
   ]},
 { id:'wave', name:'Galaxy Wave', kind:'Wavetable / additive synth', desc:'Additive spectra and morphing wavetables: organs, choirs, glassy leads and moving textures.',
   instruments:[
    { name:'Galaxy Drawbar Organ', type:'wave', harmonics:[[1,1],[2,0.7],[3,0.45],[4,0.5],[6,0.25],[8,0.3]], env:[0.008,0.1,0.95,0.08], gain:0.9 },
    { name:'Galaxy Choir Wave', type:'wave', harmonics:[[1,1],[2,0.3],[3,0.5],[4,0.12],[5,0.2]], wt:[[1,0.6],[2,0.6],[3,0.1],[6,0.3],[8,0.2]], morph:0.25, env:[0.6,0.8,0.9,1.0], vib:5.0, gain:0.9 },
    { name:'Galaxy Glass Lead', type:'wave', harmonics:[[1,1],[3,0.12],[5,0.05],[9,0.08]], env:[0.01,0.3,0.7,0.18], gain:1.0 },
    { name:'Galaxy Hollow Pad', type:'wave', harmonics:[[1,1],[3,0.33],[5,0.2],[7,0.14],[9,0.11],[11,0.09]], wt:[[1,1],[2,0.5],[4,0.25],[8,0.12]], morph:0.15, env:[0.7,1.0,0.85,1.1], gain:0.9 },
    { name:'Galaxy Additive Pluck', type:'wave', harmonics:[[1,1],[2,0.5],[3,0.33],[4,0.25],[5,0.2],[6,0.16],[7,0.14],[8,0.12]], env:[0.002,0.5,0.0,0.15], gain:0.95 },
    { name:'Galaxy Metallic Texture', type:'wave', harmonics:[[1,0.7],[2.76,0.5],[5.4,0.35],[8.93,0.2]], env:[0.2,1.2,0.6,1.2], gain:0.8 },
    { name:'Galaxy Bright Wavetable Lead', type:'wave', harmonics:[[1,1],[2,0.5],[3,0.33],[4,0.25],[5,0.2],[6,0.17],[7,0.14],[8,0.12],[9,0.11],[10,0.1]], wt:[[1,1],[3,0.33],[5,0.2],[7,0.14]], morph:0.6, env:[0.006,0.25,0.75,0.15], gain:0.85 },
    { name:'Galaxy Soft Flute Wave', type:'wave', harmonics:[[1,1],[2,0.18],[3,0.06]], env:[0.07,0.2,0.85,0.14], vib:5.4, gain:1.0 }
   ]},
 { id:'bass', name:'Pulsar Bass', kind:'Bass synth', desc:'Low, solid basses: sub, reese, acid, FM and plucked basses with a tuned low-pass filter.',
   instruments:[
    { name:'Pulsar Deep Sub', type:'bass', oscs:[['sine',0,0.9,0],['triangle',0,0.12,0]], cut:420, q:0.7, fenv:0.4, fdec:0.2, env:[0.006,0.3,0.8,0.1], gain:1.0 },
    { name:'Pulsar Reese', type:'bass', oscs:[['sawtooth',-14,0.5,0],['sawtooth',14,0.5,0],['sine',0,0.4,-1]], cut:700, q:1.4, fenv:0.8, fdec:0.4, env:[0.01,0.3,0.85,0.14], gain:0.85 },
    { name:'Pulsar Acid Bass', type:'bass', oscs:[['sawtooth',0,0.7,0]], cut:300, q:9.0, fenv:3.2, fdec:0.16, env:[0.003,0.25,0.35,0.08], gain:0.8 },
    { name:'Pulsar FM Bass', type:'fm', bass:true, ratio:1, index:340, indexDecay:0.18, env:[0.003,0.5,0.45,0.1], gain:1.0 },
    { name:'Pulsar Pluck Bass', type:'bass', oscs:[['square',0,0.45,0],['sawtooth',0,0.35,0],['sine',0,0.4,-1]], cut:600, q:2.2, fenv:2.4, fdec:0.1, env:[0.003,0.3,0.0,0.08], gain:0.95 },
    { name:'Pulsar Growl Bass', type:'bass', oscs:[['sawtooth',0,0.55,0],['square',-1200,0.3,0],['sawtooth',18,0.3,0]], cut:520, q:5.0, fenv:2.2, fdec:0.3, env:[0.006,0.3,0.7,0.1], growl:6.5, gain:0.85 },
    { name:'Pulsar Round Finger Bass', type:'bass', oscs:[['triangle',0,0.7,0],['sine',0,0.4,0]], cut:900, q:0.8, fenv:1.0, fdec:0.25, env:[0.005,0.45,0.45,0.1], gain:1.0 },
    { name:'Pulsar Square Drive Bass', type:'bass', oscs:[['square',0,0.5,0],['square',8,0.35,0],['sine',0,0.35,-1]], cut:1100, q:1.2, fenv:1.2, fdec:0.2, env:[0.004,0.25,0.7,0.09], drive:true, gain:0.8 }
   ]}
];

/* ---------------------------------------------------------------- ORCHESTRA */
/* model: bowed | harp | flute | reed | brass | timpani | drum | metal | mallet
   formants: [[freq, Q, gainDb]] body resonances; partials for mallet/metal; noise = breath/attack noise */
var ORCH=[
 { id:'strings', name:'Strings', instruments:[
   { name:'Symphony Violin', model:'bowed', clef:'treble', range:[55,100], oscs:[['sawtooth',0,0.5],['sawtooth',5,0.3]], formants:[[300,1.2,3],[1000,1.5,4],[3000,2,3]], cut:4200, env:[0.09,0.2,0.9,0.16], vib:5.6, vibDepth:14, bow:0.05, gain:0.9 },
   { name:'Symphony Viola', model:'bowed', clef:'alto', range:[48,88], oscs:[['sawtooth',0,0.5],['sawtooth',-5,0.3]], formants:[[230,1.2,4],[700,1.4,3],[2200,2,2]], cut:3200, env:[0.11,0.2,0.9,0.18], vib:5.2, vibDepth:13, bow:0.05, gain:0.95 },
   { name:'Symphony Cello', model:'bowed', clef:'bass', range:[36,76], oscs:[['sawtooth',0,0.5],['triangle',0,0.25]], formants:[[120,1.1,4],[450,1.4,3],[1500,2,2]], cut:2400, env:[0.12,0.25,0.9,0.2], vib:4.8, vibDepth:12, bow:0.06, gain:1.0 },
   { name:'Symphony Double Bass', model:'bowed', clef:'bass', range:[28,64], written:-12, oscs:[['sawtooth',0,0.45],['sine',0,0.35]], formants:[[80,1.1,5],[250,1.4,3],[800,2,1]], cut:1400, env:[0.12,0.25,0.9,0.2], vib:4.2, vibDepth:9, bow:0.06, gain:1.05 },
   { name:'Symphony Harp', model:'harp', clef:'treble', grand:true, range:[24,103], partials:[[1,1],[2,0.35],[3,0.15],[4,0.06]], decay:2.2, gain:1.0 },
   { name:'Symphony Violin Section', model:'bowed', clef:'treble', range:[55,100], oscs:[['sawtooth',-8,0.36],['sawtooth',0,0.36],['sawtooth',8,0.36],['sawtooth',14,0.2]], formants:[[300,1.1,3],[1000,1.3,3],[3000,2,2]], cut:4000, env:[0.2,0.3,0.9,0.35], vib:5.4, vibDepth:11, bow:0.05, gain:0.85 },
   { name:'Symphony Viola Section', model:'bowed', clef:'alto', range:[48,88], oscs:[['sawtooth',-8,0.36],['sawtooth',0,0.36],['sawtooth',8,0.36]], formants:[[230,1.1,4],[700,1.3,3],[2200,2,2]], cut:3000, env:[0.22,0.3,0.9,0.35], vib:5.0, vibDepth:10, bow:0.05, gain:0.9 },
   { name:'Symphony Cello Section', model:'bowed', clef:'bass', range:[36,76], oscs:[['sawtooth',-7,0.36],['sawtooth',0,0.36],['sawtooth',7,0.36],['triangle',0,0.2]], formants:[[120,1.1,4],[450,1.3,3],[1500,2,2]], cut:2300, env:[0.24,0.3,0.9,0.38], vib:4.6, vibDepth:9, bow:0.06, gain:0.95 },
   { name:'Symphony Full String Ensemble', model:'bowed', clef:'treble', range:[28,100], oscs:[['sawtooth',-12,0.3],['sawtooth',-5,0.3],['sawtooth',5,0.3],['sawtooth',12,0.3],['sawtooth',0,0.25,-1]], formants:[[200,1.0,3],[800,1.2,3],[2500,2,2]], cut:3400, env:[0.3,0.4,0.9,0.5], vib:5.0, vibDepth:9, bow:0.04, gain:0.85 }
 ]},
 { id:'woodwinds', name:'Woodwinds', instruments:[
   { name:'Symphony Piccolo', model:'flute', clef:'treble', range:[74,108], written:-12, partials:[[1,1],[2,0.12],[3,0.04]], breath:0.06, env:[0.035,0.1,0.9,0.08], vib:5.6, vibDepth:10, gain:0.85 },
   { name:'Symphony Flute', model:'flute', clef:'treble', range:[60,96], partials:[[1,1],[2,0.2],[3,0.08],[4,0.03]], breath:0.07, env:[0.05,0.1,0.9,0.1], vib:5.2, vibDepth:11, gain:0.95 },
   { name:'Symphony Oboe', model:'reed', clef:'treble', range:[58,91], wave:'sawtooth', formants:[[1100,2.5,7],[3000,3,5]], cut:5200, env:[0.04,0.1,0.9,0.09], vib:5.4, vibDepth:9, gain:0.8 },
   { name:'Symphony English Horn', model:'reed', clef:'treble', range:[52,84], written:7, wave:'sawtooth', formants:[[700,2.2,7],[1900,2.5,3]], cut:3600, env:[0.05,0.1,0.9,0.1], vib:5.0, vibDepth:9, gain:0.85 },
   { name:'Symphony Clarinet', model:'reed', clef:'treble', range:[50,91], wave:'square', odd:true, formants:[[1500,1.5,3]], cut:2600, env:[0.04,0.1,0.92,0.09], vib:0, vibDepth:0, gain:0.9 },
   { name:'Symphony Bassoon', model:'reed', clef:'bass', range:[34,75], wave:'sawtooth', formants:[[500,2.5,7],[1150,3,4]], cut:2400, env:[0.05,0.1,0.9,0.1], vib:4.6, vibDepth:7, gain:0.9 }
 ]},
 { id:'brass', name:'Brass', instruments:[
   { name:'Symphony Trumpet', model:'brass', clef:'treble', range:[52,84], written:2, oscs:[['sawtooth',0,0.55],['sawtooth',4,0.2]], cut0:900, cut1:4200, q:1.2, env:[0.035,0.12,0.85,0.1], vib:5.2, vibDepth:6, gain:0.8 },
   { name:'Symphony French Horn', model:'brass', clef:'treble', range:[41,77], written:7, oscs:[['sawtooth',0,0.45],['triangle',0,0.3]], cut0:500, cut1:1900, q:0.9, env:[0.08,0.15,0.88,0.16], vib:4.8, vibDepth:5, gain:0.9 },
   { name:'Symphony Trombone', model:'brass', clef:'bass', range:[40,72], oscs:[['sawtooth',0,0.55],['square',0,0.1]], cut0:600, cut1:2800, q:1.0, env:[0.05,0.14,0.86,0.13], vib:4.8, vibDepth:6, gain:0.85 },
   { name:'Symphony Tuba', model:'brass', clef:'bass', range:[28,60], oscs:[['sawtooth',0,0.45],['triangle',0,0.35]], cut0:350, cut1:1300, q:0.8, env:[0.06,0.15,0.88,0.15], vib:0, vibDepth:0, gain:0.95 }
 ]},

 { id:'keys', acoustic:true, name:'Keys & Mallets', instruments:[
   { name:'Acoustic Grand Piano', model:'piano', clef:'treble', grand:true, range:[21,108], gain:1.0 },
   { name:'Acoustic Upright Piano', model:'piano', upright:true, clef:'treble', range:[21,108], gain:1.0 },
   { name:'Acoustic Honky-Tonk Piano', model:'piano', detune:9, clef:'treble', range:[21,108], gain:0.95 },
   { name:'Acoustic Marimba', model:'mallet', clef:'treble', partials:[[1,1],[4,0.35],[10,0.08]], decay:0.9, knock:0.18, body:[[200,1.2,3]], gain:1.0 },
   { name:'Acoustic Vibraphone', model:'mallet', clef:'treble', partials:[[1,1],[4,0.25]], decay:3.2, knock:0.05, trem:4.5, gain:0.95 },
   { name:'Acoustic Xylophone', model:'mallet', clef:'treble', partials:[[1,1],[3,0.5],[6.1,0.15]], decay:0.45, knock:0.25, gain:0.95 },
   { name:'Acoustic Kalimba', model:'mallet', clef:'treble', partials:[[1,1],[5.4,0.22],[9.8,0.06]], decay:1.3, knock:0.12, gain:1.0 },
   { name:'Acoustic Celesta', model:'mallet', clef:'treble', partials:[[1,1],[2.76,0.12],[5.4,0.05]], decay:1.8, knock:0.04, transpose:12, gain:0.9 },
   { name:'Acoustic Tubular Bells', model:'mallet', clef:'treble', partials:[[1,0.5],[2.76,1],[5.4,0.6],[8.93,0.3]], decay:3.4, knock:0.1, gain:0.85 }
 ]},
 { id:'plucked', acoustic:true, name:'Plucked Strings', instruments:[
   { name:'Acoustic Steel Guitar', model:'pluck', clef:'treble', written:-12, decay:2.8, bright:0.72, body:[[100,1.2,3],[200,1.5,3]], gain:1.0 },
   { name:'Acoustic Nylon Guitar', model:'pluck', clef:'treble', written:-12, decay:2.2, bright:0.38, body:[[110,1.2,4],[220,1.5,3]], gain:1.0 },
   { name:'Acoustic 12-String Guitar', model:'pluck', strings2:true, clef:'treble', written:-12, decay:3.0, bright:0.7, body:[[120,1.2,3],[240,1.5,3]], gain:0.9 },
   { name:'Acoustic Bass Guitar', model:'pluck', clef:'bass', decay:2.4, bright:0.35, body:[[80,1.2,4],[160,1.5,2]], gain:1.1 },
   { name:'Acoustic Upright Bass', model:'pluck', clef:'bass', decay:1.8, bright:0.3, body:[[70,1.1,5],[140,1.5,2]], gain:1.1 },
   { name:'Acoustic Ukulele', model:'pluck', clef:'treble', decay:1.2, bright:0.6, body:[[300,1.5,4],[600,2,2]], gain:1.0 },
   { name:'Acoustic Banjo', model:'pluck', clef:'treble', decay:0.9, bright:0.95, body:[[450,2,4],[1200,2,3]], gain:0.9 },
   { name:'Acoustic Five-String Banjo', model:'pluck', clef:'treble', decay:1.1, bright:0.92, body:[[420,2,4],[1100,2,3],[2400,2,2]], gain:0.9 },
   { name:'Acoustic Tenor Banjo', model:'pluck', clef:'treble', decay:0.7, bright:1.0, body:[[520,2,4],[1500,2,3]], gain:0.9 },
   { name:'Acoustic Soprano Ukulele', model:'pluck', clef:'treble', decay:1.0, bright:0.62, body:[[330,1.5,4],[650,2,2]], gain:1.0 },
   { name:'Acoustic Baritone Ukulele', model:'pluck', clef:'treble', decay:1.6, bright:0.5, body:[[220,1.5,4],[500,2,2]], gain:1.0 },
   { name:'Acoustic Mandolin', model:'pluck', strings2:true, clef:'treble', decay:1.0, bright:0.85, body:[[400,1.8,3],[900,2,2]], gain:0.95 },
   { name:'Acoustic Sitar', model:'pluck', jawari:true, clef:'treble', decay:3.2, bright:0.9, body:[[250,2,3],[700,2,3]], gain:0.9 },
   { name:'Acoustic Koto', model:'pluck', clef:'treble', decay:1.8, bright:0.8, body:[[200,1.5,3]], gain:1.0 },
   { name:'Acoustic Harpsichord', model:'pluck', clef:'treble', decay:1.4, bright:0.9, body:[[500,1.5,2]], gain:0.9 },
   { name:'Acoustic Lute', model:'pluck', clef:'treble', decay:1.6, bright:0.5, body:[[180,1.4,3]], gain:1.0 }
 ]},
 { id:'winds', acoustic:true, name:'Winds & Reeds', instruments:[
   { name:'Acoustic Saxophone', model:'reed', clef:'treble', range:[49,80], wave:'sawtooth', formants:[[600,1.6,4],[1400,2,3],[2600,2,2]], cut:4200, env:[0.04,0.1,0.9,0.1], vib:5.0, vibDepth:12, gain:0.85 },
   { name:'Acoustic Soprano Sax', model:'reed', clef:'treble', range:[56,87], wave:'sawtooth', formants:[[800,1.6,4],[1800,2,3]], cut:4800, env:[0.035,0.1,0.9,0.09], vib:5.2, vibDepth:11, gain:0.85 },
   { name:'Acoustic Harmonica', model:'reed', clef:'treble', range:[60,96], wave:'square', formants:[[1200,2.2,5],[2500,2.5,3]], cut:4600, env:[0.03,0.1,0.9,0.08], vib:5.5, vibDepth:14, gain:0.85 },
   { name:'Acoustic Accordion', model:'reed', clef:'treble', range:[41,96], wave:'sawtooth', detunePair:12, formants:[[900,1.5,3],[2200,2,2]], cut:4200, env:[0.05,0.1,0.92,0.1], vib:0, vibDepth:0, gain:0.8 },
   { name:'Acoustic Pan Flute', model:'flute', clef:'treble', range:[60,96], partials:[[1,1],[2,0.1],[3,0.12]], breath:0.16, env:[0.06,0.1,0.88,0.12], vib:5.0, vibDepth:10, gain:0.9 },
   { name:'Acoustic Recorder', model:'flute', clef:'treble', range:[72,98], partials:[[1,1],[2,0.08],[3,0.15]], breath:0.09, env:[0.03,0.1,0.9,0.08], vib:0, vibDepth:0, gain:0.95 },
   { name:'Acoustic Bagpipes', model:'reed', clef:'treble', range:[55,81], wave:'sawtooth', detunePair:6, formants:[[1000,2,5],[2000,2,3]], cut:5000, env:[0.06,0.1,0.95,0.1], vib:0, vibDepth:0, gain:0.75 },
   { name:'Acoustic Shakuhachi', model:'flute', clef:'treble', range:[62,86], partials:[[1,1],[2,0.25],[3,0.1]], breath:0.22, env:[0.08,0.1,0.88,0.14], vib:4.6, vibDepth:16, gain:0.9 }
 ]},
 { id:'handperc', acoustic:true, name:'Hand Percussion', instruments:[
   { name:'Acoustic Conga', model:'hand', drum:'conga', clef:'percussion', gain:1.0 },
   { name:'Acoustic Bongo', model:'hand', drum:'bongo', clef:'percussion', gain:1.0 },
   { name:'Acoustic Djembe', model:'hand', drum:'djembe', clef:'percussion', gain:1.0 },
   { name:'Acoustic Cajon', model:'hand', drum:'cajon', clef:'percussion', gain:1.0 },
   { name:'Acoustic Shaker', model:'hand', drum:'shaker', clef:'percussion', gain:0.9 },
   { name:'Acoustic Cowbell', model:'hand', drum:'cowbell', clef:'percussion', gain:0.8 },
   { name:'Acoustic Woodblock', model:'hand', drum:'woodblock', clef:'percussion', gain:0.9 },
   { name:'Acoustic Claves', model:'hand', drum:'claves', clef:'percussion', gain:0.9 },
   { name:'Acoustic Cabasa', model:'hand', drum:'cabasa', clef:'percussion', gain:0.85 },
   { name:'Acoustic Tabla', model:'hand', drum:'tabla', clef:'percussion', gain:1.0 },
   { name:'Acoustic Tambourine', model:'metal', metal:'tambourine', clef:'percussion', gain:0.8 }
 ]},
 { id:'guitar', acoustic:true, name:'Guitar', instruments:[
   { name:'Symphony Classical Guitar', model:'pluck', clef:'treble', written:-12, decay:2.4, bright:0.45, body:[[110,1.2,4],[220,1.5,3]], gain:1.0 },
   { name:'Symphony Steel-String Guitar', model:'pluck', clef:'treble', written:-12, decay:3.0, bright:0.75, body:[[100,1.2,3],[200,1.5,3],[400,2,2]], gain:1.0 },
   { name:'Symphony Muted Guitar', model:'pluck', clef:'treble', written:-12, decay:0.45, bright:0.35, body:[[120,1.2,3]], gain:1.05 }
 ]},
 { id:'percussion', name:'Percussion', instruments:[
   { name:'Symphony Timpani', model:'timpani', clef:'bass', range:[38,60], gain:1.0 },
   { name:'Symphony Concert Bass Drum', model:'drum', drum:'bass', clef:'percussion', gm:36, gain:1.0 },
   { name:'Symphony Concert Snare Drum', model:'drum', drum:'snare', clef:'percussion', gm:38, gain:0.9 },
   { name:'Symphony Suspended Cymbal', model:'metal', metal:'cymbal', clef:'percussion', gm:49, gain:0.75 },
   { name:'Symphony Crash Cymbals', model:'metal', metal:'crash', clef:'percussion', gm:57, gain:0.8 },
   { name:'Symphony Triangle', model:'metal', metal:'triangle', clef:'percussion', gm:81, gain:0.7 },
   { name:'Symphony Xylophone', model:'mallet', clef:'treble', written:-12, partials:[[1,1],[3,0.45],[6.1,0.12]], decay:0.55, knock:0.2, gain:0.9 },
   { name:'Symphony Glockenspiel', model:'mallet', clef:'treble', written:-24, partials:[[1,1],[2.76,0.3],[5.4,0.18],[8.9,0.08]], decay:1.6, knock:0.05, transpose:24, gain:0.75 },
   { name:'Symphony Tubular Chimes', model:'mallet', clef:'treble', partials:[[1,0.5],[2.76,1],[5.4,0.6],[8.93,0.3]], decay:3.0, knock:0.1, gain:0.8 },
   { name:'Symphony Tambourine', model:'metal', metal:'tambourine', clef:'percussion', gm:54, gain:0.7 }
 ]}
];

var BY={}, LIST=[];
SYNTHS.forEach(function(s){ s.instruments.forEach(function(p){ p.group=s.id; p.groupName=s.name; p.family='synth'; BY[p.name]=p; LIST.push(p); }); });
ORCH.forEach(function(s){ s.instruments.forEach(function(p){ p.group=s.id; p.groupName=(s.acoustic?'':'Symphony ')+s.name; p.family=s.acoustic?'acoustic':'orchestra'; BY[p.name]=p; LIST.push(p); }); });
function owns(name){ return !!BY[name]; }
RACK.owns=owns;

/* register as ordinary Spark voices (fallback recipe only matters if this core is removed) */
var LICENSE={ type:'original-synthesis', author:'Trevor Galactic / Spark team (TNT)', created:'2026-12-23', samples:'none', ledger:'SOUND-LICENSE.md' };
LIST.forEach(function(p){
  var e=p.env||[0.005,0.5,0.4,0.2];
  try{ lab.registerInst(p.name, { fam:p.family==='orchestra'?'spark-symphony':'spark-synth-rack', waves:[['triangle',0,0.5]], a:e[0], d:e[1], s:e[2], r:e[3], fc:3000 }, { license:LICENSE }); }catch(err){ oops('register',err); }
});

/* ---------------------------------------------------------------- DSP helpers */
var cache=typeof WeakMap==='function'?new WeakMap():null, cacheArr=[];
function ctxData(c){
  var d=cache?cache.get(c):null;
  if(!d){ for(var i=0;i<cacheArr.length;i++) if(cacheArr[i][0]===c) d=cacheArr[i][1]; }
  if(d) return d;
  d={ waves:{}, noise:null, buses:typeof WeakMap==='function'?new WeakMap():null, busArr:[] };
  /* generated white noise (deterministic seed), 2 s, looped */
  var n=Math.floor(c.sampleRate*2), b=c.createBuffer(1,n,c.sampleRate), ch=b.getChannelData(0), seed=22222;
  for(var k=0;k<n;k++){ seed=(seed*1664525+1013904223)>>>0; ch[k]=seed/2147483648-1; }
  d.noise=b;
  if(cache) cache.set(c,d); else cacheArr.push([c,d]);
  return d;
}
function sr0(c){ return c.sampleRate*0.45; }
function periodic(c,key,partials){
  var d=ctxData(c); if(d.waves[key]) return d.waves[key];
  var max=1; partials.forEach(function(p){ max=Math.max(max,Math.ceil(p[0])); });
  var real=new Float32Array(max+1), imag=new Float32Array(max+1);
  partials.forEach(function(p){ var i=Math.round(p[0]); if(i>=1&&i<=max) imag[i]+=p[1]; });
  var w=c.createPeriodicWave(real,imag,{disableNormalization:false}); d.waves[key]=w; return w;
}
function noiseSrc(c){ var s=c.createBufferSource(); s.buffer=ctxData(c).noise; s.loop=true; return s; }
/* output bus per (context, destination): gain trim -> gentle soft clip -> destination */
function bus(c,dest){
  var d=ctxData(c), key=dest||c.destination, b=null;
  if(d.buses) b=d.buses.get(key); else d.busArr.forEach(function(x){ if(x[0]===key) b=x[1]; });
  if(b) return b;
  var inp=c.createGain(); inp.gain.value=0.8;
  var ws=c.createWaveShaper(), curve=new Float32Array(2048), th=0.7;
  for(var i=0;i<2048;i++){ var x=i/1023.5-1, ax=Math.abs(x); var y=ax<=th?ax:th+(1-th)*Math.tanh((ax-th)/(1-th)); curve[i]=x<0?-y:y; }
  ws.curve=curve; ws.oversample='2x';
  inp.connect(ws); try{ ws.connect(key); }catch(e){ ws.connect(c.destination); }
  b=inp; if(d.buses) d.buses.set(key,b); else d.busArr.push([key,b]);
  return b;
}
function velAmp(v){ return Math.pow(clamp(v,0.02,1.5),1.4); }

/* ---------------------------------------------------------------- voice builder */
var voices=[], seq=0, bendCents=0, modDepth=0, pedal=false, MAXV=28;
function lfo(c,v,rate,depthCents,delay,targets){
  if(!rate||!depthCents) return;
  var o=c.createOscillator(), g=c.createGain(); o.frequency.value=rate;
  g.gain.setValueAtTime(0,v.t0); g.gain.setValueAtTime(0,v.t0+delay); g.gain.linearRampToValueAtTime(depthCents,v.t0+delay+0.35);
  o.connect(g); targets.forEach(function(tg){ g.connect(tg.detune); }); o.start(v.t0); v.nodes.push(o); v.modsrcs.push(g);
}
function mkOsc(c,v,wave,det,gain,dest,freq){
  var o=c.createOscillator(); if(wave&&wave.wave) o.setPeriodicWave(wave.wave); else o.type=wave||'sine';
  o.frequency.value=freq; o.detune.value=det+(v.bend?bendCents:0); o._base=det;
  var g=c.createGain(); g.gain.value=gain; o.connect(g); g.connect(dest); o.start(v.t0); v.nodes.push(o); if(v.bend) v.oscs.push(o); return o;
}
function envGain(c,v,peak,e,dest){
  var g=c.createGain(), a=Math.max(0.002,e[0]), d=Math.max(0.01,e[1]), s=clamp(e[2],0,1);
  g.gain.setValueAtTime(0,v.t0);
  g.gain.linearRampToValueAtTime(peak,v.t0+a);
  var sus=Math.max(0.0004,peak*s);
  if(s<0.02){ g.gain.exponentialRampToValueAtTime(Math.max(0.0004,peak*0.001),v.t0+a+d); g.gain.linearRampToValueAtTime(0,v.t0+a+d+0.02); v.oneShot=true; v.naturalEnd=v.t0+a+d+0.03; }
  else g.gain.exponentialRampToValueAtTime(sus,v.t0+a+d);
  g.connect(dest); v.amp=g; v.r=Math.max(0.02,e[3]);
  return g;
}
function formantBank(c,v,input,formants,cut){
  var lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=cut||6000; lp.Q.value=0.5;
  var sum=c.createGain(); input.connect(lp); lp.connect(sum);
  (formants||[]).forEach(function(f){ var bp=c.createBiquadFilter(); bp.type='peaking'; bp.frequency.value=f[0]; bp.Q.value=f[1]; bp.gain.value=f[2]; /* peaking in series */ });
  var node=lp;
  (formants||[]).forEach(function(f){ var pk=c.createBiquadFilter(); pk.type='peaking'; pk.frequency.value=f[0]; pk.Q.value=f[1]; pk.gain.value=f[2]; node.disconnect(); node.connect(pk); node=pk; });
  node.disconnect(); node.connect(sum);
  return sum;
}
function build(c,dest,p,midi,vel,t,o){
  var v={ id:++seq, name:p.name, midi:midi, vel:vel, c:c, t0:t, nodes:[], oscs:[], modsrcs:[], bend:true, released:false, sustained:false, oneShot:false, naturalEnd:Infinity, endAt:Infinity, src:o.src||'live', key:o.key!=null?o.key:midi, amp:null, r:0.15 };
  var out=bus(c,dest), f=hz(midi), va=velAmp(vel), peak=0.22*(p.gain||1)*va;
  var m=p.model||p.type;
  if(m==='analog'||m==='bass'){
    var flt=c.createBiquadFilter(); flt.type='lowpass'; flt.Q.value=p.q||0.8;
    var kt=Math.pow(2,(midi-60)/12*0.35), base=clamp(p.cut*kt*(0.45+0.55*vel),40,16000), top=clamp(base*Math.pow(2,p.fenv||0),40,18000);
    flt.frequency.setValueAtTime(top,t); flt.frequency.exponentialRampToValueAtTime(base,t+Math.max(0.02,(p.env[0]||0)+(p.fdec||0.2)));
    var head=flt;
    if(p.drive){ var ws=c.createWaveShaper(), cv=new Float32Array(1024); for(var i=0;i<1024;i++){ var x=i/511.5-1; cv[i]=Math.tanh(2.2*x)/Math.tanh(2.2); } ws.curve=cv; flt.connect(ws); head=ws; }
    envGain(c,v,peak,p.env,out); head.connect(v.amp);
    var tones=[];
    p.oscs.forEach(function(w){ tones.push(mkOsc(c,v,w[0],w[1],w[2],flt,f*Math.pow(2,w[3]||0))); });
    if(p.growl){ var go=c.createOscillator(), gg=c.createGain(); go.frequency.value=p.growl; gg.gain.value=base*0.6; go.connect(gg); gg.connect(flt.frequency); go.start(t); v.nodes.push(go); }
    if(p.vib) lfo(c,v,p.vib,10,0.3,tones);
  } else if(m==='fm'){
    var car=c.createOscillator(); car.type=p.car||'sine'; car.frequency.value=f; car.detune.value=bendCents; car._base=0;
    var mod=c.createOscillator(); mod.type='sine'; mod.frequency.value=f*(p.ratio||1);
    var mg=c.createGain(), idx=(p.index||200)*(0.35+0.65*vel);
    if(p.fAttack){ mg.gain.setValueAtTime(idx*0.2,t); mg.gain.linearRampToValueAtTime(idx,t+p.fAttack); }
    else { mg.gain.setValueAtTime(idx,t); if(p.indexDecay) mg.gain.exponentialRampToValueAtTime(Math.max(1,idx*0.04),t+p.indexDecay); }
    mod.connect(mg); mg.connect(car.frequency);
    if(p.fb){ var fbg=c.createGain(); fbg.gain.value=f*(p.ratio||1)*p.fb; mod.connect(fbg); fbg.connect(mod.frequency); }
    envGain(c,v,peak*(p.bass?1.1:1),p.env,out); car.connect(v.amp);
    car.start(t); mod.start(t); v.nodes.push(car,mod); v.oscs.push(car);
    if(p.vib) lfo(c,v,p.vib,9,0.4,[car]);
  } else if(m==='wave'){
    var w1=periodic(c,'w:'+p.name+':a',p.harmonics), mix=c.createGain();
    var o1=mkOsc(c,v,{wave:w1},0,1,mix,f), tones2=[o1];
    if(p.wt){
      var w2=periodic(c,'w:'+p.name+':b',p.wt), g1=c.createGain(), g2=c.createGain();
      o1.disconnect(); o1.connect(g1); g1.connect(mix);
      var o2=mkOsc(c,v,{wave:w2},4,1,g2,f); g2.connect(mix); tones2.push(o2);
      var lo=c.createOscillator(), lg=c.createGain(), li=c.createGain(); lo.frequency.value=p.morph||0.3; lg.gain.value=0.5; li.gain.value=-0.5;
      g1.gain.value=0.5; g2.gain.value=0.5; lo.connect(lg); lo.connect(li); lg.connect(g1.gain); li.connect(g2.gain); lo.start(t); v.nodes.push(lo);
    }
    var lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=Math.min(16000,Math.max(2500,f*14)); lp.Q.value=0.5; mix.connect(lp);
    envGain(c,v,peak,p.env,out); lp.connect(v.amp);
    if(p.vib) lfo(c,v,p.vib,9,0.35,tones2);
  } else if(m==='bowed'||m==='reed'||m==='brass'){
    var src=c.createGain(), tones3=[];
    if(m==='reed'){ var wv=p.wave||'sawtooth'; tones3.push(mkOsc(c,v,wv,0,0.6,src,f)); if(p.detunePair){ tones3.push(mkOsc(c,v,wv,p.detunePair,0.4,src,f)); tones3.push(mkOsc(c,v,wv,-p.detunePair,0.3,src,f)); } }
    else (p.oscs||[]).forEach(function(w,i){ tones3.push(mkOsc(c,v,w[0],w[1],w[2],src,f*Math.pow(2,w[3]||0))); });
    var body;
    if(m==='brass'){
      var bf=c.createBiquadFilter(); bf.type='lowpass'; bf.Q.value=p.q||1;
      var c0=p.cut0*(0.6+0.4*vel), c1=p.cut1*(0.45+0.55*vel)*Math.pow(2,(midi-60)/48*0.3);
      bf.frequency.setValueAtTime(c0,t); bf.frequency.exponentialRampToValueAtTime(Math.max(c0,c1),t+Math.max(0.03,p.env[0]*1.6));
      src.connect(bf); body=bf;
    } else body=formantBank(c,v,src,p.formants,p.cut);
    envGain(c,v,peak,p.env,out); body.connect(v.amp);
    if(m==='bowed'&&p.bow){ var nz=noiseSrc(c), nf=c.createBiquadFilter(), ng=c.createGain(); nf.type='bandpass'; nf.frequency.value=Math.min(8000,f*3); nf.Q.value=0.8; ng.gain.setValueAtTime(p.bow*vel,t); ng.gain.linearRampToValueAtTime(p.bow*0.25*vel,t+0.25); nz.connect(nf); nf.connect(ng); ng.connect(v.amp); nz.start(t); v.nodes.push(nz); }
    if(p.vib) lfo(c,v,p.vib,p.vibDepth,m==='brass'?0.45:0.3,tones3);
  } else if(m==='flute'){
    var fg=c.createGain(), tones4=[];
    tones4.push(mkOsc(c,v,{wave:periodic(c,'fl:'+p.name,p.partials)},0,0.8,fg,f));
    envGain(c,v,peak,p.env,out); fg.connect(v.amp);
    var bn=noiseSrc(c), bnf=c.createBiquadFilter(), bng=c.createGain(); bnf.type='bandpass'; bnf.frequency.value=Math.min(9000,f*2); bnf.Q.value=1.2;
    bng.gain.setValueAtTime(p.breath*1.8*vel,t); bng.gain.linearRampToValueAtTime(p.breath*0.6*vel,t+0.12);
    bn.connect(bnf); bnf.connect(bng); bng.connect(v.amp); bn.start(t); v.nodes.push(bn);
    if(p.vib) lfo(c,v,p.vib,p.vibDepth,0.35,tones4);
  } else if(m==='harp'||m==='mallet'){
    v.bend=false;
    var mg2=c.createGain(), dec=(p.decay||1)*(midi<60?1.4:midi>84?0.6:1);
    p.partials.forEach(function(pp,i){ var fr=f*pp[0]*(p.transpose?Math.pow(2,p.transpose/12):1); if(fr>c.sampleRate*0.45) return; var o=c.createOscillator(); o.type='sine'; o.frequency.value=fr; var g=c.createGain(); var dd=dec/Math.sqrt(pp[0]); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pp[1],t+0.003); g.gain.exponentialRampToValueAtTime(0.0005,t+0.003+dd); g.gain.linearRampToValueAtTime(0,t+0.03+dd); o.connect(g); g.connect(mg2); o.start(t); o.stop(t+dd+0.06); v.nodes.push(o); });
    if(p.knock){ var kn=noiseSrc(c), kf=c.createBiquadFilter(), kg=c.createGain(); kf.type='bandpass'; kf.frequency.value=Math.min(9000,f*4); kf.Q.value=1; kg.gain.setValueAtTime(p.knock,t); kg.gain.exponentialRampToValueAtTime(0.0005,t+0.03); kn.connect(kf); kf.connect(kg); kg.connect(mg2); kn.start(t); kn.stop(t+0.05); v.nodes.push(kn); }
    var amp=c.createGain(); amp.gain.value=peak*1.2; mg2.connect(amp); amp.connect(out); v.amp=amp; v.r=0.25;
    if(p.trem){ var tro=c.createOscillator(), trg=c.createGain(); tro.frequency.value=p.trem; trg.gain.value=0.3; tro.connect(trg); trg.connect(amp.gain); amp.gain.value=peak*1.2*0.75; tro.start(t); v.nodes.push(tro); }
    v.oneShot=true; v.naturalEnd=t+dec+0.08;
  } else if(m==='pluck'){
    /* Karplus-Strong plucked string, rendered into a buffer (original synthesis, no samples) */
    v.bend=false;
    var sr=c.sampleRate, per=sr/f, dec=p.decay||2.2, len=Math.min(6,dec+0.3), N=Math.floor(len*sr);
    var buf=c.createBuffer(1,N,sr), d=buf.getChannelData(0), D=Math.max(2,Math.round(per-0.5)), ring=new Float32Array(D), sd=(midi*7919+12345)>>>0;
    for(var i0=0;i0<D;i0++){ sd=(sd*1664525+1013904223)>>>0; ring[i0]=sd/2147483648-1; }
    var br=p.bright==null?0.5:p.bright;
    for(var pass=0; pass<(br>0.6?1:3); pass++){
      for(var j=0;j<D;j++){ ring[j]=0.5*(ring[j]+ring[(j+1)%D]); }
    }
    var att=Math.pow(0.001,1/(dec*f)), idx=0;
    for(var n=0;n<N;n++){ var cur=ring[idx]; d[n]=cur; var nx=ring[(idx+1)%D]; ring[idx]=att*(br*cur+(1-br)*0.5*(cur+nx)); idx=(idx+1)%D; }
    var fo=Math.floor(0.03*sr);
    for(var q=0;q<fo;q++){ d[N-1-q]*=q/fo; }
    var bs=c.createBufferSource(); bs.buffer=buf;
    var pin=c.createGain(); bs.connect(pin);
    if(p.strings2){ var bs2=c.createBufferSource(); bs2.buffer=buf; bs2.detune.value=midi>=55?1200:0; if(midi<55) bs2.detune.value=0; var g2c=c.createGain(); g2c.gain.value=0.6; bs2.connect(g2c); g2c.connect(pin); bs2.start(t); bs2.stop(t+len); v.nodes.push(bs2);
      var bs3=c.createBufferSource(); bs3.buffer=buf; bs3.detune.value=7; var g3c=c.createGain(); g3c.gain.value=0.5; bs3.connect(g3c); g3c.connect(pin); bs3.start(t); bs3.stop(t+len); v.nodes.push(bs3); }
    if(p.jawari){ var jw=c.createWaveShaper(), jc=new Float32Array(1024); for(var ji=0;ji<1024;ji++){ var jx=ji/511.5-1; jc[ji]=jx>=0?Math.pow(jx,0.6):jx*0.8; } jw.curve=jc; pin.connect(jw); pin=jw; }
    var body=formantBank(c,v,pin,p.body,7000);
    var amp=c.createGain(); amp.gain.value=peak*1.3; body.connect(amp); amp.connect(out); v.amp=amp; v.r=0.12;
    bs.start(t); bs.stop(t+len); v.nodes.push(bs);
    v.oneShot=true; v.naturalEnd=t+len;
  } else if(m==='piano'){
    /* struck string: slightly inharmonic partials, hammer knock, two-stage decay; upright/honky-tonk variants */
    v.bend=false;
    var pg=c.createGain(), B=p.upright?0.0006:0.0003, dec=(p.upright?2.6:3.6)*Math.pow(2,(60-midi)/24);
    dec=Math.max(0.6,Math.min(6,dec));
    var parts=p.upright?[[1,1],[2,0.45],[3,0.28],[4,0.12],[5,0.08],[6,0.04]]:[[1,1],[2,0.5],[3,0.22],[4,0.14],[5,0.07],[6,0.05],[7,0.03]];
    parts.forEach(function(pp){
      var n=pp[0], fr=f*n*Math.sqrt(1+B*n*n); if(fr>sr0(c)) return;
      var dd=dec/Math.pow(n,0.8);
      var copies=p.detune?[0,-p.detune,p.detune]:(n<=3&&!p.upright&&midi<90?[0,1.2]:[0]);
      copies.forEach(function(dt){
        var o=c.createOscillator(); o.type='sine'; o.frequency.value=fr; o.detune.value=dt;
        var g=c.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pp[1]/copies.length,t+0.003);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0006,pp[1]/copies.length*0.25),t+0.003+dd*0.25);
        g.gain.exponentialRampToValueAtTime(0.0004,t+0.003+dd); g.gain.linearRampToValueAtTime(0,t+0.03+dd);
        o.connect(g); g.connect(pg); o.start(t); o.stop(t+dd+0.06); v.nodes.push(o);
      });
    });
    var hk=noiseSrc(c), hf=c.createBiquadFilter(), hg=c.createGain(); hf.type='bandpass'; hf.frequency.value=Math.min(6000,f*5); hf.Q.value=0.8;
    hg.gain.setValueAtTime(0.12*vel,t); hg.gain.exponentialRampToValueAtTime(0.0005,t+0.035); hk.connect(hf); hf.connect(hg); hg.connect(pg); hk.start(t); hk.stop(t+0.05); v.nodes.push(hk);
    var pb=c.createBiquadFilter(); pb.type='peaking'; pb.frequency.value=250; pb.Q.value=0.8; pb.gain.value=2; pg.connect(pb);
    var pa=c.createGain(); pa.gain.value=peak*1.1; pb.connect(pa); pa.connect(out); v.amp=pa; v.r=0.22;
    v.oneShot=true; v.naturalEnd=t+dec+0.1;
  } else if(m==='hand'){
    v.bend=false;
    var hg2=c.createGain(), ha=c.createGain(); ha.gain.value=peak*1.2; hg2.connect(ha); ha.connect(out); v.amp=ha; v.r=0.12;
    var dk=p.drum, f0={conga:200,bongo:340,djembe:90,cajon:110,tabla:260}[dk]||200;
    var rel=(midi-60)/24; f0=f0*Math.pow(2,rel*0.5);
    var dur=0.4;
    function tone(freq,end,len,amp0,type,drop){ var o=c.createOscillator(); o.type=type||'sine'; o.frequency.setValueAtTime(freq*(drop||1),t); if(drop) o.frequency.exponentialRampToValueAtTime(freq,t+0.05); var g=c.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(amp0,t+0.003); g.gain.exponentialRampToValueAtTime(0.0005,t+len); g.gain.linearRampToValueAtTime(0,t+len+0.02); o.connect(g); g.connect(hg2); o.start(t); o.stop(t+len+0.04); v.nodes.push(o); dur=Math.max(dur,len+0.04); }
    function nz(type,freq,q,len,amp0,att){ var n=noiseSrc(c), bf=c.createBiquadFilter(), g=c.createGain(); bf.type=type; bf.frequency.value=freq; bf.Q.value=q||1; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(amp0,t+(att||0.002)); g.gain.exponentialRampToValueAtTime(0.0005,t+len); g.gain.linearRampToValueAtTime(0,t+len+0.02); n.connect(bf); bf.connect(g); g.connect(hg2); n.start(t); n.stop(t+len+0.04); v.nodes.push(n); dur=Math.max(dur,len+0.04); }
    if(dk==='conga'){ tone(f0,0,0.45,1,'sine',1.25); tone(f0*1.6,0,0.12,0.25); nz('bandpass',1800,1,0.03,0.25*vel); }
    else if(dk==='bongo'){ tone(f0,0,0.28,1,'sine',1.3); tone(f0*1.5,0,0.1,0.3); nz('bandpass',2500,1,0.025,0.25*vel); }
    else if(dk==='djembe'){ tone(f0,0,0.6,1.1,'sine',1.6); nz('lowpass',700,1,0.06,0.35*vel); }
    else if(dk==='cajon'){ tone(f0,0,0.35,1,'sine',1.5); nz('bandpass',2200,0.7,0.09,0.45*vel); }
    else if(dk==='tabla'){ tone(f0,0,0.7,1,'sine',1.05); tone(f0*2.0,0,0.4,0.35); tone(f0*2.98,0,0.25,0.18); }
    else if(dk==='shaker'){ nz('highpass',5500,0.7,0.16,0.7,0.03); }
    else if(dk==='cabasa'){ nz('highpass',7000,0.7,0.22,0.65,0.05); }
    else if(dk==='cowbell'){ [540,845].forEach(function(fr){ var o=c.createOscillator(); o.type='square'; o.frequency.value=fr*Math.pow(2,rel*0.3); var bp=c.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=fr; bp.Q.value=4; var g=c.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.5,t+0.002); g.gain.exponentialRampToValueAtTime(0.0005,t+0.5); o.connect(bp); bp.connect(g); g.connect(hg2); o.start(t); o.stop(t+0.55); v.nodes.push(o); }); dur=0.55; }
    else if(dk==='woodblock'){ tone(f0*5,0,0.09,1,'sine'); nz('bandpass',f0*5,3,0.02,0.3*vel); dur=0.14; }
    else if(dk==='claves'){ tone(2300*Math.pow(2,rel*0.3),0,0.12,1,'sine'); dur=0.16; }
    v.oneShot=true; v.naturalEnd=t+dur;
  } else if(m==='timpani'){
    v.bend=false;
    var tg=c.createGain(), tf=f;
    var to=c.createOscillator(); to.type='sine'; to.frequency.setValueAtTime(tf*1.25,t); to.frequency.exponentialRampToValueAtTime(tf,t+0.08);
    var t2=c.createOscillator(); t2.type='sine'; t2.frequency.value=tf*1.5;
    var t2g=c.createGain(); t2g.gain.value=0.35;
    tg.gain.setValueAtTime(0,t); tg.gain.linearRampToValueAtTime(1,t+0.004); tg.gain.exponentialRampToValueAtTime(0.0005,t+1.6); tg.gain.linearRampToValueAtTime(0,t+1.65);
    to.connect(tg); t2.connect(t2g); t2g.connect(tg);
    var tn=noiseSrc(c), tnf=c.createBiquadFilter(), tng=c.createGain(); tnf.type='lowpass'; tnf.frequency.value=900; tng.gain.setValueAtTime(0.35*vel,t); tng.gain.exponentialRampToValueAtTime(0.0005,t+0.08); tn.connect(tnf); tnf.connect(tng); tng.connect(tg);
    var ta=c.createGain(); ta.gain.value=peak*1.3; tg.connect(ta); ta.connect(out); v.amp=ta; v.r=0.3;
    [to,t2,tn].forEach(function(n){ n.start(t); n.stop(t+1.7); v.nodes.push(n); });
    v.oneShot=true; v.naturalEnd=t+1.7;
  } else if(m==='drum'){
    v.bend=false;
    var dg=c.createGain(), da=c.createGain(); da.gain.value=peak*1.2; dg.connect(da); da.connect(out); v.amp=da; v.r=0.15;
    if(p.drum==='bass'){
      var bo=c.createOscillator(); bo.type='sine'; bo.frequency.setValueAtTime(95,t); bo.frequency.exponentialRampToValueAtTime(48,t+0.18);
      dg.gain.setValueAtTime(0,t); dg.gain.linearRampToValueAtTime(1.1,t+0.005); dg.gain.exponentialRampToValueAtTime(0.0005,t+1.1); dg.gain.linearRampToValueAtTime(0,t+1.14);
      bo.connect(dg); bo.start(t); bo.stop(t+1.2); v.nodes.push(bo);
      var bdn=noiseSrc(c), bdf=c.createBiquadFilter(), bdgn=c.createGain(); bdf.type='lowpass'; bdf.frequency.value=500; bdgn.gain.setValueAtTime(0.4*vel,t); bdgn.gain.exponentialRampToValueAtTime(0.0005,t+0.05); bdn.connect(bdf); bdf.connect(bdgn); bdgn.connect(dg); bdn.start(t); bdn.stop(t+0.07); v.nodes.push(bdn);
      v.naturalEnd=t+1.2;
    } else {
      var so=c.createOscillator(); so.type='triangle'; so.frequency.setValueAtTime(210,t); so.frequency.exponentialRampToValueAtTime(170,t+0.06);
      var sog=c.createGain(); sog.gain.setValueAtTime(0.5,t); sog.gain.exponentialRampToValueAtTime(0.0005,t+0.18); so.connect(sog); sog.connect(dg);
      var sn=noiseSrc(c), snf=c.createBiquadFilter(); snf.type='highpass'; snf.frequency.value=1400; sn.connect(snf); snf.connect(dg);
      dg.gain.setValueAtTime(0,t); dg.gain.linearRampToValueAtTime(0.9,t+0.002); dg.gain.exponentialRampToValueAtTime(0.0005,t+0.42); dg.gain.linearRampToValueAtTime(0,t+0.45);
      so.start(t); so.stop(t+0.5); sn.start(t); sn.stop(t+0.5); v.nodes.push(so,sn);
      v.naturalEnd=t+0.5;
    }
    v.oneShot=true;
  } else if(m==='metal'){
    v.bend=false;
    var xa=c.createGain(); xa.gain.value=peak; xa.connect(out); v.amp=xa; v.r=0.4;
    var kind=p.metal, len=kind==='cymbal'?3.2:kind==='crash'?2.2:kind==='triangle'?1.8:0.35;
    if(kind==='triangle'||kind==='tambourine'){
      var parts=kind==='triangle'?[1,1.52,2.21,2.97,3.86,4.9]:[1,1.34,2.1,3.3];
      var base=kind==='triangle'?4200:6500;
      parts.forEach(function(r,i){ var fr=base*r; if(fr>c.sampleRate*0.45) return; var o=c.createOscillator(); o.type='sine'; o.frequency.value=fr; var g=c.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.5/(i+1),t+0.002); g.gain.exponentialRampToValueAtTime(0.0005,t+len/(1+i*0.2)); o.connect(g); g.connect(xa); o.start(t); o.stop(t+len+0.05); v.nodes.push(o); });
    }
    if(kind!=='triangle'){
      var cn=noiseSrc(c), hp=c.createBiquadFilter(), cg2=c.createGain();
      hp.type=kind==='tambourine'?'bandpass':'highpass'; hp.frequency.value=kind==='tambourine'?7000:kind==='crash'?3800:5000; if(kind==='tambourine') hp.Q.value=0.7;
      cg2.gain.setValueAtTime(0,t); cg2.gain.linearRampToValueAtTime(kind==='tambourine'?0.9:0.55,t+(kind==='cymbal'?0.02:0.004)); cg2.gain.exponentialRampToValueAtTime(0.0005,t+len); cg2.gain.linearRampToValueAtTime(0,t+len+0.03);
      cn.connect(hp); hp.connect(cg2); cg2.connect(xa); cn.start(t); cn.stop(t+len+0.06); v.nodes.push(cn);
      if(kind==='cymbal'||kind==='crash'){ [0.71,1.13,1.47].forEach(function(r){ var o=c.createOscillator(); o.type='square'; o.frequency.value=3100*r*(kind==='crash'?1.2:1); var lp2=c.createBiquadFilter(); lp2.type='bandpass'; lp2.frequency.value=o.frequency.value; lp2.Q.value=3; var g=c.createGain(); g.gain.setValueAtTime(0.06,t); g.gain.exponentialRampToValueAtTime(0.0005,t+len*0.8); o.connect(lp2); lp2.connect(g); g.connect(xa); o.start(t); o.stop(t+len); v.nodes.push(o); }); }
    }
    v.oneShot=true; v.naturalEnd=t+len+0.06;
  } else {
    envGain(c,v,peak,[0.005,0.3,0.5,0.15],out); mkOsc(c,v,'triangle',0,0.6,v.amp,f);
  }
  if(v.oneShot){ v.endAt=v.naturalEnd; }
  return v;
}
function stopAll(v,at){ v.nodes.forEach(function(n){ try{ n.stop(at); }catch(e){} }); }
function release(v,fast){
  if(!v.amp) return;
  var t=v.c.currentTime, dur=fast?0.012:v.r, p=v.amp.gain;
  if(v.released&&!fast) return;
  v.released=true;
  if(v.oneShot&&v.naturalEnd<=t+dur+0.02&&!fast){ return; }
  try{
    if(typeof p.cancelAndHoldAtTime==='function') p.cancelAndHoldAtTime(t);
    else { var cur=p.value; p.cancelScheduledValues(t); p.setValueAtTime(cur,t); }
    p.linearRampToValueAtTime(0,t+dur);
  }catch(e){ try{ p.setTargetAtTime(0,t,dur/3); }catch(e2){} }
  v.endAt=t+dur+0.01; stopAll(v,t+dur+0.03);
  if(v.timer){ clearTimeout(v.timer); v.timer=null; }
}
function prune(){ var now; voices=voices.filter(function(v){ try{ now=v.c.currentTime; }catch(e){ return false; } return v.endAt>now && !(v.oneShot&&v.naturalEnd<now); }); }
function steal(){ prune(); if(voices.length<MAXV) return; var pick=null; voices.forEach(function(v){ if(!pick&&v.released) pick=v; }); if(!pick) pick=voices[0]; if(pick){ release(pick,true); voices.splice(voices.indexOf(pick),1); RACK.log.stolen++; } }

/* ---------------------------------------------------------------- live routing */
var pendingConfirm={};   /* midi -> [voices] waiting for a hold confirmation */
function startLive(c,dest,p,midi,vel,t,hold,vol){
  steal();
  var v=build(c,dest,p,midi,vel,t,{src:'live'});
  voices.push(v); RACK.log.live++;
  (pendingConfirm[midi]=pendingConfirm[midi]||[]).push(v);
  /* not confirmed as a held press (bank preview, audition, chord tap): end it after the caller's own length */
  v.confirmTimer=setTimeout(function(){ var a=pendingConfirm[midi]||[]; var i=a.indexOf(v); if(i>=0){ a.splice(i,1); if(!v.released) scheduleEnd(v, c.currentTime+Math.max(0.12, hold||0.23)); } },45);
  return v;
}
function scheduleEnd(v,at){
  if(v.released) return;
  if(v.oneShot&&v.naturalEnd<=at){ return; }
  var p=v.amp&&v.amp.gain; if(!p) return;
  try{ p.setTargetAtTime(0,at,Math.max(0.01,v.r/3)); }catch(e){}
  v.released=true; v.endAt=at+v.r+0.05; stopAll(v,v.endAt+0.02);
}
function confirmHeld(midi){
  var hit=null;
  [midi, midi+0].forEach(function(){});
  Object.keys(pendingConfirm).forEach(function(k){
    var a=pendingConfirm[k]; if(!a.length) return;
    if(+k===midi){ hit=a.splice(0,a.length); }
  });
  if(!hit){ /* snapped: the confirmed raw key may differ from the sounding note; confirm the most recent pending voice */ var last=null; Object.keys(pendingConfirm).forEach(function(k){ pendingConfirm[k].forEach(function(v){ if(!last||v.id>last.id) last=v; }); }); if(last&&performance.now()){ var arr=pendingConfirm[last.key]||pendingConfirm[last.midi]; if(arr){ var ix=arr.indexOf(last); if(ix>=0) arr.splice(ix,1); } hit=[last]; } }
  (hit||[]).forEach(function(v){ clearTimeout(v.confirmTimer); v.held=true; });
}
function noteOffKey(key,src){
  var any=false;
  voices.forEach(function(v){
    if(v.src!=='live'||v.released||!v.held) return;
    if(src&&v.offSrc&&v.offSrc!==src) return;
    if(v.key!==key&&v.midi!==key&&v.rawKey!==key) return;
    any=true;
    if(pedal){ v.sustained=true; return; }
    release(v,false);
  });
  return any;
}
function releaseSustained(){ voices.forEach(function(v){ if(v.sustained){ v.sustained=false; release(v,false); } }); }
function allLiveOff(hard){ voices.forEach(function(v){ if(v.src==='live') release(v,!!hard); }); pedal=false; }
function applyBend(){ voices.forEach(function(v){ if(v.released||!v.bend) return; var now=v.c.currentTime; v.oscs.forEach(function(o){ try{ o.detune.setTargetAtTime(o._base+bendCents,now,0.004); }catch(e){} }); }); }
function applyMod(){ voices.forEach(function(v){ if(v.released) return; v.modsrcs.forEach(function(g){ try{ g.gain.setTargetAtTime(0,v.c.currentTime,0.05); }catch(e){} }); }); }

/* classify a Hook B call: scheduled (song/jam/preview/WAV render) or live held-capable */
function isOffline(c){ return (typeof OfflineAudioContext!=='undefined'&&c instanceof OfflineAudioContext)||typeof c.startRendering==='function'; }
function classify(c,t){
  if(isOffline(c)) return 'offline';
  var st=''; try{ st=String(new Error().stack||''); }catch(e){}
  if(/scheduleStep|songScheduleStep|scheduleTakesAt/.test(st)) return 'scheduled';
  if(/perfKey|noteOn|SparkKeys/.test(st)) return 'live';
  return (t>c.currentTime+0.015)?'scheduled':'preview';
}
RACK.classify=classify;

/* Hook B wrapper: our names -> this core; everything else -> Golden unchanged */
var origHook=G.hook, origOwns=G.owns;
G.owns=function(name){ return origOwns.call(this,name)||owns(name); };
G.hook=function(c,dest,name,midi,t,hold,vol){
  if(!owns(name)) return origHook.apply(this,arguments);
  try{
    var p=BY[name], kind=classify(c,t);
    midi=Math.round(clamp(midi,0,127));
    var vel=clamp((vol==null?0.9:vol)/0.9,0.05,1.3);
    RACK.log.routes.push([name,kind]); if(RACK.log.routes.length>40) RACK.log.routes.shift();
    if(kind==='live'){ startLive(c,dest,p,midi,Math.min(1,vel),t,hold,vol); return; }
    steal();
    var v=build(c,dest,p,midi,Math.min(1.2,vel),t,{src:kind});
    voices.push(v); RACK.log.sched++;
    var end=t+Math.max(0.05,hold||0.23);
    if(!v.oneShot||v.naturalEnd>end+v.r){
      var g=v.amp.gain; g.setTargetAtTime(0,end,Math.max(0.012,v.r/3));
      v.endAt=end+v.r*1.5+0.05; stopAll(v,v.endAt+0.02);
    } else { v.endAt=v.naturalEnd; }
    return;
  }catch(e){ oops('hook',e); }
};

/* hold confirmation + note-off from SparkKeys' recorder (the on-screen keyboard, chord wheel, centre tap, string player) */
function hookRecorder(){
  var K=window.SparkKeys; if(!K||!K.recorder||K.recorder.__rack) return !!(K&&K.recorder);
  var Rc=K.recorder, on=Rc.note; if(typeof on!=='function') return false;
  Rc.note=function(isOn,m){
    try{ if(isOn) confirmHeld(m); else noteOffKey(m,'sk'); }catch(e){ oops('rec',e); }
    return on.apply(this,arguments);
  };
  Rc.__rack=true; return true;
}
if(!hookRecorder()){ var hr=setInterval(function(){ if(hookRecorder()) clearInterval(hr); },400); setTimeout(function(){ clearInterval(hr); },20000); }

/* Sound Lab keyboard and Web MIDI emit 'note' from the sound core */
if(SP&&SP.on){
  SP.on('note',function(d){ if(!d) return; if(d.on){ if(d.src==='kb'||d.src==='midi') confirmHeld(d.sounding!=null?d.sounding:d.midi); } else noteOffKey(d.src==='kb'?d.key:(d.raw!=null?d.raw:d.midi)); });
  SP.on('bend',function(d){ bendCents=(d&&d.cents)||0; applyBend(); });
  SP.on('pedal',function(d){ pedal=!!(d&&d.on); if(!pedal) releaseSustained(); });
  var origPanic=SP.panic; if(typeof origPanic==='function') SP.panic=function(){ try{ allLiveOff(true); }catch(e){} return origPanic.apply(this,arguments); };
}
/* keyboard presses: remember the raw key so note-off matches after snapping */
if(SP&&SP.on){ SP.on('note',function(d){ if(d&&d.on&&d.src==='kb'){ var a=pendingConfirm[d.sounding!=null?d.sounding:d.midi]||[]; a.forEach(function(v){ v.rawKey=d.midi; v.offSrc='kb'; v.key=d.key; }); } }); }

/* modulation from MIDI CC1 and pitch bend fallback: listen on the same inputs once MIDI is connected (no prompt) */
var modBound=[];
function bindMod(){
  if(!navigator.requestMIDIAccess||!SP||!SP.midi||!SP.midi.connected) return;
  navigator.requestMIDIAccess({sysex:false}).then(function(acc){
    acc.inputs.forEach(function(inp){ if(modBound.indexOf(inp)>=0) return; modBound.push(inp); inp.addEventListener('midimessage',function(e){
      var d=e.data; if(!d||d.length<3) return; var cmd=d[0]&0xF0;
      if(cmd===0xB0&&d[1]===1){ modDepth=d[2]/127; voices.forEach(function(v){ if(v.released||!v.held) return; applyVoiceMod(v); }); emit('mod',{value:modDepth}); }
      if(cmd===0xB0&&(d[1]===120||d[1]===123)) allLiveOff(d[1]===120);
    }); });
  },function(){});
}
function applyVoiceMod(v){
  if(!v.vibratoAdded&&modDepth>0&&v.oscs.length){
    v.vibratoAdded=true; var c=v.c, o=c.createOscillator(), g=c.createGain(); o.frequency.value=5.5; g.gain.value=0; o.connect(g); v.oscs.forEach(function(x){ g.connect(x.detune); }); o.start(); v.nodes.push(o); v.modWheelGain=g;
  }
  if(v.modWheelGain) try{ v.modWheelGain.gain.setTargetAtTime(modDepth*35,v.c.currentTime,0.03); }catch(e){}
}
if(SP&&SP.on) SP.on('midi',bindMod);
setTimeout(bindMod,1500);

/* when a held live voice starts from perfKey, the sounding midi is known only inside hook; record raw key from the call */
(function trackRaw(){
  if(typeof lab.perfKey!=='function'||lab.perfKey.__rack) return;
  var prev=lab.perfKey;
  lab.perfKey=function(mRaw){
    var before=seq;
    var r=prev.apply(this,arguments);
    try{ if(seq>before){ voices.forEach(function(v){ if(v.id>before&&v.src==='live'&&v.rawKey==null) v.rawKey=mRaw; }); } }catch(e){}
    return r;
  };
  lab.perfKey.__rack=true;
})();

/* ---------------------------------------------------------------- selection */
var liveDest=null;
function tracks(){ try{ return lab.getTracks()||[]; }catch(e){ return []; } }
function armedMelodic(){ try{ var a=lab.armTrack&&lab.armTrack(); return (a&&a.role!=='drums'&&a.role!==SCORE_ROLE)?a:null; }catch(e){ return null; } }
function currentName(){ try{ var K=window.SparkKeys; if(K&&K.getInstrument){ var g=K.getInstrument(); if(g&&g.kind==='voice') return g.name; } }catch(e){} var pv=document.getElementById('playVoice'); return pv?pv.value:null; }
RACK.synths=function(){ return SYNTHS.map(function(s){ return { id:s.id, name:s.name, kind:s.kind, desc:s.desc, instruments:s.instruments.map(function(p){ return p.name; }) }; }); };
RACK.orchestra=function(){ return ORCH.filter(function(s){ return !s.acoustic; }).map(function(s){ return { id:s.id, name:s.name, instruments:s.instruments.map(function(p){ return { name:p.name, clef:p.clef||'treble', range:p.range||[21,108] }; }) }; }); };
RACK.acoustic=function(){ return ORCH.filter(function(s){ return !!s.acoustic; }).map(function(s){ return { id:s.id, name:s.name, instruments:s.instruments.map(function(p){ return { name:p.name, clef:p.clef||'treble', range:p.range||[21,108] }; }) }; }); };
RACK.instruments=function(){ return LIST.map(function(p){ return { name:p.name, group:p.group, groupName:p.groupName, family:p.family }; }); };
RACK.info=function(name){ var p=BY[name]; return p?{ name:p.name, group:p.group, groupName:p.groupName, family:p.family, clef:p.clef||null, range:p.range||null }:null; };
RACK.current=function(){ var a=armedMelodic(); var n=a?a.inst:currentName(); return { name:n, ours:owns(n), armedLayer:a?tracks().indexOf(a)+1:null }; };
/* select an instrument for live playing: Spark's own playing-voice choice, and the armed melodic layer if there is one */
RACK.select=function(name){
  if(!owns(name)) return false;
  try{ if(window.SparkKeys&&SparkKeys.selectInstrument) SparkKeys.selectInstrument('voice',name); else { var pv=document.getElementById('playVoice'); if(pv){ pv.value=name; pv.dispatchEvent(new Event('change',{bubbles:true})); } } }catch(e){ oops('select',e); }
  var a=armedMelodic();
  if(a&&a.inst!==name){ a.inst=name; try{ lab.saveProj(); lab.renderTracks(); }catch(e){} }
  try{ localStorage.setItem('sparkSynthRackSelV1',name); }catch(e){}
  emit('select',RACK.current()); return true;
};
RACK.preview=function(name,midi){ if(!owns(name)) return false; var c=A(); if(!c) return false; try{ lab.perfKey(midi==null?60:midi,name); }catch(e){ oops('preview',e); return false; } return true; };
RACK.panic=function(){ allLiveOff(true); };
RACK.activeVoices=function(){ prune(); return voices.map(function(v){ return { name:v.name, midi:v.midi, src:v.src, held:!!v.held, released:v.released }; }); };

/* ---------------------------------------------------------------- symphony score (MIDI-note parts) */
var SCORE_ROLE='spark-symphony';
var SCORE_KEY='sparkSymphonyScoreV1';
function defaultScore(){
  var parts=['Symphony Violin','Symphony Viola','Symphony Cello','Symphony Double Bass','Symphony Flute','Symphony Oboe','Symphony Clarinet','Symphony French Horn','Symphony Trumpet','Symphony Timpani'].map(function(n,i){ return { id:'p'+(i+1), instrument:n, notes:[] }; });
  return { version:1, bars:8, beats:4, beatUnit:4, parts:parts };
}
var score=null;
function carrier(){ var ts=tracks(); for(var i=0;i<ts.length;i++) if(ts[i]&&ts[i].role===SCORE_ROLE) return ts[i]; return null; }
function validNote(n){ return n&&isFinite(n.step)&&isFinite(n.midi)&&n.step>=0&&n.midi>=0&&n.midi<=127; }
function cleanScore(s){
  if(!s||!Array.isArray(s.parts)) return null;
  var out={ version:1, bars:clamp(Math.round(s.bars||8),1,128), beats:clamp(Math.round(s.beats||4),1,12), beatUnit:[2,4,8,16].indexOf(+s.beatUnit)>=0?+s.beatUnit:4, parts:[] };
  s.parts.forEach(function(p,i){ if(!p) return; out.parts.push({ id:String(p.id||('p'+(i+1))), instrument:owns(p.instrument)?p.instrument:'Symphony Violin', notes:(Array.isArray(p.notes)?p.notes:[]).filter(validNote).map(function(n){ return { step:Math.round(n.step), midi:Math.round(n.midi), len:clamp(Math.round(n.len||1),1,256), vel:clamp(n.vel==null?0.8:n.vel,0.05,1) }; }) }); });
  return out;
}
function loadScore(){
  var c=carrier(), s=c&&cleanScore(c.score);
  if(!s){ try{ s=cleanScore(JSON.parse(localStorage.getItem(SCORE_KEY)||'null')); }catch(e){ s=null; } }
  score=s||defaultScore();
  return score;
}
function saveScore(){
  try{ localStorage.setItem(SCORE_KEY,JSON.stringify(score)); }catch(e){}
  /* stored on this device only (kept out of Spark's track list so Arrange/mixer/exports are untouched) */
}
loadScore();
/* reload from the project if it is replaced (e.g. opening a saved song) */
function syncFromProject(){ var c=carrier(); if(c&&c.score){ var s=cleanScore(c.score); if(s&&JSON.stringify(s)!==JSON.stringify(score)){ score=s; emit('score',{reason:'project'}); return true; } } return false; }

var stepsPerBar=function(){ return Math.round(score.beats*16/score.beatUnit); };
var SC={
  get:function(){ syncFromProject(); return JSON.parse(JSON.stringify(score)); },
  stepsPerBar:function(){ return stepsPerBar(); },
  totalSteps:function(){ return score.bars*stepsPerBar(); },
  setBars:function(n){ score.bars=clamp(Math.round(n),1,128); saveScore(); emit('score',{reason:'bars'}); return score.bars; },
  setMeter:function(beats,unit){ score.beats=clamp(Math.round(beats),1,12); if([2,4,8,16].indexOf(+unit)>=0) score.beatUnit=+unit; saveScore(); emit('score',{reason:'meter'}); return { beats:score.beats, beatUnit:score.beatUnit }; },
  addPart:function(inst){ var p={ id:'p'+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36), instrument:owns(inst)?inst:'Symphony Violin', notes:[] }; score.parts.push(p); saveScore(); emit('score',{reason:'addPart'}); return p.id; },
  removePart:function(id){ var n=score.parts.length; score.parts=score.parts.filter(function(p){ return p.id!==id; }); saveScore(); emit('score',{reason:'removePart'}); return score.parts.length<n; },
  setInstrument:function(id,inst){ if(!owns(inst)) return false; var ok=false; score.parts.forEach(function(p){ if(p.id===id){ p.instrument=inst; ok=true; } }); if(ok){ saveScore(); emit('score',{reason:'instrument'}); } return ok; },
  addNote:function(id,step,midi,len,vel){ var done=false; score.parts.forEach(function(p){ if(p.id!==id) return; step=Math.round(step); midi=Math.round(midi); if(step<0||step>=SC.totalSteps()||midi<0||midi>127) return; p.notes=p.notes.filter(function(n){ return !(n.step===step&&n.midi===midi); }); p.notes.push({ step:step, midi:midi, len:clamp(Math.round(len||4),1,256), vel:clamp(vel==null?0.8:vel,0.05,1) }); p.notes.sort(function(a,b){ return a.step-b.step||a.midi-b.midi; }); done=true; }); if(done){ saveScore(); emit('score',{reason:'addNote',part:id}); } return done; },
  removeNote:function(id,step,midi){ var done=false; score.parts.forEach(function(p){ if(p.id!==id) return; var before=p.notes.length; p.notes=p.notes.filter(function(n){ return !(n.step===step&&(midi==null||n.midi===midi)); }); done=p.notes.length<before; }); if(done){ saveScore(); emit('score',{reason:'removeNote',part:id}); } return done; },
  setNoteLength:function(id,step,midi,len){ var done=false; score.parts.forEach(function(p){ if(p.id!==id) return; p.notes.forEach(function(n){ if(n.step===step&&n.midi===midi){ n.len=clamp(Math.round(len),1,256); done=true; } }); }); if(done){ saveScore(); emit('score',{reason:'length',part:id}); } return done; },
  clearPart:function(id){ score.parts.forEach(function(p){ if(p.id===id) p.notes=[]; }); saveScore(); emit('score',{reason:'clear',part:id}); },
  /* record live playing into a part: call from a view, or use arm() to capture the existing keyboard / MIDI path */
  key:function(){ try{ var P=lab.getP(); return { key:P.key|0, scale:P.scale, tempo:P.tempo }; }catch(e){ return { key:0, scale:'Major', tempo:96 }; } }
};
RACK.score=SC;

/* live capture into a score part from the existing keyboard and MIDI path (sound core 'note' events + SparkKeys recorder) */
var recArm=null, recOpen={};
SC.armRecord=function(id){ recArm=id||null; recOpen={}; emit('record',{part:recArm}); return recArm; };
SC.armedRecord=function(){ return recArm; };
function tempoStep(){ var k=SC.key(); return 60/(k.tempo||96)/4; }
var playT0=null;
function captureOn(m,vel){
  if(!recArm) return;
  var step;
  if(play.on){ step=Math.round((ctxNow()-play.t0)/tempoStep())%SC.totalSteps(); }
  else { step=recCursor; }
  recOpen[m]={ step:Math.max(0,step), t:ctxNow(), part:recArm, vel:vel };
}
function captureOff(m){
  var o=recOpen[m]; if(!o) return; delete recOpen[m];
  var len=Math.max(1,Math.round((ctxNow()-o.t)/tempoStep()));
  if(!play.on){ len=recLen; recCursor=(recCursor+recLen)%SC.totalSteps(); }
  SC.addNote(o.part,o.step,m,len,o.vel);
}
var recCursor=0, recLen=4;
SC.setStepCursor=function(s){ recCursor=clamp(Math.round(s),0,SC.totalSteps()-1); return recCursor; };
SC.stepCursor=function(){ return recCursor; };
SC.setStepLength=function(l){ recLen=clamp(Math.round(l),1,64); return recLen; };
function ctxNow(){ var c=A(); return c?c.currentTime:performance.now()/1000; }
if(SP&&SP.on){ SP.on('note',function(d){ if(!d) return; var m=d.sounding!=null?d.sounding:d.midi; if(d.on) captureOn(m,d.vel); else captureOff(m); }); }
(function captureKeys(){
  var tries=0, iv=setInterval(function(){
    var K=window.SparkKeys; tries++;
    if(K&&K.recorder&&K.recorder.__rack){
      clearInterval(iv); var Rc=K.recorder, on=Rc.note;
      Rc.note=function(isOn,m){ try{ if(isOn) captureOn(m,0.8); else captureOff(m); }catch(e){ oops('cap',e); } return on.apply(this,arguments); };
      Rc.__rackScore=true;
    } else if(tries>60) clearInterval(iv);
  },400);
})();

/* score playback through Spark's own voice door (lab.perfKey-free: schedules the same Hook B path playTone uses) */
var play={ on:false, t0:0, timer:null, next:0, loop:false, end:0 };
function playDest(){ try{ var d=lab.chainDest&&lab.chainDest({ name:'Symphony score', spsLive:true }); if(d) return d; }catch(e){} return null; }
function scheduleScore(){
  var c=A(); if(!c) return;
  var sd=tempoStep(), total=SC.totalSteps();
  while(play.next<total && play.t0+play.next*sd < c.currentTime+0.15){
    var st=play.next, t=play.t0+st*sd;
    score.parts.forEach(function(p){ if(p.mute) return; p.notes.forEach(function(n){ if(n.step!==st) return; playNote(c,p.instrument,n.midi,t,n.len*sd*0.92,n.vel); }); });
    play.next++;
  }
  if(play.next>=total && c.currentTime>play.t0+total*sd+0.05){ if(play.loop){ play.t0+=total*sd; play.next=0; } else SC.stop(); }
}
function playNote(c,name,midi,t,dur,vel){
  var p=BY[name]; if(!p) return;
  var dest=playDest()||c.destination;
  steal();
  var v=build(c,dest,p,midi,clamp(vel,0.05,1),t,{src:'score'}); voices.push(v);
  var end=t+Math.max(0.05,dur);
  if(!v.oneShot||v.naturalEnd>end+v.r){ v.amp.gain.setTargetAtTime(0,end,Math.max(0.012,v.r/3)); v.endAt=end+v.r*1.5+0.05; stopAll(v,v.endAt+0.02); }
}
SC.play=function(loop){ var c=A(); if(!c) return false; SC.stop(); play.on=true; play.loop=!!loop; play.t0=c.currentTime+0.08; play.next=0; scheduleScore(); play.timer=setInterval(scheduleScore,25); emit('play',{on:true}); return true; };
SC.stop=function(){ if(play.timer) clearInterval(play.timer); play.timer=null; if(play.on){ play.on=false; voices.forEach(function(v){ if(v.src==='score') release(v,false); }); emit('play',{on:false}); } };
SC.playing=function(){ return play.on; };
SC.position=function(){ if(!play.on) return -1; return Math.floor((ctxNow()-play.t0)/tempoStep()); };
SC.mutePart=function(id,m){ score.parts.forEach(function(p){ if(p.id===id) p.mute=!!m; }); emit('score',{reason:'mute'}); };
SC.hearNote=function(id,midi){ var c=A(); if(!c) return; score.parts.forEach(function(p){ if(p.id===id) playNote(c,p.instrument,midi,c.currentTime+0.01,0.5,0.8); }); };

/* MIDI file export / import (standard MIDI file format 1, 96 PPQ, 16th step = 24 ticks) */
function vlq(v){ var b=[v&0x7f]; v>>=7; while(v>0){ b.unshift((v&0x7f)|0x80); v>>=7; } return b; }
function strBytes(s){ var o=[]; for(var i=0;i<s.length;i++) o.push(s.charCodeAt(i)&0x7f); return o; }
function chunk(data){ var h=strBytes('MTrk'), n=data.length; return h.concat([(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255],data); }
SC.exportMidi=function(){
  var ST=24, chunks=[], k=SC.key();
  var meta=vlq(0).concat([0xff,0x51,0x03]); var mpq=Math.round(60000000/(k.tempo||96)); meta=meta.concat([(mpq>>16)&255,(mpq>>8)&255,mpq&255]);
  meta=meta.concat(vlq(0),[0xff,0x58,0x04,score.beats,Math.round(Math.log(score.beatUnit)/Math.LN2),24,8]);
  meta=meta.concat(vlq(0),[0xff,0x2f,0x00]); chunks.push(chunk(meta));
  score.parts.forEach(function(p,idx){
    var nm=strBytes(p.instrument), data=vlq(0).concat([0xff,0x03,nm.length],nm), evs=[];
    var perc=BY[p.instrument]&&BY[p.instrument].clef==='percussion';
    p.notes.forEach(function(n){ evs.push({ t:n.step*ST, on:1, n:n.midi, v:Math.round(n.vel*127) }); evs.push({ t:(n.step+n.len)*ST, on:0, n:n.midi, v:0 }); });
    evs.sort(function(a,b){ return a.t-b.t||a.on-b.on; });
    var last=0, ch=perc?9:(idx%15>=9?idx%15+1:idx%15);
    evs.forEach(function(e){ data=data.concat(vlq(e.t-last)); last=e.t; data.push((e.on?0x90:0x80)|ch,e.n,e.v); });
    data=data.concat(vlq(0),[0xff,0x2f,0x00]); chunks.push(chunk(data));
  });
  var hdr=strBytes('MThd').concat([0,0,0,6,0,1,(chunks.length>>8)&255,chunks.length&255,0,96]), all=hdr;
  chunks.forEach(function(c){ all=all.concat(c); });
  return new Uint8Array(all);
};
var GM_PERC={35:'Symphony Concert Bass Drum',36:'Symphony Concert Bass Drum',38:'Symphony Concert Snare Drum',40:'Symphony Concert Snare Drum',49:'Symphony Crash Cymbals',57:'Symphony Crash Cymbals',51:'Symphony Suspended Cymbal',59:'Symphony Suspended Cymbal',81:'Symphony Triangle',80:'Symphony Triangle',54:'Symphony Tambourine',41:'Symphony Timpani',47:'Symphony Timpani'};
SC.importMidi=function(arrayBuffer){
  var md=lab.parseSMF(arrayBuffer), spt=(md.ppq||96)/24, added=0, parts=0;
  var list=md.tracks||[];
  list.forEach(function(ft){
    if(!ft.notes||!ft.notes.length) return;
    var inst=null, nm=String(ft.name||'');
    LIST.forEach(function(p){ if(!inst&&nm.indexOf(p.name)>=0) inst=p.name; });
    var drum=ft.notes.every(function(n){ return n.ch===9; });
    if(!inst) inst=drum?'Symphony Concert Snare Drum':(ORCH[parts%4].instruments[0].name);
    var id=SC.addPart(inst); parts++;
    var maxStep=0;
    ft.notes.forEach(function(n){
      var step=Math.round(n.tick/((md.ppq||96)/4)), len=Math.max(1,Math.round(n.dur/((md.ppq||96)/4)));
      var target=id, name=inst;
      if(drum&&GM_PERC[n.midi]){ name=GM_PERC[n.midi]; var ex=score.parts.filter(function(p){ return p.instrument===name; })[0]; target=ex?ex.id:SC.addPart(name); }
      var need=Math.ceil((step+1)/stepsPerBar()); if(need>score.bars) score.bars=Math.min(128,need);
      if(SC.addNote(target,step,drum&&BY[name]&&BY[name].clef==='percussion'?60:n.midi,len,0.8)) added++;
    });
  });
  saveScore(); emit('score',{reason:'import'});
  return { parts:parts, notes:added };
};

/* ---------------------------------------------------------------- sheet-music model (pure data; the view draws it) */
var LETTERS=['C','D','E','F','G','A','B'], LO=[0,2,4,5,7,9,11];
var MAJ_FIFTHS={0:0,7:1,2:2,9:3,4:4,11:5,6:6,1:7,5:-1,10:-2,3:-3,8:-4};
function keySig(){ var k=SC.key(), root=k.key%12, minor=/minor/i.test(k.scale||''); var maj=minor?(root+3)%12:root; return { fifths:MAJ_FIFTHS[maj]||0, minor:minor, root:root }; }
SC.keySignature=keySig;
var SHARP_ORDER=[3,0,4,1,5,2,6], FLAT_ORDER=[6,2,5,1,4,0,3];
function spell(midi,fifths){
  var pc=((midi%12)+12)%12, oct=Math.floor(midi/12)-1;
  var acc={}; if(fifths>0) for(var i=0;i<fifths;i++) acc[SHARP_ORDER[i]]=1; if(fifths<0) for(var j=0;j<-fifths;j++) acc[FLAT_ORDER[j]]=-1;
  for(var L=0;L<7;L++){ var nat=LO[L]; var a=acc[L]||0; if(((nat+a)%12+12)%12===pc){ return { letter:L, alter:a, oct:oct+(nat+a<0?1:0)-(nat+a>11?1:0), acc:false }; } }
  /* chromatic: prefer flats in flat keys, sharps otherwise */
  for(var L2=0;L2<7;L2++){ var d=fifths<0?-1:1; if(((LO[L2]+d)%12+12)%12===pc){ var o=oct; if(LO[L2]+d<0) o++; if(LO[L2]+d>11) o--; return { letter:L2, alter:(acc[L2]||0)+d, oct:o, acc:true, show:d }; } }
  return { letter:0, alter:0, oct:oct, acc:false };
}
SC.spell=spell;
/* durations in 16th steps -> note value */
var VALUES=[[16,'whole'],[12,'half',true],[8,'half'],[6,'quarter',true],[4,'quarter'],[3,'eighth',true],[2,'eighth'],[1,'16th']];
SC.values=VALUES.map(function(v){ return { steps:v[0], name:v[1], dotted:!!v[2] }; });
function splitDuration(len,posInBar,bar){
  var out=[];
  while(len>0){
    var toBar=bar-(posInBar%bar), chunkLen=Math.min(len,toBar), pick=VALUES[VALUES.length-1];
    for(var i=0;i<VALUES.length;i++){ if(VALUES[i][0]<=chunkLen){ pick=VALUES[i]; break; } }
    /* keep beat boundaries for rests/notes that start off the beat: simple greedy is acceptable for 16th grid */
    out.push({ steps:pick[0], value:pick[1], dotted:!!pick[2], offset:0 });
    len-=pick[0]; posInBar+=pick[0];
  }
  return out;
}
/* returns bars -> events [{step, steps, value, dotted, rest, notes:[{midi, spelling}]}] for one part */
SC.notation=function(id){
  var part=null; score.parts.forEach(function(p){ if(p.id===id) part=p; }); if(!part) return null;
  var bar=stepsPerBar(), total=SC.totalSteps(), ks=keySig(), p=BY[part.instrument]||{};
  var byStep={}; part.notes.forEach(function(n){ (byStep[n.step]=byStep[n.step]||[]).push(n); });
  var starts=Object.keys(byStep).map(Number).sort(function(a,b){ return a-b; });
  var bars=[], cursor=0, events=[];
  function pushRest(from,to){ if(to<=from) return; var pos=from; while(pos<to){ var inBar=pos%bar; var limit=Math.min(to,pos+(bar-inBar));
      /* split rests on beat boundaries */
      var beat=16/score.beatUnit; var pieces=splitDuration(limit-pos,pos,bar); var off=0; pieces.forEach(function(pc){ events.push({ step:pos+off, steps:pc.steps, value:pc.value, dotted:pc.dotted, rest:true, notes:[] }); off+=pc.steps; }); pos=limit; } }
  starts.forEach(function(s,i){
    if(s>=total) return;
    if(s>cursor) pushRest(cursor,s);
    if(s<cursor) return; /* overlapping chord member already consumed */
    var group=byStep[s], len=Math.min.apply(null,group.map(function(n){ return n.len; }));
    var next=starts[i+1]!=null?starts[i+1]:total; len=Math.min(len,next-s,total-s);
    var pieces=splitDuration(len,s,bar), off=0;
    pieces.forEach(function(pc,pi){ events.push({ step:s+off, steps:pc.steps, value:pc.value, dotted:pc.dotted, rest:false, tieToNext:pi<pieces.length-1, tieFromPrev:pi>0, notes:group.map(function(n){ var m=n.midi+(p.written||0); return { midi:n.midi, written:m, spelling:spell(m,ks.fifths) }; }) }); off+=pc.steps; });
    cursor=s+len;
  });
  if(cursor<total) pushRest(cursor,total);
  for(var b=0;b<score.bars;b++){ bars.push({ bar:b+1, events:events.filter(function(e){ return e.step>=b*bar&&e.step<(b+1)*bar; }) }); }
  return { part:part.id, instrument:part.instrument, clef:p.clef||'treble', keySignature:ks, beats:score.beats, beatUnit:score.beatUnit, stepsPerBar:bar, bars:bars };
};

/* ---------------------------------------------------------------- optional instrument-playing helper
   Local, rule-based (deterministic) arranger. OFF by default. Reads the song's key, scale, chord
   progression and tempo from Spark itself; writes a proposed MIDI part that the user previews,
   keeps, discards or undoes. No network, no model, nothing leaves the device. */
var HELP_KEY='sparkSynthHelperOnV1';
var helperOn=false; try{ helperOn=localStorage.getItem(HELP_KEY)==='1'; }catch(e){}
var proposal=null, undoStack=[];
var SCALES_H={'Major':[0,2,4,5,7,9,11],'Natural Minor':[0,2,3,5,7,8,10],'Dorian':[0,2,3,5,7,9,10],'Phrygian':[0,1,3,5,7,8,10],'Lydian':[0,2,4,6,7,9,11],'Mixolydian':[0,2,4,5,7,9,10],'Locrian':[0,1,3,5,6,8,10],'Major Pentatonic':[0,2,4,7,9],'Minor Pentatonic':[0,3,5,7,10]};
var PROGS_H={'I–V–vi–IV (pop)':[0,4,5,3],'i–VI–III–VII (epic minor)':[0,5,2,6],'I–IV–V–IV (classic)':[0,3,4,3],'vi–IV–I–V (anthem)':[5,3,0,4],'I–vi–IV–V (50s)':[0,5,3,4]};
var STYLES=[{id:'auto',name:'Match the instrument'},{id:'melody',name:'Melody'},{id:'bass',name:'Bass line'},{id:'chords',name:'Chords'},{id:'sustained',name:'Sustained harmony'},{id:'rhythm',name:'Percussion rhythm'}];
function songProg(){ try{ var P=lab.getP(); return PROGS_H[P.prog]||[0,4,5,3]; }catch(e){ return [0,4,5,3]; } }
function degMidi(deg,key,scale,base){ var iv=SCALES_H[scale]||SCALES_H.Major, n=iv.length; var o=Math.floor(deg/n), d=((deg%n)+n)%n; return base+key+iv[d]+o*12; }
function fitRange(m,range){ if(!range) return m; while(m<range[0]) m+=12; while(m>range[1]) m-=12; return m; }
function autoStyle(p){ if(!p) return 'melody'; if(p.clef==='percussion'||p.model==='timpani') return 'rhythm'; var g=p.group; if(g==='bass') return 'bass'; if(/Double Bass|Tuba|Bassoon/.test(p.name)) return 'bass'; if(/Section|Ensemble|Pad|Harp/.test(p.name)) return 'chords'; if(p.type==='analog'&&/Pad|Strings|Sweep/.test(p.name)) return 'sustained'; return 'melody'; }
function makeProposal(partId,opt){
  opt=opt||{}; var part=null; score.parts.forEach(function(p){ if(p.id===partId) part=p; }); if(!part) return null;
  var def=BY[part.instrument]||{}, k=SC.key(), prog=songProg(), bar=stepsPerBar(), bars=score.bars;
  var style=opt.style&&opt.style!=='auto'?opt.style:autoStyle(def), notes=[], range=def.range||[36,96];
  var seed=0; (part.instrument+k.key+k.scale+bars).split('').forEach(function(c){ seed=(seed*31+c.charCodeAt(0))>>>0; });
  function rnd(){ seed=(seed*1664525+1013904223)>>>0; return seed/4294967296; }
  for(var b=0;b<bars;b++){
    var deg=prog[b%prog.length], s0=b*bar;
    if(style==='bass'){
      var root=fitRange(degMidi(deg,k.key,k.scale,36),def.range||[28,55]);
      [0,bar/2].forEach(function(off,i){ notes.push({step:s0+Math.round(off), midi:i?fitRange(root+7>range[1]?root-5:root+7,range):root, len:Math.max(1,Math.round(bar/2)), vel:i?0.7:0.85}); });
    } else if(style==='chords'||style==='sustained'){
      [0,2,4].forEach(function(o,i){ var m=fitRange(degMidi(deg+o,k.key,k.scale,style==='sustained'?48:55),range); if(i&&notes.length&&notes[notes.length-1].midi===m) m+=12; notes.push({ step:s0, midi:m, len:bar, vel:0.7 }); });
    } else if(style==='rhythm'){
      var beat=Math.max(1,Math.round(16/score.beatUnit));
      if(def.model==='timpani'){ var t=fitRange(degMidi(deg,k.key,k.scale,36),range); notes.push({step:s0,midi:t,len:beat,vel:0.9}); if(b%2===1) notes.push({step:s0+bar-beat,midi:t,len:beat,vel:0.75}); }
      else { for(var s=0;s<bar;s+=beat){ notes.push({ step:s0+s, midi:60, len:Math.min(beat,2), vel:s===0?0.9:0.65 }); } if(/Snare/.test(def.name)){ notes=notes.filter(function(n){ return n.step<s0||((n.step-s0)/beat)%2===1; }); } }
    } else {
      /* melody: chord tones on the beats with stepwise passing notes, ending phrases on a chord tone */
      var beat2=Math.max(2,Math.round(16/score.beatUnit)), prev=null, pos=0, i2=0;
      while(pos<bar){
        var len=(pos===0||rnd()<0.6)?beat2:beat2/2; len=Math.max(1,Math.min(len,bar-pos));
        var tone=[0,2,4,1,2,5][Math.floor(rnd()*6)];
        var m=fitRange(degMidi(deg+tone,k.key,k.scale,60),range);
        if(prev!=null&&Math.abs(m-prev)>9) m+=m>prev?-12:12; m=fitRange(m,range);
        if(pos+len>=bar&&b%4===3) m=fitRange(degMidi(deg,k.key,k.scale,60),range);
        notes.push({ step:s0+pos, midi:m, len:len, vel:pos===0?0.85:0.75 }); prev=m; pos+=len; i2++;
      }
    }
  }
  var KN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  return { part:partId, instrument:part.instrument, style:style, styleName:(STYLES.filter(function(s){ return s.id===style; })[0]||{}).name||style, keyLabel:KN[k.key]+' '+k.scale, notes:notes };
}
var propTimer=null;
SC.helper={
  kind:'local rule-based arranger (no model, no network)',
  enabled:function(){ return helperOn; },
  enable:function(on){ helperOn=!!on; try{ localStorage.setItem(HELP_KEY,helperOn?'1':'0'); }catch(e){} if(!helperOn){ proposal=null; } emit('helper',{on:helperOn}); return helperOn; },
  styles:function(){ return STYLES.slice(); },
  suggest:function(partId,opt){ if(!helperOn) return null; proposal=makeProposal(partId,opt); emit('helper',{proposal:!!proposal}); return proposal?JSON.parse(JSON.stringify(proposal)):null; },
  proposal:function(){ return proposal?JSON.parse(JSON.stringify(proposal)):null; },
  preview:function(){ var c=A(); if(!helperOn||!proposal||!c) return false; SC.stop(); var sd=tempoStep(), t0=c.currentTime+0.05; proposal.notes.forEach(function(n){ playNote(c,proposal.instrument,n.midi,t0+n.step*sd,n.len*sd*0.92,n.vel); }); return true; },
  keep:function(){ if(!helperOn||!proposal) return false; var p=proposal; score.parts.forEach(function(x){ if(x.id===p.part){ undoStack.push({ part:x.id, notes:JSON.parse(JSON.stringify(x.notes)) }); x.notes=p.notes.map(function(n){ return { step:n.step, midi:n.midi, len:n.len, vel:n.vel }; }); } }); proposal=null; saveScore(); emit('score',{reason:'helperKeep'}); return true; },
  discard:function(){ proposal=null; emit('helper',{proposal:false}); return true; },
  canUndo:function(){ return undoStack.length>0; },
  undo:function(){ var u=undoStack.pop(); if(!u) return false; score.parts.forEach(function(x){ if(x.id===u.part) x.notes=u.notes; }); saveScore(); emit('score',{reason:'helperUndo'}); return true; }
};

RACK.status=function(){ return { version:VERSION, instruments:LIST.length, synths:SYNTHS.length, orchestra:ORCH.length, voices:voices.length, bendCents:bendCents, mod:modDepth, pedal:pedal, errors:RACK.log.errors.slice() }; };
emit('ready',{});
})();
