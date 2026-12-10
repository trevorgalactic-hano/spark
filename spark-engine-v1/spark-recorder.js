/* ============================================================================
 * spark-recorder.js  —  GALA♾️ Spark Engine v1 · Module 1: studio-clean recorder
 *
 * Additive, flag-gated, dependency-free. Attaches to window.SparkEngineV1.recorder.
 * Loads nothing and touches no audio/mic APIs at script-load time; everything
 * starts only when SparkEngineV1.recorder.init(ctx, opts) is called while
 * SparkEngineV1.enabled is true (localStorage['spark.engine.v1']==='1').
 *
 * What it does
 *   - getUserMedia with echoCancellation / noiseSuppression / autoGainControl
 *     OFF (graceful fallback; what the browser actually applied is reported).
 *   - Device selection by deviceId; mono / stereo capture.
 *   - AudioWorklet capture of RAW Float32 PCM (no MediaRecorder, no Opus).
 *   - Input level meter (peak / RMS / clip count).
 *   - Count-in with metronome clicks, sample-accurate record start aligned to a
 *     given AudioContext time (or to a transport clock's beat).
 *   - Latency calibration (loopback click detection by normalised
 *     cross-correlation) + manual offset; the offset is applied non-destructively.
 *   - Output: AudioBuffer, 16/24-bit PCM or 32-bit float WAV Blob, with take
 *     metadata (start time, offset applied, input settings, quality stats).
 *
 * Requires: AudioWorklet + (for the microphone) a secure context (https or
 * localhost). The worklet file spark-recorder-worklet.js must be served
 * same-origin next to this file (or pass opts.workletUrl).
 * ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var FLAG_KEY = 'spark.engine.v1';
  var STORE_KEY = 'spark.recorder.latency.v1';
  var WORKLET_NAME = 'spark-recorder-capture';
  var SCRIPT_URL = null;
  try {
    if (root.document && root.document.currentScript && root.document.currentScript.src) {
      SCRIPT_URL = root.document.currentScript.src;
    }
  } catch (e) { /* not in a browser */ }

  // ------------------------------------------------------------------ namespace
  var E = (root.SparkEngineV1 = root.SparkEngineV1 || {});
  if (!Object.prototype.hasOwnProperty.call(E, 'enabled')) {
    var enabledOverride;
    Object.defineProperty(E, 'enabled', {
      configurable: true,
      enumerable: true,
      get: function () {
        if (enabledOverride !== undefined) return enabledOverride;
        try { return root.localStorage.getItem(FLAG_KEY) === '1'; } catch (e) { return false; }
      },
      set: function (v) { enabledOverride = !!v; }
    });
  }

  // ------------------------------------------------------------------ utilities
  function SparkRecorderError(code, message, cause) {
    var err = new Error(message);
    err.name = 'SparkRecorderError';
    err.code = code;
    if (cause) err.cause = cause;
    return err;
  }

  function toDb(v) { return v > 0 ? 20 * Math.log10(v) : -Infinity; }

  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var idCounter = 0;
  function newId(prefix) {
    idCounter += 1;
    return prefix + '-' + Date.now().toString(36) + '-' + idCounter;
  }

  function Emitter() { this._h = {}; }
  Emitter.prototype.on = function (name, fn) {
    (this._h[name] = this._h[name] || []).push(fn);
    var self = this;
    return function off() { self.off(name, fn); };
  };
  Emitter.prototype.off = function (name, fn) {
    var a = this._h[name];
    if (!a) return;
    var i = a.indexOf(fn);
    if (i >= 0) a.splice(i, 1);
  };
  Emitter.prototype.emit = function (name, payload) {
    var a = this._h[name];
    if (!a) return;
    a.slice().forEach(function (fn) {
      try { fn(payload); } catch (e) { if (root.console) root.console.error('[SparkRecorder] listener error', e); }
    });
  };

  // ------------------------------------------------------------------ WAV encoder
  /**
   * Encode planar Float32 channel data as a RIFF/WAVE ArrayBuffer.
   * @param {Float32Array[]} channels equal-length planar data (1 or 2 channels)
   * @param {number} sampleRate
   * @param {{bitDepth?:16|24|32, comment?:string}} [o] bitDepth 32 => IEEE float
   * @returns {ArrayBuffer}
   */
  function encodeWavBuffer(channels, sampleRate, o) {
    o = o || {};
    var bits = o.bitDepth === 16 || o.bitDepth === 32 ? o.bitDepth : 24;
    var isFloat = bits === 32;
    var nch = channels.length;
    if (nch < 1 || nch > 2) throw SparkRecorderError('bad-channels', 'WAV encoder supports 1 or 2 channels');
    var frames = channels[0].length;
    for (var c = 1; c < nch; c++) {
      if (channels[c].length !== frames) throw SparkRecorderError('bad-channels', 'channel length mismatch');
    }
    var bytesPer = bits / 8;
    var blockAlign = nch * bytesPer;
    var dataBytes = frames * blockAlign;
    var pad = dataBytes & 1;
    var fmtSize = isFloat ? 18 : 16;
    var software = 'GALA Spark Recorder v' + VERSION;
    var info = infoChunk(software, o.comment || '');
    var factSize = isFloat ? 12 : 0; // 'fact' header(8) + 4
    var riffSize = 4 + (8 + fmtSize) + factSize + (8 + dataBytes + pad) + info.length;
    if (riffSize > 0xFFFFFFFF) throw SparkRecorderError('too-large', 'take exceeds the 4 GiB WAV limit');
    var buf = new ArrayBuffer(8 + riffSize);
    var dv = new DataView(buf);
    var p = 0;
    function str(s) { for (var i = 0; i < s.length; i++) dv.setUint8(p++, s.charCodeAt(i)); }
    function u32(v) { dv.setUint32(p, v, true); p += 4; }
    function u16(v) { dv.setUint16(p, v, true); p += 2; }
    str('RIFF'); u32(riffSize); str('WAVE');
    str('fmt '); u32(fmtSize);
    u16(isFloat ? 3 : 1); u16(nch); u32(sampleRate); u32(sampleRate * blockAlign); u16(blockAlign); u16(bits);
    if (isFloat) { u16(0); str('fact'); u32(4); u32(frames); }
    str('data'); u32(dataBytes);
    var i, ch, x;
    if (bits === 32) {
      for (i = 0; i < frames; i++) for (ch = 0; ch < nch; ch++) { dv.setFloat32(p, channels[ch][i], true); p += 4; }
    } else if (bits === 24) {
      var u8 = new Uint8Array(buf);
      for (i = 0; i < frames; i++) {
        for (ch = 0; ch < nch; ch++) {
          x = Math.round(channels[ch][i] * 8388608);
          if (x !== x) x = 0;
          if (x > 8388607) x = 8388607; else if (x < -8388608) x = -8388608;
          if (x < 0) x += 16777216;
          u8[p++] = x & 255; u8[p++] = (x >> 8) & 255; u8[p++] = (x >> 16) & 255;
        }
      }
    } else {
      for (i = 0; i < frames; i++) {
        for (ch = 0; ch < nch; ch++) {
          x = Math.round(channels[ch][i] * 32768);
          if (x !== x) x = 0;
          if (x > 32767) x = 32767; else if (x < -32768) x = -32768;
          dv.setInt16(p, x, true); p += 2;
        }
      }
    }
    if (pad) dv.setUint8(p++, 0);
    new Uint8Array(buf, p, info.length).set(info);
    return buf;
  }

  function infoChunk(software, comment) {
    function field(id, text) {
      var n = text.length + 1; // NUL terminated
      var padded = n + (n & 1);
      var a = new Uint8Array(8 + padded);
      for (var i = 0; i < 4; i++) a[i] = id.charCodeAt(i);
      new DataView(a.buffer).setUint32(4, n, true);
      for (var j = 0; j < text.length; j++) a[8 + j] = text.charCodeAt(j) & 127;
      return a;
    }
    var parts = [field('ISFT', software)];
    if (comment) parts.push(field('ICMT', comment));
    var body = 4; // 'INFO'
    parts.forEach(function (a) { body += a.length; });
    var out = new Uint8Array(8 + body);
    var dv = new DataView(out.buffer);
    out.set([76, 73, 83, 84], 0); // LIST
    dv.setUint32(4, body, true);
    out.set([73, 78, 70, 79], 8); // INFO
    var q = 12;
    parts.forEach(function (a) { out.set(a, q); q += a.length; });
    return out;
  }

  function encodeWav(channels, sampleRate, o) {
    return new root.Blob([encodeWavBuffer(channels, sampleRate, o)], { type: 'audio/wav' });
  }

  // ------------------------------------------------------------------ loopback analysis
  /** Deterministic windowed-noise burst used as the calibration click. */
  function makeCalibrationTemplate(sampleRate, level) {
    var n = Math.max(64, Math.round(0.008 * sampleRate));
    var out = new Float32Array(n);
    var s = 0x9E3779B9 | 0;
    var peak = 0;
    for (var i = 0; i < n; i++) {
      s = (s + 0x6D2B79F5) | 0; // mulberry32
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      var r = (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
      var w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n);
      out[i] = r * w;
      if (Math.abs(out[i]) > peak) peak = Math.abs(out[i]);
    }
    var g = (level === undefined ? 1 : level) / peak;
    for (var k = 0; k < n; k++) out[k] *= g;
    return out;
  }

  /**
   * Locate each calibration click in a captured signal by normalised
   * cross-correlation. Pure function (unit-testable in Node).
   * @param {Float32Array} sig mono capture
   * @param {number} firstFrame absolute context frame of sig[0]
   * @param {number[]} clickFrames absolute context frames the clicks were scheduled at
   * @param {Float32Array} template the click that was played
   * @param {number} sampleRate
   * @returns {{perClick:Object[], valid:number[], medianFrames:number, spreadFrames:number}}
   */
  function analyzeLoopback(sig, firstFrame, clickFrames, template, sampleRate, opts) {
    opts = opts || {};
    var minNcc = opts.minNcc === undefined ? 0.35 : opts.minNcc;
    var minPeak = opts.minPeak === undefined ? 0.002 : opts.minPeak;
    var pre = Math.round((opts.preSec === undefined ? 0.02 : opts.preSec) * sampleRate);
    var post = Math.round((opts.postSec === undefined ? 0.45 : opts.postSec) * sampleRate);
    var m = template.length;
    var tEnergy = 0;
    for (var a = 0; a < m; a++) tEnergy += template[a] * template[a];
    var tNorm = Math.sqrt(tEnergy);
    // prefix sums of squares for window energy
    var cum = new Float64Array(sig.length + 1);
    for (var q = 0; q < sig.length; q++) cum[q + 1] = cum[q] + sig[q] * sig[q];
    var perClick = [];
    var valid = [];
    clickFrames.forEach(function (cf, idx) {
      var ws = cf - pre - firstFrame;           // index in sig
      var we = cf + post - firstFrame;          // exclusive
      var res = { index: idx, latencyFrames: null, latencyMs: null, ncc: 0, peak: 0, valid: false, reason: '' };
      if (ws < 0 || we + m > sig.length) { res.reason = 'window outside capture'; perClick.push(res); return; }
      var best = -2, bestLag = -1, prev = 0, next = 0, nccs = new Float32Array(we - ws);
      var pk = 0;
      for (var z = ws; z < we + m; z++) { var av = Math.abs(sig[z]); if (av > pk) pk = av; }
      res.peak = pk;
      for (var lag = 0; lag < we - ws; lag++) {
        var base = ws + lag, dot = 0;
        for (var j = 0; j < m; j++) dot += sig[base + j] * template[j];
        var e = cum[base + m] - cum[base];
        var ncc = e > 1e-12 ? dot / (Math.sqrt(e) * tNorm) : 0;
        nccs[lag] = ncc;
        if (ncc > best) { best = ncc; bestLag = lag; }
      }
      res.ncc = best;
      if (pk < minPeak) { res.reason = 'no signal (peak below ' + minPeak + ')'; perClick.push(res); return; }
      if (best < minNcc) { res.reason = 'weak match (ncc ' + best.toFixed(3) + ')'; perClick.push(res); return; }
      prev = bestLag > 0 ? nccs[bestLag - 1] : best;
      next = bestLag < nccs.length - 1 ? nccs[bestLag + 1] : best;
      var den = prev - 2 * best + next;
      var frac = den !== 0 ? (0.5 * (prev - next)) / den : 0;
      if (!(Math.abs(frac) <= 0.5)) frac = 0;
      var lat = ws + bestLag + frac + firstFrame - cf; // frames
      res.latencyFrames = lat;
      res.latencyMs = (lat / sampleRate) * 1000;
      if (lat < 0) { res.reason = 'negative latency'; perClick.push(res); return; }
      res.valid = true;
      valid.push(lat);
      perClick.push(res);
    });
    var sorted = valid.slice().sort(function (x, y) { return x - y; });
    var med = sorted.length ? (sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2) : null;
    var spread = sorted.length ? sorted[sorted.length - 1] - sorted[0] : null;
    return { perClick: perClick, valid: valid, medianFrames: med, spreadFrames: spread };
  }

  // ------------------------------------------------------------------ Take
  function Take(init) {
    this.id = init.id;
    this.name = init.name;
    this.sampleRate = init.sampleRate;
    this.channels = init.channels;
    /** Raw captured planar Float32 data, exactly as the worklet delivered it. */
    this.channelData = init.channelData;
    this.offsetSeconds = init.offsetSeconds;
    this.offsetSource = init.offsetSource;
    this.meta = init.meta;
    this._ctx = init.ctx;
  }
  Object.defineProperties(Take.prototype, {
    rawFrames: { get: function () { return this.channelData[0].length; } },
    /** Seconds of the compensated take (what toAudioBuffer / toWavBlob return by default). */
    duration: { get: function () { return this.getChannels().length ? this.getChannels()[0].length / this.sampleRate : 0; } },
    /** Position on the project timeline of compensated sample 0 (context seconds). */
    timelineStart: { get: function () { return this.meta.timing.startTime; } }
  });
  /**
   * Latency-compensated planar data. Positive offset trims the first N frames
   * (the capture is later than the performance by N frames); negative pads zeros.
   * Never mutates channelData.
   */
  Take.prototype.getChannels = function (o) {
    o = o || {};
    var sec = o.applyOffset === false ? 0 : o.offsetSec !== undefined ? o.offsetSec : this.offsetSeconds;
    var of = Math.round(sec * this.sampleRate);
    return this.channelData.map(function (a) {
      if (of === 0) return a;
      if (of > 0) return of >= a.length ? new Float32Array(0) : a.subarray(of);
      var out = new Float32Array(a.length - of);
      out.set(a, -of);
      return out;
    });
  };
  Take.prototype.toAudioBuffer = function (ctx, o) {
    ctx = ctx || this._ctx;
    var ch = this.getChannels(o);
    var len = ch[0].length;
    if (len < 1) throw SparkRecorderError('empty-take', 'take is empty after offset compensation');
    var buf = ctx.createBuffer(ch.length, len, this.sampleRate);
    for (var c = 0; c < ch.length; c++) buf.copyToChannel(ch[c], c, 0);
    return buf;
  };
  Take.prototype.toWavBlob = function (o) {
    o = o || {};
    var m = this.meta;
    var comment = 'take=' + this.id + ' startTime=' + m.timing.startTime.toFixed(6) +
      ' offsetFrames=' + Math.round((o.applyOffset === false ? 0 : o.offsetSec !== undefined ? o.offsetSec : this.offsetSeconds) * this.sampleRate) +
      ' src=' + m.offset.source;
    return encodeWav(this.getChannels(o), this.sampleRate, { bitDepth: o.bitDepth || 24, comment: comment });
  };
  /**
   * Shape compatible with spark.html's existing `audioLayers` entries. The host
   * supplies its own eq/fx defaults (eqDefaults()/fxDefaults()) via `extra`.
   */
  Take.prototype.toAudioLayer = function (extra, o) {
    var buffer = this.toAudioBuffer(null, o);
    var layer = {
      name: this.name, kind: 'vocal', buffer: buffer, vol: 0.9, mute: false, ts: 0, te: buffer.duration,
      sparkTake: this.meta
    };
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) layer[k] = extra[k];
    return layer;
  };

  // ------------------------------------------------------------------ Recorder
  var workletLoads = typeof WeakMap === 'function' ? new WeakMap() : null;

  function loadWorklet(ctx, url) {
    if (!ctx.audioWorklet || typeof ctx.audioWorklet.addModule !== 'function') {
      return Promise.reject(SparkRecorderError('unsupported', 'AudioWorklet is not available in this browser/context (needs a secure context).'));
    }
    var cached = workletLoads && workletLoads.get(ctx);
    if (cached && cached.url === url) return cached.promise;
    var p = ctx.audioWorklet.addModule(url).catch(function (e) {
      if (workletLoads) workletLoads.delete(ctx);
      throw SparkRecorderError('worklet-load-failed', 'Could not load recorder worklet from ' + url + ' — ' + (e && e.message ? e.message : e), e);
    });
    if (workletLoads) workletLoads.set(ctx, { url: url, promise: p });
    return p;
  }

  function Recorder(ctx, opts) {
    Emitter.call(this);
    this.ctx = ctx;
    this.opts = opts;
    this.version = VERSION;
    this.state = 'closed'; // closed | open | armed | recording
    this.channels = opts.channels === 2 ? 2 : 1;
    this.monoSource = opts.monoSource === 'left' || opts.monoSource === 'right' ? opts.monoSource : 'mix';
    this.maxSeconds = opts.maxSeconds > 0 ? opts.maxSeconds : 600;
    this.clock = opts.clock || null;
    this.clickGain = opts.clickGain === undefined ? 0.5 : opts.clickGain;
    this.storage = opts.storage !== undefined ? opts.storage : safeStorage();
    this._node = null;
    this._silent = null;
    this._source = null;
    this._stream = null;
    this._ownsStream = false;
    this._input = null;
    this._monitorGain = null;
    this._level = { peak: [0, 0], rms: [0, 0], clipped: 0, frame: 0 };
    this._session = null;
    this._clickNodes = [];
    this._clickTimer = null;
    this._takeCount = 0;
    this._pending = {};
    this._onDeviceChange = null;
    this._destroyed = false;
  }
  Recorder.prototype = Object.create(Emitter.prototype);
  Recorder.prototype.constructor = Recorder;

  function safeStorage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  Recorder.prototype._build = function () {
    var ctx = this.ctx, self = this;
    this._node = new root.AudioWorkletNode(ctx, WORKLET_NAME, {
      numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers',
      processorOptions: { channels: this.channels, mono: this.monoSource, meterFrames: this.opts.meterFrames || 1024 }
    });
    this._silent = ctx.createGain();
    this._silent.gain.value = 0;
    this._node.connect(this._silent);
    this._silent.connect(ctx.destination);
    this._node.port.onmessage = function (ev) { self._onMessage(ev.data); };
    this._node.onprocessorerror = function (e) { self.emit('error', SparkRecorderError('processor-error', 'recorder worklet failed', e)); };
    if (typeof root.navigator !== 'undefined' && root.navigator.mediaDevices && root.navigator.mediaDevices.addEventListener) {
      this._onDeviceChange = function () { self.emit('devicechange', null); };
      root.navigator.mediaDevices.addEventListener('devicechange', this._onDeviceChange);
    }
  };

  Recorder.prototype._post = function (msg) { this._node.port.postMessage(msg); };

  Recorder.prototype._onMessage = function (m) {
    switch (m.type) {
      case 'level':
        this._level = { peak: m.peak, rms: m.rms, clipped: m.clipped, frame: m.frame };
        this.emit('level', this.getLevel());
        break;
      case 'armed': case 'started': case 'chunk': case 'done': this._onSessionMessage(m); break;
      default: break;
    }
  };

  // ---- input level --------------------------------------------------------------
  /** Latest metered block (~1024 frames): linear + dBFS per recorded channel. */
  Recorder.prototype.getLevel = function () {
    var l = this._level;
    return {
      peak: l.peak.slice(), rms: l.rms.slice(),
      peakDb: l.peak.map(toDb), rmsDb: l.rms.map(toDb),
      clipped: l.clipped, frame: l.frame
    };
  };

  // ---- devices / open / close ---------------------------------------------------
  Recorder.prototype.listInputs = function () {
    var md = root.navigator && root.navigator.mediaDevices;
    if (!md || !md.enumerateDevices) return Promise.resolve([]);
    return md.enumerateDevices().then(function (devs) {
      return devs.filter(function (d) { return d.kind === 'audioinput'; })
        .map(function (d) { return { deviceId: d.deviceId, label: d.label, groupId: d.groupId }; });
    });
  };

  /**
   * Open the input.
   * @param {Object} [o]
   * @param {string} [o.deviceId] exact input device (falls back to default with a warning unless o.strictDevice)
   * @param {1|2} [o.channels]
   * @param {'mix'|'left'|'right'} [o.monoSource] how a stereo input is reduced when channels===1
   * @param {boolean} [o.echoCancellation=false] @param {boolean} [o.noiseSuppression=false] @param {boolean} [o.autoGainControl=false]
   * @param {AudioNode} [o.sourceNode]   record from a node in the graph instead of the mic
   * @param {MediaStream} [o.stream]     use an existing stream instead of calling getUserMedia
   * @returns {Promise<Object>} input info (settings, whether processing is really off, warnings)
   */
  Recorder.prototype.open = function (o) {
    var self = this;
    o = o || {};
    return Promise.resolve(this._session ? this.stop() : null).then(function () {
      return self.close();
    }).then(function () {
      return self._ensureRunning();
    }).then(function () {
      if (o.channels === 1 || o.channels === 2) self.channels = o.channels;
      if (o.monoSource) self.monoSource = o.monoSource === 'left' || o.monoSource === 'right' ? o.monoSource : 'mix';
      self._post({ type: 'config', channels: self.channels, mono: self.monoSource });
      if (o.sourceNode) {
        self._source = o.sourceNode;
        self._input = { kind: 'node', deviceId: null, deviceKey: 'node', label: 'audio graph node', settings: {}, processing: {}, processingDisabled: null, warnings: [] };
        return self._input;
      }
      return self._acquire(o);
    }).then(function (info) {
      self._source.connect(self._node);
      self.state = 'open';
      self._input = info;
      self.emit('open', info);
      return info;
    });
  };

  Recorder.prototype._ensureRunning = function () {
    var ctx = this.ctx;
    if (ctx.state === 'running') return Promise.resolve();
    if (ctx.state === 'closed') return Promise.reject(SparkRecorderError('ctx-closed', 'AudioContext is closed'));
    return Promise.resolve(ctx.resume()).then(function () {
      if (ctx.state !== 'running') throw SparkRecorderError('ctx-suspended', 'AudioContext is not running — call open()/record() from a user gesture.');
    });
  };

  Recorder.prototype._acquire = function (o) {
    var self = this, ctx = this.ctx;
    var want = {
      echoCancellation: !!o.echoCancellation,
      noiseSuppression: !!o.noiseSuppression,
      autoGainControl: !!o.autoGainControl
    };
    var warnings = [];
    var attempts = [];
    function processing() { return { echoCancellation: want.echoCancellation, noiseSuppression: want.noiseSuppression, autoGainControl: want.autoGainControl, voiceIsolation: false }; }
    function extend(base, extra) { var r = {}, k; for (k in base) r[k] = base[k]; for (k in extra) r[k] = extra[k]; return r; }
    var dev = o.deviceId ? { deviceId: { exact: o.deviceId } } : {};
    var hints = { channelCount: { ideal: this.channels }, sampleRate: { ideal: ctx.sampleRate }, latency: { ideal: 0 } };
    attempts.push({ name: 'full', c: extend(extend(processing(), hints), dev) });
    attempts.push({ name: 'processing-only', c: extend(processing(), dev) });
    attempts.push({ name: 'device-only', c: o.deviceId ? dev : true });
    if (o.deviceId && !o.strictDevice) {
      attempts.push({ name: 'default-device', c: extend(processing(), {}), deviceDropped: true });
    }
    var md = root.navigator && root.navigator.mediaDevices;
    if (!md || !md.getUserMedia) {
      return Promise.reject(SparkRecorderError('unsupported', 'getUserMedia is not available (needs a secure context: https or localhost).'));
    }
    var acquireFatal = ['NotAllowedError', 'SecurityError', 'NotReadableError', 'AbortError'];
    var used = null;
    function tryNext(i, lastErr) {
      if (i >= attempts.length) {
        var code = lastErr && lastErr.name === 'NotAllowedError' ? 'permission-denied' : lastErr && lastErr.name === 'NotFoundError' ? 'no-input' : 'acquire-failed';
        return Promise.reject(SparkRecorderError(code, 'Could not open an input: ' + (lastErr && lastErr.message ? lastErr.message : lastErr), lastErr));
      }
      var a = attempts[i];
      return md.getUserMedia({ audio: a.c, video: false }).then(function (s) { used = a; return s; }, function (err) {
        if (acquireFatal.indexOf(err && err.name) >= 0) throw SparkRecorderError(err.name === 'NotAllowedError' ? 'permission-denied' : 'acquire-failed', 'Microphone unavailable: ' + (err.message || err.name), err);
        return tryNext(i + 1, err);
      });
    }
    var streamP = o.stream ? Promise.resolve(o.stream) : tryNext(0, null);
    return streamP.then(function (stream) {
      var track = stream.getAudioTracks()[0];
      if (!track) throw SparkRecorderError('no-input', 'stream has no audio track');
      if (used && used.name !== 'full') warnings.push('input constraints relaxed to "' + used.name + '"');
      if (used && used.deviceDropped) warnings.push('requested device unavailable — using the default input');
      var applied = {};
      var settings = track.getSettings ? track.getSettings() : {};
      var keys = ['echoCancellation', 'noiseSuppression', 'autoGainControl'];
      var needFix = keys.filter(function (k) { return settings[k] !== undefined && settings[k] !== want[k]; });
      var fix = needFix.length && track.applyConstraints ? (function () { var c = {}; needFix.forEach(function (k) { c[k] = want[k]; }); return track.applyConstraints(c).catch(function () { /* reported below */ }); })() : Promise.resolve();
      return fix.then(function () {
        settings = track.getSettings ? track.getSettings() : {};
        keys.forEach(function (k) {
          applied[k] = settings[k];
          if (settings[k] === undefined) warnings.push(k + ' state not reported by this browser (cannot verify it is off)');
          else if (settings[k] !== want[k]) warnings.push(k + ' is ' + settings[k] + ' — the browser/device refused to turn it ' + (want[k] ? 'on' : 'off'));
        });
        var verified = keys.every(function (k) { return settings[k] === want[k]; });
        var resampled = settings.sampleRate !== undefined && settings.sampleRate !== ctx.sampleRate;
        if (resampled) warnings.push('device sample rate ' + settings.sampleRate + ' Hz differs from the AudioContext rate ' + ctx.sampleRate + ' Hz — the browser resamples (not bit-transparent)');
        self._stream = stream;
        self._ownsStream = !o.stream;
        self._source = ctx.createMediaStreamSource(stream);
        track.addEventListener('ended', function () { self.emit('inputended', null); if (self.state !== 'closed') { self.close(); } });
        return {
          kind: 'mic',
          deviceId: settings.deviceId || o.deviceId || null,
          deviceKey: settings.deviceId || o.deviceId || 'default',
          label: track.label,
          settings: settings,
          processing: applied,
          processingDisabled: verified && !want.echoCancellation && !want.noiseSuppression && !want.autoGainControl,
          processingVerified: verified,
          resampledByBrowser: resampled,
          constraintsUsed: used ? used.name : 'provided-stream',
          warnings: warnings
        };
      });
    });
  };

  Recorder.prototype.setDevice = function (deviceId, o) {
    var oo = {}, k;
    for (k in (o || {})) oo[k] = o[k];
    oo.deviceId = deviceId;
    oo.channels = this.channels;
    return this.open(oo);
  };

  Recorder.prototype.setChannels = function (n, monoSource) {
    this.channels = n === 2 ? 2 : 1;
    if (monoSource) this.monoSource = monoSource === 'left' || monoSource === 'right' ? monoSource : 'mix';
    if (this._session) throw SparkRecorderError('busy', 'cannot change channels while recording');
    this._post({ type: 'config', channels: this.channels, mono: this.monoSource });
  };

  Recorder.prototype.close = function () {
    if (this.state === 'closed' && !this._source) return Promise.resolve();
    var self = this;
    return Promise.resolve(this._session ? this.stop() : null).then(function () {
      try { if (self._source && self._node) self._source.disconnect(self._node); } catch (e) { /* already disconnected */ }
      if (self._monitorGain) { try { self._monitorGain.disconnect(); } catch (e) { /* noop */ } self._monitorGain = null; }
      if (self._stream && self._ownsStream) self._stream.getTracks().forEach(function (t) { t.stop(); });
      self._stream = null; self._source = null; self._input = null;
      var was = self.state;
      self.state = 'closed';
      self._level = { peak: [0, 0], rms: [0, 0], clipped: 0, frame: 0 };
      if (was !== 'closed') self.emit('close', null);
    });
  };

  Recorder.prototype.destroy = function () {
    var self = this;
    return this.close().then(function () {
      if (self._onDeviceChange && root.navigator && root.navigator.mediaDevices) root.navigator.mediaDevices.removeEventListener('devicechange', self._onDeviceChange);
      try { self._node.disconnect(); self._silent.disconnect(); } catch (e) { /* noop */ }
      self._node.port.onmessage = null;
      self._destroyed = true;
    });
  };

  /** Hear the input live. OFF by default (feedback risk): use headphones. */
  Recorder.prototype.setMonitor = function (on, gain) {
    if (!this._source) throw SparkRecorderError('not-open', 'open() first');
    if (on) {
      if (!this._monitorGain) {
        this._monitorGain = this.ctx.createGain();
        this._source.connect(this._monitorGain);
        this._monitorGain.connect(this.ctx.destination);
      }
      this._monitorGain.gain.value = gain === undefined ? 1 : gain;
    } else if (this._monitorGain) {
      try { this._source.disconnect(this._monitorGain); this._monitorGain.disconnect(); } catch (e) { /* noop */ }
      this._monitorGain = null;
    }
  };

  // ---- latency offset -------------------------------------------------------------
  Recorder.prototype._readStore = function () {
    try { return JSON.parse(this.storage.getItem(STORE_KEY) || '{}') || {}; } catch (e) { return {}; }
  };
  Recorder.prototype._writeStore = function (key, entry) {
    if (!this.storage) return;
    var all = this._readStore();
    all[key] = entry;
    try { this.storage.setItem(STORE_KEY, JSON.stringify(all)); } catch (e) { /* storage full/blocked */ }
  };
  Recorder.prototype._offsetKey = function () { return (this._input && this._input.deviceKey) || 'default'; };
  Recorder.prototype._memEntry = function () {
    this._mem = this._mem || {};
    var k = this._offsetKey();
    var e = this._mem[k];
    if (!e) {
      e = this._readStore()[k] || { source: 'none' };
      this._mem[k] = e;
    }
    return e;
  };
  /** Currently effective input-latency offset for the open device. */
  Recorder.prototype.getOffset = function () {
    var e = this._memEntry();
    var seconds = 0;
    var source = e.source || 'none';
    if (source === 'manual') seconds = (e.manualMs || 0) / 1000;
    else if (source === 'calibrated' && e.calibrated) seconds = e.calibrated.seconds;
    else source = 'none';
    return {
      seconds: seconds, ms: seconds * 1000, frames: Math.round(seconds * this.ctx.sampleRate), source: source,
      manualMs: e.manualMs === undefined ? null : e.manualMs,
      calibrated: e.calibrated || null,
      calibratedStale: !!(e.calibrated && e.calibrated.sampleRate !== this.ctx.sampleRate),
      deviceKey: this._offsetKey()
    };
  };
  Recorder.prototype._saveEntry = function (e) {
    this._mem[this._offsetKey()] = e;
    this._writeStore(this._offsetKey(), e);
    this.emit('offset', this.getOffset());
  };
  Recorder.prototype.setManualOffsetMs = function (ms) {
    if (typeof ms !== 'number' || !isFinite(ms) || Math.abs(ms) > 2000) throw SparkRecorderError('bad-offset', 'manual offset must be a finite number of milliseconds within ±2000');
    var e = this._memEntry();
    e = { source: 'manual', manualMs: ms, calibrated: e.calibrated || null };
    this._saveEntry(e);
    return this.getOffset();
  };
  Recorder.prototype.useCalibratedOffset = function () {
    var e = this._memEntry();
    if (!e.calibrated) throw SparkRecorderError('no-calibration', 'no calibration stored for this input');
    this._saveEntry({ source: 'calibrated', manualMs: e.manualMs, calibrated: e.calibrated });
    return this.getOffset();
  };
  Recorder.prototype.clearOffset = function () {
    var e = this._memEntry();
    this._saveEntry({ source: 'none', manualMs: e.manualMs, calibrated: e.calibrated || null });
    return this.getOffset();
  };

  // ---- capture sessions -----------------------------------------------------------
  Recorder.prototype._arm = function (p) {
    var self = this;
    var id = newId('cap');
    var s = {
      id: id, internal: !!p.internal, startFrame: p.startFrame, endFrame: p.endFrame === undefined ? null : p.endFrame,
      channels: this.channels, mono: this.monoSource, chunks: [], expectNext: null, discontinuities: 0,
      firstFrame: null, frames: 0, gapFrames: 0, reason: null, armedAck: null, startedAck: null
    };
    s.done = new Promise(function (resolve, reject) { s.resolve = resolve; s.reject = reject; });
    s.armed = new Promise(function (resolve) { s.armedAck = resolve; });
    this._session = s;
    var maxFrames = Math.round(this.maxSeconds * this.ctx.sampleRate);
    this._post({
      type: 'arm', id: id, startFrame: s.startFrame, endFrame: s.endFrame, maxFrames: maxFrames,
      channels: s.channels, mono: s.mono, chunkFrames: 4096
    });
    var timeout = delay(1500).then(function () { throw SparkRecorderError('worklet-unresponsive', 'recorder worklet did not acknowledge — is the AudioContext running?'); });
    return Promise.race([s.armed, timeout]).then(function () { return s; }, function (e) {
      if (self._session === s) self._session = null;
      throw e;
    });
  };

  Recorder.prototype._onSessionMessage = function (m) {
    var s = this._session;
    if (!s || s.id !== m.id) return; // stale
    if (m.type === 'armed') { s.armedAck(); return; }
    if (m.type === 'started') {
      s.firstFrame = m.firstFrame;
      s.expectNext = m.firstFrame;
      if (!s.internal) {
        this.state = 'recording';
        this._lateFrames = m.firstFrame - m.startFrame;
        this.emit('started', { startFrame: m.startFrame, firstFrame: m.firstFrame, lateFrames: m.firstFrame - m.startFrame, startTime: m.firstFrame / this.ctx.sampleRate });
      }
      return;
    }
    if (m.type === 'chunk') {
      if (m.firstFrame !== s.expectNext) s.discontinuities++;
      s.expectNext = m.firstFrame + m.frames;
      s.chunks.push(m.channels);
      return;
    }
    if (m.type === 'done') {
      s.reason = m.reason;
      s.gapFrames = m.gapFrames;
      s.frames = m.frames;
      if (m.frames > 0) s.firstFrame = m.firstFrame;
      this._session = null;
      if (!s.internal) { this._stopClicks(); this.state = this.state === 'closed' ? 'closed' : 'open'; }
      s.resolve(s);
    }
  };

  /**
   * Runs of exact digital silence across all channels. In a live-mic take an exact
   * run of >= minRun zeros is a strong hint of an input underrun (the browser feeds
   * zeros when the device FIFO runs dry), though a hardware mute or noise gate
   * also produces it. Reported, never "repaired".
   */
  function findZeroRuns(data, minRun, maxList) {
    var n = data[0].length, ch = data.length, runs = [], total = 0, count = 0, i = 0;
    while (i < n) {
      var z = true, c;
      for (c = 0; c < ch; c++) if (data[c][i] !== 0) { z = false; break; }
      if (!z) { i++; continue; }
      var j = i + 1;
      while (j < n) {
        z = true;
        for (c = 0; c < ch; c++) if (data[c][j] !== 0) { z = false; break; }
        if (!z) break;
        j++;
      }
      if (j - i >= minRun) { count++; total += j - i; if (runs.length < maxList) runs.push({ index: i, frames: j - i }); }
      i = j;
    }
    return { minRunFrames: minRun, count: count, totalFrames: total, first: runs };
  }

  function concat(chunks, ch, total) {
    var out = [];
    for (var c = 0; c < ch; c++) {
      var a = new Float32Array(total), p = 0;
      for (var i = 0; i < chunks.length; i++) { a.set(chunks[i][c], p); p += chunks[i][c].length; }
      out.push(a);
    }
    return out;
  }

  // ---- metronome ------------------------------------------------------------------
  Recorder.prototype._click = function (t, accent, dest) {
    var ctx = this.ctx;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.frequency.value = accent ? 1600 : 1000;
    var v = Math.max(0.0002, this.clickGain * (accent ? 1 : 0.7));
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    osc.connect(g);
    g.connect(dest || ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);
    var rec = { osc: osc, gain: g, t: t };
    this._clickNodes.push(rec);
    osc.onended = function () { try { osc.disconnect(); g.disconnect(); } catch (e) { /* noop */ } };
    return rec;
  };

  Recorder.prototype._stopClicks = function () {
    if (this._clickTimer) { clearInterval(this._clickTimer); this._clickTimer = null; }
    var now = this.ctx.currentTime;
    this._clickNodes.forEach(function (c) {
      if (c.t > now) { try { c.osc.stop(); } catch (e) { /* noop */ } }
    });
    this._clickNodes = [];
  };

  // ---- record -----------------------------------------------------------------------
  /**
   * Arm a take. Resolves as soon as the worklet has acknowledged the arm;
   * `handle.done` resolves to the Take when recording finishes (stop(), duration,
   * or maxSeconds) or to null if cancelled.
   *
   * Timing precedence for the first recorded sample:
   *   1. o.startTime            (AudioContext seconds)
   *   2. o.clock + o.startBeat  (clock.beatsToTime(startBeat))
   *   3. now + o.lead (0.15 s) + countIn beats at o.bpm / clock.bpm / 120
   *
   * @param {Object} [o]
   * @param {number} [o.startTime]
   * @param {number} [o.countIn=0] beats of metronome before the take
   * @param {number} [o.bpm]
   * @param {number} [o.beatsPerBar=4]
   * @param {Object} [o.clock] {now(), bpm, beatsToTime(beats)} — optional transport clock
   * @param {number} [o.startBeat]
   * @param {boolean} [o.metronome=true] audible count-in clicks (only if countIn>0)
   * @param {boolean} [o.clickWhileRecording=false]
   * @param {number} [o.duration] seconds (auto-stop); else call stop()
   * @param {AudioNode} [o.clickDestination] default ctx.destination
   * @param {string} [o.name]
   */
  Recorder.prototype.record = function (o) {
    var self = this;
    o = o || {};
    if (this.state !== 'open') return Promise.reject(SparkRecorderError('bad-state', 'record() needs state "open" (state is "' + this.state + '")'));
    return this._ensureRunning().then(function () {
      var ctx = self.ctx, sr = ctx.sampleRate;
      var clock = o.clock || self.clock;
      var beats = Math.max(0, o.countIn | 0);
      var bpm = o.bpm || (clock && clock.bpm) || 120;
      var beatSec = 60 / bpm;
      var bpb = o.beatsPerBar > 0 ? o.beatsPerBar | 0 : 4;
      var useClock = !!(clock && typeof clock.beatsToTime === 'function' && typeof o.startBeat === 'number' && o.startTime === undefined);
      var startTime, beatTime;
      var now = ctx.currentTime;
      if (o.startTime !== undefined) {
        startTime = o.startTime;
        beatTime = function (k) { return startTime + k * beatSec; };
      } else if (useClock) {
        startTime = clock.beatsToTime(o.startBeat);
        beatTime = function (k) { return clock.beatsToTime(o.startBeat + k); };
      } else {
        var lead = o.lead === undefined ? 0.15 : o.lead;
        startTime = now + lead + beats * beatSec;
        beatTime = function (k) { return startTime + k * beatSec; };
      }
      if (!(startTime > now)) throw SparkRecorderError('start-in-past', 'startTime ' + startTime.toFixed(4) + ' is not after ctx.currentTime ' + now.toFixed(4));
      var warnings = [];
      if (startTime - now < 0.02) warnings.push('start is less than 20 ms ahead — the arm may arrive late (see timing.lateFrames)');
      var startFrame = Math.round(startTime * sr);
      var off = self.getOffset();
      var offFrames = Math.round(off.seconds * sr);
      var endFrame = null;
      if (o.duration > 0) endFrame = startFrame + Math.round(o.duration * sr) + Math.max(0, offFrames);
      var countTimes = [];
      return self._arm({ startFrame: startFrame, endFrame: endFrame }).then(function (s) {
        s.take = {
          name: o.name, requestedStartTime: startTime, requestedStartFrame: startFrame, off: off, offFrames: offFrames,
          countIn: { beats: beats, bpm: bpm, beatsPerBar: bpb, clockUsed: useClock, clickTimes: countTimes, startBeat: useClock ? o.startBeat : null },
          input: self._input, warnings: warnings, requestedDuration: o.duration || null
        };
        self.state = 'armed';
        var dest = o.clickDestination || null;
        if (beats > 0 && o.metronome !== false) {
          for (var k = -beats; k < 0; k++) {
            var t = beatTime(k);
            if (t > ctx.currentTime) { self._click(t, ((k % bpb) + bpb) % bpb === 0, dest); countTimes.push(t); }
            else warnings.push('count-in click ' + k + ' was already in the past and was skipped');
          }
        }
        if (o.clickWhileRecording) {
          var nextK = 0;
          var horizon = 0.12;
          self._clickTimer = setInterval(function () {
            var limit = ctx.currentTime + horizon;
            for (var guard = 0; guard < 16; guard++) {
              var tt = beatTime(nextK);
              if (tt >= limit) break;
              if (tt > ctx.currentTime) self._click(tt, ((nextK % bpb) + bpb) % bpb === 0, dest);
              nextK++;
            }
          }, 25);
        }
        var handle = {
          id: s.id, startTime: startTime, startFrame: startFrame, clickTimes: countTimes, warnings: warnings,
          done: s.done.then(function (r) { return self._buildTake(r); })
        };
        self.emit('armed', { id: s.id, startTime: startTime, startFrame: startFrame, clickTimes: countTimes });
        self._handle = handle;
        return handle;
      });
    });
  };

  Recorder.prototype._buildTake = function (r) {
    var ctx = this.ctx, sr = ctx.sampleRate;
    var t = r.take;
    if (r.reason === 'cancelled' || r.frames === 0) { this.emit('cancelled', { id: r.id }); return null; }
    var data = concat(r.chunks, r.channels, r.frames);
    var peak = 0, ss = 0, clipped = 0, n = 0;
    data.forEach(function (a) {
      for (var i = 0; i < a.length; i++) {
        var v = a[i], av = v < 0 ? -v : v;
        if (av > peak) peak = av;
        ss += v * v; n++;
        if (av >= 0.9999) clipped++;
      }
    });
    var rms = n ? Math.sqrt(ss / n) : 0;
    this._takeCount++;
    var firstFrame = r.firstFrame;
    var offFrames = t.offFrames;
    var id = newId('take');
    var inp = t.input || {};
    var meta = {
      id: id,
      createdAt: new Date().toISOString(),
      software: 'GALA Spark Recorder v' + VERSION,
      sampleRate: sr,
      channels: r.channels,
      monoSource: r.channels === 1 ? r.mono : null,
      rawFrames: r.frames,
      compensatedFrames: Math.max(0, r.frames - Math.max(0, offFrames)) + Math.max(0, -offFrames),
      timing: {
        requestedStartTime: t.requestedStartTime,
        requestedStartFrame: t.requestedStartFrame,
        startFrame: firstFrame,
        startTime: firstFrame / sr,
        lateFrames: firstFrame - t.requestedStartFrame,
        endReason: r.reason,
        timelineStartNote: 'startTime is the context time of raw sample 0; compensated sample 0 sits at the same position because the latency offset trims the first offset frames'
      },
      offset: { seconds: t.off.seconds, ms: t.off.ms, frames: offFrames, source: t.off.source, applied: true, rawFramesTrimmed: Math.max(0, offFrames), zeroFramesPadded: Math.max(0, -offFrames) },
      input: {
        kind: inp.kind || null, deviceId: inp.deviceId || null, label: inp.label || null, settings: inp.settings || {},
        processing: inp.processing || {}, processingDisabled: inp.processingDisabled === undefined ? null : inp.processingDisabled,
        resampledByBrowser: !!inp.resampledByBrowser, constraintsUsed: inp.constraintsUsed || null, warnings: (inp.warnings || []).slice()
      },
      context: { baseLatency: ctx.baseLatency === undefined ? null : ctx.baseLatency, outputLatency: ctx.outputLatency === undefined ? null : ctx.outputLatency, state: ctx.state },
      countIn: t.countIn,
      quality: {
        peak: peak, peakDb: peak > 0 ? toDb(peak) : null, rms: rms, rmsDb: rms > 0 ? toDb(rms) : null,
        clippedSamples: clipped, discontinuities: r.discontinuities, silentInputFrames: r.gapFrames,
        digitalSilenceRuns: findZeroRuns(data, 64, 20)
      },
      warnings: t.warnings.slice()
    };
    var take = new Take({
      id: id, name: t.name || ('Take ' + this._takeCount), sampleRate: sr, channels: r.channels, channelData: data,
      offsetSeconds: t.off.seconds, offsetSource: t.off.source, meta: meta, ctx: ctx
    });
    this.emit('take', take);
    return take;
  };

  /**
   * Stop the current take. During the count-in this cancels (resolves null).
   * By default stops at the next audio block; with tail compensation the capture
   * continues for the positive latency offset so the compensated take is not short.
   * @param {{atTime?:number}} [o]
   * @returns {Promise<Take|null>}
   */
  Recorder.prototype.stop = function (o) {
    var s = this._session;
    var h = this._handle;
    if (!s) return Promise.resolve(null);
    o = o || {};
    if (s.internal) return s.done.then(function () { return null; });
    if (this.state === 'armed') {
      this._post({ type: 'cancel', id: s.id });
      this._stopClicks();
    } else {
      var sr = this.ctx.sampleRate;
      var offFrames = s.take ? Math.max(0, s.take.offFrames) : 0;
      var end;
      if (o.atTime !== undefined) end = Math.round(o.atTime * sr) + offFrames;
      else end = Math.ceil(this.ctx.currentTime * sr) + offFrames;
      this._post({ type: 'stop', id: s.id, endFrame: offFrames > 0 || o.atTime !== undefined ? end : null });
    }
    return h ? h.done : s.done.then(function () { return null; });
  };

  Recorder.prototype.cancel = function () {
    var s = this._session;
    if (!s) return Promise.resolve(null);
    this._post({ type: 'cancel', id: s.id });
    this._stopClicks();
    return s.done.then(function () { return null; });
  };

  Object.defineProperty(Recorder.prototype, 'isRecording', { get: function () { return this.state === 'recording'; } });

  // ---- calibration -------------------------------------------------------------------
  /**
   * Loopback latency calibration. Route the output back into the input (a cable
   * from the interface's output to its input, or headphone/speaker -> mic in a
   * quiet room), then call. Plays N deterministic noise bursts at known context
   * frames, records them, and locates each by normalised cross-correlation.
   * The result is the round-trip delay (output latency + input latency + any
   * software buffering), in frames/ms, stored per device and applied when reliable.
   * @param {{clicks?:number, spacing?:number, level?:number, apply?:boolean, clickDestination?:AudioNode, minNcc?:number, maxSpreadMs?:number}} [o]
   */
  Recorder.prototype.calibrate = function (o) {
    var self = this;
    o = o || {};
    if (this.state !== 'open') return Promise.reject(SparkRecorderError('bad-state', 'calibrate() needs state "open"'));
    return this._ensureRunning().then(function () {
      var ctx = self.ctx, sr = ctx.sampleRate;
      var clicks = Math.max(3, o.clicks | 0 || 6);
      var spacing = o.spacing > 0.15 ? o.spacing : 0.5;
      var level = Math.min(o.level === undefined ? 0.5 : o.level, 0.9);
      var template = makeCalibrationTemplate(sr, level);
      var capStart = Math.ceil((ctx.currentTime + 0.25) * sr);
      var lead = Math.round(0.35 * sr);
      var capEnd = capStart + lead + Math.round((clicks * spacing + 0.7) * sr);
      var clickFrames = [];
      for (var i = 0; i < clicks; i++) clickFrames.push(capStart + lead + Math.round(i * spacing * sr));
      return self._arm({ startFrame: capStart, endFrame: capEnd, internal: true }).then(function (s) {
        var buf = ctx.createBuffer(1, template.length, sr);
        buf.copyToChannel(template, 0, 0);
        var dest = o.clickDestination || ctx.destination;
        clickFrames.forEach(function (f) {
          var src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(dest);
          src.start(f / sr);
          src.onended = function () { try { src.disconnect(); } catch (e) { /* noop */ } };
        });
        return s.done;
      }).then(function (r) {
        var data = concat(r.chunks, r.channels, r.frames);
        var sig = data[0];
        if (data.length > 1) { sig = new Float32Array(data[0].length); for (var j = 0; j < sig.length; j++) sig[j] = (data[0][j] + data[1][j]) * 0.5; }
        var a = analyzeLoopback(sig, r.firstFrame, clickFrames, template, sr, { minNcc: o.minNcc });
        var maxSpreadMs = o.maxSpreadMs === undefined ? 2 : o.maxSpreadMs;
        var validN = a.valid.length;
        var result = {
          ok: validN >= 3, reliable: false, applied: false, reason: '',
          sampleRate: sr, clicks: clicks, validClicks: validN,
          frames: a.medianFrames, seconds: a.medianFrames === null ? null : a.medianFrames / sr, ms: a.medianFrames === null ? null : (a.medianFrames / sr) * 1000,
          spreadMs: a.spreadFrames === null ? null : (a.spreadFrames / sr) * 1000,
          perClick: a.perClick, measuredAt: new Date().toISOString(), deviceKey: self._offsetKey(),
          captureFrames: r.frames, discontinuities: r.discontinuities
        };
        if (validN < 3) result.reason = 'fewer than 3 clicks detected — check the loopback connection / level';
        else if (result.spreadMs > maxSpreadMs) result.reason = 'measurements vary by ' + result.spreadMs.toFixed(2) + ' ms (> ' + maxSpreadMs + ' ms) — unstable path, not applied';
        else result.reliable = true;
        if (result.reliable && o.apply !== false) {
          var e = self._memEntry();
          self._saveEntry({
            source: 'calibrated', manualMs: e.manualMs,
            calibrated: { seconds: result.seconds, ms: result.ms, frames: result.frames, sampleRate: sr, spreadMs: result.spreadMs, validClicks: validN, measuredAt: result.measuredAt, method: 'loopback-ncc' }
          });
          result.applied = true;
        }
        self.emit('calibrated', result);
        return result;
      });
    });
  };

  // ------------------------------------------------------------------ public API
  var api = {
    version: VERSION,
    /** True when AudioWorklet is present (mic additionally needs a secure context). */
    isSupported: function () {
      var AC = root.AudioContext || root.webkitAudioContext;
      return !!(AC && root.AudioWorkletNode && AC.prototype && 'audioWorklet' in AC.prototype);
    },
    /**
     * Create a recorder on an existing AudioContext.
     * @param {AudioContext} ctx
     * @param {Object} [opts] {workletUrl, channels, monoSource, clock, clickGain, maxSeconds, meterFrames, storage, force}
     * @returns {Promise<Recorder>}
     */
    init: function (ctx, opts) {
      opts = opts || {};
      if (!E.enabled && !opts.force) {
        return Promise.reject(SparkRecorderError('disabled', 'Spark Engine v1 is off (set localStorage["spark.engine.v1"]="1" or SparkEngineV1.enabled=true); keep using the legacy recorder.'));
      }
      if (!ctx || typeof ctx.createGain !== 'function') return Promise.reject(SparkRecorderError('bad-context', 'init(ctx): an AudioContext is required'));
      if (ctx.constructor && ctx.constructor.name === 'OfflineAudioContext') return Promise.reject(SparkRecorderError('bad-context', 'recording needs a real-time AudioContext'));
      var url = opts.workletUrl || (SCRIPT_URL ? new root.URL('spark-recorder-worklet.js', SCRIPT_URL).href : 'spark-recorder-worklet.js');
      return loadWorklet(ctx, url).then(function () {
        var rec = new Recorder(ctx, opts);
        rec._build();
        return new Promise(function (resolve, reject) {
          var timer = setTimeout(function () { reject(SparkRecorderError('worklet-unresponsive', 'recorder worklet did not report ready (is the AudioContext running?)')); }, 4000);
          var orig = rec._node.port.onmessage;
          rec._node.port.onmessage = function (ev) {
            if (ev.data && ev.data.type === 'ready') { clearTimeout(timer); rec._node.port.onmessage = orig; resolve(rec); return; }
            orig(ev);
          };
          if (ctx.state !== 'running') { Promise.resolve(ctx.resume()).catch(function () { /* surfaced by timeout */ }); }
        });
      });
    },
    encodeWav: encodeWav,
    encodeWavBuffer: encodeWavBuffer,
    _internals: { analyzeLoopback: analyzeLoopback, findZeroRuns: findZeroRuns, makeCalibrationTemplate: makeCalibrationTemplate, Take: Take }
  };

  E.recorder = api;
  E.modules = E.modules || {};
  E.modules.recorder = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
