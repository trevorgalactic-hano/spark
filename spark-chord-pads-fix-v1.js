/* SPARK CHORD PADS FIX v1.0.0 · Dec 25, 2026
   1. No background instrument keeps ringing when Chords is selected: switching Keyboard <-> Chord Player, or
      Circle <-> Chords, lets go of every held / latched live note (a tapped keyboard key latches and holds its note;
      a held chord-wheel wedge latches its chord; chord-pad cells held by pointer or number keys). Arranger / jam
      playback is untouched — only live SparkKeys notes are released.
   2. Chord pads (Chord Player grid, chord wheel, octave player), keyboard keys, drum pads and guitar cells never
      select like a text box on iPhone Safari: no text selection, no long-press callout / loupe, no tap flash, and no
      text-box focus outline after a touch. Real inputs, textareas and selects are not affected. */
(function () {
  'use strict';
  if (window.sparkChordPadsFixV1) return;
  var VERSION = '1.0.0';

  var PADS = [
    '#sp2ChordPlayer', '#sp2ChordPlayer *', '#sdChordHost', '#sdChordHost *',
    '#sdChordGrid', '#sdChordGrid *', '#sp2OctPlayer', '#sp2OctPlayer *',
    '#sdPlayModeRow', '#sdPlayModeRow *', '#sp2ChordSeg', '#sp2ChordSeg *',
    '#spkKeysZone .bed', '#spkKeysZone .bed *', '#spkKeysPanel .bed', '#spkKeysPanel .bed *',
    '#sdPadGridPlay', '#sdPadGridPlay *', '#sdPadGridP', '#sdPadGridP *', '#pads', '#pads button', '#pads button *',
    '.pad', '.pad *', '.wkey', '.wkey *', '.bkey', '.bkey *',
    '#sgpPanel', '#sgpPanel *', '.sg-lab', '#sgStrings', '#sgStrings *'
  ];
  var NOT_FIELDS = ':not(input):not(textarea):not(select):not([contenteditable="true"])';
  var SEL = PADS.map(function (s) { return s + NOT_FIELDS; }).join(',\n');
  var css = SEL + '{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important;-webkit-tap-highlight-color:transparent!important}\n' +
    ['#sp2ChordPlayer', '#sp2ChordPlayer .sp2-cvpad', '#sdChordGrid svg', '#sdChordGrid svg path', '#sdChordGrid svg circle', '#sdPadGridPlay .pad', '.pad']
      .map(function (s) { return s + NOT_FIELDS; }).join(',') + '{touch-action:manipulation}\n' +
    /* a touch must never leave a text-box-style focus box on a pad; keyboard focus (:focus-visible) on desktop stays */
    '.sp2-cvpad[data-scp-touch]:focus:not(:focus-visible),.sp2-opbtn[data-scp-touch]:focus:not(:focus-visible),#sdChordGrid[data-scp-touch] :focus:not(:focus-visible){outline:none!important;box-shadow:none}\n' +
    '.sp2-cvpad::selection,.sp2-cvpad *::selection,.sp2-cvhead::selection,.sp2-cvhead *::selection,.sp2-cvrowlab::selection,#sdChordGrid text::selection{-webkit-user-select:none;background:transparent}';
  function injectCss() {
    if (document.getElementById('sparkChordPadsFixCss')) return;
    var st = document.createElement('style');
    st.id = 'sparkChordPadsFixCss';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }
  injectCss();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectCss);

  var PAD_SEL = '#sp2ChordPlayer,#sdChordHost,#sdChordGrid,#sp2OctPlayer,#sdPlayModeRow,#spkKeysZone .bed,#spkKeysPanel .bed,#sdPadGridPlay,#sdPadGridP,#pads,.pad,#sgpPanel';
  function isField(t) {
    if (!t || !t.closest) return false;
    var f = t.closest('input,textarea,select,[contenteditable="true"]');
    return !!f;
  }
  function onPad(t) {
    if (!t || t.nodeType !== 1 || !t.closest) { t = t && t.parentElement; if (!t) return false; }
    if (isField(t)) return false;
    return !!t.closest(PAD_SEL);
  }
  function clearSel() {
    try { var s = window.getSelection && window.getSelection(); if (s && !s.isCollapsed && s.rangeCount) { var n = s.anchorNode; var el = n && (n.nodeType === 1 ? n : n.parentElement); if (!el || !isField(el)) s.removeAllRanges(); } } catch (e) {}
  }
  document.addEventListener('selectstart', function (e) { if (onPad(e.target)) e.preventDefault(); }, true);
  document.addEventListener('contextmenu', function (e) { if (onPad(e.target)) e.preventDefault(); }, true);
  document.addEventListener('dragstart', function (e) { if (onPad(e.target)) e.preventDefault(); }, true);
  document.addEventListener('pointerdown', function (e) {
    if (!onPad(e.target)) return;
    clearSel();
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      var t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
      var host = t && t.closest('.sp2-cvpad,.sp2-opbtn,#sdChordGrid');
      if (host) host.setAttribute('data-scp-touch', '1');
    }
  }, true);
  document.addEventListener('touchstart', function (e) { if (onPad(e.target)) clearSel(); }, { capture: true, passive: true });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') document.querySelectorAll('[data-scp-touch]').forEach(function (n) { n.removeAttribute('data-scp-touch'); });
  }, true);

  /* ---------- release live held / latched notes when the chord view changes ---------- */
  function releaseLive(reason) {
    var K = window.SparkKeys;
    try { if (typeof window.sparkReleaseChordWheel === 'function') window.sparkReleaseChordWheel(); } catch (e) {}   /* clears latched wheel wedges + centre and stops their chords */
    try { if (K && typeof K.releaseAll === 'function') K.releaseAll(); } catch (e) {}
    /* chord-pad cells and octave-player buttons: pointerup / keyup on them sends their own note-offs and clears cvHeld */
    try {
      document.querySelectorAll('.sp2-cvpad.on,.sp2-opbtn.on').forEach(function (b) {
        try { b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1, pointerType: 'touch' })); } catch (x) { try { b.dispatchEvent(new Event('pointerup', { bubbles: true })); } catch (y) {} }
      });
    } catch (e) {}
    try { if (K && K.active && K.active.size && typeof K.releaseAll === 'function') K.releaseAll(); } catch (e) {}
    API.lastRelease = { reason: reason, at: Date.now() };
  }
  var API = { version: VERSION, releaseLive: releaseLive, lastRelease: null };
  window.sparkChordPadsFixV1 = API;

  document.addEventListener('spark-play-mode-change', function (e) {
    releaseLive('play-mode');
  });
  var pointerIsDown = false;
  document.addEventListener('pointerdown', function () { pointerIsDown = true; }, true);
  document.addEventListener('pointerup', function () { pointerIsDown = false; }, true);
  document.addEventListener('pointercancel', function () { pointerIsDown = false; }, true);

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('#sp2ChordSeg [data-cv]') : null;
    if (!t) return;
    var want = t.getAttribute('data-cv');
    if (want === lastCv) return;
    lastCv = want;
    releaseLive('chord-view');
  }, true);
  var lastCv = null;
  setInterval(function () {
    var b = document.querySelector('#sp2ChordSeg [data-cv][aria-pressed="true"]');
    if (b && lastCv === null) lastCv = b.getAttribute('data-cv');
  }, 500);
})();
