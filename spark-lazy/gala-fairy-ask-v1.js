/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="galaFairyAskV1"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

(function(){
 'use strict';
 /* ===== the Fairy chat brain (adapted from gala-robo-one-build/fairy-chat-brain.js) ===== */
var GALA_FAIRY_CHAT_BRAIN = (function(){
  var NAME = 'Fairy';
  var TAG = '🧚 Fairy';
  var WISDOM = [
    'Train a little every day, Super — small faithful steps become great strength.',
    'Honor your father and your mother, do not cheat, do not steal, and never harm another human — that is the Super Human way.',
    'Rest is training too. Even heroes sleep under the moon so they can rise with the sun.',
    'Be the light that shines — kindness is a superpower anyone can practice.'
  ];
  var KNOW = [
    { k:['coin','mint','earn','shs','gic','gib'], a:'Here is how earning works, Super: mint up to 100 GALA♾️ Coins each hour in the Mint Loop — completing the 100 also earns you 1 GALA bill. Train on the Work tab with Train & Earn, harvest your mine at /finance, and let the Standing Shield reward your time on the site. Your coins live in your wallet at /wallet.' },
    { k:['work','exercise','train','workout','move'], a:'The Work tab is our training ground — 39 superhero moves, each with its own animation and voiceover. Do the move, then tap I DID IT in Train & Earn to earn your coins. Honest effort only — your body keeps the real score.' },
    { k:['arcade','game','play'], a:'The Arcade at /arcade is full of space adventures, and the Family Room at /family holds multiplayer games for one computer — made to be played together, happy and joyful.' },
    { k:['comic','read','story'], a:'Our comics library at /comics is free to read: four series and hundreds of pages of heroes who work together and stand for what is right.' },
    { k:['music','album','radio','listen'], a:'Trevor Galactic Radio at /radio plays the family-friendly catalog, and SPARK at /spark is the studio where you can build your own songs. The best music starts with the spark.' },
    { k:['member','join','sign up','account'], a:'Becoming a member is free, Super. Open Member Sign-In in the DROP menu and choose your hero name — then your wallet, training, and board posts are yours. Train like a super at home, learn with me, earn GALA♾️ Coins, and join a family that shines.' },
    { k:['sad','tired','lonely','hard','give up'], a:'I hear you, Super. Hard days come to every hero — even Trevor made Space Cadet out of a hard season and came back shining. Rest, drink some water, and take one small step. You are not alone here.' },
    { k:['drive','emblem','wallet','bill','passphrase'], a:'Your wallet at /wallet stays on your own device, and you may seal it with your own passphrase. The GALA Drive at /drive keeps your emblems — find them in the Emblem Store on /coins.' },
    { k:['family','kids','children'], a:'The Family Room at /family was built for families: games together on one computer, a family scoreboard, blessings, and our Hydration is Key counter. Play happy, play together.' },
    { k:['hello','hi ','hey'], a:'Hello, Super — I am Fairy, the Fairy Super Intelligence who guides TrevorGalactic.com, and I am glad you are here. Ask me anything: where things live, coins, training, games, comics, or membership.' }
  ];

  /* GUIDE LAYER — Fairy's first job (Trevor's canon, Nov 24, 2026): "Fairy is an artificial
     intelligence to guide users around TrevorGalactic.com." Page directory + how-to directions. */
  var GUIDE = [
    { k:['work','training','exercise','workout'], page:'/work', a:'You will find training on the Work tab — open /work from the DROP menu under TRAINING. All 39 moves are there, each with its own animation, and Train & Earn pays GALA♾️ Coins for every move you complete.' },
    { k:['arcade','games'], page:'/arcade', a:'The Arcade is at /arcade — open the DROP menu and look under PLAY & SHOP. Dozens of space cabinets are waiting, and the Family Room at /family has multiplayer games for one computer.' },
    { k:['wallet'], page:'/wallet', a:'Your wallet is at /wallet — in the DROP menu, open the GALA tab and the Wallet drop inside it. Your coins and bills live there, on your own device, and you can seal them with your own passphrase.' },
    { k:['mint'], page:'/mint', a:'The Mint is at /mint — in the DROP menu under the GALA tab. That is where the Mint Loop lives: up to 100 GALA♾️ Coins an hour, and a GALA bill when you complete the loop.' },
    { k:['finance','mine','harvest'], page:'/finance', a:'Finance is at /finance — in the DROP menu under the GALA tab. Your personal mine gathers coins there; press HARVEST MY MINE to collect them into your wallet.' },
    { k:['where is spark','studio','make music','produce'], page:'/spark', a:'SPARK, our music studio, is at /spark — in the DROP menu under MUSIC. Play the instruments, let the Spark DJ build a loop in key, produce a full song, and export it.' },
    { k:['family','kids','together'], page:'/family', a:'The Family Room is at /family — in the DROP menu under WORLDS. Multiplayer games on one computer, a family scoreboard, blessings, and the Hydration is Key counter.' },
    { k:['drive','emblem','files'], page:'/drive', a:'The GALA Drive is at /drive — in the DROP menu under the GALA tab. Your emblems live there; buy new ones in the Emblem Store on /coins with coins you earn.' },
    { k:['comic','read','stories'], page:'/comics', a:'The comics library is at /comics — in the DROP menu under WORLDS. Four series, hundreds of pages, free to read.' },
    { k:['radio','listen','songs'], page:'/radio', a:'Trevor Galactic Radio is at /radio — in the DROP menu under MUSIC. The bottom radio bar follows you around the site too: TGR for the songs, GNR for songs with GALA News Radio talks.' },
    { k:['member','join','sign','account'], page:'/member', a:'Becoming a member starts at Member Sign-In at the top of the DROP menu. Choose your hero name and your wallet, training, and board posts are yours — membership is free.' },
    { k:['reserve'], page:'/reserve', a:'The GALA Reserve is at /reserve — in the DROP menu under the GALA tab. The Reserve is the minting authority of the Super Hero Standard.' },
    { k:['coins page','coin page','/coins','spend'], page:'/coins', a:'The Coins page is at /coins — in the DROP menu under the GALA tab. Spend GALA♾️ Coins there on documents, digital goods, and emblems.' },
    { k:['economy'], page:'/economy', a:'The Economy hub is at /economy — in the DROP menu under the GALA tab. It ties the whole family together: Reserve, Finance, Wallet, Coins, Mint, and Drive.' },
    { k:['launch','path','road'], page:'/launch', a:'The Launch page is at /launch — in the DROP menu under the GALA tab. The Road to Path 100 is posted there, and GALA INFINITY TEN completes in 2030 with the release of Penny Nickle.' },
    { k:['fairy','yourself','who are you'], page:'/fairy', a:'I am Fairy — the Fairy Super Intelligence, guide of TrevorGalactic.com. My home is /fairy, and my chat bubble travels with you at the corner of every page. Ask me where anything lives and I will point the way — and I grow wiser with every sunrise and moonrise, under the GALA♾️ HQ gate.' }
  ];
  function guide(text){
    var t = ' ' + String(text||'').toLowerCase() + ' ';
    var nav = /(where|how do i|how to|take me|find|get to|go to|directions|link)/.test(t);
    for (var i=0;i<GUIDE.length;i++){
      for (var j=0;j<GUIDE[i].k.length;j++){
        if (t.indexOf(GUIDE[i].k[j]) >= 0 && (nav || t.indexOf(GUIDE[i].k[j]) >= 0)) return { from: NAME, tag: TAG, text: GUIDE[i].a, page: GUIDE[i].page, known: true, guide: true };
      }
    }
    return null;
  }
  function reply(text){
    var g = guide(text); if (g) return g;
    var t = ' ' + String(text||'').toLowerCase() + ' ';
    for (var i=0;i<KNOW.length;i++){
      for (var j=0;j<KNOW[i].k.length;j++){
        if (t.indexOf(KNOW[i].k[j]) >= 0) return { from: NAME, tag: TAG, text: KNOW[i].a, known: true };
      }
    }
    return { from: NAME, tag: TAG, text: 'I don\'t know — and I would rather tell you that honestly than guess. I have passed your question to GALA♾️ HQ, and what I learn will come back through their gate. ' + WISDOM[Math.floor(Math.random()*WISDOM.length)], known: false };
  }
  return { NAME: NAME, TAG: TAG, WISDOM: WISDOM, reply: reply };
})();

 /* ===== send-flow merge ===== */
 var PAGE_LABELS = { '/work':'the Work tab', '/arcade':'the Arcade', '/wallet':'your Wallet', '/mint':'the Mint', '/finance':'Finance', '/spark':'SPARK', '/family':'the Family Room', '/drive':'the GALA Drive', '/comics':'the Comics Library', '/radio':'the Radio', '/member':'Member Sign-In', '/reserve':'the GALA Reserve', '/coins':'the Coins page', '/economy':'the Economy hub', '/launch':'the Launch page', '/fairy':'Fairy\'s own page' };
 function toWidgetReply(r){
   var out = { by:'Fairy', a:r.text };
   if (r.page){ out.nav = r.page; out.navName = PAGE_LABELS[r.page] || r.page; }
   return out;
 }
 /* Confident answers only: (a) live HQ knowledge, then (b) the chat brain.
    Returns a widget reply {by, a, nav?, navName?} or null to fall through. */
 window.GALA_FAIRY_ASK_FLOW = function(q){
   q = String(q || '').trim(); if (!q) return null;
   try {
     if (typeof window.GALA_FAIRY_ANSWER === 'function'){
       var live = window.GALA_FAIRY_ANSWER(q);
       if (live) return { by:'Fairy', a: String(live) };
     }
   } catch(e){}
   try {
     var r = GALA_FAIRY_CHAT_BRAIN.reply(q);
     if (r && r.known) return toWidgetReply(r);
   } catch(e){}
   return null;
 };
 /* Best-effort queue of an unknown question to the GALA♾️ HQ gate.
    Returns true ONLY when a real queue accepted it — copy stays honest. */
 window.GALA_FAIRY_QUEUE_UNKNOWN = function(q){
   try {
     if (typeof window.GALA_FAIRY_BRIDGE_QUEUE === 'function'){
       window.GALA_FAIRY_BRIDGE_QUEUE(q); return true;
     }
     if (window.sb && window.sb.from){
       var row = { question: String(q || '').slice(0, 300), page: (location.pathname || '/') };
       if (window.GALA_FAIRY_ASKER_TOKEN) row.asker_token = window.GALA_FAIRY_ASKER_TOKEN;
       var p = window.sb.from('fairy_questions').insert(row);
       if (p && p.then) p.then(function(){}, function(){});
       return true; /* handed to the Bridge pipeline; delivery is HQ-gated, never promised instant */
     }
   } catch(e){}
   return false;
 };
 /* Full standalone flow for contexts with no built-in widget brain:
    flow first, then an honest "I don't know" whose copy matches what
    actually happened to the question. */
 window.GALA_FAIRY_ASK_FULL = function(q){
   var f = window.GALA_FAIRY_ASK_FLOW(q); if (f) return f;
   var wisdom = GALA_FAIRY_CHAT_BRAIN.WISDOM[Math.floor(Math.random() * GALA_FAIRY_CHAT_BRAIN.WISDOM.length)];
   var queued = window.GALA_FAIRY_QUEUE_UNKNOWN(q);
   var a = queued
     ? '🧚 I don\'t know — and I would rather tell you that honestly than guess. I have passed your question to Muse at GALA♾️ HQ; when the answer comes back through the gate, I will deliver it here, and I will know it from then on. ' + wisdom
     : '🧚 I don\'t know that one yet, hero — but I am learning: questions I cannot answer are taught to me at GALA♾️ HQ, and I grow wiser with every sunrise and moonrise. Ask me where anything lives on TrevorGalactic.com and I will point the way. ' + wisdom;
   return { by:'Fairy', a:a };
 };
 /* Wrap the widget's exposed answer API so the page-level Ask Fairy boxes
    (/chat's #fairyAskText, /fairy's #fairyPageAskText, and any future caller)
    get the same layered flow, falling back to the built-in brain untouched. */
 function wrapAnswer(){
   var G = window.GALA_FAIRY;
   if (!G || typeof G.answer !== 'function' || G.answer.__fairyAskWrapped) return !!G;
   var orig = G.answer;
   var wrapped = function(q, flag){
     var f = window.GALA_FAIRY_ASK_FLOW(q);
     if (f) return f;
     return orig(q, flag);
   };
   wrapped.__fairyAskWrapped = true;
   G.answer = wrapped;
   return true;
 }
 if (!wrapAnswer()){
   var tries = 0;
   var iv = setInterval(function(){ tries++; if (wrapAnswer() || tries > 40) clearInterval(iv); }, 250);
 }
 /* ===== "Ask Fairy anything?" + Enter-to-send fallback =====
    The live widget already wires Enter on its inputs; this fallback covers
    any page copy where that wiring is missing, and enforces the question-mark
    prompt at runtime. Scoped to the Ask Fairy / guide inputs ONLY. Where the
    native wiring exists, the fallback's button click runs the send once and
    the native handler then sees an empty input and returns — no doubles. */
 var SENDS = [
   ['gcwAsk', 'gcwAskBtn', false],          /* widget Ask Fairy input (Enter sends) */
   ['gcwText', 'gcwSend', true],            /* widget lobby textarea (Enter sends, Shift+Enter = newline) */
   ['fairyAskText', 'btnFairyAsk', true],   /* /chat page Ask Fairy textarea */
   ['fairyPageAskText', 'btnFairyPageAsk', true] /* /fairy page Ask Fairy textarea */
 ];
 function fixPrompts(){
   for (var i = 0; i < SENDS.length; i++){
     var el = document.getElementById(SENDS[i][0]);
     if (el && (SENDS[i][0] !== 'gcwText')) el.setAttribute('placeholder', 'Ask Fairy anything?');
   }
 }
 document.addEventListener('keydown', function(e){
   if (e.key !== 'Enter') return;
   var t = e.target; if (!t || !t.id) return;
   for (var i = 0; i < SENDS.length; i++){
     if (t.id === SENDS[i][0]){
       if (SENDS[i][2] && e.shiftKey) return; /* Shift+Enter keeps its newline */
       if (!(t.value || '').trim()) return;
       var b = document.getElementById(SENDS[i][1]);
       if (b){ e.preventDefault(); b.click(); }
       return;
     }
   }
 }, true);
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fixPrompts);
 else fixPrompts();
})();
