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
  var sr = 44100;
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
  return { buffer: encodeWav(out), report: { peakIn: a.peak, rmsIn: a.rms, lowDb: lowDb, presDb: presDb, airDb: airDb, makeup: makeup } };
}

window.galaSparkMasterV1 = { version: '1.0.0', master: master };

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
