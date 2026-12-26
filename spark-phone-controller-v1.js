/* =============================================================================
   SPARK SMARTPHONE INSTRUMENT CONTROLLER v1.0.0 · Dec 25, 2026
   - Desktop Host Pairing Window (#sctlModal, closable ✕ / Escape)
     * 6-digit Pair Code + locally rendered ISO/IEC 18004 QR Code (<canvas>, zero external APIs)
     * WebRTC DataChannel (ordered:false, maxRetransmits:0) via Firebase Cloud Firestore
       signaling (users/{uid}/controllerRooms/{roomId}, strict per-UID rules)
     * Instant same-origin BroadcastChannel local link + Manual Offer/Answer SDP fallback
     * Hardware USB / Bluetooth MIDI device monitor (navigator.requestMIDIAccess)
     * Live connection status, latency ping, activity log, Disconnect + panic note-off
   - Dedicated Smartphone Controller Mode UI (#sctlOverlay, touch-first 390x844)
     * Auto-opens on ?controller=<code> or via Controller Mode button
     * 4 surfaces: Keys (Oct-/+, Sustain, Velocity), 16 Drum Pads, 8 Diatonic Chord Pads
       synced to Desktop Key & Scale, XY FX Pad (Filter Cutoff & Resonance) + Remote Transport
   - Zero tracking, >= 44px touch targets, user-select: none, prefers-reduced-motion.
   ============================================================================= */
(function () {
  'use strict';
  if (window.sparkPhoneControllerV1) return;

  var FB_KEY = 'AIzaSyBnchkq3cqneDmfQySIbAkTwOjYgs7Wqoo';
  var FB_PROJECT = 'spark-trevor-galactic';
  var SESSION_KEY = 'spark-firebase-auth-session-v1';
  var SECURE_TOKEN_URL = 'https://securetoken.googleapis.com/v1/token?key=' + FB_KEY;
  var FS_BASE = 'https://firestore.googleapis.com/v1/projects/' + FB_PROJECT + '/databases/(default)/documents';
  var BC_NAME = 'spark-phone-controller-v1';

  var KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    harmonicMinor: [0, 2, 3, 5, 7, 8, 11]
  };
  var DRUM_PADS = [
    { piece: 'kick',    label: 'Kick',       short: 'KCK', color: '#f59e0b' },
    { piece: 'snare',   label: 'Snare',      short: 'SNR', color: '#ec4899' },
    { piece: 'hat',     label: 'Closed Hat', short: 'CHH', color: '#22d3ee' },
    { piece: 'ohat',    label: 'Open Hat',   short: 'OHH', color: '#38bdf8' },
    { piece: 'clap',    label: 'Clap',       short: 'CLP', color: '#f43f5e' },
    { piece: 'tom',     label: 'Tom',        short: 'TOM', color: '#a855f7' },
    { piece: 'rim',     label: 'Rim',        short: 'RIM', color: '#fbbf24' },
    { piece: 'sub808',  label: '808 Sub',    short: '808', color: '#f97316' },
    { piece: 'shaker',  label: 'Shaker',     short: 'SHK', color: '#2dd4bf' },
    { piece: 'cowbell', label: 'Cowbell',    short: 'CWB', color: '#eab308' },
    { piece: 'conga',   label: 'Conga',      short: 'CNG', color: '#fb7185' },
    { piece: 'crash',   label: 'Crash',      short: 'CRS', color: '#60a5fa' },
    { piece: 'ride',    label: 'Ride',       short: 'RDE', color: '#818cf8' },
    { piece: 'timpani', label: 'Timpani',    short: 'TMP', color: '#c084fc' },
    { piece: 'zap',     label: 'Zap FX',     short: 'ZAP', color: '#34d399' },
    { piece: 'kick',    label: 'Punch Kick', short: 'PKK', color: '#fb923c', accent: 1.0 }
  ];

  function $(id) { return document.getElementById(id); }
  function lab() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function MFX() { return window.sparkMixerFxRackV1 || null; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function isNarrow() { return window.matchMedia && window.matchMedia('(max-width: 900px)').matches; }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (k === 'class') n.className = attrs[k];
        else if (attrs[k] != null) n.setAttribute(k, String(attrs[k]));
      }
    }
    if (text != null) n.textContent = String(text);
    return n;
  }

  function noteName(midi) {
    var n = ((midi % 12) + 12) % 12;
    var oct = Math.floor(midi / 12) - 1;
    return KEYS[n] + oct;
  }

  function genCode() {
    var n = 0;
    if (window.crypto && window.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      window.crypto.getRandomValues(a);
      n = 100000 + (a[0] % 900000);
    } else {
      n = Math.floor(100000 + Math.random() * 900000);
    }
    return String(n);
  }

  function formatCode(c) {
    var s = String(c || '').replace(/\D/g, '').slice(0, 6);
    return s.length === 6 ? (s.slice(0, 3) + ' ' + s.slice(3)) : s;
  }

  function controllerUrlFor(code) {
    var base = 'https://spark.trevorgalactic.com/';
    try {
      if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
        base = location.origin + location.pathname;
      }
    } catch (e) {}
    return base + '?controller=' + encodeURIComponent(code);
  }

  function getUrlControllerCode() {
    try {
      var sp = new URLSearchParams(location.search);
      if (sp.has('controller')) return String(sp.get('controller') || '').replace(/\D/g, '').slice(0, 6) || 'OPEN';
      if (location.hash && location.hash.indexOf('controller=') !== -1) {
        var m = location.hash.match(/controller=(\d{0,6})/);
        if (m) return m[1] || 'OPEN';
      }
    } catch (e) {}
    return null;
  }

  /* =========================================================================
     ISO/IEC 18004 QR CODE ENCODER (Version 4-L, 33x33, Byte mode, up to 78 bytes)
     100% local, zero network requests, crisp scannable output on <canvas>
     ========================================================================= */
  var QR_GF_EXP = new Uint8Array(512);
  var QR_GF_LOG = new Uint8Array(256);
  (function initGf() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      QR_GF_EXP[i] = x;
      QR_GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) QR_GF_EXP[j] = QR_GF_EXP[j - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
  }

  function rsGenerator(ecCount) {
    var g = [1];
    for (var i = 0; i < ecCount; i++) {
      var next = new Array(g.length + 1).fill(0);
      var f = QR_GF_EXP[i];
      for (var j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= gfMul(g[j], f);
      }
      g = next;
    }
    return g;
  }

  function rsCompute(data, ecCount) {
    var gen = rsGenerator(ecCount);
    var res = new Uint8Array(ecCount);
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      for (var j = 0; j < ecCount - 1; j++) res[j] = res[j + 1];
      res[ecCount - 1] = 0;
      if (factor !== 0) {
        for (var k = 0; k < ecCount; k++) res[k] ^= gfMul(gen[k + 1], factor);
      }
    }
    return res;
  }

  function encodeQrV4L(text) {
    // Version 4-L: 33x33, 80 data codewords, 20 EC codewords (1 block), byte capacity 78
    var bytes = [];
    for (var i = 0; i < text.length && bytes.length < 78; i++) {
      var ch = text.charCodeAt(i);
      bytes.push(ch & 0xff);
    }
    var bits = [];
    function pushBits(val, len) {
      for (var b = len - 1; b >= 0; b--) bits.push((val >>> b) & 1);
    }
    pushBits(0x4, 4); // Byte mode
    pushBits(bytes.length, 8);
    for (var bi = 0; bi < bytes.length; bi++) pushBits(bytes[bi], 8);
    var totalDataBits = 80 * 8;
    var term = Math.min(4, totalDataBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);
    var data = new Uint8Array(80);
    var di = 0;
    for (var p = 0; p < bits.length; p += 8) {
      var v = 0;
      for (var k = 0; k < 8; k++) v = (v << 1) | bits[p + k];
      data[di++] = v;
    }
    var padToggle = 0;
    while (di < 80) {
      data[di++] = padToggle ? 0x11 : 0xec;
      padToggle ^= 1;
    }
    var ec = rsCompute(data, 20);
    var codewords = new Uint8Array(100);
    codewords.set(data, 0);
    codewords.set(ec, 80);

    var N = 33;
    var mod = [];
    var isFunc = [];
    for (var r = 0; r < N; r++) {
      mod.push(new Uint8Array(N));
      isFunc.push(new Uint8Array(N));
    }
    function setFunc(rr, cc, dark) {
      if (rr < 0 || cc < 0 || rr >= N || cc >= N) return;
      mod[rr][cc] = dark ? 1 : 0;
      isFunc[rr][cc] = 1;
    }
    function placeFinder(r0, c0) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var rr = r0 + dr, cc = c0 + dc;
          if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
          var inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          var dark = inOuter && (
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
          );
          setFunc(rr, cc, dark);
        }
      }
    }
    placeFinder(0, 0);
    placeFinder(0, N - 7);
    placeFinder(N - 7, 0);

    // Alignment pattern at (26, 26) for Version 4
    for (var ar = -2; ar <= 2; ar++) {
      for (var ac = -2; ac <= 2; ac++) {
        var adark = Math.max(Math.abs(ar), Math.abs(ac)) !== 1;
        setFunc(26 + ar, 26 + ac, adark);
      }
    }
    // Timing patterns
    for (var t = 8; t < N - 8; t++) {
      setFunc(6, t, t % 2 === 0);
      setFunc(t, 6, t % 2 === 0);
    }
    // Reserve format info strips + dark module (4*4 + 9 = 25, 8)
    for (var f = 0; f < 9; f++) {
      if (f !== 6) { setFunc(8, f, false); setFunc(f, 8, false); }
    }
    for (var f2 = 0; f2 < 8; f2++) {
      setFunc(8, N - 1 - f2, false);
      setFunc(N - 1 - f2, 8, false);
    }
    setFunc(N - 8, 8, true);

    // Place data bits (mask 0: (r + c) % 2 === 0)
    var bitIdx = 0;
    var totalBits = codewords.length * 8;
    var dir = -1;
    for (var col = N - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (var step = 0; step < N; step++) {
        var row = dir === -1 ? (N - 1 - step) : step;
        for (var dx = 0; dx < 2; dx++) {
          var cc2 = col - dx;
          if (isFunc[row][cc2]) continue;
          var bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          var masked = ((row + cc2) % 2 === 0) ? (bit ^ 1) : bit;
          mod[row][cc2] = masked;
        }
      }
      dir = -dir;
    }

    // Format info for EC Level L (01) + Mask 0 (000) -> 0x77C4 (15 bits MSB first)
    var fmt = 0x77c4;
    for (var fb = 0; fb < 15; fb++) {
      var fbit = (fmt >>> (14 - fb)) & 1;
      // Strip 1 (around top-left)
      if (fb < 6) mod[8][fb] = fbit;
      else if (fb === 6) mod[8][7] = fbit;
      else if (fb === 7) mod[8][8] = fbit;
      else if (fb === 8) mod[7][8] = fbit;
      else mod[14 - fb][8] = fbit;
      // Strip 2 (bottom-left vertical & top-right horizontal)
      if (fb < 7) mod[N - 1 - fb][8] = fbit;
      else mod[8][N - 15 + fb] = fbit;
    }

    return { size: N, modules: mod };
  }

  function renderQrToCanvas(canvas, text) {
    if (!canvas) return false;
    var qr = encodeQrV4L(text);
    var quiet = 4;
    var total = qr.size + quiet * 2;
    var scale = 5;
    var px = total * scale;
    canvas.width = px;
    canvas.height = px;
    var ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = '#090c14';
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return true;
  }

  /* =========================================================================
     FIREBASE CLOUD FIRESTORE REST SIGNALING (users/{uid}/controllerRooms/{code})
     ========================================================================= */
  function readAuthSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return (s && s.idToken && s.refreshToken && s.localId) ? s : null;
    } catch (e) { return null; }
  }

  function getValidSession() {
    var s = readAuthSession();
    if (!s) return Promise.resolve(null);
    if (s.expiresAt && Date.now() < s.expiresAt - 60000) return Promise.resolve(s);
    return fetch(SECURE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken)
    }).then(function (res) {
      if (!res.ok) return s;
      return res.json().then(function (r) {
        var ns = {
          idToken: r.id_token || s.idToken,
          refreshToken: r.refresh_token || s.refreshToken,
          expiresAt: Date.now() + (parseInt(r.expires_in, 10) || 3600) * 1000,
          email: s.email || '',
          localId: r.user_id || s.localId
        };
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(ns)); } catch (e) {}
        return ns;
      });
    }).catch(function () { return s; });
  }

  function fsRoomUrl(uid, code) {
    return FS_BASE + '/users/' + encodeURIComponent(uid) + '/controllerRooms/' + encodeURIComponent('room_' + code);
  }

  function fsWriteRoom(code, fieldsObj) {
    return getValidSession().then(function (s) {
      if (!s) return { ok: false, reason: 'no-auth' };
      var fields = {};
      for (var k in fieldsObj) {
        if (fieldsObj[k] != null) fields[k] = { stringValue: String(fieldsObj[k]) };
      }
      fields.updatedAt = { integerValue: String(Date.now()) };
      var mask = Object.keys(fields).map(function (k) { return 'updateMask.fieldPaths=' + encodeURIComponent(k); }).join('&');
      return fetch(fsRoomUrl(s.localId, code) + '?' + mask, {
        method: 'PATCH',
        headers: {
          'Authorization': 'Bearer ' + s.idToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ fields: fields })
      }).then(function (res) {
        return { ok: res.ok, status: res.status };
      }).catch(function () { return { ok: false, reason: 'network' }; });
    });
  }

  function fsReadRoom(code) {
    return getValidSession().then(function (s) {
      if (!s) return null;
      return fetch(fsRoomUrl(s.localId, code), {
        method: 'GET',
        headers: { 'Authorization': 'Bearer ' + s.idToken }
      }).then(function (res) {
        if (!res.ok) return null;
        return res.json().then(function (doc) {
          var out = {};
          var f = (doc && doc.fields) || {};
          for (var k in f) {
            if (f[k].stringValue != null) out[k] = f[k].stringValue;
            else if (f[k].integerValue != null) out[k] = Number(f[k].integerValue);
          }
          return out;
        });
      }).catch(function () { return null; });
    });
  }

  /* =========================================================================
     SHARED STATE
     ========================================================================= */
  var state = {
    role: 'idle', // 'idle' | 'host' | 'controller'
    hostModalOpen: false,
    controllerOpen: false,
    code: genCode(),
    connected: false,
    transport: '', // 'WebRTC P2P' | 'Local Link' | ''
    peerName: '',
    latencyMs: null,
    lastActivity: 'No messages yet',
    activityLog: [],
    activeRemoteNotes: new Set(),
    // Controller UI state
    surface: 'keys', // 'keys' | 'drums' | 'chords' | 'xy'
    octave: 3,
    velocity: 108,
    sustain: false,
    sustainedNotes: new Set(),
    xyCutoff: 1800,
    xyQ: 2.2,
    hostInfo: {
      key: 0,
      scale: 'major',
      trackName: 'Lead',
      drumKit: 'Spark Kit',
      playing: false,
      recording: false
    },
    midiInputs: [],
    midiStatus: 'Not scanned'
  };

  var bc = null;
  var pc = null;
  var dc = null;
  var fsPollTimer = null;
  var pingTimer = null;
  var midiAccess = null;
  var myPeerId = 'peer_' + Math.random().toString(36).slice(2, 9);

  function ensureBc() {
    if (bc || typeof BroadcastChannel === 'undefined') return bc;
    try {
      bc = new BroadcastChannel(BC_NAME);
      bc.onmessage = function (ev) {
        onBcMessage(ev.data);
      };
    } catch (e) { bc = null; }
    return bc;
  }

  function postBc(msg) {
    var ch = ensureBc();
    if (!ch) return;
    try {
      msg._from = myPeerId;
      ch.postMessage(msg);
    } catch (e) {}
  }

  /* =========================================================================
     DESKTOP SPARK HOST ENGINE INTEGRATION
     ========================================================================= */
  function getActiveRow() {
    try {
      var sd = SD();
      if (sd && typeof sd.selectedRow === 'function') {
        var r = sd.selectedRow();
        if (r && r.tr) return r;
      }
      if (sd && typeof sd.rows === 'function') {
        var rs = sd.rows();
        if (rs && rs.length) return rs[0];
      }
    } catch (e) {}
    try {
      var L = lab();
      var ts = L && L.getTracks && L.getTracks();
      if (ts && ts.length) return { tr: ts[0], name: ts[0].name || 'Track 1', kind: 'jam', idx: 0 };
      var sd2 = SD(); var sg = sd2 && sd2.song && sd2.song();
      if (sg && sg.tracks && sg.tracks.length) return { tr: sg.tracks[0], name: sg.tracks[0].name || 'Track 1', kind: 'prod', idx: 0 };
    } catch (e2) {}
    return null;
  }

  function snapshotHostInfo() {
    var info = {
      key: 0,
      scale: 'major',
      trackName: 'Active Track',
      drumKit: 'Spark Kit',
      playing: false,
      recording: false
    };
    try {
      var L = lab();
      var P = L && L.getP && L.getP();
      if (P) {
        if (typeof P.key === 'number') info.key = P.key;
        if (P.scale) info.scale = String(P.scale);
      }
      if (L && typeof L.getDrumKit === 'function') info.drumKit = L.getDrumKit() || 'Spark Kit';
    } catch (e) {}
    try {
      var row = getActiveRow();
      if (row) {
        info.trackName = row.name || (row.tr && row.tr.name) || 'Active Track';
        if (row.tr && row.tr.drumKit) info.drumKit = row.tr.drumKit;
      }
    } catch (e2) {}
    return info;
  }

  function wakeAudio() {
    try {
      var L = lab();
      var ac = L && (typeof L.ac === 'function' ? L.ac() : L.ac);
      if (ac && ac.state === 'suspended' && ac.resume) ac.resume().catch(function () {});
    } catch (e) {}
  }

  function recordActivity(type, summary, detail) {
    var entry = { t: Date.now(), type: type, summary: summary, detail: detail || {} };
    state.lastActivity = summary;
    state.activityLog.push(entry);
    if (state.activityLog.length > 80) state.activityLog.shift();
    updateHostModalUi();
  }

  function hostNoteOn(midi, vel) {
    midi = clamp(Math.round(Number(midi) || 60), 21, 108);
    vel = clamp(Math.round(Number(vel) || 100), 1, 127);
    wakeAudio();
    state.activeRemoteNotes.add(midi);
    try {
      if (window.SparkKeys && typeof window.SparkKeys.noteOn === 'function') {
        window.SparkKeys.noteOn(midi, vel / 127);
      } else {
        var L = lab();
        if (L && typeof L.playTone === 'function') {
          var ac = typeof L.ac === 'function' ? L.ac() : L.ac;
          L.playTone(midi, ac ? ac.currentTime : 0, 0.4, vel / 127);
        }
      }
    } catch (e) {}
    recordActivity('noteOn', 'Note ' + noteName(midi) + ' · vel ' + vel, { midi: midi, vel: vel });
  }

  function hostNoteOff(midi) {
    midi = clamp(Math.round(Number(midi) || 60), 21, 108);
    state.activeRemoteNotes.delete(midi);
    try {
      if (window.SparkKeys && typeof window.SparkKeys.noteOff === 'function') {
        window.SparkKeys.noteOff(midi);
      }
    } catch (e) {}
    recordActivity('noteOff', 'Release ' + noteName(midi), { midi: midi });
  }

  function hostPanicNotes() {
    var notes = Array.from(state.activeRemoteNotes);
    state.activeRemoteNotes.clear();
    notes.forEach(function (m) {
      try {
        if (window.SparkKeys && typeof window.SparkKeys.noteOff === 'function') {
          window.SparkKeys.noteOff(m);
        }
      } catch (e) {}
    });
    if (notes.length) {
      recordActivity('panic', 'Released ' + notes.length + ' held note(s)', { count: notes.length });
    }
  }

  function hostDrumPad(piece, vel, label) {
    wakeAudio();
    var v = clamp((Number(vel) || 110) / 127, 0.1, 1.0);
    var p = String(piece || 'kick');
    try {
      var L = lab();
      var ac = L && (typeof L.ac === 'function' ? L.ac() : L.ac);
      if (L && typeof L.playDrum === 'function') {
        L.playDrum(p, ac ? ac.currentTime : 0, v);
      } else if (window.sparkDrumKitsV1 && typeof window.sparkDrumKitsV1.play === 'function' && ac) {
        var kit = (L && L.getDrumKit && L.getDrumKit()) || 'Spark Kit';
        window.sparkDrumKitsV1.play(kit, p, ac.currentTime, v, ac, ac.destination);
      }
    } catch (e) {}
    recordActivity('drumPad', 'Drum: ' + (label || p) + ' · vel ' + Math.round(v * 127), { piece: p, vel: Math.round(v * 127) });
  }

  function hostChordOn(notes, label) {
    if (!Array.isArray(notes) || !notes.length) return;
    wakeAudio();
    notes.forEach(function (m) {
      var mm = clamp(Math.round(Number(m) || 60), 21, 108);
      state.activeRemoteNotes.add(mm);
      try {
        if (window.SparkKeys && typeof window.SparkKeys.noteOn === 'function') {
          window.SparkKeys.noteOn(mm, 0.88);
        }
      } catch (e) {}
    });
    recordActivity('chordOn', 'Chord: ' + (label || notes.map(noteName).join('-')), { notes: notes.slice(), label: label || '' });
  }

  function hostChordOff(notes) {
    if (!Array.isArray(notes)) return;
    notes.forEach(function (m) {
      var mm = clamp(Math.round(Number(m) || 60), 21, 108);
      state.activeRemoteNotes.delete(mm);
      try {
        if (window.SparkKeys && typeof window.SparkKeys.noteOff === 'function') {
          window.SparkKeys.noteOff(mm);
        }
      } catch (e) {}
    });
    recordActivity('chordOff', 'Chord Release', { notes: notes.slice() });
  }

  function hostXyFx(cutoff, q) {
    var hz = Math.round(clamp(Number(cutoff) || 1800, 40, 18000));
    var qq = Math.round(clamp(Number(q) || 1.4, 0.5, 16) * 10) / 10;
    var row = getActiveRow();
    var mfx = MFX();
    if (row && row.tr && mfx && typeof mfx.setState === 'function') {
      try {
        mfx.setState(row.tr, { filter: { on: true, cutoff: hz, q: qq } });
      } catch (e) {}
    }
    recordActivity('xyFx', 'XY Filter: ' + hz + ' Hz · Q ' + qq.toFixed(1), { cutoff: hz, q: qq });
  }

  function hostTransport(action) {
    var act = String(action || '');
    wakeAudio();
    var sd = SD();
    try {
      if (act === 'play') {
        if (sd && typeof sd.play === 'function') sd.play();
        else if ($('sdPlay')) $('sdPlay').click();
      } else if (act === 'stop') {
        if (sd && typeof sd.stop === 'function') sd.stop();
        else if ($('sdStop')) $('sdStop').click();
        hostPanicNotes();
      } else if (act === 'record') {
        if (sd && typeof sd.record === 'function') sd.record();
        else if ($('sdRec')) $('sdRec').click();
      } else if (act === 'undo') {
        if (sd && typeof sd.undoEdit === 'function') sd.undoEdit();
        else if ($('sdUndo')) $('sdUndo').click();
      }
    } catch (e) {}
    recordActivity('transport', 'Transport: ' + act.toUpperCase(), { action: act });
    sendToPeer({ type: 'host-state', info: snapshotHostInfo() });
  }

  function handleIncomingControllerMsg(msg) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.type) {
      case 'noteOn': hostNoteOn(msg.midi, msg.vel); break;
      case 'noteOff': hostNoteOff(msg.midi); break;
      case 'drumPad': hostDrumPad(msg.piece, msg.vel, msg.label); break;
      case 'chordOn': hostChordOn(msg.notes, msg.label); break;
      case 'chordOff': hostChordOff(msg.notes); break;
      case 'xyFx': hostXyFx(msg.cutoff, msg.q); break;
      case 'transport': hostTransport(msg.action); break;
      case 'panic': hostPanicNotes(); break;
      case 'ping':
        sendToPeer({ type: 'pong', ts: msg.ts });
        break;
      case 'pong':
        if (typeof msg.ts === 'number') {
          state.latencyMs = Math.max(1, Math.round(Date.now() - msg.ts));
          updateHostModalUi();
          updateControllerStatusUi();
        }
        break;
      case 'bye':
        hostPanicNotes();
        state.connected = false;
        state.transport = '';
        state.peerName = '';
        state.latencyMs = null;
        recordActivity('disconnect', 'Phone disconnected cleanly', {});
        updateHostModalUi();
        break;
    }
  }

  /* =========================================================================
     PEER TRANSPORT: WebRTC DataChannel + BroadcastChannel Local Link
     ========================================================================= */
  function sendToPeer(msg) {
    if (dc && dc.readyState === 'open') {
      try { dc.send(JSON.stringify(msg)); return true; } catch (e) {}
    }
    if (state.connected && state.transport === 'Local Link') {
      postBc({ type: 'ctl-msg', code: state.code, payload: msg });
      return true;
    }
    return false;
  }

  function stopPing() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
  }

  function startPing() {
    stopPing();
    pingTimer = setInterval(function () {
      if (!state.connected) return;
      sendToPeer({ type: 'ping', ts: Date.now() });
    }, 2500);
  }

  function cleanupWebRtc() {
    if (fsPollTimer) { clearInterval(fsPollTimer); fsPollTimer = null; }
    stopPing();
    try { if (dc) dc.close(); } catch (e) {}
    try { if (pc) pc.close(); } catch (e2) {}
    dc = null;
    pc = null;
  }

  function waitIceComplete(peerConn, timeoutMs) {
    return new Promise(function (resolve) {
      if (peerConn.iceGatheringState === 'complete') return resolve();
      var done = false;
      function fin() {
        if (done) return;
        done = true;
        peerConn.removeEventListener('icegatheringstatechange', onChg);
        resolve();
      }
      function onChg() {
        if (peerConn.iceGatheringState === 'complete') fin();
      }
      peerConn.addEventListener('icegatheringstatechange', onChg);
      setTimeout(fin, timeoutMs || 2200);
    });
  }

  function startHostSession(newCode) {
    cleanupWebRtc();
    hostPanicNotes();
    state.role = 'host';
    if (newCode) state.code = newCode;
    state.connected = false;
    state.transport = '';
    state.peerName = '';
    state.latencyMs = null;
    ensureBc();
    updateHostModalUi();

    // Start WebRTC host offer (for Firestore cloud signaling + Manual copy-paste)
    if (typeof RTCPeerConnection !== 'undefined') {
      try {
        pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
        });
        dc = pc.createDataChannel('spark-ctl', { ordered: false, maxRetransmits: 0 });
        wireHostDataChannel(dc);
        pc.createOffer().then(function (offer) {
          return pc.setLocalDescription(offer);
        }).then(function () {
          return waitIceComplete(pc, 1800);
        }).then(function () {
          if (!pc || !pc.localDescription) return;
          var offerStr = JSON.stringify(pc.localDescription);
          var offerEl = $('sctlOfferOut');
          if (offerEl) offerEl.value = offerStr;
          fsWriteRoom(state.code, {
            code: state.code,
            offerSdp: offerStr,
            answerSdp: '',
            status: 'waiting'
          });
          startHostFsPoll();
        }).catch(function () {});
      } catch (e) {}
    }
  }

  function wireHostDataChannel(channel) {
    channel.onopen = function () {
      state.connected = true;
      state.transport = 'WebRTC P2P';
      if (!state.peerName) state.peerName = 'Smartphone';
      if (fsPollTimer) { clearInterval(fsPollTimer); fsPollTimer = null; }
      sendToPeer({ type: 'host-state', info: snapshotHostInfo() });
      startPing();
      recordActivity('connect', 'Phone connected via WebRTC P2P', {});
      updateHostModalUi();
    };
    channel.onclose = function () {
      hostPanicNotes();
      if (state.transport === 'WebRTC P2P') {
        state.connected = false;
        state.transport = '';
        state.latencyMs = null;
        stopPing();
        updateHostModalUi();
      }
    };
    channel.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data);
        if (msg.type === 'hello' && msg.device) {
          state.peerName = String(msg.device);
          sendToPeer({ type: 'host-state', info: snapshotHostInfo() });
          updateHostModalUi();
        } else {
          handleIncomingControllerMsg(msg);
        }
      } catch (e) {}
    };
  }

  function startHostFsPoll() {
    if (fsPollTimer) clearInterval(fsPollTimer);
    fsPollTimer = setInterval(function () {
      if (state.connected || state.role !== 'host' || !pc) {
        clearInterval(fsPollTimer);
        fsPollTimer = null;
        return;
      }
      fsReadRoom(state.code).then(function (doc) {
        if (!doc || !doc.answerSdp || !pc || pc.signalingState === 'stable') return;
        try {
          var ans = JSON.parse(doc.answerSdp);
          if (doc.device) state.peerName = doc.device;
          pc.setRemoteDescription(ans).catch(function () {});
        } catch (e) {}
      });
    }, 1500);
  }

  function disconnectHost() {
    if (state.connected) {
      sendToPeer({ type: 'host-bye' });
    }
    hostPanicNotes();
    cleanupWebRtc();
    state.connected = false;
    state.transport = '';
    state.peerName = '';
    state.latencyMs = null;
    recordActivity('disconnect', 'Disconnected phone controller', {});
    updateHostModalUi();
  }

  /* =========================================================================
     CONTROLLER-SIDE CONNECT (Local BroadcastChannel + Firestore WebRTC)
     ========================================================================= */
  function detectPhoneName() {
    var ua = navigator.userAgent || '';
    if (/iPhone/i.test(ua)) return 'iPhone';
    if (/iPad/i.test(ua)) return 'iPad';
    if (/Android/i.test(ua)) return 'Android Phone';
    return 'Mobile Controller';
  }

  function connectControllerToCode(codeInput) {
    var clean = String(codeInput || '').replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setControllerStatus('Enter a 6-digit pair code', false);
      return;
    }
    cleanupWebRtc();
    state.role = 'controller';
    state.code = clean;
    state.connected = false;
    state.transport = '';
    state.latencyMs = null;
    ensureBc();
    setControllerStatus('Pairing with ' + formatCode(clean) + '…', false);

    // 1. Try instant local BroadcastChannel handshake first
    postBc({ type: 'pair-hello', code: clean, device: detectPhoneName(), ts: Date.now() });

    // 2. Simultaneously check Cloud Firestore signaling room (for real cross-device Wi-Fi/Hotspot WebRTC!)
    setTimeout(function () {
      if (state.connected) return;
      fsReadRoom(clean).then(function (doc) {
        if (state.connected) return;
        if (!doc || !doc.offerSdp) {
          if (!state.connected) {
            setControllerStatus('Waiting for Desktop Spark (' + formatCode(clean) + ')…', false);
          }
          return;
        }
        try {
          var offer = JSON.parse(doc.offerSdp);
          pc = new RTCPeerConnection({
            iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
          });
          pc.ondatachannel = function (ev) {
            dc = ev.channel;
            wireControllerDataChannel(dc);
          };
          pc.setRemoteDescription(offer).then(function () {
            return pc.createAnswer();
          }).then(function (ans) {
            return pc.setLocalDescription(ans);
          }).then(function () {
            return waitIceComplete(pc, 1800);
          }).then(function () {
            if (!pc || !pc.localDescription) return;
            return fsWriteRoom(clean, {
              answerSdp: JSON.stringify(pc.localDescription),
              device: detectPhoneName(),
              status: 'answered'
            });
          }).catch(function () {});
        } catch (e) {}
      });
    }, 280);
  }

  function wireControllerDataChannel(channel) {
    channel.onopen = function () {
      state.connected = true;
      state.transport = 'WebRTC P2P';
      sendToPeer({ type: 'hello', device: detectPhoneName() });
      startPing();
      updateControllerStatusUi();
    };
    channel.onclose = function () {
      state.connected = false;
      state.transport = '';
      state.latencyMs = null;
      stopPing();
      updateControllerStatusUi();
    };
    channel.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data);
        handleIncomingHostMsg(msg);
      } catch (e) {}
    };
  }

  function handleIncomingHostMsg(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'host-state' && msg.info) {
      state.hostInfo = Object.assign(state.hostInfo, msg.info);
      renderChordPads();
      updateControllerStatusUi();
    } else if (msg.type === 'ping') {
      sendToPeer({ type: 'pong', ts: msg.ts });
    } else if (msg.type === 'pong' && typeof msg.ts === 'number') {
      state.latencyMs = Math.max(1, Math.round(Date.now() - msg.ts));
      updateControllerStatusUi();
    } else if (msg.type === 'host-bye') {
      state.connected = false;
      state.transport = '';
      state.latencyMs = null;
      stopPing();
      updateControllerStatusUi();
    }
  }

  function onBcMessage(data) {
    if (!data || data._from === myPeerId) return;
    if (state.role === 'host' && data.type === 'pair-hello' && data.code === state.code) {
      state.connected = true;
      state.transport = 'Local Link';
      state.peerName = data.device || 'Smartphone';
      state.latencyMs = Math.max(1, Math.round(Date.now() - (data.ts || Date.now())));
      postBc({ type: 'pair-ack', code: state.code, info: snapshotHostInfo(), ts: data.ts });
      startPing();
      recordActivity('connect', state.peerName + ' paired (Local Link)', {});
      updateHostModalUi();
      return;
    }
    if (state.role === 'controller' && data.type === 'pair-ack' && data.code === state.code) {
      state.connected = true;
      state.transport = 'Local Link';
      state.latencyMs = Math.max(1, Math.round(Date.now() - (data.ts || Date.now())));
      if (data.info) state.hostInfo = Object.assign(state.hostInfo, data.info);
      renderChordPads();
      startPing();
      updateControllerStatusUi();
      return;
    }
    if (data.type === 'ctl-msg' && data.code === state.code && data.payload) {
      if (state.role === 'host') handleIncomingControllerMsg(data.payload);
      else if (state.role === 'controller') handleIncomingHostMsg(data.payload);
    }
  }

  /* =========================================================================
     HARDWARE USB / BLUETOOTH MIDI MONITOR (navigator.requestMIDIAccess)
     ========================================================================= */
  function scanMidiDevices() {
    if (typeof navigator.requestMIDIAccess !== 'function') {
      state.midiStatus = 'Web MIDI unavailable in this browser (use Wireless QR pairing)';
      state.midiInputs = [];
      updateMidiUi();
      return Promise.resolve([]);
    }
    state.midiStatus = 'Scanning USB & Bluetooth MIDI…';
    updateMidiUi();
    return navigator.requestMIDIAccess({ sysex: false }).then(function (acc) {
      midiAccess = acc;
      acc.onstatechange = refreshMidiList;
      return refreshMidiList();
    }).catch(function () {
      state.midiStatus = 'MIDI permission blocked or unavailable';
      state.midiInputs = [];
      updateMidiUi();
      return [];
    });
  }

  function refreshMidiList() {
    if (!midiAccess) return [];
    var list = [];
    var hwActive = !!(window.sparkHardwareIOV1 && window.sparkHardwareIOV1.midiConnected);
    midiAccess.inputs.forEach(function (inp) {
      list.push({
        id: inp.id,
        name: inp.name || 'MIDI Input',
        manufacturer: inp.manufacturer || '',
        state: inp.state || 'connected'
      });
      if (!inp.__sctlBound && !hwActive) {
        inp.__sctlBound = true;
        inp.onmidimessage = function (ev) {
          var d = ev.data;
          if (!d || d.length < 2) return;
          var st = d[0] & 0xf0;
          var n = d[1];
          var v = d.length > 2 ? d[2] : 0;
          if (st === 0x90 && v > 0) hostNoteOn(n, v);
          else if (st === 0x80 || (st === 0x90 && v === 0)) hostNoteOff(n);
          else if (st === 0xb0 && n === 74) {
            var hz = Math.round(80 * Math.pow(200, v / 127));
            hostXyFx(hz, state.xyQ);
          }
        };
      }
    });
    state.midiInputs = list;
    state.midiStatus = list.length
      ? (list.length + ' MIDI input' + (list.length > 1 ? 's' : '') + ' ready')
      : 'No USB/Bluetooth MIDI inputs detected';
    updateMidiUi();
    return list;
  }

  /* =========================================================================
     DIATONIC CHORD BUILDER (Synced to Desktop Key & Scale)
     ========================================================================= */
  function getDiatonicChords(keyIdx, scaleName) {
    var root = ((parseInt(keyIdx, 10) || 0) % 12 + 12) % 12;
    var sc = SCALES[scaleName] || SCALES.major;
    var romansMaj = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'I add9'];
    var romansMin = ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII', 'i add9'];
    var romans = (scaleName === 'minor' || scaleName === 'harmonicMinor' || scaleName === 'dorian' || scaleName === 'phrygian') ? romansMin : romansMaj;
    var out = [];
    for (var deg = 0; deg < 7; deg++) {
      var n0 = 48 + root + sc[deg];
      var n1 = 48 + root + sc[(deg + 2) % 7] + (deg + 2 >= 7 ? 12 : 0);
      var n2 = 48 + root + sc[(deg + 4) % 7] + (deg + 4 >= 7 ? 12 : 0);
      var third = n1 - n0;
      var fifth = n2 - n0;
      var qual = (third === 3 && fifth === 6) ? 'dim' : (third === 3 ? 'm' : '');
      var name = KEYS[(root + sc[deg]) % 12] + qual;
      out.push({ roman: romans[deg], name: name, notes: [n0, n1, n2] });
    }
    // 8th pad: Tonic add9
    var t0 = 48 + root + sc[0];
    var t1 = 48 + root + sc[2];
    var t2 = 48 + root + sc[4];
    var t3 = 48 + root + sc[1] + 12;
    out.push({ roman: romans[7], name: KEYS[root] + (scaleName === 'minor' ? 'm9' : 'add9'), notes: [t0, t1, t2, t3] });
    return out;
  }

  /* =========================================================================
     STYLES (Deep-Space Obsidian + Gold + Cyan, >= 44px, user-select: none)
     ========================================================================= */
  function injectStyles() {
    if ($('sctlStyles')) return;
    var css = [
      '/* Spark Smartphone Controller v1.0.0 */',
      '#sctlDeskBtn,#sctlPhoneBtn,#sctlPlayBtn{',
      '  display:inline-flex;align-items:center;justify-content:center;gap:6px;',
      '  min-height:44px;min-width:44px;padding:0 12px;border-radius:10px;',
      '  border:1px solid rgba(34,211,238,.45);background:linear-gradient(180deg,rgba(14,24,42,.92),rgba(8,14,26,.96));',
      '  color:#c8f4ff;font:600 12.5px/1 system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap;',
      '  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;flex:none;',
      '}',
      '#sctlDeskBtn:hover,#sctlPhoneBtn:hover,#sctlPlayBtn:hover{border-color:#22d3ee;color:#fff;box-shadow:0 0 12px rgba(34,211,238,.25)}',
      '#sctlDeskBtn.sctl-connected,#sctlPhoneBtn.sctl-connected{border-color:#34d399;color:#a7f3d0;background:linear-gradient(180deg,rgba(10,38,34,.94),rgba(7,22,22,.96))}',

      /* Desktop Pairing Modal */
      '#sctlBackdrop{',
      '  position:fixed;inset:0;z-index:2147483645;background:rgba(4,7,14,.78);backdrop-filter:blur(8px);',
      '  display:none;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;',
      '  user-select:none;-webkit-user-select:none;',
      '}',
      '#sctlBackdrop.open{display:flex}',
      '#sctlModal{',
      '  width:min(760px,100%);max-height:min(90vh,760px);overflow-y:auto;overflow-x:hidden;box-sizing:border-box;',
      '  background:linear-gradient(180deg,#0d1322 0%,#080c16 100%);',
      '  border:1px solid rgba(201,162,39,.45);border-radius:16px;',
      '  box-shadow:0 24px 70px rgba(0,0,0,.72),0 0 0 1px rgba(34,211,238,.12);',
      '  color:#e6eef9;font-family:system-ui,-apple-system,Segoe UI,sans-serif;',
      '}',
      '#sctlModal *{box-sizing:border-box}',
      '.sctl-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.09)}',
      '.sctl-title-wrap{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0}',
      '.sctl-title{margin:0;font-size:17px;font-weight:700;color:#f8e29b;letter-spacing:.01em}',
      '.sctl-badge{display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.06);color:#cbd5e1}',
      '.sctl-badge.ok{border-color:rgba(52,211,153,.55);background:rgba(16,185,129,.16);color:#6ee7b7}',
      '.sctl-dot{width:8px;height:8px;border-radius:50%;background:#f59e0b}',
      '.sctl-badge.ok .sctl-dot{background:#34d399;box-shadow:0 0 8px #34d399}',
      '.sctl-close{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e2e8f0;font-size:18px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}',
      '.sctl-close:hover{border-color:#f87171;color:#fff;background:rgba(239,68,68,.2)}',
      '.sctl-body{display:grid;grid-template-columns:250px 1fr;gap:18px;padding:18px}',
      '@media(max-width:680px){.sctl-body{grid-template-columns:1fr}}',
      '.sctl-qr-card{display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)}',
      '#sctlQrCanvas{width:205px;height:205px;border-radius:10px;background:#f8f5ec;image-rendering:pixelated;display:block;border:2px solid rgba(201,162,39,.55)}',
      '.sctl-code-lbl{font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#94a3b8}',
      '#sctlPairCode{font-size:28px;font-weight:800;letter-spacing:.14em;color:#7deefc;font-variant-numeric:tabular-nums;text-shadow:0 0 14px rgba(34,211,238,.35)}',
      '.sctl-url-cap{font-size:11px;color:#94a3b8;word-break:break-all;text-align:center;max-width:220px}',
      '.sctl-btn-row{display:flex;gap:8px;width:100%;flex-wrap:wrap}',
      '.sctl-btn{min-height:44px;min-width:44px;padding:0 13px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e2e8f0;font:600 13px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:1;user-select:none}',
      '.sctl-btn:hover{border-color:#22d3ee;color:#fff}',
      '.sctl-btn.primary{border-color:rgba(201,162,39,.65);background:linear-gradient(180deg,rgba(201,162,39,.28),rgba(140,108,20,.25));color:#fde68a}',
      '.sctl-btn.danger{border-color:rgba(248,113,113,.5);background:rgba(239,68,68,.16);color:#fecaca}',
      '.sctl-col{display:flex;flex-direction:column;gap:12px;min-width:0}',
      '.sctl-panel{padding:13px 14px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.09)}',
      '.sctl-panel h4{margin:0 0 8px;font-size:12.5px;text-transform:uppercase;letter-spacing:.09em;color:#f2d479}',
      '.sctl-kv{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.05)}',
      '.sctl-kv:last-child{border-bottom:0}',
      '.sctl-kv span:first-child{color:#94a3b8}',
      '.sctl-kv strong{color:#e2e8f0;font-weight:600;text-align:right}',
      '.sctl-activity{margin-top:8px;padding:9px 11px;border-radius:9px;background:rgba(6,10,20,.8);border:1px solid rgba(34,211,238,.25);font:600 12.5px/1.3 ui-monospace,SFMono-Regular,monospace;color:#7deefc;min-height:36px;display:flex;align-items:center}',
      '.sctl-midi-list{display:flex;flex-direction:column;gap:6px;margin:6px 0 8px}',
      '.sctl-midi-item{display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,.04);font-size:12.5px}',
      '.sctl-hint{font-size:12px;color:#94a3b8;line-height:1.4;margin:4px 0 0}',
      '.sctl-details{border-radius:10px;border:1px solid rgba(255,255,255,.08);padding:8px 12px;background:rgba(255,255,255,.02)}',
      '.sctl-details summary{cursor:pointer;font-size:12.5px;font-weight:600;color:#cbd5e1;min-height:32px;display:flex;align-items:center}',
      '.sctl-sdp{width:100%;min-height:54px;margin:6px 0;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:#050810;color:#cbd5e1;font:11px/1.3 ui-monospace,monospace;user-select:text}',

      /* Dedicated Smartphone Controller Mode Overlay (390x844 touch-first, zero overflow) */
      '#sctlOverlay{',
      '  position:fixed;inset:0;z-index:2147483646;display:none;flex-direction:column;',
      '  background:linear-gradient(180deg,#080c16 0%,#05070e 100%);',
      '  color:#eef4ff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;',
      '  overflow-x:hidden;overflow-y:auto;box-sizing:border-box;',
      '  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;',
      '  padding:env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0) 0;',
      '}',
      '#sctlOverlay.open{display:flex}',
      '#sctlOverlay *{box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}',
      '.sctl-m-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(12,18,32,.96);flex:none}',
      '.sctl-m-brand{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.sctl-m-brand strong{font-size:14px;color:#f5d57a;letter-spacing:.03em;white-space:nowrap}',
      '.sctl-m-brand span{font-size:11.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.sctl-m-exit{min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#e2e8f0;font:600 13px/1 system-ui,sans-serif;cursor:pointer;flex:none}',
      '.sctl-m-pair{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.025);flex:none}',
      '#sctlCodeInput{flex:1;min-width:0;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(34,211,238,.45);background:#060a14;color:#7deefc;font:700 18px/1 ui-monospace,monospace;letter-spacing:.18em;text-align:center;user-select:text;-webkit-user-select:text}',
      '#sctlConnectBtn{min-width:96px;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid rgba(201,162,39,.65);background:linear-gradient(180deg,rgba(201,162,39,.34),rgba(140,108,20,.28));color:#fef08a;font:700 13.5px/1 system-ui,sans-serif;cursor:pointer;flex:none}',
      '.sctl-m-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:8px 10px;background:rgba(10,15,26,.95);border-bottom:1px solid rgba(255,255,255,.08);flex:none}',
      '.sctl-tab{min-height:44px;padding:0 4px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#cbd5e1;font:600 12px/1.1 system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;text-align:center}',
      '.sctl-tab.active{border-color:#22d3ee;background:rgba(34,211,238,.18);color:#e0fbff;box-shadow:0 0 12px rgba(34,211,238,.18)}',
      '.sctl-m-stage{flex:1;display:flex;flex-direction:column;padding:10px;gap:10px;min-height:0;overflow-x:hidden}',
      '.sctl-surface{display:none;flex-direction:column;gap:10px;flex:1;min-height:0}',
      '.sctl-surface.active{display:flex}',

      /* Keys Surface */
      '.sctl-k-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.sctl-k-btn{min-width:44px;min-height:44px;padding:0 11px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e2e8f0;font:700 13px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}',
      '.sctl-k-btn.on{border-color:#f59e0b;background:rgba(245,158,11,.22);color:#fde68a}',
      '.sctl-k-read{font:700 13px/1 ui-monospace,monospace;color:#7deefc;padding:0 6px;min-width:68px;text-align:center}',
      '.sctl-vel-wrap{display:flex;align-items:center;gap:8px;flex:1;min-width:120px;padding:0 6px;font-size:12px;color:#94a3b8}',
      '#sctlVelRange{flex:1;min-width:60px;accent-color:#22d3ee;height:28px}',
      '.sctl-piano{position:relative;display:flex;width:100%;flex:1;min-height:240px;max-height:360px;border-radius:12px;overflow:hidden;border:1px solid rgba(201,162,39,.35);background:#05070e;touch-action:none}',
      '.sctl-wkey{flex:1;min-width:0;min-height:44px;background:linear-gradient(180deg,#f6f8fc 0%,#dce3ef 100%);border:0;border-right:1px solid #94a3b8;color:#0f172a;font:700 11px/1 system-ui,sans-serif;display:flex;align-items:flex-end;justify-content:center;padding-bottom:12px;cursor:pointer;touch-action:none}',
      '.sctl-wkey:last-of-type{border-right:0}',
      '.sctl-wkey.down{background:linear-gradient(180deg,#7deefc 0%,#22d3ee 100%);color:#04101c}',
      '.sctl-bkey{position:absolute;top:0;height:58%;min-height:44px;z-index:3;border-radius:0 0 8px 8px;border:1px solid #1e293b;background:linear-gradient(180deg,#1e293b 0%,#060911 100%);color:#cbd5e1;font:600 10px/1 system-ui,sans-serif;display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;cursor:pointer;touch-action:none}',
      '.sctl-bkey.down{background:linear-gradient(180deg,#f59e0b 0%,#b45309 100%);color:#fff}',

      /* Drum Pads Surface */
      '.sctl-d-meta{display:flex;justify-content:space-between;align-items:center;font-size:12.5px;color:#94a3b8;padding:0 2px}',
      '.sctl-d-meta strong{color:#f5d57a}',
      '.sctl-d-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;flex:1;touch-action:none}',
      '.sctl-dpad{min-height:68px;border-radius:12px;border:1px solid rgba(255,255,255,.16);background:linear-gradient(180deg,rgba(22,30,48,.96),rgba(11,16,28,.98));color:#f1f5f9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;padding:6px 4px;touch-action:none}',
      '.sctl-dpad strong{font-size:12px;letter-spacing:.04em}',
      '.sctl-dpad span{font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
      '.sctl-dpad.hit{transform:scale(.96);border-color:#22d3ee;background:linear-gradient(180deg,rgba(34,211,238,.36),rgba(14,116,144,.32));color:#fff}',

      /* Chord Pads Surface */
      '.sctl-c-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;flex:1;touch-action:none}',
      '.sctl-cpad{min-height:74px;border-radius:14px;border:1px solid rgba(201,162,39,.4);background:linear-gradient(180deg,rgba(24,28,46,.95),rgba(12,16,30,.98));color:#f8fafc;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;padding:8px;touch-action:none}',
      '.sctl-cpad .rom{font-size:11.5px;font-weight:700;color:#f5d57a;letter-spacing:.08em}',
      '.sctl-cpad .cname{font-size:19px;font-weight:800;color:#e0fbff}',
      '.sctl-cpad.down{border-color:#22d3ee;background:linear-gradient(180deg,rgba(34,211,238,.32),rgba(14,74,110,.45))}',

      /* XY FX Pad & Transport Surface */
      '.sctl-xy-readout{display:flex;justify-content:space-between;align-items:center;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(34,211,238,.28);font:700 13px/1 ui-monospace,monospace;color:#7deefc}',
      '#sctlXyPad{position:relative;width:100%;flex:1;min-height:220px;border-radius:16px;border:1px solid rgba(34,211,238,.45);background:radial-gradient(circle at 50% 50%,rgba(34,211,238,.12),rgba(6,10,20,.96) 72%),repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 25%),repeating-linear-gradient(90deg,rgba(255,255,255,.05) 0 1px,transparent 1px 25%);overflow:hidden;touch-action:none;cursor:crosshair}',
      '#sctlXyPuck{position:absolute;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;border:2px solid #f5d57a;background:radial-gradient(circle,#7deefc 0%,rgba(34,211,238,.35) 60%,transparent 100%);box-shadow:0 0 18px rgba(34,211,238,.65);pointer-events:none;left:50%;top:50%}',
      '.sctl-xy-axis{position:absolute;font-size:10.5px;font-weight:700;letter-spacing:.08em;color:rgba(148,163,184,.8);pointer-events:none;text-transform:uppercase}',
      '.sctl-tr-row{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;flex:none}',
      '.sctl-tr-btn{min-height:50px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#f1f5f9;font:700 13px/1 system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:4px}',
      '.sctl-tr-btn.play{border-color:rgba(52,211,153,.55);color:#6ee7b7}',
      '.sctl-tr-btn.rec{border-color:rgba(248,113,113,.55);color:#fca5a5}',
      '@media(prefers-reduced-motion:reduce){#sctlBackdrop *,#sctlOverlay *{transition:none!important;animation:none!important}}'
    ].join('\n');
    var st = document.createElement('style');
    st.id = 'sctlStyles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* =========================================================================
     BUILD DESKTOP HOST PAIRING MODAL (#sctlModal)
     ========================================================================= */
  function buildHostModal() {
    if ($('sctlBackdrop')) return;
    var bd = el('div', { id: 'sctlBackdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sctlModalTitle' });
    var modal = el('div', { id: 'sctlModal' });

    // Header
    var head = el('div', { class: 'sctl-head' });
    var tw = el('div', { class: 'sctl-title-wrap' });
    tw.appendChild(el('h3', { class: 'sctl-title', id: 'sctlModalTitle' }, '📱 Smartphone Instrument Controller'));
    var badge = el('span', { class: 'sctl-badge', id: 'sctlHostBadge' });
    badge.appendChild(el('span', { class: 'sctl-dot' }));
    badge.appendChild(el('span', { id: 'sctlHostBadgeTxt' }, 'Waiting for phone…'));
    tw.appendChild(badge);
    head.appendChild(tw);
    var closeBtn = el('button', { type: 'button', class: 'sctl-close', id: 'sctlCloseBtn', 'aria-label': 'Close Phone Controller window' }, '✕');
    closeBtn.addEventListener('click', closeHostModal);
    head.appendChild(closeBtn);
    modal.appendChild(head);

    // Body
    var body = el('div', { class: 'sctl-body' });

    // Left column: QR + Code
    var qrCard = el('div', { class: 'sctl-qr-card' });
    qrCard.appendChild(el('canvas', { id: 'sctlQrCanvas', width: '205', height: '205', 'aria-label': 'QR code to pair smartphone controller' }));
    qrCard.appendChild(el('div', { class: 'sctl-code-lbl' }, '6-Digit Pair Code'));
    qrCard.appendChild(el('div', { id: 'sctlPairCode' }, formatCode(state.code)));
    qrCard.appendChild(el('div', { class: 'sctl-url-cap', id: 'sctlUrlCap' }, controllerUrlFor(state.code)));
    var qrBtns = el('div', { class: 'sctl-btn-row' });
    var newCodeBtn = el('button', { type: 'button', class: 'sctl-btn', id: 'sctlNewCodeBtn' }, '↻ New Code');
    newCodeBtn.addEventListener('click', function () { startHostSession(genCode()); });
    var copyBtn = el('button', { type: 'button', class: 'sctl-btn primary', id: 'sctlCopyLinkBtn' }, 'Copy Link');
    copyBtn.addEventListener('click', function () {
      var u = controllerUrlFor(state.code);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(u).then(function () {
          copyBtn.textContent = 'Copied!';
          setTimeout(function () { copyBtn.textContent = 'Copy Link'; }, 1400);
        }).catch(function () {});
      }
    });
    qrBtns.appendChild(newCodeBtn);
    qrBtns.appendChild(copyBtn);
    qrCard.appendChild(qrBtns);
    body.appendChild(qrCard);

    // Right column: Status + Activity + MIDI + Manual WebRTC
    var col = el('div', { class: 'sctl-col' });

    var connPanel = el('div', { class: 'sctl-panel' });
    connPanel.appendChild(el('h4', null, 'Wireless Connection (Wi-Fi / Hotspot / USB Tether)'));
    var kv1 = el('div', { class: 'sctl-kv' }); kv1.appendChild(el('span', null, 'Status')); kv1.appendChild(el('strong', { id: 'sctlKvStatus' }, 'Waiting for phone…')); connPanel.appendChild(kv1);
    var kv2 = el('div', { class: 'sctl-kv' }); kv2.appendChild(el('span', null, 'Device')); kv2.appendChild(el('strong', { id: 'sctlKvDevice' }, '—')); connPanel.appendChild(kv2);
    var kv3 = el('div', { class: 'sctl-kv' }); kv3.appendChild(el('span', null, 'Transport')); kv3.appendChild(el('strong', { id: 'sctlKvTransport' }, 'WebRTC P2P / Local')); connPanel.appendChild(kv3);
    connPanel.appendChild(el('div', { class: 'sctl-activity', id: 'sctlActivityBox' }, 'Scan QR or open ?controller=' + state.code + ' on your phone'));
    var actBtns = el('div', { class: 'sctl-btn-row', style: 'margin-top:10px' });
    var discBtn = el('button', { type: 'button', class: 'sctl-btn danger', id: 'sctlDisconnectBtn' }, 'Disconnect');
    discBtn.addEventListener('click', disconnectHost);
    var panicBtn = el('button', { type: 'button', class: 'sctl-btn', id: 'sctlPanicBtn' }, 'All Notes Off');
    panicBtn.addEventListener('click', hostPanicNotes);
    actBtns.appendChild(discBtn);
    actBtns.appendChild(panicBtn);
    connPanel.appendChild(actBtns);
    col.appendChild(connPanel);

    // USB / Bluetooth MIDI Panel
    var midiPanel = el('div', { class: 'sctl-panel' });
    midiPanel.appendChild(el('h4', null, 'Plugged-In USB & Bluetooth MIDI'));
    var midiTop = el('div', { class: 'sctl-kv' });
    midiTop.appendChild(el('span', null, 'MIDI Status'));
    midiTop.appendChild(el('strong', { id: 'sctlMidiStatus' }, state.midiStatus));
    midiPanel.appendChild(midiTop);
    midiPanel.appendChild(el('div', { class: 'sctl-midi-list', id: 'sctlMidiList' }));
    var midiBtn = el('button', { type: 'button', class: 'sctl-btn', id: 'sctlScanMidiBtn' }, 'Scan USB / Bluetooth MIDI');
    midiBtn.addEventListener('click', scanMidiDevices);
    midiPanel.appendChild(midiBtn);
    midiPanel.appendChild(el('p', { class: 'sctl-hint' }, 'For iPhone over USB or Bluetooth MIDI, enable your iPhone in macOS Audio MIDI Setup (or Bluetooth MIDI), then tap Scan.'));
    col.appendChild(midiPanel);

    // Manual / Offline WebRTC Offer-Answer Fallback
    var det = el('details', { class: 'sctl-details' });
    det.appendChild(el('summary', null, 'Offline / Manual WebRTC Peer Link (Offer / Answer)'));
    det.appendChild(el('p', { class: 'sctl-hint' }, '1. Copy Desktop Offer to phone, 2. Paste Phone Answer below and click Apply.'));
    det.appendChild(el('textarea', { class: 'sctl-sdp', id: 'sctlOfferOut', readonly: 'readonly', placeholder: 'Generating local WebRTC offer…' }));
    det.appendChild(el('textarea', { class: 'sctl-sdp', id: 'sctlAnswerIn', placeholder: 'Paste phone answer JSON here…' }));
    var applyAns = el('button', { type: 'button', class: 'sctl-btn primary', id: 'sctlApplyAnswerBtn' }, 'Apply Phone Answer');
    applyAns.addEventListener('click', function () {
      var val = $('sctlAnswerIn') && $('sctlAnswerIn').value.trim();
      if (!val || !pc) return;
      try { pc.setRemoteDescription(JSON.parse(val)).catch(function () {}); } catch (e) {}
    });
    det.appendChild(applyAns);
    col.appendChild(det);

    body.appendChild(col);
    modal.appendChild(body);
    bd.appendChild(modal);
    bd.addEventListener('click', function (e) { if (e.target === bd) closeHostModal(); });
    document.body.appendChild(bd);
  }

  function updateMidiUi() {
    var st = $('sctlMidiStatus');
    if (st) st.textContent = state.midiStatus;
    var list = $('sctlMidiList');
    if (!list) return;
    list.innerHTML = '';
    state.midiInputs.forEach(function (inp) {
      var row = el('div', { class: 'sctl-midi-item' });
      row.appendChild(el('span', null, '🎹 ' + inp.name));
      row.appendChild(el('strong', { style: 'color:#6ee7b7' }, inp.state));
      list.appendChild(row);
    });
  }

  function updateHostModalUi() {
    var badge = $('sctlHostBadge');
    var btxt = $('sctlHostBadgeTxt');
    var kvSt = $('sctlKvStatus');
    var kvDev = $('sctlKvDevice');
    var kvTr = $('sctlKvTransport');
    var act = $('sctlActivityBox');
    var codeEl = $('sctlPairCode');
    var urlEl = $('sctlUrlCap');
    var statusText = state.connected
      ? ('Connected' + (state.latencyMs != null ? (' · ' + state.latencyMs + ' ms') : ''))
      : 'Waiting for phone…';

    if (badge) badge.classList.toggle('ok', state.connected);
    if (btxt) btxt.textContent = statusText;
    if (kvSt) kvSt.textContent = statusText;
    if (kvDev) kvDev.textContent = state.peerName || '—';
    if (kvTr) kvTr.textContent = state.transport || 'WebRTC P2P / Local';
    if (act) act.textContent = state.lastActivity;
    if (codeEl) codeEl.textContent = formatCode(state.code);
    if (urlEl) urlEl.textContent = controllerUrlFor(state.code);
    if ($('sctlQrCanvas')) renderQrToCanvas($('sctlQrCanvas'), controllerUrlFor(state.code));

    ['sctlDeskBtn', 'sctlPhoneBtn', 'sctlPlayBtn'].forEach(function (id) {
      var b = $(id);
      if (b) b.classList.toggle('sctl-connected', state.connected);
    });
  }

  function openHostModal() {
    injectStyles();
    buildHostModal();
    state.hostModalOpen = true;
    $('sctlBackdrop').classList.add('open');
    if (state.role !== 'host') startHostSession(state.code);
    else updateHostModalUi();
    scanMidiDevices();
  }

  function closeHostModal() {
    state.hostModalOpen = false;
    var bd = $('sctlBackdrop');
    if (bd) bd.classList.remove('open');
  }

  /* =========================================================================
     BUILD SMARTPHONE CONTROLLER MODE OVERLAY (#sctlOverlay)
     ========================================================================= */
  function buildControllerOverlay() {
    if ($('sctlOverlay')) return;
    var ov = el('div', { id: 'sctlOverlay', role: 'application', 'aria-label': 'Spark Smartphone Instrument Controller' });

    // Top bar
    var top = el('div', { class: 'sctl-m-top' });
    var brand = el('div', { class: 'sctl-m-brand' });
    brand.appendChild(el('strong', null, '📱 SPARK CONTROLLER'));
    brand.appendChild(el('span', { id: 'sctlMobStatus' }, 'Not connected · Enter 6-digit code'));
    top.appendChild(brand);
    var exitBtn = el('button', { type: 'button', class: 'sctl-m-exit', id: 'sctlExitMobBtn' }, 'Exit');
    exitBtn.addEventListener('click', closeControllerMode);
    top.appendChild(exitBtn);
    ov.appendChild(top);

    // Pair bar
    var pair = el('div', { class: 'sctl-m-pair', id: 'sctlMobPairBar' });
    var inp = el('input', {
      type: 'text',
      id: 'sctlCodeInput',
      inputmode: 'numeric',
      maxlength: '6',
      placeholder: '6-DIGIT',
      'aria-label': '6-digit desktop pair code'
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') connectControllerToCode(inp.value);
    });
    var connBtn = el('button', { type: 'button', id: 'sctlConnectBtn' }, 'Connect');
    connBtn.addEventListener('click', function () { connectControllerToCode(inp.value); });
    pair.appendChild(inp);
    pair.appendChild(connBtn);
    ov.appendChild(pair);

    // 4 Surface Tabs
    var tabs = el('div', { class: 'sctl-m-tabs', role: 'tablist' });
    var tabDefs = [
      { id: 'keys',   label: '🎹 Keys' },
      { id: 'drums',  label: '🥁 Drums' },
      { id: 'chords', label: '🎵 Chords' },
      { id: 'xy',     label: '🎚️ XY FX' }
    ];
    tabDefs.forEach(function (td) {
      var b = el('button', {
        type: 'button',
        class: 'sctl-tab' + (td.id === state.surface ? ' active' : ''),
        'data-surface': td.id,
        role: 'tab',
        'aria-selected': td.id === state.surface ? 'true' : 'false'
      }, td.label);
      b.addEventListener('click', function () { switchSurface(td.id); });
      tabs.appendChild(b);
    });
    ov.appendChild(tabs);

    // Stage
    var stage = el('div', { class: 'sctl-m-stage' });

    // Surface 1: Keys
    var sKeys = el('div', { class: 'sctl-surface active', id: 'sctlSurfKeys' });
    var kBar = el('div', { class: 'sctl-k-bar' });
    var octDn = el('button', { type: 'button', class: 'sctl-k-btn', id: 'sctlOctDn', 'aria-label': 'Octave down' }, 'Oct −');
    var octRead = el('span', { class: 'sctl-k-read', id: 'sctlOctRead' }, 'C3–E4');
    var octUp = el('button', { type: 'button', class: 'sctl-k-btn', id: 'sctlOctUp', 'aria-label': 'Octave up' }, 'Oct +');
    var sustBtn = el('button', { type: 'button', class: 'sctl-k-btn', id: 'sctlSustainBtn', 'aria-pressed': 'false' }, 'Sustain');
    var velWrap = el('label', { class: 'sctl-vel-wrap' });
    velWrap.appendChild(el('span', null, 'Vel'));
    var velRange = el('input', { type: 'range', id: 'sctlVelRange', min: '40', max: '127', value: String(state.velocity), 'aria-label': 'Note velocity' });
    velRange.addEventListener('input', function () { state.velocity = parseInt(velRange.value, 10) || 100; });
    velWrap.appendChild(velRange);

    octDn.addEventListener('click', function () {
      releaseAllControllerNotes();
      state.octave = clamp(state.octave - 1, 1, 6);
      renderPianoKeys();
    });
    octUp.addEventListener('click', function () {
      releaseAllControllerNotes();
      state.octave = clamp(state.octave + 1, 1, 6);
      renderPianoKeys();
    });
    sustBtn.addEventListener('click', function () {
      state.sustain = !state.sustain;
      sustBtn.classList.toggle('on', state.sustain);
      sustBtn.setAttribute('aria-pressed', state.sustain ? 'true' : 'false');
      if (!state.sustain) {
        state.sustainedNotes.forEach(function (m) { sendToPeer({ type: 'noteOff', midi: m }); });
        state.sustainedNotes.clear();
      }
    });
    kBar.appendChild(octDn); kBar.appendChild(octRead); kBar.appendChild(octUp);
    kBar.appendChild(sustBtn); kBar.appendChild(velWrap);
    sKeys.appendChild(kBar);
    sKeys.appendChild(el('div', { class: 'sctl-piano', id: 'sctlPiano' }));
    stage.appendChild(sKeys);

    // Surface 2: Drum Pads
    var sDrums = el('div', { class: 'sctl-surface', id: 'sctlSurfDrums' });
    var dMeta = el('div', { class: 'sctl-d-meta' });
    dMeta.appendChild(el('span', null, 'Active Desktop Drum Kit'));
    dMeta.appendChild(el('strong', { id: 'sctlDrumKitLbl' }, state.hostInfo.drumKit));
    sDrums.appendChild(dMeta);
    var dGrid = el('div', { class: 'sctl-d-grid', id: 'sctlDrumGrid' });
    DRUM_PADS.forEach(function (pad, idx) {
      var btn = el('button', {
        type: 'button',
        class: 'sctl-dpad',
        'data-pad-idx': String(idx),
        'data-piece': pad.piece,
        style: 'border-top:3px solid ' + pad.color
      });
      btn.appendChild(el('strong', null, pad.short));
      btn.appendChild(el('span', null, pad.label));
      btn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        btn.classList.add('hit');
        var v = pad.accent ? 127 : state.velocity;
        sendToPeer({ type: 'drumPad', padIndex: idx, piece: pad.piece, vel: v, label: pad.label });
        setTimeout(function () { btn.classList.remove('hit'); }, 120);
      });
      dGrid.appendChild(btn);
    });
    sDrums.appendChild(dGrid);
    stage.appendChild(sDrums);

    // Surface 3: Chord Pads
    var sChords = el('div', { class: 'sctl-surface', id: 'sctlSurfChords' });
    var cMeta = el('div', { class: 'sctl-d-meta' });
    cMeta.appendChild(el('span', null, 'Synced Key & Scale'));
    cMeta.appendChild(el('strong', { id: 'sctlChordKeyLbl' }, KEYS[state.hostInfo.key] + ' ' + state.hostInfo.scale));
    sChords.appendChild(cMeta);
    sChords.appendChild(el('div', { class: 'sctl-c-grid', id: 'sctlChordGrid' }));
    stage.appendChild(sChords);

    // Surface 4: XY FX Pad & Transport
    var sXy = el('div', { class: 'sctl-surface', id: 'sctlSurfXy' });
    var xyRead = el('div', { class: 'sctl-xy-readout', id: 'sctlXyReadout' });
    xyRead.appendChild(el('span', { id: 'sctlXyCutTxt' }, 'Cutoff: 1800 Hz'));
    xyRead.appendChild(el('span', { id: 'sctlXyQTxt' }, 'Res (Q): 2.2'));
    sXy.appendChild(xyRead);

    var xyPad = el('div', { id: 'sctlXyPad', role: 'slider', 'aria-label': 'Filter Cutoff and Resonance XY Pad' });
    xyPad.appendChild(el('span', { class: 'sctl-xy-axis', style: 'bottom:8px;right:10px' }, 'Cutoff (X) →'));
    xyPad.appendChild(el('span', { class: 'sctl-xy-axis', style: 'top:8px;left:10px' }, '↑ Resonance (Y)'));
    xyPad.appendChild(el('div', { id: 'sctlXyPuck' }));
    wireXyPad(xyPad);
    sXy.appendChild(xyPad);

    var trRow = el('div', { class: 'sctl-tr-row' });
    var trDefs = [
      { act: 'play',   label: '▶ Play', cls: 'play' },
      { act: 'stop',   label: '■ Stop', cls: '' },
      { act: 'record', label: '● Rec',  cls: 'rec' },
      { act: 'undo',   label: '↶ Undo', cls: '' }
    ];
    trDefs.forEach(function (t) {
      var b = el('button', { type: 'button', class: 'sctl-tr-btn ' + t.cls, 'data-transport': t.act }, t.label);
      b.addEventListener('click', function () {
        sendToPeer({ type: 'transport', action: t.act });
      });
      trRow.appendChild(b);
    });
    sXy.appendChild(trRow);
    stage.appendChild(sXy);

    ov.appendChild(stage);
    document.body.appendChild(ov);
    renderPianoKeys();
    renderChordPads();
  }

  function renderPianoKeys() {
    var piano = $('sctlPiano');
    if (!piano) return;
    piano.innerHTML = '';
    var baseMidi = (state.octave + 1) * 12; // C of state.octave
    var octRead = $('sctlOctRead');
    if (octRead) octRead.textContent = noteName(baseMidi) + '–' + noteName(baseMidi + 16);

    // 10 white keys: C D E F G A B C D E
    var whiteOffsets = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
    var blackSpecs = [
      { off: 1, pos: 0.7 }, { off: 3, pos: 1.75 },
      { off: 6, pos: 3.7 }, { off: 8, pos: 4.72 }, { off: 10, pos: 5.75 },
      { off: 13, pos: 7.7 }, { off: 15, pos: 8.75 }
    ];
    whiteOffsets.forEach(function (off) {
      var m = baseMidi + off;
      var k = el('button', { type: 'button', class: 'sctl-wkey', 'data-midi': String(m) }, noteName(m));
      bindKeyEvents(k, m);
      piano.appendChild(k);
    });
    blackSpecs.forEach(function (sp) {
      var m = baseMidi + sp.off;
      var k = el('button', {
        type: 'button',
        class: 'sctl-bkey',
        'data-midi': String(m),
        style: 'left:' + (sp.pos * 10) + '%;width:7.2%'
      }, KEYS[m % 12]);
      bindKeyEvents(k, m);
      piano.appendChild(k);
    });
  }

  function bindKeyEvents(btn, midi) {
    var pressed = false;
    function down(e) {
      e.preventDefault();
      if (pressed) return;
      pressed = true;
      btn.classList.add('down');
      try { if (btn.setPointerCapture) btn.setPointerCapture(e.pointerId); } catch (err) {}
      sendToPeer({ type: 'noteOn', midi: midi, vel: state.velocity });
    }
    function up() {
      if (!pressed) return;
      pressed = false;
      btn.classList.remove('down');
      if (state.sustain) {
        state.sustainedNotes.add(midi);
      } else {
        sendToPeer({ type: 'noteOff', midi: midi });
      }
    }
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
  }

  function renderChordPads() {
    var grid = $('sctlChordGrid');
    if (!grid) return;
    grid.innerHTML = '';
    var keyLbl = $('sctlChordKeyLbl');
    if (keyLbl) keyLbl.textContent = KEYS[state.hostInfo.key || 0] + ' ' + (state.hostInfo.scale || 'major');
    var chords = getDiatonicChords(state.hostInfo.key, state.hostInfo.scale);
    chords.forEach(function (ch, idx) {
      var b = el('button', { type: 'button', class: 'sctl-cpad', 'data-chord-idx': String(idx) });
      b.appendChild(el('span', { class: 'rom' }, ch.roman));
      b.appendChild(el('span', { class: 'cname' }, ch.name));
      var active = false;
      function dn(e) {
        e.preventDefault();
        if (active) return;
        active = true;
        b.classList.add('down');
        try { if (b.setPointerCapture) b.setPointerCapture(e.pointerId); } catch (err) {}
        sendToPeer({ type: 'chordOn', notes: ch.notes, label: ch.name });
      }
      function up() {
        if (!active) return;
        active = false;
        b.classList.remove('down');
        sendToPeer({ type: 'chordOff', notes: ch.notes });
      }
      b.addEventListener('pointerdown', dn);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      grid.appendChild(b);
    });
  }

  function wireXyPad(pad) {
    var dragging = false;
    var lastSent = 0;
    function applyPoint(clientX, clientY, force) {
      var rect = pad.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var x = clamp((clientX - rect.left) / rect.width, 0, 1);
      var y = clamp(1 - ((clientY - rect.top) / rect.height), 0, 1);
      var hz = Math.round(80 * Math.pow(200, x)); // 80 Hz -> 16,000 Hz logarithmic
      var q = Math.round((0.5 + y * 13.5) * 10) / 10; // 0.5 -> 14.0
      state.xyCutoff = hz;
      state.xyQ = q;
      var puck = $('sctlXyPuck');
      if (puck) {
        puck.style.left = (x * 100) + '%';
        puck.style.top = ((1 - y) * 100) + '%';
      }
      var ct = $('sctlXyCutTxt'); if (ct) ct.textContent = 'Cutoff: ' + hz + ' Hz';
      var qt = $('sctlXyQTxt'); if (qt) qt.textContent = 'Res (Q): ' + q.toFixed(1);
      var now = Date.now();
      if (force || now - lastSent >= 16) {
        lastSent = now;
        sendToPeer({ type: 'xyFx', cutoff: hz, q: q, x: x, y: y });
      }
    }
    pad.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      dragging = true;
      try { if (pad.setPointerCapture) pad.setPointerCapture(e.pointerId); } catch (err) {}
      applyPoint(e.clientX, e.clientY, true);
    });
    pad.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      e.preventDefault();
      applyPoint(e.clientX, e.clientY, false);
    });
    function endDrag() { dragging = false; }
    pad.addEventListener('pointerup', endDrag);
    pad.addEventListener('pointercancel', endDrag);
  }

  function releaseAllControllerNotes() {
    state.sustainedNotes.clear();
    if (state.connected) sendToPeer({ type: 'panic' });
  }

  function switchSurface(name) {
    if (state.surface === name) return;
    releaseAllControllerNotes();
    state.surface = name;
    var map = { keys: 'sctlSurfKeys', drums: 'sctlSurfDrums', chords: 'sctlSurfChords', xy: 'sctlSurfXy' };
    for (var k in map) {
      var s = $(map[k]);
      if (s) s.classList.toggle('active', k === name);
    }
    var tabs = document.querySelectorAll('#sctlOverlay .sctl-tab');
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-surface') === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function setControllerStatus(text, isOk) {
    var st = $('sctlMobStatus');
    if (st) {
      st.textContent = text;
      st.style.color = isOk ? '#6ee7b7' : '#94a3b8';
    }
  }

  function updateControllerStatusUi() {
    if (state.connected) {
      var ping = state.latencyMs != null ? (' · ' + state.latencyMs + ' ms') : '';
      var track = state.hostInfo && state.hostInfo.trackName ? (' · ' + state.hostInfo.trackName) : '';
      setControllerStatus('Connected' + ping + track, true);
    } else {
      setControllerStatus('Not connected · Enter 6-digit code', false);
    }
    var dk = $('sctlDrumKitLbl');
    if (dk && state.hostInfo && state.hostInfo.drumKit) dk.textContent = state.hostInfo.drumKit;
  }

  function openControllerMode(prefillCode) {
    injectStyles();
    buildControllerOverlay();
    state.controllerOpen = true;
    state.role = 'controller';
    $('sctlOverlay').classList.add('open');
    try { if (window.sparkProjectsV1 && window.sparkProjectsV1.close) window.sparkProjectsV1.close(); } catch (e) {}
    setTimeout(function () { if (state.controllerOpen) { try { if (window.sparkProjectsV1 && window.sparkProjectsV1.close) window.sparkProjectsV1.close(); } catch (e) {} } }, 900);
    var clean = String(prefillCode || '').replace(/\D/g, '').slice(0, 6);
    var inp = $('sctlCodeInput');
    if (inp && clean) inp.value = clean;
    if (clean.length === 6) {
      connectControllerToCode(clean);
    } else {
      updateControllerStatusUi();
    }
  }

  function closeControllerMode() {
    if (state.connected) {
      sendToPeer({ type: 'panic' });
      sendToPeer({ type: 'bye' });
    }
    cleanupWebRtc();
    state.connected = false;
    state.transport = '';
    state.controllerOpen = false;
    state.role = 'idle';
    var ov = $('sctlOverlay');
    if (ov) ov.classList.remove('open');
    // Strip ?controller= from URL cleanly without reloading
    try {
      if (location.search.indexOf('controller=') !== -1 && history.replaceState) {
        var u = new URL(location.href);
        u.searchParams.delete('controller');
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      }
    } catch (e) {}
  }

  /* =========================================================================
     MOUNT TOOLBAR & WINDOWS MENU BUTTONS
     ========================================================================= */
  function mountButtons() {
    injectStyles();

    // 1. Desktop Arranger toolbar (#sdTools)
    var tools = $('sdTools');
    if (tools && !$('sctlDeskBtn')) {
      var b = el('button', {
        type: 'button',
        id: 'sctlDeskBtn',
        title: 'Pair Smartphone Instrument Controller (QR / Wi-Fi / USB-BT MIDI)',
        'aria-label': 'Phone Controller'
      }, '📱 Phone Controller');
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isNarrow()) openControllerMode();
        else openHostModal();
      });
      tools.appendChild(b);
    }

    // 2. iPhone compact toolbar (#sdgPhoneBar)
    var phoneBar = $('sdgPhoneBar');
    if (phoneBar && !$('sctlPhoneBtn')) {
      var pb = el('button', {
        type: 'button',
        id: 'sctlPhoneBtn',
        title: 'Open Smartphone Controller Mode',
        'aria-label': 'Controller Mode'
      }, '📱 Controller');
      pb.addEventListener('click', function (e) {
        e.stopPropagation();
        openControllerMode();
      });
      phoneBar.appendChild(pb);
    }

    // 3. Play mode toolbar (#sdPlayModeRow)
    var playRow = $('sdPlayModeRow');
    if (playRow && !$('sctlPlayBtn')) {
      var plb = el('button', {
        type: 'button',
        id: 'sctlPlayBtn',
        title: 'Open Smartphone Controller',
        'aria-label': 'Controller'
      }, '📱 Controller');
      plb.addEventListener('click', function (e) {
        e.stopPropagation();
        if (isNarrow()) openControllerMode();
        else openHostModal();
      });
      playRow.appendChild(plb);
    }

    // 4. Windows dropdown menu (#sawDock > .swm-menu)
    var dock = $('sawDock');
    var menu = dock && dock.querySelector(':scope > .swm-menu');
    if (menu && !menu.querySelector('.sctl-menu-item')) {
      var mb = el('button', {
        type: 'button',
        class: 'saw-win sctl-menu-item',
        'aria-label': 'Open Phone Controller'
      }, '📱 Phone Controller');
      mb.addEventListener('click', function (e) {
        e.stopPropagation();
        setTimeout(function () {
          if (isNarrow()) openControllerMode();
          else openHostModal();
        }, 0);
      });
      menu.appendChild(mb);
    }
  }

  /* =========================================================================
     KEYBOARD ESCAPE & INIT
     ========================================================================= */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.hostModalOpen) {
      e.stopPropagation();
      closeHostModal();
    }
  }, true);

  window.addEventListener('beforeunload', function () {
    if (state.role === 'controller' && state.connected) {
      sendToPeer({ type: 'panic' });
      sendToPeer({ type: 'bye' });
    }
  });

  function init() {
    mountButtons();
    setTimeout(mountButtons, 700);
    setTimeout(mountButtons, 1800);

    var urlCode = getUrlControllerCode();
    if (urlCode) {
      openControllerMode(urlCode === 'OPEN' ? '' : urlCode);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.sparkPhoneControllerV1 = {
    version: '1.0.0',
    openHostModal: openHostModal,
    closeHostModal: closeHostModal,
    openControllerMode: openControllerMode,
    closeControllerMode: closeControllerMode,
    connectToCode: connectControllerToCode,
    disconnect: disconnectHost,
    switchSurface: switchSurface,
    scanMidi: scanMidiDevices,
    panic: hostPanicNotes,
    encodeQr: encodeQrV4L,
    getState: function () {
      return {
        role: state.role,
        code: state.code,
        connected: state.connected,
        transport: state.transport,
        peerName: state.peerName,
        latencyMs: state.latencyMs,
        lastActivity: state.lastActivity,
        activeRemoteNotes: Array.from(state.activeRemoteNotes),
        surface: state.surface,
        hostModalOpen: state.hostModalOpen,
        controllerOpen: state.controllerOpen,
        xyCutoff: state.xyCutoff,
        xyQ: state.xyQ
      };
    },
    getActivityLog: function () { return state.activityLog.slice(); }
  };
})();
