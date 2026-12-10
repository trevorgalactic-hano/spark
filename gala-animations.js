/* ===== GALA ANIMATIONS v1.0.0 — BEAUTIFUL ANIMATIONS, EVERYWHERE =====
   Trevor's order, Dec 1, 2026, ~19:25: "I love the idea make the
   whole website have beautiful animations."

   TREVOR'S ANIMATION LAW (his definition, standing): animation is
   zooming in and out and side to side across layered elements.
   Every motion in this layer is built from exactly that — zoom
   (scale) and lateral drift (translateX) on layered elements.
   No spinning, no bouncing, nothing cartoonish. The register is
   BEAUTIFUL: slow, soft, cinematic — gold #C9A227 and galactic
   blue #39d5e8 accents drifting over the site's black.

   WHAT IT DOES (one shared layer, stamped like gala-radio.js):
   - SCROLL REVEAL: cards, door tiles, panels and section heads
     rise into view with a soft zoom (.96 -> 1) and a few px of
     side drift, lightly staggered, then REST. No looping.
   - HOVER LIFT (fine pointers only): card-like doors lift a
     breath — scale 1.02 with a soft gold/blue glow.
   - SPARKLE DUST: a very light fall of tiny ✦ motes in three
     depth layers, drifting side to side and zooming subtly,
     parallax-slow. Pointer-events none; paused when hidden.
   - PAGE ENTRANCE: <main> settles in with one soft zoom-fade.

   THE SAFETY LAWS (they outrank the beauty):
   - prefers-reduced-motion -> this layer installs NOTHING.
     No hidden states, no motes; the page reads exactly as today.
   - Content NEVER depends on this layer. Every hidden/reveal
     state lives ONLY in the <style> this script injects, and is
     applied ONLY by this script's classes. If the script dies,
     is blocked, or its style node is removed, every element
     reads exactly as it does without the layer.
   - A force-reveal sweep frees anything still waiting after a
     few seconds, whatever the observer did.
   - GALACTIC GO IS REFUSED: the game has its own animation
     world. On the game page this layer stands down whole.
   - ONE LAYER, ONCE: if window.GalaAnimations already stands,
     a second copy does nothing.
*/
(function () {
  'use strict';
  if (window.GalaAnimations) return;

  var VERSION = '1.0.0';
  var api = {
    version: VERSION,
    installed: false,
    reason: '',
    revealedCount: function () { return revealed; }
  };
  window.GalaAnimations = api;

  /* --- stand-down: reduced motion -------------------------------- */
  var reduced = false;
  try {
    reduced = !!(window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) { /* no matchMedia -> treat as motion allowed */ }
  if (reduced) { api.reason = 'prefers-reduced-motion'; return; }

  /* --- stand-down: the game page --------------------------------- */
  function isGamePage() {
    try {
      if (/galacticgo/i.test(window.location.pathname || '')) return true;
      if (document.getElementById('startScreen')) return true;
      if (document.querySelector('[id^="gg3"], #ggStage, [data-gg-game]')) return true;
    } catch (e) { /* unreadable DOM -> not the game */ }
    return false;
  }
  if (isGamePage()) { api.reason = 'game-page'; return; }

  /* --- the injected style: the ONLY home of every hidden state --- */
  var CSS = [
    /* scroll reveal: pre-state (applied by JS only), in-state, drift sides */
    '.ga-pre{opacity:0;}',
    '.ga-pre-l{transform:scale(.96) translateX(-10px);}',
    '.ga-pre-r{transform:scale(.96) translateX(10px);}',
    '.ga-in{opacity:1;transform:scale(1) translateX(0);',
    '  transition:opacity .9s ease,transform .9s cubic-bezier(.22,.61,.21,1);}',
    /* hover lift: fine pointers only, a breath of zoom + glow */
    '@media (hover:hover) and (pointer:fine){',
    '  .ga-lift{transition:transform .6s ease,box-shadow .6s ease;}',
    '  .ga-lift:hover{transform:scale(1.02);',
    '    box-shadow:0 12px 34px rgba(201,162,39,.26),0 4px 18px rgba(57,213,232,.16);}',
    '}',
    /* page entrance: one soft zoom-fade settle */
    '.ga-enter{animation:gaEnter 1.15s cubic-bezier(.22,.61,.21,1) both;}',
    '@keyframes gaEnter{',
    '  from{opacity:0;transform:scale(.985) translateX(6px);}',
    '  to{opacity:1;transform:scale(1) translateX(0);}',
    '}',
    /* sparkle dust: three depth layers of drifting, breathing motes */
    '#galaAnimDust{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:1;}',
    '.ga-mote{position:absolute;line-height:1;user-select:none;}',
    '.ga-mote.g1{color:#C9A227;opacity:.34;text-shadow:0 0 7px rgba(201,162,39,.55);}',
    '.ga-mote.g2{color:#39d5e8;opacity:.26;text-shadow:0 0 7px rgba(57,213,232,.5);}',
    '.ga-mote.g3{color:#C9A227;opacity:.18;text-shadow:0 0 9px rgba(201,162,39,.4);}',
    '.ga-drift-a{animation:gaDriftA 11s ease-in-out infinite alternate;}',
    '.ga-drift-b{animation:gaDriftB 17s ease-in-out infinite alternate;}',
    '.ga-drift-c{animation:gaDriftC 26s ease-in-out infinite alternate;}',
    '@keyframes gaDriftA{from{transform:translateX(-13px) scale(.82);}to{transform:translateX(13px) scale(1.12);}}',
    '@keyframes gaDriftB{from{transform:translateX(18px) scale(1.08);}to{transform:translateX(-18px) scale(.88);}}',
    '@keyframes gaDriftC{from{transform:translateX(-26px) scale(.94);}to{transform:translateX(26px) scale(1.05);}}',
    '#galaAnimDust.ga-paused .ga-mote{animation-play-state:paused;}'
  ].join('\n');

  var revealed = 0;

  function init() {
    /* Re-check the game refusal at DOM time (markers exist by now). */
    if (isGamePage()) { api.reason = 'game-page'; return; }

    var style = document.createElement('style');
    style.id = 'galaAnimationsStyle';
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);

    /* ---------- sparkle dust ---------- */
    var MOTES_PER_LAYER = 8, MOTE_CAP = 24;
    var dust = document.createElement('div');
    dust.id = 'galaAnimDust';
    dust.setAttribute('aria-hidden', 'true');
    var layers = [
      { cls: 'g1 ga-drift-a', size: 9,  n: MOTES_PER_LAYER },
      { cls: 'g2 ga-drift-b', size: 13, n: MOTES_PER_LAYER },
      { cls: 'g3 ga-drift-c', size: 19, n: MOTES_PER_LAYER }
    ];
    var made = 0;
    layers.forEach(function (layer, li) {
      for (var i = 0; i < layer.n && made < MOTE_CAP; i++, made++) {
        var m = document.createElement('span');
        m.className = 'ga-mote ' + layer.cls;
        m.textContent = '✦';
        /* deterministic scatter — the same quiet sky on every load */
        var seed = (made + 1) * 37.7 + li * 53.3;
        var x = (seed * 13.13) % 100, y = (seed * 7.71) % 100;
        m.style.left = x.toFixed(2) + '%';
        m.style.top = y.toFixed(2) + '%';
        m.style.fontSize = layer.size + 'px';
        m.style.animationDelay = (-(seed % 9)).toFixed(1) + 's';
        dust.appendChild(m);
      }
    });
    document.body.appendChild(dust);
    function syncPause() {
      if (document.hidden) dust.classList.add('ga-paused');
      else dust.classList.remove('ga-paused');
    }
    document.addEventListener('visibilitychange', syncPause);
    syncPause();

    /* ---------- page entrance ---------- */
    var main = document.querySelector('main') || document.querySelector('[role="main"]');
    if (main) {
      main.classList.add('ga-enter');
      main.addEventListener('animationend', function h(ev) {
        if (ev.target !== main) return;
        main.classList.remove('ga-enter');
        main.removeEventListener('animationend', h);
      });
      setTimeout(function () { main.classList.remove('ga-enter'); }, 1800);
    }

    /* ---------- scroll reveal ---------- */
    var CAND_SEL = '.sc-card, .card, .hq-card, .gicu-card, [class*="-card"], ' +
      '[class*="-panel"], .panel, .door, .tile, section, article, .stat, .series-head';
    var LIFT_SEL = 'a, .hq-card, .gicu-card, .sc-card, .card';
    var MAX_OBSERVED = 150;

    function excluded(el) {
      if (!el || el.nodeType !== 1) return true;
      if (el.closest('#galaMenu, #galaChatWidget, header, nav, script, style, template')) return true;
      if (el.closest('[id^="fimw"], .gm-panel')) return true;
      var cn = typeof el.className === 'string' ? el.className : '';
      if (/(^|\s)(gm|fimw)-/.test(cn)) return true;
      try {
        if (window.getComputedStyle(el).position === 'fixed') return true;
      } catch (e) { /* unreadable -> keep it */ }
      return false;
    }

    var all = Array.prototype.slice.call(document.querySelectorAll(CAND_SEL));
    var cands = all.filter(function (el) { return !excluded(el); });
    /* Leaves only: a candidate that wraps another candidate lets the
       inner ones rise on their own; the wrapper rides along. */
    var leaves = cands.filter(function (el) {
      return !cands.some(function (other) {
        return other !== el && el.contains(other);
      });
    });
    leaves = leaves.slice(0, MAX_OBSERVED);

    leaves.forEach(function (el, i) {
      if (el.matches(LIFT_SEL)) el.classList.add('ga-lift');
      el.classList.add('ga-pre', i % 2 ? 'ga-pre-r' : 'ga-pre-l');
    });

    function cleanup(el) {
      el.classList.remove('ga-pre', 'ga-pre-l', 'ga-pre-r', 'ga-in');
      el.style.transitionDelay = '';
    }
    function reveal(el) {
      if (!el.classList.contains('ga-pre')) return;
      el.classList.add('ga-in');
      revealed++;
      setTimeout(function () { cleanup(el); }, 1400);
    }

    if (!('IntersectionObserver' in window)) {
      /* No observer: nothing ever hides — reveal everything now. */
      leaves.forEach(reveal);
    } else {
      var batch = 0;
      var io = new IntersectionObserver(function (entries) {
        batch = 0;
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var el = en.target;
          io.unobserve(el);
          el.style.transitionDelay = Math.min(batch++ * 70, 350) + 'ms';
          reveal(el);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
      leaves.forEach(function (el) { io.observe(el); });
      /* Force-reveal sweep: whatever the observer missed is freed. */
      setTimeout(function () {
        leaves.forEach(function (el) {
          if (el.classList.contains('ga-pre')) { io.unobserve(el); reveal(el); }
        });
        io.disconnect();
      }, 3500);
    }

    api.installed = true;
    api.reason = 'installed';
    api.dustMotes = made;
    api.revealTargets = leaves.length;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
