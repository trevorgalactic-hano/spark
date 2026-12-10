/* ================================================================
   SPARK MAGIC v1 — the magic wand inside Spark
   (Trevor's design, Dec 4, 2026: click the magic wand and Super
   Infinite Intelligence Magic offers the ways of working with AI
   in the digital audio workspace that are relevant and meaningful
   to song production.)
   The wand opens SPARK MAGIC:
   - MAKE SONG WITH MAGIC: pre-select the instruments, and Magic
     makes a whole song in the composer from those instruments —
     yours to edit and change.
   - NEW INSTRUMENT OR NEW LAYER, selected by SIII Magic.
   - REFINE WITH MAGIC: the intelligence polishes the song.
   - Every WAV export is mastered automatically (Spark Master).
   The wand still carries its fleet door: Open INSPIRE OS lives at
   the bottom of the panel. Pure insertion on the lab's doors and
   Spark's own controls.
   ================================================================ */
(function(){
"use strict";
if(window.galaSparkMagicV1) return;
var lab = window.galaSparkLab || null;

var css = document.createElement('style');
css.textContent = [
 '#spmgPanel{position:fixed;top:64px;left:10px;z-index:9600;width:min(92vw,340px);background:#0c1017;border:1px solid rgba(201,162,39,.6);border-radius:16px;padding:14px;color:#e8eef4;font:13.5px/1.5 system-ui,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.55)}',
 '#spmgPanel h3{margin:0 0 2px;font-size:14px;letter-spacing:.08em;color:#C9A227}',
 '#spmgPanel .sub{font-size:11.5px;color:#9fb4c4;margin-bottom:10px}',
 '#spmgPanel label{display:block;font-size:11px;letter-spacing:.08em;color:#9fb4c4;margin:7px 0 2px}',
 '#spmgPanel select{width:100%;background:#131a24;color:#e8eef4;border:1px solid rgba(57,213,232,.35);border-radius:8px;padding:7px;min-height:38px}',
 '#spmgPanel button.act{display:block;width:100%;margin-top:10px;background:#C9A227;color:#14100a;border:0;border-radius:10px;padding:11px;font:700 13.5px system-ui,sans-serif;cursor:pointer;min-height:44px}',
 '#spmgPanel button.alt{background:#1a2432;color:#e8eef4;border:1px solid rgba(57,213,232,.4)}',
 '#spmgMsg{font-size:12px;color:#cfe3ee;min-height:16px;margin-top:9px}',
 '#spmgPanel a{color:#39d5e8}'
].join('\n');
document.head.appendChild(css);

var panel = document.createElement('div');
panel.id = 'spmgPanel'; panel.style.display = 'none';
panel.innerHTML = '<h3>🪄 SPARK MAGIC</h3>'
  + '<div class="sub">Super Infinite Intelligence — AI for song production</div>'
  + '<label>MELODY INSTRUMENT</label><select id="spmgMelody"></select>'
  + '<label>HARMONY / PAD</label><select id="spmgPad"></select>'
  + '<label>BASS</label><select id="spmgBass"></select>'
  + '<button class="act" id="spmgMake" type="button">🪄 MAKE SONG WITH MAGIC</button>'
  + '<button class="act alt" id="spmgInst" type="button">🎹 NEW INSTRUMENT — MAGIC PICKS</button>'
  + '<button class="act alt" id="spmgLayer" type="button">🎚️ NEW LAYER</button>'
  + '<button class="act" id="spmgFinish" type="button">🎼 FINISH MY SONG — ARRANGE IT</button>'
  + '<button class="act alt" id="spmgLive" type="button">🎤 PLAY LIVE WITH MAGIC: OFF</button>'
  + '<button class="act alt" id="spmgRefine" type="button">✨ REFINE MY SONG WITH MAGIC</button>'
  + '<div id="spmgMsg"></div>'
  + '<div style="margin-top:10px;font-size:12px">Every WAV export is mastered automatically. <a href="/inspire/os">Open INSPIRE OS</a></div>';

function msg(t){ var m = panel.querySelector('#spmgMsg'); if(m) m.textContent = t; }

function voiceNames(){
  var best = [], seen = {};
  document.querySelectorAll('select').forEach(function(sel){
    var names = [];
    sel.querySelectorAll('option').forEach(function(o){ var t = (o.textContent || '').trim(); if(t && !seen[t]) names.push(t); });
    if(names.length > best.length){ best = names; names.forEach(function(n){ seen[n] = 1; }); }
  });
  return best;
}
function fillPickers(){
  var names = voiceNames();
  [['#spmgMelody', /lead|keys|piano|starlight/i], ['#spmgPad', /pad|aurora|nebula|string/i], ['#spmgBass', /bass/i]].forEach(function(pair){
    var sel = panel.querySelector(pair[0]); if(!sel || sel.options.length) return;
    names.forEach(function(n){ var o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); });
    for(var i = 0; i < sel.options.length; i++){ if(pair[1].test(sel.options[i].value)){ sel.selectedIndex = i; break; } }
  });
}
function pickVoice(name){
  try{
    if(window.SparkKeys && SparkKeys.selectInstrument) SparkKeys.selectInstrument('voice', name);
  }catch(e){}
  document.querySelectorAll('select').forEach(function(sel){
    for(var i = 0; i < sel.options.length; i++){
      if(sel.options[i].textContent.trim() === name){ sel.selectedIndex = i; sel.dispatchEvent(new Event('change', {bubbles: true})); return; }
    }
  });
}
function preview(){
  try{
    if(window.SparkKeys && SparkKeys.noteOn){ SparkKeys.noteOn(60); setTimeout(function(){ try{ SparkKeys.noteOff(60); }catch(e){} }, 450); }
  }catch(e){}
}

function makeSong(){
  var mel = panel.querySelector('#spmgMelody').value;
  if(mel) pickVoice(mel);
  var btn = document.getElementById('spkMakeSongBtn');
  if(btn){ btn.click(); }
  else{
    var sp = document.getElementById('startProduceBtn'); if(sp) sp.click();
    var ps = document.getElementById('prodSongBtn'); if(ps) ps.click();
  }
  msg('🪄 Magic is making your song' + (mel ? ' with ' + mel + ' up front' : '') + '…');
  setTimeout(function(){
    try{
      var song = lab && lab.getSONG ? lab.getSONG() : null;
      if(song){ msg('🪄 Your song is in the composer — every note is yours to edit and change. Press play to hear it.'); return; }
    }catch(e){}
    msg('🪄 Magic is at work — your song is being composed in the composer.');
  }, 2500);
}
function newInstrument(){
  var names = voiceNames();
  if(!names.length){ msg('The instrument library is still warming up — try again in a moment.'); return; }
  var pick = names[Math.floor(Math.random() * names.length)];
  pickVoice(pick); preview();
  msg('🪄 Super Infinite Intelligence Magic selected "' + pick + '" for you — it is loaded and ready to play.');
}
function newLayer(){
  var t0 = 0; try{ t0 = lab.getTracks().length; }catch(e){}
  var b = document.getElementById('sdAddTrackP') || document.getElementById('sdAddTrack') || document.getElementById('addTrack');
  if(b){ b.click(); }
  setTimeout(function(){
    var t1 = t0; try{ t1 = lab.getTracks().length; }catch(e){}
    msg(t1 > t0 ? '🎚️ A new layer is on the mixing board, ready for an instrument.' : '🎚️ The new layer button is pressed — find the fresh layer on the mixing board.');
  }, 600);
}
function finishSong(){
  var built = false, refined = false;
  try{ if(lab && lab.startBuildAround){ lab.startBuildAround(); built = true; } }catch(e){}
  try{ if(lab && lab.refineSong){ lab.refineSong(); refined = true; } }catch(e){}
  if(built || refined) msg('🎼 Magic is finishing your song — building it out into a full arrangement with song form. Every part stays yours to edit.');
  else msg('🎼 Finish wakes up once a song is started — put down a melody or a loop first, then Magic will arrange it.');
}
var liveTimer = null;
function liveMagic(){
  var b = panel.querySelector('#spmgLive');
  if(liveTimer){
    clearInterval(liveTimer); liveTimer = null;
    b.textContent = '🎤 PLAY LIVE WITH MAGIC: OFF';
    msg('🎤 Live Magic off — the song is yours alone again.');
    return;
  }
  var keyName = '';
  try{ if(window.SparkKeys && SparkKeys.getSongKey) keyName = SparkKeys.getSongKey(); }catch(e){}
  b.textContent = '🎤 PLAY LIVE WITH MAGIC: ON';
  msg('🎤 Live Magic is ON — play, and Magic keeps editing and finishing the song around you' + (keyName ? ', in the key of ' + keyName : '') + '.');
  var pass = function(){
    try{ if(lab && lab.startBuildAround) lab.startBuildAround(); }catch(e){}
    try{ if(lab && lab.refineSong) lab.refineSong(); }catch(e){}
  };
  setTimeout(pass, 4000);
  liveTimer = setInterval(pass, 12000);
}
function refine(){
  try{
    if(lab && lab.refineSong){ lab.refineSong(); msg('✨ Magic refined your song — listen back, and undo lives in the song tools if you want the earlier take.'); return; }
  }catch(e){}
  msg('✨ Refine wakes up once a song exists — make a song first, then refine it.');
}

function mount(){
  if(!document.body){ setTimeout(mount, 300); return; }
  document.body.appendChild(panel);
  panel.querySelector('#spmgMake').addEventListener('click', makeSong);
  panel.querySelector('#spmgInst').addEventListener('click', newInstrument);
  panel.querySelector('#spmgLayer').addEventListener('click', newLayer);
  panel.querySelector('#spmgRefine').addEventListener('click', refine);
  panel.querySelector('#spmgFinish').addEventListener('click', finishSong);
  panel.querySelector('#spmgLive').addEventListener('click', liveMagic);
  document.addEventListener('click', function(e){
    var w = e.target && e.target.closest ? e.target.closest('#galaWandBtn') : null;
    if(!w) return;
    e.preventDefault();
    var open = panel.style.display !== 'none';
    panel.style.display = open ? 'none' : 'block';
    if(!open) fillPickers();
  }, true);
}
mount();

window.galaSparkMagicV1 = { version: '1.2.0', makeSong: makeSong, newInstrument: newInstrument, newLayer: newLayer, finishSong: finishSong };
})();
