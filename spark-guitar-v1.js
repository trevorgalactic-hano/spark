/* SPARK GUITAR v1.1 — galaSparkGuitarV1
   Trevor's order (Dec 4, 2026): a guitar-string player for SPDAW.
   Six strings, standard tuning. Tap a string at a fret to play that
   note; the finger dots show the chord you're holding and its name;
   chord buttons set a shape and strum it; STRUM plays all six;
   drag across the strings to strum by hand. The surface switch —
   Keyboard / Strings / Drum Pad — lives on the keyboard's own
   options row, exactly where Trevor put it. Notes play through
   SparkKeys, so the guitar speaks with the selected Spark voice.
   GALA♾️ Galactic Media Company. */
(function () {
  'use strict';
  if (window.galaSparkGuitarV1) return;
  var OPEN = [40, 45, 50, 55, 59, 64];           /* E2 A2 D3 G3 B3 E4 */
  var NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
  var FRETS = 12;
  var CHORDS = {
    'C':     [-1, 3, 2, 0, 1, 0],
    'G':     [3, 2, 0, 0, 0, 3],
    'D':     [-1, -1, 0, 2, 3, 2],
    'Dm':    [-1, -1, 0, 2, 3, 1],
    'A':     [-1, 0, 2, 2, 2, 0],
    'Am':    [-1, 0, 2, 2, 1, 0],
    'E':     [0, 2, 2, 1, 0, 0],
    'Em':    [0, 2, 2, 0, 0, 0],
    'F':     [1, 3, 3, 2, 1, 1],
    'G7':    [3, 2, 0, 0, 0, 1],
    'Cadd9': [-1, 3, 2, 0, 3, 3],
    'D7':    [-1, -1, 0, 2, 1, 2],
    'A7':    [-1, 0, 2, 0, 2, 0],
    'E7':    [0, 2, 0, 1, 0, 0],
    'B7':    [-1, 2, 1, 2, 0, 2]
  };
  var fingering = [0, 0, 0, 0, 0, 0];
  var panel = null, chordNameEl = null, rowsEl = null;

  function keys() { return window.SparkKeys || null; }
  function pluck(si, vel) {
    var K = keys(); if (!K || !K.noteOn) return;
    var f = fingering[si]; if (f < 0) return;
    var midi = OPEN[si] + f;
    try { K.noteOn(midi, vel || 0.9); } catch (e) {}
    setTimeout(function () { try { K.noteOff && K.noteOff(midi); } catch (e) {} }, 1100);
    var row = rowsEl && rowsEl.querySelector('[data-row="' + si + '"] .sg-line');
    if (row) { row.classList.remove('sg-vib'); void row.offsetWidth; row.classList.add('sg-vib'); }
    var cell = rowsEl && rowsEl.querySelector('[data-s="' + si + '"][data-f="' + f + '"]');
    if (cell) {
      var b = document.createElement('span');
      b.className = 'sg-burst'; b.textContent = '✦';
      cell.appendChild(b);
      setTimeout(function () { b.remove(); }, 650);
    }
  }
  function strum() {
    for (var si = 0; si < 6; si++) {
      if (fingering[si] < 0) continue;
      (function (s, d) { setTimeout(function () { pluck(s, 0.85); }, d); })(si, si * 45);
    }
  }
  function chordName() {
    for (var name in CHORDS) {
      var c = CHORDS[name], ok = true;
      for (var i = 0; i < 6; i++) if (c[i] !== fingering[i]) { ok = false; break; }
      if (ok) return name;
    }
    return '— your own shape —';
  }
  function render() {
    if (!rowsEl) return;
    rowsEl.querySelectorAll('.sg-dot').forEach(function (d) { d.classList.remove('on'); });
    fingering.forEach(function (f, si) {
      if (f < 0) {
        var lab = rowsEl.querySelector('[data-lab="' + si + '"]');
        if (lab) lab.classList.add('muted');
        return;
      }
      var lab2 = rowsEl.querySelector('[data-lab="' + si + '"]');
      if (lab2) lab2.classList.remove('muted');
      var dot = rowsEl.querySelector('[data-dot="' + si + '-' + f + '"]');
      if (dot) dot.classList.add('on');
    });
    if (chordNameEl) chordNameEl.textContent = chordName();
  }
  function setChord(name, silent) {
    var c = CHORDS[name]; if (!c) return false;
    fingering = c.slice(); render();
    if (!silent) strum();
    return true;
  }
  function build() {
    var host = document.getElementById('sdKeysHost');
    if (!host || !host.parentNode) return false;
    if (document.getElementById('sgPanel')) return true;

    var style = document.createElement('style');
    style.id = 'sgStyle';
    style.textContent =
      '#sgSwitch{display:flex;gap:6px;align-items:center;margin:0 0 8px;flex-wrap:wrap}' +
      '#sgSwitch .sg-sw{background:rgba(20,26,38,.9);color:#8DEBFA;border:1px solid rgba(57,213,232,.35);border-radius:999px;padding:7px 14px;font:700 12px system-ui,sans-serif;cursor:pointer;min-height:36px}' +
      '#sgSwitch .sg-sw.on{color:#0c1017;background:#C9A227;border-color:#C9A227}' +
      '#sgPanel{background:radial-gradient(600px 200px at 15% 0%,rgba(124,58,237,.28),transparent 60%),radial-gradient(700px 240px at 85% 100%,rgba(57,213,232,.20),transparent 60%),linear-gradient(180deg,rgba(24,18,8,.92),rgba(10,12,18,.96));border:1px solid rgba(201,162,39,.45);border-radius:14px;padding:12px;margin:0 0 10px;overflow-x:auto}' +
      '#sgPanel .sg-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:8px}' +
      '#sgChordName{font:800 22px system-ui,sans-serif;color:#C9A227;min-width:56px}' +
      '#sgPanel .sg-chord{background:rgba(20,26,38,.9);color:#e8eef7;border:1px solid rgba(201,162,39,.4);border-radius:8px;padding:6px 10px;font:700 12px system-ui,sans-serif;cursor:pointer;min-height:36px}' +
      '#sgStrum{background:#C9A227;color:#0c1017;border:0;border-radius:8px;padding:8px 16px;font:800 13px system-ui,sans-serif;cursor:pointer;min-height:40px}' +
      '.sg-row{display:flex;align-items:center;gap:0;min-width:640px;position:relative;height:34px}' +
      '.sg-lab{width:30px;flex:none;text-align:center;font:800 13px system-ui,sans-serif;color:#8DEBFA;cursor:pointer;user-select:none}' +
      '.sg-lab.muted{color:#e5484d;text-decoration:line-through}' +
      '.sg-cell{flex:1;height:34px;background:transparent;border:0;border-right:1px solid rgba(255,255,255,.14);position:relative;cursor:pointer;padding:0}' +
      '.sg-line{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);background:linear-gradient(90deg,#d8d8e0,#9a9aa5);border-radius:2px;pointer-events:none}' +
      '.sg-dot{position:absolute;left:50%;top:50%;width:16px;height:16px;border-radius:50%;transform:translate(-50%,-50%) scale(0);background:#C9A227;box-shadow:0 0 10px rgba(201,162,39,.8);pointer-events:none;transition:transform .08s ease}' +
      '.sg-dot.on{transform:translate(-50%,-50%) scale(1)}' +
      '.sg-vib{animation:sgVib .3s ease-out}' +
      '@keyframes sgVib{0%{transform:translateY(-50%) }25%{transform:translateY(calc(-50% - 3px))}55%{transform:translateY(calc(-50% + 2px))}100%{transform:translateY(-50%)}}' +
      '.sg-burst{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;font-size:18px;color:#8DEBFA;text-shadow:0 0 12px #39D5E8,0 0 22px #C9A227;animation:sgBurst .6s ease-out forwards;z-index:3}' +
      '@keyframes sgBurst{0%{opacity:1;transform:translate(-50%,-50%) scale(.4) rotate(0deg)}100%{opacity:0;transform:translate(-50%,-90%) scale(1.6) rotate(40deg)}}' +
      '.sg-frets{display:flex;min-width:640px;margin-left:30px}' +
      '.sg-frets span{flex:1;text-align:center;font:600 10px system-ui,sans-serif;color:#8b93a5}' +
      '#sgTip{font:500 11.5px system-ui,sans-serif;color:#8b93a5;margin-top:6px}';
    document.head.appendChild(style);

    var sw = document.createElement('div');
    sw.id = 'sgSwitch';
    sw.setAttribute('role', 'group');
    sw.setAttribute('aria-label', 'Playing surface');
    sw.innerHTML =
      '<button type="button" class="sg-sw on" data-sw="keys">🎹 Keyboard</button>' +
      '<button type="button" class="sg-sw" data-sw="strings">🎸 Strings</button>' +
      '<button type="button" class="sg-sw" data-sw="pads">🥁 Drum Pad</button>';

    panel = document.createElement('div');
    panel.id = 'sgPanel';
    panel.hidden = true;
    var chordBtns = Object.keys(CHORDS).map(function (n) {
      return '<button type="button" class="sg-chord" data-chord="' + n + '">' + n + '</button>';
    }).join('');
    var fretNums = '<div class="sg-frets"><span>open</span>' +
      Array.from({ length: FRETS }, function (_, i) { return '<span>' + (i + 1) + '</span>'; }).join('') + '</div>';
    var rowsHtml = '';
    for (var r = 5; r >= 0; r--) {           /* high e on top, like facing the neck */
      var thick = 1 + (5 - r) * 0.7;
      var cells = '';
      for (var f = 0; f <= FRETS; f++) {
        cells += '<button type="button" class="sg-cell" data-s="' + r + '" data-f="' + f + '" aria-label="String ' + NAMES[r] + ' fret ' + f + '">' +
          '<span class="sg-line" style="height:' + thick.toFixed(1) + 'px"></span>' +
          '<span class="sg-dot" data-dot="' + r + '-' + f + '"></span></button>';
      }
      rowsHtml += '<div class="sg-row" data-row="' + r + '"><span class="sg-lab" data-lab="' + r + '" title="Tap to mute / unmute">' + NAMES[r] + '</span>' + cells + '</div>';
    }
    panel.innerHTML =
      '<div class="sg-head"><span id="sgChordName">—</span>' + chordBtns +
      '<button type="button" id="sgStrum">🎸 STRUM</button></div>' +
      fretNums + '<div id="sgRows">' + rowsHtml + '</div>' +
      '<div id="sgTip">Tap a string at a fret to play it · brush across the strings to strum the chord you are holding — same spot, same chord · tap a string letter to mute it · tip: pick a pluck or guitar voice in Sounds and the strings sing with it.</div>';

    host.parentNode.insertBefore(sw, host);
    host.parentNode.insertBefore(panel, host);
    rowsEl = panel.querySelector('#sgRows');
    chordNameEl = panel.querySelector('#sgChordName');

    sw.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-sw]'); if (!b) return;
      sw.querySelectorAll('.sg-sw').forEach(function (x) { x.classList.toggle('on', x === b); });
      var mode = b.getAttribute('data-sw');
      if (mode === 'strings') { panel.hidden = false; host.style.display = 'none'; }
      else if (mode === 'keys') { panel.hidden = true; host.style.display = ''; }
      else if (mode === 'pads') {
        var tab = document.querySelector('#sdTabs [data-t="pads"]');
        if (tab) tab.click();
        var pads = document.getElementById('sdPads');
        if (pads) { pads.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
        sw.querySelector('[data-sw="keys"]').classList.add('on');
        b.classList.remove('on');
        panel.hidden = true; host.style.display = '';
      }
    });
    panel.addEventListener('click', function (ev) {
      var ch = ev.target.closest('[data-chord]');
      if (ch) { setChord(ch.getAttribute('data-chord')); return; }
      if (ev.target.id === 'sgStrum') { strum(); return; }
      var lab = ev.target.closest('[data-lab]');
      if (lab) {
        var si = +lab.getAttribute('data-lab');
        fingering[si] = fingering[si] < 0 ? 0 : -1;
        render(); return;
      }
      var cell = ev.target.closest('.sg-cell');
      if (cell) {
        var s2 = +cell.getAttribute('data-s');
        fingering[s2] = +cell.getAttribute('data-f');
        render(); pluck(s2, 0.95);
      }
    });
    /* drag-strum: press and sweep across the rows */
    var sweeping = false, swept = {};
    panel.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest('.sg-cell')) { sweeping = true; swept = {}; }
    });
    panel.addEventListener('pointermove', function (ev) {
      if (!sweeping) return;
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      var cell = el && el.closest ? el.closest('.sg-cell') : null;
      if (!cell) return;
      var s3 = +cell.getAttribute('data-s');
      if (swept[s3]) return;
      swept[s3] = true; pluck(s3, 0.8);
    });
    window.addEventListener('pointerup', function () { sweeping = false; });
    render();
    return true;
  }

  var tries = 0;
  var iv = setInterval(function () {
    tries++;
    if (build() || tries > 40) clearInterval(iv);
  }, 300);

  window.galaSparkGuitarV1 = {
    version: '1.1.0',
    setChord: setChord,
    strum: strum,
    fingering: function () { return fingering.slice(); },
    chordName: chordName
  };
})();
