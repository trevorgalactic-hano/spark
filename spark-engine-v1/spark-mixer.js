/*
 * GALA♾️ Spark Engine v1 — Module 3: Mixer, master limiter, clip player, offline render
 * File: spark-mixer.js            Version: 1.0.0
 *
 * Additive, flag-gated module. It does not touch spark.html or any legacy
 * global (VOICE_DEST, CUR, CHAINCACHE, masterGain ...). It attaches to
 * window.SparkEngineV1 and exposes:
 *
 *   SparkEngineV1.loadMixerWorklets(ctx, {baseUrl})  -> Promise<{meter, limiter}>
 *   SparkEngineV1.createMixer(ctx, opts)             -> Mixer   (AudioContext or OfflineAudioContext)
 *   SparkEngineV1.createMixerAsync(ctx, opts)        -> Promise<Mixer> (loads worklets first)
 *   SparkEngineV1.createClipPlayer(ctx, opts)        -> ClipPlayer (window-driven, clock compatible)
 *   SparkEngineV1.renderOffline(project, opts)       -> Promise<{buffer, wav, blob, stats}>
 *   SparkEngineV1.encodeWav(buffer, opts)            -> {data:ArrayBuffer, clippedSamples, bitDepth, ...}
 *   SparkEngineV1.mixerInserts                       -> insert registry (gain, compressor, delay, reverb)
 *   SparkEngineV1.mixerUtils                         -> dB helpers, truePeak(), analyse()
 *
 * Gate: createMixer / renderOffline refuse to run unless SparkEngineV1.enabled
 * is true (localStorage['spark.engine.v1']==='1', ?engine=v1, or an explicit
 * SparkEngineV1.enabled = true) or opts.ignoreGate === true (tests/tools).
 *
 * Signal flow (every channel — track, aux or group bus):
 *   input(trim) -> [EQ bands, only non-flat ones instantiated] -> [insert]
 *     -> mute/solo gain -> (pre-fader send taps) -> fader -> StereoPanner
 *     -> (post-fader send taps, meter tap) -> output target (bus or master)
 * Master:
 *   input(headroom trim) -> fader -> brickwall limiter (worklet, lookahead)
 *     -> silence gain (panic / soft-stop) -> destination   (+ meter tap)
 */
(function (root) {
  'use strict';

  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  var MIXER_VERSION = '1.0.0';
  var LIMITER_DETECT_DELAY = 12; // must equal SparkLimiterV1.DETECT_DELAY in spark-limiter-worklet.js

  /* ------------------------------------------------------------------ gate */
  if (!Object.prototype.hasOwnProperty.call(NS, 'enabled')) {
    var enabledOverride;
    Object.defineProperty(NS, 'enabled', {
      configurable: true,
      enumerable: true,
      get: function () {
        if (enabledOverride !== undefined) return enabledOverride;
        try { if (root.localStorage && root.localStorage.getItem('spark.engine.v1') === '1') return true; } catch (e) { /* storage blocked */ }
        try { if (root.location && /[?&]engine=v1(&|$)/.test(root.location.search)) return true; } catch (e2) { /* no location */ }
        return false;
      },
      set: function (v) { enabledOverride = (v === null || v === undefined) ? undefined : !!v; }
    });
  }

  function assertGate(opts) {
    if (opts && opts.ignoreGate) return;
    if (!NS.enabled) {
      throw new Error('SparkEngineV1 mixer is disabled. Set localStorage["spark.engine.v1"]="1" (or SparkEngineV1.enabled = true) to opt in.');
    }
  }

  /* --------------------------------------------------------------- helpers */
  function dbToGain(db) { return (db === -Infinity || db <= -200) ? 0 : Math.pow(10, db / 20); }
  function gainToDb(g) { return g > 0 ? 20 * Math.log10(g) : -Infinity; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function isOfflineCtx(ctx) { return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Set an AudioParam either immediately (render setup) or with a short linear ramp (live UI). */
  function setParam(ctx, param, value, rampSec) {
    if (!(rampSec > 0)) {
      param.cancelScheduledValues(0);
      param.value = value;
      return;
    }
    var t = ctx.currentTime;
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
    else { param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); }
    param.linearRampToValueAtTime(value, t + rampSec);
  }

  var scriptBase = (function () {
    try {
      var cs = root.document && root.document.currentScript;
      if (cs && cs.src) return cs.src.replace(/[^/]*$/, '');
    } catch (e) { /* not in a document */ }
    return '';
  })();

  /* ------------------------------------------------------- worklet loading */
  var workletState = new WeakMap(); // ctx -> {meter:bool, limiter:bool, promise}

  function loadMixerWorklets(ctx, opts) {
    opts = opts || {};
    var st = workletState.get(ctx);
    if (st && st.promise) return st.promise;
    st = { meter: false, limiter: false, promise: null };
    workletState.set(ctx, st);
    if (!ctx.audioWorklet || typeof ctx.audioWorklet.addModule !== 'function') {
      st.promise = Promise.resolve({ meter: false, limiter: false });
      return st.promise;
    }
    var base = opts.baseUrl || NS.mixerWorkletBase || scriptBase || './';
    if (base && !/\/$/.test(base)) base += '/';
    var load = function (file, key) {
      return ctx.audioWorklet.addModule(base + file).then(function () { st[key] = true; }, function (err) {
        st[key] = false;
        if (root.console) root.console.warn('[SparkEngineV1] could not load ' + file + ':', err && err.message);
      });
    };
    st.promise = Promise.all([
      load('spark-meter-worklet.js', 'meter'),
      load('spark-limiter-worklet.js', 'limiter')
    ]).then(function () { return { meter: st.meter, limiter: st.limiter }; });
    return st.promise;
  }

  function workletsFor(ctx) {
    var st = workletState.get(ctx);
    return { meter: !!(st && st.meter), limiter: !!(st && st.limiter) };
  }

  /* --------------------------------------------------------------- inserts */
  var irCache = new Map();

  /** Deterministic (seeded) stereo reverb IR, so live and offline renders match. */
  function makeReverbIR(sampleRate, decay, damping, seed) {
    var key = sampleRate + '|' + decay + '|' + damping + '|' + seed;
    if (irCache.has(key)) return irCache.get(key);
    var len = Math.max(1, Math.ceil(decay * sampleRate));
    var buf = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: sampleRate });
    for (var c = 0; c < 2; c++) {
      var rnd = mulberry32((seed * 7919 + c * 104729) >>> 0);
      var d = buf.getChannelData(c);
      var y = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var env = Math.exp(-6.907755 * t); // -60 dB at the end of the IR
        var a = clamp(damping * t, 0, 0.98); // progressively darker tail
        var x = (rnd() * 2 - 1) * env;
        y = y + (1 - a) * (x - y);
        d[i] = y;
      }
    }
    if (irCache.size > 32) irCache.delete(irCache.keys().next().value);
    irCache.set(key, buf);
    return buf;
  }

  /**
   * Insert registry. create(ctx, params, own) — own(node) registers a node for
   * disposal and returns it. Returns {input, output, set(params)}.
   * tail(params) returns the effect's tail length in seconds (for renderOffline).
   */
  var INSERTS = {
    gain: {
      tail: function () { return 0; },
      create: function (ctx, p, own) {
        var g = own(ctx.createGain());
        g.gain.value = dbToGain(num(p.gainDb, 0));
        return { input: g, output: g, set: function (q) { if (q.gainDb != null) setParam(ctx, g.gain, dbToGain(q.gainDb), 0.01); } };
      }
    },
    compressor: {
      tail: function (p) { return num(p.release, 0.25); },
      create: function (ctx, p, own) {
        var c = own(ctx.createDynamicsCompressor());
        var mk = own(ctx.createGain());
        var apply = function (q, ramp) {
          if (q.threshold != null) setParam(ctx, c.threshold, q.threshold, ramp);
          if (q.ratio != null) setParam(ctx, c.ratio, q.ratio, ramp);
          if (q.knee != null) setParam(ctx, c.knee, q.knee, ramp);
          if (q.attack != null) setParam(ctx, c.attack, q.attack, ramp);
          if (q.release != null) setParam(ctx, c.release, q.release, ramp);
          if (q.makeupDb != null) setParam(ctx, mk.gain, dbToGain(q.makeupDb), ramp);
        };
        apply({ threshold: num(p.threshold, -18), ratio: num(p.ratio, 4), knee: num(p.knee, 6), attack: num(p.attack, 0.01), release: num(p.release, 0.2), makeupDb: num(p.makeupDb, 0) }, 0);
        c.connect(mk);
        return { input: c, output: mk, set: function (q) { apply(q, 0.01); }, reductionDb: function () { return c.reduction; } };
      }
    },
    delay: {
      tail: function (p) {
        var t = num(p.time, 0.3);
        var fb = clamp(num(p.feedback, 0.35), 0, 0.95);
        return fb > 0 ? t * (1 + Math.log(1e-5) / Math.log(fb)) : t; // repeats until about -100 dB
      },
      create: function (ctx, p, own) {
        var input = own(ctx.createGain());
        var output = own(ctx.createGain());
        var dry = own(ctx.createGain());
        var wet = own(ctx.createGain());
        var dl = own(ctx.createDelay(4));
        var lp = own(ctx.createBiquadFilter());
        var fb = own(ctx.createGain());
        lp.type = 'lowpass';
        var apply = function (q, ramp) {
          if (q.time != null) setParam(ctx, dl.delayTime, clamp(q.time, 0.001, 4), ramp);
          if (q.feedback != null) setParam(ctx, fb.gain, clamp(q.feedback, 0, 0.95), ramp);
          if (q.damp != null) setParam(ctx, lp.frequency, clamp(q.damp, 200, 20000), ramp);
          if (q.mix != null) { setParam(ctx, wet.gain, clamp(q.mix, 0, 1), ramp); setParam(ctx, dry.gain, 1 - clamp(q.mix, 0, 1), ramp); }
        };
        apply({ time: num(p.time, 0.3), feedback: num(p.feedback, 0.35), damp: num(p.damp, 6000), mix: num(p.mix, 0.3) }, 0);
        input.connect(dry); dry.connect(output);
        input.connect(dl); dl.connect(wet); wet.connect(output);
        dl.connect(lp); lp.connect(fb); fb.connect(dl);
        return { input: input, output: output, set: function (q) { apply(q, 0.02); } };
      }
    },
    reverb: {
      tail: function (p) { return num(p.preDelay, 0.01) + num(p.decay, 2.2); },
      create: function (ctx, p, own) {
        var input = own(ctx.createGain());
        var output = own(ctx.createGain());
        var dry = own(ctx.createGain());
        var wet = own(ctx.createGain());
        var pre = own(ctx.createDelay(1));
        var conv = own(ctx.createConvolver());
        var decay = clamp(num(p.decay, 2.2), 0.1, 12);
        conv.normalize = true;
        conv.buffer = makeReverbIR(ctx.sampleRate, decay, clamp(num(p.damping, 0.6), 0, 0.98), (num(p.seed, 1) >>> 0));
        pre.delayTime.value = clamp(num(p.preDelay, 0.01), 0, 1);
        var mix = clamp(num(p.mix, 1), 0, 1);
        wet.gain.value = mix; dry.gain.value = 1 - mix;
        input.connect(dry); dry.connect(output);
        input.connect(pre); pre.connect(conv); conv.connect(wet); wet.connect(output);
        return {
          input: input, output: output,
          set: function (q) {
            if (q.mix != null) { setParam(ctx, wet.gain, clamp(q.mix, 0, 1), 0.02); setParam(ctx, dry.gain, 1 - clamp(q.mix, 0, 1), 0.02); }
            if (q.preDelay != null) setParam(ctx, pre.delayTime, clamp(q.preDelay, 0, 1), 0.02);
          }
        };
      }
    }
  };

  var mixerInserts = {
    register: function (type, def) {
      if (!def || typeof def.create !== 'function') throw new Error('insert definition needs create(ctx, params, own)');
      INSERTS[type] = { create: def.create, tail: typeof def.tail === 'function' ? def.tail : function () { return 0; } };
    },
    types: function () { return Object.keys(INSERTS); },
    tailSeconds: function (desc) {
      if (!desc) return 0;
      if (typeof desc === 'function') return num(desc.tailSeconds, 0);
      var d = INSERTS[desc.type];
      return d ? Math.max(0, num(d.tail(desc.params || {}), 0)) : 0;
    }
  };

  /* ------------------------------------------------------------ EQ helpers */
  var EQ_DEFAULT = [
    { type: 'lowshelf', freq: 100, gainDb: 0, q: 0.707 },
    { type: 'peaking', freq: 400, gainDb: 0, q: 1.0 },
    { type: 'peaking', freq: 2500, gainDb: 0, q: 1.0 },
    { type: 'highshelf', freq: 8000, gainDb: 0, q: 0.707 }
  ];
  var GAINLESS = { highpass: 1, lowpass: 1, bandpass: 1, notch: 1, allpass: 1 };
  function bandActive(b) { return !!b && b.bypass !== true && (GAINLESS[b.type] === 1 || Math.abs(num(b.gainDb, 0)) > 1e-6); }
  function cloneBands(src) {
    var out = [];
    for (var i = 0; i < 4; i++) {
      var d = EQ_DEFAULT[i];
      var s = (src && src[i]) || {};
      out.push({ type: s.type || d.type, freq: num(s.freq, d.freq), gainDb: num(s.gainDb, d.gainDb), q: num(s.q, d.q), bypass: !!s.bypass });
    }
    return out;
  }

  /* =================================================================== MIXER */
  function createMixer(ctx, opts) {
    opts = opts || {};
    assertGate(opts);
    if (!ctx || typeof ctx.createGain !== 'function') throw new Error('createMixer(ctx): an AudioContext or OfflineAudioContext is required');

    var offline = isOfflineCtx(ctx);
    var wk = workletsFor(ctx);
    var defaultRamp = num(opts.rampMs, offline ? 0 : 8) / 1000;
    var meterInterval = Math.max(128, Math.round(ctx.sampleRate * num(opts.meterIntervalMs, 50) / 1000));
    var wantMeters = opts.meters !== false;
    var limiterMode = opts.limiter || 'auto'; // 'auto' | 'worklet' | 'compressor' | 'none'
    if (limiterMode === 'auto') limiterMode = wk.limiter ? 'worklet' : 'compressor';
    if (limiterMode === 'worklet' && !wk.limiter) throw new Error('limiter worklet not loaded for this context; await SparkEngineV1.loadMixerWorklets(ctx) first');

    var disposed = false;
    var nodes = new Set();
    var created = 0;
    var channels = new Map();
    var order = [];
    var idSeq = 0;
    var listeners = {};
    var mixerApi; // assigned below; channels call back into it

    var pendingReady = new Set(); // promises for worklet processors not yet constructed on the audio thread
    function own(node) { nodes.add(node); created++; return node; }
    /** Track an AudioWorkletNode until its processor reports 'ready' / 'latency' (processors are created asynchronously). */
    function trackReady(node) {
      var settle;
      var pr = new Promise(function (res) { settle = res; });
      node.__sparkReady = function () { if (settle) { settle(); settle = null; pendingReady.delete(pr); } };
      pendingReady.add(pr);
      return node;
    }
    function release(node) {
      if (!node) return;
      try { node.disconnect(); } catch (e) { /* already disconnected */ }
      if (node.__sparkReady) { node.__sparkReady(); node.__sparkReady = null; }
      if (node.port) { try { node.port.postMessage({ type: 'dispose' }); node.port.onmessage = null; node.port.close(); } catch (e2) { /* ignore */ } }
      nodes.delete(node);
    }
    function emit(type, data) { (listeners[type] || []).slice().forEach(function (fn) { try { fn(data); } catch (e) { if (root.console) root.console.error(e); } }); }
    function rampFor(o) { return (o && o.rampMs != null) ? o.rampMs / 1000 : (o && o.immediate ? 0 : defaultRamp); }

    /* ------------------------------------------------------------ meters */
    function readMeter(s) {
      return {
        peakDb: s.peak.map(gainToDb), rmsDb: s.rms.map(gainToDb), holdDb: s.hold.map(gainToDb),
        truePeakDb: s.truePeak ? s.truePeak.map(gainToDb) : null, clips: s.clips.slice(), frame: s.frame
      };
    }
    function attachMeter(target, source, mopts) {
      if (!wantMeters) return null;
      var state = { peak: [0, 0], rms: [0, 0], hold: [0, 0], truePeak: null, clips: [0, 0], frame: 0 };
      var node;
      if (wk.meter) {
        node = own(new AudioWorkletNode(ctx, 'spark-meter-v1', {
          numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
          processorOptions: { channels: 2, intervalFrames: meterInterval, truePeak: !!(mopts && mopts.truePeak), clipLevel: num(mopts && mopts.clipLevel, 1.0) }
        }));
        trackReady(node);
        node.port.onmessage = function (e) {
          var m = e.data;
          if (m && m.type === 'ready') { node.__sparkReady(); return; }
          if (!m || m.type !== 'meter') return;
          node.__sparkReady();
          state.peak = m.peak; state.rms = m.rms; state.hold = m.hold; state.truePeak = m.truePeak; state.clips = m.clips; state.frame = m.frame;
          if (typeof target.onmeter === 'function') target.onmeter(readMeter(state));
        };
        source.connect(node);
        return { node: node, read: function () { return readMeter(state); } };
      }
      if (offline) return null; // analysers cannot be read meaningfully during an offline render
      var splitter = own(ctx.createChannelSplitter(2));
      var anL = own(ctx.createAnalyser());
      var anR = own(ctx.createAnalyser());
      anL.fftSize = 2048; anR.fftSize = 2048;
      source.connect(splitter); splitter.connect(anL, 0); splitter.connect(anR, 1);
      var buf = new Float32Array(2048);
      return {
        node: splitter, extra: [anL, anR],
        read: function () {
          [anL, anR].forEach(function (a, c) {
            a.getFloatTimeDomainData(buf);
            var pk = 0, ss = 0;
            for (var i = 0; i < buf.length; i++) { var x = buf[i]; var ax = x < 0 ? -x : x; if (ax > pk) pk = ax; ss += x * x; }
            state.peak[c] = pk; state.rms[c] = Math.sqrt(ss / buf.length);
            if (pk > state.hold[c]) state.hold[c] = pk;
          });
          return readMeter(state);
        }
      };
    }
    function detachMeter(m) {
      if (!m) return;
      release(m.node);
      if (m.extra) m.extra.forEach(release);
    }

    /* ------------------------------------------------------------ master */
    var master = (function () {
      var ceilingDb = clamp(num(opts.ceilingDb, -1), -24, 0);
      var releaseMs = clamp(num(opts.releaseMs, 80), 1, 2000);
      var lookaheadMs = clamp(num(opts.lookaheadMs, 5), 0.5, 50);
      var input = own(ctx.createGain());
      var fader = own(ctx.createGain());
      var silence = own(ctx.createGain());
      input.gain.value = dbToGain(num(opts.headroomDb, num(opts.trimDb, -3)));
      fader.gain.value = dbToGain(num(opts.masterGainDb, 0));
      input.connect(fader);
      var lim = null, comp = null, shaper = null, latencyFrames = 0, grDb = 0, guardHits = 0;
      var lookaheadFrames = Math.max(1, Math.round(lookaheadMs * ctx.sampleRate / 1000));

      function shaperCurve(db) {
        var c = dbToGain(db);
        var n = 4097;
        var curve = new Float32Array(n);
        for (var i = 0; i < n; i++) { var x = (i / (n - 1)) * 2 - 1; curve[i] = clamp(x, -c, c); }
        return curve;
      }

      if (limiterMode === 'worklet') {
        lim = own(new AudioWorkletNode(ctx, 'spark-limiter-v1', {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
          parameterData: { ceilingDb: ceilingDb, releaseMs: releaseMs },
          processorOptions: { lookaheadFrames: lookaheadFrames, reportFrames: offline ? 0 : meterInterval }
        }));
        trackReady(lim);
        lim.port.onmessage = function (e) {
          var m = e.data;
          if (!m) return;
          lim.__sparkReady();
          if (m.type === 'gr') { grDb = m.minGainDb; guardHits = m.guardHits; } else if (m.type === 'latency' && m.frames !== latencyFrames && root.console) {
            root.console.error('[SparkEngineV1] limiter latency mismatch: worklet ' + m.frames + ' vs mixer ' + latencyFrames + ' frames');
          }
        };
        latencyFrames = lookaheadFrames + LIMITER_DETECT_DELAY;
        fader.connect(lim); lim.connect(silence);
      } else if (limiterMode === 'compressor') {
        // Fallback when AudioWorklet is unavailable: fast compressor + hard clip at the ceiling.
        // Peaks are guaranteed <= ceiling by the shaper, but overs are clipped, not smoothly limited.
        comp = own(ctx.createDynamicsCompressor());
        comp.threshold.value = ceilingDb - 2; comp.knee.value = 0; comp.ratio.value = 20;
        comp.attack.value = 0.001; comp.release.value = releaseMs / 1000;
        shaper = own(ctx.createWaveShaper());
        shaper.curve = shaperCurve(ceilingDb);
        fader.connect(comp); comp.connect(shaper); shaper.connect(silence);
        latencyFrames = 0; // the compressor's internal pre-delay is not exposed by the Web Audio API
      } else {
        fader.connect(silence);
      }
      silence.connect(opts.destination || ctx.destination);

      var api = {
        id: 'master', kind: 'master', input: input, output: silence, onmeter: null,
        limiterMode: limiterMode, latencyFrames: latencyFrames, lookaheadMs: lookaheadMs,
        setTrimDb: function (db, o) { setParam(ctx, input.gain, dbToGain(db), rampFor(o)); },
        getTrimDb: function () { return gainToDb(input.gain.value); },
        setGainDb: function (db, o) { setParam(ctx, fader.gain, dbToGain(db), rampFor(o)); },
        getGainDb: function () { return gainToDb(fader.gain.value); },
        setCeilingDb: function (db) {
          ceilingDb = clamp(db, -24, 0);
          if (lim) lim.parameters.get('ceilingDb').setValueAtTime(ceilingDb, ctx.currentTime);
          if (comp) comp.threshold.setValueAtTime(ceilingDb - 2, ctx.currentTime);
          if (shaper) shaper.curve = shaperCurve(ceilingDb);
        },
        getCeilingDb: function () { return ceilingDb; },
        setReleaseMs: function (ms) {
          releaseMs = clamp(ms, 1, 2000);
          if (lim) lim.parameters.get('releaseMs').setValueAtTime(releaseMs, ctx.currentTime);
          if (comp) comp.release.setValueAtTime(releaseMs / 1000, ctx.currentTime);
        },
        getReleaseMs: function () { return releaseMs; },
        /** Most recent gain reduction (dB, <= 0). Worklet reports ~every meter interval (live only). */
        getGainReductionDb: function () { return comp ? comp.reduction : grDb; },
        getGuardHits: function () { return guardHits; },
        /** Soft-stop: ramp the whole mix to silence (fixes "Stop doesn't silence"). */
        silence: function (rampMs) { setParam(ctx, silence.gain, 0, Math.max(0.001, num(rampMs, 30) / 1000)); },
        unsilence: function (rampMs) { setParam(ctx, silence.gain, 1, Math.max(0.001, num(rampMs, 10) / 1000)); },
        getMeter: function () { return api._meter ? api._meter.read() : null; },
        _dispose: function () {
          detachMeter(api._meter);
          [input, fader, lim, comp, shaper, silence].forEach(release);
        },
        toJSON: function () {
          return { trimDb: gainToDb(input.gain.value), gainDb: gainToDb(fader.gain.value), ceilingDb: ceilingDb, releaseMs: releaseMs, lookaheadMs: lookaheadMs };
        }
      };
      api._meter = attachMeter(api, silence, { truePeak: true, clipLevel: dbToGain(ceilingDb) * 1.0001 });
      return api;
    })();

    /* ----------------------------------------------------------- channels */
    function resolveTarget(id) {
      if (id == null || id === 'master') return master;
      var t = channels.get(String(id));
      if (!t) throw new Error('unknown bus "' + id + '"');
      if (t.kind === 'track') throw new Error('cannot route into track "' + id + '"; route to a bus');
      return t;
    }

    /** Would routing `from` into bus `toId` create a feedback loop? */
    function createsCycle(from, toId) {
      if (toId == null || toId === 'master') return false;
      var seen = new Set();
      var stack = [String(toId)];
      while (stack.length) {
        var id = stack.pop();
        if (id === from.id) return true;
        if (seen.has(id)) continue;
        seen.add(id);
        var ch = channels.get(id);
        if (!ch) continue;
        if (ch._outputId && ch._outputId !== 'master') stack.push(ch._outputId);
        ch._sends.forEach(function (s, to) { stack.push(to); });
      }
      return false;
    }

    function createChannel(spec) {
      spec = spec || {};
      var kind = spec.kind || 'track';
      if (kind !== 'track' && kind !== 'aux' && kind !== 'group') throw new Error('channel kind must be track | aux | group');
      var id = spec.id != null ? String(spec.id) : (kind + '-' + (++idSeq));
      if (id === 'master' || channels.has(id)) throw new Error('channel id "' + id + '" already exists');

      var input = own(ctx.createGain());
      var muteG = own(ctx.createGain());
      var fader = own(ctx.createGain());
      var panner = own(ctx.createStereoPanner());
      muteG.connect(fader); fader.connect(panner);

      var bands = cloneBands(spec.eq && spec.eq.bands);
      var eqEnabled = !(spec.eq && spec.eq.enabled === false);
      var eqNodes = [null, null, null, null];
      var insert = null; // {desc, input, output, set, nodes:Set}
      var userMute = !!spec.mute;
      var effMuted = null;

      var ch = {
        id: id, kind: kind, name: spec.name || id, input: input, output: panner,
        solo: !!spec.solo, soloSafe: spec.soloSafe != null ? !!spec.soloSafe : (kind === 'aux'),
        onmeter: null, _outputId: null, _sends: new Map(), _disposed: false
      };

      function rewire() {
        try { input.disconnect(); } catch (e) { /* none */ }
        eqNodes.forEach(function (n) { if (n) { try { n.disconnect(); } catch (e2) { /* none */ } } });
        if (insert) { try { insert.output.disconnect(); } catch (e3) { /* none */ } }
        var head = input;
        for (var i = 0; i < 4; i++) {
          if (eqNodes[i]) { head.connect(eqNodes[i]); head = eqNodes[i]; }
        }
        if (insert) { head.connect(insert.input); head = insert.output; }
        head.connect(muteG);
      }

      function applyBand(i, ramp) { // returns true when the chain topology changed
        var b = bands[i];
        var want = eqEnabled && bandActive(b);
        var n = eqNodes[i];
        var f = clamp(b.freq, 10, ctx.sampleRate / 2 - 1);
        if (want && !n) {
          n = eqNodes[i] = own(ctx.createBiquadFilter());
          n.type = b.type; n.frequency.value = f; n.Q.value = b.q; n.gain.value = b.gainDb;
          return true;
        }
        if (!want && n) { release(n); eqNodes[i] = null; return true; }
        if (want && n) {
          if (n.type !== b.type) n.type = b.type;
          setParam(ctx, n.frequency, f, ramp);
          setParam(ctx, n.Q, b.q, ramp);
          setParam(ctx, n.gain, b.gainDb, ramp);
        }
        return false;
      }

      ch.setTrimDb = function (db, o) { setParam(ctx, input.gain, dbToGain(db), rampFor(o)); return ch; };
      ch.getTrimDb = function () { return gainToDb(input.gain.value); };
      ch.setGainDb = function (db, o) { setParam(ctx, fader.gain, dbToGain(Math.min(db, 12)), rampFor(o)); return ch; };
      ch.getGainDb = function () { return gainToDb(fader.gain.value); };
      ch.setPan = function (p, o) { setParam(ctx, panner.pan, clamp(num(p, 0), -1, 1), rampFor(o)); return ch; };
      ch.getPan = function () { return panner.pan.value; };
      ch.setMute = function (m, o) { userMute = !!m; mixerApi._updateSolo(o); return ch; };
      ch.isMuted = function () { return userMute; };
      ch.isAudible = function () { return effMuted === false; };
      ch.setSolo = function (s, o) { ch.solo = !!s; mixerApi._updateSolo(o); return ch; };
      ch.setSoloSafe = function (s, o) { ch.soloSafe = !!s; mixerApi._updateSolo(o); return ch; };
      ch._userMute = function () { return userMute; };
      ch._applyEffectiveMute = function (muted, o) {
        if (effMuted === muted) return;
        var first = effMuted === null;
        effMuted = muted;
        // 5 ms minimum ramp live so mute/solo never click; immediate on first set and offline setup.
        var r = first ? 0 : rampFor(o);
        if (!first && !offline && !(o && o.immediate)) r = Math.max(r, 0.005);
        setParam(ctx, muteG.gain, muted ? 0 : 1, r);
      };

      ch.setEq = function (cfg, o) {
        cfg = cfg || {};
        if (cfg.enabled != null) eqEnabled = !!cfg.enabled;
        if (cfg.bands) {
          for (var i = 0; i < 4; i++) {
            var s = cfg.bands[i];
            if (!s) continue;
            var b = bands[i];
            if (s.type) b.type = s.type;
            if (s.freq != null) b.freq = s.freq;
            if (s.gainDb != null) b.gainDb = s.gainDb;
            if (s.q != null) b.q = s.q;
            if (s.bypass != null) b.bypass = !!s.bypass;
          }
        }
        var changed = false;
        for (var j = 0; j < 4; j++) changed = applyBand(j, rampFor(o)) || changed;
        if (changed) rewire();
        return ch;
      };
      ch.setEqBand = function (index, band, o) { var b = [null, null, null, null]; b[index] = band; return ch.setEq({ bands: b }, o); };
      ch.getEq = function () { return { enabled: eqEnabled, bands: cloneBands(bands) }; };
      ch.activeEqBands = function () { return eqNodes.filter(Boolean).length; };

      /** desc: {type:'reverb'|'delay'|'compressor'|'gain'|<registered>, params} | function(ctx, own) -> {input, output} | null */
      ch.setInsert = function (desc) {
        if (insert) { insert.nodes.forEach(release); insert = null; }
        if (desc) {
          var set = new Set();
          var ownIns = function (n) { set.add(n); return own(n); };
          var inst;
          if (typeof desc === 'function') {
            inst = desc(ctx, ownIns);
            if (!inst || !inst.input || !inst.output) throw new Error('custom insert must return {input, output}');
            [inst.input, inst.output].concat(inst.nodes || []).forEach(function (n) { if (!set.has(n)) ownIns(n); });
          } else {
            var def = INSERTS[desc.type];
            if (!def) throw new Error('unknown insert type "' + desc.type + '" (known: ' + Object.keys(INSERTS).join(', ') + ')');
            inst = def.create(ctx, desc.params || {}, ownIns);
          }
          insert = { desc: desc, input: inst.input, output: inst.output, set: inst.set || function () {}, nodes: set, api: inst };
        }
        rewire();
        return ch;
      };
      ch.setInsertParams = function (params) {
        if (!insert) return ch;
        insert.set(params || {});
        if (typeof insert.desc === 'object') insert.desc = { type: insert.desc.type, params: Object.assign({}, insert.desc.params, params) };
        return ch;
      };
      ch.getInsert = function () { return insert ? insert.desc : null; };

      ch.setOutput = function (to) {
        to = to == null ? 'master' : String(to);
        if (to === ch.id) throw new Error('channel cannot output to itself');
        if (createsCycle(ch, to)) throw new Error('routing ' + ch.id + ' -> ' + to + ' would create a feedback loop');
        var target = resolveTarget(to);
        if (ch._outputId != null) {
          var old = ch._outputId === 'master' ? master : channels.get(ch._outputId);
          if (old) { try { panner.disconnect(old.input); } catch (e) { /* not connected */ } }
        }
        panner.connect(target.input);
        ch._outputId = to;
        mixerApi._updateSolo({ immediate: true });
        return ch;
      };
      ch.getOutput = function () { return ch._outputId; };

      /** Send to an aux/group bus. o.pre=true taps pre-fader (after insert and mute). */
      ch.setSend = function (to, levelDb, o) {
        to = String(to);
        o = o || {};
        var target = resolveTarget(to);
        if (target === master) throw new Error('send to a bus, not master');
        var s = ch._sends.get(to);
        if (!s) {
          if (to === ch.id || createsCycle(ch, to)) throw new Error('send ' + ch.id + ' -> ' + to + ' would create a feedback loop');
          s = { node: own(ctx.createGain()), pre: !!o.pre, levelDb: num(levelDb, 0) };
          s.node.gain.value = dbToGain(s.levelDb);
          ch._sends.set(to, s);
          (s.pre ? muteG : panner).connect(s.node);
          s.node.connect(target.input);
        } else {
          if (o.pre != null && !!o.pre !== s.pre) {
            try { (s.pre ? muteG : panner).disconnect(s.node); } catch (e) { /* none */ }
            s.pre = !!o.pre;
            (s.pre ? muteG : panner).connect(s.node);
          }
          if (levelDb != null) { s.levelDb = levelDb; setParam(ctx, s.node.gain, dbToGain(levelDb), rampFor(o)); }
        }
        mixerApi._updateSolo({ immediate: true });
        return ch;
      };
      ch.removeSend = function (to) {
        var s = ch._sends.get(String(to));
        if (s) { release(s.node); ch._sends.delete(String(to)); }
        return ch;
      };
      ch.getSends = function () {
        var out = [];
        ch._sends.forEach(function (s, to) { out.push({ to: to, levelDb: s.levelDb, pre: s.pre }); });
        return out;
      };

      ch.getMeter = function () { return ch._meter ? ch._meter.read() : null; };
      /** Connect an AudioNode (synth voice, buffer source, mic) into this channel. */
      ch.connectSource = function (node) { node.connect(input); return ch; };

      ch.toJSON = function () {
        var ins = null;
        if (insert) ins = typeof insert.desc === 'function' ? { type: 'custom' } : { type: insert.desc.type, params: Object.assign({}, insert.desc.params) };
        return {
          id: ch.id, kind: kind, name: ch.name, trimDb: ch.getTrimDb(), gainDb: ch.getGainDb(), pan: ch.getPan(),
          mute: userMute, solo: ch.solo, soloSafe: ch.soloSafe, eq: ch.getEq(), insert: ins,
          sends: ch.getSends(), output: ch._outputId || 'master'
        };
      };

      ch.dispose = function () {
        if (ch._disposed) return;
        ch._disposed = true;
        // Anything routed into this bus falls back to master; sends to it are removed.
        channels.forEach(function (other) {
          if (other === ch) return;
          if (other._outputId === ch.id) other.setOutput('master');
          if (other._sends.has(ch.id)) other.removeSend(ch.id);
        });
        detachMeter(ch._meter);
        ch._sends.forEach(function (s) { release(s.node); });
        ch._sends.clear();
        if (insert) { insert.nodes.forEach(release); insert = null; }
        eqNodes.forEach(release);
        [input, muteG, fader, panner].forEach(release);
        channels.delete(ch.id);
        var k = order.indexOf(ch.id);
        if (k >= 0) order.splice(k, 1);
        if (!disposed) mixerApi._updateSolo({ immediate: true });
        emit('change', { type: 'remove', id: ch.id });
      };

      // ---- initial state: set directly (no ramps) so live and offline graphs start identical
      channels.set(id, ch);
      order.push(id);
      input.gain.value = dbToGain(num(spec.trimDb, 0));
      fader.gain.value = dbToGain(num(spec.gainDb, 0));
      panner.pan.value = clamp(num(spec.pan, 0), -1, 1);
      for (var bi = 0; bi < 4; bi++) applyBand(bi, 0);
      if (spec.insert) ch.setInsert(spec.insert); else rewire();
      ch._meter = spec.meter === false ? null : attachMeter(ch, panner, null);
      ch.setOutput(spec.output || 'master');
      return ch;
    }

    /* ------------------------------------------------------------- solo */
    // Audible set when anything is soloed: soloed channels, everything they feed
    // (outputs and sends, so a soloed track's group bus and reverb return stay up),
    // everything feeding them (soloing a group bus keeps its tracks), and solo-safe channels.
    function computeAudible() {
      var anySolo = false;
      channels.forEach(function (c) { if (c.solo) anySolo = true; });
      var audible = new Set();
      if (!anySolo) { channels.forEach(function (c) { audible.add(c.id); }); return audible; }
      function down(id, seen) {
        if (id == null || id === 'master' || seen.has(id)) return;
        seen.add(id); audible.add(id);
        var c = channels.get(id);
        if (!c) return;
        down(c._outputId, seen);
        c._sends.forEach(function (s, to) { down(to, seen); });
      }
      function feeds(c, targetId, seen) {
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        var nexts = [];
        if (c._outputId && c._outputId !== 'master') nexts.push(c._outputId);
        c._sends.forEach(function (s, to) { nexts.push(to); });
        for (var i = 0; i < nexts.length; i++) {
          if (nexts[i] === targetId) return true;
          var n = channels.get(nexts[i]);
          if (n && feeds(n, targetId, seen)) return true;
        }
        return false;
      }
      channels.forEach(function (c) {
        if (c.soloSafe) audible.add(c.id);
        if (!c.solo) return;
        down(c.id, new Set());
        channels.forEach(function (o) { if (o !== c && feeds(o, c.id, new Set())) audible.add(o.id); });
      });
      return audible;
    }

    /* ------------------------------------------------------------ public */
    mixerApi = {
      version: MIXER_VERSION,
      context: ctx,
      offline: offline,
      master: master,
      latencyFrames: master.latencyFrames,
      latencySeconds: master.latencyFrames / ctx.sampleRate,
      limiterMode: limiterMode,
      workletMeters: wk.meter && wantMeters,

      /**
       * Resolves once every AudioWorklet processor created so far (limiter, meters)
       * is running on the audio thread. Await it before the first live playback:
       * processors are constructed asynchronously, and audio reaching a not-yet-
       * constructed limiter is output as silence.
       */
      ready: function () { return Promise.all(Array.from(pendingReady)).then(function () { return mixerApi; }); },

      addTrack: function (spec) { var c = createChannel(Object.assign({}, spec, { kind: 'track' })); emit('change', { type: 'add', id: c.id }); return c; },
      addBus: function (spec) { var s = Object.assign({ kind: 'aux' }, spec); if (s.kind === 'track') s.kind = 'aux'; var c = createChannel(s); emit('change', { type: 'add', id: c.id }); return c; },
      getChannel: function (id) { return id === 'master' ? master : (channels.get(String(id)) || null); },
      channels: function () { return order.map(function (id) { return channels.get(id); }); },
      tracks: function () { return mixerApi.channels().filter(function (c) { return c.kind === 'track'; }); },
      buses: function () { return mixerApi.channels().filter(function (c) { return c.kind !== 'track'; }); },
      removeChannel: function (id) { var c = channels.get(String(id)); if (c) c.dispose(); },
      inputFor: function (id) { var c = mixerApi.getChannel(id); if (!c) throw new Error('unknown channel "' + id + '"'); return c.input; },

      _updateSolo: function (o) {
        var aud = computeAudible();
        channels.forEach(function (c) { c._applyEffectiveMute(c._userMute() || !aud.has(c.id), o); });
      },

      /**
       * Apply a serialisable mixer state (Mixer.toJSON() shape). Channels with
       * matching ids are updated, missing ones created; {prune:true} removes the rest.
       * Defaults to immediate (no ramps) so offline renders start in the final state.
       */
      applyProject: function (state, o) {
        state = state || {};
        o = Object.assign({ immediate: true }, o);
        var list = state.channels || [];
        var seen = new Set();
        // Pass 1: create/update in listed order (everything routes to master until pass 2).
        [null].forEach(function () {
          list.forEach(function (cs) {
            var kind = cs.kind || 'track';
            var cid = String(cs.id);
            seen.add(cid);
            var c = channels.get(cid);
            if (!c) {
              createChannel({ id: cid, kind: kind, name: cs.name, trimDb: cs.trimDb, gainDb: cs.gainDb, pan: cs.pan, eq: cs.eq, insert: cs.insert, soloSafe: cs.soloSafe, meter: cs.meter });
            } else {
              c.setTrimDb(num(cs.trimDb, 0), o); c.setGainDb(num(cs.gainDb, 0), o); c.setPan(num(cs.pan, 0), o);
              if (cs.eq) c.setEq(cs.eq, o);
              if (cs.insert !== undefined) c.setInsert(cs.insert);
              if (cs.soloSafe != null) c.soloSafe = !!cs.soloSafe;
            }
          });
        });
        if (o.prune) mixerApi.channels().forEach(function (c) { if (!seen.has(c.id)) c.dispose(); });
        list.forEach(function (cs) {
          var c = channels.get(String(cs.id));
          c.setOutput(cs.output || 'master');
          var want = new Set();
          (cs.sends || []).forEach(function (s) { want.add(String(s.to)); c.setSend(s.to, s.levelDb, { pre: !!s.pre, immediate: o.immediate, rampMs: o.rampMs }); });
          c.getSends().forEach(function (s) { if (!want.has(s.to)) c.removeSend(s.to); });
          c.solo = !!cs.solo;
          c.setMute(!!cs.mute, o);
        });
        if (state.master) {
          var m = state.master;
          if (m.trimDb != null) master.setTrimDb(m.trimDb, o);
          if (m.gainDb != null) master.setGainDb(m.gainDb, o);
          if (m.ceilingDb != null) master.setCeilingDb(m.ceilingDb);
          if (m.releaseMs != null) master.setReleaseMs(m.releaseMs);
        }
        mixerApi._updateSolo(o);
        emit('change', { type: 'project' });
        return mixerApi;
      },

      toJSON: function () {
        return { version: MIXER_VERSION, master: master.toJSON(), channels: mixerApi.channels().map(function (c) { return c.toJSON(); }) };
      },

      /** Longest insert-tail chain plus limiter release; used by renderOffline. */
      estimateTailSeconds: function () { return estimateTail(mixerApi.toJSON(), mixerApi.channels()); },

      on: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); return function () { mixerApi.off(type, fn); }; },
      off: function (type, fn) { var l = listeners[type]; if (l) { var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },

      /** Diagnostics. liveNodes = nodes this mixer created and still owns (0 after dispose). */
      stats: function () { return { channels: channels.size, liveNodes: nodes.size, createdNodes: created, limiterMode: limiterMode, workletMeters: wk.meter && wantMeters, disposed: disposed }; },

      dispose: function () {
        if (disposed) return;
        disposed = true;
        mixerApi.channels().slice().reverse().forEach(function (c) { c.dispose(); });
        master._dispose();
        nodes.forEach(release);
        nodes.clear();
        listeners = {};
      }
    };

    mixerApi._updateSolo({ immediate: true });
    return mixerApi;
  }

  function estimateTail(state, liveChannels) {
    var byId = {};
    (state.channels || []).forEach(function (c) { byId[String(c.id)] = c; });
    var memo = {};
    function tailFrom(id, depth) {
      if (id == null || id === 'master' || depth > 32) return 0;
      id = String(id);
      if (memo[id] != null) return memo[id];
      var c = byId[id];
      if (!c) return 0;
      var own = mixerInserts.tailSeconds(c.insert);
      if (c.insert && c.insert.type === 'custom' && liveChannels) {
        var lc = liveChannels.filter(function (x) { return x.id === id; })[0];
        var d = lc && lc.getInsert();
        if (typeof d === 'function') own = num(d.tailSeconds, 0);
      }
      var next = tailFrom(c.output, depth + 1);
      (c.sends || []).forEach(function (s) { next = Math.max(next, tailFrom(s.to, depth + 1)); });
      memo[id] = own + next;
      return memo[id];
    }
    var t = 0;
    (state.channels || []).forEach(function (c) { t = Math.max(t, tailFrom(c.id, 0)); });
    var rel = state.master ? num(state.master.releaseMs, 80) : 80;
    return t + 5 * rel / 1000;
  }

  function createMixerAsync(ctx, opts) {
    try { assertGate(opts); } catch (e) { return Promise.reject(e); }
    return loadMixerWorklets(ctx, opts).then(function () { return createMixer(ctx, opts).ready(); });
  }

  /* ============================================================ CLIP PLAYER */
  /**
   * Timeline clip player. Clips are positioned in timeline seconds and play at
   * FULL length (no per-bar truncation) with offset, gain and fades. It only
   * schedules inside windows passed to onSchedule(windowStart, windowEnd) —
   * AudioContext seconds by default, or timeline seconds with
   * opts.windowTimeBase:'timeline' — the v1 clock's onSchedule contract.
   *
   * clip = {id, trackId, buffer:AudioBuffer, start, offset=0, duration=buffer-offset,
   *         gainDb=0, fadeIn=0, fadeOut=0, fadeShape:'linear'|'equalPower', mute=false}
   */
  function createClipPlayer(ctx, opts) {
    opts = opts || {};
    var mixer = opts.mixer || null;
    var timeBase = opts.windowTimeBase === 'timeline' ? 'timeline' : 'context';
    var clips = [];
    var scheduled = new Set();
    var voices = new Set();
    var playing = false;
    var anchorCtx = 0, anchorTl = 0;
    var stats = { scheduled: 0, lateStarts: 0, lateSecondsMax: 0, ended: 0, minLeadSeconds: null, locates: 0, clockReanchors: [] };
    var disposed = false;
    var offline = isOfflineCtx(ctx);

    function toCtx(tl) { return anchorCtx + (tl - anchorTl); }
    function toTl(ct) { return anchorTl + (ct - anchorCtx); }

    function destFor(clip) {
      if (typeof opts.destinationFor === 'function') { var d = opts.destinationFor(clip.trackId, clip); if (d) return d; }
      if (mixer && clip.trackId != null) { var ch = mixer.getChannel(clip.trackId); if (ch) return ch.input; }
      return opts.destination || ctx.destination;
    }

    function norm(c, i) {
      if (!c || !c.buffer) throw new Error('clip ' + i + ' needs an AudioBuffer in .buffer');
      var off = Math.max(0, num(c.offset, 0));
      var maxDur = Math.max(0, c.buffer.duration - off);
      var dur = clamp(num(c.duration, maxDur), 0, maxDur);
      var fi = Math.max(0, num(c.fadeIn, 0));
      var fo = Math.max(0, num(c.fadeOut, 0));
      if (fi + fo > dur && fi + fo > 0) { var k = dur / (fi + fo); fi *= k; fo *= k; }
      return {
        id: c.id != null ? String(c.id) : ('clip-' + i), trackId: c.trackId, buffer: c.buffer,
        start: num(c.start, 0), offset: off, duration: dur, gain: dbToGain(num(c.gainDb, 0)),
        fadeIn: fi, fadeOut: fo, shape: c.fadeShape === 'equalPower' ? 'equalPower' : 'linear', mute: !!c.mute, src: c
      };
    }

    function fadeValue(shape, x, dirIn) { // x in [0,1]
      x = clamp(x, 0, 1);
      if (shape === 'equalPower') return dirIn ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2);
      return dirIn ? x : 1 - x;
    }
    function envAt(c, p) {
      var v = c.gain;
      if (c.fadeIn > 0 && p < c.fadeIn) v *= fadeValue(c.shape, p / c.fadeIn, true);
      var foStart = c.duration - c.fadeOut;
      if (c.fadeOut > 0 && p > foStart) v *= fadeValue(c.shape, (p - foStart) / c.fadeOut, false);
      return v;
    }
    /** Automate clip-local [p0, p1] starting at ctx time t0. */
    function rampSeg(param, c, p0, p1, t0) {
      if (p1 <= p0) return;
      if (c.shape === 'equalPower') {
        var n = 32;
        var curve = new Float32Array(n);
        for (var i = 0; i < n; i++) curve[i] = envAt(c, p0 + (p1 - p0) * i / (n - 1));
        try { param.setValueCurveAtTime(curve, t0, p1 - p0); return; } catch (e) { /* overlapping event: fall back to linear */ }
        param.setValueAtTime(envAt(c, p0), t0);
      }
      param.linearRampToValueAtTime(envAt(c, p1), t0 + (p1 - p0));
    }

    /**
     * Snap a start time to an exact sample frame such that time * sampleRate is an
     * integer in double precision. Web Audio starts buffer sources sub-sample
     * accurately, so 0.131 s (= 6288.000000000001 frames) would otherwise start a
     * frame late with interpolation, and live (offset anchor) vs offline (zero
     * anchor) renders would differ. Snapping makes both bit-identical per clip.
     */
    function snapTime(t) {
      var sr = ctx.sampleRate;
      var fr = Math.round(t * sr);
      var w = fr / sr;
      for (var i = 0; i < 8; i++) {
        var pr = w * sr;
        if (pr === fr) break;
        var ulp = Math.max(Math.abs(w) * Number.EPSILON, Number.MIN_VALUE);
        w = pr > fr ? w - ulp : w + ulp;
      }
      return w;
    }

    function scheduleClip(c, fromTl) {
      var p0 = fromTl - c.start; // clip-local position at start
      if (p0 >= c.duration) return;
      var when = toCtx(fromTl);
      if (opts.snapToFrame !== false) {
        var snapped = snapTime(when);
        if (fromTl > c.start) p0 += snapped - when; // mid-clip start: keep audio aligned to the timeline
        when = snapped;
      }
      if (!offline && when < ctx.currentTime) {
        var late = ctx.currentTime - when;
        stats.lateStarts++; stats.lateSecondsMax = Math.max(stats.lateSecondsMax, late);
        var nw = snapTime(ctx.currentTime + 1 / ctx.sampleRate);
        p0 += nw - when; when = nw;
        if (p0 >= c.duration) return;
      }
      if (p0 < 0) p0 = 0;
      if (!offline) { var lead = when - ctx.currentTime; if (stats.minLeadSeconds === null || lead < stats.minLeadSeconds) stats.minLeadSeconds = lead; }
      var src = ctx.createBufferSource();
      src.buffer = c.buffer;
      var g = ctx.createGain();
      var gp = g.gain;
      var foStart = c.duration - c.fadeOut;
      var eqp = c.shape === 'equalPower';
      var p = p0, t = when;
      if (eqp && c.fadeIn > 0 && p < c.fadeIn) {
        rampSeg(gp, c, p, c.fadeIn, t); t += c.fadeIn - p; p = c.fadeIn;
      } else {
        gp.setValueAtTime(envAt(c, p), t);
        if (c.fadeIn > 0 && p < c.fadeIn) { rampSeg(gp, c, p, c.fadeIn, t); t += c.fadeIn - p; p = c.fadeIn; }
      }
      if (c.fadeOut > 0) {
        if (p < foStart) {
          if (!eqp) gp.setValueAtTime(envAt(c, foStart), t + (foStart - p));
          t += foStart - p; p = foStart;
        }
        rampSeg(gp, c, p, c.duration, t);
      }
      src.connect(g);
      g.connect(destFor(c));
      var v = { src: src, gain: g, clip: c, when: when, end: when + (c.duration - p0) };
      src.onended = function () { stats.ended++; cleanup(v); };
      src.start(when, c.offset + p0, c.duration - p0);
      voices.add(v);
      stats.scheduled++;
    }

    function cleanup(v) {
      if (!voices.has(v)) return;
      voices.delete(v);
      v.src.onended = null;
      try { v.src.disconnect(); } catch (e) { /* none */ }
      try { v.gain.disconnect(); } catch (e2) { /* none */ }
    }

    var api = {
      setClips: function (list) { clips = (list || []).map(norm).sort(function (a, b) { return a.start - b.start; }); return api; },
      addClip: function (c) { clips.push(norm(c, clips.length)); clips.sort(function (a, b) { return a.start - b.start; }); return api; },
      removeClip: function (id) { clips = clips.filter(function (c) { return c.id !== String(id); }); return api; },
      clips: function () { return clips.map(function (c) { return c.src; }); },
      /** Arrangement end in timeline seconds. */
      endTime: function () { var e = 0; clips.forEach(function (c) { e = Math.max(e, c.start + c.duration); }); return e; },

      /** Anchor timeline position `timelineSec` to AudioContext time `ctxTime` and arm scheduling. */
      start: function (ctxTime, timelineSec) {
        anchorCtx = num(ctxTime, ctx.currentTime); anchorTl = num(timelineSec, 0);
        scheduled.clear(); playing = true;
        return api;
      },
      /** Clock callback: schedule every clip overlapping [windowStart, windowEnd). Returns count. */
      onSchedule: function (windowStart, windowEnd) {
        if (!playing || disposed) return 0;
        var tws = timeBase === 'context' ? toTl(windowStart) : windowStart;
        var twe = timeBase === 'context' ? toTl(windowEnd) : windowEnd;
        if (tws < anchorTl) tws = anchorTl;
        var n = 0;
        for (var i = 0; i < clips.length; i++) {
          var c = clips[i];
          if (c.start >= twe) break; // sorted by start
          if (c.mute || scheduled.has(c.id)) continue;
          if (c.start + c.duration <= tws) continue;
          scheduled.add(c.id);
          scheduleClip(c, Math.max(c.start, tws));
          n++;
        }
        return n;
      },
      /** Offline convenience: schedule everything up to timeline `untilSec` (default arrangement end). */
      scheduleAll: function (untilSec) {
        var end = num(untilSec, api.endTime()) + 1e-9;
        return timeBase === 'context' ? api.onSchedule(anchorCtx, toCtx(end)) : api.onSchedule(anchorTl, end);
      },
      /** Stop at ctxTime with a short fade (default 5 ms). Voices not yet started are dropped. */
      stop: function (ctxTime, o) {
        var t = Math.max(num(ctxTime, ctx.currentTime), ctx.currentTime);
        var fade = Math.max(0.0005, num(o && o.fadeMs, 5) / 1000);
        playing = false;
        voices.forEach(function (v) {
          if (v.when >= t) { try { v.src.stop(); } catch (e) { /* ignore */ } cleanup(v); return; }
          var gp = v.gain.gain;
          if (typeof gp.cancelAndHoldAtTime === 'function') gp.cancelAndHoldAtTime(t);
          else { gp.cancelScheduledValues(t); gp.setValueAtTime(gp.value, t); }
          gp.linearRampToValueAtTime(0, t + fade);
          try { v.src.stop(t + fade); } catch (e2) { /* already stopped */ }
        });
        scheduled.clear();
        return api;
      },
      /** Jump (e.g. loop wrap): stop at ctxTime and re-anchor to timelineSec. */
      locate: function (ctxTime, timelineSec, o) { stats.locates++; api.stop(ctxTime, o); return api.start(ctxTime, timelineSec); },
      isPlaying: function () { return playing; },
      activeVoices: function () { return voices.size; },
      stats: function () { return Object.assign({ active: voices.size }, stats); },
      timelineToContext: toCtx,
      contextToTimeline: toTl,
      /**
       * Wire to a transport clock. For the Spark v1 clock (spark-clock.js:
       * clock.onSchedule(cb) with cb(windowStart, windowEnd, events, info)), each
       * window's beat range is mapped to timeline seconds through the clock's tempo
       * map; a discontinuity (loop wrap, seek, live tempo-map edit) re-anchors the
       * player with locate(), which restarts in-progress clips at the right offset.
       * Clock 'stop' stops the player. Generic clocks: clock.on('schedule', fn) or a
       * plain clock.onSchedule(ws, we) property. Returns an unsubscribe function.
       */
      attachClock: function (clock) {
        if (!clock) throw new Error('attachClock(clock): clock required');
        var expectTl = null;
        var TM = NS.clockMath && NS.clockMath.TempoMap;
        var secondsAtBeat = function (beat) {
          if (TM && clock.tempoMap) { try { return new TM(clock.tempoMap).secondsAt(beat); } catch (e) { /* fall through */ } }
          return beat * 60 / num(clock.bpm, 120);
        };
        var onWin = function (ws, we, events, info) {
          if (info && typeof info.startBeat === 'number' && typeof info.endBeat === 'number') {
            var tlStart = secondsAtBeat(info.startBeat);
            var tol = 2 / ctx.sampleRate; // clock window edges are frame-rounded
            if (!playing || expectTl === null || Math.abs(toTl(ws) - tlStart) > tol) {
              if (playing) {
                if (stats.clockReanchors.length < 16) stats.clockReanchors.push({ at: ws, expectedTl: toTl(ws), clockTl: tlStart, wrap: expectTl === null });
                api.locate(ws, tlStart);
              } else api.start(ws, tlStart);
            }
            expectTl = info.wrap || info.end ? null : tlStart + (we - ws);
            var n = api.onSchedule(ws, we);
            if (info.end) expectTl = null;
            return n;
          }
          if (!playing) api.start(ws, toTl(ws));
          return api.onSchedule(ws, we);
        };
        var offs = [];
        if (typeof clock.onSchedule === 'function' && clock.onSchedule.length <= 1) {
          offs.push(clock.onSchedule(onWin));
          if (typeof clock.on === 'function') {
            try { offs.push(clock.on('stop', function (t) { expectTl = null; api.stop(t); })); } catch (e) { /* no stop event */ }
          }
        } else if (typeof clock.on === 'function') {
          offs.push(clock.on('schedule', onWin));
        } else {
          var prev = clock.onSchedule;
          clock.onSchedule = function (ws, we, events, info) { if (typeof prev === 'function') prev.call(clock, ws, we, events, info); return onWin(ws, we, events, info); };
          offs.push(function () { clock.onSchedule = prev; });
        }
        return function () { offs.forEach(function (f) { if (typeof f === 'function') f(); }); };
      },
      dispose: function () {
        if (disposed) return;
        playing = false;
        voices.forEach(function (v) { try { v.src.stop(); } catch (e) { /* ignore */ } cleanup(v); });
        voices.clear(); scheduled.clear(); clips = [];
        disposed = true;
      }
    };
    if (opts.clips) api.setClips(opts.clips);
    return api;
  }

  /* ============================================================ WAV ENCODER */
  /**
   * Encode PCM WAV. bitDepth 16 | 24 (default) | 32 (IEEE float). 24/32-bit and
   * >2-channel files use WAVE_FORMAT_EXTENSIBLE. Integer formats get seeded
   * (deterministic) TPDF dither unless dither:'none'.
   * Accepts an AudioBuffer or {channels: Float32Array[], sampleRate}.
   */
  function encodeWav(buffer, o) {
    o = o || {};
    var bitDepth = o.bitDepth === 16 ? 16 : (o.bitDepth === 32 ? 32 : 24);
    var isFloat = bitDepth === 32;
    var chans = [];
    var nCh = buffer.numberOfChannels || (buffer.channels ? buffer.channels.length : 0);
    for (var c = 0; c < nCh; c++) chans.push(buffer.getChannelData ? buffer.getChannelData(c) : buffer.channels[c]);
    var len = chans[0] ? chans[0].length : 0;
    var sr = buffer.sampleRate;
    var bps = bitDepth / 8;
    var ext = bitDepth > 16 || nCh > 2;
    var fmtLen = ext ? 40 : 16;
    var dataLen = len * nCh * bps;
    var headerLen = 12 + 8 + fmtLen + 8;
    var ab = new ArrayBuffer(headerLen + dataLen + (dataLen & 1));
    var v = new DataView(ab);
    var p = 0;
    function str(s) { for (var i = 0; i < s.length; i++) v.setUint8(p++, s.charCodeAt(i)); }
    function u32(x) { v.setUint32(p, x, true); p += 4; }
    function u16(x) { v.setUint16(p, x, true); p += 2; }
    str('RIFF'); u32(ab.byteLength - 8); str('WAVE');
    str('fmt '); u32(fmtLen);
    u16(ext ? 0xFFFE : (isFloat ? 3 : 1)); u16(nCh); u32(sr); u32(sr * nCh * bps); u16(nCh * bps); u16(bitDepth);
    if (ext) {
      u16(22); u16(bitDepth);
      u32(nCh === 1 ? 0x4 : (nCh === 2 ? 0x3 : 0)); // channel mask
      // SubFormat GUID {0000000X-0000-0010-8000-00AA00389B71}: X=1 PCM, X=3 IEEE float
      u32(isFloat ? 3 : 1); u16(0x0000); u16(0x0010);
      [0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71].forEach(function (b) { v.setUint8(p++, b); });
    }
    str('data'); u32(dataLen);
    var clipped = 0;
    var useDither = !isFloat && o.dither !== 'none';
    var rnd = mulberry32(num(o.seed, 0x5A17) >>> 0);
    var full = bitDepth === 16 ? 32768 : 8388608;
    var maxI = full - 1;
    var minI = -full;
    for (var i = 0; i < len; i++) {
      for (var ch = 0; ch < nCh; ch++) {
        var x = chans[ch][i];
        if (isFloat) { v.setFloat32(p, x, true); p += 4; continue; }
        var q = Math.round(x * full + (useDither ? (rnd() - rnd()) : 0));
        if (q > maxI) { q = maxI; clipped++; } else if (q < minI) { q = minI; clipped++; }
        if (bitDepth === 16) { v.setInt16(p, q, true); p += 2; } else { v.setUint8(p, q & 0xff); v.setUint8(p + 1, (q >> 8) & 0xff); v.setUint8(p + 2, (q >> 16) & 0xff); p += 3; }
      }
    }
    return { data: ab, clippedSamples: clipped, bitDepth: bitDepth, sampleRate: sr, channels: nCh, frames: len };
  }

  /* ================================================================ ANALYSIS */
  var tpKernel = null;
  /** 4x-oversampled true-peak estimate (Hann-windowed sinc, 48 taps per phase). Returns linear peak. */
  function truePeak(data, factor) {
    factor = factor || 4;
    var taps = 48;
    if (!tpKernel || tpKernel.factor !== factor) {
      var k = [];
      for (var ph = 1; ph < factor; ph++) {
        var frac = ph / factor;
        var h = new Float64Array(taps);
        for (var j = 0; j < taps; j++) {
          var tt = (j - taps / 2 + 1) - frac; // distance from the interpolated point to tap j's sample
          var sinc = tt === 0 ? 1 : Math.sin(Math.PI * tt) / (Math.PI * tt);
          h[j] = sinc * 0.5 * (1 + Math.cos(Math.PI * tt / (taps / 2)));
        }
        k.push(h);
      }
      tpKernel = { factor: factor, k: k };
    }
    var peak = 0;
    var n = data.length;
    for (var i = 0; i < n; i++) { var a = data[i] < 0 ? -data[i] : data[i]; if (a > peak) peak = a; }
    var thr = peak * 0.25; // interpolate only within 12 dB of the sample peak (where overs can occur)
    for (var m = 0; m < n; m++) {
      var am = data[m] < 0 ? -data[m] : data[m];
      if (am < thr) continue;
      for (var pi = 0; pi < tpKernel.k.length; pi++) {
        var hk = tpKernel.k[pi];
        var acc = 0;
        for (var q = 0; q < taps; q++) {
          var idx = m + (q - taps / 2 + 1);
          if (idx >= 0 && idx < n) acc += data[idx] * hk[q];
        }
        if (acc < 0) acc = -acc;
        if (acc > peak) peak = acc;
      }
    }
    return peak;
  }

  /** Peak / RMS / overs (and optional true-peak) of an AudioBuffer. */
  function analyse(buffer, o) {
    o = o || {};
    var nCh = buffer.numberOfChannels;
    var peak = 0, ss = 0, n = 0, overs = 0;
    var ceil = o.ceilingDb != null ? dbToGain(o.ceilingDb) : Infinity;
    for (var c = 0; c < nCh; c++) {
      var d = buffer.getChannelData(c);
      for (var i = 0; i < d.length; i++) {
        var x = d[i];
        var a = x < 0 ? -x : x;
        if (a > peak) peak = a;
        if (a > ceil) overs++;
        ss += x * x;
      }
      n += d.length;
    }
    var res = { peakDb: gainToDb(peak), rmsDb: gainToDb(Math.sqrt(ss / Math.max(1, n))), samplesOverCeiling: overs, frames: buffer.length, seconds: buffer.length / buffer.sampleRate };
    if (o.truePeak) {
      var tp = 0;
      for (var c2 = 0; c2 < nCh; c2++) tp = Math.max(tp, truePeak(buffer.getChannelData(c2), 4));
      res.truePeakDb = gainToDb(tp);
    }
    return res;
  }

  /* ========================================================= OFFLINE RENDER */
  /**
   * project = {
   *   mixer:     mixer state (Mixer.toJSON() shape; master.{trimDb,gainDb,ceilingDb,releaseMs,lookaheadMs}),
   *   clips:     clip list (see createClipPlayer),
   *   duration?: arrangement length in seconds (default: last clip end - startAt),
   *   startAt?:  timeline start (default 0),
   *   sampleRate?: number (default 48000; pass the live context's rate so export == live),
   *   schedule?: function({ctx, mixer, player, startTime, duration}) for synth / MIDI sources
   * }
   * opts = {
   *   tailSeconds: 'auto' (default: estimated from inserts) | number = maximum tail searched,
   *   silenceThresholdDb: -90, padMs: 10, sampleRate, bitDepth: 24 | 16 | 32, dither: 'tpdf' | 'none',
   *   scheduleMode: 'all' | 'windowed' (drive the player with clock-like windows), windowMs: 25,
   *   limiter: 'auto' | 'worklet' | 'compressor' | 'none', baseUrl, truePeak: false, wav: true, ignoreGate
   * }
   * The result is latency-compensated (limiter lookahead removed) and trimmed to
   * the detected end of the tail (last sample above silenceThresholdDb + padMs, faded to zero).
   */
  function renderOffline(project, opts) {
    opts = opts || {};
    try { assertGate(opts); } catch (e) { return Promise.reject(e); }
    project = project || {};
    var sr = num(opts.sampleRate, num(project.sampleRate, 48000));
    var mstate = project.mixer || { channels: [] };
    var mOpts = mstate.master || {};
    var startAt = num(project.startAt, 0);
    var contentEnd = 0;
    (project.clips || []).forEach(function (c) {
      var off = num(c.offset, 0);
      var d = num(c.duration, c.buffer ? c.buffer.duration - off : 0);
      contentEnd = Math.max(contentEnd, num(c.start, 0) + d);
    });
    var duration = Math.max(0, num(project.duration, contentEnd - startAt));
    var maxTail = typeof opts.tailSeconds === 'number'
      ? Math.max(0, opts.tailSeconds)
      : clamp(estimateTail(mstate, null) * 1.25 + 0.25, 0.5, num(opts.maxTailSeconds, 30));
    var lookaheadMs = clamp(num(mOpts.lookaheadMs, num(opts.lookaheadMs, 5)), 0.5, 50);
    var latencyBudget = Math.round(lookaheadMs * sr / 1000) + LIMITER_DETECT_DELAY;
    var contentFrames = Math.round(duration * sr);
    var totalFrames = Math.max(1, contentFrames + Math.ceil(maxTail * sr) + latencyBudget);
    var ctx = new OfflineAudioContext({ numberOfChannels: 2, length: totalFrames, sampleRate: sr });
    var mixer = null, player = null, t0 = 0;
    var now = function () { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); };

    return loadMixerWorklets(ctx, opts).then(function () {
      mixer = createMixer(ctx, {
        ignoreGate: true, meters: opts.meters === true, limiter: opts.limiter || 'auto',
        ceilingDb: mOpts.ceilingDb, releaseMs: mOpts.releaseMs, lookaheadMs: lookaheadMs,
        headroomDb: num(mOpts.trimDb, -3), masterGainDb: num(mOpts.gainDb, 0)
      });
      mixer.applyProject(mstate, { immediate: true });
      player = createClipPlayer(ctx, { mixer: mixer, clips: project.clips || [] });
      player.start(0, startAt);
      if (opts.scheduleMode === 'windowed') {
        var w = Math.max(0.001, num(opts.windowMs, 25) / 1000);
        for (var ws = 0; ws < duration + w; ws += w) player.onSchedule(ws, ws + w);
      } else {
        player.scheduleAll(startAt + duration);
      }
      if (typeof project.schedule === 'function') project.schedule({ ctx: ctx, mixer: mixer, player: player, startTime: 0, duration: duration });
      t0 = now();
      return ctx.startRendering();
    }).then(function (rendered) {
      var renderMs = now() - t0;
      var D = mixer.latencyFrames;
      var avail = rendered.length - D;
      var thr = dbToGain(num(opts.silenceThresholdDb, -90));
      var nCh = rendered.numberOfChannels;
      var src = [];
      for (var c = 0; c < nCh; c++) src.push(rendered.getChannelData(c));
      var lastLoud = -1;
      for (var i = rendered.length - 1; i >= D && lastLoud < 0; i--) {
        for (var c2 = 0; c2 < nCh; c2++) { var x = src[c2][i]; if (x > thr || x < -thr) { lastLoud = i - D; break; } }
      }
      var pad = Math.round(num(opts.padMs, 10) * sr / 1000);
      var endFrame = Math.max(1, Math.min(avail, Math.max(contentFrames, lastLoud + 1 + pad)));
      var tailHitLimit = avail > contentFrames && lastLoud >= avail - pad - 1;
      var out = new AudioBuffer({ length: endFrame, numberOfChannels: nCh, sampleRate: sr });
      var fadeStart = Math.max(contentFrames, lastLoud + 1);
      var fl = endFrame - fadeStart;
      for (var c3 = 0; c3 < nCh; c3++) {
        var dst = out.getChannelData(c3);
        dst.set(src[c3].subarray(D, D + endFrame));
        for (var k = 0; k < fl; k++) dst[fadeStart + k] *= 1 - (k + 1) / fl; // sub-threshold pad -> digital zero
      }
      var stats = analyse(out, { ceilingDb: mixer.master.getCeilingDb(), truePeak: !!opts.truePeak });
      stats.renderMs = renderMs;
      stats.renderedSeconds = rendered.length / sr;
      stats.realtimeFactor = stats.renderedSeconds / Math.max(1e-6, renderMs / 1000);
      stats.sampleRate = sr;
      stats.contentSeconds = duration;
      stats.tailSeconds = (endFrame - contentFrames) / sr;
      stats.maxTailSeconds = maxTail;
      stats.tailHitLimit = tailHitLimit;
      stats.latencyFramesCompensated = D;
      stats.limiterMode = mixer.limiterMode;
      stats.clipStats = player.stats();
      var wav = opts.wav === false ? null : encodeWav(out, { bitDepth: opts.bitDepth || 24, dither: opts.dither || 'tpdf', seed: opts.seed });
      if (wav) { stats.wavBitDepth = wav.bitDepth; stats.wavClippedSamples = wav.clippedSamples; stats.wavBytes = wav.data.byteLength; }
      player.dispose();
      mixer.dispose();
      var blob = (wav && typeof Blob !== 'undefined') ? new Blob([wav.data], { type: 'audio/wav' }) : null;
      return { buffer: out, wav: wav ? wav.data : null, blob: blob, stats: stats };
    }, function (err) {
      if (player) player.dispose();
      if (mixer) mixer.dispose();
      throw err;
    });
  }

  /* ================================================================ EXPORTS */
  NS.mixerVersion = MIXER_VERSION;
  NS.loadMixerWorklets = loadMixerWorklets;
  NS.createMixer = createMixer;
  NS.createMixerAsync = createMixerAsync;
  NS.createClipPlayer = createClipPlayer;
  NS.renderOffline = renderOffline;
  NS.encodeWav = encodeWav;
  NS.mixerInserts = mixerInserts;
  NS.mixerUtils = { dbToGain: dbToGain, gainToDb: gainToDb, truePeak: truePeak, analyse: analyse, estimateTail: estimateTail, makeReverbIR: makeReverbIR };
})(typeof window !== 'undefined' ? window : globalThis);
