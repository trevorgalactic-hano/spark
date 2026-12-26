/* SPARK PROFESSIONAL · DESKTOP MUSICAL TYPING & DOWNLOAD FIX v1.0.0 · Dec 26, 2026
   Fixes two real-world Desktop issues:
   1. Musical Typing reliability on Desktop (Windows Edge / Chrome / Mac):
      - Synchronous capture-phase keydown/keyup handler so A plays C4 instead of toggling Track Automation
        (Shift+A or Keys: OFF still toggles Automation), with zero double-triggering.
      - Standard DAW layout: A S D F G H J K L ; (white), W E T Y U O P (black), Z / X (octave C1..C6, default C4).
      - Synchronously resumes AudioContext(s) inside keydown, resolves the active track/instrument
        (Country Collection like Pedal Steel Guitar, Concert Grand, Synth Banks, Drum Kits, Engine v1 legacy fallback),
        supports polyphony, keyup release, on-screen key lighting, and MIDI recording when armed.
      - Compact Desktop "⌨️ Keys: ON" toggle pill + live note badge right in the visible Arranger toolbar.
      - Defensive guard against zero-delay feedback DelayNode poisoning Web Audio with NaN.
   2. Always-visible Desktop "⬇ Get App" button + working Windows/Mac download & install flow:
      - Places "⬇ Get App" right at the front of #sdTools (next to Windows menu) so it is always visible
        at 1280x720 and 1366x768 (never clipped off-screen at x=2333).
      - Ensures Download modal fits cleanly within 1280x720 / 1366x768 with zero clipping and visible ✕ Close.
      - Provides 1-click PWA install when beforeinstallprompt is available, clear Microsoft Edge address-bar
        install instructions, and instant working Windows App Launcher (.bat) & Desktop Shortcut (.url)
        downloads so Windows users never hit a dead-end 404 link. Preserves Founder unlock & Stripe plans.
   Additive, modular, zero network calls, zero tracking. */
(function () {
  'use strict';
  if (window.sparkDesktopTypingDownloadV1) return;

  /* =========================================================================
     0. DEFENSIVE GUARD: Prevent zero-delay feedback DelayNode NaN poisoning
     ========================================================================= */
  try {
    var BAC = window.BaseAudioContext || window.AudioContext || window.webkitAudioContext;
    if (BAC && BAC.prototype && typeof BAC.prototype.createDelay === 'function' && !BAC.prototype.__sdtdDelayGuarded) {
      var origCreateDelay = BAC.prototype.createDelay;
      BAC.prototype.createDelay = function (maxDelayTime) {
        var node = arguments.length > 0 ? origCreateDelay.call(this, maxDelayTime) : origCreateDelay.call(this);
        try {
          if (maxDelayTime === 2.2 && node && node.delayTime && node.delayTime.value === 0) {
            node.delayTime.value = 0.25;
          }
        } catch (e) {}
        return node;
      };
      BAC.prototype.__sdtdDelayGuarded = true;
    }
  } catch (e) {}

  var VERSION = '1.0.0';
  var MIN_BASE = 24; /* C1 */
  var MAX_BASE = 84; /* C6 */
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var KEYMAP = {
    a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7,
    y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16
  };

  var state = {
    enabled: true,
    base: 60, /* C4 */
    held: Object.create(null),
    fallbackCtx: null,
    fallbackVoices: Object.create(null),
    deferredPrompt: null,
    pwaInstalled: false,
    badgeTimer: 0,
    lastNote: null,
    notesPlayed: 0
  };

  function $(id) { return document.getElementById(id); }
  function isPhone() { return window.innerWidth <= 900; }
  function noteName(m) { return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function isEditable(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      var ty = (el.type || 'text').toLowerCase();
      return ['button', 'checkbox', 'radio', 'range', 'file', 'submit', 'reset', 'color'].indexOf(ty) < 0;
    }
    return el.isContentEditable === true;
  }

  function isModalBlocking() {
    var ids = ['sdlBackdrop', 'sprojBackdrop', 'sparkFreshWall', 'galaGate'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (!el || el.hidden) continue;
      try {
        var cs = getComputedStyle(el);
        if (cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05) {
          var r = el.getBoundingClientRect();
          if (r.width > 120 && r.height > 120) return true;
        }
      } catch (e) {}
    }
    return false;
  }

  function getBase() {
    try {
      if (window.SparkKeys && typeof window.SparkKeys.base === 'number') {
        state.base = window.SparkKeys.base;
      }
    } catch (e) {}
    return state.base;
  }

  function wakeAllAudioContexts() {
    try {
      var L = window.galaSparkLab || window.__sparkLab;
      if (L && typeof L.ac === 'function') {
        var ac = L.ac();
        if (ac && ac.state === 'suspended' && typeof ac.resume === 'function') ac.resume();
      }
    } catch (e) {}
    try {
      var E = window.sparkEngineV1;
      if (E && E.ctx && E.ctx.state === 'suspended') E.ctx.resume();
    } catch (e) {}
    try {
      if (state.fallbackCtx && state.fallbackCtx.state === 'suspended') state.fallbackCtx.resume();
    } catch (e) {}
  }

  function getActiveInstrumentInfo() {
    try {
      if (window.SparkKeys && typeof window.SparkKeys.getInstrument === 'function') {
        var gi = window.SparkKeys.getInstrument();
        if (gi && gi.name) return gi;
      }
    } catch (e) {}
    try {
      var tr = typeof window.__sparkActiveTrack === 'function' ? window.__sparkActiveTrack() : null;
      if (tr) {
        if (tr.drums) return { kind: 'kit', name: tr.drums };
        if (tr.inst) return { kind: 'voice', name: tr.inst };
      }
    } catch (e) {}
    return { kind: 'voice', name: 'Spark Keys' };
  }

  function fallbackNoteOn(midi) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      if (!state.fallbackCtx) state.fallbackCtx = new AC();
      var ctx = state.fallbackCtx;
      if (ctx.state === 'suspended') ctx.resume();
      var t = ctx.currentTime;
      var osc = ctx.createOscillator();
      var osc2 = ctx.createOscillator();
      var flt = ctx.createBiquadFilter();
      var gain = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      osc2.frequency.setValueAtTime(midiToFreq(midi) * 2, t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(3400, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.28);
      osc.connect(flt);
      osc2.connect(flt);
      flt.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc2.start(t);
      state.fallbackVoices[midi] = { oscs: [osc, osc2], gain: gain, ctx: ctx };
      return true;
    } catch (e) {
      return false;
    }
  }

  function fallbackNoteOff(midi) {
    var v = state.fallbackVoices[midi];
    if (!v) return;
    delete state.fallbackVoices[midi];
    try {
      var t = v.ctx.currentTime;
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(Math.max(v.gain.gain.value, 0.0002), t);
      v.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      v.oscs.forEach(function (o) { try { o.stop(t + 0.22); } catch (e) {} });
    } catch (e) {}
  }

  function paintOnScreenKey(midi, on) {
    try {
      var el = document.querySelector('#spk4Bed [data-midi="' + midi + '"]');
      if (el) el.classList.toggle('on', !!on);
    } catch (e) {}
  }

  function showBadge(text) {
    var b = $('sdtdNoteBadge');
    if (!b) return;
    b.textContent = text;
    b.classList.add('active');
    clearTimeout(state.badgeTimer);
    state.badgeTimer = setTimeout(function () {
      if (Object.keys(state.held).length === 0) {
        b.classList.remove('active');
      }
    }, 1100);
  }

  function playNote(midi) {
    wakeAllAudioContexts();
    var played = false;
    try {
      if (window.SparkKeys && typeof window.SparkKeys.noteOn === 'function') {
        window.SparkKeys.noteOn(midi);
        played = true;
      }
    } catch (e) {
      played = false;
    }
    if (!played) {
      try {
        var L = window.galaSparkLab || window.__sparkLab;
        var inst = getActiveInstrumentInfo();
        if (L && typeof L.perfKey === 'function') {
          L.perfKey(midi, inst.name);
          played = true;
        }
      } catch (e2) {}
    }
    if (!played) {
      played = fallbackNoteOn(midi);
    }
    paintOnScreenKey(midi, true);
    state.notesPlayed++;
    var instInfo = getActiveInstrumentInfo();
    state.lastNote = { midi: midi, name: noteName(midi), inst: instInfo.name };
    showBadge(noteName(midi) + ' · ' + instInfo.name);
    return played;
  }

  function releaseNote(midi) {
    try {
      if (window.SparkKeys && typeof window.SparkKeys.noteOff === 'function') {
        window.SparkKeys.noteOff(midi);
      }
    } catch (e) {}
    fallbackNoteOff(midi);
    paintOnScreenKey(midi, false);
  }

  function releaseAllNotes() {
    var keys = Object.keys(state.held);
    for (var i = 0; i < keys.length; i++) {
      var m = state.held[keys[i]];
      delete state.held[keys[i]];
      releaseNote(m);
    }
  }

  function shiftOctave(dir) {
    var cur = getBase();
    var target = Math.max(MIN_BASE, Math.min(MAX_BASE, cur + (dir < 0 ? -12 : 12)));
    releaseAllNotes();
    var shifted = false;
    try {
      if (window.sparkTypingOctaveV1 && typeof window.sparkTypingOctaveV1.shift === 'function') {
        shifted = window.sparkTypingOctaveV1.shift(dir);
      }
    } catch (e) {}
    if (!shifted) {
      var btn = $(dir < 0 ? 'spk4OctDown' : 'spk4OctUp');
      if (btn && target !== cur) {
        btn.click();
        shifted = true;
      } else {
        state.base = target;
      }
    }
    var nb = getBase();
    state.base = nb;
    showBadge('Octave ' + noteName(nb));
    updateTogglePill();
    return nb;
  }

  function otherOctaveOwner() {
    try {
      var pl = $('sp2ChordPlayer'), host = $('sdChordHost');
      if (pl && !pl.hidden && host && !host.hidden && pl.getClientRects().length && document.body.classList.contains('saw-chords')) return true;
    } catch (e) {}
    try {
      var me = $('smeRoot');
      if (me && !me.hidden && me.getClientRects().length && getComputedStyle(me).display !== 'none') return true;
    } catch (e) {}
    return false;
  }

  /* =========================================================================
     1. CAPTURE-PHASE KEYBOARD HANDLER (registered synchronously on script load
        so it runs BEFORE spark-automation-v1.js's 120ms-deferred listener!)
     ========================================================================= */
  window.addEventListener('keydown', function (e) {
    if (!state.enabled) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditable(e.target) || isEditable(document.activeElement)) return;
    if (isModalBlocking()) return;
    if (isPhone() && document.body.getAttribute('data-spk-view') !== 'keyboard') return;

    var k = (e.key || '').toLowerCase();

    /* Allow Shift+A to still toggle Track Automation even when Musical Typing is ON */
    if (e.shiftKey && k === 'a') {
      if (window.sparkAutomationV1 && typeof window.sparkAutomationV1.setOn === 'function') {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.sparkAutomationV1.setOn(!window.sparkAutomationV1.isOn());
      }
      return;
    }
    if (e.shiftKey) return;

    /* Z / X: Octave Down / Up */
    if (k === 'z' || k === 'x') {
      if (otherOctaveOwner()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      shiftOctave(k === 'z' ? -1 : 1);
      return;
    }

    if (!(k in KEYMAP)) return;

    /* Musical typing note key: claim it cleanly so Automation ('A') and legacy
       duplicate handlers never interfere or double-trigger. */
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat || (k in state.held)) return;

    var midi = getBase() + KEYMAP[k];
    state.held[k] = midi;
    playNote(midi);
  }, true);

  window.addEventListener('keyup', function (e) {
    var k = (e.key || '').toLowerCase();
    if (!(k in state.held)) return;
    var midi = state.held[k];
    delete state.held[k];
    e.stopImmediatePropagation();
    releaseNote(midi);
  }, true);

  window.addEventListener('blur', releaseAllNotes);

  /* =========================================================================
     2. PWA INSTALL CAPTURE + REAL WINDOWS LAUNCHER DOWNLOADS
     ========================================================================= */
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    state.deferredPrompt = e;
    enhanceDownloadModal();
  });

  window.addEventListener('appinstalled', function () {
    state.pwaInstalled = true;
    state.deferredPrompt = null;
    enhanceDownloadModal();
  });

  function triggerFileDownload(filename, content, mimeType) {
    try {
      var blob = new Blob([content], { type: mimeType || 'application/octet-stream' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 1500);
      return true;
    } catch (e) {
      return false;
    }
  }

  function downloadWindowsBatLauncher() {
    var bat = [
      '@echo off',
      'title Spark Professional — Trevor Galactic',
      'set "URL=https://spark.trevorgalactic.com/"',
      'if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (',
      '  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%URL%',
      '  exit /b 0',
      ')',
      'if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (',
      '  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app=%URL%',
      '  exit /b 0',
      ')',
      'if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (',
      '  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%URL%',
      '  exit /b 0',
      ')',
      'start "" "%URL%"',
      'exit /b 0',
      ''
    ].join('\r\n');
    return triggerFileDownload('Spark-Professional-Windows.bat', bat, 'application/x-bat');
  }

  function downloadWindowsUrlShortcut() {
    var urlFile = [
      '[InternetShortcut]',
      'URL=https://spark.trevorgalactic.com/',
      'IconIndex=0',
      ''
    ].join('\r\n');
    return triggerFileDownload('Spark-Professional.url', urlFile, 'application/internet-shortcut');
  }

  function triggerNativePwaInstall() {
    if (state.deferredPrompt) {
      var p = state.deferredPrompt;
      state.deferredPrompt = null;
      return Promise.resolve(p.prompt()).then(function () {
        return p.userChoice || { outcome: 'dismissed' };
      }).then(function (c) {
        if (c && c.outcome === 'accepted') state.pwaInstalled = true;
        enhanceDownloadModal();
        return !!(c && c.outcome === 'accepted');
      }).catch(function () {
        enhanceDownloadModal();
        return false;
      });
    }
    if (window.sparkDownloadsV1 && typeof window.sparkDownloadsV1.installPwa === 'function') {
      return window.sparkDownloadsV1.installPwa();
    }
    return Promise.resolve(false);
  }

  function openDownloadModal() {
    if (window.sparkDownloadsV1 && typeof window.sparkDownloadsV1.open === 'function') {
      window.sparkDownloadsV1.open();
      setTimeout(enhanceDownloadModal, 20);
      setTimeout(enhanceDownloadModal, 120);
      return true;
    }
    return false;
  }

  function enhanceDownloadModal() {
    var body = $('sdlBody');
    var modal = $('sdlModal');
    if (!body || !modal) return;

    /* Remove old injected box so re-renders stay crisp */
    var old = $('sdtdInstantBox');
    if (old && old.parentNode) old.parentNode.removeChild(old);

    var box = document.createElement('div');
    box.id = 'sdtdInstantBox';
    box.className = 'sdtd-instant-box';

    var hasPrompt = !!(state.deferredPrompt || (window.sparkDownloadsV1 && window.sparkDownloadsV1.hasPwaPrompt && window.sparkDownloadsV1.hasPwaPrompt()));

    var WIN_SETUP_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-Windows-Setup.exe';
    var WIN_ZIP_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-Windows-x64.zip';
      var MAC_ARM_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-macOS-arm64.zip';
      var MAC_X64_URL = 'https://github.com/trevorgalactic-hano/spark/releases/latest/download/Spark-Professional-macOS-x64.zip';

    var head = document.createElement('div');
    head.className = 'sdtd-instant-head';
    head.innerHTML = '<span class="sdtd-instant-pill">∞ OFFLINE PC &amp; MAC APPS · 100 TRACKS + INFINITY ENGINE</span>' +
      '<div class="sdtd-instant-title">Download Spark Professional for Windows PC &amp; macOS</div>' +
      '<div class="sdtd-instant-sub">Runs 100% offline as a native Windows app with the ∞ Infinity Engine built in — zero browser lag, instant startup, full AudioWorklet &amp; musical typing.</div>';
    box.appendChild(head);

    var actions = document.createElement('div');
    actions.className = 'sdtd-instant-actions';

    var exeLink = document.createElement('a');
    exeLink.id = 'sdtdWinSetupExeBtn';
    exeLink.className = 'sdtd-act-btn primary';
    exeLink.href = WIN_SETUP_URL;
    exeLink.target = '_blank';
    exeLink.rel = 'noopener noreferrer';
    exeLink.textContent = '⬇ Windows PC Installer (.exe)';
    exeLink.title = 'Download Spark-Professional-Windows-Setup.exe — full offline Windows installer with ∞ Infinity Engine';
    actions.appendChild(exeLink);

    var zipLink = document.createElement('a');
    zipLink.id = 'sdtdWinPortableZipBtn';
    zipLink.className = 'sdtd-act-btn gold';
    zipLink.href = WIN_ZIP_URL;
    zipLink.target = '_blank';
    zipLink.rel = 'noopener noreferrer';
    zipLink.textContent = '⬇ Portable Windows PC (.zip)';
    zipLink.title = 'Download Spark-Professional-Windows-x64.zip — unzip and double-click Spark Professional.exe';
    actions.appendChild(zipLink);

      var macArmLink = document.createElement('a');
      macArmLink.id = 'sdtdMacArm64ZipBtn';
      macArmLink.className = 'sdtd-act-btn primary';
      macArmLink.href = MAC_ARM_URL;
      macArmLink.target = '_blank';
      macArmLink.rel = 'noopener noreferrer';
      macArmLink.textContent = '⬇ macOS Apple Silicon (.zip)';
      macArmLink.title = 'Download Spark-Professional-macOS-arm64.zip for M1/M2/M3/M4 Macs';
      actions.appendChild(macArmLink);

      var macX64Link = document.createElement('a');
      macX64Link.id = 'sdtdMacX64ZipBtn';
      macX64Link.className = 'sdtd-act-btn';
      macX64Link.href = MAC_X64_URL;
      macX64Link.target = '_blank';
      macX64Link.rel = 'noopener noreferrer';
      macX64Link.textContent = '⬇ macOS Intel (.zip)';
      macX64Link.title = 'Download Spark-Professional-macOS-x64.zip for Intel Macs';
      actions.appendChild(macX64Link);

    if (hasPrompt) {
      var pwaBtn = document.createElement('button');
      pwaBtn.type = 'button';
      pwaBtn.id = 'sdtdPwaNowBtn';
      pwaBtn.className = 'sdtd-act-btn ghost';
      pwaBtn.textContent = '⚡ 1-Click Browser App';
      pwaBtn.addEventListener('click', function () { triggerNativePwaInstall(); });
      actions.appendChild(pwaBtn);
    }

    var batBtn = document.createElement('button');
    batBtn.type = 'button';
    batBtn.id = 'sdtdWinBatBtn';
    batBtn.className = 'sdtd-act-btn ghost';
    batBtn.textContent = 'Web Launcher (.bat)';
    batBtn.title = 'Downloads Spark-Professional-Windows.bat — opens Spark in a standalone Edge/Chrome window';
    batBtn.addEventListener('click', function () {
      downloadWindowsBatLauncher();
      batBtn.textContent = '✓ Downloaded .bat';
      setTimeout(function () { batBtn.textContent = 'Web Launcher (.bat)'; }, 2600);
    });
    actions.appendChild(batBtn);

    var urlBtn = document.createElement('button');
    urlBtn.type = 'button';
    urlBtn.id = 'sdtdWinUrlBtn';
    urlBtn.className = 'sdtd-act-btn ghost';
    urlBtn.textContent = '⬇ Desktop Shortcut (.url)';
    urlBtn.addEventListener('click', function () {
      downloadWindowsUrlShortcut();
      urlBtn.textContent = '✓ Downloaded Spark-Professional.url';
      setTimeout(function () { urlBtn.textContent = '⬇ Desktop Shortcut (.url)'; }, 2600);
    });
    actions.appendChild(urlBtn);

    var srcLink = document.createElement('a');
    srcLink.id = 'sdtdDesktopSourceLink';
    srcLink.className = 'sdtd-act-btn ghost';
    srcLink.href = 'https://github.com/trevorgalactic-hano/spark/tree/main/desktop';
    srcLink.target = '_blank';
    srcLink.rel = 'noopener noreferrer';
    srcLink.textContent = 'Desktop Source (GitHub) ↗';
    actions.appendChild(srcLink);

    box.appendChild(actions);

    var tip = document.createElement('div');
    tip.className = 'sdtd-edge-tip';
    tip.innerHTML = '<strong>Microsoft Edge / Chrome 1-Step Install:</strong> Click the <strong>App Available (⊞+)</strong> icon on the right side of your address bar → <strong>Install</strong>, or open <strong>⋯ → Apps → Install this site as an app</strong>.';
    box.appendChild(tip);

    /* Insert right after the first banner (Founder / Account Access) so Founder status stays #1 */
    if (body.firstChild && body.firstChild.nextSibling) {
      body.insertBefore(box, body.firstChild.nextSibling);
    } else {
      body.insertBefore(box, body.firstChild);
    }
  }

  /* =========================================================================
     3. ALWAYS-VISIBLE DESKTOP TOOLBAR CONTROLS ("⬇ Get App" + "⌨️ Keys: ON")
     ========================================================================= */
  function injectStyles() {
    if ($('sdtdStyles')) return;
    var st = document.createElement('style');
    st.id = 'sdtdStyles';
    st.textContent = [
      /* Compact studio-grade buttons placed at the front of #sdTools right after #sawDock */
      '#sdtdGetAppBtn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px!important;min-height:30px!important;padding:0 12px!important;min-width:max-content!important;border-radius:8px;border:1px solid rgba(56,189,248,.65);background:linear-gradient(135deg,rgba(14,165,233,.28),rgba(201,162,39,.22));color:#e0f7ff;font:700 11.5px/1 system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto;user-select:none;box-shadow:0 2px 10px rgba(14,165,233,.22);transition:transform .12s,border-color .15s,background .15s}',
      '#sdtdGetAppBtn:hover{border-color:#7dd3fc;background:linear-gradient(135deg,rgba(14,165,233,.42),rgba(201,162,39,.34));transform:translateY(-1px)}',
      '#sdtdKeysWrap{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}',
      '#sdtdKeysToggleBtn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:30px!important;min-height:30px!important;padding:0 11px!important;min-width:max-content!important;border-radius:8px;border:1px solid rgba(16,185,129,.62);background:rgba(16,185,129,.18);color:#a7f3d0;font:700 11.5px/1 system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto;user-select:none;transition:background .15s,border-color .15s,color .15s}',
      '#sdtdKeysToggleBtn[aria-pressed="false"]{border-color:rgba(148,163,184,.4);background:rgba(15,23,42,.65);color:#94a3b8}',
      '#sdtdNoteBadge{display:inline-flex;align-items:center;height:24px;padding:0 8px;border-radius:6px;border:1px solid rgba(201,162,39,.55);background:rgba(201,162,39,.16);color:#fde68a;font:700 11px/1 system-ui,-apple-system,sans-serif;white-space:nowrap;opacity:0;max-width:0;overflow:hidden;padding:0;border-width:0;transition:opacity .15s,max-width .15s,padding .15s}',
      '#sdtdNoteBadge.active{opacity:1;max-width:190px;padding:0 8px;border-width:1px}',
      /* Never crowd or overflow iPhone <= 900px */
      '@media (max-width:900px){#sdtdGetAppBtn,#sdtdKeysWrap{display:none!important}}',
      /* Ensure Download modal fits cleanly within 1280x720 and 1366x768 with zero clipping */
      '#sdlBackdrop{position:fixed!important;inset:0!important;left:0!important;top:0!important;right:0!important;bottom:0!important;width:100vw!important;height:100vh!important;margin:0!important;padding:12px!important;transform:none!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important}',
      '#sdlModal{position:relative!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;margin:0 auto!important;width:min(740px,calc(100vw - 24px))!important;max-width:calc(100vw - 24px)!important;max-height:calc(100vh - 24px)!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;box-sizing:border-box!important}',
      '#sdlBody{overflow-y:auto!important;overflow-x:hidden!important;max-height:calc(100vh - 120px)!important}',
      /* Instant Desktop Install box inside modal */
      '.sdtd-instant-box{border:1px solid rgba(56,189,248,.52);background:linear-gradient(135deg,rgba(14,165,233,.15),rgba(15,23,42,.92));border-radius:12px;padding:14px 16px;margin:2px 0 6px;display:flex;flex-direction:column;gap:10px}',
      '.sdtd-instant-pill{display:inline-flex;align-items:center;padding:3px 9px;border-radius:999px;background:rgba(56,189,248,.2);border:1px solid rgba(56,189,248,.48);color:#7dd3fc;font:800 10.5px/1.2 system-ui,sans-serif;letter-spacing:.06em;margin-bottom:4px}',
      '.sdtd-instant-title{font:800 15px/1.25 system-ui,sans-serif;color:#f8fafc}',
      '.sdtd-instant-sub{font:500 12.5px/1.4 system-ui,sans-serif;color:#cbd5e1;margin-top:2px}',
      '.sdtd-instant-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
      '.sdtd-act-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:38px;padding:0 14px;border-radius:9px;font:700 12.5px/1 system-ui,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap;border:1px solid rgba(148,163,184,.35);background:rgba(15,23,42,.85);color:#e2e8f0;transition:transform .12s,border-color .15s,background .15s}',
      '.sdtd-act-btn.primary{border-color:rgba(56,189,248,.8);background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#fff;box-shadow:0 3px 12px rgba(14,165,233,.32)}',
      '.sdtd-act-btn.gold{border-color:rgba(201,162,39,.75);background:linear-gradient(135deg,rgba(201,162,39,.34),rgba(201,162,39,.18));color:#fef08a}',
      '.sdtd-act-btn:hover{transform:translateY(-1px);border-color:#7dd3fc}',
      '.sdtd-edge-tip{font:500 12px/1.45 system-ui,sans-serif;color:#bae6fd;background:rgba(2,132,199,.12);border:1px solid rgba(56,189,248,.28);border-radius:8px;padding:8px 10px}',
      '@media (prefers-reduced-motion:reduce){#sdtdGetAppBtn,#sdtdKeysToggleBtn,#sdtdNoteBadge,.sdtd-act-btn{transition:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function updateTogglePill() {
    var btn = $('sdtdKeysToggleBtn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
    btn.textContent = state.enabled ? ('⌨️ Keys: ON · ' + noteName(getBase())) : '⌨️ Keys: OFF';
    btn.title = state.enabled
      ? 'Musical Typing ON (A-K white, W-P black, Z/X octave, Shift+A Automation) — click to turn OFF'
      : 'Musical Typing OFF — click to enable computer keyboard playing';
  }

  function mountDesktopControls() {
    injectStyles();
    var tools = $('sdTools');
    if (!tools) return;

    var anchor = $('sawDock') || tools.firstElementChild;

    /* 1. Always-visible "⬇ Get App" button right after #sawDock */
    var getApp = $('sdtdGetAppBtn');
    if (!getApp) {
      getApp = document.createElement('button');
      getApp.type = 'button';
      getApp.id = 'sdtdGetAppBtn';
      getApp.textContent = '⬇ Get App';
      getApp.title = 'Install or Download Spark Professional Desktop App (Windows / Mac)';
      getApp.setAttribute('aria-label', 'Get Spark Desktop App for Windows and Mac');
      getApp.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openDownloadModal();
      });
    }
    if (anchor && anchor.parentNode === tools) {
      if (getApp.previousElementSibling !== anchor) {
        tools.insertBefore(getApp, anchor.nextSibling);
      }
    } else if (getApp.parentNode !== tools) {
      tools.insertBefore(getApp, tools.firstChild);
    }

    /* 2. "⌨️ Keys: ON" toggle pill + live note badge right after "⬇ Get App" */
    var wrap = $('sdtdKeysWrap');
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.id = 'sdtdKeysWrap';
      var kBtn = document.createElement('button');
      kBtn.type = 'button';
      kBtn.id = 'sdtdKeysToggleBtn';
      kBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        state.enabled = !state.enabled;
        if (!state.enabled) releaseAllNotes();
        updateTogglePill();
        try { kBtn.blur(); } catch (err) {}
      });
      var badge = document.createElement('span');
      badge.id = 'sdtdNoteBadge';
      badge.setAttribute('aria-live', 'polite');
      wrap.appendChild(kBtn);
      wrap.appendChild(badge);
    }
    if (wrap.previousElementSibling !== getApp) {
      tools.insertBefore(wrap, getApp.nextSibling);
    }
    updateTogglePill();

    /* 3. Also add "⬇ Get App (Mac / PC)" inside #sawDock drawer if present */
    var dock = $('sawDock');
    if (dock && !$('sdtdDockGetAppBtn')) {
      var db = document.createElement('button');
      db.type = 'button';
      db.id = 'sdtdDockGetAppBtn';
      db.className = 'saw-win';
      db.textContent = '⬇ Get App (Mac / PC)';
      db.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openDownloadModal();
      });
      dock.appendChild(db);
    }
  }

  /* Observe #sdlBody so whenever sparkDownloadsV1 opens/renders the modal, our Instant Install box appears */
  function watchModal() {
    var obs = new MutationObserver(function () {
      var body = $('sdlBody');
      if (body && body.children.length > 0 && !$('sdtdInstantBox')) {
        enhanceDownloadModal();
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function boot() {
    mountDesktopControls();
    watchModal();
    setTimeout(mountDesktopControls, 400);
    setTimeout(mountDesktopControls, 1400);
    setTimeout(mountDesktopControls, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.sparkDesktopTypingDownloadV1 = {
    version: VERSION,
    isEnabled: function () { return state.enabled; },
    setEnabled: function (v) { state.enabled = !!v; if (!state.enabled) releaseAllNotes(); updateTogglePill(); },
    base: getBase,
    shiftOctave: shiftOctave,
    playNote: playNote,
    releaseNote: releaseNote,
    releaseAll: releaseAllNotes,
    openDownload: openDownloadModal,
    downloadWindowsBat: downloadWindowsBatLauncher,
    downloadWindowsUrl: downloadWindowsUrlShortcut,
    lastNote: function () { return state.lastNote; },
    notesPlayed: function () { return state.notesPlayed; }
  };
})();
