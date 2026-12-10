/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="fimw-script"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

(function(){
"use strict";
var SB_URL="https://ybfqhbbpntfsvzkixrmd.supabase.co";
var SB_KEY="sb_publishable_eql-gimqJiKlIG7jFeb5ew_uw_QuQa1";
var strip=document.getElementById("fimwStrip");
var panel=document.getElementById("fimwPanel");
var viewList=document.getElementById("fimwViewList");
var viewThread=document.getElementById("fimwViewThread");
var msgsEl=document.getElementById("fimwMsgs");
var sendRow=document.getElementById("fimwSendRow");
var inputEl=document.getElementById("fimwInput");
if(!strip||!panel) return;
var sb=null, me=null, myName="", friends=[], online={}, unread={}, totalUnread=0, stripOpen=false;
var curFriend=null, curRoom=null, threadChan=null, threadPoll=null, seenIds={};
var TEAM=null, curBot=null, botChats={};
var brainMode=false, brainChat=[];
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
function roomFor(a,b){ var p=[String(a),String(b)].sort(function(x,y){return x.toLowerCase()<y.toLowerCase()?-1:1;}); return "dmn:"+p.map(function(x){return encodeURIComponent(x);}).join(":"); }
function lastReadAll(){ try{ return JSON.parse(localStorage.getItem("fairyimLastReadV1")||"{}"); }catch(e){ return {}; } }
function markRead(name){ try{ var lr=lastReadAll(); lr[name]=new Date().toISOString(); localStorage.setItem("fairyimLastReadV1",JSON.stringify(lr)); }catch(e){} unread[name]=0; recount(); }
function recount(){ totalUnread=0; Object.keys(unread).forEach(function(k){ totalUnread+=unread[k]||0; }); }
function loadFriendsLocal(){ try{ var f=JSON.parse(localStorage.getItem("fairyimFriendsV1")||"[]"); if(Array.isArray(f)) friends=f.filter(function(x){return x&&x.name;}); }catch(e){} }
function initials(n){ var p=String(n||"?").trim().split(/\s+/); return ((p[0]||"?").charAt(0)+((p[1]||"").charAt(0))).toUpperCase(); }
function timeOf(iso){ try{ return new Date(iso).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"}); }catch(e){ return ""; } }
function pick(a){ return a[Math.floor(Math.random()*a.length)]; }
function ctHour(){ try{ return parseInt(new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",hour12:false}).format(new Date()),10)%24; }catch(e){ return new Date().getHours(); } }
function botOnline(b){ var h=ctHour(); if(b.shift==="always") return true; if(b.shift==="A") return h>=6&&h<14; if(b.shift==="B") return h>=14&&h<22; return false; }
function superOnline(i){ var epochH=Math.floor(Date.now()/3600000); return ((epochH+i)%4)!==0; }
function loadBotChats(){ try{ botChats=JSON.parse(localStorage.getItem("fairyimBotChatsV1")||"{}"); }catch(e){ botChats={}; } }
function saveBotChats(){ try{ localStorage.setItem("fairyimBotChatsV1",JSON.stringify(botChats)); }catch(e){} }
function renderStrip(){
  if(!me){ strip.innerHTML="<a class=\"fimw-chip\" href=\"/signin\">🧚 Fairy IM — Sign In</a>"; return; }
  var h="<button type=\"button\" class=\"fimw-chip\" id=\"fimwChip\">🧚 Messages"+(totalUnread>0?" <span class=\"fimw-badge\">"+totalUnread+"</span>":"")+"</button>";
  friends.forEach(function(f){
    var u=unread[f.name]||0, on=!!online[String(f.name).toLowerCase()];
    h+="<button type=\"button\" class=\"fimw-bub\" data-friend=\""+esc(f.name)+"\" title=\""+esc(f.name)+"\">"
      +"<span class=\"fimw-face\">"+esc(initials(f.name))+"</span>"
      +(u>0?"<span class=\"fimw-badge\">"+u+"</span>":"")
      +"<span class=\"fimw-dot\" style=\"display:"+(on?"block":"none")+"\"></span>"
      +"<span class=\"fimw-name\">"+esc(f.name)+"</span></button>";
  });
  strip.innerHTML=h;
  var chip=document.getElementById("fimwChip");
  if(chip) chip.addEventListener("click",function(){ togglePanel(true); });
  strip.querySelectorAll(".fimw-bub").forEach(function(b){
    b.addEventListener("click",function(){ togglePanel(true); openThread(b.getAttribute("data-friend")); });
  });
  if(totalUnread>0) strip.classList.add("open"); else if(!stripOpen) strip.classList.remove("open");
}
function teamRowsHTML(){
  if(!TEAM) return "";
  var h="<div class=\"fimw-teamhead\">🧚 Fairy Team — always here</div>";
  h+="<p class=\"fimw-note\" style=\"margin:0\">When friends and family are offline, the Team keeps you company. Ask a Super for their tale — or how they became a hero. Villains are never on Fairy. 🛡️</p>";
  var shown=0;
  TEAM.supers.forEach(function(s,i){
    if(!superOnline(i)||shown>=6) return; shown++;
    h+="<button type=\"button\" class=\"fimw-friend\" data-bot=\"super:"+i+"\">"
      +"<img src=\""+esc(s.img)+"\" alt=\"\" style=\"width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid rgba(201,162,39,.7);flex:none\">"
      +"<span class=\"fn\"><b>"+esc(firstNameOf(s.name))+"</b><span>"+esc(s.alias&&s.alias!==s.name&&!/\s/.test(s.alias)?s.alias:'')+"</span></span>"
      +"<span class=\"fimw-fdot on\"></span></button>";
  });
  shown=0;
  TEAM.bots.forEach(function(b,i){
    if(!botOnline(b)||shown>=8) return; shown++;
    h+="<button type=\"button\" class=\"fimw-friend\" data-bot=\"bot:"+i+"\">"
      +"<span class=\"fimw-face\" style=\"font-size:1.1rem\">"+esc(b.emoji)+"</span>"
      +"<span class=\"fn\"><b>"+esc(firstNameOf(b.name))+"</b><span>"+esc(b.role)+"</span></span>"
      +"<span class=\"fimw-fdot on\"></span></button>";
  });
  return h;
}
function renderList(){
  var h="";
  if(!me){
    h+="<p class=\"fimw-note\">Sign in with your free GALA account and your Fairy messages ride with you on every page.</p>"
      +"<a class=\"fimw-signin\" href=\"/signin\">Sign In</a>"
      +"<a class=\"fimw-linkbtn\" href=\"/signup\">Sign Up Free</a>";
  } else {
    if(!friends.length){
      h+="<p class=\"fimw-note\">No friends yet, hero. Add friends by hero name in the full messenger — your list then rides with you everywhere.</p>";
    }
    friends.forEach(function(f){
      var u=unread[f.name]||0, on=!!online[String(f.name).toLowerCase()];
      h+="<button type=\"button\" class=\"fimw-friend\" data-friend=\""+esc(f.name)+"\">"
        +"<span class=\"fimw-face\">"+esc(initials(f.name))+"</span>"
        +"<span class=\"fn\"><b>"+esc(f.name)+"</b><span>"+(on?"Online now 🟢":"Super in the galaxy")+"</span></span>"
        +(u>0?"<span class=\"fimw-badge\">"+u+"</span>":"")
        +"<span class=\"fimw-fdot"+(on?" on":"")+"\"></span></button>";
    });
    h+="<a class=\"fimw-linkbtn\" href=\"/fairy-im\">Open the full Messenger 🧚</a>";
    h+="<p class=\"fimw-note\">Hero names only — Fairy IM never shares your location. District Law stands: kind words, family-safe, always.</p>";
  }
  h+=brainRowHTML()+teamRowsHTML();
  viewList.innerHTML=h;
  viewList.querySelectorAll("[data-friend]").forEach(function(b){
    b.addEventListener("click",function(){ openThread(b.getAttribute("data-friend")); });
  });
  viewList.querySelectorAll("[data-brain]").forEach(function(b){
    b.addEventListener("click",function(){ openBrainThread(); });
  });
  viewList.querySelectorAll("[data-bot]").forEach(function(b){
    b.addEventListener("click",function(){
      var parts=b.getAttribute("data-bot").split(":");
      var ent=parts[0]==="super"?TEAM.supers[parseInt(parts[1],10)]:TEAM.bots[parseInt(parts[1],10)];
      openBot(ent, parts[0]);
    });
  });
}
function showView(thread){
  viewList.classList.toggle("on",!thread);
  viewThread.classList.toggle("on",!!thread);
  sendRow.style.display=thread?"flex":"none";
}
function togglePanel(open){
  var willOpen=(typeof open==="boolean")?open:!panel.classList.contains("open");
  panel.classList.toggle("open",willOpen);
  panel.setAttribute("aria-hidden",willOpen?"false":"true");
  if(willOpen){ renderList(); refreshUnread(); var gp=document.getElementById("fimwGeniePanel"); if(gp){ gp.classList.remove("open"); gp.setAttribute("aria-hidden","true"); } }
}
function addMsg(m){
  if(!m||seenIds[m.id]) return; seenIds[m.id]=true;
  var mine=m.hero_name===myName;
  var d=document.createElement("div");
  d.className="fimw-msg "+(mine?"me":"them");
  var body=String(m.body||"");
  if(body.indexOf("img:")===0){ d.innerHTML="<span>📷 A Covered photo — open it in CAP 🧢</span><span class=\"mt\">"+esc(timeOf(m.created_at))+"</span>"; }
  else{ d.innerHTML=esc(body)+"<span class=\"mt\">"+esc(timeOf(m.created_at))+"</span>"; }
  msgsEl.appendChild(d);
  msgsEl.scrollTop=msgsEl.scrollHeight;
}
async function loadThread(){
  if(!sb||!curFriend) return;
  var r=await sb.from("chat_messages").select("id,hero_name,body,created_at").eq("room",curRoom).order("created_at",{ascending:true}).limit(80);
  msgsEl.innerHTML=""; seenIds={};
  (r.data||[]).forEach(addMsg);
  if(!msgsEl.children.length) msgsEl.innerHTML="<p class=\"fimw-note\">No messages yet — say hello, hero! 🧚</p>";
}
function subThread(){
  unsubThread();
  if(!sb||!curRoom) return;
  try{
    threadChan=sb.channel("fimw-"+curRoom).on("postgres_changes",{event:"INSERT",schema:"public",table:"chat_messages",filter:"room=eq."+curRoom},function(p){ addMsg(p.new); if(p.new.hero_name===curFriend) markRead(curFriend); }).subscribe();
  }catch(e){}
  threadPoll=setInterval(async function(){
    if(!curFriend) return;
    var r=await sb.from("chat_messages").select("id,hero_name,body,created_at").eq("room",curRoom).order("created_at",{ascending:false}).limit(15);
    (r.data||[]).slice().reverse().forEach(addMsg);
  },15000);
}
function unsubThread(){
  if(threadChan&&sb){ try{ sb.removeChannel(threadChan); }catch(e){} threadChan=null; }
  if(threadPoll){ clearInterval(threadPoll); threadPoll=null; }
}
function openThread(name){
  if(!name||!me) return;
  curBot=null; brainMode=false; curFriend=name; curRoom=roomFor(myName,name);
  document.getElementById("fimwThreadName").textContent=name;
  document.getElementById("fimwThreadDot").className="fimw-fdot"+(online[name.toLowerCase()]?" on":"");
  showView(true); markRead(name); renderStrip();
  loadThread().then(subThread);
  try{ inputEl.focus(); }catch(e){}
}
/* ===== 🧠 FAIRY'S BRAIN THREAD — THE WEAVE (Trevor, Dec 2, 2026) =====
   The widget mirror of Fairy's Brain on /fairy: a dedicated brain
   thread inside her panel. Crisis is screened FIRST, with the same
   verbatim care text her page carries (988 first) — the model is
   never touched by a crisis ask. While the shared brain sleeps, the
   thread says so honestly and points at the wake bar and her Team;
   awake, asks route model-first through window.__fimwBrainCore with
   her own GAL.SI system prompt, the deterministic surfaces as the
   fallback. The thread lives in memory only — the brain writes NO
   storage, ever (her bot chats keep their own key, as before). */
var FIMW_BRAIN_CRISIS_RE=/(kill myself|suicide|hurt myself|self harm|end it all|want to die|harm myself)/;
var FIMW_BRAIN_CRISIS_TEXT="I hear you, hero, and I care about you. Please call or text 988 right now — caring people are there, day and night. Tell a trusted adult or your care team today, too. You matter to this galaxy, and you do not have to carry this alone. 💛";
function brainRowHTML(){
  var awake=!!(window.__fimwBrainCore&&window.__fimwBrainCore.awake());
  return "<div class=\"fimw-teamhead\">🧠 Fairy's Brain — synthetic intelligence</div>"
    +"<button type=\"button\" class=\"fimw-friend\" data-brain=\"1\">"
    +"<span class=\"fimw-face\" style=\"font-size:1.1rem\">🧠</span>"
    +"<span class=\"fn\"><b>Fairy&rsquo;s Brain</b><span>"+(awake?"Awake on your device — ask her anything":"Asleep — tap in to wake the brain")+"</span></span>"
    +"<span class=\"fimw-fdot"+(awake?" on":"")+"\"></span></button>";
}
function renderBrain(){
  msgsEl.innerHTML=brainChat.map(function(m){
    return "<div class=\"fimw-msg "+(m.w==="me"?"me":"them")+"\">"+esc(m.b)+"</div>";
  }).join("");
  msgsEl.scrollTop=msgsEl.scrollHeight;
}
function brainPush(who,body){ brainChat.push({w:who,b:body}); if(brainMode) renderBrain(); }
function openBrainThread(){
  unsubThread(); curFriend=null; curBot=null; brainMode=true;
  document.getElementById("fimwThreadName").textContent="🧚 Fairy's Brain";
  document.getElementById("fimwThreadDot").className="fimw-fdot"+((window.__fimwBrainCore&&window.__fimwBrainCore.awake())?" on":"");
  showView(true);
  if(!brainChat.length){
    brainPush("bot","🧠 This is my brain, hero — the synthetic intelligence: an open model (Qwen3 0.6B) that runs entirely on your device when you wake it. Tap 🧠 WAKE THE BRAIN at the top of this panel, then ask me anything here. While it sleeps, my Team in this panel answers as always. EXPERIMENTAL — a small brain can be wrong.");
  } else renderBrain();
  try{ inputEl.focus(); }catch(e){}
}
function sendBrainMsg(body){
  brainPush("me",body);
  if(FIMW_BRAIN_CRISIS_RE.test(String(body||"").toLowerCase())){ brainPush("bot",FIMW_BRAIN_CRISIS_TEXT); return Promise.resolve(FIMW_BRAIN_CRISIS_TEXT); }
  var core=window.__fimwBrainCore;
  if(!core||!core.awake()){
    var msg="The model is still asleep, hero — tap 🧠 WAKE THE BRAIN at the top of this panel and I'll answer through it. Until then, my Team in this panel is wide awake.";
    brainPush("bot",msg);
    return Promise.resolve(msg);
  }
  var typing=null;
  if(brainMode){
    typing=document.createElement("div");
    typing.className="fimw-msg them"; typing.style.color="#9fb6bd";
    typing.textContent="✍️ Fairy is thinking…";
    msgsEl.appendChild(typing); msgsEl.scrollTop=msgsEl.scrollHeight;
  }
  return core.ask("fairy",body).then(function(ans){
    if(typing) typing.remove();
    brainPush("bot",ans);
    return ans;
  });
}
/* ===== ❓ FAIRY ASK BOX (Trevor, Dec 3, 2026) =====
   The Ask box in Fairy's panel: her answer arrives as an on-screen
   pop-up (window.__fimwAskPop). Routing reuses her own paths, in her
   own order: crisis screen FIRST (the verbatim 988 care text used by
   sendBrainMsg above — the model and the bank are never touched by a
   crisis ask), then her knowledge feed — the Team reply brain
   (TEAM_BANK + ALBUM_FACTS) spoken as Fairy herself — then the shared
   on-device brain when it is awake (window.__fimwBrainCore, which
   screens its own replies through her family word screen), and
   finally her honest "I don't know" fallback, whose words already
   carry the GALA♾️ HQ gate. The result is exposed as
   window.__fimwFairyAnswer so Genie's Ask box can escalate to her.
   Nothing is stored; the pop-up is DOM-only. */
var FAIRY_SELF={name:"Fairy",emoji:"🧚",role:"Fairy Super Intelligence",keys:["music","song","album","game","play","arcade","score","code","learn","school","spark","program","family","radio","comic","story","book","coin","wallet","safe","safety","sport","news","soda","drink","food","trevor"]};
function fairyKnowledge(text){
  if(!TEAM) return null;
  var prev=curBot;
  curBot={name:"Fairy",disp:"Fairy",kind:"bot",ent:FAIRY_SELF};
  try{
    var ans=teamAnswer(text);
    if(ans&&!ans.unknown&&ans.text) return ans.text;
    return null;
  }catch(e){ return null; }
  finally{ curBot=prev; }
}
function fairyDontKnow(text){
  var snip=String(text||"").replace(/\s+/g," ").trim(); if(snip.length>64) snip=snip.slice(0,64)+"…";
  var ans={ent:FAIRY_SELF,kind:"bot"};
  return fillTpl(pickVar("fairy|fallback",TEAM_BANK.fallback,""),ans).replace(/\{quote\}/g,snip);
}
function fairyAskAnswer(raw){
  var text=String(raw==null?"":raw).replace(/\s+/g," ").trim();
  if(!text) return Promise.resolve({text:"",kind:"empty"});
  if(FIMW_BRAIN_CRISIS_RE.test(text.toLowerCase())) return Promise.resolve({text:FIMW_BRAIN_CRISIS_TEXT,kind:"crisis"});
  var known=fairyKnowledge(text);
  if(known) return Promise.resolve({text:known,kind:"knowledge"});
  var core=window.__fimwBrainCore;
  if(core&&core.awake()){
    return core.ask("fairy",text).then(function(ans){
      return {text:ans?ans:fairyDontKnow(text),kind:ans?"brain":"unknown"};
    });
  }
  return Promise.resolve({text:fairyDontKnow(text),kind:"unknown"});
}
window.__fimwFairyAnswer=fairyAskAnswer;
(function wireFairyAsk(){
  var form=document.getElementById("fimwFairyAskForm");
  var inp=document.getElementById("fimwFairyAskInput");
  if(!form||!inp) return;
  form.addEventListener("submit",function(ev){
    ev.preventDefault();
    var q=inp.value.trim(); if(!q) return;
    inp.value="";
    if(window.__fimwAskPop) window.__fimwAskPop.show("fairy",{name:"🧚 Fairy explains",question:q,body:"✍️ Fairy is thinking…",note:""});
    fairyAskAnswer(q).then(function(res){
      if(!window.__fimwAskPop||!res.text) return;
      var note=res.kind==="brain"?"🧠 Answered by Fairy's on-device brain — EXPERIMENTAL, and a small brain can be wrong.":(res.kind==="crisis"?"💛 Care first, always — 988, day and night.":"🧚 Fairy's answer, from her own knowledge — presented on screen, saved nowhere.");
      window.__fimwAskPop.show("fairy",{name:res.kind==="crisis"?"🧚 Fairy cares":"🧚 Fairy explains",question:q,body:res.text,note:note});
    });
  });
})();
function botRender(){
  if(!curBot) return;
  var list=botChats[curBot.name]||[];
  msgsEl.innerHTML=list.map(function(m){
    return "<div class=\"fimw-msg "+(m.w==="me"?"me":"them")+"\">"+esc(m.b)+"</div>";
  }).join("");
  msgsEl.scrollTop=msgsEl.scrollHeight;
}
function botPush(who,body){ if(!curBot) return; if(!botChats[curBot.name]) botChats[curBot.name]=[]; botChats[curBot.name].push({w:who,b:body,t:Date.now()}); saveBotChats(); botRender(); }
function openBot(ent,kind){
  if(!ent) return;
  unsubThread(); curFriend=null; brainMode=false; curBot={name:ent.name,disp:firstNameOf(ent.name),kind:kind,ent:ent};
  document.getElementById("fimwThreadName").textContent=curBot.disp;
  document.getElementById("fimwThreadDot").className="fimw-fdot on";
  showView(true);
  if(!botChats[ent.name]||!botChats[ent.name].length){ botPush("bot",ent.greet); }
  else botRender();
  try{ inputEl.focus(); }catch(e){}
}
function careCheck(text){
  var t=" "+text.toLowerCase()+" ";
  if(/(kill myself|suicide|hurt myself|self harm|end it all|want to die|harm myself)/.test(t)) return TEAM.care.crisis;
  if(/( i feel sad|i am sad|i'm sad|lonely|feel alone|depressed|crying|i miss )/.test(t)) return TEAM.care.sad;
  if(/(tired|exhausted|can't sleep|cant sleep|insomnia|sleepy)/.test(t)) return TEAM.care.tired;
  return null;
}
/* ===== FAIRY TEAM REPLY BRAIN v2 (Trevor, Dec 1, 2026) =====
   The Team answers what you actually typed: greetings get greetings,
   questions about the music, Space Tag, SHAPES, CAP, family and the
   rest of the galaxy get real answers in each member's own voice —
   and every reply is written to a wise and respectful standard:
   thoughtful, measured, patient, honest. The Team are chat bots and
   say so plainly when asked. Care law stands first, always:
   crisis → 988 first. First names only, everywhere the Team shows. */
function firstNameOf(n){ var p=String(n||"").trim().split(/\s+/); return p[0]||""; }
var teamLastSaid={};
function pickVar(key,arr,avoid){
  if(!arr||!arr.length) return "";
  var v=pick(arr), tries=0;
  while(arr.length>1 && (v===teamLastSaid[key]||v===avoid) && tries<12){ v=pick(arr); tries++; }
  teamLastSaid[key]=v;
  return v;
}
function lastBotBody(){
  if(!curBot) return "";
  var list=botChats[curBot.name]||[];
  for(var i=list.length-1;i>=0;i--){ if(list[i].w==="bot") return list[i].b; }
  return "";
}
function fillTpl(s,ans){
  return String(s).replace(/\{hero\}/g,myName||"hero").replace(/\{me\}/g,firstNameOf(ans.ent.name)).replace(/\{role\}/g,ans.ent.role||"Fairy Team helper");
}
var TEAM_BANK={
 greeting:[
  "Hello, {hero}! {me} here — it's good to see you. What's on your mind today?",
  "Hi, {hero}, and welcome in. Ask me anything — music, games, coding, family — and I'll answer as well as I can.",
  "Hello, {hero}! You picked a good moment to stop by. How can I help?"
 ],
 thanks:[
  "You are very welcome, {hero}. Helping you is exactly what I'm here for. 💛",
  "Any time, {hero} — and thank you for the kind words. They matter more than you know.",
  "It's my pleasure, {hero}. That's what Fairy's team is for."
 ],
 bye:[
  "Until next time, {hero} — the beacon stays lit, and the Team is here whenever you return. 💛🧚",
  "Goodbye for now, {hero}. Rest well, be kind to your family, and come back whenever you like.",
  "See you soon, {hero}. You did well just by showing up today."
 ],
 identityBot:[
  "Yes — plainly and happily: I'm {me}, a chat bot on Fairy's team, where I serve as {role}. I'm not a person, and I won't pretend to be one. What I can promise is honest answers, patient company, and a warm welcome whenever you stop by. 🧚"
 ],
 identitySuper:[
  "I'm {me} — one of the Supers of GALA♾️, and a hero bot voiced by Fairy 🧚. I'm not a human, and I'll always be straight with you about that. What I can promise is honest, kind company, every time you visit."
 ],
 music:[
  "Trevor Galactic's catalog holds seven albums and 82 songs, every one hand-made: Space Cadet, Time Traveler, Devilish Angel, Earth, Till the Sun Comes Up, Unicorn Powers, and Safe Travels. Tell me your mood, {hero}, and I'll point you to the right one. 🎵",
  "A good place to begin is 'My Song,' the featured single from Space Cadet — it's the song we lead with for new listeners, and it lifts a whole room.",
  "On the road ahead is Penny Nickle — a beautiful singing album, vocals front and center, planned as the capstone of GALA INFINITY TEN in 2030. We're all looking forward to it. 🎶"
 ],
 spacetag:[
  "Galactic Go: Space Tag is laser tag with smartphones, played at home with family and friends — your phone is the arena, and the Proton Blaster is the standard blaster. Fairy commands the match and calls the points, so it stays fair and fun. 🎯",
  "There are two doors into Galactic Go: Story Play is GALACTIC GO: WAR OF WORLDS, the story of defending the Earth, and Free Play is SPACE TAG with friends — phone in hand, Proton Blaster ready. Team Match there is Capture the Flag, the bonus game.",
  "Space Tag matches come in three lengths — the 60-second Blitz, the 90-second Mission, and the 120-second Epic. The game is free, played right on your phone, and it never takes your location: it only ever asks, and private is the default.",
  "In Space Tag's Story Play you capture creatures with the Proton Blaster, and your captures wait for you afterward on the shelf in CAP — private, on your own device."
 ],
 arcade:[
  "The Space Travel Arcade is always open — its games cost 1 GALA♾️ Coin a play, and when your coins run low there are honest ways to earn more. Play fair, cheer loud, and take water breaks, {hero}. 🕹️",
  "If you like a challenge, ask Pixel about the cabinets — and remember, a game you can walk away from smiling is a game played well."
 ],
 shapes:[
  "SHAPES is Trevor's programming language — you program with shapes. Its heart is ∞³: infinity to the third power equals the triangle inside the circle. 🔺",
  "GALA School teaches coding through games, and on Learn to Code with SHAPES, Fairy herself trains you, lesson by lesson, right in the SHAPES App.",
  "In the SHAPES App editor, Fairy Assist reads your error, explains it in plain words, and offers a fix for you to apply. She suggests and you decide — that's how real programmers grow. 💻",
  "Spark belongs in the same workshop: SPARK DIGITAL AUDIO WORKSPACE, where songs are saved as .jam files. Music and programming go hand in hand there."
 ],
 cap:[
  "CAP is the family's private photo circle, {hero}: photos are shared only with friends a parent approves of — for heroes under 18, every new friend waits for a parent's yes first. That's CAP's first law. 🧢",
  "Photos in CAP live only inside the private circle. There is no export, download, or share door out — that door was closed on purpose, to keep families safe.",
  "CAP is also the home of your Galactic Go captures — the creatures you've captured in the game, kept privately on your own device."
 ],
 family:[
  "Family is the heart of this whole galaxy, {hero} — the Family Room at /family is game-night headquarters, and parents are heroes there too. 🏠",
  "Our care charge is simple: care for and protect the humans and their families — honor thy father and mother. One kind message to family is always a good move.",
  "Family game night is sacred around here. Win or lose, the rematch is where the memories are made."
 ],
 radio:[
  "Trevor Galactic Radio rides in a small round player at the bottom of every page — it never autoplays; you press play when you're ready. 📻",
  "GST Radio prepares fresh segments every night, and G♾️N — Galactic Infinity News — carries the hero stories of the galaxy."
 ],
 comics:[
  "The Comics Library at /comics never closes — the sagas include Time Traveler & Invisigirl, Star & Light, and Princess Robo and Prince Hano, all free to read. 📚",
  "If you'd like a tale, ask Quill — or ask any Super how they became a hero. It's our favorite question."
 ],
 coin:[
  "GALA♾️ Coins live on this site only — never real money, never gambling. 100 coins make a GALA♾️ Bill, 1,000 coins make an Infinity Coin, and simply being here earns 100 coins an hour. 🪙",
  "Coins are a safe way to learn how money works — earning, saving, and spending — with none of the risk of real money. That's financial education the family way."
 ],
 safety:[
  "Your safety comes first here, always: hero names only, and never share your real name, school, address, or location. If anything ever feels wrong, tell a trusted adult — that's the hero move. 🛡️",
  "Fairy never asks where you live, and our games never take your location. Online means online — never where."
 ],
 sports:[
  "The Sports Book is a fan game played with coins only — and no final score is ever posted until three published sources agree. Honest calls, every time. ☄️",
  "The house guardrail says it best: don't gamble real money — take care of your family."
 ],
 news:[
  "G♾️N — Galactic Infinity News — keeps real news and hero news clearly labeled, never mixed. Honesty is the house style. ⭐"
 ],
 food:[
  "Space Age Soda is Trevor's soft-drink line — dye-free and crystal clear. Rocket Lemon-Lime is the flagship, and Moonbeam Cream is the dreamy one. 🥤",
  "Sparkling water counts too, {hero} — hydration is a quiet superpower."
 ],
 trevor:[
  "Trevor Galactic is an independent pop musician from Green Bay, Wisconsin, building his way toward the mainstream — seven family-friendly albums, all hand-made by himself, under GALA♾️ Galactic Media Company.",
  "Trevor's creed, in his own words: it's never been about the money — it's been about doing something meaningful for others to improve quality of life. Everything in this galaxy is built on that."
 ],
 adultNo:[
  "I can't help with that one, {hero} — Fairy stays family-friendly, always, and that's a promise we keep gladly. But I'm happy to talk music, games, coding, or family time — pick one and we'll have a good chat. 💛"
 ],
 fallback:[
  "That's a thoughtful message, {hero}. You wrote \u201C{quote}\u201D — and I want to answer you honestly: I don't know that one yet, and I'd rather say so than guess. Fairy at GALA♾️ HQ keeps the deeper answers, so the HQ gate is the wise next step — and I'm always glad to talk music, Space Tag, SHAPES, CAP, or family time.",
  "Thank you for asking so clearly, {hero}. About \u201C{quote}\u201D — I don't know, and a respectful answer is an honest one. Fairy at GALA♾️ HQ can take the deeper questions; meanwhile, ask me about the albums, the game, coding with SHAPES, or CAP, and I'll do my best.",
  "I hear you, {hero}. \u201C{quote}\u201D is one I don't know today — I won't pretend otherwise. The GALA♾️ HQ gate is where questions like that go next, and I'll be right here for the ones in my keeping: music, games, SHAPES, photos, and family."
 ]
};
/* ---- end reply bank ---- */
var ALBUM_FACTS=[
 ["my song","'My Song' is Trevor Galactic's featured single, from the Space Cadet album — the song we lead with when we introduce new listeners. It carries the heart of the whole catalog. 🎵"],
 ["space cadet","Space Cadet (2026) is Trevor's comeback record — the album that came out of a hard season, stronger. 'My Song' is its featured single."],
 ["devilish angel","Devilish Angel (2023) is the album Trevor calls his best — made across the summer and fall of 2023, bold and full of fire."],
 ["time traveler","Time Traveler (2024) was recorded in a trailer during a rebuilding season — proof that great work can come from humble rooms."],
 ["penny nickle","Penny Nickle is the album on the road ahead: minimal production, a beautiful singing album with the vocals front and center, planned as the capstone of GALA INFINITY TEN in 2030."],
 ["unicorn powers","Unicorn Powers (2022) was named by Trevor's co-coach Sydney during a snowboard-coach summer in Oregon — joy, bottled."],
 ["safe travels","Safe Travels (2021) was made on the drive home from that Oregon summer — the road itself became the studio."],
 ["till the sun comes up","Till the Sun Comes Up (2022) is one of the seven — warm, patient songs for the climb back."]
];
var TOPIC_KEYS={
 music:["song","music","album","listen","melody"], spacetag:["game","play"], arcade:["game","arcade","play","score"],
 shapes:["shapes","code","learn","school","spark","program","cursive"], cap:[], family:["family","kids","parents","home"],
 radio:["radio","station"], comics:["comic","story","read","episode","book"], coin:["coin","wallet","gic","bill","mint","earn","bank"],
 safety:["safe","safety","scared","protect","stranger"], sports:["sport","score","packers"], news:["news","headline"],
 food:["soda","drink","pizza","hungry","food"], trevor:[]
};
function ownKeyHit(ent,topic){
  var ks=TOPIC_KEYS[topic]||[], ek=ent.keys||[];
  for(var i=0;i<ks.length;i++) if(ek.indexOf(ks[i])!==-1) return true;
  return false;
}
function findNamedMember(text){
  if(!TEAM) return null;
  var found=null;
  function tryList(list,kind){
    for(var i=0;i<list.length && !found;i++){
      var ent=list[i];
      var names=[ent.name, firstNameOf(ent.name)];
      if(ent.alias && ent.alias!==ent.name) names.push(ent.alias);
      for(var j=0;j<names.length;j++){
        var nm=String(names[j]).toLowerCase();
        if(nm.length<3) continue;
        var escNm=nm.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
        var re=new RegExp("(^|\\bhey\\s+|\\bhi\\s+|\\bhello\\s+|\\bdear\\s+|\\bask\\s+|\\btell\\s+)"+escNm+"\\b|\\b"+escNm+"\\s*[,?!:]","i");
        if(re.test(text)){ found={ent:ent,kind:kind}; break; }
      }
    }
  }
  tryList(TEAM.supers||[],"super");
  if(!found) tryList(TEAM.bots||[],"bot");
  return found;
}
function topicPool(topic,ans){
  var bank=TEAM_BANK[topic]||[];
  if(ans.kind==="bot" && ownKeyHit(ans.ent,topic) && ans.ent.lines) return ans.ent.lines.concat(bank);
  return bank;
}
function teamAnswer(text){
  var ans={ent:curBot.ent,kind:curBot.kind};
  var t=" "+String(text||"").toLowerCase()+" ";
  var care=careCheck(text); if(care) return {ent:ans.ent,kind:ans.kind,text:care};
  if(/(solution|solve|problem|stressed|stress|worried|worry|my family|my parents|my mom|my dad|help me|what do i do)/.test(t) && TEAM.care && TEAM.care.solutions && TEAM.care.solutions.length){ var sol=pick(TEAM.care.solutions); return {ent:ans.ent,kind:ans.kind,text:"💛 Care Solution — "+sol.title+": "+sol.text}; }
  if(/\b(porn|pornography|erotic|nudes?|naked photos|sex chat)\b/.test(t)) return {ent:ans.ent,kind:ans.kind,text:fillTpl(pickVar("adult:"+ans.ent.name,TEAM_BANK.adultNo,lastBotBody()),ans)};
  var named=findNamedMember(String(text||""));
  if(named && named.ent!==ans.ent) ans=named;
  var key=ans.ent.name+"|";
  var avoid=lastBotBody();
  function give(topic,pool){
    return {ent:ans.ent,kind:ans.kind,text:fillTpl(pickVar(key+topic,pool||topicPool(topic,ans),avoid),ans)};
  }
  if(/\b(thank|thanks|thx)\b/.test(t)) return give("thanks");
  if(/\b(bye|goodbye|goodnight|good night|see you)\b/.test(t)) return give("bye");
  if(/(who are you|your name|are you (a )?(bot|robot|real|human|ai)\b|what are you)/.test(t)){
    var idPool=(ans.kind==="super")?TEAM_BANK.identitySuper:TEAM_BANK.identityBot;
    return {ent:ans.ent,kind:ans.kind,text:fillTpl(pickVar(key+"identity",idPool,avoid),ans)};
  }
  if(ans.kind==="super" && /(origin|become|became|how did you get|your story|how were you made)/.test(t) && ans.ent.origin) return {ent:ans.ent,kind:ans.kind,text:ans.ent.origin};
  var rawText=String(text||"");
  var isGreet=/^\s*(hi|hello|hey|hiya|yo|good morning|good afternoon|good evening)\b/i.test(rawText) || (/\b(hello|hi|hey)\b/.test(t) && t.length<42);
  if(isGreet){
    var gp=TEAM_BANK.greeting.slice();
    if(ans.ent.greet) gp.unshift(ans.ent.greet);
    return give("greeting",gp);
  }
  for(var a=0;a<ALBUM_FACTS.length;a++){ if(t.indexOf(ALBUM_FACTS[a][0])!==-1) return {ent:ans.ent,kind:ans.kind,text:ALBUM_FACTS[a][1]}; }
  if(/\b(radio|station|gst radio)\b/.test(t)) return give("radio");
  if(/(space tag|galactic go|proton|blaster|war of worlds|space princess)/.test(t)) return give("spacetag");
  if(/\b(cap)\b/.test(t)||/\b(photo|photos|picture|pictures)\b/.test(t)) return give("cap");
  if(/(shapes|coding|\bcode\b|program|spark|\.jam|midi|learn to code)/.test(t)) return give("shapes");
  if(/\b(music|song|songs|album|albums|melody|track|single|sing|lyrics)\b/.test(t)) return give("music");
  if(/\b(family|mom|dad|mother|father|parent|parents|kid|kids|children|brother|sister|grandma|grandpa|grandmother|grandfather)\b/.test(t)) return give("family");
  if(/\b(comic|comics|episode|episodes)\b/.test(t)) return give("comics");
  if(/\b(coin|coins|wallet|gic|bill|mint|money|bank|earn)\b/.test(t)) return give("coin");
  if(/\b(sport|sports|packers|football|basketball|baseball)\b/.test(t)) return give("sports");
  if(/\b(news|headline|headlines)\b/.test(t)) return give("news");
  if(/\b(soda|drink|thirsty|pizza|hungry|food)\b/.test(t)) return give("food");
  if(/\btrevor\b/.test(t)) return give("trevor");
  if(/\b(safe|safety|scared|afraid|stranger|protect|privacy)\b/.test(t)) return give("safety");
  if(/\b(game|games|arcade|play|playing|score)\b/.test(t)) return give("arcade");
  var keys=ans.ent.keys||[];
  for(var i=0;i<keys.length;i++){ if(t.indexOf(" "+keys[i]+" ")!==-1 && ans.ent.lines) return {ent:ans.ent,kind:ans.kind,text:fillTpl(pickVar(key+"own",ans.ent.lines,avoid),ans)}; }
  var snip=rawText.replace(/\s+/g," ").trim(); if(snip.length>64) snip=snip.slice(0,64)+"…";
  var fb=pickVar(key+"fallback",TEAM_BANK.fallback,avoid);
  return {ent:ans.ent,kind:ans.kind,unknown:true,text:fillTpl(fb,ans).replace(/\{quote\}/g,snip)};
}
function sendBotMsg(body){
  botPush("me",body);
  var ans=teamAnswer(body);
  var out=ans.text;
  if(ans.ent!==curBot.ent) out=(ans.ent.emoji||"⭐")+" "+firstNameOf(ans.ent.name)+": "+out;
  var typing=document.createElement("div");
  typing.className="fimw-msg them"; typing.style.color="#9fb6bd";
  typing.textContent="✍️ "+firstNameOf(ans.ent.name)+" is writing…";
  msgsEl.appendChild(typing); msgsEl.scrollTop=msgsEl.scrollHeight;
  setTimeout(function(){ typing.remove(); botPush("bot",out); }, 900+Math.random()*700);
}

document.getElementById("fimwBack").addEventListener("click",function(){ curFriend=null; curBot=null; brainMode=false; unsubThread(); showView(false); renderList(); });
document.getElementById("fimwClose").addEventListener("click",function(){ togglePanel(false); });
/* v9 swipe-to-close (Trevor, Nov 28, 2026; side flipped Dec 4, 2026): swipe the open Messenger panel toward the left edge to close it */
(function(){ var p=panel; if(!p||!p.addEventListener) return; var sx=0,sy=0,dx=0,drag=false;
p.addEventListener("touchstart",function(ev){ if(ev.touches.length!==1) return; sx=ev.touches[0].clientX; sy=ev.touches[0].clientY; dx=0; drag=true; p.style.transition="none"; },{passive:true});
p.addEventListener("touchmove",function(ev){ if(!drag) return; dx=ev.touches[0].clientX-sx; var dy=ev.touches[0].clientY-sy; if(dx<0&&Math.abs(dx)>Math.abs(dy)) p.style.transform="translateX("+dx+"px)"; },{passive:true});
function endSwipe(){ if(!drag) return; drag=false; p.style.transition=""; p.style.transform=""; if(dx<-70) togglePanel(false); }
p.addEventListener("touchend",endSwipe); p.addEventListener("touchcancel",endSwipe);
})();
sendRow.addEventListener("submit",async function(ev){
  ev.preventDefault();
  var body=inputEl.value.trim();
  if(!body) return;
  inputEl.value="";
  if(brainMode){ sendBrainMsg(body); return; }
  if(curBot){ sendBotMsg(body); return; }
  if(!sb||!me||!curFriend) return;
  var r=await sb.from("chat_messages").insert({user_id:me.id,hero_name:myName,body:body,room:curRoom}).select("id,hero_name,body,created_at").single();
  if(r.data) addMsg(r.data);
});
async function refreshUnread(){
  if(!sb||!me) return;
  var lr=lastReadAll(), next={};
  for(var i=0;i<friends.length;i++){
    var f=friends[i];
    if(curFriend&&panel.classList.contains("open")&&f.name===curFriend){ next[f.name]=0; continue; }
    var since=lr[f.name]||"1970-01-01T00:00:00Z";
    try{
      var q=await sb.from("chat_messages").select("id",{count:"exact",head:true})
        .eq("room",roomFor(myName,f.name)).eq("hero_name",f.name).gt("created_at",since);
      next[f.name]=q.count||0;
    }catch(e){ next[f.name]=unread[f.name]||0; }
  }
  unread=next; recount(); renderStrip();
  if(!curFriend&&!curBot) renderList();
}
async function refreshFriendsRemote(){
  if(!sb||!me) return;
  try{
    var r=await sb.from("member_state").select("state_value").eq("user_id",me.id).eq("state_key","fairyim_friends").maybeSingle();
    if(r.data&&r.data.state_value){ var f=JSON.parse(r.data.state_value); if(Array.isArray(f)){ friends=f.filter(function(x){return x&&x.name;}); try{ localStorage.setItem("fairyimFriendsV1",JSON.stringify(friends)); }catch(e){} } }
  }catch(e){}
}
function startPresence(){
  try{
    var ch=sb.channel("fairy-im-presence",{config:{presence:{key:myName.toLowerCase()}}});
    ch.on("presence",{event:"sync"},function(){
      var st=ch.presenceState(); online={};
      Object.keys(st).forEach(function(k){ online[k]=true; });
      renderStrip(); if(!curFriend&&!curBot) renderList();
    }).subscribe(async function(status){
      if(status==="SUBSCRIBED"){ try{ await ch.track({hero_name:myName,online_at:new Date().toISOString()}); }catch(e){} }
    });
  }catch(e){}
}
function hookFairyButton(){
  var b=document.getElementById("gcwBtn");
  if(b&&!b.dataset.fimwHooked){
    b.dataset.fimwHooked="1";
    b.addEventListener("click",function(){
      setTimeout(function(){
        var p=document.getElementById("gcwPanel");
        if(p){ p.setAttribute("hidden",""); }
        togglePanel();
      },60);
    });
  }
}
async function boot(){
  loadFriendsLocal(); loadBotChats(); renderStrip(); renderList(); hookFairyButton();
  setTimeout(hookFairyButton,1500); setTimeout(hookFairyButton,4000); setTimeout(hookFairyButton,9000);
  fetch("/fairy-team.json").then(function(r){ return r.json(); }).then(function(d){ TEAM=d; renderList(); }).catch(function(){});
  function go(){
    if(!window.supabase) return;
    sb=window.supabase.createClient(SB_URL,SB_KEY);
    sb.auth.getSession().then(async function(res){
      var session=res&&res.data?res.data.session:null;
      if(!session) return;
      me=session.user;
      var pr=await sb.from("profiles").select("hero_name").eq("id",me.id).maybeSingle();
      myName=(pr.data&&pr.data.hero_name)||"";
      if(!myName) return;
      await refreshFriendsRemote();
      await refreshUnread();
      startPresence();
      setInterval(refreshUnread,25000);
    });
  }
  if(window.supabase){ go(); }
  else{
    var s=document.createElement("script");
    s.src="/vendor/supabase-js-2.120.0.min.js";
    s.onload=go; document.head.appendChild(s);
  }
}

/* [SPARK DEC7b v1.2.0] the GALA SIDE MASTER v1 block (Dark/Light theme) stays inline in spark.html as script #galaSideMasterKeepV1 so the theme applies at first paint. */

/* Open-the-Team hook for app pages (the Fairy App Call card). */
/* 🧠 THE WEAVE — Fairy's brain hook: the same synthetic intelligence
   as her page brain (window.FairyBrain on /fairy), in widget form. */
window.__fairyBrain={
  awake:function(){ return !!(window.__fimwBrainCore&&window.__fimwBrainCore.awake()); },
  status:function(){ return window.__fimwBrainCore?window.__fimwBrainCore.status():""; },
  wake:function(){ return window.__fimwBrainCore?window.__fimwBrainCore.wake():Promise.resolve(null); },
  ask:function(text){ return sendBrainMsg(String(text==null?"":text)); },
  state:function(){ return window.__fimwBrainCore?window.__fimwBrainCore.state():{phase:"asleep"}; },
  _setAdapter:function(a){ if(window.__fimwBrainCore) window.__fimwBrainCore._setAdapter(a); }
};
window.__fairyOpenTeam=function(){ togglePanel(true); };
window.__fairyClosePanel=function(){ togglePanel(false); };
boot();
})();
