/* SPARK DESIGN · DEC 10 v1.1.0 (drop 2) — Spark Design (interface), Dec 10, 2026. PROPOSAL — not deployed; Muse owns deploys.
   Base: trevorgalactic-hano/trevor-galactic main 86b77b2 (live on trevorgalactic.com/spark at 6:32 AM CT Dec 10).
   An additive rung, loaded LAST (after the Layer Rail / Song Key rung). It forks no engine code and no project schema:
   every action below drives Spark's own buttons and published APIs (galaSparkDeepSpace = SD, galaSparkLab, SparkKeys,
   SD.setSongKey, SD.layerPlayToggle, SD.compileTake via the shell Record, galaInstrumentsDec7.clips).
   What it adds:
     1. Simple / Pro interface (Pro = today's full workspace, untouched).          localStorage sparkUiModeV1
     2. Beginner path: New song guide + 5-step bar Start → Play chords → Record → Arrange → Export.
     3. Spark Mobile (touch-first bottom nav: Play · Record · Arrange · Mix · More; wheel front and centre)
        and Spark Desktop (full workspace, shortcuts + overlay). Layout picked by /spark-layout-v1.js.
     4. Multi-step Undo + Redo (jam layers, production layers, song key/scale).
     5. Keyboard shortcuts overlay (?), ignored while typing.
     6. Friendly, honest error cards (sound blocked, mic denied, export failed, unsupported browser, load failure, offline).
     7. Short tips (dismissible; on/off + reset; stored on this device only — no tracking, nothing sent anywhere).
     8. QA r3 follow-ups: Live Clips panel clamped to the viewport + Esc closes it.
     9. Subdomain routing is NOT done here: the integrator's spark-host.js owns it. */
(function(){
'use strict';
var SD=window.galaSparkDeepSpace;
if(!SD||!SD.built||!SD.app) return;
var VERSION='1.1.0';
var $=function(id){ return document.getElementById(id); };
function lab(){ return window.galaSparkLab||null; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function ls(k,v){ try{ if(arguments.length<2){ var x=localStorage.getItem(k); return x==null?null:JSON.parse(x); } if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,JSON.stringify(v)); }catch(e){ return null; } }
function isMobile(){ return window.matchMedia('(max-width:900px)').matches; }   /* honours a forced layout (spark-layout-v1.js) */
function typing(t){ return !!(t&&(/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable)); }
function toast(m,ms){ try{ SD.toast(m,ms); }catch(e){} }
function save(){ var L=lab(); if(L&&L.saveProj){ try{ L.saveProj(); }catch(e){} } }
function refreshAll(){
  var L=lab();
  try{ L&&L.renderTracks&&L.renderTracks(); }catch(e){}
  try{ L&&L.renderProdLayers&&L.renderProdLayers(); }catch(e){}
  try{ L&&L.refreshSongWindow&&L.refreshSongWindow(); }catch(e){}
  try{ SD.renderArrange(); }catch(e){}
  try{ SD.renderMixer&&SD.renderMixer(); }catch(e){}
  try{ SD.refresh&&SD.refresh(); }catch(e){}
}
function rows(){ try{ return SD.rows()||[]; }catch(e){ return []; } }
function rowKey(r){ return r.kind+':'+r.idx; }
var LAYOUT=(window.sparkLayout&&window.sparkLayout.layout)||(isMobile()?'mobile':'desktop');
document.body.classList.add('sp2-on');

/* =========================================================================================
   1. SIMPLE / PRO
   ========================================================================================= */
var MODE_KEY='sparkUiModeV1';
function mode(){ var m=ls(MODE_KEY); return m==='pro'?'pro':'simple'; }
function applyMode(m){
  document.body.classList.toggle('sp2-simple',m==='simple');
  document.body.classList.toggle('sp2-pro',m==='pro');
  document.querySelectorAll('[data-sp2-mode]').forEach(function(b){ var on=b.getAttribute('data-sp2-mode')===m; b.setAttribute('aria-pressed',String(on)); b.classList.toggle('on',on); });
  var hp=$('sp2HdrPro'); if(hp){ hp.setAttribute('aria-pressed',String(m==='pro')); hp.classList.toggle('on',m==='pro'); }
  plainLabels(m==='simple');
  placeStepBar();
}
function setMode(m){ ls(MODE_KEY,m); applyMode(m); if(m==='pro') tip('pro'); toast(m==='pro'?'Pro mode — every tool is showing.':'Simple mode — the guided path is showing. Pro is one tap away.'); }
function modeSwitchHTML(id){
  return '<div class="sp2-seg" role="group" aria-label="Interface" id="'+id+'"><button type="button" data-sp2-mode="simple" aria-pressed="false" title="Simple: the guided path and the essentials">Simple</button><button type="button" data-sp2-mode="pro" aria-pressed="false" title="Pro: every tool in the full workspace">Pro</button></div>';
}

/* plain-language labels (technical term kept as tooltip / secondary text) */
var PLAIN=[
  ['#sdPos .hud-label:first-child','Position','Bar · Beat · Tick'],
  ['#sdTp .pos .hud-label','Position','Bar · Beat · Tick'],
  ['#sdTempoHud .hud-label','Speed','Tempo (BPM)'],
  ['#sdTop .hud.sd7-key .hud-label','Key','Song key — tap to change']
];
function plainLabels(on){
  PLAIN.forEach(function(p){ document.querySelectorAll(p[0]).forEach(function(el){
    if(!el.hasAttribute('data-sp2-orig')) el.setAttribute('data-sp2-orig',el.textContent);
    el.textContent=on?p[1]:el.getAttribute('data-sp2-orig'); el.title=p[2];
  }); });
  var T={sdMetro:'Click track (metronome)',sdMetroP:'Click track (metronome)',sdLoop:'Repeat (loop)',sdLoopP:'Repeat (loop)',sdBack:'Back to the start',sdBackP:'Back to the start',sdRec:'Record (counts you in first)',sdRecP:'Record (counts you in first)',sdExport:'Save your song as a .WAV audio file'};
  Object.keys(T).forEach(function(id){ var b=$(id); if(b) b.title=T[id]; });
  var ex=$('sdExport'); if(ex){ if(!ex.hasAttribute('data-sp2-orig')) ex.setAttribute('data-sp2-orig',ex.textContent); ex.textContent=on?'Save song (.WAV)':ex.getAttribute('data-sp2-orig'); }
}
/* visible words under the big transport buttons (Simple) */
function realPlay(){ try{ if(SD.prodPlaying&&SD.prodPlaying()) return 'prod'; if(SD.anyPlaying&&SD.anyPlaying()) return 'jam'; }catch(e){} return ''; }
function transportWords(){
  /* Play/Pause/Stop follows the engine's real transport state (SD.anyPlaying), not whatever label was set last */
  var rp=realPlay(), pw=rp==='prod'?'Pause':rp==='jam'?'Stop':'Play';
  ['sdPlay','sdPlayP'].forEach(function(id){ var b=$(id); if(!b) return; b.setAttribute('data-sp2-word',pw); b.setAttribute('data-sp2-state',rp?'playing':'stopped');
    var want=rp?(pw==='Pause'?'Pause':'Stop'):'Play'; if(b.getAttribute('aria-label')!==want) b.setAttribute('aria-label',want); });
  syncMagicMsg();
  [['sdRec','sdRecP'],['sdRec','sdRecP'],['sdAddTrack']].forEach(function(g){ g.forEach(function(id){ var b=$(id); if(!b) return;
    var al=(b.getAttribute('aria-label')||b.textContent||'').trim();
    var w=/pause/i.test(al)?'Pause':/^play/i.test(al)?'Play':/record/i.test(al)?'Record':'';
    if(w) b.setAttribute('data-sp2-word',w);
  }); });
}

/* =========================================================================================
   2. GUIDE: state, step bar, step panel, New song
   ========================================================================================= */
/* A fresh browser (no saved project at load) starts EMPTY: Spark's built-in 6 starter tracks keep their instrument slots but their notes are cleared.
   Starter content comes only from an explicit choice (New song, Magic). A saved project is never touched and no storage key changes. */
var FRESH=(function(){ try{ return localStorage.getItem('galaSparkDJV1')===null; }catch(e){ return false; } })();
var GUIDE_KEY='sparkGuideV1';
var G=ls(GUIDE_KEY)||{};
function gsave(){ ls(GUIDE_KEY,G); }
var STEPS=[
  {k:'start',  n:'Start',       sub:'New song'},
  {k:'play',   n:'Play chords', sub:'Add sounds'},
  {k:'record', n:'Record',      sub:'Your take'},
  {k:'arrange',n:'Arrange',     sub:'See it'},
  {k:'export', n:'Export',      sub:'Save .WAV'}
];
function partRow(){
  if(!G.part) return null;
  var rs=rows(), i, r;
  for(i=0;i<rs.length;i++){ r=rs[i]; if(r.kind===G.partKind&&r.idx===G.partIdx&&r.tr&&r.tr.inst===G.partInst) return r; }
  for(i=rs.length-1;i>=0;i--){ r=rs[i]; if(r.kind===G.partKind&&r.tr&&r.tr.inst===G.partInst&&r.tr.role!=='drums') return r; }
  return null;
}
function partNotes(){ var r=partRow(); return r&&r.tr&&r.tr.events?r.tr.events.length:0; }
function done(k){
  if(k==='start') return !!G.started;
  if(k==='play') return !!G.played;
  if(k==='record') return !!G.recorded||partNotes()>0;
  if(k==='arrange') return !!G.arranged;
  if(k==='export') return !!G.exported;
  return false;
}
function current(){ for(var i=0;i<STEPS.length;i++) if(!done(STEPS[i].k)) return i; return STEPS.length-1; }
var bar=document.createElement('nav'); bar.id='sp2Steps'; bar.setAttribute('aria-label','Make a song in 5 steps');
function renderBar(){
  var cur=current(), open=panelStep;
  bar.innerHTML='<ol>'+STEPS.map(function(s,i){
    var d=done(s.k);
    return '<li><button type="button" data-sp2-step="'+i+'" class="'+(d?'done ':'')+(i===cur?'cur ':'')+(open===i?'open':'')+'"'+(i===cur?' aria-current="step"':'')+' aria-expanded="'+(open===i)+'" aria-controls="sp2Panel" title="'+esc(s.n+' — '+s.sub)+'"><i aria-hidden="true">'+(d?'✓':(i+1))+'</i><span><b>'+esc(s.n)+'</b><small>'+esc(s.sub)+'</small></span><span class="sp2-vh">'+(d?' (done)':i===cur?' (next)':'')+'</span></button></li>';
  }).join('')+'</ol>';
}
bar.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-sp2-step]'); if(!b) return; var i=+b.getAttribute('data-sp2-step'); if(panelStep===i) closePanel(); else openPanel(i); });
function placeStepBar(){
  if(isMobile()){ var tp=$('sdHdr'); if(tp&&bar.parentNode!==SD.app) SD.app.insertBefore(bar,tp.nextSibling); }
  else { var m=$('sdMain'); if(m&&bar.parentNode!==m) m.insertBefore(bar,m.firstChild); }
}

/* the step panel (non-modal; Esc / ✕ close) */
var panel=document.createElement('section'); panel.id='sp2Panel'; panel.className='sp2-card'; panel.hidden=true; panel.setAttribute('aria-labelledby','sp2PanelT');
var panelStep=-1;
function openPanel(i){ panelStep=i; panel.hidden=false; renderPanel(); renderBar(); var f=panel.querySelector('.sp2-primary')||panel.querySelector('button'); if(f) try{ f.focus({preventScroll:true}); }catch(e){} tip(STEPS[i].k); }
function closePanel(){ panelStep=-1; panel.hidden=true; renderBar(); }
function goPlay(chords){
  if(isMobile()){ SD.setPhoneView&&SD.setPhoneView('play'); }
  else { var c=SD.app.querySelector('[data-mv="play"]'); if(c) c.click(); }
  setTimeout(function(){ if(chords!==false){ var b=$('sdPlayModeChords'); if(b&&b.getAttribute('aria-pressed')!=='true') b.click(); } deskChords(); },60);
}
function goArrange(){
  if(isMobile()){ SD.setPhoneView&&SD.setPhoneView('arr'); }
  else { var c=SD.app.querySelector('[data-mv="arrange"]'); if(c) c.click(); }
}
function wheelOn(){ var b=$('sdPlayModeChords'); return !!(b&&b.getAttribute('aria-pressed')==='true'); }
function inPlay(){ return isMobile()?SD.phoneView==='play':SD.mainView==='play'; }
function takeRec(){ try{ var R=window.SparkKeys&&SparkKeys.recorder; return !!(R&&R.isRecording&&R.isRecording()); }catch(e){ return false; } }
function pressRecord(){ var b=$(isMobile()?'sdRecP':'sdRec')||$('sdRec'); if(b) b.click(); }
function renderPanel(){
  if(panelStep<0) return;
  var s=STEPS[panelStep], h='';
  var head='<div class="sp2-ph"><span class="sp2-kicker">Step '+(panelStep+1)+' of 5</span><h2 id="sp2PanelT">'+esc(s.n)+'</h2><button type="button" class="sp2-x" data-sp2="close" aria-label="Close the step card">✕</button></div>';
  var pr=partRow();
  if(s.k==='start'){
    h='<p>Pick a style, a key and the instrument you will play. Spark sets up a ready-to-play song for you.</p>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn sp2-primary" data-sp2="wizard">✨ New song</button></div>'+
      (G.started?'<p class="sp2-note">Your song: '+esc(G.summary||'')+'</p>':'<p class="sp2-note">Already have a song? Skip ahead — your current song stays as it is.</p>');
  } else if(s.k==='play'){
    h=(isMobile()?'<p><b>Tap a wedge on the wheel</b> to play that chord. Tap the <b>centre</b> to play it again. Hold to keep it ringing.</p>':
        '<p><b>Tap a wedge on the chord wheel</b> to play that chord, or tap the <b>centre</b> to play the chord it shows. You can also play the keyboard (keys <kbd>A</kbd>–<kbd>K</kbd>).</p>')+
      '<div class="sp2-row"><button type="button" class="sp2-btn sp2-primary" data-sp2="play">🎡 Show the chord wheel</button><button type="button" class="sp2-btn" data-sp2="keys">🎹 Keyboard instead</button></div>'+
      '<p class="sp2-note">Want to hear one layer of the band on its own? Tap its ▶ in the Layers rail.</p>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn" data-sp2="next">I played some chords — next →</button></div>';
  } else if(s.k==='record'){
    var rec=takeRec();
    h='<p>Tap <b>Record</b>, play chords on the wheel, then tap <b>Record</b> again to stop. Your notes land in Arrange on <b>'+esc(pr?pr.name:'your layer')+'</b>.</p>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn sp2-rec sp2-primary" data-sp2="rec" aria-pressed="'+rec+'">'+(rec?'■ Stop recording':'● Record')+'</button></div>'+
      '<p class="sp2-note">No microphone needed — this records the notes you play. Prefer to sing? <button type="button" class="sp2-link" data-sp2="mic">Record your voice instead</button> (asks for the microphone).</p>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn" data-sp2="skip">Skip this step</button></div>';
  } else if(s.k==='arrange'){
    var n=partNotes();
    h='<p>'+(n?'Your take is in Arrange — <b>'+n+' note'+(n===1?'':'s')+'</b> on <b>'+esc(pr?pr.name:'your layer')+'</b>.':'Arrange shows every layer of your song on a timeline.')+' Tap ▶ on a layer to hear it alone; tap Play to hear everything.</p>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn sp2-primary" data-sp2="arrange">🧭 Show me in Arrange</button><button type="button" class="sp2-btn" data-sp2="playall">▶ Play the song</button></div>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn" data-sp2="next">Sounds good — next →</button></div>';
  } else if(s.k==='export'){
    h='<p>Save your song as a <b>.WAV</b> audio file. It plays in any music app and is saved to your device’s downloads.</p>'+
      '<div class="sp2-row"><button type="button" class="sp2-btn sp2-gold sp2-primary" data-sp2="export">⬇ Export .WAV</button></div>'+
      '<p class="sp2-note" id="sp2ExportMsg" role="status">'+(G.exported?'Saved: '+esc(G.exportedName||'your song')+'. Export again any time.':'Rendering takes a few seconds.')+'</p>';
  }
  panel.innerHTML=head+'<div class="sp2-pb">'+h+'</div>';
}
panel.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-sp2]'); if(!b) return;
  var a=b.getAttribute('data-sp2');
  if(a==='close') closePanel();
  else if(a==='wizard') openWizard();
  else if(a==='play'){ goPlay(true); }
  else if(a==='keys'){ goPlay(false); var k=$('sdPlayModeKeys'); if(k) setTimeout(function(){ k.click(); deskChords(); },80); }
  else if(a==='next'){ if(panelStep===1) G.played=true; if(panelStep===3) G.arranged=true; gsave(); openPanel(Math.min(4,panelStep+1)); }
  else if(a==='rec'){ if(!inPlay()) goPlay(true); setTimeout(function(){ pressRecord(); setTimeout(renderPanel,250); },inPlay()?0:200); }
  else if(a==='mic'){ goArrange(); setTimeout(function(){ micPrecheck(function(){ pressRecord(); }); },150); }
  else if(a==='skip'){ G.recorded=true; gsave(); openPanel(3); }
  else if(a==='arrange'){ showPart(); G.arranged=true; gsave(); renderBar(); }
  else if(a==='playall'){ try{ SD.play(); }catch(x){} }
  else if(a==='export'){ doExport(); }
});
function showPart(){
  goArrange();
  setTimeout(function(){
    var r=partRow(); if(!r) return;
    var k=rowKey(r); SD.sel={rowKey:k,a:0,b:SD.totalSteps()}; try{ SD.renderArrange(); }catch(e){}
    var el=SD.app.querySelector('.head[data-row="'+k+'"],.card[data-row="'+k+'"]');
    if(el){ try{ el.scrollIntoView({block:'nearest',inline:'nearest'}); }catch(x){} el.classList.add('sp2-flash'); setTimeout(function(){ el.classList.remove('sp2-flash'); },2400); }
  },120);
}

/* ---- New song (modal) ---- */
var STYLES=[
  {id:'pop',    n:'Pop',       d:'Bright and catchy',      tempo:100, prog:'I–V–vi–IV (pop)',          mode:'major'},
  {id:'chill',  n:'Chill',     d:'Slow and relaxed',       tempo:80,  prog:'I–vi–IV–V (50s)',          mode:'major'},
  {id:'anthem', n:'Anthem',    d:'Big and uplifting',      tempo:112, prog:'vi–IV–I–V (anthem)',       mode:'major'},
  {id:'epic',   n:'Epic',      d:'Dark and cinematic',     tempo:90,  prog:'i–VI–III–VII (epic minor)',mode:'minor'},
  {id:'classic',n:'Classic',   d:'Rock-and-roll changes',  tempo:126, prog:'I–IV–V–IV (classic)',      mode:'major'}
];
var VOICES=[['Concert Grand','Piano'],['Comet Keys','Electric keys'],['Solar Strings','Strings'],['Nebula Pad','Soft pad'],['Star Lead','Synth lead'],['Harp','Harp']];
var KEYN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
var wiz=null, wizState=null, wizReturn=null;
function availVoices(){ var pv=$('playVoice'); if(!pv) return VOICES; var have={}; [].forEach.call(pv.options,function(o){ have[o.value]=1; }); var v=VOICES.filter(function(x){ return have[x[0]]; }); return v.length?v:VOICES; }
function openWizard(){
  wizReturn=document.activeElement;
  var P=lab()&&lab().getP?lab().getP():{key:0,scale:'Major',tempo:96};
  var st=STYLES[0];
  wizState=wizState||{style:st.id,tempo:st.tempo,key:((+P.key)%12+12)%12,mode:st.mode,len:'song',voice:availVoices()[0][0]};
  if(!wiz){
    wiz=document.createElement('div'); wiz.id='sp2Wiz'; wiz.className='sp2-modal'; wiz.hidden=true;
    wiz.innerHTML='<div class="sp2-shade" data-w="cancel"></div><div class="sp2-dialog" role="dialog" aria-modal="true" aria-labelledby="sp2WizT"><div class="sp2-ph"><span class="sp2-kicker">Spark Professional · New song</span><h2 id="sp2WizT">Set up your song</h2><button type="button" class="sp2-x" data-w="cancel" aria-label="Close without changing your song">✕</button></div><div class="sp2-wb"></div><div class="sp2-wf"><p class="sp2-note">This replaces the song on this device. Undo brings it back.</p><button type="button" class="sp2-btn" data-w="cancel">Cancel</button><button type="button" class="sp2-btn sp2-gold sp2-primary" data-w="go">Create my song</button></div></div>';
    document.body.appendChild(wiz);
    wiz.addEventListener('click',onWiz);
    wiz.addEventListener('input',function(e){ if(e.target.id==='sp2WTempo'){ wizState.tempo=+e.target.value; var o=$('sp2WTempoV'); if(o) o.textContent=wizState.tempo+' BPM'; var d=$('sp2WLen'); if(d) renderWizLen(); } });
    wiz.addEventListener('change',function(e){ if(e.target.id==='sp2WKey'){ wizState.key=+e.target.value; } });
    wiz.addEventListener('keydown',trapTab);
  }
  renderWiz(); wiz.hidden=false; document.body.classList.add('sp2-modal-open');
  var f=wiz.querySelector('[data-wstyle][aria-pressed="true"]'); if(f) f.focus();
}
function songSecs(t){ return Math.round(40*4*60/t); }
function renderWizLen(){ var d=$('sp2WLen'); if(!d) return; var s=songSecs(wizState.tempo); d.textContent='about '+Math.floor(s/60)+' min '+(s%60)+' s at '+wizState.tempo+' BPM'; }
function seg(name,items,cur,attr){ return '<div class="sp2-choices" role="group" aria-label="'+esc(name)+'">'+items.map(function(it){ var on=it[0]===cur; return '<button type="button" '+attr+'="'+esc(it[0])+'" aria-pressed="'+on+'" class="'+(on?'on':'')+'"><b>'+esc(it[1])+'</b>'+(it[2]?'<small>'+esc(it[2])+'</small>':'')+'</button>'; }).join('')+'</div>'; }
function renderWiz(){
  var s=wizState, b=wiz.querySelector('.sp2-wb');
  b.innerHTML=
   '<h3>1 · Style</h3>'+seg('Style',STYLES.map(function(x){ return [x.id,x.n,x.d+' · '+x.tempo+' BPM']; }),s.style,'data-wstyle')+
   '<p class="sp2-note">'+esc((STYLES.filter(function(x){ return x.id===s.style; })[0]||STYLES[0]).prog)+' chord pattern — a starting point you can change later.</p>'+
   '<h3>2 · Speed</h3><label class="sp2-range" for="sp2WTempo"><span>Speed <small>(tempo)</small></span><input type="range" id="sp2WTempo" min="70" max="170" step="1" value="'+s.tempo+'"><output id="sp2WTempoV">'+s.tempo+' BPM</output></label>'+
   '<h3>3 · Key</h3><div class="sp2-keyrow"><label for="sp2WKey">Home note</label><select id="sp2WKey">'+KEYN.map(function(k,i){ return '<option value="'+i+'"'+(i===s.key?' selected':'')+'>'+k+'</option>'; }).join('')+'</select>'+
     seg('Mood',[['major','Major','bright'],['minor','Minor','moody']],s.mode,'data-wmode')+'</div>'+
   '<p class="sp2-note">Not sure? Keep C. You can change the key any time — tap the key in the top bar.</p>'+
   '<h3>4 · Your instrument</h3>'+seg('Instrument',availVoices().map(function(v){ return [v[0],v[1],v[0]]; }),s.voice,'data-wvoice')+
   '<h3>5 · Length</h3>'+seg('Length',[['song','Full song','intro, verses, choruses, ending'],['loop','Short loop','one repeating bar']],s.len,'data-wlen')+
   '<p class="sp2-note" id="sp2WLen"></p>';
  renderWizLen(); if(s.len!=='song'){ var d=$('sp2WLen'); if(d) d.textContent='One bar that repeats — the export renders it twice.'; }
}
function onWiz(e){
  var b=e.target.closest&&e.target.closest('button,[data-w]'); if(!b) return;
  if(b.hasAttribute('data-wstyle')){ var st=STYLES.filter(function(x){ return x.id===b.getAttribute('data-wstyle'); })[0]; wizState.style=st.id; wizState.tempo=st.tempo; wizState.mode=st.mode; renderWiz(); focusSel('[data-wstyle="'+st.id+'"]'); return; }
  if(b.hasAttribute('data-wmode')){ wizState.mode=b.getAttribute('data-wmode'); renderWiz(); focusSel('[data-wmode="'+wizState.mode+'"]'); return; }
  if(b.hasAttribute('data-wvoice')){ wizState.voice=b.getAttribute('data-wvoice'); renderWiz(); focusSel('[data-wvoice="'+wizState.voice+'"]'); return; }
  if(b.hasAttribute('data-wlen')){ wizState.len=b.getAttribute('data-wlen'); renderWiz(); focusSel('[data-wlen="'+wizState.len+'"]'); return; }
  var a=b.getAttribute('data-w');
  if(a==='cancel') closeWizard();
  else if(a==='go'){ var ok=createSong(wizState); closeWizard(); if(ok){ openPanel(1); goPlay(true); } }
}
function focusSel(s){ var el=wiz.querySelector(s); if(el) el.focus(); }
function closeWizard(){ if(!wiz) return; wiz.hidden=true; document.body.classList.remove('sp2-modal-open'); if(wizReturn&&wizReturn.focus) try{ wizReturn.focus(); }catch(e){} }
function trapTab(e){
  if(e.key!=='Tab') return;
  var f=[].filter.call(e.currentTarget.querySelectorAll('button,select,input'),function(x){ return x.offsetParent!==null; });
  if(!f.length) return; var first=f[0], last=f[f.length-1];
  if(e.shiftKey&&document.activeElement===first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey&&document.activeElement===last){ e.preventDefault(); first.focus(); }
}
/* Builds the song with Spark's own controls; the key goes through Muse's key changer (SD.setSongKey). */
function createSong(s){
  var L=lab(); if(!L||!L.getP){ showError('load'); return false; }
  var st=STYLES.filter(function(x){ return x.id===s.style; })[0]||STYLES[0];
  try{ SD.stop(); }catch(e){}
  flushHistory();
  var P=L.getP(), scaleName=s.mode==='minor'?'Natural Minor':'Major';
  /* theory: set silently (their 'change' handler would regenerate the old layers); P is what the generators read */
  P.prog=st.prog; P.scale=scaleName; P.key=s.key;
  var ks=$('keySel'), ss=$('scaleSel'), ps=$('progSel'); if(ks) ks.value=String(s.key); if(ss) ss.value=scaleName; if(ps) ps.value=st.prog;
  var te=$('tempo'); if(te){ te.value=String(s.tempo); te.dispatchEvent(new Event('input',{bubbles:true})); }
  function part(){ var t={id:Math.random().toString(36).slice(2,8),inst:s.voice,role:'chords',vol:0.85,mute:false,solo:false,drums:null,events:[]}; try{ L.eqOf(t); L.fxOf(t); }catch(e){} return t; }
  /* Trevor's order (Dec 24, 2026): a new song starts cleanly with 0 existing tracks */
  var live=L.getTracks();
  if(Array.isArray(live)) live.length=0;
  var S0=SD.song(); if(S0&&Array.isArray(S0.tracks)) S0.tracks.length=0;
  var aud0=L.getAudioLayers?L.getAudioLayers():null; if(Array.isArray(aud0)) aud0.length=0;
  var partKind='jam', partIdx=-1;
  save();
  try{ if(typeof SD.setSongKey==='function') SD.setSongKey(s.key,s.mode); }catch(e){}   /* Muse's key changer: syncs the wheel, key display and selects */
  try{ if(window.SparkKeys&&SparkKeys.selectInstrument) SparkKeys.selectInstrument('voice',s.voice); }catch(e){}
  refreshAll();
  G={started:true,part:1,partKind:partKind,partIdx:partIdx,partInst:s.voice,summary:st.n+' · '+KEYN[s.key]+' '+(s.mode==='minor'?'Minor':'Major')+' · '+s.tempo+' BPM · '+(VOICES.filter(function(v){ return v[0]===s.voice; })[0]||[s.voice,s.voice])[1]+(s.len==='song'?' · full song':' · loop')};
  gsave(); renderBar();
  var r=partRow(); if(r){ SD.sel={rowKey:rowKey(r),a:0,b:SD.totalSteps()}; try{ SD.renderArrange(); }catch(e){} }
  toast('✨ Your song is ready: '+G.summary+'. Next: play chords on the wheel.',4200);
  return true;
}

/* desktop: Muse's chord wheel lives in the phone Play view; on Desktop the same element is shown inside the Play view */
var deskHome=null;
function deskChords(){
  var row=$('sdPlayModeRow'), chh=$('sdChordHost'), host=$('sdHost');
  if(!row||!chh) return;
  if(!isMobile()&&host){
    var w=$('sp2DeskPlay');
    if(!w){ w=document.createElement('div'); w.id='sp2DeskPlay'; w.setAttribute('aria-label','Chord wheel or keyboard'); }
    if(!deskHome) deskHome={rowP:row.parentNode,rowN:row.nextSibling,chP:chh.parentNode,chN:chh.nextSibling};
    if(w.parentNode!==host){ var rail=$('sdLayerRail'); host.insertBefore(w,rail&&rail.parentNode===host?rail.nextSibling:host.firstChild); }
    if(row.parentNode!==w) w.appendChild(row);
    if(chh.parentNode!==w) w.appendChild(chh);
    var chords=$('sdPlayModeChords')&&$('sdPlayModeChords').getAttribute('aria-pressed')==='true';
    document.body.classList.toggle('sp2-desk-chords',chords&&!document.body.classList.contains('sp2-desk-strings'));
    deskStrings(w);
  } else if(deskHome&&row.parentNode&&row.parentNode.id==='sp2DeskPlay'){
    try{ deskHome.rowP.insertBefore(row,deskHome.rowN&&deskHome.rowN.parentNode===deskHome.rowP?deskHome.rowN:null); }catch(e){ deskHome.rowP.appendChild(row); }
    try{ deskHome.chP.insertBefore(chh,deskHome.chN&&deskHome.chN.parentNode===deskHome.chP?deskHome.chN:null); }catch(e){ deskHome.chP.appendChild(chh); }
    document.body.classList.remove('sp2-desk-chords');
    stringsHomeBack();
  }
}
/* Desktop parity for Muse's big strings player: main only shows it in the phone Play view (#sdPlayV is
   hidden at 901px+). On desktop, a "Strings" button beside Keys/Chords moves Muse's own #sgPanel into the
   desktop Play area and drives Muse's own switch ([data-sw]); nothing is copied or re-implemented. */
var sgHome=null;
function deskStrings(w){
  var sb=$('sp2DeskStrings');
  if(!sb){ sb=document.createElement('button'); sb.type='button'; sb.id='sp2DeskStrings'; sb.className='sp2-btn'; sb.setAttribute('aria-pressed','false'); sb.setAttribute('data-spark-step','strings-open'); sb.innerHTML='🎸 Strings';
    sb.addEventListener('click',function(){ var on=!document.body.classList.contains('sp2-desk-strings'); setDeskStrings(on); }); }
  var row=$('sdPlayModeRow'); if(row&&sb.parentNode!==row) row.appendChild(sb);
  var pnl=$('sgPanel'); if(pnl&&document.body.classList.contains('sp2-desk-strings')&&pnl.parentNode!==w){ if(!sgHome) sgHome={p:pnl.parentNode,n:pnl.nextSibling}; w.appendChild(pnl); }
}
function setDeskStrings(on){
  var sw=document.querySelector('#sgSwitch [data-sw="'+(on?'strings':'keys')+'"]'); if(sw) sw.click();
  document.body.classList.toggle('sp2-desk-strings',on);
  var sb=$('sp2DeskStrings'); if(sb) sb.setAttribute('aria-pressed',String(on));
  if(on) document.body.classList.remove('sp2-desk-chords'); else stringsHomeBack();
  deskChords();
}
function stringsHomeBack(){ var pnl=$('sgPanel'); if(sgHome&&pnl&&pnl.parentNode&&pnl.parentNode.id==='sp2DeskPlay'){ try{ sgHome.p.insertBefore(pnl,sgHome.n&&sgHome.n.parentNode===sgHome.p?sgHome.n:null); }catch(e){ sgHome.p.appendChild(pnl); } }
  if(isMobile()) document.body.classList.remove('sp2-desk-strings'); }
document.addEventListener('click',function(e){ if(!(e.target.closest&&e.target.closest('#sdPlayModeKeys,#sdPlayModeChords,[data-mv]'))) return; if(!isMobile()&&document.body.classList.contains('sp2-desk-strings')&&e.target.closest('#sdPlayModeKeys,#sdPlayModeChords')) setDeskStrings(false); setTimeout(deskChords,30); },true);
/* the beginner path notices a chord being played (wheel wedge / centre / keys) */
document.addEventListener('pointerdown',function(e){
  if(G.started&&!G.played&&e.target.closest&&e.target.closest('#sdChordGrid,#spkKeysZone')){ G.played=true; gsave(); renderBar(); if(panelStep===1) renderPanel(); }
},true);

/* =========================================================================================
   3. SPARK MOBILE: bottom nav (Play · Record · Arrange · Mix · More) + More sheet
   ========================================================================================= */
var NAV_ICON={
 play:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/></svg>',
 rec:'<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="currentColor"/></svg>',
 arr:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 6h10M8 12h12M4 18h8"/></svg>',
 mix:'<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M7 4v16M12 4v16M17 4v16"/></svg>',
 more:'<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
};
var nav=null, more=null;
function buildMobile(){
  if(nav) return;
  nav=document.createElement('nav'); nav.id='sp2Nav'; nav.setAttribute('aria-label','Spark Mobile');
  nav.innerHTML=
    '<button type="button" data-nav="play" aria-pressed="false">'+NAV_ICON.play+'<span>Play</span></button>'+
    '<button type="button" data-nav="arr" aria-pressed="false">'+NAV_ICON.arr+'<span>Arrange</span></button>'+
    '<button type="button" data-nav="rec" class="sp2-navrec" aria-pressed="false" aria-label="Record">'+NAV_ICON.rec+'<span>Record</span></button>'+
    '<button type="button" data-nav="mix" aria-pressed="false">'+NAV_ICON.mix+'<span>Mix</span></button>'+
    '<button type="button" data-nav="more" aria-expanded="false" aria-controls="sp2More">'+NAV_ICON.more+'<span>More</span></button>';
  SD.app.appendChild(nav);
  nav.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-nav]'); if(!b) return;
    var k=b.getAttribute('data-nav');
    if(k==='play') goPlay(true);
    else if(k==='arr') goArrange();
    else if(k==='mix') SD.setPhoneView&&SD.setPhoneView('mix');
    else if(k==='rec'){ micAware(function(){ pressRecord(); }); }
    else if(k==='more') openMore();
    if(k!=='more') closeMore();
    syncNav();
  });
}
function micAware(fn){ if(inPlay()) fn(); else micPrecheck(fn); }
function syncNav(){
  if(!nav) return;
  var v=SD.phoneView;
  nav.querySelectorAll('[data-nav]').forEach(function(b){ var k=b.getAttribute('data-nav'); if(k==='rec'||k==='more') return; var on=(k===v); b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on)); });
  var rb=nav.querySelector('[data-nav="rec"]'), live=takeRec()||(SD.micRecording&&SD.micRecording());
  if(rb){ rb.classList.toggle('live',!!live); rb.setAttribute('aria-pressed',String(!!live)); rb.querySelector('span').textContent=live?'Stop':'Record'; rb.setAttribute('aria-label',live?'Stop recording':'Record'); }
}
/* ---- drop 2: Open from Float (songs saved with "SAVE SONG TO FLOAT" live in IndexedDB galaFloatDrive / files as {app:'Spark',kind:'song',blob:<galaSparkDJV1 JSON>}) ---- */
var floatDlg=null, floatReturn=null;
function floatList(cb){
  var req; try{ req=indexedDB.open('galaFloatDrive',1); }catch(e){ cb(null,'This device does not offer the Float drive.'); return; }
  req.onupgradeneeded=function(){ var d=req.result; if(!d.objectStoreNames.contains('files')) d.createObjectStore('files',{keyPath:'id',autoIncrement:true}); };
  req.onerror=function(){ cb(null,'The Float drive could not be opened on this device.'); };
  req.onsuccess=function(){ var d=req.result; try{ var r=d.transaction('files','readonly').objectStore('files').getAll();
    r.onsuccess=function(){ try{ d.close(); }catch(e){} cb((r.result||[]).filter(function(f){ return f&&f.app==='Spark'&&f.kind==='song'&&(f.blob||f.text); }).sort(function(a,b){ return (b.addedAt||0)-(a.addedAt||0); })); };
    r.onerror=function(){ cb(null,'The Float drive could not be read.'); }; }catch(e){ cb(null,'The Float drive could not be read.'); } };
}
function floatText(blob){ return blob.text?blob.text():new Promise(function(res,rej){ var fr=new FileReader(); fr.onload=function(){ res(fr.result); }; fr.onerror=rej; fr.readAsText(blob); }); }
function closeFloat(){ if(floatDlg&&!floatDlg.hidden){ floatDlg.hidden=true; document.body.classList.remove('sp2-modal-open'); if(floatReturn&&floatReturn.focus) try{ floatReturn.focus(); }catch(e){} } }
function openFloat(){
  floatReturn=document.activeElement;
  if(!floatDlg){
    floatDlg=document.createElement('div'); floatDlg.id='sp2Float'; floatDlg.className='sp2-modal'; floatDlg.hidden=true;
    floatDlg.innerHTML='<div class="sp2-shade" data-fl="close"></div><div class="sp2-dialog" role="dialog" aria-modal="true" aria-labelledby="sp2FloatT"><div class="sp2-ph"><span class="sp2-kicker">Float drive</span><h2 id="sp2FloatT">Open from Float</h2><button type="button" class="sp2-x" data-fl="close" data-spark-step="float-cancel" aria-label="Close">✕</button></div><p class="sp2-note" id="sp2FloatMsg" role="status" aria-live="polite">Looking in your Float drive…</p><div id="sp2FloatList"></div><p class="sp2-note">Opening a song replaces the song on screen. Use “Save song to Float” first if you want to keep it.</p></div>';
    document.body.appendChild(floatDlg);
    floatDlg.addEventListener('keydown',function(e){ if(e.key==='Escape'){ e.stopPropagation(); closeFloat(); } else trapTab(e); });
    floatDlg.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-fl]'); if(!b) return; var a=b.getAttribute('data-fl'); if(a==='close'){ closeFloat(); return; }
      var rec=floatRecs[+a.replace('f:','')]; if(!rec) return; var m=$('sp2FloatMsg'); m.textContent='Opening “'+rec.name+'”…';
      (rec.blob?floatText(rec.blob):Promise.resolve(rec.text)).then(function(txt){ var doc=JSON.parse(txt); if(!doc||typeof doc!=='object'||Array.isArray(doc)) throw new Error('shape'); localStorage.setItem('galaSparkDJV1',txt); location.reload(); })
        .catch(function(){ m.textContent='That file in your Float drive could not be opened. Your current song was not changed.'; }); });
  }
  floatDlg.hidden=false; document.body.classList.add('sp2-modal-open');
  var m=$('sp2FloatMsg'), l=$('sp2FloatList'); m.textContent='Looking in your Float drive…'; l.innerHTML='';
  floatList(function(recs,err){ floatRecs=recs||[]; if(err){ m.textContent=err; return; }
    if(!floatRecs.length){ m.textContent='No songs in your Float drive yet. Tap “Save song to Float” to put one there.'; return; }
    m.textContent=floatRecs.length+(floatRecs.length===1?' song':' songs')+' in your Float drive. Pick one to open.';
    l.innerHTML=floatRecs.map(function(r,i){ var d=r.addedAt?new Date(r.addedAt).toLocaleString([], {dateStyle:'medium',timeStyle:'short'}):''; return '<button type="button" class="sp2-btn" style="width:100%;min-height:52px;justify-content:space-between;margin:4px 0;text-align:left" data-fl="f:'+i+'" data-spark-step="float-file" data-spark-value="'+i+'"><span>☁️ '+esc(r.name||'Song')+'</span><small>'+esc(d)+'</small></button>'; }).join('');
    var f=l.querySelector('button'); if(f) f.focus(); });
  var x=floatDlg.querySelector('.sp2-x'); if(x&&!floatRecs.length) x.focus();
}
var floatRecs=[];
/* drop 2 (blocker 1): Spark Instruments' floating "✦ Sound Lab" launcher (fixed, bottom:150px on narrow screens) sat on top of the key changer and the transport.
   On narrow screens it is now tucked away until opened from More → Sound Lab; on wide screens it stays where it was. Its own code is untouched. */
function labHost(){ return document.getElementById('sparkSoundLab'); }
function labLaunch(){ var h=labHost(); return h&&h.shadowRoot&&h.shadowRoot.querySelector('.launch'); }
function labSync(){ var h=labHost(); if(!h) return; var l=labLaunch(), open=!!(l&&l.getAttribute('aria-expanded')==='true');
  var narrow=window.innerWidth<=760||document.documentElement.getAttribute('data-sp-layout')==='mobile';
  /* also tuck it away while the Chord Player grid or the Octave Player is showing (it overlapped Oct 3 cells at 1440×900) */
  var chordUI=false; try{ var cp=document.getElementById('sp2ChordPlayer'), op=document.getElementById('sp2OctPlayer');
    chordUI=!!((cp&&!cp.hidden&&cp.getClientRects().length)||(op&&!op.hidden)); }catch(e){}
  if((narrow||chordUI)&&!open) h.setAttribute('data-sp-labhide',''); else h.removeAttribute('data-sp-labhide'); }
function labOpen(){ var h=labHost(), l=labLaunch(); if(!h||!l){ toast('Sound Lab is not on this page.'); return; } h.removeAttribute('data-sp-labhide'); if(l.getAttribute('aria-expanded')!=='true') l.click(); setTimeout(labSync,300); }
setInterval(labSync,500); window.addEventListener('resize',labSync);
/* drop 2 (blocker 2): the step card must never sit on the chord-wheel centre. If it does (any layout, forced or auto), it docks to the bottom edge, short enough to leave the wheel centre free. */
function wheelGuard(){ var p=document.getElementById('sp2Panel'), c=document.querySelector('#sdChordGrid svg circle'); if(!p) return;
  if(p.hidden||!c||!c.getBoundingClientRect().width){ p.removeAttribute('data-sp2-dock'); return; }
  var pr=p.getBoundingClientRect(), cr=c.getBoundingClientRect(); if(!pr.width) return;
  var cx=cr.x+cr.width/2, cy=cr.y+cr.height/2, pad=14;
  var hit=cx>pr.left-pad&&cx<pr.right+pad&&cy>pr.top-pad&&cy<pr.bottom+pad;
  if(hit) p.setAttribute('data-sp2-dock',''); }
setInterval(wheelGuard,350);
var MORE_ITEMS=[
  ['mode','Interface'],['grp','Song'],['new','✨ New song'],['guide','🧭 Show the 5 steps'],['export','⬇ Export .WAV'],['psave','💾 Save project (.sparkproject)'],['popen','📂 Open a project file'],['proxy:spkMidiExport','🎹 Export .MID'],['proxy:spkFloatSave','☁️ Save song to Float'],['floatopen','☁️ Open from Float'],
  ['grp','Edit'],['undo','↶ Undo'],['redo','↷ Redo'],['view:pads','🥁 Pads'],['view:sounds','🎵 Sounds'],
  ['grp','Helpers'],['proxy:spdawMedallion','🪄 Magic'],['proxy:fairyTeachBtn','🧚 Teach me'],['proxy:spkMidiTab','🎵 MIDI'],['proxy:spioBtn','🎧 Mic & phones'],['proxy:spimpBtn','📥 Import a file'],['soundlab','✦ Sound Lab (keys, MIDI, metronome, mixer)'],['tools','🧰 All Spark tools'],
  ['grp','Settings'],['settings','⚙️ Layout, interface & tips']
];
function openMore(){
  if(!more){
    more=document.createElement('div'); more.id='sp2More'; more.className='sp2-sheet'; more.hidden=true; more.setAttribute('role','dialog'); more.setAttribute('aria-label','More');
    document.body.appendChild(more);
    more.addEventListener('click',function(e){
      if(e.target===more){ closeMore(); return; }
      var mb0=e.target.closest&&e.target.closest('[data-sp2-mode]'); if(mb0){ e.stopPropagation(); setMode(mb0.getAttribute('data-sp2-mode')); return; }
      var b=e.target.closest&&e.target.closest('[data-more]'); if(!b) return;
      var k=b.getAttribute('data-more'); closeMore();
      if(k==='close') return;
      if(k==='new') openWizard();
      else if(k==='guide') openPanel(current());
      else if(k==='export') doExport();
      else if(k==='psave') projSave();
      else if(k==='popen') projOpen();
      else if(k==='undo') SD.undoEdit();
      else if(k==='redo') redo();
      else if(k==='tools') SD.openTools&&SD.openTools();
      else if(k==='settings') openSettings();
      else if(k.indexOf('view:')===0) SD.setPhoneView&&SD.setPhoneView(k.slice(5));
      else if(k==='soundlab'){ labOpen(); }
      else if(k==='floatopen'){ openFloat(); }
      else if(k.indexOf('proxy:')===0){ var t=$(k.slice(6)); if(t) t.click(); else toast('That helper is not on this page.'); }
      syncNav();
    });
    more.addEventListener('keydown',trapTab);
  }
  more.innerHTML='<div class="sp2-sheetbox"><div class="sp2-ph"><h2>More</h2><button type="button" class="sp2-x" data-more="close" aria-label="Close More">✕</button></div><div class="sp2-moregrid">'+
    MORE_ITEMS.filter(function(it){ return projApi()||(it[0]!=='psave'&&it[0]!=='popen'); }).map(function(it){ if(it[0]==='mode') return '<div class="sp2-grp">Interface</div><div class="sp2-morerow">'+modeSwitchHTML('sp2MoreMode')+'</div>'; if(it[0]==='grp') return '<div class="sp2-grp">'+esc(it[1])+'</div>'; if(it[0].indexOf('proxy:')===0&&!$(it[0].slice(6))) return ''; return '<button type="button" data-more="'+it[0]+'">'+esc(it[1])+'</button>'; }).join('')+'</div></div>';
  applyMode(mode()); more.hidden=false; var mb=nav&&nav.querySelector('[data-nav="more"]'); if(mb) mb.setAttribute('aria-expanded','true');
  var f=more.querySelector('[data-more]:not([data-more="close"])'); if(f) f.focus();
}
function closeMore(){ if(more&&!more.hidden){ more.hidden=true; var mb=nav&&nav.querySelector('[data-nav="more"]'); if(mb){ mb.setAttribute('aria-expanded','false'); } } }

/* =========================================================================================
   4. SETTINGS (layout switch · interface · tips) + SHORTCUTS OVERLAY
   ========================================================================================= */
var settings=null;
function openSettings(){
  var LY=window.sparkLayout||{choice:'auto',layout:LAYOUT,auto:LAYOUT};
  if(!settings){
    settings=document.createElement('div'); settings.id='sp2Settings'; settings.className='sp2-modal'; settings.hidden=true;
    document.body.appendChild(settings);
    settings.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('[data-s],[data-sp2-mode],[data-lay]'); if(!b) return;
      if(b.hasAttribute('data-sp2-mode')){ setMode(b.getAttribute('data-sp2-mode')); return; }
      if(b.hasAttribute('data-lay')){ var c=b.getAttribute('data-lay'); if(c===(LY.choice||'auto')) return; toast('Switching layout — your song is saved on this device.'); setTimeout(function(){ if(window.sparkLayout) sparkLayout.set(c); },300); return; }
      var a=b.getAttribute('data-s');
      if(a==='close') closeSettings();
      else if(a==='tips'){ T.off=!T.off; tsave(); renderSettings(); if(T.off) hideTip(); }
      else if(a==='tipsreset'){ T={off:false,seen:{}}; tsave(); renderSettings(); toast('Tips will show again.'); }
      else if(a==='keys'){ closeSettings(); openKeys(); }
    });
    settings.addEventListener('keydown',trapTab);
  }
  renderSettings(); settings.hidden=false; document.body.classList.add('sp2-modal-open');
  var f=settings.querySelector('[data-lay][aria-pressed="true"]'); if(f) f.focus();
}
function renderSettings(){
  var LY=window.sparkLayout||{choice:'auto',layout:LAYOUT,auto:LAYOUT};
  var ch=LY.choice||'auto';
  settings.innerHTML='<div class="sp2-shade" data-s="close"></div><div class="sp2-dialog" role="dialog" aria-modal="true" aria-labelledby="sp2SetT"><div class="sp2-ph"><span class="sp2-kicker">Settings · this device</span><h2 id="sp2SetT">Layout, interface &amp; tips</h2><button type="button" class="sp2-x" data-s="close" aria-label="Close settings">✕</button></div><div class="sp2-wb">'+
    '<h3>Layout</h3><div class="sp2-choices" role="group" aria-label="Layout">'+
      [['auto','Auto','picks for this screen — now '+(LY.auto==='mobile'?'Mobile':'Desktop')],['mobile','Mobile','touch-first, chord wheel up front'],['desktop','Desktop','full workspace, keyboard shortcuts']].map(function(o){ var on=o[0]===ch; return '<button type="button" data-lay="'+o[0]+'" aria-pressed="'+on+'" class="'+(on?'on':'')+'"><b>'+o[1]+'</b><small>'+esc(o[2])+'</small></button>'; }).join('')+
    '</div><p class="sp2-note">Showing: <b>'+(LY.layout==='mobile'?'Spark Mobile':'Spark Desktop')+'</b>. Changing the layout reloads Spark; your song stays saved on this device. Both layouts open the same songs.</p>'+
    '<h3>Interface</h3>'+modeSwitchHTML('sp2SetMode')+'<p class="sp2-note">Simple shows the guided path and the essentials. Pro shows every tool.</p>'+
    '<h3>Tips</h3><div class="sp2-row"><button type="button" class="sp2-btn" data-s="tips" aria-pressed="'+(!T.off)+'">Tips: '+(T.off?'Off':'On')+'</button><button type="button" class="sp2-btn" data-s="tipsreset">Show tips again</button></div><p class="sp2-note">Tips are remembered only on this device (no tracking).</p>'+
    '<h3>Keyboard</h3><div class="sp2-row"><button type="button" class="sp2-btn" data-s="keys">Keyboard shortcuts <kbd>?</kbd></button></div>'+
    '</div></div>';
  applyMode(mode());
}
function closeSettings(){ if(settings){ settings.hidden=true; document.body.classList.remove('sp2-modal-open'); } }

var keysDlg=null, keysReturn=null;
var KEYS_LIST=[
  ['Play / pause','Space'],['Record (counts you in)','R'],['Stop and go back to the start','B'],['Click track (metronome) on/off','M'],['Repeat (loop) on/off','C'],
  ['Add a track','I'],['New song guide','N'],['Simple / Pro','V'],['Undo','Ctrl/⌘ + Z'],['Redo','Ctrl/⌘ + Shift + Z  or  Ctrl + Y'],
  ['Play notes in the song key (musical typing)','A W S E D F T G Y H U J K'],['Octave down / up (musical typing)','Z / X'],['Drum pads 1–8 / 9–16','1–8 / Shift + 1–8'],
  ['Duplicate the selected region in Arrange','Ctrl/⌘ + D'],['Split MIDI or audio clips at the playhead','Ctrl/⌘ + T  or  Ctrl/⌘ + E'],['Move the playhead in Arrange','Click or drag the bar ruler (Alt/Option: no snap)'],['Edit the song loop on the ruler','Drag the gold top strip or Shift-drag while Loop is on'],['Loop the selected region (add one more repeat)','L'],
  ['Chord Player grid: middle octave row (while the Chord Player is showing)','1–7'],['Chord Player grid: one octave above the middle row','Shift + 1–7'],['Chord Player grid: one octave below the middle row','Alt + 1–7'],['Octave Player (from a circle wedge): close','Esc'],['Chord Player: move the octave window down / up','Z / X'],
  ['This list','?'],['Close a window or card','Esc']
];
function openKeys(){
  keysReturn=document.activeElement;
  if(!keysDlg){
    keysDlg=document.createElement('div'); keysDlg.id='sp2Keys'; keysDlg.className='sp2-modal'; keysDlg.hidden=true;
    keysDlg.innerHTML='<div class="sp2-shade" data-k="close"></div><div class="sp2-dialog" role="dialog" aria-modal="true" aria-labelledby="sp2KeysT"><div class="sp2-ph"><span class="sp2-kicker">Keyboard</span><h2 id="sp2KeysT">Keyboard shortcuts</h2><button type="button" class="sp2-x" data-k="close" aria-label="Close keyboard shortcuts">✕</button></div><div class="sp2-wb"><table class="sp2-keys"><tbody>'+
      KEYS_LIST.map(function(k){ return '<tr><th scope="row">'+esc(k[0])+'</th><td>'+k[1].split(/\s{2}or\s{2}/).map(function(x){ return '<kbd>'+esc(x)+'</kbd>'; }).join(' or ')+'</td></tr>'; }).join('')+
      '</tbody></table><p class="sp2-note">Shortcuts never fire while you are typing in a box. Letters A–K, Z/X and the number keys keep their musical jobs.</p><div class="sp2-row"><button type="button" class="sp2-btn" data-k="settings">⚙️ Layout, interface &amp; tips</button></div></div></div>';
    document.body.appendChild(keysDlg);
    keysDlg.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-k]'); if(!b) return; var a=b.getAttribute('data-k'); closeKeys(); if(a==='settings') openSettings(); });
    keysDlg.addEventListener('keydown',trapTab);
  }
  keysDlg.hidden=false; document.body.classList.add('sp2-modal-open');
  var x=keysDlg.querySelector('.sp2-x'); if(x) x.focus();
}
function closeKeys(){ if(keysDlg&&!keysDlg.hidden){ keysDlg.hidden=true; document.body.classList.remove('sp2-modal-open'); if(keysReturn&&keysReturn.focus) try{ keysReturn.focus(); }catch(e){} } }
function anyModal(){ return (wiz&&!wiz.hidden)||(settings&&!settings.hidden)||(keysDlg&&!keysDlg.hidden); }
function interactive(t){ return !!(t&&t.closest&&t.closest('button,a,[role="button"],[role="slider"],[tabindex],summary,.clip,input,select,textarea')); }
document.addEventListener('keydown',function(e){
  var t=e.target;
  if(e.key==='Escape'){
    if(keysDlg&&!keysDlg.hidden){ e.preventDefault(); closeKeys(); return; }
    if(settings&&!settings.hidden){ e.preventDefault(); closeSettings(); return; }
    if(wiz&&!wiz.hidden){ e.preventDefault(); closeWizard(); return; }
    if(more&&!more.hidden){ e.preventDefault(); closeMore(); return; }
    var ft=$('ftCard'); if(ft){ var sk=$('ftSkip'); if(sk){ e.preventDefault(); sk.click(); return; } }
    var cp=$('gclPanel'); if(cp&&!cp.hidden&&window.galaInstrumentsDec7&&galaInstrumentsDec7.clips){ e.preventDefault(); galaInstrumentsDec7.clips.close(); var tg=document.querySelector('.gcl-toggle'); if(tg&&tg.offsetParent) try{ tg.focus(); }catch(x){} return; }
    var tip0=$('sp2Tip'); if(tip0&&!tip0.hidden){ hideTip(true); return; }
    if(!panel.hidden){ closePanel(); return; }
    return;
  }
  if(typing(t)) return;
  if(document.body.classList.contains('sd-tools-open')) return;
  if((e.ctrlKey||e.metaKey)&&!e.altKey){
    var k0=(e.key||'').toLowerCase();
    if((k0==='z'&&e.shiftKey)||(k0==='y'&&!e.shiftKey&&e.ctrlKey)){ e.preventDefault(); e.stopImmediatePropagation(); redo(); }
    return;
  }
  if(e.altKey||e.repeat) return;
  if(anyModal()) return;
  if(e.key==='?'){ e.preventDefault(); openKeys(); return; }
  var k=(e.key||'').toLowerCase();
  if(k===' '||e.code==='Space'){ if(interactive(t)&&t!==document.body) return; e.preventDefault(); try{ SD.play(); }catch(x){} return; }
  if(e.shiftKey) return;
  if(k==='r'){ e.preventDefault(); micAware(pressRecord); }
  else if(k==='b'){ e.preventDefault(); try{ SD.stop(); }catch(x){} }
  else if(k==='m'){ var mb=$('sdMetro')||$('sdMetroP'); if(mb) mb.click(); }
  else if(k==='c'){ var lb=$('sdLoop')||$('sdLoopP'); if(lb) lb.click(); }
  else if(k==='i'){ var ab=$(isMobile()?'sdAddTrackP':'sdAddTrack'); if(ab) ab.click(); }
  else if(k==='n'){ e.preventDefault(); openWizard(); }
  else if(k==='v'){ setMode(mode()==='pro'?'simple':'pro'); }
});

/* =========================================================================================
   5. MULTI-STEP UNDO + REDO
   Snapshots of the same three things Spark's own undo paths restore — jam layers, production layers,
   and the song key/scale (Muse's key changer) — taken by a light signature watcher (no engine hooks).
   Audio takes (recorded sound), tempo, mixer EQ and FX are not part of the history.
   ========================================================================================= */
var H={u:[],r:[],last:null,busy:false};
function snap(){
  var L=lab(); if(!L) return null;
  var j='[]', p=null, k=null;
  try{ j=JSON.stringify(L.getTracks()); }catch(e){}
  try{ var S=SD.song(); if(S&&S.tracks) p=JSON.stringify(S.tracks); }catch(e){}
  try{ var P=L.getP(); k=P.key+'|'+P.scale; }catch(e){}
  return {j:j,p:p,k:k};
}
function same(a,b){ return a&&b&&a.j===b.j&&a.p===b.p&&a.k===b.k; }
function recBusy(){ return takeRec()||(SD.micRecording&&SD.micRecording()); }
function flushHistory(){
  if(H.busy||recBusy()) return;
  var c=snap(); if(!c) return;
  if(!H.last){ H.last=c; return; }
  if(!same(c,H.last)){ H.u.push(H.last); if(H.u.length>60) H.u.shift(); H.r=[]; H.last=c; syncUndo(); }
}
function restore(st){
  var L=lab(); if(!L||!st) return;
  H.busy=true;
  try{ var live=L.getTracks(), back=JSON.parse(st.j); live.length=0; back.forEach(function(t){ try{ L.eqOf(t); L.fxOf(t); }catch(e){} live.push(t); }); }catch(e){}
  try{ var S=SD.song(); if(S){ S.tracks=st.p?JSON.parse(st.p):[]; } }catch(e){}
  try{
    if(st.k){ var P=L.getP(), a=st.k.split('|'), key=+a[0], sc=a.slice(1).join('|');
      if(P.key!==key||P.scale!==sc){ P.key=key; P.scale=sc; var ks=$('keySel'), ss=$('scaleSel'); if(ks) ks.value=String(key); if(ss) ss.value=sc;
        try{ if(window.SparkKeys&&SparkKeys.setSongKey) SparkKeys.setSongKey(key,sc==='Major'?'major':'minor'); }catch(e){} } }
  }catch(e){}
  save(); refreshAll(); H.last=snap(); H.busy=false; syncUndo();
}
function undo(){
  flushHistory();
  if(recBusy()){ toast('Stop recording first, then undo.'); return; }
  if(!H.u.length){ toast('Nothing to undo.'); return; }
  H.r.push(H.last); restore(H.u.pop()); toast('Undone.'+(H.u.length?' ('+H.u.length+' more)':''));
}
function redo(){
  flushHistory();
  if(recBusy()){ toast('Stop recording first, then redo.'); return; }
  if(!H.r.length){ toast('Nothing to redo.'); return; }
  H.u.push(H.last); restore(H.r.pop()); toast('Redone.');
}
SD.undoEdit=undo; SD.redoEdit=redo;   /* the shell's Ctrl/⌘+Z and the Undo buttons call SD.undoEdit */
var REDO_SVG='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/></svg>';
function redoBtns(){
  [['sdUndo','sdRedo'],['sdUndoP','sdRedoP']].forEach(function(c){
    var u=$(c[0]); if(!u||$(c[1])) return;
    var b=document.createElement('button'); b.type='button'; b.id=c[1]; b.className=u.className.replace('sd7-undo','')+' sd7-undo sp2-redo';
    b.innerHTML=REDO_SVG+'<span>Redo</span>'; b.setAttribute('aria-label','Redo'); b.title='Redo (Ctrl/⌘ + Shift + Z)';
    b.addEventListener('click',redo); u.parentNode.insertBefore(b,u.nextSibling);
  });
}
function syncUndo(){
  [['sdUndo',H.u.length],['sdUndoP',H.u.length],['sdRedo',H.r.length],['sdRedoP',H.r.length]].forEach(function(x){ var b=$(x[0]); if(b) b.classList.toggle('sp2-dim',!x[1]); });
}

/* =========================================================================================
   6. TIPS (this device only; on/off + reset in Settings)
   ========================================================================================= */
var TIPS_KEY='sparkTipsV1';
var T=ls(TIPS_KEY)||{off:false,seen:{}}; if(!T.seen) T.seen={};
function tsave(){ ls(TIPS_KEY,T); }
var TIPS={
  welcome:'Welcome to Spark Professional. New here? Tap <b>1 Start</b> to set up a song in a few taps.',
  play:'The chord wheel only offers chords in your song’s key, so every chord fits.',
  record:'Recording catches the notes you play — nothing is sent anywhere. Stop, and they land in Arrange.',
  arrange:'Each row is one layer. Tap ▶ on a row to hear just that layer.',
  export:'.WAV is full-quality audio. It saves to your downloads.',
  pro:'Pro shows every tool. Switch back to Simple any time in the top bar or Settings.'
};
var tipEl=document.createElement('div'); tipEl.id='sp2Tip'; tipEl.className='sp2-card'; tipEl.hidden=true; tipEl.setAttribute('role','status');
var tipK=null;
function tip(k){
  if(T.off||T.seen[k]||!TIPS[k]) return;
  tipK=k;
  tipEl.innerHTML='<p><span aria-hidden="true">💡 </span>'+TIPS[k]+'</p><div class="sp2-row"><button type="button" class="sp2-btn" data-t="ok">Got it</button><button type="button" class="sp2-link" data-t="off">Turn off tips</button></div>';
  tipEl.hidden=false;
}
function hideTip(markSeen){ if(tipK&&markSeen!==false){ T.seen[tipK]=1; tsave(); } tipK=null; tipEl.hidden=true; }
tipEl.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-t]'); if(!b) return; if(b.getAttribute('data-t')==='off'){ T.off=true; tsave(); toast('Tips are off. Turn them back on in Settings.'); } hideTip(true); });

/* =========================================================================================
   7. FRIENDLY ERRORS
   ========================================================================================= */
var errs=document.createElement('div'); errs.id='sp2Errs'; errs.setAttribute('aria-live','assertive');
var ERR={
  notproject:{t:'That isn’t a Spark project file',b:'Spark can open files that end in .sparkproject, saved from Spark with “Save project”. Pick one of those, or use Save project to make one. Your current song was not changed.',a:[['popen','Choose another file']]},
  projver:{t:'This project was made with a different version of Spark',b:'This file uses a project version this Spark can’t read, so it was not opened. Your current song was not changed. If it came from a newer Spark, update this page; if it is very old, open it in the Spark that saved it and save it again.',a:[['popen','Choose another file']]},
  projbad:{t:'This project file looks damaged',b:'The file is incomplete or was changed, so Spark didn’t open it. Your current song was not changed. Try saving the project again from where it came from.',a:[['popen','Choose another file']]},
  projsave:{t:'The project couldn’t be saved',b:'Nothing is lost — your song is still here. Try again. If it keeps failing, free some space on this device and try once more.',a:[['psave','Try again']]},
  unsupported:{t:'This browser can’t run Spark’s sound',b:'Spark makes its music with Web Audio, and this browser doesn’t offer it. Open Spark in a current version of Safari, Chrome, Edge or Firefox.',a:[]},
  sound:{t:'Sound is paused by your browser',b:'Browsers keep sound off until you allow it. Tap “Turn on sound”. On iPhone, if you still hear nothing, check that silent mode is off.',a:[['sound','Turn on sound']]},
  mic:{t:'Spark can’t use your microphone',b:'Microphone access is blocked for this site. To record your voice, allow the microphone in your browser’s settings for this site, then tap Record again. You can still record the notes you play on the wheel without a microphone.',a:[['wheel','Record notes instead']]},
  nomic:{t:'Recording sound isn’t available here',b:'This browser can’t record from a microphone. You can still record the notes you play on the chord wheel, or use a current Safari, Chrome, Edge or Firefox to record your voice.',a:[['wheel','Record notes instead']]},
  export:{t:'Your song couldn’t be saved as a WAV',b:'Nothing is lost — your song is still here. Try again. If it keeps failing, close other tabs to free up memory, then try again.',a:[['export','Try again']]},
  load:{t:'Part of Spark didn’t load',b:'Some of Spark’s files didn’t arrive, so a few tools may not work. Check your connection and reload. Your song is saved on this device.',a:[['reload','Reload Spark']]},
  offline:{t:'You’re offline',b:'Spark keeps playing and saves your song on this device. Signing in and anything that needs the internet will work again when you’re back online.',a:[],soft:true}
};
var shown={};
function showError(k,extra){
  var d=ERR[k]; if(!d||shown[k]) return;
  shown[k]=1;
  var c=document.createElement('div'); c.className='sp2-err'+(d.soft?' soft':''); c.setAttribute('data-err',k); c.setAttribute('role',d.soft?'status':'alert');
  c.innerHTML='<b>'+esc(d.t)+'</b><p>'+esc(d.b)+(extra?' '+esc(extra):'')+'</p><div class="sp2-row">'+d.a.map(function(a){ return '<button type="button" class="sp2-btn" data-e="'+a[0]+'">'+esc(a[1])+'</button>'; }).join('')+'<button type="button" class="sp2-btn" data-e="dismiss">Dismiss</button></div>';
  errs.appendChild(c);
}
function clearError(k){ var c=errs.querySelector('[data-err="'+k+'"]'); if(c) c.remove(); shown[k]=0; }
errs.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-e]'); if(!b) return; var c=b.closest('.sp2-err'), k=c&&c.getAttribute('data-err'), a=b.getAttribute('data-e');
  if(a==='dismiss'){ c.remove(); shown[k]=0; return; }
  if(a==='reload'){ location.reload(); return; }
  if(a==='sound'){ var L=lab(); try{ var C=L&&L.ac?L.ac():null; if(C&&C.resume) C.resume().then(function(){ if(C.state==='running') clearError('sound'); }); }catch(x){} return; }
  if(a==='wheel'){ clearError(k); goPlay(true); openPanel(2); return; }
  if(a==='export'){ clearError('export'); doExport(); }
  if(a==='popen'){ clearError('notproject'); clearError('projver'); clearError('projbad'); projOpen(); }
  if(a==='psave'){ clearError('projsave'); projSave(); }
});
/* unsupported browser */
if(!(window.AudioContext||window.webkitAudioContext)) showError('unsupported');
/* sound blocked: after the first real tap, the context should be running */
document.addEventListener('pointerup',function onFirst(){
  document.removeEventListener('pointerup',onFirst,true);
  setTimeout(function(){ try{ var L=lab(), C=L&&L.ac?L.ac():null; if(C&&C.state==='suspended') showError('sound'); }catch(e){} },1500);
},true);
/* microphone: ask the browser before pressing the page's own mic recorder */
function micPrecheck(fn){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==='undefined'){ showError('nomic'); return; }
  try{
    if(navigator.permissions&&navigator.permissions.query){
      navigator.permissions.query({name:'microphone'}).then(function(p){ if(p&&p.state==='denied') showError('mic'); else fn(); },function(){ fn(); });
      return;
    }
  }catch(e){}
  fn();
}
/* the page's own recorder messages (it already words these honestly) */
var MIC_DENIED=/permission was not granted|Permission denied|NotAllowed/i, MIC_NONE=/not available in this browser|isn.t available in this browser/i;
['micMsg','songMsg','recMsg'].forEach(function(id){ var el=$(id); if(!el) return;
  new MutationObserver(function(){ var t=el.textContent||''; if(MIC_DENIED.test(t)) showError('mic'); else if(MIC_NONE.test(t)&&/record/i.test(t)) showError('nomic');
    if(exp.on&&/saved/i.test(t)) exportDone(t); }).observe(el,{childList:true,characterData:true,subtree:true}); });
/* export */
var exp={on:false,t0:0,timer:null,err:false};
function doExport(){
  clearError('export');
  exp.on=true; exp.t0=Date.now(); exp.err=false; clearTimeout(exp.timer);
  var m=$('sp2ExportMsg'); if(m) m.textContent='Rendering your song…';
  try{ SD.exportWav(); }catch(e){ exportFail(); return; }
  /* long songs render slowly on some devices: never call a slow render a failure */
  exp.timer=setTimeout(function(){ if(exp.on){ var m2=$('sp2ExportMsg'); if(m2) m2.textContent='Still rendering — a full song can take a few minutes on this device. You can keep this tab open.'; } },20000);
}
function exportDone(t){
  exp.on=false; clearTimeout(exp.timer);
  var nm=(t.match(/spark-[\w-]+\.wav/)||['your song'])[0];
  G.exported=true; G.exportedName=nm; gsave(); renderBar();
  var m=$('sp2ExportMsg'); if(m) m.textContent='Saved: '+nm+' — check your downloads.';
  if(G.started) toast('🎉 Song saved as '+nm+'. You made a song!',4200);
}
function exportFail(){ exp.on=false; clearTimeout(exp.timer); showError('export'); var m=$('sp2ExportMsg'); if(m) m.textContent='The export didn’t finish.'; }
window.addEventListener('error',function(e){
  var t=e.target;
  if(t&&t!==window&&(t.tagName==='SCRIPT'||t.tagName==='LINK')){
    var u=t.src||t.href||'';
    var raw=t.getAttribute('src')||t.getAttribute('href')||'';
    if(/spark-lazy\/|favicon|apple-touch-icon|manifest/i.test(u+raw)) return;
    if(u.indexOf(location.origin)===0||/^\//.test(raw)) showError('load');
    return;
  }
  if(exp.on&&Date.now()-exp.t0<5000&&/render|offline|wav|audio/i.test(String(e.message||''))) exportFail();
},true);
window.addEventListener('unhandledrejection',function(e){ var r=e&&e.reason; if(exp.on&&Date.now()-exp.t0<5000&&/render|offline|wav|encode|audio/i.test(String(r&&(r.message||r)||''))) exportFail(); });
/* load failure: wait until window load + grace period so cold loads never flash a false banner, and auto-clear once ready */
(function watchBootReady(){
  function ready(){ return !!(window.galaSparkLab && SD && SD.built); }
  function check(){
    if(ready()){ clearError('load'); return true; }
    return false;
  }
  var poll=setInterval(function(){ if(check()) clearInterval(poll); },250);
  setTimeout(function(){ clearInterval(poll); },20000);
  function scheduleFailCheck(ms){
    setTimeout(function(){ if(!check()) showError('load'); }, ms);
  }
  if(document.readyState==='complete') scheduleFailCheck(4000);
  else {
    window.addEventListener('load',function(){ scheduleFailCheck(4000); },{once:true});
    scheduleFailCheck(12000);
  }
})();
/* offline */
if(navigator.onLine===false) showError('offline');
window.addEventListener('offline',function(){ showError('offline'); });
window.addEventListener('online',function(){ if(shown.offline){ clearError('offline'); toast('Back online.'); } });

/* =========================================================================================
   8. QA r3 FOLLOW-UP: Live Clips panel stays inside the viewport (Esc closes it: see the key handler)
   ========================================================================================= */
function clampClips(){
  var p=$('gclPanel'); if(!p||p.hidden) return;
  if(isMobile()){ return; }   /* phone: CSS gives the panel real height and a sticky header */
  var vw=window.innerWidth, vh=window.innerHeight, m=12;
  var r=p.getBoundingClientRect();
  var bottom=parseFloat(p.style.bottom)||m;
  var maxH=Math.max(220,vh-bottom-m);
  if(maxH<260){ bottom=m; maxH=vh-2*m; p.style.bottom=bottom+'px'; }
  var want=Math.min(560,maxH)+'px'; if(p.style.maxHeight!==want) p.style.maxHeight=want;
  r=p.getBoundingClientRect();
  if(r.right>vw-m||r.left<m){ var L0=Math.max(m,Math.min(r.left,vw-r.width-m)); p.style.left=L0+'px'; }
}
try{ new MutationObserver(clampClips).observe(document.body,{subtree:true,attributes:true,attributeFilter:['style','hidden']}); }catch(e){}
window.addEventListener('resize',function(){ setTimeout(clampClips,0); });

/* 9. (removed) home-link handling on spark.trevorgalactic.com belongs to the integrator's spark-host.js */

/* =========================================================================================
   10. MOUNT
   ========================================================================================= */
function mount(){
  document.body.appendChild(panel); document.body.appendChild(tipEl); document.body.appendChild(errs);
  placeStepBar(); renderBar();
  /* header controls */
  var top=$('sdTop'), ex=$('sdExport');
  if(top&&!$('sp2TopMode')){ var w=document.createElement('div'); w.className='sp2-topctl'; w.innerHTML=modeSwitchHTML('sp2TopMode')+'<button type="button" class="sp2-ibtn" id="sp2Help" aria-label="Settings and keyboard shortcuts" title="Settings and keyboard shortcuts (?)">?</button>'; top.insertBefore(w,ex||$('sdToolsBtn')); }
  var hdr=$('sdHdr'), mp=$('sdMenuP');
  if(hdr&&!$('sp2HdrPro')){ var w2=document.createElement('button'); w2.type='button'; w2.id='sp2HdrPro'; w2.className='sp2-ibtn sp2-protoggle'; w2.textContent='Pro'; w2.setAttribute('aria-pressed','false'); w2.setAttribute('aria-label','Pro mode'); w2.title='Pro mode: show every tool'; hdr.insertBefore(w2,mp); }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-sp2-mode]'); if(b&&!b.closest('#sp2Settings')&&!b.closest('#sp2More')){ setMode(b.getAttribute('data-sp2-mode')); return; }
    if(e.target.closest&&e.target.closest('#sp2Help')) openSettings();
    if(e.target.closest&&e.target.closest('#sp2HdrPro')) setMode(mode()==='pro'?'simple':'pro');
  });
  if(isMobile()){ buildMobile(); document.body.classList.add('sp2-mobile'); if(LAYOUT==='mobile'||isMobile()) [400,1600].forEach(function(ms){ setTimeout(function(){ if(SD.phoneView==='arr'||SD.phoneView==='play'){ if(SD.phoneView!=='play'||!wheelOn()) goPlay(true); syncNav(); } },ms); }); }
  else document.body.classList.add('sp2-desktop');
  /* ☰ menu: Settings + New song */
  var menu=$('sdToolsMenu');
  if(menu) new MutationObserver(function(){
    if(!menu.classList.contains('open')||menu.querySelector('[data-sp2mi]')) return;
    var g=document.createElement('div'); g.className='grp hud-label'; g.textContent='Spark'; menu.insertBefore(g,menu.firstChild);
    [['new','✨ New song']].concat(projApi()?[['psave','💾 Save project (.sparkproject)'],['popen','📂 Open a project file']]:[]).concat([['floatopen','☁️ Open from Float']]).concat([['settings','⚙️ Layout, interface & tips'],['keys','⌨️ Keyboard shortcuts (?)']]).reverse().forEach(function(it){
      var b=document.createElement('button'); b.type='button'; b.setAttribute('role','menuitem'); b.setAttribute('data-sp2mi',it[0]); b.textContent=it[1];
      b.addEventListener('click',function(){ menu.classList.remove('open'); var mk=$('sdMenuMask'); if(mk) mk.classList.remove('open'); if(it[0]==='new') openWizard(); else if(it[0]==='psave') projSave(); else if(it[0]==='popen') projOpen(); else if(it[0]==='floatopen') openFloat(); else if(it[0]==='settings') openSettings(); else openKeys(); });
      menu.insertBefore(b,g.nextSibling);
    });
  }).observe(menu,{attributes:true,attributeFilter:['class']});
  emptyStart();
  applyMode(mode());
  if(mode()==='simple'&&!G.started) setTimeout(function(){ tip('welcome'); },1200);
}
/* =========================================================================================
   DROP 2 (Dec 10): Magic button, Loop label, project Save/Open, accessible names
   ========================================================================================= */
/* --- Magic: Trevor's order. The floating wand is no longer drawn; this proper button does exactly what a tap on it did
       (it clicks Muse's #spdawMedallion, which clicks #galaWandBtn). Nothing about the wand's function or hooks changes. */
function emptyStart(){
  if(!FRESH||G.started) return; FRESH=false;
  try{ var Lb=lab(); if(!Lb) return;
    var T=Lb.getTracks(); if(Array.isArray(T)) T.length=0;
    var S0=SD.song&&SD.song(); if(S0&&Array.isArray(S0.tracks)) S0.tracks.length=0;
    refreshAll(); H.last=snap(); window.__sparkEmptyStart=true;
  }catch(e){}
}
function placeMagic(){
  var b=$('sp2Magic');
  if(!b){
    if(!$('spdawMedallion')) return;
    b=document.createElement('button'); b.type='button'; b.id='sp2Magic'; b.className='sp2-magic';
    b.setAttribute('aria-label','Magic — open Spark Magic'); b.title='Magic — open Spark Magic';
    b.innerHTML='<span class="sp2-mg-i" aria-hidden="true">🪄</span><span class="sp2-mg-t">Magic</span>';
    b.addEventListener('click',function(){ var m=$('spdawMedallion'); if(m) m.click(); });
  }
  var host=isMobile()?$('sdHdr'):document.querySelector('#sdTop .transport'); if(!host) return;
  if(b.parentNode!==host){
    if(isMobile()){ var mn=$('sp2HdrPro')||$('sdMenuP'); host.insertBefore(b,mn&&mn.parentNode===host?mn:null); }
    else host.appendChild(b);
  }
}
/* The Magic panel says "Press play to hear it" even when Magic has already started the song. Say what is true. */
var PP_OLD='Press play to hear it.', PP_NOW='It’s playing now — press Pause to stop it.';
function syncMagicMsg(){ var m=$('spmgMsg'); if(!m) return; var t=m.textContent||''; var playing=!!realPlay();
  if(playing&&t.indexOf(PP_OLD)>=0) m.textContent=t.replace(PP_OLD,PP_NOW);
  else if(!playing&&t.indexOf(PP_NOW)>=0) m.textContent=t.replace(PP_NOW,PP_OLD); }
/* --- Loop: Muse's #sdLoop/#sdLoopP exist but were icon-only; give them a visible word (same button, same click) */
function labelLoop(){ ['sdLoop','sdLoopP'].forEach(function(id){ var b=$(id); if(b&&!b.querySelector('.sp2-lbl')){ var sp=document.createElement('span'); sp.className='sp2-lbl'; sp.textContent='Loop'; b.appendChild(sp); } }); }
/* --- accessible names that contain the visible words (WCAG 2.5.3) on the layer rail and the Arrange ▶ buttons */
function fixNames(){
  /* axe label-content-name-mismatch: the chip's visible text ("▶" + name + role) has no spaces between its spans, so it never matched the spoken name.
     Put real spaces between the spans (nothing changes visually: they are flex items) and make the spoken name start with exactly the visible words. */
  document.querySelectorAll('#sdLayerRail .sdlr-chip').forEach(function(c){
    [].slice.call(c.children).forEach(function(x,i,a){ var nx=x.nextSibling; if(i<a.length-1&&!(nx&&nx.nodeType===3&&/\s/.test(nx.nodeValue))) c.insertBefore(document.createTextNode(' '),x.nextSibling); });
    var vis=(c.textContent||'').replace(/[▶▸►]/g,'').replace(/\s+/g,' ').trim();
    var al=c.getAttribute('aria-label')||'';
    if(al.indexOf(vis)!==0){ c.setAttribute('aria-label',vis+' — play this layer on its own'); }
  });
}
/* --- Save / Open project (.sparkproject) through Muse-independent engine API: window.sparkEngineDec10.project */
function projApi(){ var D=window.sparkEngineDec10; return !!(D&&D.project&&D.project.downloadFile&&D.project.openFile&&window.SparkEngineV1&&SparkEngineV1.project); }
function projSave(){
  if(!projApi()){ toast('Saving projects needs the Spark engine update, which isn’t on this page yet.'); return; }
  try{ var n=sparkEngineDec10.project.downloadFile(); toast('Project saved: a .sparkproject file is in your downloads ('+Math.max(1,Math.round(n/1024))+' KB).',4200); }
  catch(e){ showError('projsave'); }
}
var projIn=null;
function projOpen(){
  if(!projApi()){ toast('Opening projects needs the Spark engine update, which isn’t on this page yet.'); return; }
  if(!projIn){
    projIn=document.createElement('input'); projIn.type='file'; projIn.id='sp2ProjectFile'; projIn.accept='.sparkproject'; projIn.hidden=true; projIn.setAttribute('tabindex','-1'); projIn.setAttribute('aria-label','Choose a .sparkproject file');
    projIn.addEventListener('change',function(){
      var f=projIn.files&&projIn.files[0]; projIn.value=''; if(!f) return;
      ['notproject','projver','projbad'].forEach(clearError);
      var rd=new FileReader();
      rd.onerror=function(){ showError('projbad'); };
      rd.onload=function(){
        var u8=new Uint8Array(rd.result);
        toast('Opening “'+f.name+'”… Spark will reload with your song.',4200);
        var pr; try{ pr=sparkEngineDec10.project.openFile(u8); }catch(e){ pr=Promise.reject(e); }
        pr.catch(function(e){
          var m=String(e&&e.message||e);
          if(/unsupported Spark project file version|version must be/i.test(m)) showError('projver');
          else if(/not a Spark project file/i.test(m)||(e&&e.name==='TypeError')) showError('notproject');
          else showError('projbad');
        });
      };
      rd.readAsArrayBuffer(f);
    });
    document.body.appendChild(projIn);
  }
  projIn.click();
}

/* =========================================================================================
   STABLE TEST HOOKS: data-spark-step="…" on every control of the beginner path, both layouts.
   Attributes only; nothing is restyled or moved. Listed in NOTES.md (integration tests drive these).
   ========================================================================================= */
var HOOKS=[
  ['#sp2Steps [data-sp2-step="0"]','guide-start'],['#sp2Steps [data-sp2-step="1"]','guide-sounds'],['#sp2Steps [data-sp2-step="2"]','guide-record'],
  ['#sp2Steps [data-sp2-step="3"]','guide-arrange'],['#sp2Steps [data-sp2-step="4"]','guide-export'],
  ['#sp2Panel [data-sp2="close"]','guide-close'],
  ['#sp2Panel [data-sp2="wizard"],#sp2More [data-more="new"]','newsong-open'],
  ['#sp2Wiz [data-wstyle]','newsong-style'],['#sp2WTempo','newsong-tempo'],['#sp2WKey','newsong-key'],['#sp2Wiz [data-wmode]','newsong-mode'],
  ['#sp2Wiz [data-wvoice]','newsong-instrument'],['#sp2Wiz [data-wlen]','newsong-length'],['#sp2Wiz [data-w="go"]','newsong-start'],['#sp2Wiz [data-w="cancel"].sp2-btn,#sp2Wiz .sp2-x','newsong-cancel'],
  ['#sp2Panel [data-sp2="play"]','wheel-show'],['#sdPlayModeChords','wheel-mode'],['#sdChordGrid svg path','wheel-wedge'],['#sdChordGrid svg circle','wheel-centre'],
  ['#sp2Panel [data-sp2="arrange"]','arrange-view'],['#sp2Nav [data-nav="arr"]','nav-arrange'],['#sp2Nav [data-nav="play"]','nav-play'],
  ['#sdTabs [data-mv="arrange"],#sdSeg [data-mv="arrange"],[data-mv="arrange"]','desk-arrange'],['[data-mv="play"]','desk-play'],
  ['.msr.lp,[data-act="lplay"]','layer-solo'],['#sdLayerRail .sdlr-chip','rail-solo'],
  ['#sdKey,#sdKeyP','key-open'],['.sdlr-keypanel [data-kroot]','key-root'],
  ['#sp2Panel [data-sp2="export"],#sp2More [data-more="export"]','export-wav'],['#sp2ExportMsg','export-status'],
  ['#ftSkip','tour-skip'],['#ftNext','tour-next'],['#sp2Magic','magic-open'],['#sdLoop,#sdLoopP','loop-toggle'],['#sdUndo,#sdUndoP','undo'],['#sdRedo,#sdRedoP','redo'],
  ['#sp2More [data-more="psave"],[data-sp2mi="psave"]','project-save'],['#sp2More [data-more="popen"],[data-sp2mi="popen"]','project-open'],['#sp2ProjectFile','project-file'],['#sp2More [data-more="floatopen"],[data-sp2mi="floatopen"]','float-open'],['#sp2More [data-more="soundlab"]','soundlab-open'],
  ['#sp2HdrPro','mode-pro-toggle'],['#sp2Settings [data-lay]','layout-choice'],['#sp2Nav [data-nav="more"]','nav-more']
];
function tagHooks(){
  try{
    HOOKS.forEach(function(h){ document.querySelectorAll(h[0]).forEach(function(el){ if(el.getAttribute('data-spark-step')!==h[1]) el.setAttribute('data-spark-step',h[1]); }); });
    /* record button names its next action */
    var rec=takeRec();
    document.querySelectorAll('#sp2Panel [data-sp2="rec"],#sp2Nav [data-nav="rec"]').forEach(function(el){ var n=rec?'record-stop':'record-start'; if(el.getAttribute('data-spark-step')!==n) el.setAttribute('data-spark-step',n); });
    /* values for chooser hooks */
    [['data-wstyle'],['data-wmode'],['data-wvoice'],['data-wlen'],['data-kroot'],['data-lay']].forEach(function(a){ document.querySelectorAll('['+a[0]+']').forEach(function(el){ var v=el.getAttribute(a[0]); if(el.getAttribute('data-spark-value')!==v) el.setAttribute('data-spark-value',v); }); });
    document.documentElement.setAttribute('data-sp-layout',LAYOUT||(window.sparkLayout&&window.sparkLayout.layout)||''); /* r3 fix: LAYOUT is a string here */ document.documentElement.removeAttribute('data-spark-layout');
    document.documentElement.setAttribute('data-spark-guide',(G.exported?'exported':G.arranged?'arranged':G.recorded?'recorded':G.played?'played':G.started?'started':'new'));
  }catch(e){}
}
var hookQ=0, hookDeferred=false; try{ new MutationObserver(function(){ if(window.galaSparkPlaying){ hookDeferred=true; return; } if(hookQ) return; hookQ=requestAnimationFrame(function(){ hookQ=0; tagHooks(); }); }).observe(document.body,{childList:true,subtree:true}); }catch(e){}

setInterval(function(){ if(window.galaSparkPlaying) return; if(hookDeferred){ hookDeferred=false; try{ tagHooks(); }catch(e){} } try{ transportWords(); }catch(e){} },250);
mount();
try{ placeMagic(); labelLoop(); fixNames(); }catch(e){}
tagHooks();
setInterval(function(){
  if(window.galaSparkPlaying) return;
  tagHooks();
  try{ flushHistory(); }catch(e){}
  try{ placeMagic(); labelLoop(); fixNames(); redoBtns(); syncUndo(); transportWords(); syncNav(); placeStepBar(); deskChords(); }catch(e){}
  if(panelStep===2) try{ var lr=document.querySelector('#sp2Panel [data-sp2="rec"]'); if(lr&&lr.getAttribute('aria-pressed')!==String(takeRec())) renderPanel(); }catch(e){}
  if(G.started&&!G.recorded&&partNotes()>0){ G.recorded=true; gsave(); renderBar(); if(panelStep===2) openPanel(3); }
},700);
window.matchMedia('(max-width:900px)').addEventListener&&window.matchMedia('(max-width:900px)').addEventListener('change',function(){ placeStepBar(); deskChords(); });
window.sparkDesignDec10={ version:VERSION, layout:LAYOUT, mode:mode, setMode:setMode, openWizard:openWizard, createSong:createSong, openPanel:openPanel, openSettings:openSettings, openKeys:openKeys,
  undo:undo, redo:redo, projectApi:projApi, saveProject:projSave, openProject:projOpen, history:function(){ return {undo:H.u.length,redo:H.r.length}; }, showError:showError, guide:function(){ return JSON.parse(JSON.stringify(G)); }, steps:STEPS };
/* =========================================================================================
   DROP 2 — CHORD PLAYER (Trevor, Dec 10: "Create a chord player that shows chords in the key of
   song and they can play different octaves of the chord so there's circle or toggle to chord player")
   A segmented Circle | Chords toggle at the wheel. Circle = Muse's wheel, untouched.
   Chords = 7 diatonic pads of the song key + a global octave. Pads play through SparkKeys.noteOn/noteOff,
   the same door the wheel's centre tap uses, so recording into Arrange captures them the same way.
   Choice saved on this device: localStorage "sparkChordViewV1" (circle|chords).
   ========================================================================================= */
var CV_KEY='sparkChordViewV1', cvView='circle', cvOct=4;   /* 5-octave grid: cvOct = middle row; visible rows = cvOct+2 … cvOct-2 (default 6 5 4 3 2); rows kept in 1..7 -> cvOct 3..5 */
try{ var cvS=localStorage.getItem(CV_KEY); if(cvS==='chords'||cvS==='circle') cvView=cvS; }catch(e){}
var CV_MAJ_STEPS=[0,2,4,5,7,9,11], CV_MIN_STEPS=[0,2,3,5,7,8,10];
var CV_ROM_MAJ=['I','ii','iii','IV','V','vi','vii\u00b0'], CV_ROM_MIN=['i','ii\u00b0','III','iv','v','VI','VII'];
var CV_SHARP=['C','C\u266f','D','D\u266f','E','F','F\u266f','G','G\u266f','A','A\u266f','B'], CV_FLAT=['C','D\u266d','D','E\u266d','E','F','G\u266d','G','A\u266d','A','B\u266d','B'];
var CV_HUES=['#D4AF37','#22D3EE','#A78BFA','#34D399','#FB7185','#FB923C','#60A5FA'];
function cvKey(){ try{ var k=window.SparkKeys&&SparkKeys.getSongKey&&SparkKeys.getSongKey(); if(k) return {root:((k.root%12)+12)%12, mode:k.mode==='minor'?'minor':'major', sf:k.sf}; }catch(e){}
  try{ var P=lab().getP(); return {root:((P.key%12)+12)%12, mode:P.scale==='Natural Minor'?'minor':'major'}; }catch(e){} return {root:0,mode:'major'}; }
/* Dec 24, 2026: true diatonic triads for all 7 diatonic modes (read from Spark's own #scaleSel). Pentatonic scales keep the earlier Major/Minor family chords. */
var CV_MODES={'Major':[0,2,4,5,7,9,11],'Natural Minor':[0,2,3,5,7,8,10],'Dorian':[0,2,3,5,7,9,10],'Phrygian':[0,1,3,5,7,8,10],'Lydian':[0,2,4,6,7,9,11],'Mixolydian':[0,2,4,5,7,9,10],'Locrian':[0,1,3,5,6,8,10]};
var CV_MODE_LABEL={'Major':'Ionian (Major)','Natural Minor':'Aeolian (Natural Minor)'};
function cvScaleName(){ try{ var ss=document.getElementById('scaleSel'); if(ss&&ss.value) return ss.value; }catch(e){} try{ return lab().getP().scale||'Major'; }catch(e){} return 'Major'; }
function cvRoman(i,q){ var r=['I','II','III','IV','V','VI','VII'][i]; if(q!=='maj') r=r.toLowerCase(); if(q==='dim') r+='\u00b0'; if(q==='aug') r+='+'; return r; }
function cvChords(){
  var K=cvKey(), SN=cvScaleName(), modal=!!CV_MODES[SN], minor=modal?CV_MODES[SN][2]===3:K.mode==='minor', steps=modal?CV_MODES[SN]:(minor?CV_MIN_STEPS:CV_MAJ_STEPS);
  var flats=minor?[0,2,3,5,7,8,10].indexOf(K.root)>=0:[0,5,10,3,8,1].indexOf(K.root)>=0;   /* flat spelling: major F B♭ E♭ A♭ D♭; minor D G C F B♭ E♭ */
  var names=flats?CV_FLAT:CV_SHARP, out=[];
  for(var i=0;i<7;i++){
    var r=(K.root+steps[i])%12, third=(K.root+steps[(i+2)%7])%12, fifth=(K.root+steps[(i+4)%7])%12;
    var t3=((third-r)+12)%12, t5=((fifth-r)+12)%12, q=t3===3?(t5===6?'dim':'min'):'maj';
    out.push({root:r, name:names[r]+(q==='min'?'m':q==='dim'?'\u00b0':''), roman:modal?cvRoman(i,q):(minor?CV_ROM_MIN:CV_ROM_MAJ)[i], q:q, iv:[0,t3,t5], hue:CV_HUES[i]});
  }
  return out;
}
function cvNotes(ch,oct){ var base=12*((oct==null?cvOct:oct)+1)+ch.root; return ch.iv.map(function(x){ return base+x; }); }
var cvHeld={};
function cvHoldKey(i,btn,oct){ var o=btn&&btn.getAttribute?btn.getAttribute('data-oct-row'):null; if(o==null&&oct!=null) o=oct; return o==null?String(i):(i+'@'+o); }   /* HB-82: hold per cell (chord + octave row), so the same chord in two octaves never strands the first one's notes */
function cvPlay(i,btn,oct){
  var ch=cvChords()[i]; if(!ch||!window.SparkKeys) return;
  var ns=cvNotes(ch,oct); cvHeld[cvHoldKey(i,btn,oct)]=ns;
  ns.forEach(function(n){ try{ SparkKeys.noteOn(n); }catch(e){} });   /* all chord tones start together so their recorded lengths match the hold */
  if(btn) btn.classList.add('on');
}
function cvStop(i,btn){
  var pre=String(i)+'@', keys=[];
  if(btn){ var k=cvHoldKey(i,btn); keys=cvHeld[k]?[k]:Object.keys(cvHeld).filter(function(q){ return q===String(i)||q.indexOf(pre)===0; }); }
  else keys=Object.keys(cvHeld).filter(function(q){ return q===String(i)||q.indexOf(pre)===0; });
  keys.forEach(function(k){ var ns=cvHeld[k]; delete cvHeld[k]; ns.forEach(function(n){ try{ SparkKeys.noteOff(n); }catch(e){} }); });   /* hold-length: note-off right at release, so the recorder stores the real hold */
  if(btn) btn.classList.remove('on');
}
function cvSetOct(d){ cvOct=Math.max(3,Math.min(5,cvOct+d)); cvRenderPads(); }
function cvApplyView(){
  var host=$('sdChordHost'), grid=$('sdChordGrid'), seg=$('sp2ChordSeg'), pl=$('sp2ChordPlayer'); if(!host||!grid) return;
  if(!seg){
    seg=document.createElement('div'); seg.id='sp2ChordSeg'; seg.className='sp2-seg sp2-cvseg'; seg.setAttribute('role','group'); seg.setAttribute('aria-label','Circle or Chord Player');
    seg.setAttribute('data-spark-step','chord-mode-toggle');
    seg.innerHTML='<button type="button" data-cv="circle" aria-pressed="true">Circle</button><button type="button" data-cv="chords" aria-pressed="false">Chords</button>';
    host.insertBefore(seg,grid);
    seg.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-cv]'); if(!b) return; cvView=b.getAttribute('data-cv'); try{ localStorage.setItem(CV_KEY,cvView); }catch(x){} cvApplyView(); });
  }
  if(!pl){ pl=document.createElement('div'); pl.id='sp2ChordPlayer'; pl.setAttribute('role','group'); pl.setAttribute('aria-label','Chord Player'); host.insertBefore(pl,grid.nextSibling);
    pl.addEventListener('pointerdown',function(e){ var b=e.target.closest&&e.target.closest('[data-pad]'); if(!b) return; e.preventDefault(); var i=+b.getAttribute('data-pad'); cvPlay(i,b,+b.getAttribute('data-oct-row')); try{ b.setPointerCapture(e.pointerId); }catch(x){} });
    ['pointerup','pointercancel','lostpointercapture'].forEach(function(t){ pl.addEventListener(t,function(e){ var b=e.target.closest&&e.target.closest('[data-pad]'); if(b) cvStop(+b.getAttribute('data-pad'),b); }); });
    pl.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('[data-oct]'); if(!b) return; cvSetOct(+b.getAttribute('data-oct')); });
    pl.addEventListener('keydown',function(e){ if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-pad]')){ e.preventDefault(); var i=+e.target.getAttribute('data-pad'); cvPlay(i,e.target); setTimeout(function(){ cvStop(i,e.target); },600); } });
  }
  var chords=cvView==='chords';
  grid.hidden=chords; pl.hidden=!chords;
  /* the explanatory lines about the wheel ("Outer ring: major…", music theory) belong to the Circle view */
  [].forEach.call(host.children,function(c){ if(c!==seg&&c!==grid&&c!==pl&&c.tagName==='P') c.hidden=chords; });
  var bar=grid.querySelector(':scope > div'); if(bar) bar.hidden=chords;
  seg.querySelectorAll('[data-cv]').forEach(function(b){ var on=b.getAttribute('data-cv')===cvView; b.setAttribute('aria-pressed',String(on)); b.classList.toggle('on',on); });
  if(chords) cvRenderPads();
}
function cvCell(c,i,oct,mid){
  var tint=oct>cvOct?' sp2-cvhi':oct<cvOct?' sp2-cvlo':'';
  return '<button type="button" class="sp2-cvpad'+tint+'" data-pad="'+i+'" data-oct-row="'+oct+'" data-spark-step="chord-cell-'+oct+'-'+(i+1)+'"'+
    (mid?' data-spark-alias="chord-pad-'+(i+1)+'"':'')+
    ' style="--hue:'+c.hue+'" aria-label="'+esc(c.name)+' chord, '+esc(c.roman)+', octave '+oct+'" title="'+esc(c.name)+' \u00b7 '+esc(c.roman)+' \u00b7 octave '+oct+'"></button>'; /* Dec 24, 2026 (Trevor): clean pads — chord name and Roman numeral live in the column header only */
}
function cvRenderPads(){
  var pl=$('sp2ChordPlayer'); if(!pl||pl.hidden) return;
  var K=cvKey(), ch=cvChords(), keyName=(K.sf<0?CV_FLAT:CV_SHARP)[K.root];
  var sig=JSON.stringify([K,cvOct,cvScaleName()]); if(pl.getAttribute('data-sig')===sig) return; pl.setAttribute('data-sig',sig);
  var rows=[cvOct+2,cvOct+1,cvOct,cvOct-1,cvOct-2], html='';
  html+='<div class="sp2-cvtop"><span class="sp2-cvkey">Key of <b>'+esc(keyName)+' '+(CV_MODES[cvScaleName()]?(CV_MODE_LABEL[cvScaleName()]||cvScaleName()):(K.mode==='minor'?'minor':'major'))+'</b></span>'+
    '<div class="sp2-cvoct" role="group" aria-label="Octave window"><button type="button" data-oct="-1" data-spark-step="octave-down" aria-label="Octave window down"'+(cvOct<=3?' disabled':'')+'>\u2212</button><output aria-live="polite">Oct '+cvOct+'</output><button type="button" data-oct="1" data-spark-step="octave-up" aria-label="Octave window up"'+(cvOct>=5?' disabled':'')+'>+</button></div></div>';
  html+='<div class="sp2-cvgrid" role="grid" aria-label="Chord grid: chords of the key across, octaves down">';
  html+='<div class="sp2-cvcorner" aria-hidden="true"></div>'+ch.map(function(c,i){ return '<div class="sp2-cvhead" style="--hue:'+c.hue+'" role="columnheader"><b>'+esc(c.name)+'</b><small>'+esc(c.roman)+'</small></div>'; }).join('');
  rows.forEach(function(oct){
    var mid=oct===cvOct;
    html+='<div class="sp2-cvrowlab'+(mid?' mid':'')+'" role="rowheader">Oct '+oct+'</div>';
    html+=ch.map(function(c,i){ return cvCell(c,i,oct,mid); }).join('');
  });
  html+='</div>';
  html+='<p class="sp2-cvhint">Tap a cell to play that chord in that octave. Keys 1\u20137 play the middle row \u00b7 Shift + 1\u20137 one octave up \u00b7 Alt + 1\u20137 one octave down \u00b7 Z / X move the octave window.</p>';
  pl.innerHTML=html;
}
/* keep the toggle in place and follow key changes */
setInterval(function(){ var host=$('sdChordHost'); if(!host) return; if(!$('sp2ChordSeg')||!$('sp2ChordPlayer')) cvApplyView(); else if(cvView==='chords') cvRenderPads(); },400);
/* keyboard: 1–7 play pads, Z / X change octave — only while the Chord Player is showing, never while typing */
function cvTyping(t){ if(!t) return false; var g=t.tagName; if(g==='TEXTAREA'||g==='SELECT') return true; if(g==='INPUT'){ var ty=(t.type||'text').toLowerCase(); return ['button','checkbox','radio','range','file','submit','reset','color'].indexOf(ty)<0; } return t.isContentEditable===true; }
function cvShowing(){ var pl=$('sp2ChordPlayer'), host=$('sdChordHost'); return !!(pl&&!pl.hidden&&host&&!host.hidden&&pl.getClientRects().length); }
var cvKeyCell={};   /* keyboard key -> cell button being held */
function cvDigit(e){ var m=/^(?:Digit|Numpad)([1-7])$/.exec(e.code||''); if(m) return +m[1]; var k=(e.key||''); return /^[1-7]$/.test(k)?+k:0; }
document.addEventListener('keydown',function(e){
  if(!cvShowing()||cvTyping(e.target)||e.ctrlKey||e.metaKey) return;
  var k=(e.key||'').toLowerCase(), d=cvDigit(e);
  if(d&&!(e.shiftKey&&e.altKey)){
    e.preventDefault(); e.stopPropagation(); if(e.repeat) return;
    var oct=e.shiftKey?cvOct+1:e.altKey?cvOct-1:cvOct, i=d-1;
    var btn=$('sp2ChordPlayer').querySelector('.sp2-cvpad[data-pad="'+i+'"][data-oct-row="'+oct+'"]');
    cvKeyCell[d]=btn; cvPlay(i,btn,oct); return;
  }
  if((k==='z'||k==='x')&&!e.shiftKey&&!e.altKey){ e.preventDefault(); e.stopPropagation(); if(e.repeat) return; cvSetOct(k==='z'?-1:1); }
},true);
document.addEventListener('keyup',function(e){
  var d=cvDigit(e); if(!d) return; var btn=cvKeyCell[d];
  if(btn!==undefined){ delete cvKeyCell[d]; cvStop(d-1,btn); }
},true);
/* =========================================================================================
   DROP 2 — REGION DUPLICATE / LOOP in Arrange (Trevor, Dec 10: "Make it so they can duplicate
   region or loop region by click"). Production layers only: a region is a run of bars with notes
   (Muse's clips, tr.sdSplits). Duplicate copies the region's notes (and its inner split points)
   to the next free spot after it, on a bar boundary, on the same track. Loop = one more copy per tap.
   Copies are real notes in the track, so undo/redo (the history watcher), save and reload keep them.
   The song length is never changed: if there is no free spot before the end of the song, nothing is
   copied and a message says so. Jam loops (16 steps) and audio takes are not supported (message).
   ========================================================================================= */
var rgBar=null, rgSelKey=null;
function rgRow(key){ try{ var rs=SD.rows(); for(var i=0;i<rs.length;i++) if(SD.rowKey(rs[i])===key) return rs[i]; }catch(e){} return null; }
function rgSel(){ try{ var s=SD.sel; if(!s||!s.rowKey) return null; var r=rgRow(s.rowKey); if(!r) return null; return {r:r,a:s.a,b:s.b}; }catch(e){ return null; } }
function rgClipEl(s){ var els=document.querySelectorAll('.lane .clip:not(.ghost)'); for(var i=0;i<els.length;i++){ var e=els[i]; if(e.getAttribute('data-row')===SD.rowKey(s.r)&&+e.getAttribute('data-a')===s.a&&+e.getAttribute('data-b')===s.b) return e; } return null; }
function rgGridDrums(tr,kind){ return tr.role==='drums'&&kind==='jam'&&tr.drums; }
/* notes of a track as {s, put(shift)} list */
function rgNotes(tr){
  var out=[];
  if(tr.role==='drums'&&tr.drums){ Object.keys(tr.drums).forEach(function(row){ (tr.drums[row]||[]).forEach(function(v,i){ if(typeof v==='number') out.push({s:v,row:row}); }); }); }
  (tr.events||[]).forEach(function(e){ out.push({s:e.step,ev:e}); });
  return out;
}
function rgOccupied(tr,a,b){ return rgNotes(tr).some(function(n){ return n.s>=a&&n.s<b; }); }
function rgCopy(tr,a,b,d){
  if(tr.role==='drums'&&tr.drums){ Object.keys(tr.drums).forEach(function(row){ var arr=tr.drums[row]||[]; var add=arr.filter(function(v){ return typeof v==='number'&&v>=a&&v<b; }).map(function(v){ return v+d; }); if(add.length) tr.drums[row]=arr.concat(add).sort(function(x,y){ return x-y; }); }); }
  if(tr.events){ var add=tr.events.filter(function(e){ return e.step>=a&&e.step<b; }).map(function(e){ var c=JSON.parse(JSON.stringify(e)); c.step=e.step+d; return c; }); tr.events=tr.events.concat(add).sort(function(x,y){ return x.step-y.step||x.midi-y.midi; }); }
  if(Array.isArray(tr.sdSplits)){ var sp=tr.sdSplits.filter(function(s){ return s>a&&s<b; }).map(function(s){ return s+d; }); sp.forEach(function(s){ if(tr.sdSplits.indexOf(s)<0) tr.sdSplits.push(s); }); }
}
function rgDo(what){
  var s=rgSel(); if(!s){ toast('Tap a region in Arrange first.'); return false; }
  if(s.r.kind!=='prod'){ toast(s.r.kind==='audio'?'Audio takes can’t be duplicated here yet.':'The jam is a one-bar loop, so it already repeats. Duplicate and Loop work on the song’s regions in Arrange.'); return false; }
  var tr=s.r.tr, len=s.b-s.a, total=SD.totalSteps();
  var t=Math.ceil(s.b/16)*16;                       /* next bar boundary after the region */
  while(t+len<=total && rgOccupied(tr,t,t+len)) t+=16;
  if(t+len>total){ toast('No room after this region before the end of the song. Nothing was changed.'); return false; }
  rgCopy(tr,s.a,s.b,t-s.a);
  /* keep the two copies as separate regions */
  if(!Array.isArray(tr.sdSplits)) tr.sdSplits=[];
  [t,t+len].forEach(function(x){ if(x>0&&x<total&&tr.sdSplits.indexOf(x)<0) tr.sdSplits.push(x); });
  SD.sel={rowKey:SD.rowKey(s.r),a:t,b:t+len};
  try{ lab().saveProj(); }catch(e){}
  try{ SD.renderArrange(); }catch(e){}
  toast((what==='loop'?'🔁 Loop: one more repeat':'⧉ Duplicated')+' of '+s.r.name+' at bar '+(Math.floor(t/16)+1)+'.');
  setTimeout(rgPlace,60);
  return true;
}
function rgEnsureBar(){
  if(rgBar) return rgBar;
  rgBar=document.createElement('div'); rgBar.id='sp2RegionBar'; rgBar.setAttribute('role','toolbar'); rgBar.setAttribute('aria-label','Region actions'); rgBar.hidden=true;
  rgBar.innerHTML='<button type="button" data-rg="midi" data-spark-step="region-midi" aria-label="Edit MIDI for this clip" title="Edit MIDI"><span aria-hidden="true">🎹</span> Edit MIDI</button>'+
    '<button type="button" data-rg="dup" data-spark-step="region-duplicate" aria-label="Duplicate this region" title="Duplicate (Ctrl/⌘ + D)"><span aria-hidden="true">⧉</span> Duplicate</button>'+
    '<button type="button" data-rg="loop" data-spark-step="region-loop" aria-label="Loop this region: add one more repeat" title="Loop: add one more repeat (L)"><span aria-hidden="true">🔁</span> Loop</button>'+
    '<button type="button" data-rg="del" data-spark-step="region-delete" aria-label="Delete this clip" title="Delete clip (Undo restores)"><span aria-hidden="true">🗑</span> Delete</button>';
  document.body.appendChild(rgBar);
  rgBar.addEventListener('pointerdown',function(e){ e.stopPropagation(); });
  rgBar.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-rg]'); if(!b) return;
    var act=b.getAttribute('data-rg');
    var AG=window.sparkArrangerGridV1;
    if(act==='midi'){
      rgBar.hidden=true;
      var sel=AG&&AG.getSelectedClip?AG.getSelectedClip():null;
      if(window.sparkProMidiEditorV1&&typeof window.sparkProMidiEditorV1.open==='function'){
        if(sel&&sel.row&&sel.clip) window.sparkProMidiEditorV1.open(sel.row, sel.clip);
        else window.sparkProMidiEditorV1.open();
      } else {
        var el=document.querySelector('.clip.sp2-rsel, .clip.sel');
        if(el) el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));
      }
      return;
    }
    if(act==='del'){
      rgBar.hidden=true;
      if(AG&&typeof AG.deleteSelectedClip==='function'){ AG.deleteSelectedClip(); setTimeout(rgPlace,60); return; }
      return;
    }
    if(act==='dup'&&AG&&typeof AG.duplicateSelectedClip==='function'){
      AG.duplicateSelectedClip(); setTimeout(rgPlace,60); return;
    }
    if(act==='loop'&&AG&&typeof AG.toggleSelectedClipLoop==='function'){
      AG.toggleSelectedClipLoop(); setTimeout(rgPlace,60); return;
    }
    rgDo(act==='dup'?'dup':'loop');
  });
  return rgBar;
}
function rgArrangeVisible(){ try{ var l=document.querySelector('.lane'); return !!(l&&l.getClientRects().length); }catch(e){ return false; } }
function rgPlace(){
  var bar=rgEnsureBar(), s=rgSel();
  /* HB-85: the options bar opens only on a double-click / double-tap of a clip, and closes when
     the user clicks or taps back on the track (sparkArrangerTimelineV1 controls the flag). */
  var tl=window.sparkArrangerTimelineV1;
  var allowed=!tl||typeof tl.isOptionsOpen!=='function'||tl.isOptionsOpen();
  var el=s&&allowed&&rgArrangeVisible()?rgClipEl(s):null;
  if(!el){ bar.hidden=true; rgSelKey=null; document.querySelectorAll('.clip.sp2-rsel').forEach(function(c){ c.classList.remove('sp2-rsel'); }); return; }
  document.querySelectorAll('.clip.sp2-rsel').forEach(function(c){ if(c!==el) c.classList.remove('sp2-rsel'); });
  el.classList.add('sp2-rsel');
  if(!el.getAttribute('data-spark-step')) el.setAttribute('data-spark-step','region-select');
  var mb=bar.querySelector('[data-rg="midi"]'); if(mb) mb.hidden=!!(s&&s.r&&s.r.kind==='audio');
  try{
    var lb=bar.querySelector('[data-rg="loop"]');
    var agSel=window.sparkArrangerGridV1&&window.sparkArrangerGridV1.getSelectedClip?window.sparkArrangerGridV1.getSelectedClip():null;
    var looped=!!(agSel&&agSel.clip&&agSel.clip.looped);
    if(lb){ lb.setAttribute('aria-pressed',looped?'true':'false'); lb.classList.toggle('on',looped); lb.title=looped?'Loop is on: tap to turn off. Drag the right edge to extend the loop.':'Loop this clip: then drag its right edge to extend the loop'; }
  }catch(e){}
  bar.hidden=false;
  var r=el.getBoundingClientRect(), bw=bar.offsetWidth||230, bh=bar.offsetHeight||48;
  var x=Math.max(6,Math.min(window.innerWidth-bw-6,r.left));
  var y=r.top-bh-6; if(y<6) y=r.bottom+6;
  if(y+bh>window.innerHeight-6) y=Math.max(6,window.innerHeight-bh-6);
  bar.style.left=Math.round(x)+'px'; bar.style.top=Math.round(y)+'px';
}
setInterval(rgPlace,300);
window.addEventListener('scroll',rgPlace,true); window.addEventListener('resize',rgPlace);
/* keyboard: Ctrl/⌘+D duplicate, L loop — desktop, never while typing */
function rgTyping(t){ if(!t) return false; var g=t.tagName; if(g==='TEXTAREA'||g==='SELECT') return true; if(g==='INPUT'){ var ty=(t.type||'text').toLowerCase(); return ['button','checkbox','radio','range','file','submit','reset','color'].indexOf(ty)<0; } return t.isContentEditable===true; }
document.addEventListener('keydown',function(e){
  if(rgTyping(e.target)||e.altKey) return;
  var k=(e.key||'').toLowerCase();
  if(k==='d'&&(e.ctrlKey||e.metaKey)&&!e.shiftKey){ if(!rgSel()||!rgArrangeVisible()) return; e.preventDefault(); e.stopPropagation(); rgDo('dup'); }
  else if(k==='l'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){ if(!rgSel()||!rgArrangeVisible()) return; e.preventDefault(); e.stopPropagation(); rgDo('loop'); }
},true);
/* =========================================================================================
   DROP 2 — SECTIONS + MULTI-REGION RECORDING (Trevor, Dec 10: "Make it so when recording it can
   record multiple regions and sections").
   Sections: a marker row at the top of Arrange (data-spark-step="section-row"). The defaults are the
   song's own SONG.sections (Intro, Verse, Chorus, …; saved inside prod.sections of galaSparkDJV1, an
   existing field). Songs with no sections (jam) get Intro, Verse, Chorus, Bridge, Outro, kept on this
   device under localStorage "sparkSectionsV1" (no project-format change). Add / rename from the row.
   Tapping a marker moves the edit cursor (record-start position) to the section start.
   Multi-region recording: each Record pass compiles (Muse's SD.compileTake, unchanged) and is then
   moved so it starts at the record-start position. A pass never replaces earlier notes: if it would
   overlap music already on the target layer, it goes to a new lane (a copy of that layer) instead.
   ========================================================================================= */
var SEC_DEF=[{name:'Intro',bars:4},{name:'Verse',bars:8},{name:'Chorus',bars:8},{name:'Bridge',bars:8},{name:'Outro',bars:4}];
var SEC_LOCAL='sparkSectionsV1';
function secSong(){ try{ var s=SD.song(); return (SD.viewKind()==='prod'&&s&&Array.isArray(s.tracks))?s:null; }catch(e){ return null; } }
function secList(){
  var s=secSong();
  if(s){ if(!Array.isArray(s.sections)||!s.sections.length) s.sections=JSON.parse(JSON.stringify(SEC_DEF)); return s.sections; }
  try{ var v=JSON.parse(localStorage.getItem(SEC_LOCAL)||'null'); if(Array.isArray(v)&&v.length) return v; }catch(e){}
  return JSON.parse(JSON.stringify(SEC_DEF));
}
function secSave(list){ var s=secSong(); if(s){ s.sections=list; try{ lab().saveProj(); }catch(e){} } else { try{ localStorage.setItem(SEC_LOCAL,JSON.stringify(list)); }catch(e){} } try{ SD.renderArrange(); }catch(e){} }
function secStarts(list){ var out=[],off=0; list.forEach(function(x){ out.push(off); off+=(x.bars||0)*16; }); return out; }
var secRow=null, secSel=-1;
function secEnsureRow(){
  /* Continuous DAW timeline: fixed 4-section blocks removed */
  var old=document.getElementById('sp2SecRow'); if(old&&old.parentNode) old.parentNode.removeChild(old);
  return null;
  var ru=document.getElementById('sdRuler'); if(!ru) return null;
  if(secRow&&secRow.parentNode===ru.parentNode) return secRow;
  secRow=document.createElement('div'); secRow.id='sp2SecRow'; secRow.setAttribute('data-spark-step','section-row'); secRow.setAttribute('role','toolbar'); secRow.setAttribute('aria-label','Song sections');
  ru.parentNode.insertBefore(secRow,ru);
  secRow.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button'); if(!b) return;
    if(b.hasAttribute('data-sec-add')){ secAdd(); return; }
    if(b.hasAttribute('data-sec-rename')){ secRename(); return; }
    var i=+b.getAttribute('data-sec'); secSelect(i);
  });
  return secRow;
}
function secSelect(i){
  var list=secList(), st=secStarts(list); if(i<0||i>=list.length) return;
  secSel=i; SD.cursor=st[i];
  try{ var rs=document.getElementById('sdRulerScroll'); if(rs) rs.scrollLeft=Math.max(0,st[i]/16*SD.ppb-40); }catch(e){}
  secRender(true);
  toast('▶ '+list[i].name+' — recording starts at bar '+(Math.floor(st[i]/16)+1)+'.');
}
function secAdd(){
  var list=secList().slice(); var name=prompt('Name the new section','Section '+(list.length+1)); if(name==null) return; name=String(name).trim().slice(0,24)||('Section '+(list.length+1));
  list.push({name:name,bars:4}); secSave(list); secRender(true);
}
function secRename(){
  var list=secList().slice(); if(secSel<0||secSel>=list.length){ toast('Tap a section first, then Rename.'); return; }
  var name=prompt('Rename section',list[secSel].name); if(name==null) return; name=String(name).trim().slice(0,24); if(!name) return;
  list[secSel]=Object.assign({},list[secSel],{name:name}); secSave(list); secRender(true);
}
function secRender(force){
  var row=secEnsureRow(); if(!row) return;
  var list=secList(), st=secStarts(list), ppb=SD.ppb||50;
  var sig=JSON.stringify([list,secSel,ppb]); if(!force&&row.getAttribute('data-sig')===sig) return; row.setAttribute('data-sig',sig);
  row.style.width=(Math.max(SD.totalBars()+4,1)*ppb+200)+'px';
  row.innerHTML=list.map(function(x,i){ var a=st[i], w=Math.max(44,(x.bars||4)*ppb-4); return '<button type="button" class="sp2-sec'+(i===secSel?' on':'')+'" data-sec="'+i+'" data-spark-step="section-select" data-spark-value="'+i+'" style="left:'+(a/16*ppb)+'px;width:'+w+'px" aria-pressed="'+(i===secSel)+'" aria-label="Section '+esc(x.name)+', starts at bar '+(Math.floor(a/16)+1)+'" title="'+esc(x.name)+'"><span>'+esc(x.name)+'</span></button>'; }).join('')+
    '<span class="sp2-secbtns" style="left:'+((st[list.length-1]+(list[list.length-1].bars||4)*16)/16*ppb+4)+'px"><button type="button" data-sec-add data-spark-step="section-add" aria-label="Add a section">＋ Add</button><button type="button" data-sec-rename aria-label="Rename the selected section">Rename</button></span>';
}
setInterval(function(){ try{ secRender(false); }catch(e){} },500);

/* ---------- multi-region recording ---------- */
var mrStart=null, mrBefore=null;
function mrPos(){
  try{
    var playing=SD.anyPlaying&&SD.anyPlaying();
    if(playing&&SD.viewKind()==='prod'&&lab().getSongStep) return Math.max(0,Math.round(lab().getSongStep()));
  }catch(e){}
  return Math.max(0,Math.round(SD.cursor||0));
}
function mrSnapTracks(){ try{ var s=SD.song(); return s&&s.tracks?JSON.stringify(s.tracks):null; }catch(e){ return null; } }
function mrHook(){
  var R=window.SparkKeys&&SparkKeys.recorder; if(!R||R.__sp2mr) return;
  R.__sp2mr=true;
  var os=R.start;
  R.start=function(){ mrStart=mrPos(); mrBefore=mrSnapTracks(); return os.apply(this,arguments); };
  if(typeof SD.compileTake==='function'&&!SD.__sp2mrC){
    SD.__sp2mrC=true; var oc=SD.compileTake;
    SD.compileTake=function(){
      var before=mrBefore, start=mrStart; mrBefore=null;
      var songBefore=null; try{ songBefore=before?JSON.parse(before):null; }catch(e){}
      var n=oc.apply(this,arguments);
      try{ if(n>0&&songBefore&&start!=null) mrPlace(songBefore,start); }catch(e){ console.warn('multi-region',e); }
      return n;
    };
  }
}
setInterval(mrHook,300);
function mrKey(o){ return JSON.stringify(o); }
function mrPlace(beforeTracks,start){
  var s=SD.song(); if(!s||!s.tracks||SD.viewKind()!=='prod') return;   /* jam is a one-bar loop: nothing to place along the song */
  var total=SD.totalSteps();
  start=Math.max(0,Math.min(start,total-1));
  /* find the layer that received new notes/hits */
  var idx=-1, addedEv=[], addedDr={};
  for(var i=0;i<s.tracks.length;i++){
    var now=s.tracks[i], was=beforeTracks[i]; if(!was) continue;
    if(now.events){ var cnt={}; (was.events||[]).forEach(function(e){ var k=e.step+':'+e.midi; cnt[k]=(cnt[k]||0)+1; });
      now.events.forEach(function(e){ var k=e.step+':'+e.midi; if(cnt[k]>0) cnt[k]--; else addedEv.push(e); }); }
    if(now.role==='drums'&&now.drums){ Object.keys(now.drums).forEach(function(r){ var c={}; ((was.drums||{})[r]||[]).forEach(function(v){ c[v]=(c[v]||0)+1; }); var add=[]; (now.drums[r]||[]).forEach(function(v){ if(c[v]>0) c[v]--; else add.push(v); }); if(add.length) addedDr[r]=add; }); }
    if(addedEv.length||Object.keys(addedDr).length){ idx=i; break; }
    addedEv=[]; addedDr={};
  }
  if(idx<0) return;
  var tr=s.tracks[idx];
  var steps=addedEv.map(function(e){ return e.step; }); Object.keys(addedDr).forEach(function(r){ steps=steps.concat(addedDr[r]); });
  var lo=Math.min.apply(null,steps), hi=Math.max.apply(null,steps)+1;
  var shift=start-lo; if(start+ (hi-lo) > total) shift=Math.max(-lo,total-(hi));   /* keep inside the song */
  var na=lo+shift, nb=hi+shift;
  /* overlap with music that was already on this layer? -> new lane */
  var overlap=false;
  var wasT=beforeTracks[idx];
  (wasT.events||[]).forEach(function(e){ if(e.step>=na&&e.step<nb) overlap=true; });
  if(wasT.drums) Object.keys(wasT.drums).forEach(function(r){ (wasT.drums[r]||[]).forEach(function(v){ if(v>=na&&v<nb) overlap=true; }); });
  var dest=tr, destIdx=idx;
  if(overlap){
    var nt={inst:tr.inst, role:tr.role, vol:tr.vol, mute:false, solo:false, label:(tr.label||tr.inst||'Layer')+' take', events:[], drums:(tr.role==='drums'&&tr.drums)?{}:null};
    try{ if(tr.eq) nt.eq=JSON.parse(JSON.stringify(tr.eq)); if(tr.fx) nt.fx=JSON.parse(JSON.stringify(tr.fx)); }catch(e){}
    if(nt.drums) Object.keys(tr.drums).forEach(function(r){ nt.drums[r]=[]; });
    /* pull the added notes back out of the original layer */
    if(tr.events) tr.events=tr.events.filter(function(e){ return addedEv.indexOf(e)<0; });
    Object.keys(addedDr).forEach(function(r){ var rm=addedDr[r].slice(); tr.drums[r]=(tr.drums[r]||[]).filter(function(v){ var k=rm.indexOf(v); if(k>=0){ rm.splice(k,1); return false; } return true; }); });
    s.tracks.splice(idx+1,0,nt); dest=nt; destIdx=idx+1;
    if(!dest.events) dest.events=[];
  }
  if(overlap){
    addedEv.forEach(function(e){ var c=JSON.parse(JSON.stringify(e)); c.step=e.step+shift; dest.events.push(c); });
    Object.keys(addedDr).forEach(function(r){ if(!dest.drums) dest.drums={}; dest.drums[r]=(dest.drums[r]||[]).concat(addedDr[r].map(function(v){ return v+shift; })); });
  } else if(shift){
    addedEv.forEach(function(e){ e.step+=shift; });
    Object.keys(addedDr).forEach(function(r){ var mv=addedDr[r]; tr.drums[r]=(tr.drums[r]||[]).map(function(v){ var k=mv.indexOf(v); if(k>=0){ mv.splice(k,1); return v+shift; } return v; }); });
  }
  /* mark the take as its own region */
  if(!Array.isArray(dest.sdSplits)) dest.sdSplits=[];
  [Math.floor(na/16)*16, Math.ceil(nb/16)*16].forEach(function(x){ if(x>0&&x<total&&dest.sdSplits.indexOf(x)<0) dest.sdSplits.push(x); });
  if(dest.events) dest.events.sort(function(a,b){ return a.step-b.step||a.midi-b.midi; });
  try{ lab().saveProj(); }catch(e){}
  try{ SD.renderArrange(); }catch(e){}
  if(overlap||shift) toast('🎼 Take placed at bar '+(Math.floor(na/16)+1)+(overlap?' on a new lane (it overlapped music already there).':'.'));
}
/* region-count readout for tests */
function mrRegionCount(){ var n=0; try{ SD.rows().forEach(function(r){ if(r.kind!=='audio') n+=SD.clipsFor(r).length; }); }catch(e){} return n; }

window.sparkDesignDec10.regionCount=mrRegionCount;
window.sparkDesignDec10.sections=secList;
/* =========================================================================================
   DROP 2 — OCTAVE PLAYER from the circle (Trevor, Dec 10: "Can you do 5 octaves and do it so they
   can select the chord from the circle an it opens into octave chord player").
   Circle mode: a wedge tap still plays exactly as Muse built it (we only listen, bubble phase, after
   Muse's own pointerdown). The same tap opens the Octave Player for that chord: beside the wheel on
   desktop, a bottom sheet in the thumb zone on phones. 5 octave buttons (Oct 6 … Oct 2 by default,
   following the grid's 5-row window), ✕ close (≥44px), Esc closes, "Show all chords" → Chords grid
   with that chord's column highlighted. Buttons play through SparkKeys.noteOn/noteOff — the wheel's path.
   Hooks: octave-player, octave-player-close, octave-btn-{oct}.
   ========================================================================================= */
var opPanel=null, opChord=null, opHeld=null;
function opRoman(ch){
  try{ var list=cvChords(); for(var i=0;i<list.length;i++){ var c=list[i];
    if(c.root===ch.root&&((c.q==='min')===(ch.q==='min'))&&((c.q==='dim')===(ch.q==='dim'))) return {roman:c.roman,deg:i+1}; } }catch(e){}
  return {roman:'',deg:0};
}
var OP_PC={'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11};
function opPcOf(nm){ var m=/^([A-G])([\u266f\u266d]?)/.exec(nm||''); if(!m) return null; var p=OP_PC[m[1]]; if(m[2]==='\u266f') p++; if(m[2]==='\u266d') p--; return (p+12)%12; }
function opFromWheel(path){
  /* Muse keeps the selected wheel chord private (cpSel is inside its own closure), so read the wedge we
     listened to: its label text (next <text>) and the centre's note names (Muse writes them on the press). */
  var tx=path&&path.nextElementSibling&&path.nextElementSibling.tagName==='text'?path.nextElementSibling.textContent.trim():'';
  var grid=$('sdChordGrid'), svg=grid&&grid.querySelector('svg');
  var texts=svg?[...svg.querySelectorAll('text')]:[];
  var notesTxt='';
  texts.forEach(function(t){ if(t.getAttribute('y')==='192') notesTxt=t.textContent||''; });   /* Muse's centre notes line sits at y = cy + 22 */
  var cn=notesTxt.split('\u00b7').map(function(x){ return x.trim(); }).filter(Boolean);
  var root=opPcOf(tx); if(root==null&&cn.length) root=opPcOf(cn[0]);
  if(root==null) return null;
  var seventh=/7$/.test(tx);
  var label=tx.replace(/7$/,'');
  var pcs=cn.map(opPcOf).filter(function(x){ return x!=null; });
  var iv=[0,4,7];
  if(pcs.length>=3){ var t3=((pcs[1]-root)+12)%12, t5=((pcs[2]-root)+12)%12; if(t3===3||t3===4) iv=[0,t3,t5===6?6:7]; }
  else if(/m$/.test(label)) iv=[0,3,7]; else if(/\u00b0$/.test(label)) iv=[0,3,6];
  var q=iv[1]===3?(iv[2]===6?'dim':'min'):'maj';
  var hue='#D4AF37'; try{ var l=cvChords(); for(var k=0;k<l.length;k++) if(l[k].root===root) hue=l[k].hue; }catch(e){}
  return {root:root,q:q,name:label,iv:iv,seventh:seventh,hue:hue};
}
function opNotes(oct){ var base=12*(oct+1)+opChord.root; var ns=opChord.iv.map(function(x){ return base+x; }); if(opChord.seventh){ ns.push(base+10); }   /* Muse's wheel adds root+10 when "Add the 7th" is on */ return ns; }
function opPlay(oct,btn){ if(!opChord||!window.SparkKeys) return; var ns=opNotes(oct); opHeld=ns;
  ns.forEach(function(n){ try{ SparkKeys.noteOn(n); }catch(e){} }); if(btn) btn.classList.add('on'); }
function opStop(btn){ var ns=opHeld; if(ns){ opHeld=null; ns.forEach(function(n){ try{ SparkKeys.noteOff(n); }catch(e){} }); } if(btn) btn.classList.remove('on'); }
function opRows(){ return [cvOct+2,cvOct+1,cvOct,cvOct-1,cvOct-2]; }
function opEnsure(){
  if(opPanel) return opPanel;
  opPanel=document.createElement('div'); opPanel.id='sp2OctPlayer'; opPanel.setAttribute('data-spark-step','octave-player');
  opPanel.setAttribute('role','dialog'); opPanel.setAttribute('aria-label','Octave Player'); opPanel.hidden=true;
  document.body.appendChild(opPanel);
  opPanel.addEventListener('pointerdown',function(e){ var b=e.target.closest&&e.target.closest('[data-op-oct]'); if(!b) return; e.preventDefault(); try{ b.setPointerCapture(e.pointerId); }catch(x){} opPlay(+b.getAttribute('data-op-oct'),b); });
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(t){ opPanel.addEventListener(t,function(e){ var b=e.target.closest&&e.target.closest('[data-op-oct]'); if(b) opStop(b); }); });
  opPanel.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button'); if(!b) return;
    if(b.hasAttribute('data-op-close')){ opClose(); return; }
    if(b.hasAttribute('data-op-all')){ opShowAll(); return; }
    if(b.hasAttribute('data-op-deg')){ opPick(+b.getAttribute('data-op-deg')); return; }
  });
  opPanel.addEventListener('keydown',function(e){ if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-op-oct]')){ e.preventDefault(); var o=+e.target.getAttribute('data-op-oct'); opPlay(o,e.target); setTimeout(function(){ opStop(e.target); },600); } });
  return opPanel;
}
function opRender(){
  var p=opEnsure(); if(!opChord) return;
  var r=opRoman(opChord), rows=opRows();
  p.style.setProperty('--hue',opChord.hue);
  /* chooser: the 7 diatonic chords of the song key (Trevor: "show the different chords in the same key next to it to choose from") */
  var list=cvChords();
  var chips='<div class="sp2-opchips" role="group" aria-label="Chords in the song key">'+list.map(function(c,i){
    var on=c.root===opChord.root&&((c.q==='min')===(opChord.q==='min'))&&((c.q==='dim')===(opChord.q==='dim'));
    return '<button type="button" class="sp2-opchip'+(on?' on':'')+'" data-op-deg="'+(i+1)+'" data-spark-step="octave-player-chord-'+(i+1)+'" aria-pressed="'+(on?'true':'false')+'" style="--hue:'+c.hue+'" aria-label="Choose '+esc(c.name)+' chord, '+esc(c.roman)+'"><b>'+esc(c.name)+'</b><small>'+esc(c.roman)+'</small></button>'; }).join('')+'</div>';
  p.innerHTML='<div class="sp2-optop"><h3 class="sp2-optitle">'+esc(opChord.name)+(r.roman?' <span>\u00b7 '+esc(r.roman)+'</span>':'')+'</h3>'+
    '<button type="button" class="sp2-opall sp2-opall-h" data-op-all>All chords \u2192</button>'+
    '<button type="button" class="sp2-opclose" data-op-close data-spark-step="octave-player-close" aria-label="Close Octave Player">\u2715</button></div>'+
    '<div class="sp2-opbody">'+chips+
    '<div class="sp2-opbtns" role="group" aria-label="Octaves of '+esc(opChord.name)+'">'+rows.map(function(o){
      return '<button type="button" class="sp2-opbtn'+(o===cvOct?' mid':'')+'" data-op-oct="'+o+'" data-spark-step="octave-btn-'+o+'" aria-label="'+esc(opChord.name)+' chord, octave '+o+'"><b>Oct '+o+'</b><small>'+esc(opChord.name)+'</small></button>'; }).join('')+'</div></div>'+
    '<button type="button" class="sp2-opall sp2-opall-b" data-op-all>Show all chords \u2192</button>';
  p.setAttribute('data-chord',opChord.name); p.setAttribute('data-deg',String(r.deg));
}
function opPlace(){
  var p=opPanel; if(!p||p.hidden) return;
  var grid=$('sdChordGrid'), svg=grid&&grid.querySelector('svg');
  var mobile=window.innerWidth<=900||document.documentElement.classList.contains('sp-layout-mobile');
  p.classList.toggle('sheet',mobile); p.classList.toggle('side',!mobile);
  if(mobile){ p.style.left=''; p.style.top=''; p.style.width='';
    var nav=null; try{ nav=[].filter.call(document.querySelectorAll('[data-spark-step="nav-play"]'),function(n){ return n.getClientRects().length; })[0]; if(nav){ var bar=nav.closest('nav')||nav.parentElement; if(bar) nav=bar; } }catch(x){}
    var nb=nav?Math.max(0,window.innerHeight-nav.getBoundingClientRect().top):76;
    p.style.bottom=Math.round(nb+6)+'px'; return; }
  if(!svg) return;
  var r=svg.getBoundingClientRect(), pw=Math.min(260,Math.max(200,window.innerWidth-r.right-24));
  var left=r.right+12; if(left+pw>window.innerWidth-8){ left=Math.max(8,r.left-pw-12); }
  var top=Math.max(8,Math.min(r.top+20,window.innerHeight-p.offsetHeight-8));
  p.style.left=Math.round(left)+'px'; p.style.top=Math.round(top)+'px'; p.style.width=Math.round(pw)+'px';
}
function opOpen(ch){ if(!ch) return; opChord=ch; var p=opEnsure(); opRender(); p.hidden=false; opPlace(); }
function opClose(){ if(opPanel){ opPanel.hidden=true; } }
function opPick(deg){
  var c=cvChords()[deg-1]; if(!c) return;
  opChord={root:c.root,q:c.q,name:c.name,iv:c.iv.slice(),seventh:false,hue:c.hue};
  opRender(); opPlace();
}
function opShowAll(){
  var deg=+opPanel.getAttribute('data-deg')||0;
  cvView='chords'; try{ localStorage.setItem(CV_KEY,cvView); }catch(e){} cvApplyView(); opClose();
  var pl=$('sp2ChordPlayer'); if(pl&&deg){ [].forEach.call(pl.querySelectorAll('.sp2-cvpad'),function(b){ b.classList.toggle('colhl',+b.getAttribute('data-pad')===deg-1); });
    [].forEach.call(pl.querySelectorAll('.sp2-cvhead'),function(h,i){ h.classList.toggle('colhl',i===deg-1); }); }
}
/* listen alongside Muse's wedge handler (bubble phase, after the wedge's own pointerdown) */
document.addEventListener('pointerdown',function(e){
  var grid=$('sdChordGrid'); if(!grid||grid.hidden||cvView!=='circle') return;
  var t=e.target;
  if(t&&String(t.tagName).toLowerCase()==='svg'&&grid.contains(t)&&typeof e.clientX==='number'){
    /* WebKit touch can report the <svg> as the target (elementFromPoint agrees mid-gesture), so find the wedge by geometry:
       Muse's wheel: viewBox 0 0 340 340, centre 170,170; wedges idx*30 … ; outer ring (major) r 116–164, inner ring (minor) r 70–112. */
    try{
      var svgEl=t, sr=svgEl.getBoundingClientRect(), vb=svgEl.viewBox&&svgEl.viewBox.baseVal;
      var vw=(vb&&vb.width)||340, vh=(vb&&vb.height)||340, sc=Math.min(sr.width/vw,sr.height/vh);
      var ox=sr.left+(sr.width-vw*sc)/2, oy=sr.top+(sr.height-vh*sc)/2;
      var ux=(e.clientX-ox)/sc-(vb?vb.x:0), uy=(e.clientY-oy)/sc-(vb?vb.y:0);
      var dx=ux-170, dy=uy-170, rad=Math.sqrt(dx*dx+dy*dy);
      var ang=(Math.atan2(dy,dx)*180/Math.PI+90+360)%360;
      var idx=Math.floor(ang/30), paths=svgEl.querySelectorAll('path');
      var ring=(rad>=113&&rad<=167)?0:(rad>=67&&rad<113)?1:-1;
      if(ring>=0&&paths.length>=24) t=paths[ring*12+idx];
    }catch(x){}
  }
  if(!t||String(t.tagName).toLowerCase()!=='path'||!grid.contains(t)) return;
  setTimeout(function(){ var ch=opFromWheel(t); if(ch) opOpen(ch); },0);
},false);
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&opPanel&&!opPanel.hidden){ opClose(); } },false);
/* circle toggle / view change closes the panel; follow window moves */
setInterval(function(){ if(opPanel&&!opPanel.hidden){ var grid=$('sdChordGrid'); if(cvView!=='circle'||!grid||grid.hidden||!grid.getClientRects().length) opClose(); else { var ks=JSON.stringify([cvKey(),cvOct]); if(opPanel.getAttribute('data-keysig')!==ks){ opPanel.setAttribute('data-keysig',ks); opRender(); } opPlace(); } } },500);
window.addEventListener('resize',opPlace); window.addEventListener('scroll',opPlace,true);
/* close the Octave Player when a take finishes or the guide moves to a new step, so it cannot sit over the guide's buttons */
var opRecWas=false, opGuideWas=null, opWasVis=false, opOpenAt=0;
setInterval(function(){ var rec=takeRec(); var gs=null; try{ var b=document.querySelector('#sp2Steps [aria-current="step"]'); gs=b&&b.getAttribute('data-sp2-step'); }catch(e){}
  var vis=!!(opPanel&&!opPanel.hidden); if(vis&&!opWasVis) opOpenAt=Date.now(); opWasVis=vis;
  /* r3: the chord tap that opens the panel can itself move the guide on (step 1 to 2); that must not close the panel. A guide step change only closes it after it has been open 2 s, and never mid-take. */
  var guideMoved=vis&&!rec&&opGuideWas!==null&&gs!==null&&gs!==opGuideWas&&(Date.now()-opOpenAt)>2000;
  if(vis&&((opRecWas&&!rec)||guideMoved)) opClose();
  opRecWas=rec; if(gs!==null) opGuideWas=gs; },250);

/* hold-length safety: lift every held chord voice on blur / hidden tab so nothing sticks */
function cvReleaseAll(){ Object.keys(cvHeld).forEach(function(k){ cvStop(parseInt(k,10),null); }); try{ opStop(null); }catch(e){} cvKeyCell={};
  document.querySelectorAll('.sp2-cvpad.on,.sp2-opbtn.on').forEach(function(b){ b.classList.remove('on'); }); }
window.addEventListener('blur',cvReleaseAll); document.addEventListener('visibilitychange',function(){ if(document.hidden) cvReleaseAll(); });
})();
