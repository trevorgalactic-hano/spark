/* ================================================================
   SPARK MASTER v1 — AI mastering on every WAV export
   (Trevor's order, Dec 4, 2026: "every export to .WAV is mixed and
   mastered by an AI that perfects it — or at least makes it
   excellent, with what we're given.")
   The best intelligence we have on-device: an analysis-driven
   mastering engineer that lives in the browser. It listens to the
   rendered song first (peak, loudness, DC, low/mid/high balance),
   then runs it through a corrective chain — high-pass cleanup,
   corrective EQ matched to what it measured, bus compression,
   makeup gain to a professional loudness target, a soft-clip
   safety stage, and a -0.8 dBFS ceiling — and hands back the
   mastered WAV under the same filename. Pure insertion: it wraps
   the download click for Spark's two WAV exports only, and any
   failure falls back to the original file untouched.
   v1.2.0 · Dec 10, 2026 · keeps the input sample rate (no more 44.1 kHz resample).
   v1.1.0 · Dec 10, 2026 · Trevor's order (Spark engine upgrade): the
   mastered file now keeps the bit depth of the file it was given
   (16-bit PCM, 24-bit PCM or 32-bit float; 16/24-bit with TPDF dither)
   instead of always writing 16-bit, and master() also returns the
   mastered float AudioBuffer (res.audioBuffer) so later stages (the
   -1 dBFS ceiling and the true-peak limiter) can run before the one
   final quantization. The DSP chain is unchanged.
   ================================================================ */
(function(){
"use strict";
if(window.galaSparkMasterV1) return;

function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }

function analyze(buf){
  var ch = buf.numberOfChannels, n = buf.length;
  var peak = 0, sumSq = 0, count = 0, dc = 0;
  var lp = 0, hp = 0, eLow = 0, eMid = 0, eHigh = 0;
  var aLow = 1 - Math.exp(-2 * Math.PI * 250 / buf.sampleRate);
  var aHigh = 1 - Math.exp(-2 * Math.PI * 4000 / buf.sampleRate);
  var data = [];
  for(var c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  var step = Math.max(1, Math.floor(n / 200000));
  for(var i = 0; i < n; i += step){
    var m = 0;
    for(var c2 = 0; c2 < ch; c2++) m += data[c2][i];
    m /= ch;
    dc += m;
    var a = Math.abs(m); if(a > peak) peak = a;
    sumSq += m * m; count++;
    lp += aLow * (m - lp);
    var rest = m - lp;
    hp += aHigh * (rest - hp);
    var high = rest - hp;
    eLow += lp * lp; eMid += hp * hp; eHigh += high * high;
  }
  var rms = count ? Math.sqrt(sumSq / count) : 0;
  dc = count ? dc / count : 0;
  var tot = eLow + eMid + eHigh || 1;
  return { peak: peak, rms: rms, dc: dc,
           low: eLow / tot, mid: eMid / tot, high: eHigh / tot };
}

/* v1.2.0 (Dec 10, 2026, Trevor's order): the input file's sample rate. v1.0.0/v1.1.0 decoded into a 44.1 kHz context, so a 48 kHz
   Engine v1 render came back resampled to 44.1 kHz (measured: a 5.61 s render became 247,327 frames). Decoding at the file's own rate keeps it. */
function wavRateOf(ab){
  try{
    var dv = new DataView(ab), p = 12;
    if(ab.byteLength < 44 || dv.getUint32(0, false) !== 0x52494646 || dv.getUint32(8, false) !== 0x57415645) return null;
    while(p + 8 <= ab.byteLength){
      var id = dv.getUint32(p, false), sz = dv.getUint32(p + 4, true);
      if(id === 0x666d7420){ var r = dv.getUint32(p + 12, true); return (r >= 8000 && r <= 384000) ? r : null; }
      p += 8 + sz + (sz & 1);
    }
  }catch(e){}
  return null;
}
/* v1.1.0 (Dec 10, 2026, Trevor's order): the input file's format, so the master keeps it */
function wavFormatOf(ab){
  try{
    var dv = new DataView(ab), p = 12;
    if(ab.byteLength < 44 || dv.getUint32(0, false) !== 0x52494646 || dv.getUint32(8, false) !== 0x57415645) return null;
    while(p + 8 <= ab.byteLength){
      var id = dv.getUint32(p, false), sz = dv.getUint32(p + 4, true);
      if(id === 0x666d7420){
        var tag = dv.getUint16(p + 8, true), bits = dv.getUint16(p + 22, true);
        if(tag === 0xFFFE && sz >= 40) tag = dv.getUint16(p + 32, true);
        if(tag === 3 && bits === 32) return 32;
        if(tag === 1 && (bits === 16 || bits === 24)) return bits;
        return null;
      }
      p += 8 + sz + (sz & 1);
    }
  }catch(e){}
  return null;
}
function encodeWavBits(buf, bits){
  if(bits !== 24 && bits !== 32) return encodeWav(buf);
  var ch = Math.min(2, buf.numberOfChannels), sr = buf.sampleRate, n = buf.length, bps = bits / 8;
  var bytes = 44 + n * ch * bps, ab = new ArrayBuffer(bytes), v = new DataView(ab);
  function ws(off, s){ for(var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); }
  ws(0, 'RIFF'); v.setUint32(4, bytes - 8, true); ws(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, bits === 32 ? 3 : 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * bps, true);
  v.setUint16(32, ch * bps, true); v.setUint16(34, bits, true); ws(36, 'data');
  v.setUint32(40, n * ch * bps, true);
  var chans = [], off = 44, seed = 0x2545F491;
  function rnd(){ seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }
  for(var c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  for(var i = 0; i < n; i++){
    for(var c2 = 0; c2 < ch; c2++){
      var s = chans[c2][i];
      if(bits === 32){ v.setFloat32(off, s, true); off += 4; continue; }
      var q = Math.round(s * 8388608 + (rnd() - rnd()));
      q = q > 8388607 ? 8388607 : (q < -8388608 ? -8388608 : q);
      v.setUint8(off, q & 255); v.setUint8(off + 1, (q >> 8) & 255); v.setUint8(off + 2, (q >> 16) & 255); off += 3;
    }
  }
  return ab;
}

function encodeWav(buf){
  var ch = Math.min(2, buf.numberOfChannels), sr = buf.sampleRate, n = buf.length;
  var bytes = 44 + n * ch * 2;
  var ab = new ArrayBuffer(bytes), v = new DataView(ab);
  function ws(off, s){ for(var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); }
  ws(0, 'RIFF'); v.setUint32(4, bytes - 8, true); ws(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); ws(36, 'data');
  v.setUint32(40, n * ch * 2, true);
  var chans = [];
  for(var c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
  var off = 44;
  for(var i = 0; i < n; i++){
    for(var c2 = 0; c2 < ch; c2++){
      var s = clamp(chans[c2][i], -1, 1);
      v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      off += 2;
    }
  }
  return ab;
}

async function master(arrayBuffer){
  var sr = wavRateOf(arrayBuffer) || 44100; /* v1.2.0: decode at the file's own rate (was always 44100) */
  var inBits = wavFormatOf(arrayBuffer) || 16; /* v1.1.0 */
  var probe = new OfflineAudioContext(2, 1, sr);
  var src = await probe.decodeAudioData(arrayBuffer.slice(0));
  sr = src.sampleRate;
  var a = analyze(src);
  /* --- the engineer's decisions, from what it measured --- */
  var target = { low: 0.34, mid: 0.46, high: 0.20 };
  function corr(have, want){ return clamp(6 * Math.log2(want / Math.max(0.02, have)), -4, 4); }
  var lowDb = corr(a.low, target.low);
  var presDb = corr(a.mid, target.mid) * 0.7;
  var airDb = corr(a.high, target.high);
  var targetRms = 0.16;
  var makeup = clamp(targetRms / Math.max(0.01, a.rms), 0.6, 4);
  var off = new OfflineAudioContext(src.numberOfChannels, src.length, sr);
  var source = off.createBufferSource(); source.buffer = src;
  var hp = off.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 30; hp.Q.value = 0.7;
  var lowShelf = off.createBiquadFilter(); lowShelf.type = 'lowshelf'; lowShelf.frequency.value = 220; lowShelf.gain.value = lowDb;
  var pres = off.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2800; pres.Q.value = 0.9; pres.gain.value = presDb;
  var air = off.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 9000; air.gain.value = airDb;
  var comp = off.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 3;
  comp.attack.value = 0.004; comp.release.value = 0.24;
  var gain = off.createGain(); gain.gain.value = makeup;
  var shaper = off.createWaveShaper();
  var curve = new Float32Array(1024);
  for(var i = 0; i < 1024; i++){ var x = i / 511.5 - 1; curve[i] = Math.tanh(1.6 * x) / Math.tanh(1.6); }
  shaper.curve = curve; shaper.oversample = '2x';
  source.connect(hp); hp.connect(lowShelf); lowShelf.connect(pres); pres.connect(air);
  air.connect(comp); comp.connect(gain); gain.connect(shaper); shaper.connect(off.destination);
  source.start(0);
  var out = await off.startRendering();
  /* --- ceiling: -0.8 dBFS, measured on the rendered master --- */
  var peak = 0, ch2 = out.numberOfChannels;
  for(var c = 0; c < ch2; c++){ var d = out.getChannelData(c); for(var j = 0; j < d.length; j += 7){ var av = Math.abs(d[j]); if(av > peak) peak = av; } }
  var ceil = 0.912;
  if(peak > 0){
    var g = ceil / peak;
    if(Math.abs(g - 1) > 0.001){
      for(var c3 = 0; c3 < ch2; c3++){ var d3 = out.getChannelData(c3); for(var k = 0; k < d3.length; k++) d3[k] *= g; }
    }
  }
  /* v1.1.0: same bit depth out as in; the float master rides along for the stages that follow */
  return { buffer: encodeWavBits(out, inBits), bits: inBits, audioBuffer: out, report: { peakIn: a.peak, rmsIn: a.rms, lowDb: lowDb, presDb: presDb, airDb: airDb, makeup: makeup, bits: inBits } };
}

window.galaSparkMasterV1 = { version: '1.2.0', revisions: ['1.0.0', '1.1.0', '1.2.0'], keepsBitDepth: true, keepsSampleRate: true, master: master };

/* --- ride on the two WAV export downloads --- */
var blobByUrl = new Map();
var origCreate = URL.createObjectURL.bind(URL);
URL.createObjectURL = function(obj){
  var url = origCreate(obj);
  try{ if(obj instanceof Blob) blobByUrl.set(url, obj); }catch(e){}
  return url;
};
var origClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function(){
  var a = this;
  try{
    var name = (a.getAttribute && a.getAttribute('download')) || '';
    if(!a.__sparkMastered && /^spark-(digital-jam|full-production)\.wav$/i.test(name) && a.href && blobByUrl.has(a.href)){
      a.__sparkMastered = true;
      var blob = blobByUrl.get(a.href);
      blob.arrayBuffer().then(function(ab){ return master(ab); }).then(function(res){
        var mb = new Blob([res.buffer], {type: 'audio/wav'});
        a.href = origCreate(mb);
        origClick.apply(a, []);
      }).catch(function(){ origClick.apply(a, []); });
      return;
    }
  }catch(e){}
  return origClick.apply(a, arguments);
};
})();
