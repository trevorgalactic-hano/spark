/* ================================================================
   SPARK NEW SYNTHESIZERS v1.0.0 · Dec 23, 2026 · Trevor: "Make a few new synthesizers with different instruments to choose from inside of them."
   Additive rung. Three new synthesizers, each with its own instrument list:
     Aurora Synth  — glass / air tones      (Aurora Glass Lead, Aurora Polar Pad, Aurora Northern Bass, Aurora Ice Pluck, Aurora Halo Choir)
     Ember Synth   — warm / driven tones   (Ember Lead, Ember Hearth Keys, Ember Coal Bass, Ember Spark Pluck, Ember Brass Stab)
     Tide Synth    — deep / moving tones   (Tide Lead, Tide Deep Pad, Tide Reef Bass, Tide Foam Bells, Tide Undertow Keys)
   Every instrument is an original synthesized voice in Spark's own voice recipe (oscillator waves, envelope, filter),
   registered through galaSparkLab.registerInst, so it plays from the keyboard, chord player, MIDI path and layers like every
   other Spark voice, and is saved with the song the same way. No samples are used.
   ================================================================ */
(function(){
'use strict';
if (window.sparkNewSynthsV1) return;
var S = window.sparkNewSynthsV1 = { version: '1.0.0', date: 'Dec 23, 2026', errors: [] };
var SYNTHS = [
 { id: 'aurora', name: 'Aurora Synth', instruments: [
   { name: 'Aurora Glass Lead',    def: { waves: [['sine',0,0.5],['triangle',7,0.22],['sine',1200,0.12]], a: 0.012, d: 0.35, s: 0.62, r: 0.28, fc: 6200, vib: 5.4 } },
   { name: 'Aurora Polar Pad',     def: { waves: [['sawtooth',-9,0.24],['sawtooth',9,0.24],['sine',-1200,0.25]], a: 0.7, d: 1.4, s: 0.82, r: 1.6, fc: 1800 } },
   { name: 'Aurora Northern Bass', def: { waves: [['sine',0,0.7],['square',-1200,0.12],['triangle',0,0.18]], a: 0.006, d: 0.28, s: 0.7, r: 0.14, fc: 760 } },
   { name: 'Aurora Ice Pluck',     def: { waves: [['triangle',0,0.45],['sine',1900,0.14]], a: 0.002, d: 0.22, s: 0.04, r: 0.12, fc: 5200 } },
   { name: 'Aurora Halo Choir',    def: { waves: [['sine',0,0.42],['triangle',-6,0.2],['triangle',6,0.2],['sine',700,0.06]], a: 0.38, d: 0.9, s: 0.78, r: 1.2, fc: 2600, vib: 4.6 } } ] },
 { id: 'ember', name: 'Ember Synth', instruments: [
   { name: 'Ember Lead',        def: { waves: [['sawtooth',0,0.42],['sawtooth',11,0.22],['square',-1200,0.1]], a: 0.008, d: 0.22, s: 0.7, r: 0.16, fc: 3100, vib: 5.8 } },
   { name: 'Ember Hearth Keys', def: { waves: [['triangle',0,0.5],['square',3,0.12],['sine',1200,0.1]], a: 0.004, d: 0.8, s: 0.32, r: 0.34, fc: 2800 } },
   { name: 'Ember Coal Bass',   def: { waves: [['sawtooth',0,0.5],['sine',-1200,0.4]], a: 0.003, d: 0.24, s: 0.6, r: 0.1, fc: 620 } },
   { name: 'Ember Spark Pluck', def: { waves: [['square',0,0.3],['sawtooth',-5,0.18]], a: 0.002, d: 0.16, s: 0.02, r: 0.08, fc: 3600 } },
   { name: 'Ember Brass Stab',  def: { waves: [['sawtooth',-4,0.34],['sawtooth',4,0.34],['square',0,0.08]], a: 0.03, d: 0.3, s: 0.55, r: 0.18, fc: 2200 } } ] },
 { id: 'tide', name: 'Tide Synth', instruments: [
   { name: 'Tide Lead',          def: { waves: [['triangle',0,0.46],['sawtooth',6,0.16],['sine',1200,0.08]], a: 0.02, d: 0.4, s: 0.66, r: 0.3, fc: 3800, vib: 4.2 } },
   { name: 'Tide Deep Pad',      def: { waves: [['sine',0,0.5],['sawtooth',-12,0.16],['sawtooth',12,0.16],['triangle',-1200,0.2]], a: 0.9, d: 1.6, s: 0.85, r: 1.8, fc: 1300 } },
   { name: 'Tide Reef Bass',     def: { waves: [['sine',0,0.78],['triangle',0,0.2]], a: 0.005, d: 0.35, s: 0.72, r: 0.16, fc: 540 } },
   { name: 'Tide Foam Bells',    def: { waves: [['sine',0,0.46],['sine',1902,0.16],['sine',2800,0.06]], a: 0.002, d: 1.6, s: 0, r: 0.7, fc: 7600 } },
   { name: 'Tide Undertow Keys', def: { waves: [['triangle',0,0.42],['sine',-5,0.22],['sine',1200,0.12]], a: 0.01, d: 1.1, s: 0.36, r: 0.5, fc: 2100 } } ] }
];
S.synths = SYNTHS;
function lab(){ return window.galaSparkLab || null; }
function register(){
  var L = lab(); if (!L || typeof L.registerInst !== 'function') return false;
  var n = 0;
  SYNTHS.forEach(function(sy){ sy.instruments.forEach(function(ins){
    var def = {}; for (var k in ins.def) def[k] = ins.def[k]; def.fam = 'spark-synth-' + sy.id;
    try { if (L.registerInst(ins.name, def, { license: 'Original synthesized Spark voice — ' + sy.name })) n++; } catch(e){ S.errors.push(String(e)); }
  }); });
  S.registered = n; return n > 0;
}
function choose(name){
  var pv = document.getElementById('playVoice');
  if (pv) { pv.value = name; try { pv.dispatchEvent(new Event('change', { bubbles: true })); } catch(e){} }
  try { if (window.SparkKeys && SparkKeys.selectInstrument) SparkKeys.selectInstrument('voice', name); } catch(e){}
  S.current = name;
  var m = document.getElementById('sksMsg'); if (m) m.textContent = name + ' is selected. Play the keyboard to hear it.';
  Array.prototype.forEach.call(document.querySelectorAll('#sksPanel [data-inst]'), function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-inst') === name)); });
}
S.choose = choose;
function build(){
  if (document.getElementById('sksPanel')) return;
  var st = document.createElement('style'); st.id = 'sparkNewSynthsStyle';
  st.textContent = '#sksBtn,#sksBtnP{min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;border:1px solid #39d5e8;background:#101826;color:#7deefc;font:inherit;cursor:pointer;flex:none}' +
    '#sksPanel{position:fixed;z-index:99989;left:12px;top:60px;width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 80px);overflow:auto;background:#0d1018;color:#e8e2cc;border:1px solid #39d5e8;border-radius:14px;padding:12px;font-size:14px}' +
    '#sksPanel[hidden]{display:none}#sksPanel h2{margin:0;font-size:18px;color:#7deefc}#sksPanel h3{margin:12px 0 6px;font-size:15px;color:#FFD968}' +
    '#sksPanel button{min-height:44px;min-width:44px;margin:3px;padding:6px 10px;border-radius:9px;border:1px solid #C9A227;background:#1b1b26;color:#ffe9a8;font:inherit;cursor:pointer}' +
    '#sksPanel button[aria-pressed="true"]{background:#C9A227;color:#0b1026;font-weight:700}#sksPanel .sks-head{display:flex;justify-content:space-between;align-items:center}' +
    '@media (prefers-reduced-motion:reduce){#sksPanel *{transition:none!important;animation:none!important}}';
  document.head.appendChild(st);
  var p = document.createElement('div'); p.id = 'sksPanel'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Synthesizers');
  var head = document.createElement('div'); head.className = 'sks-head'; var h = document.createElement('h2'); h.textContent = 'Synthesizers'; head.appendChild(h);
  var cl = document.createElement('button'); cl.type = 'button'; cl.textContent = 'Close'; cl.addEventListener('click', function(){ p.hidden = true; }); head.appendChild(cl); p.appendChild(head);
  SYNTHS.forEach(function(sy){
    var hh = document.createElement('h3'); hh.textContent = sy.name; p.appendChild(hh);
    var row = document.createElement('div'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', sy.name + ' instruments');
    sy.instruments.forEach(function(ins){ var b = document.createElement('button'); b.type = 'button'; b.textContent = ins.name; b.setAttribute('data-inst', ins.name); b.setAttribute('data-synth', sy.id); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function(){ choose(ins.name); }); row.appendChild(b); });
    p.appendChild(row);
  });
  var m = document.createElement('p'); m.id = 'sksMsg'; m.setAttribute('role', 'status'); m.textContent = 'Choose an instrument, then play the keyboard.'; p.appendChild(m);
  document.body.appendChild(p);
  function addBtn(anchor, id){ if (!anchor || document.getElementById(id)) return; var b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = 'Synths'; b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', function(){ p.hidden = !p.hidden; }); anchor.parentNode.insertBefore(b, anchor); }
  var tries = 0; (function place(){ addBtn(document.getElementById('skaBtn') || document.getElementById('sdExport'), 'sksBtn'); addBtn(document.getElementById('skaBtnP') || document.getElementById('sdMenuP'), 'sksBtnP');
    if ((!document.getElementById('sksBtn') || !document.getElementById('sksBtnP')) && tries++ < 40) setTimeout(place, 500); })();
}
function boot(){ var n = 0; (function go(){ if (register()) { build(); return; } if (n++ < 40) setTimeout(go, 300); })(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
