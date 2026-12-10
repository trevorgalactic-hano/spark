/*!
 * GALA♾️ Spark Engine v1 — spark-clock-worklet.js
 * Optional AudioWorklet tick source for spark-clock.js.
 *
 * Runs on the audio rendering thread and posts a tick every `quanta`
 * render quanta (128 frames each), stamped with the exact sample frame.
 * The tick source is therefore locked to the audio clock itself: it stops
 * when the AudioContext is suspended and never drifts against currentTime.
 * Message delivery to the main thread is still subject to main-thread
 * load; spark-clock.js handles that with adaptive lookahead.
 *
 * Registered name: 'spark-clock-v1'
 * processorOptions: { quanta: 8 }  (8 x 128 frames = 21.3 ms at 48 kHz)
 * port messages in:  {type:'quanta', quanta:n} | {type:'stop'}
 * port messages out: {type:'tick', seq, frame, time}
 */
'use strict';

class SparkClockProcessorV1 extends AudioWorkletProcessor {
  constructor(options) {
    super();
    var p = (options && options.processorOptions) || {};
    this._every = SparkClockProcessorV1.clampQuanta(p.quanta);
    this._count = 0;
    this._seq = 0;
    this._alive = true;
    var self = this;
    this.port.onmessage = function (e) {
      var m = (e && e.data) || {};
      if (m.type === 'quanta') self._every = SparkClockProcessorV1.clampQuanta(m.quanta);
      else if (m.type === 'stop') self._alive = false;
    };
  }

  static clampQuanta(q) {
    q = Math.round(Number(q));
    if (!isFinite(q) || q < 1) return 8;
    return Math.min(q, 64);
  }

  process() {
    if (!this._alive) return false;
    this._count += 1;
    if (this._count >= this._every) {
      this._count = 0;
      this._seq += 1;
      // currentFrame / currentTime are AudioWorkletGlobalScope globals.
      this.port.postMessage({ type: 'tick', seq: this._seq, frame: currentFrame, time: currentTime });
    }
    return true;
  }
}

registerProcessor('spark-clock-v1', SparkClockProcessorV1);
