/* SPARK SOUND CORE v1 (SND-PRO-1) - Spark Instruments & Sound, Dec 10, 2026. Base: trevorgalactic-hano/trevor-galactic main 86b77b2.
   UI-FREE CORE: no DOM in this file. It owns the logic and state; views (the Sound Lab drawer today, Spark Mobile and Spark
   Desktop layouts later) only call this API and listen to its events. Spark's existing page controls are reached only
   through window.galaSparkHost (spark-host-bridge-v1.js), which a different shell can replace.
   Parts, each guarded so a missing piece never breaks the page:
     1. VOICE ENGINE  - gated polyphonic voices for live playing: velocity (amp curve + filter), anti-click envelopes
                        (linear attack from 0, exponential decay, release that ends at exactly 0), voice limit with
                        stealing, retrigger, sustain pedal, pitch bend, mod-wheel vibrato, A4 tuning reference.
     2. WEB MIDI      - device and channel filter, note on/off with velocity, CC64 sustain, CC1 mod, 14-bit pitch bend,
                        CC120/123 panic, hot-plug, a clear 'unsupported' status where Web MIDI is missing (Safari, iOS).
     3. KEYBOARD STATE- held notes by source (pointer, typing key, focus, API), octave, velocity, touch-velocity curve,
                        snap to key, typing map. The existing SparkKeys keyboard gets held notes + velocity.
     4. METRONOME     - six original click voices, accent level, volume, count-in; clicks are scheduled by the Spark
                        Engine v1 clock on the audio clock (needs the 6-line spark-clock.js hook in the patch).
     5. MIXER         - per-layer volume, pan, mute, solo with smooth (click-free) gates, correct solo logic (mute wins;
                        the layer rail's "solo play" wins while it lasts), peak meters from Deep Space's analysers.
   Events: on(type, fn) -> unsubscribe. Types: note, keyboard, settings, midi, pedal, bend, metronome, mixer, error.
   No samples, no network calls, no analytics. Every sound here is original synthesis (SOUND-LICENSE.md rows SPRO-*). */
(function(){
'use strict';
if(window.galaSparkSoundPro) return;
var lab=window.galaSparkLab; if(!lab) return;
var VERSION='1.0.0';
var SP=window.galaSparkSoundPro={ version:VERSION, log:{steal:0, midi:[], errors:[]} };
window.galaSparkSoundCore=SP;
/* ---- events: the views' only way to learn about changes ---- */
var LST={};
SP.on=function(type,fn){ (LST[type]=LST[type]||[]).push(fn); return function(){ var a=LST[type]||[]; var i=a.indexOf(fn); if(i>=0) a.splice(i,1); }; };
function emit(type,detail){ var a=(LST[type]||[]).slice(), b=(LST['*']||[]).slice(); a.forEach(function(f){ try{ f(detail); }catch(e){} }); b.forEach(function(f){ try{ f(type,detail); }catch(e){} }); }
SP.emit=emit;
function oops(where,e){ SP.log.errors.push(where+': '+(e&&e.message||e)); if(SP.log.errors.length>40) SP.log.errors.shift(); emit('error',{where:where,message:String(e&&e.message||e)}); }
function HOST(){ return window.galaSparkHost||null; }
function clamp(v,lo,hi){ return v<lo?lo:(v>hi?hi:v); }
function num(v,d){ v=+v; return isFinite(v)?v:d; }
function ctx(){ try{ return lab.ac()||null; }catch(e){ return null; } }
function SD(){ return window.galaSparkDeepSpace||null; }
function toast(m){ try{ var s=SD(); if(s&&s.toast) s.toast(m); }catch(e){} }
function reopen(why){ try{ var d=window.galaInstrumentsDec7; if(d&&d.reopenGate) d.reopenGate(why); }catch(e){} }
var NAMES=['C','C\u266F','D','D\u266F','E','F','F\u266F','G','G\u266F','A','A\u266F','B'];
function noteName(m){ return NAMES[((m%12)+12)%12]+(Math.floor(m/12)-1); }

/* ---------------- settings (device-local) ---------------- */
var SKEY='galaSparkSoundProV1';
var S={ vel:0.8, touchVel:true, bend:2, a4:440, maxVoices:24, snap:false, clickVoice:'galactic', clickVol:0.55, accent:1.0, kbBase:60, midiIn:'', midiCh:0 };
try{ var sv=JSON.parse(localStorage.getItem(SKEY)||'null'); if(sv&&typeof sv==='object'){ Object.keys(S).forEach(function(k){ if(sv[k]!==undefined&&typeof sv[k]===typeof S[k]) S[k]=sv[k]; }); } }catch(e){}
S.maxVoices=clamp(S.maxVoices|0,4,64); S.a4=clamp(S.a4,415,466); S.bend=clamp(S.bend|0,1,12); S.vel=clamp(S.vel,0.05,1);
function saveS(){ try{ localStorage.setItem(SKEY,JSON.stringify(S)); }catch(e){} emit('settings',SP.settings()); }
SP.settings=function(){ return JSON.parse(JSON.stringify(S)); };

/* =====================================================================================================
   1. VOICE ENGINE
   ===================================================================================================== */
/* Per-family polish for LIVE playing only (the jam/song renders keep Spark's own playTone, so saved songs sound
   exactly as before). env = filter-envelope depth (x cutoff), kt = filter key-tracking, q = resonance. */
var FAM={ lead:{env:1.6,kt:0.35,q:0.9}, keys:{env:1.2,kt:0.3,q:0.6}, arp:{env:1.5,kt:0.3,q:0.8}, bass:{env:1.4,kt:0.15,q:0.8},
  pad:{env:0.25,kt:0.2,q:0.5}, strings:{env:0.3,kt:0.25,q:0.5}, wind:{env:0.4,kt:0.3,q:0.6}, brass:{env:0.9,kt:0.3,q:0.7},
  perc:{env:0.6,kt:0.2,q:0.6}, custom:{env:0.8,kt:0.25,q:0.7}, 'spark-starter':{env:1.0,kt:0.3,q:0.7} };
var DEF_INST={fam:'keys',waves:[['triangle',0,0.6],['sine',0,0.3]],a:0.005,d:0.5,s:0.35,r:0.25,fc:3200};
var voices=[], seq=0, bendCents=0, modDepth=0, pedal=false;
var liveOwner={ name:'Sound Lab live keys', spsLive:true };   /* a chain owner: flat EQ/FX into Spark's master */
function hz(m){ return S.a4*Math.pow(2,(m-69)/12); }
function velAmp(v){ return Math.pow(clamp(v,0,1),1.6); }          /* perceptual velocity curve */
function velFilt(v){ return 0.35+0.65*Math.pow(clamp(v,0,1),0.8); }
function instDef(name){
  var d=null;
  try{ if(lab.getInst) d=lab.getInst(name); }catch(e){}
  return d;
}
function currentVoiceName(){
  try{ var k=window.SparkKeys; if(k&&k.getInstrument){ var gi=k.getInstrument(); if(gi&&gi.kind==='voice'&&gi.name) return gi.name; } }catch(e){}
  var h=HOST(), pv=h&&h.voiceSelectValue?h.voiceSelectValue():null; return pv||'Star Lead';
}
function currentKit(){ try{ var k=window.SparkKeys; if(k&&k.getInstrument){ var gi=k.getInstrument(); if(gi&&gi.kind==='kit') return gi.name; } }catch(e){} return null; }
function armed(){ try{ var a=lab.armTrack&&lab.armTrack(); return a||null; }catch(e){ return null; } }
function destFor(tr){
  try{ if(tr) { var d=lab.chainDest(tr); if(d) return d; } }catch(e){}
  try{ var d2=lab.chainDest(liveOwner); if(d2) return d2; }catch(e){}
  var c=ctx(); return c?c.destination:null;
}
function snapIfOn(m, forceSnap){
  if(!(S.snap||forceSnap)) return m;
  try{ return lab.snapToKey(m); }catch(e){ return m; }
}
/* build one voice on any BaseAudioContext (live or offline) */
function buildVoice(c, dest, def, midi, vel, t){
  var fam=FAM[def.fam]||FAM.custom;
  var a=Math.max(0.003,num(def.a,0.01)), d=Math.max(0.02,num(def.d,0.3)), s=clamp(num(def.s,0.5),0,1), r=Math.max(0.03,num(def.r,0.15));
  var f=c.createBiquadFilter(); f.type='lowpass'; f.Q.value=fam.q;
  var kt=Math.pow(2,(midi-60)/12*fam.kt);
  var cut=clamp(num(def.fc,3000)*kt*velFilt(vel),80,18000);
  var peakCut=clamp(cut*(1+fam.env*vel),80,18000);
  f.frequency.setValueAtTime(peakCut,t);
  f.frequency.exponentialRampToValueAtTime(cut,t+a+d);
  var g=c.createGain();
  var peak=0.26*velAmp(vel);
  var sus=Math.max(0.0005,peak*s);
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(peak,t+a);                       /* anti-click: attack starts at exactly 0 */
  g.gain.exponentialRampToValueAtTime(sus,t+a+d);
  var oneShot=s<0.02;
  if(oneShot){ g.gain.linearRampToValueAtTime(0,t+a+d+0.02); }  /* plucks end at exactly 0 by themselves */
  f.connect(g); g.connect(dest);
  var oscs=[], waves=(def.waves&&def.waves.length)?def.waves:DEF_INST.waves;
  var vib=null;
  if(def.vib||modDepth>0){
    vib={o:c.createOscillator(), g:c.createGain()}; vib.o.frequency.value=def.vib||5.5;
    var depth=(def.vib?8:0)+modDepth*30;                         /* cents */
    vib.g.gain.setValueAtTime(0,t); vib.g.gain.linearRampToValueAtTime(depth,t+0.35);   /* delayed vibrato onset */
    vib.o.connect(vib.g); vib.o.start(t);
  }
  waves.forEach(function(w,i){
    var o=c.createOscillator(); o.type=w[0]||'sine'; o.frequency.value=hz(midi);
    var drift=waves.length>1?((i%2?1:-1)*0.9):0;                    /* small fixed spread, no randomness */
    o.detune.value=num(w[1],0)+drift+bendCents; o._base=num(w[1],0)+drift;
    if(vib) vib.g.connect(o.detune);
    var og=c.createGain(); og.gain.value=num(w[2],0.5)/Math.max(1,Math.sqrt(waves.length)*0.85);
    o.connect(og); og.connect(f); o.start(t); oscs.push(o);
  });
  var v={ id:++seq, midi:midi, vel:vel, c:c, g:g, f:f, oscs:oscs, vib:vib, t0:t, a:a, d:d, r:r, peak:peak, sus:sus, released:false, sustained:false, oneShot:oneShot, endAt:oneShot?t+a+d+0.03:Infinity };
  if(oneShot){ stopNodes(v,v.endAt+0.01); }
  return v;
}
function stopNodes(v,at){ v.oscs.forEach(function(o){ try{ o.stop(at); }catch(e){} }); if(v.vib){ try{ v.vib.o.stop(at); }catch(e){} } }
function rampOff(v,t,dur){
  var p=v.g.gain;
  try{
    if(typeof p.cancelAndHoldAtTime==='function') p.cancelAndHoldAtTime(t);
    else { var cur=p.value; p.cancelScheduledValues(t); p.setValueAtTime(cur,t); }
    p.exponentialRampToValueAtTime(0.0004,t+dur);
    p.linearRampToValueAtTime(0,t+dur+0.012);                       /* release ends at exactly 0: no click */
  }catch(e){ try{ p.setTargetAtTime(0,t,dur/4); }catch(e2){} }
  v.endAt=Math.min(v.endAt,t+dur+0.015);
  stopNodes(v,t+dur+0.03);
}
function release(v,fast){
  if(v.released) return;
  v.released=true; v.sustained=false;
  var c=v.c, t=c.currentTime;
  rampOff(v,t,fast?0.006:v.r);
}
function prune(){ var now=(ctx()||{currentTime:0}).currentTime; voices=voices.filter(function(v){ return v.c!==ctx() ? false : v.endAt>now; }); }
function steal(){
  /* victim order: oldest released, then oldest sustained by the pedal, then oldest held */
  var pick=null;
  [function(v){ return v.released; },function(v){ return v.sustained; },function(){ return true; }].some(function(test){
    voices.forEach(function(v){ if(!pick && test(v)) pick=v; }); return !!pick; });
  if(pick){ release(pick,true); pick.stolen=true; voices.splice(voices.indexOf(pick),1); SP.log.steal++; }
}
/* public noteOn: returns a voice handle id (or 0 when it could not sound) */
function noteOn(midi, vel, o){
  o=o||{};
  var c=ctx(); if(!c) return 0;
  reopen('soundpro');
  midi=Math.round(clamp(midi,0,127)); vel=clamp(vel==null?S.vel:vel,0.01,1);
  var kit=o.kit!==undefined?o.kit:(o.inst?null:currentKit());
  if(kit){ return drumFor(midi,vel); }
  var name=o.inst||currentVoiceName();
  var t=c.currentTime+0.002;
  if(window.galaGoldenV1&&window.galaGoldenV1.owns&&window.galaGoldenV1.owns(name)){
    /* Golden voices have their own full patch: one-shot at the played velocity (they cannot be gated from outside) */
    try{ window.galaGoldenV1.hook(c, destFor(o.track||armedMelodic()), name, midi, t, 0.9, 0.9*velAmp(vel)/velAmp(0.8)); }catch(e){ oops('golden',e); }
    return -1;
  }
  var def=instDef(name);
  if(!def){ if(!lab.getInst) def=DEF_INST; else return 0; }
  if(!def.waves){ return 0; }
  prune();
  var src=o.src||'api';
  voices.slice().forEach(function(v){ if(v.midi===midi&&v.src===src&&!v.released){ release(v,true); voices.splice(voices.indexOf(v),1); } });  /* retrigger */
  while(voices.length>=S.maxVoices) steal();
  var v;
  try{ v=buildVoice(c, destFor(o.track||armedMelodic()), def, midi, vel, t); }catch(e){ oops('voice',e); return 0; }
  v.src=src; v.key=o.key!=null?o.key:midi; v.inst=name;
  voices.push(v);
  return v.id;
}
function armedMelodic(){ var a=armed(); return (a&&a.role!=='drums')?a:null; }
function noteOff(key, src){
  src=src||'api';
  voices.forEach(function(v){
    if(v.key!==key||v.src!==src||v.released) return;
    if(pedal){ v.sustained=true; return; }
    release(v,false);
  });
}
function allOff(hard){ voices.forEach(function(v){ release(v,!!hard); }); voices=[]; pedal=false; }
function setPedal(on){
  var was=pedal; pedal=!!on; if(was!==pedal) emit('pedal',{on:pedal});
  if(!pedal) voices.forEach(function(v){ if(v.sustained) release(v,false); });
}
function setBend(norm){            /* norm -1..+1 */
  bendCents=clamp(norm,-1,1)*S.bend*100; emit('bend',{cents:bendCents});
  var now=(ctx()||{currentTime:0}).currentTime;
  voices.forEach(function(v){ if(v.released) return; v.oscs.forEach(function(o){ try{ o.detune.setTargetAtTime(o._base+bendCents,now,0.004); }catch(e){} }); });
}
function setMod(norm){ modDepth=clamp(norm,0,1); }
var DRUMS=['kick','snare','hat','clap','tom','ohat','shaker','rim','cowbell','crash','ride','conga','sub808','zap','timpani'];
function drumFor(midi,vel){
  var piece=DRUMS[((midi-S.kbBase)%DRUMS.length+DRUMS.length)%DRUMS.length];
  try{ lab.perfDrum(piece); }catch(e){ oops('drum',e); }
  return -1;
}
SP.engine={ noteOn:noteOn, noteOff:noteOff, allOff:allOff, setPedal:setPedal, setBend:setBend, setMod:setMod,
  voices:function(){ prune(); return voices.map(function(v){ return {id:v.id, midi:v.midi, vel:+v.vel.toFixed(3), released:v.released, sustained:v.sustained, src:v.src, inst:v.inst}; }); },
  get pedal(){ return pedal; }, get bendCents(){ return bendCents; },
  setMaxVoices:function(n){ S.maxVoices=clamp(n|0,4,64); saveS(); return S.maxVoices; },
  setTuning:function(a4){ S.a4=clamp(+a4||440,415,466); saveS(); return S.a4; },
  setBendRange:function(st){ S.bend=clamp(st|0,1,12); saveS(); return S.bend; },
  hz:hz, velAmp:velAmp,
  /* test/inspection: render one note offline and report click metrics (first/last samples, max step) */
  renderNote:function(o){
    o=o||{}; var sr=48000, len=Math.round(sr*(o.seconds||1.2));
    var oc=new OfflineAudioContext(1,len,sr);
    var def=o.def||instDef(o.inst||'Star Lead')||DEF_INST;
    var v=buildVoice(oc, oc.destination, def, o.midi||60, o.vel==null?0.8:o.vel, 0);
    var offAt=o.offAt==null?0.5:o.offAt;
    /* schedule the release as rampOff would at offAt */
    var p=v.g.gain; var held=v.sus; if(v.oneShot) held=0;
    if(!v.oneShot){ p.setValueAtTime(held,offAt); p.exponentialRampToValueAtTime(0.0004,offAt+v.r); p.linearRampToValueAtTime(0,offAt+v.r+0.012); stopNodes(v,offAt+v.r+0.03); }
    return oc.startRendering().then(function(buf){
      var d=buf.getChannelData(0), maxStep=0, peak=0, lastNZ=0;
      for(var i=1;i<d.length;i++){ var st=Math.abs(d[i]-d[i-1]); if(st>maxStep) maxStep=st; var a=Math.abs(d[i]); if(a>peak) peak=a; if(a>1e-6) lastNZ=i; }
      var onsetStep=0; for(var j=1;j<Math.min(d.length,Math.round(sr*0.002));j++){ onsetStep=Math.max(onsetStep,Math.abs(d[j]-d[j-1])); }
      var endWin=0; var endIdx=lastNZ; for(var k=Math.max(1,endIdx-48);k<=endIdx;k++){ endWin=Math.max(endWin,Math.abs(d[k])); }
      var rise=0, n05=Math.round(sr*0.0005); for(var q=0;q<n05;q++){ rise=Math.max(rise,Math.abs(d[q])); }
      return { rise05msRatio:peak>0?rise/peak:0, first:Math.abs(d[0]), onsetMaxStep2ms:onsetStep, maxStep:maxStep, peak:peak, tailEndSec:lastNZ/sr, last1msPeak:endWin };
    });
  }
};

/* ---- the existing SparkKeys keyboard: held notes + velocity (no line of it is edited) ----
   SparkKeys calls lab.perfKey(m, name) for a press and then recorder.note(true, m) synchronously; on release it
   calls recorder.note(false, m). We sound a gated voice in perfKey and close it on note(false). Any other caller of
   perfKey (no recorder note follows) gets a short one-shot, the same length the original perfKey played. */
var origPerfKey=lab.perfKey, pkPending={}, nextVel=null;   /* nextVel: a caller's own velocity (the string player passes one) */
function capture(m){
  var a=armedMelodic(); if(!a||!window.galaSparkPlaying) return null;
  var step=-1; try{ step=lab.curPlayStep(); }catch(e){} if(step<0) return null;
  var dup=false; (a.events||[]).forEach(function(e){ if(e.step===step&&e.midi===m) dup=true; });
  if(dup) return null;
  var ev={step:step,midi:m,len:1}; a.events.push(ev);
  try{ lab.saveProj(); lab.renderTracks(); }catch(e){}
  return {ev:ev, track:a, step:step, t0:(ctx()||{currentTime:0}).currentTime};
}
function showPlayed(m,raw){ var h=HOST(); if(h&&h.showPlayed) h.showPlayed('\uD83C\uDFB5 You played: '+noteName(m)+(raw!=null&&raw!==m?' (snapped from '+noteName(raw)+' to stay in key)':'')); }
var heldCap={};
if(typeof origPerfKey==='function'){
  lab.perfKey=function(mRaw, instOverride){
    if(!S.enabledKeys || !lab.getInst) return origPerfKey.apply(this,arguments);
    var a=armedMelodic(); var h=HOST(); var sik=h&&h.stayInKey?h.stayInKey():null;
    var m=(a&&(sik==null||sik))||S.snap ? snapIfOn(mRaw,true) : mRaw;
    var name=a?a.inst:(instOverride||currentVoiceName());
    if(!instDef(name) || (window.galaGoldenV1&&window.galaGoldenV1.owns&&window.galaGoldenV1.owns(name))) return origPerfKey.apply(this,arguments);
    var id=noteOn(m, nextVel!=null?nextVel:S.vel, {inst:name, src:'sk', key:mRaw, kit:null, track:a});
    showPlayed(m,mRaw);
    var cap=capture(m); if(cap) heldCap[mRaw]=cap;
    /* one-shot unless SparkKeys confirms a held press within this same task */
    if(pkPending[mRaw]) clearTimeout(pkPending[mRaw]);
    pkPending[mRaw]=setTimeout(function(){ delete pkPending[mRaw]; noteOff(mRaw,'sk'); }, 230);   /* same hold as the original perfKey (1 step at 0.25 s x 0.92) */
    return id;
  };
  lab.perfKey.__spro=true;
}
S.enabledKeys=true;
function hookRecorder(){
  var K=window.SparkKeys; if(!K||!K.recorder||K.recorder.__spro) return !!(K&&K.recorder);
  var R=K.recorder, on=R.note;
  if(typeof on!=='function') return false;
  R.note=function(isOn,m){
    try{
      if(isOn){ if(pkPending[m]){ clearTimeout(pkPending[m]); delete pkPending[m]; } }
      else { noteOff(m,'sk'); closeCap(m); }
    }catch(e){ oops('rec',e); }
    return on.apply(this,arguments);
  };
  R.__spro=true; return true;
}
function closeCap(m){
  var cap=heldCap[m]; if(!cap) return; delete heldCap[m];
  try{ var sd=60/(lab.getP().tempo||96)/4; var held=((ctx()||{currentTime:0}).currentTime-cap.t0)/sd; cap.ev.len=clamp(Math.round(held)||1,1,16); lab.saveProj(); }catch(e){}
}
if(!hookRecorder()){ var hrT=setInterval(function(){ if(hookRecorder()) clearInterval(hrT); },500); setTimeout(function(){ clearInterval(hrT); },20000); }

/* =====================================================================================================
   2. WEB MIDI
   ===================================================================================================== */
var M={ access:null, supported:typeof navigator!=='undefined'&&typeof navigator.requestMIDIAccess==='function', status:'idle', inputs:[], recent:{} };
if(!M.supported) M.status='unsupported';
function midiMsg(s){ M.status=s; midiChanged(); }
function midiChanged(){ emit('midi',SP.midi.state()); }
function midiConnect(){
  if(!M.supported){ midiMsg('unsupported'); return Promise.resolve(false); }
  midiMsg('asking');
  return navigator.requestMIDIAccess({sysex:false}).then(function(acc){
    M.access=acc; acc.onstatechange=function(){ bindInputs(); };
    bindInputs(); midiMsg(M.inputs.length?'connected':'none'); return true;
  },function(){ midiMsg('denied'); return false; });
}
function bindInputs(){
  if(!M.access) return;
  var list=[];
  M.access.inputs.forEach(function(inp){
    list.push({id:inp.id, name:inp.name||'MIDI device', state:inp.state});
    if(!inp.__spro){ inp.__spro=true; inp.addEventListener('midimessage',onMidi); }
  });
  M.inputs=list;
  if(M.status==='connected'||M.status==='none') M.status=list.length?'connected':'none';
  midiChanged();
}
function onMidi(e){
  var d=e.data; if(!d||!d.length) return;
  if(S.midiIn && e.target && e.target.id!==S.midiIn) return;
  var st=d[0], cmd=st&0xF0, ch=(st&0x0F)+1;
  if(cmd<0x80||cmd>0xE0) return;
  if(S.midiCh && ch!==S.midiCh) return;
  var a=d[1]|0, b=d.length>2?d[2]|0:0;
  SP.log.midi.push([cmd,a,b]); if(SP.log.midi.length>64) SP.log.midi.shift();
  if(cmd===0x90&&b>0){
    var m=snapIfOn(a); M.recent[a]=performance.now(); M.held=M.held||{}; M.held[a]=m;
    noteOn(m, b/127, {src:'midi', key:a, track:armedMelodic()});
    var cap=capture(m); if(cap) heldCap['midi'+a]=cap;
    emit('note',{midi:m,on:true,vel:b/127,src:'midi',raw:a});
  } else if(cmd===0x80||(cmd===0x90&&b===0)){
    noteOff(a,'midi'); var hm=M.held&&M.held[a]; emit('note',{midi:hm!=null?hm:a,on:false,src:'midi',raw:a});
    var c2=heldCap['midi'+a]; if(c2){ heldCap[a]=c2; delete heldCap['midi'+a]; closeCap(a); }
  } else if(cmd===0xB0){
    if(a===64) setPedal(b>=64);
    else if(a===1) setMod(b/127);
    else if(a===120) allOff(true);
    else if(a===123) voices.forEach(function(v){ if(v.src==='midi') release(v,false); });
  } else if(cmd===0xE0){
    var v14=(b<<7)|a; setBend((v14-8192)/8192);
  }
}
/* spark-io-v1 also listens to MIDI and calls SparkKeys.noteOn; when our MIDI path already played that note in the
   last 60 ms, skip the duplicate so a board never doubles. */
(function dedupeIO(){
  var K=window.SparkKeys; if(!K||K.__sproDedupe){ if(!K) setTimeout(dedupeIO,700); return; }
  var on=K.noteOn, off=K.noteOff;
  K.noteOn=function(m,vel){ if(M.access&&M.recent[m]&&performance.now()-M.recent[m]<60) return; if(typeof vel==='number'&&vel>0) nextVel=clamp(vel,0.05,1); try{ return on.apply(this,arguments); } finally { nextVel=null; } };
  K.noteOff=function(m){ if(M.access&&M.recent[m]&&performance.now()-M.recent[m]<60000&&!(M.held&&M.held[m]===undefined)) { /* our path owns it */ } return off.apply(this,arguments); };
  K.__sproDedupe=true;
})();
SP.midi={ connect:midiConnect, get supported(){ return M.supported; }, get status(){ return M.status; }, inputs:function(){ return M.inputs.slice(); },
  select:function(id){ S.midiIn=id||''; saveS(); midiChanged(); }, channel:function(ch){ S.midiCh=clamp(ch|0,0,16); saveS(); midiChanged(); }, handle:onMidi,
  get connected(){ return !!M.access; },
  /* everything a MIDI view needs to draw itself */
  state:function(){ return { supported:M.supported, status:M.status, connected:!!M.access, inputs:M.inputs.slice(), device:S.midiIn||'', channel:S.midiCh, message:midiMessage() }; } };
function midiMessage(){
  return { idle:'Press Connect MIDI to use a MIDI keyboard or controller.', asking:'Asking the browser for MIDI access\u2026',
    connected:'Connected: '+M.inputs.map(function(i){ return i.name; }).join(' \u00B7 '), none:'MIDI is on, but no device is plugged in yet. Plug one in and it appears here.',
    denied:'MIDI access was not allowed. You can still play with the on-screen keyboard.',
    unsupported:'This browser has no Web MIDI (Safari and iPhone/iPad browsers do not offer it). Chrome or Edge on a computer can use a MIDI keyboard; the on-screen keyboard works everywhere.' }[M.supported?M.status:'unsupported'];
}

/* =====================================================================================================
   4. METRONOME VOICES (original synthesis) - plugged into the Spark Engine v1 clock's click hook
   ===================================================================================================== */
var NB=new WeakMap();
function noise(c){ var b=NB.get(c); if(b) return b; b=c.createBuffer(1,Math.round(c.sampleRate*0.25),c.sampleRate); var d=b.getChannelData(0); var x=0x2545F491; for(var i=0;i<d.length;i++){ x^=x<<13; x^=x>>>17; x^=x<<5; d[i]=((x>>>0)/4294967296)*2-1; } NB.set(c,b); return b; }
function env(c,g,t,peak,dur){ g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(peak,t+0.0015); g.gain.exponentialRampToValueAtTime(0.0005,t+dur); g.gain.linearRampToValueAtTime(0,t+dur+0.004); }
function tone(c,dest,type,f,t,peak,dur,fEnd){ var o=c.createOscillator(), g=c.createGain(); o.type=type; o.frequency.setValueAtTime(f,t); if(fEnd) o.frequency.exponentialRampToValueAtTime(fEnd,t+dur); env(c,g,t,peak,dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t+dur+0.01); return o; }
function hiss(c,dest,ftype,fq,q,t,peak,dur){ var s=c.createBufferSource(); s.buffer=noise(c); var f=c.createBiquadFilter(); f.type=ftype; f.frequency.value=fq; f.Q.value=q; var g=c.createGain(); env(c,g,t,peak,dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t+dur+0.01); return s; }
var CLICKS={
  classic: {name:'Classic Beep', fn:function(c,d,t,acc,p){ return [tone(c,d,'square',acc?1760:1320,t,p,0.03)]; }},
  galactic:{name:'Galactic Ping', fn:function(c,d,t,acc,p){ var f=acc?1568:1175; return [tone(c,d,'sine',f,t,p,0.07), tone(c,d,'sine',f*2.01,t,p*0.35,0.04)]; }},
  wood:    {name:'Wood Tick', fn:function(c,d,t,acc,p){ return [tone(c,d,'sine',acc?1450:1050,t,p*0.9,0.045,acc?1200:880), hiss(c,d,'bandpass',acc?2600:2100,6,t,p*0.5,0.02)]; }},
  rim:     {name:'Rim Click', fn:function(c,d,t,acc,p){ return [tone(c,d,'triangle',acc?2400:1900,t,p*0.7,0.025), hiss(c,d,'highpass',5000,0.7,t,p*0.45,0.015)]; }},
  soft:    {name:'Soft Sine', fn:function(c,d,t,acc,p){ return [tone(c,d,'sine',acc?1000:800,t,p*0.8,0.09)]; }},
  pulse:   {name:'Star Pulse', fn:function(c,d,t,acc,p){ return [tone(c,d,'sine',acc?220:180,t,p,0.08,acc?110:90), hiss(c,d,'highpass',7000,0.7,t,p*0.25,0.012)]; }}
};
function clickVoice(c,t,accent,gain,dest){
  var v=CLICKS[S.clickVoice]||CLICKS.galactic;
  SP.log.clicks=(SP.log.clicks||0)+1; SP.log.lastClick=[+t.toFixed(4),!!accent];
  var p=clamp(gain,0,1)*(accent?1:clamp(1/(0.4+S.accent*0.6),0.35,1)*0.62);
  if(accent) p=clamp(gain,0,1)*clamp(0.62+0.38*S.accent,0.4,1);
  return v.fn(c,dest||c.destination,t,!!accent&&S.accent>0,p)||[];
}
SP.clickVoice=clickVoice;
var attachedClocks=[];
function attachClock(k){
  if(!k||typeof k.setClickVoice!=='function') return false;
  if(attachedClocks.indexOf(k)<0){ attachedClocks.push(k); }
  try{ k.setClickVoice(clickVoice); }catch(e){ return false; }
  try{ var tp=window.galaSparkTransportPack; var on=tp&&tp.settings?!!tp.settings().metro:false; k.setMetronome(on,S.clickVol); }catch(e){}
  return true;
}
function clocks(){ var out=[]; var a=window.galaSparkTransportPackClock; if(a) out.push(a); var i=window.galaSparkEngineV1Integration; if(i&&i.clock&&out.indexOf(i.clock)<0) out.push(i.clock); return out; }
setInterval(function(){ clocks().forEach(function(k){ if(attachedClocks.indexOf(k)<0) attachClock(k); }); },500);
function metroChanged(){ emit('metronome',SP.metronome.state()); }
function metroOn(){ try{ return !!window.galaSparkTransportPack.settings().metro; }catch(e){ return false; } }
SP.metronome={
  voices:function(){ return Object.keys(CLICKS).map(function(k){ return {id:k, name:CLICKS[k].name}; }); },
  setVoice:function(id){ if(CLICKS[id]){ S.clickVoice=id; saveS(); metroChanged(); } return S.clickVoice; },
  setVolume:function(v){ S.clickVol=clamp(+v,0,1); saveS(); clocks().forEach(function(k){ try{ k.setMetronome(metroOn(),S.clickVol); }catch(e){} }); metroChanged(); return S.clickVol; },
  setAccent:function(v){ S.accent=clamp(+v,0,1); saveS(); metroChanged(); return S.accent; },
  setEnabled:function(on){ var h=HOST(); if(h&&h.setMetronome) h.setMetronome(!!on,metroOn()); metroChanged(); return metroOn(); },
  enabled:metroOn,
  setCountIn:function(bars){ var h=HOST(); var r=h&&h.setCountIn?h.setCountIn(clamp(bars|0,0,2)):null; metroChanged(); return r; },
  countIn:function(){ try{ return window.galaSparkTransportPack.settings().countIn; }catch(e){ return 0; } },
  hooked:function(){ return attachedClocks.length; },
  state:function(){ return { enabled:metroOn(), voice:S.clickVoice, volume:S.clickVol, accent:S.accent, countIn:SP.metronome.countIn()||0, hooked:attachedClocks.length, voices:SP.metronome.voices() }; },
  /* preview: n clicks on the audio clock, accent every `beats` */
  preview:function(n,bpm,beats){
    var c=ctx(); if(!c) return [];
    reopen('metro-preview');
    n=n||8; bpm=bpm||(lab.getP().tempo||96); beats=beats||4;
    var t0=c.currentTime+0.08, sp=60/bpm, times=[];
    for(var i=0;i<n;i++){ var t=t0+i*sp; times.push(t); clickVoice(c,t,i%beats===0,S.clickVol,destFor(null)); }
    return times;
  }
};

/* =====================================================================================================
   5. MIXER ENGINE - smooth, click-free mute/solo on the post-FX chain output of every layer
   ===================================================================================================== */
function layers(){
  /* the same source of truth as Arrange and the layer rail: SD.rows() (jam or production view + audio takes) */
  var s=SD(), out=[];
  if(s&&typeof s.rows==='function'){ try{ (s.rows()||[]).forEach(function(r){ out.push({o:r.tr, kind:r.kind, idx:r.idx, name:r.name, key:r.kind+':'+r.idx}); }); return out; }catch(e){ out=[]; } }
  try{ (lab.getTracks()||[]).forEach(function(t,i){ out.push({o:t, kind:'jam', idx:i, key:'jam:'+i}); }); }catch(e){}
  try{ (lab.getAudioLayers()||[]).forEach(function(L,i){ out.push({o:L, kind:'audio', idx:i, key:'audio:'+i}); }); }catch(e){}
  return out;
}
function anySolo(list){ return list.some(function(r){ return !!r.o.solo; }); }
function audible(o,list){
  var only=window.galaSparkLayerSolo;                        /* live site: "play layer on its own" */
  if(only) return o===only;
  if(o.mute) return false;                                    /* mute always wins */
  if(anySolo(list)) return !!o.solo;
  return true;
}
var RAMP_TAU=0.012;                                           /* 12 ms time constant: ~60 ms to -43 dB, no click */
var gateState=new WeakMap();
function chainOut(o){
  var s=SD(); var tap=s&&s.tapFor?s.tapFor(o):null;
  if(tap&&tap.chain&&tap.chain.output) return tap.chain.output;
  return null;
}
var lastLS=null;
function syncGates(){
  var ls=window.galaSparkLayerSolo||null; if(ls!==lastLS){ lastLS=ls; setTimeout(function(){ emit('mixer',{layers:SP.mixer.list(), layerSolo:SP.mixer.layerSolo()}); },0); }
  var c=ctx(); if(!c) return;
  var list=layers();
  list.forEach(function(r){
    var out=chainOut(r.o); if(!out||out.context!==c) return;
    var target=audible(r.o,list)?1:0;
    var st=gateState.get(r.o);
    if(st&&st.node===out&&st.target===target) return;
    try{ var t=c.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value,t); out.gain.setTargetAtTime(target,t,RAMP_TAU); }catch(e){ oops('gate',e); }
    gateState.set(r.o,{node:out,target:target});
  });
}
setInterval(syncGates,30);
function findLayer(ref){
  var list=layers();
  if(typeof ref==='number') return list[ref]||null;
  for(var i=0;i<list.length;i++){ if(list[i].o===ref||list[i].o.id===ref) return list[i]; }
  return null;
}
function save(){ setTimeout(function(){ emit('mixer',{layers:SP.mixer.list(), layerSolo:SP.mixer.layerSolo()}); },0); try{ lab.saveProj(); }catch(e){} try{ lab.persistTakes&&lab.persistTakes(); }catch(e){} try{ var s=SD(); if(s&&s.updateFaders) s.updateFaders(); }catch(e){} }
function peakDb(an){
  if(!an) return -Infinity;
  var b=an.__spb||(an.__spb=new Float32Array(an.fftSize)); an.getFloatTimeDomainData(b);
  var m=0; for(var i=0;i<b.length;i++){ var x=b[i]<0?-b[i]:b[i]; if(x>m) m=x; }
  return m>0?20*Math.log10(m):-Infinity;
}
function layerName(r){ if(r.name) return r.name; var o=r.o; return r.kind==='audio'?(o.name||('Take '+(r.idx+1))):((o.inst||'Layer')+(o.role?' ('+o.role+')':'')); }
SP.mixer={
  list:function(){ var list=layers(); return list.map(function(r,i){ var s=SD(); return { index:i, id:r.o.id||null, kind:r.kind, name:layerName(r), vol:+(+r.o.vol||0).toFixed(3), pan:s&&s.getPan?s.getPan(r.o):clamp(+r.o.sdPan||0,-1,1), mute:!!r.o.mute, solo:!!r.o.solo, audible:audible(r.o,list) }; }); },
  setVolume:function(ref,v){ var r=findLayer(ref); if(!r) return false; r.o.vol=clamp(+v,0,1); save(); return r.o.vol; },
  setPan:function(ref,p){ var r=findLayer(ref); if(!r) return false; p=clamp(+p||0,-1,1); var s=SD(); if(s&&s.setPan) s.setPan(r.o,p); else r.o.sdPan=p; save(); return p; },
  setMute:function(ref,on){ var r=findLayer(ref); if(!r) return false; r.o.mute=!!on; save(); syncGates(); return r.o.mute; },
  setSolo:function(ref,on){ var r=findLayer(ref); if(!r) return false; r.o.solo=!!on; save(); syncGates(); return r.o.solo; },
  clearSolo:function(){ layers().forEach(function(r){ r.o.solo=false; }); save(); syncGates(); },
  /* the gain each layer's gate is heading to (1 audible / 0 silent) and where it is now */
  gains:function(){ var list=layers(); return list.map(function(r){ var out=chainOut(r.o); return { name:layerName(r), target:audible(r.o,list)?1:0, now:out?+out.gain.value.toFixed(4):null }; }); },
  meters:function(){ var s=SD(); return layers().map(function(r){ var tap=s&&s.tapFor?s.tapFor(r.o):null; return tap?{l:peakDb(tap.aL), r:peakDb(tap.aR)}:{l:-Infinity,r:-Infinity}; }); },
  /* the layer rail's "play this layer on its own" (window.galaSparkLayerSolo) is a temporary playback state that
     wins while it lasts; the mixer's saved solo/mute flags are untouched by it and take over again when it ends. */
  layerSolo:function(){ var o=window.galaSparkLayerSolo; if(!o) return null; var r=null; layers().forEach(function(x){ if(x.o===o) r=x; }); var s=SD(); return { key:(s&&s.layerSoloKey)||(r?r.key:null), name:r?layerName(r):null }; },
  endLayerSolo:function(){ var s=SD(); if(!window.galaSparkLayerSolo) return false; var row=null; { layers().forEach(function(x){ if(x.o===window.galaSparkLayerSolo) row={kind:x.kind, idx:x.idx, tr:x.o, name:x.name}; }); } if(row&&s&&s.layerPlayToggle){ s.layerPlayToggle(row); } else { window.galaSparkLayerSolo=null; } syncGates(); return true; },
  sync:syncGates, audibleOf:function(o){ return audible(o,layers()); }, rampTau:RAMP_TAU
};


/* =====================================================================================================
   3. KEYBOARD STATE - shared by every on-screen keyboard view (touch layout, desktop layout, typing keys)
   A view reports presses with a source key it chooses ('p'+pointerId, 't'+typedKey, 'f'+focusedMidi, ...) so several
   fingers, keys and devices can hold notes at once; the core sounds, snaps, records and emits 'note'/'keyboard'.
   ===================================================================================================== */
var kbHeld={};                     /* source key -> sounding midi */
function kbState(){ return { base:S.kbBase, span:24, velocity:S.vel, touchVelocity:S.touchVel, snap:S.snap, held:Object.keys(kbHeld).map(function(k){ return kbHeld[k]; }) }; }
function kbChanged(){ emit('keyboard',kbState()); }
function kbOn(m,vel,srcKey){
  var sm=snapIfOn(m); srcKey=srcKey||('m'+m);
  if(kbHeld[srcKey]!=null) return null;
  kbHeld[srcKey]=sm;
  noteOn(sm,vel,{src:'kb',key:srcKey,track:armedMelodic()});
  var cap=capture(sm); if(cap) heldCap['kb'+srcKey]=cap;
  emit('note',{midi:m,sounding:sm,on:true,vel:vel,src:'kb',key:srcKey});
  try{ var K=window.SparkKeys; if(K&&K.recorder&&K.recorder.note) K.recorder.note.call(K.recorder,true,sm); }catch(e){}
  return sm;
}
function kbOff(m,srcKey){
  srcKey=srcKey||('m'+m);
  var sm=kbHeld[srcKey]; if(sm==null) return; delete kbHeld[srcKey];
  noteOff(srcKey,'kb');
  emit('note',{midi:m,sounding:sm,on:false,src:'kb',key:srcKey});
  var c=heldCap['kb'+srcKey]; if(c){ delete heldCap['kb'+srcKey]; heldCap['x'+srcKey]=c; closeCap('x'+srcKey); }
  try{ var K=window.SparkKeys; if(K&&K.recorder&&K.recorder.note&&!K.recorder.__sproSkip) { K.recorder.__sproSkip=true; try{ K.recorder.note.call(K.recorder,false,sm); } finally { K.recorder.__sproSkip=false; } } }catch(e){}
}
function kbReleaseAll(){ Object.keys(kbHeld).forEach(function(k){ var m=kbHeld[k]; kbOff(m,k); }); }
function shiftOct(d){ var nb=clamp(S.kbBase+12*d,24,96); if(nb===S.kbBase) return S.kbBase; kbReleaseAll(); S.kbBase=nb; saveS(); kbChanged(); return S.kbBase; }
function setSnap(on){ S.snap=!!on; saveS(); kbChanged(); return S.snap; }
SP.setSnap=setSnap; SP.getSnap=function(){ return S.snap; };
var TYPE={a:0,w:1,s:2,e:3,d:4,f:5,t:6,g:7,y:8,h:9,u:10,j:11,k:12,o:13,l:14,p:15,';':16};
var WHITE=[0,2,4,5,7,9,11];
SP.keyboard={
  press:function(m,vel,srcKey){ return kbOn(m,vel==null?S.vel:vel,srcKey||('api'+m)); },
  release:function(m,srcKey){ kbOff(m,srcKey||('api'+m)); },
  releaseSource:function(srcKey){ var m=kbHeld[srcKey]; if(m!=null) kbOff(m,srcKey); },
  releaseAll:kbReleaseAll,
  base:function(){ return S.kbBase; }, shiftOctave:shiftOct,
  setVelocity:function(v){ S.vel=clamp(+v,0.01,1); saveS(); kbChanged(); return S.vel; },
  nudgeVelocity:function(d){ return SP.keyboard.setVelocity(clamp(S.vel+(+d||0),0.05,1)); },
  setTouchVelocity:function(on){ S.touchVel=!!on; saveS(); kbChanged(); return S.touchVel; },
  /* touch velocity: y = 0 at the back of the key .. 1 at the front edge (a view measures it) */
  velocityAt:function(y){ if(!S.touchVel||y==null) return S.vel; return clamp(S.vel*(0.55+0.6*clamp(+y,0,1)),0.05,1); },
  held:function(){ return Object.keys(kbHeld).map(function(k){ return kbHeld[k]; }); },
  heldBySource:function(){ return JSON.parse(JSON.stringify(kbHeld)); },
  /* layout data for a view: every key in the current range with name, colour and in-key mark */
  keys:function(span){ span=span||24; var out=[]; for(var m=S.kbBase;m<=S.kbBase+span;m++){ var pc=((m%12)+12)%12; out.push({midi:m, name:noteName(m), white:WHITE.indexOf(pc)>=0, inKey:inKeyOf(m)}); } return out; },
  typingMap:function(){ return JSON.parse(JSON.stringify(TYPE)); },
  /* typing keys: returns true when the key is one the keyboard uses (the view then stops the event) */
  typeDown:function(key){ key=String(key||'').toLowerCase(); if(key in TYPE){ kbOn(S.kbBase+TYPE[key],S.vel,'t'+key); return true; } if(key==='z'||key==='x'){ shiftOct(key==='z'?-1:1); return true; } if(key==='c'||key==='v'){ SP.keyboard.nudgeVelocity(key==='c'?-0.1:0.1); return true; } return false; },
  typeUp:function(key){ key=String(key||'').toLowerCase(); if(kbHeld['t'+key]!=null){ kbOff(S.kbBase+TYPE[key],'t'+key); return true; } return false; },
  state:kbState
};
function inKeyOf(m){ try{ return lab.snapToKey(m)===m; }catch(e){ return false; } }
SP.noteName=noteName;
/* settings a view may change directly (validated) */
SP.set=function(patch){ patch=patch||{};
  if('velocity' in patch) SP.keyboard.setVelocity(patch.velocity);
  if('touchVelocity' in patch) SP.keyboard.setTouchVelocity(patch.touchVelocity);
  if('snap' in patch) setSnap(patch.snap);
  if('maxVoices' in patch) SP.engine.setMaxVoices(patch.maxVoices);
  if('a4' in patch) SP.engine.setTuning(patch.a4);
  if('bendRange' in patch) SP.engine.setBendRange(patch.bendRange);
  if('pedal' in patch) setPedal(!!patch.pedal);
  return SP.settings(); };
/* one snapshot of everything, for a view's first paint */
SP.state=function(){ return { version:VERSION, settings:SP.settings(), keyboard:kbState(), pedal:pedal, bendCents:bendCents, voices:SP.engine.voices().length, midi:SP.midi.state(), metronome:SP.metronome.state(), mixer:{layers:SP.mixer.list(), layerSolo:SP.mixer.layerSolo()} }; };
SP.panic=function(){ allOff(true); kbReleaseAll(); };
emit('ready',{version:VERSION});
})();
