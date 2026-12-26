/* SPARK PROFESSIONAL · 100 TRACK LAYERS ENGINE & UI v1.0.0 · Dec 26, 2026
   Upgrades Spark Professional to support up to 100 track layers across Arranger, Mixer,
   Play, Project Save/Load, and Offline WAV Export:
   - Raises track layer capacity to MAX_TRACKS = 100 with live "Tracks: X / 100" counter badge.
   - Cycles 20 rich, distinct track colors cleanly across all 100 tracks.
   - Optimizes SD.findRow() with an O(1) lookup map so 100 tracks render & scroll smoothly
     without O(N^2) DOM or lookup thrashing.
   - Adds a compact "+ Multi" popover next to "+ Add Track" (+5, +10, +25, Fill to 100)
     while keeping the toolbar clean and zero-overflow on desktop and iPhone.
   - Exposes window.spark100TracksV1 { maxTracks: 100, count(), addTracks(n), palette, refresh() }. */
(function () {
  'use strict';
  if (window.spark100TracksV1) return;

  var MAX_TRACKS = 100;
  var PALETTE = [
    '#D4AF37', '#22D3EE', '#A78BFA', '#34D399', '#FB7185',
    '#FB923C', '#60A5FA', '#F472B6', '#2DD4BF', '#FACC15',
    '#818CF8', '#4ADE80', '#F87171', '#38BDF8', '#C084FC',
    '#E879F9', '#FBBF24', '#10B981', '#F97316', '#93C5FD'
  ];

  var TRACK_POOL = [
    ['Moon Pluck', 'melody'],
    ['Violin', 'melody'],
    ['Rocket Bass', 'bass'],
    ['Choir Pad', 'pad'],
    ['Flute', 'melody'],
    ['Astro Arp', 'arp'],
    ['Cello', 'chords'],
    ['Harp', 'arp'],
    ['Trumpet', 'melody'],
    ['Nebula Pad', 'pad'],
    ['Grand Piano', 'chords'],
    ['Star Lead', 'melody'],
    ['Comet Keys', 'chords'],
    ['Orchestral Strings', 'pad'],
    ['French Horn', 'chords'],
    ['Spark Kit', 'drums'],
    ['Sub Bass', 'bass'],
    ['Crystal Bell', 'arp'],
    ['Warm Brass', 'chords'],
    ['Ambient Pad', 'pad']
  ];

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function LAB() { return window.galaSparkLab || null; }

  function rowKey(r) {
    if (!r || !r.tr) return '';
    return r.kind + ':' + (r.tr.id || r.idx);
  }

  function currentCount() {
    var s = SD();
    if (s && typeof s.rows === 'function') {
      try { return s.rows().length; } catch (e) {}
    }
    var L = LAB();
    if (!L) return 0;
    var t = (typeof L.getTracks === 'function' ? L.getTracks() : []) || [];
    var a = (typeof L.getAudioLayers === 'function' ? L.getAudioLayers() : []) || [];
    return t.length + a.length;
  }

  /* Inject minimal, clean styles for the 100-track counter badge, smooth scrolling, and + Multi popover */
  function injectStyles() {
    if ($('s100Style')) return;
    var st = document.createElement('style');
    st.id = 's100Style';
    st.textContent = [
      '#sdTrackCount.s100-badge{display:inline-flex;align-items:center;gap:6px;font-weight:700;letter-spacing:.03em;white-space:nowrap}',
      '#sdTrackCount .s100-pill{display:inline-flex;align-items:center;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(34,211,238,.12);border:1px solid rgba(34,211,238,.38);color:#8DEBFA;font-variant-numeric:tabular-nums}',
      '#sdTrackCount .s100-pill.full{background:rgba(212,175,55,.18);border-color:rgba(212,175,55,.65);color:#FFD968}',
      '#sdHeadsScroll{overflow-y:hidden;overflow-x:hidden}',
      '#sdLanesScroll{overflow-y:auto;overflow-x:auto;-webkit-overflow-scrolling:touch}',
      '#sdStrips{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}',
      '#sdMix{overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}',
      '#s100MultiBtn{height:36px;padding:0 10px;border-radius:999px;border:1px solid rgba(212,175,55,.55);background:rgba(212,175,55,.12);color:#FFD968;font:700 12px/1 system-ui,-apple-system,sans-serif;cursor:pointer;flex:0 0 auto;white-space:nowrap;transition:background .15s,border-color .15s}',
      '#s100MultiBtn:hover{background:rgba(212,175,55,.24);border-color:rgba(212,175,55,.9)}',
      '#s100MultiPop{position:fixed;z-index:2147483640;min-width:176px;padding:8px;border-radius:12px;background:rgba(8,13,30,.97);border:1px solid rgba(212,175,55,.55);box-shadow:0 16px 40px rgba(0,0,0,.65);display:none;flex-direction:column;gap:5px;backdrop-filter:blur(12px)}',
      '#s100MultiPop.open{display:flex}',
      '#s100MultiPop .s100-pop-hd{font:700 11px/1.2 system-ui,-apple-system,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8DEBFA;padding:2px 6px 4px;border-bottom:1px solid rgba(255,255,255,.08)}',
      '#s100MultiPop button{display:flex;align-items:center;justify-content:space-between;width:100%;padding:7px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#F3F5FA;font:600 12px/1.2 system-ui,-apple-system,sans-serif;cursor:pointer;text-align:left}',
      '#s100MultiPop button:hover{background:rgba(34,211,238,.16);border-color:rgba(34,211,238,.45);color:#fff}',
      '#s100MultiPop button small{color:#9AA8C7;font-weight:500}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* Update live track counter badges in Arranger header, Mixer footer, and legacy counter */
  function updateCounters() {
    var n = currentCount();
    var tc = $('sdTrackCount');
    if (tc) {
      tc.classList.add('s100-badge');
      var sw = tc.querySelector('select');
      var pill = tc.querySelector('.s100-pill');
      if (!pill) {
        // Clear bare text nodes cleanly without removing #sdSrc select
        Array.prototype.slice.call(tc.childNodes).forEach(function (node) {
          if (node.nodeType === 3) tc.removeChild(node);
        });
        pill = document.createElement('span');
        pill.className = 's100-pill';
        tc.insertBefore(pill, sw || tc.firstChild);
      } else {
        Array.prototype.slice.call(tc.childNodes).forEach(function (node) {
          if (node.nodeType === 3 && node.nodeValue && node.nodeValue.trim()) {
            node.nodeValue = '';
          }
        });
      }
      pill.textContent = 'Tracks: ' + n + ' / ' + MAX_TRACKS;
      pill.classList.toggle('full', n >= MAX_TRACKS);
    }
    var mc = $('sdMixCount');
    if (mc) {
      mc.textContent = 'Mixer · ' + n + ' / ' + MAX_TRACKS + ' track' + (n === 1 ? '' : 's') + ' + Master';
    }
    var legacy = $('trackCount');
    if (legacy) {
      legacy.textContent = n + ' of ' + MAX_TRACKS + ' layers';
    }
  }

  /* O(1) row lookup cache + 20-color palette cycling across all 100 tracks */
  var _rowMap = Object.create(null);
  var _rowListStamp = 0;

  function patchDeepSpace() {
    var s = SD();
    if (!s || s.__s100Patched) return false;
    s.__s100Patched = true;

    // 1. Wrap SD.rows to assign distinct 20-color palette cycling across up to 100 tracks & refresh O(1) map
    if (typeof s.rows === 'function') {
      var origRows = s.rows;
      s.rows = function () {
        var rows = origRows.apply(this, arguments) || [];
        var map = Object.create(null);
        for (var i = 0; i < rows.length; i++) {
          var r = rows[i];
          if (r) {
            var color = (r.tr && r.tr.color) ? r.tr.color : PALETTE[i % PALETTE.length];
            r.color = color;
            map[rowKey(r)] = r;
          }
        }
        _rowMap = map;
        _rowListStamp++;
        return rows;
      };
    }

    // 2. Optimize SD.findRow to O(1) lookup (avoids O(N^2) during 100-track clip paint & fader updates)
    if (typeof s.findRow === 'function') {
      var origFind = s.findRow;
      s.findRow = function (key) {
        if (key && _rowMap[key]) return _rowMap[key];
        // Rebuild map once on cache miss
        if (typeof s.rows === 'function') s.rows();
        if (key && _rowMap[key]) return _rowMap[key];
        return origFind.apply(this, arguments);
      };
    }

    // 3. Wrap SD.renderArrange and SD.renderLoop so counters always read "Tracks: X / 100"
    if (typeof s.renderArrange === 'function') {
      var origArr = s.renderArrange;
      s.renderArrange = function () {
        var res = origArr.apply(this, arguments);
        updateCounters();
        return res;
      };
    }
    if (typeof s.renderLoop === 'function') {
      var origLoop = s.renderLoop;
      s.renderLoop = function () {
        var res = origLoop.apply(this, arguments);
        updateCounters();
        return res;
      };
    }
    if (typeof s.renderMixer === 'function') {
      var origMix = s.renderMixer;
      s.renderMixer = function () {
        var res = origMix.apply(this, arguments);
        updateCounters();
        return res;
      };
    }

    // 4. Allow scrolling #sdHeadsScroll with the mouse wheel to smoothly scroll #sdLanesScroll
    var hs = $('sdHeadsScroll'), ls = $('sdLanesScroll');
    if (hs && ls && !hs.__s100Wheel) {
      hs.__s100Wheel = true;
      hs.addEventListener('wheel', function (e) {
        if (!e.deltaY) return;
        ls.scrollTop += e.deltaY;
        hs.scrollTop = ls.scrollTop;
        e.preventDefault();
      }, { passive: false });
    }

    updateCounters();
    return true;
  }

  /* Create a clean, valid track object compatible with Spark's Jam/Arranger/Mixer/WAV engine */
  function makeTrackObject(index) {
    var pick = TRACK_POOL[index % TRACK_POOL.length];
    var inst = pick[0], role = pick[1];
    var color = PALETTE[index % PALETTE.length];
    var isDrums = role === 'drums';
    var zero = function () { return [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]; };
    var ev = null;
    var drums = null;
    if (isDrums) {
      drums = {
        kick: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
        snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hat: [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
        clap: zero()
      };
    } else {
      var baseMidi = role === 'bass' ? 48 : (role === 'pad' || role === 'chords' ? 60 : 72);
      var offsets = [0, 4, 7, 12];
      var note = baseMidi + offsets[index % offsets.length];
      ev = [
        { step: (index * 2) % 16, midi: note, len: 2 },
        { step: (index * 2 + 8) % 16, midi: note + 2, len: 2 }
      ];
    }
    return {
      id: 't100_' + Date.now().toString(36) + '_' + index + '_' + Math.random().toString(36).slice(2, 5),
      inst: inst,
      role: role,
      color: color,
      vol: 0.72,
      pan: 0,
      mute: false,
      solo: false,
      drums: drums,
      events: ev,
      eq: { cut: 20, low: 0, mid: 0, high: 0 },
      fx: { rev: 0.15, del: 0.1, drive: 0 }
    };
  }

  /* Add up to n tracks cleanly in a single batched render pass (capped at MAX_TRACKS = 100) */
  function addTracks(n) {
    var req = Math.max(1, Math.floor(Number(n) || 1));
    var L = LAB();
    var s = SD();
    if (!L || typeof L.getTracks !== 'function') {
      return { added: 0, total: currentCount(), maxTracks: MAX_TRACKS };
    }
    var list = L.getTracks();
    var audio = (typeof L.getAudioLayers === 'function' ? L.getAudioLayers() : []) || [];
    var current = list.length + audio.length;
    var room = Math.max(0, MAX_TRACKS - current);
    var toAdd = Math.min(req, room);

    if (toAdd <= 0) {
      if (s && typeof s.toast === 'function') {
        s.toast('Spark Professional is at the full ' + MAX_TRACKS + ' / ' + MAX_TRACKS + ' track layers.');
      }
      updateCounters();
      return { added: 0, total: current, maxTracks: MAX_TRACKS };
    }

    for (var i = 0; i < toAdd; i++) {
      var idx = list.length;
      list.push(makeTrackObject(idx));
    }

    // Single batched render & save (avoids O(N^2) DOM thrashing)
    try { if (typeof L.saveProj === 'function') L.saveProj(); } catch (e) {}
    try { if (typeof L.renderTracks === 'function') L.renderTracks(); } catch (e) {}
    try { if (s && typeof s.renderArrange === 'function') s.renderArrange(); } catch (e) {}
    try { if (s && typeof s.renderMixer === 'function') s.renderMixer(); } catch (e) {}
    updateCounters();

    var total = currentCount();
    if (s && typeof s.toast === 'function') {
      s.toast('Added ' + toAdd + ' track' + (toAdd === 1 ? '' : 's') + ' (' + total + ' / ' + MAX_TRACKS + ').');
    }
    return { added: toAdd, total: total, maxTracks: MAX_TRACKS };
  }

  /* Compact "+ Multi" popover beside "+ Add Track" (desktop) */
  function installMultiButton() {
    var addBtn = $('sdAddTrack');
    if (!addBtn || $('s100MultiBtn')) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 's100MultiBtn';
    btn.title = 'Add multiple tracks (up to 100 track layers)';
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = '+ Multi ▾';
    addBtn.insertAdjacentElement('afterend', btn);

    var pop = document.createElement('div');
    pop.id = 's100MultiPop';
    pop.setAttribute('role', 'menu');
    pop.innerHTML =
      '<div class="s100-pop-hd">Add Track Layers (Max 100)</div>' +
      '<button type="button" data-add="1"><span>+ 1 Track</span><small>Quick layer</small></button>' +
      '<button type="button" data-add="5"><span>+ 5 Tracks</span><small>Section</small></button>' +
      '<button type="button" data-add="10"><span>+ 10 Tracks</span><small>Ensemble</small></button>' +
      '<button type="button" data-add="25"><span>+ 25 Tracks</span><small>Orchestra</small></button>' +
      '<button type="button" data-add="100"><span>Fill to 100 Tracks</span><small>Max 100</small></button>';
    document.body.appendChild(pop);

    function closePop() {
      pop.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = !pop.classList.contains('open');
      if (!open) { closePop(); return; }
      var r = btn.getBoundingClientRect();
      var left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - 196));
      var top = Math.min(r.bottom + 6, window.innerHeight - 230);
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      pop.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    });

    pop.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-add]');
      if (!b) return;
      var n = parseInt(b.getAttribute('data-add'), 10) || 1;
      closePop();
      addTracks(n);
    });

    document.addEventListener('click', function (e) {
      if (!pop.classList.contains('open')) return;
      if (e.target === btn || pop.contains(e.target)) return;
      closePop();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && pop.classList.contains('open')) closePop();
    });
  }

  function boot() {
    injectStyles();
    var ok = patchDeepSpace();
    installMultiButton();
    updateCounters();
    return ok;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  // Retry briefly in case Deep Space shell mounts asynchronously
  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    var ok = boot();
    if ((ok && $('s100MultiBtn')) || tries > 30) clearInterval(timer);
  }, 150);

  window.spark100TracksV1 = {
    version: '1.0.0',
    maxTracks: MAX_TRACKS,
    palette: PALETTE,
    count: currentCount,
    addTracks: addTracks,
    refresh: function () {
      var s = SD();
      try { if (s && typeof s.renderArrange === 'function') s.renderArrange(); } catch (e) {}
      try { if (s && typeof s.renderMixer === 'function') s.renderMixer(); } catch (e) {}
      updateCounters();
    }
  };
})();
