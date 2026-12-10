/* ===== GALA SELF-UPDATE v1.0 — EVERY PAGE RECEIVES ITS UPGRADES BY ITSELF =====
   One shared script for the whole TrevorGalactic.com fleet. The
   GALA♾️ self-updating doctrine (Trevor, Nov 28, 2026) began with
   single-source files: edit the source and every surface that
   reads it updates. Trevor's order of Nov 30, 2026 — "make it so
   the whole website is self upgrading and updating" — generalizes
   that doctrine to every page on the site. This module is how
   every page receives its upgrades by itself.

   WHAT SELF-UPDATING MEANS HERE, TRUTHFULLY:
   - The registry is the main site's /gala-infinity.json, fetched by absolute
     URL (Spark lives on its own origin now). It names every system
     on the site (the website fleet, Fairy, CAP, Galactic Go,
     GST Radio, the Comics, Spark, SHAPES, the Explorers, the
     Sports Book), the version actually deployed for each, a
     build counter per system, and each system's single-source
     data files. No version is ever claimed in the registry that
     is not deployed — a system's build counter is bumped by the
     crews when, and only when, they ship a newer build of it.
   - Every wired page carries a stamp (data-gala-system and
     data-gala-build on this script's own tag) naming the build
     it was shipped with. On open, the page fetches the registry
     (cache-busted). If the registry says a NEWER build of its
     system is deployed than the page in hand, the page refreshes
     itself ONCE to pick up the newest build.
   - THE REFRESH CAN NEVER LOOP. Before refreshing, the page
     sets a sessionStorage guard for that exact target build;
     the refresh only happens if the guard was successfully set.
     If the refreshed page still reads old (a stale cache, a
     slow deploy), the guard stands and the page stands down
     silently — no second reload, no reload storms, ever.
   - After a self-refresh lands on the newer build, a small
     note — "✨ This page just upgraded itself to the newest
     build" — may show ONCE (the pending note is consumed when
     shown, session-guarded). It can never nag twice.
   - On the registry's rhythm (self_update.rhythmSeconds), the
     page re-reads its system's single-source data files so
     data-driven surfaces stay current without a rebuild, and
     announces each fresh source on a 'gala-source-refresh'
     document event for any surface that listens.
   - A page cannot rewrite its own server code, and this module
     never pretends otherwise: the Sun Rise / Moon Rise crews
     remain the upgrading engine — they build, verify and ship.
     This layer is how every page RECEIVES those upgrades by
     itself, the moment they are deployed.
   - EVERY FAILURE IS SILENT. No registry, no network, no stamp,
     no storage — the page simply stands as it is. This module
     never writes to localStorage, never touches the wallet or
     any member record, and shows no UI except the one note. */
(function(){
  'use strict';

  var MODULE_VERSION='1.0';
  var MANIFEST_URL='https://trevorgalactic.com/gala-infinity.json';
  var GUARD_PREFIX='galaSelfUpdateRefresh:';   /* sessionStorage: one refresh per target build per session */
  var NOTE_KEY='galaSelfUpdateNote';           /* sessionStorage: the pending "just upgraded" note */

  var api={ version:MODULE_VERSION, mode:'boot', refreshed:false, noteShown:false,
            system:function(){ return stamp.system; },
            manifestVersion:function(){ return manifestRev; },
            sources:function(){
              var out={};
              for(var k in sourceData){ if(Object.prototype.hasOwnProperty.call(sourceData,k)) out[k]=sourceData[k]; }
              return out;
            },
            state:function(){
              return { version:MODULE_VERSION, mode:api.mode,
                       system:stamp.system, build:stamp.build,
                       manifestRevision:manifestRev, manifestBuild:manifestBuild,
                       manifestVersion:sysVersion, refreshed:api.refreshed,
                       noteShown:api.noteShown,
                       sourcesLoaded:Object.keys(sourceData) };
            } };
  window.GalaSelfUpdate=api;

  /* ================= STORAGE (session only, fail-safe) ================= */
  function ssGet(k){ try{ return window.sessionStorage.getItem(k); }catch(e){ return null; } }
  function ssSet(k,v){ try{ window.sessionStorage.setItem(k,v); return true; }catch(e){ return false; } }
  function ssDel(k){ try{ window.sessionStorage.removeItem(k); }catch(e){} }

  /* ================= THE PAGE'S STAMP =================
     The wiring adds one line before </body>:
     <script src="/gala-selfupdate.js" defer data-gala-system="<system>" data-gala-build="<build>"></script>
     The stamp rides on this module's own tag — one mechanism,
     applied uniformly across the fleet. */
  function readStamp(){
    var el=null;
    try{
      var tags=document.querySelectorAll('script[data-gala-system]');
      for(var i=0;i<tags.length;i++){
        var src=tags[i].getAttribute('src')||'';
        if(src.indexOf('gala-selfupdate')!==-1){ el=tags[i]; break; }
      }
      if(!el && document.currentScript && document.currentScript.getAttribute('data-gala-system')) el=document.currentScript;
    }catch(e){}
    if(!el) return { system:null, build:NaN };
    var b=parseInt(el.getAttribute('data-gala-build'),10);
    return { system:el.getAttribute('data-gala-system')||null, build:isNaN(b)?NaN:b };
  }
  var stamp=readStamp();

  /* ================= STATE ================= */
  var manifestRev=null, manifestBuild=null, sysVersion=null, sysSources=[];
  var sourceData={};
  var rhythmTimer=null;

  function bust(url){ return url+(url.indexOf('?')===-1?'?':'&')+'cb='+Date.now(); }
  function fetchJson(url){
    return window.fetch(bust(url), { cache:'no-store' }).then(function(r){
      if(!r || !r.ok) throw new Error('bad response');
      return r.json();
    });
  }

  /* ================= THE ONE NOTE ================= */
  function showNote(version){
    if(api.noteShown) return;
    api.noteShown=true;
    try{
      var bar=document.createElement('div');
      bar.id='galaSelfUpdateNote';
      bar.setAttribute('style','position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;background:#05070d;color:#39d5e8;border:1px solid #C9A227;border-radius:999px;padding:10px 16px;font:14px/1.35 Verdana,Geneva,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.55);max-width:92vw;text-align:center');
      var msg=document.createElement('span');
      msg.textContent='✨ This page just upgraded itself to the newest build'+(version?' — '+version:'');
      var x=document.createElement('button');
      x.type='button';
      x.textContent='✕';
      x.setAttribute('aria-label','Dismiss');
      x.setAttribute('style','margin-left:10px;background:none;border:none;color:#C9A227;font-size:14px;cursor:pointer;padding:0 2px');
      x.addEventListener('click', function(){ try{ bar.remove(); }catch(e){} });
      bar.appendChild(msg);
      bar.appendChild(x);
      (document.body||document.documentElement).appendChild(bar);
    }catch(e){}
  }

  /* ================= THE NOTE LEDGER =================
     A pending note is written just before the refresh, naming the
     target build. It is consumed exactly once: shown if the page
     landed on that build (or newer), cleared silently if not. */
  function readNote(){
    try{
      var raw=ssGet(NOTE_KEY);
      if(!raw) return null;
      var n=JSON.parse(raw);
      if(n && typeof n.build==='number') return n;
    }catch(e){}
    return null;
  }
  function settleNote(){
    var n=readNote();
    if(!n) return;
    ssDel(NOTE_KEY);                       /* consumed either way — it can never show twice */
    if(n.system===stamp.system && typeof stamp.build==='number' && stamp.build>=n.build){
      showNote(n.version);
    }
    /* landed short of the target: stand down silently, no note */
  }

  /* ================= THE RHYTHM — SOURCES STAY CURRENT ================= */
  function refreshSources(){
    try{ if(document.hidden) return; }catch(e){}
    sysSources.forEach(function(src){
      if(!/\.json$/i.test(src)) return;
      fetchJson('/'+src.replace(/^\//,'')).then(function(data){
        sourceData[src]=data;
        try{
          document.dispatchEvent(new window.CustomEvent('gala-source-refresh', { detail:{ system:stamp.system, source:src, data:data } }));
        }catch(e){}
      }, function(){});                    /* fail silent */
    });
  }
  function armRhythm(seconds){
    if(rhythmTimer || !seconds || seconds<=0 || !sysSources.length) return;
    try{ rhythmTimer=window.setInterval(refreshSources, seconds*1000); }catch(e){}
  }

  /* ================= THE RECONCILE ================= */
  function reconcile(manifest){
    var systems=(manifest && manifest.systems) || [];
    var entry=null;
    for(var i=0;i<systems.length;i++){
      if(systems[i] && systems[i].id===stamp.system){ entry=systems[i]; break; }
    }
    if(!entry || typeof entry.build!=='number'){
      api.mode='unknown-system';           /* not in the registry — stand down */
      return;
    }
    manifestBuild=entry.build;
    sysVersion=(typeof entry.version==='string')?entry.version:null;
    sysSources=(entry.sources||[]).filter(function(s){ return typeof s==='string'; });

    if(entry.build>stamp.build){
      /* A NEWER build of this system is deployed than the page in hand. */
      var guardKey=GUARD_PREFIX+stamp.system+':'+entry.build;
      if(ssGet(guardKey)==='1'){
        /* Already refreshed once this session and still reading
           old — stand down silently. Never loop. */
        api.mode='stood-down';
        ssDel(NOTE_KEY);
        return;
      }
      if(!ssSet(guardKey,'1')){
        /* The guard could not be set (storage unavailable) —
           never refresh unguarded. Stand down. */
        api.mode='stood-down';
        return;
      }
      ssSet(NOTE_KEY, JSON.stringify({ system:stamp.system, version:sysVersion, build:entry.build }));
      api.mode='refreshing';
      api.refreshed=true;
      try{ window.location.reload(); }catch(e){}
      return;
    }

    /* The page in hand is current (or ahead) — settle any note
       left by the refresh that brought us here, then keep the
       system's sources current on the registry's rhythm. */
    api.mode='current';
    settleNote();
    var rhythm=manifest && manifest.self_update && manifest.self_update.rhythmSeconds;
    armRhythm(typeof rhythm==='number'?rhythm:0);
  }

  /* ================= BOOT ================= */
  (function boot(){
    if(!stamp.system || typeof stamp.build!=='number' || isNaN(stamp.build)){
      api.mode='unstamped';                /* no stamp — nothing to reconcile */
      return;
    }
    if(!window.fetch){
      api.mode='fetch-failed';
      return;
    }
    fetchJson(MANIFEST_URL).then(function(manifest){
      try{
        if(manifest && typeof manifest.revision==='number') manifestRev=manifest.revision;
        reconcile(manifest||{});
      }catch(e){ api.mode='fetch-failed'; }
    }, function(){ api.mode='fetch-failed'; });   /* fail silent — the page stands as it is */
  })();
})();
