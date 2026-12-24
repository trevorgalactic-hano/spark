/* ================================================================
   GALA♾️ SPARK COMP & PUNCH v1.0.0 · Dec 23, 2026 · Trevor's order
   Non-destructive take comping and sample-accurate punch-in / punch-out
   with equal-power cosine crossfades at every join and punch boundary.
   Zero DOM, zero UI, zero network. Works in Browser, Worker, and Node.
   Schedules identically onto AudioContext (live) and OfflineAudioContext (export).
   ================================================================ */
(function (root) {
  'use strict';
  var NS = root.SparkEngineV1 = root.SparkEngineV1 || {};
  if (NS.comp && NS.comp.version === '1.0.0') return;

  var VERSION = '1.0.0';
  var DATE = 'Dec 23, 2026';
  var ORDER = "Trevor's order";
  var DEFAULT_XFADE_MS = 10;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function uid(prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Equal-power cosine fade curves: fadeIn^2 + fadeOut^2 === 1 at every sample */
  function makeFadeInCurve(n) {
    var out = new Float32Array(Math.max(2, n));
    for (var i = 0; i < out.length; i++) {
      var u = i / (out.length - 1);
      out[i] = Math.sin(u * Math.PI * 0.5);
    }
    return out;
  }
  function makeFadeOutCurve(n) {
    var out = new Float32Array(Math.max(2, n));
    for (var i = 0; i < out.length; i++) {
      var u = i / (out.length - 1);
      out[i] = Math.cos(u * Math.PI * 0.5);
    }
    return out;
  }

  /* Create a new non-destructive Take Folder / Comp Track */
  function createComp(opts) {
    opts = opts || {};
    return {
      format: 'spark-comp',
      version: 1,
      id: opts.id || uid('comp'),
      trackId: opts.trackId || uid('trk'),
      name: String(opts.name || 'Vocal Comp'),
      sampleRate: num(opts.sampleRate, 44100),
      xfadeMs: clamp(num(opts.xfadeMs, DEFAULT_XFADE_MS), 1, 500),
      takes: [],   /* { id, name, audioKey, sampleRate, channels, frames, durationSec, offsetSec, gain, mute, createdAt, punchMeta } */
      regions: []  /* { id, takeId, startSec, endSec, takeOffsetSec, gain, xfadeInMs, xfadeOutMs } */
    };
  }

  /* Add a take to the take folder (non-destructive; optionally activates full span if first take) */
  function addTake(comp, takeMeta, opts) {
    opts = opts || {};
    var sr = num(takeMeta.sampleRate, comp.sampleRate || 44100);
    var frames = Math.max(0, Math.round(num(takeMeta.frames, 0)));
    var dur = frames > 0 ? frames / sr : Math.max(0, num(takeMeta.durationSec, 0));
    var tk = {
      id: takeMeta.id || uid('take'),
      name: String(takeMeta.name || ('Take ' + (comp.takes.length + 1))),
      audioKey: takeMeta.audioKey || takeMeta.id || uid('aud'),
      sampleRate: sr,
      channels: clamp(Math.round(num(takeMeta.channels, 1)), 1, 8),
      frames: frames,
      durationSec: dur,
      offsetSec: num(takeMeta.offsetSec, 0),
      gain: num(takeMeta.gain, 1.0),
      mute: !!takeMeta.mute,
      createdAt: takeMeta.createdAt || new Date().toISOString(),
      punchMeta: takeMeta.punchMeta || null
    };
    comp.takes.push(tk);
    if (opts.activate || (comp.regions.length === 0 && opts.activate !== false && dur > 0)) {
      selectRegion(comp, tk.id, tk.offsetSec, tk.offsetSec + dur, {
        takeOffsetSec: 0,
        xfadeMs: opts.xfadeMs !== undefined ? opts.xfadeMs : comp.xfadeMs
      });
    }
    return tk;
  }

  /* Non-destructively assign timeline span [startSec, endSec] to takeId.
     Splits/trims any existing overlapping regions and keeps regions sorted. */
  function selectRegion(comp, takeId, startSec, endSec, opts) {
    opts = opts || {};
    var tk = comp.takes.find(function (t) { return t.id === takeId; });
    if (!tk) throw new Error('Unknown takeId: ' + takeId);
    var s = Math.max(0, num(startSec, 0));
    var e = num(endSec, s);
    if (!(e > s)) throw new Error('Region endSec must be greater than startSec');
    var xf = clamp(num(opts.xfadeMs, comp.xfadeMs || DEFAULT_XFADE_MS), 0, 500);
    var takeOff = opts.takeOffsetSec !== undefined ? Math.max(0, num(opts.takeOffsetSec, 0)) : Math.max(0, s - (tk.offsetSec || 0));

    var next = [];
    for (var i = 0; i < comp.regions.length; i++) {
      var r = comp.regions[i];
      if (r.endSec <= s + 1e-9 || r.startSec >= e - 1e-9) {
        next.push(r);
      } else {
        /* Left remainder */
        if (r.startSec < s - 1e-9) {
          next.push({
            id: uid('reg'), takeId: r.takeId, startSec: r.startSec, endSec: s,
            takeOffsetSec: r.takeOffsetSec, gain: r.gain, xfadeInMs: r.xfadeInMs, xfadeOutMs: xf
          });
        }
        /* Right remainder */
        if (r.endSec > e + 1e-9) {
          var trim = e - r.startSec;
          next.push({
            id: uid('reg'), takeId: r.takeId, startSec: e, endSec: r.endSec,
            takeOffsetSec: r.takeOffsetSec + trim, gain: r.gain, xfadeInMs: xf, xfadeOutMs: r.xfadeOutMs
          });
        }
      }
    }
    var inserted = {
      id: opts.id || uid('reg'),
      takeId: takeId,
      startSec: s,
      endSec: e,
      takeOffsetSec: takeOff,
      gain: num(opts.gain, 1.0),
      xfadeInMs: clamp(num(opts.xfadeInMs, xf), 0, 500),
      xfadeOutMs: clamp(num(opts.xfadeOutMs, xf), 0, 500)
    };
    next.push(inserted);
    next.sort(function (a, b) { return a.startSec - b.startSec; });
    comp.regions = next;
    return inserted;
  }

  /* Plan a punch-in / punch-out recording pass (supports seconds or bars/beats) */
  function planPunch(opts) {
    opts = opts || {};
    var sr = num(opts.sampleRate, 44100);
    var bpm = num(opts.bpm, 120);
    var beatsPerBar = num(opts.beatsPerBar, 4);
    var secPerBeat = 60 / bpm;
    var secPerBar = secPerBeat * beatsPerBar;

    var inSec = opts.punchInSec !== undefined ? num(opts.punchInSec, 0)
      : (opts.punchInBar !== undefined ? Math.max(0, (num(opts.punchInBar, 1) - 1) * secPerBar) : 0);
    var outSec = opts.punchOutSec !== undefined ? num(opts.punchOutSec, inSec + secPerBar)
      : (opts.punchOutBar !== undefined ? Math.max(inSec + 0.05, (num(opts.punchOutBar, 2) - 1) * secPerBar) : inSec + secPerBar);

    if (!(outSec > inSec)) throw new Error('punchOut must be after punchIn');

    var preRollSec = opts.preRollSec !== undefined ? Math.max(0, num(opts.preRollSec, 0))
      : (opts.preRollBars !== undefined ? Math.max(0, num(opts.preRollBars, 1) * secPerBar) : Math.min(inSec, secPerBar));
    var postRollSec = opts.postRollSec !== undefined ? Math.max(0, num(opts.postRollSec, 0.25)) : 0.25;
    var xfadeMs = clamp(num(opts.xfadeMs, DEFAULT_XFADE_MS), 1, 200);
    var xfadeSec = xfadeMs / 1000;
    var latencyOffsetSec = Math.max(0, num(opts.latencyOffsetSec, 0));

    var transportStartSec = Math.max(0, inSec - preRollSec);
    var captureStartSec = Math.max(0, inSec - xfadeSec);
    var captureEndSec = outSec + xfadeSec + postRollSec;

    return {
      sampleRate: sr,
      bpm: bpm,
      punchInSec: inSec,
      punchOutSec: outSec,
      durationSec: outSec - inSec,
      preRollSec: inSec - transportStartSec,
      postRollSec: postRollSec,
      transportStartSec: transportStartSec,
      captureStartSec: captureStartSec,
      captureEndSec: captureEndSec,
      xfadeMs: xfadeMs,
      xfadeFrames: Math.max(1, Math.round(xfadeSec * sr)),
      inFrame: Math.round(inSec * sr),
      outFrame: Math.round(outSec * sr),
      latencyOffsetSec: latencyOffsetSec,
      latencyOffsetFrames: Math.round(latencyOffsetSec * sr)
    };
  }

  /* Non-destructively insert a recorded punch take into a Comp Track */
  function commitPunchToComp(comp, punchPlan, punchTakeMeta) {
    var meta = Object.assign({}, punchTakeMeta, {
      offsetSec: punchPlan.captureStartSec,
      punchMeta: {
        punchInSec: punchPlan.punchInSec,
        punchOutSec: punchPlan.punchOutSec,
        preRollSec: punchPlan.preRollSec,
        xfadeMs: punchPlan.xfadeMs,
        latencyOffsetSec: punchPlan.latencyOffsetSec
      }
    });
    var tk = addTake(comp, meta, { activate: false });
    /* Region starts at punchInSec, ends at punchOutSec, with takeOffset = punchInSec - captureStartSec */
    var takeOff = Math.max(0, punchPlan.punchInSec - punchPlan.captureStartSec);
    var reg = selectRegion(comp, tk.id, punchPlan.punchInSec, punchPlan.punchOutSec, {
      takeOffsetSec: takeOff,
      xfadeMs: punchPlan.xfadeMs
    });
    return { take: tk, region: reg };
  }

  /* Direct Float32Array punch composite helper (for testing & pure DSP workflows).
     Crossfades symmetrically over xfadeFrames centered on inFrame and outFrame. */
  function applyPunch(baseChannels, punchChannels, opts) {
    opts = opts || {};
    var sr = num(opts.sampleRate, 44100);
    var nCh = Math.max(baseChannels.length, punchChannels.length);
    var inFrame = Math.max(0, Math.round(opts.inFrame !== undefined ? opts.inFrame : num(opts.punchInSec, 0) * sr));
    var outFrame = Math.max(inFrame, Math.round(opts.outFrame !== undefined ? opts.outFrame : num(opts.punchOutSec, 0) * sr));
    var punchStartFrame = Math.max(0, Math.round(opts.punchStartFrame !== undefined ? opts.punchStartFrame : num(opts.captureStartSec, 0) * sr));
    var xf = Math.max(2, Math.round(num(opts.xfadeFrames, (num(opts.xfadeMs, DEFAULT_XFADE_MS) / 1000) * sr)));
    var half = Math.floor(xf / 2);

    var totalLen = Math.max(baseChannels[0].length, outFrame + half);
    var out = [];
    for (var c = 0; c < nCh; c++) {
      var b = baseChannels[Math.min(c, baseChannels.length - 1)];
      var p = punchChannels[Math.min(c, punchChannels.length - 1)];
      var dst = new Float32Array(totalLen);
      dst.set(b.subarray(0, Math.min(b.length, totalLen)), 0);

      var s0 = Math.max(0, inFrame - half);
      var s1 = Math.min(totalLen, outFrame + half);
      for (var i = s0; i < s1; i++) {
        var pi = i - punchStartFrame;
        var pv = (pi >= 0 && pi < p.length) ? p[pi] : 0;
        var bv = i < b.length ? b[i] : 0;
        var w = 1.0;
        if (i < inFrame + half) {
          var uIn = clamp((i - (inFrame - half)) / Math.max(1, xf - 1), 0, 1);
          w = Math.sin(uIn * Math.PI * 0.5);
          var wb = Math.cos(uIn * Math.PI * 0.5);
          dst[i] = bv * wb + pv * w;
        } else if (i >= outFrame - half) {
          var uOut = clamp((i - (outFrame - half)) / Math.max(1, xf - 1), 0, 1);
          var wp = Math.cos(uOut * Math.PI * 0.5);
          var wb2 = Math.sin(uOut * Math.PI * 0.5);
          dst[i] = bv * wb2 + pv * wp;
        } else {
          dst[i] = pv;
        }
      }
      out.push(dst);
    }
    return { channels: out, sampleRate: sr, frames: totalLen, inFrame: inFrame, outFrame: outFrame, xfadeFrames: xf };
  }

  /* Flatten a Comp Track into exact Float32Array[] planes with equal-power crossfades at every join.
     getTakeAudio(take) must return { sampleRate, channels: Float32Array[] } or AudioBuffer. */
  function flatten(comp, getTakeAudio, opts) {
    opts = opts || {};
    var sr = num(opts.sampleRate, comp.sampleRate || 44100);
    var totalDur = num(opts.durationSec, 0);
    for (var i = 0; i < comp.regions.length; i++) {
      if (comp.regions[i].endSec > totalDur) totalDur = comp.regions[i].endSec;
    }
    var totalFrames = Math.max(1, Math.ceil(totalDur * sr));
    var maxCh = 1;
    var takeMap = {};
    var audioMap = {};
    for (var t = 0; t < comp.takes.length; t++) {
      var tk = comp.takes[t];
      takeMap[tk.id] = tk;
      var raw = getTakeAudio(tk);
      if (!raw) continue;
      var chs;
      if (raw.channels && Array.isArray(raw.channels)) {
        chs = raw.channels;
      } else if (typeof raw.getChannelData === 'function') {
        chs = [];
        for (var ci = 0; ci < raw.numberOfChannels; ci++) chs.push(raw.getChannelData(ci));
      } else continue;
      if (chs.length > maxCh) maxCh = chs.length;
      audioMap[tk.id] = { sampleRate: raw.sampleRate || tk.sampleRate || sr, channels: chs };
    }

    var out = [];
    for (var c = 0; c < maxCh; c++) out.push(new Float32Array(totalFrames));

    var regs = comp.regions.slice().sort(function (a, b) { return a.startSec - b.startSec; });
    for (var ri = 0; ri < regs.length; ri++) {
      var r = regs[ri];
      var tk2 = takeMap[r.takeId];
      var aud = audioMap[r.takeId];
      if (!tk2 || tk2.mute || !aud) continue;

      var prev = ri > 0 ? regs[ri - 1] : null;
      var next = ri + 1 < regs.length ? regs[ri + 1] : null;
      var joinedLeft = !!(prev && Math.abs(prev.endSec - r.startSec) < 0.002);
      var joinedRight = !!(next && Math.abs(next.startSec - r.endSec) < 0.002);

      var xfInFrames = Math.round((clamp(num(r.xfadeInMs, comp.xfadeMs || DEFAULT_XFADE_MS), 0, 500) / 1000) * sr);
      var xfOutFrames = Math.round((clamp(num(r.xfadeOutMs, comp.xfadeMs || DEFAULT_XFADE_MS), 0, 500) / 1000) * sr);
      var halfIn = joinedLeft ? Math.floor(xfInFrames / 2) : 0;
      var halfOut = joinedRight ? Math.floor(xfOutFrames / 2) : 0;

      var startF = Math.max(0, Math.round(r.startSec * sr) - halfIn);
      var endF = Math.min(totalFrames, Math.round(r.endSec * sr) + halfOut);
      var regionGain = num(r.gain, 1.0) * num(tk2.gain, 1.0);
      var ratio = aud.sampleRate / sr;
      var srcBase = r.takeOffsetSec * aud.sampleRate - halfIn * ratio;

      var fadeInLen = joinedLeft ? Math.max(2, halfIn * 2) : Math.min(xfInFrames, Math.floor((endF - startF) / 2));
      var fadeOutLen = joinedRight ? Math.max(2, halfOut * 2) : Math.min(xfOutFrames, Math.floor((endF - startF) / 2));

      for (var fi = startF; fi < endF; fi++) {
        var rel = fi - startF;
        var rem = (endF - 1) - fi;
        var env = 1.0;
        if (fadeInLen > 1 && rel < fadeInLen) {
          env *= Math.sin((rel / (fadeInLen - 1)) * Math.PI * 0.5);
        }
        if (fadeOutLen > 1 && rem < fadeOutLen) {
          env *= Math.sin((rem / (fadeOutLen - 1)) * Math.PI * 0.5);
        }
        var srcPos = srcBase + rel * ratio;
        var sIdx = Math.floor(srcPos);
        var frac = srcPos - sIdx;
        for (var ch = 0; ch < maxCh; ch++) {
          var plane = aud.channels[Math.min(ch, aud.channels.length - 1)];
          if (sIdx >= 0 && sIdx < plane.length) {
            var v0 = plane[sIdx];
            var v1 = (sIdx + 1 < plane.length) ? plane[sIdx + 1] : v0;
            out[ch][fi] += (v0 + (v1 - v0) * frac) * regionGain * env;
          }
        }
      }
    }
    return { sampleRate: sr, channels: out, frames: totalFrames, durationSec: totalFrames / sr };
  }

  /* Schedule a Comp Track onto a live AudioContext OR OfflineAudioContext.
     Uses identical equal-power crossfades so live playback === offline export. */
  function scheduleComp(ctx, dest, comp, getTakeBuffer, when, opts) {
    opts = opts || {};
    var t0 = num(when, ctx.currentTime || 0);
    var vol = num(opts.vol, 1.0);
    var maxDur = opts.maxDurationSec !== undefined ? num(opts.maxDurationSec, Infinity) : Infinity;
    var sources = [];
    var regs = comp.regions.slice().sort(function (a, b) { return a.startSec - b.startSec; });
    var takeMap = {};
    comp.takes.forEach(function (t) { takeMap[t.id] = t; });

    for (var i = 0; i < regs.length; i++) {
      var r = regs[i];
      if (r.startSec >= maxDur) continue;
      var tk = takeMap[r.takeId];
      if (!tk || tk.mute) continue;
      var buf = getTakeBuffer(tk);
      if (!buf) continue;

      var prev = i > 0 ? regs[i - 1] : null;
      var next = i + 1 < regs.length ? regs[i + 1] : null;
      var joinedLeft = !!(prev && Math.abs(prev.endSec - r.startSec) < 0.002);
      var joinedRight = !!(next && Math.abs(next.startSec - r.endSec) < 0.002);

      var xfInSec = clamp(num(r.xfadeInMs, comp.xfadeMs || DEFAULT_XFADE_MS), 0, 500) / 1000;
      var xfOutSec = clamp(num(r.xfadeOutMs, comp.xfadeMs || DEFAULT_XFADE_MS), 0, 500) / 1000;
      var padIn = joinedLeft ? xfInSec * 0.5 : 0;
      var padOut = joinedRight ? xfOutSec * 0.5 : 0;

      var regStart = Math.max(0, r.startSec - padIn);
      var regEnd = Math.min(maxDur, r.endSec + padOut);
      var dur = regEnd - regStart;
      if (!(dur > 0.0005)) continue;

      var offset = Math.max(0, r.takeOffsetSec - padIn);
      if (offset >= buf.duration) continue;
      dur = Math.min(dur, buf.duration - offset);

      var src = ctx.createBufferSource();
      src.buffer = buf;
      var g = ctx.createGain();
      var peakG = vol * num(r.gain, 1.0) * num(tk.gain, 1.0);
      var st = t0 + regStart;
      var en = st + dur;
      var fiDur = Math.min(joinedLeft ? xfInSec : xfInSec, dur * 0.45);
      var foDur = Math.min(joinedRight ? xfOutSec : xfOutSec, dur * 0.45);

      g.gain.setValueAtTime(fiDur > 0.0005 ? 0 : peakG, st);
      if (fiDur > 0.0005) {
        var cIn = makeFadeInCurve(64);
        for (var k = 0; k < cIn.length; k++) cIn[k] *= peakG;
        try { g.gain.setValueCurveAtTime(cIn, st, fiDur); } catch (e) { g.gain.linearRampToValueAtTime(peakG, st + fiDur); }
      }
      if (foDur > 0.0005 && en - foDur > st + fiDur) {
        var cOut = makeFadeOutCurve(64);
        for (var k2 = 0; k2 < cOut.length; k2++) cOut[k2] *= peakG;
        try { g.gain.setValueCurveAtTime(cOut, en - foDur, foDur); } catch (e2) { g.gain.setValueAtTime(peakG, en - foDur); g.gain.linearRampToValueAtTime(0, en); }
      }

      src.connect(g);
      g.connect(dest);
      try { src.start(st, offset, dur); } catch (e3) {}
      sources.push(src);
    }
    return sources;
  }

  /* Measure maximum sample-to-sample step around a boundary frame (proves click-free crossfades) */
  function measureBoundaryStep(channels, centerFrame, radius) {
    radius = Math.max(4, Math.round(num(radius, 64)));
    var maxStep = 0;
    for (var c = 0; c < channels.length; c++) {
      var a = channels[c];
      var s = Math.max(1, centerFrame - radius);
      var e = Math.min(a.length - 1, centerFrame + radius);
      for (var i = s; i <= e; i++) {
        var d = Math.abs(a[i] - a[i - 1]);
        if (d > maxStep) maxStep = d;
      }
    }
    return maxStep;
  }

  function validate(comp) {
    var errs = [];
    if (!comp || comp.format !== 'spark-comp' || comp.version !== 1) errs.push('invalid comp header');
    if (!Array.isArray(comp && comp.takes)) errs.push('takes must be array');
    if (!Array.isArray(comp && comp.regions)) errs.push('regions must be array');
    return { ok: errs.length === 0, errors: errs };
  }

  NS.comp = {
    version: VERSION,
    date: DATE,
    order: ORDER,
    DEFAULT_XFADE_MS: DEFAULT_XFADE_MS,
    createComp: createComp,
    addTake: addTake,
    selectRegion: selectRegion,
    planPunch: planPunch,
    commitPunchToComp: commitPunchToComp,
    applyPunch: applyPunch,
    flatten: flatten,
    scheduleComp: scheduleComp,
    measureBoundaryStep: measureBoundaryStep,
    validate: validate,
    clone: clone
  };
  NS.modules = NS.modules || {};
  NS.modules.comp = VERSION;

  if (typeof module === 'object' && module && module.exports) module.exports = NS.comp;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
