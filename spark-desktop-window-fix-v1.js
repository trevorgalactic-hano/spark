/* SPARK PROFESSIONAL · DESKTOP WINDOW & ARRANGER FIX v1.0.0 · Dec 26, 2026
   Fixes desktop UX & windowing (1280x720, 1366x768, 1440x900, 1920x1080):
   1. Arranger (#sdArr) ALWAYS stays open and visible as the main window on desktop.
      Clicking or double-clicking an instrument in the left Sounds sidebar previews / adds
      a track while staying right on the Arranger — never switching to an unframed Play view.
   2. Every tool / instrument window (Play/Keyboard, Chord Player, Guitar, Drum Pads,
      Synth Banks, Edit Sound & FX, Arp & Randomizer, Auto-Correct, Phone Controller,
      Score, Album, Sound Lab, Tempo & Auto, Devices / I/O) opens as a properly bounded
      floating window ON TOP of the Arranger with a clear sticky header and prominent
      ✕ Close button (and Escape / backdrop dismiss), with zero horizontal or vertical clipping.
   3. Mixer opens docked cleanly along the BOTTOM of the workspace underneath the Arranger
      (~40% viewport height, resizable, full width, sticky header with prominent ✕ Close + Escape)
      so the Arranger tracks stay visible above it.
   4. Strictly scoped to desktop viewports (>= 901px); iPhone / mobile layout is untouched.
*/
(function () {
  'use strict';
  if (window.sparkDesktopWindowFixV1) return;
  var F = window.sparkDesktopWindowFixV1 = { version: '1.0.0', errors: [] };

  function $(id) { return document.getElementById(id); }
  function isDesktop() {
    return window.innerWidth >= 901 && document.documentElement.getAttribute('data-sp-layout') !== 'mobile';
  }
  function vis(el) {
    if (!el || el.hidden) return false;
    var s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  function oops(where, err) { F.errors.push(where + ': ' + (err && err.message || err)); }

  var CSS = [
    '/* Spark Desktop Window & Arranger Fix v1 */',
    '@media (min-width:901px){',
    '  /* 1. Never stretch #sdMain horizontally; keep #sdTools scrollable inside its own bounds */',
    '  body.sdwf-desktop #sdApp, body.sdwf-desktop #sdBody, body.sdwf-desktop #sdMain {',
    '    min-width: 0 !important; max-width: 100% !important; overflow-x: hidden !important; box-sizing: border-box !important;',
    '  }',
    '  body.sdwf-desktop #sdMain#sdMain { grid-template-columns: minmax(0, 1fr) !important; }',
    '  body.sdwf-desktop #sdMain#sdMain > #sdTools {',
    '    min-width: 0 !important; max-width: 100% !important; width: 100% !important; box-sizing: border-box !important;',
    '    overflow-x: auto !important; overflow-y: hidden !important; flex-wrap: nowrap !important;',
    '  }',
    '  /* 2. Arranger is ALWAYS visible as the main window underneath on desktop */',
    '  body.sdwf-desktop #sdMain#sdMain #sdArr,',
    '  body.sdwf-desktop #sdMain#sdMain.view-play #sdArr,',
    '  body.sdwf-desktop #sdMain#sdMain.view-mixer #sdArr,',
    '  body.sdwf-desktop #sdMain#sdMain.view-editor #sdArr {',
    '    display: grid !important; visibility: visible !important; opacity: 1 !important;',
    '    min-width: 0 !important; min-height: 0 !important;',
    '  }',
    '  /* Never show unframed #sdHost outside a proper saw-play floating window */',
    '  body.sdwf-desktop:not(.saw-play) #sdMain#sdMain > #sdHost { display: none !important; }',
    '',
    '  /* 3. Dimmed backdrop behind Play / Chords floating window */',
    '  #sdwfBackdrop {',
    '    position: fixed; inset: 0; z-index: 99990;',
    '    background: rgba(4, 8, 18, 0.52); backdrop-filter: blur(2px);',
    '  }',
    '  #sdwfBackdrop[hidden] { display: none !important; }',
    '',
    '  /* 4. Play / Keyboard / Chords floating window chrome & content */',
    '  html body.sdwf-desktop #sawChrome {',
    '    position: fixed !important; z-index: 99997 !important; box-sizing: border-box !important;',
    '    display: flex !important; align-items: center !important; justify-content: space-between !important; gap: 10px !important;',
    '    height: 54px !important; min-height: 54px !important; max-height: 54px !important;',
    '    padding: 5px 10px 5px 16px !important;',
    '    border: 1.5px solid #C9A227 !important; border-bottom: 1px solid rgba(201,162,39,.48) !important;',
    '    border-radius: 14px 14px 0 0 !important;',
    '    background: linear-gradient(180deg, #162040, #0c1328) !important;',
    '    color: #FFD968 !important; box-shadow: 0 -4px 28px rgba(0,0,0,.45) !important;',
    '  }',
    '  html body.sdwf-desktop #sawChrome[hidden] { display: none !important; }',
    '  html body.sdwf-desktop #sawChrome .saw-close {',
    '    flex: 0 0 auto !important; min-height: 44px !important; min-width: 96px !important; padding: 0 16px !important;',
    '    border-radius: 10px !important; border: 1.5px solid #FFD968 !important;',
    '    background: rgba(201, 162, 39, 0.24) !important; color: #FFF3C4 !important;',
    '    font: 800 14px/1 system-ui, sans-serif !important; cursor: pointer !important; white-space: nowrap !important;',
    '  }',
    '  html body.sdwf-desktop #sawChrome .saw-close:hover { background: rgba(201, 162, 39, 0.42) !important; }',
    '  html body.sdwf-desktop.saw-play #sdHost#sdHost {',
    '    display: flex !important; flex-direction: column !important; align-items: stretch !important; gap: 10px !important;',
    '    position: fixed !important; z-index: 99996 !important;',
    '    left: var(--saw-x, 80px) !important; top: calc(var(--saw-y, 68px) + 54px) !important;',
    '    width: var(--saw-w, 1040px) !important; height: calc(var(--saw-h, 560px) - 54px) !important;',
    '    max-width: calc(100vw - 48px) !important; max-height: calc(100vh - 140px) !important;',
    '    margin: 0 !important; padding: 12px 14px !important; box-sizing: border-box !important;',
    '    background: linear-gradient(180deg, #0b1224, #060a16) !important;',
    '    border: 1.5px solid #C9A227 !important; border-top: 0 !important; border-radius: 0 0 14px 14px !important;',
    '    overflow-y: auto !important; overflow-x: hidden !important;',
    '    box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72) !important;',
    '  }',
    '  html body.sdwf-desktop.saw-play #sdHost > #sdLayerRail { display: none !important; }',
    '  html body.sdwf-desktop.saw-play #sdHost > #sdLayerReadout { display: flex !important; flex: 0 0 auto !important; width: 100% !important; height: auto !important; margin: 0 !important; }',
    '  html body.sdwf-desktop.saw-play #sdHost > #sp2DeskPlay {',
    '    display: flex !important; flex-direction: column !important; flex: 0 0 auto !important;',
    '    width: 100% !important; max-width: 100% !important; min-width: 0 !important; height: auto !important; overflow: visible !important;',
    '  }',
    '  html body.sdwf-desktop.saw-play:not(.sp2-desk-chords):not(.sp2-desk-strings) #sdHost > #spkKeysZone {',
    '    display: flex !important; flex-direction: column !important; flex: 1 1 auto !important;',
    '    width: 100% !important; max-width: 100% !important; min-width: 0 !important; min-height: 280px !important; height: auto !important;',
    '    visibility: visible !important; opacity: 1 !important; overflow-x: auto !important; overflow-y: visible !important;',
    '  }',
    '  html body.sdwf-desktop.saw-play:not(.sp2-desk-chords):not(.sp2-desk-strings) #sdHost #spkKeysZone > #spkKeysPanel {',
    '    display: flex !important; flex-direction: column !important; width: 100% !important; max-width: 100% !important; height: auto !important; min-height: 250px !important;',
    '  }',
    '  html body.sdwf-desktop.saw-play:not(.sp2-desk-chords):not(.sp2-desk-strings) #sdHost #spk4Bed {',
    '    width: 100% !important; min-width: 660px !important;',
    '  }',
    '  html body.sdwf-desktop.saw-play.sp2-desk-chords #sdHost > #sp2DeskPlay { flex: 1 1 auto !important; align-items: center !important; }',
    '  html body.sdwf-desktop.saw-play.sp2-desk-chords #sdHost #sdChordHost { display: block !important; width: 100% !important; max-width: 680px !important; }',
    '  html body.sdwf-desktop.saw-play.sp2-desk-chords #sdHost #sdChordGrid svg { max-height: calc(var(--saw-h, 560px) - 236px) !important; width: auto !important; max-width: 100% !important; }',
    '  html body.sdwf-desktop.saw-play.sp2-desk-strings #sdHost > #sp2DeskPlay { flex: 1 1 auto !important; }',
    '',
    '  /* 5. Bottom-docked Mixer underneath the Arranger on Desktop */',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain,',
    '  body.sdwf-desktop.swm-mixer-open.ssp-dock-collapsed #sdMain#sdMain,',
    '  body.sdwf-desktop.saw-on.swm-mixer-open #sdMain#sdMain {',
    '    grid-template-rows: 54px auto minmax(180px, 1fr) var(--swm-mixer-h, 290px) !important;',
    '  }',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain > #sdDock {',
    '    display: grid !important; grid-template-columns: minmax(0, 1fr) 150px !important;',
    '    position: relative !important; width: 100% !important; max-width: 100% !important; min-width: 0 !important;',
    '    box-sizing: border-box !important; overflow: hidden !important;',
    '    padding: 52px 8px 8px !important; margin: 0 !important;',
    '    border-top: 2px solid #C9A227 !important;',
    '    background: linear-gradient(180deg, rgba(14,22,44,.98), rgba(7,12,24,.99)) !important;',
    '    box-shadow: 0 -10px 30px rgba(0,0,0,.45) !important; z-index: 25 !important;',
    '  }',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain > #sdDock > #swmMixHandle {',
    '    position: absolute !important; top: 0 !important; left: 0 !important; right: 0 !important; height: 10px !important;',
    '    cursor: ns-resize !important; z-index: 30 !important; background: rgba(201,162,39,.18) !important;',
    '  }',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain > #sdDock > #swmMixBar {',
    '    position: absolute !important; top: 10px !important; left: 0 !important; right: 0 !important; height: 42px !important;',
    '    display: flex !important; align-items: center !important; justify-content: space-between !important;',
    '    padding: 0 12px !important; box-sizing: border-box !important; z-index: 28 !important;',
    '    background: linear-gradient(180deg, #162040, #0d152a) !important;',
    '    border-bottom: 1px solid rgba(201,162,39,.38) !important;',
    '  }',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain > #sdDock > #swmMixBar #swmMixLabel {',
    '    font: 800 13px/1 Orbitron, system-ui, sans-serif !important; letter-spacing: .08em !important; color: #FFD968 !important;',
    '  }',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain > #sdDock > #swmMixBar #swmMixClose {',
    '    min-height: 34px !important; min-width: 88px !important; padding: 0 14px !important;',
    '    border-radius: 9px !important; border: 1.5px solid #FFD968 !important;',
    '    background: rgba(201,162,39,.24) !important; color: #FFF3C4 !important;',
    '    font: 800 13px/1 system-ui, sans-serif !important; cursor: pointer !important;',
    '  }',
    '  body.sdwf-desktop.swm-mixer-open #sdMain#sdMain > #sdDock > :not(#swmMixHandle):not(#swmMixBar):not(#sdPads) {',
    '    min-width: 0 !important; max-width: 100% !important; overflow-x: auto !important; overflow-y: auto !important;',
    '  }',
    '',
    '  /* 6. Bound all floating tool dialogs inside viewport on Desktop */',
    '  body.sdwf-desktop #sgpPanel, body.sdwf-desktop #ssvPanel, body.sdwf-desktop #skaPanel,',
    '  body.sdwf-desktop #ssaPanel, body.sdwf-desktop #shwPanel, body.sdwf-desktop #spmPanel,',
    '  body.sdwf-desktop #sksPanel, body.sdwf-desktop #spmgPanel, body.sdwf-desktop #swmPadsWin,',
    '  body.sdwf-desktop #sacWin, body.sdwf-desktop #sctlModal, body.sdwf-desktop #spIfxWin, body.sdwf-desktop #spSbWin {',
    '    max-width: calc(100vw - 48px) !important; max-height: calc(100vh - 96px) !important;',
    '    box-sizing: border-box !important;',
    '  }',
    '  body.sdwf-desktop .swm-bar {',
    '    position: sticky !important; top: 0 !important; z-index: 50 !important;',
    '    background: linear-gradient(180deg, #162040, #0c1328) !important;',
    '  }',
    '  body.sdwf-desktop .swm-bar .swm-close {',
    '    min-height: 44px !important; min-width: 92px !important; padding: 0 14px !important;',
    '    border: 1.5px solid #FFD968 !important; background: rgba(201,162,39,.24) !important; color: #FFF3C4 !important;',
    '    font-weight: 800 !important;',
    '  }',
    '}'
  ].join('\n');

  function ensureStyle() {
    if ($('sdwfStyle')) return;
    var s = document.createElement('style');
    s.id = 'sdwfStyle';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function ensureBackdrop() {
    var b = $('sdwfBackdrop');
    if (!b) {
      b = document.createElement('div');
      b.id = 'sdwfBackdrop';
      b.hidden = true;
      b.setAttribute('aria-hidden', 'true');
      b.addEventListener('click', function () {
        try {
          if (window.sparkArrangerWorkspaceV1 && window.sparkArrangerWorkspaceV1.close) {
            window.sparkArrangerWorkspaceV1.close();
          }
        } catch (e) {}
        closePlayCleanly();
      });
      document.body.appendChild(b);
    }
    return b;
  }

  function syncDesktopClass() {
    var desk = isDesktop();
    document.body.classList.toggle('sdwf-desktop', desk);
    return desk;
  }

  /* ---------------- Track recent sidebar / header clicks ---------------- */
  var lastSidebarPointerAt = 0;
  var lastHeadPointerAt = 0;
  var explicitPlayWindowUntil = 0;

  document.addEventListener('pointerdown', function (e) {
    if (!isDesktop()) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sdBrowser, #sdBrowserBody, #sdSounds, .spk4-instlist')) {
      lastSidebarPointerAt = Date.now();
    } else if (t.closest('#sdHeads .head') && !t.closest('button, input, select, a, .fader, .knob')) {
      lastHeadPointerAt = Date.now();
    } else if (t.closest('#sawDock [data-saw]')) {
      explicitPlayWindowUntil = Date.now() + 1200;
    }
  }, true);

  document.addEventListener('click', function (e) {
    if (!isDesktop()) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('#sdBrowser, #sdBrowserBody, #sdSounds, .spk4-instlist')) {
      lastSidebarPointerAt = Date.now();
    }
    if (!e.isTrusted && t.closest('#sgpBtn, #sgpBtnP') && (Date.now() - lastSidebarPointerAt) < 1400 && Date.now() >= explicitPlayWindowUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }

    var mvPlay = t.closest('#sdTools [data-mv="play"], [data-mv="play"]');
    if (mvPlay) {
      var now = Date.now();
      var isExplicit = now < explicitPlayWindowUntil;
      if (!isExplicit) {
        var fromSidebar = (now - lastSidebarPointerAt) < 1000;
        var fromHead = (now - lastHeadPointerAt) < 500;
        if (!e.isTrusted || fromSidebar || fromHead) {
          e.preventDefault();
          e.stopImmediatePropagation();
          keepArrangerMain();
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        openPlayWindow('keys');
        return;
      }
    }

    var mvMix = t.closest('#sdTools [data-mv="mixer"], [data-mv="mixer"]');
    if (mvMix) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openBottomMixer();
      return;
    }
  }, true);

  function keepArrangerMain() {
    if (!isDesktop()) return;
    var m = $('sdMain');
    var SD = window.galaSparkDeepSpace;
    if (!document.body.classList.contains('saw-play')) {
      if (m && m.classList.contains('view-play')) m.classList.remove('view-play');
      if (SD && SD.mainView === 'play') SD.mainView = 'arrange';
    }
    if (m && m.classList.contains('view-mixer')) {
      m.classList.remove('view-mixer');
      if (SD && SD.mainView === 'mixer') SD.mainView = 'arrange';
    }
    if (SD && SD.mainView === 'arrange') {
      try {
        document.querySelectorAll('#sdTools [data-mv]').forEach(function (x) {
          var on = x.getAttribute('data-mv') === 'arrange';
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', String(on));
        });
      } catch (e) {}
    }
  }

  function openPlayWindow(mode) {
    if (!isDesktop()) return;
    explicitPlayWindowUntil = Date.now() + 1200;
    try {
      var W = window.sparkArrangerWorkspaceV1;
      if (W && typeof W.open === 'function') {
        W.open(mode || 'keys');
      }
    } catch (e) { oops('openPlayWindow', e); }
    setTimeout(layoutPlayWindow, 40);
    setTimeout(layoutPlayWindow, 220);
  }

  function closePlayCleanly() {
    document.body.classList.remove('saw-play', 'saw-window', 'saw-keys', 'saw-chords', 'sp2-desk-chords', 'sp2-desk-strings');
    var ch = $('sawChrome');
    if (ch) ch.hidden = true;
    var bd = $('sdwfBackdrop');
    if (bd) bd.hidden = true;
    keepArrangerMain();
  }

  function openBottomMixer() {
    if (!isDesktop()) return;
    keepArrangerMain();
    var M = window.sparkWindowsMixerV1;
    var vh = window.innerHeight;
    var targetH = Math.max(220, Math.min(Math.round(vh * 0.40), 340));
    try {
      if (M && typeof M.openMixer === 'function') {
        M.openMixer();
        var curH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--swm-mixer-h'), 10) || 0;
        if (curH < 200 || curH > Math.round(vh * 0.55)) {
          if (typeof M.setMixerHeight === 'function') M.setMixerHeight(targetH);
          else document.documentElement.style.setProperty('--swm-mixer-h', targetH + 'px');
        }
      }
    } catch (e) { oops('openBottomMixer', e); }
  }

  function wrapWorkspaceOpen() {
    var W = window.sparkArrangerWorkspaceV1;
    if (!W || typeof W.open !== 'function' || W.open.__sdwfWrapped) return;
    var origOpen = W.open;
    function wrappedOpen(id) {
      if (isDesktop()) {
        var now = Date.now();
        var fromSidebarAuto = (now - lastSidebarPointerAt) < 1400 && now >= explicitPlayWindowUntil;
        if (fromSidebarAuto && (id === 'keys' || id === 'chords' || id === 'guitar' || id === 'pads')) {
          keepArrangerMain();
          return;
        }
        if (id === 'keys' || id === 'chords') {
          explicitPlayWindowUntil = now + 1200;
        }
      }
      var res = origOpen.apply(this, arguments);
      if (isDesktop() && (id === 'keys' || id === 'chords')) {
        setTimeout(layoutPlayWindow, 30);
        setTimeout(layoutPlayWindow, 260);
      }
      return res;
    }
    wrappedOpen.__sdwfWrapped = true;
    W.open = wrappedOpen;
  }

  /* HB-113: opening the desktop Play window writes inline display:flex !important (plus its
     fixed-window left/top/width/height) on #sdHost. Inline !important beats the stylesheet rule
     body.sdwf-desktop:not(.saw-play) #sdMain > #sdHost { display:none !important }, so after Close
     #sdHost stayed in the layout as a static 1100px grid column and squeezed the Arranger to ~42px
     (blank starfield with only the floating Split/Join pill left). Clear those inline layout styles
     whenever the Play window is not open so the Arranger always gets its full width back. */
  var HOST_INLINE_PROPS = ['display', 'flex-direction', 'align-items', 'left', 'top', 'width', 'height'];
  function releaseHostInlineLayout() {
    var host = $('sdHost');
    if (!host || !host.getAttribute('style')) return;
    if (host.style.getPropertyValue('display') !== 'flex' || host.style.getPropertyPriority('display') !== 'important') return;
    HOST_INLINE_PROPS.forEach(function (p) { host.style.removeProperty(p); });
    if (!host.getAttribute('style')) host.removeAttribute('style');
    F.hostReleases = (F.hostReleases || 0) + 1;
  }

  function layoutPlayWindow() {
    var bd = ensureBackdrop();
    if (!isDesktop() || !document.body.classList.contains('saw-play')) {
      bd.hidden = true;
      releaseHostInlineLayout();
      return;
    }
    bd.hidden = false;

    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var marginX = 24;
    var topMin = 64;
    var bottomMargin = 28;

    var w = Math.min(1100, vw - marginX * 2);
    var h = Math.min(580, vh - topMin - bottomMargin);
    var x = Math.max(marginX, Math.round((vw - w) / 2));
    var y = Math.max(topMin, Math.round((vh - h) / 2));
    if (x + w > vw - marginX) w = Math.max(320, vw - marginX - x);
    if (y + h > vh - bottomMargin) h = Math.max(320, vh - bottomMargin - y);

    var st = document.documentElement.style;
    st.setProperty('--saw-x', x + 'px');
    st.setProperty('--saw-y', y + 'px');
    st.setProperty('--saw-w', w + 'px');
    st.setProperty('--saw-h', h + 'px');

    var ch = $('sawChrome');
    if (ch) {
      ch.hidden = false;
      ch.style.left = x + 'px';
      ch.style.top = y + 'px';
      ch.style.width = w + 'px';
      var cb = $('sawChromeClose');
      if (cb && cb.textContent !== '✕ Close') cb.textContent = '✕ Close';
    }

    var host = $('sdHost');
    if (host) {
      host.style.setProperty('display', 'flex', 'important');
      host.style.setProperty('flex-direction', 'column', 'important');
      host.style.setProperty('align-items', 'stretch', 'important');
      host.style.setProperty('left', x + 'px', 'important');
      host.style.setProperty('top', (y + 54) + 'px', 'important');
      host.style.setProperty('width', w + 'px', 'important');
      host.style.setProperty('height', (h - 54) + 'px', 'important');

      var kz = $('spkKeysZone');
      if (kz && kz.parentNode !== host) {
        host.appendChild(kz);
      }
      /* HB-117 polish: in the Chords window the keyboard zone must stay hidden. The inline
         display:flex !important written while the Keyboard window was open used to survive the
         switch to Chords (and opening Chords passes through Keyboard first), so the keyboard stayed
         on top of the Chord Player and pushed the Circle of Fifths below the window. Clear those
         inline styles whenever the Chord Player (or Strings) is the active surface. */
      var chordsSurface = document.body.classList.contains('sp2-desk-chords') || document.body.classList.contains('saw-chords') || document.body.classList.contains('sp2-desk-strings');
      if (kz && chordsSurface && kz.style.getPropertyValue('display') === 'flex' && kz.style.getPropertyPriority('display') === 'important') {
        ['display', 'flex-direction', 'width', 'min-width', 'flex', 'min-height'].forEach(function (p) { kz.style.removeProperty(p); });
        if (!kz.getAttribute('style')) kz.removeAttribute('style');
        var kp0 = $('spkKeysPanel');
        if (kp0) { ['width', 'height', 'min-height'].forEach(function (p) { kp0.style.removeProperty(p); }); if (!kp0.getAttribute('style')) kp0.removeAttribute('style'); }
      }
      if (kz && !chordsSurface) {
        kz.style.setProperty('display', 'flex', 'important');
        kz.style.setProperty('flex-direction', 'column', 'important');
        kz.style.setProperty('width', '100%', 'important');
        kz.style.setProperty('min-width', '100%', 'important');
        kz.style.setProperty('flex', '1 1 auto', 'important');
        kz.style.setProperty('min-height', '260px', 'important');
        var kp = $('spkKeysPanel');
        if (kp) {
          kp.style.setProperty('width', '100%', 'important');
          kp.style.setProperty('height', 'auto', 'important');
          kp.style.setProperty('min-height', '250px', 'important');
        }
        var bed = $('spk4Bed');
        if (bed && bed.parentElement) {
          bed.parentElement.style.setProperty('width', '100%', 'important');
          bed.style.setProperty('width', '100%', 'important');
        }
      }
    }
  }

  var DIALOG_SEL = [
    '#sgpPanel', '#ssvPanel', '#skaPanel', '#ssaPanel', '#shwPanel',
    '#spmPanel', '#sksPanel', '#spmgPanel', '#swmPadsWin', '#sacWin',
    '#sctlModal', '#spIfxWin', '#spSbWin', '[role="dialog"]:not(#swmPhoneMix)'
  ].join(',');

  function clampFloatingDialogs() {
    if (!isDesktop()) return;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var nodes = document.querySelectorAll(DIALOG_SEL);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!vis(el)) continue;
      if (el.id === 'sctlBackdrop' || el.id === 'sdwfBackdrop' || el.id === 'sdDock') continue;
      var s = getComputedStyle(el);
      if (s.position !== 'fixed' && s.position !== 'absolute') continue;
      var r = el.getBoundingClientRect();
      if (r.width >= vw - 4 && r.height >= vh - 4) continue;

      var needsAdjust = (r.right > vw - 16) || (r.left < 16) || (r.bottom > vh - 16) || (r.top < 52);
      if (!needsAdjust) continue;

      var maxW = vw - 48;
      var maxH = vh - 96;
      var targetW = Math.min(r.width, maxW);
      var targetH = Math.min(r.height, maxH);
      var newLeft = Math.max(24, Math.min(Math.round((vw - targetW) / 2), vw - 24 - targetW));
      var newTop = Math.max(60, Math.min(Math.round((vh - targetH) / 2), vh - 24 - targetH));

      el.style.setProperty('max-width', maxW + 'px', 'important');
      el.style.setProperty('max-height', maxH + 'px', 'important');
      el.style.setProperty('left', newLeft + 'px', 'important');
      el.style.setProperty('top', newTop + 'px', 'important');
      el.style.setProperty('right', 'auto', 'important');
      el.style.setProperty('bottom', 'auto', 'important');
      el.style.setProperty('transform', 'none', 'important');
      if (s.overflowY === 'visible') el.style.setProperty('overflow-y', 'auto', 'important');
    }
  }

  function enforce() {
    ensureStyle();
    if (!syncDesktopClass()) {
      var bd = $('sdwfBackdrop');
      if (bd) bd.hidden = true;
      return;
    }
    wrapWorkspaceOpen();
    keepArrangerMain();
    if ((Date.now() - lastSidebarPointerAt) < 1500 && Date.now() >= explicitPlayWindowUntil) {
      var gp = $('sgpPanel');
      if (gp && !gp.hidden) gp.hidden = true;
    }
    layoutPlayWindow();
    clampFloatingDialogs();
  }

  function observeMain() {
    var m = $('sdMain');
    if (!m || m.__sdwfObs) return;
    m.__sdwfObs = true;
    try {
      new MutationObserver(function () {
        if (isDesktop()) {
          keepArrangerMain();
          layoutPlayWindow();
        }
      }).observe(m, { attributes: true, attributeFilter: ['class'] });
      new MutationObserver(function () {
        if (isDesktop()) {
          keepArrangerMain();
          layoutPlayWindow();
        }
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { oops('obs', e); }
  }

  window.addEventListener('resize', function () {
    enforce();
  });

  function boot() {
    ensureStyle();
    ensureBackdrop();
    observeMain();
    enforce();
    setInterval(function () {
      if (window.galaSparkPlaying) return;
      try { observeMain(); enforce(); } catch (e) { oops('tick', e); }
    }, 350);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  F.enforce = enforce;
  F.layoutPlayWindow = layoutPlayWindow;
  F.openPlayWindow = openPlayWindow;
  F.openBottomMixer = openBottomMixer;
})();
