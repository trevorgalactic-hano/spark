/* =============================================================================
   SPARK PROJECTS / MY SONGS & CLOUD SYNC v1.0.0 · Dec 25, 2026
   - Startup "My Songs / Projects" Hub + top-bar Projects button (Desktop & iPhone)
   - Multi-project local storage with zero-loss first-time migration from galaSparkDJV1
   - Complete state capture & clean switching (P, tracks, tr.mfx Auto-Tune/Pitch Shifter/
     Mixer FX, tr.drumKit, Arranger clips, timelineBars, meter, MEQ, kit, lyrics, prod)
   - Create New, Open, Rename, Duplicate, Delete (with explicit confirmation),
     Export .spark / Import .spark
   - Two-way Firebase Cloud Firestore REST sync (spark-trevor-galactic) under
     users/{uid}/projects/{projectId} with strict per-UID security rules and
     graceful local-first offline fallback.
   - Zero tracking, >= 44px touch targets, user-select: none, prefers-reduced-motion.
   ============================================================================= */
(function () {
  'use strict';
  if (window.sparkProjectsV1) return;

  var FB_KEY = 'AIzaSyBnchkq3cqneDmfQySIbAkTwOjYgs7Wqoo';
  var FB_PROJECT = 'spark-trevor-galactic';
  var SESSION_KEY = 'spark-firebase-auth-session-v1';
  var SECURE_TOKEN_URL = 'https://securetoken.googleapis.com/v1/token?key=' + FB_KEY;
  var FS_BASE = 'https://firestore.googleapis.com/v1/projects/' + FB_PROJECT + '/databases/(default)/documents';

  var INDEX_KEY = 'sparkProjectsIndexV1';
  var DATA_PREFIX = 'sparkProjectDataV1:';
  var ACTIVE_KEY = 'sparkActiveProjectIdV1';
  var DELETED_KEY = 'sparkProjectsDeletedV1';
  var LEGACY_KEY = 'galaSparkDJV1';
  var BARS_KEY = 'sparkArrangerTimelineBarsV1';
  var METER_KEY = 'sparkArrangerMeterV1';
  var STARTUP_SHOWN_KEY = 'sparkProjectsStartupShownV1';

  var KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var SCALES = [
    { val: 'Major', label: 'Major (Ionian)' },
    { val: 'Natural Minor', label: 'Natural Minor (Aeolian)' },
    { val: 'Dorian', label: 'Dorian' },
    { val: 'Phrygian', label: 'Phrygian' },
    { val: 'Lydian', label: 'Lydian' },
    { val: 'Mixolydian', label: 'Mixolydian' },
    { val: 'Locrian', label: 'Locrian' }
  ];

  var state = {
    projects: [],
    activeId: null,
    open: false,
    syncing: false,
    syncStatus: 'local', // 'local' | 'syncing' | 'synced' | 'offline'
    syncMessage: '',
    lastSyncAt: 0,
    search: '',
    creating: false,
    renamingId: null,
    confirmDeleteId: null,
    dirtySaveTimer: null,
    cloudPushTimer: null,
    switching: false,
    switchGuard: false,
    switchGuardTimer: null,
    memSnapshots: {},
    pendingActiveRestore: null,
    openSeq: 0,
    initialized: false
  };

  function lab() { return window.galaSparkLab || null; }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }

  function uidNow() {
    return 'prj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function clone(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (e) { return null; }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtTime(ts) {
    if (!ts) return 'Just now';
    try {
      var d = new Date(ts);
      return d.toLocaleString(undefined, {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
      });
    } catch (e) {
      return '';
    }
  }

  /* HB-117 polish: Magic Composer stores a minor song's scale as 'Minor', while the Scale select's
     option value is 'Natural Minor'. Loading such a song left the Scale select blank, and the header
     Key readout (which reads the select) then showed just the root ("C") instead of "C Minor".
     Normalise the saved scale to the select's own option value when a song is loaded. */
  function canonicalScale(scale) {
    var s = String(scale == null ? '' : scale).trim();
    if (!s) return 'Major';
    if (/^(minor|natural minor|aeolian|natural minor \(aeolian\)|aeolian \(natural minor\))$/i.test(s)) return 'Natural Minor';
    if (/^(major|ionian|ionian \(major\)|major \(ionian\))$/i.test(s)) return 'Major';
    var ss = document.getElementById('scaleSel');
    if (ss && ss.options) {
      for (var i = 0; i < ss.options.length; i++) {
        if (ss.options[i].value.toLowerCase() === s.toLowerCase()) return ss.options[i].value;
      }
    }
    return s;
  }
  function keyDisplayLabel(key, scale) {
    var sc = canonicalScale(scale);
    if (sc === 'Natural Minor') sc = 'Minor';
    return keyLabel(key) + ' ' + sc;
  }

  function keyLabel(k) {
    var idx = parseInt(k, 10);
    return (idx >= 0 && idx < KEYS.length) ? KEYS[idx] : 'C';
  }

  /* ==================== LOCAL STORAGE LAYER ==================== */
  function loadIndex() {
    try {
      var raw = localStorage.getItem(INDEX_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(function (x) { return x && x.id; }) : [];
    } catch (e) { return []; }
  }

  function saveIndex() {
    try {
      state.projects.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      localStorage.setItem(INDEX_KEY, JSON.stringify(state.projects));
    } catch (e) {}
  }

  function loadProjectData(id) {
    if (!id) return null;
    if (state.memSnapshots && state.memSnapshots[id]) {
      return clone(state.memSnapshots[id]) || state.memSnapshots[id];
    }
    try {
      var raw = localStorage.getItem(DATA_PREFIX + id);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && state.memSnapshots) state.memSnapshots[id] = clone(parsed) || parsed;
      return parsed;
    } catch (e) { return null; }
  }

  function evictOldSyncedFromStorage(keepId) {
    try {
      var candidates = state.projects
        .filter(function (m) { return m && m.id && m.id !== keepId && m.id !== state.activeId && m.cloudSynced && !m.dirty; })
        .sort(function (a, b) { return (a.updatedAt || 0) - (b.updatedAt || 0); });
      for (var i = 0; i < candidates.length; i++) {
        var cid = candidates[i].id;
        if (localStorage.getItem(DATA_PREFIX + cid) != null) {
          localStorage.removeItem(DATA_PREFIX + cid);
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  /* HB-116/HB-120: every stored song is an independent deep-cloned snapshot keyed strictly by its own id.
     Always update memSnapshots immediately so syncNow/displayBars never read a stale 32-bar copy if localStorage hits quota. */
  function saveProjectData(id, snap) {
    if (!id || !snap) return false;
    var copy = clone(snap) || snap;
    copy.id = id;
    if (state.memSnapshots) state.memSnapshots[id] = copy;
    var json = '';
    try { json = JSON.stringify(copy); } catch (e) { return false; }
    for (var attempt = 0; attempt < 8; attempt++) {
      try {
        localStorage.setItem(DATA_PREFIX + id, json);
        return true;
      } catch (e) {
        if (!evictOldSyncedFromStorage(id)) break;
      }
    }
    return false;
  }

  function removeProjectData(id) {
    if (state.memSnapshots && id) delete state.memSnapshots[id];
    try { localStorage.removeItem(DATA_PREFIX + id); } catch (e) {}
  }

  /* Detect whether a snapshot contains real composed/edited musical content vs an empty default shell */
  /* HB-121: notes/clips/extra tracks only (ignores timelineBars, which survives in its own key after reload). */
  function rawBodyMissing(id) {
    try { return localStorage.getItem(DATA_PREFIX + id) == null; } catch (e) { return false; }
  }

  /* A stored body with zero tracks while the song's metadata says it has tracks is a blank shell. */
  function isBlankShell(snap, meta) {
    return !!snap && (!Array.isArray(snap.tracks) || snap.tracks.length === 0) && !!meta && (meta.trackCount || 0) > 0;
  }

  function hasNoteContent(snap) {
    if (!snap) return false;
    var probe = { tracks: snap.tracks, prod: snap.prod, timelineBars: 0 };
    return hasMusicalContent(probe);
  }

  function hasMusicalContent(snap) {
    if (!snap) return false;
    var lists = [];
    if (Array.isArray(snap.tracks)) lists.push(snap.tracks);
    if (snap.prod && Array.isArray(snap.prod.tracks)) lists.push(snap.prod.tracks);
    var totalClips = 0;
    var totalNotes = 0;
    for (var li = 0; li < lists.length; li++) {
      var tracks = lists[li];
      for (var ti = 0; ti < tracks.length; ti++) {
        var tr = tracks[ti];
        if (!tr) continue;
        if (Array.isArray(tr.sdClips) && tr.sdClips.length) {
          totalClips += tr.sdClips.length;
          for (var ci = 0; ci < tr.sdClips.length; ci++) {
            var c = tr.sdClips[ci];
            if (c && Array.isArray(c.notes)) totalNotes += c.notes.length;
            else if (c && c.durationBeats && +c.durationBeats > 0) totalNotes += 1;
          }
        }
        if (Array.isArray(tr.events) && tr.events.length) {
          totalNotes += tr.events.length;
        }
      }
    }
    if (totalClips > 0 || totalNotes > 0) return true;
    if (Array.isArray(snap.tracks) && snap.tracks.length > 4) return true;
    if ((parseInt(snap.timelineBars, 10) || 0) > 32) return true;
    return false;
  }

  function loadDeletedSet() {
    try {
      var raw = localStorage.getItem(DELETED_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) { return {}; }
  }

  function markDeletedId(id) {
    try {
      var del = loadDeletedSet();
      del[id] = Date.now();
      localStorage.setItem(DELETED_KEY, JSON.stringify(del));
    } catch (e) {}
  }

  function clearDeletedId(id) {
    try {
      var del = loadDeletedSet();
      if (del[id]) { delete del[id]; localStorage.setItem(DELETED_KEY, JSON.stringify(del)); }
    } catch (e) {}
  }

  function getActiveMeta() {
    for (var i = 0; i < state.projects.length; i++) {
      if (state.projects[i].id === state.activeId) return state.projects[i];
    }
    return state.projects[0] || null;
  }

  function findMeta(id) {
    for (var i = 0; i < state.projects.length; i++) {
      if (state.projects[i].id === id) return state.projects[i];
    }
    return null;
  }

  /* ==================== SPARK LIVE STATE CAPTURE & APPLY ==================== */
  function readTimelineBars() {
    try {
      var ag = AG();
      if (ag && typeof ag.getState === 'function') {
        var st = ag.getState();
        if (st && st.totalBars) return Math.max(4, parseInt(st.totalBars, 10) || 8);
      }
    } catch (e) {}
    try {
      var b = parseInt(localStorage.getItem(BARS_KEY) || '0', 10);
      if (b >= 4) return b;
    } catch (e) {}
    return 8;
  }

  /* HB-116 polish: My Songs reports the musical length — the bar where the last clip ends —
     instead of the Arranger timeline length, which always keeps 4 bars of scroll padding past
     the last clip (76-bar songs showed 80, 96-bar songs showed 100). The stored timelineBars
     (used to restore the Arranger) is untouched. Songs with no clips fall back to timeline bars. */
  var METER_BPB = { '4/4': 4, '3/4': 3, '6/8': 3, '2/4': 2, '5/4': 5 };
  function musicalBars(snap) {
    try {
      if (!snap) return null;
      var lists = [];
      if (Array.isArray(snap.tracks)) lists.push(snap.tracks);
      if (snap.prod && Array.isArray(snap.prod.tracks)) lists.push(snap.prod.tracks);
      var bpb = METER_BPB[snap.meter] || 4;
      var maxEnd = 0, any = false;
      lists.forEach(function (tracks) {
        tracks.forEach(function (tr) {
          if (!tr) return;
          if (Array.isArray(tr.sdClips) && tr.sdClips.length) {
            tr.sdClips.forEach(function (c) {
              if (!c) return;
              var end = (+c.startBeat || 0) + (+c.durationBeats || 0);
              if (isFinite(end)) { any = true; if (end > maxEnd) maxEnd = end; }
            });
          } else if (Array.isArray(tr.events) && tr.events.length) {
            tr.events.forEach(function (e) {
              if (!e) return;
              var b = e.beat != null ? +e.beat : (e.start != null ? +e.start : NaN);
              var l = e.len != null ? +e.len : (e.duration != null ? +e.duration : 0);
              if (isFinite(b)) { any = true; if (b + (isFinite(l) ? l : 0) > maxEnd) maxEnd = b + (isFinite(l) ? l : 0); }
            });
          }
        });
      });
      if (!any || !(maxEnd > 0)) return null;
      return Math.max(1, Math.ceil(maxEnd / bpb - 1e-6));
    } catch (e) { return null; }
  }
  /* The Arranger's timeline is the larger of its stored length and (last clip end + 4 bars of
     scroll padding). So when the timeline is exactly the clip end + 4, the padding is what makes
     it longer and the musical length is the clip end. When the timeline is longer than that, the
     song's own timeline length (e.g. a fresh 32-bar song with a 1-bar starter clip) is reported,
     exactly as before. */
  function reportedBars(snap) {
    var tl = parseInt(snap && snap.timelineBars, 10) || 8;
    var mb = musicalBars(snap);
    if (mb == null) return tl;
    return tl <= mb + 4 ? mb : tl;
  }
  function displayBars(meta) {
    try {
      var snap = meta && meta.id ? loadProjectData(meta.id) : null;
      if (snap) return reportedBars(snap);
    } catch (e) {}
    return meta ? meta.bars : 8;
  }

  function readMeter() {
    try {
      var ag = AG();
      if (ag && typeof ag.getState === 'function') {
        var st = ag.getState();
        if (st && st.meter) return st.meter;
      }
    } catch (e) {}
    try {
      return localStorage.getItem(METER_KEY) || '4/4';
    } catch (e) { return '4/4'; }
  }

  function captureLiveSnapshot(meta) {
    var L = lab();
    var P = (L && typeof L.getP === 'function') ? clone(L.getP()) : null;
    var tracks = (L && typeof L.getTracks === 'function') ? clone(L.getTracks()) : null;
    var meq = (L && typeof L.getMEQ === 'function') ? clone(L.getMEQ()) : null;
    var kit = (L && typeof L.getDrumKit === 'function') ? L.getDrumKit() : 'Spark Kit';

    if (!P || !tracks) {
      try {
        var leg = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
        if (leg) {
          P = P || leg.P;
          tracks = tracks || leg.tracks;
          meq = meq || leg.meq;
          kit = kit || leg.kit || 'Spark Kit';
        }
      } catch (e) {}
    }

    P = P || { key: 0, scale: 'Major', prog: 'I–V–vi–IV (pop)', tempo: 96 };
    tracks = Array.isArray(tracks) ? tracks : [];
    meq = meq || { cut: 20, low: 0, mid: 0, high: 0, polish: false };

    var prod = null;
    try {
      var songObj = L && typeof L.getSONG === 'function' ? L.getSONG() : null;
      if (songObj && songObj.layersLoaded && Array.isArray(songObj.tracks)) {
        prod = clone({
          tracks: songObj.tracks,
          totalSteps: songObj.totalSteps,
          sections: songObj.sections
        });
      }
    } catch (e) {}

    var lyrics = window.galaSparkLyrics ? clone(window.galaSparkLyrics) : null;
    var now = Date.now();
    var bars = readTimelineBars();
    var meter = readMeter();
    var audioArrangements = null;
    try {
      var audioNow = L && typeof L.getAudioLayers === 'function' ? (L.getAudioLayers() || []) : [];
      if (audioNow.some(function (A) { return A && Array.isArray(A.sdClips); })) {
        audioArrangements = audioNow.map(function (A, i) {
          return { index: i, name: A.name, sdClips: Array.isArray(A.sdClips) ? clone(A.sdClips) : null, startBeat: A.startBeat || 0 };
        });
      }
    } catch (e) {}

    var captured = {
      version: 1,
      id: meta ? meta.id : uidNow(),
      title: meta ? meta.title : 'Untitled Song',
      createdAt: (meta && meta.createdAt) ? meta.createdAt : now,
      updatedAt: now,
      P: P,
      tracks: tracks,
      meq: meq,
      kit: kit || 'Spark Kit',
      song: lyrics,
      prod: prod,
      timelineBars: bars,
      meter: meter
    };
    if (audioArrangements) captured.audioArrangements = audioArrangements;
    return captured;
  }

  function metaFromSnapshot(snap, prev) {
    var P = snap.P || { key: 0, scale: 'Major', prog: 'I–V–vi–IV (pop)', tempo: 96 };
    var tracks = Array.isArray(snap.tracks) ? snap.tracks : [];
    return {
      id: snap.id,
      title: String(snap.title || (prev && prev.title) || 'Untitled Song').trim() || 'Untitled Song',
      createdAt: snap.createdAt || (prev && prev.createdAt) || Date.now(),
      updatedAt: snap.updatedAt || Date.now(),
      bpm: parseInt(P.tempo, 10) || 96,
      key: parseInt(P.key, 10) || 0,
      scale: P.scale || 'Major',
      prog: P.prog || 'I–V–vi–IV (pop)',
      trackCount: tracks.length,
      bars: reportedBars(snap),
      syncedAt: (prev && prev.syncedAt) || 0,
      cloudSynced: !!(prev && prev.cloudSynced),
      dirty: (prev && typeof prev.dirty === 'boolean') ? prev.dirty : true
    };
  }

  function buildFreshSnapshot(opts) {
    opts = opts || {};
    var now = Date.now();
    var tempo = Math.max(60, Math.min(200, parseInt(opts.bpm, 10) || 120));
    var key = Math.max(0, Math.min(11, parseInt(opts.key, 10) || 0));
    var scale = opts.scale || 'Major';
    var prog = opts.prog || 'I–V–vi–IV (pop)';
    var P = { key: key, scale: scale, prog: prog, tempo: tempo };

    var defaultEq = function () { return { lo: 0, mid: 0, hi: 0 }; };
    var defaultFx = function () { return { name: 'off', amt: 0.4 }; };
    var emptyDrums = function () {
      var d = {};
      ['kick', 'snare', 'hat', 'clap', 'tom', 'perc', 'rim', 'cym'].forEach(function (k) {
        d[k] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      });
      d.kick[0] = 1; d.kick[8] = 1;
      d.snare[4] = 1; d.snare[12] = 1;
      d.hat[0] = 1; d.hat[2] = 1; d.hat[4] = 1; d.hat[6] = 1; d.hat[8] = 1; d.hat[10] = 1; d.hat[12] = 1; d.hat[14] = 1;
      return d;
    };
    var mkTr = function (inst, role) {
      return {
        id: Math.random().toString(36).slice(2, 8),
        inst: inst,
        role: role,
        vol: 0.8,
        mute: false,
        solo: false,
        drums: role === 'drums' ? emptyDrums() : null,
        events: role === 'drums' ? null : [],
        eq: defaultEq(),
        fx: defaultFx()
      };
    };

    var tracks = [
      mkTr('Spark Kit', 'drums'),
      mkTr('Rocket Bass', 'bass'),
      mkTr('Comet Keys', 'chords'),
      mkTr('Star Lead', 'melody')
    ];

    return {
      version: 1,
      id: uidNow(),
      title: String(opts.title || 'New Spark Song').trim() || 'New Spark Song',
      createdAt: now,
      updatedAt: now,
      P: P,
      tracks: tracks,
      meq: { cut: 20, low: 0, mid: 0, high: 0, polish: false },
      kit: 'Spark Kit',
      song: null,
      prod: null,
      timelineBars: 8,
      meter: '4/4'
    };
  }

  /* HB-116: pause autosave while songs switch so a pending autosave can never write one song's
     live state under another song's id. */
  function pauseAutoSave() {
    if (state.dirtySaveTimer) { clearTimeout(state.dirtySaveTimer); state.dirtySaveTimer = null; }
  }

  /* Keep autosave paused briefly after a switch so late re-render saves from the old song are ignored. */
  function endSwitchGuard() {
    pauseAutoSave();
    if (state.switchGuardTimer) clearTimeout(state.switchGuardTimer);
    state.switchGuardTimer = setTimeout(function () {
      state.switchGuardTimer = null;
      state.switchGuard = false;
      pauseAutoSave();
    }, 700);
  }

  /* Single notification point for every project load: Projects open/import,
     cloud restore, autosave restore and reload-based file opens (.sparkproject,
     .jam, Float and albums). */
  var projectEventsReady = false, pendingProjectLoad = null, projectLoadCount = 0;
  function liveProjectSnapshot() {
    var L = lab(), song = null;
    try { song = L && typeof L.getSONG === 'function' ? L.getSONG() : null; } catch (e) {}
    return {
      tracks: L && typeof L.getTracks === 'function' ? (L.getTracks() || []).slice() : [],
      prod: song && Array.isArray(song.tracks) ? { tracks: song.tracks.slice() } : null
    };
  }
  function announceProjectLoaded(snap, source) {
    projectLoadCount++;
    var detail = { snap: snap || liveProjectSnapshot(), source: source || 'projects' };
    if (!projectEventsReady) { pendingProjectLoad = detail; return; }
    try { window.dispatchEvent(new CustomEvent('spark:project-loaded', { detail: detail })); } catch (e) {}
  }
  function startProjectLoadNotifications() {
    /* Wait until every DOMContentLoaded handler has registered its listeners. */
    setTimeout(function () {
      projectEventsReady = true;
      var pending = pendingProjectLoad;
      pendingProjectLoad = null;
      if (pending) announceProjectLoaded(pending.snap, pending.source);
      else {
        var opening = false;
        try { opening = !!localStorage.getItem('spark.project.open'); } catch (e) {}
        announceProjectLoaded(null, opening ? 'engine-open-file' : 'autosave');
      }
    }, 0);
  }

  function applySnapshotToLive(snap) {
    if (!snap) return;
    snap = clone(snap) || snap;
    pauseAutoSave();
    state.switching = true;
    try {
      var L = lab();
      var sd = SD();
      var ag = AG();

      // 1. Stop any active playback cleanly
      try { if (L && typeof L.stopJam === 'function') L.stopJam(); } catch (e) {}
      try { if (sd && typeof sd.stop === 'function') sd.stop(); } catch (e) {}
      // Close Mixer FX modal if open so stale track doesn't stay bound
      try { if (window.sparkMixerFxV1 && typeof window.sparkMixerFxV1.close === 'function') window.sparkMixerFxV1.close(); } catch (e) {}

      // 2. Replace P in-place
      if (L && typeof L.getP === 'function' && snap.P) {
        var liveP = L.getP();
        if (liveP) {
          liveP.key = parseInt(snap.P.key, 10) || 0;
          liveP.scale = canonicalScale(snap.P.scale);
          liveP.prog = snap.P.prog || 'I–V–vi–IV (pop)';
          liveP.tempo = parseInt(snap.P.tempo, 10) || 96;
        }
      }

      // 3. Replace tracks array in-place (preserving closure reference)
      if (L && typeof L.getTracks === 'function') {
        var liveTracks = L.getTracks();
        if (Array.isArray(liveTracks)) {
          liveTracks.length = 0;
          var incoming = clone(snap.tracks || []) || [];
          for (var i = 0; i < incoming.length; i++) {
            var t = incoming[i];
            try { if (typeof L.eqOf === 'function') L.eqOf(t); } catch (e) {}
            try { if (typeof L.fxOf === 'function') L.fxOf(t); } catch (e) {}
            liveTracks.push(t);
          }
        }
      }

      // 4. Restore MEQ & drum kit
      if (L && typeof L.setMEQ === 'function' && snap.meq) {
        var m = snap.meq;
        L.setMEQ({
          cut: m.cut != null ? m.cut : 20,
          low: m.low || 0,
          mid: m.mid || 0,
          high: m.high || 0,
          polish: !!m.polish
        });
        try { if (typeof L.applyMaster === 'function') L.applyMaster(); } catch (e) {}
      }
      if (L && typeof L.setDrumKit === 'function') {
        try { L.setDrumKit(snap.kit || 'Spark Kit'); } catch (e) {}
      }

      // 5. Restore lyrics & production layers
      window.galaSparkLyrics = snap.song ? clone(snap.song) : null;
      try {
        var songObj = L && typeof L.getSONG === 'function' ? L.getSONG() : null;
        if (songObj) {
          if (snap.prod && Array.isArray(snap.prod.tracks) && snap.prod.tracks.length) {
            songObj.tracks = clone(snap.prod.tracks);
            songObj.totalSteps = snap.prod.totalSteps || 128;
            songObj.sections = clone(snap.prod.sections || []);
            songObj.layersLoaded = true;
          } else {
            songObj.tracks = [];
            songObj.layersLoaded = false;
          }
        }
      } catch (e) {}

      // 6. Restore timeline bars & meter
      var bars = parseInt(snap.timelineBars, 10) || 8;
      var meter = snap.meter || '4/4';
      try { localStorage.setItem(BARS_KEY, String(bars)); } catch (e) {}
      /* HB-116: the Arranger keeps its timeline length in memory and only ever grows it, so loading a
         shorter song used to keep the previous (longer) song's bar count on screen, and the next
         autosave then wrote that longer count into the shorter song. Set it exactly. */
      try { if (ag && typeof ag.setTimelineBars === 'function') ag.setTimelineBars(bars); } catch (e) {}
      try { localStorage.setItem(METER_KEY, meter); } catch (e) {}
      try { if (ag && typeof ag.setMeter === 'function') ag.setMeter(meter); } catch (e) {}

      // 7. Keep galaSparkDJV1 in sync so reload matches active project
      try {
        var legacyPayload = {
          P: snap.P,
          tracks: snap.tracks,
          meq: snap.meq,
          kit: snap.kit || 'Spark Kit'
        };
        if (snap.song) legacyPayload.song = snap.song;
        if (snap.prod) legacyPayload.prod = snap.prod;
        localStorage.setItem(LEGACY_KEY, JSON.stringify(legacyPayload));
      } catch (e) {}

      // 8. Sync DOM inputs & headers
      var P = snap.P || { key: 0, scale: 'Major', prog: 'I–V–vi–IV (pop)', tempo: 96 };
      var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val; };
      var setTxt = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
      setVal('keySel', String(P.key));
      setVal('scaleSel', canonicalScale(P.scale));
      setVal('progSel', String(P.prog));
      setVal('tempo', String(P.tempo));
      setTxt('bpm', P.tempo + ' BPM');
      setVal('sdTempo', String(P.tempo));
      setVal('sdTempoP', String(P.tempo));
      var kl = keyDisplayLabel(P.key, P.scale);
      setTxt('sdKey', kl);
      setTxt('sdKeyP', kl);

      if (Array.isArray(snap.audioArrangements) && L && typeof L.getAudioLayers === 'function') {
        var liveAudio = L.getAudioLayers() || [];
        snap.audioArrangements.forEach(function (entry) {
          if (!entry || !Array.isArray(entry.sdClips)) return;
          var A = liveAudio[entry.index];
          if (!A || A.name !== entry.name) A = liveAudio.filter(function (x) { return x && x.name === entry.name; })[0];
          if (A) { A.sdClips = clone(entry.sdClips); A.startBeat = entry.startBeat || 0; }
        });
      }

      if (Array.isArray(snap.audioArrangements) && L && typeof L.saveAudioClipMetadata === 'function') {
        try { L.saveAudioClipMetadata(); } catch (e) {}
      }

      // 9. Re-render Spark UI
      try { if (L && typeof L.renderTracks === 'function') L.renderTracks(); } catch (e) {}
      try { if (sd && typeof sd.renderArrange === 'function') sd.renderArrange(); } catch (e) {}
      try { if (sd && typeof sd.renderMixer === 'function') sd.renderMixer(); } catch (e) {}
      try { if (sd && typeof sd.renderLoop === 'function') sd.renderLoop(); } catch (e) {}
      try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    } finally {
      state.switching = false;
    }
    /* HB-116: a loaded or new song always starts with Section Select OFF and no Section Select banner. */
    try { if (window.sparkSectionSelectV1 && typeof window.sparkSectionSelectV1.setActive === 'function') window.sparkSectionSelectV1.setActive(false); } catch (e) {}
    updateTopBarLabels();
    announceProjectLoaded(snap, 'projects');
  }

  /* ==================== SAVE & MIGRATION ==================== */
  /* HB-116 polish: a Mixer FX rack state that is still completely at its defaults (nothing
     switched on) carries no user edit. Spark attaches one to whichever track is selected, so it
     can hop between tracks during load/hydration; ignore such default states when deciding
     whether a save actually changed the song. */
  function isDefaultMfx(m) {
    if (!m || typeof m !== 'object') return true;
    if (m.bypass) return false;
    if (m.preset && m.preset !== 'custom') return false;
    var mods = ['autotune', 'pitchshift', 'filter', 'eq', 'comp', 'reverb', 'delay', 'color'];
    for (var i = 0; i < mods.length; i++) { if (m[mods[i]] && m[mods[i]].on) return false; }
    if (m.autotune && m.autotune.harmony && m.autotune.harmony !== 'off') return false;
    var eq = m.eq;
    if (eq && ((+eq.low || 0) !== 0 || (+eq.mid || 0) !== 0 || (+eq.high || 0) !== 0)) return false;
    var ps = m.pitchshift;
    if (ps && ((+ps.semitones || 0) !== 0 || (+ps.cents || 0) !== 0)) return false;
    return true;
  }
  function normalizeForCompare(snap) {
    delete snap.updatedAt;
    var lists = [];
    if (Array.isArray(snap.tracks)) lists.push(snap.tracks);
    if (snap.prod && Array.isArray(snap.prod.tracks)) lists.push(snap.prod.tracks);
    lists.forEach(function (tracks) {
      tracks.forEach(function (tr) { if (tr && tr.mfx && isDefaultMfx(tr.mfx)) delete tr.mfx; });
    });
  }

  function saveActiveNow(opts) {
    opts = opts || {};
    if (state.switching || !state.activeId) return null;
    var meta = findMeta(state.activeId);
    if (!meta) return null;
    var snap = captureLiveSnapshot(meta);
    snap.id = meta.id;
    /* HB-121: active song body missing locally but safely in Spark Cloud, and the live engine
       holds nothing musical (blank shell). Do not save/mark dirty; restore from cloud instead. */
    if ((meta.cloudSynced || meta.syncedAt) && !hasNoteContent(snap)) {
      var memOrLocal = loadProjectData(meta.id);
      if (rawBodyMissing(meta.id) || isBlankShell(memOrLocal, meta)) {
        if (memOrLocal && hasNoteContent(memOrLocal) && !isBlankShell(memOrLocal, meta)) {
          saveProjectData(meta.id, memOrLocal); // keep the in-memory copy instead of a blank shell
          return memOrLocal;
        }
        restoreActiveFromCloud(meta.id);
        return null;
      }
    }
    /* HB-116 polish: opening My Songs / switching songs saves the live song first. When nothing
       actually changed since the stored copy, keep its Synced / Local state instead of
       downgrading a synced song to Local. Real edits change the content and still mark it dirty. */
    var unchanged = false;
    var stored = null;
    try {
      stored = loadProjectData(meta.id);
      /* Audio decodes asynchronously at startup. Keep the saved arrangement until it is available. */
      if (!snap.audioArrangements && stored && Array.isArray(stored.audioArrangements)) {
        var currentAudio = lab() && typeof lab().getAudioLayers === 'function' ? (lab().getAudioLayers() || []) : [];
        if (!currentAudio.length) snap.audioArrangements = clone(stored.audioArrangements);
      }
      if (stored) {
        var a = clone(stored), b = clone(snap);
        if (a && b) {
          normalizeForCompare(a); normalizeForCompare(b);
          unchanged = JSON.stringify(a) === JSON.stringify(b);
        }
      }
    } catch (e) { unchanged = false; }
    var forceDirty = !!opts.forceDirty;
    if (unchanged && !forceDirty && stored && stored.updatedAt) snap.updatedAt = stored.updatedAt;
    else snap.updatedAt = Math.max(Date.now(), (meta.updatedAt || 0) + 1);
    saveProjectData(meta.id, snap);
    var updated = metaFromSnapshot(snap, meta);
    if (unchanged && !forceDirty) {
      updated.dirty = !!meta.dirty;
      updated.cloudSynced = !!meta.cloudSynced;
      updated.updatedAt = meta.updatedAt || updated.updatedAt;
    } else {
      updated.dirty = true;
      updated.cloudSynced = false;
      updated.updatedAt = snap.updatedAt;
    }
    var idx = state.projects.indexOf(meta);
    if (idx >= 0) state.projects[idx] = updated;
    saveIndex();
    updateTopBarLabels();
    if (!opts.skipCloud) {
      if (opts.pushNow && readAuthSession()) {
        if (state.cloudPushTimer) { clearTimeout(state.cloudPushTimer); state.cloudPushTimer = null; }
        syncNow({ silent: true });
      } else {
        scheduleCloudPush();
      }
    }
    if (state.open) renderModalBody();
    return snap;
  }

  function scheduleAutoSave() {
    if (state.switching || state.switchGuard || !state.initialized) return;
    if (state.dirtySaveTimer) clearTimeout(state.dirtySaveTimer);
    state.dirtySaveTimer = setTimeout(function () {
      state.dirtySaveTimer = null;
      if (window.galaSparkPlaying) { scheduleAutoSave(); return; }
      saveActiveNow();
    }, window.galaSparkPlaying ? 1500 : 500);
  }

  function scheduleCloudPush() {
    if (state.cloudPushTimer) clearTimeout(state.cloudPushTimer);
    state.cloudPushTimer = setTimeout(function () {
      state.cloudPushTimer = null;
      if (readAuthSession()) syncNow({ silent: true });
    }, 1800);
  }

  function hookSaveProj() {
    var L = lab();
    if (L && typeof L.saveProj === 'function' && !L.saveProj.__sprojWrapped) {
      var orig = L.saveProj;
      /* HB-122: while the song plays, coalesce repeated whole-project saves (e.g. every fader
         input event) into one write shortly after the last change, and flush on stop/close. */
      var spPending = false, spTimer = null, spLab = L;
      function spFlush() {
        if (spTimer) { clearTimeout(spTimer); spTimer = null; }
        if (!spPending) return;
        spPending = false;
        try { orig.call(spLab); } catch (e) {}
        scheduleAutoSave();
      }
      function spArm() {
        if (spTimer) clearTimeout(spTimer);
        spTimer = setTimeout(function () {
          spTimer = null;
          if (!spPending) return;
          if (window.galaSparkPlaying) { spArm(); return; }
          spFlush();
        }, 600);
      }
      window.addEventListener('pagehide', spFlush);
      window.addEventListener('beforeunload', spFlush);
      document.addEventListener('visibilitychange', function () { if (document.hidden) spFlush(); });
      var wrapped = function () {
        if (window.galaSparkPlaying) { spPending = true; spArm(); return; }
        if (spPending) { spPending = false; if (spTimer) { clearTimeout(spTimer); spTimer = null; } }
        var r = orig.apply(this, arguments);
        scheduleAutoSave();
        return r;
      };
      wrapped.__sprojWrapped = true;
      L.saveProj = wrapped;
    }
  }

  function ensureMigrated() {
    state.projects = loadIndex();
    var activeId = null;
    try { activeId = localStorage.getItem(ACTIVE_KEY); } catch (e) {}

    if (state.projects.length === 0) {
      // First-time zero-loss migration of whatever is in galaSparkDJV1 / live session
      var initialTitle = 'My First Spark Song';
      try {
        if (window.galaSparkLyrics && window.galaSparkLyrics.title) {
          initialTitle = String(window.galaSparkLyrics.title).trim() || initialTitle;
        }
      } catch (e) {}
      var firstMeta = { id: uidNow(), title: initialTitle, createdAt: Date.now() };
      var firstSnap = captureLiveSnapshot(firstMeta);
      saveProjectData(firstSnap.id, firstSnap);
      var m = metaFromSnapshot(firstSnap, { dirty: true, cloudSynced: false });
      state.projects = [m];
      state.activeId = m.id;
      saveIndex();
      try { localStorage.setItem(ACTIVE_KEY, m.id); } catch (e) {}
    } else {
      if (!activeId || !findMeta(activeId)) {
        activeId = state.projects[0].id;
        try { localStorage.setItem(ACTIVE_KEY, activeId); } catch (e) {}
      }
      state.activeId = activeId;
      // Ensure active project has data stored
      var am0 = findMeta(activeId);
      var storedActive = loadProjectData(activeId);
      if (!storedActive || isBlankShell(storedActive, am0)) {
        var am = am0;
        var snap = captureLiveSnapshot(am);
        /* HB-121: the active song body was evicted from localStorage (quota) and it lives in
           Spark Cloud. Never replace it with a blank/live shell; restore it from the cloud. */
        if (am && (am.cloudSynced || am.syncedAt) && !hasNoteContent(snap)) {
          state.pendingActiveRestore = activeId;
          if (storedActive) removeProjectData(activeId);
        } else {
          saveProjectData(activeId, snap);
        }
      } else if (!state.pendingActiveRestore) {
        /* HB-121: the engine boots from galaSparkDJV1. If that copy is gone (quota eviction) while the
           active song body is intact, load the stored body instead of leaving a blank live shell
           that a later autosave would write back over the song. */
        var liveNow = captureLiveSnapshot(am0);
        if (!hasNoteContent(liveNow) && hasNoteContent(storedActive)) {
          state.bootApplyStored = storedActive;
        }
      }
    }
  }

  /* ==================== FIREBASE AUTH + FIRESTORE REST SYNC ==================== */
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
    if (typeof s.expiresAt === 'number' && s.expiresAt > Date.now() + 60000) {
      return Promise.resolve(s);
    }
    return fetch(SECURE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken)
    }).then(function (res) {
      if (!res.ok) throw new Error('AUTH_REFRESH_FAILED');
      return res.json();
    }).then(function (r) {
      var ns = {
        idToken: r.id_token || s.idToken,
        refreshToken: r.refresh_token || s.refreshToken,
        expiresAt: Date.now() + (parseInt(r.expires_in, 10) || 3600) * 1000,
        email: s.email || '',
        displayName: s.displayName || '',
        localId: r.user_id || s.localId
      };
      try { localStorage.setItem(SESSION_KEY, JSON.stringify(ns)); } catch (e) {}
      return ns;
    }).catch(function () { return null; });
  }

  function toFirestoreDoc(snap) {
    var P = snap.P || { key: 0, scale: 'Major', prog: 'I–V–vi–IV (pop)', tempo: 96 };
    var payload = JSON.stringify({
      P: P,
      tracks: snap.tracks || [],
      meq: snap.meq || { cut: 20, low: 0, mid: 0, high: 0, polish: false },
      kit: snap.kit || 'Spark Kit',
      song: snap.song || null,
      prod: snap.prod || null,
      timelineBars: snap.timelineBars || 8,
      meter: snap.meter || '4/4'
    });
    return {
      fields: {
        id: { stringValue: String(snap.id) },
        title: { stringValue: String(snap.title || 'Untitled Song') },
        createdAt: { integerValue: String(Math.round(snap.createdAt || Date.now())) },
        updatedAt: { integerValue: String(Math.round(snap.updatedAt || Date.now())) },
        bpm: { integerValue: String(parseInt(P.tempo, 10) || 96) },
        key: { integerValue: String(parseInt(P.key, 10) || 0) },
        scale: { stringValue: String(P.scale || 'Major') },
        prog: { stringValue: String(P.prog || 'I–V–vi–IV (pop)') },
        trackCount: { integerValue: String(Array.isArray(snap.tracks) ? snap.tracks.length : 0) },
        bars: { integerValue: String(reportedBars(snap)) },
        payload: { stringValue: payload }
      }
    };
  }

  function fromFirestoreDoc(doc) {
    if (!doc || !doc.fields) return null;
    var f = doc.fields;
    var str = function (k, d) { return (f[k] && f[k].stringValue != null) ? f[k].stringValue : d; };
    var num = function (k, d) {
      if (!f[k]) return d;
      var v = f[k].integerValue != null ? f[k].integerValue : f[k].doubleValue;
      return v != null ? Number(v) : d;
    };
    var id = str('id', '');
    if (!id && doc.name) {
      var parts = doc.name.split('/');
      id = parts[parts.length - 1] || '';
    }
    if (!id) return null;
    var payload = {};
    try { payload = JSON.parse(str('payload', '{}')); } catch (e) { payload = {}; }
    return {
      version: 1,
      id: id,
      title: str('title', 'Untitled Song'),
      createdAt: num('createdAt', Date.now()),
      updatedAt: num('updatedAt', Date.now()),
      P: payload.P || { key: num('key', 0), scale: str('scale', 'Major'), prog: str('prog', 'I–V–vi–IV (pop)'), tempo: num('bpm', 96) },
      tracks: Array.isArray(payload.tracks) ? payload.tracks : [],
      meq: payload.meq || { cut: 20, low: 0, mid: 0, high: 0, polish: false },
      kit: payload.kit || 'Spark Kit',
      song: payload.song || null,
      prod: payload.prod || null,
      timelineBars: payload.timelineBars || num('bars', 8),
      meter: payload.meter || '4/4'
    };
  }

  function fsFetch(url, session, opts) {
    opts = opts || {};
    var headers = Object.assign({ 'Authorization': 'Bearer ' + session.idToken }, opts.headers || {});
    if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    return fetch(url, { method: opts.method || 'GET', headers: headers, body: opts.body });
  }

  function pushOneProject(session, snap) {
    var url = FS_BASE + '/users/' + encodeURIComponent(session.localId) + '/projects/' + encodeURIComponent(snap.id);
    return fsFetch(url, session, { method: 'PATCH', body: JSON.stringify(toFirestoreDoc(snap)) }).then(function (res) {
      if (!res.ok) throw new Error('FS_PATCH_' + res.status);
      return true;
    });
  }

  function deleteCloudProject(id) {
    return getValidSession().then(function (session) {
      if (!session) return false;
      var url = FS_BASE + '/users/' + encodeURIComponent(session.localId) + '/projects/' + encodeURIComponent(id);
      return fsFetch(url, session, { method: 'DELETE' }).then(function (res) {
        return res.ok || res.status === 404;
      }).catch(function () { return false; });
    });
  }

  /* HB-121: follow Firestore nextPageToken so every page of songs is pulled (large libraries
     of full-length songs are split across pages by the per-response payload limit). */
  function listAllCloudDocs(session) {
    var base = FS_BASE + '/users/' + encodeURIComponent(session.localId) + '/projects?pageSize=100';
    var all = [];
    var pages = 0;
    var MAX_PAGES = 50; // safety cap: 5,000 songs
    function next(pageToken) {
      var url = base + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
      return fsFetch(url, session).then(function (res) {
        if (!res.ok) throw new Error('FS_LIST_' + res.status);
        return res.json();
      }).then(function (body) {
        pages++;
        if (body && Array.isArray(body.documents)) {
          for (var i = 0; i < body.documents.length; i++) all.push(body.documents[i]);
        }
        var tok = body && body.nextPageToken;
        if (tok && pages < MAX_PAGES && tok !== pageToken) return next(tok);
        return all;
      });
    }
    return next(null);
  }

  /* HB-121: fetch a single song body from Spark Cloud (used when its localStorage copy was evicted). */
  function fetchOneProject(session, id) {
    if (!session || !id) return Promise.resolve(null);
    var url = FS_BASE + '/users/' + encodeURIComponent(session.localId) + '/projects/' + encodeURIComponent(id);
    return fsFetch(url, session).then(function (res) {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('FS_GET_' + res.status);
      return res.json();
    }).then(function (doc) {
      return doc ? fromFirestoreDoc(doc) : null;
    });
  }

  var restoringActive = {};
  function restoreActiveFromCloud(id) {
    if (!id || restoringActive[id]) return Promise.resolve(false);
    restoringActive[id] = true;
    return getValidSession().then(function (session) {
      if (!session) return false;
      return fetchOneProject(session, id).then(function (snap) {
        if (!snap) return false;
        var m = findMeta(id);
        if (!m) return false;
        var cur = loadProjectData(id);
        if (cur && !isBlankShell(cur, m)) return true;
        saveProjectData(id, snap);
        m.dirty = false;
        m.cloudSynced = true;
        m.syncedAt = Date.now();
        saveIndex();
        if (state.pendingActiveRestore === id) state.pendingActiveRestore = null;
        if (id === state.activeId) applySnapshotToLive(snap);
        if (state.open) renderModalBody();
        return true;
      });
    }).catch(function () { return false; }).then(function (ok) {
      delete restoringActive[id];
      return ok;
    });
  }

  function syncNow(opts) {
    opts = opts || {};
    if (state.syncing) return Promise.resolve({ status: 'busy' });
    state.syncing = true;
    state.syncStatus = 'syncing';
    state.syncMessage = 'Syncing with Spark Cloud…';
    updateTopBarLabels();
    if (state.open) renderModalBody();

    return getValidSession().then(function (session) {
      if (!session) {
        state.syncing = false;
        state.syncStatus = 'local';
        state.syncMessage = 'Sign in to sync projects across mobile & desktop';
        updateTopBarLabels();
        if (state.open) renderModalBody();
        return { status: 'local' };
      }

      // Flush active project locally first
      saveActiveNow({ skipCloud: true });

      return listAllCloudDocs(session).then(function (cloudDocs) {
        var cloudMap = {};
        var deletedSet = loadDeletedSet();
        var activeNeedsReload = false;

        // 1. Pull newer or missing cloud projects (with strict overwrite protection)
        cloudDocs.forEach(function (doc) {
          var snap = fromFirestoreDoc(doc);
          if (!snap) return;
          cloudMap[snap.id] = snap;
          if (deletedSet[snap.id] && deletedSet[snap.id] >= (snap.updatedAt || 0)) {
            deleteCloudProject(snap.id);
            return;
          }
          var local = findMeta(snap.id);
          if (!local) {
            saveProjectData(snap.id, snap);
            var nm = metaFromSnapshot(snap, { syncedAt: Date.now(), cloudSynced: true, dirty: false });
            state.projects.push(nm);
            return;
          }
          var localSnap = loadProjectData(local.id);
          var localHasContent = hasMusicalContent(localSnap);
          var cloudHasContent = hasMusicalContent(snap);

          // CRITICAL GUARD: NEVER allow an empty/blank-shell cloud doc to overwrite a non-empty local arrangement,
          // and NEVER overwrite dirty local musical edits with a cloud copy. Push local instead!
          if (localHasContent && (!cloudHasContent || local.dirty)) {
            var bumpedAt = Math.max(Date.now(), (local.updatedAt || 0) + 1, (snap.updatedAt || 0) + 1000);
            if (localSnap) {
              localSnap.updatedAt = bumpedAt;
              saveProjectData(local.id, localSnap);
              var refreshed = metaFromSnapshot(localSnap, local);
              refreshed.updatedAt = bumpedAt;
              refreshed.dirty = true;
              refreshed.cloudSynced = false;
              var lidx = state.projects.indexOf(local);
              if (lidx >= 0) state.projects[lidx] = refreshed;
            } else {
              local.dirty = true;
              local.updatedAt = bumpedAt;
            }
            return;
          }

          /* HB-121: local body evicted from localStorage -> restore it from cloud even when the
             cloud copy is not newer. (A dirty body that still exists locally keeps overwrite protection.) */
          var localBodyMissing = !localSnap || (isBlankShell(localSnap, local) && hasMusicalContent(snap));
          if (localBodyMissing || ((snap.updatedAt || 0) > (local.updatedAt || 0) && !local.dirty)) {
            saveProjectData(snap.id, snap);
            var um = metaFromSnapshot(snap, { syncedAt: Date.now(), cloudSynced: true, dirty: false });
            var idx = state.projects.indexOf(local);
            if (idx >= 0) state.projects[idx] = um;
            if (snap.id === state.activeId) activeNeedsReload = snap;
          }
        });

        // 2. Push newer, dirty, or richer local projects to cloud
        var pushes = [];
        state.projects.forEach(function (m) {
          var c = cloudMap[m.id];
          var snap = loadProjectData(m.id);
          if (snap) {
            m.bars = reportedBars(snap);
            m.trackCount = Array.isArray(snap.tracks) ? snap.tracks.length : m.trackCount;
          }
          var localRicher = snap && c && hasMusicalContent(snap) && !hasMusicalContent(c);
          if (!c || m.dirty || localRicher || (m.updatedAt || 0) > (c.updatedAt || 0)) {
            if (snap) {
              if (c && (snap.updatedAt || 0) <= (c.updatedAt || 0)) {
                snap.updatedAt = Math.max(Date.now(), (c.updatedAt || 0) + 1000);
                m.updatedAt = snap.updatedAt;
                saveProjectData(m.id, snap);
              }
              pushes.push(pushOneProject(session, snap).then(function () {
                m.cloudSynced = true;
                m.dirty = false;
                m.syncedAt = Date.now();
              }));
            }
          } else {
            m.cloudSynced = true;
            m.dirty = false;
            m.syncedAt = m.syncedAt || Date.now();
          }
        });

        return Promise.all(pushes).then(function () {
          saveIndex();
          if (state.pendingActiveRestore && loadProjectData(state.pendingActiveRestore)) state.pendingActiveRestore = null;
          if (activeNeedsReload) applySnapshotToLive(activeNeedsReload);
          else if (state.pendingActiveRestore && state.pendingActiveRestore === state.activeId) {
            restoreActiveFromCloud(state.pendingActiveRestore);
          }
          state.syncing = false;
          state.syncStatus = 'synced';
          state.lastSyncAt = Date.now();
          state.syncMessage = 'Synced across devices · ' + fmtTime(state.lastSyncAt);
          updateTopBarLabels();
          if (state.open) renderModalBody();
          return { status: 'synced', count: state.projects.length };
        });
      });
    }).catch(function () {
      state.syncing = false;
      state.syncStatus = 'offline';
      state.syncMessage = 'Saved locally · cloud sync will retry when online';
      updateTopBarLabels();
      if (state.open) renderModalBody();
      return { status: 'offline' };
    });
  }

  /* ==================== PROJECT CRUD ==================== */
  function finishOpenProject(id, snap, opts) {
    pauseAutoSave();
    state.switchGuard = true;
    state.activeId = id;
    try { localStorage.setItem(ACTIVE_KEY, id); } catch (e) {}
    applySnapshotToLive(snap);
    endSwitchGuard();
    if (!opts.keepOpen) closeModal();
    else renderModalBody();
    return true;
  }

  function openProject(id, opts) {
    opts = opts || {};
    var meta = findMeta(id);
    if (!meta) return false;
    var seq = ++state.openSeq;
    if (state.activeId && state.activeId !== id) {
      saveActiveNow({ skipCloud: true });
    }
    var snap = loadProjectData(id);
    if (snap) return finishOpenProject(id, snap, opts);

    /* HB-121: body was evicted from localStorage after a reload -> fetch it from Spark Cloud. */
    var title = meta.title || 'song';
    if (!meta.cloudSynced && !readAuthSession()) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showNotice("You're offline · '" + title + "' is saved in Spark Cloud. Reconnect and tap Open again.");
      return Promise.resolve(false);
    }
    showNotice("Loading '" + title + "' from Spark Cloud…");
    return getValidSession().then(function (session) {
      if (!session) {
        showNotice("Sign in to load '" + title + "' from Spark Cloud.");
        return false;
      }
      return fetchOneProject(session, id).then(function (cloudSnap) {
        if (!cloudSnap) {
          showNotice("Couldn't find '" + title + "' in Spark Cloud.");
          return false;
        }
        saveProjectData(id, cloudSnap);
        var m = findMeta(id);
        if (m && !m.dirty) {
          m.cloudSynced = true;
          m.dirty = false;
          m.bars = reportedBars(cloudSnap);
          if (Array.isArray(cloudSnap.tracks)) m.trackCount = cloudSnap.tracks.length;
          saveIndex();
        }
        if (seq !== state.openSeq) return false; // user opened another song meanwhile
        noticeText = '';
        return finishOpenProject(id, cloudSnap, opts);
      });
    }).catch(function () {
      showNotice("Couldn't load '" + title + "' from Spark Cloud · check your connection and try again.");
      return false;
    });
  }

  function createProject(opts) {
    opts = opts || {};
    if (state.activeId) saveActiveNow({ skipCloud: true });
    var snap = buildFreshSnapshot(opts);
    saveProjectData(snap.id, snap);
    var meta = metaFromSnapshot(snap, { dirty: true, cloudSynced: false });
    state.projects.unshift(meta);
    saveIndex();
    pauseAutoSave();
    state.switchGuard = true;
    state.activeId = snap.id;
    try { localStorage.setItem(ACTIVE_KEY, snap.id); } catch (e) {}
    applySnapshotToLive(snap);
    endSwitchGuard();
    state.creating = false;
    scheduleCloudPush();
    if (!opts.keepOpen) closeModal();
    else renderModalBody();
    return meta;
  }

  function renameProject(id, newTitle) {
    var title = String(newTitle || '').trim();
    if (!title) return false;
    var meta = findMeta(id);
    if (!meta) return false;
    var now = Date.now();
    meta.title = title;
    meta.updatedAt = now;
    meta.dirty = true;
    meta.cloudSynced = false;
    var snap = loadProjectData(id);
    if (snap) {
      snap.title = title;
      snap.updatedAt = now;
      saveProjectData(id, snap);
    }
    state.renamingId = null;
    saveIndex();
    updateTopBarLabels();
    scheduleCloudPush();
    if (state.open) renderModalBody();
    return true;
  }

  function duplicateProject(id) {
    if (id === state.activeId) saveActiveNow({ skipCloud: true });
    var origMeta = findMeta(id);
    var origSnap = loadProjectData(id);
    if (!origMeta) return null;
    if (!origSnap) {
      /* HB-121: source body evicted from localStorage -> fetch from Spark Cloud, then duplicate. */
      if (!readAuthSession()) return null;
      showNotice("Loading '" + (origMeta.title || 'song') + "' from Spark Cloud…");
      return getValidSession().then(function (session) {
        if (!session) return null;
        return fetchOneProject(session, id).then(function (cloudSnap) {
          if (!cloudSnap) return null;
          saveProjectData(id, cloudSnap);
          return duplicateProject(id);
        });
      }).catch(function () {
        showNotice("Couldn't load '" + (origMeta.title || 'song') + "' from Spark Cloud · check your connection and try again.");
        return null;
      });
    }
    var copy = clone(origSnap);
    var now = Date.now();
    copy.id = uidNow();
    copy.title = origMeta.title + ' (Copy)';
    copy.createdAt = now;
    copy.updatedAt = now;
    saveProjectData(copy.id, copy);
    var newMeta = metaFromSnapshot(copy, { dirty: true, cloudSynced: false });
    state.projects.unshift(newMeta);
    saveIndex();
    scheduleCloudPush();
    if (state.open) renderModalBody();
    return newMeta;
  }

  function deleteProject(id) {
    var meta = findMeta(id);
    if (!meta) return false;
    state.projects = state.projects.filter(function (m) { return m.id !== id; });
    removeProjectData(id);
    markDeletedId(id);
    deleteCloudProject(id);
    state.confirmDeleteId = null;

    if (state.projects.length === 0) {
      var fresh = buildFreshSnapshot({ title: 'New Spark Song', bpm: 120, key: 0, scale: 'Major' });
      saveProjectData(fresh.id, fresh);
      var fm = metaFromSnapshot(fresh, { dirty: true, cloudSynced: false });
      state.projects = [fm];
      state.activeId = fm.id;
      try { localStorage.setItem(ACTIVE_KEY, fm.id); } catch (e) {}
      applySnapshotToLive(fresh);
    } else if (state.activeId === id) {
      var next = state.projects[0];
      state.activeId = next.id;
      try { localStorage.setItem(ACTIVE_KEY, next.id); } catch (e) {}
      var nextSnap = loadProjectData(next.id);
      if (nextSnap) applySnapshotToLive(nextSnap);
    }

    saveIndex();
    updateTopBarLabels();
    if (state.open) renderModalBody();
    return true;
  }

  /* ==================== EXPORT / IMPORT .SPARK ==================== */
  function exportSparkJson(id) {
    var targetId = id || state.activeId;
    if (targetId === state.activeId) saveActiveNow({ skipCloud: true });
    var snap = loadProjectData(targetId);
    if (!snap) return null;
    return JSON.stringify({
      format: 'spark-project-v1',
      exportedAt: Date.now(),
      project: snap
    }, null, 2);
  }

  function downloadSparkFile(id) {
    var json = exportSparkJson(id);
    if (!json) return false;
    var meta = findMeta(id || state.activeId);
    var safeName = String((meta && meta.title) || 'spark-song')
      .toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '') || 'spark-song';
    try {
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = safeName + '.spark';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {}
      }, 250);
      return true;
    } catch (e) { return false; }
  }

  function importSparkJson(rawText, opts) {
    opts = opts || {};
    var parsed = null;
    try { parsed = JSON.parse(rawText); } catch (e) { return { ok: false, error: 'Invalid .spark file (not valid JSON).' }; }
    var snap = (parsed && parsed.project && parsed.project.P && Array.isArray(parsed.project.tracks))
      ? parsed.project
      : (parsed && parsed.P && Array.isArray(parsed.tracks) ? parsed : null);
    if (!snap) return { ok: false, error: 'Unrecognized .spark project format.' };

    if (state.activeId) saveActiveNow({ skipCloud: true });
    var imported = clone(snap);
    var now = Date.now();
    imported.id = uidNow();
    imported.version = 1;
    imported.title = String(imported.title || 'Imported Spark Song').trim() || 'Imported Spark Song';
    imported.createdAt = imported.createdAt || now;
    imported.updatedAt = now;
    clearDeletedId(imported.id);
    saveProjectData(imported.id, imported);
    var meta = metaFromSnapshot(imported, { dirty: true, cloudSynced: false });
    state.projects.unshift(meta);
    saveIndex();
    state.activeId = imported.id;
    try { localStorage.setItem(ACTIVE_KEY, imported.id); } catch (e) {}
    applySnapshotToLive(imported);
    scheduleCloudPush();
    if (!opts.keepOpen) closeModal();
    else renderModalBody();
    return { ok: true, project: meta };
  }

  /* ==================== STYLES ==================== */
  function injectStyles() {
    if (document.getElementById('sprojStyles')) return;
    var st = document.createElement('style');
    st.id = 'sprojStyles';
    st.textContent = [
      /* Top bar Projects button (Desktop) */
      '#sprojOpenBtn{display:inline-flex;align-items:center;gap:7px;min-height:44px!important;min-width:44px!important;max-width:210px;padding:0 12px;border-radius:10px;border:1.5px solid rgba(57,213,232,.48);background:linear-gradient(180deg,rgba(18,32,62,.95),rgba(10,16,34,.96));color:#e6f8ff;font:700 12px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;flex:none;white-space:nowrap;overflow:hidden;box-sizing:border-box;-webkit-user-select:none;user-select:none;touch-action:manipulation}',
      '#sprojOpenBtn:hover{border-color:#D4AF37;color:#fff;box-shadow:0 0 14px rgba(57,213,232,.28)}',
      '#sprojOpenBtn .sproj-ico{font-size:15px;flex:none}',
      '#sprojOpenBtn .sproj-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:115px;color:#F7E3A1;font-weight:800}',
      '#sprojOpenBtn .sproj-dot{width:8px;height:8px;border-radius:50%;flex:none;background:#39D5E8;box-shadow:0 0 7px #39D5E8}',
      '#sprojOpenBtn .sproj-dot.is-local{background:#D4AF37;box-shadow:0 0 7px #D4AF37}',
      '#sprojOpenBtn .sproj-dot.is-syncing{background:#66e3ff}',

      /* iPhone Header Projects button & tappable projchip */
      '#sprojOpenBtnP{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:44px!important;min-width:44px!important;padding:0 10px;border-radius:10px;border:1.5px solid rgba(57,213,232,.48);background:linear-gradient(180deg,rgba(18,32,62,.95),rgba(10,16,34,.96));color:#F7E3A1;font:800 12px/1 system-ui,-apple-system,sans-serif;cursor:pointer;flex:none;-webkit-user-select:none;user-select:none;touch-action:manipulation;box-sizing:border-box}',
      '#sdHdr .projchip{cursor:pointer;min-height:44px;display:flex;flex-direction:column;justify-content:center;-webkit-user-select:none;user-select:none}',

      /* Modal Backdrop & Shell */
      '#sprojModal{position:fixed;inset:0;z-index:2147483500;background:rgba(3,6,14,.82);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;-webkit-user-select:none;user-select:none}',
      'body #sprojModal.sproj-open,body.sd-on #sprojModal.sproj-open,#sprojModal.sproj-open{display:flex!important;visibility:visible!important;opacity:1!important}',
      '#sprojWin{width:min(1040px,100%);max-height:calc(100dvh - 24px);display:flex;flex-direction:column;border-radius:18px;border:1.5px solid rgba(212,175,55,.5);background:radial-gradient(110% 75% at 12% 0%,rgba(57,213,232,.11),transparent 55%),radial-gradient(100% 70% at 92% 0%,rgba(212,175,55,.11),transparent 52%),linear-gradient(180deg,#0c1326 0%,#060a14 100%);box-shadow:0 28px 72px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.08);color:#e8f0ff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow:hidden;box-sizing:border-box}',
      '#sprojWin *{box-sizing:border-box;-webkit-user-select:none;user-select:none}',
      '#sprojWin input,#sprojWin select{-webkit-user-select:text;user-select:text}',

      /* Header */
      '.sproj-hdr{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(212,175,55,.22);background:rgba(7,11,22,.72);flex-wrap:wrap}',
      '.sproj-brand{display:flex;flex-direction:column;gap:3px;min-width:0}',
      '.sproj-title{margin:0;font-size:18px;font-weight:800;letter-spacing:.02em;color:#F7E3A1;display:flex;align-items:center;gap:8px}',
      '.sproj-sub{font-size:12px;color:#9bb5d9;display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.sproj-sync-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid rgba(57,213,232,.35);background:rgba(12,24,48,.8);color:#9beeff}',
      '.sproj-sync-pill.is-synced{border-color:rgba(74,222,128,.45);color:#bbf7d0;background:rgba(16,44,30,.7)}',
      '.sproj-sync-pill.is-offline{border-color:rgba(251,191,36,.45);color:#fde68a;background:rgba(48,34,12,.7)}',

      '.sproj-hdr-acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.sproj-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px!important;min-width:44px!important;padding:0 14px;border-radius:10px;border:1.5px solid rgba(148,175,214,.32);background:linear-gradient(180deg,#15203b,#0c1428);color:#e8f0ff;font:700 13px/1 system-ui,-apple-system,sans-serif;cursor:pointer;touch-action:manipulation;white-space:nowrap}',
      '.sproj-btn:hover{border-color:#39D5E8;color:#fff}',
      '.sproj-btn.gold{border-color:#D4AF37;background:linear-gradient(180deg,rgba(212,175,55,.32),rgba(130,96,18,.35));color:#FFE694}',
      '.sproj-btn.gold:hover{background:linear-gradient(180deg,rgba(212,175,55,.45),rgba(150,112,22,.45));color:#fff}',
      '.sproj-btn.cyan{border-color:rgba(57,213,232,.55);background:linear-gradient(180deg,rgba(57,213,232,.2),rgba(14,34,58,.9));color:#bff4ff}',
      '.sproj-btn.danger{border-color:rgba(248,113,113,.5);background:linear-gradient(180deg,rgba(153,27,27,.45),rgba(69,10,10,.7));color:#fecaca}',
      '.sproj-btn.danger:hover{border-color:#f87171;color:#fff}',
      '.sproj-close{width:44px;height:44px;padding:0;font-size:18px;font-weight:800}',

      /* Body */
      '.sproj-body{padding:14px 16px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:14px}',
      '.sproj-continue{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:12px;border:1.5px solid rgba(212,175,55,.42);background:linear-gradient(90deg,rgba(212,175,55,.14),rgba(57,213,232,.08));flex-wrap:wrap}',
      '.sproj-continue-info{display:flex;flex-direction:column;gap:3px;min-width:0}',
      '.sproj-continue-kicker{font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#39D5E8}',
      '.sproj-continue-name{font-size:16px;font-weight:800;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sproj-continue-meta{font-size:12px;color:#b8cde8}',

      /* Create panel */
      '.sproj-create{padding:14px;border-radius:12px;border:1.5px solid rgba(57,213,232,.48);background:rgba(9,18,38,.92);display:flex;flex-direction:column;gap:10px}',
      '.sproj-create-grid{display:grid;grid-template-columns:2fr 1fr 1fr 1.3fr;gap:10px}',
      '.sproj-field{display:flex;flex-direction:column;gap:4px}',
      '.sproj-field label{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#9bb5d9}',
      '.sproj-input,.sproj-select{min-height:44px;padding:0 12px;border-radius:9px;border:1.5px solid rgba(148,175,214,.32);background:#080e1d;color:#fff;font:600 14px/1 system-ui,-apple-system,sans-serif;width:100%}',
      '.sproj-input:focus,.sproj-select:focus{outline:none;border-color:#39D5E8}',

      /* Search bar */
      '.sproj-bar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.sproj-search{flex:1;min-width:180px;max-width:340px}',
      '.sproj-count{font-size:12px;font-weight:700;color:#9bb5d9}',

      /* Project Cards Grid */
      '.sproj-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px}',
      '.sproj-card{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;border:1.5px solid rgba(148,175,214,.24);background:linear-gradient(180deg,rgba(16,25,48,.92),rgba(9,14,28,.96));box-shadow:0 8px 24px rgba(0,0,0,.35)}',
      '.sproj-card.is-active{border-color:#D4AF37;box-shadow:0 0 0 1px rgba(212,175,55,.35),0 10px 28px rgba(0,0,0,.45)}',
      '.sproj-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}',
      '.sproj-card-title{font-size:16px;font-weight:800;color:#fff;line-height:1.25;word-break:break-word}',
      '.sproj-badges{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.sproj-badge{display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(148,175,214,.14);color:#c7d9f2;border:1px solid rgba(148,175,214,.22)}',
      '.sproj-badge.active{background:rgba(212,175,55,.22);color:#FFE694;border-color:rgba(212,175,55,.55)}',
      '.sproj-badge.synced{background:rgba(34,197,94,.16);color:#bbf7d0;border-color:rgba(74,222,128,.4)}',
      '.sproj-badge.local{background:rgba(57,213,232,.14);color:#a5f3fc;border-color:rgba(57,213,232,.35)}',
      '.sproj-meta{font-size:12px;color:#9bb5d9;display:flex;flex-wrap:wrap;gap:6px 12px}',
      '.sproj-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:auto}',
      '.sproj-acts .sproj-btn{padding:0 10px;font-size:12px;flex:1 1 auto}',
      '.sproj-confirm{padding:10px;border-radius:10px;border:1.5px solid rgba(248,113,113,.55);background:rgba(69,10,10,.55);display:flex;flex-direction:column;gap:8px}',
      '.sproj-confirm-txt{font-size:12px;font-weight:700;color:#fecaca}',
      '.sproj-confirm-row{display:flex;gap:8px}',
      '.sproj-rename-row{display:flex;gap:6px;flex-wrap:wrap}',
      '.sproj-rename-row .sproj-input{flex:1;min-width:140px}',
      '.sproj-toast{padding:9px 12px;border-radius:9px;border:1px solid rgba(57,213,232,.45);background:rgba(12,30,54,.9);color:#bff4ff;font-size:12px;font-weight:700}',

      /* Responsive iPhone <= 680px */
      '@media (max-width:680px){',
      '  #sprojModal{padding:6px}',
      '  #sprojWin{max-height:calc(100dvh - 12px);border-radius:14px}',
      '  .sproj-hdr{padding:10px 12px}',
      '  .sproj-body{padding:10px 12px 14px}',
      '  .sproj-create-grid{grid-template-columns:1fr 1fr}',
      '  .sproj-grid{grid-template-columns:1fr}',
      '  .sproj-hdr-acts .sproj-btn{padding:0 10px;font-size:12px}',
      '}',
      '@media (prefers-reduced-motion:reduce){#sprojModal,#sprojWin,#sprojWin *{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ==================== TOP BAR BUTTONS ==================== */
  function updateTopBarLabels() {
    var active = getActiveMeta();
    var title = active ? active.title : 'My Songs';
    var dotCls = state.syncStatus === 'synced' ? '' : (state.syncStatus === 'syncing' ? 'is-syncing' : 'is-local');

    var btn = document.getElementById('sprojOpenBtn');
    if (btn) {
      var nm = btn.querySelector('.sproj-name');
      var dt = btn.querySelector('.sproj-dot');
      if (nm) nm.textContent = title;
      if (dt) dt.className = 'sproj-dot ' + dotCls;
      btn.title = 'My Songs / Projects (' + title + ')';
    }

    var pName = document.getElementById('sdProjNameP');
    if (pName) pName.textContent = title;
    var pSaved = document.getElementById('sdSavedP');
    if (pSaved) {
      pSaved.textContent = state.syncStatus === 'synced'
        ? '☁️ Synced to Spark Cloud'
        : (state.syncStatus === 'syncing' ? '🔄 Syncing…' : '💾 Saved on this device');
    }
  }

  function wireTopBar() {
    // Desktop #sdTop
    var sdTop = document.getElementById('sdTop');
    if (sdTop && !document.getElementById('sprojOpenBtn')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'sprojOpenBtn';
      btn.setAttribute('aria-label', 'Open My Songs and Projects');
      btn.innerHTML = '<span class="sproj-ico" aria-hidden="true">📁</span><span class="sproj-name">Projects</span><span class="sproj-dot is-local" aria-hidden="true"></span>';
      btn.addEventListener('click', function () { openModal(); });
      var sdExport = document.getElementById('sdExport');
      if (sdExport && sdExport.parentNode === sdTop) {
        sdTop.insertBefore(btn, sdExport);
      } else {
        sdTop.appendChild(btn);
      }
    }

    // iPhone #sdHdr
    var sdHdr = document.getElementById('sdHdr');
    if (sdHdr && !document.getElementById('sprojOpenBtnP')) {
      var pbtn = document.createElement('button');
      pbtn.type = 'button';
      pbtn.id = 'sprojOpenBtnP';
      pbtn.setAttribute('aria-label', 'Open My Songs and Projects');
      pbtn.textContent = '📁 Songs';
      pbtn.addEventListener('click', function () { openModal(); });
      var menuP = document.getElementById('sdMenuP');
      if (menuP && menuP.parentNode === sdHdr) {
        sdHdr.insertBefore(pbtn, menuP);
      } else {
        sdHdr.appendChild(pbtn);
      }
      var chip = sdHdr.querySelector('.projchip');
      if (chip && !chip.__sprojWired) {
        chip.__sprojWired = true;
        chip.setAttribute('role', 'button');
        chip.setAttribute('tabindex', '0');
        chip.addEventListener('click', function () { openModal(); });
        chip.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(); }
        });
      }
    }
    updateTopBarLabels();
  }

  /* ==================== MODAL UI ==================== */
  var noticeText = '';
  function showNotice(txt) {
    noticeText = txt || '';
    if (state.open) renderModalBody();
    if (noticeText) {
      setTimeout(function () {
        if (noticeText === txt) { noticeText = ''; if (state.open) renderModalBody(); }
      }, 4200);
    }
  }

  function ensureModal() {
    var m = document.getElementById('sprojModal');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'sprojModal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-labelledby', 'sprojModalTitle');
    m.innerHTML =
      '<div id="sprojWin">' +
        '<div class="sproj-hdr">' +
          '<div class="sproj-brand">' +
            '<h2 class="sproj-title" id="sprojModalTitle">📁 My Songs &amp; Projects</h2>' +
            '<div class="sproj-sub" id="sprojSubBar"></div>' +
          '</div>' +
          '<div class="sproj-hdr-acts">' +
            '<button type="button" class="sproj-btn gold" id="sprojNewBtn">+ New Song</button>' +
            '<button type="button" class="sproj-btn cyan" id="sprojSyncBtn">🔄 Sync Now</button>' +
            '<button type="button" class="sproj-btn" id="sprojImportBtn">📥 Import .spark</button>' +
            '<button type="button" class="sproj-btn sproj-close" id="sprojCloseBtn" aria-label="Close Projects">✕</button>' +
          '</div>' +
        '</div>' +
        '<div class="sproj-body" id="sprojBody"></div>' +
        '<input type="file" id="sprojFileInput" accept=".spark,.json,application/json" style="display:none">' +
      '</div>';

    m.addEventListener('click', function (e) {
      if (e.target === m) closeModal();
    });
    document.body.appendChild(m);

    document.getElementById('sprojCloseBtn').addEventListener('click', closeModal);
    document.getElementById('sprojNewBtn').addEventListener('click', function () {
      state.creating = !state.creating;
      state.confirmDeleteId = null;
      state.renamingId = null;
      renderModalBody();
      if (state.creating) {
        var inp = document.getElementById('sprojNewTitle');
        if (inp) setTimeout(function () { inp.focus(); }, 30);
      }
    });
    document.getElementById('sprojSyncBtn').addEventListener('click', function () {
      syncNow().then(function (r) {
        if (r && r.status === 'synced') showNotice('☁️ Synced ' + r.count + ' project' + (r.count === 1 ? '' : 's') + ' with Spark Cloud.');
        else if (r && r.status === 'local') showNotice('💾 Sign in to sync projects between mobile and desktop.');
        else if (r && r.status === 'offline') showNotice('⚠️ Cloud sync unavailable right now — all projects are saved locally.');
      });
    });
    var fileInp = document.getElementById('sprojFileInput');
    document.getElementById('sprojImportBtn').addEventListener('click', function () {
      fileInp.value = '';
      fileInp.click();
    });
    fileInp.addEventListener('change', function () {
      var f = fileInp.files && fileInp.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var res = importSparkJson(String(reader.result || ''), { keepOpen: true });
        if (res.ok) showNotice('✅ Imported "' + res.project.title + '" and opened it.');
        else showNotice('⚠️ ' + (res.error || 'Could not import .spark file.'));
      };
      reader.readAsText(f);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.open) {
        e.preventDefault();
        closeModal();
      }
    });

    return m;
  }

  function renderModalBody() {
    var m = ensureModal();
    var sub = document.getElementById('sprojSubBar');
    var body = document.getElementById('sprojBody');
    if (!sub || !body) return;

    var sess = readAuthSession();
    var pillCls = state.syncStatus === 'synced' ? 'is-synced' : (state.syncStatus === 'offline' ? 'is-offline' : '');
    var pillTxt = state.syncStatus === 'synced'
      ? '☁️ Cloud Synced'
      : (state.syncStatus === 'syncing' ? '🔄 Syncing…' : (state.syncStatus === 'offline' ? '⚠️ Offline (Local)' : '💾 Local Storage'));
    sub.innerHTML =
      '<span class="sproj-sync-pill ' + pillCls + '">' + pillTxt + '</span>' +
      (sess && sess.email ? '<span>' + esc(sess.email) + '</span>' : '<span>Sign in to sync across devices</span>') +
      (state.syncMessage ? '<span>· ' + esc(state.syncMessage) + '</span>' : '');

    var html = [];

    if (noticeText) {
      html.push('<div class="sproj-toast" role="status">' + esc(noticeText) + '</div>');
    }

    // Active song "Continue" banner
    var active = getActiveMeta();
    if (active) {
      html.push(
        '<div class="sproj-continue">' +
          '<div class="sproj-continue-info">' +
            '<span class="sproj-continue-kicker">Currently Open</span>' +
            '<span class="sproj-continue-name">' + esc(active.title) + '</span>' +
            '<span class="sproj-continue-meta">' + active.bpm + ' BPM · ' + esc(keyLabel(active.key) + ' ' + active.scale) + ' · ' + active.trackCount + ' tracks · ' + active.bars + ' bars</span>' +
          '</div>' +
          '<button type="button" class="sproj-btn gold" data-act="continue">Continue Last Song →</button>' +
        '</div>'
      );
    }

    // Create New Project inline panel
    if (state.creating) {
      var keyOpts = KEYS.map(function (k, i) { return '<option value="' + i + '">' + k + '</option>'; }).join('');
      var scaleOpts = SCALES.map(function (s) { return '<option value="' + esc(s.val) + '">' + esc(s.label) + '</option>'; }).join('');
      html.push(
        '<form class="sproj-create" id="sprojCreateForm">' +
          '<div class="sproj-create-grid">' +
            '<div class="sproj-field"><label for="sprojNewTitle">Song Title</label><input class="sproj-input" id="sprojNewTitle" type="text" maxlength="80" placeholder="e.g. Midnight Starlight" required></div>' +
            '<div class="sproj-field"><label for="sprojNewBpm">BPM</label><input class="sproj-input" id="sprojNewBpm" type="number" min="60" max="200" value="120"></div>' +
            '<div class="sproj-field"><label for="sprojNewKey">Key</label><select class="sproj-select" id="sprojNewKey">' + keyOpts + '</select></div>' +
            '<div class="sproj-field"><label for="sprojNewScale">Scale</label><select class="sproj-select" id="sprojNewScale">' + scaleOpts + '</select></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">' +
            '<button type="button" class="sproj-btn" data-act="cancelCreate">Cancel</button>' +
            '<button type="submit" class="sproj-btn gold" id="sprojCreateSubmit">Create &amp; Open</button>' +
          '</div>' +
        '</form>'
      );
    }

    // Filter bar
    var q = state.search.trim().toLowerCase();
    var visible = state.projects.filter(function (p) {
      if (!q) return true;
      return String(p.title || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.scale || '').toLowerCase().indexOf(q) >= 0 ||
        String(p.bpm || '').indexOf(q) >= 0;
    });

    html.push(
      '<div class="sproj-bar">' +
        '<input class="sproj-input sproj-search" id="sprojSearchInput" type="search" placeholder="Search your songs…" aria-label="Search projects" value="' + esc(state.search) + '">' +
        '<span class="sproj-count">' + visible.length + ' of ' + state.projects.length + ' song' + (state.projects.length === 1 ? '' : 's') + '</span>' +
      '</div>'
    );

    // Project Cards
    html.push('<div class="sproj-grid">');
    visible.forEach(function (p) {
      var isActive = p.id === state.activeId;
      var syncBadge = p.cloudSynced && !p.dirty
        ? '<span class="sproj-badge synced">☁️ Synced</span>'
        : (state.syncing ? '<span class="sproj-badge local">🔄 Syncing</span>' : '<span class="sproj-badge local">💾 Local</span>');

      html.push('<article class="sproj-card' + (isActive ? ' is-active' : '') + '" data-pid="' + esc(p.id) + '">');
      html.push(
        '<div class="sproj-card-top">' +
          '<div class="sproj-card-title">' + esc(p.title) + '</div>' +
          '<div class="sproj-badges">' +
            (isActive ? '<span class="sproj-badge active">ACTIVE</span>' : '') +
            syncBadge +
          '</div>' +
        '</div>'
      );
      html.push(
        '<div class="sproj-meta">' +
          '<span>' + p.bpm + ' BPM</span>' +
          '<span>' + esc(keyLabel(p.key) + ' ' + p.scale) + '</span>' +
          '<span>' + p.trackCount + ' tracks</span>' +
          '<span>' + displayBars(p) + ' bars</span>' +
          '<span>Updated ' + esc(fmtTime(p.updatedAt)) + '</span>' +
        '</div>'
      );

      if (state.renamingId === p.id) {
        html.push(
          '<div class="sproj-rename-row">' +
            '<input class="sproj-input" data-rename-input="' + esc(p.id) + '" type="text" maxlength="80" value="' + esc(p.title) + '" aria-label="New project title">' +
            '<button type="button" class="sproj-btn gold" data-act="saveRename" data-id="' + esc(p.id) + '">Save</button>' +
            '<button type="button" class="sproj-btn" data-act="cancelRename">Cancel</button>' +
          '</div>'
        );
      } else if (state.confirmDeleteId === p.id) {
        html.push(
          '<div class="sproj-confirm" role="alertdialog" aria-label="Confirm delete">' +
            '<div class="sproj-confirm-txt">Delete “' + esc(p.title) + '”? This removes it from this device and Spark Cloud.</div>' +
            '<div class="sproj-confirm-row">' +
              '<button type="button" class="sproj-btn danger" data-act="confirmDelete" data-id="' + esc(p.id) + '">Delete Forever</button>' +
              '<button type="button" class="sproj-btn" data-act="cancelDelete">Cancel</button>' +
            '</div>' +
          '</div>'
        );
      } else {
        html.push(
          '<div class="sproj-acts">' +
            '<button type="button" class="sproj-btn ' + (isActive ? 'cyan' : 'gold') + '" data-act="open" data-id="' + esc(p.id) + '">' + (isActive ? 'Open' : 'Open') + '</button>' +
            '<button type="button" class="sproj-btn" data-act="rename" data-id="' + esc(p.id) + '">Rename</button>' +
            '<button type="button" class="sproj-btn" data-act="duplicate" data-id="' + esc(p.id) + '">Duplicate</button>' +
            '<button type="button" class="sproj-btn" data-act="export" data-id="' + esc(p.id) + '">.spark</button>' +
            '<button type="button" class="sproj-btn danger" data-act="delete" data-id="' + esc(p.id) + '">Delete</button>' +
          '</div>'
        );
      }
      html.push('</article>');
    });
    html.push('</div>');

    body.innerHTML = html.join('');

    // Wire events inside body
    var searchInp = document.getElementById('sprojSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        state.search = searchInp.value;
        renderModalBody();
        var s2 = document.getElementById('sprojSearchInput');
        if (s2) { s2.focus(); s2.setSelectionRange(s2.value.length, s2.value.length); }
      });
    }

    var createForm = document.getElementById('sprojCreateForm');
    if (createForm) {
      createForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var t = (document.getElementById('sprojNewTitle') || {}).value || 'New Spark Song';
        var b = (document.getElementById('sprojNewBpm') || {}).value || 120;
        var k = (document.getElementById('sprojNewKey') || {}).value || 0;
        var sc = (document.getElementById('sprojNewScale') || {}).value || 'Major';
        createProject({ title: t, bpm: b, key: k, scale: sc });
      });
    }

    body.querySelectorAll('[data-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = btn.getAttribute('data-act');
        var id = btn.getAttribute('data-id');
        if (act === 'continue') { closeModal(); }
        else if (act === 'cancelCreate') { state.creating = false; renderModalBody(); }
        else if (act === 'open') { openProject(id); }
        else if (act === 'rename') {
          state.renamingId = id; state.confirmDeleteId = null; renderModalBody();
          var ri = body.querySelector('[data-rename-input="' + id + '"]');
          if (ri) { ri.focus(); ri.select(); }
        }
        else if (act === 'saveRename') {
          var inp = body.querySelector('[data-rename-input="' + id + '"]');
          if (inp && inp.value.trim()) renameProject(id, inp.value.trim());
        }
        else if (act === 'cancelRename') { state.renamingId = null; renderModalBody(); }
        else if (act === 'duplicate') {
          var dup = duplicateProject(id);
          if (dup && typeof dup.then === 'function') {
            dup.then(function (d) { if (d) showNotice('✅ Duplicated as "' + d.title + '".'); });
          } else if (dup) showNotice('✅ Duplicated as "' + dup.title + '".');
        }
        else if (act === 'export') {
          if (downloadSparkFile(id)) showNotice('💾 Exported .spark project file.');
        }
        else if (act === 'delete') { state.confirmDeleteId = id; state.renamingId = null; renderModalBody(); }
        else if (act === 'cancelDelete') { state.confirmDeleteId = null; renderModalBody(); }
        else if (act === 'confirmDelete') {
          deleteProject(id);
          showNotice('🗑️ Project deleted.');
        }
      });
    });

    m.classList.add('sproj-open');
  }

  function openModal() {
    saveActiveNow({ skipCloud: true });
    state.open = true;
    ensureModal();
    renderModalBody();
  }

  function closeModal() {
    state.open = false;
    state.creating = false;
    state.renamingId = null;
    state.confirmDeleteId = null;
    var m = document.getElementById('sprojModal');
    if (m) m.classList.remove('sproj-open');
    try { sessionStorage.setItem(STARTUP_SHOWN_KEY, '1'); } catch (e) {}
  }

  /* ==================== BOOTSTRAP ==================== */
  function isWallLocked() {
    return document.documentElement.classList.contains('spark-fresh-wall-locked') ||
      !!(window.sparkSignInWallFresh && window.sparkSignInWallFresh.state !== 'open');
  }

  function maybeOpenStartupHub() {
    if (isWallLocked()) return false;
    var params = '';
    try { params = window.location.search || ''; } catch (e) {}
    if (/noproj=1/i.test(params)) return true;
    var alreadyShown = false;
    try { alreadyShown = sessionStorage.getItem(STARTUP_SHOWN_KEY) === '1'; } catch (e) {}
    if (!alreadyShown) {
      try { sessionStorage.setItem(STARTUP_SHOWN_KEY, '1'); } catch (e) {}
      openModal();
    }
    if (readAuthSession()) syncNow({ silent: true });
    return true;
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    injectStyles();
    try { ensureMigrated(); } finally { startProjectLoadNotifications(); }
    if (state.bootApplyStored) {
      var bootSnap = state.bootApplyStored;
      state.bootApplyStored = null;
      try { applySnapshotToLive(bootSnap); } catch (e) {}
    }
    hookSaveProj();
    wireTopBar();

    // Flush save when leaving page
    window.addEventListener('beforeunload', function () {
      try { saveActiveNow({ skipCloud: true }); } catch (e) {}
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        try { saveActiveNow({ skipCloud: true }); } catch (e) {}
      }
    });

    // Keep top bar wired if Deep Space shell mounts asynchronously
    var tries = 0;
    var t = setInterval(function () {
      wireTopBar();
      hookSaveProj();
      tries++;
      if (tries > 20) clearInterval(t);
    }, 350);

    // Wait for sign-in wall unlock (if present), then open startup hub & sync
    if (!maybeOpenStartupHub()) {
      var wt = setInterval(function () {
        if (maybeOpenStartupHub()) clearInterval(wt);
      }, 300);
    }
  }

  window.sparkProjectsV1 = {
    version: '1.0.0',
    open: openModal,
    close: closeModal,
    isOpen: function () { return state.open; },
    list: function () { return clone(state.projects) || []; },
    getActive: function () { return clone(getActiveMeta()); },
    getActiveId: function () { return state.activeId; },
    getSyncStatus: function () { return { status: state.syncStatus, message: state.syncMessage, lastSyncAt: state.lastSyncAt }; },
    createProject: createProject,
    openProject: openProject,
    renameProject: renameProject,
    duplicateProject: duplicateProject,
    deleteProject: deleteProject,
    saveActiveNow: saveActiveNow,
    exportSparkJson: exportSparkJson,
    importSparkJson: importSparkJson,
    downloadSparkFile: downloadSparkFile,
    syncNow: syncNow,
    notifyLoaded: announceProjectLoaded,
    getLoadCount: function () { return projectLoadCount; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    setTimeout(init, 60);
  }
})();
