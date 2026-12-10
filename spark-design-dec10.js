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
  var live=L.getTracks();
  if(s.len==='song'){
    var b=$('prodSongBtn'); if(!b){ showError('load'); return false; }
    b.click();
    var S=SD.song(); if(!S||!S.tracks){ showError('load'); return false; }
    S.tracks.push({inst:s.voice,role:'chords',vol:0.85,events:[],drums:null,mute:false,solo:false});
    var partKind='prod', partIdx=S.tracks.length-1;
    var lb=$('songLayersBtn'); if(lb) lb.click();   /* the page's own "layer by layer": gives every layer EQ/FX and saves the production */
  } else {
    var S2=SD.song(); if(S2&&S2.tracks) S2.tracks.length=0;
    live.length=0;
    [['Spark Kit','drums'],['Rocket Bass','bass']].forEach(function(x){ var t={id:Math.random().toString(36).slice(2,8),inst:x[0],role:x[1],vol:0.8,mute:false,solo:false,drums:null,events:x[1]==='drums'?null:[]}; try{ L.eqOf(t); L.fxOf(t); }catch(e){} live.push(t); });
    var jb=$('jamBtn'); if(jb) jb.click();   /* Spark DJ writes the drum and bass parts in the new key */
    live.push(part());
    var partKind='jam', partIdx=live.length-1;
  }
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
  if(narrow&&!open) h.setAttribute('data-sp-labhide',''); else h.removeAttribute('data-sp-labhide'); }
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
  if(t&&t!==window&&(t.tagName==='SCRIPT'||t.tagName==='LINK')){ var u=t.src||t.href||''; if(u.indexOf(location.origin)===0||/^\//.test(t.getAttribute('src')||t.getAttribute('href')||'')) showError('load'); return; }
  if(exp.on&&Date.now()-exp.t0<5000&&/render|offline|wav|audio/i.test(String(e.message||''))) exportFail();
},true);
window.addEventListener('unhandledrejection',function(e){ var r=e&&e.reason; if(exp.on&&/render|offline|wav|encode|audio/i.test(String(r&&(r.message||r)||''))) exportFail(); });
/* load failure: the engine and the shell must be present; a missing later rung shows the same card */
setTimeout(function(){ if(!window.galaSparkLab||!SD.built) showError('load'); },2500);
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
  try{ var Lb=lab(); if(!Lb) return; var T=Lb.getTracks(); var n=0;
    T.forEach(function(t){ if(t.drums) Object.keys(t.drums).forEach(function(k){ t.drums[k]=t.drums[k].map(function(){ return 0; }); }); if(Array.isArray(t.events)){ t.events.length=0; } else if(t.role!=='drums') t.events=[]; });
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
    document.documentElement.setAttribute('data-spark-layout',LAYOUT.layout||'');
    document.documentElement.setAttribute('data-spark-guide',(G.exported?'exported':G.arranged?'arranged':G.recorded?'recorded':G.played?'played':G.started?'started':'new'));
  }catch(e){}
}
var hookQ=0; try{ new MutationObserver(function(){ if(hookQ) return; hookQ=requestAnimationFrame(function(){ hookQ=0; tagHooks(); }); }).observe(document.body,{childList:true,subtree:true}); }catch(e){}

setInterval(function(){ try{ transportWords(); }catch(e){} },250);
mount();
try{ placeMagic(); labelLoop(); fixNames(); }catch(e){}
tagHooks();
setInterval(function(){
  tagHooks();
  try{ flushHistory(); }catch(e){}
  try{ placeMagic(); labelLoop(); fixNames(); redoBtns(); syncUndo(); transportWords(); syncNav(); placeStepBar(); deskChords(); }catch(e){}
  if(panelStep===2) try{ var lr=document.querySelector('#sp2Panel [data-sp2="rec"]'); if(lr&&lr.getAttribute('aria-pressed')!==String(takeRec())) renderPanel(); }catch(e){}
  if(G.started&&!G.recorded&&partNotes()>0){ G.recorded=true; gsave(); renderBar(); if(panelStep===2) openPanel(3); }
},700);
window.matchMedia('(max-width:900px)').addEventListener&&window.matchMedia('(max-width:900px)').addEventListener('change',function(){ placeStepBar(); deskChords(); });
window.sparkDesignDec10={ version:VERSION, layout:LAYOUT, mode:mode, setMode:setMode, openWizard:openWizard, createSong:createSong, openPanel:openPanel, openSettings:openSettings, openKeys:openKeys,
  undo:undo, redo:redo, projectApi:projApi, saveProject:projSave, openProject:projOpen, history:function(){ return {undo:H.u.length,redo:H.r.length}; }, showError:showError, guide:function(){ return JSON.parse(JSON.stringify(G)); }, steps:STEPS };
})();
