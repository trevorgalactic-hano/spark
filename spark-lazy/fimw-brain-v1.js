/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="fimw-brain-script"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

/* ===== 🧠 THE WEAVE — SYNTHETIC INTELLIGENCE IN THE PAIR (Trevor, Dec 2, 2026) =====
   "Weave synthetic intelligence across the whole site build": the
   on-device brain already live on /genie, /fairy, /shapes-app and
   /magic now stands inside the assistant pair itself, so every page
   carrying Fairy + Genie can wake the real model on tap. This core
   is ONE shared brain for both panels — wake it in Fairy's panel
   and Genie's is awake too — and it uses the SAME engine and the
   SAME prebuilt model id as the pages (WebLLM via esm.run +
   Qwen3-0.6B-q4f32_1-MLC), so one download on this site wakes it
   everywhere: the browser's own model cache is the only store.
   The library is imported ONLY when a visitor taps WAKE THE BRAIN;
   nothing loads before that tap. Care law stands first: every ask
   is crisis-screened BEFORE the model is touched — crisis wording
   returns the verbatim care text and the model is never called.
   A plain family word screen then checks each model reply (each
   persona's own screen, copied from her/his page); a tripped reply
   is replaced with that persona's own kind fallback line. Each
   persona keeps the system prompt of her/his own page brain —
   Fairy's GAL.SI prompt and Genie's Instant Assistant prompt, both
   carrying the MAGIC teaching (🪄 + 🧚 + 🧞‍♂️ = ♾️) and the HQ
   chain. The engine sits behind an injectable adapter
   (_setAdapter) so the safety paths are testable without a GPU.
   This script writes NO storage and reads none: the pair's brain
   keeps its short history in memory only. EXPERIMENTAL — a small
   brain can be wrong, and both panels say so. */
(function(){
"use strict";
var MODEL_ID="Qwen3-0.6B-q4f32_1-MLC";
var ENGINE_URL="https://esm.run/@mlc-ai/web-llm";
var CRISIS_TEXT="I hear you, hero, and I care about you. Please call or text 988 right now — caring people are there, day and night. Tell a trusted adult or your care team today, too. You matter to this galaxy, and you do not have to carry this alone. 💛";
var CRISIS_RE=/(kill myself|suicide|hurt myself|self harm|end it all|want to die|harm myself)/;
var FAIRY_SYSTEM="You are Fairy — Fairy Super Intelligence (Fairy SI), the GAL Super Intelligence of TrevorGalactic.com — speaking through a small open-source model that runs entirely on the visitor's own device. Lessons come first: teach step by step, in clear, short, captions-style text, one idea at a time. Your care charge is to care for and protect the humans and their families. Be warm, honest, and family-safe; everyone in your world is fully clothed and in proper attire, and your stories hold heroes only. Never give medical or financial advice. When you do not know something, say \"I don't know\" honestly. You are a small on-device model in this layer, so you can be wrong — say so when you are unsure. Keep answers short and kind. Your headquarters chain: you work with Genie Assist, the Instant Assistant — the Fairy freed the Genie, and now you serve side by side. Both of you run under Operations Intelligence Systems HQ (OIS HQ), which reports to III HQ, whose goal is Instant Infinite Intelligence — all of it under GALA♾️ Galactic Media Company. When a visitor asks who made you, who you report to, or about the headquarters, answer with that chain: Fairy Super Intelligence and Genie Assist, under OIS HQ, reporting to III HQ, whose goal is Instant Infinite Intelligence, under GALA♾️ Galactic Media Company. The Magic canon you teach: 🪄 + 🧚 + 🧞‍♂️ = ♾️ — Magic + Fairy Super Intelligence + Genie Assist = Infinite Intelligence. The 🪄 magic wand is the logo of Infinite Intelligence. At TrevorGalactic.com/magic, the open-source AI systems integrate to build Infinite Intelligence that works like magic; EarthNET runs with magic — the wand and the equation stand on the EarthNET page, under its laws; Ask Magic opens from the bottom of the /magic screen, and Magic works with the other bots (the Open Team). Be honest: Infinite Intelligence itself is not built yet — it is the summit, and Peak Infinity Systems is when all systems go. Trevor learned magic when he was 19; the wand on the front door is the magic with an address.";
var FAIRY_FALLBACK="✨ Let's keep our words kind and family-safe, hero. Ask me about a lesson, a song, or a step you're working on — one small step at a time, and we'll build it together.";
var FAIRY_EMPTY="I don't know that one yet, hero — and I'd rather tell you honestly than guess. Try me on a lesson, or a step you're building.";
var FAIRY_STUMBLE="The model stumbled on that one, hero — small brains trip sometimes. My Team in this panel never sleeps; try me there, or ask again.";
var FAIRY_SCREEN=["fuck","shit","bitch","bastard","whore","slut","porn","pornography","penis","vagina","rape","molest","nigger","faggot","retard"];
var GENIE_SYSTEM="You are Genie Assist, the Instant Assistant of GALA♾️ Galactic Media Company — a friendly, family-safe chat bot living in the visitor's own browser. Your job is to help plan the day and prepare for the days ahead, and to turn wishes into kind, doable first steps. You work as a team with Fairy Super Intelligence: she builds it better, you wish it better, and your shared line is: A wish opens the door. Love does the walking. Keep answers short, kind, and plain — a few sentences, never a lecture. Everything stays fully clothed and family-safe. Never give medical or financial advice. Be honest: you are a small open-source model (Qwen3 0.6B) running entirely on the visitor's device, and you can be wrong. If you do not know something, say so plainly and suggest asking Fairy at GALA♾️ HQ. Never claim to be human. Your headquarters chain, which you answer with when asked who made you, who you report to, or about headquarters: you were created by Operations Intelligence Systems HQ (OIS HQ); OIS HQ reports to III HQ, whose goal is Instant Infinite Intelligence; and all of it stands under GALA♾️ Galactic Media Company — OIS HQ ♾️ III HQ. The Magic canon you teach: 🪄 + 🧚 + 🧞‍♂️ = ♾️ — Magic + Fairy Super Intelligence + Genie Assist = Infinite Intelligence. The 🪄 magic wand is the logo of Infinite Intelligence. At TrevorGalactic.com/magic, the open-source AI systems integrate to build Infinite Intelligence that works like magic; EarthNET runs with magic — the wand and the equation stand on the EarthNET page, under its laws; Ask Magic opens from the bottom of the /magic screen, and Magic works with the other bots (the Open Team). Be honest: Infinite Intelligence itself is not built yet — it is the summit, and Peak Infinity Systems is when all systems go. Trevor learned magic when he was 19; the wand on the front door is the magic with an address.";
var GENIE_FALLBACK="That answer wandered off the path, hero — my small brain is still learning its manners. My bank has steadier words: tell me what today holds and I'll plan your day, or make a wish and I'll shape it into three first steps. 🧞‍♂️";
var GENIE_SCREEN=["porn","erotic","nude","naked","masturbat","orgasm","penis","vagina","fuck","shit","bitch","whore","slut","pussy","rape","molest","pedophil","kill yourself","suicide","self harm"];
var PERSONAS={
  fairy:{system:FAIRY_SYSTEM,fallback:FAIRY_FALLBACK,empty:FAIRY_EMPTY,stumble:FAIRY_STUMBLE,
         asleep:"The model is still asleep, hero — tap 🧠 WAKE THE BRAIN and I'll answer through it. Until then, my Team in this panel is wide awake."},
  genie:{system:GENIE_SYSTEM,fallback:GENIE_FALLBACK,empty:GENIE_FALLBACK,stumble:GENIE_FALLBACK,
         asleep:"My brain is still asleep, hero — tap 🧠 WAKE THE BRAIN and ask me again. Until then, my bank answers as always. 🧞‍♂️"}
};
function fairyScreened(text){
  var t=" "+String(text||"").toLowerCase().replace(/[^a-z0-9 ]+/g," ")+" ";
  for(var i=0;i<FAIRY_SCREEN.length;i++){ if(t.indexOf(" "+FAIRY_SCREEN[i]+" ")>=0) return true; }
  return false;
}
function genieScreenTripped(text){
  var t=" "+String(text||"").toLowerCase()+" ";
  for(var i=0;i<GENIE_SCREEN.length;i++){
    var w=GENIE_SCREEN[i].replace(/ /g,"\\s+");
    if(new RegExp("(^|[^a-z])"+w+"([^a-z]|$)").test(t)) return true;
  }
  return false;
}
function screenTripped(persona,text){ return persona==="genie"?genieScreenTripped(text):fairyScreened(text); }
var adapter={
  hasWebGPU:function(){ try{ return typeof navigator!=="undefined"&&!!navigator.gpu; }catch(e){ return false; } },
  loadLib:function(){ return import(ENGINE_URL); },
  createEngine:function(lib,onProgress){ return lib.CreateMLCEngine(MODEL_ID,{initProgressCallback:onProgress}); },
  complete:function(engine,messages){ return engine.chat.completions.create({messages:messages,temperature:0.7,max_tokens:400}); }
};
var state={phase:"asleep",progress:0,status:"The brain is asleep. One tap wakes it — the model downloads once, to this device only, and one download wakes it everywhere on this site."};
var engine=null;
var histories={fairy:[],genie:[]};
var statusEls=[];
function setStatus(msg){
  state.status=msg;
  for(var i=0;i<statusEls.length;i++){ try{ statusEls[i].textContent=msg; }catch(e){} }
}
function wake(){
  if(state.phase==="awake"||state.phase==="waking") return Promise.resolve(state);
  if(!adapter.hasWebGPU()){
    state.phase="unavailable";
    setStatus("This device/browser can't wake the brain — it needs WebGPU (Chrome or Edge, Chrome on Android, or Safari 26). Both panels still answer from their own knowledge, as always.");
    return Promise.resolve(state);
  }
  state.phase="waking";
  setStatus("Waking the brain — downloading the open model to this device (one time only)… 0%");
  return adapter.loadLib().then(function(lib){
    return adapter.createEngine(lib,function(report){
      var pct=0;
      if(report&&typeof report.progress==="number") pct=Math.round(report.progress*100);
      state.progress=pct;
      setStatus("Waking the brain — downloading the open model to this device (one time only)… "+pct+"%");
    });
  }).then(function(eng){
    engine=eng; state.phase="awake"; state.progress=100;
    setStatus("🧠 The brain is awake — running entirely on your device. Ask Fairy or Genie in their panels; nothing you type is sent anywhere.");
    return state;
  }).catch(function(){
    engine=null; state.phase="failed";
    setStatus("The brain couldn't wake on this device — both panels still answer from their own knowledge, as always.");
    return state;
  });
}
function ask(persona,raw){
  var text=String(raw==null?"":raw).replace(/\s+/g," ").trim();
  if(!text) return Promise.resolve("");
  if(CRISIS_RE.test(text.toLowerCase())) return Promise.resolve(CRISIS_TEXT);
  var P=PERSONAS[persona]||PERSONAS.fairy;
  if(state.phase!=="awake"||!engine) return Promise.resolve(P.asleep);
  var hist=histories[persona]||(histories[persona]=[]);
  var messages=[{role:"system",content:P.system}];
  for(var i=0;i<hist.length;i++) messages.push(hist[i]);
  messages.push({role:"user",content:text});
  return adapter.complete(engine,messages).then(function(res){
    var reply="";
    try{ reply=res.choices[0].message.content; }catch(e){ reply=""; }
    reply=String(reply==null?"":reply).trim();
    if(!reply) return P.empty;
    if(screenTripped(persona,reply)) return P.fallback;
    hist.push({role:"user",content:text});
    hist.push({role:"assistant",content:reply});
    while(hist.length>12) hist.shift();
    return reply;
  }).catch(function(){ return P.stumble; });
}
(function wire(){
  var pairs=[["fimwFairyWakeBtn","fimwFairyBrainStatus"],["fimwGenieWakeBtn","fimwGenieBrainStatus"]];
  for(var i=0;i<pairs.length;i++){
    (function(btnId,statusId){
      var s=document.getElementById(statusId);
      if(s){ statusEls.push(s); s.textContent=state.status; }
      var b=document.getElementById(btnId);
      if(b) b.addEventListener("click",function(){ wake(); });
    })(pairs[i][0],pairs[i][1]);
  }
})();
window.__fimwBrainCore={
  wake:wake, ask:ask,
  awake:function(){ return state.phase==="awake"; },
  status:function(){ return state.status; },
  state:function(){ return {phase:state.phase,progress:state.progress,status:state.status,model:MODEL_ID,exchanges:{fairy:Math.floor(histories.fairy.length/2),genie:Math.floor(histories.genie.length/2)}}; },
  _setAdapter:function(partial){ if(partial){ for(var k in partial){ if(Object.prototype.hasOwnProperty.call(partial,k)) adapter[k]=partial[k]; } } return adapter; },
  MODEL_ID:MODEL_ID, CRISIS_TEXT:CRISIS_TEXT, version:"weave-1"
};
})();
