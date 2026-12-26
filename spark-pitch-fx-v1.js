/* SPARK PROFESSIONAL · PER-TRACK AUTO-TUNE & PITCH SHIFTER DSP ENGINE · spark-pitch-fx-v1.js · Dec 25, 2026
   Real-time YIN pitch detection + dual-read-head Hann-windowed granular pitch shifting:
   - Inline Blob AudioWorkletProcessor ('spark-autotune-proc' & 'spark-pitchshift-proc') for live AudioContext
   - Synchronous ScriptProcessorNode fallback for OfflineAudioContext (24-bit WAV bounce) and pre-worklet startup
   - Zero clipping (soft limiter), smooth retune speed (0–200 ms), Humanize vibrato preservation, Formant Tilt EQ
   - Strict per-track isolation, zero network, zero tracking. */
(function () {
  'use strict';
  if (window.sparkPitchFxV1 && window.sparkPitchFxV1.version) return;

  var KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var SCALES = {
    'Chromatic':        [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    'Major':            [0, 2, 4, 5, 7, 9, 11],
    'Natural Minor':    [0, 2, 3, 5, 7, 8, 10],
    'Harmonic Minor':   [0, 2, 3, 5, 7, 8, 11],
    'Pentatonic Major': [0, 2, 4, 7, 9],
    'Pentatonic Minor': [0, 3, 5, 7, 10],
    'Dorian':           [0, 2, 3, 5, 7, 9, 10],
    'Mixolydian':       [0, 2, 4, 5, 7, 9, 10]
  };
  var SCALE_NAMES = Object.keys(SCALES);

  var AT_HARMONY_MODES = [
    { id: 'off',      label: 'Off',           semi: 0,   cents: 0,  formant: 0 },
    { id: 'micro',    label: 'Micro Doubler', semi: 0,   cents: 14, formant: 0.06 },
    { id: 'oct_up',   label: 'Octave Up',     semi: 12,  cents: 0,  formant: 0.16 },
    { id: 'oct_down', label: 'Octave Down',   semi: -12, cents: 0,  formant: -0.22 },
    { id: 'fifth_up', label: 'Fifth Up',      semi: 7,   cents: 0,  formant: 0.10 }
  ];

  var AT_PRESETS = {
    classic_studio: {
      name: 'Classic Studio',
      desc: 'Balanced 15 ms retune, natural formant, 92% mix',
      retune: 15, humanize: 0.15, mix: 0.92, transpose: 0, formant: 0,
      air: 0.18, harmony: 'off', harmonyMix: 0, vibrato: 0, character: 'clean'
    },
    hard_pop: {
      name: 'Hard Pop',
      desc: '0 ms instant snap, tight lock, crisp vocal air',
      retune: 0, humanize: 0, mix: 1.0, transpose: 0, formant: 0.08,
      air: 0.58, harmony: 'off', harmonyMix: 0, vibrato: 0, character: 'crisp'
    },
    modern_trap: {
      name: 'Modern Trap',
      desc: '4 ms tight snap, warm low-mid body & subtle doubler',
      retune: 4, humanize: 0.04, mix: 0.96, transpose: 0, formant: -0.10,
      air: 0.24, harmony: 'micro', harmonyMix: 0.30, vibrato: 0, character: 'warm'
    },
    silky_rnb: {
      name: 'Silky R&B',
      desc: '24 ms smooth glide, 25% humanize, warm air sheen',
      retune: 24, humanize: 0.25, mix: 0.90, transpose: 0, formant: 0.06,
      air: 0.36, harmony: 'off', harmonyMix: 0, vibrato: 0.22, character: 'silky'
    },
    hyperpop_bright: {
      name: 'Hyperpop Bright',
      desc: '0 ms hard lock, +35% bright formant & high presence',
      retune: 0, humanize: 0, mix: 1.0, transpose: 0, formant: 0.35,
      air: 0.74, harmony: 'off', harmonyMix: 0, vibrato: 0, character: 'bright'
    },
    robotic_vocoder: {
      name: 'Robotic Synth',
      desc: '0 ms rigid lock, vocoder resonance & synth grit',
      retune: 0, humanize: 0, mix: 1.0, transpose: 0, formant: -0.04,
      air: 0.28, harmony: 'off', harmonyMix: 0, vibrato: 0, character: 'robotic'
    },
    harmony_stack: {
      name: 'Harmony Stack',
      desc: 'Smooth pitch lock + blended fifth vocal harmony layer',
      retune: 12, humanize: 0.10, mix: 0.94, transpose: 0, formant: 0.10,
      air: 0.32, harmony: 'fifth_up', harmonyMix: 0.75, vibrato: 0.10, character: 'clean'
    },
    natural_polish: {
      name: 'Natural Polish',
      desc: '95 ms gentle correction, 55% humanize, 78% mix',
      retune: 95, humanize: 0.55, mix: 0.78, transpose: 0, formant: 0,
      air: 0.14, harmony: 'off', harmonyMix: 0, vibrato: 0, character: 'clean'
    }
  };

  var LEGACY_AT_PRESETS = {
    pop_hard: 'hard_pop',
    rnb_smooth: 'silky_rnb',
    natural_vocal: 'natural_polish',
    chromatic_classic: 'classic_studio',
    octave_harmony: 'harmony_stack'
  };

  var PS_PRESETS = {
    oct_down:      { name: 'Octave Down (-12)',          semitones: -12, cents: 0,  formant: -0.25, mix: 1.0  },
    deep_voice:    { name: 'Deep Voice (-5)',            semitones: -5,  cents: 0,  formant: -0.35, mix: 1.0  },
    micro_doubler: { name: 'Micro-Shift Doubler (+12¢)', semitones: 0,   cents: 12, formant: 0.05,  mix: 0.50 },
    fifth_harmony: { name: 'Fifth Harmony (+7)',         semitones: 7,   cents: 0,  formant: 0.10,  mix: 0.50 },
    oct_up:        { name: 'Octave Up (+12)',            semitones: 12,  cents: 0,  formant: 0.18,  mix: 1.0  }
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function mapSongScale(songScale) {
    if (!songScale || typeof songScale !== 'string') return 'Major';
    if (SCALES[songScale]) return songScale;
    if (songScale === 'Major Pentatonic') return 'Pentatonic Major';
    if (songScale === 'Minor Pentatonic') return 'Pentatonic Minor';
    if (songScale.indexOf('Minor') >= 0) return 'Natural Minor';
    return 'Major';
  }

  function getSongKeyScale() {
    var key = 0, scale = 'Major';
    try {
      var L = window.galaSparkLab;
      if (L && typeof L.getP === 'function') {
        var p = L.getP();
        if (p) {
          if (typeof p.key === 'number' && isFinite(p.key)) key = ((p.key % 12) + 12) % 12;
          if (typeof p.scale === 'string') scale = mapSongScale(p.scale);
        }
      }
    } catch (e) {}
    return { key: key, scale: scale };
  }

  function buildScaleMask(key, scale, customMask) {
    var mask = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    if (Array.isArray(customMask) && customMask.length === 12) {
      var any = false;
      for (var i = 0; i < 12; i++) { mask[i] = customMask[i] ? 1 : 0; if (mask[i]) any = true; }
      if (any) return mask;
    }
    var k = ((parseInt(key, 10) || 0) % 12 + 12) % 12;
    var iv = SCALES[scale] || SCALES.Major;
    for (var j = 0; j < iv.length; j++) mask[(k + iv[j]) % 12] = 1;
    return mask;
  }

  function midiToNoteName(midi) {
    if (!isFinite(midi)) return '--';
    var m = Math.round(midi);
    var pc = ((m % 12) + 12) % 12;
    var oct = Math.floor(m / 12) - 1;
    return KEYS[pc] + oct;
  }

  function midiToHz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function hzToMidi(hz) { return 69 + 12 * Math.log(hz / 440) / Math.LN2; }

  function quantizeMidi(midiFloat, mask) {
    var base = Math.round(midiFloat);
    var best = base;
    var bestDist = 999;
    for (var off = -6; off <= 6; off++) {
      var cand = base + off;
      var pc = ((cand % 12) + 12) % 12;
      if (mask[pc]) {
        var d = Math.abs(cand - midiFloat);
        if (d < bestDist) { bestDist = d; best = cand; }
      }
    }
    return best;
  }

  function isOfflineCtx(ctx) {
    try { return typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext; } catch (e) { return false; }
  }

  /* ======================== CORE DSP: YIN + HANN DUAL-HEAD PITCH SHIFTER ======================== */
  function createAutoTuneCore(sr) {
    var RING = 8192, MASK = RING - 1, GRAIN = 2048;
    var YIN_BUF = 2048, YIN_W = 768, YIN_HOP = 256;
    return {
      sr: sr || 44100,
      ring: new Float32Array(RING),
      rMask: MASK,
      grain: GRAIN,
      wIdx: 0,
      phase: 0,
      yinBuf: new Float32Array(YIN_BUF),
      yinIdx: 0,
      yinW: YIN_W,
      yinHop: YIN_HOP,
      hopCnt: 0,
      diff: new Float32Array(YIN_W),
      cmnd: new Float32Array(YIN_W),
      hist: [0, 0, 0],
      histIdx: 0,
      curRatio: 1.0,
      tgtRatio: 1.0,
      lastTargetMidi: 69,
      sustainFrames: 0,
      vibPhase: 0,
      vibEnv: 0,
      params: {
        on: false,
        mask: [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1],
        retune: 15,
        humanize: 0.15,
        transpose: 0,
        vibrato: 0
      },
      telemetry: {
        active: false,
        detectedHz: 0,
        targetHz: 0,
        detectedMidi: 0,
        targetMidi: 0,
        centsError: 0,
        appliedCents: 0,
        confidence: 0
      }
    };
  }

  function detectYinPitch(st) {
    var sr = st.sr;
    var buf = st.yinBuf;
    var N = buf.length;
    var W = st.yinW;
    var start = (st.yinIdx - (W * 2) + N * 4) % N;

    // RMS gate
    var sumSq = 0;
    for (var i = 0; i < W; i++) {
      var s = buf[(start + i) % N];
      sumSq += s * s;
    }
    var rms = Math.sqrt(sumSq / W);
    if (rms < 0.008) return { hz: 0, conf: 0 };

    var tauMin = Math.max(20, Math.floor(sr / 1150));
    var tauMax = Math.min(W - 2, Math.floor(sr / 68));
    var diff = st.diff;
    var cmnd = st.cmnd;
    cmnd[0] = 1;
    var runSum = 0;
    var bestTau = -1;
    var bestVal = 1.0;

    for (var tau = 1; tau <= tauMax; tau++) {
      var d = 0;
      for (var j = 0; j < W; j++) {
        var delta = buf[(start + j) % N] - buf[(start + j + tau) % N];
        d += delta * delta;
      }
      diff[tau] = d;
      runSum += d;
      var c = runSum > 1e-12 ? (d * tau / runSum) : 1.0;
      cmnd[tau] = c;
      if (tau >= tauMin && c < bestVal) {
        bestVal = c;
        bestTau = tau;
      }
    }

    // First local minimum under threshold 0.16
    var chosen = -1;
    for (var t = tauMin + 1; t < tauMax; t++) {
      if (cmnd[t] < 0.16 && cmnd[t] <= cmnd[t - 1] && cmnd[t] <= cmnd[t + 1]) {
        chosen = t;
        break;
      }
    }
    if (chosen < 0) {
      if (bestTau >= tauMin && bestVal < 0.34) chosen = bestTau;
      else return { hz: 0, conf: 0 };
    }

    // Parabolic interpolation for sub-sample accuracy
    var x0 = chosen > 1 ? cmnd[chosen - 1] : cmnd[chosen];
    var x1 = cmnd[chosen];
    var x2 = chosen < tauMax ? cmnd[chosen + 1] : cmnd[chosen];
    var denom = 2 * (2 * x1 - x2 - x0);
    var shift = Math.abs(denom) > 1e-12 ? clamp((x2 - x0) / denom, -0.5, 0.5) : 0;
    var tauInterp = chosen + shift;
    var hz = sr / tauInterp;
    if (hz < 65 || hz > 1200) return { hz: 0, conf: 0 };
    return { hz: hz, conf: clamp(1 - cmnd[chosen], 0, 1) };
  }

  function processAutoTuneBlock(st, inp, out) {
    var len = inp.length;
    var ring = st.ring, rMask = st.rMask, G = st.grain;
    var yinBuf = st.yinBuf, yinN = yinBuf.length;
    var p = st.params;

    if (!p.on) {
      for (var k = 0; k < len; k++) out[k] = inp[k];
      st.telemetry.active = false;
      return;
    }

    var retuneMs = clamp(+p.retune || 0, 0, 200);
    var alpha = retuneMs <= 0.5 ? 0.08 : (1 - Math.exp(-1 / ((retuneMs / 1000) * st.sr)));
    var humanize = clamp(+p.humanize || 0, 0, 1);
    var transpose = clamp(parseInt(p.transpose, 10) || 0, -12, 12);
    var mask = p.mask || [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

    for (var i = 0; i < len; i++) {
      var x = inp[i];
      ring[st.wIdx] = x;
      yinBuf[st.yinIdx] = x;
      st.yinIdx = (st.yinIdx + 1) % yinN;
      st.hopCnt++;

      if (st.hopCnt >= st.yinHop) {
        st.hopCnt = 0;
        var det = detectYinPitch(st);
        if (det.hz > 0) {
          st.hist[st.histIdx] = det.hz;
          st.histIdx = (st.histIdx + 1) % 3;
          // Median of 3 when buffer filled
          var a = st.hist[0], b = st.hist[1], c = st.hist[2];
          var medHz = (a > 0 && b > 0 && c > 0)
            ? (a + b + c - Math.min(a, b, c) - Math.max(a, b, c))
            : det.hz;
          var mf = hzToMidi(medHz);
          var qMidi = quantizeMidi(mf, mask);
          if (qMidi === st.lastTargetMidi) st.sustainFrames = Math.min(100, st.sustainFrames + 1);
          else { st.lastTargetMidi = qMidi; st.sustainFrames = 0; }

          var sustainFactor = clamp(st.sustainFrames / 14, 0, 1);
          var pull = 1.0 - humanize * 0.42 * sustainFactor;
          var errSemis = qMidi - mf;
          var finalSemis = errSemis * pull + transpose;
          st.tgtRatio = clamp(Math.pow(2, finalSemis / 12), 0.25, 4.0);

          st.telemetry.active = true;
          st.telemetry.detectedHz = medHz;
          st.telemetry.detectedMidi = mf;
          st.telemetry.targetMidi = qMidi + transpose;
          st.telemetry.targetHz = midiToHz(qMidi + transpose);
          st.telemetry.centsError = (mf - qMidi) * 100;
          st.telemetry.appliedCents = finalSemis * 100;
          st.telemetry.confidence = det.conf;
        } else {
          st.tgtRatio = Math.pow(2, transpose / 12);
          st.telemetry.active = false;
          st.telemetry.confidence = 0;
        }
      }

      st.curRatio += (st.tgtRatio - st.curRatio) * alpha;
      var vibAmt = clamp(+p.vibrato || 0, 0, 1);
      var effRatio = st.curRatio;
      if (vibAmt > 0.001) {
        var vibGoal = st.sustainFrames >= 4 ? 1.0 : 0.0;
        st.vibEnv += (vibGoal - st.vibEnv) * (1 / (0.14 * st.sr));
        st.vibPhase += 6.283185307179586 * 5.4 / st.sr;
        if (st.vibPhase >= 6.283185307179586) st.vibPhase -= 6.283185307179586;
        var vibSemi = Math.sin(st.vibPhase) * vibAmt * 0.32 * st.vibEnv;
        effRatio = clamp(st.curRatio * Math.pow(2, vibSemi / 12), 0.25, 4.0);
      }

      // Dual-read-head Hann-windowed granular pitch shifter
      st.phase += (1.0 - effRatio) / G;
      if (st.phase >= 1.0) st.phase -= Math.floor(st.phase);
      else if (st.phase < 0.0) st.phase += 1.0 - Math.floor(st.phase + 1.0) + (st.phase < -1 ? Math.ceil(-st.phase) - 1 : 0);
      if (st.phase < 0.0 || st.phase >= 1.0) st.phase = ((st.phase % 1.0) + 1.0) % 1.0;

      var p0 = st.phase;
      var p1 = p0 + 0.5;
      if (p1 >= 1.0) p1 -= 1.0;

      var d0 = p0 * G + 32.0;
      var d1 = p1 * G + 32.0;

      var r0 = st.wIdx - d0;
      var i0 = Math.floor(r0);
      var f0 = r0 - i0;
      var y0 = ring[i0 & rMask] * (1.0 - f0) + ring[(i0 + 1) & rMask] * f0;

      var r1 = st.wIdx - d1;
      var i1 = Math.floor(r1);
      var f1 = r1 - i1;
      var y1 = ring[i1 & rMask] * (1.0 - f1) + ring[(i1 + 1) & rMask] * f1;

      var w0 = 0.5 - 0.5 * Math.cos(6.283185307179586 * p0);
      var w1 = 1.0 - w0;
      var y = y0 * w0 + y1 * w1;
      // Soft clip protection
      out[i] = Math.tanh(y * 0.96) * 1.0416667;

      st.wIdx = (st.wIdx + 1) & rMask;
    }
  }

  function createPitchShiftCore(sr) {
    var RING = 8192, MASK = RING - 1, GRAIN = 2048;
    return {
      sr: sr || 44100,
      ring: new Float32Array(RING),
      rMask: MASK,
      grain: GRAIN,
      wIdx: 0,
      phase: 0,
      curRatio: 1.0,
      tgtRatio: 1.0,
      params: { on: false, semitones: 0, cents: 0 }
    };
  }

  function processPitchShiftBlock(st, inp, out) {
    var len = inp.length;
    var ring = st.ring, rMask = st.rMask, G = st.grain;
    var p = st.params;
    if (!p.on) {
      for (var k = 0; k < len; k++) out[k] = inp[k];
      return;
    }
    var semis = clamp(+p.semitones || 0, -24, 24) + clamp(+p.cents || 0, -100, 100) / 100;
    st.tgtRatio = clamp(Math.pow(2, semis / 12), 0.25, 4.0);
    var alpha = 1 - Math.exp(-1 / (0.008 * st.sr));

    for (var i = 0; i < len; i++) {
      ring[st.wIdx] = inp[i];
      st.curRatio += (st.tgtRatio - st.curRatio) * alpha;

      st.phase += (1.0 - st.curRatio) / G;
      if (st.phase >= 1.0 || st.phase < 0.0) st.phase = ((st.phase % 1.0) + 1.0) % 1.0;

      var p0 = st.phase;
      var p1 = p0 + 0.5;
      if (p1 >= 1.0) p1 -= 1.0;

      var d0 = p0 * G + 32.0;
      var d1 = p1 * G + 32.0;

      var r0 = st.wIdx - d0;
      var i0 = Math.floor(r0);
      var f0 = r0 - i0;
      var y0 = ring[i0 & rMask] * (1.0 - f0) + ring[(i0 + 1) & rMask] * f0;

      var r1 = st.wIdx - d1;
      var i1 = Math.floor(r1);
      var f1 = r1 - i1;
      var y1 = ring[i1 & rMask] * (1.0 - f1) + ring[(i1 + 1) & rMask] * f1;

      var w0 = 0.5 - 0.5 * Math.cos(6.283185307179586 * p0);
      var w1 = 1.0 - w0;
      var y = y0 * w0 + y1 * w1;
      out[i] = Math.tanh(y * 0.96) * 1.0416667;

      st.wIdx = (st.wIdx + 1) & rMask;
    }
  }

  /* ======================== INLINE BLOB AUDIOWORKLET LOADER ======================== */
  var WORKLET_SRC = [
    'var RING=8192,RMASK=8191,GRAIN=2048,YIN_BUF=2048,YIN_W=768,YIN_HOP=256;',
    'function clamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}',
    'function hzToMidi(hz){return 69+12*Math.log(hz/440)/Math.LN2;}',
    'function midiToHz(m){return 440*Math.pow(2,(m-69)/12);}',
    'function quantizeMidi(mf,mask){var base=Math.round(mf),best=base,bd=999;for(var o=-6;o<=6;o++){var c=base+o,pc=((c%12)+12)%12;if(mask[pc]){var d=Math.abs(c-mf);if(d<bd){bd=d;best=c;}}}return best;}',
    'class SparkAutoTuneProc extends AudioWorkletProcessor {',
    '  constructor(){super();this.sr=sampleRate||44100;this.ring=new Float32Array(RING);this.wIdx=0;this.phase=0;this.yinBuf=new Float32Array(YIN_BUF);this.yinIdx=0;this.hopCnt=0;this.diff=new Float32Array(YIN_W);this.cmnd=new Float32Array(YIN_W);this.hist=[0,0,0];this.histIdx=0;this.curRatio=1;this.tgtRatio=1;this.lastTargetMidi=69;this.sustainFrames=0;this.vibPhase=0;this.vibEnv=0;this.postCnt=0;this.p={on:false,mask:[1,0,1,0,1,1,0,1,0,1,0,1],retune:15,humanize:0.15,transpose:0,vibrato:0};this.port.onmessage=(e)=>{if(e.data)this.p=e.data;};}',
    '  detect(){var sr=this.sr,buf=this.yinBuf,N=buf.length,W=YIN_W,start=(this.yinIdx-(W*2)+N*4)%N,sq=0;for(var i=0;i<W;i++){var s=buf[(start+i)%N];sq+=s*s;}if(Math.sqrt(sq/W)<0.008)return {hz:0,conf:0};var tMin=Math.max(20,Math.floor(sr/1150)),tMax=Math.min(W-2,Math.floor(sr/68)),diff=this.diff,cmnd=this.cmnd,rs=0,bt=-1,bv=1;cmnd[0]=1;for(var tau=1;tau<=tMax;tau++){var d=0;for(var j=0;j<W;j++){var dl=buf[(start+j)%N]-buf[(start+j+tau)%N];d+=dl*dl;}diff[tau]=d;rs+=d;var c=rs>1e-12?(d*tau/rs):1;cmnd[tau]=c;if(tau>=tMin&&c<bv){bv=c;bt=tau;}}var ch=-1;for(var t=tMin+1;t<tMax;t++){if(cmnd[t]<0.16&&cmnd[t]<=cmnd[t-1]&&cmnd[t]<=cmnd[t+1]){ch=t;break;}}if(ch<0){if(bt>=tMin&&bv<0.34)ch=bt;else return {hz:0,conf:0};}var x0=ch>1?cmnd[ch-1]:cmnd[ch],x1=cmnd[ch],x2=ch<tMax?cmnd[ch+1]:cmnd[ch],dn=2*(2*x1-x2-x0),sh=Math.abs(dn)>1e-12?clamp((x2-x0)/dn,-0.5,0.5):0,hz=sr/(ch+sh);if(hz<65||hz>1200)return {hz:0,conf:0};return {hz:hz,conf:clamp(1-cmnd[ch],0,1)};}',
    '  process(inputs,outputs){var inp=inputs[0]&&inputs[0][0],out=outputs[0]&&outputs[0][0];if(!inp||!out)return true;var p=this.p,len=inp.length;if(!p.on){for(var k=0;k<len;k++)out[k]=inp[k];return true;}var retuneMs=clamp(+p.retune||0,0,200),alpha=retuneMs<=0.5?0.08:(1-Math.exp(-1/((retuneMs/1000)*this.sr))),hum=clamp(+p.humanize||0,0,1),tr=clamp(parseInt(p.transpose,10)||0,-12,12),mask=p.mask||[1,1,1,1,1,1,1,1,1,1,1,1],ring=this.ring,yb=this.yinBuf,yN=yb.length;for(var i=0;i<len;i++){var x=inp[i];ring[this.wIdx]=x;yb[this.yinIdx]=x;this.yinIdx=(this.yinIdx+1)%yN;this.hopCnt++;if(this.hopCnt>=YIN_HOP){this.hopCnt=0;var det=this.detect();this.postCnt++;if(det.hz>0){this.hist[this.histIdx]=det.hz;this.histIdx=(this.histIdx+1)%3;var a=this.hist[0],b=this.hist[1],c=this.hist[2],mHz=(a>0&&b>0&&c>0)?(a+b+c-Math.min(a,b,c)-Math.max(a,b,c)):det.hz,mf=hzToMidi(mHz),qM=quantizeMidi(mf,mask);if(qM===this.lastTargetMidi)this.sustainFrames=Math.min(100,this.sustainFrames+1);else{this.lastTargetMidi=qM;this.sustainFrames=0;}var sf=clamp(this.sustainFrames/14,0,1),pull=1-hum*0.42*sf,es=qM-mf,fs=es*pull+tr;this.tgtRatio=clamp(Math.pow(2,fs/12),0.25,4);if(this.postCnt>=4){this.postCnt=0;this.port.postMessage({active:true,detectedHz:mHz,detectedMidi:mf,targetMidi:qM+tr,targetHz:midiToHz(qM+tr),centsError:(mf-qM)*100,appliedCents:fs*100,confidence:det.conf});}}else{this.tgtRatio=Math.pow(2,tr/12);if(this.postCnt>=6){this.postCnt=0;this.port.postMessage({active:false,confidence:0});}}}this.curRatio+=(this.tgtRatio-this.curRatio)*alpha;var va=clamp(+p.vibrato||0,0,1),er=this.curRatio;if(va>0.001){var vg=this.sustainFrames>=4?1:0;this.vibEnv+=(vg-this.vibEnv)*(1/(0.14*this.sr));this.vibPhase+=6.283185307179586*5.4/this.sr;if(this.vibPhase>=6.283185307179586)this.vibPhase-=6.283185307179586;er=clamp(this.curRatio*Math.pow(2,(Math.sin(this.vibPhase)*va*0.32*this.vibEnv)/12),0.25,4);}this.phase+=(1-er)/GRAIN;if(this.phase>=1||this.phase<0)this.phase=((this.phase%1)+1)%1;var p0=this.phase,p1=p0+0.5;if(p1>=1)p1-=1;var r0=this.wIdx-(p0*GRAIN+32),i0=Math.floor(r0),f0=r0-i0,y0=ring[i0&RMASK]*(1-f0)+ring[(i0+1)&RMASK]*f0,r1=this.wIdx-(p1*GRAIN+32),i1=Math.floor(r1),f1=r1-i1,y1=ring[i1&RMASK]*(1-f1)+ring[(i1+1)&RMASK]*f1,w0=0.5-0.5*Math.cos(6.283185307179586*p0),y=y0*w0+y1*(1-w0);out[i]=Math.tanh(y*0.96)*1.0416667;this.wIdx=(this.wIdx+1)&RMASK;}return true;}',
    '}',
    'class SparkPitchShiftProc extends AudioWorkletProcessor {',
    '  constructor(){super();this.sr=sampleRate||44100;this.ring=new Float32Array(RING);this.wIdx=0;this.phase=0;this.curRatio=1;this.tgtRatio=1;this.p={on:false,semitones:0,cents:0};this.port.onmessage=(e)=>{if(e.data)this.p=e.data;};}',
    '  process(inputs,outputs){var inp=inputs[0]&&inputs[0][0],out=outputs[0]&&outputs[0][0];if(!inp||!out)return true;var p=this.p,len=inp.length;if(!p.on){for(var k=0;k<len;k++)out[k]=inp[k];return true;}var semis=clamp(+p.semitones||0,-24,24)+clamp(+p.cents||0,-100,100)/100;this.tgtRatio=clamp(Math.pow(2,semis/12),0.25,4);var alpha=1-Math.exp(-1/(0.008*this.sr)),ring=this.ring;for(var i=0;i<len;i++){ring[this.wIdx]=inp[i];this.curRatio+=(this.tgtRatio-this.curRatio)*alpha;this.phase+=(1-this.curRatio)/GRAIN;if(this.phase>=1||this.phase<0)this.phase=((this.phase%1)+1)%1;var p0=this.phase,p1=p0+0.5;if(p1>=1)p1-=1;var r0=this.wIdx-(p0*GRAIN+32),i0=Math.floor(r0),f0=r0-i0,y0=ring[i0&RMASK]*(1-f0)+ring[(i0+1)&RMASK]*f0,r1=this.wIdx-(p1*GRAIN+32),i1=Math.floor(r1),f1=r1-i1,y1=ring[i1&RMASK]*(1-f1)+ring[(i1+1)&RMASK]*f1,w0=0.5-0.5*Math.cos(6.283185307179586*p0),y=y0*w0+y1*(1-w0);out[i]=Math.tanh(y*0.96)*1.0416667;this.wIdx=(this.wIdx+1)&RMASK;}return true;}',
    '}',
    'registerProcessor("spark-autotune-proc", SparkAutoTuneProc);',
    'registerProcessor("spark-pitchshift-proc", SparkPitchShiftProc);'
  ].join('\n');

  var WORKLET_PROMISE = new WeakMap();
  var WORKLET_READY = new WeakMap();

  function ensureWorklet(ctx) {
    if (!ctx || isOfflineCtx(ctx) || !ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') {
      return Promise.resolve(false);
    }
    if (WORKLET_READY.get(ctx)) return Promise.resolve(true);
    var p = WORKLET_PROMISE.get(ctx);
    if (p) return p;
    try {
      var blob = new Blob([WORKLET_SRC], { type: 'application/javascript' });
      var url = URL.createObjectURL(blob);
      p = ctx.audioWorklet.addModule(url).then(function () {
        WORKLET_READY.set(ctx, true);
        try { URL.revokeObjectURL(url); } catch (e) {}
        return true;
      }).catch(function () {
        try { URL.revokeObjectURL(url); } catch (e) {}
        return false;
      });
      WORKLET_PROMISE.set(ctx, p);
      return p;
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  /* ======================== FORMANT TILT EQ HELPER ======================== */
  function createFormantTilt(ctx) {
    var low = ctx.createBiquadFilter();
    low.type = 'lowshelf'; low.frequency.value = 650; low.gain.value = 0;
    var mid = ctx.createBiquadFilter();
    mid.type = 'peaking'; mid.frequency.value = 1250; mid.Q.value = 1.1; mid.gain.value = 0;
    var high = ctx.createBiquadFilter();
    high.type = 'highshelf'; high.frequency.value = 2400; high.gain.value = 0;
    low.connect(mid); mid.connect(high);
    return {
      inNode: low,
      outNode: high,
      set: function (amt) {
        var f = clamp(+amt || 0, -1, 1);
        low.gain.value = -f * 7.5;
        mid.gain.value = f * 2.5;
        high.gain.value = f * 7.5;
      }
    };
  }

  function makeRoboticCurve() {
    var n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / n - 1;
      c[i] = Math.tanh(x * 3.8) * 0.85 + Math.sin(x * Math.PI * 2) * 0.10;
    }
    return c;
  }

  function createVocalFlavorStage(ctx) {
    var inNode = ctx.createGain();
    var warm = ctx.createBiquadFilter();
    warm.type = 'peaking'; warm.frequency.value = 280; warm.Q.value = 0.9; warm.gain.value = 0;
    var pres = ctx.createBiquadFilter();
    pres.type = 'peaking'; pres.frequency.value = 3200; pres.Q.value = 1.0; pres.gain.value = 0;
    var robotRes = ctx.createBiquadFilter();
    robotRes.type = 'peaking'; robotRes.frequency.value = 1650; robotRes.Q.value = 4.2; robotRes.gain.value = 0;
    var air = ctx.createBiquadFilter();
    air.type = 'highshelf'; air.frequency.value = 9200; air.gain.value = 0;

    var cleanPath = ctx.createGain(); cleanPath.gain.value = 1.0;
    var satPath = ctx.createGain(); satPath.gain.value = 0.0;
    var shaper = ctx.createWaveShaper();
    shaper.curve = makeRoboticCurve();
    shaper.oversample = '2x';
    var outNode = ctx.createGain();

    inNode.connect(warm);
    warm.connect(pres);
    pres.connect(robotRes);
    robotRes.connect(air);
    air.connect(cleanPath);
    cleanPath.connect(outNode);
    air.connect(shaper);
    shaper.connect(satPath);
    satPath.connect(outNode);

    return {
      inNode: inNode,
      outNode: outNode,
      set: function (on, airAmt, character) {
        if (!on) {
          warm.gain.value = 0;
          pres.gain.value = 0;
          robotRes.gain.value = 0;
          air.gain.value = 0;
          cleanPath.gain.value = 1.0;
          satPath.gain.value = 0.0;
          return;
        }
        var a = clamp(+airAmt || 0, 0, 1);
        air.gain.value = a * 8.5;
        warm.gain.value = (character === 'warm') ? 3.2 : (character === 'silky' ? 2.0 : 0);
        pres.gain.value = (character === 'crisp') ? 2.6 : (character === 'bright' ? 3.6 : 0);
        var isRobotic = character === 'robotic';
        robotRes.gain.value = isRobotic ? 6.5 : 0;
        cleanPath.gain.value = isRobotic ? 0.62 : 1.0;
        satPath.gain.value = isRobotic ? 0.38 : 0.0;
      }
    };
  }

  /* ======================== WRAPPED WEB AUDIO STAGE BUILDERS ======================== */
  function createAutoTuneStage(ctx) {
    var inNode = ctx.createGain();
    var outNode = ctx.createGain();
    var dry = ctx.createGain();
    var wet = ctx.createGain();
    var formant = createFormantTilt(ctx);
    var flavor = createVocalFlavorStage(ctx);
    var harmonyStage = createPitchShiftStage(ctx);
    var harmGain = ctx.createGain();
    harmGain.gain.value = 0;

    inNode.connect(dry);
    dry.connect(outNode);
    formant.outNode.connect(flavor.inNode);
    flavor.outNode.connect(wet);
    wet.connect(outNode);
    flavor.outNode.connect(harmonyStage.inNode);
    harmonyStage.outNode.connect(harmGain);
    harmGain.connect(outNode);

    var core = createAutoTuneCore(ctx.sampleRate || 44100);
    var telemetry = core.telemetry;
    var workletNode = null;
    var workletPending = false;
    var spNode = null;
    var directConnected = false;
    var lastParams = null;

    function ensureActiveProcessor() {
      if (workletNode || spNode) return;
      if (isOfflineCtx(ctx)) {
        // OfflineAudioContext only (24-bit WAV bounce when Auto-Tune is enabled)
        if (typeof ctx.createScriptProcessor === 'function') {
          try {
            spNode = ctx.createScriptProcessor(1024, 1, 1);
            spNode.onaudioprocess = function (ev) {
              var inp = ev.inputBuffer.getChannelData(0);
              var out = ev.outputBuffer.getChannelData(0);
              processAutoTuneBlock(core, inp, out);
            };
            inNode.connect(spNode);
            spNode.connect(formant.inNode);
            return;
          } catch (e) {}
        }
        if (!directConnected) { directConnected = true; inNode.connect(formant.inNode); }
        return;
      }
      // Live AudioContext: NEVER use ScriptProcessorNode (causes Windows main-thread audio crackling).
      // Lazily attach AudioWorkletNode only when Auto-Tune is switched ON.
      if (workletPending) return;
      workletPending = true;
      if (!directConnected) { directConnected = true; inNode.connect(formant.inNode); }
      ensureWorklet(ctx).then(function (ok) {
        workletPending = false;
        if (!ok) return;
        try {
          var wn = new AudioWorkletNode(ctx, 'spark-autotune-proc', {
            numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1]
          });
          wn.port.onmessage = function (ev) {
            if (ev.data) {
              for (var k in ev.data) telemetry[k] = ev.data[k];
            }
          };
          if (directConnected) {
            try { inNode.disconnect(formant.inNode); } catch (e) {}
            directConnected = false;
          }
          inNode.connect(wn);
          wn.connect(formant.inNode);
          workletNode = wn;
          if (lastParams) wn.port.postMessage(lastParams);
        } catch (e) {}
      });
    }

    return {
      inNode: inNode,
      outNode: outNode,
      dry: dry,
      wet: wet,
      formant: formant,
      getTelemetry: function () { return telemetry; },
      apply: function (atCfg) {
        var on = !!(atCfg && atCfg.on);
        var mix = on ? clamp(+atCfg.mix, 0, 1) : 0;
        dry.gain.value = 1 - mix;
        wet.gain.value = mix;
        if (on && mix > 0.001) ensureActiveProcessor();
        formant.set(on ? (+atCfg.formant || 0) : 0);
        flavor.set(on, atCfg ? atCfg.air : 0, atCfg ? (atCfg.character || 'clean') : 'clean');

        // Parallel Harmony / Doubler branch
        var hId = (on && atCfg && atCfg.harmony) ? atCfg.harmony : 'off';
        var hMeta = AT_HARMONY_MODES.filter(function (x) { return x.id === hId; })[0] || AT_HARMONY_MODES[0];
        var hMix = (on && hId !== 'off') ? clamp((atCfg.harmonyMix != null ? +atCfg.harmonyMix : 0.55), 0, 1) : 0;
        harmGain.gain.value = hMix * 0.68;
        harmonyStage.apply({
          on: on && hId !== 'off' && hMix > 0.005,
          semitones: hMeta.semi,
          cents: hMeta.cents,
          formant: hMeta.formant,
          mix: 1.0
        });

        var key = atCfg.key || 0;
        var scale = atCfg.scale || 'Major';
        if (atCfg.followKey) {
          var sk = getSongKeyScale();
          key = sk.key;
          scale = sk.scale;
        }
        var mask = buildScaleMask(key, scale, atCfg.followKey ? null : atCfg.customMask);
        var msg = {
          on: on,
          mask: mask,
          retune: clamp(+atCfg.retune || 0, 0, 200),
          humanize: clamp(+atCfg.humanize || 0, 0, 1),
          transpose: clamp(parseInt(atCfg.transpose, 10) || 0, -12, 12),
          vibrato: clamp(+atCfg.vibrato || 0, 0, 1)
        };
        lastParams = msg;
        core.params = msg;
        if (workletNode) {
          try { workletNode.port.postMessage(msg); } catch (e) {}
        }
      }
    };
  }

  function createPitchShiftStage(ctx) {
    var inNode = ctx.createGain();
    var outNode = ctx.createGain();
    var dry = ctx.createGain();
    var wet = ctx.createGain();
    var formant = createFormantTilt(ctx);

    inNode.connect(dry);
    dry.connect(outNode);
    formant.outNode.connect(wet);
    wet.connect(outNode);

    var core = createPitchShiftCore(ctx.sampleRate || 44100);
    var workletNode = null;
    var workletPending = false;
    var spNode = null;
    var directConnected = false;
    var lastParams = null;

    function ensureActiveProcessor() {
      if (workletNode || spNode) return;
      if (isOfflineCtx(ctx)) {
        if (typeof ctx.createScriptProcessor === 'function') {
          try {
            spNode = ctx.createScriptProcessor(1024, 1, 1);
            spNode.onaudioprocess = function (ev) {
              var inp = ev.inputBuffer.getChannelData(0);
              var out = ev.outputBuffer.getChannelData(0);
              processPitchShiftBlock(core, inp, out);
            };
            inNode.connect(spNode);
            spNode.connect(formant.inNode);
            return;
          } catch (e) {}
        }
        if (!directConnected) { directConnected = true; inNode.connect(formant.inNode); }
        return;
      }
      // Live AudioContext: NEVER use ScriptProcessorNode; lazily attach AudioWorkletNode only when enabled.
      if (workletPending) return;
      workletPending = true;
      if (!directConnected) { directConnected = true; inNode.connect(formant.inNode); }
      ensureWorklet(ctx).then(function (ok) {
        workletPending = false;
        if (!ok) return;
        try {
          var wn = new AudioWorkletNode(ctx, 'spark-pitchshift-proc', {
            numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1]
          });
          if (directConnected) {
            try { inNode.disconnect(formant.inNode); } catch (e) {}
            directConnected = false;
          }
          inNode.connect(wn);
          wn.connect(formant.inNode);
          workletNode = wn;
          if (lastParams) wn.port.postMessage(lastParams);
        } catch (e) {}
      });
    }

    return {
      inNode: inNode,
      outNode: outNode,
      dry: dry,
      wet: wet,
      formant: formant,
      apply: function (psCfg) {
        var on = !!(psCfg && psCfg.on);
        var mix = on ? clamp(+psCfg.mix, 0, 1) : 0;
        dry.gain.value = 1 - mix;
        wet.gain.value = mix;
        if (on && mix > 0.001) ensureActiveProcessor();
        formant.set(on ? (+psCfg.formant || 0) : 0);

        var msg = {
          on: on,
          semitones: clamp(parseInt(psCfg.semitones, 10) || 0, -24, 24),
          cents: clamp(+psCfg.cents || 0, -100, 100)
        };
        lastParams = msg;
        core.params = msg;
        if (workletNode) {
          try { workletNode.port.postMessage(msg); } catch (e) {}
        }
      }
    };
  }

  /* ======================== OFFLINE PITCH MEASUREMENT & DSP VERIFICATION ======================== */
  function measureFundamentalHz(samples, sr, minHz, maxHz) {
    minHz = minHz || 65;
    maxHz = maxHz || 1400;
    // Steady-state slice (skip initial attack/ring fill)
    var start = Math.floor(samples.length * 0.42);
    var W = Math.min(2048, Math.floor((samples.length - start) / 2));
    if (W < 256) return 0;

    var tauMin = Math.max(12, Math.floor(sr / maxHz));
    var tauMax = Math.min(W - 2, Math.floor(sr / minHz));
    var cmnd = new Float32Array(tauMax + 1);
    cmnd[0] = 1;
    var runSum = 0;
    var bestTau = tauMin, bestVal = 1.0;

    for (var tau = 1; tau <= tauMax; tau++) {
      var d = 0;
      for (var j = 0; j < W; j++) {
        var delta = samples[start + j] - samples[start + j + tau];
        d += delta * delta;
      }
      runSum += d;
      var c = runSum > 1e-12 ? (d * tau / runSum) : 1.0;
      cmnd[tau] = c;
      if (tau >= tauMin && c < bestVal) { bestVal = c; bestTau = tau; }
    }

    var chosen = -1;
    for (var t = tauMin + 1; t < tauMax; t++) {
      if (cmnd[t] < 0.16 && cmnd[t] <= cmnd[t - 1] && cmnd[t] <= cmnd[t + 1]) { chosen = t; break; }
    }
    if (chosen < 0) chosen = bestTau;
    var x0 = chosen > 1 ? cmnd[chosen - 1] : cmnd[chosen];
    var x1 = cmnd[chosen];
    var x2 = chosen < tauMax ? cmnd[chosen + 1] : cmnd[chosen];
    var denom = 2 * (2 * x1 - x2 - x0);
    var shift = Math.abs(denom) > 1e-12 ? clamp((x2 - x0) / denom, -0.5, 0.5) : 0;
    return sr / (chosen + shift);
  }

  function renderPitchTest(mode, inputHz, cfg) {
    var OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OC) return Promise.resolve(null);
    var sr = 44100, dur = 0.65, len = Math.floor(sr * dur);

    function runOne(enabled) {
      var off = new OC(1, len, sr);
      var stage = mode === 'autotune' ? createAutoTuneStage(off) : createPitchShiftStage(off);
      var patch = {};
      if (cfg) { for (var k in cfg) patch[k] = cfg[k]; }
      patch.on = !!enabled;
      if (patch.mix === undefined) patch.mix = 1.0;
      stage.apply(patch);
      stage.outNode.connect(off.destination);

      // Rich vocal-like test tone (fundamental + gentle 2nd/3rd harmonics)
      var osc1 = off.createOscillator(); osc1.type = 'sine'; osc1.frequency.value = inputHz;
      var osc2 = off.createOscillator(); osc2.type = 'sine'; osc2.frequency.value = inputHz * 2;
      var g1 = off.createGain(); g1.gain.value = 0.55;
      var g2 = off.createGain(); g2.gain.value = 0.14;
      osc1.connect(g1); g1.connect(stage.inNode);
      osc2.connect(g2); g2.connect(stage.inNode);
      osc1.start(0); osc2.start(0);

      return off.startRendering().then(function (buf) {
        var d = buf.getChannelData(0);
        var rms = 0, s0 = Math.floor(len * 0.4), cnt = Math.floor(len * 0.5);
        for (var i = s0; i < s0 + cnt; i++) rms += d[i] * d[i];
        rms = Math.sqrt(rms / cnt);
        var hz = measureFundamentalHz(d, sr, 65, 1600);
        return { hz: hz, rms: rms };
      });
    }

    return Promise.all([runOne(false), runOne(true)]).then(function (res) {
      var byp = res[0], on = res[1];
      return {
        mode: mode,
        inputHz: inputHz,
        bypassedHz: byp.hz,
        processedHz: on.hz,
        bypassedRms: byp.rms,
        processedRms: on.rms,
        ratio: byp.hz > 0 ? (on.hz / byp.hz) : 0
      };
    });
  }

  window.sparkPitchFxV1 = {
    version: '1.0.0',
    KEYS: KEYS,
    SCALES: SCALES,
    SCALE_NAMES: SCALE_NAMES,
    AT_PRESETS: AT_PRESETS,
    AT_MODES: AT_PRESETS,
    AT_HARMONY_MODES: AT_HARMONY_MODES,
    LEGACY_AT_PRESETS: LEGACY_AT_PRESETS,
    PS_PRESETS: PS_PRESETS,
    mapSongScale: mapSongScale,
    getSongKeyScale: getSongKeyScale,
    buildScaleMask: buildScaleMask,
    midiToNoteName: midiToNoteName,
    midiToHz: midiToHz,
    hzToMidi: hzToMidi,
    quantizeMidi: quantizeMidi,
    ensureWorklet: ensureWorklet,
    createAutoTuneStage: createAutoTuneStage,
    createPitchShiftStage: createPitchShiftStage,
    measureFundamentalHz: measureFundamentalHz,
    renderAutoTuneTest: function (inputHz, atCfg) { return renderPitchTest('autotune', inputHz, atCfg); },
    renderPitchShiftTest: function (inputHz, psCfg) { return renderPitchTest('pitchshift', inputHz, psCfg); }
  };
})();
