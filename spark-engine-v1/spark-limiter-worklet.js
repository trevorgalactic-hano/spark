/*
 * GALA♾️ Spark Engine v1 — master brickwall limiter (AudioWorkletProcessor)
 * File: spark-limiter-worklet.js   Registered name: 'spark-limiter-v1'
 *
 * Algorithm (stereo-linked, lookahead, "true-peak-ish"):
 *   1. Detection (4x oversampled): for each sample j, peak = max(|x[j]|, the
 *      waveform at j±1/4, ±1/2, ±3/4 reconstructed with a 24-tap Hann-windowed
 *      sinc polyphase FIR) over all channels. Detection runs T = 12 samples
 *      behind the input (half the FIR length).
 *   2. Required gain g = min(1, ceiling / peak).
 *   3. Sliding minimum of g over H = L + 2 samples (monotonic deque, O(1)).
 *   4. Release follower: instant attack, exponential release toward the hold.
 *   5. Box (moving-average) smoothing over L samples -> click-free attack.
 *   6. Audio is delayed by D = L + T samples, so the averaged gain has fully
 *      reached the required value when the loud sample comes out (any D in
 *      [L+T-1, L+T+1] satisfies the bound with H = L + 2).
 *   Because every value inside the averaging window is <= the required gain of
 *   any sample that will be output with it, sample peaks are guaranteed
 *   <= ceiling (mathematically); a final guard clamp exists only to absorb
 *   floating-point rounding and is counted in `guardHits` for diagnostics.
 *   Inter-sample (true) peaks are limited to the FIR's accuracy, not guaranteed.
 *
 * Latency: D = lookaheadFrames + 12 frames (lookaheadFrames = round(lookaheadMs
 * * sampleRate / 1000), passed in processorOptions). The main thread uses the
 * same formula (SparkLimiterV1.DETECT_DELAY mirrored as LIMITER_DETECT_DELAY in
 * spark-mixer.js) so live and offline renders are latency-compensated exactly.
 * The processor also posts {type:'latency', frames} once at construction.
 *
 * Parameters (k-rate): ceilingDb (-24..0, default -1), releaseMs (1..2000).
 * Port messages in:  {type:'dispose'} | {type:'reset'}
 * Port messages out: {type:'gr', frame, minGainDb, guardHits} every reportFrames
 */
/* global registerProcessor, AudioWorkletProcessor, sampleRate, currentFrame */
'use strict';

class SparkLimiterV1 extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'ceilingDb', defaultValue: -1, minValue: -24, maxValue: 0, automationRate: 'k-rate' },
      { name: 'releaseMs', defaultValue: 80, minValue: 1, maxValue: 2000, automationRate: 'k-rate' }
    ];
  }

  constructor(options) {
    super();
    const po = (options && options.processorOptions) || {};
    const L = Math.max(1, Math.floor(po.lookaheadFrames || Math.round(0.005 * sampleRate)));
    this.L = L;
    this.T = SparkLimiterV1.DETECT_DELAY;
    this.H = L + 2;
    this.D = L + this.T;
    this.channels = Math.max(1, (options && options.outputChannelCount && options.outputChannelCount[0]) || 2);
    this.reportFrames = Math.max(0, Math.floor(po.reportFrames || 0));
    this.alive = true;
    this.kernel = SparkLimiterV1._kernel();
    this._alloc();
    this.port.postMessage({ type: 'latency', frames: this.D });
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'dispose') this.alive = false;
      else if (m.type === 'reset') this._alloc();
    };
  }

  /** 3 polyphase branches (1/4, 1/2, 3/4) of a 24-tap Hann-windowed sinc, each normalised to unity DC gain. */
  static _kernel() {
    const taps = SparkLimiterV1.TAPS;
    const half = taps / 2;
    const k = [];
    for (let ph = 1; ph < 4; ph++) {
      const frac = ph / 4;
      const h = new Float32Array(taps);
      let sum = 0;
      for (let q = 0; q < taps; q++) {
        const tt = (q - (half - 1)) - frac;
        const sinc = tt === 0 ? 1 : Math.sin(Math.PI * tt) / (Math.PI * tt);
        h[q] = sinc * 0.5 * (1 + Math.cos(Math.PI * tt / half));
        sum += h[q];
      }
      for (let q = 0; q < taps; q++) h[q] /= sum;
      k.push(h);
    }
    return k;
  }

  _alloc() {
    const C = this.channels;
    const taps = SparkLimiterV1.TAPS;
    const size = this.D + 1;
    this.delay = [];
    this.ring = [];
    for (let c = 0; c < C; c++) {
      this.delay.push(new Float32Array(size));
      this.ring.push(new Float32Array(taps * 2)); // mirrored ring: contiguous window of the last `taps` samples
    }
    this.rPos = 0;
    this.prevSeg = 0;
    this.dSize = size;
    this.dPos = 0;
    this.qCap = this.H + 2;
    this.qIdx = new Float64Array(this.qCap);
    this.qVal = new Float64Array(this.qCap);
    this.qHead = 0;
    this.qLen = 0;
    this.n = 0;
    this.rel = 1;
    this.box = new Float64Array(this.L).fill(1);
    this.boxPos = 0;
    this.boxSum = this.L;
    this.guardHits = 0;
    this.minGain = 1;
    this.sinceReport = 0;
  }

  process(inputs, outputs, parameters) {
    if (!this.alive) return false;
    const input = inputs[0] || [];
    const output = outputs[0];
    const C = this.channels;
    const frames = output[0] ? output[0].length : 128;
    const ceil = Math.pow(10, parameters.ceilingDb[0] / 20);
    const relMs = parameters.releaseMs[0];
    const relCoef = 1 - Math.exp(-1 / (Math.max(1, relMs) * 0.001 * sampleRate));
    const L = this.L;
    const H = this.H;
    const invL = 1 / L;
    const taps = SparkLimiterV1.TAPS;
    const half = taps / 2;
    const k0 = this.kernel[0], k1 = this.kernel[1], k2 = this.kernel[2];

    let s = 0;
    for (let i = 0; i < L; i++) s += this.box[i];
    this.boxSum = s; // re-sum once per block: no floating-point drift

    for (let i = 0; i < frames; i++) {
      // ---- detection on sample j = n - T (segments j-1..j and j..j+1) ----
      const w = this.rPos;
      let seg = 0;
      let cur = 0;
      for (let c = 0; c < C; c++) {
        const ch = input[c] || input[0];
        const x = ch ? ch[i] : 0;
        const r = this.ring[c];
        r[w] = x; r[w + taps] = x;
        this.delay[c][this.dPos] = x;
        // window r[w+1 .. w+taps] = oldest..newest; sample j sits at index half-1 within it
        const b = w + 1;
        let a0 = 0, a1 = 0, a2 = 0;
        for (let q = 0; q < taps; q++) { const v = r[b + q]; a0 += k0[q] * v; a1 += k1[q] * v; a2 += k2[q] * v; }
        if (a0 < 0) a0 = -a0; if (a1 < 0) a1 = -a1; if (a2 < 0) a2 = -a2;
        if (a0 > seg) seg = a0; if (a1 > seg) seg = a1; if (a2 > seg) seg = a2;
        let xj = r[b + half - 1]; if (xj < 0) xj = -xj;
        if (xj > cur) cur = xj;
      }
      this.rPos = (w + 1) % taps;
      let pk = cur;
      if (seg > pk) pk = seg;
      if (this.prevSeg > pk) pk = this.prevSeg;
      this.prevSeg = seg;
      const greq = pk > ceil ? ceil / pk : 1;

      // ---- sliding minimum over H detections ----
      const n = this.n++;
      while (this.qLen > 0) {
        const back = (this.qHead + this.qLen - 1) % this.qCap;
        if (this.qVal[back] >= greq) this.qLen--; else break;
      }
      const ins = (this.qHead + this.qLen) % this.qCap;
      this.qIdx[ins] = n; this.qVal[ins] = greq; this.qLen++;
      while (this.qIdx[this.qHead] <= n - H) { this.qHead = (this.qHead + 1) % this.qCap; this.qLen--; }
      const hold = this.qVal[this.qHead];

      // ---- release follower (instant attack) ----
      if (hold <= this.rel) this.rel = hold; else this.rel += (hold - this.rel) * relCoef;

      // ---- box smoothing over L ----
      this.boxSum += this.rel - this.box[this.boxPos];
      this.box[this.boxPos] = this.rel;
      this.boxPos = (this.boxPos + 1) % L;
      let g = this.boxSum * invL;
      if (g > 1) g = 1;
      if (g < this.minGain) this.minGain = g;

      // ---- output audio delayed by D ----
      const rd = (this.dPos + 1) % this.dSize;
      for (let c = 0; c < C; c++) {
        let y = this.delay[c][rd] * g;
        if (y > ceil) { y = ceil; this.guardHits++; } else if (y < -ceil) { y = -ceil; this.guardHits++; }
        if (output[c]) output[c][i] = y;
      }
      this.dPos = rd;
    }

    if (this.reportFrames > 0) {
      this.sinceReport += frames;
      if (this.sinceReport >= this.reportFrames) {
        this.port.postMessage({ type: 'gr', frame: currentFrame, minGainDb: 20 * Math.log10(Math.max(this.minGain, 1e-9)), guardHits: this.guardHits });
        this.sinceReport = 0;
        this.minGain = 1;
      }
    }
    return true;
  }
}

SparkLimiterV1.TAPS = 24;
SparkLimiterV1.DETECT_DELAY = 12; // = TAPS / 2

registerProcessor('spark-limiter-v1', SparkLimiterV1);
