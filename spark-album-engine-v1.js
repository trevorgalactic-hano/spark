/* ================================================================
   GALA♾️ SPARK ALBUM ENGINE INTEGRATION v1.0.0 · Dec 23, 2026 · Trevor's order
   Additive page integration rung for Spark Professional.
   Wires:
     1) Album Session (multi-song, state-preserving song switching, .sparkalbum & .sparkproject save/reopen)
     2) Punch-in / Punch-out recording (pre-roll, raw mic constraints, latency offset, crossfaded comp commit)
     3) Take Comping (non-destructive, equal-power crossfades, live playback === offline export)
     4) Verified Crash-Safe Take Autosave (sparkTakeJournalV2) + Bit-Exact Float32 Take Store (sparkTakeStoreF32V1)
     5) Mastered Song WAV & Numbered Album Export (01 - Song Title.wav, ...) via Spark Master + True-Peak (-1.05 dBTP)
        NOTE: Ordinary bounces keep Spark Master OFF by default (Trevor's Dec 7 decision).
     6) Pro Mixer Filters & Effects (6 filters, 7 effects, bypassable multi-slot insert rack)
     7) Professional Mixer & Optional On-Device Signal-Analysis Mix Assistant (OFF by default, reviewable & reversible)
     8) Per-Layer / Per-Instrument MIDI Editing (add, move, resize, delete, velocity, quantize; live + offline export)

   Zero tracking, 0 off-origin requests, UI-independent (Mobile & Desktop share one API & format).
   ================================================================ */
(function (root) {
  'use strict';
  if (root.sparkAlbumEngine && root.sparkAlbumEngine.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";

  function NS() { return root.SparkEngineV1 || {}; }
  function lab() { return root.galaSparkLab || null; }
  function dec10() { return root.sparkEngineDec10 || null; }

  var diag = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    takeStoreMode: 'f32-idb',
    autosaveEnabled: true,
    recoveredOnLoad: 0,
    ordinaryBounceMasterDefault: false,
    albumExportMastered: true,
    errors: [],
    log: []
  };

  function note(msg) {
    diag.log.push({ t: Math.round(performance.now()), msg: msg });
    if (diag.log.length > 200) diag.log.shift();
  }
  function oops(where, err) {
    diag.errors.push(where + ': ' + (err && err.message ? err.message : String(err)));
  }

  /* ---------------- State held by the engine (UI-independent) ---------------- */
  var state = {
    albumSession: null,
    comps: {},        /* trackId -> comp doc */
    midiTracks: {},   /* trackId -> midiTrack doc */
    inserts: {},      /* trackId -> insert slot array */
    proMixer: null,
    assistant: null,
    activeExport: null,
    activePunch: null
  };

  /* ---------------- 1. Bit-Exact Float32 Take Store + Crash-Safe Autosave ---------------- */
  function hookBitExactTakeStore() {
    var L = lab();
    var A = NS().autosave;
    if (!L || !A || L.__sparkF32StoreHooked) return;
    L.__sparkF32StoreHooked = true;

    var origPersist = L.persistTakes;
    L.persistTakes = function () {
      var layers = L.getAudioLayers ? L.getAudioLayers() : [];
      var scope = (state.albumSession && state.albumSession.doc.activeSongId) || 'default';
      A.saveTakesExact(layers, scope).catch(function (e) {
        oops('saveTakesExact', e);
        if (origPersist) try { origPersist(); } catch (e2) {}
      });
    };

    var origRestore = L.restoreTakes;
    L.restoreTakes = function () {
      var scope = (state.albumSession && state.albumSession.doc.activeSongId) || 'default';
      return A.loadTakesExact(scope).then(function (items) {
        if (!items || !items.length) {
          if (origRestore) try { origRestore(); } catch (e) {}
          return 0;
        }
        var layers = L.getAudioLayers ? L.getAudioLayers() : [];
        layers.length = 0;
        items.forEach(function (it) {
          if (!it.buffer) return;
          var layer = {
            takeStoreId: it.takeStoreId,
            name: it.name,
            kind: it.kind || 'vocal',
            buffer: it.buffer,
            vol: it.vol != null ? it.vol : 0.9,
            mute: !!it.mute,
            solo: !!it.solo,
            ts: it.ts || 0,
            te: it.te != null ? it.te : it.buffer.duration,
            eq: it.eq || null,
            fx: it.fx || null,
            inserts: it.inserts || null,
            comp: it.comp || null,
            mixAuto: it.mixAuto || null,
            mixFilter: it.mixFilter || null
          };
          layers.push(layer);
          try { L.eqOf && L.eqOf(layer); L.fxOf && L.fxOf(layer); } catch (e) {}
        });
        try { L.renderTracks && L.renderTracks(); } catch (e) {}
        note('restored ' + layers.length + ' bit-exact f32 takes');
        return layers.length;
      }).catch(function (e) {
        oops('loadTakesExact', e);
        if (origRestore) try { origRestore(); } catch (e2) {}
        return 0;
      });
    };

    /* Auto-restore F32 takes + recover any crashed journal takes on boot */
    return A.recoverPending({ consume: true }).then(function (recs) {
      if (!recs || !recs.length) return;
      var layers = L.getAudioLayers ? L.getAudioLayers() : [];
      recs.forEach(function (r) {
        if (!r.buffer) return;
        var layer = {
          name: (r.state === 'done' ? 'Recovered: ' : 'Recovered (unfinished): ') + r.name,
          kind: r.kind || 'vocal',
          buffer: r.buffer,
          vol: 0.9,
          mute: false,
          solo: false,
          ts: 0,
          te: r.buffer.duration,
          sparkTakeRecovered: { jid: r.jid, frames: r.frames, crcOk: r.crcOk, crc32: r.crc32 }
        };
        layers.push(layer);
        try { L.eqOf && L.eqOf(layer); L.fxOf && L.fxOf(layer); } catch (e) {}
      });
      diag.recoveredOnLoad = recs.length;
      try { L.persistTakes(); } catch (e) {}
      try { L.renderTracks && L.renderTracks(); } catch (e) {}
      note('recovered ' + recs.length + ' crashed take(s) from journal');
    }).catch(function (e) { oops('recoverPending', e); });
  }

  /* Hook Engine v1 recorder to stream chunks into sparkTakeJournalV2 */
  function hookRecorderAutosave() {
    var E = NS();
    var A = E.autosave;
    if (!E.recorder || !A || E.recorder.__sparkAlbumAutosave) return;
    var origInit = E.recorder.init;
    E.recorder.init = function () {
      return origInit.apply(this, arguments).then(function (rec) {
        if (!rec || rec.__sparkJournalV2) return rec;
        rec.__sparkJournalV2 = true;
        var origRec = rec.record;
        rec.record = function (o) {
          o = Object.assign({}, o || {});
          var session = origRec.call(this, o);
          if (o.calibration || !diag.autosaveEnabled) return session;
          var sr = (rec.ctx && rec.ctx.sampleRate) || 44100;
          var ch = rec.channels || 1;
          var offSec = (rec.getOffset && rec.getOffset().seconds) || 0;
          var offFrames = Math.max(0, Math.round(offSec * sr));
          var jid = 'j-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
          var seq = 0, pending = [], pendingFrames = 0, chain = A.beginTake({
            jid: jid, name: o.name || 'Take', sampleRate: sr, channels: ch, offFrames: offFrames,
            songId: state.albumSession ? state.albumSession.doc.activeSongId : null,
            punchMeta: o.punchMeta || null
          }).catch(function (e) { oops('journal begin', e); });

          function flushNow() {
            if (!pending.length) return chain;
            var parts = pending; pending = []; pendingFrames = 0;
            var total = 0; parts.forEach(function (p) { total += p[0].length; });
            var merged = [];
            for (var c = 0; c < ch; c++) {
              var arr = new Float32Array(total), pos = 0;
              parts.forEach(function (p) { var s = p[Math.min(c, p.length - 1)]; arr.set(s, pos); pos += s.length; });
              merged.push(arr);
            }
            var sNum = seq++;
            chain = chain.then(function () { return A.appendChunk(jid, sNum, merged); }).catch(function (e) { oops('journal chunk', e); });
            return chain;
          }

          /* Tee worklet chunks if recorder exposes _node.port */
          if (rec._node && rec._node.port) {
            var prevMsg = rec._node.port.onmessage;
            rec._node.port.onmessage = function (ev) {
              if (ev.data && ev.data.type === 'chunk' && ev.data.channels) {
                var copy = ev.data.channels.map(function (c) { var f = new Float32Array(c.length); f.set(c); return f; });
                pending.push(copy);
                pendingFrames += copy[0].length;
                if (pendingFrames >= Math.round(sr * 0.25)) flushNow();
              }
              if (prevMsg) prevMsg.call(this, ev);
            };
          }
          if (session && session.done && typeof session.done.then === 'function') {
            session.done.then(function () {
              return flushNow().then(function () { return A.finishTake(jid, true); });
            }, function () {
              /* On abrupt failure, leave journal intact for recovery */
              flushNow();
            });
          }
          return session;
        };
        return rec;
      });
    };
    E.recorder.__sparkAlbumAutosave = true;
  }

  /* ---------------- 2. Comping & MIDI Live + Offline Playback Hook ---------------- */
  function hookPlaybackAndExport() {
    var L = lab();
    var C = NS().comp;
    var M = NS().midiEdit;
    var FX = NS().fxPro;
    if (!L || !C || L.__sparkAlbumPlaybackHooked) return;
    L.__sparkAlbumPlaybackHooked = true;

    /* Helper: get AudioBuffer for a take in a comp */
    function bufferForTake(layer, tk) {
      if (layer && layer._compBuffers && layer._compBuffers[tk.id]) return layer._compBuffers[tk.id];
      if (state.albumSession && state.albumSession.audio && state.albumSession.audio[tk.audioKey]) {
        var a = state.albumSession.audio[tk.audioKey];
        return NS().autosave.createAudioBufferExact(a.channels, a.sampleRate);
      }
      return layer ? layer.buffer : null;
    }

    var origSched = L.scheduleTakesAt;
    if (typeof origSched === 'function') {
      L.scheduleTakesAt = function (t) {
        var layers = L.getAudioLayers ? L.getAudioLayers() : [];
        var hasSpecial = layers.some(function (x) { return x && (x.comp || (x.inserts && x.inserts.length)); });
        if (!hasSpecial) return origSched.call(this, t);

        var anySolo = L.anySolo && L.anySolo();
        layers.forEach(function (layer) {
          if (!layer || (layer.mute && layer !== root.galaSparkLayerSolo)) return;
          if (anySolo && !layer.solo && layer !== root.galaSparkLayerSolo) return;
          var dest = L.chainDest ? L.chainDest(layer) : null;
          if (!dest) return;
          var ctx = dest.context;
          var target = dest;
          if (FX && layer.inserts && layer.inserts.length) {
            var rack = FX.createChain(ctx, layer.inserts);
            rack.output.connect(dest);
            target = rack.input;
          }
          if (layer.comp && layer.comp.regions && layer.comp.regions.length) {
            C.scheduleComp(ctx, target, layer.comp, function (tk) { return bufferForTake(layer, tk); }, t, {
              vol: layer.vol != null ? layer.vol : 0.9,
              maxDurationSec: (L.stepDur ? L.stepDur() * 16 : 8)
            });
          } else if (layer.buffer) {
            var src = ctx.createBufferSource();
            src.buffer = layer.buffer;
            src.loop = true; src.loopStart = layer.ts || 0; src.loopEnd = layer.te || layer.buffer.duration;
            var g = ctx.createGain(); g.gain.value = layer.vol != null ? layer.vol : 0.9;
            src.connect(g); g.connect(target);
            try { src.start(t, layer.ts || 0); src.stop(t + (L.stepDur ? L.stepDur() * 16 : 8)); } catch (e) {}
          }
        });
      };
    }

    /* Schedule all MIDI editor tracks onto any ctx/dest (used in both live & offline album export) */
    state.scheduleMidiTracks = function (ctx, dest, when, bpm, fromBeat, toBeat) {
      if (!M) return 0;
      var total = 0;
      Object.keys(state.midiTracks).forEach(function (id) {
        var tr = state.midiTracks[id];
        if (!tr || tr.mute) return;
        var target = dest;
        if (FX && state.inserts[id] && state.inserts[id].length) {
          var rack = FX.createChain(ctx, state.inserts[id]);
          rack.output.connect(dest);
          target = rack.input;
        }
        total += M.scheduleTrack(ctx, target, tr, { when: when, bpm: bpm, fromBeat: fromBeat, toBeat: toBeat });
      });
      return total;
    };
  }

  /* ---------------- 3. Mastered Song WAV & Numbered Album Export ---------------- */
  /* Ordinary bounces keep Spark Master OFF by default (Trevor's Dec 7 choice).
     This dedicated album/song mastered export path explicitly runs:
       1) Offline render (including comps, pro mixer inserts, and MIDI tracks)
       2) Spark Master v1 (galaSparkMasterV1.master, keeping bit depth 16/24/32f)
       3) True-Peak Limiter (sparkTruePeakV1.encodeSafe: 8x + ITU BS.1770-4 4x, target -1.05 dBTP) */
  function encodeFloatWav(audioBuffer, bits) {
    var TPx = root.sparkTruePeakV1;
    var chs = [];
    for (var c = 0; c < audioBuffer.numberOfChannels; c++) chs.push(new Float32Array(audioBuffer.getChannelData(c)));
    if (TPx && typeof TPx.encodeSafe === 'function') {
      return TPx.encodeSafe(chs, audioBuffer.sampleRate, bits || 24, 7);
    }
    /* Minimal fallback PCM encoder if sparkTruePeakV1 is absent */
    var enc = NS().encodeWav ? NS().encodeWav(audioBuffer, { bitDepth: bits || 24 }) : null;
    return { ab: enc ? enc.data : new ArrayBuffer(44), limit: null };
  }

  async function renderSongToAudioBuffer(songEntry, audioMap, opts) {
    opts = opts || {};
    var sr = Number(opts.sampleRate || (songEntry.project && songEntry.project.render && songEntry.project.render.sampleRate) || 44100);
    var bpm = Number((songEntry.project && songEntry.project.transport && songEntry.project.transport.bpm) || 120);
    var C = NS().comp;
    var M = NS().midiEdit;
    var FX = NS().fxPro;
    var A = NS().autosave;

    /* Determine song duration from takes, comps, MIDI tracks, or explicit opts.durationSec */
    var durSec = Number(opts.durationSec || 0);
    var takes = (songEntry.project && songEntry.project.takes) || [];
    var comps = (songEntry.project && songEntry.project.comps) || [];
    var midiMap = (songEntry.project && songEntry.project.midiTracks) || {};
    takes.forEach(function (tk) {
      if (tk.audio && tk.audio.frames && tk.audio.sampleRate) {
        var d = tk.audio.frames / tk.audio.sampleRate;
        if (d > durSec) durSec = d;
      }
    });
    comps.forEach(function (cp) {
      (cp.regions || []).forEach(function (r) { if (r.endSec > durSec) durSec = r.endSec; });
    });
    Object.keys(midiMap).forEach(function (k) {
      var mt = midiMap[k];
      (mt.notes || []).forEach(function (n) {
        var d = (n.startBeat + n.durationBeats) * (60 / bpm);
        if (d > durSec) durSec = d;
      });
    });
    if (!(durSec > 0)) durSec = 2.0;

    var tailSec = Number(opts.tailSec || 0.25);
    var OC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    var totalFrames = Math.max(1, Math.ceil((durSec + tailSec) * sr));
    var off = new OC(2, totalFrames, sr);

    /* Master bus with optional pro mixer master inserts */
    var masterDest = off.destination;
    var masterInserts = songEntry.project && songEntry.project.mixer && songEntry.project.mixer.master && songEntry.project.mixer.master.inserts;
    if (FX && Array.isArray(masterInserts) && masterInserts.length) {
      var mRack = FX.createChain(off, masterInserts);
      mRack.output.connect(off.destination);
      masterDest = mRack.input;
    }

    var compTakeIds = new Set();
    comps.forEach(function (cp) {
      var dest = masterDest;
      var ins = (songEntry.project.inserts && songEntry.project.inserts[cp.trackId]) || [];
      if (FX && ins.length) {
        var rack = FX.createChain(off, ins);
        rack.output.connect(masterDest);
        dest = rack.input;
      }
      (cp.takes || []).forEach(function (t) { compTakeIds.add(t.id); });
      C.scheduleComp(off, dest, cp, function (tk) {
        var a = audioMap[tk.audioKey];
        return a ? A.createAudioBufferExact(a.channels, a.sampleRate) : null;
      }, 0, { vol: 1.0 });
    });

    takes.forEach(function (tk) {
      if (tk.mute || compTakeIds.has(tk.id)) return;
      var k = NS().album.audioKeyOf(tk);
      var a = k ? audioMap[k] : null;
      if (!a || !a.channels || !a.channels.length) return;
      var buf = A.createAudioBufferExact(a.channels, a.sampleRate);
      if (!buf) return;
      var dest = masterDest;
      var ins = tk.inserts || (songEntry.project.inserts && songEntry.project.inserts[tk.id]) || [];
      if (FX && ins.length) {
        var rack = FX.createChain(off, ins);
        rack.output.connect(masterDest);
        dest = rack.input;
      }
      var src = off.createBufferSource();
      src.buffer = buf;
      var g = off.createGain();
      g.gain.value = tk.vol != null ? tk.vol : 0.9;
      src.connect(g);
      g.connect(dest);
      var startOff = tk.ts || 0;
      var playDur = tk.te ? Math.max(0.01, tk.te - startOff) : buf.duration;
      src.start(0, startOff, Math.min(playDur, buf.duration - startOff));
    });

    Object.keys(midiMap).forEach(function (k) {
      var mt = midiMap[k];
      if (!mt || mt.mute) return;
      var dest = masterDest;
      var ins = (songEntry.project.inserts && songEntry.project.inserts[mt.layerId || k]) || [];
      if (FX && ins.length) {
        var rack = FX.createChain(off, ins);
        rack.output.connect(masterDest);
        dest = rack.input;
      }
      M.scheduleTrack(off, dest, mt, { when: 0, bpm: bpm, fromBeat: 0 });
    });

    return off.startRendering();
  }

  async function masterAudioBufferToWav(audioBuffer, opts) {
    opts = opts || {};
    var bits = Number(opts.wavBits || 24);
    var sr = audioBuffer.sampleRate;
    var TPx = root.sparkTruePeakV1;
    var M1 = root.galaSparkMasterV1;

    /* 1. Encode pre-master float buffer to WAV for Spark Master input */
    var rawEnc = encodeFloatWav(audioBuffer, bits);
    var masterBuf = audioBuffer;
    var masterInfo = { applied: false };

    /* 2. Run Spark Master v1 (explicitly enabled for album/song mastered export) */
    if (M1 && typeof M1.master === 'function' && opts.master !== false) {
      var mRes = await M1.master(rawEnc.ab);
      if (mRes && mRes.audioBuffer) {
        masterBuf = mRes.audioBuffer;
        masterInfo = { applied: true, bits: bits, peakDb: mRes.peakDb, ceilingGainDb: mRes.ceilingGainDb };
      }
    }

    /* 3. Run True-Peak Limiter (8x + ITU BS.1770-4 4x, target -1.05 dBTP) */
    var chs = [];
    for (var c = 0; c < masterBuf.numberOfChannels; c++) chs.push(new Float32Array(masterBuf.getChannelData(c)));
    var finalAb, tpInfo = null;
    if (TPx && typeof TPx.encodeSafe === 'function') {
      var tpRes = TPx.encodeSafe(chs, sr, bits, 7);
      finalAb = tpRes.ab;
      tpInfo = {
        targetDbtp: -1.05,
        beforeDbtp: tpRes.limit ? (tpRes.limit.tpBeforeDb == null ? tpRes.limit.tpAfterDb : tpRes.limit.tpBeforeDb) : null,
        afterDbtp: tpRes.tpDb != null ? tpRes.tpDb : (tpRes.limit ? tpRes.limit.tpAfterDb : null),
        ituAfterDbtp: tpRes.tpDb != null ? tpRes.tpDb : null,
        gainMinDb: tpRes.limit ? tpRes.limit.gainMinDb : 0,
        limitedMs: tpRes.limit ? tpRes.limit.limitedMs : 0
      };
    } else {
      finalAb = encodeFloatWav(masterBuf, bits).ab;
    }

    return {
      arrayBuffer: finalAb,
      blob: new Blob([finalAb], { type: 'audio/wav' }),
      sampleRate: sr,
      bits: bits,
      frames: masterBuf.length,
      durationSec: masterBuf.length / sr,
      master: masterInfo,
      truePeak: tpInfo
    };
  }

  async function exportMasteredSong(songEntry, audioMap, opts) {
    opts = opts || {};
    var job = { cancelled: false, startedAt: performance.now(), songId: songEntry.id };
    state.activeExport = job;
    var watchdogMs = Number(opts.watchdogMs || 180000);
    var timer = setTimeout(function () { job.cancelled = true; }, watchdogMs);
    try {
      if (opts.onProgress) opts.onProgress({ stage: 'rendering', pct: 10, songTitle: songEntry.title });
      var buf = await renderSongToAudioBuffer(songEntry, audioMap || {}, opts);
      if (job.cancelled) throw new Error('Export cancelled');
      if (opts.onProgress) opts.onProgress({ stage: 'mastering', pct: 65, songTitle: songEntry.title });
      var out = await masterAudioBufferToWav(buf, opts);
      if (job.cancelled) throw new Error('Export cancelled');
      out.filename = opts.filename || NS().album.numberedFilename(songEntry.trackNumber || 1, songEntry.title, 'wav', opts.totalSongs || 1);
      out.ms = Math.round(performance.now() - job.startedAt);
      if (opts.onProgress) opts.onProgress({ stage: 'done', pct: 100, songTitle: songEntry.title, filename: out.filename });
      return out;
    } finally {
      clearTimeout(timer);
      if (state.activeExport === job) state.activeExport = null;
    }
  }

  async function exportAlbum(albumSession, opts) {
    opts = opts || {};
    var sess = albumSession || state.albumSession;
    if (!sess || !sess.doc || !sess.doc.songs.length) throw new Error('No songs in album session');
    var total = sess.doc.songs.length;
    var files = [];
    var t0 = performance.now();
    var cancelToken = { cancelled: false };
    state.activeExport = cancelToken;

    try {
      for (var i = 0; i < total; i++) {
        if (cancelToken.cancelled) throw new Error('Album export cancelled');
        var song = sess.doc.songs[i];
        var res = await exportMasteredSong(song, sess.audio, Object.assign({}, opts, {
          totalSongs: total,
          onProgress: function (p) {
            if (opts.onProgress) {
              opts.onProgress({
                songIndex: i,
                totalSongs: total,
                songTitle: song.title,
                stage: p.stage,
                songPct: p.pct,
                overallPct: Math.round(((i + (p.pct / 100)) / total) * 100)
              });
            }
          }
        }));
        files.push({
          trackNumber: song.trackNumber,
          songId: song.id,
          title: song.title,
          filename: res.filename,
          bytes: res.arrayBuffer.byteLength,
          sampleRate: res.sampleRate,
          bits: res.bits,
          durationSec: res.durationSec,
          master: res.master,
          truePeak: res.truePeak,
          arrayBuffer: res.arrayBuffer,
          blob: res.blob
        });
      }
      return {
        albumId: sess.doc.id,
        albumTitle: sess.doc.title,
        artist: sess.doc.artist,
        totalSongs: total,
        ms: Math.round(performance.now() - t0),
        files: files
      };
    } finally {
      if (state.activeExport === cancelToken) state.activeExport = null;
    }
  }

  function cancelExport() {
    if (state.activeExport) { state.activeExport.cancelled = true; return true; }
    return false;
  }

  /* ---------------- 4. Public UI-Independent API (Mobile & Desktop) ---------------- */
  function initAssistant() {
    if (!state.assistant && NS().mixAssist) state.assistant = NS().mixAssist.createAssistant();
    return state.assistant;
  }

  function ensureAlbum(opts) {
    if (!state.albumSession && NS().album) state.albumSession = NS().album.create(opts || { title: 'New Album' });
    return state.albumSession;
  }

  root.sparkAlbumEngine = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    diag: diag,
    state: state,
    album: {
      create: function (opts) { state.albumSession = NS().album.create(opts); return state.albumSession; },
      current: function () { return ensureAlbum(); },
      addSong: function (opts) { return NS().album.addSong(ensureAlbum(), opts); },
      removeSong: function (id) { return NS().album.removeSong(ensureAlbum(), id); },
      moveSong: function (id, idx) { return NS().album.moveSong(ensureAlbum(), id, idx); },
      renameSong: function (id, title) { return NS().album.renameSong(ensureAlbum(), id, title); },
      switchSong: function (id, capFn, loadFn) { return NS().album.switchSong(ensureAlbum(), id, capFn, loadFn); },
      save: function () { return NS().album.save(ensureAlbum()); },
      load: function (id) { return NS().album.load(id).then(function (s) { if (s && s.doc) state.albumSession = s; return s; }); },
      list: function () { return NS().album.list(); },
      packFile: function () { return NS().album.pack(ensureAlbum()); },
      unpackFile: function (bytes) { state.albumSession = NS().album.unpack(bytes); return state.albumSession; },
      numberedFilename: function (n, title, ext, total) { return NS().album.numberedFilename(n, title, ext, total); }
    },
    comp: {
      create: function (opts) { var c = NS().comp.createComp(opts); state.comps[c.trackId] = c; return c; },
      get: function (trackId) { return state.comps[trackId] || null; },
      addTake: function (comp, meta, opts) { return NS().comp.addTake(comp, meta, opts); },
      selectRegion: function (comp, takeId, s, e, opts) { return NS().comp.selectRegion(comp, takeId, s, e, opts); },
      flatten: function (comp, getFn, opts) { return NS().comp.flatten(comp, getFn, opts); },
      scheduleComp: function (ctx, dest, comp, getFn, when, opts) { return NS().comp.scheduleComp(ctx, dest, comp, getFn, when, opts); }
    },
    punch: {
      plan: function (opts) { return NS().comp.planPunch(opts); },
      commit: function (comp, plan, takeMeta) { return NS().comp.commitPunchToComp(comp, plan, takeMeta); },
      apply: function (baseChs, punchChs, opts) { return NS().comp.applyPunch(baseChs, punchChs, opts); }
    },
    autosave: {
      get enabled() { return diag.autosaveEnabled; },
      set enabled(v) { diag.autosaveEnabled = !!v; },
      stats: function () { return NS().autosave ? NS().autosave.stats : null; },
      recoverPending: function (opts) { return NS().autosave.recoverPending(opts); },
      saveTakesExact: function (layers, scope) { return NS().autosave.saveTakesExact(layers, scope); },
      loadTakesExact: function (scope) { return NS().autosave.loadTakesExact(scope); }
    },
    fx: {
      catalog: function () { return NS().fxPro ? NS().fxPro.CATALOG : []; },
      types: function () { return NS().fxPro ? NS().fxPro.types() : []; },
      defaults: function (type) { return NS().fxPro ? NS().fxPro.defaults(type) : null; },
      setInserts: function (trackId, slots) { state.inserts[trackId] = JSON.parse(JSON.stringify(slots || [])); return state.inserts[trackId]; },
      getInserts: function (trackId) { return state.inserts[trackId] || []; },
      createChain: function (ctx, slots, own) { return NS().fxPro.createChain(ctx, slots, own); }
    },
    mixer: {
      createState: function (opts) { state.proMixer = NS().mixAssist.createProMixerState(opts); return state.proMixer; },
      buildGraph: function (ctx, proState, opts) { return NS().mixAssist.buildMixerGraph(ctx, proState || state.proMixer, opts); },
      assistant: function () { return initAssistant(); }
    },
    midi: {
      createTrack: function (opts) { var t = NS().midiEdit.createTrack(opts); state.midiTracks[t.layerId] = t; return t; },
      getTrack: function (layerId) { return state.midiTracks[layerId] || null; },
      addNote: function (tr, n) { return NS().midiEdit.addNote(tr, n); },
      moveNote: function (tr, id, d) { return NS().midiEdit.moveNote(tr, id, d); },
      resizeNote: function (tr, id, dur) { return NS().midiEdit.resizeNote(tr, id, dur); },
      deleteNote: function (tr, id) { return NS().midiEdit.deleteNote(tr, id); },
      setVelocity: function (tr, id, vel) { return NS().midiEdit.setVelocity(tr, id, vel); },
      quantize: function (tr, opts) { return NS().midiEdit.quantize(tr, opts); },
      undo: function (tr) { return NS().midiEdit.undo(tr); },
      redo: function (tr) { return NS().midiEdit.redo(tr); },
      scheduleTrack: function (ctx, dest, tr, opts) { return NS().midiEdit.scheduleTrack(ctx, dest, tr, opts); }
    },
    export: {
      renderSong: renderSongToAudioBuffer,
      masterBuffer: masterAudioBufferToWav,
      exportMasteredSong: exportMasteredSong,
      exportAlbum: exportAlbum,
      cancel: cancelExport
    }
  };

  var resolveReady;
  root.sparkAlbumEngine.ready = new Promise(function (r) { resolveReady = r; });

  function boot() {
    var p = Promise.resolve();
    try { if (NS().fxPro && !NS().fxPro.registered) NS().fxPro.registerAll(); } catch (e) { oops('fxPro register', e); }
    try { hookRecorderAutosave(); } catch (e) { oops('hookRecorderAutosave', e); }
    try { var r = hookBitExactTakeStore(); if (r && r.then) p = r; } catch (e) { oops('hookBitExactTakeStore', e); }
    try { hookPlaybackAndExport(); } catch (e) { oops('hookPlaybackAndExport', e); }
    initAssistant();
    note('sparkAlbumEngine v' + VERSION + ' ready');
    p.then(function () { resolveReady(diag); }, function () { resolveReady(diag); });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else setTimeout(boot, 0);
  }
})(typeof window !== 'undefined' ? window : globalThis);
