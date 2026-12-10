/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="fimw-askpop-script"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

/* ===== ❓ ASK POP-UP CONTROLLER (Trevor, Dec 3, 2026) =====
   One shared on-screen card presents both assistants' Ask answers:
   the character layer (🧚 / 🧞‍♂️ over a drifting sparkle) presents,
   the card zooms in, and asking again replaces the card. Animation
   is presentation only — under prefers-reduced-motion the card
   simply appears (CSS media query + the .reduced class set here).
   DOM-only: nothing is stored, nothing is sent; close ✕, a tap on
   the backdrop, or Escape dismisses it cleanly. */
(function(){
"use strict";
var pop=document.getElementById("fimwAskPop");
if(!pop) return;
var charEl=document.getElementById("fimwAskPopChar");
var nameEl=document.getElementById("fimwAskPopName");
var qEl=document.getElementById("fimwAskPopQ");
var bodyEl=document.getElementById("fimwAskPopBody");
var noteEl=document.getElementById("fimwAskPopNote");
var closeBtn=document.getElementById("fimwAskPopClose");
function reduced(){ try{ return !!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches); }catch(e){ return false; } }
function show(who,opts){
  opts=opts||{};
  charEl.textContent=(who==="genie")?"🧞‍♂️":"🧚";
  nameEl.textContent=opts.name||((who==="genie")?"🧞‍♂️ Genie explains":"🧚 Fairy explains");
  qEl.textContent=opts.question?("\u201C"+opts.question+"\u201D"):"";
  qEl.style.display=opts.question?"block":"none";
  bodyEl.textContent=opts.body||"";
  noteEl.textContent=opts.note||"";
  noteEl.style.display=opts.note?"block":"none";
  pop.classList.toggle("reduced",reduced());
  pop.removeAttribute("hidden");
  pop.classList.remove("on");
  void pop.offsetWidth;
  pop.classList.add("on");
  if(closeBtn){ try{ closeBtn.focus(); }catch(e){} }
}
function close(){
  pop.classList.remove("on");
  pop.setAttribute("hidden","");
}
if(closeBtn) closeBtn.addEventListener("click",close);
pop.addEventListener("click",function(ev){ if(ev.target===pop) close(); });
document.addEventListener("keydown",function(ev){ if(ev.key==="Escape"&&pop.classList.contains("on")) close(); });
window.__fimwAskPop={show:show,close:close};
})();
