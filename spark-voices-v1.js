/* ================================================================
   SPARK VOICES v1 — the free instrument expansion (Trevor's order,
   Dec 4, 2026): as many instruments as we can add, for free.
   Every voice here is original synthesis made live in the browser
   through the lab's published door (saveCustomVoice) — the same
   door the Golden Engine uses. No samples, no recordings, no
   third-party audio, nothing to license: each recipe carries the
   Spark original-synthesis license line. Voices play everywhere
   Spark voices appear (play-voice select, bank grid, layers, MIDI).
   ================================================================ */
(function(){
"use strict";
var lab = window.galaSparkLab || null;
if(!lab || !lab.saveCustomVoice) return;
if(window.galaSparkVoicesV1) return;
window.galaSparkVoicesV1 = {version:'1.2.0'};
function lic(id){ return {type:'original-synthesis', author:'Trevor Galactic / Spark team (TNT)', created:'2026-12-04', samples:'none', ledger:'SPARK-VOICES#'+id}; }
var VOICES = [
 /* name, wave, attack, decay, sustain, filter cutoff */
 ['Velvet Keys','triangle',0.004,0.9,0.25,3200],
 ['Glass Piano','sine',0.002,1.6,0.05,5600],
 ['Moonlight Keys','triangle',0.01,1.2,0.3,2400],
 ['Aurora Pad','sawtooth',0.6,1.4,0.8,1500],
 ['Velvet String Pad','sawtooth',0.4,1.1,0.75,1900],
 ['Nebula Choir','triangle',0.8,1.6,0.85,1300],
 ['Round Bass','sine',0.005,0.5,0.5,600],
 ['Pulse Bass','square',0.004,0.35,0.4,800],
 ['Deep Sub Bass','sine',0.006,0.7,0.6,420],
 ['Starlight Lead','sawtooth',0.008,0.5,0.55,4600],
 ['Comet Lead','square',0.006,0.4,0.5,3800],
 ['Silk Lead','triangle',0.02,0.6,0.6,2800],
 ['Star Pluck','square',0.002,0.25,0,2800],
 ['Harp Pluck','triangle',0.002,0.9,0,3400],
 ['Music Box','sine',0.001,1.1,0,6200],
 ['Crystal Bells','sine',0.002,1.8,0,6800],
 ['Temple Bell','sine',0.003,2.4,0,2400],
 ['Galactic Strings','sawtooth',0.25,0.8,0.7,2100],
 ['Cello Glow','sawtooth',0.18,0.9,0.65,1200],
 ['Soft Brass','sawtooth',0.09,0.5,0.6,1600],
 ['Fanfare Brass','sawtooth',0.03,0.4,0.65,2600],
 ['Flute Air','sine',0.06,0.4,0.6,3000],
 ['Pan Flute','triangle',0.05,0.35,0.55,2600],
 ['Koto Spark','square',0.002,0.5,0,3600],
 ['Sitar Glow','sawtooth',0.004,1.3,0.1,2900],
 ['Chip Square','square',0.002,0.3,0.3,5000],
 ['Chip Arp','square',0.001,0.14,0.1,4200],
 ['Cosmic Harp','triangle',0.003,1.5,0.05,4800],
 ['Dream Organ','triangle',0.03,0.6,0.8,1800],
 ['Warm Rhodes','sine',0.003,1.0,0.3,2600],
 /* --- v1.1.0: orchestral, electronic and world families (Trevor: "all of the above") --- */
 ['Solo Violin','sawtooth',0.12,0.5,0.65,2600],
 ['Viola Warmth','sawtooth',0.15,0.6,0.65,2000],
 ['Double Bass','sawtooth',0.01,0.6,0.5,500],
 ['Oboe Song','square',0.07,0.4,0.6,2200],
 ['Clarinet Glow','square',0.05,0.45,0.6,1800],
 ['French Horn','sawtooth',0.14,0.6,0.65,1400],
 ['Trumpet Bright','sawtooth',0.04,0.4,0.6,3000],
 ['Trombone Deep','sawtooth',0.06,0.5,0.6,1100],
 ['Concert Harp','triangle',0.002,1.8,0,4200],
 ['Timpani Roll','sine',0.004,0.9,0.1,700],
 ['Supersaw Stack','sawtooth',0.01,0.4,0.6,5200],
 ['Acid Bass','sawtooth',0.003,0.3,0.2,900],
 ['Trance Lead','sawtooth',0.006,0.35,0.55,4800],
 ['LoFi Keys','triangle',0.005,0.8,0.3,1600],
 ['Neon Pluck','square',0.001,0.2,0,4600],
 ['Deep House Bass','sine',0.005,0.45,0.55,650],
 ['Cosmic Arp','square',0.001,0.12,0.08,4400],
 ['Analog Warm Pad','triangle',0.5,1.2,0.8,1700],
 ['Digital Glass','sine',0.002,1.4,0.1,6000],
 ['Sub Sine Drop','sine',0.004,0.5,0.4,300],
 ['Shakuhachi Air','sine',0.09,0.5,0.55,2400],
 ['Erhu Cry','sawtooth',0.1,0.5,0.6,2300],
 ['Oud Pluck','square',0.002,0.45,0,2700],
 ['Marimba Sun','sine',0.001,0.5,0,3800],
 ['Kalimba Rain','sine',0.001,0.7,0,4600],
 ['Steel Drum','sine',0.002,0.9,0,3400],
 ['Gamelan Shine','sine',0.002,1.6,0,5200],
 ['Duduk Breath','sawtooth',0.11,0.6,0.6,1500],
 ['Bagpipe Drone','sawtooth',0.05,0.5,0.7,1900],
 ['Rainstick Texture','triangle',0.02,1.1,0.05,5000],
 /* --- v1.2.0: the full symphony orchestra (Trevor: "add all the instruments it takes to make a symphony or an orchestra") --- */
 ['Piccolo','sine',0.03,0.35,0.55,5200],
 ['Concert Flute','sine',0.05,0.4,0.6,3400],
 ['English Horn','square',0.08,0.45,0.6,1900],
 ['Bassoon','square',0.06,0.5,0.55,1100],
 ['Contrabassoon','square',0.07,0.6,0.5,600],
 ['Bass Clarinet','square',0.05,0.5,0.6,1300],
 ['Soprano Saxophone','sawtooth',0.06,0.45,0.6,2500],
 ['Alto Saxophone','sawtooth',0.06,0.45,0.6,2300],
 ['Tenor Saxophone','sawtooth',0.07,0.5,0.6,1900],
 ['Baritone Saxophone','sawtooth',0.07,0.55,0.55,1300],
 ['Cornet','sawtooth',0.04,0.4,0.6,2800],
 ['Flugelhorn','sawtooth',0.06,0.45,0.6,1700],
 ['Euphonium','sawtooth',0.07,0.5,0.6,1200],
 ['Tuba','sawtooth',0.08,0.6,0.55,700],
 ['Full Brass Section','sawtooth',0.09,0.55,0.65,2000],
 ['Woodwind Choir','triangle',0.12,0.6,0.65,2100],
 ['Violin Section','sawtooth',0.16,0.6,0.7,2400],
 ['Viola Section','sawtooth',0.17,0.6,0.7,1900],
 ['Cello Section','sawtooth',0.16,0.65,0.7,1400],
 ['String Orchestra','sawtooth',0.2,0.7,0.75,2000],
 ['Symphony Tutti','sawtooth',0.14,0.7,0.75,2600],
 ['Orchestral Piano','triangle',0.003,1.3,0.15,3600],
 ['Celesta','sine',0.002,1.2,0,5800],
 ['Glockenspiel','sine',0.001,0.9,0,6600],
 ['Xylophone','square',0.001,0.3,0,4400],
 ['Vibraphone','sine',0.004,1.9,0.1,3200],
 ['Tubular Bells','sine',0.002,2.6,0,2600],
 ['Pipe Organ','triangle',0.04,0.7,0.85,2200],
 ['Choir Aah','triangle',0.35,0.9,0.8,1500],
 ['Orchestral Bass Drum','sine',0.003,0.7,0,300],
 ['Concert Snare','square',0.001,0.18,0,4800],
 ['Orchestra Cymbal','square',0.002,1.4,0,6400]
];
var n = 0;
VOICES.forEach(function(v, i){
  try{
    lab.saveCustomVoice({name:v[0], wave:v[1], a:v[2], d:v[3], s:v[4], fc:v[5], license:lic('SV1-' + (i + 1))});
    n++;
  }catch(e){}
});
window.galaSparkVoicesV1.registered = n;
})();
