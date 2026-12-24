/* ================================================================
   GALA♾️ SPARK PRO MIXER & ON-DEVICE MIX ASSISTANT v1.0.0 · Dec 23, 2026 · Trevor's order
   1) Professional Mixer Strip / Bus / Send / Meter / Master facade built
      additively on top of SparkEngineV1.createMixer + SparkEngineV1.fxPro
      (does not replace existing mixer behavior).
   2) Optional On-Device Signal-Analysis Mix Assistant:
      - OFF by default (enabled: false). User must explicitly enable it.
      - Reviewable & reversible: analyzeMix() NEVER modifies any track;
        every suggestion has an id, measured rationale, before/after diff;
        applySuggestions() stores a full undo snapshot; revert() restores
        the exact prior mix state.
      - 100% on-device DSP signal analysis (RMS, peak, crest factor, 3-band
        spectral energy, stereo balance). Zero off-origin requests, zero telemetry.
      - Human-made music only: suggests mix parameters (gain, pan, HPF/EQ,
        compression, de-esser, stereo width) — never composes or generates audio.
      - Honestly labeled as 'on-device-signal-analysis' (DSP analyzer, not a
        neural/external AI model).
   Zero DOM, zero UI, zero network. Works in Browser, Worker, and Node.
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.mixAssist && NS.mixAssist.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function gainToDb(g) { return g > 1e-9 ? 20 * Math.log10(g) : -120; }
  function dbToGain(db) { return db <= -120 ? 0 : Math.pow(10, db / 20); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(p) { return (p || 'sug') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }

  /* ---------------- On-Device DSP Signal Analysis ---------------- */
  /* Computes peak dBFS, RMS dBFS, crest factor (dB), and 3-band energy
     (low <250 Hz, mid 250-4000 Hz, high >4000 Hz) via simple 1-pole crossover
     filters — deterministic, fast, zero external dependencies. */
  function analyzeChannels(channels, sampleRate) {
    var sr = num(sampleRate, 44100);
    if (!channels || !channels.length || !channels[0].length) {
      return { frames: 0, sampleRate: sr, peakDb: -120, rmsDb: -120, crestDb: 0, lowDb: -120, midDb: -120, highDb: -120, lrBalanceDb: 0, sibilanceRatio: 0 };
    }
    var nCh = channels.length;
    var len = channels[0].length;
    var peak = 0, sumSq = 0;
    var chSq = [0, 0];

    /* 1-pole LP coefficients for 250 Hz (low) and 4000 Hz (mid/high split) */
    var aLow = Math.exp(-2 * Math.PI * 250 / sr);
    var aHi = Math.exp(-2 * Math.PI * 4000 / sr);
    var lpLow = 0, lpHi = 0;
    var lowSq = 0, midSq = 0, highSq = 0;

    /* Stride 1 for <= 10s, stride 2 for longer buffers to stay sub-millisecond */
    var stride = len > sr * 20 ? 2 : 1;
    var count = 0;
    for (var i = 0; i < len; i += stride) {
      var mono = 0;
      for (var c = 0; c < nCh; c++) {
        var v = channels[c][i];
        var av = Math.abs(v);
        if (av > peak) peak = av;
        sumSq += v * v;
        if (c < 2) chSq[c] += v * v;
        mono += v;
      }
      mono /= nCh;
      lpLow = aLow * lpLow + (1 - aLow) * mono;
      lpHi = aHi * lpHi + (1 - aHi) * mono;
      var low = lpLow;
      var mid = lpHi - lpLow;
      var high = mono - lpHi;
      lowSq += low * low;
      midSq += mid * mid;
      highSq += high * high;
      count++;
    }
    var rms = Math.sqrt(sumSq / Math.max(1, count * nCh));
    var lowRms = Math.sqrt(lowSq / Math.max(1, count));
    var midRms = Math.sqrt(midSq / Math.max(1, count));
    var highRms = Math.sqrt(highSq / Math.max(1, count));

    var peakDb = +gainToDb(peak).toFixed(2);
    var rmsDb = +gainToDb(rms).toFixed(2);
    var crestDb = +(peakDb - rmsDb).toFixed(2);
    var lrBal = nCh >= 2 ? +(gainToDb(Math.sqrt(chSq[1] / Math.max(1, count))) - gainToDb(Math.sqrt(chSq[0] / Math.max(1, count)))).toFixed(2) : 0;
    var sibRatio = midRms > 1e-6 ? +(highRms / midRms).toFixed(3) : 0;

    return {
      frames: len,
      sampleRate: sr,
      channels: nCh,
      peakDb: peakDb,
      rmsDb: rmsDb,
      crestDb: crestDb,
      lowDb: +gainToDb(lowRms).toFixed(2),
      midDb: +gainToDb(midRms).toFixed(2),
      highDb: +gainToDb(highRms).toFixed(2),
      lrBalanceDb: lrBal,
      sibilanceRatio: sibRatio
    };
  }

  /* ---------------- Assistant Session (OFF by default, reviewable & reversible) ---------------- */
  function createAssistant(opts) {
    opts = opts || {};
    var state = {
      kind: 'on-device-signal-analysis',
      label: 'On-Device Signal-Analysis Mix Assistant',
      isNeuralAiModel: false,
      enabled: false, /* Hard rule: ALWAYS off by default */
      suggestions: [],
      history: []     /* undo snapshots: { id, appliedAt, appliedIds, beforeSnapshot } */
    };

    function setEnabled(v) {
      state.enabled = !!v;
      return state.enabled;
    }

    /* Analyze tracks and generate reviewable mix suggestions WITHOUT mutating anything.
       tracks: [{ id, name, role, gainDb, pan, eq, inserts, channels, sampleRate }] */
    function analyzeMix(tracks, options) {
      options = options || {};
      if (!state.enabled && !options.forcePreview) {
        return {
          ok: false,
          enabled: false,
          kind: state.kind,
          label: state.label,
          reason: 'Mix assistant is off by default. Enable it first to generate suggestions.',
          suggestions: []
        };
      }
      var list = Array.isArray(tracks) ? tracks : [];
      var targetRmsByRole = { vocal: -16, lead: -16, drums: -15, bass: -16, guitar: -19, keys: -19, synth: -19, pad: -22, other: -18 };
      var suggestions = [];
      var analyses = {};
      var midBusyCount = 0;

      for (var i = 0; i < list.length; i++) {
        var tr = list[i];
        if (!tr || !tr.channels) continue;
        var a = analyzeChannels(tr.channels, tr.sampleRate || 44100);
        analyses[tr.id] = a;
        if (a.rmsDb < -70) continue; /* silent track */

        var role = String(tr.role || 'other').toLowerCase();
        var curGain = num(tr.gainDb, 0);
        var curPan = num(tr.pan, 0);

        /* 1. Level / Headroom suggestion */
        var targetRms = targetRmsByRole[role] !== undefined ? targetRmsByRole[role] : -18;
        var neededDb = clamp(targetRms - a.rmsDb, -12, 12);
        if (a.peakDb + neededDb > -3.0) neededDb = clamp(-3.0 - a.peakDb, -12, 12);
        if (Math.abs(neededDb) >= 1.5) {
          suggestions.push({
            id: uid('lvl'),
            trackId: tr.id,
            trackName: tr.name || tr.id,
            category: 'level',
            action: 'setGainDb',
            before: { gainDb: curGain },
            after: { gainDb: +(curGain + neededDb).toFixed(1) },
            rationale: 'Measured RMS ' + a.rmsDb + ' dBFS (peak ' + a.peakDb + ' dBFS); adjust by ' + (neededDb >= 0 ? '+' : '') + neededDb.toFixed(1) + ' dB toward ' + targetRms + ' dBFS target with >=3 dB headroom.'
          });
        }

        /* 2. High-pass mud cleanup on non-bass / non-drum tracks with excess low energy */
        if (role !== 'bass' && role !== 'drums' && role !== 'kick' && a.lowDb > a.midDb - 6) {
          var hpfHz = role === 'vocal' ? 90 : 110;
          suggestions.push({
            id: uid('hpf'),
            trackId: tr.id,
            trackName: tr.name || tr.id,
            category: 'filter',
            action: 'addInsert',
            before: { insert: null },
            after: { insert: { type: 'highpass', params: { freq: hpfHz, q: 0.707, slope: 12 }, bypass: false } },
            rationale: 'Low-band energy (' + a.lowDb + ' dBFS) is close to mid-band (' + a.midDb + ' dBFS) on a ' + role + ' track; ' + hpfHz + ' Hz high-pass clears low-end buildup.'
          });
        }

        /* 3. Dynamics / Compression suggestion for high crest factor tracks */
        if (a.crestDb > 14 && (role === 'vocal' || role === 'bass' || role === 'drums')) {
          var thr = Math.round(clamp(a.rmsDb + 4, -32, -8));
          suggestions.push({
            id: uid('dyn'),
            trackId: tr.id,
            trackName: tr.name || tr.id,
            category: 'dynamics',
            action: 'addInsert',
            before: { insert: null },
            after: { insert: { type: 'compressor', params: { threshold: thr, ratio: role === 'vocal' ? 3.5 : 4.0, attack: role === 'drums' ? 0.015 : 0.008, release: 0.14, makeupDb: 1.5 }, bypass: false } },
            rationale: 'Wide dynamic crest factor (' + a.crestDb + ' dB); gentle compression around ' + thr + ' dBFS evens out peaks.'
          });
        }

        /* 4. De-esser suggestion for sibilant vocals */
        if (role === 'vocal' && a.sibilanceRatio > 0.65) {
          suggestions.push({
            id: uid('des'),
            trackId: tr.id,
            trackName: tr.name || tr.id,
            category: 'dynamics',
            action: 'addInsert',
            before: { insert: null },
            after: { insert: { type: 'deesser', params: { freq: 6500, thresholdDb: -22, ratio: 5 }, bypass: false } },
            rationale: 'High-band to mid-band energy ratio is ' + a.sibilanceRatio + ' (>0.65); 6.5 kHz de-esser tames vocal sibilance.'
          });
        }

        /* 5. Panning separation for centered harmony/guitar/keys/synth tracks */
        if ((role === 'guitar' || role === 'keys' || role === 'synth' || role === 'pad') && Math.abs(curPan) < 0.05) {
          midBusyCount++;
          var dir = (midBusyCount % 2 === 1) ? -0.35 : 0.35;
          suggestions.push({
            id: uid('pan'),
            trackId: tr.id,
            trackName: tr.name || tr.id,
            category: 'pan',
            action: 'setPan',
            before: { pan: curPan },
            after: { pan: dir },
            rationale: 'Multiple harmonic instruments stacked at center; panning to ' + (dir < 0 ? '35% L' : '35% R') + ' opens center space for lead vocal and bass.'
          });
        }
      }

      state.suggestions = suggestions;
      return {
        ok: true,
        enabled: state.enabled,
        kind: state.kind,
        label: state.label,
        isNeuralAiModel: false,
        analyses: analyses,
        suggestions: clone(suggestions)
      };
    }

    /* Apply only explicitly chosen suggestion IDs, recording a full undo snapshot first.
       mixState: { tracks: [{ id, gainDb, pan, inserts: [] }] } */
    function applySuggestions(mixState, suggestionIds) {
      if (!state.enabled) throw new Error('Mix assistant is off. Enable it before applying suggestions.');
      var idSet = new Set(Array.isArray(suggestionIds) ? suggestionIds : []);
      var chosen = state.suggestions.filter(function (s) { return idSet.has(s.id); });
      if (!chosen.length) return { applied: 0, snapshotId: null };

      var snapId = uid('snap');
      var beforeSnapshot = clone(mixState);
      var applied = 0;

      chosen.forEach(function (s) {
        var tr = (mixState.tracks || []).find(function (t) { return t.id === s.trackId; });
        if (!tr) return;
        if (s.action === 'setGainDb') { tr.gainDb = s.after.gainDb; applied++; }
        else if (s.action === 'setPan') { tr.pan = s.after.pan; applied++; }
        else if (s.action === 'addInsert' && s.after.insert) {
          if (!Array.isArray(tr.inserts)) tr.inserts = [];
          tr.inserts.push(clone(s.after.insert));
          applied++;
        }
      });

      state.history.push({ id: snapId, appliedAt: new Date().toISOString(), appliedIds: chosen.map(function (c) { return c.id; }), beforeSnapshot: beforeSnapshot });
      return { applied: applied, snapshotId: snapId };
    }

    /* Revert to exact pre-apply mix state (latest snapshot if snapshotId omitted) */
    function revert(mixState, snapshotId) {
      if (!state.history.length) return { ok: false, reason: 'no snapshot to revert' };
      var idx = snapshotId ? state.history.findIndex(function (h) { return h.id === snapshotId; }) : state.history.length - 1;
      if (idx < 0) return { ok: false, reason: 'snapshot not found' };
      var entry = state.history.splice(idx, 1)[0];
      mixState.tracks = clone(entry.beforeSnapshot.tracks || []);
      if (entry.beforeSnapshot.buses) mixState.buses = clone(entry.beforeSnapshot.buses);
      if (entry.beforeSnapshot.master) mixState.master = clone(entry.beforeSnapshot.master);
      return { ok: true, revertedSnapshotId: entry.id, revertedIds: entry.appliedIds };
    }

    return {
      kind: state.kind,
      label: state.label,
      isNeuralAiModel: false,
      isEnabled: function () { return state.enabled; },
      setEnabled: setEnabled,
      analyzeMix: analyzeMix,
      applySuggestions: applySuggestions,
      revert: revert,
      getSuggestions: function () { return clone(state.suggestions); },
      getHistory: function () { return state.history.map(function (h) { return { id: h.id, appliedAt: h.appliedAt, appliedIds: h.appliedIds }; }); }
    };
  }

  /* ---------------- Professional Mixer State / Strip Builder (over SparkEngineV1.createMixer) ---------------- */
  function createProMixerState(opts) {
    opts = opts || {};
    return {
      format: 'spark-pro-mixer',
      version: 1,
      tracks: (opts.tracks || []).map(function (t, idx) {
        return {
          id: t.id || ('trk-' + (idx + 1)),
          name: t.name || ('Track ' + (idx + 1)),
          role: t.role || 'other',
          gainDb: num(t.gainDb, 0),
          pan: clamp(num(t.pan, 0), -1, 1),
          mute: !!t.mute,
          solo: !!t.solo,
          bus: t.bus || 'master',
          inserts: Array.isArray(t.inserts) ? clone(t.inserts) : [],
          sends: Array.isArray(t.sends) ? clone(t.sends) : [] /* [{ to: busId, gainDb: -12, preFader: false }] */
        };
      }),
      buses: (opts.buses || [
        { id: 'aux-reverb', name: 'Reverb Aux', kind: 'aux', gainDb: -6, pan: 0, mute: false, solo: false, inserts: [{ type: 'reverb', params: { decay: 2.0, mix: 1 }, bypass: false }] },
        { id: 'aux-delay', name: 'Delay Aux', kind: 'aux', gainDb: -8, pan: 0, mute: false, solo: false, inserts: [{ type: 'delay', params: { time: 0.3, feedback: 0.35, mix: 1 }, bypass: false }] }
      ]).map(clone),
      master: Object.assign({ gainDb: 0, inserts: [] }, opts.master ? clone(opts.master) : {})
    };
  }

  /* Instantiate a live or offline SparkEngineV1.createMixer from a ProMixerState */
  function buildMixerGraph(ctx, proState, opts) {
    if (!NS.createMixer) throw new Error('SparkEngineV1.createMixer not loaded');
    var mixer = NS.createMixer(ctx, Object.assign({ ignoreGate: true }, opts || {}));
    var busMap = {};
    (proState.buses || []).forEach(function (b) {
      var insertDesc = (b.inserts && b.inserts.length)
        ? (b.inserts.length === 1 && !b.inserts[0].bypass ? { type: b.inserts[0].type, params: b.inserts[0].params || {} } : { type: 'chain', params: { slots: b.inserts } })
        : null;
      var ch = mixer.addBus(b.id, { gainDb: b.gainDb, pan: b.pan, mute: b.mute, solo: b.solo, insert: insertDesc });
      busMap[b.id] = ch;
    });
    var trackMap = {};
    (proState.tracks || []).forEach(function (t) {
      var insertDesc = (t.inserts && t.inserts.length)
        ? { type: 'chain', params: { slots: t.inserts } }
        : null;
      var ch = mixer.addTrack(t.id, { gainDb: t.gainDb, pan: t.pan, mute: t.mute, solo: t.solo, output: t.bus || 'master', insert: insertDesc });
      (t.sends || []).forEach(function (s) {
        if (s && s.to && busMap[s.to]) {
          ch.setSend(s.to, { gainDb: num(s.gainDb, -12), preFader: !!s.preFader });
        }
      });
      trackMap[t.id] = ch;
    });
    if (proState.master && proState.master.gainDb != null && mixer.master && mixer.master.setGainDb) {
      mixer.master.setGainDb(proState.master.gainDb);
    }
    return { mixer: mixer, tracks: trackMap, buses: busMap };
  }

  NS.mixAssist = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    kind: 'on-device-signal-analysis',
    label: 'On-Device Signal-Analysis Mix Assistant',
    analyzeChannels: analyzeChannels,
    createAssistant: createAssistant,
    createProMixerState: createProMixerState,
    buildMixerGraph: buildMixerGraph
  };
  NS.modules = NS.modules || {};
  NS.modules.mixAssist = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = NS.mixAssist;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
