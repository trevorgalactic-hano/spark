/* =============================================================================
   SPARK MIDI SPLIT & JOIN v1.0.0 · Dec 26, 2026 · HB-109
   Studio-grade MIDI Split and Join (Merge / Consolidate) for the Spark Arranger.
   - Split at Playhead: Arranger toolbar (Desktop + iPhone), clip action bar,
     Cmd+E / Ctrl+E (or S when Musical Typing is OFF). Splits the selected MIDI clip
     at the playhead; with a Section marquee (or no clip selected) splits every
     clip crossing the playhead on the selected track(s).
   - Scissors mode: click / tap a clip to split it right at that grid line.
   - Join: Arranger toolbar, Section action bar, clip action bar, Cmd+J / Ctrl+J.
     Joins 2+ clips per track from a Section marquee, a Shift+Click multi-clip
     selection, or (fallback) the selected clip with its neighbour / all clips on
     the selected track.
   - Notes: sustained notes crossing a split are trimmed to the cut; notes at or
     after the cut move to the right clip with exact relative timing, pitch,
     velocity and length. Looped clips are materialized first so what you hear
     before is exactly what you hear after. track.events / drum grids are rebuilt
     through the Arranger grid engine (syncTrackFromClips).
   - Undo / Redo: edits are plain song-state changes recorded by Spark Undo/Redo.
   - API: window.sparkMidiSplitJoinV1 = { splitAtPlayhead, splitClipAtBar,
     joinSelected, joinTrackClips, ... }
   Zero tracking, >=44px touch targets, prefers-reduced-motion respected.
   ============================================================================= */
(function () {
  'use strict';
  if (window.sparkMidiSplitJoinV1) return;

  var VERSION = '1.0.0';
  var EPS = 1e-4;
  var MIN_PART = 0.0625; /* beats: smallest piece a split may leave (1/64 note) */

  var multi = [];          /* Shift+Click multi-clip selection: [{ rowKey, clipId }] */
  var scissors = false;
  var booted = false;
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function LAB() { return window.galaSparkLab || null; }
  function SS() { return window.sparkSectionSelectV1 || null; }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function uid(p) { return (p || 'mid') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function rows() { var sd = SD(); return (sd && typeof sd.rows === 'function') ? (sd.rows() || []) : []; }
  function rowKey(r) { var sd = SD(); return (sd && typeof sd.rowKey === 'function') ? sd.rowKey(r) : (r.kind + ':' + r.idx); }
  function findRow(key) { var rs = rows(); for (var i = 0; i < rs.length; i++) if (rowKey(rs[i]) === key) return rs[i]; return null; }
  function trackNumber(r) { var rs = rows(); var k = r ? rowKey(r) : null; for (var i = 0; i < rs.length; i++) { if (rs[i] === r || rowKey(rs[i]) === k) return i + 1; } return 1; }
  function beatsPerBar() {
    var ag = AG();
    try { var m = ag && ag.getMeter && ag.getMeter(); if (m && m.beatsPerBar) return m.beatsPerBar; } catch (e) {}
    return 4;
  }
  function clipsOf(r) {
    var ag = AG();
    if (!r || !r.tr) return [];
    try { if (ag && typeof ag.ensureClips === 'function') return ag.ensureClips(r) || []; } catch (e) {}
    return Array.isArray(r.tr.sdClips) ? r.tr.sdClips : [];
  }
  function sortedClips(r) { return clipsOf(r).slice().sort(function (a, b) { return a.startBeat - b.startBeat; }); }
  function isMidiClip(c) { return !!c && c.kind !== 'audio'; }
  function clipEnd(c) { return (c.startBeat || 0) + (c.durationBeats || 0); }

  /* ---------------- toast ---------------- */
  function toast(msg, ms) {
    var t = $('smsjToast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'smsjToast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 2800);
  }

  /* ---------------- playhead ---------------- */
  function playheadBeat() {
    var ag = AG(), sd = SD();
    try {
      var st = ag && ag.getState && ag.getState();
      if (st && st.playing && isFinite(+st.playBeat)) return Math.max(0, +st.playBeat);
      if (st && isFinite(+st.cursorBeat)) return Math.max(0, +st.cursorBeat);
    } catch (e) {}
    if (sd && isFinite(+sd.cursor) && +sd.cursor >= 0) return +sd.cursor / 4;
    return 0;
  }
  function barLabel(beat) {
    var bpb = beatsPerBar();
    var bar = Math.floor((beat + EPS) / bpb) + 1;
    var inBar = (beat - (bar - 1) * bpb);
    var b = Math.floor(inBar + EPS) + 1;
    var frac = inBar - Math.floor(inBar + EPS);
    return 'Bar ' + bar + (Math.abs(inBar) > EPS ? ('.' + b + (frac > 0.01 ? '+' : '')) : '');
  }
  function barRangeLabel(a, b) {
    var bpb = beatsPerBar();
    var b0 = Math.floor((a + EPS) / bpb) + 1;
    var b1 = Math.max(b0, Math.ceil((b - EPS) / bpb));
    return b0 === b1 ? ('Bar ' + b0) : ('Bars ' + b0 + '\u2013' + b1);
  }

  /* ---------------- note helpers ---------------- */
  function noteKey(n) { return n.row != null ? 'r:' + n.row : 'm:' + (n.midi != null ? n.midi : 60); }
  function cloneNotes(a) { return (Array.isArray(a) ? a : []).map(function (n) { return Object.assign({}, n); }); }
  function loopLenOf(c) { return Math.max(0.25, +c.loopLenBeats || c.durationBeats); }
  function expandLoop(base, L, dur) {
    var out = [];
    var reps = Math.min(4096, Math.ceil((dur + 0.0001) / L) + 1);
    for (var k = 0; k < reps; k++) {
      var off = k * L;
      if (off >= dur - EPS) break;
      for (var i = 0; i < base.length; i++) {
        var n = base[i];
        if (n.beat < -EPS || n.beat >= L - EPS) continue;
        var b = n.beat + off;
        if (b >= dur - EPS) continue;
        var cp = Object.assign({}, n);
        cp.beat = round3(b);
        if (cp.len && b + cp.len > dur) cp.len = round3(Math.max(MIN_PART, dur - b));
        out.push(cp);
      }
    }
    return out;
  }
  function soundingNotes(c) {
    var notes = Array.isArray(c.notes) ? c.notes : [];
    if (!c.looped || c._loopMaterialized) return cloneNotes(notes);
    var L = loopLenOf(c);
    var base = Array.isArray(c._loopBaseNotes) ? c._loopBaseNotes : notes.filter(function (n) { return n.beat < L - EPS; });
    var out = expandLoop(base, L, c.durationBeats);
    if (c._loopOverrides) {
      var ov = c._loopOverrides;
      out = out.filter(function (n) { var k = Math.max(0, Math.floor((n.beat + EPS) / L)); return !(k in ov); });
      Object.keys(ov).forEach(function (k) {
        var off = +k * L;
        if (off >= c.durationBeats - EPS) return;
        (ov[k] || []).forEach(function (n) {
          var b = n.beat + off;
          if (n.beat < -EPS || b >= c.durationBeats - EPS) return;
          var cp = Object.assign({}, n); cp.beat = round3(b);
          if (cp.len && b + cp.len > c.durationBeats) cp.len = round3(Math.max(MIN_PART, c.durationBeats - b));
          out.push(cp);
        });
      });
    }
    return out;
  }
  function clearLoopFlags(c) {
    delete c.looped; delete c.loopLenBeats; delete c._loopBaseNotes; delete c._loopMaterialized;
    delete c._loopStamp; delete c._loopGen; delete c._loopOverrides;
  }
  function materialize(c) {
    if (!c || !c.looped) return;
    c.notes = soundingNotes(c);
    clearLoopFlags(c);
  }

  /* ---------------- commit ---------------- */
  function commitRows(list) {
    var ag = AG();
    list.forEach(function (r) {
      try { if (ag && typeof ag.syncTrackFromClips === 'function') ag.syncTrackFromClips(r); } catch (e) {}
    });
    try { if (LAB() && LAB().saveProj) LAB().saveProj(); } catch (e) {}
    var sd = SD();
    try { if (sd && typeof sd.renderArrange === 'function') sd.renderArrange(); } catch (e) {}
    try { if (sd && typeof sd.renderMixer === 'function') sd.renderMixer(); } catch (e) {}
    try { var me = window.sparkMidiEditorV1; if (me && me.refresh) me.refresh(); else if (me && me.render) me.render(); } catch (e) {}
    try { document.dispatchEvent(new CustomEvent('spark:clips-changed', { detail: { source: 'midi-split-join' } })); } catch (e) {}
    paintMulti();
    updateClipBar();
  }

  function selectClip(r, c) {
    var ag = AG();
    try { if (ag && typeof ag.selectClip === 'function' && r && c) ag.selectClip(rowKey(r), c.id); } catch (e) {}
  }

  /* ======================= SPLIT ======================= */
  function splitOne(r, clip, at) {
    if (!clip) return null;
    var audio = clip.kind === 'audio';
    var start = clip.startBeat || 0, end = clipEnd(clip);
    at = round3(at);
    if (at <= start + MIN_PART - EPS || at >= end - MIN_PART + EPS) return null;
    if (!audio) materialize(clip);
    var cut = round3(at - start);
    var right = clone(clip);
    right.id = uid(audio ? 'aud' : 'mid');
    right.name = (clip.name || (audio ? 'Audio' : 'MIDI')) + ' (B)';
    right.startBeat = at;
    right.durationBeats = round3(end - at);
    right.offsetBeat = round3((clip.offsetBeat || 0) + cut);

    if (audio) {
      if (clip.looped && clip.loopLenBeats > 0 && clip.durationBeats > clip.loopLenBeats + EPS) {
        var LL = Math.max(0.25, +clip.loopLenBeats);
        var phase0 = +clip.audioLoopPhase || 0;
        right.audioLoopPhase = round3((phase0 + cut) % LL);
      }
      clip.splitFadeOut = 0.005;
      right.splitFadeIn = 0.005;
    } else {
      var leftNotes = [], rightNotes = [];
      (clip.notes || []).forEach(function (n) {
        var nb = +n.beat || 0;
        var len = n.len != null ? +n.len : 0.25;
        if (nb < cut - EPS) {
          var l = Object.assign({}, n);
          if (nb + len > cut + EPS) l.len = round3(cut - nb);
          leftNotes.push(l);
        } else {
          var rr = Object.assign({}, n);
          rr.beat = round3(nb - cut);
          rightNotes.push(rr);
        }
      });
      right.notes = rightNotes;
      clip.notes = leftNotes;
      clearLoopFlags(right);
      clearLoopFlags(clip);
    }
    clip.durationBeats = cut;
    var list = clipsOf(r);
    list.push(right);
    list.sort(function (a, b) { return a.startBeat - b.startBeat; });
    return { left: clip, right: right };
  }

  function sectionState() {
    var ss = SS();
    try { var s = ss && ss.state && ss.state(); return s && s.selection && s.selection.trackKeys && s.selection.trackKeys.length ? s.selection : null; } catch (e) { return null; }
  }

  function splitAtPlayhead(opts) {
    opts = opts || {};
    var at = opts.beat != null ? +opts.beat : playheadBeat();
    at = round3(at);
    var targets = [];
    var sec = sectionState();
    var ag = AG();
    var sel = null;
    try { sel = ag && ag.getSelectedClip && ag.getSelectedClip(); } catch (e) {}
    function canSplit(c) {
      return c && at > (c.startBeat || 0) + MIN_PART - EPS && at < clipEnd(c) - MIN_PART + EPS;
    }
    function crossing(r) {
      if (!r) return;
      clipsOf(r).forEach(function (c) { if (canSplit(c)) targets.push({ r: r, clip: c }); });
    }

    multiByRow();
    var hasSelection = false;
    if (multi.length) {
      hasSelection = true;
      multi.forEach(function (m) {
        var r = findRow(m.rowKey);
        var c = r && clipsOf(r).filter(function (x) { return x.id === m.clipId; })[0];
        if (canSplit(c)) targets.push({ r: r, clip: c });
      });
    } else if (sec && SS() && SS().isActive && SS().isActive()) {
      sec.trackKeys.forEach(function (k) { crossing(findRow(k)); });
    } else if (sel && sel.clip) {
      hasSelection = true;
      if (canSplit(sel.clip)) targets.push({ r: sel.row, clip: sel.clip });
    } else if (sec) {
      sec.trackKeys.forEach(function (k) { crossing(findRow(k)); });
    } else {
      var row = null;
      try { row = ag && ag.getSelectedRow && ag.getSelectedRow(); } catch (e) {}
      if (!row) row = rows()[0];
      crossing(row);
    }
    if (!targets.length) {
      if (hasSelection) {
        toast('Move the playhead inside the selected clip to split it (playhead is at ' + barLabel(at) + ').');
        return { ok: false, split: 0, reason: 'playhead-outside' };
      }
      toast('No clip on the selected track crosses the playhead at ' + barLabel(at) + '.');
      return { ok: false, split: 0, reason: 'no-clip' };
    }
    var done = 0, lastRight = null, lastRow = null, names = {};
    targets.forEach(function (t) {
      var res = splitOne(t.r, t.clip, at);
      if (res) { done++; lastRight = res.right; lastRow = t.r; names[rowKey(t.r)] = t.r; }
    });
    if (!done) { toast('Nothing to split at ' + barLabel(at) + '.'); return { ok: false, split: 0 }; }
    multi = [];
    if (lastRow && lastRight) selectClip(lastRow, lastRight);
    commitRows(Object.keys(names).map(function (k) { return names[k]; }));
    var tn = Object.keys(names).length;
    toast('Split ' + done + ' clip' + (done === 1 ? '' : 's') + ' at ' + barLabel(at) + (tn > 1 ? ' on ' + tn + ' tracks' : ' on Track ' + trackNumber(lastRow)) + '.');
    return { ok: true, split: done, beat: at, tracks: tn };
  }

  /* bar: 1-based bar number (may be fractional, e.g. 3.5 = middle of bar 3) */
  function splitClipAtBar(trackIdx, clipIdx, bar) {
    var r = rows()[trackIdx];
    if (!r) return { ok: false, reason: 'no-track' };
    var list = sortedClips(r);
    var c = list[clipIdx];
    if (!c) return { ok: false, reason: 'no-clip' };
    var at = (Math.max(0, (+bar || 1) - 1)) * beatsPerBar();
    var res = splitOne(r, c, at);
    if (!res) return { ok: false, reason: 'outside-clip' };
    multi = [];
    selectClip(r, res.right);
    commitRows([r]);
    toast('Split clip on Track ' + trackNumber(r) + ' at ' + barLabel(at) + '.');
    return { ok: true, split: 1, beat: at, leftId: res.left.id, rightId: res.right.id };
  }

  function splitClipAtBeat(rowKeyStr, clipId, beat) {
    var r = findRow(rowKeyStr);
    if (!r) return { ok: false };
    var c = clipsOf(r).filter(function (x) { return x.id === clipId; })[0];
    if (!c) return { ok: false };
    var res = splitOne(r, c, beat);
    if (!res) { toast('Click inside the clip, away from its edges, to split it.'); return { ok: false }; }
    multi = [];
    selectClip(r, res.right);
    commitRows([r]);
    toast('Split clip on Track ' + trackNumber(r) + ' at ' + barLabel(beat) + '.');
    return { ok: true, split: 1, leftId: res.left.id, rightId: res.right.id };
  }

  /* ======================= JOIN ======================= */
  function joinClipsOnRow(r, clips) {
    clips = clips.slice().sort(function (a, b) { return a.startBeat - b.startBeat; });
    if (clips.length < 2) return null;
    clips.forEach(materialize);
    var start = clips[0].startBeat || 0;
    var end = start;
    clips.forEach(function (c) { if (clipEnd(c) > end) end = clipEnd(c); });
    var notes = [], seen = {};
    clips.forEach(function (c) {
      soundingNotes(c).forEach(function (n) {
        var nb = +n.beat || 0;
        if (nb < -EPS || nb >= (c.durationBeats || 0) - EPS) return;
        var abs = round3((c.startBeat || 0) + nb);
        var cp = Object.assign({}, n);
        cp.beat = round3(abs - start);
        var len = cp.len != null ? +cp.len : 0.25;
        if (abs + len > end + EPS) cp.len = round3(Math.max(MIN_PART, end - abs));
        var k = cp.beat + '|' + noteKey(cp) + '|' + round3(cp.len || 0.25) + '|' + (cp.vel != null ? cp.vel : '');
        if (seen[k]) return;
        seen[k] = true;
        notes.push(cp);
      });
    });
    notes.sort(function (a, b) { return a.beat - b.beat; });
    var keep = clips[0];
    keep.startBeat = round3(start);
    keep.durationBeats = round3(Math.max(0.25, end - start));
    keep.offsetBeat = 0;
    keep.notes = notes;
    keep.name = String(keep.name || 'MIDI').replace(/ \(B\)$/, '');
    clearLoopFlags(keep);
    var drop = {};
    clips.slice(1).forEach(function (c) { drop[c.id] = true; });
    var list = clipsOf(r);
    for (var i = list.length - 1; i >= 0; i--) if (drop[list[i].id]) list.splice(i, 1);
    list.sort(function (a, b) { return a.startBeat - b.startBeat; });
    return { clip: keep, count: clips.length, start: start, end: end };
  }

  function clipsInSection(r, sec) {
    var bpb = beatsPerBar();
    var a = (sec.startBar - 1) * bpb, b = sec.endBar * bpb;
    return clipsOf(r).filter(function (c) { return isMidiClip(c) && (c.startBeat || 0) < b - EPS && clipEnd(c) > a + EPS; });
  }

  function multiByRow() {
    var map = {};
    multi = multi.filter(function (m) {
      var r = findRow(m.rowKey);
      return r && clipsOf(r).some(function (c) { return c.id === m.clipId; });
    });
    multi.forEach(function (m) { (map[m.rowKey] = map[m.rowKey] || []).push(m.clipId); });
    return map;
  }

  function joinSelected() {
    var results = [];
    var touched = [];
    var sec = sectionState();
    var mode = '';

    if (sec) {
      sec.trackKeys.forEach(function (k) {
        var r = findRow(k);
        if (!r || r.kind === 'audio') return;
        var cs = clipsInSection(r, sec);
        if (cs.length >= 2) { var res = joinClipsOnRow(r, cs); if (res) { results.push({ r: r, res: res }); touched.push(r); } }
      });
      if (results.length) mode = 'section';
    }

    if (!results.length) {
      var map = multiByRow();
      Object.keys(map).forEach(function (k) {
        if (map[k].length < 2) return;
        var r = findRow(k);
        if (!r || r.kind === 'audio') return;
        var cs = clipsOf(r).filter(function (c) { return map[k].indexOf(c.id) >= 0 && isMidiClip(c); });
        if (cs.length >= 2) { var res = joinClipsOnRow(r, cs); if (res) { results.push({ r: r, res: res }); touched.push(r); } }
      });
      if (results.length) mode = 'multi';
    }

    if (!results.length) {
      var ag = AG(), sel = null, row = null;
      try { sel = ag && ag.getSelectedClip && ag.getSelectedClip(); } catch (e) {}
      try { row = (sel && sel.row) || (ag && ag.getSelectedRow && ag.getSelectedRow()); } catch (e) {}
      if (!row) row = rows().filter(function (r) { return r.kind !== 'audio'; })[0];
      if (!row || row.kind === 'audio') { toast('Select a MIDI track to join clips.'); return { ok: false, joined: 0 }; }
      var list = sortedClips(row).filter(isMidiClip);
      if (list.length < 2) {
        toast('Track ' + trackNumber(row) + ' has only ' + list.length + ' MIDI clip, so there is nothing to join. Shift+Click or use Section to pick clips.');
        return { ok: false, joined: 0, reason: 'fewer-than-2' };
      }
      var group;
      if (sel && sel.clip && sel.row === row && isMidiClip(sel.clip)) {
        var idx = list.indexOf(sel.clip);
        if (idx < 0) idx = 0;
        group = idx < list.length - 1 ? [list[idx], list[idx + 1]] : [list[idx - 1], list[idx]];
        mode = 'adjacent';
      } else {
        group = list;
        mode = 'track';
      }
      var res2 = joinClipsOnRow(row, group);
      if (res2) { results.push({ r: row, res: res2 }); touched.push(row); }
    }

    if (!results.length) { toast('Nothing to join.'); return { ok: false, joined: 0 }; }
    multi = [];
    selectClip(results[0].r, results[0].res.clip);
    commitRows(touched);
    var msg;
    if (results.length === 1) {
      var x = results[0];
      msg = 'Joined ' + x.res.count + ' MIDI clips on Track ' + trackNumber(x.r) + ' (' + barRangeLabel(x.res.start, x.res.end) + ').';
    } else {
      var total = results.reduce(function (s, x) { return s + x.res.count; }, 0);
      msg = 'Joined ' + total + ' MIDI clips on ' + results.length + ' tracks (' + results.map(function (x) { return 'Track ' + trackNumber(x.r); }).join(', ') + ').';
    }
    toast(msg);
    return { ok: true, mode: mode, tracks: results.length, joined: results.reduce(function (s, x) { return s + x.res.count; }, 0), message: msg };
  }

  function joinTrackClips(trackIdx, clipIndices) {
    var r = rows()[trackIdx];
    if (!r || r.kind === 'audio') return { ok: false, reason: 'no-track' };
    var list = sortedClips(r);
    var cs;
    if (Array.isArray(clipIndices) && clipIndices.length) cs = clipIndices.map(function (i) { return list[i]; }).filter(function (c) { return c && isMidiClip(c); });
    else cs = list.filter(isMidiClip);
    cs = cs.filter(function (c, i) { return cs.indexOf(c) === i; });
    if (cs.length < 2) return { ok: false, reason: 'fewer-than-2' };
    var res = joinClipsOnRow(r, cs);
    if (!res) return { ok: false };
    multi = [];
    selectClip(r, res.clip);
    commitRows([r]);
    var msg = 'Joined ' + res.count + ' MIDI clips on Track ' + trackNumber(r) + ' (' + barRangeLabel(res.start, res.end) + ').';
    toast(msg);
    return { ok: true, joined: res.count, clipId: res.clip.id, message: msg };
  }

  /* ======================= UI ======================= */
  function injectCSS() {
    if ($('smsjCSS')) return;
    var s = document.createElement('style');
    s.id = 'smsjCSS';
    s.textContent = [
      '.smsj-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:44px;height:44px;padding:0 11px;border-radius:10px;border:1px solid rgba(167,139,250,.5);background:linear-gradient(180deg,#1d2340,#12172c);color:#e9e4ff;font:700 12.5px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;flex:none;white-space:nowrap;transition:border-color .15s,background .15s}',
      '.smsj-btn:hover{border-color:#a78bfa;background:linear-gradient(180deg,#2a2f55,#181d38);color:#fff}',
      '.smsj-btn:focus-visible{outline:2px solid #c4b5fd;outline-offset:2px}',
      '.smsj-btn.on{border-color:#fbbf24;background:linear-gradient(180deg,rgba(251,191,36,.3),rgba(180,120,10,.3));color:#fff7d6}',
      '.smsj-join{border-color:rgba(52,211,153,.5)}',
      '.smsj-join:hover{border-color:#34d399}',
      '#sssActionBar .smsj-ab{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:44px;padding:0 11px;border-radius:9px;border:1px solid rgba(167,139,250,.5);background:linear-gradient(180deg,#1d2340,#12172c);color:#e9e4ff;font:700 12px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer}',
      '#sssActionBar .smsj-ab.smsj-join{border-color:rgba(52,211,153,.55)}',
      '#smsjClipBar{position:fixed;z-index:9550;display:none;align-items:center;gap:6px;padding:6px;border-radius:14px;background:rgba(9,14,28,.96);border:1px solid rgba(167,139,250,.45);box-shadow:0 10px 30px rgba(0,0,0,.5);max-width:calc(100vw - 16px)}',
      '#smsjClipBar.show{display:flex}',
      '#smsjClipBar .smsj-lbl{padding:0 8px;color:#c4b5fd;font:700 11.5px/1 system-ui,-apple-system,sans-serif;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis}',
      '#smsjClipBar .smsj-btn{min-width:44px}',
      '#sdArr .clip.smsj-multi{outline:2px solid #34d399!important;outline-offset:1px;box-shadow:0 0 0 3px rgba(52,211,153,.28),0 0 14px rgba(52,211,153,.45)!important}',
      '#sdApp.smsj-scissors .lane .clip{cursor:crosshair!important}',
      '#smsjToast{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translate(-50%,12px);z-index:9990;max-width:min(92vw,560px);padding:10px 16px;border-radius:12px;background:rgba(10,14,30,.96);border:1px solid rgba(167,139,250,.55);color:#f1edff;font:600 13px/1.35 system-ui,-apple-system,sans-serif;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;text-align:center}',
      '#smsjToast.show{opacity:1;transform:translate(-50%,0)}',
      '@media (max-width:900px){#smsjClipBar .smsj-lbl{display:none}#smsjClipBar{padding:5px}}',
      '@media (prefers-reduced-motion:reduce){.smsj-btn,#smsjToast{transition:none!important}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function mkBtn(id, cls, label, title, fn) {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = cls;
    b.textContent = label;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); fn(); });
    return b;
  }

  function mountToolbars() {
    var desk = $('sdgDeskGroup');
    if (desk && !$('smsjSplit')) {
      var anchor = $('sdgSplitClip');
      var sp = mkBtn('smsjSplit', 'smsj-btn sdg-btn', '\u2702\uFE0F Split', 'Split MIDI or audio clip at playhead (Cmd+T / Ctrl+T)', function () { splitAtPlayhead(); });
      var jn = mkBtn('smsjJoin', 'smsj-btn smsj-join sdg-btn', '\uD83D\uDD17 Join', 'Join MIDI clips (Cmd+J / Ctrl+J)', function () { joinSelected(); });
      var sc = mkBtn('smsjScissors', 'smsj-btn sdg-btn', '\u2702 Scissors', 'Scissors mode: click a MIDI or audio clip to split it at that grid line (Alt/Option: no snap)', function () { toggleScissors(); });
      sc.setAttribute('aria-pressed', 'false');
      /* Place at the front of the Arranger toolbar so Split & Join are visible without scrolling. */
      var tools = $('sdTools');
      var secBtn = $('sssSecBtn');
      if (tools && secBtn && secBtn.parentNode === tools) {
        secBtn.insertAdjacentElement('beforebegin', sp);
        sp.insertAdjacentElement('afterend', jn);
        jn.insertAdjacentElement('afterend', sc);
      } else {
        desk.insertBefore(sc, desk.firstChild);
        desk.insertBefore(jn, sc);
        desk.insertBefore(sp, jn);
      }
    }
    var phone = $('sdgPhoneBar');
    if (phone && !$('smsjSplitP')) {
      var anchorP = $('sdgSplitClipP');
      var sp2 = mkBtn('smsjSplitP', 'smsj-btn sdg-btn', '\u2702\uFE0F Split', 'Split MIDI or audio clip at playhead', function () { splitAtPlayhead(); });
      var jn2 = mkBtn('smsjJoinP', 'smsj-btn smsj-join sdg-btn', '\uD83D\uDD17 Join', 'Join MIDI clips', function () { joinSelected(); });
      var sc2 = mkBtn('smsjScissorsP', 'smsj-btn sdg-btn', '\u2702', 'Scissors mode: tap a clip to split it', function () { toggleScissors(); });
      sc2.setAttribute('aria-pressed', 'false');
      phone.insertBefore(sp2, phone.firstChild);
      sp2.insertAdjacentElement('afterend', jn2);
      jn2.insertAdjacentElement('afterend', sc2);
    }
    var sab = $('sssActionBar');
    if (sab && !$('smsjSecJoin')) {
      var clearBtn = sab.querySelector('[data-sss="clear"]');
      var s1 = mkBtn('smsjSecSplit', 'smsj-ab', '\u2702\uFE0F Split', 'Split clips in this section at the playhead', function () { splitAtPlayhead(); });
      var s2b = mkBtn('smsjSecJoin', 'smsj-ab smsj-join', '\uD83D\uDD17 Join', 'Join the MIDI clips in this section (per track)', function () { joinSelected(); });
      if (clearBtn) { sab.insertBefore(s1, clearBtn); sab.insertBefore(s2b, clearBtn); }
      else { sab.appendChild(s1); sab.appendChild(s2b); }
    }
  }

  function toggleScissors(force) {
    scissors = typeof force === 'boolean' ? force : !scissors;
    var app = $('sdApp');
    if (app) app.classList.toggle('smsj-scissors', scissors);
    ['smsjScissors', 'smsjScissorsP'].forEach(function (id) {
      var b = $(id); if (!b) return;
      b.classList.toggle('on', scissors);
      b.setAttribute('aria-pressed', String(scissors));
    });
    toast(scissors ? 'Scissors ON: click or tap a MIDI clip to split it at that grid line.' : 'Scissors OFF.');
    return scissors;
  }

  function ensureClipBar() {
    var bar = $('smsjClipBar');
    if (bar) return bar;
    bar = document.createElement('div');
    bar.id = 'smsjClipBar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'MIDI clip actions');
    var lbl = document.createElement('span'); lbl.className = 'smsj-lbl'; lbl.id = 'smsjClipLbl'; lbl.textContent = 'MIDI clip';
    bar.appendChild(lbl);
    bar.appendChild(mkBtn('smsjClipSplit', 'smsj-btn', '\u2702\uFE0F Split', 'Split this MIDI clip at the playhead', function () { splitAtPlayhead(); }));
    bar.appendChild(mkBtn('smsjClipJoin', 'smsj-btn smsj-join', '\uD83D\uDD17 Join', 'Join this MIDI clip with the next clip on its track', function () { joinSelected(); }));
    bar.appendChild(mkBtn('smsjClipX', 'smsj-btn', '\u2715', 'Hide clip actions', function () { bar.classList.remove('show'); bar.dataset.dismissed = selectedClipKey() || '1'; }));
    document.body.appendChild(bar);
    return bar;
  }
  function selectedClipKey() {
    var ag = AG();
    try { var st = ag && ag.getState && ag.getState(); return st && st.selectedClipId ? (st.selectedRowKey + '|' + st.selectedClipId) : null; } catch (e) { return null; }
  }
  function clipOnScreen(el, cr) {
    try {
      var cx = Math.min(innerWidth - 1, Math.max(0, cr.left + Math.min(cr.width, 40) / 2));
      var cy = Math.min(innerHeight - 1, Math.max(0, cr.top + cr.height / 2));
      if (cr.right <= 0 || cr.left >= innerWidth || cr.bottom <= 0 || cr.top >= innerHeight) return false;
      var hit = document.elementFromPoint(cx, cy);
      if (!hit) return false;
      if (hit === el || el.contains(hit)) return true;
      var bar = $('smsjClipBar');
      if (bar && (hit === bar || bar.contains(hit))) return true;
      /* the clip's centre is covered by something that is not the clip: walk up; if an ancestor clips it away, it is off screen */
      var p = el.parentElement;
      while (p && p !== document.body) {
        var cs = getComputedStyle(p);
        if (/(hidden|clip|auto|scroll)/.test(cs.overflowX + ' ' + cs.overflowY)) {
          var pr = p.getBoundingClientRect();
          if (cx < pr.left || cx > pr.right || cy < pr.top || cy > pr.bottom) return false;
        }
        p = p.parentElement;
      }
      return false;
    } catch (e) { return true; }
  }

  function updateClipBar() {
    var bar = ensureClipBar();
    var key = selectedClipKey();
    var sec = sectionState();
    if (!key || sec) { bar.classList.remove('show'); return; }
    if (bar.dataset.dismissed && bar.dataset.dismissed === key) { bar.classList.remove('show'); return; }
    var cid = key.slice(key.indexOf('|') + 1);
    var el = null;
    document.querySelectorAll('#sdArr .clip[data-clip-id]').forEach(function (c) { if (!el && c.getAttribute('data-clip-id') === cid && c.getClientRects().length) el = c; });
    if (!el || el.classList.contains('audio-clip')) { bar.classList.remove('show'); return; }
    var lanesHost = el.closest('#sdLanesScroll, #sdArrInner, #sdArr');
    var cr = el.getBoundingClientRect();
    if (cr.width < 2 || cr.height < 2) { bar.classList.remove('show'); return; }
    /* HB-113: never float the clip bar over the desktop Play window, and never leave it stranded when
       the clip itself is not actually on screen (e.g. clipped away by an Arranger that lost its width). */
    if (document.body.classList.contains('saw-play') && window.innerWidth >= 901) { bar.classList.remove('show'); return; }
    if (!clipOnScreen(el, cr)) { bar.classList.remove('show'); return; }
    if (lanesHost) {
      var hr = lanesHost.getBoundingClientRect();
      if (cr.bottom < hr.top || cr.top > hr.bottom || cr.right < hr.left || cr.left > hr.right) { bar.classList.remove('show'); return; }
    }
    var r = findRow(el.getAttribute('data-row'));
    var lbl = $('smsjClipLbl'); if (lbl) lbl.textContent = r ? ('Track ' + trackNumber(r)) : 'MIDI clip';
    bar.classList.add('show');
    var bw = bar.offsetWidth, bh = bar.offsetHeight;
    var left = Math.max(8, Math.min(innerWidth - bw - 8, cr.left));
    /* Prefer below the clip so the notes and clip label stay visible. */
    var top = cr.bottom + 6;
    if (top + bh > innerHeight - 90) top = cr.top - bh - 6;
    if (top + bh > innerHeight - 8) top = Math.max(8, innerHeight - bh - 8);
    bar.style.left = Math.round(left) + 'px';
    bar.style.top = Math.round(top) + 'px';
  }

  function paintMulti() {
    document.querySelectorAll('#sdArr .clip.smsj-multi').forEach(function (el) { el.classList.remove('smsj-multi'); });
    multiByRow();
    multi.forEach(function (m) {
      var el = document.querySelector('#sdArr .clip[data-row="' + m.rowKey + '"][data-clip-id="' + m.clipId + '"]');
      if (el) el.classList.add('smsj-multi');
    });
  }
  function toggleMulti(rk, cid) {
    var ag = AG();
    var i = -1;
    multi.forEach(function (m, j) { if (m.clipId === cid) i = j; });
    if (i >= 0) multi.splice(i, 1);
    else {
      try {
        var st = ag && ag.getState && ag.getState();
        if (st && st.selectedClipId && st.selectedClipId !== cid && !multi.some(function (m) { return m.clipId === st.selectedClipId; })) {
          var r0 = findRow(st.selectedRowKey);
          if (r0 && clipsOf(r0).some(function (c) { return c.id === st.selectedClipId; })) multi.push({ rowKey: st.selectedRowKey, clipId: st.selectedClipId });
        }
      } catch (e) {}
      multi.push({ rowKey: rk, clipId: cid });
    }
    paintMulti();
    var n = multi.length;
    if (n) toast(n + ' clip' + (n === 1 ? '' : 's') + ' selected. Click Join to merge clips on the same track.');
  }

  function snapForScissors(beat) {
    var ag = AG();
    try { if (ag && typeof ag.snapBeat === 'function') return ag.snapBeat(beat, 'round'); } catch (e) {}
    return Math.round(beat * 4) / 4;
  }
  function onPointerDown(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var clipEl = t.closest('#sdArr .clip:not(.ghost)');
    if (!clipEl) {
      if (!t.closest('#smsjClipBar, #smsjContextMenu, #sdRulerScroll, #sdTools, #sdgPhoneBar, #sssActionBar, button')) { if (multi.length && !e.shiftKey) { multi = []; paintMulti(); } }
      return;
    }
    if (e.button != null && e.button !== 0) return;
    var rk = clipEl.getAttribute('data-row');
    var cid = clipEl.getAttribute('data-clip-id');
    if (!rk || !cid) return;
    if (scissors) {
      var ss = SS();
      if (ss && ss.isActive && ss.isActive()) return;
      var lane = clipEl.closest('.lane');
      if (!lane) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      var rect = lane.getBoundingClientRect();
      var ag = AG();
      var ppb = (ag && ag.pxPerBeat) ? ag.pxPerBeat() : 18;
      var rawBeat = Math.max(0, (e.clientX - rect.left) / ppb);
      var beat = e.altKey ? round3(rawBeat) : snapForScissors(rawBeat);
      splitClipAtBeat(rk, cid, beat);
      return;
    }
    if (e.shiftKey) {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      toggleMulti(rk, cid);
      return;
    }
    if (multi.length) { multi = []; setTimeout(paintMulti, 0); }
  }

  function isTyping(t) {
    if (!t) return false;
    if (t.isContentEditable) return true;
    var tag = (t.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') { var type = (t.type || 'text').toLowerCase(); return !/^(range|checkbox|radio|button|submit|color)$/.test(type); }
    return false;
  }
  function musicalTypingOn() {
    var d = window.sparkDesktopTypingDownloadV1;
    try { if (d && typeof d.isEnabled === 'function') return !!d.isEnabled(); } catch (e) {}
    return true;
  }
  function onKey(e) {
    if (e.altKey || e.repeat) return;
    if (isTyping(e.target) || isTyping(document.activeElement)) return;
    var k = (e.key || '').toLowerCase();
    var mod = e.metaKey || e.ctrlKey;
    if (mod && !e.shiftKey && (k === 'e' || k === 't' || k === 's')) {
      if (k === 't' || k === 's') {
        var sme = $('smeRoot');
        if (sme && !sme.hidden && getComputedStyle(sme).display !== 'none' && sme.getClientRects().length) return;
        if (document.body.classList.contains('sp2-modal-open')) return;
        var arr = $('sdArr');
        if (!arr || !arr.getClientRects().length) return;
      }
      e.preventDefault(); e.stopImmediatePropagation();
      splitAtPlayhead();
    } else if (mod && !e.shiftKey && k === 'j') {
      e.preventDefault(); e.stopImmediatePropagation();
      joinSelected();
    } else if (!mod && !e.shiftKey && k === 's' && !musicalTypingOn()) {
      e.preventDefault(); e.stopImmediatePropagation();
      splitAtPlayhead();
    } else if (k === 'escape' && scissors) {
      toggleScissors(false);
    }
  }

  function upgradeLegacySplit() {
    ['sdgSplitClip', 'sdgSplitClipP'].forEach(function (id) {
      var b = $(id);
      if (!b || b.__smsj) return;
      b.__smsj = true;
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        splitAtPlayhead();
      }, true);
      b.title = 'Split MIDI or audio clip at playhead (Ctrl+S / Cmd+S, or Ctrl+T / Cmd+T)';
    });
  }

  /* ---------------- right-click / long-press clip menu ---------------- */
  var longPress = null;
  function closeContextMenu() {
    var m = $('smsjContextMenu');
    if (m) m.remove();
  }
  function openContextMenu(el, x, y) {
    var ag = AG();
    if (!ag || !el) return;
    var rk = el.getAttribute('data-row'), cid = el.getAttribute('data-clip-id');
    var r = findRow(rk);
    var c = r && clipsOf(r).filter(function (q) { return q.id === cid; })[0];
    if (!c) return;
    closeContextMenu();
    var inMulti = multi.some(function (m) { return m.clipId === cid && m.rowKey === rk; });
    if (!inMulti) { multi = []; paintMulti(); }
    if (!inMulti) selectClip(r, c);
    var m = document.createElement('div');
    m.id = 'smsjContextMenu';
    m.setAttribute('role', 'menu');
    m.setAttribute('aria-label', 'Clip actions');
    var at = playheadBeat();
    var split = document.createElement('button');
    split.type = 'button';
    split.id = 'smsjMenuSplit';
    split.setAttribute('role', 'menuitem');
    split.textContent = '✂ Split at Playhead';
    split.disabled = !inMulti && !(at > c.startBeat + MIN_PART - EPS && at < clipEnd(c) - MIN_PART + EPS);
    if (split.disabled) split.title = 'Move the playhead inside this clip to split it.';
    split.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      closeContextMenu();
      if (inMulti) splitAtPlayhead();
      else splitClipAtBeat(rk, cid, playheadBeat());
    });
    m.appendChild(split);
    var close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('role', 'menuitem');
    close.textContent = 'Close';
    close.addEventListener('click', function (e) { e.stopPropagation(); closeContextMenu(); });
    m.appendChild(close);
    m.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    document.body.appendChild(m);
    var w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px';
    m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
    try { (split.disabled ? close : split).focus({ preventScroll: true }); } catch (e) {}
  }
  function cancelLongPress() {
    if (longPress && longPress.timer) clearTimeout(longPress.timer);
    longPress = null;
  }
  function installContextMenu() {
    window.addEventListener('contextmenu', function (e) {
      var t = e.target;
      var el = t && t.closest && t.closest('#sdArr .clip[data-clip-id]');
      if (!el) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (longPress) cancelLongPress();
      if ($('smsjContextMenu')) return;
      openContextMenu(el, e.clientX, e.clientY);
    }, true);
    window.addEventListener('pointerdown', function (e) {
      var t = e.target;
      if ($('smsjContextMenu') && !(t && t.closest && t.closest('#smsjContextMenu'))) closeContextMenu();
      cancelLongPress();
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      var el = t && t.closest && t.closest('#sdArr .clip[data-clip-id]');
      if (!el || (t.closest && t.closest('.sdg-h')) || scissors) return;
      var x = e.clientX, y = e.clientY, id = e.pointerId;
      longPress = { x: x, y: y, id: id, timer: setTimeout(function () {
        longPress = null;
        if (!el.isConnected) return;
        var ag = AG();
        if (ag && ag.cancelClipDrag) ag.cancelClipDrag();
        openContextMenu(el, x, y);
      }, 550) };
    }, true);
    window.addEventListener('pointermove', function (e) {
      if (longPress && e.pointerId === longPress.id && (Math.abs(e.clientX - longPress.x) > 8 || Math.abs(e.clientY - longPress.y) > 8)) cancelLongPress();
    }, true);
    window.addEventListener('pointerup', cancelLongPress, true);
    window.addEventListener('pointercancel', cancelLongPress, true);
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && $('smsjContextMenu')) {
        closeContextMenu();
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  function boot() {
    if (booted) return;
    if (!$('sdApp')) { setTimeout(boot, 250); return; }
    booted = true;
    injectCSS();
    mountToolbars();
    upgradeLegacySplit();
    ensureClipBar();
    installContextMenu();
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey, true);
    var tickN = 0;
    var tick = function () {
      if (window.galaSparkPlaying) {
        /* HB-122: clip-bar positioning forces layout; while playing, refresh it about every 1.6 s
           (selection, edits, scroll and resize still update it immediately). */
        if (++tickN % 4) return;
        if (multi.length) paintMulti();
        updateClipBar();
        return;
      }
      mountToolbars(); upgradeLegacySplit(); paintMulti(); updateClipBar();
    };
    setInterval(tick, 400);
    window.addEventListener('resize', function () { updateClipBar(); });
    document.addEventListener('scroll', function () { updateClipBar(); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.sparkMidiSplitJoinV1 = {
    version: VERSION,
    splitAtPlayhead: splitAtPlayhead,
    splitClipAtBar: splitClipAtBar,
    splitClipAtBeat: splitClipAtBeat,
    joinSelected: joinSelected,
    joinTrackClips: joinTrackClips,
    setScissors: toggleScissors,
    isScissors: function () { return scissors; },
    getMultiSelection: function () { return multi.map(function (m) { return Object.assign({}, m); }); },
    clearMultiSelection: function () { multi = []; paintMulti(); },
    playheadBeat: playheadBeat
  };
})();
