/* =====================================================================
   SPARK SYNTH RACK + ORCHESTRA — VIEW  (spark-synth-rack-ui-v1.js)
   Thin view over window.galaSparkSynthRack. Adds three tabs to the existing Sound Lab
   drawer (Synths · Orchestra · Symphony), inside its shadow root, so no new floating
   launcher is added and nothing is placed over the chord wheel.
   ===================================================================== */
(function(){
"use strict";
var R=window.galaSparkSynthRack, LAB=window.galaSparkSoundLab;
if(!R||!LAB||typeof LAB.addTab!=='function'||window.galaSparkSynthRackUI) return;
var UI=window.galaSparkSynthRackUI={ version:'1.0.0' };
var CSS=[
'.sr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:6px 0}',
'.sr-inst{min-height:52px;text-align:left;padding:6px 10px;line-height:1.25}',
'.sr-inst small{display:block;font-weight:500;color:var(--text-3);font-size:11px}',
'.sr-syn{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}',
'.sr-staff{width:100%;overflow-x:auto;border:1px solid var(--edge-soft);border-radius:var(--r-md);background:#f7f3e8;margin:6px 0}',
'.sr-staff svg{display:block}',
'.sr-staff svg:focus-visible{outline:3px solid var(--cyan);outline-offset:-3px}',
'.sr-help{border:1px solid var(--edge-gold);border-radius:var(--r-md);padding:8px;margin:8px 0;background:rgba(212,175,55,.06)}',
'.sr-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}',
'.sr-cur{font-weight:700;color:var(--gold-hi)}',
].join('\n');

/* ---------------- synth panel graphics (original SVG, decorative) ---------------- */
var GFXCSS=[
'.sr-gfx{position:relative;border-radius:var(--r-md);border:1px solid var(--edge-soft);margin:8px 0;overflow:hidden;background:#03061a}',
'.sr-gfx svg{display:block;width:100%;height:auto}',
'.sr-gfx .lbl{font:700 10px var(--font-brand);letter-spacing:.14em}',
'@media (prefers-reduced-motion:no-preference){.sr-anim{animation:srPulse 3.2s ease-in-out infinite}.sr-spin{transform-origin:center;transform-box:fill-box;animation:srSpin 18s linear infinite}.sr-flow{stroke-dasharray:6 8;animation:srFlow 2.4s linear infinite}}',
'@keyframes srPulse{0%,100%{opacity:.55}50%{opacity:1}}@keyframes srSpin{to{transform:rotate(360deg)}}@keyframes srFlow{to{stroke-dashoffset:-28}}'
].join('\n');
function stars(seed,n,w,h){ var out='', s=seed; for(var i=0;i<n;i++){ s=(s*9301+49297)%233280; var x=(s/233280*w).toFixed(1); s=(s*9301+49297)%233280; var y=(s/233280*h).toFixed(1); out+='<circle cx="'+x+'" cy="'+y+'" r="'+(i%5===0?1.4:0.8)+'" fill="#dfe8ff" opacity="'+(0.35+(i%4)*0.15)+'"/>'; } return out; }
function wavePath(fn,x0,x1,yc,amp,steps){ var d=''; for(var i=0;i<=steps;i++){ var x=x0+(x1-x0)*i/steps; var y=yc-amp*fn(i/steps); d+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)+' '; } return d; }
function gfxPanel(id,instName){
  var W=640,Hh=190, head='<svg viewBox="0 0 '+W+' '+Hh+'" role="img" aria-label="'+(id==='analog'?'Nova Analog panel: two oscillators feeding a resonant filter and amplifier envelope':id==='fm'?'Prism FM panel: modulator and carrier operators':id==='wave'?'Galaxy Wave panel: wavetable display':id==='bass'?'Pulsar Bass panel: low-frequency display':'synth panel')+'">';
  var body='';
  if(id==='analog'){
    body='<defs><linearGradient id="naBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a0f3d"/><stop offset="1" stop-color="#050818"/></linearGradient><radialGradient id="naSun"><stop offset="0" stop-color="#ffd968" stop-opacity=".9"/><stop offset="1" stop-color="#ff7a3d" stop-opacity="0"/></radialGradient></defs>'+
      '<rect width="640" height="190" fill="url(#naBg)"/>'+stars(7,40,640,190)+'<circle cx="590" cy="36" r="46" fill="url(#naSun)"/>'+
      '<g stroke="#8DEBFA" stroke-width="1.6" fill="none" opacity=".9">'+
      '<rect x="16" y="30" width="150" height="64" rx="10" stroke="#D4AF37"/><rect x="16" y="106" width="150" height="64" rx="10" stroke="#D4AF37"/></g>'+
      '<path d="'+wavePath(function(t){ return 2*Math.abs(2*(t*3-Math.floor(t*3+0.5)))-0 ; },24,158,62,20,90)+'" stroke="#FFD968" stroke-width="2" fill="none" class="sr-anim"/>'+
      '<path d="'+wavePath(function(t){ return Math.floor(t*6)%2?0.8:-0.8; },24,158,138,18,60)+'" stroke="#8DEBFA" stroke-width="2" fill="none"/>'+
      '<text x="22" y="26" fill="#FFD968" class="lbl">OSC 1 · SAW</text><text x="22" y="184" fill="#8DEBFA" class="lbl"></text>'+
      '<path d="M166 62 H210 V95 H236" stroke="#D4AF37" stroke-width="2" fill="none" class="sr-flow"/><path d="M166 138 H210 V95 H236" stroke="#22D3EE" stroke-width="2" fill="none" class="sr-flow"/>'+
      '<rect x="236" y="40" width="170" height="110" rx="14" fill="rgba(34,211,238,.06)" stroke="#22D3EE" stroke-width="1.6"/>'+
      '<path d="M250 128 H312 C340 128 344 62 352 62 C360 62 362 130 372 130 L392 130" stroke="#8DEBFA" stroke-width="2.5" fill="none" class="sr-anim"/>'+
      '<line x1="352" y1="62" x2="352" y2="140" stroke="#FFD968" stroke-dasharray="3 4"/>'+
      '<text x="321" y="34" text-anchor="middle" fill="#8DEBFA" class="lbl">RESONANT LOW-PASS</text>'+
      '<path d="M406 95 H436" stroke="#D4AF37" stroke-width="2" class="sr-flow"/>'+
      '<rect x="436" y="40" width="186" height="110" rx="14" fill="rgba(212,175,55,.06)" stroke="#D4AF37" stroke-width="1.6"/>'+
      '<path d="M448 132 L470 70 L520 84 L610 128" stroke="#FFD968" stroke-width="2.5" fill="none"/>'+
      '<text x="529" y="34" text-anchor="middle" fill="#FFD968" class="lbl">AMP ENVELOPE · ADSR</text>';
  } else if(id==='fm'){
    body='<defs><radialGradient id="fmBg" cx=".5" cy=".5"><stop offset="0" stop-color="#142a55"/><stop offset="1" stop-color="#030516"/></radialGradient></defs>'+
      '<rect width="640" height="190" fill="url(#fmBg)"/>'+stars(19,60,640,190)+
      '<g class="sr-spin" stroke="#22D3EE" fill="none" opacity=".35"><ellipse cx="320" cy="95" rx="250" ry="60"/><ellipse cx="320" cy="95" rx="190" ry="80" transform="rotate(30 320 95)"/></g>'+
      '<g stroke="#D4AF37" stroke-width="2" fill="none"><circle cx="170" cy="95" r="52"/><circle cx="470" cy="95" r="52" stroke="#8DEBFA"/></g>'+
      '<path d="'+wavePath(function(t){ return Math.sin(t*Math.PI*6); },130,210,95,26,60)+'" stroke="#FFD968" stroke-width="2" fill="none" class="sr-anim"/>'+
      '<path d="'+wavePath(function(t){ return Math.sin(t*Math.PI*4+Math.sin(t*Math.PI*14)*1.6); },424,516,95,28,120)+'" stroke="#8DEBFA" stroke-width="2" fill="none" class="sr-anim"/>'+
      '<path d="M224 95 H414" stroke="#FFD968" stroke-width="2.5" marker-end="url(#fmArr)" class="sr-flow"/>'+
      '<defs><marker id="fmArr" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="#FFD968"/></marker></defs>'+
      '<text x="286" y="84" fill="#FFD968" class="lbl" text-anchor="middle">INDEX</text>'+
      '<text x="170" y="170" fill="#FFD968" class="lbl" text-anchor="middle">MODULATOR OPERATOR</text><text x="470" y="170" fill="#8DEBFA" class="lbl" text-anchor="middle">CARRIER OPERATOR → OUT</text>'+
      '<text x="320" y="24" fill="#dfe8ff" class="lbl" text-anchor="middle">PRISM FM · 2-OPERATOR FREQUENCY MODULATION</text>';
  } else if(id==='wave'){
    var lines='';
    for(var k=0;k<7;k++){ var off=k*14; var fn=(function(k){ return function(t){ return Math.sin(t*Math.PI*2*(1+k*0.15))*Math.cos(k*0.6)+0.35*Math.sin(t*Math.PI*2*(3+k))*(k/7); }; })(k);
      lines+='<path d="'+wavePath(fn,70+off*2.2,470+off*2.2,150-off,22,120)+'" stroke="'+(k%2?'#8DEBFA':'#C9A5FF')+'" stroke-width="1.6" fill="none" opacity="'+(0.45+k*0.08).toFixed(2)+'" class="sr-anim"/>'; }
    var bars=''; for(var bI=1;bI<=12;bI++){ var hgt=Math.round(70/Math.pow(bI,0.7)*(bI%2?1:0.6)); bars+='<rect x="'+(520+bI*9)+'" y="'+(160-hgt)+'" width="6" height="'+hgt+'" fill="'+(bI%2?'#FFD968':'#22D3EE')+'" opacity=".85"/>'; }
    body='<defs><linearGradient id="gwBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b0f45"/><stop offset="1" stop-color="#02030f"/></linearGradient></defs>'+
      '<rect width="640" height="190" fill="url(#gwBg)"/>'+stars(31,70,640,190)+
      '<circle cx="80" cy="40" r="22" fill="#7c3aed" opacity=".35" class="sr-anim"/>'+lines+bars+
      '<text x="20" y="22" fill="#C9A5FF" class="lbl">GALAXY WAVE · WAVETABLE MORPH</text><text x="560" y="180" fill="#FFD968" class="lbl">HARMONICS</text>';
  } else {
    var spec=''; for(var sI=0;sI<28;sI++){ var hh=Math.round(110*Math.exp(-Math.pow((sI-4)/5,2))+18*Math.exp(-Math.pow((sI-14)/4,2))+6); spec+='<rect x="'+(330+sI*10)+'" y="'+(160-hh)+'" width="7" height="'+hh+'" rx="2" fill="url(#pbBar)"/>'; }
    body='<defs><linearGradient id="pbBg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#041a22"/><stop offset="1" stop-color="#0b0620"/></linearGradient><linearGradient id="pbBar" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#FFD968"/></linearGradient><radialGradient id="pbCore"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#8DEBFA"/><stop offset="1" stop-color="#1e3a8a" stop-opacity="0"/></radialGradient></defs>'+
      '<rect width="640" height="190" fill="url(#pbBg)"/>'+stars(53,45,640,190)+
      '<circle cx="150" cy="98" r="80" fill="url(#pbCore)" class="sr-anim"/>'+
      '<g class="sr-spin" stroke="#8DEBFA" fill="none" opacity=".6"><ellipse cx="150" cy="98" rx="110" ry="26"/><ellipse cx="150" cy="98" rx="80" ry="18" transform="rotate(-20 150 98)"/></g>'+
      '<path d="'+wavePath(function(t){ return Math.sin(t*Math.PI*2*1.5); },20,300,98,0,4)+'" stroke="none"/>'+
      '<line x1="320" y1="160" x2="620" y2="160" stroke="#8DEBFA" opacity=".5"/>'+spec+
      '<text x="20" y="22" fill="#8DEBFA" class="lbl">PULSAR BASS · SUB CORE</text><text x="330" y="180" fill="#FFD968" class="lbl">LOW-END SPECTRUM</text>';
  }
  var wrap=E('div',{'class':'sr-gfx','data-sr-gfx':id}); wrap.innerHTML=head+body+'</svg>';
  return wrap;
}

function addCss(root){ if(!root||root.__srCss) return; var s=document.createElement('style'); s.textContent=CSS+'\n'+GFXCSS+'\ndetails>summary.hud{min-height:44px;display:flex;align-items:center;cursor:pointer}'; root.appendChild(s); root.__srCss=true; }
function E(tag,attrs,text){ var e=document.createElement(tag); if(attrs) Object.keys(attrs).forEach(function(k){ if(k==='class') e.className=attrs[k]; else e.setAttribute(k,attrs[k]); }); if(text!=null) e.textContent=text; return e; }
function B(text,attrs){ return E('button',Object.assign({type:'button','class':'b'},attrs||{}),text); }
function status(el,msg){ el.textContent=msg; }

function instrumentGrid(body,names,msg,labels){
  var g=E('div',{'class':'sr-grid',role:'group'});
  var cur=R.current().name;
  names.forEach(function(n){
    var b=B('',{'class':'b sr-inst','aria-pressed':String(n===cur),'data-sr-inst':n});
    b.appendChild(document.createTextNode(n.replace(/^Symphony /,'')));
    if(labels&&labels[n]) b.appendChild(E('small',null,labels[n]));
    b.addEventListener('click',function(){ R.select(n); R.preview(n,(R.info(n)&&R.info(n).range)?Math.max(R.info(n).range[0],Math.min(R.info(n).range[1],R.info(n).clef==='bass'?48:67)):60); var c=R.current(); status(msg,n+' is selected'+(c.armedLayer?' for armed Layer '+c.armedLayer:'')+'. Play it on the keyboard or a MIDI keyboard.'); g.querySelectorAll('[data-sr-inst]').forEach(function(x){ x.setAttribute('aria-pressed',String(x.getAttribute('data-sr-inst')===n)); }); });
    g.appendChild(b);
  });
  body.appendChild(g);
}

/* ---------------- Synths tab ---------------- */
var synthPick='analog';
function renderSynths(b,h){
  addCss(h.root);
  var sec=E('div',{'class':'sec'}); b.appendChild(sec);
  sec.appendChild(E('p',{'class':'hud'},'New synthesizers'));
  var cur=E('p',{'class':'note'}); var c0=R.current(); cur.innerHTML=''; cur.appendChild(document.createTextNode('Playing now: ')); cur.appendChild(E('span',{'class':'sr-cur'},c0.name||'—')); sec.appendChild(cur);
  var row=E('div',{'class':'sr-syn',role:'group','aria-label':'Choose a synthesizer'}); sec.appendChild(row);
  var host=E('div'); sec.appendChild(host);
  var msg=E('p',{'class':'note',role:'status','aria-live':'polite'}); sec.appendChild(msg);
  var synths=R.synths();
  function draw(){
    host.innerHTML='';
    var s=synths.filter(function(x){ return x.id===synthPick; })[0]||synths[0];
    host.appendChild(E('p',{'class':'note'},s.name+' — '+s.kind+'. '+s.desc));
    host.appendChild(gfxPanel(s.id));
    instrumentGrid(host,s.instruments,msg);
    row.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed',String(x.getAttribute('data-synth')===s.id)); });
  }
  synths.forEach(function(s){ var x=B(s.name,{'data-synth':s.id,'aria-pressed':'false'}); x.addEventListener('click',function(){ synthPick=s.id; draw(); }); row.appendChild(x); });
  draw();
  sec.appendChild(E('p',{'class':'note'},'Every instrument here is original synthesis made in your browser. It plays from Spark\u2019s keyboard, the chord wheel and MIDI keyboards, and follows velocity, the sustain pedal, pitch bend and the mod wheel. If a melodic layer is armed, choosing an instrument also sets that layer\u2019s sound, so what you record plays back with it.'));
}

/* ---------------- Orchestra tab ---------------- */
var orchPick='strings';
function renderOrchestra(b,h){
  addCss(h.root);
  var sec=E('div',{'class':'sec'}); b.appendChild(sec);
  sec.appendChild(E('p',{'class':'hud'},'Spark Symphony orchestra'));
  var row=E('div',{'class':'sr-syn',role:'group','aria-label':'Choose an orchestra section'}); sec.appendChild(row);
  var host=E('div'); sec.appendChild(host);
  var msg=E('p',{'class':'note',role:'status','aria-live':'polite'}); sec.appendChild(msg);
  var secs=R.orchestra();
  function draw(){
    host.innerHTML='';
    var s=secs.filter(function(x){ return x.id===orchPick; })[0]||secs[0];
    var labels={}; s.instruments.forEach(function(i){ labels[i.name]=(i.clef==='percussion'?'percussion clef':i.clef+' clef'); });
    instrumentGrid(host,s.instruments.map(function(i){ return i.name; }),msg,labels);
    row.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed',String(x.getAttribute('data-orch')===s.id)); });
  }
  secs.forEach(function(s){ var x=B(s.name,{'data-orch':s.id,'aria-pressed':'false'}); x.addEventListener('click',function(){ orchPick=s.id; draw(); }); row.appendChild(x); });
  draw();
  var go=B('Open the symphony score'); go.addEventListener('click',function(){ LAB.open('symphony'); }); sec.appendChild(go);
  sec.appendChild(E('p',{'class':'note'},'Strings, woodwinds, brass and percussion, each an original synthesized sound. Orchestra instruments also appear in Spark\u2019s playing-voice list and layer instrument menus, so each symphony part can have its own instrument.'));
}


/* ---------------- Acoustic tab (orchestra + other acoustic instruments) ---------------- */
var acPick='keys';
function renderAcoustic(b,h){
  addCss(h.root);
  var sec=E('div',{'class':'sec'}); b.appendChild(sec);
  sec.appendChild(E('p',{'class':'hud'},'Acoustic instruments'));
  var row=E('div',{'class':'sr-syn',role:'group','aria-label':'Choose an acoustic family'}); sec.appendChild(row);
  var host=E('div'); sec.appendChild(host);
  var msg=E('p',{'class':'note',role:'status','aria-live':'polite'}); sec.appendChild(msg);
  var fams=(R.acoustic?R.acoustic():[]);
  function draw(){
    host.innerHTML='';
    var s=fams.filter(function(x){ return x.id===acPick; })[0]||fams[0]; if(!s) return;
    instrumentGrid(host,s.instruments.map(function(i){ return i.name; }),msg);
    row.querySelectorAll('button').forEach(function(x){ x.setAttribute('aria-pressed',String(x.getAttribute('data-ac')===s.id)); });
  }
  fams.forEach(function(s){ var x=B(s.name,{'data-ac':s.id,'aria-pressed':'false'}); x.addEventListener('click',function(){ acPick=s.id; draw(); }); row.appendChild(x); });
  draw();
  sec.appendChild(E('p',{'class':'note'},'Acoustic instruments are original synthesis: plucked and struck strings use a physical-string model computed in your browser, pianos use decaying partials, and winds and percussion use modelled tones and generated noise. No recordings or samples. The symphony orchestra is in the Orchestra tab.'));
}

/* ---------------- Symphony tab: parts + sheet music + MIDI + helper ---------------- */
var detailsOpen=false, selPart=null, noteLen=4, cursorStep=0, tool='add';
var CLEF_BOTTOM={ treble:{letter:2,oct:4}, alto:{letter:3,oct:3}, bass:{letter:4,oct:2}, percussion:{letter:2,oct:4} }; /* bottom staff line */
function dia(letter,oct){ return oct*7+letter; }
function renderSymphony(b,h){
  addCss(h.root);
  var S=R.score, sc=S.get();
  if(!selPart||!sc.parts.some(function(p){ return p.id===selPart; })) selPart=sc.parts[0]&&sc.parts[0].id;
  var sec=E('div',{'class':'sec'}); b.appendChild(sec);
  sec.appendChild(E('p',{'class':'hud'},'Symphony score — MIDI parts and sheet music'));
  var msg=E('p',{'class':'note',role:'status','aria-live':'polite'});

  /* parts */
  var prow=E('div',{'class':'sr-row'});
  var pl=E('label',{'class':'f'}); pl.appendChild(document.createTextNode('Part '));
  var psel=E('select',{'aria-label':'Symphony part','data-sr':'part'}); sc.parts.forEach(function(p,i){ psel.appendChild(E('option',{value:p.id},(i+1)+'. '+p.instrument.replace(/^Symphony /,'')+' ('+p.notes.length+')')); }); psel.value=selPart; pl.appendChild(psel); prow.appendChild(pl);
  var il=E('label',{'class':'f'}); il.appendChild(document.createTextNode('Instrument '));
  var isel=E('select',{'aria-label':'Instrument for this part','data-sr':'inst'});
  R.orchestra().forEach(function(s){ var og=E('optgroup',{label:s.name}); s.instruments.forEach(function(i){ og.appendChild(E('option',{value:i.name},i.name.replace(/^Symphony /,''))); }); isel.appendChild(og); });
  (R.acoustic?R.acoustic():[]).forEach(function(s){ var og=E('optgroup',{label:s.name}); s.instruments.forEach(function(i){ og.appendChild(E('option',{value:i.name},i.name.replace(/^Acoustic /,''))); }); isel.appendChild(og); });
  R.synths().forEach(function(s){ var og=E('optgroup',{label:s.name}); s.instruments.forEach(function(n){ og.appendChild(E('option',{value:n},n)); }); isel.appendChild(og); });
  var part=sc.parts.filter(function(p){ return p.id===selPart; })[0]; if(part) isel.value=part.instrument;
  il.appendChild(isel); prow.appendChild(il);
  var addP=B('Add part',{'data-sr':'addpart'}), delP=B('Remove part',{'data-sr':'delpart'}); prow.appendChild(addP); prow.appendChild(delP);
  sec.appendChild(prow);
  psel.addEventListener('change',function(){ selPart=psel.value; cursorStep=0; redraw(); });
  isel.addEventListener('change',function(){ S.setInstrument(selPart,isel.value); status(msg,'This part now plays '+isel.value+'.'); redraw(); });
  addP.addEventListener('click',function(){ selPart=S.addPart('Symphony Violin'); redraw(); });
  delP.addEventListener('click',function(){ if(S.get().parts.length<=1){ status(msg,'A score keeps at least one part.'); return; } S.removePart(selPart); selPart=null; redraw(); });

  /* transport + score settings */
  var trow=E('div',{'class':'sr-row'});
  var playB=B(S.playing()?'\u23F9 Stop score':'\u25B6 Play score',{'data-sr':'play'});
  playB.addEventListener('click',function(){ if(S.playing()) S.stop(); else S.play(false); redraw(); });
  trow.appendChild(playB);
  var bl=E('label',{'class':'f'}); bl.appendChild(document.createTextNode('Bars ')); var bin=E('input',{type:'number',min:'1',max:'128',value:String(sc.bars),'aria-label':'Number of bars','data-sr':'bars'}); bl.appendChild(bin); trow.appendChild(bl);
  bin.addEventListener('change',function(){ S.setBars(+bin.value); redraw(); });
  var ml=E('label',{'class':'f'}); ml.appendChild(document.createTextNode('Time ')); var msel=E('select',{'aria-label':'Time signature','data-sr':'meter'}); [['4','4'],['3','4'],['2','4'],['6','8'],['2','2']].forEach(function(m){ msel.appendChild(E('option',{value:m[0]+'/'+m[1]},m[0]+'/'+m[1])); }); msel.value=sc.beats+'/'+sc.beatUnit; ml.appendChild(msel); trow.appendChild(ml);
  msel.addEventListener('change',function(){ var v=msel.value.split('/'); S.setMeter(+v[0],+v[1]); redraw(); });
  sec.appendChild(trow);

  /* note entry tools */
  var erow=E('div',{'class':'sr-row',role:'group','aria-label':'Note entry'});
  var ll=E('label',{'class':'f'}); ll.appendChild(document.createTextNode('Length ')); var lsel=E('select',{'aria-label':'Note length','data-sr':'len'});
  S.values.forEach(function(v){ lsel.appendChild(E('option',{value:String(v.steps)},v.name+(v.dotted?' (dotted)':''))); }); lsel.value=String(noteLen); ll.appendChild(lsel); erow.appendChild(ll);
  lsel.addEventListener('change',function(){ noteLen=+lsel.value; S.setStepLength(noteLen); });
  var addT=B('Add notes',{'aria-pressed':String(tool==='add'),'data-sr':'tooladd'}), erT=B('Erase notes',{'aria-pressed':String(tool==='erase'),'data-sr':'toolerase'});
  addT.addEventListener('click',function(){ tool='add'; addT.setAttribute('aria-pressed','true'); erT.setAttribute('aria-pressed','false'); });
  erT.addEventListener('click',function(){ tool='erase'; erT.setAttribute('aria-pressed','true'); addT.setAttribute('aria-pressed','false'); });
  erow.appendChild(addT); erow.appendChild(erT);
  var recB=B(S.armedRecord()===selPart?'\u23FA Recording into this part: ON':'\u23FA Record playing into this part',{'aria-pressed':String(S.armedRecord()===selPart),'data-sr':'rec'});
  recB.addEventListener('click',function(){ var on=S.armedRecord()===selPart; S.armRecord(on?null:selPart); S.setStepLength(noteLen); status(msg,on?'Recording into the part is off.':'Recording is on: notes you play on the keyboard or MIDI go into this part at the cursor (or at the play position while the score plays).'); redraw(); });
  erow.appendChild(recB);
  sec.appendChild(erow);

  /* sheet music */
  var staff=E('div',{'class':'sr-staff'}); sec.appendChild(staff);
  sec.appendChild(msg);

  /* MIDI list editor for the same part (MIDI edits and sheet edits share the part) */
  var det=E('details'); det.addEventListener('toggle',function(){ detailsOpen=det.open; }); if(detailsOpen) det.open=true; det.appendChild(E('summary',{'class':'hud'},'MIDI notes in this part')); var list=E('div',{'data-sr':'notelist'}); det.appendChild(list); sec.appendChild(det);

  /* import / export */
  var xrow=E('div',{'class':'sr-row'});
  var exp=B('\u2B07 Export score as .MIDI',{'data-sr':'export'});
  exp.addEventListener('click',function(){ var u8=S.exportMidi(); var blob=new Blob([u8],{type:'audio/midi'}); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='spark-symphony.mid'; a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); },2000); status(msg,'The symphony score was saved as spark-symphony.mid.'); });
  var impL=E('label',{'class':'f'}); impL.appendChild(document.createTextNode('Import .MIDI ')); var imp=E('input',{type:'file',accept:'.mid,.midi,audio/midi','aria-label':'Import a MIDI file into the score','data-sr':'import'}); imp.style.minHeight='44px'; impL.appendChild(imp);
  imp.addEventListener('change',function(){ var f=imp.files&&imp.files[0]; if(!f) return; f.arrayBuffer().then(function(ab){ try{ var r=S.importMidi(ab); status(msg,'Imported '+r.notes+' notes from '+f.name+'.'); }catch(e){ status(msg,'That file could not be read as a MIDI file.'); } redraw(); }); });
  xrow.appendChild(exp); xrow.appendChild(impL); sec.appendChild(xrow);

  helperPanel(sec,msg);
  sec.appendChild(E('p',{'class':'note'},'Tap the staff to write a note at the cursor; tap a note head to remove it with Erase. Every change is written to the same MIDI part, so the sheet music, the MIDI note list and the exported .MIDI always agree. The score is saved on this device.'));

  function redraw(){ var sc=b.parentNode; var top=sc?sc.scrollTop:0; b.innerHTML=''; renderSymphony(b,h); if(sc) sc.scrollTop=top; var d=b.querySelector('details'); if(d&&detailsOpen) d.open=true; }
  drawStaff(staff,selPart,msg,function(){ redraw(); });
  drawList(list,selPart,function(){ redraw(); });
  b.__redraw=redraw;
}
function refresh(b){ }

function drawList(list,pid,redraw){
  var S=R.score, sc=S.get(), p=sc.parts.filter(function(x){ return x.id===pid; })[0]; list.innerHTML='';
  if(!p) return;
  if(!p.notes.length){ list.appendChild(E('p',{'class':'note'},'No notes yet.')); return; }
  var spb=S.stepsPerBar();
  p.notes.slice(0,200).forEach(function(n){
    var row=E('div',{'class':'sr-row','data-sr-note':n.step+':'+n.midi});
    var nm=(window.galaSparkSoundPro&&galaSparkSoundPro.noteName)?galaSparkSoundPro.noteName(n.midi):String(n.midi);
    row.appendChild(E('span',{'class':'read'},'Bar '+(Math.floor(n.step/spb)+1)+' · step '+(n.step%spb+1)+' · '+nm+' · '));
    var ls=E('select',{'aria-label':'Length of note '+nm+' at bar '+(Math.floor(n.step/spb)+1)}); S.values.forEach(function(v){ ls.appendChild(E('option',{value:String(v.steps)},v.name+(v.dotted?' dotted':''))); });
    if(!S.values.some(function(v){ return v.steps===n.len; })) ls.appendChild(E('option',{value:String(n.len)},n.len+' steps'));
    ls.value=String(n.len); ls.addEventListener('change',function(){ S.setNoteLength(pid,n.step,n.midi,+ls.value); redraw(); });
    var del=B('Delete',{'aria-label':'Delete note '+nm+' at bar '+(Math.floor(n.step/spb)+1)}); del.addEventListener('click',function(){ S.removeNote(pid,n.step,n.midi); redraw(); });
    row.appendChild(ls); row.appendChild(del); list.appendChild(row);
  });
}

/* original sheet-music rendering in SVG */
var SVGNS='http://www.w3.org/2000/svg';
function SV(tag,attrs,text){ var e=document.createElementNS(SVGNS,tag); if(attrs) Object.keys(attrs).forEach(function(k){ e.setAttribute(k,attrs[k]); }); if(text!=null) e.textContent=text; return e; }
var SHARP_POS={ treble:[8,5,9,6,3,7,4], bass:[6,3,7,4,1,5,2], alto:[7,4,8,5,2,6,3] };
var FLAT_POS={ treble:[4,7,3,6,2,5,1], bass:[2,5,1,4,0,3,-1], alto:[3,6,2,5,1,4,0] };
function drawStaff(host,pid,msg,redraw){
  var S=R.score, N=pid&&S.notation(pid); host.innerHTML='';
  if(!N){ return; }
  var SP=7, GAP=14, LEFT=14, BARS_PER_LINE=Math.max(1,Math.min(4,Math.floor(((host.clientWidth||640)-20)/230)));
  var ks=N.keySignature, nAcc=Math.abs(ks.fifths), clef=N.clef, cpos=CLEF_BOTTOM[clef]||CLEF_BOTTOM.treble;
  var headW=LEFT+ (clef==='percussion'?22:34) + nAcc*7 + 22;
  var lineW=Math.max(260,(host.clientWidth||640)-8), barW=(lineW-headW-8)/BARS_PER_LINE;
  var lines=Math.ceil(N.bars.length/BARS_PER_LINE), lineH=120, H=lines*lineH+10;
  var svg=SV('svg',{width:lineW,height:H,viewBox:'0 0 '+lineW+' '+H,role:'application',tabindex:'0','aria-label':'Sheet music for '+N.instrument+'. '+clef+' clef. Use arrow keys to move the cursor, Enter to add a note, Delete to erase.','data-sr':'sheet'});
  svg.style.minWidth=lineW+'px';
  var geo=[]; /* per bar: x0, yTop, stepW */
  function yOf(d,top){ var bottomD=dia(cpos.letter,cpos.oct); return top+4*GAP-(d-bottomD)*(GAP/2); }
  for(var li=0; li<lines; li++){
    var top=li*lineH+44;
    for(var k=0;k<5;k++) svg.appendChild(SV('line',{x1:LEFT,x2:lineW-6,y1:top+k*GAP,y2:top+k*GAP,stroke:'#1b1b1b','stroke-width':1}));
    svg.appendChild(SV('line',{x1:LEFT,x2:LEFT,y1:top,y2:top+4*GAP,stroke:'#1b1b1b','stroke-width':1.2}));
    /* clef */
    if(clef==='percussion'){ svg.appendChild(SV('rect',{x:LEFT+8,y:top+GAP,width:8,height:2*GAP,fill:'#1b1b1b'})); }
    else { var g=SV('text',{x:LEFT+6,y:clef==='treble'?top+4*GAP+8:clef==='bass'?top+GAP+12:top+2*GAP+15,'font-size':clef==='treble'?58:40,'font-family':'serif',fill:'#1b1b1b'},clef==='treble'?'\uD834\uDD1E':clef==='bass'?'\uD834\uDD22':'\uD834\uDD21'); svg.appendChild(g); }
    var x=LEFT+(clef==='percussion'?22:34);
    var posArr=ks.fifths>0?(SHARP_POS[clef]||SHARP_POS.treble):(FLAT_POS[clef]||FLAT_POS.treble);
    if(clef!=='percussion') for(var a=0;a<nAcc;a++){ var yy=top+4*GAP-posArr[a]*(GAP/2); svg.appendChild(SV('text',{x:x+a*7,y:yy+5,'font-size':18,'font-family':'serif',fill:'#1b1b1b'},ks.fifths>0?'\u266F':'\u266D')); }
    x+=nAcc*7+4;
    if(li===0||true){ svg.appendChild(SV('text',{x:x,y:top+GAP+5,'font-size':17,'font-weight':'bold','font-family':'serif',fill:'#1b1b1b'},String(N.beats))); svg.appendChild(SV('text',{x:x,y:top+3*GAP+5,'font-size':17,'font-weight':'bold','font-family':'serif',fill:'#1b1b1b'},String(N.beatUnit))); }
    for(var bi=0; bi<BARS_PER_LINE; bi++){
      var bIdx=li*BARS_PER_LINE+bi; if(bIdx>=N.bars.length) break;
      var x0=headW+bi*barW, x1=x0+barW;
      svg.appendChild(SV('line',{x1:x1,x2:x1,y1:top,y2:top+4*GAP,stroke:'#1b1b1b','stroke-width':bIdx===N.bars.length-1?3:1}));
      svg.appendChild(SV('text',{x:x0+2,y:top-8,'font-size':10,fill:'#555'},String(bIdx+1)));
      var bar=N.bars[bIdx], inner=barW-16, stepW=inner/N.stepsPerBar, barStart=bIdx*N.stepsPerBar;
      geo[bIdx]={ x0:x0+10, stepW:stepW, top:top, barStart:barStart };
      /* beat guides */
      bar.events.forEach(function(ev){
        var ex=x0+10+(ev.step-barStart)*stepW+4;
        if(ev.rest){ drawRest(svg,ex,top,ev); return; }
        var topY=1e9, botY=-1e9, xs=[];
        ev.notes.forEach(function(n){
          var sp=n.spelling, d=dia(sp.letter,sp.oct), y=yOf(d,top); topY=Math.min(topY,y); botY=Math.max(botY,y);
          /* ledger lines */
          var bottomD=dia(cpos.letter,cpos.oct);
          for(var L=bottomD-2; L>=d; L-=2){ var ly=yOf(L,top); svg.appendChild(SV('line',{x1:ex-9,x2:ex+9,y1:ly,y2:ly,stroke:'#1b1b1b'})); }
          for(var L2=bottomD+10; L2<=d; L2+=2){ var ly2=yOf(L2,top); svg.appendChild(SV('line',{x1:ex-9,x2:ex+9,y1:ly2,y2:ly2,stroke:'#1b1b1b'})); }
          var filled=!(ev.value==='whole'||ev.value==='half');
          var head=clef==='percussion'?null:SV('ellipse',{cx:ex,cy:y,rx:6,ry:4.4,fill:filled?'#1b1b1b':'#fff',stroke:'#1b1b1b','stroke-width':1.6,transform:'rotate(-18 '+ex+' '+y+')','data-step':ev.step,'data-midi':n.midi,'class':'sr-head'});
          if(clef==='percussion'){ head=SV('path',{d:'M'+(ex-5)+' '+(y-5)+'L'+(ex+5)+' '+(y+5)+'M'+(ex+5)+' '+(y-5)+'L'+(ex-5)+' '+(y+5),stroke:'#1b1b1b','stroke-width':2.2,'data-step':ev.step,'data-midi':n.midi,'class':'sr-head'}); }
          svg.appendChild(head);
          if(sp.acc&&clef!=='percussion') svg.appendChild(SV('text',{x:ex-17,y:y+5,'font-size':16,'font-family':'serif',fill:'#1b1b1b'},sp.show<0?'\u266D':'\u266F'));
        });
        if(ev.value!=='whole'){ var up=(topY+botY)/2>=top+2*GAP; var sx=up?ex+5.5:ex-5.5; var y1=up?botY:topY, y2=up?topY-26:botY+26; svg.appendChild(SV('line',{x1:sx,x2:sx,y1:y1,y2:y2,stroke:'#1b1b1b','stroke-width':1.4}));
          var flags=ev.value==='eighth'?1:ev.value==='16th'?2:0; for(var f=0;f<flags;f++){ svg.appendChild(SV('path',{d:up?'M'+sx+' '+(y2+f*6)+' q 9 5 6 15':'M'+sx+' '+(y2-f*6)+' q 9 -5 6 -15',stroke:'#1b1b1b','stroke-width':1.6,fill:'none'})); } }
        if(ev.dotted) svg.appendChild(SV('circle',{cx:ex+10,cy:botY-2,r:1.8,fill:'#1b1b1b'}));
      });
      /* cursor */
      if(cursorStep>=barStart&&cursorStep<barStart+N.stepsPerBar){ var cx=x0+10+(cursorStep-barStart)*stepW; svg.appendChild(SV('line',{x1:cx,x2:cx,y1:top-6,y2:top+4*GAP+8,stroke:'#0a7ea4','stroke-width':2,'stroke-dasharray':'4 3','data-sr':'cursor'})); }
    }
  }
  function pitchAt(y,top){ var bottomD=dia(cpos.letter,cpos.oct); var d=Math.round(bottomD+(top+4*GAP-y)/(GAP/2)); return d; }
  function diaToMidi(d,fifths){
    var L=((d%7)+7)%7, oct=Math.floor(d/7), m=(oct+1)*12+LO[L];
    var acc=0; if(fifths>0){ if(SHARP_ORDER.indexOf(L)>=0&&SHARP_ORDER.indexOf(L)<fifths) acc=1; } else if(fifths<0){ if(FLAT_ORDER.indexOf(L)>=0&&FLAT_ORDER.indexOf(L)<-fifths) acc=-1; }
    return m+acc;
  }
  svg.addEventListener('click',function(e){
    var r=svg.getBoundingClientRect(), x=e.clientX-r.left, y=e.clientY-r.top;
    var tgt=e.target, hit=tgt&&tgt.getAttribute&&tgt.getAttribute('data-step')!=null?tgt:null;
    if(hit){ var hs=+hit.getAttribute('data-step'), hm=+hit.getAttribute('data-midi'); if(tool==='erase'){ S.removeNote(pid,hs,hm); status(msg,'Note removed.'); } else { cursorStep=hs; S.hearNote(pid,hm); } redraw(); return; }
    for(var i=0;i<geo.length;i++){ var g=geo[i]; if(!g) continue; if(x>=g.x0-8&&x<g.x0-8+g.stepW*N.stepsPerBar+16&&y>=g.top-34&&y<=g.top+4*GAP+34){
      var step=g.barStart+Math.max(0,Math.min(N.stepsPerBar-1,Math.floor((x-g.x0)/g.stepW)));
      /* snap to the chosen length grid when it divides a beat */
      if(noteLen<=4) step=g.barStart+Math.floor((step-g.barStart)/1);
      var d=pitchAt(y,g.top), midi=clef==='percussion'?60:diaToMidi(d,ks.fifths);
      if(tool==='erase'){ cursorStep=step; redraw(); return; }
      if(S.addNote(pid,step,midi,noteLen)){ S.hearNote(pid,midi); cursorStep=Math.min(S.totalSteps()-1,step+noteLen); status(msg,'Added a note at bar '+(i+1)+'.'); }
      redraw(); return; } }
  });
  svg.addEventListener('keydown',function(e){
    var k=e.key, handled=true;
    if(k==='ArrowRight') cursorStep=Math.min(S.totalSteps()-1,cursorStep+Math.min(noteLen,4));
    else if(k==='ArrowLeft') cursorStep=Math.max(0,cursorStep-Math.min(noteLen,4));
    else if(k==='Delete'||k==='Backspace'){ S.removeNote(pid,cursorStep,null); }
    else handled=false;
    if(handled){ e.preventDefault(); redraw(); var s2=host.querySelector('svg'); if(s2) s2.focus(); }
  });
  host.appendChild(svg);
}
var LO=[0,2,4,5,7,9,11], SHARP_ORDER=[3,0,4,1,5,2,6], FLAT_ORDER=[6,2,5,1,4,0,3];
var GAP=14;
function drawRest(svg,x,top,ev){
  var mid=top+2*GAP;
  if(ev.value==='whole') svg.appendChild(SV('rect',{x:x-5,y:top+GAP,width:11,height:GAP/2,fill:'#1b1b1b'}));
  else if(ev.value==='half') svg.appendChild(SV('rect',{x:x-5,y:top+2*GAP-GAP/2,width:11,height:GAP/2,fill:'#1b1b1b'}));
  else if(ev.value==='quarter') svg.appendChild(SV('path',{d:'M'+(x-3)+' '+(top+GAP-2)+' l 6 8 l -5 7 l 6 8 l -4 6',stroke:'#1b1b1b','stroke-width':2,fill:'none'}));
  else { var fl=ev.value==='16th'?2:1; svg.appendChild(SV('line',{x1:x+3,x2:x-2,y1:mid-9,y2:mid+10,stroke:'#1b1b1b','stroke-width':1.6})); for(var i=0;i<fl;i++){ svg.appendChild(SV('circle',{cx:x+1,cy:mid-7+i*7,r:2.4,fill:'#1b1b1b'})); svg.appendChild(SV('path',{d:'M'+(x+1)+' '+(mid-7+i*7)+' q -5 1 -6 5',stroke:'#1b1b1b',fill:'none'})); } }
  if(ev.dotted) svg.appendChild(SV('circle',{cx:x+9,cy:mid-3,r:1.8,fill:'#1b1b1b'}));
}

/* ---------------- optional helper (local, rule-based; off by default) ---------------- */
function helperPanel(sec,msg){
  var S=R.score, box=E('div',{'class':'sr-help','data-sr':'helper'}); sec.appendChild(box);
  var on=S.helper.enabled();
  var t=B(on?'Helper: ON (turn off)':'Helper: OFF (turn on)',{'aria-pressed':String(on),'data-sr':'helperToggle'});
  box.appendChild(E('p',{'class':'hud'},'Instrument-playing helper (optional)'));
  box.appendChild(t);
  t.addEventListener('click',function(){ S.helper.enable(!S.helper.enabled()); var tab=box.parentNode.parentNode; var sc2=tab.parentNode, t2=sc2?sc2.scrollTop:0; tab.innerHTML=''; renderSymphony(tab,{root:tab.getRootNode()}); if(sc2) sc2.scrollTop=t2; });
  if(!on){ box.appendChild(E('p',{'class':'note'},'Off. Turn it on to get suggested MIDI parts. It runs only in this browser and never sends your music anywhere.')); return; }
  var row=E('div',{'class':'sr-row'});
  var sl=E('label',{'class':'f'}); sl.appendChild(document.createTextNode('Style ')); var ss=E('select',{'aria-label':'Helper style','data-sr':'helperStyle'});
  S.helper.styles().forEach(function(s){ ss.appendChild(E('option',{value:s.id},s.name)); }); sl.appendChild(ss); row.appendChild(sl);
  var sug=B('Suggest a part',{'data-sr':'suggest'}); row.appendChild(sug); box.appendChild(row);
  var info=E('p',{'class':'note','data-sr':'proposal',role:'status'}); box.appendChild(info);
  var prow=E('div',{'class':'sr-row'});
  var prev=B('\u25B6 Preview suggestion',{'data-sr':'prevSug'}), keep=B('Keep',{'data-sr':'keep'}), disc=B('Discard',{'data-sr':'discard'}), undo=B('Undo kept suggestion',{'data-sr':'undo'});
  [prev,keep,disc,undo].forEach(function(x){ prow.appendChild(x); }); box.appendChild(prow);
  var pr=S.helper.proposal();
  info.textContent=pr?('Suggestion for '+pr.instrument.replace(/^Symphony /,'')+': '+pr.notes.length+' notes, '+pr.styleName+', in '+pr.keyLabel+'. Preview it, then Keep or Discard.'):'No suggestion waiting.';
  [prev,keep,disc].forEach(function(x){ x.disabled=!pr; });
  undo.disabled=!S.helper.canUndo();
  sug.addEventListener('click',function(){ var p=S.helper.suggest(selPart,{style:ss.value}); var tab=box.parentNode.parentNode; var sc2=tab.parentNode, t2=sc2?sc2.scrollTop:0; tab.innerHTML=''; renderSymphony(tab,{root:tab.getRootNode()}); if(sc2) sc2.scrollTop=t2; });
  prev.addEventListener('click',function(){ S.helper.preview(); });
  keep.addEventListener('click',function(){ S.helper.keep(); var tab=box.parentNode.parentNode; var sc2=tab.parentNode, t2=sc2?sc2.scrollTop:0; tab.innerHTML=''; renderSymphony(tab,{root:tab.getRootNode()}); if(sc2) sc2.scrollTop=t2; });
  disc.addEventListener('click',function(){ S.helper.discard(); var tab=box.parentNode.parentNode; var sc2=tab.parentNode, t2=sc2?sc2.scrollTop:0; tab.innerHTML=''; renderSymphony(tab,{root:tab.getRootNode()}); if(sc2) sc2.scrollTop=t2; });
  undo.addEventListener('click',function(){ S.helper.undo(); var tab=box.parentNode.parentNode; var sc2=tab.parentNode, t2=sc2?sc2.scrollTop:0; tab.innerHTML=''; renderSymphony(tab,{root:tab.getRootNode()}); if(sc2) sc2.scrollTop=t2; });
  box.appendChild(E('p',{'class':'note'},'This helper is a local, rule-based arranger: it reads the song\u2019s key, chord progression and tempo inside Spark and writes notes that fit the chosen instrument\u2019s range. It is not a remote AI model, and nothing leaves this device. A kept suggestion can be edited in the sheet music or the MIDI note list, and undone.'));
}

LAB.addTab('synths','Synths',renderSynths);
LAB.addTab('orchestra','Orchestra',renderOrchestra);
LAB.addTab('acoustic','Acoustic',renderAcoustic);
LAB.addTab('symphony','Symphony',renderSymphony);
UI.open=function(tab){ return LAB.open(tab||'synths'); };
})();
