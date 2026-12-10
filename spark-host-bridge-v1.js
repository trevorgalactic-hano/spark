/* SPARK HOST BRIDGE v1 (SND-PRO-1) - Spark Instruments & Sound, Dec 10, 2026.
   The one place where the UI-free cores (spark-sound-core-v1.js, spark-starter-core-v1.js) reach Spark's EXISTING page
   controls: the voice menu, STAY IN KEY, the Transport Pack metronome/count-in controls, the key/scale/progression
   selects, the tempo box, the "You played" line and the chord wheel. Each method is small and guarded; if a control is
   missing it does nothing and returns null. A different shell (Spark Mobile, Spark Desktop) can replace this object with
   its own implementation of the same methods: window.galaSparkHost = { ... } before the cores load.
   No network calls, no analytics. */
(function(){
'use strict';
if(window.galaSparkHost) return;
function $(id){ return document.getElementById(id); }
function fire(el,type){ try{ el.dispatchEvent(new Event(type,{bubbles:true})); }catch(e){} }
function visible(el){ if(!el) return false; var r=el.getBoundingClientRect(); return r.width>0&&r.height>0; }
function ptr(el,type){ try{ el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:91,pointerType:'mouse',isPrimary:true})); }catch(e){ try{ el.dispatchEvent(new MouseEvent(type,{bubbles:true})); }catch(e2){} } }
var H=window.galaSparkHost={
  kind:'spark-page',
  /* the instrument picked in Spark's Instruments menu */
  voiceSelectValue:function(){ var pv=$('playVoice'); return pv?pv.value||null:null; },
  /* Spark's "You played: ..." line under the keyboard */
  showPlayed:function(text){ var el=$('nowPlayed'); if(el) el.textContent=text; },
  /* STAY IN KEY (piano roll snap) */
  stayInKey:function(){ var c=$('stayInKey'); return c?!!c.checked:null; },
  setStayInKey:function(on){ var c=$('stayInKey'); if(!c) return null; if(c.checked!==!!on){ c.checked=!!on; fire(c,'change'); } return c.checked; },
  /* Transport Pack metronome button + count-in select (the Transport Pack owns the state; we press its own controls) */
  setMetronome:function(on,current){ var b=$('spkTPMetro'); if(b&&current!==!!on) b.click(); return !!b; },
  setCountIn:function(bars){ var s=$('spkTPCount'); if(!s) return null; s.value=String(bars); fire(s,'change'); return +s.value; },
  /* Spark's key / scale / progression selects: set silently (a change event would make Spark re-write the notes) */
  syncKeySelects:function(root,scale){ var ks=$('keySel'), ss=$('scaleSel'); if(ks) ks.value=String(root); if(ss) ss.value=scale; },
  setProgressionSelect:function(name){ var ps=$('progSel'); if(ps) ps.value=name; },
  /* the tempo box (Spark listens to its input event) */
  setTempo:function(bpm){ var t=$('tempo'); if(!t) return null; t.value=String(bpm); fire(t,'input'); return bpm; },
  /* the chord wheel (Play view > Chords): find a wedge by its label and press it like a finger would */
  wheel:{
    visible:function(){ return visible($('sdChordGrid')); },
    has:function(label){ return !!H.wheel._wedge(label); },
    _wedge:function(label){ var g=$('sdChordGrid'); if(!g) return null; var t=g.querySelectorAll('svg text'); for(var i=0;i<t.length;i++){ if(t[i].textContent===label){ var p=t[i].previousElementSibling; if(p&&p.tagName.toLowerCase()==='path') return p; } } return null; },
    down:function(label){ var w=H.wheel._wedge(label); if(w) ptr(w,'pointerdown'); return !!w; },
    up:function(label){ var w=H.wheel._wedge(label); if(w) ptr(w,'pointerup'); return !!w; }
  },
  /* the string player's sound picker, if a view added one */
  setStringsSound:function(name){ var s=$('sgSoundSel'); if(s) s.value=name; }
};
})();
