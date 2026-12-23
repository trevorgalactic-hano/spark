/* SPARK SOUND LAB v1 (SND-PRO-1) - Spark Instruments & Sound, Dec 10, 2026. Base: main 86b77b2.
   A THIN VIEW over the UI-free cores (window.galaSparkSoundPro = spark-sound-core-v1.js, window.galaSparkStarter =
   spark-starter-core-v1.js). It draws the "Sound Lab" drawer in a shadow root with Spark Design's spark-shared.css
   tokens, turns pointer/touch/typing input into core calls and repaints from core events. No sound, MIDI, mixer or
   metronome logic lives here, so Spark Mobile and Spark Desktop can each draw their own layout on the same core.
   Public view API: window.galaSparkSoundLab = { open(tab), close(), root(), addTab(id,label,render,first), tabs() }. */
(function(){
'use strict';
if(window.galaSparkSoundLab) return;
var SP=window.galaSparkSoundPro; if(!SP||!SP.on) return;
var K=SP.keyboard;
var SELF=document.currentScript;
var SHARED_BASE=(SELF&&SELF.getAttribute('data-shared-base'))||'/spark-ui/';
var VIEW=window.galaSparkSoundLab={ version:'1.0.0' };
function clamp(v,lo,hi){ return v<lo?lo:(v>hi?hi:v); }
function oops(where,e){ try{ SP.log.errors.push('view '+where+': '+(e&&e.message||e)); }catch(x){} }
/* =====================================================================================================
   UI - "Sound Lab" drawer (shadow DOM, Spark Design tokens)
   ===================================================================================================== */
var host=null, root=null, ui={}, tabs=[], curTab='keys', open=false;
var sharedCss='';
function loadShared(){
  if(sharedCss) return Promise.resolve(sharedCss);
  return fetch(SHARED_BASE+'spark-shared.css',{credentials:'same-origin'}).then(function(r){ return r.ok?r.text():''; }).then(function(t){
    /* tokens only, re-rooted to :host (the shared resets would restyle Spark if loaded globally; inside the shadow they are scoped) */
    sharedCss=String(t||'').replace(/:root\s*\{/g,':host{'); return sharedCss; }).catch(function(){ return ''; });
}
var CSS=[
':host{all:initial;pointer-events:none;--void:#02040A;--bg-1:#070C1A;--bg-2:#0B1328;--bg-3:#121C38;--bg-4:#1A2750;--glass:rgba(9,15,34,.92);--edge-cyan:rgba(34,211,238,.30);--edge-gold:rgba(212,175,55,.45);--edge-soft:rgba(140,170,255,.14);--text:#F3EAD8;--text-2:#B4BFD8;--text-3:#92A0C0;--gold:#D4AF37;--gold-hi:#FFD968;--cyan:#22D3EE;--cyan-hi:#8DEBFA;--red:#FF5C6C;--green:#34D399;--font-brand:"Orbitron",system-ui,sans-serif;--font-ui:"Barlow","Inter",system-ui,sans-serif;--font-num:"JetBrains Mono",ui-monospace,monospace;--r-md:10px;--r-lg:14px;--touch:44px}',
'*{box-sizing:border-box}',
'.launch{pointer-events:auto;position:fixed;left:12px;bottom:54px;z-index:9450;min-width:44px;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid var(--edge-cyan);background:radial-gradient(120% 140% at 30% 0%,rgba(34,211,238,.22),rgba(9,15,34,.95));color:var(--cyan-hi);font:700 13px var(--font-ui);letter-spacing:.06em;cursor:pointer;box-shadow:0 0 0 1px rgba(34,211,238,.25),0 0 18px -4px rgba(34,211,238,.6),0 8px 22px rgba(0,0,0,.5)}',
'.launch:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible,[role=tab]:focus-visible{outline:3px solid var(--cyan-hi);outline-offset:2px}',
'.panel{pointer-events:auto;position:fixed;right:12px;bottom:12px;z-index:9460;width:min(760px,calc(100vw - 24px));max-height:min(86vh,760px);overflow:auto;border-radius:var(--r-lg);border:1px solid var(--edge-cyan);background:radial-gradient(900px 400px at 85% -10%,rgba(110,80,220,.18),transparent 70%),radial-gradient(700px 360px at 0% 0%,rgba(34,211,238,.10),transparent 70%),rgb(9,15,34);color:var(--text);font:14px/1.45 var(--font-ui);box-shadow:0 0 0 1px rgba(34,211,238,.18),0 24px 60px rgba(0,0,0,.6);padding:0 0 12px}',
'.panel[hidden]{display:none!important;pointer-events:none!important}',
'.hd{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;padding:10px 12px;background:linear-gradient(180deg,rgba(7,12,26,.98),rgba(7,12,26,.88));border-bottom:1px solid var(--edge-soft)}',
'.hd h2{margin:0;font:700 13px var(--font-brand);letter-spacing:.16em;text-transform:uppercase;color:var(--gold-hi);flex:1}',
'.tabs{display:flex;gap:6px;flex-wrap:wrap;padding:10px 12px 0}',
'button,select,input[type=number]{font:600 13px var(--font-ui);color:var(--text)}',
'.b,[role=tab]{min-height:44px;min-width:44px;padding:0 12px;border-radius:var(--r-md);border:1px solid var(--edge-soft);background:linear-gradient(180deg,var(--bg-3),var(--bg-2));cursor:pointer}',
'.b:hover,[role=tab]:hover{border-color:var(--edge-cyan)}',
'[role=tab][aria-selected=true],.b[aria-pressed=true]{border-color:var(--gold);box-shadow:0 0 0 1px rgba(212,175,55,.5),0 0 14px -2px rgba(212,175,55,.45);color:var(--gold-hi)}',
'.b.cy[aria-pressed=true]{border-color:var(--cyan);box-shadow:0 0 0 1px rgba(34,211,238,.4),0 0 14px -2px rgba(34,211,238,.5);color:var(--cyan-hi)}',
'.b.red[aria-pressed=true]{border-color:var(--red);color:#ffd0d5;box-shadow:0 0 0 1px rgba(255,92,108,.55)}',
'select,input[type=number]{min-height:44px;min-width:44px;border-radius:var(--r-md);border:1px solid var(--edge-soft);background:var(--bg-2);padding:0 8px}',
'input[type=range]{min-height:44px;min-width:120px;accent-color:var(--cyan);background:transparent}',
'.sec{padding:10px 12px}',
'.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}',
'label.f{display:inline-flex;align-items:center;gap:8px;min-height:44px;color:var(--text-2)}',
'.hud{font:700 11px var(--font-brand);letter-spacing:.14em;text-transform:uppercase;color:var(--cyan-hi);margin:4px 0 6px}',
'.note{color:var(--text-2);font-size:12.5px;margin:6px 0}',
'.read{font:600 12px var(--font-num);color:var(--text-2)}',
'.kbwrap{overflow-x:auto;overflow-y:hidden;border-radius:var(--r-md);border:1px solid var(--edge-soft);background:var(--bg-1);touch-action:none;-webkit-user-select:none;user-select:none}',
'.kb{position:relative;height:184px}',
'.k{position:absolute;top:0;display:flex;align-items:flex-end;justify-content:center;padding:0 0 8px;border-radius:0 0 8px 8px;font:600 12px var(--font-num);cursor:pointer;touch-action:none}',
'.k.w{width:56px;height:184px;background:linear-gradient(180deg,#e9ecf6,#cdd3e6);color:#0b1328;border:1px solid #6b7799}',
'.k.bk{width:44px;height:112px;z-index:2;background:linear-gradient(180deg,#1a2750,#070c1a);color:var(--text);border:1px solid var(--edge-cyan)}',
'.k.inkey.w{box-shadow:inset 0 -6px 0 rgba(212,175,55,.55)} .k.inkey.bk{box-shadow:inset 0 -6px 0 rgba(212,175,55,.7)}',
'.k.on.w{background:linear-gradient(180deg,#bff3fb,#22d3ee)} .k.on.bk{background:linear-gradient(180deg,#0e7490,#22d3ee);color:#02040a}',
'.mx{display:grid;gap:8px}',
'.strip{display:grid;grid-template-columns:minmax(120px,1.2fr) minmax(130px,1fr) minmax(120px,1fr) auto auto 64px;gap:8px;align-items:center;padding:6px 8px;border:1px solid var(--edge-soft);border-radius:var(--r-md);background:rgba(11,19,40,.6)}',
'.strip .nm{font-weight:700;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
'.meter{height:44px;display:grid;grid-template-columns:1fr 1fr;gap:3px;align-items:end}',
'.meter i{display:block;background:linear-gradient(0deg,var(--green),var(--gold) 70%,var(--red));border-radius:2px;height:2%}',
'.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
'.grid2{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}',
'.card{border:1px solid var(--edge-soft);border-radius:var(--r-md);padding:8px;background:rgba(11,19,40,.55)}',
'.card .t{font-weight:700} .card .m{font:12px var(--font-num);color:var(--text-3);margin:2px 0 6px}',
'@media (max-width:760px){.panel{right:6px;left:6px;width:auto;bottom:6px;max-height:88vh}.strip{grid-template-columns:1fr 1fr;}.launch{bottom:150px;right:8px}}',
'@media (prefers-reduced-motion:no-preference){.b,[role=tab],.k{transition:background-color .12s,box-shadow .12s,border-color .12s}}',
'@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}'
].join('\n');
function el(tag,attrs,text){ var e=document.createElement(tag); if(attrs) Object.keys(attrs).forEach(function(k){ if(k==='class') e.className=attrs[k]; else e.setAttribute(k,attrs[k]); }); if(text!=null) e.textContent=text; return e; }
function btn(text,attrs){ var b=el('button',Object.assign({type:'button','class':'b'},attrs||{}),text); return b; }
function build(){
  if(host) return;
  host=el('div',{id:'sparkSoundLab'}); document.body.appendChild(host);
  root=host.attachShadow?host.attachShadow({mode:'open'}):host;
  var st=el('style'); st.textContent=CSS; root.appendChild(st);
  var st2=el('style',{id:'shared'}); root.appendChild(st2);
  loadShared().then(function(c){ if(c) st2.textContent=c.replace(/\*\{[^}]*\}/,'').replace(/html,body\{[^}]*\}/,'')+'\n'; });
  ui.launch=btn('\u2726 Sound Lab',{'class':'launch','aria-expanded':'false','aria-controls':'slPanel'});
  root.appendChild(ui.launch);
  ui.panel=el('section',{'class':'panel',id:'slPanel','aria-labelledby':'slTitle'}); ui.panel.hidden=true;
  var hd=el('div',{'class':'hd'}); var h=el('h2',{id:'slTitle'},'Sound Lab'); hd.appendChild(h);
  ui.close=btn('Close',{'aria-label':'Close Sound Lab'}); hd.appendChild(ui.close);
  ui.panel.appendChild(hd);
  ui.tabs=el('div',{'class':'tabs',role:'tablist','aria-label':'Sound Lab sections'}); ui.panel.appendChild(ui.tabs);
  ui.body=el('div'); ui.panel.appendChild(ui.body);
  root.appendChild(ui.panel);
  ui.launch.addEventListener('click',function(){ setOpen(!open); });
  ui.close.addEventListener('click',function(){ setOpen(false); ui.launch.focus(); });
  ui.panel.addEventListener('keydown',function(e){ if(e.key==='Escape'){ setOpen(false); ui.launch.focus(); } });
  addTab('keys','Keys',renderKeys); addTab('midi','MIDI',renderMidi); addTab('metro','Metronome',renderMetro); addTab('mixer','Mixer',renderMixer);
  (VIEW._pendingTabs||[]).forEach(function(t){ addTab(t[0],t[1],t[2],t[3]); }); VIEW._pendingTabs=[];
}
function addTab(id,label,render,first){
  if(!ui.tabs){ (VIEW._pendingTabs=VIEW._pendingTabs||[]).push([id,label,render,first]); return; }
  if(tabs.some(function(t){ return t.id===id; })) return;
  var b=el('button',{type:'button',role:'tab',id:'slTab-'+id,'aria-selected':'false','aria-controls':'slBody'},label);
  var t={id:id,label:label,render:render,btn:b};
  if(first){ tabs.unshift(t); ui.tabs.insertBefore(b,ui.tabs.firstChild); curTab=id; } else { tabs.push(t); ui.tabs.appendChild(b); }
  b.addEventListener('click',function(){ showTab(id); });
  b.addEventListener('keydown',function(e){ var i=tabs.indexOf(t); if(e.key==='ArrowRight'||e.key==='ArrowLeft'){ e.preventDefault(); var n=tabs[(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length]; n.btn.focus(); showTab(n.id); } });
  if(open) showTab(curTab);
}
VIEW.addTab=addTab; VIEW.tabs=function(){ return tabs.map(function(t){ return t.id; }); };
function showTab(id){
  curTab=id; ui.body.innerHTML=''; ui.body.id='slBody'; ui.body.setAttribute('role','tabpanel');
  tabs.forEach(function(t){ t.btn.setAttribute('aria-selected',String(t.id===id)); t.btn.tabIndex=t.id===id?0:-1; if(t.id===id){ ui.body.setAttribute('aria-labelledby',t.btn.id); try{ t.render(ui.body,{el:el,btn:btn,root:root}); }catch(e){ oops('tab '+id,e); } } });
}
function setOpen(on){ build(); open=!!on; ui.panel.hidden=!open; ui.launch.setAttribute('aria-expanded',String(open)); if(open){ showTab(curTab); } }
VIEW.open=function(tab){ build(); if(tab) curTab=tab; setOpen(true); return root; };
VIEW.close=function(){ setOpen(false); };
VIEW.root=function(){ return root; };

/* ---------------- Keys tab: the 44px keyboard ---------------- */
var kb={ keys:{}, ptr:new Map(), wrap:null };
var WHITE=[0,2,4,5,7,9,11];
function renderKeys(b){
  var sec=el('div',{'class':'sec'});
  sec.appendChild(el('p',{'class':'hud'},'Keyboard'));
  var r1=el('div',{'class':'row'});
  var octDn=btn('Octave down',{'aria-label':'Octave down (Z)'}), octLab=el('span',{'class':'read','aria-live':'polite'}), octUp=btn('Octave up',{'aria-label':'Octave up (X)'});
  var velL=el('label',{'class':'f'}); velL.appendChild(document.createTextNode('Velocity ')); var vel=el('input',{type:'range',min:'1',max:'127',value:String(Math.round(SP.settings().vel*127))}); var velR=el('span',{'class':'read'}); velL.appendChild(vel); velL.appendChild(velR);
  var tv=btn('Touch velocity',{'class':'b cy','aria-pressed':String(SP.settings().touchVel)});
  var sus=btn('Sustain',{'class':'b cy','aria-pressed':String(SP.engine.pedal)});
  var snap=btn('Snap to key',{'class':'b cy','aria-pressed':String(SP.settings().snap)});
  r1.appendChild(octDn); r1.appendChild(octLab); r1.appendChild(octUp); r1.appendChild(velL); r1.appendChild(tv); r1.appendChild(sus); r1.appendChild(snap);
  sec.appendChild(r1);
  var wrap=el('div',{'class':'kbwrap'}); var kbd=el('div',{'class':'kb',role:'group','aria-label':'Keyboard keys'}); wrap.appendChild(kbd); sec.appendChild(wrap);
  sec.appendChild(el('p',{'class':'note'},'Mouse, touch and several fingers at once all play. Typing keys: A W S E D F T G Y H U J K O L P ; play two octaves; Z / X move the octave; C / V change velocity. Gold marks show notes in your song\u2019s key. With Touch velocity on, pressing lower on a key plays louder.'));
  var r2=el('div',{'class':'row'});
  var vs=el('label',{'class':'f'}); vs.appendChild(document.createTextNode('Voices ')); var vsel=el('select'); [8,12,16,24,32,48].forEach(function(n){ var o=el('option',{value:String(n)},String(n)); if(n===SP.settings().maxVoices) o.selected=true; vsel.appendChild(o); }); vs.appendChild(vsel);
  var tu=el('label',{'class':'f'}); tu.appendChild(document.createTextNode('Tuning A4 ')); var tin=el('input',{type:'number',min:'415',max:'466',step:'1',value:String(SP.settings().a4)}); tu.appendChild(tin); tu.appendChild(document.createTextNode(' Hz'));
  var br=el('label',{'class':'f'}); br.appendChild(document.createTextNode('Bend range ')); var bsel=el('select'); [1,2,3,5,7,12].forEach(function(n){ var o=el('option',{value:String(n)},n+' st'); if(n===SP.settings().bend) o.selected=true; bsel.appendChild(o); }); br.appendChild(bsel);
  var panic=btn('All notes off');
  r2.appendChild(vs); r2.appendChild(tu); r2.appendChild(br); r2.appendChild(panic); sec.appendChild(r2);
  b.appendChild(sec);
  kb.wrap=wrap; kb.kbd=kbd; kb.octLab=octLab;
  function velShow(){ velR.textContent=String(Math.round(SP.settings().vel*127)); }
  velShow();
  vel.addEventListener('input',function(){ K.setVelocity(vel.value/127); velShow(); });
  tv.addEventListener('click',function(){ tv.setAttribute('aria-pressed',String(K.setTouchVelocity(!SP.settings().touchVel))); });
  sus.addEventListener('click',function(){ SP.engine.setPedal(!SP.engine.pedal); sus.setAttribute('aria-pressed',String(SP.engine.pedal)); });
  snap.addEventListener('click',function(){ snap.setAttribute('aria-pressed',String(SP.setSnap(!SP.getSnap()))); drawKeys(); });
  octDn.addEventListener('click',function(){ K.shiftOctave(-1); });
  octUp.addEventListener('click',function(){ K.shiftOctave(1); });
  vsel.addEventListener('change',function(){ SP.engine.setMaxVoices(+vsel.value); });
  tin.addEventListener('change',function(){ tin.value=String(SP.engine.setTuning(+tin.value)); });
  bsel.addEventListener('change',function(){ SP.engine.setBendRange(+bsel.value); });
  panic.addEventListener('click',function(){ SP.panic(); kb.ptr.clear(); });
  kb.velInput=vel; kb.velShow=velShow;
  kb.base=K.base(); drawKeys(); wireKb(kbd);
}
function drawKeys(){
  if(!kb.kbd||!kb.kbd.isConnected) return;
  kb.kbd.innerHTML=''; kb.keys={};
  var list=K.keys(24), WW=56, BW=44, whites=list.filter(function(x){ return x.white; }).length;
  kb.kbd.style.width=(whites*WW)+'px';
  var wi=0, held=K.held();
  list.forEach(function(x){
    var k=el('button',{type:'button','class':'k '+(x.white?'w':'bk')+(x.inKey?' inkey':'')+(held.indexOf(x.midi)>=0?' on':''),'data-midi':String(x.midi)},x.name);
    if(x.white){ k.style.left=(wi*WW)+'px'; wi++; } else { k.style.left=(wi*WW-BW/2)+'px'; }
    kb.kbd.appendChild(k); kb.keys[x.midi]=k;
  });
  kb.octLab.textContent=list[0].name+' \u2013 '+list[list.length-1].name;
}
/* the core tells every view what sounds: light the key, follow octave/velocity changes made anywhere */
SP.on('note',function(n){ if(n.src!=='kb'&&n.src!=='midi') return; flashKey(n.midi,n.on); });
SP.on('keyboard',function(s){ if(kb.base!==s.base){ kb.base=s.base; kb.ptr.clear(); drawKeys(); } if(kb.velInput){ kb.velInput.value=String(Math.round(s.velocity*127)); kb.velShow(); } });
function flashKey(m,on){ var k=kb.keys&&kb.keys[m]; if(k) k.classList.toggle('on',!!on); }
function kbVel(k,clientY){ if(!k||clientY==null) return K.velocityAt(null); var r=k.getBoundingClientRect(); return K.velocityAt((clientY-r.top)/Math.max(1,r.height)); }
function keyAt(x,y){ var r=root&&root.elementFromPoint?root.elementFromPoint(x,y):document.elementFromPoint(x,y); while(r&&!(r.getAttribute&&r.getAttribute('data-midi'))) r=r.parentElement; return r?+r.getAttribute('data-midi'):null; }
function wireKb(kbd){
  kbd.addEventListener('pointerdown',function(e){
    var k=e.target.closest&&e.target.closest('[data-midi]'); if(!k) return;
    e.preventDefault(); try{ kbd.setPointerCapture(e.pointerId); }catch(x){}
    var m=+k.getAttribute('data-midi'); kb.ptr.set(e.pointerId,m); K.press(m,kbVel(k,e.clientY),'p'+e.pointerId);
  });
  kbd.addEventListener('pointermove',function(e){
    if(!kb.ptr.has(e.pointerId)) return;
    var m=keyAt(e.clientX,e.clientY), old=kb.ptr.get(e.pointerId);
    if(m===old) return;
    K.release(old,'p'+e.pointerId);
    if(m!=null){ kb.ptr.set(e.pointerId,m); var k=kb.keys[m]; K.press(m,kbVel(k,e.clientY),'p'+e.pointerId); } else kb.ptr.set(e.pointerId,null);
  });
  function end(e){ if(!kb.ptr.has(e.pointerId)) return; var m=kb.ptr.get(e.pointerId); kb.ptr.delete(e.pointerId); if(m!=null) K.release(m,'p'+e.pointerId); }
  kbd.addEventListener('pointerup',end); kbd.addEventListener('pointercancel',end); kbd.addEventListener('lostpointercapture',end);
  kbd.addEventListener('contextmenu',function(e){ e.preventDefault(); });
  /* keyboard operation of a focused key: Enter / Space hold the note while pressed */
  kbd.addEventListener('keydown',function(e){ var k=e.target.closest&&e.target.closest('[data-midi]'); if(!k||(e.key!=='Enter'&&e.key!==' ')) return; e.preventDefault(); e.stopPropagation(); if(e.repeat) return; K.press(+k.getAttribute('data-midi'),SP.settings().vel,'f'+k.getAttribute('data-midi')); });
  kbd.addEventListener('keyup',function(e){ var k=e.target.closest&&e.target.closest('[data-midi]'); if(!k||(e.key!=='Enter'&&e.key!==' ')) return; e.preventDefault(); e.stopPropagation(); K.release(+k.getAttribute('data-midi'),'f'+k.getAttribute('data-midi')); });
  kbd.addEventListener('click',function(e){ if(e.detail===0){ var k=e.target.closest&&e.target.closest('[data-midi]'); if(k) e.preventDefault(); } });
}
/* typing keys: while the Sound Lab Keys tab is open they play this keyboard (and the page's own keyboard is held back) */

/* typing keys: while the Keys tab is open they play the keyboard (the page's own keyboard is held back) */
function typingOwned(e){
  if(!open||curTab!=='keys') return false;
  var t=e.composedPath?e.composedPath()[0]:e.target;
  if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable)) return false;
  return true;
}
document.addEventListener('keydown',function(e){
  if(e.metaKey||e.ctrlKey||e.altKey||!typingOwned(e)) return;
  var k=(e.key||'').toLowerCase(); var map=K.typingMap();
  if(k in map||k==='z'||k==='x'||k==='c'||k==='v'){ e.stopPropagation(); e.preventDefault(); if(!e.repeat) K.typeDown(k); }
},true);
document.addEventListener('keyup',function(e){ if(K.typeUp(e.key)) e.stopPropagation(); },true);
window.addEventListener('blur',function(){ K.releaseAll(); kb.ptr.clear(); });

/* ---------------- MIDI tab ---------------- */
var midiUI=null;
function renderMidi(b){
  var sec=el('div',{'class':'sec'}); sec.appendChild(el('p',{'class':'hud'},'MIDI input'));
  var st=el('p',{'class':'note',role:'status','aria-live':'polite'}); sec.appendChild(st);
  var r=el('div',{'class':'row'});
  var con=btn('Connect MIDI');
  var dl=el('label',{'class':'f'}); dl.appendChild(document.createTextNode('Device ')); var dsel=el('select'); dl.appendChild(dsel);
  var cl=el('label',{'class':'f'}); cl.appendChild(document.createTextNode('Channel ')); var csel=el('select'); var o0=el('option',{value:'0'},'All'); csel.appendChild(o0); for(var i=1;i<=16;i++){ csel.appendChild(el('option',{value:String(i)},String(i))); } csel.value=String(SP.settings().midiCh); cl.appendChild(csel);
  r.appendChild(con); r.appendChild(dl); r.appendChild(cl); sec.appendChild(r);
  sec.appendChild(el('p',{'class':'note'},'Notes play the instrument picked in Spark with your playing velocity. The sustain pedal (CC64), pitch bend (range on the Keys tab), mod wheel (vibrato) and All Notes Off work too. When a layer is armed, what you play is recorded into it. Nothing is sent anywhere: MIDI stays in this browser.'));
  b.appendChild(sec);
  midiUI={st:st,dsel:dsel,con:con};
  con.addEventListener('click',function(){ SP.midi.connect(); });
  dsel.addEventListener('change',function(){ SP.midi.select(dsel.value); });
  csel.addEventListener('change',function(){ SP.midi.channel(+csel.value); });
  renderMidiStatus();
}
function renderMidiStatus(){
  if(!midiUI||!midiUI.st.isConnected) return;
  var m=SP.midi.state();
  midiUI.st.textContent=m.message;
  midiUI.con.disabled=!m.supported; midiUI.con.textContent=m.connected?'Rescan MIDI':'Connect MIDI';
  var d=midiUI.dsel; d.innerHTML=''; d.appendChild(el('option',{value:''},'All devices'));
  m.inputs.forEach(function(i){ d.appendChild(el('option',{value:i.id},i.name)); }); d.value=m.device;
}
SP.on('midi',renderMidiStatus);

/* ---------------- Metronome tab ---------------- */
function renderMetro(b){
  var sec=el('div',{'class':'sec'}); sec.appendChild(el('p',{'class':'hud'},'Metronome'));
  var r=el('div',{'class':'row'});
  var on=btn('Metronome',{'class':'b cy','aria-pressed':String(SP.metronome.enabled())});
  var vl=el('label',{'class':'f'}); vl.appendChild(document.createTextNode('Sound ')); var vsel=el('select'); SP.metronome.voices().forEach(function(v){ var o=el('option',{value:v.id},v.name); if(v.id===SP.settings().clickVoice) o.selected=true; vsel.appendChild(o); }); vl.appendChild(vsel);
  var ci=el('label',{'class':'f'}); ci.appendChild(document.createTextNode('Count-in ')); var csel=el('select'); [['0','Off'],['1','1 bar'],['2','2 bars']].forEach(function(x){ csel.appendChild(el('option',{value:x[0]},x[1])); }); csel.value=String(SP.metronome.countIn()||0); ci.appendChild(csel);
  r.appendChild(on); r.appendChild(vl); r.appendChild(ci); sec.appendChild(r);
  var r2=el('div',{'class':'row'});
  var vol=el('label',{'class':'f'}); vol.appendChild(document.createTextNode('Volume ')); var vin=el('input',{type:'range',min:'0',max:'100',value:String(Math.round(SP.settings().clickVol*100))}); vol.appendChild(vin);
  var ac=el('label',{'class':'f'}); ac.appendChild(document.createTextNode('Accent ')); var ain=el('input',{type:'range',min:'0',max:'100',value:String(Math.round(SP.settings().accent*100))}); ac.appendChild(ain);
  var pv=btn('Preview');
  r2.appendChild(vol); r2.appendChild(ac); r2.appendChild(pv); sec.appendChild(r2);
  var hk=el('p',{'class':'note'}); hk.textContent=SP.metronome.hooked()?'Clicks are scheduled on the audio clock by Spark\u2019s Engine v1 clock. Beat 1 is accented.':'The click sound picker needs the Engine v1 clock hook (spark-clock.js patch). Until it is installed, Spark\u2019s classic click plays.';
  sec.appendChild(hk);
  sec.appendChild(el('p',{'class':'note'},'Metronome and count-in are heard live only; they are never in your .WAV.'));
  b.appendChild(sec);
  on.addEventListener('click',function(){ on.setAttribute('aria-pressed',String(SP.metronome.setEnabled(!SP.metronome.enabled()))); });
  vsel.addEventListener('change',function(){ SP.metronome.setVoice(vsel.value); SP.metronome.preview(4); });
  csel.addEventListener('change',function(){ SP.metronome.setCountIn(+csel.value); });
  vin.addEventListener('input',function(){ SP.metronome.setVolume(vin.value/100); });
  ain.addEventListener('input',function(){ SP.metronome.setAccent(ain.value/100); });
  pv.addEventListener('click',function(){ SP.metronome.preview(8); });
}

/* ---------------- Mixer tab ---------------- */
var mixRaf=0;
function renderMixer(b){
  var sec=el('div',{'class':'sec'}); sec.appendChild(el('p',{'class':'hud'},'Mixer'));
  var top=el('div',{'class':'row'}); var cs=btn('Clear solo'); top.appendChild(cs);
  var ls=el('p',{'class':'note',role:'status','aria-live':'polite'}); var lsb=btn('End layer solo play'); top.appendChild(lsb); sec.appendChild(top); sec.appendChild(ls);
  function lsPaint(){ var st=SP.mixer.layerSolo(); ls.textContent=st?('Layer solo play is on: only '+(st.name||'one layer')+' plays. Your mixer mute and solo settings are kept and come back when it ends.'):''; lsb.hidden=!st; }
  lsb.addEventListener('click',function(){ SP.mixer.endLayerSolo(); setTimeout(paint,50); });
  var mx=el('div',{'class':'mx'}); sec.appendChild(mx);
  sec.appendChild(el('p',{'class':'note'},'Mute always wins. When any layer is soloed, only soloed layers play. Mute and solo fade in about 50 ms, even on notes that are already ringing, so they never click. Volume applies from the next note.'));
  b.appendChild(sec);
  cs.addEventListener('click',function(){ SP.mixer.clearSolo(); paint(); });
  var meters=[];
  function paint(){
    mx.innerHTML=''; meters=[];
    SP.mixer.list().forEach(function(r){
      var s=el('div',{'class':'strip'});
      s.appendChild(el('div',{'class':'nm'},r.name));
      var vl=el('label',{'class':'f'}); vl.appendChild(document.createTextNode('Vol')); var vs=el('span',{'class':'sr'},' '+r.name); vl.appendChild(vs); var vi=el('input',{type:'range',min:'0',max:'100',value:String(Math.round(r.vol*100))}); vl.appendChild(vi);
      var pl=el('label',{'class':'f'}); pl.appendChild(document.createTextNode('Pan')); pl.appendChild(el('span',{'class':'sr'},' '+r.name)); var pi=el('input',{type:'range',min:'-100',max:'100',value:String(Math.round(r.pan*100))}); pl.appendChild(pi);
      var mb=btn('Mute',{'class':'b red','aria-pressed':String(r.mute),'aria-label':'Mute '+r.name});
      var sb=btn('Solo',{'class':'b cy','aria-pressed':String(r.solo),'aria-label':'Solo '+r.name});
      var me=el('div',{'class':'meter','aria-hidden':'true'}); var mL=el('i'), mR=el('i'); me.appendChild(mL); me.appendChild(mR);
      s.appendChild(vl); s.appendChild(pl); s.appendChild(mb); s.appendChild(sb); s.appendChild(me);
      if(!r.audible) s.style.opacity='.62';
      vi.addEventListener('input',function(){ SP.mixer.setVolume(r.index,vi.value/100); });
      pi.addEventListener('input',function(){ SP.mixer.setPan(r.index,pi.value/100); });
      mb.addEventListener('click',function(){ SP.mixer.setMute(r.index,!r.mute); paint(); });
      sb.addEventListener('click',function(){ SP.mixer.setSolo(r.index,!r.solo); paint(); });
      mx.appendChild(s); meters.push([mL,mR]);
    });
    if(!meters.length) mx.appendChild(el('p',{'class':'note'},'No layers yet. Add one from Start or the Spark arrangement.'));
    lsPaint();
  }
  paint();
  cancelAnimationFrame(mixRaf);
  var last=0;
  (function tick(ts){
    if(!open||curTab!=='mixer'||!mx.isConnected) return;
    if(ts-last>66){ last=ts; var lsNow=!!window.galaSparkLayerSolo; if(lsNow!==!lsb.hidden) paint(); var m=SP.mixer.meters(); meters.forEach(function(p,i){ var v=m[i]||{l:-Infinity,r:-Infinity}; [v.l,v.r].forEach(function(db,j){ var h=isFinite(db)?clamp((db+60)/60,0,1):0; p[j].style.height=Math.max(2,h*100)+'%'; }); }); }
    mixRaf=requestAnimationFrame(tick);
  })(0);
}

/* boot */
function boot(){ try{ build(); }catch(e){ oops('build',e); } }
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();

/* =====================================================================================================
   START TAB (view over window.galaSparkStarter) + the string player's Sound picker
   ===================================================================================================== */
(function startView(){
  var A=window.galaSparkStarter; if(!A){ setTimeout(startView,300); return; }
  var API=A, KEYS=A.keys(), SCALES={}, GENRES=A.genres();
  A.scales().forEach(function(n){ SCALES[n]=1; });
  var getKey=A.getKey, setKey=A.setKey, getSnap=A.getSnap, setSnap=A.setSnap, createSong=A.createSong, undo=A.undo,
      applyProgression=A.applyProgression, playProgression=A.playProgression, applyDrumPattern=A.applyDrumPattern,
      addLoop=A.addLoop, addSound=A.addSound, useSound=A.useSound;
  function SP(){ return window.galaSparkSoundPro||null; }

function renderStart(b,h){
  var el=h.el, btn=h.btn;
  function sec(title){ var s=el('div',{'class':'sec'}); s.appendChild(el('p',{'class':'hud'},title)); b.appendChild(s); return s; }
  function sel(label,opts,val){ var l=el('label',{'class':'f'}); l.appendChild(document.createTextNode(label+' ')); var s=el('select'); opts.forEach(function(o){ var op=el('option',{value:String(o[0])},o[1]); s.appendChild(op); }); s.value=String(val); l.appendChild(s); return {l:l,s:s}; }
  var msg=el('p',{'class':'note',role:'status','aria-live':'polite'});
  var k=getKey();
  /* 1. new song */
  var s1=sec('New song from scratch');
  var r1=el('div',{'class':'row'});
  var gs=sel('Style',GENRES.map(function(g){ return [g.id,g.name]; }),'pop');
  var ks=sel('Key',KEYS.map(function(n,i){ return [i,n]; }),k.root);
  var ss=sel('Scale',Object.keys(SCALES).map(function(n){ return [n,n]; }),'');
  ss.s.insertBefore(el('option',{value:''},'Style default'),ss.s.firstChild); ss.s.value='';
  var tl=el('label',{'class':'f'}); tl.appendChild(document.createTextNode('Tempo ')); var ti=el('input',{type:'number',min:'70',max:'170',value:'100'}); tl.appendChild(ti); tl.appendChild(document.createTextNode(' BPM'));
  var mk=btn('Make my starter song'); var un=btn('Undo');
  [gs.l,ks.l,ss.l,tl,mk,un].forEach(function(x){ r1.appendChild(x); }); s1.appendChild(r1); s1.appendChild(msg);
  gs.s.addEventListener('change',function(){ GENRES.forEach(function(g){ if(g.id===gs.s.value) ti.value=String(g.tempo); }); });
  mk.addEventListener('click',function(){ var r=createSong({genre:gs.s.value,key:+ks.s.value,scale:ss.s.value||undefined,tempo:+ti.value}); msg.textContent=r?('Made a '+r.name+' song in '+r.key+' '+r.scale+' at '+r.tempo+' BPM: drums, '+r.parts.length+' instrument layers, chords '+r.chords.join(' \u2013 ')+'. Press Play, then change anything.'):'Could not make the song.'; });
  un.addEventListener('click',function(){ msg.textContent=undo()?'Undone. Your previous song is back.':'Nothing to undo yet.'; });
  /* 2. key + scale */
  var s2=sec('Key and scale');
  var r2=el('div',{'class':'row'});
  var ks2=sel('Key',KEYS.map(function(n,i){ return [i,n]; }),k.root), ss2=sel('Scale',Object.keys(SCALES).map(function(n){ return [n,n]; }),k.scale);
  var ap=btn('Change key'); var sn=btn('Snap to key',{'class':'b cy','aria-pressed':String(!!getSnap().stayInKey)});
  [ks2.l,ss2.l,ap,sn].forEach(function(x){ r2.appendChild(x); }); s2.appendChild(r2);
  s2.appendChild(el('p',{'class':'note'},'Uses Spark\u2019s song-key changer: every pitched layer moves to the new key, drums stay, and Undo in Arrange can take it back. Snap to key keeps the piano roll, the keyboards and MIDI on the scale.'));
  ap.addEventListener('click',function(){ var r=setKey(+ks2.s.value,ss2.s.value); msg.textContent=r?('Key is now '+r.label+'.'):''; });
  sn.addEventListener('click',function(){ var on=setSnap(!getSnap().stayInKey); sn.setAttribute('aria-pressed',String(on)); });
  /* 3. chords */
  var s3=sec('Chord progressions');
  var g3=el('div',{'class':'grid2'});
  var rh=sel('Rhythm',[['hold','Hold'],['pulse','Pulse'],['stabs','Stabs']],'hold'); s3.appendChild(rh.l);
  API.progressions().forEach(function(p){
    var c=el('div',{'class':'card'}); c.appendChild(el('div',{'class':'t'},p.name)); c.appendChild(el('div',{'class':'m'},p.feel+' \u00B7 '+p.chords.join(' ')));
    var u=btn('Use '+p.name,{'aria-label':'Use '+p.name+' ('+p.feel+')'}); var pl=btn('Play',{'aria-label':'Play '+p.name+' on the chord wheel'});
    u.addEventListener('click',function(){ var r=applyProgression(p.id,{rhythm:rh.s.value}); msg.textContent=r?('Chords '+r.chords.join(' \u2013 ')+' are on your chord layer'+(r.bass?' and the bass follows them':'')+'.'):''; });
    pl.addEventListener('click',function(){ var r=playProgression(p.id); msg.textContent=r?('Playing '+r.chords.join(' \u2013 ')+(r.on==='wheel'?' on the chord wheel.':'. Open Play > Chords to see it on the wheel.')):''; });
    var rr=el('div',{'class':'row'}); rr.appendChild(u); rr.appendChild(pl); c.appendChild(rr); g3.appendChild(c);
  });
  s3.appendChild(g3);
  /* 4. drums */
  var s4=sec('Drum patterns');
  var gf=sel('Style',[['','All']].concat(API.drumGenres().map(function(g){ return [g,g]; })),''); s4.appendChild(gf.l);
  var g4=el('div',{'class':'grid2'}); s4.appendChild(g4);
  function drawPats(){ g4.innerHTML=''; API.drumPatterns(gf.s.value||null).forEach(function(p){ var c=el('div',{'class':'card'}); c.appendChild(el('div',{'class':'t'},p.name)); c.appendChild(el('div',{'class':'m'},p.genre+' \u00B7 '+p.bars+' bar'+(p.bars>1?'s':'')+' \u00B7 '+p.bpm+' BPM')); var l=btn('Load '+p.name,{'aria-label':'Load '+p.name+' drum pattern'}); l.addEventListener('click',function(){ var r=applyDrumPattern(p.id); msg.textContent=r?(r.name+' is on the drum layer'+(r.bars>1?(r.chained?' and plays its '+r.bars+' bars in a row (Live Clips).':' (bar 1).'):'.')+' Tap any step to edit it.'):'No room for a drum layer.'; }); c.appendChild(l); g4.appendChild(c); }); }
  gf.s.addEventListener('change',drawPats); drawPats();
  /* 5. loops + sounds */
  var s5=sec('Loops');
  var g5=el('div',{'class':'grid2'}); s5.appendChild(g5);
  API.loops().forEach(function(l){ var c=el('div',{'class':'card'}); c.appendChild(el('div',{'class':'t'},l.name)); c.appendChild(el('div',{'class':'m'},l.role+' \u00B7 '+l.sound)); var a=btn('Add '+l.name,{'aria-label':'Add '+l.name+' loop'}); a.addEventListener('click',function(){ var r=addLoop(l.id); msg.textContent=r?(l.name+' added as a new layer, in your key.'):'Spark holds up to 30 layers.'; }); c.appendChild(a); g5.appendChild(c); });
  var s6=sec('Starter sounds');
  var g6=el('div',{'class':'grid2'}); s6.appendChild(g6);
  API.sounds().forEach(function(s){ var c=el('div',{'class':'card'}); c.appendChild(el('div',{'class':'t'},s.name)); c.appendChild(el('div',{'class':'m'},s.role+' \u00B7 original synthesis'));
    var a=btn('Add layer',{'aria-label':'Add layer with '+s.name}); var u=btn('Play it',{'aria-label':'Play it: use '+s.name+' on the keyboards and strings'});
    a.addEventListener('click',function(){ var r=addSound(s.name); msg.textContent=r?(s.name+' added with a '+r.role+' part.'):''; });
    u.addEventListener('click',function(){ useSound(s.name); var sp=SP(); if(sp&&sp.engine){ var id=sp.engine.noteOn(60,0.8,{inst:s.name,src:'starter',key:'pv'}); setTimeout(function(){ sp.engine.noteOff('pv','starter'); },500); } msg.textContent=s.name+' now plays on the keyboard, the chord wheel and the string player.'; });
    var rr=el('div',{'class':'row'}); rr.appendChild(a); rr.appendChild(u); c.appendChild(rr); g6.appendChild(c); });
}
/* ---------------- the string player gets a Sound picker (starter sounds + the current voice) ---------------- */
function addStringsPicker(){
  var pnl=document.getElementById('sgPanel'); if(!pnl||document.getElementById('sgSoundSel')) return !!pnl;
  A.registered();
  var wrap=document.createElement('label'); wrap.id='sgSoundWrap';
  wrap.style.cssText='display:inline-flex;align-items:center;gap:8px;min-height:44px;margin:6px 8px;font:700 13px system-ui,sans-serif;color:#8DEBFA';
  wrap.appendChild(document.createTextNode('Sound '));
  var sel=document.createElement('select'); sel.id='sgSoundSel';
  sel.style.cssText='min-height:44px;min-width:44px;border-radius:10px;border:1px solid rgba(57,213,232,.5);background:#0B1328;color:#F3EAD8;font:600 13px system-ui,sans-serif;padding:0 8px';
  var cur=null; try{ cur=SparkKeys.getInstrument().name; }catch(e){}
  var o0=document.createElement('option'); o0.value=''; o0.textContent='Current: '+(cur||'Spark voice'); sel.appendChild(o0);
  A.sounds().forEach(function(s){ var o=document.createElement('option'); o.value=s.name; o.textContent=s.name; sel.appendChild(o); });
  sel.addEventListener('change',function(){ if(sel.value) A.useSound(sel.value); });
  wrap.appendChild(sel);
  pnl.insertBefore(wrap,pnl.firstChild);
  return true;
}
setInterval(addStringsPicker,800);
  VIEW.addTab('start','Start',renderStart,true);
})();
})();
