/* SPARK PLAY TRACK SYNC + IN-PLAY TRACK SWITCHER v1.0.0 · Dec 25, 2026 · HB-98
   Trevor: "Play should open up in the track selected — To play the instrument" and
   "a way to move between tracks to select what to play".

   1. Opening Play (desktop Play chip, iPhone Play tab, Windows > Play / Keyboard or Chords, or returning to Play)
      reads the Arranger's selected track and opens Play on that track's instrument:
        drum track      -> Drum Pads with that track's kit loaded
        synth track     -> Keyboard playing that synth engine / preset
        melodic track   -> Keyboard with that exact instrument
        chord track     -> Chord Player with that track's instrument
        audio / vocal   -> an Audio / Vocal panel (take name, monitoring note, Mic / Vocal FX access)
      The selected track is (re)selected through the Arranger's own selectLayer, which arms it, so live playing
      and recording from Play land on that track.
   2. A compact Track Switcher bar at the top of Play: ‹ previous, [colour · number · name · instrument ▾] picker,
      › next, plus quick-jump track pills on wide screens. Switching selects the track in the Arranger and loads
      its instrument + matching surface immediately. Alt+↑/↓ and Alt+[ / ] step tracks on desktop.
   3. Chord Player on a Drum or Audio track auditions through a melodic instrument (the track's own kit / take
      cannot play chords), so chord taps always make music.
   4. Desktop Play keyboard: the keyboard column is folded away at laptop widths and its keys sit below the fold;
      while Play shows the Keyboard the column is kept open and the keys are ordered to the top.
   5. iPhone Chord Grid: all 7 chord columns fit beside the Layers rail (no sideways clipping of B° vii°).
   Additive, no network, no tracking, 44 px touch targets, prefers-reduced-motion respected. */
(function () {
  'use strict';
  if (window.sparkPlayTrackSyncV1) return;
  var S = window.sparkPlayTrackSyncV1 = { version: '1.0.0', errors: [], syncs: 0, switches: 0, chordAudition: null };
  function $(id) { return document.getElementById(id); }
  function oops(w, e) { S.errors.push(w + ': ' + (e && e.message || e)); if (S.errors.length > 40) S.errors.shift(); }
  function isPhone() { return window.innerWidth <= 900; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function LAB() { return window.galaSparkLab || null; }
  function visible(e) { if (!e || e.hidden) return false; var r = e.getBoundingClientRect(); var cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden'; }

  function rows() { var sd = SD(); try { return sd && sd.rows ? sd.rows() : []; } catch (e) { return []; } }
  function keyOf(r) { var sd = SD(); try { return sd.rowKey(r); } catch (e) { return r.kind + ':' + r.idx; } }
  function selectedKey() {
    var ag = AG(); var k = null;
    try { k = ag && ag.getState ? ag.getState().selectedRowKey : null; } catch (e) {}
    var rs = rows();
    if (k && rs.some(function (r) { return keyOf(r) === k; })) return k;
    var sd = SD();
    try { if (sd && sd.selectedRowKey && rs.some(function (r) { return keyOf(r) === sd.selectedRowKey; })) return sd.selectedRowKey; } catch (e) {}
    return rs.length ? keyOf(rs[0]) : null;
  }
  function rowByKey(k) { var rs = rows(); for (var i = 0; i < rs.length; i++) if (keyOf(rs[i]) === k) return rs[i]; return null; }
  function indexOfKey(k) { var rs = rows(); for (var i = 0; i < rs.length; i++) if (keyOf(rs[i]) === k) return i; return -1; }

  function isSynthName(name) {
    if (!name) return false;
    try { if (window.sparkSynthBanksV1 && typeof sparkSynthBanksV1.owns === 'function' && sparkSynthBanksV1.owns(name)) return true; } catch (e) {}
    try { if (window.sparkSynthRackV1 && typeof sparkSynthRackV1.owns === 'function' && sparkSynthRackV1.owns(name)) return true; } catch (e) {}
    return /\b(synth|lead|pad|saw|square|fm|808|reese|supersaw|arp)\b/i.test(name) && !/piano/i.test(name);
  }
  function trackInfo(r) {
    if (!r) return null;
    var tr = r.tr || {};
    var audio = r.kind === 'audio';
    var drums = !audio && (tr.role === 'drums' || !!tr.drums);
    var inst = audio ? (tr.name || r.name || 'Audio') : (tr.inst || r.name || '');
    var surface = audio ? 'audio' : drums ? 'drums' : (tr.role === 'chords' ? 'chords' : 'keys');
    var kindLabel = audio ? (tr.kind === 'inst' ? 'Instrument take' : 'Vocal / Audio') : drums ? 'Drums' : isSynthName(inst) ? 'Synth' : (tr.role === 'chords' ? 'Chords' : 'Instrument');
    return { key: keyOf(r), row: r, tr: tr, audio: audio, drums: drums, inst: inst, name: r.name || inst, surface: surface, kindLabel: kindLabel, synth: !audio && !drums && isSynthName(inst), color: r.color || '#8DEBFA', mute: !!tr.mute, solo: !!tr.solo };
  }

  /* ---------------- Play state ---------------- */
  function playOpen() {
    if (document.documentElement.classList.contains('spark-fresh-wall-locked')) return false;
    if (isPhone()) { var app = $('sdApp'); return !!(app && app.getAttribute('data-pv') === 'play'); }
    var m = $('sdMain'); return !!(m && m.classList.contains('view-play'));
  }
  var manualSurface = null;     /* user picked a surface inside Play for the current track */
  var lastTrackKey = null;
  var currentSurface = null;
  var wasOpen = false;
  var applying = false;

  function chordModeOn() { var c = $('sdPlayModeChords'); return !!(c && c.getAttribute('aria-pressed') === 'true'); }
  function phonePadsShowing() { return isPhone() && visible($('sdPadGridP')) && !visible($('sdKeysHost')) && !visible($('sdChordHost')); }
  function desktopPadsShowing() { return !isPhone() && document.body.classList.contains('swm-pads-open'); }

  function clickEl(e) { if (!e) return false; try { e.click(); return true; } catch (x) { return false; } }
  function setChordMode(on) {
    var b = $(on ? 'sdPlayModeChords' : 'sdPlayModeKeys');
    if (b && b.getAttribute('aria-pressed') !== 'true') clickEl(b);
    else if (b && on) { var h = $('sdChordHost'); if (h && h.hidden) clickEl(b); }
  }
  function phoneSwitch(label) {
    var b = Array.prototype.find.call(document.querySelectorAll('#sgSwitch button.sg-sw'), function (x) { return x.textContent.indexOf(label) >= 0; });
    return b;
  }
  function showDrums() {
    if (isPhone()) {
      /* The 16 Play drum pads (#sdPadGridPlay) already live inside the iPhone Play view.
         Do not use the Drum Pad switch: it leaves Play for the separate Pads screen and hides the track switcher. */
      setChordMode(false);
    } else {
      if (!desktopPadsShowing()) { var rb = $('sspRestoreDock'); if (rb) clickEl(rb); }
    }
  }
  function hideDrums() {
    if (isPhone()) return;
    if (desktopPadsShowing()) {
      var w = $('swmPadsWin');
      var c = w && Array.prototype.find.call(w.querySelectorAll('button'), function (b) { return /close/i.test(b.textContent + ' ' + (b.getAttribute('aria-label') || '')); });
      if (c) clickEl(c); else { var rb = $('sspRestoreDock'); if (rb) clickEl(rb); }
    }
    returnDesktopPadsHome();
  }
  /* HB-98: after leaving a drum track the desktop Drum Pads panel could be left inside the Play window
     (#sdHost), covering the lower Chord Grid rows. Send it back to its bottom dock unless Drum Pads are open. */
  function returnDesktopPadsHome() {
    if (isPhone() || currentSurface === 'drums' || desktopPadsShowing()) return;
    var pads = $('sdPads'), dock = $('sdDock'), host = $('sdHost');
    if (pads && dock && host && pads.parentElement === host) { try { dock.insertBefore(pads, dock.firstChild); } catch (e) { oops('pads home', e); } }
  }
  function showMelodicSurfacePhone(surface) {
    if (!isPhone()) return;
    if (phonePadsShowing() || (!visible($('sdKeysHost')) && !visible($('sdChordHost')))) {
      clickEl(phoneSwitch('Keyboard'));
    }
  }

  function loadInstrument(info) {
    var K = window.SparkKeys, L = LAB();
    if (!info || info.audio) return;
    try {
      if (info.drums) {
        if (L && L.setDrumKit && info.inst) { try { L.setDrumKit(info.inst); } catch (e) {} }
      } else if (K && K.selectInstrument) {
        var cur = K.getInstrument ? K.getInstrument() : null;
        if (!cur || cur.kind !== 'voice' || cur.name !== info.inst) K.selectInstrument('voice', info.inst);
      }
    } catch (e) { oops('loadInstrument', e); }
  }

  /* Chord Player on a drum / audio track: audition chords on a melodic instrument */
  var savedKitForChords = null;
  function melodicFallback(excludeKey) {
    var rs = rows();
    for (var i = 0; i < rs.length; i++) {
      var inf = trackInfo(rs[i]);
      if (inf && !inf.audio && !inf.drums && inf.inst) return inf.inst;
    }
    var pv = $('playVoice');
    if (pv) {
      var opts = Array.prototype.map.call(pv.options, function (o) { return o.value; });
      if (opts.indexOf('Grand Piano') >= 0) return 'Grand Piano';
      if (opts.indexOf('Concert Grand') >= 0) return 'Concert Grand';
    }
    return 'Star Lead';
  }
  function chordAuditionFor(info) {
    var K = window.SparkKeys; if (!K || !info) return;
    try {
      var cur = K.getInstrument ? K.getInstrument() : null;
      if (info.drums || info.audio) {
        if (cur && cur.kind === 'kit') savedKitForChords = cur.name;
        var name = melodicFallback(info.key);
        if (!cur || cur.kind !== 'voice' || cur.name !== name) K.selectInstrument('voice', name);
        S.chordAudition = name;
      } else {
        S.chordAudition = null;
        if (!cur || cur.kind !== 'voice' || cur.name !== info.inst) K.selectInstrument('voice', info.inst);
      }
    } catch (e) { oops('chordAudition', e); }
  }

  function ensureSelected(key) {
    var ag = AG(); if (!ag || !key) return;
    try {
      var st = ag.getState();
      if (st.selectedRowKey !== key) ag.selectLayer(key);
      else {
        /* keep the selected track armed so recording from Play targets it */
        var r = rowByKey(key), L = LAB();
        if (r && r.kind !== 'audio' && L && L.armTrack && L.toggleArm && L.armTrack() !== r.tr) L.toggleArm(r.tr);
      }
    } catch (e) { oops('ensureSelected', e); }
  }

  function applySurface(info, surface) {
    applying = true;
    try {
      currentSurface = surface;
      document.body.classList.toggle('spts-audio', surface === 'audio');
      document.body.classList.toggle('spts-drums', surface === 'drums');
      document.body.classList.toggle('spts-keys', surface === 'keys');
      document.body.classList.toggle('spts-chords', surface === 'chords');
      if (surface === 'drums') {
        loadInstrument(info);
        showDrums();
      } else {
        hideDrums();
        showMelodicSurfacePhone(surface);
        if (surface === 'chords') {
          setChordMode(true);
          chordAuditionFor(info);
        } else if (surface === 'audio') {
          setChordMode(false);
        } else {
          setChordMode(false);
          loadInstrument(info);
        }
      }
      renderAudioPanel(info, surface);
      if (surface === 'keys') revealDesktopKeyboard(); else releaseDesktopKeyboardInline();
      if (surface === 'keys' || surface === 'drums') resetPlayScroll();
      if (surface === 'drums') keepSwitcherClearOfPads();
    } catch (e) { oops('applySurface', e); }
    setTimeout(function () { applying = false; }, 50);
  }

  function syncToSelected(reason, force) {
    if (!playOpen()) return;
    var key = selectedKey();
    var info = trackInfo(rowByKey(key));
    if (!info) { renderBar(); return; }
    if (key !== lastTrackKey) { manualSurface = null; lastTrackKey = key; }
    ensureSelected(key);
    var surface = manualSurface || info.surface;
    if (force || surface !== currentSurface || reason === 'open' || reason === 'switch') applySurface(info, surface);
    else {
      if (surface === 'chords') chordAuditionFor(info);
      else if (surface !== 'audio') loadInstrument(info);
      if (surface === 'keys') revealDesktopKeyboard();
      if (surface === 'keys' || surface === 'drums') resetPlayScroll();
      if (surface === 'drums') keepSwitcherClearOfPads();
    }
    S.syncs++;
    S.last = { reason: reason, key: key, surface: surface, inst: info.inst };
    renderBar();
  }

  function selectTrack(key, reason) {
    var ag = AG(); if (!ag || !key) return;
    manualSurface = null;
    try { ag.selectLayer(key); } catch (e) { oops('selectLayer', e); }
    lastTrackKey = null;
    S.switches++;
    setTimeout(function () { syncToSelected(reason || 'switch', true); }, 30);
    setTimeout(function () { syncToSelected('switch-settle', false); }, 350);
  }
  function step(dir) {
    var rs = rows(); if (!rs.length) return;
    var i = indexOfKey(selectedKey()); if (i < 0) i = 0;
    var n = (i + dir + rs.length) % rs.length;
    selectTrack(keyOf(rs[n]), 'step');
  }
  S.selectTrack = selectTrack; S.step = step; S.sync = function () { syncToSelected('api', true); };
  S.state = function () { var k = selectedKey(); var inf = trackInfo(rowByKey(k)); return { open: playOpen(), key: k, surface: currentSurface, manual: manualSurface, track: inf && { name: inf.name, inst: inf.inst, surface: inf.surface, kind: inf.kindLabel }, chordAudition: S.chordAudition, tracks: rows().map(function (r) { var i = trackInfo(r); return i.key + ':' + i.name + ':' + i.inst + ':' + i.surface; }) }; };

  /* HB-98: after viewing the Chord Grid (which scrolls #sdPlayMain down so the pads clear the transport),
     returning to the Keyboard or Drum Pads must start at the top so the keys / pads are on screen. */
  function resetPlayScroll() {
    try {
      var sc = $('sdPlayMain');
      if (sc && sc.scrollTop) sc.scrollTop = 0;
    } catch (e) { oops('resetPlayScroll', e); }
  }
  /* HB-98: on desktop the floating Drum Pads window can overlap the Track Switcher row; move it just below the bar. */
  function keepSwitcherClearOfPads() {
    if (isPhone()) return;
    [60, 250, 600].forEach(function (ms) {
      setTimeout(function () {
        try {
          var w = $('swmPadsWin');
          if (!w || w.hidden || !bar || bar.hidden || !playOpen()) return;
          var wr = w.getBoundingClientRect(), br = bar.getBoundingClientRect();
          if (wr.width < 10 || br.height < 10) return;
          var overlapX = wr.left < br.right && wr.right > br.left;
          if (overlapX && wr.top < br.bottom + 6) {
            var shift = br.bottom + 6 - wr.top;
            w.style.top = Math.round(wr.top + shift) + 'px';
            var h = wr.height - shift;
            if (h >= 240) w.style.height = Math.round(h) + 'px';
          }
        } catch (e) { oops('keepSwitcherClearOfPads', e); }
      }, ms);
    });
  }

  /* ---------------- desktop keyboard visibility ---------------- */
  function revealDesktopKeyboard() {
    if (isPhone() || !playOpen() || currentSurface !== 'keys') return;
    var z = $('spkKeysZone');
    if (!z || z.parentElement !== $('sdHost')) return;
    if (z.getAttribute('data-sic-folded') === '1' || z.style.getPropertyValue('display') === 'none') {
      z.style.removeProperty('display');
      z.removeAttribute('data-sic-folded');
    }
  }
  /* HB-98: desktop windowing writes an inline display:flex !important on the keyboard zone while
     Keyboard is showing; it survives a switch to the Chord Player and beats the stylesheet rule that hides
     the keyboard in chord mode, so chord tracks showed the keyboard and the chords sat below the fold. */
  function releaseDesktopKeyboardInline() {
    if (isPhone() || currentSurface === 'keys') return;
    var z = $('spkKeysZone');
    if (!z) return;
    if (z.style.getPropertyPriority('display') === 'important' && z.style.getPropertyValue('display') !== 'none') z.style.removeProperty('display');
  }

  /* ---------------- audio / vocal panel ---------------- */
  function renderAudioPanel(info, surface) {
    var p = $('sptsAudioPanel');
    if (surface !== 'audio' || !info) { if (p) p.hidden = true; return; }
    if (!p) {
      p = document.createElement('div');
      p.id = 'sptsAudioPanel';
      p.setAttribute('role', 'region');
      p.setAttribute('aria-label', 'Audio / Vocal track');
      var host = isPhone() ? ($('sdPlayMain') || $('sdPlayV')) : $('sdHost');
      if (!host) return;
      host.appendChild(p);
    }
    p.hidden = false;
    var tr = info.tr || {};
    p.innerHTML = '<div class="spts-audio-card">' +
      '<div class="spts-audio-ico" aria-hidden="true">' + (tr.kind === 'inst' ? '🎚' : '🎙') + '</div>' +
      '<div class="spts-audio-title"></div>' +
      '<div class="spts-audio-sub"></div>' +
      '<p class="spts-audio-note">This is an audio track, so it has no playable instrument. Use ‹ › or the track picker to choose an instrument track, or record a new take with the microphone.</p>' +
      '<div class="spts-audio-actions">' +
      '<button type="button" class="spts-audio-btn" data-spts-audio="mic">🎙 Mic &amp; Phones</button>' +
      '<button type="button" class="spts-audio-btn" data-spts-audio="fx">🎤 Pitch / Vocal FX</button>' +
      '<button type="button" class="spts-audio-btn" data-spts-audio="next">🎹 Next instrument track ›</button>' +
      '</div></div>';
    p.querySelector('.spts-audio-title').textContent = info.name;
    var dur = tr.buffer && tr.buffer.dur ? (' · ' + (Math.round(tr.buffer.dur * 10) / 10) + ' s') : '';
    p.querySelector('.spts-audio-sub').textContent = (tr.kind === 'inst' ? 'Instrument take' : 'Vocal / audio take') + dur + (tr.mute ? ' · muted' : '');
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-spts-audio]');
    if (!b) return;
    var a = b.getAttribute('data-spts-audio');
    if (a === 'mic') { var m = $('spioBtn'); if (m) clickEl(m); }
    else if (a === 'fx') { var f = $('sacPitchFxBtn') || $('sacPlayPitchBtn'); if (f) clickEl(f); }
    else if (a === 'next') {
      var rs = rows(), i = indexOfKey(selectedKey());
      for (var d = 1; d <= rs.length; d++) { var inf = trackInfo(rs[(i + d) % rs.length]); if (inf && !inf.audio) { selectTrack(inf.key, 'switch'); break; } }
    }
  });

  /* ---------------- Track Switcher bar ---------------- */
  var bar = null, pickerOpen = false;
  function buildBar() {
    if (bar && bar.isConnected) return bar;
    bar = document.createElement('div');
    bar.id = 'sptsBar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Play track switcher — choose which track to play');
    bar.innerHTML =
      '<button type="button" class="spts-nav" id="sptsPrev" aria-label="Previous track" title="Previous track (Alt+↑)">‹</button>' +
      '<div class="spts-pick-wrap">' +
        '<button type="button" class="spts-pick" id="sptsPick" aria-haspopup="listbox" aria-expanded="false" aria-label="Choose track to play">' +
          '<span class="spts-dot" aria-hidden="true"></span><span class="spts-num"></span><span class="spts-name"></span><span class="spts-badge"></span><span class="spts-caret" aria-hidden="true">▾</span>' +
        '</button>' +
        '<div class="spts-menu" id="sptsMenu" role="listbox" aria-label="Tracks" hidden></div>' +
      '</div>' +
      '<button type="button" class="spts-nav" id="sptsNext" aria-label="Next track" title="Next track (Alt+↓)">›</button>' +
      '<div class="spts-pills" id="sptsPills" role="group" aria-label="Jump to track"></div>';
    bar.addEventListener('click', function (e) {
      var t = e.target.closest('button');
      if (!t) return;
      if (t.id === 'sptsPrev') { step(-1); return; }
      if (t.id === 'sptsNext') { step(1); return; }
      if (t.id === 'sptsPick') { togglePicker(); return; }
      var k = t.getAttribute('data-spts-key');
      if (k) { closePicker(); selectTrack(k, 'switch'); }
    });
    return bar;
  }
  function placeBar() {
    buildBar();
    var host = null;
    if (isPhone()) host = $('sdPlayV');
    else host = $('sdHost');
    if (!host) return;
    if (bar.parentElement !== host || host.firstChild !== bar) host.insertBefore(bar, host.firstChild);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function badgeText(inf) {
    if (inf.audio) return '🎙 ' + inf.kindLabel;
    if (inf.drums) return '🥁 ' + inf.inst;
    return (inf.synth ? '🎛 ' : '🎹 ') + inf.inst;
  }
  function renderBar() {
    if (!bar) return;
    var open = playOpen();
    bar.hidden = !open;
    if (!open) { closePicker(); return; }
    var rs = rows();
    var k = selectedKey();
    var idx = indexOfKey(k);
    var inf = trackInfo(rowByKey(k));
    var pick = $('sptsPick');
    if (!inf) {
      pick.querySelector('.spts-name').textContent = 'No tracks yet';
      pick.querySelector('.spts-badge').textContent = 'Add a track in the Arranger';
      pick.querySelector('.spts-num').textContent = '';
    } else {
      pick.querySelector('.spts-dot').style.background = inf.color;
      pick.querySelector('.spts-num').textContent = (idx + 1) + '';
      pick.querySelector('.spts-name').textContent = inf.name;
      var flags = (inf.mute ? ' · M' : '') + (inf.solo ? ' · S' : '');
      var badge = badgeText(inf);
      if (currentSurface === 'chords' && S.chordAudition && (inf.drums || inf.audio)) badge = '🎼 chords: ' + S.chordAudition;
      pick.querySelector('.spts-badge').textContent = badge + flags;
      pick.setAttribute('aria-label', 'Track ' + (idx + 1) + ' ' + inf.name + ', ' + inf.inst + '. Choose track to play');
    }
    $('sptsPrev').disabled = rs.length < 2;
    $('sptsNext').disabled = rs.length < 2;
    var pills = $('sptsPills');
    var sig = rs.map(function (r) { var i = trackInfo(r); return i.key + '|' + i.name + '|' + i.inst + '|' + i.color; }).join(';') + '#' + k;
    if (pills.getAttribute('data-sig') !== sig) {
      pills.setAttribute('data-sig', sig);
      pills.innerHTML = rs.map(function (r, i) {
        var x = trackInfo(r);
        return '<button type="button" class="spts-pill' + (x.key === k ? ' on' : '') + '" data-spts-key="' + esc(x.key) + '" aria-pressed="' + (x.key === k) + '" aria-label="Play track ' + (i + 1) + ' ' + esc(x.name) + ' (' + esc(x.inst) + ')">' +
          '<span class="spts-dot" style="background:' + esc(x.color) + '" aria-hidden="true"></span><span class="spts-pill-n">' + (i + 1) + '</span><span class="spts-pill-name">' + esc(x.name) + '</span></button>';
      }).join('');
    }
    if (pickerOpen) renderMenu();
    bar.setAttribute('data-track', k || '');
    bar.setAttribute('data-surface', currentSurface || '');
  }
  function renderMenu() {
    var menu = $('sptsMenu'); if (!menu) return;
    var rs = rows(), k = selectedKey();
    menu.innerHTML = rs.length ? rs.map(function (r, i) {
      var x = trackInfo(r);
      return '<button type="button" class="spts-item' + (x.key === k ? ' on' : '') + '" role="option" aria-selected="' + (x.key === k) + '" data-spts-key="' + esc(x.key) + '">' +
        '<span class="spts-dot" style="background:' + esc(x.color) + '" aria-hidden="true"></span><span class="spts-item-n">' + (i + 1) + '</span>' +
        '<span class="spts-item-name">' + esc(x.name) + '</span><span class="spts-item-badge">' + esc(badgeText(x)) + '</span>' +
        '<span class="spts-item-flags">' + (x.mute ? 'M' : '') + (x.solo ? ' S' : '') + '</span></button>';
    }).join('') : '<div class="spts-empty">No tracks yet. Add a track in the Arranger.</div>';
    var r = $('sptsPick').getBoundingClientRect();
    menu.style.left = Math.max(6, Math.min(r.left, window.innerWidth - 306)) + 'px';
    menu.style.top = (r.bottom + 6) + 'px';
    menu.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 90) + 'px';
  }
  function togglePicker() { if (pickerOpen) closePicker(); else openPicker(); }
  function openPicker() { pickerOpen = true; renderMenu(); $('sptsMenu').hidden = false; $('sptsPick').setAttribute('aria-expanded', 'true'); }
  function closePicker() { pickerOpen = false; var m = $('sptsMenu'); if (m) m.hidden = true; var p = $('sptsPick'); if (p) p.setAttribute('aria-expanded', 'false'); }
  document.addEventListener('pointerdown', function (e) {
    if (!pickerOpen) return;
    if (e.target.closest && (e.target.closest('#sptsMenu') || e.target.closest('#sptsPick'))) return;
    closePicker();
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && pickerOpen) { closePicker(); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey || !playOpen()) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || (tag === 'INPUT' && !/^(button|checkbox|radio|range)$/i.test(t.type || ''))) return;
    var dir = 0;
    if (e.key === 'ArrowDown' || e.key === ']' || e.code === 'BracketRight') dir = 1;
    else if (e.key === 'ArrowUp' || e.key === '[' || e.code === 'BracketLeft') dir = -1;
    if (!dir) return;
    e.preventDefault(); e.stopPropagation();
    step(dir);
  }, true);

  /* ---------------- manual surface changes inside Play ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest('#sdPlayModeKeys, #sdPlayModeChords, #sgSwitch button.sg-sw, #sp2DeskStrings');
    if (!t || applying || !playOpen()) return;
    /* HB-98: only a real user tap/click counts as a manual surface choice. Other modules (and this one)
       call .click() on the Keys/Chords buttons programmatically; treating those as manual kept Play stuck
       on the Chord Player when opening a keys/pad/drum track. */
    if (!e.isTrusted) return;
    setTimeout(function () {
      try {
        var txt = t.textContent || '';
        var info = trackInfo(rowByKey(selectedKey()));
        if (t.id === 'sdPlayModeChords') manualSurface = 'chords';
        else if (t.id === 'sdPlayModeKeys') manualSurface = 'keys';
        else if (/Drum Pad/.test(txt)) manualSurface = 'drums';
        else if (/Keyboard|Strings/.test(txt)) manualSurface = 'keys';
        if (manualSurface) currentSurface = manualSurface;
        if (info && currentSurface === 'chords') chordAuditionFor(info);
        if (info && currentSurface === 'drums' && info.drums) loadInstrument(info);
        if (currentSurface !== 'audio') { var p = $('sptsAudioPanel'); if (p) p.hidden = true; document.body.classList.remove('spts-audio'); }
        if (currentSurface === 'keys') revealDesktopKeyboard();
        renderBar();
      } catch (x) { oops('manual', x); }
    }, 60);
  }, true);

  /* entering Chord Player by any path: keep chord audition melodic on drum / audio tracks */
  document.addEventListener('spark-play-mode-change', function (e) {
    setTimeout(function () {
      try {
        if (!playOpen()) return;
        var info = trackInfo(rowByKey(selectedKey()));
        if (e.detail && e.detail.chords && info) { currentSurface = 'chords'; chordAuditionFor(info); renderBar(); }
        else if (e.detail && e.detail.chords === false && currentSurface === 'chords' && manualSurface !== 'chords' && info) {
          /* HB-98: Play passes through Chords briefly while opening; when it settles back on Keys, follow it */
          currentSurface = info.surface === 'chords' ? 'chords' : (info.surface === 'audio' ? 'audio' : (info.surface === 'drums' ? 'drums' : 'keys'));
          if (currentSurface !== 'chords') S.chordAudition = null;
          renderBar();
        }
      } catch (x) {}
    }, 30);
  });

  /* ---------------- open detection + ongoing sync ---------------- */
  var OPENERS = '#sdTools [data-mv="play"], #sp2Nav [data-nav="play"], #sawDock [data-saw="keys"], #sawDock [data-saw="chords"], #swmMenu [data-saw], [data-mv="play"]';
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest && e.target.closest(OPENERS);
    if (!t) return;
    var chordsWin = t.getAttribute('data-saw') === 'chords';
    [80, 300, 700].forEach(function (ms) {
      setTimeout(function () {
        if (!playOpen()) return;
        if (chordsWin) { manualSurface = 'chords'; }
        if (!wasOpen || ms === 80) { wasOpen = true; syncToSelected('open', true); }
      }, ms);
    });
  }, true);

  var lastSig = '';
  function tick() {
    try {
      placeBar();
      var open = playOpen();
      if (open && !wasOpen) { wasOpen = true; manualSurface = null; syncToSelected('open', true); }
      else if (!open && wasOpen) { wasOpen = false; closePicker(); var p = $('sptsAudioPanel'); if (p) p.hidden = true; document.body.classList.remove('spts-audio'); }
      if (open) {
        var rs = rows();
        var sig = rs.map(function (r) { var i = trackInfo(r); return i.key + '|' + i.name + '|' + i.inst + '|' + (i.tr.role || '') + '|' + i.mute + i.solo; }).join(';') + '#' + selectedKey() + '#' + (isPhone() ? 'p' : 'd');
        if (sig !== lastSig) {
          var prevKey = lastSig.split('#')[1];
          lastSig = sig;
          if (selectedKey() !== prevKey) { syncToSelected('selection', true); }
          else { renderBar(); }
        }
        revealDesktopKeyboard();
        releaseDesktopKeyboardInline();
        returnDesktopPadsHome();
        keepOctaveBesideWheel();
      }
      renderBar();
    } catch (e) { oops('tick', e); }
  }

  /* ---------------- styles ---------------- */
  var CSS = [
    '#sptsBar{display:flex;align-items:center;gap:6px;box-sizing:border-box;flex:0 0 100%;width:100%;min-height:48px;height:48px;padding:2px 4px;margin:0 0 6px;border-radius:12px;border:1px solid rgba(201,162,39,.45);background:linear-gradient(180deg,rgba(16,24,48,.96),rgba(8,12,28,.96));overflow:visible;position:relative;z-index:30}',
    '#sptsBar[hidden]{display:none!important}',
    /* HB-98: on iPhone the Undo/Redo pair is pinned over the right end of this row; keep › clear of it */
    '@media (max-width:900px){#sdPlayV > #sptsBar{padding-right:112px!important}}',
    '#sptsBar button{font-family:system-ui,-apple-system,sans-serif;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
    '#sptsBar .spts-nav{flex:none;width:44px;min-width:44px;height:44px;min-height:44px;border-radius:10px;border:1px solid rgba(125,238,252,.45);background:rgba(18,28,56,.9);color:#f5eeda;font-size:26px;line-height:1;display:inline-flex;align-items:center;justify-content:center;padding:0}',
    '#sptsBar .spts-nav:disabled{opacity:.4;cursor:default}',
    '#sptsBar .spts-pick-wrap{flex:1 1 auto;min-width:0;display:flex}',
    '#sptsBar .spts-pick{flex:1 1 auto;min-width:0;height:44px;min-height:44px;display:flex;align-items:center;gap:7px;padding:0 10px;border-radius:10px;border:1.5px solid #C9A227;background:rgba(40,32,8,.55);color:#f5eeda;font-size:14px;font-weight:700;text-align:left}',
    '#sptsBar .spts-dot{flex:none;width:12px;height:12px;border-radius:50%;background:#8DEBFA;box-shadow:0 0 6px rgba(125,238,252,.6)}',
    '#sptsBar .spts-num{flex:none;min-width:18px;height:22px;padding:0 5px;border-radius:6px;background:rgba(125,238,252,.16);color:#aef6ff;font-size:12px;display:inline-flex;align-items:center;justify-content:center}',
    '#sptsBar .spts-name{flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff}',
    '#sptsBar .spts-badge{flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px;font-weight:600;color:#FFD968;padding:3px 7px;border-radius:999px;border:1px solid rgba(201,162,39,.45)}',
    '#sptsBar .spts-caret{margin-left:auto;flex:none;color:#FFD968}',
    '#sptsBar .spts-pills{display:none;flex:1 1 auto;min-width:0;gap:6px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;align-items:center}',
    '#sptsBar .spts-pills::-webkit-scrollbar{display:none}',
    '@media (min-width:1100px){#sptsBar .spts-pills{display:flex}#sptsBar .spts-pick-wrap{flex:0 1 340px}}',
    '#sptsBar .spts-pill{flex:none;height:44px;min-height:44px;display:inline-flex;align-items:center;gap:6px;padding:0 10px;border-radius:999px;border:1px solid rgba(125,238,252,.35);background:rgba(18,28,56,.85);color:#e8eefc;font-size:13px;font-weight:700;max-width:190px}',
    '#sptsBar .spts-pill .spts-pill-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#sptsBar .spts-pill .spts-pill-n{color:#aef6ff;font-size:12px}',
    '#sptsBar .spts-pill.on{border-color:#C9A227;background:rgba(60,48,10,.65);color:#FFD968;box-shadow:0 0 0 1px rgba(201,162,39,.5)}',
    '#sptsBar button:focus-visible,.spts-menu button:focus-visible{outline:3px solid #7deefc;outline-offset:2px}',
    '.spts-menu{position:fixed;z-index:100050;width:300px;max-width:calc(100vw - 12px);overflow-y:auto;padding:6px;border-radius:12px;border:1.5px solid #C9A227;background:#0a1020;box-shadow:0 14px 40px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:4px}',
    '.spts-menu[hidden]{display:none!important}',
    '.spts-menu .spts-item{min-height:44px;display:flex;align-items:center;gap:8px;padding:4px 10px;border-radius:10px;border:1px solid rgba(125,238,252,.25);background:rgba(18,28,56,.8);color:#f5eeda;font:700 14px system-ui,sans-serif;text-align:left;cursor:pointer}',
    '.spts-menu .spts-item.on{border-color:#C9A227;background:rgba(60,48,10,.65);color:#FFD968}',
    '.spts-menu .spts-dot{flex:none;width:12px;height:12px;border-radius:50%}',
    '.spts-menu .spts-item-n{flex:none;color:#aef6ff;font-size:12px;min-width:14px}',
    '.spts-menu .spts-item-name{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.spts-menu .spts-item-badge{flex:none;font-size:12px;font-weight:600;color:#FFD968;max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.spts-menu .spts-item-flags{flex:none;color:#ff8a8a;font-size:11px}',
    '.spts-menu .spts-empty{padding:12px;color:#c9d6e0;font:600 13px system-ui,sans-serif}',
    /* desktop: bar spans the Play host row */
    '@media (min-width:901px){#sdMain.view-play #sdHost{flex-wrap:wrap!important;align-content:flex-start!important}#sdMain.view-play #sdHost > #sptsBar{order:-40;flex:0 0 100%!important}',
    /* HB-98: the dimmed Play backdrop (z 99990, child of body) paints ABOVE #sdApp (z 70), which traps the Play window in its stacking context, so every desktop click on keys / chords / the Track Switcher landed on the backdrop and closed Play. Keep the backdrop behind the app while the desktop Play window is open. */
    '@media (min-width:901px){html body.sdwf-desktop.saw-play > #sdwfBackdrop{z-index:60!important}}',
    /* HB-98: keep the Track Switcher pinned to the top of the desktop Play window while the Chord Grid scrolls inside it, so switching tracks is always one tap away. */
    '@media (min-width:901px){html body.sdwf-desktop #sdMain.view-play #sdHost > #sptsBar{position:sticky!important;top:0!important;z-index:45!important}}',
    /* HB-98: desktop Play window is a COLUMN flex (desktop windowing); a 100% flex-basis would eat the full height and wrap the keyboard into a column off to the right. Keep the bar one compact row tall. */
    '@media (min-width:901px){html body.sdwf-desktop #sdMain.view-play #sdHost{flex-wrap:nowrap!important}html body.sdwf-desktop #sdMain.view-play #sdHost > #sptsBar{flex:0 0 auto!important;width:100%!important;height:48px!important;min-height:48px!important;max-height:48px!important}}',
    '  #sdMain.view-play #sdHost > #sdLayerRail, #sdMain.view-play #sdHost > #sp2DeskPlay, #sdMain.view-play #sdHost > #sdLayerReadout, #sdMain.view-play #sdHost > #spkKeysZone{max-height:calc(100% - 54px)}',
    /* desktop keyboard: keep the keyboard column open in Keyboard mode and put the keys at the top */
    '  body.spts-keys #sdMain.view-play:not(.x) #sdHost > #sdLayerReadout{display:none!important}',
    '  body.spts-keys #sdMain.view-play #sdHost > #spkKeysZone{display:flex!important;flex:1 1 auto!important;min-width:220px!important;overflow-y:auto!important}',
    '  body.spts-keys #sdMain.view-play #spkKeysPanel{display:flex!important;flex-direction:column!important}',
    '  body.spts-keys #sdMain.view-play #spkKeysPanel > .spk4-panel:has(#spk4Bed){order:-2!important}',
    '  body.spts-keys #sdMain.view-play #spkKeysPanel > .spk4-kb-head{order:-3!important}',
    '}',
    /* phone */
    '@media (max-width:900px){#sdPlayV > #sptsBar{flex:none;margin:4px 0 6px}#sdPlayV{overflow-x:hidden}',
    '  body.spts-keys #sdApp[data-pv="play"] #sdPlayMain{display:flex!important;flex-direction:column!important}',
    '  body.spts-keys #sdApp[data-pv="play"] #sdPlayMain > #sdPlayModeRow{order:1}',
    '  body.spts-keys #sdApp[data-pv="play"] #sdPlayMain > #sdKeysHost{order:0}',
    '  body.spts-keys #sdApp[data-pv="play"] #sdPlayMain > #sgSwitch{order:3}',
    '  body.spts-keys #sdApp[data-pv="play"] #sdPlayMain > #sdGtrRow{order:4}',
    '  body.spts-keys #sdApp[data-pv="play"] #spkKeysPanel{display:flex!important;flex-direction:column!important}',
    '  body.spts-keys #sdApp[data-pv="play"] #spkKeysPanel > .spk4-panel:has(#spk4Bed){order:-2!important}',
    '  body.spts-keys #sdApp[data-pv="play"] #spkKeysPanel > .spk4-kb-head{order:-3!important}',
    '  body.spts-keys #sdApp[data-pv="play"] #sdPlayMain > #sdPadGridPlay, body.spts-keys #sdApp[data-pv="play"] #sdPlayMain > .sdm-hd, body.spts-chords #sdApp[data-pv="play"] #sdPlayMain > #sdPadGridPlay, body.spts-chords #sdApp[data-pv="play"] #sdPlayMain > .sdm-hd, body.spts-audio #sdApp[data-pv="play"] #sdPlayMain > #sdPadGridPlay, body.spts-audio #sdApp[data-pv="play"] #sdPlayMain > .sdm-hd{display:none!important}',
    '  body.spts-drums #sdApp[data-pv="play"] #sdPlayMain{display:flex!important;flex-direction:column!important}',
    '  body.spts-drums #sdApp[data-pv="play"] #sdPlayMain > .sdm-hd{order:1}',
    '  body.spts-drums #sdApp[data-pv="play"] #sdPlayMain > #sdPadGridPlay{order:2;display:grid!important}',
    '  body.spts-drums #sdApp[data-pv="play"] #sdPlayMain > #sdPlayModeRow{order:3}',
    '  body.spts-drums #sdApp[data-pv="play"] #sdPlayMain > #sdKeysHost, body.spts-drums #sdApp[data-pv="play"] #sdPlayMain > #sdChordHost{display:none!important}',
    '  #sptsBar .spts-badge{max-width:42%}',
    /* chord grid: all 7 columns fit beside the Layers rail */
    '  html body #sdApp #sp2ChordPlayer{overflow-x:hidden!important}',
    '  html body #sdApp #sp2ChordPlayer .sp2-cvgrid{min-width:0!important;width:100%!important;max-width:100%!important;grid-template-columns:26px repeat(7,minmax(0,1fr))!important;gap:3px!important;box-sizing:border-box}',
    '  html body #sdApp #sdChordHost #sp2ChordPlayer .sp2-cvgrid .sp2-cvpad{min-width:0!important}',
    '  html body #sdApp #sp2ChordPlayer .sp2-cvrowlab{font-size:10px!important}',
    '}',
    /* audio panel */
    '#sptsAudioPanel{box-sizing:border-box;flex:1 1 auto;min-width:0;display:flex;align-items:flex-start;justify-content:center;padding:10px}',
    '#sptsAudioPanel[hidden]{display:none!important}',
    'body.spts-audio #sdHost > #spkKeysZone, body.spts-audio #sdHost > #sp2DeskPlay, body.spts-audio #sdPlayMain > #sdKeysHost, body.spts-audio #sdPlayMain > #sdChordHost{display:none!important}',
    '.spts-audio-card{width:100%;max-width:520px;box-sizing:border-box;padding:16px;border-radius:16px;border:1.5px solid rgba(125,238,252,.45);background:rgba(10,16,36,.92);color:#f5eeda;text-align:center;font-family:system-ui,sans-serif}',
    '.spts-audio-ico{font-size:40px;line-height:1.1}',
    '.spts-audio-title{font:800 20px Orbitron,system-ui,sans-serif;color:#FFD968;margin-top:6px}',
    '.spts-audio-sub{font-size:13px;color:#aef6ff;margin-top:4px}',
    '.spts-audio-note{font-size:13px;line-height:1.45;color:#c9d6e0}',
    '.spts-audio-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}',
    '.spts-audio-btn{min-height:44px;min-width:44px;padding:0 14px;border-radius:12px;border:1px solid #C9A227;background:rgba(60,48,10,.55);color:#FFD968;font:700 14px system-ui,sans-serif;cursor:pointer}',
    '@media (prefers-reduced-motion:reduce){#sptsBar *,.spts-menu *{transition:none!important;animation:none!important}}'
  ].join('\n');
  function inject() {
    if ($('sparkPlayTrackSyncCss')) return;
    var st = document.createElement('style'); st.id = 'sparkPlayTrackSyncCss'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  inject();

  /* HB-98: desktop Circle of Fifths. The desktop window manager clamps any floating dialog that comes within
     16px of the bottom edge by re-centring it in the viewport. With the Track Switcher above the Chord Player the
     Octave Player (opened beside the wheel after a wedge tap) sits a few px into that margin, so it was re-centred
     on top of the wheel: later wedge taps landed on the Octave Player (one hit "Show all chords" and flipped the
     view to the Chord Grid, hiding the wheel). Keep the Octave Player beside the wheel and inside the safe margins. */
  var opWatching = null, opFixing = false;
  function keepOctaveBesideWheel() {
    if (opFixing) return;
    try {
      if (window.innerWidth <= 900) return;
      var op = $('sp2OctPlayer');
      if (!op) return;
      if (opWatching !== op && window.MutationObserver) {
        opWatching = op;
        new MutationObserver(function () { keepOctaveBesideWheel(); }).observe(op, { attributes: true, attributeFilter: ['style', 'hidden', 'class'] });
      }
      if (op.hidden || !op.classList.contains('side') || !op.getClientRects().length) return;
      var grid = $('sdChordGrid');
      var svg = grid && !grid.hidden ? grid.querySelector('svg') : null;
      if (!svg || !svg.getClientRects().length) return;
      var vw = window.innerWidth, vh = window.innerHeight;
      var r = op.getBoundingClientRect(), sr = svg.getBoundingClientRect();
      var w = r.width, h = r.height;
      if (w < 40 || h < 40) return;
      var left = sr.right + 12;
      if (left + w > vw - 18) left = sr.left - w - 12;
      left = Math.max(18, Math.min(left, vw - 18 - w));
      var top = Math.max(sr.top + 20, 60);
      top = Math.min(top, vh - 18 - h);
      top = Math.max(60, top);
      var overlapsWheel = r.left < sr.right && r.right > sr.left && r.top < sr.bottom && r.bottom > sr.top;
      var outOfSafe = r.bottom > vh - 16 || r.top < 52 || r.left < 16 || r.right > vw - 16;
      if (!overlapsWheel && !outOfSafe) return;
      opFixing = true;
      op.style.removeProperty('inset');
      op.style.setProperty('left', Math.round(left) + 'px', 'important');
      op.style.setProperty('top', Math.round(top) + 'px', 'important');
      op.style.setProperty('right', 'auto', 'important');
      op.style.setProperty('bottom', 'auto', 'important');
      S.octaveNudges = (S.octaveNudges || 0) + 1;
    } catch (e) { oops('keepOctaveBesideWheel', e); }
    opFixing = false;
  }

  function boot() {
    inject();
    placeBar();
    setInterval(tick, 400);
    setInterval(keepOctaveBesideWheel, 150);
    document.addEventListener('pointerup', function () { setTimeout(keepOctaveBesideWheel, 0); setTimeout(keepOctaveBesideWheel, 60); }, true);
    tick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
