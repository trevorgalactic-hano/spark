/* ================================================================
   SPARK IMPORT v1 — bring files into the arrangement
   (Trevor's order, Dec 4, 2026: take a file from the drive, the
   cloud, or the Files app and put it into the program arrangement
   — audio or MIDI.)
   One IMPORT door: pick files with the system picker (which is
   where Drive, iCloud and Files live on the device) or drag and
   drop them anywhere on Spark.
   - .mid / .midi  -> the lab's MIDI loader; its tracks land in the
     MIDI panel with RECORD INTO THIS LAYER buttons.
   - audio (wav, mp3, m4a, webm, ogg...) -> decoded and placed in
     the mixer as an audio layer, exactly the way a recorded take
     lands: same layer shape, same EQ/FX doors, saved with takes.
   - .jam -> handed to Spark's own jam loader.
   Pure insertion on the lab's published doors.
   ================================================================ */
(function(){
"use strict";
if(window.galaSparkImportV1) return;
var lab = window.galaSparkLab || null;

var css = document.createElement('style');
css.textContent = [
 '#spimpBtn{position:fixed;left:50%;transform:translateX(6px);bottom:44px;z-index:9400;background:#0c1017;color:#39d5e8;border:1px solid rgba(57,213,232,.55);border-radius:999px;padding:8px 14px;font:600 12.5px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.45)}',
 '#spioBtn{transform:translateX(calc(-100% - 6px)) !important}',
 '#spimpToast{position:fixed;left:50%;transform:translateX(-50%);bottom:132px;z-index:9401;background:#0c1017;border:1px solid rgba(201,162,39,.5);color:#e8eef4;border-radius:10px;padding:8px 12px;font:12.5px system-ui,sans-serif;max-width:min(92vw,520px);display:none;box-shadow:0 8px 24px rgba(0,0,0,.5)}',
 '#spimpDrop{position:fixed;inset:0;z-index:9900;background:rgba(6,10,16,.82);color:#C9A227;display:none;align-items:center;justify-content:center;font:700 22px system-ui,sans-serif;letter-spacing:.06em;border:3px dashed rgba(201,162,39,.7)}'
].join('\n');
document.head.appendChild(css);

var btn = document.createElement('button');
btn.id = 'spimpBtn'; btn.type = 'button'; btn.textContent = '📥 IMPORT FILE';
var toast = document.createElement('div'); toast.id = 'spimpToast';
var drop = document.createElement('div'); drop.id = 'spimpDrop'; drop.textContent = '📥 DROP TO ADD TO THE ARRANGEMENT';
var input = document.createElement('input');
input.type = 'file'; input.accept = '.mid,.midi,audio/*,.jam'; input.multiple = true; input.hidden = true;

function say(t){ toast.textContent = t; toast.style.display = 'block'; clearTimeout(say._t); say._t = setTimeout(function(){ toast.style.display = 'none'; }, 6000); }

function ctx(){ var a = lab && lab.ac; if(typeof a === 'function') a = a(); return a; }

async function handleFile(file){
  if(!file) return;
  var name = file.name || 'file';
  try{
    if(/\.jam$/i.test(name)){
      var jam = document.getElementById('spJamFile');
      if(jam && window.DataTransfer){
        var dt = new DataTransfer(); dt.items.add(file); jam.files = dt.files;
        jam.dispatchEvent(new Event('change', {bubbles: true}));
        say('🎹 "' + name + '" handed to the Jam loader.');
      } else say('Open the Jam panel to load "' + name + '".');
      return;
    }
    if(/\.midi?$/i.test(name) || file.type === 'audio/midi'){
      var ab = await file.arrayBuffer();
      /* INTEGRATION Dec 10: only say "loaded" when the engine accepted the file */
      if(lab.loadMidiBuffer(ab, name) === false){ say('"' + name + '" could not be read as MIDI — nothing was changed.'); return; }
      say('🎹 MIDI "' + name + '" loaded — its tracks are in the MIDI panel, each with a RECORD INTO THIS LAYER button.');
      return;
    }
    if((file.type && file.type.indexOf('audio/') === 0) || /\.(wav|mp3|m4a|aac|ogg|webm|flac)$/i.test(name)){
      var ab2 = await file.arrayBuffer();
      var c = ctx(); if(!c) throw new Error('no audio context');
      var buf = await c.decodeAudioData(ab2);
      var L = { name: '🎧 ' + name.replace(/\.[^.]+$/, ''), kind: 'inst', buffer: buf, vol: 0.9, mute: false, solo: false, ts: 0, te: buf.duration };
      try{ lab.eqOf(L); lab.fxOf(L); }catch(e){}
      lab.getAudioLayers().push(L);
      try{ lab.persistTakes(); }catch(e){}
      try{ lab.refreshSongWindow(); }catch(e){}
      say('🎧 "' + name + '" is in the mixer as an audio layer — press play and it loops with your song.');
      return;
    }
    say('Spark can arrange audio files, .mid files and .jam files — "' + name + '" is none of those.');
  }catch(e){
    say('"' + name + '" could not be brought in — the file may be a format Spark cannot read yet.');
  }
}

function mount(){
  if(!document.body){ setTimeout(mount, 300); return; }
  document.body.appendChild(btn); document.body.appendChild(toast);
  document.body.appendChild(drop); document.body.appendChild(input);
  btn.addEventListener('click', function(){ input.click(); });
  input.addEventListener('change', function(){
    Array.prototype.forEach.call(input.files, handleFile);
    input.value = '';
  });
  var depth = 0;
  window.addEventListener('dragenter', function(e){ e.preventDefault(); depth++; drop.style.display = 'flex'; });
  window.addEventListener('dragleave', function(e){ depth--; if(depth <= 0){ depth = 0; drop.style.display = 'none'; } });
  window.addEventListener('dragover', function(e){ e.preventDefault(); });
  window.addEventListener('drop', function(e){
    e.preventDefault(); depth = 0; drop.style.display = 'none';
    if(e.dataTransfer) Array.prototype.forEach.call(e.dataTransfer.files, handleFile);
  });
}
mount();

window.galaSparkImportV1 = { version: '1.0.0', handleFile: handleFile };
})();
