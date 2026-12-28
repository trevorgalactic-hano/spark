/* ============================================================================
   GALA♾️ SPARK PROFESSIONAL MIDI EDITOR v1.0.0 · Dec 24, 2026
   Trevor's orders:
   - "Make a great midi editor so you can select multiple midis and drag them to
     shrink or grow note played" / "Multiple notes or just one note and drag to
     make the note longer or shorter".
   - "The midi editor should take over the full screen but only for the layer and
     midi section selected."
   - On mobile: "When they click record it should open into the instrument."
   A true full-screen dedicated overlay (position:fixed; inset:0) scoped to the
   selected layer + selected MIDI clip of the Continuous Arranger:
     - single / multi selection (tap, Shift+click, Multi-Select toggle, marquee
       drag in Select mode, Select All)
     - drag right / left edge handles to shrink or grow ONE note or ALL selected
       notes together by the same delta, snapped to 1/4, 1/8, 1/16, 1/32, Free
     - drag note body to move single / multi notes in time (snapped) and pitch
       (live audition)
     - Draw / Select, Snap, Select All, Duplicate, Delete, Undo / Redo
     - edits write straight back into the Arranger clip (mini preview + playback)
   Zero tracking, 44px+ toolbar touch targets, prefers-reduced-motion respected.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkProMidiEditorV1) return;

  var EPS = 1e-6;
  var MIN_FREE = 0.0625;
  var SNAPS = [
    { id: '1/4', beats: 1, label: '1/4' },
    { id: '1/8', beats: 0.5, label: '1/8' },
    { id: '1/16', beats: 0.25, label: '1/16' },
    { id: '1/32', beats: 0.125, label: '1/32' },
    { id: 'free', beats: 0, label: 'Free' }
  ];
  var DRUM_MIDI = { kick: 36, snare: 38, rim: 37, clap: 39, hat: 42, openhat: 46, ohat: 46, tom: 45, hitom: 50, lotom: 41, cymbal: 49, crash: 49, ride: 51, shaker: 70, tamb: 54, tambourine: 54, cowbell: 56 };
  var DRUM_ORDER = ['crash', 'cymbal', 'ride', 'openhat', 'ohat', 'hat', 'hitom', 'tom', 'lotom', 'clap', 'rim', 'snare', 'kick'];
  var PRESETS = [
    { id: '1/16', beats: 0.25, label: '1/16' },
    { id: '1/8', beats: 0.5, label: '1/8' },
    { id: '1/4', beats: 1, label: '1/4' },
    { id: '1/2', beats: 2, label: '1/2' },
    { id: '1bar', bars: 1, label: '1 Bar' },
    { id: '2bars', bars: 2, label: '2 Bars' }
  ];
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  var S = {
    open: false,
    row: null,
    rowKey: null,
    clipId: null,
    drums: false,
    notes: [],
    sel: {},
    mode: 'draw',
    multi: false,
    defLen: 1,
    pan: false,
    vzoom: 1,
    touch: false,
    coarse: false,
    pointers: {},
    pinch: null,
    snap: '1/16',
    pxb: 72,
    rowh: 22,
    top: 108,
    bottom: 21,
    lanes: [],
    undo: [],
    redo: [],
    drag: null,
    playing: false,
    playTimer: null,
    uid: 1,
    opener: null
  };

  function $(id) { return document.getElementById(id); }
  function SD() { return window.galaSparkDeepSpace || null; }
  function AG() { return window.sparkArrangerGridV1 || null; }
  function LAB() { return window.galaSparkLab || null; }
  function BR() { return window.galaSparkAlbumBridgeV11 || null; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function r4(x) { return Math.round(x * 10000) / 10000; }
  function isMobileLayout() { return window.innerWidth <= 860 || window.matchMedia('(max-width:900px)').matches; }
  function noteName(m) { return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
  function meter() { var a = AG(); try { return a && a.getMeter ? a.getMeter() : { beatsPerBar: 4, ticksPerBar: 4 }; } catch (e) { return { beatsPerBar: 4, ticksPerBar: 4 }; } }
  function rows() { var sd = SD(); return sd && typeof sd.rows === 'function' ? sd.rows() : []; }
  function rowKey(r) { var sd = SD(); return sd && sd.rowKey ? sd.rowKey(r) : ''; }
  function findRow(k) { var rs = rows(); for (var i = 0; i < rs.length; i++) if (rowKey(rs[i]) === k) return rs[i]; return null; }
  function clipsOf(r) { var a = AG(); if (!r || !a) return []; try { return a.ensureClips(r) || []; } catch (e) { return r.tr && r.tr.sdClips || []; } }
  function clip() { var list = clipsOf(S.row); for (var i = 0; i < list.length; i++) if (list[i].id === S.clipId) return list[i]; return null; }
  function snapBeats() { for (var i = 0; i < SNAPS.length; i++) if (SNAPS[i].id === S.snap) return SNAPS[i].beats; return 0.25; }
  function minLen() { var g = snapBeats(); return g > 0 ? g : MIN_FREE; }
  function snapPos(b) { var g = snapBeats(); if (g <= 0) return r4(b); return r4(Math.round(b / g) * g); }
  function drumMidi(row) { return DRUM_MIDI[row] != null ? DRUM_MIDI[row] : 36; }
  function pitchOf(n) { return S.drums ? drumMidi(n.row) : (n.midi != null ? n.midi : 60); }

  /* ------------------------------ styles ------------------------------ */
  function injectStyles() {
    if ($('smeStyles')) return;
    var st = document.createElement('style');
    st.id = 'smeStyles';
    st.textContent = [
      '#smeRoot{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:#070b16;color:#eef4ff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      '#smeRoot[hidden]{display:none!important}',
      'html.sme-lock,html.sme-lock body{overflow:hidden!important}',
      '#smeRoot .sme-head{flex:none;display:flex;align-items:center;gap:8px;padding:6px 8px;padding-top:calc(6px + env(safe-area-inset-top,0px));background:linear-gradient(180deg,#101a33,#0b1224);border-bottom:1px solid rgba(201,162,39,.4);min-width:0}',
      '#smeRoot .sme-title{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.2}',
      '#smeRoot .sme-title b{font:700 14px Orbitron,system-ui,sans-serif;color:#ffe9a8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;letter-spacing:.03em}',
      '#smeRoot .sme-title span{font-size:12px;color:#9fd8ff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#smeRoot button,#smeRoot select{min-height:44px;min-width:44px;border-radius:10px;border:1px solid rgba(125,238,252,.38);background:rgba(18,28,56,.92);color:#f5eeda;font:600 13px system-ui,sans-serif;padding:0 10px;cursor:pointer;flex:none;white-space:nowrap}',
      '#smeRoot button:disabled{opacity:.4;cursor:not-allowed}',
      '#smeRoot button.on{background:rgba(34,211,238,.22);border-color:#22D3EE;color:#9ff4ff}',
      '#smeRoot button.gold{background:linear-gradient(180deg,#e6c354,#b8901f);color:#161616;border-color:#e6c354}',
      '#smeRoot select option{background:#0b1328;color:#eef4ff}',
      '#smeRoot .sme-bar{flex:none;display:flex;align-items:center;gap:6px;padding:5px 8px;overflow-x:auto;overflow-y:hidden;background:#0a1020;border-bottom:1px solid rgba(125,238,252,.18);scrollbar-width:none}',
      '#smeRoot .sme-bar::-webkit-scrollbar{display:none}',
      '#smeRoot .sme-seg{display:inline-flex;flex:none;border:1px solid rgba(125,238,252,.38);border-radius:10px;overflow:hidden}',
      '#smeRoot .sme-seg button{border:0;border-radius:0;background:transparent}',
      '#smeRoot .sme-seg button.on{background:rgba(34,211,238,.24)}',
      '#smeRoot .sme-lab{flex:none;font-size:11px;color:#9fb6bd;letter-spacing:.08em;text-transform:uppercase;padding:0 2px}',
      '#smeRoot .sme-read{flex:none;order:-1;font:600 12px ui-monospace,Menlo,monospace;color:#ffe9a8;padding:0 6px;white-space:nowrap}',
      '#smeRoot .sme-scroll{flex:1 1 auto;min-height:0;overflow:auto;position:relative;background:#080c18;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '#smeRoot .sme-inner{position:relative}',
      '#smeRoot .sme-ruler{position:sticky;top:0;z-index:6;height:26px;background:#0d1426;border-bottom:1px solid rgba(201,162,39,.45)}',
      '#smeRoot .sme-corner{position:sticky;left:0;z-index:7;display:inline-block;height:26px;background:#0d1426;border-right:1px solid rgba(201,162,39,.45)}',
      '#smeRoot .sme-rtick{position:absolute;top:0;height:26px;border-left:1px solid rgba(201,162,39,.55);font:700 11px system-ui;color:#ffe9a8;padding:4px 0 0 4px;box-sizing:border-box}',
      '#smeRoot .sme-rtick.beat{border-left-color:rgba(255,255,255,.18);color:#9fb6bd;font-weight:500;padding-top:12px;font-size:10px}',
      '#smeRoot .sme-body{position:relative;display:flex}',
      '#smeRoot .sme-keys{position:sticky;left:0;z-index:5;flex:none;background:#0d1426;border-right:1px solid rgba(201,162,39,.45)}',
      '#smeRoot .sme-key{position:absolute;left:0;right:0;box-sizing:border-box;border-bottom:1px solid rgba(255,255,255,.07);font:600 10px system-ui;display:flex;align-items:center;justify-content:flex-end;padding-right:5px;color:#1a1a1a;background:#e9edf5;cursor:pointer}',
      '#smeRoot .sme-key.black{background:#1b2236;color:#cfd8ea}',
      '#smeRoot .sme-key.c{color:#8a6a10;font-weight:800}',
      '#smeRoot .sme-key.drum{background:#141c31;color:#ffe9a8;justify-content:flex-start;padding-left:6px;font-size:11px}',
      '#smeRoot .sme-grid{position:relative;flex:none;touch-action:none;background-color:#0a0f1d;cursor:crosshair}',
      '#smeRoot.sme-select .sme-grid{cursor:default}',
      '#smeRoot.sme-pan .sme-grid,#smeRoot.sme-pan .sme-note,#smeRoot.sme-pan .sme-keys,#smeRoot.sme-pan .sme-ruler{touch-action:pan-x pan-y!important;cursor:grab}',
      '#smeRoot.sme-pan .sme-scroll{touch-action:pan-x pan-y}',
      '#smeRoot .sme-scroll{touch-action:pan-x pan-y}',
      '#smeRoot .sme-note.drawing{background:linear-gradient(180deg,#9ff7b0,#2fbf6a);border-color:#e2ffe9;box-shadow:0 0 0 2px rgba(160,255,190,.55),0 0 14px rgba(60,220,120,.6)}',
      '#smeRoot .sme-presets{display:inline-flex;flex:none;gap:4px;align-items:center}',
      '#smeRoot .sme-presets button{padding:0 8px}',
      '#smeRoot .sme-presets button.on{background:rgba(230,195,84,.22);border-color:#e6c354;color:#ffe9a8}',
      '#smeRoot .sme-len-ctl{display:inline-flex;flex:none;gap:4px}',
      '#smeRoot .sme-dragread{font-size:13px;padding:6px 11px}',

      '#smeRoot .sme-lane{position:absolute;left:0;right:0;box-sizing:border-box;border-bottom:1px solid rgba(255,255,255,.055);pointer-events:none}',
      '#smeRoot .sme-lane.black{background:rgba(255,255,255,.028)}',
      '#smeRoot .sme-lane.c{border-bottom-color:rgba(201,162,39,.22)}',
      '#smeRoot .sme-vl{position:absolute;top:0;bottom:0;width:1px;background:rgba(255,255,255,.07);pointer-events:none}',
      '#smeRoot .sme-vl.beat{background:rgba(255,255,255,.16)}',
      '#smeRoot .sme-vl.bar{background:rgba(201,162,39,.5);width:1px}',
      '#smeRoot .sme-vl.snap{background:rgba(125,238,252,.07)}',
      '#smeRoot .sme-end{position:absolute;top:0;bottom:0;width:2px;background:rgba(255,90,120,.55);pointer-events:none;z-index:2}',
      '#smeRoot .sme-note{position:absolute;box-sizing:border-box;border-radius:4px;background:linear-gradient(180deg,#5fe6f6,#1fb6d1);border:1px solid #bff6ff;box-shadow:0 0 6px rgba(57,213,232,.35);z-index:3;touch-action:none}',
      '#smeRoot .sme-note.sel{background:linear-gradient(180deg,#ffe38a,#e0b32e);border-color:#fff6d0;box-shadow:0 0 0 2px #fff,0 0 14px 3px rgba(255,214,90,.85);z-index:4}',
      '#smeRoot .sme-h{position:absolute;top:-1px;bottom:-1px;width:12px;z-index:5;display:block;cursor:ew-resize}',
      '#smeRoot .sme-h.l{left:-1px;border-radius:4px 0 0 4px}',
      '#smeRoot .sme-h.r{right:-1px;border-radius:0 4px 4px 0}',
      '#smeRoot .sme-h i{position:absolute;top:50%;width:4px;height:72%;max-height:18px;min-height:8px;transform:translateY(-50%);background:#0b1020;border-radius:2px;border:1px solid #e8fbff;opacity:.85}',
      '#smeRoot .sme-note.sel .sme-h i{border-color:#fff6d0;opacity:1;background:#3a2c05}',
      '#smeRoot .sme-h.l i{left:3px}#smeRoot .sme-h.r i{right:3px}',
      '#smeRoot .sme-note.short .sme-h.l{display:none}',
      '#smeRoot .sme-note.short .sme-h.r{width:8px}#smeRoot .sme-note.short .sme-h.r i{right:2px;width:3px}',
      '#smeRoot .sme-note.tiny .sme-h i{display:none}',
      '#smeRoot.sme-pan .sme-h{pointer-events:none}',
      '#smeRoot .sme-marq{position:absolute;border:1.5px dashed #7ff0ff;background:rgba(34,211,238,.14);z-index:8;pointer-events:none}',
      '#smeRoot .sme-ph{position:absolute;top:0;bottom:0;width:2px;background:#ff5a78;z-index:7;pointer-events:none;display:none}',
      '#smeRoot .sme-dragread{position:fixed;z-index:2147483001;pointer-events:none;background:#0b1020;color:#ffe9a8;border:1px solid #e6c354;border-radius:8px;padding:5px 9px;font:700 12px ui-monospace,Menlo,monospace;box-shadow:0 6px 18px rgba(0,0,0,.5);display:none;white-space:nowrap}',
      '#smeRoot .sme-foot{flex:none;display:flex;align-items:center;gap:10px;overflow:hidden;white-space:nowrap;padding:4px 10px;padding-bottom:calc(4px + env(safe-area-inset-bottom,0px));font-size:12px;color:#9fb6bd;background:#0a1020;border-top:1px solid rgba(125,238,252,.18);min-height:26px}',
      '#smeRoot .sme-foot b{color:#ffe9a8}',
      '#smeRoot .sme-bar{flex-wrap:wrap;overflow-x:hidden;row-gap:5px}',
      '@media (max-width:860px){#smeRoot .sme-title b{font-size:12px}#smeRoot button,#smeRoot select{padding:0 8px;font-size:12px}#smeRoot .sme-hide-m{display:none}#smeRoot .sme-bar{flex-wrap:wrap;overflow-x:hidden;row-gap:5px}#smeRoot .sme-read{margin-left:0}}',
      '@media (prefers-reduced-motion:reduce){#smeRoot *,#smeRoot *::before,#smeRoot *::after{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ------------------------------ DOM ------------------------------ */
  var root = null;
  function build() {
    if (root) return root;
    injectStyles();
    root = document.createElement('div');
    root.id = 'smeRoot';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'MIDI Editor');
    root.innerHTML =
      '<div class="sme-head">' +
        '<button type="button" id="smeBack" aria-label="Back to Arranger">← Back</button>' +
        '<div class="sme-title"><b id="smeTitleMain">MIDI Editor</b><span id="smeTitleSub"></span></div>' +
        '<button type="button" id="smePlay" aria-label="Play this clip">▶<span class="sme-hide-m"> Play</span></button>' +
        '<button type="button" id="smeStop" aria-label="Stop">⏹<span class="sme-hide-m"> Stop</span></button>' +
        '<button type="button" id="smeDone" class="gold" aria-label="Done — return to Arranger">Done</button>' +
      '</div>' +
      '<div class="sme-bar" role="toolbar" aria-label="MIDI editor tools">' +
        '<div class="sme-seg" role="group" aria-label="Draw or Select mode">' +
          '<button type="button" id="smeModeDraw" aria-pressed="true" title="Draw: press and drag on the grid to draw a note of any length">✏️ Draw</button>' +
          '<button type="button" id="smeModeSelect" aria-pressed="false" title="Select: drag on empty grid to box-select several notes">⬚ Select</button>' +
        '</div>' +
        '<button type="button" id="smePan" aria-pressed="false" title="Scroll / Pan: drag the piano roll to move around without editing notes">✋ Scroll</button>' +
        '<button type="button" id="smeMulti" aria-pressed="false" aria-label="Multi-Select: tap notes to add or remove them">Multi-Select</button>' +
        '<label class="sme-lab" for="smeSnap">Snap</label>' +
        '<select id="smeSnap" aria-label="Grid snap">' + SNAPS.map(function (s) { return '<option value="' + s.id + '"' + (s.id === '1/16' ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') + '</select>' +
        '<button type="button" id="smeSelAll" aria-label="Select all notes">Select All</button>' +
        '<button type="button" id="smeDup" aria-label="Duplicate selected notes">⧉ Dup</button>' +
        '<span class="sme-len-ctl" role="group" aria-label="Selected note length">' +
          '<button type="button" id="smeShorter" aria-label="Shorter: shorten selected notes" title="Shorten selected notes">Shorter (−)</button>' +
          '<button type="button" id="smeLonger" aria-label="Longer: lengthen selected notes" title="Lengthen selected notes">Longer (+)</button>' +
        '</span>' +
        '<button type="button" id="smeDel" aria-label="Delete selected notes">🗑 Delete</button>' +
        '<button type="button" id="smeUndo" aria-label="Undo">↩ Undo</button>' +
        '<button type="button" id="smeRedo" aria-label="Redo">↪ Redo</button>' +
        '<span class="sme-lab">Length</span>' +
        '<span class="sme-presets" role="group" aria-label="Note length presets">' +
          PRESETS.map(function (p) { return '<button type="button" data-len="' + p.id + '" aria-label="Note length ' + p.label + '" title="Set selected notes to ' + p.label + ' (also the length for a single tap)">' + p.label + '</button>'; }).join('') +
        '</span>' +
        '<span class="sme-lab">Zoom</span>' +
        '<button type="button" id="smeZoomOut" aria-label="Horizontal zoom out" title="Horizontal zoom out">−</button>' +
        '<button type="button" id="smeZoomIn" aria-label="Horizontal zoom in" title="Horizontal zoom in">＋</button>' +
        '<button type="button" id="smeVZoomOut" aria-label="Vertical zoom out: shorter rows" title="Shorter rows">↕−</button>' +
        '<button type="button" id="smeVZoomIn" aria-label="Vertical zoom in: taller rows" title="Taller rows">↕＋</button>' +
      '</div>' +
      '<div class="sme-scroll" id="smeScroll">' +
        '<div class="sme-inner" id="smeInner">' +
          '<div class="sme-ruler" id="smeRuler"></div>' +
          '<div class="sme-body" id="smeBody">' +
            '<div class="sme-keys" id="smeKeys"></div>' +
            '<div class="sme-grid" id="smeGrid"><div class="sme-ph" id="smePh"></div></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="sme-foot"><span class="sme-read" id="smeRead" aria-live="polite"></span><span id="smeStatus"></span></div>'
      '';
    document.body.appendChild(root);
    /* created separately: keeps the drag readout independent of the markup above */
    var tip = document.createElement('div');
    tip.id = 'smeDragReadout'; tip.className = 'sme-dragread';
    root.appendChild(tip);
    wire();
    return root;
  }

  /* ------------------------------ model ------------------------------ */
  function cloneNotes(a) { return a.map(function (n) { var c = {}; for (var k in n) c[k] = n[k]; return c; }); }
  function snapshot() { return { notes: cloneNotes(S.notes), sel: Object.assign({}, S.sel), dur: clip() ? clip().durationBeats : 0 }; }
  function pushUndo() { S.undo.push(snapshot()); if (S.undo.length > 80) S.undo.shift(); S.redo.length = 0; }
  function restore(s) {
    S.notes = cloneNotes(s.notes);
    S.sel = Object.assign({}, s.sel);
    var c = clip(); if (c && s.dur) c.durationBeats = s.dur;
    writeBack();
    render();
  }
  function undo() { if (!S.undo.length) return false; S.redo.push(snapshot()); restore(S.undo.pop()); status('↩ Undo'); return true; }
  function redo() { if (!S.redo.length) return false; S.undo.push(snapshot()); restore(S.redo.pop()); status('↪ Redo'); return true; }

  function loadNotes(c) {
    S.trimmedHiddenNotes = [];
    var sourceNotes = c.notes || [];
    if (!c.looped && c.trimmed) {
      sourceNotes = sourceNotes.filter(function (n) {
        var b = +n.beat || 0;
        if (b < -0.0001 || b >= c.durationBeats - 0.0001) {
          S.trimmedHiddenNotes.push(Object.assign({}, n));
          return false;
        }
        return true;
      });
    }
    S.notes = sourceNotes.map(function (n) {
      var o = { id: 'n' + (S.uid++), beat: r4(+n.beat || 0), len: Math.max(MIN_FREE, +(n.len != null ? n.len : 0.25)), vel: n.vel != null ? n.vel : 100 };
      if (S.drums) o.row = n.row || 'kick'; else o.midi = n.midi != null ? +n.midi : 60;
      if (n.src) o.src = n.src;
      return o;
    });
  }
  function writeBack() {
    var c = clip(); if (!c || !S.row) return;
    var out = S.notes.slice().sort(function (a, b) { return a.beat - b.beat || pitchOf(a) - pitchOf(b); }).map(function (n) {
      var o = { beat: r4(Math.max(0, n.beat)), len: r4(Math.max(MIN_FREE, n.len)), vel: n.vel };
      if (S.drums) o.row = n.row; else o.midi = n.midi;
      return o;
    });
    c.notes = out;
    var end = 0; out.forEach(function (n) { if (n.beat + n.len > end) end = n.beat + n.len; });
    if (end > c.durationBeats + EPS) c.durationBeats = r4(end);
    if (S.trimmedHiddenNotes && S.trimmedHiddenNotes.length) {
      c.notes = out.concat(cloneNotes(S.trimmedHiddenNotes));
    }
    var a = AG();
    try { if (a && a.syncTrackFromClips) a.syncTrackFromClips(S.row); } catch (e) {}
    var sd = SD();
    try { if (sd && sd.renderArrange) sd.renderArrange(); } catch (e) {}
  }

  function selIds() { return S.notes.filter(function (n) { return S.sel[n.id]; }).map(function (n) { return n.id; }); }
  function selNotes() { return S.notes.filter(function (n) { return S.sel[n.id]; }); }
  function byId(id) { for (var i = 0; i < S.notes.length; i++) if (S.notes[i].id === id) return S.notes[i]; return null; }
  function clearSel() { S.sel = {}; }
  function selectAll() { S.notes.forEach(function (n) { S.sel[n.id] = true; }); renderNotes(); updateReadout(); }

  /* ------------------------------ geometry ------------------------------ */
  function keysW() { return S.drums ? (isMobileLayout() ? 84 : 104) : (isMobileLayout() ? 46 : 58); }
  function laneCount() { return S.drums ? S.lanes.length : (S.top - S.bottom + 1); }
  function laneIndexOfPitch(n) {
    if (S.drums) { for (var i = 0; i < S.notes.length; i++) {} var idx = S.lanes.indexOf(n.row); return idx < 0 ? S.lanes.length - 1 : idx; }
    return S.top - n.midi;
  }
  function laneIndexOfNote(n) { return S.drums ? laneIndexOfPitch(n) : (S.top - n.midi); }
  function viewBeats() {
    var c = clip(); var d = c ? c.durationBeats : 4;
    S.notes.forEach(function (n) { if (n.beat + n.len > d) d = n.beat + n.len; });
    var m = meter(); var bpb = m.beatsPerBar || 4;
    return Math.max(bpb, Math.ceil((d + bpb * 0.999) / bpb) * bpb);
  }
  function xOf(b) { return b * S.pxb; }
  function yOfLane(i) { return i * S.rowh; }

  function setupLanes() {
    if (S.drums) {
      var keys = S.row && S.row.tr && S.row.tr.drums ? Object.keys(S.row.tr.drums) : [];
      S.notes.forEach(function (n) { if (keys.indexOf(n.row) < 0) keys.push(n.row); });
      if (!keys.length) keys = ['kick', 'snare', 'hat', 'clap'];
      keys.sort(function (a, b) { var ia = DRUM_ORDER.indexOf(a), ib = DRUM_ORDER.indexOf(b); if (ia < 0) ia = 99; if (ib < 0) ib = 99; return ia - ib || a.localeCompare(b); });
      S.lanes = keys;
      S.rowh = Math.round((isMobileLayout() ? 44 : 36) * S.vzoom);
    } else {
      var lo = 127, hi = 0;
      S.notes.forEach(function (n) { if (n.midi < lo) lo = n.midi; if (n.midi > hi) hi = n.midi; });
      if (hi < lo) { lo = 60; hi = 72; }
      S.top = clamp(Math.max(84, hi + 8), 24, 127);
      S.bottom = clamp(Math.min(36, lo - 8), 0, S.top - 12);
      S.rowh = Math.round((isMobileLayout() ? 30 : 22) * S.vzoom);
      S.lanes = [];
    }
  }

  /* ------------------------------ render ------------------------------ */
  function render() {
    if (!S.open) return;
    renderHeader();
    renderGrid();
    renderNotes();
    updateToolbar();
    updateReadout();
  }
  function layerLabel() {
    var rs = rows(), idx = -1;
    for (var q = 0; q < rs.length; q++) if (rowKey(rs[q]) === S.rowKey) idx = q;
    var r = S.row || {};
    var inst = r.tr ? (r.tr.role === 'drums' ? (r.tr.inst || 'Spark Kit') : (r.tr.inst || r.name)) : '';
    return 'Layer ' + (idx + 1) + ' · ' + (r.name || 'Layer') + (inst && inst !== r.name ? ' (' + inst + ')' : '');
  }
  function clipLabel() {
    var c = clip(); if (!c) return '';
    var m = meter(), bpb = m.beatsPerBar || 4;
    var bar = Math.floor(c.startBeat / bpb) + 1;
    var beat = r4((c.startBeat - (bar - 1) * bpb) + 1);
    var a = AG(); var lenTxt = '';
    try { lenTxt = a && a.formatLengthBadge ? '' : ''; } catch (e) {}
    var bars = c.durationBeats / bpb;
    var b = Math.round(bars * 100) / 100;
    lenTxt = b + (b === 1 ? ' bar' : ' bars');
    return (c.name || 'Clip') + ' · Bar ' + bar + (beat !== 1 ? ' · Beat ' + beat : '') + ' · ' + lenTxt;
  }
  function renderHeader() {
    $('smeTitleMain').textContent = layerLabel();
    $('smeTitleSub').textContent = '🎹 ' + clipLabel() + ' · ' + S.notes.length + ' note' + (S.notes.length === 1 ? '' : 's');
  }
  function renderGrid() {
    var kw = keysW(), vb = viewBeats(), W = Math.ceil(vb * S.pxb), H = laneCount() * S.rowh;
    var m = meter(), bpb = m.beatsPerBar || 4;
    var keys = $('smeKeys'), grid = $('smeGrid'), ruler = $('smeRuler');
    keys.style.width = kw + 'px'; keys.style.height = H + 'px';
    grid.style.width = W + 'px'; grid.style.height = H + 'px';
    var html = '', i;
    if (S.drums) {
      S.lanes.forEach(function (ln, k) {
        html += '<div class="sme-key drum" data-lane="' + k + '" style="top:' + yOfLane(k) + 'px;height:' + S.rowh + 'px">' + ln + '</div>';
      });
    } else {
      for (var md = S.top; md >= S.bottom; md--) {
        var k2 = S.top - md, pc = md % 12, black = [1, 3, 6, 8, 10].indexOf(pc) >= 0;
        html += '<div class="sme-key' + (black ? ' black' : '') + (pc === 0 ? ' c' : '') + '" data-midi="' + md + '" style="top:' + yOfLane(k2) + 'px;height:' + S.rowh + 'px">' + (black || pc === 0 || S.rowh >= 22 ? noteName(md) : '') + '</div>';
      }
    }
    keys.innerHTML = html;
    var g = '';
    var lc = laneCount();
    for (i = 0; i < lc; i++) {
      var cls = '';
      if (!S.drums) { var mm = S.top - i, p2 = mm % 12; if ([1, 3, 6, 8, 10].indexOf(p2) >= 0) cls += ' black'; if (p2 === 0) cls += ' c'; }
      g += '<div class="sme-lane' + cls + '" style="top:' + yOfLane(i) + 'px;height:' + S.rowh + 'px"></div>';
    }
    var sb = snapBeats();
    var unit = m.unit || 1;
    if (sb > 0 && sb < unit && S.pxb * sb >= 6) {
      for (var s = 0; s <= vb + EPS; s += sb) {
        if (Math.abs(s / unit - Math.round(s / unit)) < 1e-6) continue;
        g += '<div class="sme-vl snap" style="left:' + xOf(s).toFixed(2) + 'px"></div>';
      }
    }
    for (var b = 0; b <= vb + EPS; b += unit) {
      var isBar = Math.abs(b / bpb - Math.round(b / bpb)) < 1e-6;
      g += '<div class="sme-vl' + (isBar ? ' bar' : ' beat') + '" style="left:' + xOf(b).toFixed(2) + 'px"></div>';
    }
    var c = clip();
    if (c) g += '<div class="sme-end" title="Clip end" style="left:' + xOf(c.durationBeats).toFixed(2) + 'px"></div>';
    var ph = $('smePh');
    grid.innerHTML = g;
    grid.appendChild(ph);
    /* ruler */
    var rh = '<span class="sme-corner" style="width:' + kw + 'px"></span>';
    for (var bb = 0; bb < vb - EPS; bb += unit) {
      var bar = Math.abs(bb / bpb - Math.round(bb / bpb)) < 1e-6;
      var lbl = bar ? String(Math.round(bb / bpb) + 1) : (S.pxb * unit >= 26 ? String(Math.round((bb % bpb) / unit) + 1) : '');
      rh += '<div class="sme-rtick' + (bar ? '' : ' beat') + '" style="left:' + (kw + xOf(bb)).toFixed(2) + 'px">' + lbl + '</div>';
    }
    ruler.innerHTML = rh;
    ruler.style.width = (kw + W) + 'px';
  }
  function renderNotes() {
    var grid = $('smeGrid');
    Array.prototype.slice.call(grid.querySelectorAll('.sme-note')).forEach(function (el) { el.parentNode.removeChild(el); });
    S.notes.forEach(function (n) {
      var li = laneIndexOfNote(n);
      if (li < 0 || li >= laneCount()) return;
      var d = document.createElement('div');
      var sel = !!S.sel[n.id];
      var w = Math.max(4, n.len * S.pxb - 1);
      d.className = 'sme-note' + (sel ? ' sel' : '') + (w < 34 ? ' short' : '') + (w < 12 ? ' tiny' : '') + (S.drag && S.drag.kind === 'draw' && S.drag.note && S.drag.note.id === n.id && S.drag.moved ? ' drawing' : '');
      d.setAttribute('data-id', n.id);
      d.style.left = xOf(n.beat).toFixed(2) + 'px';
      d.style.top = (yOfLane(li) + 1) + 'px';
      d.style.width = w.toFixed(2) + 'px';
      d.style.height = (S.rowh - 2) + 'px';
      d.setAttribute('aria-label', (S.drums ? n.row : noteName(n.midi)) + ', beat ' + r4(n.beat) + ', length ' + r4(n.len) + ' beats');
      d.innerHTML = '<span class="sme-h l" data-edge="l"><i></i></span><span class="sme-h r" data-edge="r"><i></i></span>';
      grid.appendChild(d);
    });
  }
  function updateToolbar() {
    var ms = $('smeModeSelect'), md = $('smeModeDraw');
    ms.classList.toggle('on', S.mode === 'select'); ms.setAttribute('aria-pressed', String(S.mode === 'select'));
    md.classList.toggle('on', S.mode === 'draw'); md.setAttribute('aria-pressed', String(S.mode === 'draw'));
    var mu = $('smeMulti'); mu.classList.toggle('on', S.multi); mu.setAttribute('aria-pressed', String(S.multi));
    root.classList.toggle('sme-select', S.mode === 'select');
    $('smeUndo').disabled = !S.undo.length;
    $('smeRedo').disabled = !S.redo.length;
    var ns = selIds().length;
    $('smeDel').disabled = !ns; $('smeDup').disabled = !ns;
    $('smeShorter').disabled = !ns; $('smeLonger').disabled = !ns;
    $('smePlay').classList.toggle('on', S.playing);
    var pb = $('smePan'); pb.classList.toggle('on', S.pan); pb.setAttribute('aria-pressed', String(S.pan));
    root.classList.toggle('sme-pan', S.pan);
    var bpb = meter().beatsPerBar || 4;
    var ref = ns.length === 1 ? ns[0].len : S.defLen;
    Array.prototype.forEach.call(root.querySelectorAll('.sme-presets button'), function (b) {
      var pr = presetById(b.getAttribute('data-len'));
      var v = pr.bars ? pr.bars * bpb : pr.beats;
      b.classList.toggle('on', Math.abs(v - ref) < 1e-6);
    });
  }
  function presetById(id) { for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i]; return PRESETS[2]; }
  function presetBeats(id) { var pr = presetById(id); return pr.bars ? pr.bars * (meter().beatsPerBar || 4) : pr.beats; }
  /* Crisp musical length label: 1/16, 1/8, 1/4, 1/2, 1 Bar, 2 Bars, or beats */
  function lenLabel(b) {
    b = r4(b);
    var bpb = meter().beatsPerBar || 4;
    var names = [[0.125, '1/32'], [0.25, '1/16'], [0.5, '1/8'], [0.75, '1/8.'], [1, '1/4'], [1.5, '1/4.'], [2, '1/2'], [3, '1/2.']];
    for (var i = 0; i < names.length; i++) if (Math.abs(b - names[i][0]) < 1e-6) return names[i][1];
    if (b >= bpb - EPS && Math.abs(b / bpb - Math.round(b / bpb)) < 1e-6) { var bars = Math.round(b / bpb); return bars + (bars === 1 ? ' Bar' : ' Bars'); }
    var t = Math.round(b * 1000) / 1000;
    return t + (Math.abs(t - 1) < 1e-9 ? ' beat' : ' beats');
  }
  function fmtLen(b) {
    return lenLabel(b) + ' (' + fmtBeats(b) + ')';
  }
  function fmtBeats(b) {
    b = r4(b);
    var s = (Math.round(b * 1000) / 1000) + ' beat' + (Math.abs(b - 1) < 1e-9 ? '' : 's');
    var st = Math.round(b * 4 * 100) / 100;
    return s + ' · ' + st + ' step' + (st === 1 ? '' : 's');
  }
  function updateReadout(extra) {
    var ns = selNotes();
    var t = ns.length + ' selected';
    if (ns.length === 1) t += ' · ' + (S.drums ? ns[0].row : noteName(ns[0].midi)) + ' · len ' + fmtLen(ns[0].len);
    else if (ns.length > 1) t += ' · ' + ns.length + ' notes';
    $('smeRead').textContent = extra || t;
    var c = clip();
    $('smeStatus').textContent = (S.pan ? 'Scroll mode: drag the piano roll to move around · tap Scroll again to edit' : S.mode === 'select' ? 'Select mode: tap a note to select · drag empty grid to box-select · drag a note edge to lengthen / shorten · drag a note to move' : 'Draw mode: press and drag on the grid to draw a note of any length · tap to add a ' + lenLabel(S.defLen) + ' note · drag a note edge to resize · drag a note to move') + ' · Snap ' + S.snap + (c ? ' · clip ' + clipLabel() : '');
    renderHeader();
  }
  function status(t) { $('smeStatus').textContent = t; }

  function showTip(x, y, text) { var t = $('smeDragReadout'); if (!t) return; t.textContent = text; t.style.display = 'block'; var w = t.offsetWidth; t.style.left = clamp(x + 14, 4, window.innerWidth - w - 4) + 'px'; t.style.top = Math.max(4, y - 44) + 'px'; }
  function hideTip() { var t = $('smeDragReadout'); if (t) t.style.display = 'none'; }

  /* ------------------------------ audition ------------------------------ */
  /* iPhone Safari: unlock / resume Web Audio synchronously inside the user gesture (pointerdown / touchstart) */
  function unlockAudio() {
    try {
      if (window.sparkIosAudioFixV1 && typeof window.sparkIosAudioFixV1.wake === 'function') window.sparkIosAudioFixV1.wake();
      var L = LAB();
      var ctx = L && L.ac ? L.ac() : null;
      if (ctx && ctx.state !== 'running' && ctx.state !== 'closed' && ctx.resume) { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () {}); }
      try {
        var br = BR(), c2 = br && br.context && br.context();
        if (c2 && c2 !== ctx && c2.state !== 'running' && c2.state !== 'closed' && c2.resume) { var p2 = c2.resume(); if (p2 && p2.catch) p2.catch(function () {}); }
      } catch (e2) {}
      /* silent one-sample buffer: completes the iOS unlock inside the gesture */
      if (ctx && ctx.createBuffer && ctx.createBufferSource) {
        var buf = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource();
        src.buffer = buf; src.connect(ctx.destination); src.start(0);
      }
      return ctx;
    } catch (e) { return null; }
  }
  function audition(n, why) {
    try {
      unlockAudio();
      var L = LAB(); if (!L) return;
      if (L.ac) L.ac();
      try {
        S.auditions = (S.auditions || 0) + 1;
        S.lastAudition = { why: why || '', drums: !!S.drums, row: n && n.row || null, midi: n && !S.drums ? (n.midi != null ? n.midi : null) : null, inst: (S.row && S.row.tr && S.row.tr.inst) || null, at: Date.now() };
      } catch (e3) {}
      if (S.drums) { if (L.perfDrum) L.perfDrum(n.row || 'kick'); }
      else if (L.perfKey) L.perfKey(n.midi, (S.row && S.row.tr && S.row.tr.inst) || undefined);
    } catch (e) {}
  }

  /* ------------------------------ pointer ------------------------------ */
  function gridPoint(e) {
    var g = $('smeGrid').getBoundingClientRect();
    return { x: e.clientX - g.left, y: e.clientY - g.top };
  }
  function laneAt(y) { return clamp(Math.floor(y / S.rowh), 0, laneCount() - 1); }
  /* Generous invisible resize hit zone: ~26px on touch, ~14px on mouse */
  function hitOut() { return (S.touch || S.coarse || isMobileLayout()) ? 26 : 14; }
  function hitIn(w) { var o = hitOut(); return Math.min(o * 0.5, Math.max(5, w * 0.3)); }
  function noteWidth(n) { return Math.max(4, n.len * S.pxb - 1); }
  function noteAtPoint(x, y) {
    /* prefer selected notes, then topmost; include the resize zone just past each note end */
    var li = laneAt(y), hit = null, zone = null, best = Infinity;
    var out = hitOut();
    for (var i = S.notes.length - 1; i >= 0; i--) {
      var n = S.notes[i];
      if (laneIndexOfNote(n) !== li) continue;
      var x0 = xOf(n.beat), x1 = x0 + noteWidth(n);
      if (x >= x0 - 2 && x <= x1 + 2) { if (S.sel[n.id]) return n; if (!hit) hit = n; }
      else if (!hit && x > x1 + 2 && x <= x1 + out) { var d1 = x - x1; if (d1 < best) { best = d1; zone = n; } }
      else if (!hit && noteWidth(n) >= 34 && x < x0 - 2 && x >= x0 - out * 0.6) { var d2 = x0 - x; if (d2 < best) { best = d2; zone = n; } }
    }
    return hit || zone;
  }
  function edgeZone(n, x) {
    var x0 = xOf(n.beat), w = noteWidth(n), x1 = x0 + w;
    var out = hitOut(), inn = hitIn(w);
    if (x >= x1 - inn && x <= x1 + out) return 'r';
    if (w >= 34 && x <= x0 + inn && x >= x0 - out * 0.6) return 'l';
    return null;
  }
  function floorSnap(b) { var g = snapBeats(); if (g <= 0) return r4(b); return r4(Math.floor(b / g + 1e-6) * g); }

  function onDown(e) {
    if (!S.open) return;
    if (e.button != null && e.button > 0) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen') { S.touch = true; S.pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; }
    else if (e.pointerType === 'mouse') S.touch = false;
    if (S.pinch) return;
    if (S.pan) return; /* Scroll / Pan mode: native scrolling, no edits */
    var t = e.target;
    if (t && t.closest && t.closest('.sme-keys')) {
      var k = t.closest('.sme-key');
      if (k) { var ln = k.getAttribute('data-lane'); audition(ln != null ? { row: S.lanes[+ln] } : { midi: +k.getAttribute('data-midi') }, 'key'); }
      return;
    }
    if (!(t && t.closest && t.closest('.sme-grid'))) return;
    e.preventDefault();
    var p = gridPoint(e);
    var noteEl = t.closest('.sme-note');
    var n = noteEl ? byId(noteEl.getAttribute('data-id')) : null;
    if (!n) n = noteAtPoint(p.x, p.y);
    var additive = S.multi || e.shiftKey || e.metaKey || e.ctrlKey;
    var grid = $('smeGrid');
    try { grid.setPointerCapture(e.pointerId); } catch (err) {}

    if (n) {
      var edge = null;
      var he = t.closest && t.closest('.sme-h');
      if (he && he.closest('.sme-note') && byId(he.closest('.sme-note').getAttribute('data-id')) === n) edge = he.getAttribute('data-edge');
      if (!edge) edge = edgeZone(n, p.x);
      if (edge === 'l' && noteWidth(n) < 34) edge = null;
      if (additive && !edge) {
        if (S.sel[n.id]) delete S.sel[n.id]; else S.sel[n.id] = true;
        renderNotes(); updateReadout(); audition(n, 'note');
        S.drag = null;
        return;
      }
      if (!S.sel[n.id]) { clearSel(); S.sel[n.id] = true; renderNotes(); }
      var group = selNotes();
      S.drag = {
        kind: edge ? 'resize-' + edge : 'move',
        id: n.id, x0: e.clientX, y0: e.clientY, px: p.x, py: p.y,
        orig: group.map(function (q) { return { id: q.id, beat: q.beat, len: q.len, li: laneIndexOfNote(q) }; }),
        moved: false, before: snapshot(), pid: e.pointerId, note: n
      };
      audition(n, 'note');
      updateReadout();
      return;
    }

    /* empty grid */
    if (S.mode === 'select' && !additive) {
      S.drag = { kind: 'marquee', x0: p.x, y0: p.y, x1: p.x, y1: p.y, additive: additive, base: additive ? Object.assign({}, S.sel) : {}, moved: false, pid: e.pointerId };
      if (!additive) { clearSel(); renderNotes(); updateReadout(); }
    } else if (S.mode === 'select' && additive) {
      S.drag = { kind: 'marquee', x0: p.x, y0: p.y, x1: p.x, y1: p.y, additive: true, base: Object.assign({}, S.sel), moved: false, pid: e.pointerId };
    } else {
      beginDraw(p, e);
    }
  }

  /* Press on empty grid: create the note right away so its length can be stretched live */
  function beginDraw(p, e) {
    var li = laneAt(p.y);
    var b = Math.max(0, floorSnap(p.x / S.pxb));
    var n = { id: 'n' + (S.uid++), beat: r4(b), len: Math.max(MIN_FREE, S.defLen || 1), vel: 100 };
    if (S.drums) n.row = S.lanes[li]; else n.midi = S.top - li;
    var dup = S.notes.some(function (q) { return Math.abs(q.beat - n.beat) < EPS && (S.drums ? q.row === n.row : q.midi === n.midi); });
    if (dup) { S.drag = null; return; }
    var before = snapshot();
    S.notes.push(n);
    clearSel(); S.sel[n.id] = true;
    audition(n, 'pencil');
    S.drag = { kind: 'draw', x0: p.x, y0: p.y, moved: false, pid: e.pointerId, cx: e.clientX, cy: e.clientY, note: n, anchor: n.beat, before: before, li: li };
    renderNotes();
    showTip(e.clientX, e.clientY, 'Length ' + lenLabel(n.len));
    updateReadout();
  }
  function updateDraw(d, e) {
    var p = gridPoint(e);
    var thr = S.touch ? 10 : 6;
    if (!d.moved && Math.abs(e.clientX - d.cx) < thr && Math.abs(e.clientY - d.cy) < thr) return;
    if (!d.moved && Math.abs(e.clientX - d.cx) < Math.abs(e.clientY - d.cy)) return; /* vertical drift: keep tap behaviour */
    d.moved = true;
    var n = d.note, g = snapBeats(), step = g > 0 ? g : MIN_FREE;
    var pb = p.x / S.pxb;
    if (pb >= d.anchor) {
      var end = g > 0 ? r4(Math.round(pb / g) * g) : r4(pb);
      if (end < d.anchor + step - EPS) end = r4(d.anchor + step);
      n.beat = d.anchor;
      n.len = r4(Math.max(step, end - d.anchor));
    } else {
      var st = Math.max(0, floorSnap(pb));
      var endL = r4(d.anchor + step);
      if (st > d.anchor - step + EPS) st = r4(Math.max(0, d.anchor - step));
      n.beat = st;
      n.len = r4(Math.max(step, endL - st));
    }
    renderNotes();
    showTip(e.clientX, e.clientY, 'Length ' + lenLabel(n.len));
    updateReadout('Drawing ' + (S.drums ? n.row : noteName(n.midi)) + ' · length ' + lenLabel(n.len));
  }

  function onMove(e) {
    var d = S.drag; if (!d || !S.open) return;
    if (d.pid != null && e.pointerId !== d.pid) return;
    var dx = e.clientX - (d.x0 || 0), dy = e.clientY - (d.y0 || 0);
    if (d.kind === 'marquee') {
      var p = gridPoint(e);
      d.x1 = p.x; d.y1 = p.y;
      if (Math.abs(d.x1 - d.x0) > 3 || Math.abs(d.y1 - d.y0) > 3) d.moved = true;
      var m = $('smeMarq');
      if (!m) { m = document.createElement('div'); m.id = 'smeMarq'; m.className = 'sme-marq'; $('smeGrid').appendChild(m); }
      var L0 = Math.min(d.x0, d.x1), T0 = Math.min(d.y0, d.y1);
      m.style.left = L0 + 'px'; m.style.top = T0 + 'px'; m.style.width = Math.abs(d.x1 - d.x0) + 'px'; m.style.height = Math.abs(d.y1 - d.y0) + 'px';
      if (d.moved) applyMarquee(d);
      return;
    }
    if (d.kind === 'draw') { e.preventDefault(); updateDraw(d, e); return; }
    if (!d.moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    d.moved = true;
    e.preventDefault();
    var dBeats = dx / S.pxb;
    var g = snapBeats(), ml = minLen();
    var anchor = null;
    d.orig.forEach(function (o) { if (o.id === d.id) anchor = o; });
    if (!anchor) return;

    if (d.kind === 'move') {
      var nb = anchor.beat + dBeats;
      var snapped = snapPos(nb);
      if (g > 0 && Math.abs(anchor.beat / g - Math.round(anchor.beat / g)) > 1e-6) {
        /* anchor off-grid (e.g. recorded): snap the delta instead */
        snapped = r4(anchor.beat + Math.round(dBeats / g) * g);
      }
      var dB = snapped - anchor.beat;
      var minB = Infinity; d.orig.forEach(function (o) { if (o.beat < minB) minB = o.beat; });
      if (minB + dB < 0) dB = -minB;
      var dL = Math.round(dy / S.rowh); /* drag down = lower lane = lower pitch */
      var maxLi = laneCount() - 1;
      var loLi = Infinity, hiLi = -Infinity; d.orig.forEach(function (o) { loLi = Math.min(loLi, o.li); hiLi = Math.max(hiLi, o.li); });
      if (loLi + dL < 0) dL = -loLi;
      if (hiLi + dL > maxLi) dL = maxLi - hiLi;
      var pitchChanged = d.lastDL !== dL;
      d.orig.forEach(function (o) {
        var q = byId(o.id); if (!q) return;
        q.beat = r4(o.beat + dB);
        setLane(q, o.li + dL);
      });
      d.lastDL = dL;
      if (pitchChanged && dL !== 0) { var an = byId(d.id); if (an) audition(an, 'drag-pitch'); }
      renderNotes();
      var a1 = byId(d.id);
      showTip(e.clientX, e.clientY, 'Move ' + (d.orig.length > 1 ? d.orig.length + ' notes · ' : '') + (a1 ? posText(a1.beat) + ' · ' + (S.drums ? a1.row : noteName(a1.midi)) : ''));
      return;
    }

    if (d.kind === 'resize-r') {
      var endA = anchor.beat + anchor.len;
      var newEnd = endA + dBeats;
      var snEnd = snapPos(newEnd);
      if (g > 0 && Math.abs(endA / g - Math.round(endA / g)) > 1e-6) snEnd = r4(endA + Math.round(dBeats / g) * g);
      var delta = snEnd - endA;
      /* clamp so no selected note shrinks below min length */
      var maxShrink = Infinity;
      d.orig.forEach(function (o) { maxShrink = Math.min(maxShrink, o.len - ml); });
      if (delta < -maxShrink) delta = -maxShrink;
      delta = r4(delta);
      d.orig.forEach(function (o) { var q = byId(o.id); if (q) q.len = r4(Math.max(ml, o.len + delta)); });
      renderNotes();
      var a2 = byId(d.id);
      showTip(e.clientX, e.clientY, 'Length ' + (a2 ? fmtLen(a2.len) : '') + (d.orig.length > 1 ? ' · ' + d.orig.length + ' notes ' + (delta >= 0 ? '+' : '') + r4(delta) : ''));
      updateReadout();
      return;
    }

    if (d.kind === 'resize-l') {
      var stA = anchor.beat;
      var newSt = stA + dBeats;
      var snSt = snapPos(newSt);
      if (g > 0 && Math.abs(stA / g - Math.round(stA / g)) > 1e-6) snSt = r4(stA + Math.round(dBeats / g) * g);
      var dl = snSt - stA;
      var maxGrow = Infinity, minStart = Infinity;
      d.orig.forEach(function (o) { maxGrow = Math.min(maxGrow, o.len - ml); minStart = Math.min(minStart, o.beat); });
      if (dl > maxGrow) dl = maxGrow;
      if (dl < -minStart) dl = -minStart;
      dl = r4(dl);
      d.orig.forEach(function (o) { var q = byId(o.id); if (q) { q.beat = r4(o.beat + dl); q.len = r4(Math.max(ml, o.len - dl)); } });
      renderNotes();
      var a3 = byId(d.id);
      showTip(e.clientX, e.clientY, 'Length ' + (a3 ? fmtLen(a3.len) : '') + (d.orig.length > 1 ? ' · ' + d.orig.length + ' notes' : ''));
      updateReadout();
    }
  }

  function setLane(q, li) {
    li = clamp(li, 0, laneCount() - 1);
    if (S.drums) q.row = S.lanes[li]; else q.midi = S.top - li;
  }
  function posText(b) {
    var m = meter(), bpb = m.beatsPerBar || 4;
    var bar = Math.floor(b / bpb) + 1, beat = r4(b - (bar - 1) * bpb + 1);
    return 'Bar ' + bar + ' · Beat ' + beat;
  }
  function applyMarquee(d) {
    var L0 = Math.min(d.x0, d.x1), R0 = Math.max(d.x0, d.x1), T0 = Math.min(d.y0, d.y1), B0 = Math.max(d.y0, d.y1);
    S.sel = Object.assign({}, d.base);
    S.notes.forEach(function (n) {
      var li = laneIndexOfNote(n);
      var x0 = xOf(n.beat), x1 = x0 + Math.max(4, n.len * S.pxb - 1);
      var y0 = yOfLane(li), y1 = y0 + S.rowh;
      if (x1 >= L0 && x0 <= R0 && y1 >= T0 && y0 <= B0) S.sel[n.id] = true;
    });
    renderNotes(); updateReadout();
  }

  function onUp(e) {
    var d = S.drag; if (!d) return;
    if (d.pid != null && e && e.pointerId !== d.pid) return;
    S.drag = null;
    hideTip();
    if (d.kind === 'marquee') {
      var m = $('smeMarq'); if (m) m.parentNode.removeChild(m);
      if (d.moved) applyMarquee(d);
      else if (!d.additive) { clearSel(); renderNotes(); }
      updateToolbar(); updateReadout();
      return;
    }
    if (d.kind === 'draw') {
      var dn = d.note;
      if (!d.moved && dn) dn.len = Math.max(MIN_FREE, S.defLen || 1);
      S.undo.push(d.before); if (S.undo.length > 80) S.undo.shift(); S.redo.length = 0;
      dedupe();
      writeBack();
      render();
      if (dn) status((d.moved ? '✏️ Drew ' : '✏️ Added ') + (S.drums ? dn.row : noteName(dn.midi)) + ' · length ' + lenLabel(dn.len));
      return;
    }
    if (!d.moved) { updateToolbar(); return; }
    S.undo.push(d.before); if (S.undo.length > 80) S.undo.shift(); S.redo.length = 0;
    dedupe();
    writeBack();
    render();
  }
  function dedupe() {
    var seen = {}, out = [];
    S.notes.forEach(function (n) {
      var k = r4(n.beat) + '|' + (S.drums ? n.row : n.midi);
      if (seen[k]) { if (S.sel[n.id]) { delete S.sel[n.id]; S.sel[seen[k]] = true; } return; }
      seen[k] = n.id; out.push(n);
    });
    S.notes = out;
  }
  /* Shorter (−) / Longer (+) and length presets for the selected notes */
  function nudgeLen(dir) {
    var ns = selNotes(); if (!ns.length) return;
    var g = snapBeats(); var step = g > 0 ? g : 0.25;
    pushUndo();
    ns.forEach(function (n) { n.len = r4(Math.max(step, n.len + dir * step)); });
    writeBack(); render();
    status((dir > 0 ? 'Longer (+) ' : 'Shorter (−) ') + (ns.length === 1 ? 'length ' + lenLabel(ns[0].len) : ns.length + ' notes'));
  }
  function applyPreset(id) {
    var v = presetBeats(id);
    S.defLen = v;
    var ns = selNotes();
    if (ns.length) {
      pushUndo();
      ns.forEach(function (n) { n.len = r4(v); });
      writeBack();
    }
    render();
    status('Length ' + lenLabel(v) + (ns.length ? ' · ' + ns.length + ' note' + (ns.length === 1 ? '' : 's') : ' · new notes from a single tap'));
  }
  function setPan(on) {
    S.pan = !!on;
    if (S.pan) S.drag = null;
    updateToolbar(); updateReadout();
  }
  function vzoom(dir) {
    var sc = $('smeScroll');
    var mid = (sc.scrollTop + sc.clientHeight / 2 - 26) / S.rowh;
    S.vzoom = clamp(Math.round(S.vzoom * (dir > 0 ? 1.25 : 0.8) * 100) / 100, 0.6, 2.2);
    setupLanesKeep();
    render();
    sc.scrollTop = Math.max(0, mid * S.rowh - sc.clientHeight / 2 + 26);
  }
  function setupLanesKeep() {
    var base = S.drums ? (isMobileLayout() ? 44 : 36) : (isMobileLayout() ? 30 : 22);
    S.rowh = Math.round(base * S.vzoom);
  }

  function drawNote(x, y) {
    var li = laneAt(y);
    var b = Math.max(0, snapPos(x / S.pxb));
    if (snapBeats() > 0 && b > x / S.pxb + EPS) b = r4(Math.max(0, b - snapBeats()));
    var g = snapBeats();
    var len = g > 0 ? g : 1;
    var n = { id: 'n' + (S.uid++), beat: r4(b), len: len, vel: 100 };
    if (S.drums) n.row = S.lanes[li]; else n.midi = S.top - li;
    var dup = S.notes.some(function (q) { return Math.abs(q.beat - n.beat) < EPS && (S.drums ? q.row === n.row : q.midi === n.midi); });
    if (dup) return;
    pushUndo();
    S.notes.push(n);
    clearSel(); S.sel[n.id] = true;
    audition(n, 'pencil');
    writeBack(); render();
  }

  /* ------------------------------ actions ------------------------------ */
  function deleteSel() {
    var ids = selIds(); if (!ids.length) return;
    pushUndo();
    S.notes = S.notes.filter(function (n) { return !S.sel[n.id]; });
    clearSel();
    writeBack(); render();
    status('🗑 Deleted ' + ids.length + ' note' + (ids.length === 1 ? '' : 's'));
  }
  function duplicateSel() {
    var ns = selNotes(); if (!ns.length) return;
    pushUndo();
    var a = Infinity, b = -Infinity;
    ns.forEach(function (n) { a = Math.min(a, n.beat); b = Math.max(b, n.beat + n.len); });
    var shift = b - a;
    var g = snapBeats(); if (g > 0) shift = Math.max(g, Math.ceil(shift / g - 1e-9) * g);
    clearSel();
    ns.forEach(function (n) {
      var c = {}; for (var k in n) c[k] = n[k];
      c.id = 'n' + (S.uid++); c.beat = r4(n.beat + shift);
      S.notes.push(c); S.sel[c.id] = true;
    });
    dedupe();
    writeBack(); render();
    status('⧉ Duplicated ' + ns.length + ' note' + (ns.length === 1 ? '' : 's'));
  }

  /* ------------------------------ playback ------------------------------ */
  function tempo() { try { var L = LAB(); var p = L && L.getP && L.getP(); return (p && p.tempo) || 96; } catch (e) { return 96; } }
  function playClip() {
    stopClip();
    var c = clip(); if (!c) return;
    try {
      if (window.sparkIosAudioFixV1 && typeof window.sparkIosAudioFixV1.wake === 'function') window.sparkIosAudioFixV1.wake();
      var br = BR(), L = LAB();
      var ctx = (br && br.context && br.context()) || (L && L.ac && L.ac());
      if (!ctx) return;
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      var bs = 60 / tempo();
      var dest = null;
      try { var ch = br && br.ensureChain && br.ensureChain(S.row.tr); dest = (ch && ch.input) || (br && br.masterIn && br.masterIn()) || ctx.destination; } catch (e) { dest = ctx.destination; }
      var t0 = ctx.currentTime + 0.06;
      var notes = S.notes.slice();
      var run = function () {
        if (br && br.withVoice) br.withVoice(ctx, dest, function () { sched(br, t0, bs, notes); });
        else sched(br, t0, bs, notes);
      };
      run();
      S.playing = true;
      var ph = $('smePh'); ph.style.display = 'block';
      var perf0 = performance.now() + 60, durMs = c.durationBeats * bs * 1000;
      if (S.playTimer) clearInterval(S.playTimer);
      S.playTimer = setInterval(function () {
        var el = (performance.now() - perf0) / 1000 / bs;
        if (el >= c.durationBeats) { stopClip(); return; }
        ph.style.left = xOf(Math.max(0, el)).toFixed(2) + 'px';
      }, 40);
      updateToolbar();
    } catch (e) {}
  }
  function sched(br, t0, bs, notes) {
    if (!br) return;
    notes.forEach(function (n) {
      var when = t0 + n.beat * bs;
      if (S.drums) { if (n.row === 'cymbal') br.playTone('Cymbals', 72, when, 1, bs / 4, 0.9); else br.playDrum(n.row || 'kick', when, 0.9); }
      else br.playTone((S.row.tr && S.row.tr.inst) || 'Grand Piano', n.midi, when, Math.max(0.5, n.len * 4), bs / 4, 0.9);
    });
  }
  function stopClip() {
    S.playing = false;
    if (S.playTimer) { clearInterval(S.playTimer); S.playTimer = null; }
    var ph = $('smePh'); if (ph) ph.style.display = 'none';
    try { var a = AG(); if (a && a.stopPlayback && a.getState && a.getState().playing) a.stopPlayback(); } catch (e) {}
    if (root) updateToolbar();
  }

  /* ------------------------------ open / close ------------------------------ */
  function resolveTarget(rowK, clipId) {
    var a = AG(); if (!a) return null;
    var r = rowK ? findRow(rowK) : null;
    if (r && clipId) {
      var list = clipsOf(r);
      for (var i = 0; i < list.length; i++) if (list[i].id === clipId && list[i].kind !== 'audio') return { row: r, clip: list[i] };
    }
    var sel = null;
    try { sel = a.getSelectedClip && a.getSelectedClip(); } catch (e) {}
    if (sel && sel.clip && sel.clip.kind !== 'audio' && sel.row && sel.row.kind !== 'audio') return sel;
    var sr = null;
    try { sr = a.getSelectedRow && a.getSelectedRow(); } catch (e) {}
    if (sr && sr.kind !== 'audio') {
      var cs = clipsOf(sr).filter(function (c) { return c.kind !== 'audio'; });
      if (cs.length) return { row: sr, clip: cs[0] };
      var nc = a.createClip(sr, 0, (meter().beatsPerBar || 4), []);
      if (nc) return { row: sr, clip: nc };
    }
    var rs = rows();
    for (var j = 0; j < rs.length; j++) {
      if (rs[j].kind === 'audio') continue;
      var cl = clipsOf(rs[j]);
      if (cl.length) return { row: rs[j], clip: cl[0] };
    }
    return null;
  }

  function open(rowK, clipId, opener) {
    var tg = resolveTarget(rowK, clipId);
    var sd = SD();
    if (!tg) { try { sd && sd.toast && sd.toast('Select a MIDI layer first, then open the MIDI Editor.'); } catch (e) {} return false; }
    build();
    try { var m = document.getElementById('spkClipMenu'); if (m) m.remove(); } catch (e) {}
    try { if (sd && sd.closeTools) sd.closeTools(); } catch (e) {}
    S.row = tg.row; S.rowKey = rowKey(tg.row); S.clipId = tg.clip.id;
    S.drums = !!(tg.row.tr && tg.row.tr.role === 'drums');
    try { AG().selectLayer(S.rowKey, { keepClip: true, silent: true }); } catch (e) {}
    try { AG(); } catch (e) {}
    loadNotes(tg.clip);
    clearSel();
    S.undo.length = 0; S.redo.length = 0;
    S.mode = 'draw'; S.multi = false; S.pan = false; S.pinch = null; S.pointers = {}; S.vzoom = 1;
    S.pxb = isMobileLayout() ? 64 : 84;
    setupLanes();
    S.open = true;
    S.opener = opener || null;
    root.hidden = false;
    watchHidden();
    document.documentElement.classList.add('sme-lock');
    render();
    /* scroll so notes are in view */
    var sc = $('smeScroll');
    var lo = Infinity;
    S.notes.forEach(function (n) { lo = Math.min(lo, laneIndexOfNote(n)); });
    if (!isFinite(lo)) lo = S.drums ? 0 : (S.top - 72);
    var hiL = -Infinity; S.notes.forEach(function (n) { hiL = Math.max(hiL, laneIndexOfNote(n)); });
    var mid = isFinite(hiL) ? (lo + hiL) / 2 : lo;
    sc.scrollTop = Math.max(0, mid * S.rowh - sc.clientHeight / 2 + 26);
    var fb = Infinity; S.notes.forEach(function (n) { fb = Math.min(fb, n.beat); });
    sc.scrollLeft = isFinite(fb) ? Math.max(0, fb * S.pxb - 8) : 0;
    try { root.focus({ preventScroll: true }); } catch (e) {}
    return true;
  }
  /* The window's ✕ Close (closable-windows layer) hides #smeRoot directly: keep editor state in sync */
  var hiddenWatch = null;
  function watchHidden() {
    if (hiddenWatch || !root || typeof MutationObserver === 'undefined') return;
    hiddenWatch = new MutationObserver(function () { if (S.open && root.hidden) close(); });
    hiddenWatch.observe(root, { attributes: true, attributeFilter: ['hidden'] });
  }
  function close() {
    if (!S.open) return;
    stopClip();
    S.open = false;
    root.hidden = true;
    document.documentElement.classList.remove('sme-lock');
    var sd = SD();
    try { if (sd && sd.renderArrange) sd.renderArrange(); } catch (e) {}
  }

  function wire() {
    $('smeBack').addEventListener('click', close);
    $('smeDone').addEventListener('click', close);
    $('smePlay').addEventListener('click', function () { if (S.playing) stopClip(); else playClip(); });
    $('smeStop').addEventListener('click', stopClip);
    $('smeModeSelect').addEventListener('click', function () { S.mode = 'select'; S.pan = false; updateToolbar(); updateReadout(); });
    $('smeModeDraw').addEventListener('click', function () { S.mode = 'draw'; S.pan = false; updateToolbar(); updateReadout(); });
    $('smePan').addEventListener('click', function () { setPan(!S.pan); });
    $('smeShorter').addEventListener('click', function () { nudgeLen(-1); });
    $('smeLonger').addEventListener('click', function () { nudgeLen(1); });
    Array.prototype.forEach.call(root.querySelectorAll('.sme-presets button'), function (b) {
      b.addEventListener('click', function () { applyPreset(b.getAttribute('data-len')); });
    });
    $('smeVZoomOut').addEventListener('click', function () { vzoom(-1); });
    $('smeVZoomIn').addEventListener('click', function () { vzoom(1); });
    $('smeMulti').addEventListener('click', function () { S.multi = !S.multi; if (S.multi) S.mode = 'select'; updateToolbar(); updateReadout(); });
    $('smeSnap').addEventListener('change', function () { S.snap = this.value; render(); });
    $('smeSelAll').addEventListener('click', selectAll);
    $('smeDup').addEventListener('click', duplicateSel);
    $('smeDel').addEventListener('click', deleteSel);
    $('smeUndo').addEventListener('click', undo);
    $('smeRedo').addEventListener('click', redo);
    $('smeZoomOut').addEventListener('click', function () { S.pxb = Math.max(24, Math.round(S.pxb / 1.3)); render(); });
    $('smeZoomIn').addEventListener('click', function () { S.pxb = Math.min(320, Math.round(S.pxb * 1.3)); render(); });
    var grid = $('smeGrid');
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('touchstart', function (e) {
      if (!S.open) return;
      var t = e.target;
      if (t && t.closest && (t.closest('.sme-grid') || t.closest('.sme-keys'))) unlockAudio();
    }, { passive: true, capture: true });
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', function (e) { delete S.pointers[e.pointerId]; if (S.pinch && Object.keys(S.pointers).length < 2) S.pinch = null; onUp(e); });
    window.addEventListener('pointercancel', function (e) { delete S.pointers[e.pointerId]; if (S.drag) { var d = S.drag; S.drag = null; hideTip(); if (d.before) { S.notes = cloneNotes(d.before.notes); S.sel = Object.assign({}, d.before.sel); } var m = $('smeMarq'); if (m && m.parentNode) m.parentNode.removeChild(m); renderNotes(); updateToolbar(); } });
    /* Two-finger pan: move around the piano roll without editing notes */
    var scroller = $('smeScroll');
    scroller.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return;
      S.pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(S.pointers);
      if (ids.length === 2) {
        if (S.drag) {
          var d = S.drag; S.drag = null; hideTip();
          if (d.before) { S.notes = cloneNotes(d.before.notes); S.sel = Object.assign({}, d.before.sel); }
          var m = $('smeMarq'); if (m && m.parentNode) m.parentNode.removeChild(m);
          renderNotes();
        }
        var a = S.pointers[ids[0]], b = S.pointers[ids[1]];
        S.pinch = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, sl: scroller.scrollLeft, st: scroller.scrollTop };
      }
    }, true);
    window.addEventListener('pointermove', function (e) {
      if (!S.pointers[e.pointerId]) return;
      S.pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (!S.pinch) return;
      var ids = Object.keys(S.pointers); if (ids.length < 2) return;
      var a = S.pointers[ids[0]], b = S.pointers[ids[1]];
      scroller.scrollLeft = S.pinch.sl - ((a.x + b.x) / 2 - S.pinch.x);
      scroller.scrollTop = S.pinch.st - ((a.y + b.y) / 2 - S.pinch.y);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    root.setAttribute('tabindex', '-1');
    window.addEventListener('keydown', function (e) {
      if (!S.open) return;
      var k = e.key, mod = e.metaKey || e.ctrlKey;
      var handled = true;
      if (mod && k.toLowerCase() === 'z') { if (e.shiftKey) redo(); else undo(); }
      else if (mod && k.toLowerCase() === 'y') redo();
      else if (mod && k.toLowerCase() === 'a') selectAll();
      else if (mod && k.toLowerCase() === 'd') duplicateSel();
      else if (k === 'Delete' || k === 'Backspace') deleteSel();
      else if (k === 'Escape') close();
      else if (k === ' ' && !(e.target && /^(BUTTON|SELECT)$/.test(e.target.tagName))) { if (S.playing) stopClip(); else playClip(); }
      else handled = false;
      if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    window.addEventListener('resize', function () { if (S.open) render(); });
  }

  /* ------------------------------ Arranger entry points ------------------------------ */
  var lastTap = null, lastOpenAt = 0;
  function clipFromEvent(e) {
    var c = e.target && e.target.closest ? e.target.closest('.clip') : null;
    if (!c || c.classList.contains('ghost')) return null;
    if (!c.classList.contains('midi-clip')) return null;
    return c;
  }
  function openFromClipEl(c) {
    var now = Date.now(); if (now - lastOpenAt < 500) return true; lastOpenAt = now;
    /* HB-85: double-click / double-tap a clip opens the floating clip options bar
       (Edit MIDI | Duplicate | Loop | Delete). Edit MIDI on that bar opens this editor. */
    var TL = window.sparkArrangerTimelineV1;
    if (TL && typeof TL.openOptionsForClipEl === 'function') {
      try { if (TL.openOptionsForClipEl(c)) return true; } catch (e) {}
    }
    var rk = c.getAttribute('data-row'), cid = c.getAttribute('data-clip-id');
    return open(rk, cid, c);
  }
  function hookEntries() {
    window.addEventListener('dblclick', function (e) {
      var c = clipFromEvent(e); if (!c) return;
      e.preventDefault(); e.stopImmediatePropagation();
      openFromClipEl(c);
    }, true);
    /* Touch double-tap (iPhone): detect on pointerdown so the legacy clip menu never opens */
    window.addEventListener('pointerdown', function (e) {
      var c = clipFromEvent(e);
      if (!c) { if (!(e.target && e.target.closest && e.target.closest('#spkClipMenu'))) lastTap = null; return; }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var key = c.getAttribute('data-row') + '|' + c.getAttribute('data-clip-id');
      var t = Date.now();
      if (lastTap && lastTap.key === key && t - lastTap.t < 420 && Math.abs(e.clientX - lastTap.x) < 30 && Math.abs(e.clientY - lastTap.y) < 30) {
        lastTap = null;
        e.preventDefault(); e.stopImmediatePropagation();
        var live = document.querySelector('.clip.midi-clip[data-row="' + key.split('|')[0] + '"][data-clip-id="' + key.split('|')[1] + '"]') || c;
        openFromClipEl(live);
        return;
      }
      lastTap = { key: key, t: t, x: e.clientX, y: e.clientY };
    }, true);
    /* MIDI Editor buttons -> full-screen editor for the selected layer & clip */
    window.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#stEdit, #sp167EditorItem, #sdTools [data-mv="editor"], #smeOpenArr, #smeOpenArrP') : null;
      if (!b) return;
      e.preventDefault(); e.stopImmediatePropagation();
      open(null, null, b);
    }, true);
    /* legacy clip menu "Edit MIDI" -> full-screen editor */
    window.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#spkClipMenu button') : null;
      if (!b || !/Edit MIDI/i.test(b.textContent || '')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      var m = document.getElementById('spkClipMenu');
      var sel = null; try { sel = AG().getSelectedClip(); } catch (x) {}
      if (m) m.remove();
      if (sel && sel.clip) open(rowKey(sel.row), sel.clip.id, b); else open(null, null, b);
    }, true);
  }

  function mountArrangerButtons() {
    var mk = function (id, parent, before) {
      if (!parent || $(id)) return;
      var b = document.createElement('button');
      b.type = 'button'; b.id = id; b.className = 'sdg-btn';
      b.setAttribute('aria-label', 'Open MIDI Editor for the selected layer and clip');
      b.textContent = '🎹 MIDI Edit';
      if (before) parent.insertBefore(b, before); else parent.appendChild(b);
    };
    var g = $('sdgDeskGroup');
    if (g) mk('smeOpenArr', g, $('sdgSplitClip'));
    var p = $('sdgPhoneBar');
    if (p) mk('smeOpenArrP', p, $('sdgSplitClipP'));
  }

  /* ------------------------------ Mobile: Record opens the instrument ------------------------------ */
  function playerVisible(id) {
    var b = document.body.classList;
    if (id === 'pads') return b.contains('saw-pads');
    if (id === 'guitar') { var gp = $('sgpPanel'); return !!(gp && !gp.hidden && gp.getBoundingClientRect().width > 2); }
    if (id === 'chords') return b.contains('saw-play') && b.contains('saw-chords');
    return b.contains('saw-play') && b.contains('saw-keys');
  }
  function openInstrumentForSelectedLayer() {
    if (!isMobileLayout()) return null;
    var a = AG(); if (!a) return null;
    var r = null;
    try {
      var tk = window.sparkLiveMidiRec && window.sparkLiveMidiRec.targetRowKey && window.sparkLiveMidiRec.targetRowKey();
      r = (tk && findRow(tk)) || (a.getSelectedRow && a.getSelectedRow());
    } catch (e) {}
    if (!r || !r.tr || r.kind === 'audio') return null;
    var mode;
    if (r.tr.role === 'drums') mode = 'pads';
    else {
      var st = a.getState ? a.getState() : {};
      mode = (st.activePlayerMode === 'chords' || st.activePlayerMode === 'guitar') ? st.activePlayerMode : 'keys';
    }
    if (playerVisible(mode)) return mode;
    var btn = document.querySelector('#sawDock [data-saw="' + mode + '"]');
    if (btn) btn.click();
    return mode;
  }
  function hookRecord() {
    window.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#sdRec, #sdRecP, #sp2Nav [data-nav="rec"]') : null;
      if (!b || !isMobileLayout()) return;
      setTimeout(function () {
        try {
          var rec = window.sparkLiveMidiRec;
          if (rec && rec.isActive && rec.isActive()) openInstrumentForSelectedLayer();
        } catch (x) {}
      }, 60);
    }, false);
  }

  function boot() {
    injectStyles();
    hookEntries();
    hookRecord();
    mountArrangerButtons();
    var tries = 0;
    var t = setInterval(function () { tries++; mountArrangerButtons(); if (($('smeOpenArr') && $('smeOpenArrP')) || tries > 60) clearInterval(t); }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.sparkProMidiEditorV1 = {
    version: '1.1.0',
    open: open,
    close: close,
    isOpen: function () { return S.open; },
    undo: undo, redo: redo, selectAll: selectAll, deleteSelected: deleteSel, duplicateSelected: duplicateSel,
    setMode: function (m) { S.mode = m === 'draw' ? 'draw' : 'select'; updateToolbar(); },
    setPan: setPan, nudgeLength: nudgeLen, applyPreset: applyPreset,
    setSnap: function (s) { S.snap = s; var el = $('smeSnap'); if (el) el.value = s; render(); },
    getState: function () {
      var c = clip();
      return {
        auditions: S.auditions || 0, lastAudition: S.lastAudition || null,
        open: S.open, rowKey: S.rowKey, clipId: S.clipId, drums: S.drums, mode: S.mode, multi: S.multi, snap: S.snap, pan: S.pan, defLen: S.defLen, vzoom: S.vzoom,
        pxPerBeat: S.pxb, rowH: S.rowh, top: S.top, keysW: keysW(),
        notes: S.notes.map(function (n) { return { id: n.id, beat: n.beat, len: n.len, midi: n.midi, row: n.row, sel: !!S.sel[n.id] }; }),
        selected: selIds(),
        clip: c ? { id: c.id, startBeat: c.startBeat, durationBeats: c.durationBeats, notes: JSON.parse(JSON.stringify(c.notes || [])) } : null,
        playing: S.playing,
        undoDepth: S.undo.length, redoDepth: S.redo.length,
        title: S.open ? ($('smeTitleMain').textContent + ' — ' + $('smeTitleSub').textContent) : ''
      };
    },
    openInstrumentForSelectedLayer: openInstrumentForSelectedLayer
  };
})();
