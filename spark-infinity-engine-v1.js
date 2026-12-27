/* ============================================================================
   SPARK INFINITY ENGINE v1.0.0 · Dec 26, 2026
   Real-time AudioWorklet Master Bus + NaN/DC Guard + Studio Warm Soft-Limiter
   + Zero-Delay Feedback Guard + Smart Voice Pooling + iPhone Safari Anti-Glitch
   + Live "∞ Infinity Engine" Status HUD & Closable Control Panel
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkInfinityEngineV1) return;

  var STORAGE_MODE_KEY = 'spark.infinity.mode';
  var STORAGE_LIM_KEY = 'spark.infinity.limiter';

  var MODES = {
    'studio': {
      id: 'studio',
      label: 'Studio Quality',
      shortLabel: 'Studio',
      maxVoices: 24,
      maxNodes: 72,
      oversample: '4x',
      telemetryFrames: 2048,
      uiIntervalMs: 50,
      desc: 'Full 24-voice polyphony · 48kHz warm soft-limiter'
    },
    'low-latency': {
      id: 'low-latency',
      label: 'Low Latency',
      shortLabel: 'Low-Lat',
      maxVoices: 18,
      maxNodes: 54,
      oversample: 'none',
      telemetryFrames: 2048,
      uiIntervalMs: 60,
      desc: 'Fast response · tight transient ceiling for live keys'
    },
    'mobile-safe': {
      id: 'mobile-safe',
      label: 'iPhone / Mobile Safe',
      shortLabel: 'Mobile Safe',
      maxVoices: 12,
      maxNodes: 36,
      oversample: 'none',
      telemetryFrames: 4096,
      uiIntervalMs: 100,
      desc: 'Anti-glitch voice cap · Safari audio-thread protection'
    }
  };

  function isMobileDevice() {
    try {
      var ua = navigator.userAgent || '';
      var touch = (navigator.maxTouchPoints || 0) > 0;
      if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
      if (touch && window.innerWidth <= 820) return true;
    } catch (e) {}
    return false;
  }

  function loadSavedMode() {
    try {
      var m = localStorage.getItem(STORAGE_MODE_KEY);
      if (m && MODES[m]) return m;
    } catch (e) {}
    return isMobileDevice() ? 'mobile-safe' : 'studio';
  }

  function loadSavedLimiter() {
    try {
      var v = localStorage.getItem(STORAGE_LIM_KEY);
      if (v === '0' || v === 'false') return false;
    } catch (e) {}
    return true;
  }

  /* ---------- Engine State ---------- */
  var state = {
    mode: loadSavedMode(),
    limiter: loadSavedLimiter(),
    nanGuard: true,
    dcBlockerHz: 18,
    zeroDelayGuard: true,
    workletActive: false,
    workletRegistered: false,
    fallbackActive: false,
    spliced: false,
    sampleRate: 48000,
    baseLatencyMs: 0,
    outputLatencyMs: 0,
    contextState: 'suspended',
    peakL: 0,
    peakR: 0,
    rmsL: 0,
    rmsR: 0,
    limiterGR: 0,
    sanitizedCount: 0,
    clippedCount: 0,
    framesProcessed: 0,
    voicesStolen: 0,
    resumes: 0,
    panelOpen: false,
    lastPanicAt: 0
  };

  var audioCtx = null;
  var workletNode = null;
  var busInput = null;
  var busOutput = null;
  var fallbackNodes = null;
  var splitterNode = null;
  var analyserL = null;
  var analyserR = null;
  var analyserBufL = null;
  var analyserBufR = null;
  var activeNodes = [];
  var trackedContexts = [];
  var readyResolve = null;
  var readyPromise = new Promise(function (resolve) { readyResolve = resolve; });

  /* ---------- 1. Zero-Delay Feedback Guard (BaseAudioContext.createDelay) ---------- */
  (function installZeroDelayGuard() {
    try {
      var proto = (window.BaseAudioContext && window.BaseAudioContext.prototype) ||
                  (window.AudioContext && window.AudioContext.prototype);
      if (!proto || typeof proto.createDelay !== 'function' || proto.__spInfDelayGuarded) return;
      var origCreateDelay = proto.createDelay;
      proto.createDelay = function (maxDelayTime) {
        var maxD = (typeof maxDelayTime === 'number' && Number.isFinite(maxDelayTime) && maxDelayTime > 0) ? maxDelayTime : 1.0;
        var safeFloor = Math.min(maxD, 0.005);
        var node = origCreateDelay.apply(this, arguments);
        try {
          var param = node && node.delayTime;
          if (param && !param.__spInfGuarded) {
            param.__spInfGuarded = true;
            var clamp = function (v) {
              if (typeof v !== 'number' || !Number.isFinite(v)) return safeFloor;
              if (v < safeFloor) return safeFloor;
              if (v > maxD) return maxD;
              return v;
            };
            var desc = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
            if (desc && desc.get && desc.set) {
              Object.defineProperty(param, 'value', {
                configurable: true,
                get: function () { return desc.get.call(param); },
                set: function (v) { return desc.set.call(param, clamp(v)); }
              });
            }
            ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime'].forEach(function (fnName) {
              var origFn = param[fnName];
              if (typeof origFn === 'function') {
                param[fnName] = function (v, t) {
                  var safeT = (typeof t === 'number' && Number.isFinite(t)) ? Math.max(0, t) : 0;
                  return origFn.call(param, clamp(v), safeT);
                };
              }
            });
            if (typeof param.setTargetAtTime === 'function') {
              var origTarget = param.setTargetAtTime;
              param.setTargetAtTime = function (v, t, tc) {
                var safeT = (typeof t === 'number' && Number.isFinite(t)) ? Math.max(0, t) : 0;
                var safeTc = (typeof tc === 'number' && Number.isFinite(tc) && tc > 0) ? tc : 0.015;
                return origTarget.call(param, clamp(v), safeT, safeTc);
              };
            }
            if (param.value < safeFloor) param.value = safeFloor;
          }
        } catch (e) {}
        return node;
      };
      proto.__spInfDelayGuarded = true;
    } catch (e) {}
  })();

  /* ---------- 2. Smart Voice Pooling (Live AudioContext only, never OfflineAudioContext) ---------- */
  function pruneVoices() {
    var now = audioCtx ? audioCtx.currentTime : 0;
    var out = [];
    for (var i = 0; i < activeNodes.length; i++) {
      var item = activeNodes[i];
      if (!item || item.ended) continue;
      var cNow = (item.ctx && Number.isFinite(item.ctx.currentTime)) ? item.ctx.currentTime : now;
      if (item.stopAt && cNow > item.stopAt + 0.05) { item.ended = true; continue; }
      if (cNow && item.startedAt && (cNow - item.startedAt) > 25) { item.ended = true; continue; }
      out.push(item);
    }
    activeNodes = out;
  }

  function enforcePolyphonyCap(ctx) {
    pruneVoices();
    var cfg = MODES[state.mode] || MODES.studio;
    var limit = cfg.maxNodes;
    while (activeNodes.length > limit) {
      var oldest = activeNodes.shift();
      if (oldest && !oldest.ended && oldest.node) {
        oldest.ended = true;
        try {
          var t = (ctx && Number.isFinite(ctx.currentTime)) ? ctx.currentTime : 0;
          oldest.node.stop(t + 0.015);
          state.voicesStolen++;
        } catch (e) {}
        (function (nd) {
          setTimeout(function () { try { nd.disconnect(); } catch (e) {} }, 60);
        })(oldest.node);
      }
    }
  }

  (function installVoicePooler() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !AC.prototype || AC.prototype.__spInfVoicePooled) return;

      function wrapFactory(methodName) {
        var orig = AC.prototype[methodName];
        if (typeof orig !== 'function') return;
        AC.prototype[methodName] = function () {
          var node = orig.apply(this, arguments);
          var ctx = this;
          /* Only pool live AudioContext voices, never OfflineAudioContext */
          if (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext) {
            return node;
          }
          if (trackedContexts.indexOf(ctx) < 0) trackedContexts.push(ctx);
          try {
            var origStart = node.start;
            var origStop = node.stop;
            var rec = { node: node, ctx: ctx, startedAt: 0, stopAt: 0, ended: false };
            node.start = function (when) {
              rec.startedAt = (typeof when === 'number' && Number.isFinite(when)) ? when : (ctx.currentTime || 0);
              activeNodes.push(rec);
              enforcePolyphonyCap(ctx);
              return origStart.apply(node, arguments);
            };
            if (typeof origStop === 'function') {
              node.stop = function (when) {
                var cNow = ctx.currentTime || 0;
                if (typeof when === 'number' && Number.isFinite(when) && when > cNow + 0.005) {
                  rec.stopAt = when;
                } else {
                  rec.ended = true;
                }
                return origStop.apply(node, arguments);
              };
            }
            if (typeof node.addEventListener === 'function') {
              node.addEventListener('ended', function () {
                rec.ended = true;
                try { node.disconnect(); } catch (e) {}
              }, { once: true });
            }
          } catch (e) {}
          return node;
        };
      }

      wrapFactory('createOscillator');
      wrapFactory('createBufferSource');
      AC.prototype.__spInfVoicePooled = true;
    } catch (e) {}
  })();

  /* ---------- 3. Inline AudioWorklet Processor Code ---------- */
  function buildWorkletSource() {
    return [
      'class SparkInfinityBusProcessor extends AudioWorkletProcessor {',
      '  constructor(options) {',
      '    super();',
      '    const opts = (options && options.processorOptions) || {};',
      '    this.limiterEnabled = opts.limiter !== false;',
      '    this.telemetryFrames = opts.telemetryFrames || 2048;',
      '    this.dcR = Math.min(0.9995, Math.max(0.95, 1 - (2 * Math.PI * 18 / sampleRate)));',
      '    this.prevX = [0, 0];',
      '    this.prevY = [0, 0];',
      '    this.peakL = 0; this.peakR = 0;',
      '    this.sumSqL = 0; this.sumSqR = 0;',
      '    this.frameCount = 0;',
      '    this.framesProcessed = 0;',
      '    this.sanitizedCount = 0;',
      '    this.clippedCount = 0;',
      '    this.maxGR = 0;',
      '    this.panicPhase = 0;',
      '    this.panicSamples = 0;',
      '    this.port.onmessage = (ev) => {',
      '      const d = ev && ev.data;',
      '      if (!d || typeof d !== "object") return;',
      '      if (d.type === "config") {',
      '        if (typeof d.limiter === "boolean") this.limiterEnabled = d.limiter;',
      '        if (typeof d.telemetryFrames === "number" && d.telemetryFrames >= 512) this.telemetryFrames = d.telemetryFrames;',
      '      } else if (d.type === "panic") {',
      '        this.panicPhase = 1;',
      '        this.panicSamples = 0;',
      '      }',
      '    };',
      '  }',
      '  process(inputs, outputs) {',
      '    const inp = inputs[0];',
      '    const out = outputs[0];',
      '    if (!out || out.length === 0) return true;',
      '    const nCh = out.length;',
      '    const nFrames = out[0].length;',
      '    const hasIn = inp && inp.length > 0;',
      '    const KNEE = 0.72;',
      '    const CEIL = 0.966;',
      '    const HEAD = CEIL - KNEE;',
      '    const R = this.dcR;',
      '    const limOn = this.limiterEnabled;',
      '    for (let i = 0; i < nFrames; i++) {',
      '      let pGain = 1.0;',
      '      if (this.panicPhase === 1) {',
      '        pGain = Math.max(0, 1 - (this.panicSamples / 256));',
      '        this.panicSamples++;',
      '        if (this.panicSamples >= 256) { this.panicPhase = 2; this.panicSamples = 0; this.prevX[0] = 0; this.prevX[1] = 0; this.prevY[0] = 0; this.prevY[1] = 0; }',
      '      } else if (this.panicPhase === 2) {',
      '        pGain = 0;',
      '        this.panicSamples++;',
      '        if (this.panicSamples >= 256) { this.panicPhase = 3; this.panicSamples = 0; }',
      '      } else if (this.panicPhase === 3) {',
      '        pGain = Math.min(1, this.panicSamples / 256);',
      '        this.panicSamples++;',
      '        if (this.panicSamples >= 256) { this.panicPhase = 0; this.panicSamples = 0; }',
      '      }',
      '      for (let ch = 0; ch < nCh; ch++) {',
      '        const inCh = hasIn ? (inp[ch] || inp[0]) : null;',
      '        let x = inCh ? inCh[i] : 0;',
      '        if (!Number.isFinite(x)) { x = 0; this.sanitizedCount++; }',
      '        if (x > -1e-18 && x < 1e-18) x = 0;',
      '        const ci = ch < 2 ? ch : 0;',
      '        let y = x - this.prevX[ci] + R * this.prevY[ci];',
      '        if (!Number.isFinite(y)) { y = 0; this.prevX[ci] = 0; this.prevY[ci] = 0; this.sanitizedCount++; }',
      '        else { this.prevX[ci] = x; this.prevY[ci] = y; }',
      '        y *= pGain;',
      '        const absY = y < 0 ? -y : y;',
      '        let s = y;',
      '        if (limOn) {',
      '          if (absY > KNEE) {',
      '            const over = (absY - KNEE) / HEAD;',
      '            const shaped = KNEE + HEAD * Math.tanh(over);',
      '            s = y < 0 ? -shaped : shaped;',
      '            if (absY > CEIL) this.clippedCount++;',
      '            const gr = 20 * Math.log10(shaped / (absY + 1e-9));',
      '            if (gr < this.maxGR) this.maxGR = gr;',
      '          }',
      '          if (s > CEIL) s = CEIL;',
      '          else if (s < -CEIL) s = -CEIL;',
      '        } else {',
      '          if (s > 1.0) { s = 1.0; this.clippedCount++; }',
      '          else if (s < -1.0) { s = -1.0; this.clippedCount++; }',
      '        }',
      '        out[ch][i] = s;',
      '        const aOut = s < 0 ? -s : s;',
      '        if (ch === 0) { if (aOut > this.peakL) this.peakL = aOut; this.sumSqL += s * s; }',
      '        else if (ch === 1) { if (aOut > this.peakR) this.peakR = aOut; this.sumSqR += s * s; }',
      '      }',
      '    }',
      '    this.frameCount += nFrames;',
      '    this.framesProcessed += nFrames;',
      '    if (this.frameCount >= this.telemetryFrames) {',
      '      const inv = 1 / this.frameCount;',
      '      const rmsL = Math.sqrt(this.sumSqL * inv);',
      '      const rmsR = nCh > 1 ? Math.sqrt(this.sumSqR * inv) : rmsL;',
      '      this.port.postMessage({',
      '        type: "telemetry",',
      '        peakL: this.peakL,',
      '        peakR: nCh > 1 ? this.peakR : this.peakL,',
      '        rmsL: rmsL,',
      '        rmsR: rmsR,',
      '        limiterGR: this.maxGR,',
      '        sanitizedCount: this.sanitizedCount,',
      '        clippedCount: this.clippedCount,',
      '        framesProcessed: this.framesProcessed,',
      '        sampleRate: sampleRate',
      '      });',
      '      this.peakL = 0; this.peakR = 0; this.sumSqL = 0; this.sumSqR = 0; this.maxGR = 0; this.frameCount = 0;',
      '    }',
      '    return true;',
      '  }',
      '}',
      'registerProcessor("spark-infinity-bus-v1", SparkInfinityBusProcessor);'
    ].join('\n');
  }

  /* ---------- 4. Native Fallback Chain (DC HPF + Warm tanh WaveShaper + Limiter Compressor) ---------- */
  function makeSoftClipCurve(enabled) {
    var n = 2048;
    var curve = new Float32Array(n);
    var KNEE = 0.72, CEIL = 0.966, HEAD = CEIL - KNEE;
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / (n - 1) - 1;
      if (!enabled) {
        curve[i] = x;
      } else {
        var ax = Math.abs(x);
        if (ax <= KNEE) curve[i] = x;
        else {
          var shaped = KNEE + HEAD * Math.tanh((ax - KNEE) / HEAD);
          curve[i] = x < 0 ? -shaped : shaped;
        }
      }
    }
    return curve;
  }

  function buildFallbackChain(ctx) {
    var dc = ctx.createBiquadFilter();
    dc.type = 'highpass';
    dc.frequency.value = 18;
    dc.Q.value = 0.707;

    var shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(state.limiter);
    shaper.oversample = (MODES[state.mode] || MODES.studio).oversample;

    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = state.limiter ? -1.5 : 0;
    comp.knee.value = 6;
    comp.ratio.value = state.limiter ? 12 : 1;
    comp.attack.value = 0.002;
    comp.release.value = 0.08;

    dc.connect(shaper);
    shaper.connect(comp);
    return { input: dc, output: comp, dc: dc, shaper: shaper, comp: comp };
  }

  /* ---------- 5. Discover & Attach to Spark's Live AudioContext ---------- */
  function getSparkContext(allowCreate) {
    try {
      if (window.galaSparkAnalyser && window.galaSparkAnalyser.context) return window.galaSparkAnalyser.context;
    } catch (e) {}
    try {
      var b = window.galaSparkEngineBridge;
      if (b && typeof b.context === 'function') {
        var bc = b.context();
        if (bc) return bc;
      }
    } catch (e) {}
    if (allowCreate) {
      try {
        var L = window.galaSparkLab;
        if (L && typeof L.ac === 'function') {
          var lc = L.ac();
          if (lc) return lc;
        }
      } catch (e) {}
    }
    return null;
  }

  function updateContextMetrics(ctx) {
    if (!ctx) return;
    state.sampleRate = ctx.sampleRate || 48000;
    state.contextState = ctx.state || 'suspended';
    var base = typeof ctx.baseLatency === 'number' && Number.isFinite(ctx.baseLatency) ? ctx.baseLatency * 1000 : 0;
    var outL = typeof ctx.outputLatency === 'number' && Number.isFinite(ctx.outputLatency) ? ctx.outputLatency * 1000 : 0;
    if (!base) base = +(128 / state.sampleRate * 1000).toFixed(1);
    state.baseLatencyMs = +base.toFixed(1);
    state.outputLatencyMs = +outL.toFixed(1);
  }

  function spliceMasterBus(ctx, processorIn, processorOut) {
    if (!ctx || !processorIn || !processorOut) return;
    try {
      if (!busInput) {
        busInput = ctx.createGain();
        busInput.gain.value = 1.0;
      }
      if (!busOutput) {
        busOutput = ctx.createGain();
        busOutput.gain.value = 1.0;
      }
      try { busInput.disconnect(); } catch (e) {}
      try { processorOut.disconnect(); } catch (e) {}
      busInput.connect(processorIn);
      processorOut.connect(busOutput);

      /* Stereo metering taps off busOutput */
      if (!splitterNode) {
        splitterNode = ctx.createChannelSplitter(2);
        analyserL = ctx.createAnalyser();
        analyserR = ctx.createAnalyser();
        analyserL.fftSize = 256;
        analyserR.fftSize = 256;
        analyserBufL = new Float32Array(analyserL.fftSize);
        analyserBufR = new Float32Array(analyserR.fftSize);
        busOutput.connect(splitterNode);
        splitterNode.connect(analyserL, 0);
        splitterNode.connect(analyserR, 1);
      }

      /* Determine upstream node (transport gate or master analyser) */
      var an = window.galaSparkAnalyser;
      var tp = window.galaSparkTransportPack;
      var gate = tp && typeof tp.gate === 'function' ? tp.gate() : null;
      var upstream = gate || an;

      /* Determine downstream destination (Engine v1 mixer if ready, else ctx.destination) */
      var ig = window.galaSparkEngineV1Integration;
      var mixerIn = (ig && ig.mixer && ig.mixer.master && ig.mixer.master.input) ? ig.mixer.master.input : null;
      var downstream = mixerIn || ctx.destination;

      if (upstream) {
        try { upstream.disconnect(); } catch (e) {}
        upstream.connect(busInput);
      }
      try { busOutput.disconnect(ctx.destination); } catch (e) {}
      if (mixerIn) {
        try { busOutput.disconnect(mixerIn); } catch (e) {}
      }
      busOutput.connect(downstream);
      state.spliced = true;
    } catch (e) {
      /* Safe fallback: ensure destination remains connected if anything fails */
      try {
        var an2 = window.galaSparkAnalyser;
        if (an2) an2.connect(ctx.destination);
      } catch (e2) {}
    }
  }

  var initStarted = false;
  function initAudioEngine(allowCreate) {
    if (initStarted && audioCtx) {
      updateContextMetrics(audioCtx);
      return readyPromise;
    }
    var ctx = getSparkContext(allowCreate);
    if (!ctx) return readyPromise;
    initStarted = true;
    audioCtx = ctx;
    if (trackedContexts.indexOf(ctx) < 0) trackedContexts.push(ctx);
    updateContextMetrics(ctx);

    try {
      ctx.addEventListener('statechange', function () {
        updateContextMetrics(ctx);
        refreshStatusPill();
      });
    } catch (e) {}

    /* Re-verify splice if Engine v1 mixer initializes asynchronously (even after first pointerdown/keydown) */
    var mixerWatched = false;
    var mixerSplicedFor = null;
    function respliceForMixer() {
      if (!ctx) return;
      var activeIn = workletNode || (fallbackNodes && fallbackNodes.input);
      var activeOut = workletNode || (fallbackNodes && fallbackNodes.output);
      if (!activeIn || !activeOut) return;
      var ig = window.galaSparkEngineV1Integration;
      var curMixer = ig && ig.mixer ? ig.mixer : null;
      if (curMixer && curMixer !== mixerSplicedFor) {
        mixerSplicedFor = curMixer;
        spliceMasterBus(ctx, activeIn, activeOut);
      }
    }
    function watchV1Mixer() {
      try {
        var ig = window.galaSparkEngineV1Integration;
        if (!ig) return;
        if (ig.mixer && ig.mixer !== mixerSplicedFor) {
          respliceForMixer();
          return;
        }
        if (!mixerWatched && ig.mixerReady && typeof ig.mixerReady.then === 'function') {
          mixerWatched = true;
          ig.mixerReady.then(function () {
            setTimeout(respliceForMixer, 15);
            setTimeout(respliceForMixer, 120);
          }).catch(function () {});
        }
      } catch (e) {}
    }
    watchV1Mixer();
    ['pointerdown', 'keydown', 'touchend'].forEach(function (evName) {
      document.addEventListener(evName, function () {
        setTimeout(watchV1Mixer, 30);
        setTimeout(watchV1Mixer, 250);
        setTimeout(watchV1Mixer, 800);
      }, { capture: false, passive: true });
    });

    var cfg = MODES[state.mode] || MODES.studio;
    if (ctx.audioWorklet && typeof ctx.audioWorklet.addModule === 'function' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
      var blobUrl = null;
      try {
        var blob = new Blob([buildWorkletSource()], { type: 'application/javascript' });
        blobUrl = URL.createObjectURL(blob);
      } catch (e) {
        blobUrl = null;
      }
      if (blobUrl) {
        ctx.audioWorklet.addModule(blobUrl).then(function () {
          try { URL.revokeObjectURL(blobUrl); } catch (e) {}
          state.workletRegistered = true;
          workletNode = new AudioWorkletNode(ctx, 'spark-infinity-bus-v1', {
            numberOfInputs: 1,
            numberOfOutputs: 1,
            outputChannelCount: [2],
            processorOptions: {
              limiter: state.limiter,
              telemetryFrames: cfg.telemetryFrames
            }
          });
          workletNode.port.onmessage = function (ev) {
            var d = ev && ev.data;
            if (!d || d.type !== 'telemetry') return;
            state.peakL = d.peakL || 0;
            state.peakR = d.peakR || 0;
            state.rmsL = d.rmsL || 0;
            state.rmsR = d.rmsR || 0;
            state.limiterGR = d.limiterGR || 0;
            state.sanitizedCount = d.sanitizedCount || 0;
            state.clippedCount = d.clippedCount || 0;
            state.framesProcessed = d.framesProcessed || 0;
            if (d.sampleRate) state.sampleRate = d.sampleRate;
          };
          state.workletActive = true;
          state.fallbackActive = false;
          spliceMasterBus(ctx, workletNode, workletNode);
          setTimeout(watchV1Mixer, 50);
          refreshStatusPill();
          if (readyResolve) { readyResolve(api.status()); readyResolve = null; }
        }).catch(function () {
          try { URL.revokeObjectURL(blobUrl); } catch (e) {}
          activateFallback(ctx);
        });
        return readyPromise;
      }
    }
    activateFallback(ctx);
    return readyPromise;
  }

  function activateFallback(ctx) {
    fallbackNodes = buildFallbackChain(ctx);
    state.workletActive = false;
    state.fallbackActive = true;
    spliceMasterBus(ctx, fallbackNodes.input, fallbackNodes.output);
    refreshStatusPill();
    if (readyResolve) { readyResolve(api.status()); readyResolve = null; }
  }

  /* ---------- 6. iPhone Safari Auto-Resume & Anti-Glitch Lifecycle ---------- */
  function resumeAllContexts() {
    var list = trackedContexts.slice();
    var sc = getSparkContext(false);
    if (sc && list.indexOf(sc) < 0) list.push(sc);
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c) continue;
      if (c.state === 'suspended' || c.state === 'interrupted') {
        try {
          var p = c.resume();
          if (p && typeof p.then === 'function') {
            p.then(function () {
              state.resumes++;
              if (audioCtx) updateContextMetrics(audioCtx);
              refreshStatusPill();
            }).catch(function () {});
          }
        } catch (e) {}
      }
    }
    if (!audioCtx) initAudioEngine(true);
  }

  ['pointerdown', 'touchstart', 'keydown'].forEach(function (evName) {
    document.addEventListener(evName, function () {
      resumeAllContexts();
    }, { capture: true, passive: true });
  });

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      resumeAllContexts();
    }
  });
  window.addEventListener('pageshow', resumeAllContexts, { passive: true });
  window.addEventListener('focus', resumeAllContexts, { passive: true });

  /* ---------- 7. Live Metering Helper (Works in Worklet & Fallback modes) ---------- */
  function sampleAnalyserMeters() {
    if (!analyserL || !analyserR || !analyserBufL || !analyserBufR) return;
    try {
      analyserL.getFloatTimeDomainData(analyserBufL);
      analyserR.getFloatTimeDomainData(analyserBufR);
      var pL = 0, pR = 0, sL = 0, sR = 0;
      for (var i = 0; i < analyserBufL.length; i++) {
        var a = analyserBufL[i];
        var b = analyserBufR[i];
        if (!Number.isFinite(a)) a = 0;
        if (!Number.isFinite(b)) b = 0;
        var aa = a < 0 ? -a : a;
        var ab = b < 0 ? -b : b;
        if (aa > pL) pL = aa;
        if (ab > pR) pR = ab;
        sL += a * a;
        sR += b * b;
      }
      var rL = Math.sqrt(sL / analyserBufL.length);
      var rR = Math.sqrt(sR / analyserBufR.length);
      /* Combine with worklet telemetry (take max peak so short transients never miss) */
      if (pL > state.peakL || !state.workletActive) state.peakL = pL;
      if (pR > state.peakR || !state.workletActive) state.peakR = pR;
      if (!state.workletActive) {
        state.rmsL = rL;
        state.rmsR = rR;
      }
    } catch (e) {}
  }

  /* ---------- 8. Public Engine Controls ---------- */
  function setMode(modeId) {
    if (!MODES[modeId]) return state.mode;
    state.mode = modeId;
    try { localStorage.setItem(STORAGE_MODE_KEY, modeId); } catch (e) {}
    var cfg = MODES[modeId];
    if (workletNode && workletNode.port) {
      try { workletNode.port.postMessage({ type: 'config', telemetryFrames: cfg.telemetryFrames }); } catch (e) {}
    }
    if (fallbackNodes && fallbackNodes.shaper) {
      try { fallbackNodes.shaper.oversample = cfg.oversample; } catch (e) {}
    }
    if (audioCtx) enforcePolyphonyCap(audioCtx);
    refreshStatusPill();
    updatePanelUI();
    return state.mode;
  }

  function setLimiter(enabled) {
    state.limiter = !!enabled;
    try { localStorage.setItem(STORAGE_LIM_KEY, state.limiter ? '1' : '0'); } catch (e) {}
    if (workletNode && workletNode.port) {
      try { workletNode.port.postMessage({ type: 'config', limiter: state.limiter }); } catch (e) {}
    }
    if (fallbackNodes) {
      try {
        fallbackNodes.shaper.curve = makeSoftClipCurve(state.limiter);
        fallbackNodes.comp.threshold.value = state.limiter ? -1.5 : 0;
        fallbackNodes.comp.ratio.value = state.limiter ? 12 : 1;
      } catch (e) {}
    }
    refreshStatusPill();
    updatePanelUI();
    return state.limiter;
  }

  function panic() {
    state.lastPanicAt = Date.now();
    var ctx = audioCtx || getSparkContext(false);
    var now = ctx ? ctx.currentTime : 0;
    /* 1. Stop every tracked live oscillator / buffer source */
    for (var i = 0; i < activeNodes.length; i++) {
      var rec = activeNodes[i];
      if (rec && !rec.ended && rec.node) {
        rec.ended = true;
        try { rec.node.stop(now + 0.01); } catch (e) {}
      }
    }
    activeNodes = [];
    /* 2. Click-free worklet panic + DC state reset */
    if (workletNode && workletNode.port) {
      try { workletNode.port.postMessage({ type: 'panic' }); } catch (e) {}
    }
    /* 3. Ensure transport gate & Engine v1 mixer aren't stuck silent */
    try {
      var ig = window.galaSparkEngineV1Integration;
      if (ig && ig.mixer && ig.mixer.master && typeof ig.mixer.master.unsilence === 'function') {
        ig.mixer.master.unsilence(15);
      }
    } catch (e) {}
    /* 4. Resume suspended / interrupted AudioContext */
    resumeAllContexts();
    try { window.dispatchEvent(new CustomEvent('spark-infinity-panic')); } catch (e) {}
    refreshStatusPill();
    updatePanelUI();
    return true;
  }

  /* ---------- 9. CSS + Status Bar Pill + Closable Control Panel ---------- */
  function injectStyles() {
    if (document.getElementById('spInfEngineStyles')) return;
    var st = document.createElement('style');
    st.id = 'spInfEngineStyles';
    st.textContent = [
      '#sdEngineTag.sp-inf-pill{display:inline-flex!important;align-items:center!important;gap:6px!important;height:24px!important;padding:0 10px!important;border-radius:999px!important;border:1px solid rgba(57,213,232,.48)!important;background:linear-gradient(135deg,rgba(14,32,54,.92),rgba(18,46,66,.88))!important;color:#dff8ff!important;font:600 11.5px/1 system-ui,-apple-system,sans-serif!important;letter-spacing:.02em!important;cursor:pointer!important;flex:none!important;overflow:visible!important;box-shadow:0 0 12px rgba(57,213,232,.22),inset 0 1px 0 rgba(255,255,255,.12)!important;transition:transform .12s ease,border-color .15s ease,box-shadow .15s ease!important;user-select:none!important;-webkit-user-select:none!important}',
      '#sdEngineTag.sp-inf-pill:hover{border-color:rgba(99,235,255,.85)!important;box-shadow:0 0 16px rgba(57,213,232,.38),inset 0 1px 0 rgba(255,255,255,.18)!important;transform:translateY(-0.5px)!important}',
      '#sdEngineTag.sp-inf-pill:focus-visible{outline:2px solid #39d5e8!important;outline-offset:2px!important}',
      '#sdEngineTag .sp-inf-dot{width:7px;height:7px;border-radius:50%;background:#34f5b5;box-shadow:0 0 8px #34f5b5;flex:none;animation:spInfPulse 2.4s ease-in-out infinite}',
      '#sdEngineTag .sp-inf-inf{font-size:14px;line-height:1;color:#5ce8ff;font-weight:700}',
      '#sdEngineTag .sp-inf-meta{color:#8dd8eb;font-weight:500;font-size:11px;opacity:.92}',
      '@keyframes spInfPulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.65;transform:scale(.88)}}',
      '#spInfBackdrop{position:fixed;top:0;left:0;right:0;bottom:52px;background:rgba(4,9,18,.34);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);z-index:2147482998;display:none}',
      '#spInfBackdrop.open{display:block}',
      '#spInfPanel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(430px,calc(100vw - 20px));max-height:calc(100vh - 24px);overflow-y:auto;background:linear-gradient(165deg,rgba(12,20,36,.97),rgba(8,13,24,.98));border:1px solid rgba(57,213,232,.42);border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.68),0 0 32px rgba(57,213,232,.16);color:#e9f4ff;font-family:system-ui,-apple-system,Segoe UI,sans-serif;z-index:2147482999;display:none;box-sizing:border-box}',
      '#spInfPanel.open{display:block}',
      '.sp-inf-hd{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.09);background:linear-gradient(90deg,rgba(57,213,232,.11),rgba(201,162,39,.07))}',
      '.sp-inf-title-wrap{display:flex;align-items:center;gap:9px;min-width:0}',
      '.sp-inf-logo{width:30px;height:30px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;background:linear-gradient(135deg,rgba(57,213,232,.25),rgba(52,245,181,.18));border:1px solid rgba(57,213,232,.5);color:#6df0ff;font-size:18px;font-weight:800;flex:none}',
      '.sp-inf-title{font-size:15px;font-weight:700;color:#f3fbff;letter-spacing:.01em;line-height:1.15}',
      '.sp-inf-sub{font-size:11px;color:#8cc8dc;margin-top:2px}',
      '#spInfClose{height:30px;padding:0 11px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#eef6ff;font:600 12px/1 system-ui,sans-serif;cursor:pointer;flex:none;white-space:nowrap}',
      '#spInfClose:hover{background:rgba(255,95,109,.22);border-color:rgba(255,110,125,.55)}',
      '.sp-inf-body{padding:14px 16px 16px;display:flex;flex-direction:column;gap:14px}',
      '.sp-inf-sec-lbl{font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#7fb5cc;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between}',
      '.sp-inf-meter-box{background:rgba(5,10,20,.72);border:1px solid rgba(255,255,255,.09);border-radius:11px;padding:10px 12px;display:flex;flex-direction:column;gap:7px}',
      '.sp-inf-mrow{display:flex;align-items:center;gap:8px}',
      '.sp-inf-mch{width:14px;font-size:11px;font-weight:700;color:#7ecae0;text-align:center}',
      '.sp-inf-mtrack{flex:1;height:10px;border-radius:999px;background:rgba(255,255,255,.07);overflow:hidden;position:relative}',
      '.sp-inf-mfill{display:block!important;height:10px!important;min-height:10px!important;width:100%!important;transform-origin:left center!important;transform:scaleX(0);border-radius:999px!important;background:linear-gradient(90deg,#25d0e6 0%,#34f5b5 62%,#f4c542 84%,#ff5e78 100%)!important;box-shadow:0 0 10px rgba(52,245,181,.45)!important;will-change:transform}',
      '.sp-inf-mdb{width:58px;flex:none;white-space:nowrap;text-align:right;font:600 11px/1 ui-monospace,SFMono-Regular,monospace;color:#b8d9e8}',
      '.sp-inf-modes{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}',
      '.sp-inf-mode-btn{padding:9px 7px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#cde2f0;cursor:pointer;text-align:center;transition:all .14s ease;display:flex;flex-direction:column;gap:3px;align-items:center}',
      '.sp-inf-mode-btn b{font-size:12px;font-weight:700;line-height:1.2}',
      '.sp-inf-mode-btn span{font-size:10px;color:#89adc0}',
      '.sp-inf-mode-btn:hover{border-color:rgba(57,213,232,.48);background:rgba(57,213,232,.09)}',
      '.sp-inf-mode-btn.active{border-color:#39d5e8;background:linear-gradient(155deg,rgba(57,213,232,.24),rgba(52,245,181,.12));color:#ffffff;box-shadow:0 0 14px rgba(57,213,232,.22)}',
      '.sp-inf-mode-btn.active span{color:#b7f4ff}',
      '.sp-inf-toggles{display:flex;flex-direction:column;gap:8px}',
      '.sp-inf-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 11px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}',
      '.sp-inf-row-txt{display:flex;flex-direction:column;gap:2px}',
      '.sp-inf-row-txt b{font-size:12.5px;color:#edf7ff}',
      '.sp-inf-row-txt small{font-size:11px;color:#89adc0}',
      '.sp-inf-switch{position:relative;width:42px;height:24px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.12);cursor:pointer;flex:none;transition:background .15s ease,border-color .15s ease}',
      '.sp-inf-switch::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#ffffff;transition:transform .15s ease}',
      '.sp-inf-switch.on{background:linear-gradient(135deg,#25c5dc,#2ee5a8);border-color:rgba(110,245,220,.75)}',
      '.sp-inf-switch.on::after{transform:translateX(18px)}',
      '.sp-inf-badge-on{padding:4px 9px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(52,245,181,.15);border:1px solid rgba(52,245,181,.45);color:#5ef7c4;white-space:nowrap}',
      '.sp-inf-stats{display:grid;grid-template-columns:repeat(2,1fr);gap:7px}',
      '.sp-inf-stat{padding:8px 10px;border-radius:9px;background:rgba(5,10,20,.6);border:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;gap:2px}',
      '.sp-inf-stat span{font-size:10px;color:#7ca4ba;text-transform:uppercase;letter-spacing:.06em}',
      '.sp-inf-stat b{font-size:12.5px;color:#e6f6ff;font-weight:700}',
      '.sp-inf-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:2px}',
      '#spInfPanicBtn{flex:1;height:36px;border-radius:10px;border:1px solid rgba(244,197,66,.52);background:linear-gradient(135deg,rgba(244,197,66,.18),rgba(255,126,95,.16));color:#ffe8a3;font:700 12.5px/1 system-ui,sans-serif;cursor:pointer;transition:all .14s ease}',
      '#spInfPanicBtn:hover{background:linear-gradient(135deg,rgba(244,197,66,.3),rgba(255,126,95,.26));border-color:#ffd76a}',
      '#spInfPanicMsg{font-size:11px;color:#62f2c1;min-height:14px;text-align:center}',
      '@media (max-width:480px){.sp-inf-modes{grid-template-columns:1fr}.sp-inf-hd{padding:12px 13px}.sp-inf-body{padding:12px 13px 14px}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function pillMarkup() {
    var sr = state.sampleRate ? (+(state.sampleRate / 1000).toFixed(1) + 'kHz') : '48kHz';
    var thread = state.workletActive ? 'Worklet' : 'Native';
    return '<i class="sp-inf-dot" aria-hidden="true"></i>' +
           '<span class="sp-inf-inf" aria-hidden="true">∞</span>' +
           '<span>Infinity Engine</span>' +
           '<span class="sp-inf-meta">· ' + sr + ' · ' + thread + '</span>';
  }

  var upgradingTag = false;
  function refreshStatusPill() {
    var et = document.getElementById('sdEngineTag');
    if (!et) return;
    upgradingTag = true;
    try {
      if (!et.classList.contains('sp-inf-pill')) {
        et.classList.add('sp-inf-pill');
        et.setAttribute('role', 'button');
        et.setAttribute('tabindex', '0');
        et.setAttribute('aria-label', 'Open Infinity Engine audio controls');
        et.title = 'Infinity Engine — click to open real-time audio controls';
        if (!et.__spInfBound) {
          et.__spInfBound = true;
          et.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            togglePanel();
          });
          et.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              togglePanel();
            }
          });
        }
      }
      var want = pillMarkup();
      if (et.innerHTML !== want) et.innerHTML = want;
    } finally {
      upgradingTag = false;
    }
  }

  function guardEngineTag() {
    var et = document.getElementById('sdEngineTag');
    if (!et) return;
    refreshStatusPill();
    /* Wrap SD.syncToggles so periodic ticks never restore "Engine v1 (legacy fallback)" */
    try {
      var SD = window.galaSparkDeepSpace;
      if (SD && typeof SD.syncToggles === 'function' && !SD.syncToggles.__spInfWrapped) {
        var origSync = SD.syncToggles;
        var wrapped = function () {
          var r = origSync.apply(this, arguments);
          refreshStatusPill();
          return r;
        };
        wrapped.__spInfWrapped = true;
        SD.syncToggles = wrapped;
      }
    } catch (e) {}
    /* MutationObserver backup in case an inline closure calls the unwrapped syncToggles */
    if (!et.__spInfObserved && typeof MutationObserver !== 'undefined') {
      et.__spInfObserved = true;
      var mo = new MutationObserver(function () {
        if (upgradingTag) return;
        if (!et.querySelector('.sp-inf-inf') || /legacy|Engine v1|Classic engine/i.test(et.textContent || '')) {
          refreshStatusPill();
        }
      });
      mo.observe(et, { childList: true, characterData: true, subtree: true });
    }
  }

  function addWindowsMenuEntry() {
    var dock = document.getElementById('sawDock');
    if (!dock || document.getElementById('spInfWinBtn')) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'spInfWinBtn';
    btn.className = 'saw-win';
    btn.textContent = '∞ Infinity Engine';
    btn.addEventListener('click', function () {
      if (dock.classList.contains('saw-open')) dock.classList.remove('saw-open');
      openPanel();
    });
    dock.appendChild(btn);
  }

  /* ---------- Control Panel DOM ---------- */
  var panelEl = null;
  var backdropEl = null;
  var meterTimer = null;

  function ensurePanel() {
    if (panelEl) return panelEl;
    backdropEl = document.createElement('div');
    backdropEl.id = 'spInfBackdrop';
    backdropEl.addEventListener('click', closePanel);
    document.body.appendChild(backdropEl);

    panelEl = document.createElement('section');
    panelEl.id = 'spInfPanel';
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-modal', 'true');
    panelEl.setAttribute('aria-label', 'Infinity Engine Audio Controls');
    panelEl.innerHTML = [
      '<div class="sp-inf-hd">',
      '  <div class="sp-inf-title-wrap">',
      '    <div class="sp-inf-logo" aria-hidden="true">∞</div>',
      '    <div>',
      '      <div class="sp-inf-title">∞ Infinity Engine</div>',
      '      <div class="sp-inf-sub" id="spInfSub">Real-Time AudioWorklet Master Core</div>',
      '    </div>',
      '  </div>',
      '  <button type="button" id="spInfClose" aria-label="Close Infinity Engine">✕ Close</button>',
      '</div>',
      '<div class="sp-inf-body">',
      '  <div>',
      '    <div class="sp-inf-sec-lbl"><span>Live Stereo Output</span><span id="spInfGrLbl">Ceiling -0.3 dBFS</span></div>',
      '    <div class="sp-inf-meter-box">',
      '      <div class="sp-inf-mrow"><span class="sp-inf-mch">L</span><div class="sp-inf-mtrack"><div class="sp-inf-mfill" id="spInfBarL"></div></div><span class="sp-inf-mdb" id="spInfDbL">-∞ dB</span></div>',
      '      <div class="sp-inf-mrow"><span class="sp-inf-mch">R</span><div class="sp-inf-mtrack"><div class="sp-inf-mfill" id="spInfBarR"></div></div><span class="sp-inf-mdb" id="spInfDbR">-∞ dB</span></div>',
      '    </div>',
      '  </div>',
      '  <div>',
      '    <div class="sp-inf-sec-lbl"><span>Performance Mode</span><span id="spInfModeNote"></span></div>',
      '    <div class="sp-inf-modes">',
      '      <button type="button" class="sp-inf-mode-btn" data-mode="studio"><b>Studio Quality</b><span>24 voices · Full</span></button>',
      '      <button type="button" class="sp-inf-mode-btn" data-mode="low-latency"><b>Low Latency</b><span>18 voices · Fast</span></button>',
      '      <button type="button" class="sp-inf-mode-btn" data-mode="mobile-safe"><b>iPhone / Mobile</b><span>12 voices · Safe</span></button>',
      '    </div>',
      '  </div>',
      '  <div class="sp-inf-toggles">',
      '    <div class="sp-inf-row">',
      '      <div class="sp-inf-row-txt"><b>Warm Master Limiter</b><small>Smooth tanh soft-knee · -0.3 dBFS true-peak ceiling</small></div>',
      '      <button type="button" class="sp-inf-switch on" id="spInfLimToggle" role="switch" aria-checked="true" aria-label="Toggle Warm Master Limiter"></button>',
      '    </div>',
      '    <div class="sp-inf-row">',
      '      <div class="sp-inf-row-txt"><b>NaN / DC / Anti-Glitch Guard</b><small>18 Hz DC blocker · zero-delay guard · <span id="spInfNanCnt">0</span> NaN caught</small></div>',
      '      <span class="sp-inf-badge-on">ALWAYS ON</span>',
      '    </div>',
      '  </div>',
      '  <div class="sp-inf-stats">',
      '    <div class="sp-inf-stat"><span>Sample Rate</span><b id="spInfStatSr">48.0 kHz</b></div>',
      '    <div class="sp-inf-stat"><span>Audio Thread</span><b id="spInfStatThread">AudioWorklet</b></div>',
      '    <div class="sp-inf-stat"><span>Base Latency</span><b id="spInfStatLat">~2.7 ms</b></div>',
      '    <div class="sp-inf-stat"><span>Active Mode</span><b id="spInfStatMode">Studio Quality</b></div>',
      '  </div>',
      '  <div class="sp-inf-actions">',
      '    <button type="button" id="spInfPanicBtn">⚡ Audio Reset / Panic (All Notes Off)</button>',
      '  </div>',
      '  <div id="spInfPanicMsg" aria-live="polite"></div>',
      '</div>'
    ].join('');
    document.body.appendChild(panelEl);

    panelEl.querySelector('#spInfClose').addEventListener('click', closePanel);
    panelEl.querySelectorAll('.sp-inf-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setMode(btn.getAttribute('data-mode'));
      });
    });
    panelEl.querySelector('#spInfLimToggle').addEventListener('click', function () {
      setLimiter(!state.limiter);
    });
    panelEl.querySelector('#spInfPanicBtn').addEventListener('click', function () {
      panic();
      var msg = panelEl.querySelector('#spInfPanicMsg');
      if (msg) {
        msg.textContent = '✓ All notes silenced · Audio bus & context cleanly reset';
        setTimeout(function () { if (msg) msg.textContent = ''; }, 2400);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.panelOpen) {
        e.preventDefault();
        closePanel();
      }
    });

    return panelEl;
  }

  function toDbText(amp) {
    if (!amp || amp < 0.0001) return '-∞ dB';
    var db = 20 * Math.log10(amp);
    return (db >= 0 ? '+' : '') + db.toFixed(1) + ' dB';
  }

  function ampToPct(amp) {
    if (!amp || amp < 0.0001) return 0;
    var db = 20 * Math.log10(amp);
    return Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
  }

  function updatePanelUI() {
    if (!panelEl) return;
    sampleAnalyserMeters();
    var cfg = MODES[state.mode] || MODES.studio;
    var barL = panelEl.querySelector('#spInfBarL');
    var barR = panelEl.querySelector('#spInfBarR');
    var dbL = panelEl.querySelector('#spInfDbL');
    var dbR = panelEl.querySelector('#spInfDbR');
    var pL = +(ampToPct(state.peakL) / 100).toFixed(3);
    var pR = +(ampToPct(state.peakR) / 100).toFixed(3);
    if (barL) { barL.style.transform = 'scaleX(' + pL + ')'; barL.setAttribute('data-pct', (pL * 100).toFixed(1)); }
    if (barR) { barR.style.transform = 'scaleX(' + pR + ')'; barR.setAttribute('data-pct', (pR * 100).toFixed(1)); }
    if (dbL) dbL.textContent = toDbText(state.peakL);
    if (dbR) dbR.textContent = toDbText(state.peakR);

    panelEl.querySelectorAll('.sp-inf-mode-btn').forEach(function (btn) {
      var on = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    var note = panelEl.querySelector('#spInfModeNote');
    if (note) note.textContent = cfg.shortLabel;

    var limBtn = panelEl.querySelector('#spInfLimToggle');
    if (limBtn) {
      limBtn.classList.toggle('on', state.limiter);
      limBtn.setAttribute('aria-checked', String(state.limiter));
    }
    var nanCnt = panelEl.querySelector('#spInfNanCnt');
    if (nanCnt) nanCnt.textContent = String(state.sanitizedCount);

    var srEl = panelEl.querySelector('#spInfStatSr');
    if (srEl) srEl.textContent = (+(state.sampleRate / 1000).toFixed(1)) + ' kHz';
    var thEl = panelEl.querySelector('#spInfStatThread');
    if (thEl) thEl.textContent = state.workletActive ? 'AudioWorklet' : 'Native Guard';
    var latEl = panelEl.querySelector('#spInfStatLat');
    if (latEl) latEl.textContent = (state.baseLatencyMs ? '~' + state.baseLatencyMs + ' ms' : '~2.7 ms');
    var modeEl = panelEl.querySelector('#spInfStatMode');
    if (modeEl) modeEl.textContent = cfg.label;
    var subEl = panelEl.querySelector('#spInfSub');
    if (subEl) subEl.textContent = state.workletActive ? 'Real-Time AudioWorklet Master Core' : 'Native Web Audio Protected Master Core';
  }

  function startMeterLoop() {
    stopMeterLoop();
    var cfg = MODES[state.mode] || MODES.studio;
    meterTimer = setInterval(function () {
      if (!state.panelOpen) { stopMeterLoop(); return; }
      updatePanelUI();
    }, cfg.uiIntervalMs || 60);
  }

  function stopMeterLoop() {
    if (meterTimer) { clearInterval(meterTimer); meterTimer = null; }
  }

  function openPanel() {
    ensurePanel();
    if (!audioCtx) initAudioEngine(true);
    state.panelOpen = true;
    backdropEl.classList.add('open');
    panelEl.classList.add('open');
    updatePanelUI();
    startMeterLoop();
  }

  function closePanel() {
    state.panelOpen = false;
    if (backdropEl) backdropEl.classList.remove('open');
    if (panelEl) panelEl.classList.remove('open');
    stopMeterLoop();
  }

  function togglePanel() {
    if (state.panelOpen) closePanel();
    else openPanel();
  }

  /* ---------- 10. Public API ---------- */
  var api = {
    version: '1.0.0',
    ready: readyPromise,
    status: function () {
      if (audioCtx) updateContextMetrics(audioCtx);
      sampleAnalyserMeters();
      pruneVoices();
      var cfg = MODES[state.mode] || MODES.studio;
      return {
        engine: 'Infinity Engine',
        version: '1.0.0',
        mode: state.mode,
        modeLabel: cfg.label,
        workletActive: state.workletActive,
        workletRegistered: state.workletRegistered,
        fallbackActive: state.fallbackActive,
        thread: state.workletActive ? 'AudioWorklet' : 'Native',
        spliced: state.spliced,
        nanGuard: true,
        dcBlockerHz: state.dcBlockerHz,
        zeroDelayGuard: true,
        limiter: state.limiter,
        sampleRate: state.sampleRate,
        baseLatencyMs: state.baseLatencyMs,
        outputLatencyMs: state.outputLatencyMs,
        contextState: state.contextState,
        activeVoices: activeNodes.length,
        maxVoices: cfg.maxVoices,
        voicesStolen: state.voicesStolen,
        sanitizedCount: state.sanitizedCount,
        clippedCount: state.clippedCount,
        peakL: state.peakL,
        peakR: state.peakR,
        rmsL: state.rmsL,
        rmsR: state.rmsR,
        limiterGR: state.limiterGR,
        panelOpen: state.panelOpen
      };
    },
    setMode: setMode,
    setLimiter: setLimiter,
    panic: panic,
    openPanel: openPanel,
    closePanel: closePanel,
    togglePanel: togglePanel,
    getAnalyser: function () { return { left: analyserL, right: analyserR }; },
    /* HB-113: the STOP fade gate sits after the master analyser. It used to reconnect itself straight to
       ctx.destination, which bypassed this limiter and doubled the master (gate path + worklet path), so
       multi-track playback reached peaks around 2.0 and crackled. Expose the bus input so the gate feeds the limiter. */
    getBusInput: function () { return busInput; },
    isSpliced: function () { return !!state.spliced; },
    init: function () { return initAudioEngine(true); }
  };

  window.sparkInfinityEngineV1 = api;

  /* ---------- 11. Boot ---------- */
  function boot() {
    injectStyles();
    guardEngineTag();
    addWindowsMenuEntry();
    /* Initialize AudioWorklet engine immediately so status() and pill show live Worklet + sampleRate right away */
    initAudioEngine(true);
    /* Re-check pill & Windows menu shortly after boot in case other scripts mount later */
    setTimeout(function () { guardEngineTag(); addWindowsMenuEntry(); refreshStatusPill(); }, 400);
    setTimeout(function () { guardEngineTag(); addWindowsMenuEntry(); refreshStatusPill(); }, 1500);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
