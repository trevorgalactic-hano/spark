/* ===== GALA RADIO EVERYWHERE v3.1 — ONE RADIO, TUNED BY PAGE =====
   Trevor's orders: Nov 30, 2026 — "Play the radio during galactic
   go and any page on website"; and Nov 30, 2026, ~10:43 — "The
   radio should be in the gear on the website in the bottom left
   corner" → refined by Trevor himself: "Or a radio 📻 in the
   bottom left corner" + "With option to play radio." One shared
   script gives every page that loads it the same radio: GST
   Radio, playing beside whatever the visitor is doing.

   THE NEW FACE (v3.0, Trevor, Dec 1, 2026): "I liked it when the
   radio was across the bottom of the screen can you rebuild to
   that!" — the radio's resting face is now a slim BAR across the
   bottom of the screen: 📻 + the station name + the current
   segment + play/pause + skip, always standing, ready to tap.
   The ✕ on the bar folds it away to the v2 face — the small
   round 📻 button in the bottom-left — and tapping that button
   stands the bar back up. Everything underneath is v1.0/v2.0
   unchanged: the same source, the same state key, the same
   window.GalaRadio API (Galactic Go's gear-desk panel and
   match-start radio drive it), the same element ids —
   #galaRadioChip is now the bar itself (it was the opened
   card), #galaRadioMini is still the 📻 button — so the game
   page's hide rules still cover this face whole.

   THE SOURCE, FOUND NOT INVENTED: the station is GST Radio's
   on-air loop — /gst/loop.json, the manifest the nightly GST
   Radio system deploys in this same repo (53 segments, 163.9
   minutes, talks and songs closing on a song). The module reads
   that loop and plays its segment files in order, wrapping at
   the end, exactly like the station page at /gst-radio does.
   Segment srcs resolve against the loop's own location. There
   is NO live stream URL and this module never invents one: if
   the loop cannot be read, the bar says so honestly — "GST
   Radio returns soon" — and stays silent. This module carries
   NO station toggle of its own: the one real station is GST
   Radio, and the bar says so. (The per-page .mini-player bars
   carry their own station switch; that is their face, not this
   module's — see PLACEMENT.)

   (Galactic Go's GG36 radio is a different, smaller thing: it
   hard-codes three of Trevor's catalog song files from /radio/
   in the game page. This module prefers the GST on-air loop,
   which is the station's real, nightly-renewed program.)

   THE RULES, IN PLAIN WORDS:
   - STARTS PAUSED, ALWAYS. Browsers forbid autoplay with sound,
     and this module never tries: no play() call happens until
     the visitor taps. The bar standing open is not a tap to
     play — the ▶ on the bar is the radio's start.
   - ONE SHARED MEMORY. Playback state lives in the local-only
     key galaRadioStateV1 { idx, offset, savedAt, wasPlaying,
     loopDate }. While playing, the position is saved as the
     segment plays; on the next page the bar offers
     "▶ Resume GST Radio" from where it left off — if it was
     playing when the visitor moved on, the position estimate
     walks forward through the segment durations by the elapsed
     wall time, the honest best a static site can do. Sound
     itself still never resumes without a tap.
   - ONE RADIO, ONCE. If the card or window.GalaRadio already
     stands on the page, the module stands down — a page can
     load the script twice and still get exactly one radio.
   - PLACEMENT: the bar is fixed, full width, 58px slim at
     bottom:0, z-index 9980 — and NEVER on top of Fairy. While
     the bar stands it carries the fleet's own .mini-player
     class, so the site's standing stack-lift rules
     (body:has(.mini-player)…, Trevor, Nov 28, 2026) raise the
     whole left-edge stack above it: the Fairy launcher
     (#galaChatWidget, placement law: left) rests at bottom:74px
     above the bar, and the spiral door seats itself above her
     by its own stack logic. While the bar stands, the module
     also adds the bar's height to the page body's bottom
     padding (and takes it back when the bar folds), so page
     footers and bottom controls are never covered. Folded, the
     📻 button rests at left:14px, bottom:80px — its v2 seat, a
     clear 12px above Fairy's resting top edge. The Fairy
     Messenger panel slides over the right edge at z 9995+,
     above this radio's 9980, covering it while it is open
     rather than fighting it.
   - A PAGE'S OWN BAR WINS ITS STRIP. 124 pages carry their own
     baked-in .mini-player bottom bar (Trevor Galactic Radio,
     with its own station switch). On those pages this module's
     face stands down entirely — bar and button both stay
     hidden, no padding is added (the page already carries its
     own) — so a page never wears two radios in the same strip
     and the page's own bottom controls are never covered. The
     module itself (audio, state, window.GalaRadio) still loads
     and works exactly as on every other page.
   - FAILS SILENT. A failed fetch, blocked storage, or a dead
     segment never breaks the page around it: the radio degrades
     to its honest "returns soon" state and the page stands.

   v3.1 — STATION TUNING BY PAGE (Trevor, Dec 2, 2026): "Have the
   radio open to Trevor Galactic Radio on the main page, and
   sports talk radio on the casino or sports book page." The
   casino & sports book pages carry their own .mini-player bars,
   whose opening station is tuned in those pages themselves; this
   module's part of the tuning is the MAIN PAGE: on the homepage
   (path '/', '/index', '/index.html') — and only there — the bar
   tunes to Trevor Galactic Radio, reading the catalog loop at
   /radio/tgr-loop.json (the same rotation the fleet mini-player
   opens with: Space Cadet first, every album introduced by
   Isabella, all 82 songs). Everywhere else this module stands,
   the station remains GST Radio and /gst/loop.json, unchanged.
   Still starts paused, always: the tuning chooses the station,
   the visitor's tap still starts the sound. The saved-position
   memory keeps the two stations apart on its own — each loop
   manifest carries its own date stamp ('tgr-catalog-1' for the
   catalog loop, the nightly date for GST), and a saved position
   is only offered when the stamps match. */
(function(){
  'use strict';
  if(window.GalaRadio || document.getElementById('galaRadioChip')) return;

  var VERSION='3.1';
  /* Station tuning by page (Trevor, Dec 2, 2026): the main page
     opens on Trevor Galactic Radio; every other page this module
     stands on keeps GST Radio. See the v3.1 note above. */
  var HOME_PAGE=false;
  try{ var PTH=window.location.pathname||''; HOME_PAGE=(PTH==='/'||PTH==='/index'||PTH==='/index.html'); }catch(e){}
  var LOOP_URL=HOME_PAGE ? '/radio/tgr-loop.json' : '/gst/loop.json';
  var STORE_KEY='galaRadioStateV1';
  var DEFAULT_VOLUME=0.8;
  var BAR_H=58;            /* the bar's fixed height, px — the
                              body-padding compensation rides it */

  var station=HOME_PAGE ? 'Trevor Galactic Radio' : 'GST Radio';
  var tracks=[];           /* [{ src, title, block, duration }] */
  var idx=0;
  var playing=false;
  var ready=false;
  var failed=false;
  var dismissed=false;     /* the bar is the radio's resting face
                              now: it stands unless the visitor
                              folds it to the 📻 button */
  var pageBar=false;       /* the page carries its own .mini-player
                              bottom bar → this face stands down */
  var resumeOffset=0;      /* seconds into idx to seek to on first play */
  var resumeMode=false;    /* a saved position is being offered */
  var started=false;       /* sound has actually started on this page:
                              before that, the position IS resumeOffset —
                              the untouched audio element still reads 0 */

  var audio=document.createElement('audio');
  audio.preload='none';
  try{ audio.volume=DEFAULT_VOLUME; }catch(e){}

  /* ---------- storage (fails silent) ---------- */
  function readState(){
    try{
      var raw=window.localStorage.getItem(STORE_KEY);
      if(!raw) return null;
      var s=JSON.parse(raw);
      if(!s || typeof s.idx!=='number') return null;
      return s;
    }catch(e){ return null; }
  }
  function writeState(){
    try{
      var s={ idx:idx,
              offset:started ? (isFinite(audio.currentTime) ? Math.floor(audio.currentTime) : 0) : resumeOffset,
              savedAt:Date.now(),
              wasPlaying:playing,
              loopDate:loopDate };
      window.localStorage.setItem(STORE_KEY, JSON.stringify(s));
    }catch(e){}
  }
  var loopDate='';

  /* Walk a saved position forward by elapsed wall time, through
     the real segment durations, wrapping the loop. */
  function estimatePosition(saved){
    var pos={ idx:saved.idx, offset:saved.offset||0 };
    if(!tracks.length) return pos;
    pos.idx=((pos.idx%tracks.length)+tracks.length)%tracks.length;
    if(!saved.wasPlaying || !saved.savedAt) return pos;
    var elapsed=(Date.now()-saved.savedAt)/1000;
    if(!(elapsed>0)) return pos;
    var total=0, i;
    for(i=0;i<tracks.length;i++) total+=(tracks[i].duration||0);
    if(total>0) elapsed=elapsed%total;
    var guard=tracks.length*2+2;
    while(elapsed>0 && guard-->0){
      var dur=tracks[pos.idx].duration||0;
      var remain=dur-pos.offset;
      if(remain<=0){ pos.idx=(pos.idx+1)%tracks.length; pos.offset=0; continue; }
      if(elapsed<remain){ pos.offset+=elapsed; elapsed=0; }
      else{ elapsed-=remain; pos.idx=(pos.idx+1)%tracks.length; pos.offset=0; }
    }
    return pos;
  }

  /* ---------- the face: the bottom bar + the 📻 button ---------- */
  var style=document.createElement('style');
  style.id='galaRadioStyle';
  style.textContent=
    '#galaRadioChip{position:fixed;left:0;right:0;bottom:0;z-index:9980;height:'+BAR_H+'px;box-sizing:border-box;'+
    'background:linear-gradient(165deg,#10131c,#07080d 78%);border-top:2px solid #C9A227;'+
    'color:#f3ead8;font-family:Georgia,serif;box-shadow:0 -8px 28px rgba(0,0,0,.55);padding:.45rem .8rem;'+
    'display:none;align-items:center;gap:.6rem}'+
    '#galaRadioChip.gr-live{border-top-color:#39d5e8;box-shadow:0 -8px 28px rgba(0,0,0,.55),0 -2px 16px rgba(57,213,232,.35)}'+
    '#galaRadioChip .gr-station{font-size:.68rem;letter-spacing:.08em;color:#C9A227;font-weight:bold;white-space:nowrap}'+
    '#galaRadioChip .gr-title{font-size:.82rem;line-height:1.25;color:#f3ead8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
    '#galaRadioChip .gr-mid{display:flex;flex-direction:column;gap:.1rem;flex:1;min-width:0}'+
    '#galaRadioChip button{flex:none;width:38px;height:38px;border-radius:50%;border:2px solid #C9A227;'+
    'background:#0a0a0a;color:#ffe9a8;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}'+
    '#galaRadioChip button.gr-next{width:30px;height:30px;font-size:12px;border-color:rgba(201,162,39,.55);color:#C9A227}'+
    '#galaRadioChip button.gr-x{width:24px;height:24px;font-size:11px;border:none;background:transparent;color:#8b8574}'+
    '#galaRadioChip button:disabled{opacity:.4;cursor:default}'+
    '@media (max-width:560px){#galaRadioChip .gr-station-name{display:none}}'+
    '#galaRadioMini{position:fixed;left:14px;bottom:80px;z-index:9980;width:48px;height:48px;border-radius:50%;'+
    'border:2px solid rgba(201,162,39,.6);background:#0a0a0a;color:#C9A227;font-size:22px;line-height:1;'+
    'cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:0}'+
    '#galaRadioMini.gr-live{border-color:#39d5e8;box-shadow:0 0 14px rgba(57,213,232,.55),0 6px 20px rgba(0,0,0,.55)}'+
    '@media (prefers-reduced-motion: reduce){#galaRadioChip,#galaRadioMini{transition:none}}';
  (document.head||document.documentElement).appendChild(style);

  var chip=document.createElement('div');
  chip.id='galaRadioChip';
  chip.setAttribute('role','region');
  chip.setAttribute('aria-label', station+' player');
  chip.innerHTML=
    '<button type="button" class="gr-play" aria-label="Play '+station+'">▶</button>'+
    '<div class="gr-mid"><div class="gr-station">📻 <span class="gr-station-name">GST RADIO</span></div>'+
    '<div class="gr-title">Tuning the station…</div></div>'+
    '<button type="button" class="gr-next" aria-label="Next track">⏭</button>'+
    '<button type="button" class="gr-x" aria-label="Hide the radio">✕</button>';
  var mini=document.createElement('button');
  mini.type='button';
  mini.id='galaRadioMini';
  mini.textContent='📻';
  mini.setAttribute('aria-label','Open the '+station+' player');

  var playBtn=chip.querySelector('.gr-play');
  var nextBtn=chip.querySelector('.gr-next');
  var xBtn=chip.querySelector('.gr-x');
  var stationEl=chip.querySelector('.gr-station');
  var stationNameEl=chip.querySelector('.gr-station-name');
  var titleEl=chip.querySelector('.gr-title');

  /* ---------- the bottom breathing room ----------
     While the bar stands, the page body gains the bar's height
     in bottom padding; when the bar folds (or never stands),
     the body's own inline padding is restored untouched. */
  var padOn=false, padPrev='';
  function applyPad(){
    if(padOn || !document.body) return;
    try{
      var cur=parseFloat(window.getComputedStyle(document.body).paddingBottom)||0;
      padPrev=document.body.style.paddingBottom||'';
      document.body.style.paddingBottom=(cur+BAR_H)+'px';
      padOn=true;
    }catch(e){}
  }
  function removePad(){
    if(!padOn || !document.body) return;
    try{ document.body.style.paddingBottom=padPrev; }catch(e){}
    padOn=false;
  }

  /* ---------- the bar standing / folding ----------
     The class .mini-player rides the bar only while it stands:
     it is the fleet's own signal for "a radio bar is on this
     page" — the stack-lift rules key on it, and the per-page
     players' CSS never meets it from us (where a page carries
     its own bar, this face stands down and never takes it). */
  function showBar(){
    if(pageBar) return;
    dismissed=false;
    chip.style.display='flex';
    mini.style.display='none';
    try{ chip.classList.add('mini-player'); }catch(e){}
    applyPad();
  }
  function foldBar(){
    if(pageBar) return;
    dismissed=true;
    chip.style.display='none';
    mini.style.display='flex';
    try{ chip.classList.remove('mini-player'); }catch(e){}
    removePad();
  }

  function mount(){
    if(chip.parentNode) return;
    document.body.appendChild(chip);
    document.body.appendChild(mini);
    /* A page's own .mini-player bottom bar wins its strip:
       this face stands down whole (the module still works). */
    try{ pageBar=!!document.querySelector('.mini-player:not(#galaRadioChip)'); }catch(e){ pageBar=false; }
    if(pageBar){
      dismissed=true;
      chip.style.display='none';
      mini.style.display='none';
      return;
    }
    showBar();
  }
  if(document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);

  function paint(){
    if(stationNameEl) stationNameEl.textContent=station.toUpperCase();
    try{ mini.classList.toggle('gr-live', playing); }catch(e){}
    try{ chip.classList.toggle('gr-live', playing); }catch(e){}
    if(failed || !ready){
      titleEl.textContent=failed ? station+' returns soon — the loop is not on the air right now.' : 'Tuning the station…';
      playBtn.textContent='▶'; playBtn.disabled=true; nextBtn.disabled=true;
      return;
    }
    nextBtn.disabled=false;
    playBtn.disabled=false;
    var t=tracks[idx];
    if(playing){
      playBtn.textContent='⏸';
      titleEl.textContent=(t ? t.title : '');
    }else if(resumeMode){
      playBtn.textContent='▶';
      titleEl.textContent='Resume '+station+' — '+(t ? t.title : '');
    }else{
      playBtn.textContent='▶';
      titleEl.textContent=(t ? t.title : '');
    }
  }

  /* ---------- playback ---------- */
  function loadTrack(i, offset){
    if(!tracks.length) return;
    idx=((i%tracks.length)+tracks.length)%tracks.length;
    resumeOffset=offset||0;
    try{ audio.src=tracks[idx].src; }catch(e){}
    paint();
  }
  function play(){
    if(!ready || failed || !tracks.length) return Promise.resolve(false);
    if(resumeOffset>0){
      try{ audio.currentTime=resumeOffset; }catch(e){}
      resumeOffset=0;
    }
    resumeMode=false;
    var p;
    try{ p=audio.play(); }catch(e){ return Promise.resolve(false); }
    if(p && p.catch) p.catch(function(){});
    return Promise.resolve(p).then(function(){ return true; }, function(){ return false; });
  }
  function pause(){
    try{ audio.pause(); }catch(e){}
    writeState();
  }
  function next(){
    if(!ready || !tracks.length) return;
    var wasPlaying=playing;
    loadTrack(idx+1, 0);
    writeState();
    if(wasPlaying) play();
  }

  audio.addEventListener('play', function(){ started=true; playing=true; paint(); writeState(); });
  audio.addEventListener('pause', function(){ playing=false; paint(); writeState(); });
  audio.addEventListener('ended', function(){ next(); });
  audio.addEventListener('error', function(){
    /* a dead segment never stalls the station: roll on */
    if(ready && tracks.length>1) next();
  });
  var lastSave=0;
  audio.addEventListener('timeupdate', function(){
    var now=Date.now();
    if(now-lastSave>4000){ lastSave=now; writeState(); }
  });
  window.addEventListener('pagehide', writeState);
  window.addEventListener('beforeunload', writeState);

  playBtn.addEventListener('click', function(){ if(playing) pause(); else play(); });
  nextBtn.addEventListener('click', function(){ next(); });
  xBtn.addEventListener('click', function(){ foldBar(); });
  mini.addEventListener('click', function(){ showBar(); });

  /* ---------- the loop ---------- */
  function resolveSrc(src){
    try{ return new URL(src, new URL(LOOP_URL, window.location.href)).href; }
    catch(e){ return src; }
  }
  function takeLoop(man){
    var segs=(man && man.segments) || [];
    tracks=[];
    for(var i=0;i<segs.length;i++){
      var s=segs[i];
      if(!s || !s.src) continue;
      tracks.push({ src:resolveSrc(s.src),
                    title:s.title || s.block || station+' segment',
                    block:s.block || '',
                    duration:(typeof s.duration==='number' && s.duration>0) ? s.duration : 0 });
    }
    if(!tracks.length){ failed=true; paint(); return; }
    if(man.station) station=man.station.replace(/^GST Radio\s*—\s*/,'GST Radio — ');
    loopDate=man.date || '';
    var saved=readState();
    var startIdx=0, startOffset=0;
    if(saved && (!loopDate || !saved.loopDate || saved.loopDate===loopDate)){
      var pos=estimatePosition(saved);
      startIdx=pos.idx; startOffset=pos.offset;
      resumeMode=true;
    }
    ready=true;
    loadTrack(startIdx, startOffset);
    paint();
  }
  function fetchLoop(){
    var done=false;
    function fail(){ if(!done){ done=true; failed=true; paint(); } }
    try{
      var p=window.fetch(LOOP_URL+'?v='+Date.now(), { cache:'no-store' });
      Promise.resolve(p).then(function(r){
        if(!r || !r.ok) throw new Error('gst loop');
        return r.json();
      }).then(function(man){ if(!done){ done=true; takeLoop(man); } }, fail);
    }catch(e){ fail(); }
  }
  paint();
  fetchLoop();

  /* ---------- the API ---------- */
  window.GalaRadio={
    version:VERSION,
    state:function(){
      return { version:VERSION, ready:ready, failed:failed, playing:playing,
               station:station, idx:idx, trackCount:tracks.length,
               offset:started ? (isFinite(audio.currentTime) ? audio.currentTime : 0) : resumeOffset,
               resumeOffered:resumeMode, dismissed:dismissed,
               face:pageBar ? 'page' : (dismissed ? 'mini' : 'bar'),
               loopDate:loopDate, src:(tracks[idx] ? tracks[idx].src : null) };
    },
    play:play,
    pause:pause,
    next:next,
    track:function(){
      if(!tracks.length) return null;
      var t=tracks[idx];
      return { index:idx, src:t.src, title:t.title, block:t.block, duration:t.duration };
    }
  };
})();
