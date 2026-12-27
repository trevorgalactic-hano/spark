/* SPARK INSTRUMENTS DEC 7 v1 (INS-DEC7-1) - Spark Instruments & Sound: additive rung, loads last (just before </body>).
   For: Muse (Isabella), by way of Trevor. Built on main 8d4d591 (Dec 7, 2026). No existing line of spark.html is edited.
   Four parts, each guarded so a missing piece never breaks the page:
     1. Label-in-name (WCAG 2.5.3): every pad's accessible name starts with the text it shows ("KICK 1"), and any other
        button whose aria-label does not contain its visible words gets the visible words first.
     2. Silent pad / key fix: after STOP the Transport Pack's output gate stays at 0 until the next PLAY, so pads, keys and
        hardware notes are triggered but silent. A performance gesture now re-opens that gate when nothing is playing.
        Also: the phone "Play" pad grid sent every pad to KICK; each proxy pad now names its own pad.
     3. Live Clips: a clip-launch grid on Pads. Rows = jam tracks, 4 clip slots per row, launch / stop quantized to the
        next bar, one-tap scene (column) launch, Stop all. Clips live inside each track (saved in galaSparkDJV1 by the
        engine's own saveProj). No new sounds: clips replay the track's own instrument.
     4. Takes & Comp: every pass of a loop recording is kept as its own take (cycle recording). Pick a whole take or
        comp beat by beat; the comp becomes the mixer layer and is saved by Spark Safe Takes. The takes themselves are
        kept on this device in IndexedDB "sparkTakeCompV1". Nothing leaves the device.
   Styling: Spark Design "Deep Space" v0.2 tokens and classes (spark-shared.css, as applied in #sdApp). */
(function(){
'use strict';
if(window.galaInstrumentsDec7) return;
var lab=window.galaSparkLab; if(!lab) return;
var VERSION='1.0.0';
var API=window.galaInstrumentsDec7={ version:VERSION, log:{gate:[], clips:[], takes:[]} };
function $(id){ return document.getElementById(id); }
function SDo(){ return window.galaSparkDeepSpace||null; }
function toast(m){ try{ var s=SDo(); if(s&&s.toast) s.toast(m); }catch(e){} }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function ctx(){ try{ return lab.ac()||null; }catch(e){ return null; } }
function jamPlaying(){ return !!window.galaSparkPlaying; }
function anyPlaying(){ try{ var s=SDo(); if(s&&s.anyPlaying) return !!s.anyPlaying(); }catch(e){} return jamPlaying(); }
function tempo(){ try{ return lab.getP().tempo||96; }catch(e){ return 96; } }
function barSec(){ return 16*60/tempo()/4; }

/* =====================================================================================================
   1. LABEL-IN-NAME
   ===================================================================================================== */
var EMOJI=/[\u2190-\u21FF\u2300-\u23FF\u2460-\u27BF\u2900-\u297F\u2B00-\u2BFF\u3000-\u303F\uFE0F\u200D]|[\uD800-\uDBFF][\uDC00-\uDFFF]/g;
function norm(s){ return String(s||'').toLowerCase().replace(EMOJI,' ').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim(); }
function shownText(el){
  /* the words a sighted or voice-control user sees: text nodes not hidden from AT */
  var out=[];
  (function walk(n){
    if(n.nodeType===3){ out.push(n.nodeValue); return; }
    if(n.nodeType!==1) return;
    if(n.getAttribute('aria-hidden')==='true') return;
    var cs=null; try{ cs=getComputedStyle(n); }catch(e){}
    if(cs&&(cs.display==='none'||cs.visibility==='hidden')) return;
    for(var c=n.firstChild;c;c=c.nextSibling){ walk(c); out.push(' '); }
  })(el);
  return out.join('').replace(EMOJI,' ').replace(/\s+/g,' ').trim();
}
function padName(b){
  var pl=b.querySelector('.pl'), pk=b.querySelector('.pk');
  var label=pl?pl.textContent.replace(/\s+/g,' ').trim():'';
  var key=pk?pk.textContent.replace(/\s+/g,' ').trim():'';
  var idx=+(b.getAttribute('data-pad')!=null?b.getAttribute('data-pad'):b.getAttribute('data-ppad'));
  var shortcut=isFinite(idx)?(idx<8?String(idx+1):'Shift+'+(idx-7)):'';
  var name=(label+(key?' '+key:'')).trim();
  if(key && /\u21E7/.test(key)) name+=' (Shift+'+key.replace(/\D/g,'')+')';
  return {name:name, shortcut:shortcut};
}
function fixPads(root){
  (root||document).querySelectorAll('button.pad[data-pad], button.pad[data-ppad]').forEach(function(b){
    /* the shown words are "KICK" + "1" in two spans with no space between, so the computed visible text is "KICK1";
       a real space keeps it "KICK 1", which the name then starts with */
    var pl=b.querySelector('.pl'), pk=b.querySelector('.pk');
    if(pl&&pk&&pl.nextSibling===pk){ b.insertBefore(document.createTextNode(' '),pk); }
    var p=padName(b); if(!p.name) return;
    if(b.getAttribute('aria-label')!==p.name) b.setAttribute('aria-label',p.name);
    if(p.shortcut && b.getAttribute('aria-keyshortcuts')!==p.shortcut) b.setAttribute('aria-keyshortcuts',p.shortcut);
    /* proxy pads (phone Play view) carry their own pad index so the shell's pointerdown plays THIS pad, not pad 1 */
    if(b.hasAttribute('data-ppad') && b.getAttribute('data-pad')!==b.getAttribute('data-ppad')) b.setAttribute('data-pad',b.getAttribute('data-ppad'));
  });
}
function fixNames(){
  fixPads(document);
  document.querySelectorAll('button[aria-label], [role="button"][aria-label], a[aria-label]').forEach(function(b){
    if(b.classList.contains('pad')) return;
    if(b.closest('#gclPanel,#gtcPanel')) return;
    var shown=shownText(b), ns=norm(shown); if(!ns) return;          /* icon-only buttons keep their label */
    var cur=b.getAttribute('aria-label')||'';
    if(norm(cur).indexOf(ns)===0) return;                                /* already starts with the visible words */
    var orig=b.getAttribute('data-ins7-label'); if(orig==null){ orig=cur; b.setAttribute('data-ins7-label',orig); }
    var next=shown+(orig&&norm(orig)!==ns?' \u2014 '+orig:'');
    if(cur!==next) b.setAttribute('aria-label',next);
  });
}
var nameTimer=null;
var lastNames=0;
var namesDeferred=false; setInterval(function(){ if(namesDeferred && !window.galaSparkPlaying){ namesDeferred=false; queueNames(); } },1000);
function queueNames(){ if(window.galaSparkPlaying){ namesDeferred=true; return; } if(nameTimer) return; var wait=Math.max(80,500-(Date.now()-lastNames)); nameTimer=setTimeout(function(){ nameTimer=null; lastNames=Date.now(); try{ fixNames(); }catch(e){} },wait); }
API.fixNames=fixNames;

/* =====================================================================================================
   2. SILENT PAD / KEY AFTER STOP
   Root cause: sparkTransportPackV1 puts a gain "gate" after the master analyser. STOP fades it to 0; only the
   follower re-opens it when the transport starts again. Live pads/keys between STOP and PLAY reach a closed gate.
   ===================================================================================================== */
function gateNode(){ try{ var tp=window.galaSparkTransportPack; return tp&&tp.gate?tp.gate():null; }catch(e){ return null; } }
function reopenGate(why){
  var g=gateNode(); if(!g) return false;
  if(anyPlaying()) return false;
  var c=g.context, v=g.gain.value;
  if(v>=0.999) return false;
  var t=c.currentTime;
  try{ g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(v,t); g.gain.linearRampToValueAtTime(1,t+0.005); }catch(e){ return false; }
  API.log.gate.push({why:why, at:+t.toFixed(3), from:+v.toFixed(3)}); if(API.log.gate.length>50) API.log.gate.shift();
  return true;
}
API.reopenGate=reopenGate;
var STOPSEL='#stStop,#stPause,#sdStop,#sdStopP,[aria-label="Stop"],[aria-label="Pause"],#tpPlay';
document.addEventListener('pointerdown',function(e){
  var t=e.target; if(!t||!t.closest) return;
  if(t.closest(STOPSEL)) return;               /* a second STOP tap must not bring back the faded tail */
  reopenGate('pointer');
},true);
var PERF_KEYS='12345678awsedftgyhujk';
document.addEventListener('keydown',function(e){
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  var tg=e.target; if(tg&&(/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)||tg.isContentEditable)) return;
  var k=(e.key||'').toLowerCase(), code=e.code||'';
  if(PERF_KEYS.indexOf(k)>=0 || /^Digit[1-8]$/.test(code)) reopenGate('key');
},true);
['perfKey','perfDrum','perfSparky'].forEach(function(fn){
  var o=lab[fn]; if(typeof o!=='function'||o.__ins7) return;
  lab[fn]=function(){ reopenGate(fn); return o.apply(this,arguments); }; lab[fn].__ins7=true;
});

/* =====================================================================================================
   Shared CSS (Design tokens from spark-shared.css, scoped to #sdApp)
   ===================================================================================================== */
var css=[
'#sdApp #gclPanel[hidden],#sdApp #gtcPanel[hidden]{display:none!important}',
'#sdApp .ins7-panel{font-family:var(--font-ui,Barlow,system-ui,sans-serif);color:var(--text,#F3EAD8)}',
'#sdApp .ins7-panel .ins7-hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px}',
'#sdApp .ins7-panel .ins7-hd .hud-label{font-family:var(--font-brand,Orbitron,sans-serif);letter-spacing:.14em;font-size:11px;text-transform:uppercase}',
'#sdApp .ins7-panel .ins7-sp{flex:1}',
'#sdApp .ins7-btn{min-height:44px;min-width:44px;border-radius:var(--r-md,10px);border:1px solid var(--edge-soft,rgba(140,170,255,.14));background:var(--bg-2,#0d1430);color:var(--text,#F3EAD8);font:600 13px var(--font-ui,Barlow,sans-serif);padding:6px 10px;cursor:pointer;touch-action:manipulation}',
'#sdApp .ins7-btn[aria-pressed="true"]{border-color:var(--gold,#D4AF37);box-shadow:var(--glow-gold);color:var(--gold-hi,#FFD968)}',
'#sdApp .ins7-btn:focus-visible,#sdApp .ins7-cell:focus-visible,#sdApp .ins7-seg:focus-visible{outline:2px solid var(--cyan-hi,#8DEBFA);outline-offset:2px}',
'#sdApp .ins7-num{font-family:var(--font-num,JetBrains Mono,monospace);font-size:12px;color:var(--text-2,#B4BFD8)}',
/* clips */
'#sdApp #gclPanel{z-index:60;max-height:min(70vh,560px);overflow:auto;border-radius:var(--r-lg,14px)}',
'#sdApp #gclPanel.ins7-float,#sdApp #gclPanel.ins7-float{position:fixed;width:min(820px,calc(100vw - 24px))}',
'#sdApp #gclPanel .gcl-grid{display:grid;grid-template-columns:minmax(96px,1.1fr) repeat(4,minmax(64px,1fr)) 56px;gap:6px;padding:0 10px 10px}',
'#sdApp #gclPanel .gcl-trk{display:flex;align-items:center;gap:6px;min-height:52px;font:600 13px var(--font-ui);color:var(--text)}',
'#sdApp #gclPanel .gcl-trk i{width:8px;height:28px;border-radius:4px;background:var(--tc,var(--gold))}',
'#sdApp .ins7-cell{position:relative;min-height:52px;border-radius:var(--r-md,10px);border:1px solid var(--edge-soft);background:linear-gradient(180deg,var(--glass-hi,rgba(30,44,90,.55)),var(--glass,rgba(12,18,40,.6)));color:var(--text);font:600 12px var(--font-ui);text-align:left;padding:6px 8px 14px;cursor:pointer;overflow:hidden}',
'#sdApp .ins7-cell .gcl-dots{position:absolute;left:8px;right:8px;bottom:5px;height:6px;display:grid;grid-template-columns:repeat(16,1fr);gap:1px}',
'#sdApp .ins7-cell .gcl-dots b{background:rgba(140,170,255,.12);border-radius:1px}',
'#sdApp .ins7-cell .gcl-dots b.on{background:var(--tc,var(--gold))}',
'#sdApp .ins7-cell[data-st="empty"]{color:var(--text-3,#92A0C0);border-style:dashed;background:transparent}',
'#sdApp .ins7-cell[data-st="playing"]{border-color:var(--tc,var(--gold));box-shadow:0 0 0 1px var(--tc,var(--gold)),0 0 16px -2px var(--tc,var(--gold))}',
'#sdApp .ins7-cell[data-st="queued"],#sdApp .ins7-cell[data-st="stopping"]{border:1px dashed var(--cyan,#22D3EE)}',
'#sdApp .ins7-cell .gcl-tag{display:block;font:500 10px var(--font-num);color:var(--text-2);margin-top:2px}',
'#sdApp #gclPanel .gcl-scn{font:600 12px var(--font-ui);color:var(--cyan-hi,#8DEBFA)}',
'@media (prefers-reduced-motion:no-preference){#sdApp .ins7-cell[data-st="queued"]{animation:ins7blink .5s steps(2,end) infinite}}',
'@keyframes ins7blink{50%{border-color:transparent}}',
'#sdApp #gclPanel .gcl-note{padding:0 10px 10px;margin:0;font-size:12px;color:var(--text-2)}',
/* takes */
'#sdApp #gtcPanel{z-index:59;max-height:min(60vh,520px);overflow:auto;border-radius:var(--r-lg,14px)}',
'#sdApp #gtcPanel.ins7-float,#sdApp #gtcPanel.ins7-float{position:fixed}',
'#sdApp #gtcPanel .gtc-rows{padding:0 10px 10px;display:grid;gap:6px}',
'#sdApp #gtcPanel .gtc-row{display:grid;grid-template-columns:92px 44px 1fr;gap:6px;align-items:stretch}',
'#sdApp #gtcPanel .gtc-lane{position:relative;display:grid;gap:2px;min-height:44px;border-radius:var(--r-sm,6px);overflow:hidden;background:var(--bg-1,#070b1e)}',
'#sdApp #gtcPanel canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}',
'#sdApp .ins7-seg{position:relative;z-index:1;min-height:44px;border:0;border-right:1px solid rgba(140,170,255,.10);background:transparent;color:transparent;cursor:pointer;padding:0}',
'#sdApp .ins7-seg[aria-pressed="true"]{background:rgba(212,175,55,.26);box-shadow:inset 0 0 0 2px var(--gold,#D4AF37)}',
'#sdApp .gtc-comp .ins7-seg{color:var(--text);font:600 11px var(--font-num);cursor:default}',
'#sdApp .gtc-comp .ins7-seg[data-take]{background:rgba(34,211,238,.14)}',
'#sdApp #gtcPanel .gtc-name{display:flex;align-items:center;font:600 13px var(--font-ui)}',
'#sdApp #gtcPanel select{min-height:44px;border-radius:var(--r-md);background:var(--bg-2);color:var(--text);border:1px solid var(--edge-soft);font:600 13px var(--font-ui);padding:0 8px}',
'#sdApp #gtcPanel .gtc-msg{padding:0 10px 10px;margin:0;font-size:12px;color:var(--text-2)}',
'@media (max-width:760px){#sdApp #gclPanel .gcl-grid{grid-template-columns:76px repeat(4,minmax(54px,1fr)) 44px;gap:4px;padding:0 6px 8px}#sdApp #gtcPanel .gtc-row{grid-template-columns:70px 44px 1fr}}'
].join('\n');
function addCss(){ if($('ins7Style')) return; var s=document.createElement('style'); s.id='ins7Style'; s.textContent=css; document.head.appendChild(s); }

/* =====================================================================================================
   3. LIVE CLIPS (clip-launch grid on Pads)
   ===================================================================================================== */
var SLOTS=4, DRUMROWS=['kick','snare','hat','clap'];
var TCOL=['var(--c-drums)','var(--c-bass)','var(--c-keys)','var(--c-lead)','var(--c-guitar)','var(--c-bvox)'];
function tracks(){ try{ return lab.getTracks()||[]; }catch(e){ return []; } }
function isDrum(tr){ return tr.role==='drums'&&!!tr.drums; }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function emptyDrums(){ var d={}; DRUMROWS.forEach(function(r){ d[r]=new Array(16).fill(false); }); return d; }
function patOf(tr){ return isDrum(tr)?clone(tr.drums):clone(tr.events||[]); }
function stepsOf(tr,data){
  var on=new Array(16).fill(false);
  if(!data) return on;
  if(isDrum(tr)){ Object.keys(data).forEach(function(r){ (data[r]||[]).forEach(function(v,i){ if(v&&i<16) on[i]=true; }); }); }
  else data.forEach(function(e){ if(e&&e.step>=0&&e.step<16) on[e.step]=true; });
  return on;
}
function sparse(tr,data){
  if(isDrum(tr)){ var d=emptyDrums(); for(var i=0;i<16;i++){ if(data.kick&&data.kick[i]&&i%8===0) d.kick[i]=true; if(data.snare&&data.snare[i]&&i%8===4) d.snare[i]=true; if(i%4===0) d.hat[i]=!!(data.hat&&data.hat.some(Boolean)); } if(!d.kick.some(Boolean)) d.kick[0]=true; Object.keys(data).forEach(function(r){ if(!d[r]) d[r]=new Array(16).fill(false); }); return d; }
  var k=data.filter(function(e){ return e.step%4===0; }); if(!k.length&&data.length) k=[data[0]]; return clone(k);
}
function busy(tr,data){
  if(isDrum(tr)){ var d=clone(data); if(!d.hat) d.hat=new Array(16).fill(false); for(var i=0;i<16;i+=2) d.hat[i]=true; if(d.kick){ d.kick[10]=d.kick[10]||!!d.kick[8]; } return d; }
  var out=clone(data), used={}; data.forEach(function(e){ used[e.step]=true; });
  data.forEach(function(e){ var s=e.step+2; if(s<16&&!used[s]){ used[s]=true; out.push({step:s,midi:e.midi,len:1}); } });
  out.sort(function(a,b){ return a.step-b.step; }); return out;
}
function clipsOf(tr){ return tr.gclClips||null; }
function initClips(tr){
  if(tr.gclClips&&tr.gclClips.slots) return tr.gclClips;
  var main=patOf(tr);
  tr.gclClips={v:1, slots:[{name:'Main',data:main},{name:'Sparse',data:sparse(tr,main)},{name:'Busy',data:busy(tr,main)},null], playing:0, stopped:false};
  /* the playing clip IS the track's pattern, so edits in the editor land in the clip */
  if(isDrum(tr)) tr.drums=tr.gclClips.slots[0].data; else tr.events=tr.gclClips.slots[0].data;
  return tr.gclClips;
}
/* re-link after a reload (JSON gave the clip and the track pattern separate copies) */
function relink(tr){
  var c=tr.gclClips; if(!c||!c.slots) return;
  if(c.playing!=null&&c.slots[c.playing]&&!c.stopped){ c.slots[c.playing].data=isDrum(tr)?tr.drums:tr.events; }
}
var pend=new Map();   /* track -> {slot:n|'stop'} */
var lastStep=-1;
function applyClip(tr,q){
  var c=initClips(tr);
  if(q==='stop'){ if(isDrum(tr)) setRaw(tr,'drums',emptyDrums()); else setRaw(tr,'events',[]); c.stopped=true; }
  else { var s=c.slots[q]; if(!s) return; if(isDrum(tr)) setRaw(tr,'drums',s.data); else setRaw(tr,'events',s.data); c.playing=q; c.stopped=false; }
  var C=ctx();
  API.log.clips.push({track:tr.inst, to:q, ac:C?+C.currentTime.toFixed(4):null, step:window.galaSparkStep, playing:jamPlaying(), t:Date.now()});
  if(API.log.clips.length>200) API.log.clips.shift();
}
var committing=false;
function commitAll(){
  if(committing||!pend.size) return;
  committing=true;
  var todo=[]; pend.forEach(function(q,tr){ todo.push([tr,q]); }); pend.clear();   /* clear first: applyClip reads the patterns through the same getters */
  try{ todo.forEach(function(x){ applyClip(x[0],x[1]); }); } finally { committing=false; }
  saveSoon(); renderClipsSoon();
}
function commitDue(){ if(!pend.size||committing) return; var due=!jamPlaying()||window.galaSparkStep===0; if(due) commitAll(); }
/* bar-accurate switch: the jam scheduler reads tr.events / tr.drums while it schedules each step. While the
   published next-step (galaSparkStep) is 0, steps 0..15 of the bar are already scheduled and the downbeat is next,
   so a queued clip swapped in on that read starts exactly on the downbeat. */
var raw=new WeakMap();
function setRaw(tr,key,val){ var r=raw.get(tr); if(r) r[key]=val; else tr[key]=val; }
function instrument(tr){
  if(raw.get(tr)) return;
  var r={events:tr.events, drums:tr.drums}; raw.set(tr,r);
  ['events','drums'].forEach(function(key){
    try{ Object.defineProperty(tr,key,{configurable:true,enumerable:true,get:function(){ if(pend.size&&!committing&&pend.has(tr)) commitDue(); return r[key]; },set:function(v){ r[key]=v; }}); }catch(e){}
  });
}
setInterval(function(){
  var s=window.galaSparkStep;
  if(pend.size){ if(!jamPlaying()) commitDue(); else if(s===0) commitDue(); else if(lastStep>s && lastStep!==-1 && s>0){ /* downbeat passed without a read (muted track): commit now */ commitDue_force(); } }
  lastStep=jamPlaying()?s:-1;
},40);
function commitDue_force(){ commitAll(); }
function queue(tr,q){
  initClips(tr); instrument(tr);
  pend.set(tr,q);
  if(!jamPlaying()){ commitDue(); toast(q==='stop'?'Clip stopped.':'Clip ready \u2014 press Play.'); }
  renderClips();
}
function launchScene(n){ tracks().forEach(function(tr){ var c=initClips(tr); queue(tr, c.slots[n]?n:'stop'); }); }
function stopAll(){ tracks().forEach(function(tr){ queue(tr,'stop'); }); }
function capture(tr,n){
  var c=initClips(tr); var data=patOf(tr);
  if(!c.slots[n]) c.slots[n]={name:'Clip '+(n+1),data:data}; else c.slots[n].data=data;
  if(c.playing===n&&!c.stopped) setRaw(tr,isDrum(tr)?'drums':'events',data);   /* the playing clip stays the live pattern */
  saveSoon(); renderClips(); toast('Captured into '+c.slots[n].name+'.');
}
var saveT=null; function saveSoon(){ clearTimeout(saveT); saveT=setTimeout(function(){ try{ lab.saveProj(); }catch(e){} },300); }
API.clips={ queue:queue, launchScene:launchScene, stopAll:stopAll, capture:capture, tracks:tracks, init:function(){ tracks().forEach(function(t){ initClips(t); instrument(t); }); saveSoon(); }, pending:function(){ return pend.size; } };

var clipsOpen=false, captureMode=false;
function clipCellHTML(tr,ti,n){
  var c=clipsOf(tr), s=c&&c.slots[n];
  var st='empty';
  if(s){ st='idle'; if(c.playing===n&&!c.stopped) st='playing'; }
  var q=pend.get(tr); if(q===n) st='queued'; else if(q==='stop'&&st==='playing') st='stopping';
  var name=s?s.name:'Empty';
  var tag={playing:'playing',queued:'next bar',stopping:'stops next bar',idle:'',empty:captureMode?'tap to capture':''}[st];
  var dots=stepsOf(tr,s&&s.data).map(function(on){ return '<b class="'+(on?'on':'')+'"></b>'; }).join('');
  var trk=tr.inst||('Track '+(ti+1));
  var label=name+(tag?' '+tag:'')+' \u2014 clip '+(n+1)+', '+trk;
  return '<button type="button" class="ins7-cell" data-gcl="'+ti+':'+n+'" data-st="'+st+'" style="--tc:'+TCOL[ti%TCOL.length]+'" aria-label="'+esc(label)+'"'+(s||captureMode?'':' aria-disabled="true"')+'>'+esc(name)+(tag?'<span class="gcl-tag">'+esc(tag)+'</span>':'')+'<span class="gcl-dots" aria-hidden="true">'+dots+'</span></button>';
}
function renderClips(){
  var p=$('gclPanel'); if(!p||!clipsOpen) return;
  var trs=tracks();
  var h='<div class="ins7-hd"><span class="hud-label" style="color:var(--gold-hi)">Live Clips</span><span class="ins7-num">launch on the next bar</span><span class="ins7-sp"></span>'
    +'<button type="button" class="ins7-btn" id="gclCapture" aria-pressed="'+captureMode+'">\u25CF Capture</button>'
    +'<button type="button" class="ins7-btn" id="gclStopAll">\u25A0 Stop all</button>'
    +'<button type="button" class="ins7-btn" id="gclClose" aria-label="Close Live Clips">\u2715</button></div>';
  h+='<div class="gcl-grid" role="group" aria-label="Clip grid">';
  h+='<span class="gcl-scn">Scenes</span>';
  for(var n=0;n<SLOTS;n++) h+='<button type="button" class="ins7-btn" data-gscene="'+n+'">\u25B6 Scene '+(n+1)+'</button>';
  h+='<span></span>';
  trs.forEach(function(tr,ti){
    h+='<span class="gcl-trk" style="--tc:'+TCOL[ti%TCOL.length]+'"><i aria-hidden="true"></i>'+esc(tr.inst||('Track '+(ti+1)))+'</span>';
    for(var n2=0;n2<SLOTS;n2++) h+=clipCellHTML(tr,ti,n2);
    h+='<button type="button" class="ins7-btn gcl-stop" data-gstop="'+ti+'" aria-label="Stop '+esc(tr.inst||('track '+(ti+1)))+'">Stop</button>';
  });
  h+='</div><p class="gcl-note">Clips replay this jam\u2019s own instruments (no samples). '+(captureMode?'Capture is on: tap a slot to save the track\u2019s current pattern into it.':'Turn on Capture to save the current pattern into a slot.')+' The clip that is playing is the pattern you edit.</p>';
  p.innerHTML=h;
  /* stop buttons: visible text is the square plus "Stop Spark Kit"; keep it short on phones */
  place();
}
var rcT=null; function renderClipsSoon(){ if(rcT) return; rcT=setTimeout(function(){ rcT=null; renderClips(); },30); }
function onClipClick(e){
  var t=e.target.closest&&e.target.closest('button'); if(!t) return;
  var trs=tracks();
  if(t.id==='gclClose'){ toggleClips(false); return; }
  if(t.id==='gclStopAll'){ stopAll(); return; }
  if(t.id==='gclCapture'){ captureMode=!captureMode; renderClips(); return; }
  if(t.hasAttribute('data-gscene')){ launchScene(+t.getAttribute('data-gscene')); return; }
  if(t.hasAttribute('data-gstop')){ var tr0=trs[+t.getAttribute('data-gstop')]; if(tr0) queue(tr0,'stop'); return; }
  var g=t.getAttribute('data-gcl'); if(!g) return;
  var a=g.split(':'), tr=trs[+a[0]], n=+a[1]; if(!tr) return;
  if(captureMode){ capture(tr,n); return; }
  var c=initClips(tr); if(!c.slots[n]){ toast('Empty slot \u2014 turn on Capture to fill it.'); return; }
  if(c.playing===n&&!c.stopped&&!pend.has(tr)) queue(tr,'stop'); else queue(tr,n);
}
function isPhone(){ return window.matchMedia&&window.matchMedia('(max-width: 760px)').matches; }
function place(){
  var p=$('gclPanel'); if(!p) return;
  if(isPhone()){
    var host=$('sdPadsV'); if(host&&p.parentNode!==host){ host.appendChild(p); }
    p.classList.remove('ins7-float'); p.style.position=''; p.style.left=p.style.bottom=p.style.top='';
    var g=$('sdPadGridP'); if(g) g.style.display=clipsOpen?'none':'';
  } else {
    var app=(SDo()&&SDo().app)||document.body; if(p.parentNode!==app) app.appendChild(p);
    p.classList.add('ins7-float'); p.style.position='fixed';
    var pads=$('sdPads'); var r=pads?pads.getBoundingClientRect():{left:12,top:window.innerHeight-12};
    p.style.left=Math.max(12,r.left)+'px'; p.style.bottom=Math.max(12,window.innerHeight-r.top+8)+'px'; p.style.top='';
    var g2=$('sdPadGridP'); if(g2) g2.style.display='';
  }
}
/* desktop home for the Clips / Takes chips: a small dock at the arrange lanes' lower-right corner
   (the studio tool bar is already full at 1280 px and below); phone: Pads tab header / Arrange tools */
function dock(){
  var d=$('ins7Dock'), app=(SDo()&&SDo().app)||document.body;
  if(!d){ d=document.createElement('div'); d.id='ins7Dock'; d.setAttribute('role','group'); d.setAttribute('aria-label','Clips and takes'); d.style.cssText='position:fixed;z-index:58;display:flex;gap:8px'; app.appendChild(d); }
  var ls=$('sdLanesScroll'), r=ls?ls.getBoundingClientRect():null;
  if(r&&r.width&&!isPhone()){ d.style.display='flex'; d.style.right=Math.max(12,Math.round(window.innerWidth-r.right+12))+'px'; d.style.bottom=Math.round(window.innerHeight-r.bottom+12)+'px'; }
  else d.style.display='none';
  return d;
}
function clipPanel(){
  var p=$('gclPanel');
  if(!p){ p=document.createElement('section'); p.id='gclPanel'; p.className='glass edge-gold ins7-panel'; p.hidden=true; p.setAttribute('aria-label','Live Clips'); p.addEventListener('click',onClipClick);
    var app=(SDo()&&SDo().app)||document.body; app.appendChild(p); }
  return p;
}
function ensureToggles(){
  /* desktop: the pads card header is full (kit picker), so the toggle sits in the studio tool bar next to Sound / Auto;
     phone: in the Pads tab header */
  [['ins7Dock',null],['sdPadsV','.hd']].forEach(function(cfg){
    var host=cfg[0]==='ins7Dock'?dock():$(cfg[0]); if(!host) return; var hd=cfg[1]?host.querySelector(cfg[1]):host; if(!hd||hd.querySelector('.gcl-toggle')) return;
    clipPanel();
    var b=document.createElement('button'); b.type='button'; b.className='chip gcl-toggle ins7-btn'; b.textContent='\u25A6 Clips'; b.setAttribute('aria-pressed',String(clipsOpen));
    b.setAttribute('aria-controls','gclPanel');
    b.addEventListener('click',function(){ toggleClips(!clipsOpen); });
    hd.appendChild(b);
  });
}
function toggleClips(on){
  clipsOpen=!!on;
  var p=$('gclPanel');
  if(clipsOpen){
    p=clipPanel();
    API.clips.init();
    place(); p.hidden=false; renderClips();
  } else if(p){ p.hidden=true; var g=$('sdPadGridP'); if(g) g.style.display=''; }
  document.querySelectorAll('.gcl-toggle').forEach(function(b){ b.setAttribute('aria-pressed',String(clipsOpen)); });
}
API.clips.open=function(){ toggleClips(true); }; API.clips.close=function(){ toggleClips(false); };
window.addEventListener('resize',function(){ dock(); if(clipsOpen) place(); placeTakes(); });
/* reload: re-link stored clips to the live pattern and re-arm the bar-accurate swap */
function relinkAll(){ tracks().forEach(function(tr){ if(tr.gclClips){ relink(tr); instrument(tr); } }); }
setInterval(function(){ if(clipsOpen){ var trs=tracks(); trs.forEach(function(tr){ if(!raw.get(tr)){ initClips(tr); instrument(tr); } }); } },1000);

/* =====================================================================================================
   4. TAKES & COMP (multi-take loop recording)
   ===================================================================================================== */
var DB='sparkTakeCompV1', STORE='groups';
function openDb(){ return new Promise(function(res,rej){ var r; try{ r=indexedDB.open(DB,1); }catch(e){ rej(e); return; }
  r.onupgradeneeded=function(){ var d=r.result; if(!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE,{keyPath:'id'}); };
  r.onsuccess=function(){ res(r.result); }; r.onerror=function(){ rej(r.error); }; }); }
function dbDo(mode,fn){ return openDb().then(function(d){ return new Promise(function(res,rej){ var t=d.transaction(STORE,mode), st=t.objectStore(STORE), out=fn(st); t.oncomplete=function(){ d.close(); res(out&&out.result); }; t.onerror=t.onabort=function(){ d.close(); rej(t.error); }; }); }); }
var groups=[];   /* {id, layerName, sr, chans:[Float32Array], lead, bar, passBars, segsPerBar, comp:[take index per segment], created} */
function layers(){ try{ return lab.getAudioLayers()||[]; }catch(e){ return []; } }
function layerOf(g){ var L=layers(); for(var i=0;i<L.length;i++) if(L[i].name===g.layerName) return L[i]; return null; }
function passDur(g){ return g.bar*g.passBars; }
function passCount(g){ var len=g.chans[0].length/g.sr - g.lead; var n=Math.floor(len/passDur(g)+0.5); return Math.max(0,Math.min(16,n)); }
function segCount(g){ return g.passBars*g.segsPerBar; }
function sliceInto(dst,g,take,from,to,fadeIn,fadeOut){
  /* copy seconds [from,to) of pass `take` into dst at the same offset, with short fades at comp edges */
  var sr=g.sr, base=Math.round((g.lead+take*passDur(g))*sr), a=Math.round(from*sr), b=Math.round(to*sr), F=Math.round(0.004*sr);
  for(var c=0;c<dst.length;c++){
    var src=g.chans[Math.min(c,g.chans.length-1)], out=dst[c];
    for(var i=a;i<b;i++){ var j=base+i; var v=(j>=0&&j<src.length)?src[j]:0;
      if(fadeIn&&i-a<F) v*=(i-a)/F; if(fadeOut&&b-i<=F) v*=(b-i)/F; out[i]=v; }
  }
}
function newBuf(ch,len,sr){ try{ return new AudioBuffer({numberOfChannels:ch,length:len,sampleRate:sr}); }catch(e){ var C=ctx(); return C?C.createBuffer(ch,len,sr):null; } }
function buildComp(g){
  var n=segCount(g), seg=passDur(g)/n, len=Math.round(passDur(g)*g.sr);
  var buf=newBuf(Math.min(2,g.chans.length),len,g.sr); if(!buf) return null; var dst=[]; for(var c=0;c<buf.numberOfChannels;c++) dst.push(buf.getChannelData(c));
  for(var s=0;s<n;s++){ var tk=g.comp[s]; var prev=s>0?g.comp[s-1]:tk, next=s<n-1?g.comp[s+1]:tk;
    sliceInto(dst,g,tk,s*seg,s===n-1?len/g.sr:(s+1)*seg, prev!==tk, next!==tk); }
  return buf;
}
function passBuffer(g,k){ var len=Math.round(passDur(g)*g.sr); var buf=newBuf(Math.min(2,g.chans.length),len,g.sr); if(!buf) return null; var dst=[]; for(var c=0;c<buf.numberOfChannels;c++) dst.push(buf.getChannelData(c)); sliceInto(dst,g,k,0,len/g.sr,false,false); return buf; }
function applyComp(g,quiet){
  var L=layerOf(g); if(!L) return false;
  var b=buildComp(g); if(!b) return false;
  L.buffer=b; L.ts=0; L.te=b.duration;
  try{ lab.persistTakes(); }catch(e){}
  try{ lab.refreshSongWindow&&lab.refreshSongWindow(); }catch(e){}
  saveGroup(g);
  if(!quiet) API.log.takes.push({group:g.id, comp:g.comp.slice(), at:Date.now()});
  return true;
}
function serial(g){ return {id:g.id, layerName:g.layerName, sr:g.sr, chans:g.chans, lead:g.lead, bar:g.bar, passBars:g.passBars, segsPerBar:g.segsPerBar, comp:g.comp, created:g.created, tempo:g.tempo}; }
function saveGroup(g){ return dbDo('readwrite',function(st){ st.put(serial(g)); }).then(function(){ g.saved=true; msg(g); },function(e){ g.saved=false; msg(g,'\u26A0\uFE0F Could not keep the takes on this device'+(e&&e.name==='QuotaExceededError'?' (storage is full)':'')+'. The comp still plays now.'); }); }
function dropGroup(g){ return dbDo('readwrite',function(st){ st.delete(g.id); }).catch(function(){}); }
function loadGroups(){ return dbDo('readonly',function(st){ return st.getAll(); }).then(function(a){ return a||[]; },function(){ return []; }); }

/* recording timing: when did the recorder really start, and where was the bar? */
var rec={jamT0:null, pending:null};
var wasJam=false;
setInterval(function(){ var p=jamPlaying(); if(p&&!wasJam&&rec.jamT0==null){ var C=ctx(); if(C) rec.jamT0=C.currentTime+0.06-0.005; } if(!p) rec.jamT0=null; wasJam=p; },50);
document.addEventListener('click',function(e){
  var b=e.target&&e.target.closest&&e.target.closest('#tpPlay,#stPlay,#sdPlay,#sdPlayP,#firstJamBtn'); if(!b||jamPlaying()) return;
  var C=ctx(); if(!C) return; var t=C.currentTime;
  setTimeout(function(){ if(jamPlaying()) rec.jamT0=t+0.06; },0);
},true);
if(window.MediaRecorder&&!MediaRecorder.prototype.__ins7){
  var oStart=MediaRecorder.prototype.start;
  MediaRecorder.prototype.start=function(){
    var mr=this;
    try{ mr.addEventListener('start',function(){ var C=ctx(); rec.pending={startAc:C?C.currentTime:0, at:Date.now(), stopAc:null}; },{once:true});
         mr.addEventListener('stop',function(){ var C=ctx(); if(rec.pending) rec.pending.stopAc=C?C.currentTime:null; rec.watch=Date.now(); },{once:true}); }catch(e){}
    return oStart.apply(this,arguments);
  };
  MediaRecorder.prototype.__ins7=true;
}
var knownLayers=new WeakSet(); layers().forEach(function(L){ knownLayers.add(L); });
function loopPassBars(){ return 1; }  /* the jam loops one bar (16 steps); a production LOOP region is read below */
function prodLoopBars(){ try{ var s=window.galaSparkTransportPack.settings(); if(s&&s.loop) return Math.max(1,(s.loopB|0)-(s.loopA|0)+1); }catch(e){} return 0; }
setInterval(function(){
  var L=layers();
  for(var i=0;i<L.length;i++){
    var A=L[i]; if(knownLayers.has(A)) continue; knownLayers.add(A);
    if(!rec.pending||!rec.watch||Date.now()-rec.watch>8000) continue;      /* only a take recorded just now */
    if(!/Take \d+$/.test(A.name||'')||!A.buffer) continue;
    var R=rec.pending; rec.pending=null; rec.watch=0;
    makeGroup(A,R);
  }
},120);
function makeGroup(A,R){
  var bar=barSec(), lead=0;
  if(rec.jamT0!=null){
    var d=rec.jamT0-R.startAc;                       /* >0: the bar started after the recorder did */
    if(d>=0) lead=d; else { var ph=((-d)%bar+bar)%bar; lead=ph<0.25*bar?-ph:bar-ph; }   /* started just after a downbeat: keep that pass, padded at the front */
  }
  var passBars=prodLoopBars()&&!jamPlaying()?prodLoopBars():loopPassBars();
  var b=A.buffer, chans=[]; for(var c=0;c<Math.min(2,b.numberOfChannels);c++) chans.push(new Float32Array(b.getChannelData(c)));
  var g={id:'gtc'+Date.now().toString(36), layerName:A.name, sr:b.sampleRate, chans:chans, lead:lead, bar:bar, passBars:passBars, segsPerBar:4, comp:[], created:Date.now(), tempo:tempo()};
  var n=passCount(g);
  API.log.takes.push({made:g.id, layer:A.name, dur:+b.duration.toFixed(3), lead:+lead.toFixed(3), bar:+bar.toFixed(3), passes:n});
  if(n<2){ return; }                                  /* a single pass stays a normal take */
  g.comp=new Array(segCount(g)).fill(n-1);            /* default comp: the latest full pass */
  A.name=A.name+' \u00B7 comp'; g.layerName=A.name;
  groups.push(g); cur=g.id;
  applyComp(g,true);
  takesOpen=true; renderTakes();
  toast('\uD83C\uDF99 '+n+' takes kept \u2014 pick or comp them in TAKES.');
}
API.takes={ groups:function(){ return groups.map(function(g){ return {id:g.id, layer:g.layerName, passes:passCount(g), comp:g.comp.slice(), passBars:g.passBars, lead:g.lead, saved:!!g.saved}; }); },
  choose:function(id,seg,take){ var g=find(id); if(!g) return false; if(seg==null){ g.comp=g.comp.map(function(){ return take; }); } else g.comp[seg]=take; return applyComp(g); },
  setPassBars:function(id,bars){ var g=find(id); if(!g) return false; g.passBars=bars; var n=passCount(g); g.comp=new Array(segCount(g)).fill(Math.max(0,n-1)); return applyComp(g); },
  compBuffer:function(id){ var g=find(id), L=g&&layerOf(g); return L?L.buffer:null; },
  passBuffer:function(id,k){ var g=find(id); return g?passBuffer(g,k):null; },
  open:function(){ takesOpen=true; renderTakes(); }, close:function(){ takesOpen=false; renderTakes(); } };
function find(id){ for(var i=0;i<groups.length;i++) if(groups[i].id===id) return groups[i]; return null; }

var takesOpen=false, cur=null, audition=null;
function msg(g,warn){ var m=$('gtcMsg'); if(!m||!g||g.id!==cur) return; m.textContent=warn||(passCount(g)+' takes kept on this device \u00B7 the comp is the mixer layer \u201C'+g.layerName+'\u201D.'); m.style.color=warn?'var(--red)':''; }
function drawLane(cv,g,k){
  try{ var w=cv.clientWidth||300, h=cv.clientHeight||44, dpr=Math.min(2,window.devicePixelRatio||1); cv.width=w*dpr; cv.height=h*dpr; var x=cv.getContext('2d'); x.scale(dpr,dpr);
    var src=g.chans[0], base=Math.round((g.lead+k*passDur(g))*g.sr), len=Math.round(passDur(g)*g.sr), per=Math.max(1,Math.floor(len/w));
    x.fillStyle='rgba(141,235,250,.65)';
    for(var px=0;px<w;px++){ var m=0; for(var j=0;j<per;j+=4){ var v=src[base+px*per+j]; if(v<0) v=-v; if(v>m) m=v; } var hh=Math.max(1,Math.min(1,m*1.6)*(h-6)); x.fillRect(px,(h-hh)/2,1,hh); }
  }catch(e){}
}
function takesPanel(){
  var p=$('gtcPanel');
  if(!p){ p=document.createElement('section'); p.id='gtcPanel'; p.className='glass edge-gold ins7-panel'; p.hidden=true; p.setAttribute('aria-label','Takes and comp'); p.addEventListener('click',onTakesClick); p.addEventListener('change',onTakesChange);
    var app=(SDo()&&SDo().app)||document.body; app.appendChild(p); }
  return p;
}
function renderTakes(){
  var p=$('gtcPanel');
  if(!groups.length||!takesOpen){ if(p) p.hidden=true; syncTakesChip(); return; }
  p=takesPanel();
  p.hidden=false;
  var g=find(cur)||groups[groups.length-1]; cur=g.id;
  var n=passCount(g), S=segCount(g);
  var h='<div class="ins7-hd"><span class="hud-label" style="color:var(--gold-hi)">Takes \u00B7 Comp</span>';
  if(groups.length>1){ h+='<label class="ins7-num" for="gtcGroup">Recording</label><select id="gtcGroup">'+groups.map(function(x){ return '<option value="'+x.id+'"'+(x.id===g.id?' selected':'')+'>'+esc(x.layerName)+'</option>'; }).join('')+'</select>'; }
  else h+='<span class="ins7-num">'+esc(g.layerName)+'</span>';
  h+='<span class="ins7-sp"></span><label class="ins7-num" for="gtcPass">Pass</label><select id="gtcPass">'+[1,2,4].map(function(b){ return '<option value="'+b+'"'+(b===g.passBars?' selected':'')+'>'+b+' bar'+(b>1?'s':'')+'</option>'; }).join('')+'</select>'
    +'<button type="button" class="ins7-btn" id="gtcPlayComp">\u25B6 Comp</button><button type="button" class="ins7-btn" id="gtcClose" aria-label="Close takes">\u2715</button></div>';
  h+='<div class="gtc-rows">';
  h+='<div class="gtc-row gtc-comp"><span class="gtc-name">Comp</span><span></span><div class="gtc-lane" style="grid-template-columns:repeat('+S+',1fr)" role="group" aria-label="Comp: which take plays each beat">';
  for(var s=0;s<S;s++) h+='<span class="ins7-seg" data-take="'+g.comp[s]+'" style="display:flex;align-items:center;justify-content:center">T'+(g.comp[s]+1)+'</span>';
  h+='</div></div>';
  for(var k=n-1;k>=0;k--){
    var all=g.comp.every(function(x){ return x===k; });
    h+='<div class="gtc-row"><button type="button" class="ins7-btn" data-gall="'+k+'" aria-pressed="'+all+'">Take '+(k+1)+'</button>'
      +'<button type="button" class="ins7-btn" data-gaud="'+k+'" aria-label="Play take '+(k+1)+'">\u25B6</button>'
      +'<div class="gtc-lane" style="grid-template-columns:repeat('+S+',1fr)" role="group" aria-label="Take '+(k+1)+' beats"><canvas data-gwave="'+k+'" aria-hidden="true"></canvas>';
    for(var s2=0;s2<S;s2++) h+='<button type="button" class="ins7-seg" data-gseg="'+s2+'" data-gtake="'+k+'" aria-pressed="'+(g.comp[s2]===k)+'" aria-label="Take '+(k+1)+', beat '+(s2+1)+'"></button>';
    h+='</div></div>';
  }
  h+='</div><p class="gtc-msg" id="gtcMsg" role="status" aria-live="polite"></p>';
  p.innerHTML=h;
  placeTakes();
  p.querySelectorAll('canvas[data-gwave]').forEach(function(cv){ drawLane(cv,g,+cv.getAttribute('data-gwave')); });
  msg(g);
  syncTakesChip();
}
function placeTakes(){
  var p=$('gtcPanel'); if(!p||p.hidden) return;
  if(isPhone()){
    var v=$('sdView')||((SDo()&&SDo().app)||document.body); if(p.parentNode!==v) v.insertBefore(p,v.firstChild);
    p.classList.remove('ins7-float'); p.style.position=''; p.style.left=p.style.width=p.style.bottom='';
  } else {
    var app=(SDo()&&SDo().app)||document.body; if(p.parentNode!==app) app.appendChild(p);
    p.classList.add('ins7-float'); p.style.position='fixed';
    var ls=$('sdLanesScroll')||$('sdArr'); var r=ls?ls.getBoundingClientRect():{left:160,width:700,bottom:window.innerHeight-240};
    p.style.left=Math.round(r.left)+'px'; p.style.width=Math.round(Math.max(320,r.width))+'px'; p.style.bottom=Math.max(8,Math.round(window.innerHeight-r.bottom+64))+'px';   /* sits above the Clips / Takes dock */
  }
}
function stopAud(){ if(audition){ try{ audition.stop(); }catch(e){} audition=null; } }
function audit(buf){
  stopAud(); var C=ctx(); if(!C||!buf) return;
  reopenGate('audition');
  var an=window.galaSparkAnalyser, dest=(an&&an.context===C)?an:C.destination;
  var s=C.createBufferSource(); s.buffer=buf; var gn=C.createGain(); gn.gain.value=0.9; s.connect(gn); gn.connect(dest); s.start(); audition=s; s.onended=function(){ if(audition===s) audition=null; };
}
function onTakesClick(e){
  var t=e.target.closest&&e.target.closest('button'); if(!t) return; var g=find(cur); if(!g) return;
  if(t.id==='gtcClose'){ takesOpen=false; stopAud(); renderTakes(); return; }
  if(t.id==='gtcPlayComp'){ var L=layerOf(g); audit(L&&L.buffer); return; }
  if(t.hasAttribute('data-gaud')){ audit(passBuffer(g,+t.getAttribute('data-gaud'))); return; }
  if(t.hasAttribute('data-gall')){ API.takes.choose(g.id,null,+t.getAttribute('data-gall')); renderTakes(); return; }
  if(t.hasAttribute('data-gseg')){ API.takes.choose(g.id,+t.getAttribute('data-gseg'),+t.getAttribute('data-gtake')); renderTakes(); var f=$('gtcPanel').querySelector('[data-gseg="'+t.getAttribute('data-gseg')+'"][data-gtake="'+t.getAttribute('data-gtake')+'"]'); if(f) f.focus(); }
}
function onTakesChange(e){
  var g=find(cur);
  if(e.target.id==='gtcGroup'){ cur=e.target.value; renderTakes(); return; }
  if(e.target.id==='gtcPass'&&g){ API.takes.setPassBars(g.id,+e.target.value); renderTakes(); }
}
function syncTakesChip(){
  var chip=$('gtcChip');
  if(!groups.length){ if(chip) chip.hidden=true; return; }
  takesPanel();
  if(!chip){ chip=document.createElement('button'); chip.type='button'; chip.id='gtcChip'; chip.className='chip ins7-btn'; chip.setAttribute('aria-controls','gtcPanel'); chip.addEventListener('click',function(){ takesOpen=!takesOpen; renderTakes(); }); }
  /* phone: with the Arrange tools; desktop: a small chip at the lanes' lower-right corner (the tool bar is full) */
  var ph=$('sdPhoneTools');
  if(isPhone()&&ph){ if(chip.parentNode!==ph) ph.appendChild(chip); }
  else { var d=dock(); if(chip.parentNode!==d) d.appendChild(chip); }
  chip.hidden=false;
  chip.textContent='\uD83C\uDF99 Takes ('+groups.length+')'; chip.setAttribute('aria-pressed',String(!!takesOpen));
}
/* restore after reload: wait for Spark Safe Takes to put the layers back, then re-link each group by layer name */
function restoreTakes(){
  loadGroups().then(function(all){
    if(!all.length) return;
    var tries=0;
    (function look(){
      var found=0;
      all.forEach(function(s){ if(find(s.id)) return; var g=s; g.chans=(g.chans||[]).map(function(a){ return a instanceof Float32Array?a:new Float32Array(a); }); g.saved=true;
        if(layerOf(g)){ groups.push(g); found++; applyComp(g,true); } });   /* rebuild the comp from the kept takes at their own sample rate */
      if(found){ cur=groups[groups.length-1].id; renderTakes(); syncTakesChip(); }
      if(groups.length<all.length&&++tries<40) setTimeout(look,500);
      else if(tries>=40){ all.forEach(function(s){ if(!find(s.id)) dropGroup(s); }); }   /* its layer was deleted: let the takes go too */
    })();
  });
}

/* =====================================================================================================
   boot
   ===================================================================================================== */
function boot(){
  addCss();
  try{ fixNames(); }catch(e){}
  try{ new MutationObserver(function(muts){ for(var i=0;i<muts.length;i++){ var m=muts[i]; if(m.target&&m.target.closest&&m.target.closest('#gclPanel,#gtcPanel')) continue; queueNames(); return; } }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-label']}); }catch(e){}
  ensureToggles(); relinkAll();
  setInterval(function(){ dock(); ensureToggles(); syncTakesChip(); if(clipsOpen) renderClipsSoon(); },1500);
  try{ var s=SDo(); if(s&&typeof s.renderPads==='function'&&!s.renderPads.__ins7){ var o=s.renderPads; s.renderPads=function(){ var r=o.apply(this,arguments); try{ fixPads(document); }catch(e){} return r; }; s.renderPads.__ins7=true; } }catch(e){}
  if(window.indexedDB) restoreTakes();
  API.ready=true;
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();
