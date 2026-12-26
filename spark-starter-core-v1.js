/* SPARK STARTER CORE v1 (SND-START-1) - Spark Instruments & Sound: beginner helpers so anyone can make a song from scratch.
   Base: trevorgalactic-hano/trevor-galactic main 86b77b2 (Dec 10, 2026). Loads after spark-sound-core-v1.js.
   UI-FREE CORE: no DOM in this file. Spark's existing page controls are reached only through window.galaSparkHost
   (spark-host-bridge-v1.js). Views (the Sound Lab "Start" tab today; Spark Mobile / Desktop layouts later) call this API
   and listen to its events: on(type, fn) -> unsubscribe; types: song, pattern, key, snap, progression, chord, loop,
   sound, tempo, undo.
   API: window.galaSparkStarter (same object as window.galaSparkLab.starter). Documented in API.md.
   It EXTENDS what Spark already has instead of duplicating it:
     - key + scale go through the song-key changer (SD.setSongKey: true transpose, undo) and Spark's own P.key/P.scale,
       which the piano roll, the keyboard dots and the chord wheel already read;
     - "snap to key" is Spark's own STAY IN KEY switch (piano roll + armed recording) plus the core keyboard and MIDI;
     - chord progressions write ordinary jam notes and can be played ON the chord wheel (its own wedges are pressed);
     - starter sounds are ordinary Spark voices (lab.registerInst), so they appear in the playing-voice list, the
       layer instrument picker, the keyboard and the string player;
     - multi-bar drum patterns use Live Clips slots (spark-instruments-dec7.js) and can chain bar to bar.
   Every sound and pattern here is original (SOUND-LICENSE.md rows START-*). No samples, no network calls. */
(function(){
'use strict';
if(window.galaSparkStarter) return;
var lab=window.galaSparkLab; if(!lab) return;
var VERSION='1.0.0';
function HOST(){ return window.galaSparkHost||null; }
var LST={};
function on(type,fn){ (LST[type]=LST[type]||[]).push(fn); return function(){ var a=LST[type]||[]; var i=a.indexOf(fn); if(i>=0) a.splice(i,1); }; }
function emit(type,d){ (LST[type]||[]).slice().concat((LST['*']||[]).map(function(f){ return function(x){ f(type,x); }; })).forEach(function(f){ try{ f(d); }catch(e){} }); }
function SD(){ return window.galaSparkDeepSpace||null; }
function SP(){ return window.galaSparkSoundPro||null; }
function clamp(v,lo,hi){ return v<lo?lo:(v>hi?hi:v); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function toast(m){ try{ var s=SD(); if(s&&s.toast) s.toast(m); }catch(e){} }
function P(){ try{ return lab.getP(); }catch(e){ return null; } }
function tracks(){ try{ return lab.getTracks()||[]; }catch(e){ return []; } }
var KEYS=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
var SCALES={'Major':[0,2,4,5,7,9,11],'Natural Minor':[0,2,3,5,7,8,10],'Dorian':[0,2,3,5,7,9,10],'Phrygian':[0,1,3,5,7,8,10],'Lydian':[0,2,4,6,7,9,11],'Mixolydian':[0,2,4,5,7,9,10],'Locrian':[0,1,3,5,6,8,10],'Major Pentatonic':[0,2,4,7,9],'Minor Pentatonic':[0,3,5,7,10]};
var PARENT={'Major Pentatonic':'Major','Minor Pentatonic':'Natural Minor'};   /* chords on a pentatonic use its parent scale */
var DRUMROWS=['kick','snare','hat','clap'];   /* the rows Spark's jam drum machine plays */
function lic(id,created){ return {type:'original-synthesis', author:'Trevor Galactic / Spark team (TNT)', created:created||'2026-12-10', samples:'none', ledger:'SOUND-LICENSE.md#'+id}; }

/* =====================================================================================================
   STARTER SOUNDS - original Spark voices in Spark's own recipe shape (waves, a, d, s, r, fc, vib)
   ===================================================================================================== */
var SOUNDS=[
 {id:'START-S01', name:'Starter Keys',    role:'chords', def:{fam:'spark-starter',waves:[['triangle',0,0.55],['sine',0,0.3],['sine',1200,0.1]],a:0.004,d:0.9,s:0.28,r:0.35,fc:3400}},
 {id:'START-S02', name:'Starter Pad',     role:'pad',    def:{fam:'spark-starter',waves:[['sawtooth',-7,0.3],['sawtooth',7,0.3],['triangle',-1200,0.22]],a:0.45,d:1.2,s:0.8,r:1.1,fc:1600}},
 {id:'START-S03', name:'Starter Bass',    role:'bass',   def:{fam:'spark-starter',waves:[['sine',0,0.75],['triangle',1200,0.16]],a:0.004,d:0.3,s:0.65,r:0.12,fc:900}},
 {id:'START-S04', name:'Starter Pluck',   role:'chords', def:{fam:'spark-starter',waves:[['square',0,0.3],['triangle',1200,0.2]],a:0.003,d:0.35,s:0,r:0.1,fc:2800}},
 {id:'START-S05', name:'Starter Lead',    role:'melody', def:{fam:'spark-starter',waves:[['sawtooth',0,0.4],['square',5,0.2]],a:0.01,d:0.25,s:0.65,r:0.15,fc:3600,vib:5.2}},
 {id:'START-S06', name:'Starter Bells',   role:'melody', def:{fam:'spark-starter',waves:[['sine',0,0.5],['sine',1902,0.15],['sine',2400,0.08]],a:0.002,d:1.4,s:0,r:0.5,fc:7000}},
 {id:'START-S07', name:'Starter Strings', role:'chords', def:{fam:'spark-starter',waves:[['sawtooth',-5,0.28],['sawtooth',5,0.28]],a:0.25,d:0.8,s:0.75,r:0.6,fc:2400,vib:4.8}},
 {id:'START-S08', name:'Starter Arp',     role:'arp',    def:{fam:'spark-starter',waves:[['square',0,0.3],['square',-6,0.18]],a:0.003,d:0.18,s:0.1,r:0.06,fc:3200}}
];
SOUNDS.forEach(function(s){ s.license=lic(s.id); });
var registered=false;
function registerSounds(){
  if(registered) return true;
  if(typeof lab.registerInst!=='function') return false;
  try{ SOUNDS.forEach(function(s){ lab.registerInst(s.name, s.def, {license:s.license}); }); registered=true; }catch(e){ return false; }
  return true;
}
registerSounds();

/* =====================================================================================================
   DRUM PATTERNS - 16 steps per bar; rows kick / snare / hat / clap ('x' = hit). Original patterns.
   ===================================================================================================== */
function P2(k,s,h,c){ return {kick:k, snare:s, hat:h, clap:c||'................'}; }
var PATTERNS=[
 {id:'pop-basic',     name:'Pop Basic',          genre:'Pop',       bpm:100, bars:[P2('x.......x.x.....','....x.......x...','x.x.x.x.x.x.x.x.')]},
 {id:'pop-fill',      name:'Pop with Fill',      genre:'Pop',       bpm:100, bars:[P2('x.......x.x.....','....x.......x...','x.x.x.x.x.x.x.x.'), P2('x.......x.x.....','....x.......x.xx','x.x.x.x.x.x.....')]},
 {id:'boombap',       name:'Boom Bap',           genre:'Hip-Hop',   bpm:90,  bars:[P2('x......x..x.....','....x.......x...','x.x.x.x.x.x.x.x.')]},
 {id:'boombap-swing', name:'Boom Bap Bounce',    genre:'Hip-Hop',   bpm:92,  bars:[P2('x......x..x.....','....x.......x...','x.x.x.x.x.x.x.x.'), P2('x.x....x..x..x..','....x.......x...','x.x.x.x.x.x.x.xx')]},
 {id:'trap-halftime', name:'Trap Halftime',      genre:'Trap',      bpm:140, bars:[P2('x......x..x.....','........x.......','xxxxxxxxxxxxxxxx','........x.......')]},
 {id:'trap-roll',     name:'Trap with Hat Run',  genre:'Trap',      bpm:140, bars:[P2('x......x..x.....','........x.......','xxxxxxxxxxxxxxxx','........x.......'), P2('x.....x...x..x..','........x.......','x.x.x.xxxxxxxxxx','........x.......')]},
 {id:'house-four',    name:'Four on the Floor',  genre:'House',     bpm:124, bars:[P2('x...x...x...x...','................','..x...x...x...x.','....x.......x...')]},
 {id:'house-groove',  name:'House Groove 4-Bar', genre:'House',     bpm:124, bars:[P2('x...x...x...x...','................','..x...x...x...x.','....x.......x...'), P2('x...x...x...x...','................','..x...x...x...xx','....x.......x...'), P2('x...x...x...x...','................','..x...x...x...x.','....x.......x...'), P2('x...x...x...x.x.','............xxxx','..x...x...x.....','....x...........')]},
 {id:'rock-steady',   name:'Rock Steady',        genre:'Rock',      bpm:110, bars:[P2('x.....x.x.......','....x.......x...','x.x.x.x.x.x.x.x.')]},
 {id:'rock-fill',     name:'Rock with Fill',     genre:'Rock',      bpm:112, bars:[P2('x.....x.x.......','....x.......x...','x.x.x.x.x.x.x.x.'), P2('x.....x.x.......','....x.....x.xxxx','x.x.x.x.x.......')]},
 {id:'rnb-slow',      name:'R&B Slow Jam',       genre:'R&B',       bpm:85,  bars:[P2('x......x.x...x..','....x.......x...','x.x.x.x.x.x.x.x.','....x.......x...')]},
 {id:'lofi-dusty',    name:'Lo-fi Dusty',        genre:'Lo-fi',     bpm:80,  bars:[P2('x......x..x..x..','....x.......x...','x.xxx.x.x.xxx.x.')]},
 {id:'dembow',        name:'Dembow',             genre:'Reggaeton', bpm:95,  bars:[P2('x...x...x...x...','...x..x....x..x.','x.x.x.x.x.x.x.x.')]},
 {id:'funk-16',       name:'Funk Sixteenths',    genre:'Funk',      bpm:105, bars:[P2('x..x..x...x..x..','....x..x.x..x...','xxxxxxxxxxxxxxxx')]},
 {id:'disco-offbeat', name:'Disco Offbeat',      genre:'Disco',     bpm:118, bars:[P2('x...x...x...x...','....x.......x...','..x...x...x...x.')]},
 {id:'dnb-two-step',  name:'Drum & Bass 2-Step', genre:'Drum & Bass',bpm:170, bars:[P2('x.........x.....','....x.......x...','x.x.x.x.x.x.x.x.'), P2('x.........x.x...','....x.......x..x','x.x.x.x.x.x.x.x.')]},
 {id:'afro-bounce',   name:'Afro Bounce',        genre:'Afrobeats', bpm:105, bars:[P2('x..x...x..x.....','......x.......x.','x.xxx.xxx.xxx.xx','...x..x....x..x.')]}
];
PATTERNS.forEach(function(p,i){ p.license=lic('START-D'+(i<9?'0':'')+(i+1)); p.ledger='START-D'+(i<9?'0':'')+(i+1); });
function patBar(bar){ var d={}; DRUMROWS.forEach(function(r){ var s=bar[r]||''; d[r]=[]; for(var i=0;i<16;i++) d[r].push(s.charAt(i)==='x'?1:0); }); return d; }
function eqfx(t){ try{ lab.eqOf(t); lab.fxOf(t); }catch(e){} return t; }
function rid(){ return Math.random().toString(36).slice(2,8); }
function mkTrack(inst,role,vol){ return eqfx({id:rid(), inst:inst, role:role, vol:vol==null?0.8:vol, mute:false, solo:false, drums:role==='drums'?patBar(PATTERNS[0].bars[0]):null, events:role==='drums'?null:[]}); }
function drumTrack(create){ var ts=tracks(); for(var i=0;i<ts.length;i++) if(ts[i].role==='drums'&&ts[i].drums) return ts[i]; if(!create) return null; if(ts.length>=30) return null; var t=mkTrack('Spark Kit','drums',0.85); ts.unshift(t); return t; }
var chain={on:false, track:null, bars:0, queuedFor:-1};
function applyDrumPattern(id,o){
  o=o||{};
  var p=null; PATTERNS.forEach(function(x){ if(x.id===id) p=x; }); if(!p) return null;
  var tr=o.track||drumTrack(true); if(!tr) return null;
  var bars=p.bars.map(patBar);
  var d7=window.galaInstrumentsDec7;
  /* bar 1 is the live grid; with Live Clips each bar also becomes a clip slot (4 max) so 2- and 4-bar patterns chain */
  if(bars.length>1&&d7&&d7.clips){
    var slots=[null,null,null,null]; bars.slice(0,4).forEach(function(b,i){ slots[i]={name:'Bar '+(i+1), data:b}; });
    tr.gclClips={v:1, slots:slots, playing:0, stopped:false};
    tr.drums=slots[0].data;
    chain={on:o.chain!==false, track:tr, bars:Math.min(4,bars.length), queuedFor:-1};
  } else { tr.drums=bars[0]; if(tr.gclClips&&tr.gclClips.slots){ tr.gclClips.slots[0]={name:'Main',data:tr.drums}; tr.gclClips.playing=0; tr.gclClips.stopped=false; } if(chain.track===tr) chain.on=false; }
  tr.starterPattern=p.id;
  if(o.setTempo) setTempo(p.bpm);
  refresh();
  return {id:p.id, name:p.name, bars:bars.length, loadedBars:Math.min(bars.length,(d7&&d7.clips)?4:1), chained:!!(chain.on&&chain.track===tr), track:tr.id};
}
/* bar-to-bar chaining through Live Clips: queue the next bar's slot mid-bar so it lands on the next downbeat */
setInterval(function(){
  if(!chain.on||!chain.track||!window.galaSparkPlaying) { chain.queuedFor=-1; return; }
  var d7=window.galaInstrumentsDec7; if(!d7||!d7.clips) return;
  var step=window.galaSparkStep|0, c=chain.track.gclClips; if(!c) return;
  if(step>=8&&step<14&&chain.queuedFor!==c.playing){ var next=((c.playing|0)+1)%chain.bars; chain.queuedFor=c.playing; try{ d7.clips.queue(chain.track,next); }catch(e){} }
  if(step<8) chain.queuedFor=-1;
},20);

/* =====================================================================================================
   KEY + SCALE (through the key changer) and SNAP (Spark's STAY IN KEY + Sound Lab keys + MIDI)
   ===================================================================================================== */
function syncSelectsSilently(root,scale){
  var h=HOST(); if(h&&h.syncKeySelects) h.syncKeySelects(root,scale);      /* silently: a change event would make Spark regenerate notes */
  try{ if(window.SparkKeys&&SparkKeys.setSongKey) SparkKeys.setSongKey(root, (scale==='Major'||scale==='Mixolydian'||scale==='Major Pentatonic')?'major':'minor'); }catch(e){}
}
function getKey(){ var p=P()||{key:0,scale:'Major'}; var r=((+p.key)%12+12)%12; return {root:r, name:KEYS[r], scale:p.scale, label:KEYS[r]+' '+p.scale}; }
function setKey(root,scale,o){
  o=o||{}; var p=P(); if(!p) return null;
  if(typeof root==='string'&&isNaN(+root)) root=Math.max(0,KEYS.indexOf(root.replace('\u266F','#'))); root=((Math.round(+root)||0)%12+12)%12;
  if(!SCALES[scale]) scale=p.scale||'Major';
  var minorish=/Minor|Dorian/.test(scale);
  var s=SD();
  if(o.transpose!==false&&s&&typeof s.setSongKey==='function'){
    s.setSongKey(root, minorish?'minor':'major');                 /* the key changer: true transpose + undo */
  } else { p.key=root; }
  if(p.scale!==scale){
    p.scale=scale;
    if(o.snapNotes!==false) snapAll();                            /* modes like Dorian: fold any note that left the scale */
  }
  syncSelectsSilently(root,scale);
  try{ lab.saveProj(); }catch(e){}
  refresh();
  return getKey();
}
function snapTrack(tr){ var n=0; if(!tr||tr.role==='drums'||!tr.events) return 0; tr.events.forEach(function(e){ var m=lab.snapToKey(e.midi); if(m!==e.midi){ e.midi=m; n++; } }); return n; }
function snapAll(){ var n=0; tracks().forEach(function(t){ n+=snapTrack(t); }); try{ var s=SD(); var so=s&&s.song&&s.song(); if(so&&so.tracks) so.tracks.forEach(function(t){ n+=snapTrack(t); }); }catch(e){} return n; }
function setSnap(on){
  on=!!on;
  var h=HOST(); if(h&&h.setStayInKey) h.setStayInKey(on);
  var sp=SP(); if(sp&&sp.setSnap) sp.setSnap(on);
  return on;
}
function getSnap(){ var h=HOST(); var sp=SP(); return {stayInKey:h&&h.stayInKey?h.stayInKey():null, keysAndMidi:sp&&sp.getSnap?sp.getSnap():null}; }

/* =====================================================================================================
   CHORD PROGRESSIONS - degrees in the song's scale (diatonic triads)
   ===================================================================================================== */
var PROGRESSIONS=[
 {id:'pop',      name:'I\u2013V\u2013vi\u2013IV',   feel:'Pop',              deg:[0,4,5,3], engine:'I\u2013V\u2013vi\u2013IV (pop)'},
 {id:'fifties',  name:'I\u2013vi\u2013IV\u2013V',   feel:'50s / doo-wop',    deg:[0,5,3,4], engine:'I\u2013vi\u2013IV\u2013V (50s)'},
 {id:'anthem',   name:'vi\u2013IV\u2013I\u2013V',   feel:'Anthem',           deg:[5,3,0,4], engine:'vi\u2013IV\u2013I\u2013V (anthem)'},
 {id:'classic',  name:'I\u2013IV\u2013V\u2013IV',   feel:'Classic rock',     deg:[0,3,4,3], engine:'I\u2013IV\u2013V\u2013IV (classic)'},
 {id:'uplift',   name:'I\u2013IV\u2013vi\u2013V',   feel:'Uplifting',        deg:[0,3,5,4]},
 {id:'ballad',   name:'I\u2013iii\u2013IV\u2013V',  feel:'Ballad',           deg:[0,2,3,4]},
 {id:'jazzpop',  name:'ii\u2013V\u2013I\u2013vi',   feel:'Jazzy / R&B',      deg:[1,4,0,5]},
 {id:'epic',     name:'i\u2013VI\u2013III\u2013VII',feel:'Epic minor',       deg:[0,5,2,6], engine:'i\u2013VI\u2013III\u2013VII (epic minor)', minor:true},
 {id:'minorloop',name:'i\u2013iv\u2013VII\u2013III',feel:'Moody hip-hop',    deg:[0,3,6,2], minor:true},
 {id:'minorrock',name:'i\u2013VII\u2013VI\u2013VII',feel:'Minor rock',       deg:[0,6,5,6], minor:true},
 {id:'sad',      name:'i\u2013VI\u2013iv\u2013v',   feel:'Sad / cinematic',  deg:[0,5,3,4], minor:true},
 {id:'vamp',     name:'i\u2013IV vamp',             feel:'Funk / Dorian',    deg:[0,3,0,3], mode:'Dorian'}
];
var lastProg=null;
function chordScale(){ var p=P()||{scale:'Major'}; return PARENT[p.scale]||p.scale||'Major'; }
function chordOf(deg,oct){
  var p=P()||{key:0}; var sc=SCALES[chordScale()]||SCALES.Major, n=sc.length;
  function m(d){ var o=Math.floor(d/n), i=((d%n)+n)%n; return (oct==null?48:oct)+(+p.key)+sc[i]+o*12; }
  var notes=[m(deg),m(deg+2),m(deg+4)];
  var third=(notes[1]-notes[0]+12)%12, fifth=(notes[2]-notes[0]+12)%12;
  var q=third===4?'major':(fifth===6?'dim':'minor');
  return {root:notes[0], notes:notes, quality:q, pc:((notes[0]%12)+12)%12};
}
function voiced(notes){ /* close voicing folded into C4..B4 region */ return notes.map(function(x){ while(x<55) x+=12; while(x>72) x-=12; return x; }).sort(function(a,b){ return a-b; }); }
/* a minor progression in a major key plays in the relative minor (vi = i); a major one in a minor key plays in the
   relative major (III = I); the Dorian vamp in a major key starts on ii. So every progression stays in the song's key. */
function degShift(prog){
  var fam=chordScale(); var majorish=(fam==='Major'||fam==='Mixolydian');
  if(prog.mode==='Dorian') return (fam==='Dorian'||!majorish)?0:1;
  if(prog.minor) return majorish?5:0;
  return majorish?0:2;
}
function progChords(prog){ var sh=degShift(prog); return prog.deg.map(function(d){ return chordOf(d+sh,48); }); }
function findProg(id){ var p=null; PROGRESSIONS.forEach(function(x){ if(x.id===id) p=x; }); return p; }
function melodicTrack(roles,create,sound){
  var ts=tracks();
  for(var r=0;r<roles.length;r++){ for(var i=0;i<ts.length;i++){ if(ts[i].role===roles[r]&&ts[i].events) return ts[i]; } }
  if(!create||ts.length>=100) return null;
  registerSounds();
  var t=mkTrack(sound||'Starter Keys',roles[0],0.6); ts.push(t); return t;
}
function chordEvents(chords,rhythm){
  var ev=[];
  chords.forEach(function(ch,ci){
    var v=voiced(ch.notes), s0=ci*4;
    if(rhythm==='pulse'){ [0,2].forEach(function(o){ v.forEach(function(m){ ev.push({step:s0+o,midi:m,len:2}); }); }); }
    else if(rhythm==='stabs'){ [1,3].forEach(function(o){ v.forEach(function(m){ ev.push({step:s0+o,midi:m,len:1}); }); }); }
    else v.forEach(function(m){ ev.push({step:s0,midi:m,len:4}); });
  });
  return ev;
}
function applyProgression(id,o){
  o=o||{}; var prog=findProg(id); if(!prog) return null;
  registerSounds();
  var chords=progChords(prog);
  var tr=o.track||melodicTrack(['chords','pad'],true,o.sound||'Starter Keys'); if(!tr) return null;
  tr.events=chordEvents(chords,o.rhythm||'hold');
  var bassDone=false;
  if(o.bass!==false){ var b=melodicTrack(['bass'],!!o.addBass,'Starter Bass'); if(b){ b.events=loopEvents('pulse-bass',prog); bassDone=true; } }
  lastProg=prog;
  var p=P(); if(p&&prog.engine){ p.prog=prog.engine; var h=HOST(); if(h&&h.setProgressionSelect) h.setProgressionSelect(prog.engine); }   /* Spark's DJ / re-write follow it too (set silently) */
  try{ lab.saveProj(); }catch(e){}
  refresh();
  return {id:prog.id, name:prog.name, chords:chords.map(chordLabel), track:tr.id, bass:bassDone};
}
var MAJ_N={0:'C',7:'G',2:'D',9:'A',4:'E',11:'B',6:'G\u266d',1:'D\u266d',8:'A\u266d',3:'E\u266d',10:'B\u266d',5:'F'};
var MIN_N={9:'Am',4:'Em',11:'Bm',6:'F\u266fm',1:'C\u266fm',8:'G\u266fm',3:'E\u266dm',10:'B\u266dm',5:'Fm',0:'Cm',7:'Gm',2:'Dm'};
function chordLabel(ch){ return ch.quality==='major'?MAJ_N[ch.pc]:(ch.quality==='minor'?MIN_N[ch.pc]:(MIN_N[ch.pc].replace('m','')+'\u00B0')); }
/* the chord wheel (Play > Chords): find a wedge by the label its own text shows */
/* the wheel label for a chord (the wheel has no diminished ring: dim uses the minor wedge) */
function wheelLabel(ch){ return ch.quality==='major'?MAJ_N[ch.pc]:MIN_N[ch.pc]; }
function wheelWedge(ch){ var h=HOST(); var lb=wheelLabel(ch); return (h&&h.wheel&&h.wheel.has(lb))?lb:null; }   /* a label, or null */
function press(label,type){ var h=HOST(); if(!h||!h.wheel) return; if(type==='pointerdown') h.wheel.down(label); else h.wheel.up(label); }
var playTimers=[];
function releaseWedge(){ var w=playState.wedge; if(!w) return; playState.wedge=null;
  if(playState.latched){ press(w,'pointerdown'); press(w,'pointerup'); }   /* a latched wedge: a second tap lets it go */
  else press(w,'pointerup');                                               /* still held: just let go (under 400 ms, so no latch) */
  playState.latched=false; }
function stopProgression(){ playTimers.forEach(clearTimeout); playTimers=[]; releaseWedge(); playState.notes.forEach(function(m){ try{ var sp=SP(); if(sp) sp.engine.noteOff('prog'+m,'starter'); }catch(e){} }); playState.notes=[]; playState.on=false; }
var playState={on:false, wedge:null, latched:false, notes:[], used:'none'};
/* play a progression once: on the chord wheel when it is on screen (its wedges light + latch), else straight to the engine */
function playProgression(id,o){
  o=o||{}; var prog=findProg(id)||lastProg; if(!prog) return null;
  stopProgression();
  var chords=progChords(prog), p=P()||{tempo:96};
  var beatMs=60000/(o.bpm||p.tempo||96), chordMs=(o.beatsPerChord||4)*beatMs;
  var hw=HOST(); var useWheel=o.wheel!==false&&!!wheelWedge(chords[0])&&!!(hw&&hw.wheel&&hw.wheel.visible());
  playState.on=true; playState.used=useWheel?'wheel':'engine';
  chords.forEach(function(ch,i){
    playTimers.push(setTimeout(function(){
      emit('chord',{index:i,label:chordLabel(ch),notes:voiced(ch.notes),on:useWheel?'wheel':'engine'});
      if(useWheel){
        releaseWedge();
        var w=wheelWedge(ch); if(!w) return;
        press(w,'pointerdown'); playState.wedge=w; playState.latched=false;
        if(chordMs>=500){
          /* a long chord: hold >= 400 ms so the wheel latches it (the wedge stays lit); a second tap releases it */
          playTimers.push(setTimeout(function(){ if(playState.wedge===w){ press(w,'pointerup'); playState.latched=true; } },430));
        } else {
          /* a short chord: a plain press, let go just before the next chord (no latch) */
          playTimers.push(setTimeout(function(){ if(playState.wedge===w){ press(w,'pointerup'); playState.wedge=null; } },Math.max(60,Math.min(360,chordMs-40))));
        }
      } else {
        var sp=SP(); playState.notes.forEach(function(m){ if(sp) sp.engine.noteOff('prog'+m,'starter'); }); playState.notes=[];
        voiced(ch.notes).forEach(function(m){ if(sp&&sp.engine){ sp.engine.noteOn(m,0.7,{src:'starter',key:'prog'+m,inst:o.sound||undefined}); playState.notes.push(m); } else { try{ lab.perfKey(m); }catch(e){} } });
      }
    }, i*chordMs));
  });
  playTimers.push(setTimeout(stopProgression, chords.length*chordMs+20));
  return {id:prog.id, chords:chords.map(chordLabel), on:playState.used, ms:Math.round(chords.length*chordMs)};
}

/* =====================================================================================================
   LOOPS - short original parts, written in the song's key over the current progression
   ===================================================================================================== */
function curProg(){ if(lastProg) return lastProg; var p=P(); var hit=null; if(p) PROGRESSIONS.forEach(function(x){ if(x.engine===p.prog) hit=x; }); return hit||PROGRESSIONS[0]; }
var LOOPS=[
 {id:'pulse-bass',   name:'Pulse Bass',    role:'bass',   sound:'Starter Bass'},
 {id:'octave-bass',  name:'Octave Bass',   role:'bass',   sound:'Starter Bass'},
 {id:'walking-bass', name:'Walking Bass',  role:'bass',   sound:'Starter Bass'},
 {id:'orbit-arp',    name:'Orbit Arp',     role:'arp',    sound:'Starter Arp'},
 {id:'cascade-arp',  name:'Cascade Arp',   role:'arp',    sound:'Starter Arp'},
 {id:'pad-wash',     name:'Pad Wash',      role:'pad',    sound:'Starter Pad'},
 {id:'pluck-stabs',  name:'Pluck Stabs',   role:'chords', sound:'Starter Pluck'},
 {id:'string-swell', name:'String Swell',  role:'chords', sound:'Starter Strings'},
 {id:'star-hook',    name:'Star Hook',     role:'melody', sound:'Starter Lead'},
 {id:'bell-sparkle', name:'Bell Sparkle',  role:'melody', sound:'Starter Bells'}
];
LOOPS.forEach(function(l,i){ l.ledger='START-L'+(i<9?'0':'')+(i+1); l.license=lic(l.ledger); });
function loopEvents(id,prog){
  prog=prog||curProg(); var ch=progChords(prog), ev=[];
  function bassRoot(c){ var r=c.root; while(r>47) r-=12; while(r<36) r+=12; return r; }
  ch.forEach(function(c,ci){
    var s0=ci*4, r=bassRoot(c), v=voiced(c.notes);
    switch(id){
      case 'pulse-bass': [0,2].forEach(function(o){ ev.push({step:s0+o,midi:r,len:2}); }); break;
      case 'octave-bass': [0,1,2,3].forEach(function(o){ ev.push({step:s0+o,midi:o%2?r+12:r,len:1}); }); break;
      case 'walking-bass': { var sc=c.notes.map(function(x){ return x-c.root+r; }); ev.push({step:s0,midi:sc[0],len:1},{step:s0+1,midi:sc[1],len:1},{step:s0+2,midi:sc[2],len:1},{step:s0+3,midi:lab.snapToKey(sc[2]+2),len:1}); break; }
      case 'orbit-arp': [0,1,2,3].forEach(function(o){ ev.push({step:s0+o,midi:v[o%3]+12,len:1}); }); break;
      case 'cascade-arp': [0,2].forEach(function(o,j){ ev.push({step:s0+o,midi:v[2-j]+12,len:2}); }); break;
      case 'pad-wash': v.forEach(function(m){ ev.push({step:s0,midi:m,len:4}); }); break;
      case 'pluck-stabs': [1,3].forEach(function(o){ v.forEach(function(m){ ev.push({step:s0+o,midi:m,len:1}); }); }); break;
      case 'string-swell': v.forEach(function(m){ ev.push({step:s0,midi:m,len:4}); }); break;
      case 'star-hook': { var top=v[2]+12, mid=v[1]+12; var shape=ci%2?[[0,mid,1],[2,top,2]]:[[0,top,1],[1,mid,1],[2,v[0]+12,2]]; shape.forEach(function(x){ ev.push({step:s0+x[0],midi:x[1],len:x[2]}); }); break; }
      case 'bell-sparkle': ev.push({step:s0+(ci%2?2:0),midi:v[2]+24,len:2}); break;
    }
  });
  return ev;
}
function addLoop(id,o){
  o=o||{}; var L=null; LOOPS.forEach(function(x){ if(x.id===id) L=x; }); if(!L) return null;
  var ts=tracks(); if(ts.length>=100) return null;
  registerSounds();
  var t=mkTrack(o.sound||L.sound,L.role,o.vol==null?roleVol(L.role):o.vol); t.events=loopEvents(id,o.progression?findProg(o.progression):null); t.starterLoop=id;
  ts.push(t); try{ lab.saveProj(); }catch(e){} refresh();
  return {id:L.id, name:L.name, track:t.id, role:L.role, sound:t.inst, notes:t.events.length};
}
function roleVol(r){ return {drums:0.85,bass:0.8,chords:0.55,pad:0.45,melody:0.7,arp:0.5}[r]||0.7; }
function addSound(name,o){
  o=o||{}; var s=null; SOUNDS.forEach(function(x){ if(x.name===name||x.id===name) s=x; }); if(!s) return null;
  registerSounds();
  var map={chords:'pad-wash',pad:'pad-wash',bass:'pulse-bass',melody:'star-hook',arp:'orbit-arp'};
  var loop=o.loop||map[s.role]||'pad-wash';
  return addLoop(loop,{sound:s.name});
}
function useSound(name,where){
  registerSounds();
  var s=null; SOUNDS.forEach(function(x){ if(x.name===name||x.id===name) s=x; }); if(!s) return false;
  try{ if(window.SparkKeys&&SparkKeys.selectInstrument) SparkKeys.selectInstrument('voice',s.name); }catch(e){}   /* keyboard, wheel and string player all play SparkKeys' instrument */
  var h=HOST(); if(h&&h.setStringsSound) h.setStringsSound(s.name); emit('sound',{used:s.name});
  return true;
}

/* =====================================================================================================
   STARTER SONG - genre + tempo + key in one call
   ===================================================================================================== */
var GENRES=[
 {id:'pop',      name:'Pop',          tempo:100, scale:'Major',         pattern:'pop-fill',      prog:'pop',       parts:[['pulse-bass'],['pluck-stabs'],['pad-wash'],['star-hook']]},
 {id:'hiphop',   name:'Hip-Hop',      tempo:90,  scale:'Natural Minor', pattern:'boombap-swing', prog:'minorloop', parts:[['octave-bass'],['pad-wash','Starter Keys'],['bell-sparkle']]},
 {id:'trap',     name:'Trap',         tempo:140, scale:'Natural Minor', pattern:'trap-roll',     prog:'epic',      parts:[['pulse-bass'],['bell-sparkle'],['pad-wash']]},
 {id:'house',    name:'House',        tempo:124, scale:'Natural Minor', pattern:'house-groove',  prog:'sad',       parts:[['octave-bass'],['pluck-stabs'],['pad-wash'],['orbit-arp']]},
 {id:'rnb',      name:'R&B',          tempo:85,  scale:'Major',         pattern:'rnb-slow',      prog:'jazzpop',   parts:[['walking-bass'],['string-swell','Starter Keys'],['bell-sparkle']]},
 {id:'lofi',     name:'Lo-fi',        tempo:80,  scale:'Dorian',        pattern:'lofi-dusty',    prog:'vamp',      parts:[['walking-bass'],['string-swell','Starter Keys'],['pad-wash']]},
 {id:'rock',     name:'Rock',         tempo:112, scale:'Major',         pattern:'rock-fill',     prog:'classic',   parts:[['octave-bass'],['pluck-stabs','Starter Strings'],['star-hook']]},
 {id:'reggaeton',name:'Reggaeton',    tempo:95,  scale:'Natural Minor', pattern:'dembow',        prog:'epic',      parts:[['pulse-bass'],['pluck-stabs'],['star-hook']]},
 {id:'funk',     name:'Funk',         tempo:105, scale:'Dorian',        pattern:'funk-16',       prog:'vamp',      parts:[['octave-bass'],['pluck-stabs','Starter Keys'],['orbit-arp']]},
 {id:'disco',    name:'Disco',        tempo:118, scale:'Major',         pattern:'disco-offbeat', prog:'uplift',    parts:[['octave-bass'],['string-swell'],['orbit-arp']]},
 {id:'dnb',      name:'Drum & Bass',  tempo:170, scale:'Natural Minor', pattern:'dnb-two-step',  prog:'epic',      parts:[['pulse-bass'],['pad-wash'],['cascade-arp']]},
 {id:'afro',     name:'Afrobeats',    tempo:105, scale:'Major',         pattern:'afro-bounce',   prog:'uplift',    parts:[['pulse-bass'],['pluck-stabs'],['bell-sparkle']]}
];
var undoSnap=null;
function snapshot(){ var p=P()||{}; undoSnap={tracks:JSON.stringify(tracks()), P:{key:p.key,scale:p.scale,prog:p.prog,tempo:p.tempo}}; }
function undo(){
  if(!undoSnap) return false; var u=undoSnap; undoSnap=null;
  try{ var live=tracks(), back=JSON.parse(u.tracks); live.length=0; back.forEach(function(t){ live.push(t); }); }catch(e){}
  var p=P(); if(p){ p.key=u.P.key; p.scale=u.P.scale; p.prog=u.P.prog; syncSelectsSilently(p.key,p.scale); var h=HOST(); if(h&&h.setProgressionSelect) h.setProgressionSelect(p.prog); setTempo(u.P.tempo); }
  chain.on=false; try{ lab.saveProj(); }catch(e){} refresh(); return true;
}
function setTempo(bpm){
  bpm=clamp(Math.round(+bpm||96),70,170);    /* Spark's tempo control runs 70..170 BPM */
  var p=P(); if(p) p.tempo=bpm;
  var h=HOST(); if(h&&h.setTempo) h.setTempo(bpm); emit('tempo',{bpm:bpm});
  return bpm;
}
function createSong(o){
  o=o||{}; var g=null; GENRES.forEach(function(x){ if(x.id===o.genre||x.name===o.genre) g=x; }); if(!g) g=GENRES[0];
  registerSounds();
  snapshot();
  try{ if(window.galaSparkPlaying&&lab.stopJam) lab.stopJam(); }catch(e){}
  chain={on:false,track:null,bars:0,queuedFor:-1}; lastProg=null;
  var root=o.key==null?0:(typeof o.key==='string'?KEYS.indexOf(o.key.replace('\u266F','#')):((+o.key)%12+12)%12); if(root<0) root=0;
  var scale=SCALES[o.scale]?o.scale:g.scale;
  var p=P(); if(p){ p.key=root; p.scale=scale; } syncSelectsSilently(root,scale);
  var bpm=setTempo(o.tempo||g.tempo);
  var live=tracks(); live.length=0;
  var dr=mkTrack('Spark Kit','drums',0.85); live.push(dr);
  var pr=findProg(g.prog); lastProg=pr;
  var parts=[];
  g.parts.forEach(function(x){ var L=null; LOOPS.forEach(function(l){ if(l.id===x[0]) L=l; }); if(!L) return; var t=mkTrack(x[1]||L.sound,L.role,roleVol(L.role)); t.events=loopEvents(L.id,pr); t.starterLoop=L.id; live.push(t); parts.push({loop:L.id,sound:t.inst,role:L.role}); });
  var pat=applyDrumPattern(g.pattern,{track:dr});
  if(p&&pr.engine){ p.prog=pr.engine; var h2=HOST(); if(h2&&h2.setProgressionSelect) h2.setProgressionSelect(pr.engine); }
  try{ lab.saveProj(); }catch(e){}
  refresh();
  var s=SD(); var view=(s&&s.viewKind)?s.viewKind():'jam';
  return {genre:g.id, name:g.name, tempo:bpm, key:KEYS[root], scale:scale, progression:pr.name, chords:progChords(pr).map(chordLabel), drums:pat, parts:parts, layers:live.length, view:view,
    note:view==='prod'?'A full production song is loaded; the starter song is in the jam (loop) layers. Arrange shows the production until you switch to the jam.':null};
}

function refresh(){
  try{ lab.renderTracks(); }catch(e){}
  var s=SD(); if(!s) return;
  ['renderArrange','renderMixer','renderRail','renderPads'].forEach(function(f){ try{ if(typeof s[f]==='function') s[f](); }catch(e){} });
}


/* =====================================================================================================
   PUBLIC API
   ===================================================================================================== */
var API=window.galaSparkStarter={
  version:VERSION,
  /* drums */
  drumPatterns:function(genre){ return PATTERNS.filter(function(p){ return !genre||p.genre===genre; }).map(function(p){ return {id:p.id,name:p.name,genre:p.genre,bars:p.bars.length,bpm:p.bpm,ledger:p.ledger}; }); },
  drumGenres:function(){ var g=[]; PATTERNS.forEach(function(p){ if(g.indexOf(p.genre)<0) g.push(p.genre); }); return g; },
  applyDrumPattern:applyDrumPattern,
  setPatternChain:function(on){ chain.on=!!on&&!!chain.track; return chain.on; },
  /* key, scale, snap */
  keys:function(){ return KEYS.slice(); }, scales:function(){ return Object.keys(SCALES); },
  getKey:getKey, setKey:setKey, setSnap:setSnap, getSnap:getSnap,
  snapNote:function(m){ return lab.snapToKey(m); }, snapTrack:snapTrack, snapAll:function(){ var n=snapAll(); try{ lab.saveProj(); }catch(e){} refresh(); return n; },
  /* chords */
  progressions:function(){ return PROGRESSIONS.map(function(p){ return {id:p.id,name:p.name,feel:p.feel,minor:!!p.minor,chords:progChords(p).map(chordLabel)}; }); },
  chordsOf:function(id){ var p=findProg(id); return p?progChords(p).map(function(c){ return {label:chordLabel(c),notes:voiced(c.notes),quality:c.quality}; }):null; },
  applyProgression:applyProgression, playProgression:playProgression, stopProgression:stopProgression,
  /* loops + sounds */
  loops:function(){ return LOOPS.map(function(l){ return {id:l.id,name:l.name,role:l.role,sound:l.sound,ledger:l.ledger}; }); },
  addLoop:addLoop, loopEvents:function(id,progId){ return loopEvents(id,progId?findProg(progId):null); },
  sounds:function(){ return SOUNDS.map(function(s){ return {id:s.id,name:s.name,role:s.role,license:clone(s.license)}; }); },
  addSound:addSound, useSound:useSound, registered:function(){ return registerSounds(); },
  /* songs */
  genres:function(){ return GENRES.map(function(g){ return {id:g.id,name:g.name,tempo:g.tempo,scale:g.scale,pattern:g.pattern,progression:g.prog}; }); },
  createSong:createSong, setTempo:setTempo, undo:undo
};
/* every change a view may want to repaint on is announced as an event with the method's result */
API.on=on;
[['applyDrumPattern','pattern'],['setKey','key'],['setSnap','snap'],['applyProgression','progression'],['addLoop','loop'],['addSound','sound'],['createSong','song'],['undo','undo'],['stopProgression','progression-stop']].forEach(function(x){
  var f=API[x[0]]; API[x[0]]=function(){ var r=f.apply(this,arguments); emit(x[1],{call:x[0],args:Array.prototype.slice.call(arguments).filter(function(a){ return typeof a!=='object'||a===null||Array.isArray(a); }),result:r}); return r; };
});
API.state=function(){ return { key:getKey(), snap:getSnap(), tempo:(P()||{}).tempo, playing:playState.on&&playTimers.length>0, playingOn:playState.used, chainOn:chain.on, canUndo:!!undoSnap }; };
lab.starter=API;
})();
