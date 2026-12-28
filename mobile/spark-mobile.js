/* Spark Mobile · ∞ Infinity Engine Web DAW v1.0.0 */
(function () {
  'use strict';

  // =========================================================================
  // 1. PRESET LIBRARY (24 Studio Presets across 5 Categories)
  // =========================================================================
  const PRESETS = [
    // Keys & Pianos
    { id: 'concert-grand', name: 'Concert Grand', category: 'Keys & Pianos', type: 'synth', osc: ['triangle', 'sine'], detune: 3, harm: 0.35, attack: 0.006, decay: 0.9, sustain: 0.28, release: 0.45, cutoff: 3400, q: 1.0, gain: 0.42 },
    { id: 'rhodes-ep', name: 'Rhodes Electric Piano', category: 'Keys & Pianos', type: 'synth', osc: ['sine', 'triangle'], detune: 5, harm: 0.28, attack: 0.008, decay: 0.75, sustain: 0.35, release: 0.5, cutoff: 2600, q: 1.2, gain: 0.42 },
    { id: 'wurlitzer', name: 'Wurlitzer', category: 'Keys & Pianos', type: 'synth', osc: ['triangle', 'sawtooth'], detune: 4, harm: 0.22, attack: 0.005, decay: 0.55, sustain: 0.32, release: 0.35, cutoff: 2400, q: 2.2, gain: 0.38 },
    { id: 'bright-pop-piano', name: 'Bright Pop Piano', category: 'Keys & Pianos', type: 'synth', osc: ['sawtooth', 'triangle'], detune: 4, harm: 0.45, attack: 0.004, decay: 0.65, sustain: 0.25, release: 0.38, cutoff: 4800, q: 1.1, gain: 0.36 },
    { id: 'organ', name: 'Organ', category: 'Keys & Pianos', type: 'synth', osc: ['sine', 'square'], detune: 6, harm: 0.3, attack: 0.012, decay: 0.12, sustain: 0.85, release: 0.14, cutoff: 3000, q: 0.8, gain: 0.34 },

    // Acoustic
    { id: 'classical-nylon', name: 'Classical Nylon', category: 'Acoustic', type: 'synth', osc: ['triangle', 'sine'], detune: 2, harm: 0.25, attack: 0.005, decay: 0.48, sustain: 0.12, release: 0.35, cutoff: 2100, q: 1.4, gain: 0.44 },
    { id: 'dreadnought-steel', name: 'Dreadnought Steel', category: 'Acoustic', type: 'synth', osc: ['sawtooth', 'triangle'], detune: 5, harm: 0.4, attack: 0.004, decay: 0.52, sustain: 0.14, release: 0.35, cutoff: 3900, q: 1.6, gain: 0.35 },
    { id: 'plucked-harp', name: 'Plucked Harp', category: 'Acoustic', type: 'synth', osc: ['triangle', 'sine'], detune: 2, harm: 0.3, attack: 0.004, decay: 0.7, sustain: 0.08, release: 0.65, cutoff: 3600, q: 1.1, gain: 0.4 },
    { id: 'solo-strings', name: 'Solo Strings', category: 'Acoustic', type: 'synth', osc: ['sawtooth', 'sawtooth'], detune: 9, harm: 0.5, attack: 0.14, decay: 0.3, sustain: 0.72, release: 0.55, cutoff: 2500, q: 1.3, gain: 0.3 },
    { id: 'warm-flute', name: 'Warm Flute', category: 'Acoustic', type: 'synth', osc: ['sine', 'triangle'], detune: 3, harm: 0.15, attack: 0.06, decay: 0.2, sustain: 0.75, release: 0.25, cutoff: 2800, q: 0.9, gain: 0.42 },

    // Bass
    { id: 'deep-808-sub', name: 'Deep 808 Sub', category: 'Bass', type: 'synth', osc: ['sine', 'triangle'], detune: 0, harm: 0.18, attack: 0.005, decay: 0.65, sustain: 0.45, release: 0.35, cutoff: 420, q: 1.8, gain: 0.52, octaveOffset: -1, pitchDrop: 1.6 },
    { id: 'fingerstyle-pbass', name: 'Fingerstyle P-Bass', category: 'Bass', type: 'synth', osc: ['triangle', 'sawtooth'], detune: 2, harm: 0.25, attack: 0.008, decay: 0.38, sustain: 0.42, release: 0.22, cutoff: 950, q: 1.6, gain: 0.46, octaveOffset: -1 },
    { id: 'moog-analog-bass', name: 'Moog Analog Bass', category: 'Bass', type: 'synth', osc: ['sawtooth', 'square'], detune: 7, harm: 0.45, attack: 0.006, decay: 0.32, sustain: 0.5, release: 0.18, cutoff: 1100, q: 3.5, gain: 0.38, octaveOffset: -1 },
    { id: 'reese-bass', name: 'Punchy Reese Bass', category: 'Bass', type: 'synth', osc: ['sawtooth', 'sawtooth'], detune: 18, harm: 0.6, attack: 0.015, decay: 0.35, sustain: 0.68, release: 0.25, cutoff: 1300, q: 2.0, gain: 0.34, octaveOffset: -1 },
    { id: 'acid-303', name: 'Acid 303', category: 'Bass', type: 'synth', osc: ['sawtooth', 'square'], detune: 3, harm: 0.35, attack: 0.004, decay: 0.24, sustain: 0.28, release: 0.14, cutoff: 1800, q: 7.5, gain: 0.36, octaveOffset: -1 },

    // Synths & Pads
    { id: 'prism-digital-pad', name: 'Prism Digital Pad', category: 'Synths & Pads', type: 'synth', osc: ['triangle', 'sawtooth'], detune: 12, harm: 0.4, attack: 0.18, decay: 0.45, sustain: 0.72, release: 0.75, cutoff: 2900, q: 1.5, gain: 0.3 },
    { id: 'nebula-pad', name: 'Nebula Pad', category: 'Synths & Pads', type: 'synth', osc: ['sine', 'sawtooth'], detune: 15, harm: 0.35, attack: 0.24, decay: 0.5, sustain: 0.78, release: 0.9, cutoff: 1900, q: 1.2, gain: 0.32 },
    { id: 'warm-analog-lead', name: 'Warm Analog Lead', category: 'Synths & Pads', type: 'synth', osc: ['sawtooth', 'triangle'], detune: 8, harm: 0.45, attack: 0.01, decay: 0.25, sustain: 0.68, release: 0.22, cutoff: 3400, q: 2.2, gain: 0.34 },
    { id: 'supersaw-lead', name: 'SuperSaw Lead', category: 'Synths & Pads', type: 'synth', osc: ['sawtooth', 'sawtooth'], detune: 20, harm: 0.7, attack: 0.008, decay: 0.25, sustain: 0.72, release: 0.28, cutoff: 5200, q: 1.4, gain: 0.3 },
    { id: 'cosmic-pluck', name: 'Cosmic Pluck', category: 'Synths & Pads', type: 'synth', osc: ['sawtooth', 'triangle'], detune: 6, harm: 0.35, attack: 0.003, decay: 0.26, sustain: 0.06, release: 0.25, cutoff: 4200, q: 2.8, gain: 0.38 },

    // Drum Kits
    { id: 'kit-trap', name: 'Trap 808 Kit', category: 'Drum Kits', type: 'drums', kitStyle: 'trap' },
    { id: 'kit-boombap', name: 'Boom Bap Kit', category: 'Drum Kits', type: 'drums', kitStyle: 'boombap' },
    { id: 'kit-acoustic', name: 'Acoustic Studio Kit', category: 'Drum Kits', type: 'drums', kitStyle: 'acoustic' },
    { id: 'kit-house', name: 'House / EDM Kit', category: 'Drum Kits', type: 'drums', kitStyle: 'house' }
  ];

  const PRESET_MAP = Object.create(null);
  PRESETS.forEach(p => { PRESET_MAP[p.id] = p; });

  const CATEGORIES = ['Keys & Pianos', 'Acoustic', 'Bass', 'Synths & Pads', 'Drum Kits'];
  const TRACK_COLORS = ['#f4c453', '#38d9f5', '#34d399', '#a78bfa', '#fb7185', '#fb923c', '#60a5fa', '#e879f9'];

  const DRUM_PADS = [
    { id: 0, note: 36, name: 'Kick', short: 'KCK' },
    { id: 1, note: 38, name: 'Snare', short: 'SNR' },
    { id: 2, note: 39, name: 'Clap', short: 'CLP' },
    { id: 3, note: 42, name: 'Closed Hat', short: 'CHH' },
    { id: 4, note: 46, name: 'Open Hat', short: 'OHH' },
    { id: 5, note: 45, name: 'Tom', short: 'TOM' },
    { id: 6, note: 37, name: 'Rim', short: 'RIM' },
    { id: 7, note: 49, name: 'Crash', short: 'CRS' }
  ];

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const SCALES = {
    off: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    pentatonic: [0, 2, 4, 7, 9],
    blues: [0, 3, 5, 6, 7, 10]
  };

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToName(midi) {
    const n = NOTE_NAMES[((midi % 12) + 12) % 12];
    const oct = Math.floor(midi / 12) - 1;
    return n + oct;
  }

  // =========================================================================
  // 2. MOBILE-SAFE ∞ INFINITY ENGINE (AudioWorklet + Native Fallback)
  // =========================================================================
  const MAX_VOICES = 12;
  const CEILING = 0.966; // -0.3 dBFS

  const WORKLET_CODE = `
    class SparkInfinityMobileBus extends AudioWorkletProcessor {
      static get parameterDescriptors() {
        return [{ name: 'limiterEnabled', defaultValue: 1, minValue: 0, maxValue: 1 }];
      }
      constructor() {
        super();
        this.xPrev = [0, 0];
        this.yPrev = [0, 0];
        this.nanCount = 0;
        this.frames = 0;
      }
      process(inputs, outputs, parameters) {
        const input = inputs[0];
        const output = outputs[0];
        if (!output || !output.length) return true;
        const limArr = parameters.limiterEnabled;
        const limOn = limArr.length ? limArr[0] >= 0.5 : true;
        const ceiling = 0.966;
        const drive = 1.05;
        for (let ch = 0; ch < output.length; ch++) {
          const out = output[ch];
          const inp = input && input[ch] ? input[ch] : null;
          let xp = this.xPrev[ch] || 0;
          let yp = this.yPrev[ch] || 0;
          for (let i = 0; i < out.length; i++) {
            let s = inp ? inp[i] : 0;
            if (!Number.isFinite(s) || Math.abs(s) > 1e6) {
              s = 0;
              this.nanCount++;
            }
            if (Math.abs(s) < 1e-24) s = 0;
            // DC blocker
            let y = s - xp + 0.995 * yp;
            if (!Number.isFinite(y)) { y = 0; this.nanCount++; }
            xp = s;
            yp = y;
            // Warm soft-limiter (-0.3 dBFS)
            if (limOn) {
              y = Math.tanh(y * drive) * ceiling;
            } else if (y > ceiling) {
              y = ceiling;
            } else if (y < -ceiling) {
              y = -ceiling;
            }
            out[i] = y;
          }
          this.xPrev[ch] = xp;
          this.yPrev[ch] = yp;
        }
        this.frames += 128;
        if (this.frames >= 4800) {
          this.frames = 0;
          this.port.postMessage({ nanCount: this.nanCount });
        }
        return true;
      }
    }
    registerProcessor('spark-infinity-mobile-bus', SparkInfinityMobileBus);
  `;

  class InfinityMobileEngine {
    constructor() {
      this.ctx = null;
      this.masterInput = null;
      this.masterGain = null;
      this.workletNode = null;
      this.fallbackNode = null;
      this.analyser = null;
      this.analyserL = null;
      this.analyserR = null;
      this.reverbSend = null;
      this.delaySend = null;
      this.noiseBuffer = null;
      this.activeVoices = [];
      this.heldNotes = new Map();
      this.nanCount = 0;
      this.workletActive = false;
      this.limiterEnabled = true;
      this.masterVolume = 1.0;
      this.lastPeak = 0;
      this._workletLoading = false;
      this._tmpBuf = null;
      this._tmpBufL = null;
      this._tmpBufR = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          this.ctx = new AC({ latencyHint: 'interactive', sampleRate: 48000 });
        } catch (e) {
          this.ctx = new AC({ latencyHint: 'interactive' });
        }
        this._buildGraph();
        this._initWorkletAsync();
      }
      if (this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) {}
      }
      // Silent buffer unlock for iOS Safari
      try {
        const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
        const s = this.ctx.createBufferSource();
        s.buffer = b;
        s.connect(this.ctx.destination);
        s.start(0);
      } catch (e) {}
      return this.ctx;
    }

    _buildGraph() {
      const ctx = this.ctx;
      this.masterInput = ctx.createGain();
      this.masterInput.gain.value = 0.85;

      // Native fallback chain (DC high-pass + soft-clip WaveShaper + DynamicsCompressor)
      const dcHP = ctx.createBiquadFilter();
      dcHP.type = 'highpass';
      dcHP.frequency.value = 22;

      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(2048);
      for (let i = 0; i < curve.length; i++) {
        const x = (i * 2) / curve.length - 1;
        curve[i] = Math.tanh(x * 1.1) * CEILING;
      }
      shaper.curve = curve;
      shaper.oversample = 'none';

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -3;
      comp.knee.value = 6;
      comp.ratio.value = 8;
      comp.attack.value = 0.003;
      comp.release.value = 0.08;

      this.fallbackNode = { in: dcHP, out: comp, shaper, comp };
      dcHP.connect(shaper);
      shaper.connect(comp);

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      // Stereo Analysers
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this._tmpBuf = new Float32Array(this.analyser.fftSize);

      const splitter = ctx.createChannelSplitter(2);
      this.analyserL = ctx.createAnalyser();
      this.analyserL.fftSize = 512;
      this._tmpBufL = new Float32Array(512);
      this.analyserR = ctx.createAnalyser();
      this.analyserR.fftSize = 512;
      this._tmpBufR = new Float32Array(512);

      // Default routing through native bus immediately (zero-wait first tap)
      this.masterInput.connect(dcHP);
      comp.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(ctx.destination);
      this.masterGain.connect(splitter);
      splitter.connect(this.analyserL, 0);
      splitter.connect(this.analyserR, 1);

      // Master Reverb Send (algorithmic IR)
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.55;
      const conv = ctx.createConvolver();
      conv.buffer = this._createReverbIR(ctx, 1.4, 2.6);
      const revLP = ctx.createBiquadFilter();
      revLP.type = 'lowpass';
      revLP.frequency.value = 4200;
      this.reverbSend.connect(conv);
      conv.connect(revLP);
      revLP.connect(this.masterInput);

      // Master Delay Send (guarded delayTime >= 0.005s, feedback <= 0.72)
      this.delaySend = ctx.createGain();
      this.delaySend.gain.value = 0.45;
      const dly = ctx.createDelay(1.5);
      dly.delayTime.value = Math.max(0.005, 0.375);
      const fb = ctx.createGain();
      fb.gain.value = 0.34;
      const dlyLP = ctx.createBiquadFilter();
      dlyLP.type = 'lowpass';
      dlyLP.frequency.value = 3200;
      this.delaySend.connect(dly);
      dly.connect(dlyLP);
      dlyLP.connect(fb);
      fb.connect(dly);
      dlyLP.connect(this.masterInput);
      this._delayNode = dly;

      // Shared white noise buffer for drums
      const nLen = Math.floor(ctx.sampleRate * 1.2);
      this.noiseBuffer = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nd = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;
    }

    _createReverbIR(ctx, duration, decay) {
      const len = Math.floor(ctx.sampleRate * duration);
      const buf = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
        }
      }
      return buf;
    }

    async _initWorkletAsync() {
      if (this._workletLoading || !this.ctx || !this.ctx.audioWorklet) return;
      this._workletLoading = true;
      try {
        const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        await this.ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        const node = new AudioWorkletNode(this.ctx, 'spark-infinity-mobile-bus', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2]
        });
        node.port.onmessage = (ev) => {
          if (ev.data && typeof ev.data.nanCount === 'number') {
            this.nanCount = ev.data.nanCount;
          }
        };
        const p = node.parameters.get('limiterEnabled');
        if (p) p.value = this.limiterEnabled ? 1 : 0;

        // Hot-swap from native fallback to AudioWorklet bus cleanly
        try { this.masterInput.disconnect(this.fallbackNode.in); } catch (e) {}
        try { this.fallbackNode.out.disconnect(this.masterGain); } catch (e) {}
        this.masterInput.connect(node);
        node.connect(this.masterGain);
        this.workletNode = node;
        this.workletActive = true;
        updateEngineUI();
      } catch (e) {
        this.workletActive = false;
      } finally {
        this._workletLoading = false;
      }
    }

    setLimiterEnabled(on) {
      this.limiterEnabled = !!on;
      if (this.workletNode) {
        const p = this.workletNode.parameters.get('limiterEnabled');
        if (p && this.ctx) p.setValueAtTime(on ? 1 : 0, this.ctx.currentTime);
      }
    }

    setMasterVolume(v) {
      this.masterVolume = Math.max(0, Math.min(1.25, v));
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
      }
    }

    setDelayBpm(bpm) {
      if (this._delayNode && this.ctx) {
        const dottedEighth = Math.max(0.005, Math.min(1.4, (60 / bpm) * 0.75));
        this._delayNode.delayTime.setTargetAtTime(dottedEighth, this.ctx.currentTime, 0.02);
      }
    }

    _enforceVoiceCap() {
      const now = this.ctx ? this.ctx.currentTime : 0;
      this.activeVoices = this.activeVoices.filter(v => v.endTime > now && !v.stopped);
      while (this.activeVoices.length >= MAX_VOICES) {
        const oldest = this.activeVoices.shift();
        if (oldest && typeof oldest.stopNow === 'function') {
          oldest.stopNow();
        }
      }
    }

    triggerNote(track, midi, velocity = 0.85, duration = 0.45, when = null, holdKey = null) {
      const ctx = this.ensureContext();
      if (!ctx) return null;
      const preset = PRESET_MAP[track.presetId] || PRESETS[0];
      const startTime = when !== null ? Math.max(ctx.currentTime, when) : ctx.currentTime;
      const vel = Math.max(0.08, Math.min(1, velocity));

      if (preset.type === 'drums') {
        return this._triggerDrum(ctx, this.masterInput, this.reverbSend, this.delaySend, track, preset.kitStyle, midi, vel, startTime, this.noiseBuffer, true);
      }
      return this._triggerSynth(ctx, this.masterInput, this.reverbSend, this.delaySend, track, preset, midi, vel, duration, startTime, holdKey, true);
    }

    releaseHeld(holdKey) {
      const v = this.heldNotes.get(holdKey);
      if (v) {
        this.heldNotes.delete(holdKey);
        v.release();
      }
    }

    _triggerSynth(ctx, masterDest, revDest, dlyDest, track, preset, midi, vel, duration, startTime, holdKey, liveMode) {
      if (liveMode) this._enforceVoiceCap();
      const shiftedMidi = midi + (preset.octaveOffset || 0) * 12;
      const freq = Math.max(24, Math.min(12000, midiToFreq(shiftedMidi)));

      const outGain = ctx.createGain();
      const trackVol = Math.max(0, Math.min(1.25, track.volume ?? 0.85));
      const peakGain = Math.max(0.001, (preset.gain || 0.35) * vel * trackVol);

      const att = Math.max(0.003, preset.attack || 0.008);
      const dec = Math.max(0.03, preset.decay || 0.35);
      const sus = Math.max(0.01, Math.min(0.95, preset.sustain ?? 0.35));
      const rel = Math.max(0.04, preset.release || 0.25);

      outGain.gain.setValueAtTime(0.0001, startTime);
      outGain.gain.linearRampToValueAtTime(peakGain, startTime + att);
      outGain.gain.exponentialRampToValueAtTime(Math.max(0.0005, peakGain * sus), startTime + att + dec);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const baseCut = Math.max(120, Math.min(16000, (preset.cutoff || 2800) * (0.65 + 0.5 * vel)));
      filter.frequency.setValueAtTime(Math.min(16000, baseCut * 1.35), startTime);
      filter.frequency.exponentialRampToValueAtTime(baseCut, startTime + att + dec * 0.6);
      filter.Q.value = Math.min(10, preset.q || 1.2);

      const osc1 = ctx.createOscillator();
      osc1.type = preset.osc[0] || 'triangle';
      osc1.frequency.setValueAtTime(preset.pitchDrop ? freq * preset.pitchDrop : freq, startTime);
      if (preset.pitchDrop) {
        osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.065);
      }

      const osc2 = ctx.createOscillator();
      osc2.type = preset.osc[1] || 'sine';
      osc2.frequency.setValueAtTime(freq, startTime);
      osc2.detune.setValueAtTime(preset.detune || 3, startTime);

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = preset.harm ?? 0.3;

      osc1.connect(filter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(filter);
      filter.connect(outGain);

      // Panning
      let panOut = outGain;
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, track.pan || 0)), startTime);
        outGain.connect(panner);
        panOut = panner;
      }

      panOut.connect(masterDest);
      if (revDest && (track.reverbSend || 0) > 0.01) {
        const rs = ctx.createGain();
        rs.gain.value = Math.min(0.8, track.reverbSend);
        panOut.connect(rs);
        rs.connect(revDest);
      }
      if (dlyDest && (track.delaySend || 0) > 0.01) {
        const ds = ctx.createGain();
        ds.gain.value = Math.min(0.7, track.delaySend);
        panOut.connect(ds);
        ds.connect(dlyDest);
      }

      osc1.start(startTime);
      osc2.start(startTime);

      let stopped = false;
      const stopAt = (t) => {
        if (stopped) return;
        stopped = true;
        try {
          outGain.gain.cancelScheduledValues(t);
          outGain.gain.setValueAtTime(Math.max(0.0005, outGain.gain.value || peakGain * sus), t);
          outGain.gain.exponentialRampToValueAtTime(0.0001, t + rel);
          osc1.stop(t + rel + 0.02);
          osc2.stop(t + rel + 0.02);
        } catch (e) {}
      };

      const stopNow = () => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        try {
          outGain.gain.cancelScheduledValues(t);
          outGain.gain.setValueAtTime(Math.max(0.0005, outGain.gain.value), t);
          outGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
          osc1.stop(t + 0.025);
          osc2.stop(t + 0.025);
        } catch (e) {}
      };

      const voice = {
        stopped: false,
        endTime: holdKey ? startTime + 8.0 : startTime + duration + rel + 0.05,
        release: () => { voice.stopped = true; stopAt(ctx.currentTime); },
        stopNow: () => { voice.stopped = true; stopNow(); }
      };

      if (!holdKey) {
        const offT = startTime + Math.max(0.05, duration);
        outGain.gain.setValueAtTime(Math.max(0.0005, peakGain * sus), offT);
        outGain.gain.exponentialRampToValueAtTime(0.0001, offT + rel);
        osc1.stop(offT + rel + 0.02);
        osc2.stop(offT + rel + 0.02);
      } else {
        if (this.heldNotes.has(holdKey)) {
          this.heldNotes.get(holdKey).stopNow();
        }
        this.heldNotes.set(holdKey, voice);
      }

      if (liveMode) this.activeVoices.push(voice);
      return voice;
    }

    _triggerDrum(ctx, masterDest, revDest, dlyDest, track, style, midi, vel, startTime, noiseBuf, liveMode) {
      if (liveMode) this._enforceVoiceCap();
      const trackVol = Math.max(0, Math.min(1.25, track.volume ?? 0.9));
      const gainScale = vel * trackVol;
      const out = ctx.createGain();
      out.gain.value = 1;

      let panOut = out;
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, track.pan || 0)), startTime);
        out.connect(panner);
        panOut = panner;
      }
      panOut.connect(masterDest);
      if (revDest && (track.reverbSend || 0) > 0.01) {
        const rs = ctx.createGain();
        rs.gain.value = Math.min(0.65, track.reverbSend);
        panOut.connect(rs);
        rs.connect(revDest);
      }

      const kitTune = style === 'trap' ? 0.92 : style === 'house' ? 1.08 : style === 'boombap' ? 0.96 : 1.0;
      let dur = 0.35;

      if (midi === 36) {
        // Kick
        dur = style === 'trap' ? 0.55 : 0.32;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150 * kitTune, startTime);
        osc.frequency.exponentialRampToValueAtTime(style === 'trap' ? 42 : 52 * kitTune, startTime + 0.09);
        g.gain.setValueAtTime(0.85 * gainScale, startTime);
        g.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
        osc.connect(g);
        g.connect(out);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.02);
      } else if (midi === 38) {
        // Snare
        dur = 0.24;
        const n = ctx.createBufferSource();
        n.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = style === 'boombap' ? 900 : 1400;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.55 * gainScale, startTime);
        ng.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
        n.connect(hp); hp.connect(ng); ng.connect(out);
        n.start(startTime); n.stop(startTime + dur + 0.02);

        const body = ctx.createOscillator();
        body.type = 'triangle';
        body.frequency.setValueAtTime(195 * kitTune, startTime);
        body.frequency.exponentialRampToValueAtTime(115 * kitTune, startTime + 0.09);
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.42 * gainScale, startTime);
        bg.gain.exponentialRampToValueAtTime(0.0005, startTime + 0.14);
        body.connect(bg); bg.connect(out);
        body.start(startTime); body.stop(startTime + 0.16);
      } else if (midi === 39) {
        // Clap
        dur = 0.26;
        [0, 0.012, 0.024].forEach((offset, idx) => {
          const n = ctx.createBufferSource();
          n.buffer = noiseBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1350 * kitTune;
          bp.Q.value = 1.6;
          const g = ctx.createGain();
          g.gain.setValueAtTime((idx === 2 ? 0.55 : 0.35) * gainScale, startTime + offset);
          g.gain.exponentialRampToValueAtTime(0.0005, startTime + offset + (idx === 2 ? 0.2 : 0.035));
          n.connect(bp); bp.connect(g); g.connect(out);
          n.start(startTime + offset); n.stop(startTime + offset + 0.22);
        });
      } else if (midi === 42 || midi === 46) {
        // Closed / Open Hi-Hat
        dur = midi === 46 ? 0.38 : 0.075;
        const n = ctx.createBufferSource();
        n.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.38 * gainScale, startTime);
        g.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
        n.connect(hp); hp.connect(g); g.connect(out);
        n.start(startTime); n.stop(startTime + dur + 0.02);
      } else if (midi === 45) {
        // Tom
        dur = 0.28;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(175 * kitTune, startTime);
        osc.frequency.exponentialRampToValueAtTime(85 * kitTune, startTime + 0.2);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.65 * gainScale, startTime);
        g.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
        osc.connect(g); g.connect(out);
        osc.start(startTime); osc.stop(startTime + dur + 0.02);
      } else if (midi === 37) {
        // Rim
        dur = 0.08;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(820 * kitTune, startTime);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.5 * gainScale, startTime);
        g.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
        osc.connect(g); g.connect(out);
        osc.start(startTime); osc.stop(startTime + dur + 0.02);
      } else {
        // Crash
        dur = 0.85;
        const n = ctx.createBufferSource();
        n.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 4200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.42 * gainScale, startTime);
        g.gain.exponentialRampToValueAtTime(0.0005, startTime + dur);
        n.connect(hp); hp.connect(g); g.connect(out);
        n.start(startTime); n.stop(startTime + dur + 0.02);
      }

      const voice = { stopped: false, endTime: startTime + dur + 0.05, release: () => {}, stopNow: () => {} };
      if (liveMode) this.activeVoices.push(voice);
      return voice;
    }

    playMetronomeClick(accent, when) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const t = when || ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accent ? 1320 : 880, t);
      g.gain.setValueAtTime(accent ? 0.28 : 0.16, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.045);
      osc.connect(g);
      g.connect(this.masterInput);
      osc.start(t);
      osc.stop(t + 0.05);
    }

    panic() {
      this.heldNotes.forEach(v => v.stopNow());
      this.heldNotes.clear();
      this.activeVoices.forEach(v => v.stopNow());
      this.activeVoices = [];
      if (this.ctx && this.ctx.state === 'suspended') {
        try { this.ctx.resume(); } catch (e) {}
      }
    }

    getAnalyser() {
      return this.analyser;
    }

    getPeak() {
      if (!this.analyser || !this._tmpBuf) return 0;
      this.analyser.getFloatTimeDomainData(this._tmpBuf);
      let peak = 0;
      for (let i = 0; i < this._tmpBuf.length; i++) {
        const s = this._tmpBuf[i];
        if (!Number.isFinite(s)) {
          this.nanCount++;
          continue;
        }
        const a = Math.abs(s);
        if (a > peak) peak = a;
      }
      this.lastPeak = peak;
      return peak;
    }

    getStereoPeaks() {
      if (!this.analyserL || !this.analyserR) return { l: 0, r: 0 };
      this.analyserL.getFloatTimeDomainData(this._tmpBufL);
      this.analyserR.getFloatTimeDomainData(this._tmpBufR);
      let l = 0, r = 0;
      for (let i = 0; i < this._tmpBufL.length; i++) {
        const sl = Math.abs(this._tmpBufL[i] || 0);
        const sr = Math.abs(this._tmpBufR[i] || 0);
        if (sl > l) l = sl;
        if (sr > r) r = sr;
      }
      return { l, r };
    }

    getNanCount() {
      return this.nanCount;
    }

    getStats() {
      return {
        sampleRate: this.ctx ? this.ctx.sampleRate : 48000,
        state: this.ctx ? this.ctx.state : 'idle',
        workletActive: this.workletActive,
        limiterEnabled: this.limiterEnabled,
        activeVoices: this.activeVoices.length,
        maxVoices: MAX_VOICES,
        nanCount: this.nanCount,
        peak: this.getPeak()
      };
    }

    // Offline WAV export via OfflineAudioContext
    async exportWavBlob(project) {
      const bpm = project.bpm || 120;
      const secPerBeat = 60 / bpm;
      let maxBeat = 16; // minimum 4 bars
      project.tracks.forEach(tr => {
        (tr.clips || []).forEach(cl => {
          maxBeat = Math.max(maxBeat, (cl.startBeat || 0) + (cl.lengthBeats || 4));
        });
      });
      const totalSec = Math.min(240, maxBeat * secPerBeat + 1.5);
      const sampleRate = 44100;
      const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);

      const masterIn = offline.createGain();
      masterIn.gain.value = 0.85 * this.masterVolume;

      const shaper = offline.createWaveShaper();
      const curve = new Float32Array(2048);
      for (let i = 0; i < curve.length; i++) {
        const x = (i * 2) / curve.length - 1;
        curve[i] = Math.tanh(x * 1.05) * CEILING;
      }
      shaper.curve = curve;
      masterIn.connect(shaper);
      shaper.connect(offline.destination);

      const revSend = offline.createGain();
      revSend.gain.value = 0.5;
      const conv = offline.createConvolver();
      conv.buffer = this._createReverbIR(offline, 1.2, 2.5);
      revSend.connect(conv);
      conv.connect(masterIn);

      const nLen = Math.floor(sampleRate * 1.0);
      const noiseBuf = offline.createBuffer(1, nLen, sampleRate);
      const nd = noiseBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) nd[i] = Math.random() * 2 - 1;

      const anySolo = project.tracks.some(t => t.solo);
      project.tracks.forEach(tr => {
        if (tr.mute || (anySolo && !tr.solo)) return;
        const preset = PRESET_MAP[tr.presetId] || PRESETS[0];
        (tr.clips || []).forEach(cl => {
          (cl.notes || []).forEach(nt => {
            const win = mobileNoteWindow(cl, nt);
            if (!win) return;
            const when = Math.max(0, win.start * secPerBeat);
            const dur = Math.max(0.05, win.dur * secPerBeat);
            const vel = nt.vel ?? 0.85;
            if (preset.type === 'drums' || nt.isDrum) {
              this._triggerDrum(offline, masterIn, revSend, null, tr, preset.kitStyle || 'trap', nt.pitch, vel, when, noiseBuf, false);
            } else {
              this._triggerSynth(offline, masterIn, revSend, null, tr, preset, nt.pitch, vel, dur, when, null, false);
            }
          });
        });
      });

      const rendered = await offline.startRendering();
      return encodeWav16Bit(rendered);
    }
  }

  function encodeWav16Bit(audioBuffer) {
    const numCh = audioBuffer.numberOfChannels;
    const sr = audioBuffer.sampleRate;
    const len = audioBuffer.length;
    const dataSize = len * numCh * 2;
    const buf = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buf);

    function writeStr(off, s) {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numCh, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * numCh * 2, true);
    view.setUint16(32, numCh * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const chData = [];
    for (let c = 0; c < numCh; c++) chData.push(audioBuffer.getChannelData(c));
    let offset = 44;
    for (let i = 0; i < len; i++) {
      for (let c = 0; c < numCh; c++) {
        let s = chData[c][i];
        if (!Number.isFinite(s)) s = 0;
        s = Math.max(-1, Math.min(1, s));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  const engine = new InfinityMobileEngine();

  // =========================================================================
  // 3. PROJECT STATE & UNDO/REDO
  // =========================================================================
  const STORAGE_KEY = 'spark_mobile_songs_v1';

  function makeDefaultProject() {
    return {
      id: 'song_' + Date.now(),
      title: 'Untitled Spark Session',
      bpm: 120,
      bars: 8,
      keyRoot: 0,
      keyMode: 'major',
      tracks: [
        { id: 'tr_1', name: 'Track 1', presetId: 'concert-grand', color: TRACK_COLORS[0], volume: 0.9, pan: 0, mute: false, solo: false, reverbSend: 0.22, delaySend: 0.08, clips: [] },
        { id: 'tr_2', name: 'Track 2', presetId: 'deep-808-sub', color: TRACK_COLORS[1], volume: 0.88, pan: 0, mute: false, solo: false, reverbSend: 0.05, delaySend: 0, clips: [] },
        { id: 'tr_3', name: 'Track 3', presetId: 'kit-trap', color: TRACK_COLORS[2], volume: 0.92, pan: 0, mute: false, solo: false, reverbSend: 0.1, delaySend: 0, clips: [] }
      ]
    };
  }

  let project = makeDefaultProject();
  let selectedTrackIndex = 0;
  let selectedClipRef = null; // { trackId, clipId }
  let activeTab = 'play';
  let activeSurface = 'keys';
  let octave = 3; // C3
  let scaleLock = 'off';
  let padAccentFixed = false;

  // Transport state
  let isPlaying = false;
  let isRecording = false;
  let loopEnabled = true;
  let metroEnabled = false;
  let countInEnabled = false;
  let quantizeStep = 0.25; // beats (1/16)
  let playheadBeat = 0;
  let activeRecClip = null;
  let schedTimer = null;
  let lastTickMs = 0;
  let nextMetroBeat = 0;
  let scheduledNoteKeys = new Set();

  // History
  const undoStack = [];
  const redoStack = [];

  function pushUndo() {
    undoStack.push(JSON.stringify(project));
    if (undoStack.length > 40) undoStack.shift();
    redoStack.length = 0;
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(project));
    project = JSON.parse(undoStack.pop());
    selectedTrackIndex = Math.min(selectedTrackIndex, Math.max(0, project.tracks.length - 1));
    selectedClipRef = null;
    renderAll();
  }

  function redo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(project));
    project = JSON.parse(redoStack.pop());
    selectedTrackIndex = Math.min(selectedTrackIndex, Math.max(0, project.tracks.length - 1));
    selectedClipRef = null;
    renderAll();
  }

  function currentTrack() {
    if (!project.tracks.length) {
      project.tracks.push({
        id: 'tr_' + Date.now(),
        name: 'Track 1',
        presetId: 'concert-grand',
        color: TRACK_COLORS[0],
        volume: 0.9, pan: 0, mute: false, solo: false, reverbSend: 0.2, delaySend: 0, clips: []
      });
    }
    selectedTrackIndex = Math.max(0, Math.min(selectedTrackIndex, project.tracks.length - 1));
    return project.tracks[selectedTrackIndex];
  }

  // =========================================================================
  // 4. RECORDING & PLAYBACK SCHEDULER
  // =========================================================================
  function recordEvent(pitches, velocity, durationBeats, isDrum) {
    if (!isRecording) return;
    const tr = currentTrack();
    if (!activeRecClip) {
      pushUndo();
      const startBarBeat = Math.floor(playheadBeat / 4) * 4;
      activeRecClip = {
        id: 'cl_' + Date.now() + '_' + Math.floor(Math.random() * 999),
        startBeat: startBarBeat,
        lengthBeats: 4,
        name: (PRESET_MAP[tr.presetId] || PRESETS[0]).name,
        notes: []
      };
      tr.clips.push(activeRecClip);
    }
    let relBeat = Math.max(0, playheadBeat - activeRecClip.startBeat);
    if (quantizeStep > 0) {
      relBeat = Math.round(relBeat / quantizeStep) * quantizeStep;
    }
    const list = Array.isArray(pitches) ? pitches : [pitches];
    list.forEach(p => {
      activeRecClip.notes.push({
        pitch: p,
        start: Number(relBeat.toFixed(3)),
        dur: durationBeats || 0.5,
        vel: velocity || 0.85,
        isDrum: !!isDrum
      });
    });
    const neededLen = Math.ceil((relBeat + (durationBeats || 0.5)) / 4) * 4;
    if (neededLen > activeRecClip.lengthBeats) {
      activeRecClip.lengthBeats = neededLen;
    }
    const totalBarsNeeded = Math.ceil((activeRecClip.startBeat + activeRecClip.lengthBeats) / 4);
    if (totalBarsNeeded > project.bars && project.bars < 64) {
      project.bars = Math.min(64, Math.max(project.bars, totalBarsNeeded));
    }
    renderArrangeLanes();
  }

  function startPlayback(withRecord) {
    engine.ensureContext();
    engine.setDelayBpm(project.bpm);
    if (isPlaying && !withRecord) {
      stopPlayback();
      return;
    }
    isPlaying = true;
    isRecording = !!withRecord;
    activeRecClip = null;
    scheduledNoteKeys.clear();
    lastTickMs = performance.now();
    nextMetroBeat = Math.floor(playheadBeat);

    if (withRecord && countInEnabled) {
      const spb = 60 / project.bpm;
      const t0 = engine.ctx.currentTime + 0.04;
      for (let i = 0; i < 4; i++) {
        engine.playMetronomeClick(i === 0, t0 + i * spb);
      }
      lastTickMs = performance.now() + spb * 4 * 1000;
    }

    if (schedTimer) clearInterval(schedTimer);
    schedTimer = setInterval(schedulerTick, 25);
    updateTransportUI();
  }

  function stopPlayback() {
    isPlaying = false;
    isRecording = false;
    activeRecClip = null;
    if (schedTimer) {
      clearInterval(schedTimer);
      schedTimer = null;
    }
    playheadBeat = 0;
    scheduledNoteKeys.clear();
    updateTransportUI();
    updatePlayheadVisuals();
  }

  function schedulerTick() {
    if (!isPlaying) return;
    const nowMs = performance.now();
    const dtSec = (nowMs - lastTickMs) / 1000;
    if (dtSec < 0) return; // still in count-in
    lastTickMs = nowMs;

    const beatsPerSec = project.bpm / 60;
    const prevBeat = playheadBeat;
    playheadBeat += dtSec * beatsPerSec;

    const loopEndBeat = project.bars * 4;
    if (playheadBeat >= loopEndBeat) {
      if (loopEnabled && !isRecording) {
        playheadBeat = playheadBeat % loopEndBeat;
        scheduledNoteKeys.clear();
        nextMetroBeat = 0;
      } else if (isRecording && project.bars < 64) {
        project.bars = Math.min(64, project.bars + 4);
        renderArrangeLanes();
      } else {
        stopPlayback();
        return;
      }
    }

    // Metronome
    if (metroEnabled && playheadBeat >= nextMetroBeat) {
      engine.playMetronomeClick(nextMetroBeat % 4 === 0, engine.ctx.currentTime + 0.01);
      nextMetroBeat = Math.floor(playheadBeat) + 1;
    }

    // Schedule clip notes crossing [prevBeat, playheadBeat + 0.06]
    const anySolo = project.tracks.some(t => t.solo);
    const spb = 60 / project.bpm;
    const ctxNow = engine.ctx.currentTime;

    project.tracks.forEach(tr => {
      if (tr.mute || (anySolo && !tr.solo)) return;
      (tr.clips || []).forEach(cl => {
        if (cl === activeRecClip) return; // don't echo live recording
        (cl.notes || []).forEach((nt, idx) => {
          const win = mobileNoteWindow(cl, nt);
          if (!win) return;
          const absBeat = win.start;
          if (absBeat >= prevBeat && absBeat < playheadBeat + 0.05) {
            const key = cl.id + ':' + idx + ':' + Math.floor(absBeat * 100);
            if (!scheduledNoteKeys.has(key)) {
              scheduledNoteKeys.add(key);
              const offsetSec = Math.max(0, (absBeat - playheadBeat) * spb);
              engine.triggerNote(tr, nt.pitch, nt.vel ?? 0.85, Math.max(0.06, win.dur * spb), ctxNow + offsetSec);
            }
          }
        });
      });
    });

    updatePlayheadVisuals();
  }

  // =========================================================================
  // 5. UI RENDERERS (Keys, 5x7 Chords, 4x2 Pads, Arrange, Mix, Songs)
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  function renderTrackHeader() {
    const tr = currentTrack();
    const preset = PRESET_MAP[tr.presetId] || PRESETS[0];
    $('sm-active-track-dot').style.background = tr.color;
    $('sm-active-track-title').textContent = tr.name + ' · ' + preset.name;
    $('sm-active-track-cat').textContent = preset.category + ' · Tap to change sound';
    if (preset.type === 'drums') {
      $('sm-drum-kit-select').value = preset.id;
    }
  }

  // --- Piano Keyboard ---
  const WHITE_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12]; // C to C (8 white keys fit cleanly on mobile)
  const BLACK_DEFS = [
    { offset: 1, leftPct: 8.6 },
    { offset: 3, leftPct: 21.1 },
    { offset: 6, leftPct: 46.1 },
    { offset: 8, leftPct: 58.6 },
    { offset: 10, leftPct: 71.1 }
  ];

  function isNoteInScale(midi) {
    if (scaleLock === 'off') return true;
    const allowed = SCALES[scaleLock] || SCALES.major;
    const rel = ((midi - project.keyRoot) % 12 + 12) % 12;
    return allowed.includes(rel);
  }

  function renderPiano() {
    const wrap = $('sm-piano');
    wrap.innerHTML = '';
    const baseMidi = (octave + 1) * 12;
    $('sm-oct-label').textContent = 'C' + octave;

    WHITE_OFFSETS.forEach((off) => {
      const midi = baseMidi + off;
      const inScale = isNoteInScale(midi);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sm-key-white' + (inScale ? '' : ' is-locked-out');
      btn.dataset.midi = String(midi);
      btn.textContent = midiToName(midi);
      bindKeyPointer(btn, midi, inScale);
      wrap.appendChild(btn);
    });

    BLACK_DEFS.forEach((b) => {
      const midi = baseMidi + b.offset;
      const inScale = isNoteInScale(midi);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sm-key-black' + (inScale ? '' : ' is-locked-out');
      btn.style.left = b.leftPct + '%';
      btn.dataset.midi = String(midi);
      btn.textContent = NOTE_NAMES[midi % 12];
      bindKeyPointer(btn, midi, inScale);
      wrap.appendChild(btn);
    });
  }

  function bindKeyPointer(btn, midi, inScale) {
    let activePtr = null;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!inScale && scaleLock !== 'off') return;
      activePtr = e.pointerId;
      btn.classList.add('is-active');
      const tr = currentTrack();
      const holdKey = 'key_' + midi + '_' + e.pointerId;
      engine.triggerNote(tr, midi, 0.88, 1.5, null, holdKey);
      recordEvent(midi, 0.88, 0.5, false);
      $('sm-keys-readout').textContent = 'Playing ' + midiToName(midi) + ' (' + (PRESET_MAP[tr.presetId] || PRESETS[0]).name + ')';
    });
    const end = (e) => {
      if (activePtr !== null && e.pointerId !== activePtr) return;
      activePtr = null;
      btn.classList.remove('is-active');
      engine.releaseHeld('key_' + midi + '_' + e.pointerId);
    };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('pointerleave', end);
  }

  // --- 5x7 Diatonic Chord Grid ---
  const MAJOR_DEGREES = [
    { roman: 'I', semi: 0, q: '' },
    { roman: 'ii', semi: 2, q: 'm' },
    { roman: 'iii', semi: 4, q: 'm' },
    { roman: 'IV', semi: 5, q: '' },
    { roman: 'V', semi: 7, q: '' },
    { roman: 'vi', semi: 9, q: 'm' },
    { roman: 'vii°', semi: 11, q: 'dim' }
  ];

  const MINOR_DEGREES = [
    { roman: 'i', semi: 0, q: 'm' },
    { roman: 'ii°', semi: 2, q: 'dim' },
    { roman: 'III', semi: 3, q: '' },
    { roman: 'iv', semi: 5, q: 'm' },
    { roman: 'v', semi: 7, q: 'm' },
    { roman: 'VI', semi: 8, q: '' },
    { roman: 'VII', semi: 10, q: '' }
  ];

  function buildChordNotes(rootMidi, quality, rowIdx) {
    let intervals;
    if (quality === 'm') intervals = [0, 3, 7];
    else if (quality === 'dim') intervals = [0, 3, 6];
    else intervals = [0, 4, 7];

    if (rowIdx === 0) {
      // Triads
      return intervals.map(i => rootMidi + i);
    } else if (rowIdx === 1) {
      // 7ths
      const sev = quality === '' ? 11 : quality === 'm' ? 10 : 10;
      return [...intervals, sev].map(i => rootMidi + i);
    } else if (rowIdx === 2) {
      // Sus / Add9
      const ext = quality === 'dim' ? [0, 3, 6, 9] : quality === '' ? [0, 4, 7, 14] : [0, 3, 7, 14];
      return ext.map(i => rootMidi + i);
    } else if (rowIdx === 3) {
      // 1st Inversion (bright upper voicing)
      return [rootMidi + intervals[1], rootMidi + intervals[2], rootMidi + intervals[0] + 12];
    } else {
      // Power / Wide Bass voicing
      return [rootMidi - 12, rootMidi, rootMidi + intervals[2], rootMidi + intervals[1] + 12];
    }
  }

  function chordLabel(rootName, quality, rowIdx) {
    if (rowIdx === 0) return { main: rootName + (quality === 'dim' ? '°' : quality), sub: 'Triad' };
    if (rowIdx === 1) return { main: rootName + (quality === '' ? 'M7' : quality === 'm' ? 'm7' : 'ø7'), sub: '7th' };
    if (rowIdx === 2) return { main: rootName + (quality === 'dim' ? '°7' : quality + '9'), sub: 'Add9' };
    if (rowIdx === 3) return { main: rootName + (quality === 'dim' ? '°' : quality), sub: 'Inv 1' };
    return { main: rootName + '5', sub: 'Wide' };
  }

  function renderChordGrid() {
    const grid = $('sm-chord-grid');
    const hdr = $('sm-chord-headers');
    const degrees = project.keyMode === 'minor' ? MINOR_DEGREES : MAJOR_DEGREES;
    hdr.innerHTML = degrees.map(d => '<span>' + d.roman + '</span>').join('');
    $('sm-chord-readout').textContent = NOTE_NAMES[project.keyRoot] + ' ' + (project.keyMode === 'minor' ? 'Minor' : 'Major');

    grid.innerHTML = '';
    for (let row = 0; row < 5; row++) {
      degrees.forEach((deg, col) => {
        const rootPc = (project.keyRoot + deg.semi) % 12;
        const rootName = NOTE_NAMES[rootPc];
        const rootMidi = 48 + rootPc; // C3..B3
        const notes = buildChordNotes(rootMidi, deg.q, row);
        const lbl = chordLabel(rootName, deg.q, row);

        const pad = document.createElement('button');
        pad.type = 'button';
        pad.className = 'sm-chord-pad';
        pad.dataset.row = String(row);
        pad.dataset.col = String(col);
        pad.dataset.roman = deg.roman;
        pad.setAttribute('aria-label', lbl.main + ' ' + deg.roman);
        pad.innerHTML = '<span class="sm-chord-name">' + lbl.main + '</span><span class="sm-chord-sub">' + lbl.sub + '</span>';

        pad.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          pad.classList.add('is-active');
          const tr = currentTrack();
          // Ensure melodic preset if user is on drums
          const playTrack = (PRESET_MAP[tr.presetId] && PRESET_MAP[tr.presetId].type === 'drums')
            ? { ...tr, presetId: 'concert-grand' }
            : tr;
          notes.forEach((m, i) => {
            engine.triggerNote(playTrack, m, 0.82, 0.85, (engine.ctx ? engine.ctx.currentTime : 0) + i * 0.008);
          });
          recordEvent(notes, 0.82, 1.0, false);
          $('sm-chord-readout').textContent = lbl.main + ' (' + deg.roman + ')';
          setTimeout(() => pad.classList.remove('is-active'), 220);
        });

        grid.appendChild(pad);
      });
    }
  }

  // --- 4x2 Drum Pads ---
  function renderDrumPads() {
    const grid = $('sm-drum-grid');
    grid.innerHTML = '';
    DRUM_PADS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sm-drum-pad';
      btn.dataset.note = String(p.note);
      btn.innerHTML = '<strong>' + p.name + '</strong><small>' + p.short + '</small>';
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.classList.add('is-active');
        const rect = btn.getBoundingClientRect();
        const relY = rect.height > 0 ? 1 - Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) : 0.8;
        const vel = padAccentFixed ? 0.95 : (0.5 + relY * 0.5);
        const kitId = $('sm-drum-kit-select').value || 'kit-trap';
        const tr = currentTrack();
        const playTrack = (PRESET_MAP[tr.presetId] && PRESET_MAP[tr.presetId].type === 'drums')
          ? tr
          : { ...tr, presetId: kitId };
        engine.triggerNote(playTrack, p.note, vel, 0.35);
        recordEvent(p.note, vel, 0.25, true);
        setTimeout(() => btn.classList.remove('is-active'), 150);
      });
      grid.appendChild(btn);
    });
  }

  // --- Arrange Lanes ---
  function renderArrangeLanes() {
    const list = $('sm-lanes-list');
    list.innerHTML = '';
    $('sm-bar-count-readout').textContent = project.bars + ' Bars';
    const pxPerBar = 64;
    const totalWidth = project.bars * pxPerBar;

    const clipActions = $('sm-clip-actions');
    if (selectedClipRef) {
      clipActions.hidden = false;
    } else {
      clipActions.hidden = true;
    }

    const rulerScroll = document.createElement('div');
    rulerScroll.className = 'sm-lane-timeline-scroll sm-ruler-scroll';
    rulerScroll.id = 'sm-ruler-scroll';
    const ruler = document.createElement('div');
    ruler.className = 'sm-ruler';
    ruler.id = 'sm-ruler';
    ruler.style.width = totalWidth + 'px';
    ruler.setAttribute('role', 'slider');
    ruler.setAttribute('aria-label', 'Playhead position');
    ruler.setAttribute('aria-valuemin', '0');
    ruler.setAttribute('aria-valuemax', String(project.bars * 4));
    ruler.setAttribute('aria-valuenow', String(playheadBeat));
    ruler.tabIndex = 0;
    ruler.title = 'Tap or drag to move the playhead. Alt/Option: no snap.';
    for (let b = 0; b < project.bars; b++) {
      const mark = document.createElement('span');
      mark.className = 'sm-ruler-bar';
      mark.style.left = (b * pxPerBar) + 'px';
      mark.textContent = String(b + 1);
      ruler.appendChild(mark);
    }
    const rulerPh = document.createElement('div');
    rulerPh.className = 'sm-playhead';
    rulerPh.style.left = ((playheadBeat / 4) * pxPerBar) + 'px';
    ruler.appendChild(rulerPh);
    bindMobileRuler(ruler);
    rulerScroll.appendChild(ruler);
    list.appendChild(rulerScroll);
    rulerScroll.addEventListener('scroll', () => syncMobileScroll(rulerScroll), { passive: true });

    project.tracks.forEach((tr, idx) => {
      const preset = PRESET_MAP[tr.presetId] || PRESETS[0];
      const lane = document.createElement('div');
      lane.className = 'sm-lane' + (idx === selectedTrackIndex ? ' is-selected' : '');

      const head = document.createElement('div');
      head.className = 'sm-lane-head';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.className = 'sm-lane-title-btn';
      titleBtn.innerHTML =
        '<span class="sm-lane-swatch" style="background:' + tr.color + '"></span>' +
        '<span class="sm-lane-meta"><strong>' + tr.name + (idx === selectedTrackIndex ? ' ●' : '') + '</strong>' +
        '<small>' + preset.name + ' · ' + (tr.clips || []).length + ' clip(s)</small></span>';
      titleBtn.addEventListener('click', () => {
        selectedTrackIndex = idx;
        renderTrackHeader();
        renderArrangeLanes();
      });

      const btns = document.createElement('div');
      btns.className = 'sm-lane-btns';

      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.className = 'sm-ms-btn' + (tr.mute ? ' is-mute' : '');
      mBtn.textContent = 'M';
      mBtn.setAttribute('aria-label', 'Mute ' + tr.name);
      mBtn.addEventListener('click', () => {
        pushUndo();
        tr.mute = !tr.mute;
        renderArrangeLanes();
        renderMixer();
      });

      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'sm-ms-btn' + (tr.solo ? ' is-solo' : '');
      sBtn.textContent = 'S';
      sBtn.setAttribute('aria-label', 'Solo ' + tr.name);
      sBtn.addEventListener('click', () => {
        pushUndo();
        tr.solo = !tr.solo;
        renderArrangeLanes();
        renderMixer();
      });

      const dBtn = document.createElement('button');
      dBtn.type = 'button';
      dBtn.className = 'sm-ms-btn';
      dBtn.textContent = '✕';
      dBtn.setAttribute('aria-label', 'Delete ' + tr.name);
      dBtn.addEventListener('click', () => {
        if (project.tracks.length <= 1) return;
        pushUndo();
        project.tracks.splice(idx, 1);
        selectedTrackIndex = Math.min(selectedTrackIndex, project.tracks.length - 1);
        selectedClipRef = null;
        renderAll();
      });

      btns.append(mBtn, sBtn, dBtn);
      head.append(titleBtn, btns);

      const scroll = document.createElement('div');
      scroll.className = 'sm-lane-timeline-scroll';
      const tl = document.createElement('div');
      tl.className = 'sm-lane-timeline';
      tl.style.width = totalWidth + 'px';

      for (let b = 0; b < project.bars; b++) {
        const bn = document.createElement('span');
        bn.className = 'sm-bar-num';
        bn.style.left = (b * pxPerBar + 4) + 'px';
        bn.textContent = String(b + 1);
        tl.appendChild(bn);
      }

      const ph = document.createElement('div');
      ph.className = 'sm-playhead';
      ph.style.left = ((playheadBeat / 4) * pxPerBar) + 'px';
      tl.appendChild(ph);

      (tr.clips || []).forEach((cl) => {
        const clipEl = document.createElement('button');
        clipEl.type = 'button';
        const isSel = selectedClipRef && selectedClipRef.trackId === tr.id && selectedClipRef.clipId === cl.id;
        clipEl.className = 'sm-clip' + (isSel ? ' is-selected' : '');
        clipEl.style.left = ((cl.startBeat / 4) * pxPerBar) + 'px';
        clipEl.style.width = Math.max(32, (cl.lengthBeats / 4) * pxPerBar - 2) + 'px';
        clipEl.style.background = tr.color;
        const visibleCount = (cl.notes || []).filter(n => !cl.trimmed || ((n.start || 0) >= 0 && (n.start || 0) < cl.lengthBeats)).length;
        clipEl.textContent = (cl.name || preset.name) + ' (' + visibleCount + ')';
        clipEl.dataset.clipId = cl.id;
        bindMobileClipDrag(clipEl, tr, cl);
        clipEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (suppressMobileClipClick) { suppressMobileClipClick = false; return; }
          selectedClipRef = { trackId: tr.id, clipId: cl.id };
          $('sm-clip-sel-label').textContent = tr.name + ' · Bar ' + (Math.floor(cl.startBeat / 4) + 1);
          renderArrangeLanes();
        });
        tl.appendChild(clipEl);
      });

      scroll.appendChild(tl);
      scroll.addEventListener('scroll', () => syncMobileScroll(scroll), { passive: true });
      lane.append(head, scroll);
      list.appendChild(lane);
    });
    list.querySelectorAll('.sm-lane-timeline-scroll').forEach(sc => { sc.scrollLeft = mobileTimelineScroll; });
  }

  let mobileTimelineScroll = 0;
  let suppressMobileClipClick = false;
  const mround = v => Math.round(v * 1000) / 1000;
  function syncMobileScroll(source) {
    const x = source.scrollLeft;
    if (!source.isConnected) return;
    mobileTimelineScroll = x;
    document.querySelectorAll('#sm-lanes-list .sm-lane-timeline-scroll').forEach(sc => {
      if (sc !== source && Math.abs(sc.scrollLeft - x) > 0.5) sc.scrollLeft = x;
    });
  }
  function mobileSeek(beat) {
    if (isRecording) return;
    playheadBeat = Math.max(0, Math.min(project.bars * 4 - 0.001, mround(beat)));
    scheduledNoteKeys.clear();
    nextMetroBeat = Math.ceil(playheadBeat - 1e-6);
    if (isPlaying && performance.now() >= lastTickMs) lastTickMs = performance.now();
    mobileSeekPending = isPlaying;
    updatePlayheadVisuals();
  }
  let mobileSeekPending = false;

  function bindMobileRuler(ruler) {
    let dragId = null;
    let tip = null;
    function apply(e) {
      const rect = ruler.getBoundingClientRect();
      let b = Math.max(0, (e.clientX - rect.left) / 16);
      const grid = quantizeStep > 0 ? quantizeStep : 0;
      if (!e.altKey && grid) b = Math.round(b / grid) * grid;
      b = Math.min(b, project.bars * 4 - 0.001);
      mobileSeek(b);
      if (!tip) {
        document.querySelectorAll('.sm-ruler-tip').forEach(old => old.remove());
        tip = document.createElement('div');
        tip.className = 'sm-ruler-tip';
        document.body.appendChild(tip);
      }
      tip.textContent = (Math.floor(playheadBeat / 4 + 1e-6) + 1) + '.' + (Math.floor((playheadBeat % 4) + 1e-6) + 1);
      tip.style.left = Math.max(4, Math.min(innerWidth - 64, e.clientX - 24)) + 'px';
      tip.style.top = (rect.bottom + 4) + 'px';
    }
    function end(e) {
      if (dragId === null || (e && e.pointerId !== dragId)) return;
      dragId = null;
      const old = tip; tip = null;
      if (old) setTimeout(() => old.remove(), 700);
    }
    ruler.addEventListener('pointerdown', e => {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      dragId = e.pointerId;
      try { ruler.setPointerCapture(e.pointerId); } catch (err) {}
      apply(e);
    });
    ruler.addEventListener('pointermove', e => { if (e.pointerId === dragId) { e.preventDefault(); apply(e); } });
    ruler.addEventListener('pointerup', end);
    ruler.addEventListener('pointercancel', end);
    ruler.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        mobileSeek(playheadBeat + (e.key === 'ArrowRight' ? 1 : -1) * (quantizeStep || 0.25));
      }
    });
  }

  function mobileNoteWindow(cl, nt) {
    const start = nt.start || 0;
    const dur = nt.dur || 0.5;
    if (!cl.trimmed && !cl.splitClip) return { start: (cl.startBeat || 0) + start, dur: dur };
    const end = Math.min(cl.lengthBeats, start + dur);
    const visible = Math.max(0, start);
    if (end <= visible || start >= cl.lengthBeats) return null;
    return { start: (cl.startBeat || 0) + visible, dur: end - visible };
  }

  function splitMobileAtPlayhead() {
    const at = mround(playheadBeat);
    let targets = [];
    if (selectedClipRef) {
      const tr = project.tracks.find(t => t.id === selectedClipRef.trackId);
      const cl = tr && (tr.clips || []).find(c => c.id === selectedClipRef.clipId);
      if (cl) targets.push({ tr, cl });
    } else {
      const tr = currentTrack();
      targets = (tr.clips || []).map(cl => ({ tr, cl }));
    }
    targets = targets.filter(({ cl }) => cl !== activeRecClip && at > cl.startBeat + 0.0625 - 1e-6 && at < cl.startBeat + cl.lengthBeats - 0.0625 + 1e-6);
    if (!targets.length) {
      $('sm-playhead-readout').textContent = 'Place playhead inside a clip to split';
      setTimeout(updatePlayheadVisuals, 1600);
      return false;
    }
    pushUndo();
    targets.forEach(({ tr, cl }) => {
      const cut = mround(at - cl.startBeat);
      const right = JSON.parse(JSON.stringify(cl));
      right.id = 'cl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      right.startBeat = at;
      right.lengthBeats = mround(cl.lengthBeats - cut);
      right.name = (cl.name || 'Clip') + ' (B)';
      right.notes = [];
      const left = [];
      (cl.notes || []).forEach(nt => {
        const st = nt.start || 0;
        if (st < cut - 1e-6) {
          const cp = Object.assign({}, nt);
          if (st + (nt.dur || 0.5) > cut) cp.dur = mround(cut - st);
          left.push(cp);
        } else {
          right.notes.push(Object.assign({}, nt, { start: mround(st - cut) }));
        }
      });
      cl.notes = left;
      cl.lengthBeats = cut;
      cl.splitClip = true;
      right.splitClip = true;
      tr.clips.splice(tr.clips.indexOf(cl) + 1, 0, right);
    });
    if (targets.length === 1) {
      const { tr, cl } = targets[0];
      const right = tr.clips[tr.clips.indexOf(cl) + 1];
      selectedClipRef = { trackId: tr.id, clipId: right.id };
    } else selectedClipRef = null;
    renderArrangeLanes();
    return true;
  }

  function bindMobileClipDrag(el, tr, cl) {
    ['l', 'r'].forEach(edge => {
      const h = document.createElement('span');
      h.className = 'sm-clip-trim sm-clip-trim-' + edge;
      h.dataset.edge = edge;
      h.setAttribute('aria-label', edge === 'l' ? 'Trim clip start' : 'Trim clip end');
      h.title = edge === 'l' ? 'Drag to trim start' : 'Drag to trim end';
      el.appendChild(h);
    });
    let d = null;
    el.addEventListener('pointerdown', e => {
      if (e.button != null && e.button !== 0) return;
      suppressMobileClipClick = false;
      const h = e.target.closest('.sm-clip-trim');
      const selected = selectedClipRef && selectedClipRef.clipId === cl.id && selectedClipRef.trackId === tr.id;
      if (!h && !selected) return;
      d = {
        id: e.pointerId, edge: h ? h.dataset.edge : null, x: e.clientX, moved: false,
        start: cl.startBeat || 0, len: cl.lengthBeats || 4,
        notes: JSON.parse(JSON.stringify(cl.notes || [])),
        scroll: el.parentElement.parentElement.scrollLeft
      };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      if (h) { e.preventDefault(); e.stopPropagation(); }
    });
    el.addEventListener('pointermove', e => {
      if (!d || e.pointerId !== d.id) return;
      const sc = el.parentElement.parentElement;
      const dx = e.clientX - d.x + (sc.scrollLeft - d.scroll);
      if (!d.moved && Math.abs(dx) < 4) return;
      if (!d.moved) { d.moved = true; pushUndo(); }
      e.preventDefault();
      const grid = !e.altKey && quantizeStep > 0 ? quantizeStep : 0;
      const snap = v => mround(grid ? Math.round(v / grid) * grid : v);
      const delta = dx / 16;
      const end = d.start + d.len;
      if (d.edge === 'l') {
        const st = Math.max(0, Math.min(end - 0.25, snap(d.start + delta)));
        cl.startBeat = mround(st);
        cl.lengthBeats = mround(end - st);
        cl.notes = d.notes.map(n => Object.assign({}, n, { start: mround((n.start || 0) - (st - d.start)) }));
        cl.trimmed = true;
      } else if (d.edge === 'r') {
        cl.lengthBeats = mround(Math.max(0.25, Math.min(project.bars * 4, snap(end + delta)) - d.start));
        cl.trimmed = true;
      } else {
        cl.startBeat = Math.max(0, Math.min(Math.max(0, project.bars * 4 - d.len), snap(d.start + delta)));
      }
      el.style.left = (cl.startBeat * 16) + 'px';
      el.style.width = Math.max(32, cl.lengthBeats * 16 - 2) + 'px';
    });
    function finish(e) {
      if (!d || e.pointerId !== d.id) return;
      const moved = d.moved;
      d = null;
      if (moved) {
        suppressMobileClipClick = true;
        setTimeout(() => { suppressMobileClipClick = false; }, 400);
        renderArrangeLanes();
      }
    }
    el.addEventListener('pointerup', finish);
    el.addEventListener('pointercancel', finish);
    if (selectedClipRef && selectedClipRef.clipId === cl.id && selectedClipRef.trackId === tr.id) el.classList.add('sm-clip-movable');
  }

  function updatePlayheadVisuals() {
    const bar = Math.floor(playheadBeat / 4) + 1;
    const beat = Math.floor(playheadBeat % 4) + 1;
    $('sm-playhead-readout').textContent = 'Bar ' + bar + '.' + beat;
    const leftPx = ((playheadBeat / 4) * 64) + 'px';
    document.querySelectorAll('.sm-playhead').forEach(el => { el.style.left = leftPx; });
    const ruler = $('sm-ruler');
    if (ruler) ruler.setAttribute('aria-valuenow', String(mround(playheadBeat)));
  }

  // --- Mix Tab ---
  function renderMixer() {
    const wrap = $('sm-mixer-strips');
    wrap.innerHTML = '';
    project.tracks.forEach((tr) => {
      const preset = PRESET_MAP[tr.presetId] || PRESETS[0];
      const strip = document.createElement('div');
      strip.className = 'sm-strip';

      strip.innerHTML =
        '<div class="sm-strip-head">' +
          '<span class="sm-lane-swatch" style="background:' + tr.color + '"></span>' +
          '<strong>' + tr.name + '</strong>' +
        '</div>' +
        '<div style="font-size:10.5px;color:#93a3c0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + preset.name + '</div>' +
        '<div class="sm-strip-slider-group"><label><span>Vol</span><span class="sm-vol-out">' + Math.round((tr.volume ?? 0.9) * 100) + '%</span></label>' +
          '<input type="range" class="sm-vol-in" min="0" max="125" value="' + Math.round((tr.volume ?? 0.9) * 100) + '" /></div>' +
        '<div class="sm-strip-slider-group"><label><span>Pan</span><span class="sm-pan-out">' + (tr.pan === 0 ? 'C' : (tr.pan < 0 ? 'L' + Math.round(-tr.pan * 100) : 'R' + Math.round(tr.pan * 100))) + '</span></label>' +
          '<input type="range" class="sm-pan-in" min="-100" max="100" value="' + Math.round((tr.pan || 0) * 100) + '" /></div>' +
        '<div class="sm-strip-slider-group"><label><span>Reverb</span><span class="sm-rev-out">' + Math.round((tr.reverbSend || 0) * 100) + '%</span></label>' +
          '<input type="range" class="sm-rev-in" min="0" max="80" value="' + Math.round((tr.reverbSend || 0) * 100) + '" /></div>' +
        '<div class="sm-strip-slider-group"><label><span>Delay</span><span class="sm-dly-out">' + Math.round((tr.delaySend || 0) * 100) + '%</span></label>' +
          '<input type="range" class="sm-dly-in" min="0" max="70" value="' + Math.round((tr.delaySend || 0) * 100) + '" /></div>' +
        '<div class="sm-strip-ms">' +
          '<button type="button" class="sm-ms-btn sm-m-btn' + (tr.mute ? ' is-mute' : '') + '">M</button>' +
          '<button type="button" class="sm-ms-btn sm-s-btn' + (tr.solo ? ' is-solo' : '') + '">S</button>' +
        '</div>';

      strip.querySelector('.sm-vol-in').addEventListener('input', (e) => {
        tr.volume = Number(e.target.value) / 100;
        strip.querySelector('.sm-vol-out').textContent = e.target.value + '%';
      });
      strip.querySelector('.sm-pan-in').addEventListener('input', (e) => {
        const v = Number(e.target.value);
        tr.pan = v / 100;
        strip.querySelector('.sm-pan-out').textContent = v === 0 ? 'C' : (v < 0 ? 'L' + (-v) : 'R' + v);
      });
      strip.querySelector('.sm-rev-in').addEventListener('input', (e) => {
        tr.reverbSend = Number(e.target.value) / 100;
        strip.querySelector('.sm-rev-out').textContent = e.target.value + '%';
      });
      strip.querySelector('.sm-dly-in').addEventListener('input', (e) => {
        tr.delaySend = Number(e.target.value) / 100;
        strip.querySelector('.sm-dly-out').textContent = e.target.value + '%';
      });
      strip.querySelector('.sm-m-btn').addEventListener('click', () => {
        tr.mute = !tr.mute;
        renderMixer();
        renderArrangeLanes();
      });
      strip.querySelector('.sm-s-btn').addEventListener('click', () => {
        tr.solo = !tr.solo;
        renderMixer();
        renderArrangeLanes();
      });

      wrap.appendChild(strip);
    });
  }

  // --- Songs Tab ---
  function loadSavedSongs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeSavedSongs(songs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(songs));
    } catch (e) {}
  }

  function setSongsStatus(msg) {
    $('sm-songs-status').textContent = msg;
  }

  function renderSavedSongs() {
    $('sm-song-title').value = project.title || 'Untitled Spark Session';
    const list = $('sm-saved-songs-list');
    const songs = loadSavedSongs();
    if (!songs.length) {
      list.innerHTML = '<div style="font-size:12px;color:#93a3c0">No saved songs yet. Tap Save above to store your session on this device.</div>';
      return;
    }
    list.innerHTML = '';
    songs.forEach((s) => {
      const item = document.createElement('div');
      item.className = 'sm-saved-item';
      const dt = s.savedAt ? new Date(s.savedAt).toLocaleString() : '';
      item.innerHTML =
        '<div class="sm-saved-meta"><strong>' + (s.title || 'Untitled') + '</strong><small>' + (s.bpm || 120) + ' BPM · ' + ((s.tracks && s.tracks.length) || 0) + ' tracks</small></div>' +
        '<div style="font-size:10.5px;color:#93a3c0">' + dt + '</div>' +
        '<div class="sm-saved-actions">' +
          '<button type="button" class="sm-s-load">Load</button>' +
          '<button type="button" class="sm-s-ren">Rename</button>' +
          '<button type="button" class="sm-s-del" style="color:#ff4d6d">Delete</button>' +
        '</div>';

      item.querySelector('.sm-s-load').addEventListener('click', () => {
        stopPlayback();
        pushUndo();
        project = JSON.parse(JSON.stringify(s));
        selectedTrackIndex = 0;
        selectedClipRef = null;
        renderAll();
        setSongsStatus('Loaded "' + project.title + '"');
      });

      item.querySelector('.sm-s-ren').addEventListener('click', () => {
        const nextName = window.prompt('Rename song:', s.title || 'Untitled');
        if (nextName && nextName.trim()) {
          const all = loadSavedSongs();
          const target = all.find(x => x.id === s.id);
          if (target) {
            target.title = nextName.trim();
            if (project.id === s.id) project.title = target.title;
            writeSavedSongs(all);
            renderSavedSongs();
            setSongsStatus('Renamed to "' + target.title + '"');
          }
        }
      });

      item.querySelector('.sm-s-del').addEventListener('click', () => {
        const all = loadSavedSongs().filter(x => x.id !== s.id);
        writeSavedSongs(all);
        renderSavedSongs();
        setSongsStatus('Deleted "' + (s.title || 'Untitled') + '"');
      });

      list.appendChild(item);
    });
  }

  // --- Preset Bottom Sheet ---
  let sheetCat = CATEGORIES[0];

  function openPresetSheet() {
    const tr = currentTrack();
    const cur = PRESET_MAP[tr.presetId] || PRESETS[0];
    sheetCat = cur.category;
    renderPresetSheet();
    $('sm-preset-sheet').hidden = false;
  }

  function closePresetSheet() {
    $('sm-preset-sheet').hidden = true;
  }

  function renderPresetSheet() {
    const catsEl = $('sm-sheet-cats');
    catsEl.innerHTML = '';
    CATEGORIES.forEach((cat) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sm-cat-pill' + (cat === sheetCat ? ' is-active' : '');
      b.textContent = cat;
      b.addEventListener('click', () => {
        sheetCat = cat;
        renderPresetSheet();
      });
      catsEl.appendChild(b);
    });

    const tr = currentTrack();
    const listEl = $('sm-sheet-list');
    listEl.innerHTML = '';
    PRESETS.filter(p => p.category === sheetCat).forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sm-preset-item' + (tr.presetId === p.id ? ' is-selected' : '');
      b.innerHTML = '<strong>' + p.name + '</strong><small>' + p.category + '</small>';
      b.addEventListener('click', () => {
        pushUndo();
        tr.presetId = p.id;
        renderTrackHeader();
        renderArrangeLanes();
        renderMixer();
        // Quick preview note
        engine.triggerNote(tr, p.type === 'drums' ? 36 : 60, 0.8, 0.35);
        closePresetSheet();
      });
      listEl.appendChild(b);
    });
  }

  // --- Transport & Engine UI Updates ---
  function updateTransportUI() {
    const topPlay = $('sm-top-play');
    const arrPlay = $('sm-arr-play');
    const topRec = $('sm-top-rec');
    const arrRec = $('sm-arr-rec');

    topPlay.textContent = isPlaying ? '■' : '▶';
    topPlay.classList.toggle('is-playing', isPlaying);
    arrPlay.textContent = isPlaying ? '■ Stop' : '▶ Play';
    arrPlay.classList.toggle('is-playing', isPlaying);

    topRec.classList.toggle('is-recording', isRecording);
    arrRec.classList.toggle('is-recording', isRecording);

    $('sm-top-bpm-val').textContent = String(project.bpm);
    $('sm-arr-bpm-val').textContent = String(project.bpm);
    $('sm-arr-loop').setAttribute('aria-pressed', String(loopEnabled));
    $('sm-arr-metro').setAttribute('aria-pressed', String(metroEnabled));
    $('sm-arr-countin').setAttribute('aria-pressed', String(countInEnabled));
  }

  function updateEngineUI() {
    const st = engine.getStats();
    const mode = st.workletActive ? 'AudioWorklet' : 'Mobile Bus';
    $('sm-engine-label').textContent = '∞ Infinity · ' + mode;
    $('sm-mix-engine-stats').textContent =
      Math.round(st.sampleRate / 1000) + ' kHz · ' + mode + ' · ' + st.activeVoices + '/' + st.maxVoices + ' Voices · NaN Guard: ' + st.nanCount;
  }

  function meterLoop() {
    const { l, r } = engine.getStereoPeaks();
    const ml = $('sm-meter-l');
    const mr = $('sm-meter-r');
    if (ml) ml.style.width = Math.min(100, Math.round(l * 120)) + '%';
    if (mr) mr.style.width = Math.min(100, Math.round(r * 120)) + '%';
    requestAnimationFrame(meterLoop);
  }

  function renderAll() {
    renderTrackHeader();
    renderPiano();
    renderChordGrid();
    renderDrumPads();
    renderArrangeLanes();
    renderMixer();
    renderSavedSongs();
    updateTransportUI();
    updateEngineUI();
  }

  // =========================================================================
  // 6. EVENT WIRING
  // =========================================================================
  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.sm-nav-btn').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('sm-nav-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.sm-panel').forEach(p => {
      p.classList.toggle('sm-panel-active', p.id === 'panel-' + tab);
    });
    if (tab === 'mix') {
      renderMixer();
      updateEngineUI();
    } else if (tab === 'arrange') {
      renderArrangeLanes();
    } else if (tab === 'songs') {
      renderSavedSongs();
    }
  }

  function switchSurface(surf) {
    activeSurface = surf;
    document.querySelectorAll('.sm-seg-btn').forEach(btn => {
      const active = btn.dataset.surface === surf;
      btn.classList.toggle('sm-seg-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.sm-surface').forEach(s => {
      s.classList.toggle('sm-surface-active', s.id === 'surface-' + surf);
    });
  }

  function addTrack(presetId) {
    pushUndo();
    const idx = project.tracks.length;
    const pid = presetId || PRESETS[idx % PRESETS.length].id;
    project.tracks.push({
      id: 'tr_' + Date.now() + '_' + idx,
      name: 'Track ' + (idx + 1),
      presetId: pid,
      color: TRACK_COLORS[idx % TRACK_COLORS.length],
      volume: 0.88,
      pan: 0,
      mute: false,
      solo: false,
      reverbSend: 0.15,
      delaySend: 0,
      clips: []
    });
    selectedTrackIndex = project.tracks.length - 1;
    renderAll();
  }

  function changeBpm(delta) {
    project.bpm = Math.max(60, Math.min(200, project.bpm + delta));
    engine.setDelayBpm(project.bpm);
    updateTransportUI();
  }

  function bindEvents() {
    // Aggressive first-gesture audio unlock for iPhone Safari & Android Chrome
    const unlockOnce = () => {
      engine.ensureContext();
      updateEngineUI();
    };
    window.addEventListener('touchstart', unlockOnce, { passive: true, once: true });
    window.addEventListener('pointerdown', unlockOnce, { passive: true, once: true });

    // Bottom Tabs
    document.querySelectorAll('.sm-nav-btn').forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Surface Toggle
    document.querySelectorAll('.sm-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => switchSurface(btn.dataset.surface));
    });

    // Track Switcher
    $('sm-prev-track').addEventListener('click', () => {
      selectedTrackIndex = (selectedTrackIndex - 1 + project.tracks.length) % project.tracks.length;
      renderTrackHeader();
      renderArrangeLanes();
    });
    $('sm-next-track').addEventListener('click', () => {
      selectedTrackIndex = (selectedTrackIndex + 1) % project.tracks.length;
      renderTrackHeader();
      renderArrangeLanes();
    });
    $('sm-open-preset-sheet').addEventListener('click', openPresetSheet);
    $('sm-close-preset-sheet').addEventListener('click', closePresetSheet);
    $('sm-preset-sheet').addEventListener('click', (e) => {
      if (e.target === $('sm-preset-sheet')) closePresetSheet();
    });
    $('sm-quick-add-track').addEventListener('click', () => addTrack());
    $('sm-arr-add-track').addEventListener('click', () => addTrack());

    // Keys Controls
    $('sm-oct-down').addEventListener('click', () => {
      octave = Math.max(1, octave - 1);
      renderPiano();
    });
    $('sm-oct-up').addEventListener('click', () => {
      octave = Math.min(6, octave + 1);
      renderPiano();
    });
    $('sm-scale-lock').addEventListener('change', (e) => {
      scaleLock = e.target.value;
      renderPiano();
    });

    // Chord Controls
    $('sm-chord-key').addEventListener('change', (e) => {
      project.keyRoot = Number(e.target.value);
      renderChordGrid();
      renderPiano();
    });
    $('sm-chord-mode').addEventListener('change', (e) => {
      project.keyMode = e.target.value;
      renderChordGrid();
    });

    // Drum Kit Controls
    $('sm-drum-kit-select').addEventListener('change', (e) => {
      const tr = currentTrack();
      if (PRESET_MAP[tr.presetId] && PRESET_MAP[tr.presetId].type === 'drums') {
        tr.presetId = e.target.value;
        renderTrackHeader();
        renderArrangeLanes();
      }
    });
    $('sm-pad-accent-btn').addEventListener('click', (e) => {
      padAccentFixed = !padAccentFixed;
      e.target.setAttribute('aria-pressed', String(padAccentFixed));
      e.target.textContent = padAccentFixed ? 'Vel: Full' : 'Vel: Dynamic';
    });

    // Top & Arrange Transport
    $('sm-top-play').addEventListener('click', () => startPlayback(false));
    $('sm-arr-play').addEventListener('click', () => startPlayback(false));
    $('sm-top-rec').addEventListener('click', () => {
      if (isRecording) stopPlayback();
      else startPlayback(true);
    });
    $('sm-arr-rec').addEventListener('click', () => {
      if (isRecording) stopPlayback();
      else startPlayback(true);
    });
    $('sm-top-bpm-btn').addEventListener('click', () => switchTab('arrange'));
    $('sm-bpm-down').addEventListener('click', () => changeBpm(-5));
    $('sm-bpm-up').addEventListener('click', () => changeBpm(5));
    $('sm-arr-loop').addEventListener('click', () => { loopEnabled = !loopEnabled; updateTransportUI(); });
    $('sm-arr-metro').addEventListener('click', () => { metroEnabled = !metroEnabled; updateTransportUI(); });
    $('sm-arr-countin').addEventListener('click', () => { countInEnabled = !countInEnabled; updateTransportUI(); });
    $('sm-quantize-select').addEventListener('change', (e) => { quantizeStep = Number(e.target.value); });
    $('sm-undo-btn').addEventListener('click', undo);
    $('sm-redo-btn').addEventListener('click', redo);

    // Selected Clip Actions
    $('sm-clip-split').addEventListener('click', splitMobileAtPlayhead);
    $('sm-arr-split').addEventListener('click', splitMobileAtPlayhead);
    document.addEventListener('keydown', e => {
      if (activeTab !== 'arrange' || e.repeat || e.altKey || e.shiftKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 't') {
        e.preventDefault();
        splitMobileAtPlayhead();
      }
    });
    $('sm-clip-dup').addEventListener('click', () => {
      if (!selectedClipRef) return;
      const tr = project.tracks.find(t => t.id === selectedClipRef.trackId);
      if (!tr) return;
      const cl = tr.clips.find(c => c.id === selectedClipRef.clipId);
      if (!cl) return;
      pushUndo();
      const copy = JSON.parse(JSON.stringify(cl));
      copy.id = 'cl_' + Date.now();
      copy.startBeat = cl.startBeat + cl.lengthBeats;
      tr.clips.push(copy);
      const barsNeeded = Math.ceil((copy.startBeat + copy.lengthBeats) / 4);
      if (barsNeeded > project.bars && project.bars < 64) project.bars = Math.min(64, barsNeeded);
      selectedClipRef = { trackId: tr.id, clipId: copy.id };
      renderArrangeLanes();
    });
    $('sm-clip-del').addEventListener('click', () => {
      if (!selectedClipRef) return;
      const tr = project.tracks.find(t => t.id === selectedClipRef.trackId);
      if (!tr) return;
      pushUndo();
      tr.clips = tr.clips.filter(c => c.id !== selectedClipRef.clipId);
      selectedClipRef = null;
      renderArrangeLanes();
    });
    $('sm-clip-desel').addEventListener('click', () => {
      selectedClipRef = null;
      renderArrangeLanes();
    });

    // Mix Master Controls
    $('sm-limiter-toggle').addEventListener('change', (e) => {
      engine.setLimiterEnabled(e.target.checked);
      updateEngineUI();
    });
    $('sm-master-vol').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      engine.setMasterVolume(v / 100);
      $('sm-master-vol-val').textContent = v + '%';
    });
    $('sm-audio-panic').addEventListener('click', () => {
      stopPlayback();
      engine.panic();
      updateEngineUI();
    });

    // Songs Tab Actions
    $('sm-save-song-btn').addEventListener('click', () => {
      project.title = ($('sm-song-title').value || 'Untitled Spark Session').trim();
      const snapshot = JSON.parse(JSON.stringify(project));
      snapshot.savedAt = Date.now();
      const all = loadSavedSongs().filter(s => s.id !== snapshot.id);
      all.unshift(snapshot);
      writeSavedSongs(all);
      renderSavedSongs();
      setSongsStatus('Saved "' + snapshot.title + '"');
    });

    $('sm-new-song-btn').addEventListener('click', () => {
      stopPlayback();
      pushUndo();
      project = makeDefaultProject();
      selectedTrackIndex = 0;
      selectedClipRef = null;
      renderAll();
      setSongsStatus('Created new session');
    });

    $('sm-export-wav-btn').addEventListener('click', async () => {
      setSongsStatus('Rendering .WAV offline...');
      try {
        const blob = await engine.exportWavBlob(project);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const safeName = (project.title || 'spark-mobile').replace(/[^a-z0-9-_]+/gi, '_');
        a.href = url;
        a.download = safeName + '.wav';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setSongsStatus('Exported ' + safeName + '.wav (' + Math.round(blob.size / 1024) + ' KB)');
      } catch (err) {
        setSongsStatus('WAV export error: ' + err.message);
      }
    });

    $('sm-export-json-btn').addEventListener('click', () => {
      project.title = ($('sm-song-title').value || 'Untitled Spark Session').trim();
      const payload = {
        format: 'spark-project-v1',
        source: 'spark-mobile',
        exportedAt: new Date().toISOString(),
        project
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (project.title || 'spark-mobile').replace(/[^a-z0-9-_]+/gi, '_');
      a.href = url;
      a.download = safeName + '.spark.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setSongsStatus('Exported ' + safeName + '.spark.json');
    });

    $('sm-import-json-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        const imported = data.project || data;
        if (!imported || !Array.isArray(imported.tracks)) {
          throw new Error('Invalid .spark.json project file');
        }
        stopPlayback();
        pushUndo();
        project = imported;
        if (!project.id) project.id = 'song_' + Date.now();
        selectedTrackIndex = 0;
        selectedClipRef = null;
        renderAll();
        setSongsStatus('Imported "' + (project.title || file.name) + '"');
      } catch (err) {
        setSongsStatus('Import failed: ' + err.message);
      } finally {
        e.target.value = '';
      }
    });
  }

  // Expose API for diagnostics & verification
  window.SparkMobileEngine = {
    engine,
    getProject: () => project,
    getPlayhead: () => playheadBeat,
    refresh: () => renderAll(),
    getStats: () => engine.getStats(),
    getPeak: () => engine.getPeak(),
    getNanCount: () => engine.getNanCount(),
    exportWavBlob: () => engine.exportWavBlob(project),
    switchTab,
    switchSurface,
    presets: PRESETS
  };

  // Init
  bindEvents();
  renderAll();
  requestAnimationFrame(meterLoop);
})();
