/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (no id: ffPin); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

(function(){
  function ffPin(){
    var w=document.getElementById('galaChatWidget'); if(!w) return;
    var b=document.getElementById('gcwBtn');
    if(b){
      if(b.textContent.indexOf('🧚')<0) b.textContent='🧚';
      b.setAttribute('aria-label','Ask Fairy — open or close the Fairy chat');
      if(!b.getAttribute('title')) b.setAttribute('title','Ask Fairy');
    }
    w.classList.remove('gcw-align-r'); w.classList.add('gcw-align-l');
    /* PIN (Trevor, Dec 4, 2026): Fairy bottom-left fleet-wide — the corner snap is retired. */
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ffPin); else ffPin();
  setTimeout(ffPin, 1200);
})();
