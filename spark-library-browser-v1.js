/* ============================================================================
   SPARK LIBRARY BROWSER v1.0.0 · Dec 30, 2026 · Spark Design
   - Instrument picker with category chips + search (desktop panel, iPhone full screen)
   - Drum kit chooser on the Drum Pads (compact kit bar -> chooser with categories + search)
   - Sound Kit Library screen: category chips, kit cards (name, size, Preview, Download /
     progress / Downloaded / Retry), New release badge from manifest, My Kits with
     Remove + confirm, kit detail (sheet on iPhone) with collapsible sections,
     loop / chord previews (one at a time), Add to selected layer, drag onto a layer,
     missing-kit prompt on project open (Download / Open anyway).
   Data: built-in voices from #playVoice, drum kits from sparkDrumKitsV1, downloadable
   kits from kits/manifest.json through window.sparkKitLoader (Spark Instruments & Sound).
   Optional window.sparkInstrumentRegistryV1 entries are merged in (see NOTES.md).
   Zero tracking, same-origin requests only. Controls >= 44px. Reduced motion respected.
   ============================================================================ */
(function () {
  'use strict';
  if (window.sparkLibraryBrowserV1) return;

  var NEW_RELEASE_DAYS = 30; /* a kit counts as a new release for 30 days after its release date */
  var state = {
    manifest: null, manifestError: null,
    kitData: {},            /* kitId -> kit.json (installed or fetched for viewing) */
    installed: {},          /* kitId -> true */
    progress: {},           /* kitId -> { ratio, loaded, total } */
    failed: {},             /* kitId -> message */
    pickerCat: 'all', pickerQ: '',
    kitCat: 'all', kitQ: '',
    libTab: 'catalog', libCat: 'all', libQ: '',
    detailKit: null, detailFrom: 'catalog',
    secOpen: {},
    previewId: null, previewTimers: [], previewAudio: [],
    missingQueue: null
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) { if (attrs[k] != null) e.setAttribute(k, attrs[k]); }
    if (text != null) e.textContent = text;
    return e;
  }
  function lab() { return window.galaSparkLab || null; }
  function loader() { return window.sparkKitLoader || null; }
  function kitLib() { return window.sparkKitLibraryV1 || null; }
  function isMobile() {
    var l = document.documentElement.getAttribute('data-sp-layout');
    if (l === 'mobile') return true;
    if (l === 'desktop') return false;
    return window.innerWidth <= 900;
  }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function fmtBytes(n) {
    n = +n || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
    return n + ' B';
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $('slbToast');
    if (!t) { t = el('div', { id: 'slbToast', class: 'slb-toast', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 3200);
  }

  /* ======================= categories ======================= */
  var CATS = [
    { id: 'country', name: 'Country Collection', color: '#FFD968' },
    { id: 'keys', name: 'Keyboards & Pianos', color: '#8DEBFA' },
    { id: 'guitar', name: 'Guitars & Plucked', color: '#F6B26B' },
    { id: 'strings', name: 'Strings & Bowed', color: '#C7A6FF' },
    { id: 'bass', name: 'Bass', color: '#7FE0A8' },
    { id: 'synth', name: 'Synths, Leads & Pads', color: '#22D3EE' },
    { id: 'winds', name: 'Brass & Winds', color: '#FFD968' },
    { id: 'bells', name: 'Bells & Mallets', color: '#F9A8D4' },
    { id: 'drums', name: 'Drums & Percussion', color: '#FF9F7A' }
  ];
  var TYPE_FOR_CAT = { keys: 'keyboard', guitar: 'guitar', drums: 'drum', synth: 'synth', strings: 'strings', bass: 'bass', winds: 'winds', bells: 'bells', country: 'keyboard' };
  function catName(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].name; return id; }
  function catColor(id) { for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i].color; return '#22D3EE'; }
  function classify(name, kind) {
    var IC = window.sparkInstCategoriesV1;
    if (IC && typeof IC.classify === 'function') { try { return IC.classify(name, kind); } catch (e) {} }
    return kind === 'kit' ? 'drums' : 'synth';
  }
  function labelFor(name) { return name === '__sparky' ? 'Sparky — the digital synthesizer' : name; }

  /* ======================= instrument inventory ======================= */
  function kitOfSound(name) {
    var KL = kitLib();
    try { if (KL && KL.getSoundKitRef) return KL.getSoundKitRef(name); } catch (e) {}
    return null;
  }
  function builtinItems() {
    var out = [], seen = {};
    var pv = $('playVoice');
    if (pv) Array.prototype.forEach.call(pv.options, function (o) {
      var n = o.value || o.textContent;
      if (!n || seen['v|' + n]) return;
      seen['v|' + n] = 1;
      out.push({ kind: 'voice', name: n, label: labelFor(n), cat: classify(n, 'voice') });
    });
    var kits = [];
    try { if (window.sparkDrumKitsV1 && window.sparkDrumKitsV1.kits) kits = window.sparkDrumKitsV1.kits(); } catch (e) {}
    if (!kits.length && lab() && lab().drumKits) kits = Object.keys(lab().drumKits);
    kits.forEach(function (n) {
      if (!n || seen['k|' + n]) return;
      seen['k|' + n] = 1;
      out.push({ kind: 'kit', name: n, label: n, cat: 'drums' });
    });
    var COUNTRY = ['Pedal Steel Guitar', 'Telecaster Twang', 'Country Fiddle', '5-String Banjo', 'Country Mandolin', 'Acoustic Dreadnought', 'Honky-Tonk Piano', 'Upright Country Bass'];
    /* Country Collection is a filter over existing instruments; each sound appears only once. */
    out.forEach(function (it) {
      if (it.kind === 'voice' && COUNTRY.indexOf(it.name) >= 0) it.inCountry = true;
    });
    out.forEach(function (it) {
      var ref = kitOfSound(it.name);
      if (ref) { it.kitId = ref.kitId; it.soundId = ref.soundId; }
      it.type = it.kind === 'kit' ? 'drum' : (TYPE_FOR_CAT[it.cat] || 'synth');
      it.available = true;
    });
    /* optional external registry (documented in NOTES.md) */
    var reg = window.sparkInstrumentRegistryV1;
    if (reg && Array.isArray(reg.instruments)) {
      reg.instruments.forEach(function (r) {
        if (!r || !r.name) return;
        var kind = r.kind === 'kit' || r.type === 'drum' ? 'kit' : 'voice';
        if (seen[(kind === 'kit' ? 'k|' : 'v|') + r.name]) return;
        seen[(kind === 'kit' ? 'k|' : 'v|') + r.name] = 1;
        out.push({ kind: kind, name: r.name, label: r.label || r.name, cat: r.category || classify(r.name, kind), type: r.type || 'synth', tags: r.tags || [], kitId: r.kitId, available: true });
      });
    }
    return out;
  }
  /* Optional lightweight summary in the manifest, without fetching the kit itself. */
  function manifestSummary(k) {
    if (!k) return null;
    var src = k.inventory && typeof k.inventory === 'object' ? k.inventory : k;
    var hasI = Array.isArray(src.instruments), hasD = Array.isArray(src.drumKits);
    if (!hasI && !hasD) return null;
    function norm(x) { return typeof x === 'string' ? { name: x } : x; }
    return {
      instruments: (hasI ? src.instruments : []).map(norm).filter(function (x) { return x && x.name; }),
      drumKits: (hasD ? src.drumKits : []).map(norm).filter(function (x) { return x && x.name; })
    };
  }
  /* sounds that belong to downloadable kits that are NOT on this device */
  /* where = picker/chooser: hide collapsed kit groups. Loaded data stays in memory. */
  function pendingKitItems(where) {
    var out = [];
    if (!state.manifest) return out;
    (state.manifest.kits || []).forEach(function (k) {
      if (state.installed[k.id]) return;
      var summary = manifestSummary(k);
      if (where && !summary && !lazyOpen[where + '|' + k.id]) return;
      var kd = state.kitData[k.id] || summary;
      if (!kd) return;
      var insts = Array.isArray(kd.instruments) ? kd.instruments : (kd.sounds || []).filter(function (s) { return s.kind === 'instrument'; });
      insts.forEach(function (s) {
        var cat = s.category && catName(s.category) !== s.category ? s.category : classify(s.name, 'voice');
        out.push({ kind: 'voice', name: s.name, label: s.name, cat: cat, type: s.type || 'synth', kitId: k.id, kitTitle: k.title || k.name, available: false });
      });
      (kd.drumKits || []).forEach(function (d) {
        out.push({ kind: 'kit', name: d.name, label: d.name, cat: 'drums', type: 'drum', kitId: k.id, kitTitle: k.title || k.name, available: false });
      });
    });
    return out;
  }
  function allItems() { return builtinItems().concat(pendingKitItems('picker')); }

  /* ======================= kit manifest ======================= */
  function refreshInstalled() {
    var ld = loader();
    if (!ld || !ld.listInstalled) return Promise.resolve();
    return ld.listInstalled().then(function (list) {
      state.installed = {};
      (list || []).forEach(function (x) { state.installed[x.id] = true; });
    }).catch(function () {});
  }
  function loadManifest(force) {
    var ld = loader();
    if (!ld) { state.manifestError = 'Sound kit loader is not available.'; return Promise.resolve(null); }
    return ld.list({ forceRefresh: !!force }).then(function (m) {
      state.manifest = m; state.manifestError = null;
      return refreshInstalled().then(function () { return m; });
    }).catch(function (err) {
      state.manifestError = (navigator.onLine === false ? 'You appear to be offline. ' : '') + (err && err.message ? err.message : 'Could not load the Sound Kit catalog.');
      return null;
    });
  }
  function manifestKit(id) {
    var ks = (state.manifest && state.manifest.kits) || [];
    for (var i = 0; i < ks.length; i++) if (ks[i].id === id) return ks[i];
    return null;
  }
  var kitRequests = {};
  function fetchKitData(id) {
    if (state.kitData[id]) return Promise.resolve(state.kitData[id]);
    if (kitRequests[id]) return kitRequests[id];
    var ld = loader();
    var entry = manifestKit(id);
    var p;
    if (state.installed[id] && ld && ld.load) {
      p = ld.load(id).then(function (k) { if (k) { state.kitData[id] = k; return k; } return fetchKitRemote(id, entry); });
    } else p = fetchKitRemote(id, entry);
    kitRequests[id] = p.then(function (k) { delete kitRequests[id]; return k; }, function (e) { delete kitRequests[id]; throw e; });
    return kitRequests[id];
  }
  function fetchKitRemote(id, entry) {
    var ld = loader();
    if (!entry || !ld) return Promise.reject(new Error('Kit not found.'));
    var url = ld.getBaseUrl() + '/' + String(entry.path || (id + '/kit.json')).replace(/^\/+/, '');
    /* Transient read for detail/preview: never installs or marks the kit downloaded. */
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('Could not load kit contents (HTTP ' + r.status + ').');
      return r.json();
    }).then(function (k) { state.kitData[id] = k; return k; });
  }
  function releaseDate(kit) {
    if (kit.releaseDate) return kit.releaseDate;
    var rel = (state.manifest && state.manifest.releases) || [];
    for (var i = 0; i < rel.length; i++) if (+rel[i].version === +kit.release && rel[i].date) return rel[i].date;
    return null;
  }
  function isNewRelease(kit) {
    if (kit.newRelease === true) return true;
    if (kit.newRelease === false) return false;
    var d = releaseDate(kit);
    if (!d) return false;
    var t = Date.parse(d.length === 10 ? d + 'T00:00:00' : d);
    if (isNaN(t)) return false;
    var age = (Date.now() - t) / 86400000;
    return age >= -1 && age <= NEW_RELEASE_DAYS;
  }
  function kitBytes(k) { return k.totalBytes || k.sizeBytes || 0; }

  /* progress comes from the kit loader/store, which includes bytes saved before a resumed download */
  function cancelDownload(kitId) {
    var pr = state.progress[kitId];
    if (!pr || !pr.controller) return false;
    pr.controller.abort();
    return true;
  }

  function downloadKit(kitId, opts) {
    var KL = kitLib();
    if (state.progress[kitId]) return Promise.resolve(false);
    opts = opts || {};
    delete state.failed[kitId];
    var controller = window.AbortController ? new AbortController() : null;
    var pr = { loaded: 0, total: 0, ratio: 0, controller: controller };
    if (controller && opts.signal) {
      if (opts.signal.aborted) controller.abort();
      else opts.signal.addEventListener('abort', function () { controller.abort(); }, { once: true });
    }
    state.progress[kitId] = pr;
    renderAllKitViews();
    function updateProgress(info) {
      if (!info || state.progress[kitId] !== pr || (controller && controller.signal.aborted)) return;
      var loaded = Math.max(0, +info.loaded || 0), total = Math.max(0, +info.total || 0);
      var ratio = typeof info.ratio === 'number' && isFinite(info.ratio) ? info.ratio : (total ? loaded / total : 0);
      pr.loaded = loaded; pr.total = total;
      pr.ratio = Math.max(0, Math.min(0.99, ratio));
      renderProgressOnly(kitId);
    }
    var downloadOpts = {
      onProgress: updateProgress,
      onFileProgress: function (file, info) { if (info) updateProgress(info); },
      signal: controller ? controller.signal : opts.signal
    };
    var p;
    try {
      p = KL && KL.downloadKit ? KL.downloadKit(kitId, updateProgress, downloadOpts) : (loader() ? loader().download(kitId, downloadOpts) : Promise.reject(new Error('Kit loader unavailable.')));
    } catch (e) { p = Promise.reject(e); }
    return Promise.resolve(p).then(function () {
      var ld = loader();
      if (!ld || !ld.listInstalled) return;
      /* Only a stored, explicitly requested download counts as Downloaded. */
      return ld.listInstalled().then(function (list) {
        var stored = (list || []).some(function (x) { return x && String(x.id) === String(kitId); });
        if (!stored) throw new Error('The kit was not saved on this device. Try downloading again.');
      });
    }).then(function () {
      delete state.progress[kitId];
      state.installed[kitId] = true;
      delete state.kitData[kitId];
      return fetchKitData(kitId).catch(function () { return null; });
    }).then(function () {
      var k = manifestKit(kitId);
      toast((k ? (k.title || k.name) : kitId) + ' downloaded');
      renderAllKitViews(); refreshPickerIfOpen(); refreshKitChooserIfOpen();
      return true;
    }).catch(function (err) {
      delete state.progress[kitId];
      var msg = err && err.message ? err.message : 'Download failed.';
      var cancelled = err && (err.name === 'AbortError' || err.code === 'ABORTED');
      if (cancelled) msg = 'Download cancelled. Retry to resume where it stopped.';
      else if (navigator.onLine === false || /Failed to fetch|NetworkError|Load failed|network/i.test(msg)) msg = 'Download failed. Check your connection and try again.';
      state.failed[kitId] = msg;
      renderAllKitViews(); refreshPickerIfOpen(); refreshKitChooserIfOpen();
      return false;
    });
  }

  /* ======================= preview (one at a time) ======================= */
  function stopPreview() {
    state.previewToken = null;
    state.previewTimers.forEach(function (id) { clearTimeout(id); });
    state.previewTimers = [];
    state.previewAudio.forEach(function (n) { try { n.stop(); } catch (e) {} });
    state.previewAudio = [];
    try { if (kitLib() && kitLib().stopPreview) kitLib().stopPreview(); } catch (e) {}
    state.previewId = null;
    updatePreviewButtons();
  }
  function updatePreviewButtons() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-slb-preview]'), function (b) {
      var on = state.previewId === b.getAttribute('data-slb-preview');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var isClip = b.getAttribute('data-slb-preview').indexOf('clip:') === 0;
      b.textContent = on ? '■ Stop' : (isClip ? '▶ Play' : '▶ Preview');
      var row = b.closest('.slb-clip');
      if (row) row.classList.toggle('slb-playing', on);
      if (row) row.classList.toggle('slb-playing', on);
    });
  }
  var PREVIEW_ERROR = 'Preview is unavailable right now because the master audio output is not ready. Please try again.';
  function failPreview(message) {
    stopPreview();
    toast(message || PREVIEW_ERROR);
  }
  function previewToken() {
    var token = {};
    state.previewToken = token;
    return token;
  }
  function previewKit(kitId) {
    var id = 'kit:' + kitId;
    if (state.previewId === id) { stopPreview(); return; }
    stopPreview();
    state.previewId = id;
    var token = previewToken();
    updatePreviewButtons();
    function failed() {
      if (state.previewToken === token) failPreview('Could not play this preview. Please check the audio output and try again.');
    }
    try {
      if (!kitLib() || !kitLib().previewKit) { failed(); return; }
      Promise.resolve(kitLib().previewKit(kitId)).then(function (result) {
        if (result === false) failed();
      }, failed);
    } catch (e) { failed(); return; }
    state.previewTimers.push(setTimeout(function () { if (state.previewId === id) { state.previewId = null; updatePreviewButtons(); } }, 1400));
  }
  window.addEventListener('spark:kit-preview-error', function (e) {
    failPreview(e.detail && e.detail.message);
  });
  function midiHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function previewClip(kitId, clip) {
    var id = 'clip:' + clip.id;
    if (state.previewId === id) { stopPreview(); return; }
    stopPreview();
    state.previewId = id;
    var token = previewToken();
    updatePreviewButtons();
    var L = lab();
    if (state.installed[kitId] && kitLib() && kitLib().previewMidiClip) {
      try {
        var result = kitLib().previewMidiClip(kitId, clip.id);
        if (result === false || result == null) { failPreview('Could not play this preview. Please check the audio output and try again.'); return; }
      } catch (e) { failPreview(); return; }
    } else {
      /* not downloaded: audition with a plain tone so nothing is installed */
      var output;
      var ctx;
      try {
        ctx = L && L.ac && L.ac();
        output = ctx && kitLib() && kitLib().previewOutput ? kitLib().previewOutput(ctx) : null;
      } catch (e) { output = null; }
      if (!output) { failPreview(); return; }
      try {
        var prepared = applyProjectKey(kitId, clip);
        var bpm = prepared.bpm, beat = 60 / bpm, end = 0;
        prepared.notes.forEach(function (n) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          state.previewAudio.push(o);
          var t0 = ctx.currentTime + 0.03 + (n.beat || 0) * beat;
          var dur = Math.max(0.08, (n.durBeats || 0.5) * beat);
          o.type = clip.category === 'drum-loop' ? 'triangle' : 'sawtooth';
          o.frequency.value = clip.category === 'drum-loop' ? (n.midi === 36 ? 60 : 220) : midiHz(n.midi);
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
          o.connect(g); g.connect(output); o.start(t0); o.stop(t0 + dur + 0.05);
          end = Math.max(end, (n.beat || 0) * beat + dur);
        });
        state.previewTimers.push(setTimeout(function () { if (state.previewId === id) { state.previewId = null; updatePreviewButtons(); } }, (end + 0.3) * 1000));
        return;
      } catch (e) { failPreview(); return; }
    }
    var bpm2 = applyProjectKey(kitId, clip).bpm;
    var len = (clip.lengthBeats || 8) * 60 / bpm2;
    state.previewTimers.push(setTimeout(function () { if (state.previewId === id) { state.previewId = null; updatePreviewButtons(); } }, (len + 0.6) * 1000));
  }

  /* ======================= overlay helpers ======================= */
  function overlay(id, label, sheet) {
    var o = $(id);
    if (o) return o;
    o = el('div', { id: id, class: 'slb-overlay' + (sheet ? ' slb-sheet' : ''), hidden: '' });
    var p = el('div', { class: 'slb-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': label });
    o.appendChild(p);
    o.addEventListener('mousedown', function (e) { if (e.target === o) closeOverlay(id); });
    document.body.appendChild(o);
    return o;
  }
  function closeOverlay(id) {
    var o = $(id); if (!o) return;
    o.hidden = true;
    stopPreview();
  }
  function anyOverlayOpen() {
    return ['slbPicker', 'slbKitChooser', 'slbLibrary'].some(function (id) { var o = $(id); return o && !o.hidden; });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var c = $('slbConfirm'); if (c) { c.remove(); e.stopPropagation(); return; }
    ['slbLibrary', 'slbKitChooser', 'slbPicker'].forEach(function (id) { var o = $(id); if (o && !o.hidden) { closeOverlay(id); e.stopPropagation(); } });
  }, true);

  function head(title, sub, onBack) {
    var h = el('div', { class: 'slb-head' });
    if (onBack) {
      var b = el('button', { type: 'button', class: 'slb-btn slb-icon', 'aria-label': 'Back', 'data-slb': 'back' }, '‹');
      b.addEventListener('click', onBack);
      h.appendChild(b);
    }
    var t = el('h2', { class: 'slb-title' }, title);
    if (sub) { var s = el('span', { class: 'slb-sub' }, '  ' + sub); t.appendChild(s); }
    h.appendChild(t);
    return h;
  }
  function closeBtn(id) {
    var b = el('button', { type: 'button', class: 'slb-btn', 'data-slb': 'close', 'aria-label': 'Close' }, '✕ Close');
    b.addEventListener('click', function () { closeOverlay(id); });
    return b;
  }
  function searchBox(placeholder, value, onInput, id) {
    var w = el('div', { class: 'slb-searchwrap' });
    var icon = el('span', { 'aria-hidden': 'true', class: 'slb-search-icon' });
    icon.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M16 16l5 5"/></svg>';
    w.appendChild(icon);
    var i = el('input', { type: 'search', class: 'slb-search', id: id, placeholder: placeholder, 'aria-label': placeholder, autocomplete: 'off' });
    i.value = value || '';
    i.addEventListener('input', function () { onInput(i.value); });
    w.appendChild(i);
    if (value) {
      var c = el('button', { type: 'button', class: 'slb-btn slb-icon', 'aria-label': 'Clear search' }, '✕');
      c.addEventListener('click', function () { i.value = ''; onInput(''); i.focus(); });
      w.appendChild(c);
    }
    return w;
  }
  function chipRow(items, current, onPick, label) {
    var row = el('div', { class: 'slb-chips', role: 'group', 'aria-label': label });
    items.forEach(function (c) {
      var b = el('button', { type: 'button', class: 'slb-chip', 'aria-pressed': c.id === current ? 'true' : 'false', 'data-slb-cat': c.id });
      b.appendChild(el('span', null, c.name));
      if (c.count != null) b.appendChild(el('span', { class: 'slb-n' }, String(c.count)));
      b.addEventListener('click', function () { onPick(c.id); });
      row.appendChild(b);
    });
    return row;
  }

  /* ======================= INSTRUMENT PICKER ======================= */
  function openPicker(opts) {
    opts = opts || {};
    if (opts.category) state.pickerCat = opts.category;
    var o = overlay('slbPicker', 'Instruments');
    o.hidden = false;
    var pre = (state.manifest ? Promise.resolve() : loadManifest());
    renderPicker();
    pre.then(function () { if (!o.hidden) renderPicker(true); });
    var s = $('slbPickerSearch'); if (s && !isMobile()) setTimeout(function () { try { s.focus(); } catch (e) {} }, 30);
  }
  function closePicker() { closeOverlay('slbPicker'); }
  function refreshPickerIfOpen() { var o = $('slbPicker'); if (o && !o.hidden) renderPicker(true); }

  function matchesItem(it, q) {
    if (!q) return true;
    var hay = (it.label + ' ' + it.name + ' ' + catName(it.cat) + ' ' + (it.kitTitle || '') + ' ' + (it.tags || []).join(' ')).toLowerCase();
    return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function renderPicker(keepScroll) {
    var o = $('slbPicker'); if (!o) return;
    var p = o.querySelector('.slb-panel');
    var body0 = p.querySelector('.slb-body'); var scroll = keepScroll && body0 ? body0.scrollTop : 0;
    var active = document.activeElement && document.activeElement.id === 'slbPickerSearch';
    p.innerHTML = '';
    var h = head('Instruments');
    h.appendChild(closeBtn('slbPicker'));
    p.appendChild(h);
    var items = allItems();
    var q = state.pickerQ.trim().toLowerCase();
    var tools = el('div', { class: 'slb-tools' });
    tools.appendChild(searchBox('Search instruments and drum kits', state.pickerQ, function (v) { state.pickerQ = v; renderPicker(); var s = $('slbPickerSearch'); if (s) { s.focus(); try { s.setSelectionRange(s.value.length, s.value.length); } catch (e) {} } }, 'slbPickerSearch'));
    /* New category ids from registered instruments or kits get their own chip. */
    items.forEach(function (it) {
      if (it.cat && !CATS.some(function (c) { return c.id === it.cat; })) {
        var reg = window.sparkInstrumentRegistryV1 || {};
        var def = (reg.categories || []).filter(function (c) { return c && c.id === it.cat; })[0] || {};
        CATS.push({ id: it.cat, name: def.name || it.cat, color: def.color || '#22D3EE' });
      }
    });
    var counts = {};
    items.forEach(function (it) {
      if (!matchesItem(it, q)) return;
      counts[it.cat] = (counts[it.cat] || 0) + 1;
      if (it.inCountry && it.cat !== 'country') counts.country = (counts.country || 0) + 1;
    });
    var chips = [{ id: 'all', name: 'All', count: items.filter(function (it) { return matchesItem(it, q); }).length }]
      .concat(CATS.filter(function (c) { return items.some(function (it) { return inPickerCat(it, c.id); }); }).map(function (c) { return { id: c.id, name: c.name, count: counts[c.id] || 0 }; }));
    tools.appendChild(chipRow(chips, state.pickerCat, function (id) { state.pickerCat = id; renderPicker(); }, 'Instrument categories'));
    p.appendChild(tools);
    var body = el('div', { class: 'slb-body', id: 'slbPickerBody' });
    var shown = items.filter(function (it) { return matchesItem(it, q) && (state.pickerCat === 'all' || inPickerCat(it, state.pickerCat)); });
    if (!shown.length) {
      var em = el('div', { class: 'slb-empty', 'data-slb': 'no-results' });
      em.appendChild(el('b', null, 'No instruments found'));
      em.appendChild(el('div', null, q ? 'Nothing matches “' + state.pickerQ.trim() + '”' + (state.pickerCat !== 'all' ? ' in ' + catName(state.pickerCat) : '') + '.' : 'Nothing in this category yet.'));
      var rb = el('button', { type: 'button', class: 'slb-btn', style: 'margin-top:12px' }, 'Show all instruments');
      rb.addEventListener('click', function () { state.pickerQ = ''; state.pickerCat = 'all'; renderPicker(); });
      em.appendChild(rb);
      body.appendChild(em);
    } else {
      var groups = state.pickerCat === 'all' ? CATS : CATS.filter(function (c) { return c.id === state.pickerCat; });
      var curKit = null; try { curKit = lab() && lab().getDrumKit && lab().getDrumKit(); } catch (e) {}
      groups.forEach(function (c) {
        var list = shown.filter(function (it) { return state.pickerCat === 'all' ? it.cat === c.id : inPickerCat(it, c.id); });
        if (!list.length) return;
        var g = el('section', { class: 'slb-group', 'data-slb-group': c.id });
        var gh = el('div', { class: 'slb-group-head' });
        gh.appendChild(el('span', null, c.name));
        gh.appendChild(el('span', { class: 'slb-n' }, String(list.length)));
        g.appendChild(gh);
        var ul = el('ul', { class: 'slb-list' });
        list.forEach(function (it) { ul.appendChild(instrumentRow(it, c, curKit)); });
        g.appendChild(ul);
        body.appendChild(g);
      });
    }
    var pendingPicker = lazyKitSection('picker');
    if (pendingPicker) body.insertBefore(pendingPicker, body.firstChild);
    p.appendChild(body);
    var foot = el('div', { class: 'slb-foot' });
    foot.appendChild(el('span', null, shown.length + ' of ' + items.length + ' · tap to preview · Add puts it on a new layer'));
    var lk = el('button', { type: 'button', class: 'slb-btn', 'data-slb': 'open-library' }, 'Sound Kits');
    lk.addEventListener('click', function () { closePicker(); openLibrary(); });
    foot.appendChild(lk);
    p.appendChild(foot);
    body.scrollTop = scroll;
    if (active) { var s2 = $('slbPickerSearch'); if (s2) s2.focus(); }
  }
  function inPickerCat(it, cat) { return it.cat === cat || (cat === 'country' && !!it.inCountry); }

  /* Undownloaded kits without a manifest summary: one collapsed row per kit, loaded only on expand. */
  var lazyOpen = {}, lazyError = {};
  function lazyKits() {
    if (!state.manifest) return [];
    return (state.manifest.kits || []).filter(function (k) { return !state.installed[k.id] && !manifestSummary(k); });
  }
  function lazyKitSection(where) {
    var kits = lazyKits();
    if (!kits.length) return null;
    var q = (where === 'picker' ? state.pickerQ : state.kitQ).trim().toLowerCase();
    if (where === 'chooser' && state.kitCat !== 'all' && state.kitCat !== 'download') return null;
    if (where === 'picker' && state.pickerCat === 'country') return null;
    /* Loaded and expanded kits are rendered as normal rows above; keep their toggle so they can collapse. */
    var visible = kits.filter(function (k) {
      if (!q) return true;
      var hay = ((k.title || k.name || '') + ' ' + (k.category || '') + ' ' + (k.tags || []).join(' ') + ' ' + (k.description || '')).toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; }) || !state.kitData[k.id] || !!lazyOpen[where + '|' + k.id];
    });
    if (!visible.length) return null;
    var sec = el('div', { class: 'slb-lazy', 'data-slb': 'lazy-kits' });
    var outerKey = where + '|*';
    var openOuter = lazyOpen[outerKey];
    if (openOuter == null) {
      var matchesKit = !!q && visible.some(function (k) {
        var hay = ((k.title || k.name || '') + ' ' + (k.tags || []).join(' ')).toLowerCase();
        return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
      });
      openOuter = matchesKit || (where === 'chooser' && state.kitCat === 'download');
    }
    if (visible.some(function (k) { return lazyOpen[where + '|' + k.id]; })) openOuter = true;
    var outer = el('button', { type: 'button', class: 'slb-sec-head slb-lazy-toggle', 'data-slb': 'lazy-toggle', 'aria-expanded': openOuter ? 'true' : 'false' });
    outer.appendChild(el('span', null, 'Sound Kits not downloaded'));
    outer.appendChild(el('span', { class: 'slb-n' }, String(visible.length)));
    outer.appendChild(el('span', { class: 'slb-chev', 'aria-hidden': 'true' }, '▼'));
    sec.appendChild(outer);
    function rerender() { if (where === 'picker') renderPicker(true); else renderKitChooser(true); }
    outer.addEventListener('click', function () {
      lazyOpen[outerKey] = !openOuter;
      if (openOuter) visible.forEach(function (k) { lazyOpen[where + '|' + k.id] = false; });
      rerender();
    });
    if (!openOuter) return sec;
    visible.forEach(function (k) {
      var key = where + '|' + k.id;
      var isOpen = !!lazyOpen[key];
      var line = el('div', { class: 'slb-lazy-line' });
      var title = k.title || k.name || k.id;
      var b = el('button', { type: 'button', class: 'slb-row slb-lazy-kit', 'data-slb-lazy-kit': k.id, 'aria-expanded': isOpen ? 'true' : 'false', 'aria-label': (isOpen ? 'Hide ' : 'Show ') + title + (where === 'chooser' ? ' drum kits' : ' instruments') });
      b.appendChild(el('span', { class: 'slb-name' }, title));
      var c = k.counts || {};
      var count = where === 'chooser' ? c.drumKits : ((+c.instruments || 0) + (+c.drumKits || 0));
      if (kitCounts(c, where)) b.appendChild(el('span', { class: 'slb-tag' }, String(count) + (where === 'chooser' ? ' drum kits' : ' sounds')));
      b.appendChild(el('span', { class: 'slb-chev', 'aria-hidden': 'true' }, isOpen ? '▼' : '›'));
      line.appendChild(b);
      line.appendChild(downloadControl(k.id, where));
      sec.appendChild(line);
      b.addEventListener('click', function () {
        lazyOpen[key] = !isOpen;
        delete lazyError[key];
        rerender();
        if (!isOpen && !state.kitData[k.id]) {
          fetchKitData(k.id).then(function () { rerender(); }).catch(function (e) {
            lazyError[key] = (navigator.onLine === false ? 'You appear to be offline. ' : '') + (e && e.message ? e.message : 'Could not load kit contents.');
            rerender();
          });
        }
      });
      if (isOpen) {
        var msg = null;
        if (lazyError[key]) msg = lazyError[key];
        else if (!state.kitData[k.id]) msg = 'Loading kit contents…';
        else if (where === 'picker') {
          var n = pendingKitItems().filter(function (it) { return it.kitId === k.id && matchesItem(it, q) && (state.pickerCat === 'all' || inPickerCat(it, state.pickerCat)); }).length;
          msg = n ? n + (n === 1 ? ' sound is' : ' sounds are') + ' shown in the categories below.' : 'No sounds in this kit match this view.';
        } else {
          var nd = pendingKitItems().filter(function (it) { return it.kind === 'kit' && it.kitId === k.id; }).length;
          msg = nd ? nd + ' drum kits are shown in the list below.' : 'This kit has no drum kits.';
        }
        sec.appendChild(el('div', { class: 'slb-status', role: 'status' }, msg));
      }
    });
    return sec;
  }
  function kitCounts(c, where) { return where === 'chooser' ? c.drumKits != null : (c.instruments != null || c.drumKits != null); }

  function instrumentRow(it, c, curKit) {
    var li = el('li', { class: 'slb-item' + (it.available ? '' : ' slb-notdl') });
    var b = el('button', { type: 'button', class: 'slb-row', 'data-slb-kind': it.kind, 'data-slb-name': it.name });
    b.style.setProperty('--slb-c', c.color);
    b.appendChild(el('span', { class: 'slb-dot', 'aria-hidden': 'true' }));
    b.appendChild(el('span', { class: 'slb-name' }, it.label));
    if (it.kitId) b.appendChild(el('span', { class: 'slb-tag' }, it.kitTitle || (manifestKit(it.kitId) || {}).title || 'Kit'));
    if (it.kind === 'kit' && it.available && curKit === it.name) b.setAttribute('aria-current', 'true');
    li.appendChild(b);
    if (it.available) {
      b.addEventListener('click', function () {
        try { window.sparkInstCategoriesV1.preview(it.kind, it.name); } catch (e) {}
        Array.prototype.forEach.call(document.querySelectorAll('#slbPicker .slb-row.slb-previewed'), function (x) { x.classList.remove('slb-previewed'); });
        b.classList.add('slb-previewed');
      });
      var add = el('button', { type: 'button', class: 'slb-btn slb-btn-gold slb-add', 'data-slb-add': it.name, 'data-slb-kind': it.kind, 'aria-label': 'Add ' + it.label + ' as a new layer' }, '+ Add');
      add.addEventListener('click', function () { addInstrument(it.kind, it.name); });
      li.appendChild(add);
    } else {
      b.addEventListener('click', function () { openLibrary({ detail: it.kitId }); });
      var dl = downloadControl(it.kitId, 'picker');
      li.appendChild(dl);
    }
    return li;
  }
  function addInstrument(kind, name) {
    closePicker();
    try {
      if (isMobile()) { var SD = window.galaSparkDeepSpace; if (SD && SD.setPhoneView && SD.app && SD.app.getAttribute('data-pv') !== 'arr') SD.setPhoneView('arr'); }
    } catch (e) {}
    try { if (window.sparkMobileInstrumentsV1 && isMobile()) { /* keep mobile flow: close its window if open */ var w = $('smiWin'); if (w) w.hidden = true; } } catch (e) {}
    try { window.sparkInstCategoriesV1.addTrack(kind, name); } catch (e) { toast('Could not add ' + name); }
  }

  /* download control shared by picker, kit chooser and library */
  function downloadControl(kitId, where) {
    var wrap = el('span', { class: 'slb-dlwrap', style: 'display:inline-flex;align-items:center;gap:6px' });
    var pr = state.progress[kitId];
    if (pr) {
      var pg = progressEl(kitId);
      wrap.appendChild(pg);
      if (pr.controller) {
        var cancelDl = el('button', { type: 'button', class: 'slb-btn', 'data-slb-cancel-download': kitId, 'aria-label': 'Cancel download of ' + ((manifestKit(kitId) || {}).title || kitId) }, 'Cancel');
        cancelDl.addEventListener('click', function (e) { e.stopPropagation(); cancelDownload(kitId); cancelDl.disabled = true; });
        wrap.style.flexWrap = 'wrap';
        wrap.appendChild(cancelDl);
      }
      return wrap;
    }
    if (state.installed[kitId]) {
      wrap.appendChild(el('span', { class: 'slb-state', 'data-slb-state': 'downloaded' }, '✓ Downloaded'));
      return wrap;
    }
    var failed = state.failed[kitId];
    var b = el('button', { type: 'button', class: 'slb-btn ' + (where === 'card' ? 'slb-btn-gold' : ''), 'data-slb-download': kitId, 'aria-label': (failed ? 'Retry download of ' : 'Download ') + ((manifestKit(kitId) || {}).title || kitId) }, failed ? 'Retry' : (where === 'card' ? 'Download' : '↓ Download'));
    b.addEventListener('click', function (e) { e.stopPropagation(); downloadKit(kitId); });
    wrap.appendChild(b);
    return wrap;
  }
  function progressEl(kitId) {
    var pr = state.progress[kitId] || { ratio: 0 };
    var pg = el('div', { class: 'slb-progress', role: 'progressbar', 'aria-label': 'Downloading', 'aria-valuemin': '0', 'aria-valuemax': '100', 'data-slb-progress': kitId, 'data-slb-state': 'downloading' });
    var track = el('div', { class: 'slb-progress-track' });
    var fill = el('div', { class: 'slb-progress-fill' + (pr.ratio == null ? ' slb-indet' : '') });
    fill.style.width = Math.round((pr.ratio || 0) * 100) + '%';
    track.appendChild(fill); pg.appendChild(track);
    pg.appendChild(el('span', { class: 'slb-progress-text' }, pr.ratio == null ? 'Downloading…' : 'Downloading ' + Math.round((pr.ratio || 0) * 100) + '%'));
    if (pr.ratio != null) pg.setAttribute('aria-valuenow', String(Math.round(pr.ratio * 100)));
    return pg;
  }
  function renderProgressOnly(kitId) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-slb-progress="' + kitId + '"]'), function (pg) {
      var pr = state.progress[kitId]; if (!pr) return;
      var fill = pg.querySelector('.slb-progress-fill');
      if (fill && pr.ratio != null) fill.style.width = Math.round(pr.ratio * 100) + '%';
      if (pr.ratio != null) pg.setAttribute('aria-valuenow', String(Math.round(pr.ratio * 100)));
      var tx = pg.querySelector('.slb-progress-text');
      if (tx && pr.ratio != null) tx.textContent = 'Downloading ' + Math.round(pr.ratio * 100) + '%';
    });
  }

  /* entry points: mobile Instruments button + window, desktop Sounds browser header */
  function hookPickerEntries() {
    document.addEventListener('click', function (e) {
      var t = e.target; if (!t || !t.closest) return;
      var b = t.closest('#smiBtn, #smiPlayBtn, .smi-menu-item');
      if (b && isMobile()) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        try { var w = $('smiWin'); if (w) w.hidden = true; } catch (x) {}
        openPicker();
      }
    }, true);
    /* desktop: a compact "Browse" affordance is not added; the Sounds browser search opens the picker */
    var s = $('sdSearch');
    if (s && !s.__slb) {
      s.__slb = true;
      s.addEventListener('focus', function () { if (!isMobile()) openPicker(); });
    }
  }

  /* ======================= DRUM KIT CHOOSER ======================= */
  function currentKit() {
    /* On iPhone the Play surface sync (spark-play-track-sync-v1) resets the global kit to the
       drum track's instrument name after a kit is chosen; the kit the pads actually play is the
       selected drum track's own tr.drumKit (playDrum -> kitForDest). Prefer that when present. */
    try {
      var r = window.sparkArrangerGridV1 && window.sparkArrangerGridV1.getSelectedRow && window.sparkArrangerGridV1.getSelectedRow();
      var tr = r && r.tr;
      if ((!tr || tr.role !== 'drums') && lab() && lab().armTrack) { var a = lab().armTrack(); if (a && a.role === 'drums') tr = a; }
      if (tr && tr.role === 'drums' && tr.drumKit && lab() && lab().drumKits && lab().drumKits[tr.drumKit]) return tr.drumKit;
    } catch (e) {}
    try { return (lab() && lab().getDrumKit && lab().getDrumKit()) || 'Spark Kit'; } catch (e) { return 'Spark Kit'; }
  }
  function drumKitList() {
    var out = [], seen = {};
    var kits = [];
    try { kits = window.sparkDrumKitsV1.kits(); } catch (e) { if (lab() && lab().drumKits) kits = Object.keys(lab().drumKits); }
    kits.forEach(function (n) {
      if (seen[n]) return; seen[n] = 1;
      var cat = 'spark', genre = '';
      try { cat = window.sparkDrumKitsV1.categoryOf(n) || 'spark'; genre = window.sparkDrumKitsV1.genreOf(n) || ''; } catch (e) {}
      var ref = kitOfSound(n);
      out.push({ name: n, cat: cat, genre: genre, kitId: ref && ref.kitId, available: true });
    });
    pendingKitItems('chooser').forEach(function (it) {
      if (it.kind !== 'kit' || seen[it.name]) return; seen[it.name] = 1;
      out.push({ name: it.name, cat: 'download', genre: it.kitTitle, kitId: it.kitId, kitTitle: it.kitTitle, available: false });
    });
    return out;
  }
  function drumCats() {
    var c = [];
    try { c = window.sparkDrumKitsV1.categories(); } catch (e) {}
    return c;
  }
  function catLabel(id) {
    if (id === 'download') return 'In Sound Kits';
    var cs = drumCats();
    for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i].label;
    return id;
  }
  function ensureKitBars() {
    ['sdPads', 'sdPadsV'].forEach(function (hid) {
      var host = $(hid); if (!host) return;
      var old = host.querySelector(':scope > .sdk-picker');
      if (old) old.classList.add('slb-replaced');
      var bar = host.querySelector(':scope > .slb-kitbar');
      if (!bar) {
        bar = el('div', { class: 'slb-kitbar', role: 'group', 'aria-label': 'Drum kit', 'data-slb-for': hid });
        var prev = el('button', { type: 'button', class: 'slb-btn slb-kitstep', 'aria-label': 'Previous drum kit', 'data-slb': 'kit-prev' }, '◀');
        var next = el('button', { type: 'button', class: 'slb-btn slb-kitstep', 'aria-label': 'Next drum kit', 'data-slb': 'kit-next' }, '▶');
        var main = el('button', { type: 'button', class: 'slb-kitbtn', 'aria-haspopup': 'dialog', 'data-slb': 'kit-open', 'aria-label': 'Choose drum kit' });
        main.appendChild(el('span', { 'aria-hidden': 'true' }, '🥁'));
        var tx = el('span', { class: 'slb-kitname' });
        tx.appendChild(el('b', { class: 'slb-kitcur' }, ''));
        tx.appendChild(el('small', { class: 'slb-kitmeta' }, ''));
        main.appendChild(tx);
        main.appendChild(el('span', { class: 'slb-caret', 'aria-hidden': 'true' }, '▼'));
        bar.appendChild(prev); bar.appendChild(main); bar.appendChild(next);
        prev.addEventListener('click', function () { stepKit(-1); });
        next.addEventListener('click', function () { stepKit(1); });
        main.addEventListener('click', function () { openKitChooser(); });
        if (old && old.nextSibling) host.insertBefore(bar, old.nextSibling); else if (old) host.appendChild(bar); else host.insertBefore(bar, host.firstChild);
      }
      var cur = currentKit();
      var all = drumKitList().filter(function (k) { return k.available; });
      setText(bar.querySelector('.slb-kitcur'), cur);
      setText(bar.querySelector('.slb-kitmeta'), catLabel((all.filter(function (k) { return k.name === cur; })[0] || {}).cat || '') + ' · ' + all.length + ' kits');
      var header = $(hid === 'sdPadsV' ? 'sdPadsVKit' : 'sdPadsKit');
      if (header) setText(header, 'Pads · ' + cur);
    });
  }
  function setText(e, text) { if (e && e.textContent !== text) e.textContent = text; }
  function stepKit(dir) {
    var list = drumKitList().filter(function (k) { return k.available; }).map(function (k) { return k.name; });
    if (!list.length) return;
    var i = list.indexOf(currentKit());
    var n = list[(i + dir + list.length) % list.length];
    chooseKit(n);
  }
  function chooseKit(name) {
    try { window.sparkDrumKitsV1.select(name); } catch (e) { try { lab().setDrumKit(name); lab().perfDrum('kick'); } catch (x) {} }
    ensureKitBars();
  }
  function openKitChooser() {
    var o = overlay('slbKitChooser', 'Drum kits', true);
    o.hidden = false;
    var pre = (state.manifest ? Promise.resolve() : loadManifest());
    renderKitChooser();
    pre.then(function () { if (!o.hidden) renderKitChooser(true); });
  }
  function refreshKitChooserIfOpen() { var o = $('slbKitChooser'); if (o && !o.hidden) renderKitChooser(true); }
  function renderKitChooser(keepScroll) {
    var o = $('slbKitChooser'); if (!o) return;
    var p = o.querySelector('.slb-panel');
    var b0 = p.querySelector('.slb-body'); var scroll = keepScroll && b0 ? b0.scrollTop : 0;
    var active = document.activeElement && document.activeElement.id === 'slbKitSearch';
    p.innerHTML = '';
    var all = drumKitList();
    var q = state.kitQ.trim().toLowerCase();
    function m(k) { return !q || (k.name + ' ' + (k.genre || '') + ' ' + catLabel(k.cat)).toLowerCase().indexOf(q) >= 0; }
    /* One list for the title and All Kits: playable kits plus downloadable kits shown in the chooser. */
    var allMatching = all.filter(m);
    var h = head('Drum Kits', allMatching.length + (allMatching.length === 1 ? ' kit' : ' kits'));
    h.appendChild(closeBtn('slbKitChooser'));
    p.appendChild(h);
    var tools = el('div', { class: 'slb-tools' });
    tools.appendChild(searchBox('Search drum kits', state.kitQ, function (v) { state.kitQ = v; renderKitChooser(); var s = $('slbKitSearch'); if (s) s.focus(); }, 'slbKitSearch'));
    var chips = [{ id: 'all', name: 'All Kits', count: allMatching.length }];
    drumCats().forEach(function (c) { var n = all.filter(function (k) { return k.cat === c.id && m(k); }).length; if (all.some(function (k) { return k.cat === c.id; })) chips.push({ id: c.id, name: c.label, count: n }); });
    if (all.some(function (k) { return !k.available; }) || lazyKits().length) chips.push({ id: 'download', name: 'In Sound Kits', count: all.filter(function (k) { return !k.available && m(k); }).length });
    tools.appendChild(chipRow(chips, state.kitCat, function (id) { state.kitCat = id; renderKitChooser(); }, 'Drum kit categories'));
    p.appendChild(tools);
    var body = el('div', { class: 'slb-body' });
    var shown = all.filter(function (k) { return m(k) && (state.kitCat === 'all' || k.cat === state.kitCat); });
    if (!shown.length) {
      var em = el('div', { class: 'slb-empty', 'data-slb': 'no-results' });
      em.appendChild(el('b', null, 'No drum kits found'));
      em.appendChild(el('div', null, q ? 'Nothing matches “' + state.kitQ.trim() + '”.' : 'Nothing in this category yet.'));
      body.appendChild(em);
    } else {
      var ul = el('ul', { class: 'slb-list' });
      var cur = currentKit();
      shown.forEach(function (k) {
        var li = el('li', { class: 'slb-item' + (k.available ? '' : ' slb-notdl') });
        var b = el('button', { type: 'button', class: 'slb-row', 'data-slb-kit': k.name });
        b.style.setProperty('--slb-c', '#FF9F7A');
        b.appendChild(el('span', { class: 'slb-dot', 'aria-hidden': 'true' }));
        b.appendChild(el('span', { class: 'slb-name' }, k.name));
        if (k.available) { b.appendChild(document.createTextNode(' ')); b.appendChild(el('span', { class: 'slb-meta' }, k.genre || catLabel(k.cat))); }
        else b.appendChild(el('span', { class: 'slb-tag' }, k.kitTitle || 'Sound Kit'));
        li.appendChild(b);
        if (k.available) {
          if (k.name === cur) { b.setAttribute('aria-current', 'true'); b.setAttribute('aria-label', k.name + ', ' + (k.genre || catLabel(k.cat)) + ', current kit'); }
          b.addEventListener('click', function () { chooseKit(k.name); renderKitChooser(true); });
        } else {
          b.addEventListener('click', function () { closeOverlay('slbKitChooser'); openLibrary({ detail: k.kitId }); });
          li.appendChild(downloadControl(k.kitId, 'chooser'));
        }
        ul.appendChild(li);
      });
      body.appendChild(ul);
    }
    var pendingDrums = lazyKitSection('chooser');
    if (pendingDrums) body.insertBefore(pendingDrums, body.firstChild);
    p.appendChild(body);
    body.scrollTop = scroll;
    if (active) { var s2 = $('slbKitSearch'); if (s2) s2.focus(); }
  }

  /* ======================= SOUND KIT LIBRARY ======================= */
  function hideTeamUI() {
    var m = $('sklModal'); if (m && !m.hidden) { m.hidden = true; }
    var mb = $('sklMissingBanner'); if (mb) mb.classList.add('slb-hidden-team');
  }
  function openLibrary(opts) {
    opts = opts || {};
    hideTeamUI();
    var o = overlay('slbLibrary', 'Sound Kit Library', true);
    o.hidden = false;
    state.detailKit = opts.detail || null;
    state.detailFrom = 'catalog';
    if (opts.tab) state.libTab = opts.tab;
    renderLibrary();
    loadManifest().then(function () { return refreshInstalled(); }).then(function () { if (!o.hidden) renderLibrary(true); });
  }
  function renderAllKitViews() {
    var o = $('slbLibrary'); if (o && !o.hidden) renderLibrary(true);
    renderMissing();
  }
  function libraryCategories() {
    var cats = [];
    ((state.manifest && state.manifest.kits) || []).forEach(function (k) { if (k.category && cats.indexOf(k.category) < 0) cats.push(k.category); });
    return cats;
  }
  function renderLibrary(keepScroll) {
    var o = $('slbLibrary'); if (!o) return;
    hideTeamUI();
    var p = o.querySelector('.slb-panel');
    var b0 = p.querySelector('.slb-body'); var scroll = keepScroll && b0 ? b0.scrollTop : 0;
    var active = document.activeElement && document.activeElement.id === 'slbLibSearch';
    var importName = p.querySelector('#sklImportName');
    var importFocus = !!importName && document.activeElement === importName;
    var importCaret = importFocus ? [importName.selectionStart, importName.selectionEnd] : null;
    var previousImport = p.querySelector('.slb-import');
    if (previousImport && kitLib() && kitLib().unmountImport) {
      kitLib().unmountImport(previousImport);
    }
    p.innerHTML = '';
    if (state.detailKit) { renderDetail(p); return; }
    var h = head('Sound Kit Library');
    h.appendChild(closeBtn('slbLibrary'));
    p.appendChild(h);
    var tabs = el('div', { class: 'slb-tabs', role: 'tablist', 'aria-label': 'Sound Kit Library sections' });
    var nInst = Object.keys(state.installed).length;
    [['catalog', 'All Kits'], ['mine', 'My Kits' + (nInst ? ' (' + nInst + ')' : '')], ['import', 'Import Your Own Kit']].forEach(function (t) {
      var b = el('button', { type: 'button', class: 'slb-chip', role: 'tab', 'aria-selected': state.libTab === t[0] ? 'true' : 'false', 'data-slb-tab': t[0] }, t[1]);
      b.addEventListener('click', function () { state.libTab = t[0]; stopPreview(); renderLibrary(); });
      tabs.appendChild(b);
    });
    p.appendChild(tabs);
    var body = el('div', { class: 'slb-body', id: 'slbLibBody' });
    if (state.libTab === 'import' && kitLib() && kitLib().mountImport) {
      var importError = el('div', { class: 'skl-err', role: 'alert', 'data-slb': 'import-error', hidden: '' });
      importError.hidden = true;
      var importHost = el('div', { class: 'slb-import' });
      body.appendChild(importError);
      body.appendChild(importHost);
      p.appendChild(body);
      kitLib().mountImport(importHost);
      if (importFocus) {
        var nextImport = importHost.querySelector('#sklImportName');
        if (nextImport) { nextImport.focus(); try { nextImport.setSelectionRange(importCaret[0], importCaret[1]); } catch (e) {} }
      }
      body.scrollTop = scroll;
      return;
    }
    if (!state.manifest) {
      if (state.manifestError) {
        var er = el('div', { class: 'slb-empty', 'data-slb': 'catalog-error', role: 'alert' });
        er.appendChild(el('b', null, 'Sound Kit catalog unavailable'));
        er.appendChild(el('div', null, state.manifestError));
        var rt = el('button', { type: 'button', class: 'slb-btn slb-btn-gold', style: 'margin-top:12px', 'data-slb': 'catalog-retry' }, 'Retry');
        rt.addEventListener('click', function () { loadManifest(true).then(function () { renderLibrary(); }); });
        er.appendChild(rt);
        body.appendChild(er);
      } else body.appendChild(el('div', { class: 'slb-status' }, 'Loading Sound Kits…'));
      p.appendChild(body);
      return;
    }
    var kits = (state.manifest.kits || []).slice();
    if (state.libTab === 'mine') kits = kits.filter(function (k) { return state.installed[k.id]; });
    var tools = el('div', { class: 'slb-tools', style: 'padding-left:0;padding-right:0' });
    if (state.libTab === 'catalog') {
      tools.appendChild(searchBox('Search sound kits', state.libQ, function (v) { state.libQ = v; renderLibrary(); var s = $('slbLibSearch'); if (s) s.focus(); }, 'slbLibSearch'));
      var q = state.libQ.trim().toLowerCase();
      var mq = function (k) { return !q || ((k.title || k.name) + ' ' + k.category + ' ' + (k.tags || []).join(' ') + ' ' + (k.description || '')).toLowerCase().indexOf(q) >= 0; };
      var chips = [{ id: 'all', name: 'All', count: kits.filter(mq).length }].concat(libraryCategories().map(function (c) { return { id: c, name: c, count: kits.filter(function (k) { return k.category === c && mq(k); }).length }; }));
      tools.appendChild(chipRow(chips, state.libCat, function (id) { state.libCat = id; renderLibrary(); }, 'Sound kit categories'));
      kits = kits.filter(function (k) { return mq(k) && (state.libCat === 'all' || k.category === state.libCat); });
    }
    body.appendChild(tools);
    if (!kits.length) {
      var em = el('div', { class: 'slb-empty', 'data-slb': 'no-results' });
      if (state.libTab === 'mine') {
        em.appendChild(el('b', null, 'No kits downloaded yet'));
        em.appendChild(el('div', null, 'Kits you download appear here and stay available offline.'));
        var go = el('button', { type: 'button', class: 'slb-btn slb-btn-gold', style: 'margin-top:12px' }, 'Browse All Kits');
        go.addEventListener('click', function () { state.libTab = 'catalog'; renderLibrary(); });
        em.appendChild(go);
      } else {
        em.appendChild(el('b', null, 'No sound kits found'));
        em.appendChild(el('div', null, 'Try another search or category.'));
      }
      body.appendChild(em);
    } else {
      var grid = el('div', { class: 'slb-grid' });
      kits.forEach(function (k) { grid.appendChild(kitCard(k)); });
      body.appendChild(grid);
    }
    p.appendChild(body);
    body.scrollTop = scroll;
    if (active) { var s2 = $('slbLibSearch'); if (s2) s2.focus(); }
    updatePreviewButtons();
  }
  function kitCard(k) {
    var card = el('article', { class: 'slb-card' + (state.installed[k.id] ? ' slb-installed' : ''), 'data-slb-kit-card': k.id });
    /* The button's accessible name comes from its visible content (WCAG 2.5.3). */
    var main = el('button', { type: 'button', class: 'slb-card-main', 'data-slb-detail': k.id });
    var top = el('div', { class: 'slb-card-top' });
    top.appendChild(el('h3', { class: 'slb-card-title' }, k.title || k.name));
    if (isNewRelease(k)) {
      top.appendChild(document.createTextNode(' '));
      top.appendChild(el('span', { class: 'slb-new', 'data-slb': 'new-release' }, 'New release'));
    }
    main.appendChild(top);
    main.appendChild(document.createTextNode(' '));
    main.appendChild(el('div', { class: 'slb-card-cat' }, (k.category || '') + (k.releaseName ? ' · Release ' + k.release : '')));
    if (k.description) {
      main.appendChild(document.createTextNode(' '));
      main.appendChild(el('p', { class: 'slb-card-desc' }, k.description));
    }
    var c = k.counts || {};
    var midi = (c.midiDrums || 0) + (c.midiBass || 0) + (c.midiMelodies || 0) + (c.midiChords || 0);
    var meta = [];
    if (c.instruments != null) meta.push(c.instruments + ' instruments');
    if (c.drumKits != null) meta.push(c.drumKits + ' drum kits');
    if (midi) meta.push(midi + ' MIDI clips');
    var metaEl = el('div', { class: 'slb-card-meta' }, meta.join(' · ') + ' · ');
    metaEl.appendChild(el('span', { class: 'slb-nowrap', 'data-slb': 'size' }, fmtBytes(kitBytes(k))));
    metaEl.appendChild(document.createTextNode(' '));
    if (k.example) metaEl.appendChild(el('span', { class: 'slb-example' }, 'Example data'));
    main.appendChild(document.createTextNode(' '));
    main.appendChild(metaEl);
    main.addEventListener('click', function () { state.detailFrom = state.libTab; state.detailKit = k.id; stopPreview(); renderLibrary(); });
    card.appendChild(main);
    var act = el('div', { class: 'slb-card-actions' });
    var pv = el('button', { type: 'button', class: 'slb-btn', 'data-slb-preview': 'kit:' + k.id, 'aria-label': 'Preview ' + (k.title || k.name), 'aria-pressed': 'false' }, '▶');
    pv.addEventListener('click', function () { previewKit(k.id); });
    act.appendChild(pv);
    if (state.libTab === 'mine') {
      var rm = el('button', { type: 'button', class: 'slb-btn slb-btn-danger', 'data-slb-remove': k.id }, 'Remove');
      rm.addEventListener('click', function () { confirmRemove(k); });
      act.appendChild(rm);
      act.appendChild(el('span', { class: 'slb-state' }, '✓ On this device'));
    } else {
      act.appendChild(downloadControl(k.id, 'card'));
    }
    card.appendChild(act);
    if (state.failed[k.id] && !state.progress[k.id]) card.appendChild(el('div', { class: 'slb-fail', role: 'alert', 'data-slb': 'download-failed' }, state.failed[k.id]));
    return card;
  }
  function confirmRemove(k) {
    var ov = el('div', { class: 'slb-dialog-overlay', id: 'slbConfirm' });
    var d = el('div', { class: 'slb-dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'slbConfirmTitle' });
    d.appendChild(el('h3', { id: 'slbConfirmTitle' }, 'Remove ' + (k.title || k.name) + '?'));
    d.appendChild(el('p', null, 'This removes the kit (' + fmtBytes(kitBytes(k)) + ') from this device. Songs that use it will ask you to download it again. You can re-download it any time.'));
    var a = el('div', { class: 'slb-dialog-actions' });
    var cancel = el('button', { type: 'button', class: 'slb-btn', 'data-slb': 'remove-cancel' }, 'Cancel');
    var ok = el('button', { type: 'button', class: 'slb-btn slb-btn-danger', 'data-slb': 'remove-confirm' }, 'Remove');
    cancel.addEventListener('click', function () { ov.remove(); });
    ok.addEventListener('click', function () {
      ov.remove();
      stopPreview();
      var KL = kitLib();
      var pr = KL && KL.removeKit ? KL.removeKit(k.id) : loader().remove(k.id);
      pr.then(function () { delete state.installed[k.id]; delete state.kitData[k.id]; toast((k.title || k.name) + ' removed'); return refreshInstalled(); }).then(function () { renderAllKitViews(); refreshPickerIfOpen(); ensureKitBars(); }).catch(function (e) { toast('Could not remove kit'); });
    });
    a.appendChild(cancel); a.appendChild(ok);
    d.appendChild(a); ov.appendChild(d);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    cancel.focus();
  }

  /* ---------- kit detail ---------- */
  function renderDetail(p) {
    var id = state.detailKit;
    var k = manifestKit(id) || { id: id, title: id };
    var h = head(k.title || k.name, '', function () { state.detailKit = null; stopPreview(); renderLibrary(); });
    h.appendChild(closeBtn('slbLibrary'));
    p.appendChild(h);
    var body = el('div', { class: 'slb-body', id: 'slbDetailBody', 'data-slb-detail-for': id });
    var dh = el('div', { class: 'slb-detail-head' });
    var t = el('h3', null, k.title || k.name);
    dh.appendChild(t);
    var line = el('div', { class: 'slb-card-cat' }, (k.category || '') + (k.releaseName ? ' · ' + k.releaseName : '') + ' · ' + fmtBytes(kitBytes(k)) + ' ');
    if (isNewRelease(k)) line.appendChild(el('span', { class: 'slb-new' }, 'New release'));
    if (k.example) line.appendChild(el('span', { class: 'slb-example' }, 'Example data'));
    dh.appendChild(line);
    if (k.description) dh.appendChild(el('p', { class: 'slb-card-desc', style: '-webkit-line-clamp:4' }, k.description));
    var act = el('div', { class: 'slb-detail-actions' });
    var pv = el('button', { type: 'button', class: 'slb-btn', 'data-slb-preview': 'kit:' + id, 'aria-pressed': 'false' }, '▶ Preview');
    pv.addEventListener('click', function () { previewKit(id); });
    act.appendChild(pv);
    if (state.installed[id]) {
      act.appendChild(el('span', { class: 'slb-state', 'data-slb-state': 'downloaded' }, '✓ Downloaded'));
      var rm = el('button', { type: 'button', class: 'slb-btn slb-btn-danger', 'data-slb-remove': id }, 'Remove');
      rm.addEventListener('click', function () { confirmRemove(k); });
      act.appendChild(rm);
    } else act.appendChild(downloadControl(id, 'card'));
    dh.appendChild(act);
    if (state.failed[id] && !state.progress[id]) dh.appendChild(el('div', { class: 'slb-fail', role: 'alert' }, state.failed[id]));
    body.appendChild(dh);
    var kd = state.kitData[id];
    if (!kd) {
      body.appendChild(el('div', { class: 'slb-status' }, 'Loading kit contents…'));
      p.appendChild(body);
      fetchKitData(id).then(function () { if (state.detailKit === id) renderLibrary(true); }).catch(function (e) {
        var s = $('slbDetailBody'); if (s) { var st = s.querySelector('.slb-status'); if (st) st.textContent = (navigator.onLine === false ? 'You appear to be offline. ' : '') + (e.message || 'Could not load kit contents.'); }
      });
      return;
    }
    var insts = Array.isArray(kd.instruments) ? kd.instruments : (kd.sounds || []).filter(function (s) { return s.kind === 'instrument'; });
    var dks = kd.drumKits || [];
    var clips = kd.clips || [];
    var loops = clips.filter(function (c) { return c.category !== 'chords'; });
    var chords = clips.filter(function (c) { return c.category === 'chords'; });
    body.appendChild(section(id, 'instruments', 'Instruments', insts.map(function (s) { return soundRow(id, s.name, s.category, 'voice'); })));
    body.appendChild(section(id, 'drumkits', 'Drum Kits', dks.map(function (d) { return soundRow(id, d.name, d.genre || d.category, 'kit'); })));
    body.appendChild(section(id, 'loops', 'MIDI Loops', loops.map(function (c) { return clipRow(id, c, kd); })));
    body.appendChild(section(id, 'chords', 'Chord Progressions', chords.map(function (c) { return clipRow(id, c, kd); })));
    p.appendChild(body);
    updatePreviewButtons();
  }
  function section(kitId, key, title, rows) {
    var sk = kitId + ':' + key;
    if (state.secOpen[sk] == null) state.secOpen[sk] = key === 'loops' || key === 'instruments';
    var open = !!state.secOpen[sk];
    var s = el('section', { class: 'slb-sec', 'data-slb-sec': key });
    var hd = el('button', { type: 'button', class: 'slb-sec-head', 'aria-expanded': open ? 'true' : 'false' });
    hd.appendChild(el('span', null, title));
    hd.appendChild(el('span', { class: 'slb-n' }, String(rows.length)));
    hd.appendChild(el('span', { class: 'slb-chev', 'aria-hidden': 'true' }, '▼'));
    var bd = el('div', { class: 'slb-sec-body' });
    if (!open) bd.hidden = true;
    rows.forEach(function (r) { bd.appendChild(r); });
    hd.addEventListener('click', function () { state.secOpen[sk] = !state.secOpen[sk]; renderLibrary(true); });
    s.appendChild(hd); s.appendChild(bd);
    return s;
  }
  function soundRow(kitId, name, meta, kind) {
    var r = el('div', { class: 'slb-sound' });
    r.appendChild(el('span', { class: 'slb-dot', 'aria-hidden': 'true' }));
    r.appendChild(el('span', { class: 'slb-name' }, name));
    if (meta) r.appendChild(el('span', { class: 'slb-meta' }, String(meta)));
    if (state.installed[kitId]) {
      var add = el('button', { type: 'button', class: 'slb-btn slb-add', 'data-slb-add': name, 'aria-label': 'Add ' + name + ' as a new layer' }, '+ Add');
      add.addEventListener('click', function () { closeOverlay('slbLibrary'); addInstrument(kind, name); });
      r.appendChild(add);
    } else {
      r.appendChild(el('span', { class: 'slb-meta' }, 'Not downloaded'));
    }
    return r;
  }
  var CAT_LABEL = { 'drum-loop': 'Drum loop', bass: 'Bass loop', melody: 'Melody loop', chords: 'Chords' };
  function clipRow(kitId, c, kd) {
    var r = el('div', { class: 'slb-clip', 'data-slb-clip': c.id, 'data-slb-clip-kit': kitId });
    var info = el('div', { class: 'slb-clip-info' });
    info.appendChild(el('b', null, c.title || c.id));
    var bars = c.lengthBeats ? Math.round((c.lengthBeats / 4) * 10) / 10 : null;
    var bits = [CAT_LABEL[c.category] || c.category];
    if (bars) bits.push(bars + (bars === 1 ? ' bar' : ' bars'));
    if (c.bpm) bits.push(c.bpm + ' BPM');
    if (c.key && c.category !== 'drum-loop') bits.push(c.key + (c.mode ? ' ' + c.mode : ''));
    info.appendChild(el('small', null, bits.join(' · ')));
    r.appendChild(info);
    var barsEl = el('span', { class: 'slb-bars', 'aria-hidden': 'true' });
    barsEl.appendChild(el('i')); barsEl.appendChild(el('i')); barsEl.appendChild(el('i'));
    r.appendChild(barsEl);
    var pv = el('button', { type: 'button', class: 'slb-btn', 'data-slb-preview': 'clip:' + c.id, 'aria-pressed': 'false', 'aria-label': 'Preview ' + (c.title || c.id) }, '▶ Play');
    pv.addEventListener('click', function () { previewClip(kitId, c); });
    r.appendChild(pv);
    var add = el('button', { type: 'button', class: 'slb-btn slb-btn-gold slb-add', 'data-slb-add-clip': c.id, 'aria-label': 'Add ' + (c.title || c.id) + ' to the selected layer' }, '+ Add');
    add.addEventListener('click', function () { addClipToLayer(kitId, c, null); });
    r.appendChild(add);
    if (state.installed[kitId]) enableDrag(r, kitId, c);
    return r;
  }

  /* ---------- add clip to layer ---------- */
  function rowsAll() { try { return window.galaSparkDeepSpace.rows() || []; } catch (e) { return []; } }
  function rowKeyOf(r) { try { var SD = window.galaSparkDeepSpace; return SD.rowKey ? SD.rowKey(r) : r.kind + ':' + r.idx; } catch (e) { return null; } }
  function findRowByKey(key) { var rs = rowsAll(); for (var i = 0; i < rs.length; i++) if (rowKeyOf(rs[i]) === key) return rs[i]; return null; }
  function selectedRow() {
    var AG = window.sparkArrangerGridV1;
    try { var r = AG && AG.getSelectedRow && AG.getSelectedRow(); if (r) return r; } catch (e) {}
    var rs = rowsAll();
    return rs.length ? rs[0] : null;
  }
  function placeBeat() {
    var AG = window.sparkArrangerGridV1;
    var st = AG.getState();
    var ph = st.playing ? st.playBeat : st.cursorBeat;
    var bpb = st.beatsPerBar || 4;
    var bar = ph / bpb;
    if (Math.abs(bar - Math.round(bar)) < 1e-6) return Math.round(bar) * bpb;
    return Math.ceil(bar) * bpb;
  }
  function applyProjectKey(kitId, clip) {
    return kitLib().prepareMidiClip(kitId, clip);
  }
  function addClipToLayer(kitId, clip, rowKey) {
    if (!state.installed[kitId]) { toast('Download this kit to add its loops.'); return { ok: false }; }
    if (!kitLib() || typeof kitLib().prepareMidiClip !== 'function') { toast('Could not add the clip.'); return { ok: false }; }
    var row = rowKey ? findRowByKey(rowKey) : selectedRow();
    if (!row) { toast('Add an instrument layer first, then add the loop.'); return { ok: false }; }
    if (row.kind === 'audio') { toast('Choose an instrument or drum layer.'); return { ok: false }; }
    var AG = window.sparkArrangerGridV1;
    var isDrumClip = clip.category === 'drum-loop';
    var rowIsDrums = row.tr && row.tr.role === 'drums';
    var prepared = applyProjectKey(kitId, clip);
    var start = placeBeat();
    var notes = [], drums = [];
    prepared.notes.forEach(function (n, i) {
      var original = clip.notes[i];
      if (rowIsDrums) drums.push({ beat: start + n.beat, row: n.row, vel: original.vel || 110 });
      else notes.push({ beat: start + n.beat, midi: prepared.isDrum ? Math.max(0, Math.min(127, original.note || 60)) : n.midi, len: Math.max(0.125, n.durBeats), vel: original.vel || 100 });
    });
    var tr = row.tr;
    var layerEmpty = !!tr && !tr.kitRef && (tr.role === 'drums' ? (!tr.drumKit && !tr.inst) : !tr.inst);
    var made = null;
    try { made = AG.commitRecordedClip(row, start, prepared.lengthBeats, notes, drums); } catch (e) { toast('Could not add the clip.'); return { ok: false }; }
    if (made && clip.title) { try { made.name = clip.title; } catch (e) {} }
    /* Keep the target layer's existing instrument/kit. Only an empty layer takes the clip's target sound. */
    if (made && layerEmpty && clip.targetSound && kitLib() && kitLib().getSoundKitRef) {
      var ref = kitLib().getSoundKitRef(clip.targetSound);
      if (ref && ((!isDrumClip && tr.role !== 'drums') || (isDrumClip && tr.role === 'drums'))) {
        if (isDrumClip) tr.drumKit = clip.targetSound; else tr.inst = clip.targetSound;
        tr.kitRef = { kitId: ref.kitId, kitVersion: ref.kitVersion, soundId: ref.soundId };
      }
    }
    try { window.galaSparkDeepSpace.renderArrange(); } catch (e) {}
    try { if (lab() && lab().saveProj) lab().saveProj(); } catch (e) {}
    var bar = Math.floor(start / ((AG.getState().beatsPerBar) || 4)) + 1;
    toast('Added “' + (clip.title || clip.id) + '” to ' + (row.name || 'layer') + ' at bar ' + bar);
    return { ok: !!made, startBeat: start, row: rowKeyOf(row), clipId: made && made.id, transposeSemitones: prepared.transposeSemitones, projectKey: prepared.projectKey, bpm: prepared.bpm };
  }
  var GM_ROW = { 35: 'kick', 36: 'kick', 37: 'rim', 38: 'snare', 39: 'clap', 40: 'snare', 41: 'tom', 42: 'hat', 43: 'tom', 44: 'hat', 45: 'tom', 46: 'ohat', 47: 'tom', 48: 'tom', 49: 'crash', 50: 'tom', 51: 'ride', 56: 'cowbell', 63: 'conga', 70: 'shaker', 81: 'zap' };

  /* drag: desktop HTML5 drag + pointer drag (mouse and touch) */
  function layerKeyAt(x, y) {
    var ghost = $('slbGhost'); if (ghost) ghost.style.display = 'none';
    var e = document.elementFromPoint(x, y);
    if (ghost) ghost.style.display = '';
    if (!e || !e.closest) return null;
    var t = e.closest('[data-row]');
    return t ? t.getAttribute('data-row') : null;
  }
  function clearDropHover() { Array.prototype.forEach.call(document.querySelectorAll('.slb-drop-hover'), function (x) { x.classList.remove('slb-drop-hover'); }); }
  function markDropHover(x, y) {
    clearDropHover();
    var g = $('slbGhost'); if (g) g.style.display = 'none';
    var e = document.elementFromPoint(x, y);
    if (g) g.style.display = '';
    var t = e && e.closest && e.closest('[data-row]');
    if (t) { var key = t.getAttribute('data-row'); Array.prototype.forEach.call(document.querySelectorAll('[data-row="' + key + '"]'), function (x) { x.classList.add('slb-drop-hover'); }); }
  }
  function enableDrag(rowEl, kitId, clip) {
    rowEl.setAttribute('draggable', 'false'); /* one pointer-based drag path for mouse, pen and touch */
    rowEl.addEventListener('dragstart', function (e) {
      if (e.target.closest('button')) { e.preventDefault(); return; }
      e.dataTransfer.setData('text/plain', 'slb-clip:' + kitId + ':' + clip.id);
      e.dataTransfer.effectAllowed = 'copy';
      stopPreview();
      var lib = $('slbLibrary'); if (lib) { lib.style.opacity = '0.25'; lib.style.pointerEvents = 'none'; }
    });
    rowEl.addEventListener('dragend', function () { var lib = $('slbLibrary'); if (lib) { lib.style.opacity = ''; lib.style.pointerEvents = ''; } clearDropHover(); });
    /* pointer drag works for touch and mouse; ignore if it starts on a button */
    rowEl.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      /* Touch: drag starts from the grip (the three bars, 44px wide, touch-action:none) so swiping the row still scrolls the list. */
      if (e.pointerType === 'touch' && !(e.target.closest && e.target.closest('.slb-bars'))) return;
      var sx = e.clientX, sy = e.clientY, dragging = false, ghost = null;
      var holdTimer = setTimeout(function () { start(); }, e.pointerType === 'touch' ? 220 : 0);
      function start() {
        dragging = true;
        stopPreview();
        ghost = el('div', { class: 'slb-ghost', id: 'slbGhost' }, clip.title || clip.id);
        document.body.appendChild(ghost);
        var lib = $('slbLibrary'); if (lib) { lib.style.opacity = '0.2'; lib.style.pointerEvents = 'none'; }
      }
      function move(ev) {
        if (!dragging) {
          if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 12 && ev.pointerType !== 'touch') start();
          else if (Math.abs(ev.clientY - sy) > 12) { clearTimeout(holdTimer); cleanup(); return; }
          if (!dragging) return;
        }
        ev.preventDefault();
        ghost.style.left = (ev.clientX + 12) + 'px'; ghost.style.top = (ev.clientY + 12) + 'px';
        markDropHover(ev.clientX, ev.clientY);
      }
      function up(ev) {
        clearTimeout(holdTimer);
        if (dragging) {
          var key = layerKeyAt(ev.clientX, ev.clientY);
          if (key) addClipToLayer(kitId, clip, key);
        }
        cleanup();
      }
      function cleanup() {
        dragging = false;
        if (ghost) { ghost.remove(); ghost = null; }
        var lib = $('slbLibrary'); if (lib) { lib.style.opacity = ''; lib.style.pointerEvents = ''; }
        clearDropHover();
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel);
      }
      function cancel() { clearTimeout(holdTimer); cleanup(); }
      window.addEventListener('pointermove', move, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
    });
  }
  document.addEventListener('dragover', function (e) {
    if (!e.dataTransfer) return;
    var types = Array.prototype.slice.call(e.dataTransfer.types || []);
    if (types.indexOf('text/plain') < 0) return;
    if (e.target.closest && e.target.closest('[data-row]')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; markDropHover(e.clientX, e.clientY); }
  });
  document.addEventListener('drop', function (e) {
    var data = '';
    try { data = e.dataTransfer.getData('text/plain') || ''; } catch (x) {}
    if (data.indexOf('slb-clip:') !== 0) return;
    e.preventDefault();
    clearDropHover();
    var lib = $('slbLibrary'); if (lib) { lib.style.opacity = ''; lib.style.pointerEvents = ''; }
    var parts = data.split(':');
    var kitId = parts[1], clipId = parts.slice(2).join(':');
    var key = layerKeyAt(e.clientX, e.clientY);
    var kd = state.kitData[kitId];
    var clip = kd && (kd.clips || []).filter(function (c) { return c.id === clipId; })[0];
    if (clip && key) addClipToLayer(kitId, clip, key);
  });

  /* ======================= missing kit prompt ======================= */
  function projectKitRefs(snap) {
    var ids = [];
    var tracks = snap && Array.isArray(snap.tracks) ? snap.tracks.slice() : rowsAll().map(function (r) { return r.tr; });
    if (snap && snap.prod && Array.isArray(snap.prod.tracks)) tracks = tracks.concat(snap.prod.tracks);
    (tracks || []).forEach(function (tr) { if (tr && tr.kitRef && tr.kitRef.kitId && ids.indexOf(tr.kitRef.kitId) < 0) ids.push(tr.kitRef.kitId); });
    return ids;
  }
  var missing = { ids: [], dismissed: false };
  var missingCheckSequence = 0;
  function nextMissingCheck() { return ++missingCheckSequence; }
  function checkMissing(snap, sequence) {
    var seq = sequence || nextMissingCheck();
    return refreshInstalled().then(function () {
      if (seq !== missingCheckSequence) return missing.ids;
      var ids = projectKitRefs(snap).filter(function (id) { return !state.installed[id]; });
      missing.ids = ids;
      renderMissing();
      return ids;
    });
  }
  function renderMissing() {
    var box = $('slbMissing');
    var ids = (missing.ids || []).filter(function (id) { return !state.installed[id]; });
    if (!ids.length) { if (box) box.remove(); return; }
    if (!box) {
      box = el('div', { class: 'slb-missing', id: 'slbMissing', role: 'alertdialog', 'aria-labelledby': 'slbMissingTitle' });
      document.body.appendChild(box);
    }
    box.innerHTML = '';
    box.appendChild(el('h3', { id: 'slbMissingTitle' }, ids.length > 1 ? 'This song needs Sound Kits that aren’t downloaded' : 'This song needs a Sound Kit that isn’t downloaded'));
    var names = ids.map(function (id) { var k = manifestKit(id); return k ? (k.title || k.name) : id; });
    box.appendChild(el('p', null, names.join(', ') + ' — download ' + (ids.length > 1 ? 'them' : 'it') + ' so every layer plays with its own sound, or open the song anyway.'));
    var a = el('div', { class: 'slb-missing-actions' });
    var busy = ids.some(function (id) { return state.progress[id]; });
    var dl = el('button', { type: 'button', class: 'slb-btn slb-btn-gold', 'data-slb': 'missing-download' }, ids.some(function (id) { return state.failed[id]; }) ? 'Retry Download' : 'Download');
    if (busy) dl.disabled = true;
    dl.addEventListener('click', function () {
      ids.reduce(function (p, id) { return p.then(function () { return downloadKit(id); }); }, Promise.resolve()).then(function () { checkMissing(); });
    });
    var anyway = el('button', { type: 'button', class: 'slb-btn', 'data-slb': 'missing-anyway' }, 'Open anyway');
    anyway.addEventListener('click', function () { missing.ids = []; renderMissing(); });
    a.appendChild(dl); a.appendChild(anyway);
    box.appendChild(a);
    ids.forEach(function (id) { if (state.progress[id]) box.appendChild(progressEl(id)); });
    ids.forEach(function (id) { if (state.failed[id] && !state.progress[id]) box.appendChild(el('div', { class: 'slb-fail', role: 'alert' }, state.failed[id])); });
  }
  window.addEventListener('spark:project-loaded', function (ev) {
    var snap = ev && ev.detail && ev.detail.snap;
    var seq = nextMissingCheck();
    var go = state.manifest ? Promise.resolve() : loadManifest();
    go.then(function () { return checkMissing(snap, seq); });
  });

  /* stop previews when leaving a view */
  window.addEventListener('pagehide', stopPreview);
  document.addEventListener('visibilitychange', function () { if (document.hidden) stopPreview(); });

  /* hook library open button */
  function hookLibraryButton() {
    document.addEventListener('click', function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('#sklOpenBtn')) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        openLibrary({ tab: 'catalog' });
      }
    }, true);
  }

  var hooksReady = false, observerReady = false;
  function boot() {
    var existingStyles = false;
    Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), function (link) {
      if (new URL(link.href, document.baseURI).pathname === '/spark-library-browser-v1.css') existingStyles = true;
    });
    if (!$('slbStyles') && !existingStyles) {
      var l = el('link', { id: 'slbStyles', rel: 'stylesheet', href: '/spark-library-browser-v1.css?v=1' });
      document.head.appendChild(l);
    }
    if (!hooksReady) { hookPickerEntries(); hookLibraryButton(); hooksReady = true; }
    ensureKitBars();
    var n = 0, iv = setInterval(function () { ensureKitBars(); hideTeamUI(); if (++n > 40) clearInterval(iv); }, 500);
    if (window.MutationObserver && !observerReady) {
      observerReady = true;
      var mo = new MutationObserver(function () { clearTimeout(mo._t); mo._t = setTimeout(function () { ensureKitBars(); }, 200); });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    loadManifest().then(function () { ensureKitBars(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.addEventListener('load', function () { setTimeout(boot, 400); });

  window.sparkLibraryBrowserV1 = {
    version: '1.0.0',
    openPicker: openPicker,
    closePicker: closePicker,
    openKitChooser: openKitChooser,
    openLibrary: openLibrary,
    downloadKit: downloadKit,
    cancelDownload: cancelDownload,
    addClipToLayer: function (kitId, clipId, rowKey) {
      var kd = state.kitData[kitId];
      var clip = kd && (kd.clips || []).filter(function (c) { return c.id === clipId; })[0];
      return clip ? addClipToLayer(kitId, clip, rowKey || null) : { ok: false };
    },
    stopPreview: stopPreview,
    checkMissing: checkMissing,
    isNewRelease: isNewRelease,
    currentDrumKit: currentKit,
    state: function () { return { installed: Object.keys(state.installed), previewId: state.previewId, manifestError: state.manifestError, failed: Object.assign({}, state.failed) }; }
  };
})();
