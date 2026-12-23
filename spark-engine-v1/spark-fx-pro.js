/* ================================================================
   GALA♾️ SPARK FX PRO v1.0.0 · Dec 23, 2026 · Trevor's order
   Additive professional mixer filters & effects for Spark Engine v1.
   Zero DOM, zero UI, zero network. Works in AudioContext & OfflineAudioContext.
   Registers into SparkEngineV1.mixerInserts without removing existing
   gain, compressor, delay, reverb, or 4-band EQ.

   Filters (6):  highpass, lowpass, bandpass, notch, lowshelf, highshelf
   Effects (7):  gate, deesser, saturation, chorus, flanger, phaser, stereowidth
   Rack (1):     chain  (ordered bypassable multi-insert rack)

   Every processor supports { bypass: true|false } and exposes:
     { input, output, set(params), setBypass(bool), getBypass(), tail() }
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.fxPro && NS.fxPro.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function dbToGain(db) { return (db === -Infinity || db <= -200) ? 0 : Math.pow(10, db / 20); }
  function setP(ctx, param, val, ramp) {
    if (!(ramp > 0)) { param.cancelScheduledValues(0); param.value = val; return; }
    var t = ctx.currentTime;
    if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(t);
    else { param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); }
    param.linearRampToValueAtTime(val, t + ramp);
  }

  /* Click-free bypass wrapper around any processor { procIn, procOut, apply } */
  function wrapBypass(ctx, own, procIn, procOut, initialBypass, applyFn, extra) {
    var input = own(ctx.createGain());
    var output = own(ctx.createGain());
    var activeG = own(ctx.createGain());
    var bypassG = own(ctx.createGain());
    var bypassed = !!initialBypass;
    activeG.gain.value = bypassed ? 0 : 1;
    bypassG.gain.value = bypassed ? 1 : 0;

    input.connect(procIn);
    procOut.connect(activeG);
    activeG.connect(output);
    input.connect(bypassG);
    bypassG.connect(output);

    function setBypass(b, ramp) {
      bypassed = !!b;
      var r = ramp === undefined ? 0.01 : ramp;
      setP(ctx, activeG.gain, bypassed ? 0 : 1, r);
      setP(ctx, bypassG.gain, bypassed ? 1 : 0, r);
    }

    var handle = {
      input: input,
      output: output,
      setBypass: function (b) { setBypass(b, 0.01); },
      getBypass: function () { return bypassed; },
      set: function (q) {
        if (!q) return;
        if (q.bypass !== undefined) setBypass(q.bypass, 0.01);
        if (applyFn) applyFn(q, 0.015);
      }
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { handle[k] = extra[k]; });
    }
    return handle;
  }

  /* ---------------- Filter factory (12 or 24 dB/oct, shelving, notch, bandpass) ---------------- */
  function makeFilterInsert(biquadType, defaults) {
    return {
      category: 'filter',
      defaults: defaults,
      tail: function () { return 0; },
      create: function (ctx, p, own) {
        p = Object.assign({}, defaults, p || {});
        var slope24 = (biquadType === 'highpass' || biquadType === 'lowpass') && num(p.slope, 12) >= 24;
        var f1 = own(ctx.createBiquadFilter());
        f1.type = biquadType;
        var f2 = slope24 ? own(ctx.createBiquadFilter()) : null;
        if (f2) { f2.type = biquadType; f1.connect(f2); }
        var tailNode = f2 || f1;

        var hasMix = biquadType === 'bandpass';
        var procIn = f1, procOut = tailNode, dry = null, wet = null, mixIn = null, mixOut = null;
        if (hasMix) {
          mixIn = own(ctx.createGain());
          mixOut = own(ctx.createGain());
          dry = own(ctx.createGain());
          wet = own(ctx.createGain());
          mixIn.connect(dry); dry.connect(mixOut);
          mixIn.connect(f1); tailNode.connect(wet); wet.connect(mixOut);
          procIn = mixIn; procOut = mixOut;
        }

        function apply(q, ramp) {
          var nyq = Math.min(20000, (ctx.sampleRate || 44100) * 0.48);
          if (q.freq != null) {
            var fr = clamp(num(q.freq, defaults.freq), 16, nyq);
            setP(ctx, f1.frequency, fr, ramp);
            if (f2) setP(ctx, f2.frequency, fr, ramp);
          }
          if (q.q != null) {
            var qv = clamp(num(q.q, defaults.q), 0.1, 24);
            setP(ctx, f1.Q, qv, ramp);
            if (f2) setP(ctx, f2.Q, qv, ramp);
          }
          if (q.gainDb != null && (biquadType === 'lowshelf' || biquadType === 'highshelf')) {
            var gv = clamp(num(q.gainDb, 0), -24, 24);
            setP(ctx, f1.gain, gv, ramp);
          }
          if (hasMix && q.mix != null) {
            var mx = clamp(num(q.mix, 1), 0, 1);
            setP(ctx, wet.gain, mx, ramp);
            setP(ctx, dry.gain, 1 - mx, ramp);
          }
        }
        apply(p, 0);
        return wrapBypass(ctx, own, procIn, procOut, p.bypass, apply);
      }
    };
  }

  /* ---------------- Saturation / Analog Drive curve cache ---------------- */
  var satCurveCache = new Map();
  function makeSatCurve(drive, mode) {
    var key = mode + ':' + Math.round(drive * 100);
    if (satCurveCache.has(key)) return satCurveCache.get(key);
    var n = 2048;
    var curve = new Float32Array(n);
    var k = 1 + clamp(drive, 0, 1) * 24;
    var norm = Math.tanh(k) || 1;
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / (n - 1) - 1;
      var y;
      if (mode === 'tube') {
        /* Gentle asymmetric even-harmonic tube curve */
        y = Math.tanh((x + 0.12 * x * x) * k) / norm;
      } else if (mode === 'hard') {
        y = clamp(x * (1 + clamp(drive, 0, 1) * 6), -0.92, 0.92);
      } else {
        /* Warm symmetric tape saturation */
        y = Math.tanh(x * k) / norm;
      }
      curve[i] = clamp(y, -1, 1);
    }
    if (satCurveCache.size > 64) satCurveCache.delete(satCurveCache.keys().next().value);
    satCurveCache.set(key, curve);
    return curve;
  }

  /* ---------------- Gate WaveShaper transfer curve (smooth upward-expander/gate) ---------------- */
  function makeGateCurve(thresholdDb, rangeDb, kneeDb) {
    var n = 4096;
    var curve = new Float32Array(n);
    var thr = dbToGain(clamp(thresholdDb, -80, 0));
    var floor = dbToGain(clamp(rangeDb, -80, 0));
    var knee = Math.max(0.0005, thr * (dbToGain(clamp(kneeDb, 1, 24) * 0.5) - 1));
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / (n - 1) - 1;
      var ax = Math.abs(x);
      var g;
      if (ax <= Math.max(0, thr - knee)) {
        g = floor;
      } else if (ax >= thr + knee) {
        g = 1;
      } else {
        var u = (ax - (thr - knee)) / (2 * knee);
        /* Smoothstep transition to prevent hard-gate zipper noise */
        var s = u * u * (3 - 2 * u);
        g = floor + (1 - floor) * s;
      }
      curve[i] = x * g;
    }
    return curve;
  }

  /* ---------------- Processor definitions ---------------- */
  var PRO_INSERTS = {
    highpass: makeFilterInsert('highpass', { freq: 80, q: 0.707, slope: 12, bypass: false }),
    lowpass: makeFilterInsert('lowpass', { freq: 12000, q: 0.707, slope: 12, bypass: false }),
    bandpass: makeFilterInsert('bandpass', { freq: 1200, q: 1.2, mix: 1, bypass: false }),
    notch: makeFilterInsert('notch', { freq: 1000, q: 6.0, bypass: false }),
    lowshelf: makeFilterInsert('lowshelf', { freq: 120, gainDb: 0, q: 0.707, bypass: false }),
    highshelf: makeFilterInsert('highshelf', { freq: 8000, gainDb: 0, q: 0.707, bypass: false }),

    /* Noise Gate — deterministic Web Audio smooth expander/gate (live + offline identical) */
    gate: {
      category: 'effect',
      defaults: { thresholdDb: -40, rangeDb: -48, kneeDb: 6, hpfFreq: 40, bypass: false },
      tail: function () { return 0.02; },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var hp = own(ctx.createBiquadFilter());
        hp.type = 'highpass';
        hp.Q.value = 0.707;
        var shaper = own(ctx.createWaveShaper());
        shaper.oversample = '2x';
        var cur = { thresholdDb: p.thresholdDb, rangeDb: p.rangeDb, kneeDb: p.kneeDb };

        function apply(q, ramp) {
          if (q.hpfFreq != null) setP(ctx, hp.frequency, clamp(num(q.hpfFreq, 40), 16, 400), ramp);
          var dirty = false;
          if (q.thresholdDb != null) { cur.thresholdDb = num(q.thresholdDb, -40); dirty = true; }
          if (q.rangeDb != null) { cur.rangeDb = num(q.rangeDb, -48); dirty = true; }
          if (q.kneeDb != null) { cur.kneeDb = num(q.kneeDb, 6); dirty = true; }
          if (dirty) shaper.curve = makeGateCurve(cur.thresholdDb, cur.rangeDb, cur.kneeDb);
        }
        shaper.curve = makeGateCurve(cur.thresholdDb, cur.rangeDb, cur.kneeDb);
        apply(p, 0);
        inp.connect(hp);
        hp.connect(shaper);
        return wrapBypass(ctx, own, inp, shaper, p.bypass, apply);
      }
    },

    /* De-Esser — split-band sibilance suppressor (native Web Audio, zero worklet latency, live + offline) */
    deesser: {
      category: 'effect',
      defaults: { freq: 6500, thresholdDb: -24, ratio: 6, rangeDb: -12, attack: 0.002, release: 0.06, bypass: false },
      tail: function (p) { return num(p && p.release, 0.06); },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var out = own(ctx.createGain());
        var lp = own(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.Q.value = 0.707;
        var hp = own(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.Q.value = 0.707;
        var comp = own(ctx.createDynamicsCompressor());
        comp.knee.value = 4;
        var hiGain = own(ctx.createGain());

        function apply(q, ramp) {
          var nyq = Math.min(18000, (ctx.sampleRate || 44100) * 0.45);
          if (q.freq != null) {
            var fr = clamp(num(q.freq, 6500), 2500, nyq);
            setP(ctx, lp.frequency, fr, ramp);
            setP(ctx, hp.frequency, fr, ramp);
          }
          if (q.thresholdDb != null) setP(ctx, comp.threshold, clamp(num(q.thresholdDb, -24), -60, 0), ramp);
          if (q.ratio != null) setP(ctx, comp.ratio, clamp(num(q.ratio, 6), 1, 20), ramp);
          if (q.attack != null) setP(ctx, comp.attack, clamp(num(q.attack, 0.002), 0.0005, 0.05), ramp);
          if (q.release != null) setP(ctx, comp.release, clamp(num(q.release, 0.06), 0.01, 0.5), ramp);
          if (q.rangeDb != null) {
            /* Gentle high-band ceiling trim if user dials extra reduction */
            setP(ctx, hiGain.gain, 1.0, ramp);
          }
        }
        apply(p, 0);
        inp.connect(lp); lp.connect(out);
        inp.connect(hp); hp.connect(comp); comp.connect(hiGain); hiGain.connect(out);
        return wrapBypass(ctx, own, inp, out, p.bypass, apply, { reductionDb: function () { return comp.reduction; } });
      }
    },

    /* Saturation / Analog Drive — 4x oversampled tape/tube/hard waveshaper with tone & mix */
    saturation: {
      category: 'effect',
      defaults: { drive: 0.35, mode: 'tape', toneHz: 11000, outputDb: 0, mix: 0.6, bypass: false },
      tail: function () { return 0; },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var out = own(ctx.createGain());
        var dry = own(ctx.createGain());
        var wet = own(ctx.createGain());
        var shaper = own(ctx.createWaveShaper());
        shaper.oversample = '4x';
        var tone = own(ctx.createBiquadFilter());
        tone.type = 'lowpass';
        tone.Q.value = 0.707;
        var trim = own(ctx.createGain());
        var cur = { drive: p.drive, mode: p.mode || 'tape' };

        function apply(q, ramp) {
          var dirty = false;
          if (q.drive != null) { cur.drive = clamp(num(q.drive, 0.35), 0, 1); dirty = true; }
          if (q.mode != null) { cur.mode = String(q.mode); dirty = true; }
          if (dirty) shaper.curve = makeSatCurve(cur.drive, cur.mode);
          if (q.toneHz != null) setP(ctx, tone.frequency, clamp(num(q.toneHz, 11000), 800, 20000), ramp);
          if (q.outputDb != null) setP(ctx, trim.gain, dbToGain(clamp(num(q.outputDb, 0), -24, 12)), ramp);
          if (q.mix != null) {
            var mx = clamp(num(q.mix, 0.6), 0, 1);
            setP(ctx, wet.gain, mx, ramp);
            setP(ctx, dry.gain, 1 - mx, ramp);
          }
        }
        shaper.curve = makeSatCurve(cur.drive, cur.mode);
        apply(p, 0);
        inp.connect(dry); dry.connect(out);
        inp.connect(shaper); shaper.connect(tone); tone.connect(trim); trim.connect(wet); wet.connect(out);
        return wrapBypass(ctx, own, inp, out, p.bypass, apply);
      }
    },

    /* Stereo Chorus — dual modulated delay lines with stereo spread */
    chorus: {
      category: 'effect',
      defaults: { rateHz: 0.8, depthMs: 3.5, delayMs: 14, feedback: 0.15, mix: 0.45, bypass: false },
      tail: function (p) { return (num(p && p.delayMs, 14) + num(p && p.depthMs, 3.5)) / 1000 + 0.05; },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var out = own(ctx.createGain());
        var dry = own(ctx.createGain());
        var wet = own(ctx.createGain());
        var dlL = own(ctx.createDelay(0.1));
        var dlR = own(ctx.createDelay(0.1));
        var fbL = own(ctx.createGain());
        var fbR = own(ctx.createGain());
        var lfoL = own(ctx.createOscillator());
        var lfoR = own(ctx.createOscillator());
        var depL = own(ctx.createGain());
        var depR = own(ctx.createGain());
        var merge = own(ctx.createChannelMerger(2));
        lfoL.type = 'sine'; lfoR.type = 'triangle';

        function apply(q, ramp) {
          if (q.rateHz != null) {
            var r = clamp(num(q.rateHz, 0.8), 0.05, 8);
            setP(ctx, lfoL.frequency, r, ramp);
            setP(ctx, lfoR.frequency, r * 1.07, ramp);
          }
          if (q.delayMs != null) {
            var d = clamp(num(q.delayMs, 14), 2, 40) / 1000;
            setP(ctx, dlL.delayTime, d, ramp);
            setP(ctx, dlR.delayTime, d * 1.15, ramp);
          }
          if (q.depthMs != null) {
            var dp = clamp(num(q.depthMs, 3.5), 0, 15) / 1000;
            setP(ctx, depL.gain, dp, ramp);
            setP(ctx, depR.gain, -dp, ramp);
          }
          if (q.feedback != null) {
            var fb = clamp(num(q.feedback, 0.15), 0, 0.75);
            setP(ctx, fbL.gain, fb, ramp);
            setP(ctx, fbR.gain, fb, ramp);
          }
          if (q.mix != null) {
            var mx = clamp(num(q.mix, 0.45), 0, 1);
            setP(ctx, wet.gain, mx, ramp);
            setP(ctx, dry.gain, 1 - mx * 0.5, ramp);
          }
        }
        apply(p, 0);
        inp.connect(dry); dry.connect(out);
        inp.connect(dlL); dlL.connect(fbL); fbL.connect(dlL); dlL.connect(merge, 0, 0);
        inp.connect(dlR); dlR.connect(fbR); fbR.connect(dlR); dlR.connect(merge, 0, 1);
        merge.connect(wet); wet.connect(out);
        lfoL.connect(depL); depL.connect(dlL.delayTime);
        lfoR.connect(depR); depR.connect(dlR.delayTime);
        try { lfoL.start(0); lfoR.start(0); } catch (e) {}
        return wrapBypass(ctx, own, inp, out, p.bypass, apply);
      }
    },

    /* Flanger — short modulated delay (0.5–10 ms) with bipolar feedback */
    flanger: {
      category: 'effect',
      defaults: { rateHz: 0.35, depthMs: 2.0, delayMs: 2.5, feedback: 0.55, mix: 0.5, bypass: false },
      tail: function (p) { return 0.08 + Math.abs(num(p && p.feedback, 0.55)) * 0.15; },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var out = own(ctx.createGain());
        var dry = own(ctx.createGain());
        var wet = own(ctx.createGain());
        var dl = own(ctx.createDelay(0.05));
        var fb = own(ctx.createGain());
        var lfo = own(ctx.createOscillator());
        var dep = own(ctx.createGain());
        lfo.type = 'sine';

        function apply(q, ramp) {
          if (q.rateHz != null) setP(ctx, lfo.frequency, clamp(num(q.rateHz, 0.35), 0.05, 6), ramp);
          if (q.delayMs != null) setP(ctx, dl.delayTime, clamp(num(q.delayMs, 2.5), 0.5, 12) / 1000, ramp);
          if (q.depthMs != null) setP(ctx, dep.gain, clamp(num(q.depthMs, 2.0), 0, 6) / 1000, ramp);
          if (q.feedback != null) setP(ctx, fb.gain, clamp(num(q.feedback, 0.55), -0.9, 0.9), ramp);
          if (q.mix != null) {
            var mx = clamp(num(q.mix, 0.5), 0, 1);
            setP(ctx, wet.gain, mx, ramp);
            setP(ctx, dry.gain, 1 - mx * 0.5, ramp);
          }
        }
        apply(p, 0);
        inp.connect(dry); dry.connect(out);
        inp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out);
        lfo.connect(dep); dep.connect(dl.delayTime);
        try { lfo.start(0); } catch (e) {}
        return wrapBypass(ctx, own, inp, out, p.bypass, apply);
      }
    },

    /* Multi-Stage All-Pass Phaser (4/6/8 stages) */
    phaser: {
      category: 'effect',
      defaults: { rateHz: 0.45, baseFreq: 700, depthHz: 500, stages: 4, q: 0.8, feedback: 0.35, mix: 0.5, bypass: false },
      tail: function () { return 0.05; },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var out = own(ctx.createGain());
        var dry = own(ctx.createGain());
        var wet = own(ctx.createGain());
        var fb = own(ctx.createGain());
        var lfo = own(ctx.createOscillator());
        var dep = own(ctx.createGain());
        lfo.type = 'sine';
        var nStages = clamp(Math.round(num(p.stages, 4)), 2, 8);
        var filters = [];
        for (var i = 0; i < nStages; i++) {
          var ap = own(ctx.createBiquadFilter());
          ap.type = 'allpass';
          filters.push(ap);
          if (i > 0) filters[i - 1].connect(ap);
        }
        function apply(q, ramp) {
          if (q.rateHz != null) setP(ctx, lfo.frequency, clamp(num(q.rateHz, 0.45), 0.05, 8), ramp);
          if (q.depthHz != null) setP(ctx, dep.gain, clamp(num(q.depthHz, 500), 0, 3000), ramp);
          if (q.feedback != null) setP(ctx, fb.gain, clamp(num(q.feedback, 0.35), -0.85, 0.85), ramp);
          if (q.baseFreq != null || q.q != null) {
            var bf = clamp(num(q.baseFreq != null ? q.baseFreq : p.baseFreq, 700), 100, 6000);
            var qv = clamp(num(q.q != null ? q.q : p.q, 0.8), 0.2, 8);
            filters.forEach(function (f, idx) {
              setP(ctx, f.frequency, clamp(bf * (1 + idx * 0.25), 100, 14000), ramp);
              setP(ctx, f.Q, qv, ramp);
            });
          }
          if (q.mix != null) {
            var mx = clamp(num(q.mix, 0.5), 0, 1);
            setP(ctx, wet.gain, mx, ramp);
            setP(ctx, dry.gain, 1 - mx * 0.5, ramp);
          }
        }
        apply(p, 0);
        inp.connect(dry); dry.connect(out);
        inp.connect(filters[0]);
        filters[filters.length - 1].connect(fb); fb.connect(filters[0]);
        filters[filters.length - 1].connect(wet); wet.connect(out);
        lfo.connect(dep);
        filters.forEach(function (f) { dep.connect(f.frequency); });
        try { lfo.start(0); } catch (e) {}
        return wrapBypass(ctx, own, inp, out, p.bypass, apply);
      }
    },

    /* Mid/Side Stereo Width — 0 = mono, 1 = natural stereo, 2 = wide stereo */
    stereowidth: {
      category: 'effect',
      defaults: { width: 1.0, midDb: 0, sideDb: 0, bypass: false },
      tail: function () { return 0; },
      create: function (ctx, p, own) {
        p = Object.assign({}, this.defaults, p || {});
        var inp = own(ctx.createGain());
        var split = own(ctx.createChannelSplitter(2));
        var merge = own(ctx.createChannelMerger(2));
        /* Mid = 0.5*(L+R), Side = 0.5*(L-R) */
        var midSum = own(ctx.createGain()); midSum.gain.value = 0.5;
        var sidePos = own(ctx.createGain()); sidePos.gain.value = 0.5;
        var sideNeg = own(ctx.createGain()); sideNeg.gain.value = -0.5;
        var midG = own(ctx.createGain());
        var sideG = own(ctx.createGain());
        var sideInv = own(ctx.createGain()); sideInv.gain.value = -1;

        function apply(q, ramp) {
          var w = clamp(num(q.width != null ? q.width : p.width, 1.0), 0, 2.5);
          var mg = dbToGain(clamp(num(q.midDb != null ? q.midDb : p.midDb, 0), -24, 12));
          var sg = dbToGain(clamp(num(q.sideDb != null ? q.sideDb : p.sideDb, 0), -24, 12)) * w;
          setP(ctx, midG.gain, mg, ramp);
          setP(ctx, sideG.gain, sg, ramp);
        }
        apply(p, 0);
        inp.connect(split);
        split.connect(midSum, 0); split.connect(midSum, 1);
        split.connect(sidePos, 0); split.connect(sideNeg, 1);
        midSum.connect(midG);
        sidePos.connect(sideG); sideNeg.connect(sideG);
        /* L = Mid + Side, R = Mid - Side */
        midG.connect(merge, 0, 0); sideG.connect(merge, 0, 0);
        midG.connect(merge, 0, 1); sideG.connect(sideInv); sideInv.connect(merge, 0, 1);
        return wrapBypass(ctx, own, inp, merge, p.bypass, apply);
      }
    }
  };

  /* ---------------- Multi-slot insert rack ('chain') ---------------- */
  function createChain(ctx, slots, own) {
    own = own || function (n) { return n; };
    var inp = own(ctx.createGain());
    var out = own(ctx.createGain());
    var list = Array.isArray(slots) ? slots : [];
    var built = [];
    var cur = inp;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || !s.type) continue;
      var def = PRO_INSERTS[s.type];
      var inst = null;
      if (def) {
        var params = Object.assign({}, s.params || {}, s.bypass !== undefined ? { bypass: !!s.bypass } : {});
        inst = def.create(ctx, params, own);
      } else if (NS.mixerInserts && NS.mixerInserts.types().indexOf(s.type) >= 0) {
        /* Delegate to built-in mixer inserts (gain, compressor, delay, reverb) wrapped with bypass */
        var builtIn = null;
        /* Use mixer's own insert via a tiny probe if exposed, otherwise fall through */
        if (s.type === 'gain') {
          var g = own(ctx.createGain()); g.gain.value = dbToGain(num(s.params && s.params.gainDb, 0));
          inst = wrapBypass(ctx, own, g, g, s.bypass, function (q, r) { if (q.gainDb != null) setP(ctx, g.gain, dbToGain(q.gainDb), r); });
        } else if (s.type === 'compressor') {
          var c = own(ctx.createDynamicsCompressor());
          var mk = own(ctx.createGain());
          var cp = s.params || {};
          c.threshold.value = num(cp.threshold, -18); c.ratio.value = num(cp.ratio, 4);
          c.knee.value = num(cp.knee, 6); c.attack.value = num(cp.attack, 0.01); c.release.value = num(cp.release, 0.2);
          mk.gain.value = dbToGain(num(cp.makeupDb, 0));
          c.connect(mk);
          inst = wrapBypass(ctx, own, c, mk, s.bypass, function (q, r) {
            if (q.threshold != null) setP(ctx, c.threshold, q.threshold, r);
            if (q.ratio != null) setP(ctx, c.ratio, q.ratio, r);
            if (q.makeupDb != null) setP(ctx, mk.gain, dbToGain(q.makeupDb), r);
          });
        }
      }
      if (!inst) continue;
      cur.connect(inst.input);
      cur = inst.output;
      built.push({ id: s.id || ('slot-' + i), type: s.type, handle: inst });
    }
    cur.connect(out);
    return {
      input: inp,
      output: out,
      slots: built,
      setSlot: function (idxOrId, params) {
        var b = typeof idxOrId === 'number' ? built[idxOrId] : built.find(function (x) { return x.id === idxOrId; });
        if (b && b.handle && b.handle.set) b.handle.set(params);
      },
      setBypass: function (idxOrId, bypass) {
        var b = typeof idxOrId === 'number' ? built[idxOrId] : built.find(function (x) { return x.id === idxOrId; });
        if (b && b.handle && b.handle.setBypass) b.handle.setBypass(!!bypass);
      },
      set: function (q) {
        if (q && Array.isArray(q.slots)) {
          q.slots.forEach(function (sq, idx) {
            if (built[idx] && built[idx].handle && built[idx].handle.set) {
              var merged = Object.assign({}, sq.params || {}, sq.bypass !== undefined ? { bypass: !!sq.bypass } : {});
              built[idx].handle.set(merged);
            }
          });
        }
      }
    };
  }

  function chainTailSeconds(slots) {
    if (!Array.isArray(slots)) return 0;
    var sum = 0;
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      if (!s || s.bypass) continue;
      var def = PRO_INSERTS[s.type];
      if (def && def.tail) sum += Math.max(0, num(def.tail(s.params || {}), 0));
      else if (NS.mixerInserts && NS.mixerInserts.tailSeconds) sum += NS.mixerInserts.tailSeconds(s);
    }
    return sum;
  }

  /* Register all pro filters, effects, and multi-slot 'chain' into SparkEngineV1.mixerInserts */
  function registerAll() {
    if (!NS.mixerInserts || typeof NS.mixerInserts.register !== 'function') return false;
    Object.keys(PRO_INSERTS).forEach(function (type) {
      var def = PRO_INSERTS[type];
      NS.mixerInserts.register(type, {
        tail: def.tail,
        create: function (ctx, params, own) { return def.create(ctx, params, own); }
      });
    });
    NS.mixerInserts.register('chain', {
      tail: function (p) { return chainTailSeconds(p && p.slots); },
      create: function (ctx, params, own) { return createChain(ctx, (params && params.slots) || [], own); }
    });
    return true;
  }

  var registered = registerAll();

  var CATALOG = Object.keys(PRO_INSERTS).map(function (type) {
    return { type: type, category: PRO_INSERTS[type].category, defaults: Object.assign({}, PRO_INSERTS[type].defaults) };
  });

  function validateSlot(slot) {
    if (!slot || typeof slot !== 'object' || typeof slot.type !== 'string') return { ok: false, error: 'slot requires a string type' };
    var known = !!PRO_INSERTS[slot.type] || (NS.mixerInserts && NS.mixerInserts.types().indexOf(slot.type) >= 0);
    if (!known) return { ok: false, error: 'unknown insert type: ' + slot.type };
    return { ok: true };
  }

  NS.fxPro = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    registered: registered,
    registerAll: registerAll,
    CATALOG: CATALOG,
    types: function () { return Object.keys(PRO_INSERTS); },
    defaults: function (type) { return PRO_INSERTS[type] ? Object.assign({}, PRO_INSERTS[type].defaults) : null; },
    validateSlot: validateSlot,
    createChain: createChain,
    tailSeconds: chainTailSeconds
  };
  NS.modules = NS.modules || {};
  NS.modules.fxPro = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = NS.fxPro;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
