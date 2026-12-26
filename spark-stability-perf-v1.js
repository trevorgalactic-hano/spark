/* Spark Professional — HB-113 Play surface exclusivity + stability guard (Dec 26, 2026)
   Desktop floating Play / Keyboard window (#sdHost): exactly ONE Play surface may be visible at a time.
   Surfaces: Keyboard (#spkKeysZone), Chord Player / Circle of Fifths / Chord Grid (#sdChordHost inside #sp2DeskPlay),
   Strings (#sgPanel), Drum Pads (#swmPadsWin floating over the Play window), Audio track panel (#sptsAudioPanel).
   Several modules force the keyboard zone visible with display:flex !important (stylesheet and inline), which can
   leave the Keyboard painted over the Circle of Fifths. This guard decides the ONE active surface from the Play
   mode buttons / track surface and hides every other surface with an inline display:none !important, re-checking
   after every relevant DOM change (debounced) so no later module can bring a second surface back. */
(function () {
  'use strict';
  if (window.sparkStabilityPerfV1) return;
  var S = window.sparkStabilityPerfV1 = { version: '1.0.0', errors: [], runs: 0, hides: 0 };
  function $(id) { return document.getElementById(id); }
  function isDesktop() { return window.innerWidth >= 901 && document.documentElement.getAttribute('data-sp-layout') !== 'mobile'; }
  function playOpen() { var m = $('sdMain'); return !!(m && m.classList.contains('view-play') && document.body.classList.contains('saw-play')); }
  function pressed(id) { var b = $(id); return !!(b && b.getAttribute('aria-pressed') === 'true'); }
  function shown(el) { if (!el || el.hidden) return false; var r = el.getBoundingClientRect(); var cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden'; }
  function oops(w, e) { S.errors.push(w + ': ' + (e && e.message || e)); if (S.errors.length > 20) S.errors.shift(); }

  var HIDE_ATTR = 'data-ssp-hidden';
  function hide(el) {
    if (!el) return;
    if (el.getAttribute(HIDE_ATTR) !== '1' || el.style.getPropertyValue('display') !== 'none' || el.style.getPropertyPriority('display') !== 'important') {
      el.style.setProperty('display', 'none', 'important');
      el.setAttribute(HIDE_ATTR, '1');
      S.hides++;
    }
  }
  function unhide(el) {
    if (!el || el.getAttribute(HIDE_ATTR) !== '1') return;
    el.removeAttribute(HIDE_ATTR);
    if (el.style.getPropertyValue('display') === 'none' && el.style.getPropertyPriority('display') === 'important') el.style.removeProperty('display');
  }

  function padsVisible() {
    var w = $('swmPadsWin');
    if (w && !w.hidden && shown(w)) return true;
    var host = $('sdHost');
    var p = $('sdPads');
    if (host && p && host.contains(p) && shown(p)) return true;
    return false;
  }

  function activeSurface() {
    var body = document.body.classList;
    if (body.contains('spts-audio')) return 'audio';
    if (padsVisible() && (body.contains('spts-drums') || body.contains('swm-pads-open'))) return 'drums';
    if (body.contains('sp2-desk-strings')) return 'strings';
    if (pressed('sdPlayModeChords') || body.contains('sp2-desk-chords')) return 'chords';
    return 'keys';
  }

  var applying = false;
  function enforceSurfaces() {
    if (applying) return;
    applying = true;
    try {
      var kz = $('spkKeysZone'), ch = $('sdChordHost'), sg = $('sgPanel'), ap = $('sptsAudioPanel');
      if (!isDesktop() || !playOpen()) {
        [kz, ch, sg].forEach(unhide);
        S.surface = null;
        return;
      }
      var a = activeSurface();
      S.surface = a;
      S.runs++;
      if (a === 'keys') { unhide(kz); hide(ch); if (sg && $('sdHost') && $('sdHost').contains(sg)) hide(sg); }
      else if (a === 'chords') { hide(kz); unhide(ch); if (sg && $('sdHost') && $('sdHost').contains(sg)) hide(sg); }
      else if (a === 'strings') { hide(kz); hide(ch); unhide(sg); }
      else { hide(kz); hide(ch); if (sg && $('sdHost') && $('sdHost').contains(sg)) hide(sg); }
      if (a !== 'audio' && ap && !ap.hidden && a !== 'drums') { /* audio panel manages its own hidden flag */ }
    } catch (e) { oops('enforceSurfaces', e); }
    finally { applying = false; }
  }
  S.enforceSurfaces = enforceSurfaces;
  S.state = function () { return { surface: S.surface || null, runs: S.runs, hides: S.hides, errors: S.errors.slice() }; };


  /* ---------------- Audio Buffer / Performance + Reset Audio ---------------- */
  var MODE_KEY = 'sparkAudioBufferModeV1';
  function savedMode() { try { return localStorage.getItem(MODE_KEY) === 'safe' ? 'safe' : 'balanced'; } catch (e) { return 'balanced'; } }
  function liveCtx() { try { var L = window.galaSparkLab; var c = L && L.ac ? L.ac() : null; if (c && c.createGain) return c; } catch (e) {} try { var SD = window.galaSparkDeepSpace; if (SD && SD.ctxLive) { var c2 = SD.ctxLive(); if (c2) return c2; } } catch (e) {} return null; }
  function resumeIfNeeded() {
    var c = liveCtx();
    if (c && (c.state === 'suspended' || c.state === 'interrupted')) { try { var p = c.resume(); if (p && p.catch) p.catch(function () {}); S.resumes = (S.resumes || 0) + 1; } catch (e) {} }
  }
  function installAudioPanelControls() {
    var panel = $('spInfPanel');
    if (!panel || $('sspAudioBuf')) return !!panel;
    var anchor = panel.querySelector('.sp-inf-actions');
    if (!anchor) return false;
    var box = document.createElement('div');
    box.id = 'sspAudioBuf';
    box.innerHTML = '<div class="sp-inf-sec-lbl"><span>Audio Buffer / Performance</span><span id="sspBufNote"></span></div>' +
      '<div class="sp-inf-modes" id="sspBufModes">' +
      '<button type="button" class="sp-inf-mode-btn" data-ssp-buf="balanced" aria-pressed="false"><b>Balanced</b><span>Default buffer · Low delay</span></button>' +
      '<button type="button" class="sp-inf-mode-btn" data-ssp-buf="safe" aria-pressed="false"><b>Smooth / Safe Buffer</b><span>Larger buffer · Fewer glitches</span></button>' +
      '</div><div id="sspBufMsg" aria-live="polite" style="font-size:12px;color:#c9d6e0;margin-top:6px"></div>';
    anchor.parentNode.insertBefore(box, anchor);
    var st = document.createElement('style');
    st.id = 'sspAudioBufStyles';
    st.textContent = '#sspBufModes{display:flex;gap:8px;flex-wrap:wrap}#sspBufModes .sp-inf-mode-btn{flex:1 1 150px;min-height:44px}#sspBufModes .sp-inf-mode-btn[aria-pressed="true"]{border-color:#C9A227!important;box-shadow:0 0 0 1px rgba(201,162,39,.6)}';
    document.head.appendChild(st);
    box.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ssp-buf]');
      if (!b) return;
      var m = b.getAttribute('data-ssp-buf');
      try { localStorage.setItem(MODE_KEY, m); } catch (x) {}
      paintBuf();
      var msg = $('sspBufMsg');
      var active = window.__sparkAudioBufferMode || 'balanced';
      if (msg) msg.textContent = m === active ? (m === 'safe' ? 'Smooth / Safe Buffer is active.' : 'Balanced buffer is active.') : 'Saved. Reload Spark to apply the ' + (m === 'safe' ? 'Smooth / Safe Buffer' : 'Balanced') + ' setting.';
    });
    paintBuf();
    return true;
  }
  function paintBuf() {
    var saved = savedMode();
    document.querySelectorAll('#sspBufModes [data-ssp-buf]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-ssp-buf') === saved)); });
    var note = $('sspBufNote');
    if (note) { var c = liveCtx(); var lat = c && c.baseLatency ? Math.round(c.baseLatency * 1000) + ' ms' : ''; note.textContent = ((window.__sparkAudioBufferMode || 'balanced') === 'safe' ? 'Safe buffer' : 'Balanced') + (lat ? ' · ' + lat : ''); }
  }
  S.audioBuffer = function () { var c = liveCtx(); return { saved: savedMode(), active: window.__sparkAudioBufferMode || 'balanced', baseLatency: c ? c.baseLatency : null, state: c ? c.state : null }; };
  S.resetAudio = function () { try { var ie = window.sparkInfinityEngineV1; if (ie && ie.panic) ie.panic(); } catch (e) { oops('panic', e); } resumeIfNeeded(); };

  var pending = 0;
  function soon() {
    if (pending) return;
    /* microtask: runs before the browser paints, so a second surface never flashes on screen */
    pending = 1;
    Promise.resolve().then(function () { pending = 0; enforceSurfaces(); });
  }
  function boot() {
    enforceSurfaces();
    try {
      new MutationObserver(function (muts) {
        var onlyReadouts = muts.every(function (m) { var t = m.target.nodeType === 3 ? m.target.parentNode : m.target; return t && t.closest && t.closest('#sdTime, #sdTimeP, #sdPosBig, #sdPosBigP, #spkPos, #spkTime'); });
        if (onlyReadouts) return;
        if (applying) {
          /* ignore our own display writes */
          var foreign = muts.some(function (m) { return !(m.type === 'attributes' && m.attributeName === 'style' && m.target.getAttribute && m.target.getAttribute(HIDE_ATTR) === '1' && m.target.style.getPropertyValue('display') === 'none'); });
          if (!foreign) return;
        }
        soon();
      }).observe(document.body, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-pressed'], childList: true, subtree: true });
    } catch (e) { oops('observer', e); }
    document.addEventListener('click', function () { soon(); setTimeout(enforceSurfaces, 60); setTimeout(enforceSurfaces, 320); }, true);
    window.addEventListener('resize', soon);
    setInterval(enforceSurfaces, 500);
    /* the Infinity Engine panel is built lazily on first open, so keep watching for it */
    setInterval(function () { try { installAudioPanelControls(); } catch (e) { oops('audioPanel', e); } }, 700);
    document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('#sdEngineTag')) [80, 300, 800].forEach(function (ms) { setTimeout(function () { try { installAudioPanelControls(); } catch (x) {} }, ms); }); }, true);
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, resumeIfNeeded, true); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) resumeIfNeeded(); });
    window.addEventListener('focus', resumeIfNeeded);
    setInterval(function () { if (!document.hidden) { var c = liveCtx(); if (c && c.state === 'suspended' && (window.galaSparkPlaying || (window.galaSparkDeepSpace && window.galaSparkDeepSpace.anyPlaying && window.galaSparkDeepSpace.anyPlaying()))) resumeIfNeeded(); } }, 1500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
