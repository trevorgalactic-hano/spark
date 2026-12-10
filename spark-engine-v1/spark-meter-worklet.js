/*
 * GALA♾️ Spark Engine v1 — peak / RMS meter (AudioWorkletProcessor)
 * File: spark-meter-worklet.js   Registered name: 'spark-meter-v1'
 *
 * A side-chain tap: 1 input, 0 outputs (an automatically pulled node), so it
 * costs no extra connections to the destination and never alters the signal.
 *
 * Every `intervalFrames` it posts:
 *   {type:'meter', frame, peak:[..], rms:[..], hold:[..], truePeak:[..]|null, clips:[..]}
 *   peak     = max |x| in the interval (linear)
 *   rms      = exponentially-weighted RMS, time constant `rmsMs` (default 300 ms)
 *   hold     = peak-hold value, decays after `holdMs`
 *   truePeak = Catmull-Rom 4x inter-sample estimate (only when truePeak:true)
 *   clips    = running count of samples with |x| >= clipLevel (default 1.0)
 * Also posts {type:'ready'} once when the processor has been constructed.
 * Port messages in: {type:'dispose'} | {type:'resetClips'}
 */
/* global registerProcessor, AudioWorkletProcessor, sampleRate, currentFrame */
'use strict';

class SparkMeterV1 extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const po = (options && options.processorOptions) || {};
    this.C = Math.max(1, po.channels || 2);
    this.interval = Math.max(128, Math.floor(po.intervalFrames || Math.round(sampleRate / 30)));
    this.clipLevel = po.clipLevel || 1.0;
    this.tp = !!po.truePeak;
    this.rmsCoef = 1 - Math.exp(-1 / ((po.rmsMs || 300) * 0.001 * sampleRate));
    this.holdFrames = Math.round(((po.holdMs || 1500) * 0.001) * sampleRate);
    this.alive = true;
    this.peak = new Float64Array(this.C);
    this.tpk = new Float64Array(this.C);
    this.ms = new Float64Array(this.C);
    this.hold = new Float64Array(this.C);
    this.holdAge = new Float64Array(this.C);
    this.clips = new Float64Array(this.C);
    this.hist = [];
    for (let c = 0; c < this.C; c++) this.hist.push(new Float32Array(3));
    this.count = 0;
    this.port.postMessage({ type: 'ready' });
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === 'dispose') this.alive = false;
      else if (m.type === 'resetClips') this.clips.fill(0);
    };
  }

  static _cr(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  process(inputs) {
    if (!this.alive) return false;
    const input = inputs[0] || [];
    const frames = input[0] ? input[0].length : 128;
    const C = this.C;
    const k = this.rmsCoef;
    for (let c = 0; c < C; c++) {
      const ch = input[c] || input[0];
      let pk = this.peak[c];
      let ms = this.ms[c];
      let clips = this.clips[c];
      if (!ch) {
        for (let i = 0; i < frames; i++) ms += (0 - ms) * k;
      } else {
        const h = this.hist[c];
        let tp = this.tpk[c];
        for (let i = 0; i < frames; i++) {
          const x = ch[i];
          const a = x < 0 ? -x : x;
          if (a > pk) pk = a;
          if (a >= this.clipLevel) clips++;
          ms += (x * x - ms) * k;
          if (this.tp) {
            if (a > tp) tp = a;
            for (let j = 1; j < 4; j++) {
              let v = SparkMeterV1._cr(h[0], h[1], h[2], x, j * 0.25);
              if (v < 0) v = -v;
              if (v > tp) tp = v;
            }
            h[0] = h[1]; h[1] = h[2]; h[2] = x;
          }
        }
        this.tpk[c] = tp;
      }
      this.peak[c] = pk;
      this.ms[c] = ms;
      this.clips[c] = clips;
    }
    this.count += frames;
    if (this.count >= this.interval) {
      const peak = [];
      const rms = [];
      const hold = [];
      const tpk = this.tp ? [] : null;
      const clips = [];
      for (let c = 0; c < C; c++) {
        this.holdAge[c] += this.count;
        if (this.peak[c] >= this.hold[c] || this.holdAge[c] > this.holdFrames) { this.hold[c] = this.peak[c]; this.holdAge[c] = 0; }
        peak.push(this.peak[c]);
        rms.push(Math.sqrt(Math.max(0, this.ms[c])));
        hold.push(this.hold[c]);
        if (tpk) tpk.push(this.tpk[c]);
        clips.push(this.clips[c]);
        this.peak[c] = 0;
        this.tpk[c] = 0;
      }
      this.port.postMessage({ type: 'meter', frame: currentFrame, peak, rms, hold, truePeak: tpk, clips });
      this.count = 0;
    }
    return true;
  }
}

registerProcessor('spark-meter-v1', SparkMeterV1);
