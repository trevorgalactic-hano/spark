/* ============================================================================
 * spark-recorder-worklet.js  —  GALA♾️ Spark Engine v1 · Module 1 (recorder)
 * AudioWorkletProcessor "spark-recorder-capture"
 *
 * Captures the raw Float32 PCM that arrives at its input, one render quantum at
 * a time, on the audio thread. No MediaRecorder, no codec: the samples posted to
 * the main thread are exactly the samples the AudioContext graph delivered.
 *
 * Responsibilities
 *   - Sample-accurate start/stop: a capture is armed with an absolute context
 *     FRAME number (startFrame / endFrame). Frames before startFrame are
 *     discarded, so the first captured sample is exactly that frame.
 *   - Continuous input level meter (peak / RMS / clip count) while not recording.
 *   - Mono (mix, left, right) or stereo capture.
 *   - Chunked transfer: Float32Array chunks are posted with transferable buffers.
 *
 * Message protocol (main <-> worklet)
 *   main -> worklet
 *     {type:'config', channels:1|2, mono:'mix'|'left'|'right', meterFrames}
 *     {type:'arm', id, startFrame, endFrame|null, maxFrames, channels, mono, chunkFrames}
 *     {type:'stop', id, endFrame|null}      // endFrame null => stop at next block
 *     {type:'cancel', id}
 *   worklet -> main
 *     {type:'ready', sampleRate, frame}
 *     {type:'armed', id}
 *     {type:'started', id, firstFrame, startFrame}
 *     {type:'chunk', id, firstFrame, frames, channels:[Float32Array...]}
 *     {type:'done', id, reason, firstFrame, frames, gapFrames}
 *       reason: 'end' | 'stopped' | 'max' | 'cancelled'
 *     {type:'level', frame, peak:[..], rms:[..], clipped}
 * ========================================================================== */
'use strict';

class SparkRecorderCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const po = (options && options.processorOptions) || {};
    this.channels = po.channels === 2 ? 2 : 1;
    this.mono = po.mono === 'left' || po.mono === 'right' ? po.mono : 'mix';
    this.meterFrames = Math.max(128, po.meterFrames | 0 || 1024);
    this.session = null;
    this.tmp = [new Float32Array(128), new Float32Array(128)];
    this.mPeak = [0, 0];
    this.mSumSq = [0, 0];
    this.mFrames = 0;
    this.mClip = 0;
    this.port.onmessage = (ev) => this.onMessage(ev.data);
    this.port.postMessage({ type: 'ready', sampleRate: sampleRate, frame: currentFrame });
  }

  onMessage(m) {
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'config':
        if (m.channels === 1 || m.channels === 2) this.channels = m.channels;
        if (m.mono === 'mix' || m.mono === 'left' || m.mono === 'right') this.mono = m.mono;
        if (m.meterFrames > 0) this.meterFrames = Math.max(128, m.meterFrames | 0);
        break;
      case 'arm': {
        if (this.session) this.finish('cancelled'); // a new arm supersedes an old one
        const ch = m.channels === 2 ? 2 : 1;
        this.session = {
          id: m.id,
          startFrame: m.startFrame,
          endFrame: m.endFrame === null || m.endFrame === undefined ? null : m.endFrame,
          maxFrames: m.maxFrames > 0 ? m.maxFrames : Infinity,
          channels: ch,
          mono: m.mono === 'left' || m.mono === 'right' ? m.mono : 'mix',
          chunkFrames: Math.max(128, m.chunkFrames | 0 || 4096),
          started: false,
          firstFrame: 0,
          frames: 0,
          gapFrames: 0,
          limit: Infinity,
          buf: null,
          fill: 0,
          chunkFirst: 0
        };
        this.port.postMessage({ type: 'armed', id: m.id });
        break;
      }
      case 'stop': {
        const s = this.session;
        if (!s || s.id !== m.id) break;
        // endFrame null => as soon as possible (next block boundary).
        const asap = currentFrame;
        s.endFrame = m.endFrame === null || m.endFrame === undefined ? asap : Math.max(m.endFrame, asap);
        s.stopRequested = true;
        break;
      }
      case 'cancel':
        if (this.session && (m.id === undefined || this.session.id === m.id)) this.finish('cancelled');
        break;
      default:
        break;
    }
  }

  newChunkBuffers(s) {
    s.buf = [];
    for (let c = 0; c < s.channels; c++) s.buf.push(new Float32Array(s.chunkFrames));
    s.fill = 0;
  }

  flushChunk(s) {
    if (!s.buf || s.fill === 0) return;
    const out = [];
    const transfer = [];
    for (let c = 0; c < s.channels; c++) {
      const a = s.fill === s.chunkFrames ? s.buf[c] : s.buf[c].slice(0, s.fill);
      out.push(a);
      transfer.push(a.buffer);
    }
    this.port.postMessage({ type: 'chunk', id: s.id, firstFrame: s.chunkFirst, frames: s.fill, channels: out }, transfer);
    s.chunkFirst += s.fill;
    this.newChunkBuffers(s);
  }

  finish(reason) {
    const s = this.session;
    if (!s) return;
    this.session = null;
    if (reason !== 'cancelled') this.flushChunk(s);
    this.port.postMessage({
      type: 'done', id: s.id, reason: reason,
      firstFrame: s.firstFrame, frames: reason === 'cancelled' ? 0 : s.frames, gapFrames: s.gapFrames
    });
  }

  /** Derive the channels to record/meter for this block into this.tmp. */
  deriveBlock(input, n, channels, mono) {
    if (this.tmp[0].length !== n) this.tmp = [new Float32Array(n), new Float32Array(n)];
    const t0 = this.tmp[0], t1 = this.tmp[1];
    const L = input && input[0] ? input[0] : null;
    const R = input && input[1] ? input[1] : L;
    if (!L) { t0.fill(0); t1.fill(0); return false; }
    if (channels === 2) {
      t0.set(L); t1.set(R);
    } else if (mono === 'left') {
      t0.set(L);
    } else if (mono === 'right') {
      t0.set(R);
    } else if (R === L) {
      t0.set(L);
    } else {
      for (let i = 0; i < n; i++) t0[i] = (L[i] + R[i]) * 0.5;
    }
    return true;
  }

  process(inputs, outputs) {
    const out0 = outputs[0] && outputs[0][0];
    const input = inputs[0];
    const n = (input && input[0] && input[0].length) || (out0 && out0.length) || 128;
    const blockStart = currentFrame;
    const s = this.session;
    const channels = s ? s.channels : this.channels;
    const mono = s ? s.mono : this.mono;
    const hasInput = this.deriveBlock(input, n, channels, mono);
    const t = this.tmp;

    // ---- meter (always) ----
    for (let c = 0; c < channels; c++) {
      const a = t[c];
      let pk = this.mPeak[c], ss = this.mSumSq[c], clip = 0;
      for (let i = 0; i < n; i++) {
        const v = a[i], av = v < 0 ? -v : v;
        if (av > pk) pk = av;
        ss += v * v;
        if (av >= 0.9999) clip++;
      }
      this.mPeak[c] = pk; this.mSumSq[c] = ss; this.mClip += clip;
    }
    this.mFrames += n;
    if (this.mFrames >= this.meterFrames) {
      const peak = [], rms = [];
      for (let c = 0; c < channels; c++) {
        peak.push(this.mPeak[c]);
        rms.push(Math.sqrt(this.mSumSq[c] / this.mFrames));
      }
      this.port.postMessage({ type: 'level', frame: blockStart + n, peak: peak, rms: rms, clipped: this.mClip });
      this.mPeak[0] = this.mPeak[1] = 0; this.mSumSq[0] = this.mSumSq[1] = 0; this.mFrames = 0; this.mClip = 0;
    }

    // ---- capture ----
    if (s) {
      let from = 0;
      let to = n;
      let finished = null;
      if (!s.started) {
        if (s.startFrame >= blockStart + n && !(s.endFrame !== null && s.endFrame <= blockStart)) {
          return true; // not yet
        }
        from = Math.max(0, s.startFrame - blockStart);
        s.started = true;
        s.firstFrame = blockStart + from;
        s.chunkFirst = s.firstFrame;
        s.limit = s.firstFrame + s.maxFrames;
        this.newChunkBuffers(s);
        this.port.postMessage({ type: 'started', id: s.id, firstFrame: s.firstFrame, startFrame: s.startFrame });
      }
      let endAbs = s.limit;
      let endReason = 'max';
      if (s.endFrame !== null && s.endFrame <= endAbs) { endAbs = s.endFrame; endReason = s.stopRequested ? 'stopped' : 'end'; }
      if (endAbs < blockStart + n) { to = Math.max(from, endAbs - blockStart); finished = endReason; }
      const count = to - from;
      if (!hasInput) s.gapFrames += count;
      let done = 0;
      while (done < count) {
        const room = s.chunkFrames - s.fill;
        const take = Math.min(room, count - done);
        for (let c = 0; c < s.channels; c++) {
          s.buf[c].set(t[c].subarray(from + done, from + done + take), s.fill);
        }
        s.fill += take;
        done += take;
        if (s.fill === s.chunkFrames) this.flushChunk(s);
      }
      s.frames += count;
      if (finished) this.finish(finished);
    }
    return true;
  }
}

registerProcessor('spark-recorder-capture', SparkRecorderCapture);
