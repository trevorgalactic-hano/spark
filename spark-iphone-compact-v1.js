/* Spark iPhone compact v1 — Circle of Fifths fit helper.
   On phones, sizes the chord wheel so the whole wheel (plus its caption) fits inside the
   visible Play area above the compact transport strip. Desktop is untouched. */
(function(){
'use strict';
if (window.sparkIphoneCompactV1) return;
var API = window.sparkIphoneCompactV1 = { version: '1.0.0', fits: 0 };
var mq = window.matchMedia('(max-width:900px)');
var pending = 0;
function fit(){
  pending = 0;
  var root = document.documentElement;
  if (!mq.matches) { root.style.removeProperty('--sic-wheel-max'); return; }
  var main = document.getElementById('sdPlayMain');
  var grid = document.getElementById('sdChordGrid');
  var svg = grid && grid.querySelector('svg');
  if (!main || !svg || !svg.getClientRects().length) return;
  var mr = main.getBoundingClientRect();
  var sr = svg.getBoundingClientRect();
  if (mr.height < 40) return;
  /* everything below the wheel inside the chord host (captions) */
  var host = document.getElementById('sdChordHost') || grid;
  var below = Math.max(0, host.getBoundingClientRect().bottom - sr.bottom);
  var top = sr.top - mr.top + main.scrollTop;          /* wheel top, relative to the scroll content */
  var avail = Math.floor(mr.height - top - below - 6);
  var natural = Math.min(294, Math.round(grid.getBoundingClientRect().width) || 294);
  var target = Math.max(150, Math.min(natural, avail));
  var cur = parseFloat(root.style.getPropertyValue('--sic-wheel-max')) || 0;
  if (Math.abs(cur - target) > 1) { root.style.setProperty('--sic-wheel-max', target + 'px'); API.fits++; }
}
function schedule(){ if (pending) return; pending = requestAnimationFrame(fit); }
API.fit = fit;
['resize','orientationchange','load'].forEach(function(ev){ window.addEventListener(ev, schedule, { passive: true }); });
document.addEventListener('click', function(){ setTimeout(schedule, 60); setTimeout(schedule, 400); }, true);
if (window.MutationObserver) {
  var mo = new MutationObserver(schedule);
  var start = function(){
    var app = document.getElementById('sdApp');
    if (app) mo.observe(app, { attributes: true, attributeFilter: ['data-pv', 'class'] });
    var host = document.getElementById('sdChordHost');
    if (host) mo.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
    schedule();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}
setTimeout(schedule, 800); setTimeout(schedule, 2500);
})();
