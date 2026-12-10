/*!
 * GALA♾️ Spark Engine v1 — spark-clock.js  (module 2: transport clock)
 *
 * Sample-accurate transport for Spark Digital Audio Workspace.
 *  - Tick source off the main thread (Dedicated Worker, optional AudioWorklet),
 *    main-thread setInterval kept only as a last-resort fallback.
 *  - Adaptive lookahead: grows instantly when tick delivery gaps grow, decays slowly.
 *  - Tempo map (piecewise-constant tempo changes at beat positions), time signature,
 *    16th-note grid helpers, swing (MPC-style 50–75 %).
 *  - Integer-sample-frame anchors: every loop pass has an identical length in frames,
 *    loop wrap and stop land on exact frames.
 *  - Half-open beat windows [start, end): an event is emitted exactly once — never
 *    double-scheduled, never dropped — including across loop boundaries and stops.
 *  - Same scheduling core drives live playback and offline render (clock.collect()).
 *
 * Units: "beats" are quarter notes. Times are AudioContext seconds.
 * Gate: SparkEngineV1.enabled === true, or localStorage['spark.engine.v1'] === '1'.
 *       createClock() returns null while the gate is closed unless opts.force === true.
 *
 * Additive file. Does not touch or patch anything in spark.html.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) {
    var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
    if (typeof NS.isEnabled !== 'function') NS.isEnabled = api.isEnabled;
    NS.createClock = api.createClock;
    NS.clockMath = api.math;
    NS.versions = NS.versions || {};
    NS.versions.clock = api.VERSION;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var PPQ = 960;                 // ticks per quarter note for BBT read-outs
  var GRID = 0.25;               // 16th note, in beats (quarter notes)
  var EPS = 1e-9;
  var MIN_BPM = 20;
  var MAX_BPM = 999;
  var MIN_LOOP_BEATS = 0.0625;   // a 64th note
  var HISTORY_SEGMENTS = 32;

  // Reuses SparkEngineV1.enabled as-is (the recorder/mixer may define it as a
  // localStorage-backed getter); this module never redefines `enabled`.
  function isEnabled() {
    var NS = root && root.SparkEngineV1;
    if (NS && NS.enabled) return true;
    try {
      return !!(root && root.localStorage && root.localStorage.getItem('spark.engine.v1') === '1');
    } catch (e) {
      return false;
    }
  }

  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function num(x, dflt) { x = Number(x); return isFinite(x) ? x : dflt; }

  /* ------------------------------------------------------------------ *
   * Tempo map: immutable, piecewise-constant tempo.                     *
   * ------------------------------------------------------------------ */
  function TempoMap(points) {
    var pts = [];
    (points || []).forEach(function (p) {
      var beat = num(p && p.beat, NaN);
      var bpm = num(p && p.bpm, NaN);
      if (!isFinite(beat) || !isFinite(bpm)) throw new RangeError('TempoMap: point needs numeric beat and bpm');
      if (beat < 0) throw new RangeError('TempoMap: beat must be >= 0');
      if (bpm < MIN_BPM || bpm > MAX_BPM) throw new RangeError('TempoMap: bpm out of range ' + MIN_BPM + '–' + MAX_BPM);
      pts.push({ beat: beat, bpm: bpm });
    });
    if (!pts.length) pts.push({ beat: 0, bpm: 120 });
    pts.sort(function (a, b) { return a.beat - b.beat; });
    var dedup = [];
    pts.forEach(function (p) {
      var last = dedup[dedup.length - 1];
      if (last && Math.abs(last.beat - p.beat) < EPS) dedup[dedup.length - 1] = p; // later wins
      else dedup.push(p);
    });
    if (dedup[0].beat > 0) dedup.unshift({ beat: 0, bpm: dedup[0].bpm });
    var sec = 0;
    for (var i = 0; i < dedup.length; i++) {
      if (i > 0) sec += (dedup[i].beat - dedup[i - 1].beat) * 60 / dedup[i - 1].bpm;
      dedup[i].sec = sec;
    }
    this.points = dedup;
    if (Object.freeze) { dedup.forEach(Object.freeze); Object.freeze(dedup); Object.freeze(this); }
  }
  TempoMap.prototype._idxByBeat = function (beat) {
    var p = this.points, lo = 0, hi = p.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (p[mid].beat <= beat) lo = mid; else hi = mid - 1; }
    return lo;
  };
  TempoMap.prototype._idxBySec = function (s) {
    var p = this.points, lo = 0, hi = p.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (p[mid].sec <= s) lo = mid; else hi = mid - 1; }
    return lo;
  };
  /** Seconds from beat 0 to `beat` (negative beats extrapolate the first tempo). */
  TempoMap.prototype.secondsAt = function (beat) {
    var p = this.points[this._idxByBeat(beat)];
    return p.sec + (beat - p.beat) * 60 / p.bpm;
  };
  /** Inverse of secondsAt. */
  TempoMap.prototype.beatAt = function (s) {
    var p = this.points[this._idxBySec(s)];
    return p.beat + (s - p.sec) * p.bpm / 60;
  };
  TempoMap.prototype.bpmAt = function (beat) { return this.points[this._idxByBeat(beat)].bpm; };
  TempoMap.prototype.withChange = function (beat, bpm) {
    var pts = this.points.filter(function (p) { return Math.abs(p.beat - beat) >= EPS; });
    pts.push({ beat: beat, bpm: bpm });
    return new TempoMap(pts);
  };
  /** Keep points strictly before `beat`, then constant `bpm` from `beat` on. */
  TempoMap.prototype.withTempoFrom = function (beat, bpm) {
    var pts = this.points.filter(function (p) { return p.beat < beat - EPS; });
    pts.push({ beat: Math.max(0, beat), bpm: bpm });
    return new TempoMap(pts);
  };
  TempoMap.prototype.toJSON = function () {
    return this.points.map(function (p) { return { beat: p.beat, bpm: p.bpm }; });
  };
  TempoMap.constant = function (bpm) { return new TempoMap([{ beat: 0, bpm: bpm }]); };

  /* ------------------------------------------------------------------ *
   * Meter, grid, swing — pure helpers.                                  *
   * ------------------------------------------------------------------ */
  function makeMeter(numerator, denominator) {
    var n = Math.round(num(numerator, 4));
    var d = Math.round(num(denominator, 4));
    if (n < 1 || n > 64) throw new RangeError('meter numerator must be 1–64');
    if ([1, 2, 4, 8, 16].indexOf(d) < 0) throw new RangeError('meter denominator must be 1, 2, 4, 8 or 16');
    var unit = 4 / d;
    return Object.freeze ? Object.freeze({ num: n, den: d, unit: unit, beatsPerBar: n * unit })
      : { num: n, den: d, unit: unit, beatsPerBar: n * unit };
  }

  function isMultiple(x, m) { var r = x / m; return Math.abs(r - Math.round(r)) < 1e-7; }

  /** Bar/beat/16th/tick read-out (0-based fields + 1-based display string). */
  function bbt(beat, meter) {
    meter = meter || makeMeter(4, 4);
    var bpb = meter.beatsPerBar;
    var bar = Math.floor(beat / bpb + EPS);
    var inBar = beat - bar * bpb;
    var b = Math.floor(inBar / meter.unit + EPS);
    var inBeat = inBar - b * meter.unit;
    var six = Math.floor(inBeat / GRID + EPS);
    var tick = Math.round((inBeat - six * GRID) * PPQ);
    return { bar: bar, beat: b, sixteenth: six, tick: tick,
      text: (bar + 1) + '.' + (b + 1) + '.' + (six + 1) + (tick ? '.' + tick : '') };
  }
  function stepToBeat(step) { return step * GRID; }
  function beatToStep(beat) { return Math.round(beat / GRID * 1e6) / 1e6; }
  function barToBeat(bar, meter) { return bar * (meter || makeMeter(4, 4)).beatsPerBar; }
  /** Quantize `beat` to `grid` beats; strength 0..1; mode 'round'|'floor'|'ceil'. */
  function quantize(beat, grid, strength, mode) {
    grid = num(grid, GRID); if (!(grid > 0)) return beat;
    strength = clamp(num(strength, 1), 0, 1);
    var f = mode === 'floor' ? Math.floor : (mode === 'ceil' ? Math.ceil : Math.round);
    var target = f(beat / grid + (mode === 'floor' ? EPS : (mode === 'ceil' ? -EPS : 0))) * grid;
    return beat + (target - beat) * strength;
  }
  /**
   * Swing warp. `swing` is the MPC-style percentage 50 (straight) … 75;
   * 66.7 ≈ triplet feel. `swingGrid` = 0.25 (16ths) or 0.5 (8ths).
   * Each pair of grid cells is warped piecewise-linearly so the off-beat cell
   * starts at `swing %` of the pair. Pair boundaries are fixed points, so the
   * warp is monotonic and never moves an event across a pair boundary.
   */
  function swingWarp(beat, swing, swingGrid) {
    var r = clamp(num(swing, 50), 50, 75) / 100;
    if (Math.abs(r - 0.5) < 1e-12) return beat;
    var pair = 2 * (swingGrid === 0.5 ? 0.5 : GRID);
    var base = Math.floor(beat / pair + EPS) * pair;
    var p = (beat - base) / pair;
    if (p < 0) p = 0;
    var w = p < 0.5 ? p * (r / 0.5) : r + (p - 0.5) * ((1 - r) / 0.5);
    return base + w * pair;
  }

  /* ------------------------------------------------------------------ *
   * TransportCore — pure scheduling state machine (no AudioContext).    *
   * Used by the live clock and by collect() for offline render.         *
   * ------------------------------------------------------------------ */
  function TransportCore(cfg) {
    cfg = cfg || {};
    this.sampleRate = num(cfg.sampleRate, 48000);
    this.tempo = cfg.tempo instanceof TempoMap ? cfg.tempo : TempoMap.constant(num(cfg.bpm, 120));
    this.meter = cfg.meter || makeMeter(4, 4);
    this.swing = clamp(num(cfg.swing, 50), 50, 75);
    this.swingGrid = cfg.swingGrid === 0.5 ? 0.5 : GRID;
    this.snapToSample = cfg.snapToSample !== false;
    this.loop = { enabled: false, start: 0, end: 0 };
    if (cfg.loop) this.setLoop(cfg.loop.start, cfg.loop.end);
    this.endBeat = cfg.endBeat == null ? null : num(cfg.endBeat, null);
    this.running = false;
    this.finished = false;
    this.segments = [];
    this.cursorBeat = 0;
    this.cursorFrame = 0;
    this.stopFrame = null;
    this.pass = 0;
  }
  TransportCore.prototype.setLoop = function (start, end) {
    if (start == null || end == null) { this.loop = { enabled: false, start: 0, end: 0 }; return; }
    start = num(start, NaN); end = num(end, NaN);
    if (!isFinite(start) || !isFinite(end) || start < 0) throw new RangeError('setLoop: start/end must be finite, start >= 0');
    if (end - start < MIN_LOOP_BEATS) throw new RangeError('setLoop: loop must be at least ' + MIN_LOOP_BEATS + ' beats');
    this.loop = { enabled: true, start: start, end: end };
  };
  TransportCore.prototype._seg = function () { return this.segments[this.segments.length - 1]; };
  TransportCore.prototype._pushSeg = function (frame, beat) {
    var prev = this._seg();
    if (prev) prev.endFrame = frame;
    this.segments.push({ frame: frame, beat: beat, map: this.tempo, pass: this.pass, endFrame: Infinity });
    if (this.segments.length > HISTORY_SEGMENTS) this.segments.splice(0, this.segments.length - HISTORY_SEGMENTS);
  };
  /** Exact (fractional) frame offset of `beat` within a segment. */
  TransportCore.prototype._rawFrame = function (seg, beat) {
    return seg.frame + (seg.map.secondsAt(beat) - seg.map.secondsAt(seg.beat)) * this.sampleRate;
  };
  TransportCore.prototype._frame = function (seg, beat) {
    var f = this._rawFrame(seg, beat);
    return this.snapToSample ? Math.round(f) : f;
  };
  TransportCore.prototype._beatInSeg = function (seg, frame) {
    return seg.map.beatAt(seg.map.secondsAt(seg.beat) + (frame - seg.frame) / this.sampleRate);
  };
  /** Frame of `beat` on the current scheduling segment (linear, no loop folding). */
  TransportCore.prototype.frameOfBeat = function (beat) {
    var s = this._seg();
    return s ? this._frame(s, beat) : this.tempo.secondsAt(beat) * this.sampleRate;
  };
  /** Segment (pass/seek/tempo span) that contains `frame`. */
  TransportCore.prototype.segmentAt = function (frame) {
    var segs = this.segments;
    for (var i = segs.length - 1; i >= 0; i--) if (segs[i].frame <= frame) return segs[i];
    return segs[0] || null;
  };
  TransportCore.prototype.beatAtFrame = function (frame) {
    var s = this.segmentAt(frame);
    return s ? this._beatInSeg(s, frame) : this.tempo.beatAt(frame / this.sampleRate);
  };
  TransportCore.prototype.start = function (frame, beat) {
    this.segments = [];
    this.pass = 0;
    this.finished = false;
    this.stopFrame = null;
    this.running = true;
    var f = this.snapToSample ? Math.round(frame) : frame;
    this._pushSeg(f, beat);
    this.cursorBeat = beat;
    this.cursorFrame = f;
  };
  /** Split the current segment at the cursor (call before changing tempo or seeking). */
  TransportCore.prototype.reanchor = function (newBeat) {
    if (!this.running) return;
    this._pushSeg(this.cursorFrame, newBeat == null ? this.cursorBeat : newBeat);
    if (newBeat != null) this.cursorBeat = newBeat;
  };
  TransportCore.prototype.requestStop = function (frame) {
    var f = this.snapToSample ? Math.round(frame) : frame;
    if (this.stopFrame == null || f < this.stopFrame) this.stopFrame = f;
    if (this.cursorFrame >= this.stopFrame) { this.finished = true; this.running = false; }
  };
  /** Loop length in frames on the current segment's tempo map (identical every pass). */
  TransportCore.prototype.loopFrames = function () {
    if (!this.loop.enabled) return 0;
    var s = this._seg(); var m = s ? s.map : this.tempo;
    var f = (m.secondsAt(this.loop.end) - m.secondsAt(this.loop.start)) * this.sampleRate;
    return this.snapToSample ? Math.round(f) : f;
  };

  /**
   * Advance the scheduling cursor to `horizonFrame`. Returns windows:
   * [{startTime,endTime,startFrame,endFrame,startBeat,endBeat,pass,events,wrap,end}]
   * `nowFrame` (optional) marks events with frame < nowFrame as late.
   */
  TransportCore.prototype.advance = function (horizonFrame, nowFrame) {
    var out = [];
    if (!this.running) return out;
    var sr = this.sampleRate;
    var limit = horizonFrame;
    if (this.stopFrame != null && this.stopFrame < limit) limit = this.stopFrame;
    var guard = 0;
    while (this.cursorFrame < limit) {
      if (++guard > 1000000) throw new Error('TransportCore.advance: runaway loop');
      var seg = this._seg();
      var a = this.cursorBeat;
      var b = this._beatInSeg(seg, limit);
      var wrap = false, ending = false;
      if (this.loop.enabled && a < this.loop.end - EPS && b >= this.loop.end - EPS) { b = this.loop.end; wrap = true; }
      else if (this.endBeat != null && a < this.endBeat - EPS && b >= this.endBeat - EPS) { b = this.endBeat; ending = true; }
      if (!(b > a) && !wrap && !ending) break;
      var startFrame = this.cursorFrame;
      var endFrame = (wrap || ending) ? this._frame(seg, b) : limit;
      var w = {
        startTime: startFrame / sr, endTime: endFrame / sr,
        startFrame: startFrame, endFrame: endFrame,
        startBeat: a, endBeat: b, pass: this.pass,
        wrap: wrap, end: ending, events: null
      };
      // Swung events may land after a mid-pass window end (fine: still in the future), but never
      // past a loop wrap or song end, where the next pass / silence begins.
      w.events = this._gridEvents(seg, a, b, (wrap || ending) ? endFrame : Infinity, nowFrame);
      out.push(w);
      if (wrap) {
        this.pass += 1;
        this._pushSeg(endFrame, this.loop.start);
        this.cursorBeat = this.loop.start;
        this.cursorFrame = endFrame;
      } else if (ending) {
        this.cursorBeat = b;
        this.cursorFrame = endFrame;
        this.requestStop(endFrame);
        break;
      } else {
        this.cursorBeat = b;
        this.cursorFrame = limit;
      }
    }
    if (this.stopFrame != null && this.cursorFrame >= this.stopFrame) { this.finished = true; this.running = false; }
    return out;
  };
  TransportCore.prototype._gridEvents = function (seg, a, b, clampFrame, nowFrame) {
    var evs = [];
    var k0 = Math.ceil(a / GRID - 1e-9) + 0, k1 = Math.ceil(b / GRID - 1e-9);
    var sr = this.sampleRate, meter = this.meter;
    for (var k = k0; k < k1; k++) {
      var beat = k * GRID;
      var sw = this.swing !== 50 ? swingWarp(beat, this.swing, this.swingGrid) : beat;
      var frame = this._frame(seg, sw);
      if (sw !== beat && frame >= clampFrame) frame = clampFrame - 1;
      if (this.stopFrame != null && frame >= this.stopFrame) continue;
      var e = {
        step: k, beat: beat, frame: frame, time: frame / sr, pass: this.pass,
        isBeat: isMultiple(beat, meter.unit), isDownbeat: isMultiple(beat, meter.beatsPerBar),
        late: nowFrame != null && frame < nowFrame, lateBy: 0
      };
      if (e.late) e.lateBy = (nowFrame - frame) / sr;
      evs.push(e);
    }
    return evs;
  };
  /** Map an arbitrary beat inside a window to AudioContext time (with swing if asked). */
  TransportCore.prototype.windowTime = function (w, beat, applySwing) {
    var seg = this.segmentAt(w.startFrame);
    var b = applySwing && this.swing !== 50 ? swingWarp(beat, this.swing, this.swingGrid) : beat;
    return this._frame(seg, b) / this.sampleRate;
  };

  /* ------------------------------------------------------------------ *
   * Tick sources                                                        *
   * ------------------------------------------------------------------ */
  // Equivalent of spark-clock-worker.js, used only when the file URL cannot be loaded.
  var INLINE_WORKER_SRC = [
    "'use strict';",
    'var interval=25,running=false,timer=null,seq=0,nextDue=0,lastTick=0;',
    'function ci(ms){ms=Number(ms);if(!isFinite(ms))return 25;return Math.max(4,Math.min(100,ms));}',
    'function loop(){if(!running)return;var now=performance.now();var gap=lastTick?now-lastTick:0;lastTick=now;seq+=1;',
    "postMessage({type:'tick',seq:seq,t:now,gap:gap});nextDue+=interval;if(nextDue<now)nextDue=now+interval;",
    'timer=setTimeout(loop,Math.max(0,nextDue-performance.now()));}',
    "onmessage=function(e){var m=(e&&e.data)||{};if(m.type==='start'){interval=ci(m.interval);if(!running){running=true;lastTick=0;nextDue=performance.now();loop();}}",
    "else if(m.type==='interval'){interval=ci(m.interval);}else if(m.type==='stop'){running=false;if(timer!==null)clearTimeout(timer);timer=null;}",
    "else if(m.type==='ping'){postMessage({type:'pong',id:m.id,t:performance.now()});}};"
  ].join('\n');

  var SCRIPT_BASE = (function () {
    try {
      var cs = root && root.document && root.document.currentScript;
      if (cs && cs.src) return cs.src.replace(/[^/]*$/, '');
    } catch (e) { /* ignore */ }
    return '';
  })();

  function WorkerSource(onTick, url, onFail) {
    this.kind = 'worker';
    this.onTick = onTick;
    this.worker = null;
    this.interval = 25;
    var self = this;
    function wire(w) {
      w.onmessage = function (e) { var m = e.data; if (m && m.type === 'tick') self.onTick(m); };
      return w;
    }
    this.running = false;
    try {
      if (!url) throw new Error('no worker url');
      this.worker = wire(new root.Worker(url));
      this.worker.onerror = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        self._fallbackInline(onFail);
      };
    } catch (e) {
      this._fallbackInline(onFail);
    }
  }
  WorkerSource.prototype._fallbackInline = function (onFail) {
    var running = this.running;
    if (this.worker) { try { this.worker.terminate(); } catch (e) { /* ignore */ } }
    this.worker = null;
    try {
      var blob = new root.Blob([INLINE_WORKER_SRC], { type: 'text/javascript' });
      var w = new root.Worker(root.URL.createObjectURL(blob));
      var self = this;
      w.onmessage = function (e) { var m = e.data; if (m && m.type === 'tick') self.onTick(m); };
      w.onerror = function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); if (onFail) onFail('inline worker failed'); };
      this.worker = w;
      this.kind = 'worker-inline';
      if (running) w.postMessage({ type: 'start', interval: this.interval });
    } catch (e) {
      if (onFail) onFail(String(e && e.message || e));
    }
  };
  WorkerSource.prototype.start = function (intervalMs) {
    this.interval = intervalMs; this.running = true;
    if (this.worker) this.worker.postMessage({ type: 'start', interval: intervalMs });
  };
  WorkerSource.prototype.stop = function () {
    this.running = false;
    if (this.worker) this.worker.postMessage({ type: 'stop' });
  };
  WorkerSource.prototype.destroy = function () {
    this.stop();
    if (this.worker) { try { this.worker.terminate(); } catch (e) { /* ignore */ } }
    this.worker = null;
  };

  function TimeoutSource(onTick) {
    this.kind = 'timeout';
    this.onTick = onTick;
    this.timer = null;
    this.last = 0;
    this.seq = 0;
  }
  TimeoutSource.prototype.start = function (intervalMs) {
    if (this.timer) return;
    var self = this;
    this.last = 0;
    this.timer = root.setInterval(function () {
      var now = root.performance.now();
      var gap = self.last ? now - self.last : 0; self.last = now; self.seq += 1;
      self.onTick({ type: 'tick', seq: self.seq, t: now, gap: gap });
    }, intervalMs);
  };
  TimeoutSource.prototype.stop = function () { if (this.timer) root.clearInterval(this.timer); this.timer = null; };
  TimeoutSource.prototype.destroy = function () { this.stop(); };

  function WorkletSource(ctx, node, onTick, intervalMs) {
    this.kind = 'worklet';
    this.node = node;
    this.onTick = onTick;
    this.running = false;
    this.lastFrame = 0;
    var self = this;
    var sink = ctx.createGain();
    sink.gain.value = 0;
    node.connect(sink); sink.connect(ctx.destination); // keep the node pulled by the graph
    this.sink = sink;
    node.port.postMessage({ type: 'quanta', quanta: Math.max(1, Math.round(intervalMs / 1000 * ctx.sampleRate / 128)) });
    node.port.onmessage = function (e) {
      var m = e.data;
      if (!self.running || !m || m.type !== 'tick') return;
      var gap = self.lastFrame ? (m.frame - self.lastFrame) / ctx.sampleRate * 1000 : 0;
      self.lastFrame = m.frame;
      self.onTick({ type: 'tick', seq: m.seq, t: m.time * 1000, gap: gap, frame: m.frame });
    };
  }
  WorkletSource.prototype.start = function () { this.running = true; this.lastFrame = 0; };
  WorkletSource.prototype.stop = function () { this.running = false; };
  WorkletSource.prototype.destroy = function () {
    this.running = false;
    try { this.node.port.postMessage({ type: 'stop' }); this.node.disconnect(); this.sink.disconnect(); } catch (e) { /* ignore */ }
  };

  /* ------------------------------------------------------------------ *
   * Stats helpers                                                       *
   * ------------------------------------------------------------------ */
  function summarize(arr) {
    if (!arr || !arr.length) return { n: 0, min: null, median: null, p95: null, p99: null, max: null };
    var v = arr.slice().sort(function (x, y) { return x - y; });
    function q(p) { return v[Math.min(v.length - 1, Math.floor(p * v.length))]; }
    return { n: v.length, min: v[0], median: q(0.5), p95: q(0.95), p99: q(0.99), max: v[v.length - 1] };
  }

  /* ------------------------------------------------------------------ *
   * createClock(ctx, opts)                                              *
   * ------------------------------------------------------------------ */
  function createClock(ctx, opts) {
    opts = opts || {};
    if (!opts.force && !isEnabled()) return null;
    if (!ctx || typeof ctx.currentTime !== 'number' || !ctx.sampleRate) throw new TypeError('createClock: needs an AudioContext (or {currentTime, sampleRate})');

    var la = opts.lookahead || {};
    // Profiles: 'live' (default) keeps edits/mutes responsive; 'playback' starts with a
    // deeper buffer so a first, never-seen main-thread stall of ~200 ms is absorbed.
    var prof = opts.profile === 'playback' ? { min: 0.25, max: 1.0 } : { min: 0.12, max: 0.5 };
    var cfg = {
      interval: clamp(num(opts.interval, 25), 4, 100),       // tick period, ms
      minLookahead: clamp(num(la.min, prof.min), 0.02, 2),    // seconds
      maxLookahead: clamp(num(la.max, prof.max), 0.02, 4),
      adaptive: la.adaptive !== false,
      safety: num(la.safety, 0.02),                           // seconds added on top of observed gap
      decay: clamp(num(la.decay, 0.02), 0, 1),                // shrink rate per tick toward target
      gapWindow: Math.max(8, Math.round(num(la.window, 160))),// ticks remembered (~4 s at 25 ms)
      startDelay: num(opts.startDelay, 0.05),
      recordGaps: !!opts.recordGaps
    };
    if (cfg.maxLookahead < cfg.minLookahead) cfg.maxLookahead = cfg.minLookahead;

    var tempo = opts.tempoMap ? new TempoMap(opts.tempoMap) : TempoMap.constant(num(opts.bpm, 120));
    var meter = makeMeter(opts.meter ? opts.meter[0] : 4, opts.meter ? opts.meter[1] : 4);
    var core = new TransportCore({
      sampleRate: ctx.sampleRate, tempo: tempo, meter: meter,
      swing: opts.swing, swingGrid: opts.swingGrid, snapToSample: opts.snapToSample
    });
    if (opts.loop) core.setLoop(opts.loop[0], opts.loop[1]);
    if (opts.endBeat != null) core.endBeat = num(opts.endBeat, null);

    var listeners = { schedule: [], play: [], stop: [], loop: [], late: [], tempo: [], countin: [] };
    var owned = [];
    var pausedBeat = num(opts.position, 0);
    var cueTime = null;      // absolute ctx time the next play() will start at (stopped mapping anchor)
    var lookahead = cfg.minLookahead;
    var gaps = [];           // ring of recent main-thread tick gaps (ms)
    var lastTickPerf = 0;
    var source = null;
    var destroyed = false;
    var metronome = { enabled: !!opts.metronome, gain: clamp(num(opts.metronomeGain, 0.35), 0, 1), dest: opts.metronomeDestination || null };
    var stats = newStats();
    var log = opts.logger || (root && root.console) || { warn: function () {} };

    function newStats() {
      return { ticks: 0, windows: 0, events: 0, lateEvents: 0, maxLateMs: 0, minMarginMs: null, maxLookahead: 0,
        mainGaps: [], sourceGaps: [], listenerErrors: 0 };
    }
    function perfNow() { return root && root.performance ? root.performance.now() : Date.now(); }
    function emit(type, a, b, c, d) {
      var arr = listeners[type]; if (!arr) return;
      for (var i = 0; i < arr.length; i++) {
        try { arr[i](a, b, c, d); } catch (e) { stats.listenerErrors += 1; if (log && log.warn) log.warn('[SparkClock] ' + type + ' listener error', e); }
      }
    }
    function subscribe(type, cb) {
      if (typeof cb !== 'function') throw new TypeError('listener must be a function');
      listeners[type].push(cb);
      return function () { var i = listeners[type].indexOf(cb); if (i >= 0) listeners[type].splice(i, 1); };
    }

    /* ---- adaptive lookahead ---- */
    function observeGap(ms) {
      gaps.push(ms); if (gaps.length > cfg.gapWindow) gaps.shift();
      if (!cfg.adaptive) return;
      var mx = 0; for (var i = 0; i < gaps.length; i++) if (gaps[i] > mx) mx = gaps[i];
      var target = clamp(mx / 1000 * 1.25 + cfg.safety, cfg.minLookahead, cfg.maxLookahead);
      if (target > lookahead) lookahead = target;                       // grow immediately
      else lookahead = Math.max(target, lookahead - (lookahead - target) * cfg.decay); // shrink slowly
    }
    function onVisibility() {
      try { if (root.document.hidden && cfg.adaptive) lookahead = cfg.maxLookahead; } catch (e) { /* ignore */ }
    }

    /* ---- the tick ---- */
    function onTick(m) {
      if (destroyed || !core.running) return;
      var p = perfNow();
      if (lastTickPerf) {
        var g = p - lastTickPerf;
        observeGap(g);
        if (cfg.recordGaps) { stats.mainGaps.push(g); if (m && m.gap) stats.sourceGaps.push(m.gap); }
      }
      lastTickPerf = p;
      stats.ticks += 1;
      service();
    }
    function service() {
      var sr = ctx.sampleRate;
      var now = ctx.currentTime;
      var nowFrame = Math.floor(now * sr);
      var marginMs = (core.cursorFrame - nowFrame) / sr * 1000;
      if (stats.minMarginMs === null || marginMs < stats.minMarginMs) stats.minMarginMs = marginMs;
      if (lookahead > stats.maxLookahead) stats.maxLookahead = lookahead;
      var horizon = Math.ceil((now + lookahead) * sr);
      var windows = core.advance(horizon, nowFrame);
      for (var i = 0; i < windows.length; i++) dispatch(windows[i]);
      if (core.finished) finalizeStop(core.stopFrame / sr);
    }
    function dispatch(w) {
      stats.windows += 1;
      stats.events += w.events.length;
      var late = 0;
      for (var j = 0; j < w.events.length; j++) {
        var e = w.events[j];
        if (e.late) { late += 1; if (e.lateBy * 1000 > stats.maxLateMs) stats.maxLateMs = e.lateBy * 1000; }
      }
      if (late) { stats.lateEvents += late; emit('late', late, w); }
      var info = {
        startBeat: w.startBeat, endBeat: w.endBeat, pass: w.pass, wrap: w.wrap, end: w.end,
        startFrame: w.startFrame, endFrame: w.endFrame,
        /** ctx time of an arbitrary beat in [startBeat, endBeat) of this window */
        toTime: function (beat, swing) { return core.windowTime(w, beat, swing); },
        /** filter a user list (items with .beat or via key fn) to this window, half-open */
        select: function (list, key) { return selectInWindow(list, w.startBeat, w.endBeat, key); }
      };
      if (metronome.enabled) {
        for (var k = 0; k < w.events.length; k++) if (w.events[k].isBeat && !w.events[k].late) click(w.events[k].time, w.events[k].isDownbeat);
      }
      emit('schedule', w.startTime, w.endTime, w.events, info);
      if (w.wrap) emit('loop', w.endTime, w.pass + 1);
    }

    /* ---- metronome ---- */
    function click(t, accent) {
      if (typeof ctx.createOscillator !== 'function') return;
      if (metronome.voice) { /* SND-PRO-1: an optional click voice (original synthesis), same audio-clock time t */
        try { var vn = metronome.voice(ctx, t, !!accent, metronome.gain, metronome.dest || ctx.destination) || []; for (var vi = 0; vi < vn.length; vi++) api.own(vn[vi], t); return; } catch (e) { /* fall back to the classic click */ }
      }
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = accent ? 1760 : 1320;
      var peak = metronome.gain * (accent ? 1 : 0.6);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      o.connect(g); g.connect(metronome.dest || ctx.destination);
      o.start(t); o.stop(t + 0.035);
      api.own(o, t);
    }

    /* ---- node ownership (so stop() can cancel what was already scheduled) ---- */
    function pruneOwned() {
      var now = ctx.currentTime;
      if (owned.length > 512) owned = owned.filter(function (r) { return !r.ended && (r.stopAt == null || r.stopAt > now); });
    }

    function startSource() {
      if (opts.source === 'manual') return;
      if (!source) source = makeSource();
      if (source) source.start(cfg.interval);
    }
    function makeSource() {
      var want = opts.source || 'auto';
      if (want === 'timeout' || !(root && root.Worker)) {
        if (want !== 'timeout' && want !== 'manual') log.warn && log.warn('[SparkClock] Worker unavailable, using main-thread timer');
        return want === 'manual' ? null : new TimeoutSource(onTick);
      }
      var url = opts.workerUrl || (SCRIPT_BASE ? SCRIPT_BASE + 'spark-clock-worker.js' : null);
      return new WorkerSource(onTick, url, function (why) {
        log.warn && log.warn('[SparkClock] worker failed (' + why + '), using main-thread timer');
        var wasRunning = source && source.running;
        source = new TimeoutSource(onTick);
        if (wasRunning || core.running) source.start(cfg.interval);
      });
    }

    function ensureCue() {
      if (cueTime == null || cueTime < ctx.currentTime) cueTime = ctx.currentTime + cfg.startDelay;
      return cueTime;
    }
    function finalizeStop(stopTime) {
      var wasRunning = core.running || core.finished;
      core.running = false;
      pausedBeat = foldBeat(core.beatAtFrame(Math.round(stopTime * ctx.sampleRate)));
      if (source && source.stop) source.stop();
      lastTickPerf = 0;
      if (wasRunning) {
        core.finished = false;
        emit('stop', stopTime, pausedBeat);
      }
    }
    function foldBeat(b) {
      var L = core.loop;
      if (L.enabled && b >= L.end) b = L.start + ((b - L.start) % (L.end - L.start));
      return b;
    }
    function loopSeconds() {
      return core.loop.enabled ? core.loopFrames() / ctx.sampleRate : 0;
    }

    var ready;
    var api = {
      VERSION: VERSION,
      get sourceKind() { return source ? source.kind : (opts.source === 'manual' ? 'manual' : 'none'); },
      get ready() { return ready; },
      get sampleRate() { return ctx.sampleRate; },

      /** AudioContext time, seconds. */
      now: function () { return ctx.currentTime; },
      /** AudioContext time minus output latency (what the listener hears now). */
      audibleTime: function () { return ctx.currentTime - (num(ctx.outputLatency, 0) || num(ctx.baseLatency, 0)); },

      get playing() { return core.running; },
      get bpm() { return core.tempo.bpmAt(this.position); },
      set bpm(v) { this.setTempo(v); },
      get meter() { return { num: core.meter.num, den: core.meter.den, beatsPerBar: core.meter.beatsPerBar }; },
      get swing() { return core.swing; },
      get loop() { return core.loop.enabled ? { start: core.loop.start, end: core.loop.end } : null; },
      get lookahead() { return lookahead; },
      get tempoMap() { return core.tempo.toJSON(); },

      /** Transport position (beats) at ctx.currentTime, loop-folded. Setting it seeks. */
      get position() { return this.positionAt(ctx.currentTime); },
      set position(beat) { this.seek(beat); },
      positionAt: function (t) {
        if (!core.running) return pausedBeat;
        return foldBeat(core.beatAtFrame(t * ctx.sampleRate));
      },
      /** Position compensated for output latency — use for playhead UI. */
      get audiblePosition() { return this.positionAt(this.audibleTime()); },

      /**
       * ctx time of `beats`. Playing: next occurrence at/after now on the audible
       * segment (adds one loop length if the beat already passed this pass).
       * Stopped: relative to the cued start (see cue()): the absolute ctx time the
       * next play() will put `position` at. The cue is created lazily (now + startDelay)
       * and stays fixed, so repeated calls agree until play()/cue() or the cue expires.
       */
      beatsToTime: function (beats) {
        var sr = ctx.sampleRate;
        if (!core.running) {
          return ensureCue() + (core.tempo.secondsAt(beats) - core.tempo.secondsAt(pausedBeat));
        }
        var seg = core.segmentAt(ctx.currentTime * sr);
        var t = core._rawFrame(seg, beats) / sr;
        if (core.loop.enabled && beats >= core.loop.start && beats < core.loop.end && t < ctx.currentTime - EPS) t += loopSeconds();
        return t;
      },
      /** Beats at ctx time `t` (inverse of beatsToTime; loop-folded while playing). */
      timeToBeats: function (t) {
        if (!core.running) return core.tempo.beatAt(core.tempo.secondsAt(pausedBeat) + (t - ensureCue()));
        return foldBeat(core.beatAtFrame(t * ctx.sampleRate));
      },

      /**
       * Start the transport. atTime: ctx time (default now + startDelay).
       * options.countInBars: metronome count-in before the transport starts.
       * Returns the ctx time at which `position` plays (after any count-in).
       */
      /** Fix the absolute ctx time the next play() (without atTime) will start at. Returns it. */
      cue: function (atTime) {
        var now = ctx.currentTime;
        cueTime = atTime == null ? now + cfg.startDelay : Math.max(num(atTime, now), now);
        return cueTime;
      },
      get cuedTime() { return core.running ? null : cueTime; },

      play: function (atTime, options) {
        if (destroyed) throw new Error('clock destroyed');
        if (core.running) return core.segments[0] ? core.segments[0].frame / ctx.sampleRate : ctx.currentTime;
        options = options || {};
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') { try { ctx.resume(); } catch (e) { /* ignore */ } }
        var now = ctx.currentTime;
        var bars = Math.max(0, Math.round(num(options.countInBars, 0)));
        var beatSec = 60 / core.tempo.bpmAt(pausedBeat) * core.meter.unit;
        var clicks = bars * core.meter.num;
        var pre = clicks * beatSec;
        var t0;
        if (atTime != null) t0 = Math.max(num(atTime, now), now);
        else if (cueTime != null && cueTime - pre > now + 0.005) t0 = cueTime - pre;  // honor the cue: transport starts at cueTime
        else t0 = now + cfg.startDelay;
        cueTime = null;
        if (bars) {
          var times = [];
          for (var i = 0; i < clicks; i++) {
            var ct = t0 + i * beatSec; times.push(ct);
            if (options.countInClick !== false) click(ct, i % core.meter.num === 0);
          }
          emit('countin', times, t0 + pre);
        }
        stats.minMarginMs = null;
        core.start((t0 + pre) * ctx.sampleRate, pausedBeat);
        lastTickPerf = 0;
        startSource();
        service();
        var startTime = core.segments[0].frame / ctx.sampleRate;
        emit('play', startTime, pausedBeat);
        return startTime;
      },
      /**
       * Stop at ctx time `atTime` (default now). Events at/after the stop frame are
       * never emitted; owned nodes that would start at/after it are cancelled.
       */
      stop: function (atTime) {
        if (!core.running) return;
        var now = ctx.currentTime;
        var t = atTime == null ? now : Math.max(num(atTime, now), now);
        core.requestStop(t * ctx.sampleRate);
        var st = core.stopFrame / ctx.sampleRate;
        for (var i = 0; i < owned.length; i++) {
          var r = owned[i];
          if (r.ended) continue;
          if (r.start >= st - 1e-6 || r.cutTail) { try { r.node.stop(st); r.stopAt = st; } catch (e) { /* already stopped */ } }
        }
        if (!core.running) finalizeStop(st);  // stop frame already reached (stop "now")
      },
      /** Move the transport. While playing, applies from the next unscheduled frame. */
      seek: function (beat) {
        beat = Math.max(0, num(beat, 0));
        if (core.running) core.reanchor(beat); else pausedBeat = beat;
      },
      setLoop: function (startBeat, endBeat) {
        if (startBeat == null || startBeat === false) core.setLoop(null, null);
        else core.setLoop(startBeat, endBeat);
      },
      clearLoop: function () { core.setLoop(null, null); },
      /** Song end: transport stops sample-accurately at this beat (ignored inside an active loop). */
      setEnd: function (beat) { core.endBeat = beat == null ? null : num(beat, null); },

      /** setTempo(bpm): constant tempo from the scheduling cursor on (keeps earlier map points while playing).
       *  setTempo(bpm, atBeat): add a tempo change at atBeat to the tempo map. */
      setTempo: function (bpm, atBeat) {
        bpm = num(bpm, NaN);
        if (!(bpm >= MIN_BPM && bpm <= MAX_BPM)) throw new RangeError('bpm out of range');
        var next;
        if (atBeat != null) next = core.tempo.withChange(Math.max(0, num(atBeat, 0)), bpm);
        else if (core.running) next = core.tempo.points.length === 1 ? TempoMap.constant(bpm) : core.tempo.withTempoFrom(core.cursorBeat, bpm);
        else next = TempoMap.constant(bpm);
        applyTempo(next);
      },
      setTempoMap: function (points) { applyTempo(new TempoMap(points)); },
      setMeter: function (numerator, denominator) { core.meter = makeMeter(numerator, denominator); },
      setSwing: function (percent, grid) { core.swing = clamp(num(percent, 50), 50, 75); if (grid != null) core.swingGrid = grid === 0.5 ? 0.5 : GRID; },
      /** SND-PRO-1: set (or clear with null) the click voice: fn(ctx, time, accent, gain, destination) -> [source nodes] */
      setClickVoice: function (fn) { metronome.voice = (typeof fn === 'function') ? fn : null; },
      setMetronome: function (on, gain, destination) {
        metronome.enabled = !!on;
        if (gain != null) metronome.gain = clamp(num(gain, 0.35), 0, 1);
        if (destination !== undefined) metronome.dest = destination;
      },

      /** Subscribe to schedule windows: cb(windowStart, windowEnd, events, info). Returns unsubscribe. */
      onSchedule: function (cb) { return subscribe('schedule', cb); },
      on: function (type, cb) {
        if (!listeners[type]) throw new Error('unknown clock event: ' + type);
        return subscribe(type, cb);
      },
      /** Register a scheduled source node so stop() can cancel it. Returns the node. */
      own: function (node, startTime, options) {
        if (!node || typeof node.stop !== 'function') return node;
        var rec = { node: node, start: num(startTime, ctx.currentTime), cutTail: !!(options && options.cutTail), ended: false, stopAt: null };
        try { node.addEventListener('ended', function () { rec.ended = true; }); } catch (e) { /* ignore */ }
        owned.push(rec);
        pruneOwned();
        return node;
      },

      /* ---- grid helpers ---- */
      stepToBeat: stepToBeat,
      beatToStep: beatToStep,
      barToBeat: function (bar) { return barToBeat(bar, core.meter); },
      bbt: function (beat) { return bbt(beat == null ? this.position : beat, core.meter); },
      quantize: quantize,
      swingBeat: function (beat) { return swingWarp(beat, core.swing, core.swingGrid); },
      /** Seconds per 16th at `beat` (default: current position). */
      stepDuration: function (beat) { return 15 / core.tempo.bpmAt(beat == null ? this.position : beat); },

      /**
       * Offline / export path through the same core: returns the windows that a
       * live run starting at `startTime` from `fromBeat` would emit up to `untilTime`
       * (both ctx/offline-context seconds). Honors loop, end, tempo map, swing.
       */
      collect: function (fromBeat, startTime, untilTime) {
        var c = new TransportCore({ sampleRate: ctx.sampleRate, tempo: core.tempo, meter: core.meter, swing: core.swing, swingGrid: core.swingGrid, snapToSample: core.snapToSample });
        c.loop = { enabled: core.loop.enabled, start: core.loop.start, end: core.loop.end };
        c.endBeat = core.endBeat;
        c.start(num(startTime, 0) * ctx.sampleRate, num(fromBeat, 0));
        return c.advance(Math.ceil(num(untilTime, 0) * ctx.sampleRate));
      },

      /** Manual tick (opts.source === 'manual', tests, or forcing an immediate top-up). */
      tick: function () { if (core.running) { stats.ticks += 1; service(); } },

      stats: function () {
        return {
          source: this.sourceKind, ticks: stats.ticks, windows: stats.windows, events: stats.events,
          lateEvents: stats.lateEvents, maxLateMs: stats.maxLateMs, minMarginMs: stats.minMarginMs,
          lookaheadMs: lookahead * 1000, maxLookaheadMs: stats.maxLookahead * 1000,
          mainGapMs: summarize(stats.mainGaps), sourceGapMs: summarize(stats.sourceGaps),
          listenerErrors: stats.listenerErrors
        };
      },
      rawGaps: function () { return { main: stats.mainGaps.slice(), source: stats.sourceGaps.slice() }; },
      resetStats: function () { stats = newStats(); },

      destroy: function () {
        if (destroyed) return;
        try { this.stop(); } catch (e) { /* ignore */ }
        destroyed = true;
        if (source && source.destroy) source.destroy();
        source = null;
        try { root.document.removeEventListener('visibilitychange', onVisibility); } catch (e) { /* ignore */ }
        Object.keys(listeners).forEach(function (k) { listeners[k].length = 0; });
        owned = [];
      },

      /** Internal core, exposed for diagnostics and tests. */
      _core: core
    };

    function applyTempo(next) {
      if (core.running) core.reanchor();   // freeze already-scheduled mapping at the cursor
      core.tempo = next;
      if (core.running) core.segments[core.segments.length - 1].map = next;
      emit('tempo', next.toJSON());
    }

    try { if (root && root.document) root.document.addEventListener('visibilitychange', onVisibility); } catch (e) { /* ignore */ }

    // Tick source selection. 'worklet' upgrades from the worker once the module loads.
    if (opts.source === 'manual') {
      ready = Promise.resolve('manual');
    } else if (opts.source === 'worklet' && ctx.audioWorklet && root && root.AudioWorkletNode) {
      source = makeSource();
      var wurl = opts.workletUrl || (SCRIPT_BASE ? SCRIPT_BASE + 'spark-clock-worklet.js' : 'spark-clock-worklet.js');
      ready = ctx.audioWorklet.addModule(wurl).then(function () {
        if (destroyed) return 'destroyed';
        var node = new root.AudioWorkletNode(ctx, 'spark-clock-v1', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
        var ws = new WorkletSource(ctx, node, onTick, cfg.interval);
        var wasRunning = source && source.running;
        if (source) source.destroy();
        source = ws;
        if (wasRunning || core.running) ws.start();
        return 'worklet';
      }, function (err) {
        log.warn && log.warn('[SparkClock] worklet unavailable, staying on ' + (source ? source.kind : 'none'), err);
        return source ? source.kind : 'none';
      });
    } else {
      source = makeSource();
      ready = Promise.resolve(source ? source.kind : 'none');
    }

    return api;
  }

  function selectInWindow(list, a, b, key) {
    var out = [];
    if (!list) return out;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var beat = typeof key === 'function' ? key(it) : (key ? it[key] : it.beat);
      if (beat >= a - 1e-9 && beat < b - 1e-9) out.push(it);
    }
    return out;
  }

  return {
    VERSION: VERSION,
    isEnabled: isEnabled,
    createClock: createClock,
    math: {
      PPQ: PPQ, GRID: GRID,
      TempoMap: TempoMap, TransportCore: TransportCore,
      makeMeter: makeMeter, bbt: bbt, stepToBeat: stepToBeat, beatToStep: beatToStep,
      barToBeat: barToBeat, quantize: quantize, swingWarp: swingWarp,
      selectInWindow: selectInWindow, summarize: summarize
    }
  };
});
