/* ================================================================
   SPARK ENGINE SELECT v1.0.0 · Dec 10, 2026 · Trevor's order (Spark engine upgrade, spark.trevorgalactic.com)
   Picks the audio engine BEFORE the Spark Engine v1 integration rung reads its flag. Load it right after
   /spark-engine-v1/*.js and before <script id="sparkEngineV1Integration">.
   - Default: Spark Engine v1 (AudioWorklet transport clock, raw-capture recorder, mixer with limiter).
   - Classic engine on request: ?engine=classic in the address (remembered on this device) or
     localStorage 'spark.engine' = 'classic'. ?engine=v1 switches back (and clears a recorded fallback).
   - Automatic fallback to classic when this browser has no AudioWorklet (or no secure context), or when a
     previous visit on this device recorded an Engine v1 start failure ('spark.engine.fallback', written by
     /spark-engine-dec10.js), until the musician asks for v1 again.
   How: the integration rung turns on when localStorage 'spark.engine.v1' === '1'. This file sets that key for the
   default (marked 'spark.engine.v1.auto' = 'dec10') and removes it for classic. Only these keys are touched; they
   stay on this device. Nothing is collected or sent anywhere.
   ================================================================ */
(function(){
'use strict';
if (window.sparkEngineChoiceV1) return;
var LS = null; try{ LS = window.localStorage; }catch(e){}
function get(k){ try{ return LS ? LS.getItem(k) : null; }catch(e){ return null; } }
function set(k, v){ try{ if (LS) LS.setItem(k, v); }catch(e){} }
function del(k){ try{ if (LS) LS.removeItem(k); }catch(e){} }
var q = null; try{ var m = /[?&]engine=(classic|v1)(&|$)/.exec(location.search); q = m ? m[1] : null; }catch(e){}
var choice = { version: '1.0.0', date: 'Dec 10, 2026', order: "Trevor's order", engine: 'v1', source: 'default', reason: '', fallback: null };
/* what the browser can do */
var AC = window.AudioContext || window.webkitAudioContext;
var hasWorklet = !!(AC && typeof window.AudioWorkletNode === 'function' && ('audioWorklet' in (AC.prototype || {}) || (window.BaseAudioContext && 'audioWorklet' in window.BaseAudioContext.prototype)));
var secure = (window.isSecureContext !== false);
choice.capabilities = { audioWorklet: hasWorklet, secureContext: secure, audioContext: !!AC };
var fb = null; try{ fb = JSON.parse(get('spark.engine.fallback') || 'null'); }catch(e){ fb = null; }
if (q){ set('spark.engine', q); if (q === 'v1') { del('spark.engine.fallback'); fb = null; } }
var want = q || get('spark.engine') || 'v1';
if (want === 'classic'){ choice.engine = 'classic'; choice.source = q ? 'address (?engine=classic)' : 'saved choice'; choice.reason = 'classic engine chosen'; }
else if (!AC || !hasWorklet || !secure){ choice.engine = 'classic'; choice.source = 'automatic fallback'; choice.reason = !AC ? 'no Web Audio' : (!hasWorklet ? 'no AudioWorklet in this browser' : 'not a secure (https) page'); }
else if (fb && fb.reason){ choice.engine = 'classic'; choice.source = 'automatic fallback'; choice.reason = 'Engine v1 failed to start here before: ' + fb.reason; choice.fallback = fb; }
else { choice.engine = 'v1'; choice.source = q ? 'address (?engine=v1)' : (get('spark.engine') === 'v1' ? 'saved choice' : 'default'); choice.reason = 'AudioWorklet available'; }
if (choice.engine === 'v1'){ set('spark.engine.v1', '1'); if (choice.source === 'default') set('spark.engine.v1.auto', 'dec10'); }
else { del('spark.engine.v1'); del('spark.engine.v1.auto'); try{ if (window.SparkEngineV1) window.SparkEngineV1.enabled = false; }catch(e){} }
window.sparkEngineChoiceV1 = choice;
})();
