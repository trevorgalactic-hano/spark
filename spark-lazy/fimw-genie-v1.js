/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="fimw-genie-script"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

/* ===== 🧞‍♂️ GENIE ASSIST — THE ASSISTANT PAIR (Trevor, Dec 2, 2026) =====
   "An all over TrevorGalactic.com add a 🧞‍♂️ button and a 🧚 button —
   for genie 🧞‍♂️ assistant help click genie, for fairy 🧚 super
   intelligence click fairy. One on the left hand side of the screen,
   the other on the right hand side of screen."
   Fairy's launcher stands on the LEFT and her Messenger opens on the
   RIGHT — untouched. Genie's launcher mirrors hers from the RIGHT
   side, and his panel rides the same right-edge idiom one stack-step
   below hers, so her open Messenger covers his button cleanly. ONE
   PANEL AT A TIME: opening either assistant closes the other (Fairy's
   togglePanel closes Genie; Genie closes Fairy via __fairyClosePanel).
   His engine is the /genie engine in miniature: the same 🪄 three
   magic wishes (same day-seed, so the same wishes greet you here as
   at his full desk), wishes shaped into Wish 1 · Wish 2 · Wish 3, a
   compact day plan from the visitor's own words, the topic bank, an
   honest "I don't know" + the GALA♾️ HQ gate — and he is a chat bot
   and says so plainly when asked. Care law stands first, always:
   crisis → the verbatim care.crisis text (988 first), nothing else.
   The panel keeps NOTHING: no storage reads or writes of his own. */
(function(){
"use strict";
var btn=document.getElementById("fimwGenieBtn");
var panel=document.getElementById("fimwGeniePanel");
var msgsEl=document.getElementById("fimwGenieMsgs");
var wishesEl=document.getElementById("fimwGenieWishes");
var sendRow=document.getElementById("fimwGenieSendRow");
var inputEl=document.getElementById("fimwGenieInput");
var closeBtn=document.getElementById("fimwGenieClose");
if(!btn||!panel||!msgsEl) return;
var CRISIS_TEXT="I hear you, hero, and I care about you. Please call or text 988 right now — caring people are there, day and night. Tell a trusted adult or your care team today, too. You matter to this galaxy, and you do not have to carry this alone. 💛";
function careCheck(text){
  var t=" "+String(text||"").toLowerCase()+" ";
  if(/(kill myself|suicide|hurt myself|self harm|end it all|want to die|harm myself)/.test(t)) return CRISIS_TEXT;
  return null;
}
function wishTextOf(raw){
  var m=String(raw||"").match(/i wish(?:\s+for|\s+to|\s+that)?\s+(.+)/i);
  if(m) return m[1].replace(/[\s.!?]+$/,"");
  return null;
}
var GENIE_BANK={
  greeting:"Well met, hero! 🧞‍♂️ Genie Assist at your service — the Instant Assistant, working with 🧚 Fairy Super Intelligence. Tell me what today holds and I'll plan your day — or make a wish, and I'll turn it into three first steps. She builds it better; I wish it better; together, we get it done.",
  thanks:"You are very welcome, hero. Shaping a good day is the best part of my lamp. Come back whenever the day needs a plan — or a wish needs legs. 🧞‍♂️",
  identity:"Plainly and happily: I'm Genie Assist, a chat bot — the Instant Assistant of GALA♾️, created by Operations Intelligence Systems HQ for the Inspire device. I'm not a person, and I won't pretend to be one. What I can promise is honest work: I turn wishes into first steps, I help you plan your day, and I work as a team with 🧚 Fairy Super Intelligence.",
  wishes:{
    dream:"✨ A wish worth granting — I can feel the hope in it, hero. Here is the honest magic: a wish opens the door; you do the walking. Three steps through it:",
    steps:[
      "Wish 1 · Say it plainly — write the wish in one sentence, where you'll see it every day. A wish you can read is a wish you can follow.",
      "Wish 2 · Shrink it to today — find the smallest first step hiding inside the wish, and take just that one step today.",
      "Wish 3 · Tell your team — share the wish with family or a friend. Wishes grow stronger with witnesses, and help arrives where it's invited."
    ]
  },
  learning:{
    dream:"✨ Your wish: to learn and grow — the wish every hero starts with. Knowledge loves a wish, and it loves a routine even more.",
    steps:[
      "Wish 1 · Pick one small thing to learn today — one page, one lesson, one new word. Small and daily beats big and someday.",
      "Wish 2 · Ask a question out loud — to a teacher, to Fairy at her full desk, or right here. Questions are doors; asking opens them.",
      "Wish 3 · Teach it back tonight — tell someone at home what you learned. Teaching is how learning moves in for good."
    ]
  },
  music:{
    dream:"✨ Your wish: music in your life — a wish this galaxy was built on. Trevor made seven albums by hand, one song at a time; your song starts the same way.",
    steps:[
      "Wish 1 · Hum the first line today — a melody, a lyric, anything. Songs begin as small sounds made bravely.",
      "Wish 2 · Give it ten minutes — sing it, play it, or shape it in Spark, the digital audio workspace where songs save as .jam files.",
      "Wish 3 · Share it with one kind listener — music grows when it is heard. Start with family; family is the first audience."
    ]
  },
  family:{
    dream:"✨ Your wish: your family safe and close — that is my deepest wish too, hero: for all the families of Earth to be protected.",
    steps:[
      "Wish 1 · Stay in the circle — hero names only online, and never share your real name, school, address, or location.",
      "Wish 2 · Make the plan together — agree on who to call and where to meet if anything ever feels wrong. A plan made calmly works calmly.",
      "Wish 3 · Check in with kindness — one message to family today. Protection is built out of small, daily care."
    ]
  },
  planet:{
    dream:"✨ Your wish: a cleaner, greener Earth — the wish the Fairy and I protect together. The wish shows what the river could be; our hands do the rest.",
    steps:[
      "Wish 1 · Pick your ground — one corner of Earth that is yours to tend: a yard, a street, a shore. Guardianship starts with one place.",
      "Wish 2 · Do one true thing today — plant something, save water, carry out what doesn't belong. One true thing, done, beats ten imagined.",
      "Wish 3 · Bring one more pair of hands — a friend, a sibling, a neighbor. The planet is protected the family way: together."
    ]
  },
  work:{
    dream:"✨ Your wish: good work that matters — a wish with dignity in it. Work finds the ones who prepare a place for it.",
    steps:[
      "Wish 1 · Name the work — write down the job or task you'd love to be trusted with, in one plain sentence.",
      "Wish 2 · Build one proof — one small finished thing that shows what you can do. Finished beats promised, every time.",
      "Wish 3 · Ask one door to open — tell one person what you're looking for. Most work arrives through a person who knows your name."
    ]
  },
  fallback:"Honest answer, hero: I don't know that one yet — and a wish can't invent what isn't true. Fairy at GALA♾️ HQ keeps the deeper answers, so the HQ gate is the wise next step. Meanwhile, tell me what today holds and I'll plan your day — or make a wish, and I'll turn it into three first steps. 🧞‍♂️"
};
var GENIE_TOPICS=[
  {key:"learning",words:["learn","study","school","homework","class","college","read","book","lesson","teach"]},
  {key:"music",words:["music","song","sing","sang","album","guitar","piano","melody","band"]},
  {key:"family",words:["family","safe","safety","protect","mom","dad","mother","father","kids","children","brother","sister"]},
  {key:"planet",words:["planet","earth","tree","forest","river","water","ocean","garden","recycle","clean up","nature","animal"]},
  {key:"work",words:["job","jobs","work","career","interview","boss","hire"]},
  {key:"wishes",words:["wish","dream","goal","hope","someday","want to be","want to become"]}
];
var DAY_WORDS=["day","today","plan","schedule","morning"];
function hasWord(t,w){ return new RegExp("(^|\\s)"+w+"(\\s|$|[^a-z])").test(" "+t+" "); }
/* 🪄 THREE MAGIC WISHES — the same bank and day-seed as /genie, so the
   same three wishes greet you here as at his full desk. */
var GENIE_WISHES={
  day:[
    "may it open gently, move kindly, and close with something you're glad you did.",
    "may the small things go smoothly, and the big things feel smaller than they looked.",
    "may you find one quiet minute that's all yours — and may it refill you for the rest."
  ],
  home:[
    "may it stay warm, safe, and full of people who look out for each other.",
    "may every door open to kindness, and every table have room for one more.",
    "may the chores feel light, the rooms feel calm, and everyone under its roof rest well tonight."
  ],
  work:[
    "may your effort be seen, your hands be steady, and your team have your back.",
    "may the hard task come apart into easy pieces, one honest step at a time.",
    "may you finish one thing you're proud of — finished beats promised, every time."
  ]
};
function genieDaySeed(str){
  var h=2166136261;
  for(var i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,16777619); }
  return h>>>0;
}
function todaysWishes(when){
  var now=when||new Date();
  var key=now.getFullYear()+"-"+(now.getMonth()+1)+"-"+now.getDate();
  function pickW(arr,salt){ return arr[genieDaySeed("genie-wishes|"+key+"|"+salt)%arr.length]; }
  return [
    {icon:"☀️",label:"A wish for your day",text:pickW(GENIE_WISHES.day,"day")},
    {icon:"🏠",label:"A wish for your home",text:pickW(GENIE_WISHES.home,"home")},
    {icon:"💼",label:"A wish for your work",text:pickW(GENIE_WISHES.work,"work")}
  ];
}
function renderWishes(){
  if(!wishesEl) return;
  var wishes=todaysWishes();
  var h="<span class=\"gw-head\">🪄 THREE MAGIC WISHES</span>";
  for(var i=0;i<wishes.length;i++){
    h+="<p class=\"wish\"><b>"+wishes[i].icon+" "+wishes[i].label+": </b>"+wishes[i].text+"</p>";
  }
  wishesEl.innerHTML=h;
}
/* 🗓️ THE DAY PLAN in miniature — the visitor's own named items, in
   their order, shaped into Morning · Midday · Evening. Nothing is
   invented; empty parts of the day get a gentle idea, framed as one. */
var DAY_FRAMES=[
  "begin with the smallest first step, and let starting be the win",
  "keep it kind and steady — one true step at a time",
  "a glass of water first, then begin: small fuel, big difference",
  "do just the next thing, and let the rest wait its turn",
  "five calm minutes to start beats an hour of hurry"
];
var DAY_IDEAS={
  morning:"an idea, if you like: a glass of water first, and a calm look at the day ahead",
  midday:"an idea, if you like: a bite to eat and a short rest — the afternoon goes better fueled",
  evening:"an idea, if you like: lay out tomorrow's first thing, then let the day close gently"
};
function dayItems(raw){
  var s=" "+String(raw||"")+" ";
  s=s.replace(/\b(today i|today|my day is|my day|the day|i have to|i have|i need to|i need|i've got to|ive got to|i got to|got to|have to|have|need to|need|i want to|i want|i will|i'll|ill|i'm going to|im going to|going to|the plan is|plan is|plan|my schedule is|schedule is|schedule|please help me|help me|can you|could you|genie|this morning|in the morning|morning|and then|then|also|first|next|after that|afterwards)\b/gi," ");
  var parts=s.split(/[,;.]|\band\b/i);
  var out=[];
  for(var i=0;i<parts.length;i++){
    var p=parts[i].replace(/\s+/g," ").trim();
    if(p.indexOf(":")>0&&p.indexOf(":")<24) p=p.slice(p.indexOf(":")+1).trim();
    if(p.length<3) continue;
    out.push(p.charAt(0).toUpperCase()+p.slice(1));
  }
  return out;
}
function nextStepLine(firstItem){
  if(firstItem) return "▶ What to do next, with 🧚 Fairy: "+firstItem+" — just that one step first. Fairy builds it better, I wish it better, and the rest of the plan follows.";
  return "▶ What to do next, with 🧚 Fairy: a glass of water first, and a calm look at what's coming — one small true step, and the days ahead have begun.";
}
function dayPlan(raw){
  var items=dayItems(raw);
  var w=wishTextOf(raw);
  var wish=w?("to "+w):(items.length?"everything you named, carried at a kind pace":"a good day, well spent");
  var n=items.length;
  var cut1=Math.ceil(n/3), cut2=Math.ceil((2*n)/3);
  var groups=[
    {icon:"☀️ MORNING",list:items.slice(0,cut1),idea:DAY_IDEAS.morning},
    {icon:"🌤️ MIDDAY",list:items.slice(cut1,cut2),idea:DAY_IDEAS.midday},
    {icon:"🌙 EVENING",list:items.slice(cut2),idea:DAY_IDEAS.evening}
  ];
  var lines=["🗓️ YOUR DAY PLAN","✨ Today's wish: "+wish+".",""];
  var fi=0;
  for(var g=0;g<groups.length;g++){
    lines.push(groups[g].icon);
    if(groups[g].list.length){
      for(var k=0;k<groups[g].list.length;k++){ lines.push("· "+groups[g].list[k]+" — "+DAY_FRAMES[fi%DAY_FRAMES.length]+"."); fi++; }
    } else { lines.push("· Nothing named here — "+groups[g].idea+"."); }
    lines.push("");
  }
  lines.push("That's the day, shaped from your own words — I added nothing you didn't give me. A wish opens the door. Love does the walking. 🧞‍♂️");
  lines.push(nextStepLine(items.length?items[0]:null));
  return lines.join("\n");
}
function genieAnswer(raw){
  var care=careCheck(raw);
  if(care) return care;
  var t=" "+String(raw||"").toLowerCase().trim()+" ";
  if(!String(raw||"").trim()) return "Tell me what today holds, hero — or make a wish — and I'll answer in wishes and steps. 🧞‍♂️";
  if(/(are you|you are|what are you|who are you).*(bot|robot|real|human|person|ai)\b/.test(t)||/\b(bot|robot)\b/.test(t)) return GENIE_BANK.identity;
  if(/\b(thank|thanks|thx)\b/.test(t)) return GENIE_BANK.thanks;
  for(var d=0;d<DAY_WORDS.length;d++){ if(hasWord(t,DAY_WORDS[d])) return dayPlan(raw); }
  if(/^\s*(hi|hello|hey|greetings|good morning|good afternoon|good evening)\b/.test(t)) return GENIE_BANK.greeting;
  var topic=null;
  for(var i=0;i<GENIE_TOPICS.length&&!topic;i++){
    for(var j=0;j<GENIE_TOPICS[i].words.length;j++){
      if(t.indexOf(GENIE_TOPICS[i].words[j])!==-1){ topic=GENIE_BANK[GENIE_TOPICS[i].key]; break; }
    }
  }
  if(!topic&&wishTextOf(raw)) topic=GENIE_BANK.wishes;
  if(!topic) return GENIE_BANK.fallback;
  var w=wishTextOf(raw);
  var dream=topic.dream;
  if(topic===GENIE_BANK.wishes&&w) dream="✨ Your wish: "+w+" — a fine wish, hero. Here is the honest magic: a wish opens the door; you do the walking. Three steps through it:";
  return dream+"\n\n"+topic.steps.join("\n");
}
var greeted=false;
function pushMsg(who,body){
  var d=document.createElement("div");
  d.className="fimw-msg "+(who==="me"?"me":"them");
  d.textContent=body;
  msgsEl.appendChild(d);
  msgsEl.scrollTop=msgsEl.scrollHeight;
}
function isOpen(){ return panel.classList.contains("open"); }
function closeGenie(){
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden","true");
}
function openGenie(){
  if(typeof window.__fairyClosePanel==="function"){ window.__fairyClosePanel(); }
  else { var fp=document.getElementById("fimwPanel"); if(fp){ fp.classList.remove("open"); fp.setAttribute("aria-hidden","true"); } }
  panel.classList.add("open");
  panel.setAttribute("aria-hidden","false");
  if(!greeted){ greeted=true; renderWishes(); pushMsg("bot",GENIE_BANK.greeting); }
  if(inputEl){ try{ inputEl.focus(); }catch(e){} }
}
function ask(text){
  var body=String(text||"").trim();
  if(!body) return "";
  var care=careCheck(body);
  if(care){ pushMsg("me",body); pushMsg("bot",care); return care; }
  var core=window.__fimwBrainCore;
  if(core&&core.awake()){
    /* 🧠 THE WEAVE: awake, his one bar routes model-first through the
       shared brain (his own system prompt), exactly as at his desk —
       the bank above stays the road while the brain sleeps, and the
       crisis screen already stood first, verbatim, before this. */
    pushMsg("me",body);
    var typing=document.createElement("div");
    typing.className="fimw-msg them"; typing.style.color="#9fb6bd";
    typing.textContent="✍️ Genie is thinking…";
    msgsEl.appendChild(typing); msgsEl.scrollTop=msgsEl.scrollHeight;
    return core.ask("genie",body).then(function(ans){ typing.remove(); pushMsg("bot",ans); return ans; });
  }
  pushMsg("me",body);
  var ans=genieAnswer(body);
  pushMsg("bot",ans);
  return ans;
}
btn.addEventListener("click",function(){ if(isOpen()) closeGenie(); else openGenie(); });
if(closeBtn) closeBtn.addEventListener("click",closeGenie);
if(sendRow) sendRow.addEventListener("submit",function(ev){
  ev.preventDefault();
  var v=inputEl?inputEl.value.trim():"";
  if(!v) return;
  inputEl.value="";
  ask(v);
});
/* ===== ❓ GENIE ASK BOX (Trevor, Dec 3, 2026) =====
   The Ask box in Genie's panel: his answer arrives as an on-screen
   pop-up (window.__fimwAskPop). Routing reuses his own smarts first —
   careCheck (crisis → the verbatim 988 care text above), then
   genieAnswer (wishes, day plan, topic bank). When his bank honestly
   doesn't know (the ask returns his fallback line), he ESCALATES to
   Fairy per the standing teamwork doctrine — window.__fimwFairyAnswer,
   her own ask path — and the pop-up says so in his voice:
   "I asked Fairy — …". If Fairy doesn't know either, her honest
   don't-know (with the GALA♾️ HQ gate) is what stands; nothing is
   invented. Nothing is stored; the pop-up is DOM-only. */
(function wireGenieAsk(){
  var form=document.getElementById("fimwGenieAskForm");
  var inp=document.getElementById("fimwGenieAskInput");
  if(!form||!inp) return;
  form.addEventListener("submit",function(ev){
    ev.preventDefault();
    var q=inp.value.trim(); if(!q) return;
    inp.value="";
    var care=careCheck(q);
    if(care){ if(window.__fimwAskPop) window.__fimwAskPop.show("genie",{name:"🧞‍♂️ Genie cares",question:q,body:care,note:"💛 Care first, always — 988, day and night."}); return; }
    var mine=genieAnswer(q);
    if(mine!==GENIE_BANK.fallback){
      if(window.__fimwAskPop) window.__fimwAskPop.show("genie",{name:"🧞‍♂️ Genie explains",question:q,body:mine,note:"🧞‍♂️ Genie's answer, from his own bank — presented on screen, saved nowhere."});
      return;
    }
    if(window.__fimwAskPop) window.__fimwAskPop.show("genie",{name:"🧞‍♂️ Genie is asking Fairy…",question:q,body:"✍️ That one's beyond my lamp, hero — asking 🧚 Fairy…",note:""});
    var fairyAsk=window.__fimwFairyAnswer;
    if(typeof fairyAsk!=="function"){
      if(window.__fimwAskPop) window.__fimwAskPop.show("genie",{name:"🧞‍♂️ Genie explains",question:q,body:mine,note:""});
      return;
    }
    fairyAsk(q).then(function(res){
      if(!window.__fimwAskPop) return;
      var body="I asked Fairy — "+(res&&res.text?res.text:mine);
      window.__fimwAskPop.show("genie",{name:"🧞‍♂️ Genie asked Fairy 🧚",question:q,body:body,note:"🧞‍♂️ Genie didn't know, so he asked Fairy — teamwork, the GALA♾️ way."});
    });
  });
})();
/* Outside tap closes Genie's panel (his ✕ rides in the panel head). */
document.addEventListener("click",function(ev){
  if(!isOpen()) return;
  var t=ev.target;
  if(t&&t.closest&&(t.closest("#fimwGeniePanel")||t.closest("#fimwGenieBtn")||t.closest("#fimwAskPop"))) return;
  closeGenie();
});
/* Swipe to close: his panel rides the RIGHT edge like Fairy's, so it
   follows a rightward drag toward the edge and closes past 70px —
   and a leftward flick past 70px closes it too (Trevor's mirror). */
(function(){ var sx=0,sy=0,dx=0,drag=false;
panel.addEventListener("touchstart",function(ev){ if(ev.touches.length!==1) return; sx=ev.touches[0].clientX; sy=ev.touches[0].clientY; dx=0; drag=true; panel.style.transition="none"; },{passive:true});
panel.addEventListener("touchmove",function(ev){ if(!drag) return; dx=ev.touches[0].clientX-sx; var dy=ev.touches[0].clientY-sy; if(dx>0&&Math.abs(dx)>Math.abs(dy)) panel.style.transform="translateX("+dx+"px)"; },{passive:true});
function endSwipe(){ if(!drag) return; drag=false; panel.style.transition=""; panel.style.transform=""; if(dx>70||dx<-70) closeGenie(); }
panel.addEventListener("touchend",endSwipe); panel.addEventListener("touchcancel",endSwipe);
})();
window.GenieWidget={open:openGenie,close:closeGenie,ask:ask,brain:{
  awake:function(){ return !!(window.__fimwBrainCore&&window.__fimwBrainCore.awake()); },
  status:function(){ return window.__fimwBrainCore?window.__fimwBrainCore.status():""; },
  wake:function(){ return window.__fimwBrainCore?window.__fimwBrainCore.wake():Promise.resolve(null); },
  ask:function(text){
    var body=String(text==null?"":text).trim();
    if(!body) return Promise.resolve("");
    var care=careCheck(body);
    if(care) return Promise.resolve(care);
    var core=window.__fimwBrainCore;
    if(core&&core.awake()) return core.ask("genie",body);
    return Promise.resolve(genieAnswer(body));
  },
  state:function(){ return window.__fimwBrainCore?window.__fimwBrainCore.state():{phase:"asleep"}; },
  _setAdapter:function(a){ if(window.__fimwBrainCore) window.__fimwBrainCore._setAdapter(a); }
}};
})();
