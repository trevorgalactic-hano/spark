/* =====================================================================
   SPARK MAGIC COMPOSER + COUNTRY INSTRUMENTS v1.0.0
   Dec 24, 2026 · Spark Professional
   - 8 expressive Web Audio synthesized Country instruments registered into
     Spark's instrument library (Pedal Steel Guitar, Telecaster Twang,
     Country Fiddle, 5-String Banjo, Country Mandolin, Acoustic Dreadnought,
     Honky-Tonk Piano, Upright Country Bass) — playable live & in Arranger.
   - 11-Genre Magic Composer (Classic Country, Modern Country, Pop,
     R&B / Soul, Hip-Hop / Trap, Electronic / Dance, Rock, Acoustic / Folk,
     Cinematic, Lo-Fi, Jazz) with authentic progressions, grooves & bands.
   - Full Multi-Section Song Composition directly onto the Continuous
     Arranger Timeline (Intro, Verse 1, Pre-Chorus, Chorus, Verse 2,
     Bridge, Final Chorus, Outro) with distinct variable-length MIDI clips
     per section, metric grid alignment, Undo support, and MIDI Editor
     compatibility. Zero tracking/analytics; prefers-reduced-motion safe.
   ===================================================================== */
(function () {
  'use strict';
  if (window.sparkMagicComposerV1) return;

  var VERSION = '1.0.0';
  var $ = function (id) { return document.getElementById(id); };
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function midiToHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function round3(v) { return Math.round(v * 1000) / 1000; }
  function uid(p) { return (p || 'mc') + '_' + Math.random().toString(36).slice(2, 9); }

  /* ===================================================================
     1. COUNTRY INSTRUMENT COLLECTION (8 Playable Web Audio Instruments)
     =================================================================== */
  var COUNTRY_INSTRUMENTS = [
    {
      name: 'Pedal Steel Guitar',
      fam: 'spark-country',
      icon: '🎸',
      desc: 'Warm shimmering pedal-steel glide with gentle vibrato',
      def: { fam: 'spark-country', waves: [['sine', 0, 0.7], ['triangle', 0, 0.35]], a: 0.085, d: 0.35, s: 0.78, r: 0.45, fc: 2600, vib: 5.4 },
      synth: function (c, dest, midi, t, vel, isLive) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var lp = c.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.setValueAtTime(2700, t); lp.Q.value = 1.1;
        var pk = c.createBiquadFilter();
        pk.type = 'peaking'; pk.frequency.setValueAtTime(1150, t); pk.Q.value = 1.4; pk.gain.value = 3.5;

        var o1 = c.createOscillator(); o1.type = 'sine';
        var o2 = c.createOscillator(); o2.type = 'triangle';
        var o3 = c.createOscillator(); o3.type = 'sine';
        var g1 = c.createGain(); g1.gain.value = 0.56;
        var g2 = c.createGain(); g2.gain.value = 0.30;
        var g3 = c.createGain(); g3.gain.value = 0.16;

        /* Signature pedal-steel pitch bend-in from slightly flat */
        o1.frequency.setValueAtTime(f * 0.988, t);
        o1.frequency.exponentialRampToValueAtTime(f, t + 0.075);
        o2.frequency.setValueAtTime(f * 0.989, t);
        o2.frequency.exponentialRampToValueAtTime(f * 1.0018, t + 0.075);
        o3.frequency.setValueAtTime(f * 2 * 0.988, t);
        o3.frequency.exponentialRampToValueAtTime(f * 2, t + 0.075);

        /* Warm blooming vibrato */
        var lfo = c.createOscillator(); lfo.frequency.setValueAtTime(5.4, t);
        var lfoG = c.createGain();
        lfoG.gain.setValueAtTime(0, t);
        lfoG.gain.linearRampToValueAtTime(11, t + 0.22);
        lfo.connect(lfoG);
        lfoG.connect(o1.detune); lfoG.connect(o2.detune); lfoG.connect(o3.detune);

        o1.connect(g1); g1.connect(pk);
        o2.connect(g2); g2.connect(pk);
        o3.connect(g3); g3.connect(pk);
        pk.connect(lp); lp.connect(amp); amp.connect(dest);

        var peak = 0.42 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.085);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.78), t + 0.38);

        o1.start(t); o2.start(t); o3.start(t); lfo.start(t);
        return { oscs: [o1, o2, o3, lfo], amp: amp, r: 0.42, oneShot: false };
      }
    },
    {
      name: 'Telecaster Twang',
      fam: 'spark-country',
      icon: '⚡',
      desc: 'Bright snappy Nashville electric guitar with crisp pick attack',
      def: { fam: 'spark-country', waves: [['sawtooth', 0, 0.5], ['triangle', 0, 0.5]], a: 0.003, d: 0.38, s: 0.26, r: 0.22, fc: 3200, vib: 0 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(135, t);
        var twang = c.createBiquadFilter(); twang.type = 'peaking';
        twang.frequency.setValueAtTime(2250, t); twang.Q.value = 2.4; twang.gain.value = 6.5;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(4800, t);
        lp.frequency.exponentialRampToValueAtTime(1850, t + 0.28);

        var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(f, t);
        var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 1.0015, t);
        var g1 = c.createGain(); g1.gain.value = 0.42;
        var g2 = c.createGain(); g2.gain.value = 0.48;

        o1.connect(g1); g1.connect(hp);
        o2.connect(g2); g2.connect(hp);
        hp.connect(twang); twang.connect(lp); lp.connect(amp); amp.connect(dest);

        /* Crisp pick transient */
        var nSrc = makeNoiseBurst(c, t, 0.015, 3200, 'bandpass', 1.8, 0.14 * vel, dest);

        var peak = 0.44 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.003);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.26), t + 0.36);

        o1.start(t); o2.start(t);
        var oscs = [o1, o2]; if (nSrc) oscs.push(nSrc);
        return { oscs: oscs, amp: amp, r: 0.20, oneShot: false };
      }
    },
    {
      name: 'Country Fiddle',
      fam: 'spark-country',
      icon: '🎻',
      desc: 'Expressive bowed country violin with warm rosin resonance',
      def: { fam: 'spark-country', waves: [['sawtooth', 0, 0.55], ['triangle', 0, 0.35]], a: 0.065, d: 0.28, s: 0.72, r: 0.30, fc: 2900, vib: 5.8 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var body = c.createBiquadFilter(); body.type = 'peaking';
        body.frequency.setValueAtTime(920, t); body.Q.value = 1.6; body.gain.value = 4.5;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3100, t); lp.Q.value = 0.9;

        var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(f, t);
        var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f * 1.0022, t);
        var o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.setValueAtTime(f * 1.498, t); /* subtle fifth sympathy */
        var g1 = c.createGain(); g1.gain.value = 0.44;
        var g2 = c.createGain(); g2.gain.value = 0.34;
        var g3 = c.createGain(); g3.gain.value = 0.06;

        var lfo = c.createOscillator(); lfo.frequency.setValueAtTime(5.8, t);
        var lfoG = c.createGain();
        lfoG.gain.setValueAtTime(0, t);
        lfoG.gain.linearRampToValueAtTime(14, t + 0.16);
        lfo.connect(lfoG); lfoG.connect(o1.detune); lfoG.connect(o2.detune);

        o1.connect(g1); g1.connect(body);
        o2.connect(g2); g2.connect(body);
        o3.connect(g3); g3.connect(body);
        body.connect(lp); lp.connect(amp); amp.connect(dest);

        var peak = 0.40 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.062);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.72), t + 0.30);

        o1.start(t); o2.start(t); o3.start(t); lfo.start(t);
        return { oscs: [o1, o2, o3, lfo], amp: amp, r: 0.28, oneShot: false };
      }
    },
    {
      name: '5-String Banjo',
      fam: 'spark-country',
      icon: '🪕',
      desc: 'Bright metallic bluegrass/country banjo pluck with snappy decay',
      def: { fam: 'spark-country', waves: [['sawtooth', 0, 0.5], ['square', 0, 0.25]], a: 0.002, d: 0.22, s: 0.04, r: 0.14, fc: 3600, vib: 0 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var head = c.createBiquadFilter(); head.type = 'peaking';
        head.frequency.setValueAtTime(3100, t); head.Q.value = 3.0; head.gain.value = 7.5;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(5600, t);
        lp.frequency.exponentialRampToValueAtTime(1400, t + 0.19);

        var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.setValueAtTime(f, t);
        var o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.setValueAtTime(f, t);
        var o3 = c.createOscillator(); o3.type = 'triangle'; o3.frequency.setValueAtTime(f * 2, t);
        var g1 = c.createGain(); g1.gain.value = 0.46;
        var g2 = c.createGain(); g2.gain.value = 0.18;
        var g3 = c.createGain(); g3.gain.value = 0.24;

        o1.connect(g1); g1.connect(head);
        o2.connect(g2); g2.connect(head);
        o3.connect(g3); g3.connect(head);
        head.connect(lp); lp.connect(amp); amp.connect(dest);

        var nSrc = makeNoiseBurst(c, t, 0.012, 4200, 'bandpass', 2.2, 0.18 * vel, dest);

        var peak = 0.45 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.002);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.05), t + 0.24);

        o1.start(t); o2.start(t); o3.start(t);
        var oscs = [o1, o2, o3]; if (nSrc) oscs.push(nSrc);
        return { oscs: oscs, amp: amp, r: 0.14, oneShot: true, naturalEnd: t + 0.34 };
      }
    },
    {
      name: 'Country Mandolin',
      fam: 'spark-country',
      icon: '🎶',
      desc: 'Crisp high-register paired-string mandolin sparkle',
      def: { fam: 'spark-country', waves: [['triangle', 0, 0.55], ['sawtooth', 0, 0.3]], a: 0.002, d: 0.20, s: 0.05, r: 0.12, fc: 3800, vib: 0 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(220, t);
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(5400, t);
        lp.frequency.exponentialRampToValueAtTime(1950, t + 0.18);

        /* Paired unison strings with authentic 5.5-cent chorus */
        var o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.setValueAtTime(f, t); o1.detune.setValueAtTime(-5.5, t);
        var o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.setValueAtTime(f, t); o2.detune.setValueAtTime(5.5, t);
        var g1 = c.createGain(); g1.gain.value = 0.52;
        var g2 = c.createGain(); g2.gain.value = 0.30;

        o1.connect(g1); g1.connect(hp);
        o2.connect(g2); g2.connect(hp);
        hp.connect(lp); lp.connect(amp); amp.connect(dest);

        var nSrc = makeNoiseBurst(c, t, 0.010, 4800, 'highpass', 1.2, 0.14 * vel, dest);

        var peak = 0.43 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.002);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * 0.06), t + 0.22);

        o1.start(t); o2.start(t);
        var oscs = [o1, o2]; if (nSrc) oscs.push(nSrc);
        return { oscs: oscs, amp: amp, r: 0.13, oneShot: true, naturalEnd: t + 0.32 };
      }
    },
    {
      name: 'Acoustic Dreadnought',
      fam: 'spark-country',
      icon: '🎸',
      desc: 'Warm full-bodied steel-string acoustic dreadnought guitar',
      def: { fam: 'spark-country', waves: [['triangle', 0, 0.6], ['sawtooth', 0, 0.35]], a: 0.004, d: 0.55, s: 0.16, r: 0.28, fc: 2400, vib: 0 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var body = c.createBiquadFilter(); body.type = 'peaking';
        body.frequency.setValueAtTime(220, t); body.Q.value = 1.2; body.gain.value = 4.0;
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3400, t);
        lp.frequency.exponentialRampToValueAtTime(1150, t + 0.42);

        var o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.setValueAtTime(f, t);
        var o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.setValueAtTime(f * 1.001, t);
        var g1 = c.createGain(); g1.gain.value = 0.56;
        var g2 = c.createGain(); g2.gain.value = 0.30;

        o1.connect(g1); g1.connect(body);
        o2.connect(g2); g2.connect(body);
        body.connect(lp); lp.connect(amp); amp.connect(dest);

        var nSrc = makeNoiseBurst(c, t, 0.014, 2400, 'bandpass', 1.4, 0.10 * vel, dest);

        var peak = 0.44 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.004);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.18), t + 0.52);

        o1.start(t); o2.start(t);
        var oscs = [o1, o2]; if (nSrc) oscs.push(nSrc);
        return { oscs: oscs, amp: amp, r: 0.26, oneShot: false };
      }
    },
    {
      name: 'Honky-Tonk Piano',
      fam: 'spark-country',
      icon: '🎹',
      desc: 'Classic saloon tack-piano with bright detuned shimmer',
      def: { fam: 'spark-country', waves: [['triangle', 0, 0.5], ['sawtooth', 0, 0.3]], a: 0.003, d: 0.48, s: 0.14, r: 0.24, fc: 3600, vib: 0 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(4200, t);
        lp.frequency.exponentialRampToValueAtTime(1500, t + 0.40);

        /* Detuned triple-string saloon shimmer */
        var o1 = c.createOscillator(); o1.type = 'triangle'; o1.frequency.setValueAtTime(f, t); o1.detune.setValueAtTime(-7.5, t);
        var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f, t); o2.detune.setValueAtTime(7.5, t);
        var o3 = c.createOscillator(); o3.type = 'sawtooth'; o3.frequency.setValueAtTime(f * 2, t); o3.detune.setValueAtTime(3.0, t);
        var g1 = c.createGain(); g1.gain.value = 0.42;
        var g2 = c.createGain(); g2.gain.value = 0.42;
        var g3 = c.createGain(); g3.gain.value = 0.14;

        o1.connect(g1); g1.connect(lp);
        o2.connect(g2); g2.connect(lp);
        o3.connect(g3); g3.connect(lp);
        lp.connect(amp); amp.connect(dest);

        var nSrc = makeNoiseBurst(c, t, 0.011, 3500, 'bandpass', 2.0, 0.12 * vel, dest);

        var peak = 0.44 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.003);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.14), t + 0.46);

        o1.start(t); o2.start(t); o3.start(t);
        var oscs = [o1, o2, o3]; if (nSrc) oscs.push(nSrc);
        return { oscs: oscs, amp: amp, r: 0.22, oneShot: false };
      }
    },
    {
      name: 'Upright Country Bass',
      fam: 'spark-country',
      icon: '🎻',
      desc: 'Deep woody boom-chick acoustic upright bass pluck',
      def: { fam: 'spark-country', waves: [['sine', 0, 0.8], ['triangle', 0, 0.45]], a: 0.005, d: 0.36, s: 0.12, r: 0.18, fc: 680, vib: 0 },
      synth: function (c, dest, midi, t, vel) {
        var f = midiToHz(midi);
        var amp = c.createGain();
        var lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(760, t);
        lp.frequency.exponentialRampToValueAtTime(260, t + 0.26);

        var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.setValueAtTime(f, t);
        var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(f, t);
        var g1 = c.createGain(); g1.gain.value = 0.72;
        var g2 = c.createGain(); g2.gain.value = 0.36;

        o1.connect(g1); g1.connect(lp);
        o2.connect(g2); g2.connect(lp);
        lp.connect(amp); amp.connect(dest);

        var nSrc = makeNoiseBurst(c, t, 0.018, 420, 'lowpass', 1.0, 0.14 * vel, dest);

        var peak = 0.56 * vel;
        amp.gain.setValueAtTime(0.0001, t);
        amp.gain.linearRampToValueAtTime(peak, t + 0.005);
        amp.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.15), t + 0.34);

        o1.start(t); o2.start(t);
        var oscs = [o1, o2]; if (nSrc) oscs.push(nSrc);
        return { oscs: oscs, amp: amp, r: 0.18, oneShot: false };
      }
    }
  ];

  var COUNTRY_BY_NAME = {};
  COUNTRY_INSTRUMENTS.forEach(function (ci) { COUNTRY_BY_NAME[ci.name] = ci; });

  var noiseBufCache = new WeakMap();
  function getNoiseBuffer(c) {
    var b = noiseBufCache.get(c);
    if (b) return b;
    var len = Math.max(1024, Math.floor((c.sampleRate || 44100) * 0.06));
    b = c.createBuffer(1, len, c.sampleRate || 44100);
    var d = b.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noiseBufCache.set(c, b);
    return b;
  }

  function makeNoiseBurst(c, t, dur, freq, type, q, gainVal, dest) {
    try {
      var src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      var flt = c.createBiquadFilter();
      flt.type = type || 'bandpass';
      flt.frequency.setValueAtTime(freq, t);
      flt.Q.value = q || 1.5;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0001, gainVal), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(flt); flt.connect(g); g.connect(dest);
      src.onended = function () { try { src.disconnect(); } catch (e) {} try { flt.disconnect(); } catch (e) {} try { g.disconnect(); } catch (e) {} };
      src.start(t);
      src.stop(t + dur + 0.01);
      return src;
    } catch (e) { return null; }
  }

  var activeVoices = [];
  function disconnectVoiceNodes(v) {
    if (!v || v._disconnected) return;
    v._disconnected = true;
    if (v._nodes) {
      for (var i = 0; i < v._nodes.length; i++) {
        try { v._nodes[i].disconnect(); } catch (e) {}
      }
      v._nodes = null;
    } else {
      if (v.oscs) v.oscs.forEach(function (o) { try { o.disconnect(); } catch (e) {} });
      if (v.amp) { try { v.amp.disconnect(); } catch (e) {} }
    }
  }
  function stopVoiceNodes(v, at) {
    var oscs = v.oscs || [];
    var remaining = oscs.length;
    if (remaining === 0) {
      disconnectVoiceNodes(v);
      return;
    }
    oscs.forEach(function (o) {
      try {
        o.addEventListener('ended', function () {
          try { o.disconnect(); } catch (e) {}
          if (--remaining <= 0) disconnectVoiceNodes(v);
        }, { once: true });
      } catch (e) {}
      try { o.stop(at); } catch (e) {}
    });
    if (v.c && typeof v.c.currentTime === 'number' && typeof OfflineAudioContext === 'undefined' || (v.c && !(v.c instanceof OfflineAudioContext))) {
      var delayMs = Math.max(80, Math.min(8000, Math.round((at - (v.c ? v.c.currentTime : 0) + 0.18) * 1000)));
      setTimeout(function () { disconnectVoiceNodes(v); }, delayMs);
    }
  }
  function runSynthCollecting(c, fn) {
    var nodes = [];
    var fns = ['createGain', 'createBiquadFilter', 'createOscillator', 'createBufferSource', 'createWaveShaper', 'createDelay', 'createStereoPanner'];
    var saved = {};
    for (var i = 0; i < fns.length; i++) {
      var k = fns[i];
      if (typeof c[k] === 'function') {
        saved[k] = c[k];
        (function (key, orig) {
          c[key] = function () {
            var nd = orig.apply(this, arguments);
            nodes.push(nd);
            return nd;
          };
        })(k, c[k]);
      }
    }
    try {
      var v = fn();
      if (v) v._nodes = nodes;
      return v;
    } finally {
      for (var j = 0; j < fns.length; j++) {
        var rk = fns[j];
        if (saved[rk]) c[rk] = saved[rk];
      }
    }
  }
  function pruneVoices(now) {
    activeVoices = activeVoices.filter(function (v) { return !v.endAt || v.endAt > now; });
    while (activeVoices.length > 28) {
      var old = activeVoices.shift();
      try { old.amp.gain.setTargetAtTime(0.0001, old.c.currentTime, 0.015); stopVoiceNodes(old, old.c.currentTime + 0.06); } catch (e) {}
    }
  }
  function releaseLiveMidi(midi) {
    activeVoices.forEach(function (v) {
      if (v.live && !v.released && v.midi === midi) {
        v.released = true;
        var now = v.c.currentTime;
        try { v.amp.gain.setTargetAtTime(0.0001, now, Math.max(0.015, v.r / 3)); } catch (e) {}
        v.endAt = now + v.r * 1.6 + 0.05;
        stopVoiceNodes(v, v.endAt);
      }
    });
  }

  var hookInstalled = false;
  function installCountryAudioHook() {
    if (hookInstalled) return true;
    var G = window.galaGoldenV1;
    var L = window.galaSparkLab;
    if (!G || typeof G.hook !== 'function' || !L || typeof L.registerInst !== 'function') return false;

    COUNTRY_INSTRUMENTS.forEach(function (ci) {
      try { L.registerInst(ci.name, ci.def, { license: 'GALA Spark Country Collection' }); } catch (e) {}
    });

    var prevHook = G.hook;
    var prevOwns = G.owns;
    G.owns = function (name) {
      return !!COUNTRY_BY_NAME[name] || (typeof prevOwns === 'function' ? prevOwns.call(this, name) : false);
    };
    G.hook = function (c, dest, name, midi, t, hold, vol) {
      var ci = COUNTRY_BY_NAME[name];
      if (!ci) return prevHook.apply(this, arguments);
      try {
        var now = c.currentTime;
        pruneVoices(now);
        var m = Math.round(clamp(midi, 12, 118));
        var vel = clamp((vol == null ? 0.9 : vol) / 0.9, 0.08, 1.25);
        var isSched = (t > now + 0.018) || !!window.galaSparkPlaying || (typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext);
        var v = runSynthCollecting(c, function () { return ci.synth(c, dest, m, Math.max(now, t || now), vel, !isSched); });
        v.c = c; v.midi = m; v.live = !isSched; v.released = false;
        activeVoices.push(v);

        if (isSched) {
          var end = Math.max(now, t || now) + Math.max(0.05, hold || 0.25);
          if (!v.oneShot || (v.naturalEnd && v.naturalEnd > end + v.r)) {
            v.amp.gain.setTargetAtTime(0.0001, end, Math.max(0.012, v.r / 3));
            v.endAt = end + v.r * 1.5 + 0.05;
            stopVoiceNodes(v, v.endAt);
          } else {
            v.endAt = v.naturalEnd || (end + 0.35);
            stopVoiceNodes(v, v.endAt);
          }
        } else {
          /* Live note: release cleanly on noteOff or after safe max hold */
          var maxHold = v.oneShot ? 0.55 : Math.max(0.65, hold || 1.6);
          v.endAt = Math.max(now, t || now) + maxHold + v.r;
          if (v.oneShot) {
            stopVoiceNodes(v, v.naturalEnd || (now + 0.55));
          } else {
            setTimeout(function () {
              if (!v.released) {
                v.released = true;
                try { v.amp.gain.setTargetAtTime(0.0001, c.currentTime, Math.max(0.02, v.r / 3)); } catch (e) {}
                stopVoiceNodes(v, c.currentTime + v.r + 0.05);
              }
            }, Math.round(maxHold * 1000));
          }
        }
      } catch (e) {}
    };

    /* Wire live noteOff from SparkKeys.recorder */
    function wireLiveOff() {
      var K = window.SparkKeys;
      if (!K || !K.recorder || K.recorder.__countryOff) return !!(K && K.recorder);
      var orig = K.recorder.note;
      if (typeof orig === 'function') {
        K.recorder.note = function (isOn, m) {
          if (!isOn) releaseLiveMidi(m);
          return orig.apply(this, arguments);
        };
        K.recorder.__countryOff = true;
      }
      return true;
    }
    if (!wireLiveOff()) {
      var wt = setInterval(function () { if (wireLiveOff()) clearInterval(wt); }, 400);
      setTimeout(function () { clearInterval(wt); }, 15000);
    }

    hookInstalled = true;
    return true;
  }

  function injectCountryIntoInstrumentPickers() {
    var names = COUNTRY_INSTRUMENTS.map(function (c) { return c.name; });

    /* 1. #spkInstListRail and #spkInstSheet .spk4-instlist */
    var lists = [];
    var rail = $('spkInstListRail'); if (rail) lists.push(rail);
    var sheetList = document.querySelector('#spkInstSheet .spk4-instlist'); if (sheetList) lists.push(sheetList);

    lists.forEach(function (container) {
      if (container.querySelector('[data-country-group="1"]')) return;
      var h = document.createElement('div');
      h.className = 'spk4-instgroup';
      h.setAttribute('data-country-group', '1');
      h.textContent = 'Country';
      /* Insert near the top (right after Spark Set or at the start) so Country is easy to find */
      var firstGroup = container.querySelector('.spk4-instgroup');
      var insertBeforeNode = null;
      if (firstGroup) {
        var cur = firstGroup.nextElementSibling;
        while (cur && !cur.classList.contains('spk4-instgroup')) cur = cur.nextElementSibling;
        insertBeforeNode = cur;
      }
      container.insertBefore(h, insertBeforeNode);
      names.forEach(function (name) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'spk4-inst';
        b.setAttribute('data-spk4-kind', 'voice');
        b.setAttribute('data-spk4-name', name);
        b.setAttribute('aria-pressed', 'false');
        b.textContent = '🎵 ' + name;
        container.insertBefore(b, insertBeforeNode);
      });
    });

    /* 2. Any select[data-f="inst"] layer pickers */
    document.querySelectorAll('select[data-f="inst"]').forEach(function (sel) {
      if (sel.querySelector('optgroup[label="Country"]')) return;
      var og = document.createElement('optgroup');
      og.label = 'Country';
      names.forEach(function (name) {
        var o = document.createElement('option');
        o.value = name; o.textContent = name;
        og.appendChild(o);
      });
      sel.appendChild(og);
    });

    /* 3. Refresh DeepSpace browser (#sdBrowserBody and #sdSounds) */
    try {
      if (window.galaSparkDeepSpace && typeof window.galaSparkDeepSpace.renderBrowser === 'function') {
        window.galaSparkDeepSpace.renderBrowser();
      }
    } catch (e) {}
  }

  /* ===================================================================
     2. GENRE LIBRARY & MUSIC THEORY ENGINE (11 Genres, Full Song Forms)
     =================================================================== */
  var KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  var MODES = {
    major:      [0, 2, 4, 5, 7, 9, 11],
    minor:      [0, 2, 3, 5, 7, 8, 10],
    dorian:     [0, 2, 3, 5, 7, 9, 10],
    phrygian:   [0, 1, 3, 5, 7, 8, 10],
    lydian:     [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    locrian:    [0, 1, 3, 5, 6, 8, 10]
  };

  var GENRES = [
    {
      id: 'classic-country',
      name: 'Classic Country',
      icon: '🤠',
      tagline: 'Nashville boom-chick, Pedal Steel, Fiddle & Honky-Tonk Piano',
      defaultBpm: 102,
      defaultMeter: '4/4',
      defaultMode: 'major',
      instruments: {
        bass: 'Upright Country Bass',
        rhythm: 'Acoustic Dreadnought',
        harmony: 'Honky-Tonk Piano',
        lead: 'Pedal Steel Guitar',
        accent: 'Country Fiddle'
      },
      progressions: {
        intro:      [0, 3, 4, 0],
        verse:      [0, 0, 3, 3, 4, 4, 0, 4],
        preChorus:  [3, 4, 5, 4],
        chorus:     [0, 3, 4, 0, 5, 3, 4, 0],
        bridge:     [5, 3, 1, 4],
        outro:      [3, 4, 0, 0]
      },
      groove: 'boomChick',
      bassStyle: 'rootFifth',
      rhythmStyle: 'countryStrum',
      melodyStyle: 'countryHook'
    },
    {
      id: 'modern-country',
      name: 'Modern Country',
      icon: '🎸',
      tagline: 'Anthemic Nashville pop-country with Telecaster Twang, Banjo & Mandolin',
      defaultBpm: 118,
      defaultMeter: '4/4',
      defaultMode: 'major',
      instruments: {
        bass: 'Upright Country Bass',
        rhythm: 'Acoustic Dreadnought',
        harmony: '5-String Banjo',
        lead: 'Telecaster Twang',
        accent: 'Country Mandolin'
      },
      progressions: {
        intro:      [0, 4, 5, 3],
        verse:      [0, 4, 5, 3, 0, 4, 3, 4],
        preChorus:  [5, 3, 0, 4],
        chorus:     [0, 4, 5, 3, 0, 4, 5, 3],
        bridge:     [3, 0, 5, 4],
        outro:      [5, 3, 0, 0]
      },
      groove: 'modernCountry',
      bassStyle: 'drivingEighth',
      rhythmStyle: 'banjoRoll',
      melodyStyle: 'modernCountryHook'
    },
    {
      id: 'pop',
      name: 'Pop',
      icon: '🎤',
      tagline: 'Radio-ready hooks, driving 4-on-the-floor chorus & lush synths',
      defaultBpm: 120,
      defaultMeter: '4/4',
      defaultMode: 'major',
      instruments: {
        bass: 'Rocket Bass',
        rhythm: 'Comet Keys',
        harmony: 'Nebula Pad',
        lead: 'Star Lead',
        accent: 'Orbit Bell'
      },
      progressions: {
        intro:      [0, 4, 5, 3],
        verse:      [0, 5, 3, 4, 0, 5, 3, 4],
        preChorus:  [1, 3, 5, 4],
        chorus:     [0, 4, 5, 3, 0, 4, 5, 3],
        bridge:     [5, 3, 0, 4],
        outro:      [0, 4, 3, 0]
      },
      groove: 'popFour',
      bassStyle: 'octavePump',
      rhythmStyle: 'popChords',
      melodyStyle: 'popAnthem'
    },
    {
      id: 'rnb-soul',
      name: 'R&B / Soul',
      icon: '🎷',
      tagline: 'Silky pocket groove, warm electric keys & expressive soul riffs',
      defaultBpm: 88,
      defaultMeter: '4/4',
      defaultMode: 'dorian',
      instruments: {
        bass: 'Rocket Bass',
        rhythm: 'Comet Keys',
        harmony: 'Nebula Pad',
        lead: 'Solar Strings',
        accent: 'Orbit Bell'
      },
      progressions: {
        intro:      [0, 3, 1, 4],
        verse:      [0, 5, 3, 4, 0, 5, 1, 4],
        preChorus:  [3, 2, 1, 4],
        chorus:     [0, 3, 5, 4, 0, 3, 1, 4],
        bridge:     [3, 4, 2, 5],
        outro:      [1, 4, 0, 0]
      },
      groove: 'rnbPocket',
      bassStyle: 'syncopated',
      rhythmStyle: 'rnbStabs',
      melodyStyle: 'rnbRiff'
    },
    {
      id: 'hiphop-trap',
      name: 'Hip-Hop / Trap',
      icon: '🔥',
      tagline: 'Hard 808 bounce, crisp hi-hat rolls & dark melodic plucks',
      defaultBpm: 136,
      defaultMeter: '4/4',
      defaultMode: 'minor',
      instruments: {
        bass: 'Rocket Bass',
        rhythm: 'Moon Pluck',
        harmony: 'Nebula Pad',
        lead: 'Orbit Bell',
        accent: 'Astro Arp'
      },
      progressions: {
        intro:      [0, 5, 2, 6],
        verse:      [0, 0, 5, 6, 0, 0, 3, 4],
        preChorus:  [5, 3, 6, 4],
        chorus:     [0, 5, 2, 6, 0, 5, 3, 4],
        bridge:     [3, 5, 0, 6],
        outro:      [0, 5, 0, 0]
      },
      groove: 'trap808',
      bassStyle: 'sub808',
      rhythmStyle: 'arp16',
      melodyStyle: 'trapPluck'
    },
    {
      id: 'electronic',
      name: 'Electronic / Dance',
      icon: '⚡',
      tagline: 'Euphoric four-on-the-floor energy, arpeggios & soaring lead',
      defaultBpm: 126,
      defaultMeter: '4/4',
      defaultMode: 'minor',
      instruments: {
        bass: 'Rocket Bass',
        rhythm: 'Astro Arp',
        harmony: 'Nebula Pad',
        lead: 'Star Lead',
        accent: 'Moon Pluck'
      },
      progressions: {
        intro:      [0, 5, 2, 6],
        verse:      [0, 5, 2, 6, 0, 5, 3, 4],
        preChorus:  [3, 5, 6, 6],
        chorus:     [5, 2, 6, 0, 5, 2, 6, 0],
        bridge:     [3, 0, 5, 4],
        outro:      [5, 6, 0, 0]
      },
      groove: 'edmHouse',
      bassStyle: 'octavePump',
      rhythmStyle: 'arp16',
      melodyStyle: 'edmLead'
    },
    {
      id: 'rock',
      name: 'Rock',
      icon: '🤘',
      tagline: 'Driving backbeat, electric riffs & anthemic arena choruses',
      defaultBpm: 128,
      defaultMeter: '4/4',
      defaultMode: 'mixolydian',
      instruments: {
        bass: 'Rocket Bass',
        rhythm: 'Acoustic Dreadnought',
        harmony: 'Honky-Tonk Piano',
        lead: 'Telecaster Twang',
        accent: 'Solar Strings'
      },
      progressions: {
        intro:      [0, 6, 3, 0],
        verse:      [0, 6, 3, 0, 0, 6, 3, 4],
        preChorus:  [3, 4, 5, 4],
        chorus:     [0, 3, 4, 0, 5, 3, 4, 0],
        bridge:     [5, 3, 6, 4],
        outro:      [6, 3, 0, 0]
      },
      groove: 'rockDrive',
      bassStyle: 'drivingEighth',
      rhythmStyle: 'powerChords',
      melodyStyle: 'rockRiff'
    },
    {
      id: 'acoustic-folk',
      name: 'Acoustic / Folk',
      icon: '🍂',
      tagline: 'Organic fingerpicked acoustic guitar, mandolin & fiddle warmth',
      defaultBpm: 96,
      defaultMeter: '4/4',
      defaultMode: 'major',
      instruments: {
        bass: 'Upright Country Bass',
        rhythm: 'Acoustic Dreadnought',
        harmony: 'Country Mandolin',
        lead: 'Country Fiddle',
        accent: 'Pedal Steel Guitar'
      },
      progressions: {
        intro:      [0, 3, 0, 4],
        verse:      [0, 3, 5, 4, 0, 3, 4, 0],
        preChorus:  [1, 3, 5, 4],
        chorus:     [3, 0, 4, 5, 3, 0, 4, 0],
        bridge:     [5, 3, 1, 4],
        outro:      [3, 4, 0, 0]
      },
      groove: 'folkBrush',
      bassStyle: 'rootFifth',
      rhythmStyle: 'fingerpick',
      melodyStyle: 'folkAir'
    },
    {
      id: 'cinematic',
      name: 'Cinematic',
      icon: '🎬',
      tagline: 'Sweeping orchestral strings, horn swells & dramatic film form',
      defaultBpm: 90,
      defaultMeter: '4/4',
      defaultMode: 'minor',
      instruments: {
        bass: 'Contrabass',
        rhythm: 'Concert Grand',
        harmony: 'Orchestral Strings',
        lead: 'French Horn',
        accent: 'Violin'
      },
      progressions: {
        intro:      [0, 5, 2, 6],
        verse:      [0, 5, 3, 4, 0, 5, 2, 6],
        preChorus:  [3, 5, 1, 4],
        chorus:     [0, 5, 2, 6, 3, 0, 4, 0],
        bridge:     [5, 3, 6, 4],
        outro:      [5, 6, 0, 0]
      },
      groove: 'cinematicPulse',
      bassStyle: 'pedal',
      rhythmStyle: 'ostinato',
      melodyStyle: 'cinematicTheme'
    },
    {
      id: 'lofi',
      name: 'Lo-Fi',
      icon: '☕',
      tagline: 'Chill dusty Rhodes chords, warm upright bass & mellow bell hooks',
      defaultBpm: 80,
      defaultMeter: '4/4',
      defaultMode: 'major',
      instruments: {
        bass: 'Upright Country Bass',
        rhythm: 'Comet Keys',
        harmony: 'Nebula Pad',
        lead: 'Orbit Bell',
        accent: 'Moon Pluck'
      },
      progressions: {
        intro:      [1, 4, 0, 5],
        verse:      [1, 4, 0, 5, 1, 4, 0, 0],
        preChorus:  [3, 2, 1, 4],
        chorus:     [1, 4, 0, 5, 3, 4, 0, 0],
        bridge:     [3, 4, 2, 5],
        outro:      [1, 4, 0, 0]
      },
      groove: 'lofiSwing',
      bassStyle: 'syncopated',
      rhythmStyle: 'lofiVoicing',
      melodyStyle: 'lofiBell'
    },
    {
      id: 'jazz',
      name: 'Jazz',
      icon: '🎺',
      tagline: 'Walking upright bass, swung piano comping & expressive horn leads',
      defaultBpm: 112,
      defaultMeter: '4/4',
      defaultMode: 'major',
      instruments: {
        bass: 'Upright Country Bass',
        rhythm: 'Concert Grand',
        harmony: 'Honky-Tonk Piano',
        lead: 'Trumpet',
        accent: 'Solar Strings'
      },
      progressions: {
        intro:      [1, 4, 0, 5],
        verse:      [0, 5, 1, 4, 2, 5, 1, 4],
        preChorus:  [3, 4, 2, 5],
        chorus:     [1, 4, 0, 5, 1, 4, 0, 0],
        bridge:     [2, 5, 1, 4],
        outro:      [1, 4, 0, 0]
      },
      groove: 'jazzSwing',
      bassStyle: 'walking',
      rhythmStyle: 'jazzComp',
      melodyStyle: 'jazzLine'
    }
  ];

  var GENRE_BY_ID = {};
  GENRES.forEach(function (g) { GENRE_BY_ID[g.id] = g; });

  var FULL_SECTIONS = [
    { id: 'intro',       name: 'Intro',        bars: 4, progKey: 'intro',     energy: 0.35, drums: false, lead: false, accent: false, rhythm: true,  harmony: false, bass: true  },
    { id: 'verse1',      name: 'Verse 1',      bars: 8, progKey: 'verse',     energy: 0.58, drums: true,  lead: true,  accent: false, rhythm: true,  harmony: true,  bass: true  },
    { id: 'prechorus',   name: 'Pre-Chorus',   bars: 4, progKey: 'preChorus', energy: 0.76, drums: true,  lead: true,  accent: true,  rhythm: true,  harmony: true,  bass: true  },
    { id: 'chorus1',     name: 'Chorus',       bars: 8, progKey: 'chorus',    energy: 0.96, drums: true,  lead: true,  accent: true,  rhythm: true,  harmony: true,  bass: true  },
    { id: 'verse2',      name: 'Verse 2',      bars: 8, progKey: 'verse',     energy: 0.68, drums: true,  lead: true,  accent: true,  rhythm: true,  harmony: true,  bass: true  },
    { id: 'bridge',      name: 'Bridge',       bars: 4, progKey: 'bridge',    energy: 0.72, drums: true,  lead: true,  accent: true,  rhythm: true,  harmony: true,  bass: true  },
    { id: 'finalchorus', name: 'Final Chorus', bars: 8, progKey: 'chorus',    energy: 1.00, drums: true,  lead: true,  accent: true,  rhythm: true,  harmony: true,  bass: true  },
    { id: 'outro',       name: 'Outro',        bars: 4, progKey: 'outro',     energy: 0.32, drums: false, lead: false, accent: true,  rhythm: true,  harmony: false, bass: true  }
  ];

  var RADIO_SECTION_IDS = { intro: 1, verse1: 1, chorus1: 1, outro: 1 };

  /* Deterministic musical PRNG seeded by genre + key + section so results are rich & musical */
  function makeRng(seed) {
    var s = (seed >>> 0) || 1234567;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function scaleNote(root, modeKey, degree, octave) {
    var sc = MODES[modeKey] || MODES.major;
    var d = ((degree % 7) + 7) % 7;
    var octShift = Math.floor(degree / 7);
    return clamp(12 * (octave + octShift + 1) + root + sc[d], 24, 108);
  }

  function chordTones(root, modeKey, deg, octave, add7) {
    var notes = [
      scaleNote(root, modeKey, deg, octave),
      scaleNote(root, modeKey, deg + 2, octave),
      scaleNote(root, modeKey, deg + 4, octave)
    ];
    if (add7) notes.push(scaleNote(root, modeKey, deg + 6, octave));
    return notes;
  }

  /* ===================================================================
     3. SECTION PATTERN GENERATORS (Distinct Musical Parts per Section)
     =================================================================== */
  function generateDrumClip(genre, sec, bpb, rng) {
    var notes = [];
    var groove = genre.groove;
    var isWaltz = Math.abs(bpb - 3) < 0.05;
    var isChorus = sec.id === 'chorus1' || sec.id === 'finalchorus';
    var isBridge = sec.id === 'bridge';
    var isPre = sec.id === 'prechorus';
    var velScale = Math.round(84 + sec.energy * 30);

    for (var bar = 0; bar < sec.bars; bar++) {
      var off = bar * bpb;
      /* Crash on section downbeat for Chorus / Final Chorus / Bridge */
      if (bar === 0 && (isChorus || isBridge)) {
        notes.push({ beat: round3(off), len: 0.5, row: 'cymbal', vel: Math.min(120, velScale + 8) });
      }

      if (isWaltz) {
        /* 3/4 Country Waltz: boom - chick - chick */
        notes.push({ beat: round3(off + 0), len: 0.25, row: 'kick', vel: velScale });
        notes.push({ beat: round3(off + 1), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.85) });
        notes.push({ beat: round3(off + 2), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.78) });
        for (var wb = 0; wb < 3; wb += 0.5) {
          notes.push({ beat: round3(off + wb), len: 0.25, row: 'hat', vel: wb % 1 === 0 ? 78 : 58 });
        }
        continue;
      }

      if (groove === 'boomChick') {
        /* Classic Nashville train beat / boom-chick */
        notes.push({ beat: round3(off + 0), len: 0.25, row: 'kick', vel: velScale });
        notes.push({ beat: round3(off + 2), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.92) });
        if (isChorus || sec.id === 'verse2') {
          notes.push({ beat: round3(off + 3.5), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.72) });
        }
        notes.push({ beat: round3(off + 1), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.95) });
        notes.push({ beat: round3(off + 3), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.95) });
        /* Train-beat brush hats on 8ths (16th ghost on Chorus) */
        for (var hb = 0; hb < bpb; hb += 0.5) {
          notes.push({ beat: round3(off + hb), len: 0.25, row: 'hat', vel: (hb % 1 === 0) ? 74 : 92 });
        }
        if (isPre && bar === sec.bars - 1) {
          /* Classic country snare pickup fill into Chorus */
          notes.push({ beat: round3(off + 3.5), len: 0.25, row: 'snare', vel: 102 });
          notes.push({ beat: round3(off + 3.75), len: 0.25, row: 'snare', vel: 112 });
        }
      } else if (groove === 'modernCountry' || groove === 'rockDrive') {
        notes.push({ beat: round3(off + 0), len: 0.25, row: 'kick', vel: velScale });
        if (isChorus || sec.id === 'verse2') notes.push({ beat: round3(off + 1.5), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.85) });
        notes.push({ beat: round3(off + 2), len: 0.25, row: 'kick', vel: velScale });
        if (isChorus) notes.push({ beat: round3(off + 2.5), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.82) });
        notes.push({ beat: round3(off + 1), len: 0.25, row: 'snare', vel: velScale });
        notes.push({ beat: round3(off + 3), len: 0.25, row: 'snare', vel: velScale });
        for (var mb = 0; mb < bpb; mb += 0.5) {
          notes.push({ beat: round3(off + mb), len: 0.25, row: 'hat', vel: mb % 1 === 0 ? 88 : 68 });
        }
        if (isPre && bar === sec.bars - 1) {
          for (var fb = 2; fb < bpb; fb += 0.5) notes.push({ beat: round3(off + fb), len: 0.25, row: 'snare', vel: 94 + Math.round(fb * 4) });
        }
      } else if (groove === 'trap808') {
        notes.push({ beat: round3(off + 0), len: 0.25, row: 'kick', vel: velScale });
        if (bar % 2 === 0) notes.push({ beat: round3(off + 1.75), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.88) });
        else notes.push({ beat: round3(off + 2.5), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.9) });
        notes.push({ beat: round3(off + 2), len: 0.25, row: 'snare', vel: velScale });
        var stepH = isChorus ? 0.25 : 0.5;
        for (var tb = 0; tb < bpb; tb += stepH) {
          notes.push({ beat: round3(off + tb), len: 0.25, row: 'hat', vel: (tb % 1 === 0) ? 86 : 64 });
        }
      } else if (groove === 'popFour' || groove === 'edmHouse') {
        for (var kb = 0; kb < bpb; kb += 1) {
          if (!isBridge || kb % 2 === 0) notes.push({ beat: round3(off + kb), len: 0.25, row: 'kick', vel: velScale });
        }
        notes.push({ beat: round3(off + 1), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.92) });
        notes.push({ beat: round3(off + 3), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.92) });
        for (var eb = 0.5; eb < bpb; eb += 1) {
          notes.push({ beat: round3(off + eb), len: 0.25, row: 'hat', vel: isChorus ? 92 : 72 });
        }
      } else if (groove === 'rnbPocket' || groove === 'lofiSwing') {
        notes.push({ beat: round3(off + 0), len: 0.25, row: 'kick', vel: velScale });
        notes.push({ beat: round3(off + 2.5), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.85) });
        notes.push({ beat: round3(off + 1), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.9) });
        notes.push({ beat: round3(off + 3), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.9) });
        for (var rb = 0; rb < bpb; rb += 0.5) {
          notes.push({ beat: round3(off + rb), len: 0.25, row: 'hat', vel: rb % 1 === 0 ? 74 : 54 });
        }
      } else {
        /* folkBrush / cinematicPulse / jazzSwing */
        notes.push({ beat: round3(off + 0), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.85) });
        if (bpb >= 4) notes.push({ beat: round3(off + 2), len: 0.25, row: 'kick', vel: Math.round(velScale * 0.72) });
        if (bpb >= 4) {
          notes.push({ beat: round3(off + 1), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.76) });
          notes.push({ beat: round3(off + 3), len: 0.25, row: 'snare', vel: Math.round(velScale * 0.76) });
        }
        for (var jb = 0; jb < bpb; jb += 0.5) {
          if (jb % 1 === 0 || isChorus) notes.push({ beat: round3(off + jb), len: 0.25, row: 'hat', vel: 68 });
        }
      }
    }
    return notes;
  }

  function generateBassClip(genre, sec, root, modeKey, bpb) {
    var notes = [];
    var prog = genre.progressions[sec.progKey] || genre.progressions.verse;
    var isChorus = sec.id === 'chorus1' || sec.id === 'finalchorus';
    var isIntroOutro = sec.id === 'intro' || sec.id === 'outro';
    var vel = Math.round(86 + sec.energy * 24);
    var isWaltz = Math.abs(bpb - 3) < 0.05;

    for (var bar = 0; bar < sec.bars; bar++) {
      var deg = prog[bar % prog.length];
      var nextDeg = prog[(bar + 1) % prog.length];
      var off = bar * bpb;
      var rMidi = scaleNote(root, modeKey, deg, 2);
      var fMidi = scaleNote(root, modeKey, deg + 4, 2);
      if (fMidi > rMidi + 7) fMidi -= 12;

      if (isIntroOutro) {
        notes.push({ beat: round3(off), midi: rMidi, len: round3(bpb * 0.85), vel: Math.round(vel * 0.82) });
        continue;
      }

      if (isWaltz) {
        notes.push({ beat: round3(off), midi: rMidi, len: 0.9, vel: vel });
        notes.push({ beat: round3(off + 2), midi: fMidi, len: 0.8, vel: Math.round(vel * 0.84) });
        continue;
      }

      if (genre.bassStyle === 'rootFifth') {
        /* Classic Country alternating root–fifth boom-chick bass with walk-up on bar 4/8 */
        notes.push({ beat: round3(off + 0), midi: rMidi, len: 0.95, vel: vel });
        notes.push({ beat: round3(off + 2), midi: fMidi, len: 0.95, vel: Math.round(vel * 0.88) });
        if ((bar % 4 === 3 || isChorus) && bpb >= 4) {
          var walkMidi = scaleNote(root, modeKey, nextDeg - 1, 2);
          notes.push({ beat: round3(off + 3), midi: walkMidi, len: 0.85, vel: Math.round(vel * 0.90) });
        }
      } else if (genre.bassStyle === 'drivingEighth') {
        var step = isChorus ? 0.5 : 1.0;
        for (var b = 0; b < bpb; b += step) {
          var m = (b >= bpb - 0.5 && bar % 2 === 1) ? fMidi : rMidi;
          notes.push({ beat: round3(off + b), midi: m, len: round3(step * 0.85), vel: b % 1 === 0 ? vel : Math.round(vel * 0.82) });
        }
      } else if (genre.bassStyle === 'octavePump') {
        for (var ob = 0; ob < bpb; ob += 0.5) {
          var om = (ob % 1 === 0) ? rMidi : rMidi + 12;
          notes.push({ beat: round3(off + ob), midi: om, len: 0.42, vel: ob % 1 === 0 ? vel : Math.round(vel * 0.78) });
        }
      } else if (genre.bassStyle === 'walking') {
        var walkDegs = [deg, deg + 2, deg + 4, nextDeg - 1];
        for (var wb = 0; wb < Math.min(4, Math.floor(bpb)); wb++) {
          notes.push({ beat: round3(off + wb), midi: scaleNote(root, modeKey, walkDegs[wb], 2), len: 0.9, vel: vel });
        }
      } else if (genre.bassStyle === 'sub808') {
        notes.push({ beat: round3(off + 0), midi: rMidi - 12 >= 28 ? rMidi - 12 : rMidi, len: 1.5, vel: vel });
        notes.push({ beat: round3(off + 2.5), midi: rMidi, len: 1.25, vel: Math.round(vel * 0.9) });
      } else {
        /* syncopated / pedal */
        notes.push({ beat: round3(off + 0), midi: rMidi, len: 1.5, vel: vel });
        if (bpb >= 4) notes.push({ beat: round3(off + 2.5), midi: fMidi, len: 1.25, vel: Math.round(vel * 0.86) });
      }
    }
    return notes;
  }

  function generateRhythmClip(genre, sec, root, modeKey, bpb) {
    var notes = [];
    var prog = genre.progressions[sec.progKey] || genre.progressions.verse;
    var isChorus = sec.id === 'chorus1' || sec.id === 'finalchorus';
    var isIntroOutro = sec.id === 'intro' || sec.id === 'outro';
    var add7 = genre.id === 'rnb-soul' || genre.id === 'lofi' || genre.id === 'jazz';
    var vel = Math.round(72 + sec.energy * 26);
    var isWaltz = Math.abs(bpb - 3) < 0.05;

    for (var bar = 0; bar < sec.bars; bar++) {
      var deg = prog[bar % prog.length];
      var off = bar * bpb;
      var tones = chordTones(root, modeKey, deg, 3, add7);

      if (isIntroOutro) {
        /* Gentle arpeggiated / strummed intro & outro */
        tones.forEach(function (m, idx) {
          notes.push({ beat: round3(off + idx * 0.5), midi: m, len: round3(Math.max(0.5, bpb - idx * 0.5 - 0.1)), vel: Math.round(vel * 0.85) });
        });
        continue;
      }

      if (isWaltz) {
        tones.forEach(function (m, idx) {
          notes.push({ beat: round3(off + 1 + idx * 0.02), midi: m, len: 0.65, vel: vel });
          notes.push({ beat: round3(off + 2 + idx * 0.02), midi: m, len: 0.65, vel: Math.round(vel * 0.85) });
        });
        continue;
      }

      if (genre.rhythmStyle === 'countryStrum' || genre.rhythmStyle === 'banjoRoll') {
        /* Acoustic Dreadnought Country Strum: Down (1), Down-Up (2 &), Up-Down-Up (3.5, 4, 4.5) */
        var strumBeats = isChorus ? [0, 1, 1.5, 2.5, 3, 3.5] : [0, 1, 2, 3, 3.5];
        strumBeats.forEach(function (sb, si) {
          if (sb >= bpb) return;
          var isAccent = (sb === 1 || sb === 3);
          tones.forEach(function (m, ti) {
            notes.push({
              beat: round3(off + sb + ti * 0.015),
              midi: m,
              len: (si === strumBeats.length - 1) ? 0.45 : 0.48,
              vel: Math.round(vel * (isAccent ? 1.0 : 0.78))
            });
          });
        });
      } else if (genre.rhythmStyle === 'arp16' || genre.rhythmStyle === 'fingerpick') {
        var step = genre.rhythmStyle === 'arp16' ? 0.5 : 0.5;
        var pat = [0, 1, 2, 1, 0, 2, 1, 2];
        var idx = 0;
        for (var ab = 0; ab < bpb; ab += step) {
          var tone = tones[pat[idx % pat.length] % tones.length];
          notes.push({ beat: round3(off + ab), midi: tone + (isChorus && idx % 4 === 3 ? 12 : 0), len: 0.42, vel: vel });
          idx++;
        }
      } else {
        /* popChords / rnbStabs / powerChords / ostinato / lofiVoicing / jazzComp */
        var hits = isChorus ? [0, 1.5, 2.5, 3.5] : [0, 2];
        hits.forEach(function (hb) {
          if (hb >= bpb) return;
          tones.forEach(function (m) {
            notes.push({ beat: round3(off + hb), midi: m, len: isChorus ? 0.85 : 1.6, vel: vel });
          });
        });
      }
    }
    return notes;
  }

  function generateHarmonyClip(genre, sec, root, modeKey, bpb) {
    var notes = [];
    var prog = genre.progressions[sec.progKey] || genre.progressions.verse;
    var isChorus = sec.id === 'chorus1' || sec.id === 'finalchorus';
    var vel = Math.round(64 + sec.energy * 26);

    for (var bar = 0; bar < sec.bars; bar++) {
      var deg = prog[bar % prog.length];
      var off = bar * bpb;
      var tones = chordTones(root, modeKey, deg, 4, false);

      if (genre.id === 'modern-country') {
        /* 5-String Banjo forward-backward roll! */
        var roll = [0, 1, 2, 0, 2, 1, 2, 0];
        var step = 0.5;
        var k = 0;
        for (var rb = 0; rb < bpb; rb += step) {
          if (!isChorus && rb >= bpb - 0.5) continue;
          var bm = tones[roll[k % roll.length] % tones.length];
          notes.push({ beat: round3(off + rb), midi: bm, len: 0.35, vel: k % 2 === 0 ? vel : Math.round(vel * 0.82) });
          k++;
        }
      } else if (genre.id === 'classic-country') {
        /* Honky-Tonk Piano chop & saloon fill */
        var chops = bpb >= 4 ? [1, 3] : [1, 2];
        chops.forEach(function (cb) {
          tones.forEach(function (m) {
            notes.push({ beat: round3(off + cb), midi: m, len: 0.45, vel: vel });
          });
        });
        if (isChorus && bar % 2 === 1 && bpb >= 4) {
          /* Classic Floyd Cramer slip-note piano fill */
          notes.push({ beat: round3(off + 3.5), midi: scaleNote(root, modeKey, deg + 1, 4), len: 0.25, vel: Math.round(vel * 0.9) });
          notes.push({ beat: round3(off + 3.75), midi: scaleNote(root, modeKey, deg + 2, 4), len: 0.25, vel: vel });
        }
      } else {
        /* Lush sustained pad / strings / piano harmony */
        tones.forEach(function (m) {
          notes.push({ beat: round3(off), midi: m, len: round3(bpb - 0.15), vel: Math.round(vel * 0.85) });
        });
      }
    }
    return notes;
  }

  function generateLeadClip(genre, sec, root, modeKey, bpb, rng) {
    var notes = [];
    var prog = genre.progressions[sec.progKey] || genre.progressions.verse;
    var isChorus = sec.id === 'chorus1' || sec.id === 'finalchorus';
    var isFinal = sec.id === 'finalchorus';
    var isBridge = sec.id === 'bridge';
    var isPre = sec.id === 'prechorus';
    var oct = isFinal ? 5 : (isChorus ? 4 : 4);
    var vel = Math.round(82 + sec.energy * 26);

    /* Distinct rhythmic & melodic motifs per section so Intro != Verse != Pre-Chorus != Chorus != Bridge */
    var motifs = {
      verse1:      [{ b: 0, d: 0, l: 1.0 }, { b: 1, d: 2, l: 0.5 }, { b: 1.5, d: 1, l: 0.5 }, { b: 2, d: 0, l: 1.5 }],
      verse2:      [{ b: 0, d: 2, l: 0.5 }, { b: 0.5, d: 1, l: 0.5 }, { b: 1, d: 0, l: 1.0 }, { b: 2, d: 2, l: 0.5 }, { b: 2.5, d: 4, l: 1.25 }],
      prechorus:   [{ b: 0, d: 2, l: 0.75 }, { b: 1, d: 3, l: 0.75 }, { b: 2, d: 4, l: 0.75 }, { b: 3, d: 5, l: 0.9 }],
      chorus1:     [{ b: 0, d: 4, l: 1.0 }, { b: 1, d: 5, l: 0.5 }, { b: 1.5, d: 4, l: 0.5 }, { b: 2, d: 2, l: 1.0 }, { b: 3, d: 4, l: 0.9 }],
      bridge:      [{ b: 0, d: 5, l: 1.5 }, { b: 1.5, d: 4, l: 0.5 }, { b: 2, d: 3, l: 1.5 }],
      finalchorus: [{ b: 0, d: 4, l: 0.75 }, { b: 0.75, d: 5, l: 0.75 }, { b: 1.5, d: 6, l: 0.5 }, { b: 2, d: 7, l: 1.0 }, { b: 3, d: 4, l: 0.9 }]
    };
    var motif = motifs[sec.id] || motifs.verse1;

    for (var bar = 0; bar < sec.bars; bar++) {
      var deg = prog[bar % prog.length];
      var off = bar * bpb;
      /* Leave breathing room on bar 3/7 of verses so melodies phrase naturally */
      if ((sec.id === 'verse1' || sec.id === 'verse2') && bar % 4 === 3) {
        notes.push({ beat: round3(off), midi: scaleNote(root, modeKey, deg + 2, oct), len: Math.min(2.0, bpb - 0.5), vel: Math.round(vel * 0.9) });
        continue;
      }
      motif.forEach(function (ev, idx) {
        if (ev.b >= bpb) return;
        var varShift = (bar % 2 === 1 && idx === motif.length - 1) ? (isBridge ? -1 : 1) : 0;
        var m = scaleNote(root, modeKey, deg + ev.d + varShift, oct);
        var len = Math.min(ev.l, bpb - ev.b - 0.05);
        if (len > 0.05) {
          notes.push({ beat: round3(off + ev.b), midi: m, len: round3(len), vel: vel });
        }
      });
    }
    return notes;
  }

  function generateAccentClip(genre, sec, root, modeKey, bpb) {
    var notes = [];
    var prog = genre.progressions[sec.progKey] || genre.progressions.verse;
    var isChorus = sec.id === 'chorus1' || sec.id === 'finalchorus';
    var isOutro = sec.id === 'outro';
    var vel = Math.round(70 + sec.energy * 24);

    for (var bar = 0; bar < sec.bars; bar++) {
      var deg = prog[bar % prog.length];
      var off = bar * bpb;
      if (isOutro) {
        /* Gentle resolving fiddle / accent cadence */
        notes.push({ beat: round3(off), midi: scaleNote(root, modeKey, deg + (bar === sec.bars - 1 ? 0 : 2), 5), len: round3(bpb * 0.8), vel: Math.round(vel * 0.85) });
        continue;
      }
      if (genre.id === 'modern-country') {
        /* Mandolin crisp off-beat chop + high sparkle */
        var hits = bpb >= 4 ? [0.5, 1.5, 2.5, 3.5] : [0.5, 1.5, 2.5];
        hits.forEach(function (hb, hi) {
          notes.push({ beat: round3(off + hb), midi: scaleNote(root, modeKey, deg + (hi % 2 === 0 ? 4 : 2), 5), len: 0.25, vel: vel });
        });
      } else {
        /* Country Fiddle / Counter-melody soaring harmonies in Chorus/Bridge/Verse 2 */
        var degA = isChorus ? deg + 4 : deg + 2;
        var degB = isChorus ? deg + 6 : deg + 4;
        notes.push({ beat: round3(off + 0), midi: scaleNote(root, modeKey, degA, 5), len: Math.min(1.8, bpb * 0.48), vel: vel });
        if (bpb >= 3) {
          notes.push({ beat: round3(off + Math.floor(bpb / 2)), midi: scaleNote(root, modeKey, degB, 5), len: Math.min(1.8, bpb * 0.45), vel: Math.round(vel * 0.92) });
        }
      }
    }
    return notes;
  }

  /* ===================================================================
     4. COMPOSE FULL MULTI-SECTION SONG ONTO CONTINUOUS ARRANGER
     =================================================================== */
  var lastComposeMeta = null;

  function readSongTempo() {
    try {
      var L = window.galaSparkLab;
      var P = L && L.getP ? L.getP() : null;
      var t = P ? parseInt(P.tempo, 10) : NaN;
      if (isFinite(t) && t >= 30 && t <= 300) return t;
    } catch (e) {}
    return 0;
  }
  function readSongKey() {
    try {
      var L = window.galaSparkLab;
      var P = L && L.getP ? L.getP() : null;
      if (!P) return null;
      var k = parseInt(P.key, 10);
      if (!isFinite(k)) return null;
      k = ((k % 12) + 12) % 12;
      var sc = String(P.scale || 'Major');
      var mode = 'major';
      var low = sc.toLowerCase();
      if (/minor|aeolian/.test(low)) mode = 'minor';
      else if (MODES[low]) mode = low;
      else if (/dorian/.test(low)) mode = 'dorian';
      return { key: k, mode: mode, scale: sc };
    } catch (e) { return null; }
  }

  /* HB-116: album-length song forms. Each entry is [section template id, display name, bars]. */
  var SONG_LENGTHS = {
    short:    { id: 'short',    label: 'Short · 48 bars (~2:00)',    bars: 48, form: null },
    album:    { id: 'album',    label: 'Album · 76 bars (~3:00)',    bars: 76, form: [
      ['intro', 'Intro', 4], ['verse1', 'Verse 1', 8], ['prechorus', 'Pre-Chorus', 8], ['chorus1', 'Chorus', 8],
      ['verse2', 'Verse 2', 8], ['prechorus2', 'Pre-Chorus 2', 4], ['chorus2', 'Chorus 2', 8], ['bridge', 'Bridge', 8],
      ['solo', 'Solo / Break', 8], ['finalchorus', 'Final Chorus', 8], ['outro', 'Outro', 4]
    ] },
    extended: { id: 'extended', label: 'Extended · 96 bars (~3:45)', bars: 96, form: [
      ['intro', 'Intro', 8], ['verse1', 'Verse 1', 12], ['prechorus', 'Pre-Chorus', 8], ['chorus1', 'Chorus', 8],
      ['verse2', 'Verse 2', 12], ['prechorus2', 'Pre-Chorus 2', 8], ['chorus2', 'Chorus 2', 8], ['bridge', 'Bridge', 8],
      ['solo', 'Solo / Break', 8], ['finalchorus', 'Final Chorus', 12], ['outro', 'Outro', 4]
    ] }
  };
  var SECTION_TEMPLATE = {
    intro: 'intro', verse1: 'verse1', prechorus: 'prechorus', chorus1: 'chorus1', verse2: 'verse2',
    prechorus2: 'prechorus', chorus2: 'chorus1', bridge: 'bridge', solo: 'bridge', finalchorus: 'finalchorus', outro: 'outro'
  };
  function buildLengthSections(lengthId) {
    var L = SONG_LENGTHS[lengthId];
    if (!L || !L.form) return null;
    return L.form.map(function (f) {
      var base = FULL_SECTIONS.filter(function (s) { return s.id === SECTION_TEMPLATE[f[0]]; })[0] || FULL_SECTIONS[1];
      var sec = {};
      Object.keys(base).forEach(function (k) { sec[k] = base[k]; });
      sec.id = f[0];
      sec.name = f[1];
      sec.bars = f[2];
      if (f[0] === 'solo') { sec.lead = true; sec.accent = true; sec.energy = 0.9; }
      return sec;
    });
  }

  function setSparkTempo(bpm) {
    var b = clamp(Math.round(+bpm || 102), 60, 180);
    try {
      var L = window.galaSparkLab;
      if (L && L.getP) { var P = L.getP(); if (P) P.tempo = b; }
    } catch (e) {}
    ['sdTempo', 'sdTempoP', 'tempo'].forEach(function (id) {
      var el = $(id);
      if (el) { el.value = String(b); }
    });
    var bpmRead = $('bpm'); if (bpmRead) bpmRead.textContent = b + ' BPM';
    try {
      var clk = window.galaSparkTransportPackClock;
      if (clk && clk.setTempo) clk.setTempo(b);
    } catch (e) {}
    return b;
  }

  function setSparkKeyMode(rootIdx, modeKey) {
    var r = ((rootIdx % 12) + 12) % 12;
    var m = MODES[modeKey] ? modeKey : 'major';
    try {
      var L = window.galaSparkLab;
      if (L && L.getP) {
        var P = L.getP();
        if (P) { P.key = r; P.scale = m === 'major' ? 'Major' : (m === 'minor' ? 'Minor' : m.charAt(0).toUpperCase() + m.slice(1)); }
      }
    } catch (e) {}
    /* HB-116 polish: the header Key readout (and the chord players / keyboard key follow) read
       #keySel / #scaleSel, not P.key, so write the composed key there too. Set the values only —
       never dispatch 'change', because the selects' change handlers transpose the song's notes,
       and the freshly composed notes are already in this key. */
    try {
      var scaleName = m === 'major' ? 'Major' : (m === 'minor' ? 'Natural Minor' : m.charAt(0).toUpperCase() + m.slice(1));
      var ks = $('keySel'), ss = $('scaleSel');
      if (ks && ks.value !== String(r)) ks.value = String(r);
      if (ss) {
        var has = false;
        for (var oi = 0; oi < ss.options.length; oi++) { if (ss.options[oi].value === scaleName) { has = true; break; } }
        if (!has && m === 'minor') scaleName = 'Minor';
        if (ss.value !== scaleName && (has || m === 'minor')) ss.value = scaleName;
      }
    } catch (e) {}
    try {
      if (window.SparkKeys && typeof window.SparkKeys.setSongKey === 'function') {
        window.SparkKeys.setSongKey(r, m);
      }
    } catch (e) {}
    var label = KEY_NAMES[r] + ' ' + m.charAt(0).toUpperCase() + m.slice(1);
    ['sdKey', 'sdKeyP'].forEach(function (id) { var el = $(id); if (el) el.textContent = label; });
  }

  function composeFullSong(opts) {
    opts = opts || {};
    var genre = GENRE_BY_ID[opts.genreId] || GENRES[0];
    var AG = window.sparkArrangerGridV1;
    var SD = window.galaSparkDeepSpace;
    var L = window.galaSparkLab;
    if (!AG || !SD || !L) return { ok: false, error: 'Arranger not ready' };

    /* Stop any current playback cleanly */
    try { AG.stopPlayback(); } catch (e) {}

    /* Apply Time Signature if requested */
    var meterKey = opts.meter || genre.defaultMeter || '4/4';
    if (AG.METERS && AG.METERS[meterKey]) {
      AG.setMeter(meterKey);
    }
    var mInfo = AG.getMeter ? AG.getMeter() : { beatsPerBar: 4, num: 4, den: 4 };
    var bpb = mInfo.beatsPerBar || 4;

    /* Apply Tempo */
    /* HB-116: keep the song's current BPM unless the caller explicitly asks for the genre tempo
       or passes an explicit BPM. */
    var songBpm = readSongTempo();
    var bpm;
    if (opts.useGenreBpm === true) bpm = genre.defaultBpm;
    else if (opts.bpm != null && isFinite(+opts.bpm) && +opts.bpm > 0) bpm = +opts.bpm;
    else bpm = songBpm || genre.defaultBpm;
    bpm = setSparkTempo(bpm);

    /* Determine Key & Mode */
    var songKey = readSongKey();
    var rootIdx = opts.key != null ? +opts.key : (songKey ? songKey.key : 7); /* keep the song's key when unset */
    var modeKey = opts.mode || genre.defaultMode || 'major';
    setSparkKeyMode(rootIdx, modeKey);

    /* Resolve active sections */
    var enabledIds = opts.sectionIds && opts.sectionIds.length
      ? opts.sectionIds
      : (opts.structure === 'radio'
        ? FULL_SECTIONS.filter(function (s) { return RADIO_SECTION_IDS[s.id]; }).map(function (s) { return s.id; })
        : FULL_SECTIONS.map(function (s) { return s.id; }));
    var sections = FULL_SECTIONS.filter(function (s) { return enabledIds.indexOf(s.id) >= 0; });
    if (!sections.length) sections = FULL_SECTIONS.slice();
    /* HB-116: Song Length. Album (76 bars) is the default for a Full Song unless the caller
       picked specific sections or a radio cut. */
    var lengthId = opts.songLength || null;
    if (!lengthId && opts.structure !== 'radio' && !opts.sectionIdsCustom) lengthId = 'album';
    if (lengthId && lengthId !== 'short' && opts.structure !== 'radio') {
      var longSections = buildLengthSections(lengthId);
      if (longSections) sections = longSections;
    }

    /* Instruments (allow user override from Magic Composer pickers) */
    var insts = {
      bass:    opts.bassInst    || genre.instruments.bass,
      rhythm:  opts.rhythmInst  || genre.instruments.rhythm,
      harmony: opts.harmonyInst || genre.instruments.harmony,
      lead:    opts.leadInst    || genre.instruments.lead,
      accent:  opts.accentInst  || genre.instruments.accent
    };

    var seed = (genre.id.charCodeAt(0) * 997) + (rootIdx * 31) + (sections.length * 13);
    var rng = makeRng(seed);

    /* Build 6 studio layers with distinct named clips per section */
    var layerSpecs = [
      { role: 'drums',  label: 'Drums (' + genre.name + ')', inst: 'Spark Kit',   vol: 0.84, key: 'drums'   },
      { role: 'bass',   label: insts.bass,                   inst: insts.bass,    vol: 0.86, key: 'bass'    },
      { role: 'chords', label: insts.rhythm,                 inst: insts.rhythm,  vol: 0.78, key: 'rhythm'  },
      { role: 'pad',    label: insts.harmony,                inst: insts.harmony, vol: 0.72, key: 'harmony' },
      { role: 'melody', label: insts.lead,                   inst: insts.lead,    vol: 0.86, key: 'lead'    },
      { role: 'arp',    label: insts.accent,                 inst: insts.accent,  vol: 0.74, key: 'accent'  }
    ];

    var totalBars = 0;
    var sectionTimeline = [];
    sections.forEach(function (sec) {
      var startBar = totalBars;
      var startBeat = round3(startBar * bpb);
      var durBeats = round3(sec.bars * bpb);
      sectionTimeline.push({
        id: sec.id,
        name: sec.name,
        bars: sec.bars,
        startBar: startBar,
        startBeat: startBeat,
        durationBeats: durBeats,
        sec: sec
      });
      totalBars += sec.bars;
    });

    var builtTracks = layerSpecs.map(function (spec) {
      var tr = {
        id: uid('tr'),
        role: spec.role,
        label: spec.label,
        inst: spec.inst,
        vol: spec.vol,
        mute: false,
        solo: false,
        events: [],
        drums: spec.role === 'drums' ? { kick: [], snare: [], hat: [], clap: [], cymbal: [] } : null,
        sdClips: []
      };

      sectionTimeline.forEach(function (st) {
        var sec = st.sec;
        if (!sec[spec.key]) return;
        var rawNotes = [];
        if (spec.key === 'drums')   rawNotes = generateDrumClip(genre, sec, bpb, rng);
        if (spec.key === 'bass')    rawNotes = generateBassClip(genre, sec, rootIdx, modeKey, bpb);
        if (spec.key === 'rhythm')  rawNotes = generateRhythmClip(genre, sec, rootIdx, modeKey, bpb);
        if (spec.key === 'harmony') rawNotes = generateHarmonyClip(genre, sec, rootIdx, modeKey, bpb);
        if (spec.key === 'lead')    rawNotes = generateLeadClip(genre, sec, rootIdx, modeKey, bpb, rng);
        if (spec.key === 'accent')  rawNotes = generateAccentClip(genre, sec, rootIdx, modeKey, bpb);

        /* Convert song-relative beats into clip-local beats (0 .. durationBeats) */
        var clipNotes = rawNotes.map(function (n) {
          var out = { beat: round3(n.beat), len: round3(Math.max(0.125, n.len || 0.25)), vel: n.vel || 100 };
          if (n.row) out.row = n.row;
          if (n.midi != null) out.midi = n.midi;
          return out;
        }).filter(function (n) { return n.beat >= 0 && n.beat < st.durationBeats; });

        if (!clipNotes.length) return;
        tr.sdClips.push({
          id: uid('clip'),
          kind: 'midi',
          name: sec.name,
          sectionId: sec.id,
          startBeat: st.startBeat,
          durationBeats: st.durationBeats,
          offsetBeat: 0,
          notes: clipNotes
        });
      });

      return tr;
    });

    /* Write directly into the active Arranger view (prod SONG or jam tracks) */
    var viewKind = SD.viewKind ? SD.viewKind() : 'jam';
    if (viewKind === 'prod' && SD.song && SD.song()) {
      var S = SD.song();
      S.tracks = builtTracks;
      S.sections = sectionTimeline.map(function (st) { return { name: st.name, bars: st.bars }; });
      S.totalSteps = Math.round(totalBars * bpb * 4);
      S.title = genre.name + ' Song in ' + KEY_NAMES[rootIdx];
    } else {
      var liveTracks = L.getTracks ? L.getTracks() : null;
      if (Array.isArray(liveTracks)) {
        liveTracks.length = 0;
        builtTracks.forEach(function (t) { liveTracks.push(t); });
      }
    }

    /* Sync each row with sparkArrangerGridV1 & render */
    var curRows = SD.rows ? SD.rows() : [];
    curRows.forEach(function (r) {
      if (r.kind !== 'audio') {
        try { AG.syncTrackFromClips(r); } catch (e) {}
      }
    });

    /* Select the Lead layer so the user can immediately play the genre's signature instrument */
    var leadRow = curRows.find(function (r) { return r.tr && r.tr.role === 'melody'; }) || curRows[0];
    if (leadRow && SD.rowKey) {
      try { AG.selectLayer(SD.rowKey(leadRow), { silent: true }); } catch (e) {}
    }

    try { if (typeof L.renderTracks === 'function') L.renderTracks(); } catch (e) {}
    try { if (typeof SD.renderArrange === 'function') SD.renderArrange(); } catch (e) {}
    try { if (typeof SD.movePlayhead === 'function') SD.movePlayhead(0); } catch (e) {}
    try { if (typeof L.saveProj === 'function') L.saveProj(); } catch (e) {}
    try { if (window.sparkProjectsV1 && typeof window.sparkProjectsV1.saveActiveNow === 'function') window.sparkProjectsV1.saveActiveNow({ forceDirty: true }); } catch (e) {}

    /* Update project name chip on mobile */
    var projChip = $('sdProjNameP');
    if (projChip) projChip.textContent = genre.name + ' · ' + KEY_NAMES[rootIdx];

    lastComposeMeta = {
      ok: true,
      genreId: genre.id,
      genreName: genre.name,
      bpm: bpm,
      meter: meterKey,
      key: KEY_NAMES[rootIdx],
      mode: modeKey,
      totalBars: totalBars,
      totalBeats: round3(totalBars * bpb),
      sections: sectionTimeline.map(function (st) {
        return { id: st.id, name: st.name, bars: st.bars, startBeat: st.startBeat, durationBeats: st.durationBeats };
      }),
      layers: builtTracks.map(function (t) {
        return { label: t.label, role: t.role, inst: t.inst, clipCount: t.sdClips.length, clipNames: t.sdClips.map(function (c) { return c.name; }) };
      })
    };

    try {
      if (SD.toast) SD.toast('🪄 Composed ' + genre.name + ' (' + sections.length + ' sections · ' + totalBars + ' bars)');
    } catch (e) {}

    return lastComposeMeta;
  }

  /* ===================================================================
     5. MAGIC COMPOSER UI UPGRADE (#spmgPanel)
     =================================================================== */
  var UI_STATE = {
    genreId: 'classic-country',
    structure: 'full',
    sectionIds: FULL_SECTIONS.map(function (s) { return s.id; }),
    meter: '4/4',
    key: 7, /* G */
    mode: 'major',
    useGenreBpm: false,
    bpm: null,
    bpmTouched: false,
    keyTouched: false,
    songLength: 'album'
  };

  function injectStyles() {
    if ($('sparkMagicCountryCssV1')) return;
    var st = document.createElement('style');
    st.id = 'sparkMagicCountryCssV1';
    st.textContent = [
      'html body #spmgPanel.spmc-open, html body.sd-on #spmgPanel.spmc-open{display:block!important;visibility:visible!important;opacity:1!important}',
      '#spmgPanel{',
      '  position:fixed!important;top:58px!important;left:10px!important;z-index:9700!important;',
      '  width:min(calc(100vw - 20px),400px)!important;max-height:calc(100vh - 76px)!important;',
      '  overflow-y:auto!important;-webkit-overflow-scrolling:touch;',
      '  background:linear-gradient(180deg,#0f1520,#0a0e16)!important;',
      '  border:1px solid rgba(201,162,39,.65)!important;border-radius:16px!important;',
      '  padding:14px!important;box-sizing:border-box!important;',
      '  box-shadow:0 20px 48px rgba(0,0,0,.68)!important;',
      '}',
      '#spmgPanel .spmc-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}',
      '#spmgPanel .spmc-hd h3{margin:0;font-size:15px;letter-spacing:.06em;color:#e5c158}',
      '#spmgPanel .spmc-close{min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:#17202e;color:#e8eef4;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center}',
      '#spmgPanel .spmc-close:hover{border-color:#C9A227}',
      '#spmgPanel .spmc-sub{font-size:12px;color:#9fb4c4;margin-bottom:10px;line-height:1.4}',
      '#spmgPanel .spmc-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}',
      '#spmgPanel .spmc-chip{min-height:36px;padding:6px 10px;border-radius:999px;border:1px solid rgba(57,213,232,.28);background:#131b27;color:#d9e8f2;font:600 12px/1.1 system-ui,sans-serif;cursor:pointer}',
      '#spmgPanel .spmc-chip.on{background:rgba(201,162,39,.22);border-color:#C9A227;color:#ffe699}',
      '#spmgPanel .spmc-sec-chips{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0 8px}',
      '#spmgPanel .spmc-sec{min-height:34px;padding:5px 9px;border-radius:8px;border:1px solid rgba(148,163,184,.28);background:#121924;color:#b8c7d4;font:600 11.5px/1.1 system-ui,sans-serif;cursor:pointer}',
      '#spmgPanel .spmc-sec.on{background:rgba(57,213,232,.18);border-color:#39d5e8;color:#e8fbff}',
      '#spmgPanel .spmc-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px}',
      '#spmgPanel .spmc-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:4px}',
      '#spmgPanel select{min-height:44px!important;font-size:13px!important;box-sizing:border-box}',
      '#spmgPanel .spmc-cta-row{display:grid;grid-template-columns:1fr auto;gap:8px;margin-top:10px}',
      '#spmgPanel .spmc-cta{min-height:46px;border:0;border-radius:11px;background:linear-gradient(135deg,#dfb846,#b88918);color:#14100a;font:800 14px system-ui,sans-serif;cursor:pointer;padding:0 14px}',
      '#spmgPanel .spmc-play{min-height:46px;min-width:86px;border:1px solid rgba(57,213,232,.55);border-radius:11px;background:#122533;color:#8debfa;font:700 13px system-ui,sans-serif;cursor:pointer;padding:0 12px}',
      '#spmgPanel .spmc-tagline{font-size:11.5px;color:#8debfa;margin:4px 0 6px;min-height:16px}',
      '#spmgPanel .spmc-summary{font-size:11.5px;color:#e5c158;margin-top:4px}',
      '#spmgPanel .spmc-more{margin-top:10px;border-top:1px solid rgba(255,255,255,.1);padding-top:8px}',
      '#spmgPanel .spmc-more summary{cursor:pointer;font-size:12px;color:#9fb4c4;min-height:36px;display:flex;align-items:center}',
      '#spmgPanel .spmc-more-btns{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px}',
      '#spmgPanel .spmc-more-btns button{min-height:44px;border-radius:9px;border:1px solid rgba(57,213,232,.32);background:#16202e;color:#e8eef4;font:600 12px system-ui,sans-serif;cursor:pointer;padding:6px 8px}',
      '@media (prefers-reduced-motion:reduce){#spmgPanel *{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function populateVoiceSelect(sel, preferredName) {
    if (!sel) return;
    var L = window.galaSparkLab;
    var all = (L && typeof L.instNames === 'function') ? L.instNames() : [];
    var countryNames = COUNTRY_INSTRUMENTS.map(function (c) { return c.name; });
    var others = all.filter(function (n) { return countryNames.indexOf(n) < 0; });

    sel.innerHTML = '';
    var ogC = document.createElement('optgroup'); ogC.label = 'Country';
    countryNames.forEach(function (n) {
      var o = document.createElement('option'); o.value = n; o.textContent = n; ogC.appendChild(o);
    });
    sel.appendChild(ogC);

    if (others.length) {
      var ogO = document.createElement('optgroup'); ogO.label = 'Spark Library';
      others.forEach(function (n) {
        var o = document.createElement('option'); o.value = n; o.textContent = n; ogO.appendChild(o);
      });
      sel.appendChild(ogO);
    }

    if (preferredName) {
      for (var i = 0; i < sel.options.length; i++) {
        if (sel.options[i].value === preferredName) { sel.selectedIndex = i; break; }
      }
    }
  }

  function syncGenreUI(panel) {
    var g = GENRE_BY_ID[UI_STATE.genreId] || GENRES[0];
    var gSel = panel.querySelector('#spmgGenre');
    if (gSel && gSel.value !== g.id) gSel.value = g.id;

    panel.querySelectorAll('.spmc-chip[data-genre]').forEach(function (c) {
      var on = c.getAttribute('data-genre') === g.id;
      c.classList.toggle('on', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    var tag = panel.querySelector('#spmcTagline');
    if (tag) tag.textContent = g.icon + ' ' + g.name + ' · ' + g.defaultBpm + ' BPM · ' + g.tagline;

    populateVoiceSelect(panel.querySelector('#spmgMelody'), g.instruments.lead);
    populateVoiceSelect(panel.querySelector('#spmgPad'), g.instruments.rhythm);
    populateVoiceSelect(panel.querySelector('#spmgBass'), g.instruments.bass);

    var modeSel = panel.querySelector('#spmgMode');
    if (modeSel && UI_STATE.useGenreBpm) { modeSel.value = g.defaultMode; UI_STATE.mode = g.defaultMode; }
    else if (modeSel) { modeSel.value = UI_STATE.mode; }
    var meterSel = panel.querySelector('#spmgMeter');
    if (meterSel && UI_STATE.meter !== '3/4') { meterSel.value = g.defaultMeter; UI_STATE.meter = g.defaultMeter; }
  }

  /* HB-116: whenever Magic Composer opens, mirror the song's current BPM and Key. */
  function syncFromSong(panel) {
    if (!panel) return;
    UI_STATE.bpmTouched = false;
    UI_STATE.keyTouched = false;
    var t = readSongTempo();
    var k = readSongKey();
    if (!UI_STATE.bpmTouched && t) UI_STATE.bpm = t;
    if (!UI_STATE.keyTouched && k) { UI_STATE.key = k.key; if (MODES[k.mode]) UI_STATE.mode = k.mode; }
    var bi = panel.querySelector('#spmgBpm');
    if (bi && !UI_STATE.useGenreBpm) bi.value = UI_STATE.bpm || t || '';
    var ks = panel.querySelector('#spmgKey');
    if (ks) ks.value = String(UI_STATE.key);
    var ms = panel.querySelector('#spmgMode');
    if (ms && MODES[UI_STATE.mode]) ms.value = UI_STATE.mode;
    var ls = panel.querySelector('#spmgLength');
    if (ls) ls.value = UI_STATE.songLength;
    var gb = panel.querySelector('#spmgGenreBpm');
    if (gb) gb.checked = !!UI_STATE.useGenreBpm;
    syncSectionsUI(panel);
  }

  function syncSectionsUI(panel) {
    var totalBars = 0;
    var count = 0;
    panel.querySelectorAll('.spmc-sec[data-sec]').forEach(function (btn) {
      var sid = btn.getAttribute('data-sec');
      var on = UI_STATE.sectionIds.indexOf(sid) >= 0;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) {
        var s = FULL_SECTIONS.find(function (x) { return x.id === sid; });
        if (s) { totalBars += s.bars; count++; }
      }
    });
    var lenSecs = (UI_STATE.structure !== 'radio' && count === FULL_SECTIONS.length) ? buildLengthSections(UI_STATE.songLength) : null;
    if (lenSecs) { totalBars = lenSecs.reduce(function (a, s) { return a + s.bars; }, 0); count = lenSecs.length; }
    var sum = panel.querySelector('#spmcSecSummary');
    if (sum) sum.textContent = count + ' sections · ' + totalBars + ' bars on the continuous Arranger';
  }

  function upgradeMagicPanel() {
    var panel = $('spmgPanel');
    if (!panel && document.body) { panel = document.createElement('div'); panel.id = 'spmgPanel'; panel.style.setProperty('display', 'none', 'important'); document.body.appendChild(panel); }
    if (!panel || panel.__spmcUpgraded) return !!panel;
    panel.__spmcUpgraded = true;

    injectStyles();

    var quickGenres = ['classic-country', 'modern-country', 'pop', 'rnb-soul', 'hiphop-trap', 'rock'];
    panel.innerHTML = ''
      + '<div class="spmc-hd">'
      + '  <h3>🪄 MAGIC COMPOSER</h3>'
      + '  <button type="button" class="spmc-close" id="spmcClose" aria-label="Close Magic Composer">✕</button>'
      + '</div>'
      + '<div class="spmc-sub">Choose a genre &amp; song sections — Magic composes a complete multi-section song directly onto your Arranger.</div>'
      + '<label for="spmgGenre">GENRE</label>'
      + '<select id="spmgGenre" aria-label="Song Genre">'
      + GENRES.map(function (g) { return '<option value="' + g.id + '">' + g.icon + ' ' + g.name + '</option>'; }).join('')
      + '</select>'
      + '<div class="spmc-chips" role="group" aria-label="Quick genre picks">'
      + quickGenres.map(function (gid) {
          var g = GENRE_BY_ID[gid];
          return '<button type="button" class="spmc-chip" data-genre="' + g.id + '" aria-pressed="false">' + g.icon + ' ' + g.name + '</button>';
        }).join('')
      + '</div>'
      + '<div class="spmc-tagline" id="spmcTagline"></div>'
      + '<label for="spmgStructure">SONG STRUCTURE</label>'
      + '<select id="spmgStructure" aria-label="Song Structure">'
      + '  <option value="full">Full Song (multi-section album arrangement)</option>'
      + '  <option value="radio">Radio Cut (4 Sections · 24 Bars)</option>'
      + '</select>'
      + '<label for="spmgLength">SONG LENGTH</label>'
      + '<select id="spmgLength" aria-label="Song Length">'
      + '  <option value="short">Short · 48 bars (~2:00)</option>'
      + '  <option value="album" selected>Album · 76 bars (~3:00)</option>'
      + '  <option value="extended">Extended · 96 bars (~3:45)</option>'
      + '</select>'
      + '<div class="spmc-sec-chips" role="group" aria-label="Song sections">'
      + FULL_SECTIONS.map(function (s) {
          return '<button type="button" class="spmc-sec on" data-sec="' + s.id + '" aria-pressed="true">' + s.name + ' (' + s.bars + ')</button>';
        }).join('')
      + '</div>'
      + '<div class="spmc-summary" id="spmcSecSummary"></div>'
      + '<div class="spmc-grid3">'
      + '  <div><label for="spmgKey">KEY</label><select id="spmgKey" aria-label="Song Key">'
      +    KEY_NAMES.map(function (k, i) { return '<option value="' + i + '"' + (i === 7 ? ' selected' : '') + '>' + k + '</option>'; }).join('')
      + '  </select></div>'
      + '  <div><label for="spmgMode">MODE</label><select id="spmgMode" aria-label="Diatonic Mode">'
      +    Object.keys(MODES).map(function (m) { return '<option value="' + m + '">' + m.charAt(0).toUpperCase() + m.slice(1) + '</option>'; }).join('')
      + '  </select></div>'
      + '  <div><label for="spmgMeter">METER</label><select id="spmgMeter" aria-label="Time Signature">'
      + '    <option value="4/4">4/4</option><option value="3/4">3/4 Waltz</option><option value="6/8">6/8</option><option value="2/4">2/4</option>'
      + '  </select></div>'
      + '</div>'
      + '<div class="spmc-grid2">'
      + '  <div><label for="spmgBpm">BPM</label><input id="spmgBpm" type="number" min="60" max="200" step="1" inputmode="numeric" aria-label="Song BPM" style="width:100%;min-height:44px;box-sizing:border-box;border-radius:9px;border:1px solid rgba(148,163,184,.35);background:#121924;color:#e8eef4;padding:0 10px;font-size:14px"></div>'
      + '  <div style="display:flex;align-items:flex-end"><label for="spmgGenreBpm" style="display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;font-size:12px;color:#d9e8f2"><input id="spmgGenreBpm" type="checkbox" style="width:22px;height:22px"> Use genre tempo</label></div>'
      + '</div>'
      + '<div class="spmc-grid2">'
      + '  <div><label for="spmgMelody">LEAD</label><select id="spmgMelody" aria-label="Lead Instrument"></select></div>'
      + '  <div><label for="spmgPad">RHYTHM</label><select id="spmgPad" aria-label="Rhythm Instrument"></select></div>'
      + '</div>'
      + '<label for="spmgBass">BASS</label><select id="spmgBass" aria-label="Bass Instrument"></select>'
      + '<div class="spmc-cta-row">'
      + '  <button type="button" class="spmc-cta" id="spmgMake">🪄 COMPOSE FULL SONG</button>'
      + '  <button type="button" class="spmc-play" id="spmcPlayBtn">▶ Play</button>'
      + '</div>'
      + '<div id="spmgMsg"></div>'
      + '<details class="spmc-more"><summary>More Magic tools</summary>'
      + '  <div class="spmc-more-btns">'
      + '    <button type="button" id="spmgInst">🎹 Pick Instrument</button>'
      + '    <button type="button" id="spmgLayer">🎚️ New Layer</button>'
      + '    <button type="button" id="spmgRefine">✨ Refine Song</button>'
      + '    <button type="button" id="spmcUndo">↩ Undo</button>'
      + '  </div>'
      + '</details>';

    var msgEl = panel.querySelector('#spmgMsg');
    function setMsg(t) { if (msgEl) msgEl.textContent = t; }

    panel.querySelector('#spmcClose').addEventListener('click', function () {
      panel.classList.remove('spmc-open');
      panel.style.setProperty('display', 'none', 'important');
    });

    panel.querySelector('#spmgGenre').addEventListener('change', function (e) {
      UI_STATE.genreId = e.target.value;
      syncGenreUI(panel);
    });

    panel.querySelectorAll('.spmc-chip[data-genre]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        UI_STATE.genreId = chip.getAttribute('data-genre');
        syncGenreUI(panel);
      });
    });

    panel.querySelector('#spmgStructure').addEventListener('change', function (e) {
      UI_STATE.structure = e.target.value;
      UI_STATE.sectionIds = UI_STATE.structure === 'radio'
        ? FULL_SECTIONS.filter(function (s) { return RADIO_SECTION_IDS[s.id]; }).map(function (s) { return s.id; })
        : FULL_SECTIONS.map(function (s) { return s.id; });
      syncSectionsUI(panel);
    });

    panel.querySelectorAll('.spmc-sec[data-sec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var sid = btn.getAttribute('data-sec');
        var idx = UI_STATE.sectionIds.indexOf(sid);
        if (idx >= 0) {
          if (UI_STATE.sectionIds.length > 1) UI_STATE.sectionIds.splice(idx, 1);
        } else {
          UI_STATE.sectionIds.push(sid);
        }
        syncSectionsUI(panel);
      });
    });

    panel.querySelector('#spmgKey').addEventListener('change', function (e) { UI_STATE.key = parseInt(e.target.value, 10) || 0; UI_STATE.keyTouched = true; });
    panel.querySelector('#spmgMode').addEventListener('change', function (e) { UI_STATE.mode = e.target.value; UI_STATE.keyTouched = true; });
    panel.querySelector('#spmgLength').addEventListener('change', function (e) {
      UI_STATE.songLength = SONG_LENGTHS[e.target.value] ? e.target.value : 'album';
      syncSectionsUI(panel);
    });
    panel.querySelector('#spmgBpm').addEventListener('change', function (e) {
      var v = parseInt(e.target.value, 10);
      if (isFinite(v)) { UI_STATE.bpm = Math.max(60, Math.min(200, v)); UI_STATE.bpmTouched = true; e.target.value = UI_STATE.bpm; }
    });
    panel.querySelector('#spmgGenreBpm').addEventListener('change', function (e) {
      UI_STATE.useGenreBpm = !!e.target.checked;
      var g = GENRE_BY_ID[UI_STATE.genreId] || GENRES[0];
      var bi = panel.querySelector('#spmgBpm');
      if (UI_STATE.useGenreBpm && bi) bi.value = g.defaultBpm;
      else if (bi) bi.value = UI_STATE.bpmTouched && UI_STATE.bpm ? UI_STATE.bpm : (readSongTempo() || '');
    });
    panel.querySelector('#spmgMeter').addEventListener('change', function (e) { UI_STATE.meter = e.target.value; });

    panel.querySelector('#spmgMake').addEventListener('click', function () {
      var allOn = UI_STATE.sectionIds.length === FULL_SECTIONS.length;
      var opts = {
        genreId: UI_STATE.genreId,
        structure: UI_STATE.structure,
        sectionIds: UI_STATE.sectionIds.slice(),
        sectionIdsCustom: !allOn,
        songLength: UI_STATE.structure === 'radio' ? 'short' : UI_STATE.songLength,
        key: UI_STATE.key,
        mode: UI_STATE.mode,
        meter: UI_STATE.meter,
        useGenreBpm: !!UI_STATE.useGenreBpm,
        bpm: (!UI_STATE.useGenreBpm && UI_STATE.bpmTouched) ? UI_STATE.bpm : null,
        leadInst: panel.querySelector('#spmgMelody').value,
        rhythmInst: panel.querySelector('#spmgPad').value,
        bassInst: panel.querySelector('#spmgBass').value
      };
      var tries = 0;
      function attemptCompose() {
        var res = composeFullSong(opts);
        if (res && res.ok) {
          setMsg('🪄 Composed ' + res.genreName + ' in ' + res.key + ' ' + res.mode + ' (' + res.sections.length + ' sections · ' + res.totalBars + ' bars · ' + res.bpm + ' BPM). Tap Play or double-tap any section clip to edit MIDI!');
          return;
        }
        if (tries++ < 35) {
          if (tries === 1) setMsg('⏳ Finishing Spark Arranger boot…');
          setTimeout(attemptCompose, 120);
        } else {
          setMsg('Could not compose yet — Arranger is still loading.');
        }
      }
      attemptCompose();
    });

    panel.querySelector('#spmcPlayBtn').addEventListener('click', function () {
      var AG = window.sparkArrangerGridV1;
      if (!AG) return;
      var st = AG.getState ? AG.getState() : {};
      if (st.playing) {
        AG.stopPlayback();
        this.textContent = '▶ Play';
      } else {
        AG.startPlayback(0);
        this.textContent = '■ Stop';
      }
    });

    panel.querySelector('#spmgInst').addEventListener('click', function () {
      var pick = COUNTRY_INSTRUMENTS[Math.floor(Math.random() * COUNTRY_INSTRUMENTS.length)].name;
      try { if (window.SparkKeys && window.SparkKeys.selectInstrument) window.SparkKeys.selectInstrument('voice', pick); } catch (e) {}
      setMsg('🎹 Loaded "' + pick + '" — play it on your instrument!');
    });

    panel.querySelector('#spmgLayer').addEventListener('click', function () {
      var b = $('sdAddTrackP') || $('sdAddTrack') || $('addTrack');
      if (b) b.click();
      setMsg('🎚️ Added a new layer on the Arranger.');
    });

    panel.querySelector('#spmgRefine').addEventListener('click', function () {
      try { if (window.galaSparkLab && window.galaSparkLab.refineSong) window.galaSparkLab.refineSong(); } catch (e) {}
      setMsg('✨ Song refined.');
    });

    panel.querySelector('#spmcUndo').addEventListener('click', function () {
      try { if (window.sparkArrangerGridV1 && window.sparkArrangerGridV1.undo) window.sparkArrangerGridV1.undo(); } catch (e) {}
      setMsg('↩ Undid last edit.');
    });

    syncGenreUI(panel);
    syncSectionsUI(panel);
    return true;
  }

  /* ===================================================================
     6. PUBLIC API & BOOT
     =================================================================== */
  window.sparkMagicComposerV1 = {
    version: VERSION,
    COUNTRY_INSTRUMENTS: COUNTRY_INSTRUMENTS.map(function (c) { return c.name; }),
    GENRES: GENRES.map(function (g) { return { id: g.id, name: g.name, icon: g.icon, defaultBpm: g.defaultBpm, defaultMeter: g.defaultMeter, instruments: g.instruments }; }),
    FULL_SECTIONS: FULL_SECTIONS.map(function (s) { return { id: s.id, name: s.name, bars: s.bars }; }),
    composeFullSong: composeFullSong,
    getLastCompose: function () { return lastComposeMeta; },
    openPanel: function () {
      upgradeMagicPanel();
      syncFromSong($('spmgPanel'));
      var p = $('spmgPanel');
      if (p) { p.classList.add('spmc-open'); p.style.setProperty('display', 'block', 'important'); }
    },
    closePanel: function () {
      var p = $('spmgPanel');
      if (p) { p.classList.remove('spmc-open'); p.style.setProperty('display', 'none', 'important'); }
    }
  };


  /* Ensure clicking #sp2Magic (Desktop & iPhone Magic button) always toggles our upgraded Magic Composer panel */
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('#sp2Magic') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    upgradeMagicPanel();
    var p = $('spmgPanel');
    if (p) {
      var isOpen = p.classList.contains('spmc-open') || (p.style.display !== 'none' && getComputedStyle(p).display !== 'none');
      p.classList.toggle('spmc-open', !isOpen);
      p.style.setProperty('display', isOpen ? 'none' : 'block', 'important');
      if (!isOpen) syncFromSong(p);
    }
  }, true);

  function boot() {
    var tries = 0;
    function step() {
      tries++;
      var okAudio = installCountryAudioHook();
      if (okAudio) injectCountryIntoInstrumentPickers();
      var okUi = upgradeMagicPanel();
      if ((okAudio && okUi) || tries > 80) {
        if (okAudio) injectCountryIntoInstrumentPickers();
        clearInterval(timer);
      }
    }
    step();
    var timer = setInterval(step, 150);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
