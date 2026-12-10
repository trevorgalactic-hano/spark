/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="galaFairyModelLinkV1"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

(function(){
 'use strict';
 var FN_URL = 'https://ybfqhbbpntfsvzkixrmd.supabase.co/functions/v1/fairy-ask';
 /* The Supabase PUBLISHABLE key — the same public key already printed in every
    page of this site for the member system. It identifies the project; it is
    NOT the model API key and NOT the service_role key. The model keys live
    only in the Edge Function's secrets. */
 var ANON = 'sb_publishable_eql-gimqJiKlIG7jFeb5ew_uw_QuQa1';
 var disabled = false;   /* set when the function is absent/unkeyed: stop asking this session */
 var inFlight = false;   /* one model question at a time */
 var lastCall = 0;       /* gentle self-throttle: at most one call per 3 seconds */

 /* window.GALA_FAIRY_MODEL_TRY(question, cb)
    cb receives a widget reply {by:'Fairy', a:text} on success, or null on ANY
    failure — null always means "run the original built-in path". */
 window.GALA_FAIRY_MODEL_TRY = function(q, cb){
   function done(v){ inFlight = false; try { cb(v); } catch(e){} }
   q = String(q || '').trim();
   if (!q || disabled || inFlight) { try { cb(null); } catch(e){} return; }
   var now = Date.now();
   if (now - lastCall < 3000) { try { cb(null); } catch(e){} return; }
   lastCall = now; inFlight = true;
   var settled = false;
   var ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
   var timer = setTimeout(function(){
     if (settled) return; settled = true;
     try { if (ctrl) ctrl.abort(); } catch(e){}
     done(null); /* too slow — Fairy answers from her on-site brain instead */
   }, 9000);
   function finish(v, kill){
     if (settled) return; settled = true; clearTimeout(timer);
     if (kill) disabled = true;
     done(v);
   }
   try {
     fetch(FN_URL, {
       method: 'POST',
       headers: {
         'Content-Type': 'application/json',
         'apikey': ANON,
         'Authorization': 'Bearer ' + ANON
       },
       body: JSON.stringify({ question: q.slice(0, 500) }),
       signal: ctrl ? ctrl.signal : undefined
     }).then(function(res){
       if (res.status === 404) { finish(null, true); return null; } /* function not deployed yet */
       if (!res.ok) { finish(null, false); return null; }
       return res.json();
     }).then(function(data){
       if (!data) return;
       if (data.ok && data.answer) {
         finish({ by: 'Fairy', a: '🧚 ' + String(data.answer) }, false);
       } else {
         /* unkeyed → stop asking this session; anything else → just fall back */
         finish(null, data.reason === 'unkeyed');
       }
     }).catch(function(){ finish(null, false); });
   } catch(e) { finish(null, false); }
 };
})();
