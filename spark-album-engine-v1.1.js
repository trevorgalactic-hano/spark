/* ================================================================
   GALA♾️ SPARK ALBUM ENGINE INTEGRATION v1.1.0 · Dec 23, 2026 · Trevor's order
   Review fixes on top of v1.0.0 (additive; v1.0.0 files kept in src/v1.0.0/).
   Loads after /spark-album-engine-v1.js and uses the additive engine-closure bridge
   window.galaSparkAlbumBridgeV11 (publishes playTone / playDrum / step callbacks / layer chains).

   1) Live MIDI: edited MIDI tracks play on the existing transport (classic + Engine v1, jam loop and
      production), voiced by Spark's own instrument engine (playTone / playDrum), never a fallback oscillator.
   2) One source of truth for comps: the audio layer (layer.comp). The API registry, live playback and
      export all read it. The comp is rendered (equal-power joins) into layer.buffer, so the engine's own
      schedulers play exactly the comp; originals are kept in layer.sparkCompBase.
   3) Save / reopen / switch capture the live edits (MIDI, comps, inserts, pro mixer, takes bit-exact) into the
      song project and restore them into the live engine.
   4) Punch-in / punch-out through the Engine v1 recorder: transport from pre-roll, capture only the punch
      window plus crossfade handles, latency-compensated, landed as a new take in the layer's comp.
   5) Pro mixer (SparkEngineV1.createMixer): channel gain, pan, mute, solo, inserts, sends, buses and master
      applied to live playback and to the mastered export.
   Zero tracking, 0 off-origin requests, no UI, human-made music only (plays the notes the user edited).
   ================================================================ */
(function (root) {
  'use strict';
  if (root.sparkAlbumEngineV11 && root.sparkAlbumEngineV11.version === '1.1.0') return;
  var VERSION = '1.1.0', DATE = 'Dec 23, 2026', ORDER = "Trevor's order";

  function NS() { return root.SparkEngineV1 || {}; }
  function lab() { return root.galaSparkLab || null; }
  function BR() { return root.galaSparkAlbumBridgeV11 || null; }
  function base() { return root.sparkAlbumEngine || null; }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function uid(p) { return (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }

  var diag = { version: VERSION, date: DATE, order: ORDER, errors: [], log: [], midiScheduled: 0, midiUndriven: {}, transport: { jamLoops: 0, songPasses: 0 }, punches: [] };
  function oops(w, e) { diag.errors.push(w + ': ' + (e && e.message ? e.message : String(e))); if (diag.errors.length > 100) diag.errors.shift(); }
  function note(m) { diag.log.push({ t: Math.round(performance.now()), m: m }); if (diag.log.length > 200) diag.log.shift(); }

  /* ---------------- identity helpers ---------------- */
  function layerKey(A) { if (!A.sparkAlbumLayerId) A.sparkAlbumLayerId = uid('al'); return A.sparkAlbumLayerId; }
  /* v1.2.0: production (SONG) tracks have no id, so they all keyed as 'trk:undefined'. Give each one a stable album id. */
  function trackKey(tr) { if (tr.id == null) { if (!tr.sparkAlbumTrackId) tr.sparkAlbumTrackId = uid('st'); return 'trk:' + tr.sparkAlbumTrackId; } return 'trk:' + tr.id; }
  function findAudioLayer(key) {
    var L = lab(); if (!L) return null;
    var layers = L.getAudioLayers() || [];
    for (var i = 0; i < layers.length; i++) if (layers[i].sparkAlbumLayerId === key) return layers[i];
    return null;
  }
  function findTrack(key) {
    var L = lab(); if (!L) return null;
    var trs = L.getTracks() || [];
    for (var i = 0; i < trs.length; i++) if (trackKey(trs[i]) === key || trs[i].id === key) return trs[i];
    try { var S = L.getSONG && L.getSONG(); if (S && S.tracks) for (var j = 0; j < S.tracks.length; j++) if (trackKey(S.tracks[j]) === key || S.tracks[j].id === key) return S.tracks[j]; } catch (e) {}
    return null;
  }
  function ownerOf(key) { return findAudioLayer(key) || findTrack(key) || null; }

  /* ================================================================
     2 + 5 source of truth: comps live on the audio layer
     ================================================================ */
  var compBuffers = {};   /* audioKey -> { sampleRate, channels } (runtime, also mirrored into the album audio map) */
  var compRenderInfo = {}; /* layerKey -> { frames, sampleRate, regions } */

  function rememberAudio(key, sampleRate, channels) {
    compBuffers[key] = { sampleRate: sampleRate, channels: channels.map(function (c) { var f = new Float32Array(c.length); f.set(c); return f; }) };
    var B = base();
    if (B && B.state.albumSession) B.state.albumSession.audio[key] = { key: key, sampleRate: sampleRate, channels: compBuffers[key].channels };
  }
  function audioFor(key) {
    if (compBuffers[key]) return compBuffers[key];
    var B = base();
    if (B && B.state.albumSession && B.state.albumSession.audio[key]) return B.state.albumSession.audio[key];
    return null;
  }
  function bufferFromAudio(a) { return a ? NS().autosave.createAudioBufferExact(a.channels, a.sampleRate) : null; }

  function storeTakeBuffer(tk, buf) {
    if (!tk.audioKey) tk.audioKey = uid('ctk');
    rememberAudio(tk.audioKey, buf.sampleRate, NS().autosave.extractChannelsExact(buf));
    return tk.audioKey;
  }

  /* Render the layer's comp into layer.buffer so every existing scheduler (jam step 0, song takes,
     bounces, WAV renders) plays exactly the comp. Non-destructive: originals stay in comp.takes audio. */
  function renderCompToLayer(layer) {
    var C = NS().comp;
    if (!layer || !layer.comp) return false;
    if (!layer.sparkCompBase && layer.buffer && !layer.sparkCompRendered) layer.sparkCompBase = layer.buffer;
    var flat = C.flatten(layer.comp, function (tk) {
      var a = audioFor(tk.audioKey);
      if (a) return { sampleRate: a.sampleRate, channels: a.channels };
      if (layer.sparkCompBase && tk.fromLayerBase) { var b = layer.sparkCompBase; return { sampleRate: b.sampleRate, channels: NS().autosave.extractChannelsExact(b) }; }
      return null;
    }, { sampleRate: layer.comp.sampleRate || (layer.buffer && layer.buffer.sampleRate) || 44100 });
    var buf = NS().autosave.createAudioBufferExact(flat.channels, flat.sampleRate);
    layer.buffer = buf;
    layer.sparkCompRendered = true;
    layer.ts = 0; layer.te = buf.duration;
    compRenderInfo[layerKey(layer)] = { frames: buf.length, sampleRate: buf.sampleRate, regions: layer.comp.regions.length };
    try { lab().persistTakes && lab().persistTakes(); } catch (e) {}
    try { lab().renderTracks && lab().renderTracks(); } catch (e) {}
    return true;
  }

  function attachComp(layer, comp) {
    layer.comp = comp;
    comp.trackId = layerKey(layer);
    var B = base(); if (B) B.state.comps[comp.trackId] = comp;   /* registry mirrors the layer (same object) */
    return comp;
  }

  var compApi = {
    /* Create a comp on an audio layer. The layer's current audio becomes Take 1 (kept untouched). */
    create: function (layer, opts) {
      opts = opts || {};
      if (typeof layer === 'string') layer = findAudioLayer(layer);
      if (!layer) throw new Error('comp.create needs an audio layer');
      var C = NS().comp;
      var key = layerKey(layer);
      if (layer.comp) return layer.comp;
      var comp = C.createComp({ trackId: key, name: opts.name || (layer.name + ' comp'), sampleRate: layer.buffer ? layer.buffer.sampleRate : 44100, xfadeMs: opts.xfadeMs });
      if (layer.buffer) {
        var tk = C.addTake(comp, { id: uid('take'), name: layer.name + ' (original)', audioKey: uid('ctk'), sampleRate: layer.buffer.sampleRate, channels: layer.buffer.numberOfChannels, frames: layer.buffer.length }, { activate: true });
        tk.fromLayerBase = true;
        storeTakeBuffer(tk, layer.buffer);
      }
      attachComp(layer, comp);
      renderCompToLayer(layer);
      return comp;
    },
    get: function (layerOrKey) {
      var layer = typeof layerOrKey === 'string' ? findAudioLayer(layerOrKey) : layerOrKey;
      return layer && layer.comp ? layer.comp : null;
    },
    addTake: function (layer, buf, meta) {
      var comp = compApi.create(layer);
      var tk = NS().comp.addTake(comp, Object.assign({ id: uid('take'), audioKey: uid('ctk'), sampleRate: buf.sampleRate, channels: buf.numberOfChannels, frames: buf.length }, meta || {}), { activate: false });
      storeTakeBuffer(tk, buf);
      return tk;
    },
    selectRegion: function (layer, takeId, s, e, opts) {
      var comp = compApi.get(layer); if (!comp) throw new Error('layer has no comp');
      var r = NS().comp.selectRegion(comp, takeId, s, e, opts);
      renderCompToLayer(typeof layer === 'string' ? findAudioLayer(layer) : layer);
      return r;
    },
    refresh: function (layer) { return renderCompToLayer(typeof layer === 'string' ? findAudioLayer(layer) : layer); },
    /* Remove the comp and put the original layer audio back */
    remove: function (layer) {
      layer = typeof layer === 'string' ? findAudioLayer(layer) : layer;
      if (!layer || !layer.comp) return false;
      var B = base(); if (B) delete B.state.comps[layerKey(layer)];
      if (layer.sparkCompBase) layer.buffer = layer.sparkCompBase;
      layer.comp = null; layer.sparkCompRendered = false;
      return true;
    },
    renderInfo: function () { return clone(compRenderInfo); }
  };

  /* Adopt comps registered through the v1.0 API (state.comps) onto their layers: one source of truth. */
  function adoptRegistryComps() {
    var B = base(); if (!B) return;
    Object.keys(B.state.comps).forEach(function (k) {
      var comp = B.state.comps[k];
      var layer = findAudioLayer(k);
      if (layer && layer.comp !== comp) { attachComp(layer, comp); renderCompToLayer(layer); }
    });
    var L = lab(); if (!L) return;
    (L.getAudioLayers() || []).forEach(function (A) { if (A.comp && B.state.comps[layerKey(A)] !== A.comp) B.state.comps[layerKey(A)] = A.comp; });
  }

  /* ================================================================
     1) Live MIDI playback through Spark's instrument engine
     ================================================================ */
  var midiRT = { jamAnchor: null, songAnchor: null, lastJamStep: -1, lastSongStep: -1, songNext: 0, live: {} };

  function midiTracksLive() {
    var B = base(); if (!B) return [];
    return Object.keys(B.state.midiTracks).map(function (k) { return B.state.midiTracks[k]; }).filter(function (t) { return t && !t.mute && t.notes && t.notes.length; });
  }

  function drumNameFor(pitch, rows) {
    var map = { 35: 'kick', 36: 'kick', 38: 'snare', 40: 'snare', 37: 'snare', 42: 'hat', 44: 'hat', 46: 'hat', 39: 'clap' };
    var n = map[pitch];
    return n && rows.indexOf(n) >= 0 ? n : null;
  }

  /* Schedule the notes of one MIDI track that start inside [fromBeat, toBeat) (beats relative to the track). */
  function scheduleMidiSlice(ctx, dest, tr, when, fromBeat, toBeat, secPerBeat, stepDur) {
    var b = BR(); if (!b) return 0;
    var owner = ownerOf(tr.layerId);
    var inst = tr.instrument || (owner && owner.inst) || null;
    var rows = b.drumRows();
    var isKit = tr.instrument === 'Spark Kit' || tr.instrument === 'drums' || (owner && owner.role === 'drums');
    var inserts = (owner && owner.inserts) || (base() && base().state.inserts[tr.layerId]) || null;
    var target = dest;
    if (inserts && inserts.length && NS().fxPro) { var rack = NS().fxPro.createChain(ctx, inserts); rack.output.connect(dest); target = rack.input; }
    var vol = tr.vol != null ? tr.vol : (owner && owner.vol != null ? owner.vol : 0.85);
    if (owner && (owner.mute && owner !== root.galaSparkLayerSolo)) return 0;
    var count = 0, undriven = null;
    if (!isKit && !(inst && (b.hasInst(inst) || (root.galaGoldenV1 && root.galaGoldenV1.owns && root.galaGoldenV1.owns(inst))))) undriven = inst || '(none)';
    /* v1.2.0: region loops are expanded for playback/export; the stored notes stay as the user wrote them */
    var MR = NS().midiRegion;
    var playNotes = (MR && MR.loopActive(tr)) ? MR.playbackNotes(tr) : tr.notes;
    b.withVoice(ctx, target, function () {
      for (var i = 0; i < playNotes.length; i++) {
        var n = playNotes[i];
        if (n.mute) continue;
        if (n.startBeat < fromBeat - 1e-9 || n.startBeat >= toBeat - 1e-9) continue;
        var t = when + (n.startBeat - fromBeat) * secPerBeat;
        var v = vol * (n.velocity / 127) / 0.8;   /* velocity 102 ≈ the layer's own level */
        if (isKit) {
          var d = drumNameFor(n.pitch, rows);
          if (!d) { undriven = 'drum pitch ' + n.pitch; continue; }
          b.playDrum(d, t, Math.max(0, v));
        } else if (undriven) {
          continue;
        } else {
          b.playTone(inst, n.pitch, t, Math.max(0.25, n.durationBeats * 4), stepDur, Math.max(0, v));
        }
        count++;
      }
    });
    if (undriven) diag.midiUndriven[tr.layerId] = undriven;
    diag.midiScheduled += count;
    return count;
  }

  function liveDestFor(tr, ctx) {
    var owner = ownerOf(tr.layerId);
    var L = lab();
    if (owner && L && L.chainDest) { try { return L.chainDest(owner); } catch (e) {} }
    var b = BR(); return b ? b.masterIn() : ctx.destination;
  }

  function onStep(kind, step, t, ctx) {
    try {
      routeLiveMixer(ctx);
      var tracks = midiTracksLive();
      if (!tracks.length) return;
      var b = BR(), sd = b.stepDur(), spb = sd * 4;
      var live = !CUR_IS_OFFLINE(ctx);
      if (kind === 'jam') {
        if (step === 0 || midiRT.jamAnchor == null) {
          midiRT.jamLoops = (midiRT.jamLoops || 0) + 1;
        }
        if (midiRT.jamAnchor == null || step < midiRT.lastJamStep) midiRT.jamAnchor = t - step * sd;
        midiRT.lastJamStep = step;
        /* jam loop = 16 steps = 4 beats; MIDI plays at its beat positions inside the loop and repeats with it */
        var from = step / 4, to = (step + 1) / 4;
        tracks.forEach(function (tr) { scheduleMidiSlice(ctx, liveDestFor(tr, ctx), tr, t, from, to, spb, sd); });
        if (live) diag.transport.jamLoops = midiRT.jamLoops;
      } else {
        if (midiRT.songAnchor == null || step < midiRT.lastSongStep) midiRT.songAnchor = t - step * sd;
        midiRT.lastSongStep = step;
        var f = step / 4, e = (step + 1) / 4;
        tracks.forEach(function (tr) { scheduleMidiSlice(ctx, liveDestFor(tr, ctx), tr, t, f, e, spb, sd); });
      }
    } catch (err) { oops('onStep', err); }
  }
  function CUR_IS_OFFLINE(ctx) { return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; }

  /* ================================================================
     5) Pro mixer routing (live) — SparkEngineV1.createMixer
     ================================================================ */
  var liveMix = { ctx: null, graph: null, routed: new WeakMap(), sig: '' };

  function proState() { var B = base(); return B ? B.state.proMixer : null; }
  function mixerActive() { var s = proState(); return !!(s && s.enabled !== false && ((s.tracks && s.tracks.length) || (s.buses && s.buses.length))); }

  function insertsFor(key, owner) {
    var B = base();
    if (owner && Array.isArray(owner.inserts)) return owner.inserts;
    return (B && B.state.inserts[key]) || [];
  }

  /* Build a mixer graph from pro mixer state. Inserts come from the channel strip; if empty, from the layer/track inserts. */
  function buildGraph(ctx, st, destination) {
    var E = NS();
    /* v1.2.0: headroom trim 0 dB so enabling the pro mixer does not change level by itself (mixer default trim is -3 dB) */
    var mixer = E.createMixer(ctx, { ignoreGate: true, limiter: 'none', meters: false, destination: destination, headroomDb: num(st.headroomDb, 0) });
    var chans = {};
    function chainDesc(slots) { return slots && slots.length ? { type: 'chain', params: { slots: slots } } : null; }
    (st.buses || []).forEach(function (bs) {
      var c = mixer.addBus({ id: bs.id, kind: bs.kind === 'group' ? 'group' : 'aux', name: bs.name, mute: !!bs.mute, solo: !!bs.solo, insert: chainDesc(bs.inserts) });
      c.setGainDb(num(bs.gainDb, 0)); c.setPan(num(bs.pan, 0));
      chans[bs.id] = c;
    });
    (st.tracks || []).forEach(function (ts) {
      var owner = ownerOf(ts.id);
      var slots = (ts.inserts && ts.inserts.length) ? ts.inserts : insertsFor(ts.id, owner);
      var c = mixer.addTrack({ id: ts.id, name: ts.name, mute: !!ts.mute, solo: !!ts.solo, insert: chainDesc(slots) });
      c.setGainDb(num(ts.gainDb, 0)); c.setPan(num(ts.pan, 0));
      var out = ts.bus && ts.bus !== 'master' && chans[ts.bus] ? ts.bus : 'master';
      c.setOutput(out);
      (ts.sends || []).forEach(function (s) { if (s && s.to && chans[s.to]) c.setSend(s.to, num(s.gainDb, -12), { pre: !!s.preFader }); });
      chans[ts.id] = c;
    });
    if (st.master && st.master.gainDb != null) mixer.master.setGainDb(st.master.gainDb);
    return { mixer: mixer, chans: chans };
  }

  /* Live: reroute each mapped layer/track chain output into its mixer channel. Unmapped owners stay on the engine's master. */
  function routeLiveMixer(ctx) {
    var b = BR(); if (!b || !mixerActive()) return;
    if (CUR_IS_OFFLINE(ctx)) return routeOfflineRender(ctx);
    var st = proState();
    if (liveMix.ctx !== ctx || !liveMix.graph) {
      liveMix.ctx = ctx;
      liveMix.graph = buildGraph(ctx, st, b.masterIn());
      liveMix.routed = new WeakMap();
      note('live pro mixer built');
    }
    (st.tracks || []).forEach(function (ts) {
      var owner = ownerOf(ts.id); if (!owner) return;
      var ch = liveMix.graph.chans[ts.id]; if (!ch) return;
      var c = b.ensureChain(owner);
      if (!c || c.ctx !== ctx) return;
      if (liveMix.routed.get(c.output) === ch.input) return;
      try { c.output.disconnect(); } catch (e) {}
      c.output.connect(ch.input);
      liveMix.routed.set(c.output, ch.input);
    });
  }
  /* Live parameter updates after the UI edits the pro mixer state */
  function syncLiveMixer() {
    var st = proState(); if (!liveMix.graph || !st) return;
    var g = liveMix.graph;
    (st.tracks || []).concat(st.buses || []).forEach(function (ts) {
      var c = g.chans[ts.id]; if (!c) return;
      c.setGainDb(num(ts.gainDb, 0)); c.setPan(num(ts.pan, 0)); c.setMute(!!ts.mute); c.setSolo(!!ts.solo);
    });
    if (st.master && st.master.gainDb != null) g.mixer.master.setGainDb(st.master.gainDb);
  }
  /* Existing WAV renders of the page (bounce / production) go through the bridge step hook with an offline ctx */
  var offlineRenders = new WeakMap();
  function routeOfflineRender(ctx) {
    var b = BR(), st = proState();
    var g = offlineRenders.get(ctx);
    if (!g) { g = buildGraph(ctx, st, b.masterIn()); offlineRenders.set(ctx, g); }
    (st.tracks || []).forEach(function (ts) {
      var owner = ownerOf(ts.id); if (!owner) return;
      var ch = g.chans[ts.id]; if (!ch) return;
      var c = b.chainOf(owner); if (!c || c.ctx !== ctx) return;
      if (g.routed && g.routed.get(c.output)) return;
      try { c.output.disconnect(); } catch (e) {}
      c.output.connect(ch.input);
      g.routed = g.routed || new WeakMap(); g.routed.set(c.output, true);
    });
  }

  /* ================================================================
     3) Save / reopen / switch: capture and restore live edits
     ================================================================ */
  function songById(sess, id) { return sess.doc.songs.find(function (s) { return s.id === id; }) || null; }

  function captureLive(song) {
    var B = base(), L = lab(), A = NS().autosave;
    adoptRegistryComps();
    var proj = song.project;
    try {
      var D = root.sparkEngineDec10;
      if (D && D.project && D.project.capture && L) {
        var cap = D.project.capture({ name: song.title, id: proj.id });
        var doc = cap.doc || cap;
        ['transport', 'jam', 'production', 'lyrics'].forEach(function (k) { if (doc[k] !== undefined) proj[k] = clone(doc[k]); });
      }
    } catch (e) { oops('capture project', e); }
    /* takes: bit-exact f32; comped layers save their ORIGINAL audio, the comp is saved separately */
    var sess = B.state.albumSession;
    var takes = [];
    (L && L.getAudioLayers ? L.getAudioLayers() : []).forEach(function (Al) {
      var src = Al.comp && Al.sparkCompBase ? Al.sparkCompBase : Al.buffer;
      if (!src) return;
      var key = layerKey(Al);
      var ch = A.extractChannelsExact(src);
      sess.audio[key] = { key: key, sampleRate: src.sampleRate, channels: ch };
      takes.push({ id: key, layerId: key, name: Al.name, kind: Al.kind || 'vocal', vol: Al.vol, mute: !!Al.mute, solo: !!Al.solo,
        ts: Al.comp ? 0 : (Al.ts || 0), te: Al.comp ? src.duration : (Al.te != null ? Al.te : src.duration), eq: clone(Al.eq || null), fx: clone(Al.fx || null),
        inserts: Array.isArray(Al.inserts) ? clone(Al.inserts) : null,
        audio: { ref: 'idb:sparkProjectAudioV1/' + key, sampleRate: src.sampleRate, channels: src.numberOfChannels, frames: src.length, encoding: 'f32le' } });
    });
    proj.takes = takes;
    /* comps (from layers) + their take audio */
    var comps = [];
    (L && L.getAudioLayers ? L.getAudioLayers() : []).forEach(function (Al) {
      if (!Al.comp) return;
      var c = clone(Al.comp);
      (c.takes || []).forEach(function (tk) { var a = audioFor(tk.audioKey); if (a) sess.audio[tk.audioKey] = { key: tk.audioKey, sampleRate: a.sampleRate, channels: a.channels }; });
      comps.push(c);
    });
    proj.comps = comps;
    /* MIDI tracks */
    var mt = {};
    Object.keys(B.state.midiTracks).forEach(function (k) { mt[k] = NS().midiEdit.serialize(B.state.midiTracks[k]); if (NS().midiRegion) NS().midiRegion.serializeExtra(B.state.midiTracks[k], mt[k]); });
    proj.midiTracks = mt;
    proj.inserts = clone(B.state.inserts || {});
    proj.mixer = B.state.proMixer ? clone(B.state.proMixer) : null;
    proj.albumEngine = { version: VERSION, capturedAt: new Date().toISOString() };
    return { takes: takes.length, comps: comps.length, midiTracks: Object.keys(mt).length };
  }

  function clearLive() {
    var B = base(), L = lab();
    if (L && L.getAudioLayers) { var layers = L.getAudioLayers(); layers.length = 0; }
    B.state.midiTracks = {}; B.state.comps = {}; B.state.inserts = {}; B.state.proMixer = null;
    liveMix.graph = null;
  }

  function restoreLive(song, audioList) {
    var B = base(), L = lab(), A = NS().autosave, sess = B.state.albumSession;
    var proj = song.project || {};
    clearLive();
    if (Array.isArray(audioList)) audioList.forEach(function (a) { if (a && a.key) compBuffers[a.key] = a; });
    Object.keys(sess.audio || {}).forEach(function (k) { if (!compBuffers[k]) compBuffers[k] = sess.audio[k]; });
    var layers = L && L.getAudioLayers ? L.getAudioLayers() : [];
    (proj.takes || []).forEach(function (t) {
      var k = NS().album.audioKeyOf(t);
      var a = (k && (sess.audio[k] || compBuffers[k])) || null;
      if (!a) return;
      var buf = bufferFromAudio(a);
      var Al = { sparkAlbumLayerId: t.layerId || t.id, name: t.name, kind: t.kind || 'vocal', buffer: buf, vol: t.vol != null ? t.vol : 0.9, mute: !!t.mute, solo: !!t.solo,
        ts: t.ts || 0, te: t.te != null ? t.te : buf.duration, eq: clone(t.eq || null), fx: clone(t.fx || null), inserts: t.inserts ? clone(t.inserts) : null };
      layers.push(Al);
      try { L.eqOf && L.eqOf(Al); L.fxOf && L.fxOf(Al); } catch (e) {}
    });
    (proj.comps || []).forEach(function (c) {
      var layer = layers.find(function (x) { return x.sparkAlbumLayerId === c.trackId; });
      if (!layer) {
        layer = { sparkAlbumLayerId: c.trackId, name: c.name, kind: 'vocal', buffer: null, vol: 0.9, mute: false, solo: false, ts: 0, te: 0 };
        layers.push(layer);
      }
      var comp = clone(c);
      (comp.takes || []).forEach(function (tk) { var a = sess.audio[tk.audioKey] || compBuffers[tk.audioKey]; if (a) compBuffers[tk.audioKey] = a; });
      layer.sparkCompBase = layer.buffer;
      attachComp(layer, comp);
      renderCompToLayer(layer);
    });
    Object.keys(proj.midiTracks || {}).forEach(function (k) {
      var s = proj.midiTracks[k];
      var tr = NS().midiEdit.createTrack(s);
      tr.notes = clone(s.notes || []);
      if (NS().midiRegion) NS().midiRegion.restoreExtra(tr, s);
      B.state.midiTracks[k] = tr;
    });
    B.state.inserts = clone(proj.inserts || {});
    B.state.proMixer = proj.mixer ? clone(proj.mixer) : null;
    try { L.renderTracks && L.renderTracks(); } catch (e) {}
    note('restored song ' + song.title);
    return { layers: layers.length, comps: (proj.comps || []).length, midiTracks: Object.keys(proj.midiTracks || {}).length };
  }

  function currentSong() { var B = base(); var s = B.state.albumSession; return s ? songById(s, s.doc.activeSongId) : null; }

  var albumApi = {
    captureCurrent: function () { var s = currentSong(); return s ? captureLive(s) : null; },
    save: function () {
      var B = base(); B.album.current();
      var s = currentSong(); if (s) captureLive(s);
      return NS().album.save(B.state.albumSession);
    },
    load: function (id) {
      return NS().album.load(id).then(function (sess) {
        if (!sess || !sess.doc) return sess;
        base().state.albumSession = sess;
        var s = songById(sess, sess.doc.activeSongId) || sess.doc.songs[0];
        if (s) { sess.doc.activeSongId = s.id; restoreLive(s); }
        return sess;
      });
    },
    packFile: function () { var s = currentSong(); if (s) captureLive(s); return NS().album.pack(base().state.albumSession); },
    unpackFile: function (bytes) {
      var sess = NS().album.unpack(bytes);
      base().state.albumSession = sess;
      var s = songById(sess, sess.doc.activeSongId) || sess.doc.songs[0];
      if (s) { sess.doc.activeSongId = s.id; restoreLive(s); }
      return sess;
    },
    switchSong: function (targetId) {
      var B = base(); var sess = B.album.current();
      return NS().album.switchSong(sess, targetId, function (prev) { captureLive(prev); return null; }, function (target) { restoreLive(target); });
    },
    /* song files (.sparkproject) — captured from live, reopened into live */
    saveSongFile: function () {
      var s = currentSong(); if (!s) throw new Error('no active song');
      captureLive(s);
      var sess = base().state.albumSession;
      var audio = [];
      var keys = {};
      (s.project.takes || []).forEach(function (t) { var k = NS().album.audioKeyOf(t); if (k) keys[k] = 1; });
      (s.project.comps || []).forEach(function (c) { (c.takes || []).forEach(function (tk) { keys[tk.audioKey] = 1; }); });
      Object.keys(keys).forEach(function (k) { if (sess.audio[k]) audio.push(sess.audio[k]); });
      return NS().project.pack(s.project, audio);
    },
    openSongFile: function (bytes) {
      var p = NS().project.unpack(bytes);
      var s = currentSong(); if (!s) throw new Error('no active song');
      var sess = base().state.albumSession;
      (p.audio || []).forEach(function (a) { sess.audio[a.key] = a; compBuffers[a.key] = a; });
      var keep = { comps: s.project.comps, midiTracks: s.project.midiTracks, inserts: s.project.inserts, mixer: s.project.mixer };
      s.project = p.doc;
      ['comps', 'midiTracks', 'inserts', 'mixer'].forEach(function (k) { if (s.project[k] === undefined) s.project[k] = keep[k] && k !== 'comps' ? (k === 'inserts' || k === 'midiTracks' ? {} : null) : (k === 'comps' ? [] : keep[k]); });
      s.title = p.doc.name || s.title;
      restoreLive(s);
      return s;
    },
    restoreLive: restoreLive
  };

  /* ================================================================
     4) Punch-in / punch-out recording through the Engine v1 recorder
     ================================================================ */
  var recorderRef = null;
  function hookRecorderRef() {
    var E = NS();
    if (!E.recorder || E.recorder.__albumV11Ref) return;
    var oi = E.recorder.init;
    E.recorder.init = function () { return oi.apply(this, arguments).then(function (r) { recorderRef = r; return r; }); };
    E.recorder.__albumV11Ref = true;
  }

  /* o: { layer, punchInSec, punchOutSec, preRollSec|preRollBars, bpm, xfadeMs, recorder, input:{sourceNode|stream},
          transportStart(): starts playback from the pre-roll point (defaults to the jam/production play button),
          timelineOriginCtxTime: ctx time that equals timeline 0 (default: now + preRoll, i.e. transport starts now) } */
  function punchRecord(o) {
    o = o || {};
    var layer = typeof o.layer === 'string' ? findAudioLayer(o.layer) : o.layer;
    if (!layer) return Promise.reject(new Error('punch needs an audio layer'));
    var rec = o.recorder || recorderRef;
    if (!rec) return Promise.reject(new Error('Engine v1 recorder is not initialised (pass o.recorder)'));
    var ctx = rec.ctx;
    var sr = ctx.sampleRate;
    var C = NS().comp;
    var plan = C.planPunch({ sampleRate: sr, bpm: o.bpm, punchInSec: o.punchInSec, punchOutSec: o.punchOutSec, preRollSec: o.preRollSec, preRollBars: o.preRollBars, postRollSec: 0, xfadeMs: o.xfadeMs });
    var comp = compApi.create(layer);
    var result = { plan: plan, events: [] };
    var openP = Promise.resolve();
    if (rec.state !== 'open' || o.input) {
      var io = Object.assign({ echoCancellation: false, noiseSuppression: false, autoGainControl: false }, o.input || {});
      openP = rec.open(io);
    }
    return openP.then(function () {
      var off = rec.getOffset ? rec.getOffset() : { seconds: 0, source: 'none' };
      var offSec = Math.max(0, num(off.seconds, 0));
      var lead = 0.12;
      var origin = o.timelineOriginCtxTime != null ? o.timelineOriginCtxTime : (ctx.currentTime + lead + plan.transportStartSec);
      /* capture window = punch window plus crossfade handles, shifted by the latency offset so the compensated audio is exact */
      var capStartCtx = origin + plan.captureStartSec + offSec;
      var capEndCtx = origin + plan.captureEndSec - plan.postRollSec + offSec;
      if (!(capStartCtx > ctx.currentTime + 0.02)) throw new Error('punch capture start is not far enough ahead; start earlier in the pre-roll');
      result.origin = origin; result.latency = { seconds: off.seconds, source: off.source };
      var handle = rec.record({ startTime: capStartCtx, duration: capEndCtx - capStartCtx, name: o.name || ('Punch ' + plan.punchInSec.toFixed(2) + '-' + plan.punchOutSec.toFixed(2)), punchMeta: { punchInSec: plan.punchInSec, punchOutSec: plan.punchOutSec } });
      return Promise.resolve(handle).then(function (h) {
        result.events.push({ e: 'armed', ctxTime: ctx.currentTime });
        /* transport starts from the pre-roll point */
        var startTransportAt = origin + plan.transportStartSec;
        var wait = Math.max(0, (startTransportAt - ctx.currentTime) * 1000);
        setTimeout(function () {
          try { if (typeof o.transportStart === 'function') o.transportStart(plan); else { var b = root.document && root.document.getElementById('tpPlay'); if (b && !BR().jamPlaying()) b.click(); } result.events.push({ e: 'transport', ctxTime: ctx.currentTime }); } catch (e) { oops('transport start', e); }
        }, wait);
        return h.done;
      }).then(function (take) {
        if (!take) throw new Error('punch recording produced no take');
        var chans = take.getChannels();   /* latency compensated */
        var buf = A_buf(chans, take.sampleRate);
        result.capturedFrames = chans[0].length;
        result.capturedStartTimelineSec = plan.captureStartSec;
        var tk = C.addTake(comp, { id: uid('take'), name: o.name || ('Punch ' + (comp.takes.length + 1)), audioKey: uid('ctk'), sampleRate: take.sampleRate, channels: chans.length, frames: chans[0].length,
          offsetSec: plan.captureStartSec }, { activate: false });
        storeTakeBuffer(tk, buf);
        var reg = C.selectRegion(comp, tk.id, plan.punchInSec, plan.punchOutSec, { takeOffsetSec: Math.max(0, plan.punchInSec - plan.captureStartSec), xfadeMs: plan.xfadeMs });
        renderCompToLayer(layer);
        if (typeof o.transportStop === 'function') { try { o.transportStop(); } catch (e) {} }
        result.take = tk; result.region = reg; result.comp = comp;
        diag.punches.push({ inSec: plan.punchInSec, outSec: plan.punchOutSec, frames: chans[0].length, latency: result.latency });
        return result;
      });
    });
  }
  function A_buf(chans, sr) { return NS().autosave.createAudioBufferExact(chans, sr); }

  /* ================================================================
     Mastered export with comps, instruments and the pro mixer
     ================================================================ */
  function songDuration(song) {
    var p = song.project || {}, bpm = num(p.transport && p.transport.bpm, 120), d = 0;
    (p.takes || []).forEach(function (t) { if (t.audio && t.audio.frames) d = Math.max(d, t.audio.frames / t.audio.sampleRate); });
    (p.comps || []).forEach(function (c) { (c.regions || []).forEach(function (r) { d = Math.max(d, r.endSec); }); });
    Object.keys(p.midiTracks || {}).forEach(function (k) { (p.midiTracks[k].notes || []).forEach(function (n) { d = Math.max(d, (n.startBeat + n.durationBeats) * 60 / bpm); }); });
    return d > 0 ? d : 2;
  }

  function renderSong(song, audioMap, opts) {
    opts = opts || {};
    var p = song.project || {};
    var sr = num(opts.sampleRate, 44100);
    var bpm = num(p.transport && p.transport.bpm, 120);
    var sd = 60 / bpm / 4, spb = sd * 4;
    var tail = num(opts.tailSec, 0.5);
    var dur = num(opts.durationSec, songDuration(song)) + tail;
    var OC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var off = new OC(2, Math.max(1, Math.ceil(dur * sr)), sr);
    var b = BR();
    var masterIn = off.destination;
    var st = p.mixer && p.mixer.enabled !== false ? p.mixer : null;
    var graph = st ? buildGraph(off, st, off.destination) : null;
    var FX = NS().fxPro;

    function destFor(key, ownInserts) {
      if (graph && graph.chans[key]) return graph.chans[key].input;
      var slots = ownInserts || (p.inserts && p.inserts[key]) || [];
      if (FX && slots.length) { var rack = FX.createChain(off, slots); rack.output.connect(masterIn); return rack.input; }
      return masterIn;
    }
    function audioOf(k) { return (audioMap && audioMap[k]) || compBuffers[k] || null; }

    var compLayerIds = {};
    (p.comps || []).forEach(function (c) {
      compLayerIds[c.trackId] = 1;
      var take = (p.takes || []).find(function (t) { return (t.layerId || t.id) === c.trackId; });
      if (take && take.mute) return;
      var flat = NS().comp.flatten(c, function (tk) { var a = audioOf(tk.audioKey); return a ? { sampleRate: a.sampleRate, channels: a.channels } : null; }, { sampleRate: c.sampleRate || sr });
      var buf = NS().autosave.createAudioBufferExact(flat.channels, flat.sampleRate);
      var src = off.createBufferSource(); src.buffer = buf;
      var g = off.createGain(); g.gain.value = take && take.vol != null ? take.vol : 0.9;
      src.connect(g); g.connect(destFor(c.trackId, take && take.inserts));
      src.start(0);
    });
    (p.takes || []).forEach(function (t) {
      var key = t.layerId || t.id;
      if (t.mute || compLayerIds[key]) return;
      var a = audioOf(NS().album.audioKeyOf(t)); if (!a) return;
      var buf = NS().autosave.createAudioBufferExact(a.channels, a.sampleRate);
      var src = off.createBufferSource(); src.buffer = buf;
      var g = off.createGain(); g.gain.value = t.vol != null ? t.vol : 0.9;
      src.connect(g); g.connect(destFor(key, t.inserts));
      var ts = t.ts || 0, len = t.te ? Math.max(0.01, t.te - ts) : buf.duration;
      src.start(0, ts, Math.min(len, buf.duration - ts));
    });
    var midiCount = 0;
    Object.keys(p.midiTracks || {}).forEach(function (k) {
      var tr = p.midiTracks[k]; if (!tr || tr.mute) return;
      var key = tr.layerId || k;
      midiCount += scheduleMidiSlice(off, destFor(key), tr, 0, 0, Infinity, spb, sd);
    });
    return off.startRendering().then(function (buf) { buf.__midiNotes = midiCount; return buf; });
  }

  function exportMasteredSong(song, audioMap, opts) {
    opts = opts || {};
    var B = base();
    return renderSong(song, audioMap, opts).then(function (buf) {
      return B.export.masterBuffer(buf, opts).then(function (out) {
        out.filename = opts.filename || NS().album.numberedFilename(song.trackNumber || 1, song.title, 'wav', opts.totalSongs || 1);
        out.midiNotes = buf.__midiNotes;
        return out;
      });
    });
  }
  function exportAlbum(opts) {
    opts = opts || {};
    var B = base(); var sess = B.album.current();
    var s = currentSong(); if (s && opts.captureLive !== false) captureLive(s);
    var total = sess.doc.songs.length, files = [], t0 = performance.now();
    var chain = Promise.resolve();
    sess.doc.songs.forEach(function (song, i) {
      chain = chain.then(function () {
        return exportMasteredSong(song, sess.audio, Object.assign({}, opts, { totalSongs: total })).then(function (r) {
          files.push({ trackNumber: song.trackNumber, title: song.title, filename: r.filename, bytes: r.arrayBuffer.byteLength, bits: r.bits, sampleRate: r.sampleRate, master: r.master, truePeak: r.truePeak, midiNotes: r.midiNotes, arrayBuffer: r.arrayBuffer, blob: r.blob });
          if (opts.onProgress) opts.onProgress({ songIndex: i, totalSongs: total, overallPct: Math.round(((i + 1) / total) * 100) });
        });
      });
    });
    return chain.then(function () { return { albumTitle: sess.doc.title, totalSongs: total, ms: Math.round(performance.now() - t0), files: files }; });
  }

  /* ================================================================ boot ================================================================ */
  var API = {
    version: VERSION, date: DATE, order: ORDER, diag: diag,
    comp: compApi,
    layerKey: layerKey, trackKey: trackKey, findAudioLayer: findAudioLayer,
    album: albumApi,
    punch: { record: punchRecord, recorder: function () { return recorderRef; } },
    mixer: {
      set: function (st) { var B = base(); B.state.proMixer = st; liveMix.graph = null; return st; },
      get: function () { return proState(); },
      sync: syncLiveMixer,
      rebuild: function () { liveMix.graph = null; },
      liveInfo: function () { return { built: !!liveMix.graph, channels: liveMix.graph ? Object.keys(liveMix.graph.chans) : [] }; },
      buildGraph: buildGraph
    },
    midi: {
      scheduleSlice: scheduleMidiSlice,
      instruments: function () { var b = BR(); return b ? b.instNames() : []; },
      undriven: function () { return clone(diag.midiUndriven); }
    },
    export: { renderSong: renderSong, exportMasteredSong: exportMasteredSong, exportAlbum: exportAlbum },
    audioFor: audioFor, rememberAudio: rememberAudio
  };
  root.sparkAlbumEngineV11 = API;

  function boot() {
    var B = base();
    if (!B) { setTimeout(boot, 50); return; }
    try { hookRecorderRef(); } catch (e) { oops('hookRecorderRef', e); }
    var b = BR();
    if (b) b.onStep(onStep); else oops('bridge', new Error('galaSparkAlbumBridgeV11 missing'));
    /* v1.1 overrides on the public API (v1.0 functions stay reachable under .v10) */
    B.v10 = { album: Object.assign({}, B.album), comp: Object.assign({}, B.comp), export: Object.assign({}, B.export), punch: Object.assign({}, B.punch) };
    B.version = VERSION;
    B.album.captureCurrent = albumApi.captureCurrent;
    B.album.save = albumApi.save;
    B.album.load = albumApi.load;
    B.album.packFile = albumApi.packFile;
    B.album.unpackFile = albumApi.unpackFile;
    B.album.switchSong = function (id, capFn, loadFn) { if (capFn || loadFn) return B.v10.album.switchSong(id, capFn, loadFn); return albumApi.switchSong(id); };
    B.album.saveSongFile = albumApi.saveSongFile;
    B.album.openSongFile = albumApi.openSongFile;
    B.comp.create = function (layerOrOpts, opts) { if (layerOrOpts && (layerOrOpts.buffer !== undefined || typeof layerOrOpts === 'string' || layerOrOpts.name !== undefined && layerOrOpts.kind !== undefined)) return compApi.create(layerOrOpts, opts); return B.v10.comp.create(layerOrOpts); };
    B.comp.get = function (k) { var c = compApi.get(k); return c || B.v10.comp.get(k); };
    B.comp.selectRegion = function (comp, takeId, s, e, o) { var r = NS().comp.selectRegion(comp, takeId, s, e, o); var layer = findAudioLayer(comp.trackId); if (layer && layer.comp === comp) renderCompToLayer(layer); return r; };
    B.punch.record = punchRecord;
    B.export.renderSong = renderSong;
    B.export.exportMasteredSong = exportMasteredSong;
    B.export.exportAlbum = function (sess, opts) { return exportAlbum(opts); };
    B.v11 = API;
    note('sparkAlbumEngine v1.1.0 ready');
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); });
    else setTimeout(boot, 0);
  }
})(typeof window !== 'undefined' ? window : globalThis);
