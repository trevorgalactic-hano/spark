/* SPARK INSTRUMENT CATEGORY DROP-DOWNS v1.0.0 · Dec 24, 2026 · HB-76
   Organizes every playable Spark instrument by what type of instrument it is
   into clean collapsible category drop-down menus:
     - Sound Browser  (#sdBrowserBody on desktop, #sdSounds on iPhone)
     - Instrument lists (#spkInstListRail, #spkInstSheet .spk4-instlist)
     - Native <select> instrument pickers (#playVoice, select[data-f="inst"],
       Magic Composer Lead/Rhythm/Bass, MIDI editor voice pickers)
   Also lists every playable voice from #playVoice (later-registered packs such
   as Nova / Prism / Galaxy / Pulsar / Symphony / Acoustic were missing from the
   rail-built browser) and adds a quick "Country Collection" drop-down.
   Self-contained, no network, no tracking. */
(function () {
  'use strict';
  if (window.sparkInstCategoriesV1) return;

  var VERSION = '1.0.0';
  var COUNTRY = ['Pedal Steel Guitar', 'Telecaster Twang', 'Country Fiddle', '5-String Banjo',
    'Country Mandolin', 'Acoustic Dreadnought', 'Honky-Tonk Piano', 'Upright Country Bass'];

  var CATS = [
    { id: 'country', icon: '\uD83E\uDD20', name: 'Country Collection', short: 'Country Collection' },
    { id: 'keys',    icon: '\uD83C\uDFB9', name: 'Keyboards & Pianos', short: 'Keyboards & Pianos' },
    { id: 'guitar',  icon: '\uD83C\uDFB8', name: 'Guitars & Plucked', short: 'Guitars & Plucked' },
    { id: 'strings', icon: '\uD83C\uDFBB', name: 'Strings & Bowed', short: 'Strings & Bowed' },
    { id: 'bass',    icon: '\uD83C\uDFB8', name: 'Bass', short: 'Bass' },
    { id: 'synth',   icon: '\uD83C\uDF9B', name: 'Synths, Leads & Pads', short: 'Synths, Leads & Pads' },
    { id: 'winds',   icon: '\uD83C\uDFBA', name: 'Brass & Winds', short: 'Brass & Winds' },
    { id: 'bells',   icon: '\uD83D\uDD14', name: 'Bells, Mallets & Tuned Percussion', short: 'Bells & Mallets' },
    { id: 'drums',   icon: '\uD83E\uDD41', name: 'Drums & Percussion', short: 'Drums & Percussion' },
  ];
  var CAT_BY_ID = {};
  CATS.forEach(function (c) { CAT_BY_ID[c.id] = c; });

  /* Explicit families for names that keyword rules would misread. */
  var EXPLICIT = {
    '__sparky': 'synth',
    'Orbit Bell': 'bells', 'Golden Bells': 'bells', 'Starter Bells': 'bells', 'Tide Foam Bells': 'bells',
    'Moon Pluck': 'synth', 'Golden Pluck': 'synth', 'Star Pluck': 'synth', 'Neon Pluck': 'synth',
    'Starter Pluck': 'synth', 'Nova Square Pluck': 'synth', 'Galaxy Additive Pluck': 'synth',
    'Aurora Ice Pluck': 'synth', 'Ember Spark Pluck': 'synth', 'Bamboo Pluck': 'guitar',
    'Solar Strings': 'strings', 'Starter Strings': 'strings', 'Galactic Strings': 'strings',
    'Nova Soft Strings': 'strings', 'Velvet String Pad': 'synth',
    'Symphony Tutti': 'strings',
    'Digital Glass': 'synth', 'Galaxy Metallic Texture': 'synth', 'Nova Resonant Sweep': 'synth',
    'Rainstick Texture': 'drums', 'Frame Drum': 'drums',
    'Nova Poly Brass': 'winds', 'Prism FM Brass': 'winds', 'Ember Brass Stab': 'winds',
    'Galaxy Soft Flute Wave': 'winds',
    'Concert Grand': 'keys', 'Galaxy Grand': 'keys', 'Parlor Upright': 'keys',
    'Clean Electric': 'guitar', 'Crunch Electric': 'guitar', 'Lead Electric': 'guitar',
    '__sparky': 'synth',
    'Acoustic Accordion': 'keys', 'Steel Drum': 'bells', 'Gamelan Shine': 'bells'
  };

  function has(n, re) { return re.test(n); }

  function classify(name, kind) {
    if (kind === 'kit') return 'drums';
    var n = String(name || '');
    if (EXPLICIT[n]) return EXPLICIT[n];
    var l = n.toLowerCase();
    if (/^__/.test(n)) return 'synth';
    /* Drums & percussion (before bass so "bass drum" lands here) */
    if (has(l, /bass drum|snare|cymbal|timpani|conga|bongo|djembe|cajon|shaker|cowbell|woodblock|claves|cabasa|tabla|tambourine|triangle|rainstick|frame drum|drum kit|percussion/)) return 'drums';
    /* Bass (before strings so "double bass" stays with strings) */
    if (has(l, /bass guitar/)) return 'bass';
    if (has(l, /\bbanjo|guitar|mandolin|ukulele/)) return 'guitar';
    if (has(l, /double bass|contrabass(?!oon)/)) return 'strings';
    if (has(l, /bass(?!oon| clarinet)|\bsub\b|808|reese/)) return 'bass';
    /* Strings & bowed */
    if (has(l, /violin|viola|cello|string|fiddle|erhu/)) return 'strings';
    /* Brass & winds */
    if (has(l, /trumpet|horn|trombone|tuba|cornet|flugel|euphonium|brass|flute|piccolo|oboe|clarinet|bassoon|sax|harmonica|recorder|bagpipe|shakuhachi|duduk|woodwind/)) return 'winds';
    /* Keyboards & pianos */
    if (has(l, /piano|keys|rhodes|organ|clavi|harpsichord|e-piano|celesta|accordion/)) return 'keys';
    /* Bells, mallets & tuned percussion */
    if (has(l, /bell|glock|music box|xylophone|vibraphone|marimba|kalimba|chimes|gamelan/)) return 'bells';
    /* Guitars & plucked */
    if (has(l, /guitar|banjo|mandolin|harp|koto|sitar|oud|ukulele|lute|kora|telecaster|dreadnought|pluck|bamboo/)) return 'guitar';
    /* Choirs sit with pads */
    return 'synth';
  }

  function labelFor(name) {
    if (name === '__sparky') return 'Sparky \u2014 the digital synthesizer';
    return name;
  }
  function isCountry(name) { return COUNTRY.indexOf(name) >= 0; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }

  /* ---------------- inventory ---------------- */
  function railList() { return $('spkInstListRail'); }
  function sheetList() { return document.querySelector('#spkInstSheet .spk4-instlist'); }

  function makeInstButton(kind, name) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'spk4-inst';
    b.setAttribute('data-spk4-kind', kind);
    b.setAttribute('data-spk4-name', name);
    b.setAttribute('data-sic-added', '1');
    b.setAttribute('aria-pressed', 'false');
    b.textContent = (kind === 'kit' ? '\uD83E\uDD41 ' : '\uD83C\uDFB5 ') + labelFor(name);
    return b;
  }

  /* Every playable voice = #playVoice options (the full INST library) + rail voices + Country. */
  function allVoices() {
    var out = [], seen = {};
    function add(n) { if (n && !seen[n]) { seen[n] = 1; out.push(n); } }
    var pv = $('playVoice');
    if (pv) Array.prototype.forEach.call(pv.options, function (o) { add(o.value || o.textContent); });
    var rail = railList();
    if (rail) Array.prototype.forEach.call(rail.querySelectorAll('[data-spk4-kind="voice"]'), function (b) { add(b.getAttribute('data-spk4-name')); });
    COUNTRY.forEach(add);
    return out;
  }
  function allKits() {
    var out = [], seen = {};
    var rail = railList();
    if (rail) Array.prototype.forEach.call(rail.querySelectorAll('[data-spk4-kind="kit"]'), function (b) { var n = b.getAttribute('data-spk4-name'); if (!seen[n]) { seen[n] = 1; out.push(n); } });
    try { var L = window.galaSparkLab; if (L && L.drumKits) Object.keys(L.drumKits).forEach(function (n) { if (!seen[n]) { seen[n] = 1; out.push(n); } }); } catch (e) {}
    return out;
  }

  /* Make sure every playable voice has a real rail/sheet button so the existing
     selection path (button click -> #playVoice + selected layer) works for all. */
  function ensureButtons(container) {
    if (!container) return false;
    var changed = false;
    var have = {};
    Array.prototype.forEach.call(container.querySelectorAll('[data-spk4-name]'), function (b) {
      have[b.getAttribute('data-spk4-kind') + '|' + b.getAttribute('data-spk4-name')] = b;
    });
    allVoices().forEach(function (n) {
      if (!have['voice|' + n]) { container.appendChild(makeInstButton('voice', n)); changed = true; }
    });
    allKits().forEach(function (n) {
      if (!have['kit|' + n]) { container.appendChild(makeInstButton('kit', n)); changed = true; }
    });
    /* Friendly label for the internal Sparky voice id */
    var sp = container.querySelector('[data-spk4-name="__sparky"]');
    if (sp && sp.textContent.indexOf('__sparky') >= 0) { sp.textContent = '\u2728 ' + labelFor('__sparky'); changed = true; }
    return changed;
  }

  function inventory() {
    var rail = railList();
    var pressed = {};
    if (rail) Array.prototype.forEach.call(rail.querySelectorAll('[data-spk4-name][aria-pressed="true"]'), function (b) {
      pressed[b.getAttribute('data-spk4-kind') + '|' + b.getAttribute('data-spk4-name')] = 1;
    });
    var items = [];
    allVoices().forEach(function (n) { items.push({ kind: 'voice', name: n, label: labelFor(n), cat: classify(n, 'voice'), on: !!pressed['voice|' + n] }); });
    allKits().forEach(function (n) { items.push({ kind: 'kit', name: n, label: n, cat: 'drums', on: !!pressed['kit|' + n] }); });
    return items;
  }

  function groupItems(items) {
    var groups = {};
    CATS.forEach(function (c) { groups[c.id] = []; });
    items.forEach(function (it) {
      if (isCountry(it.name)) groups.country.push(it);
      (groups[it.cat] || groups.synth).push(it);
    });
    return groups;
  }

  /* ---------------- open / closed state ---------------- */
  var STORE_KEY = 'spark-inst-categories-open-v1';
  var openState = { browser: {}, list: {} };
  try {
    var saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && saved.browser && saved.list) openState = saved;
  } catch (e) {}
  function saveOpen() { try { localStorage.setItem(STORE_KEY, JSON.stringify(openState)); } catch (e) {} }
  function isOpen(scope, id) { return !!openState[scope][id]; }

  /* ---------------- styles ---------------- */
  function injectStyles() {
    if ($('sicStyles')) return;
    var st = document.createElement('style');
    st.id = 'sicStyles';
    st.textContent = [
      '.sic-cat{display:block;margin:4px 6px;border:1px solid rgba(57,213,232,.22);border-radius:10px;background:rgba(8,13,30,.55);overflow:hidden}',
      '.sic-cat.sic-country{border-color:rgba(201,162,39,.45)}',
      '.sic-head{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0 10px;border:0;background:transparent;color:#dfe9ff;font:600 12.5px Barlow,system-ui,sans-serif;text-align:left;cursor:pointer;letter-spacing:.01em}',
      '.sic-head:hover{background:rgba(34,211,238,.08)}',
      '.sic-head:focus-visible{outline:2px solid #C9A227;outline-offset:-2px}',
      '.sic-head[aria-expanded="true"]{background:rgba(34,211,238,.07);color:#fff}',
      '.sic-ico{flex:none;font-size:15px;line-height:1;width:20px;text-align:center}',
      '.sic-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.sic-count{flex:none;min-width:26px;padding:2px 7px;border-radius:999px;background:rgba(34,211,238,.14);color:#8debfa;font:600 10.5px var(--font-num,ui-monospace,monospace);text-align:center}',
      '.sic-country .sic-count{background:rgba(201,162,39,.2);color:#ffd968}',
      '.sic-chev{flex:none;font-size:13px;color:#9fb6bd;transform:rotate(-90deg);transition:transform .16s ease}',
      '.sic-head[aria-expanded="true"] .sic-chev{transform:rotate(0deg);color:#ffd968}',
      '.sic-body{display:block;padding:2px 0 4px;border-top:1px solid rgba(57,213,232,.14)}',
      '.sic-body[hidden]{display:none!important}',
      '.sic-body .item{padding-left:22px}',
      '.sic-body .spk4-inst{padding-left:20px}',
      '.sic-badge{margin-left:6px;font-size:11px;opacity:.85}',
      '.sic-empty{padding:12px;font-size:12px;color:var(--text-3,#9fb6bd)}',
      '#sicSoundLabBtn{display:flex;align-items:center;justify-content:center;gap:6px;margin:6px 10px 0;width:calc(100% - 20px);min-height:44px;border-radius:999px;border:1px solid rgba(57,213,232,.45);background:rgba(9,15,34,.95);color:#8debfa;font:700 12.5px Barlow,system-ui,sans-serif;cursor:pointer}',
      '#sdAllTools{flex:none}',
      '.sic-hint{padding:6px 12px 2px;font-size:10.5px;color:var(--text-3,#9fb6bd);letter-spacing:.02em}',
      '.sic-summary{padding:6px 12px 2px;font-size:10.5px;letter-spacing:.08em;color:var(--text-3,#9fb6bd);text-transform:uppercase}',
      '#spkInstListRail .sic-cat,#spkInstSheet .sic-cat{margin:4px 0}',
      '@media (prefers-reduced-motion: reduce){.sic-chev{transition:none!important}.sic-cat,.sic-head{transition:none!important;animation:none!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------------- Sound Browser ---------------- */
  function currentQuery() { var s = $('sdSearch'); return ((s && s.value) || '').trim().toLowerCase(); }
  function matches(it, q) { return !q || it.label.toLowerCase().indexOf(q) >= 0 || it.name.toLowerCase().indexOf(q) >= 0 || CAT_BY_ID[isCountry(it.name) ? 'country' : it.cat].name.toLowerCase().indexOf(q) >= 0; }

  function browserSoundsHTML() {
    var q = currentQuery();
    var items = inventory();
    var groups = groupItems(items);
    var html = '';
    var shown = 0, total = items.length;
    CATS.forEach(function (c) {
      var list = groups[c.id].filter(function (it) { return matches(it, q) || (q && c.name.toLowerCase().indexOf(q) >= 0); });
      if (!list.length) return;
      shown += list.length;
      var open = q ? true : isOpen('browser', c.id);
      var bodyId = 'sicBody-b-' + c.id;
      html += '<div class="sic-cat' + (c.id === 'country' ? ' sic-country' : '') + '" data-sic-cat="' + c.id + '" data-sic-scope="browser">';
      html += '<button type="button" class="sic-head" data-sic-toggle="' + c.id + '" aria-expanded="' + open + '" aria-controls="' + bodyId + '">' +
        '<span class="sic-ico" aria-hidden="true">' + c.icon + '</span>' +
        '<span class="sic-name">' + esc(c.name) + '</span>' +
        '<span class="sic-count" aria-label="' + list.length + ' instruments">(' + list.length + ')</span>' +
        '<span class="sic-chev" aria-hidden="true">\u25BE</span></button>';
      html += '<div class="sic-body" id="' + bodyId + '" role="group" aria-label="' + esc(c.name) + '"' + (open ? '' : ' hidden') + '>';
      list.forEach(function (it) {
        html += '<button type="button" class="item' + (it.on ? ' on' : '') + '" data-inst="' + esc(it.name) + '" data-kind="' + esc(it.kind) + '"' + (it.on ? ' aria-current="true"' : '') + '>' +
          '<i style="--tc:' + (it.kind === 'kit' ? '#D4AF37' : '#22D3EE') + '"></i>' + esc(it.label) +
          (isCountry(it.name) && c.id !== 'country' ? '<span class="sic-badge" title="Country Collection" aria-label="Country Collection">\uD83E\uDD20</span>' : '') +
          '<span class="k">' + (it.kind === 'kit' ? 'KIT' : '') + '</span></button>';
      });
      html += '</div></div>';
    });
    if (!shown) html += '<div class="empty sic-empty">No sounds match.</div>';
    else if (q) html = '<div class="sic-summary">' + shown + ' match' + (shown === 1 ? '' : 'es') + '</div>' + html;
    return html;
  }

  function browserIsSoundsTab(container) {
    var root = container.closest('#sdBrowser, #sdSounds') || container.parentNode;
    var on = root && root.querySelector('.tab.on[data-bt], [data-bt].on');
    if (on) return on.getAttribute('data-bt') === 'sounds';
    return true;
  }

  function paintBrowser() {
    var b = $('sdBrowserBody');
    if (b && browserIsSoundsTab(b)) b.innerHTML = browserSoundsHTML();
    var s = $('sdSounds');
    if (s) {
      var body = s.querySelector('.bbody');
      if (body && browserIsSoundsTab(body)) body.innerHTML = browserSoundsHTML();
    }
  }

  function hookBrowser() {
    var SD = window.galaSparkDeepSpace;
    if (!SD || typeof SD.renderBrowser !== 'function' || SD.renderBrowser.__sic) return false;
    var orig = SD.renderBrowser;
    var wrapped = function () {
      var r = orig.apply(this, arguments);
      try { paintBrowser(); } catch (e) {}
      return r;
    };
    wrapped.__sic = true;
    SD.renderBrowser = wrapped;
    try { SD.renderBrowser(); } catch (e) {}
    return true;
  }

  /* ---------------- Instrument lists (rail + sheet) ---------------- */
  function organizeList(container) {
    if (!container) return;
    ensureButtons(container);
    /* Hide legacy flat group labels (kept in the DOM so other scripts still find their markers). */
    Array.prototype.forEach.call(container.querySelectorAll('.spk4-instgroup'), function (h) {
      if (h.style.display !== 'none') { h.style.display = 'none'; h.setAttribute('aria-hidden', 'true'); }
      h.setAttribute('data-sic-legacy', '1');
    });
    var btns = {};
    Array.prototype.forEach.call(container.querySelectorAll('[data-spk4-name]'), function (b) {
      btns[b.getAttribute('data-spk4-kind') + '|' + b.getAttribute('data-spk4-name')] = b;
    });
    var items = inventory();
    var groups = groupItems(items);
    var sig = CATS.map(function (c) { return c.id + ':' + groups[c.id].map(function (i) { return i.kind + '|' + i.name; }).join(','); }).join(';');
    if (container.getAttribute('data-sic-sig') === sig && container.querySelector(':scope > .sic-cat')) {
      /* Make sure nothing escaped (e.g. a late-inserted button) */
      var loose = Array.prototype.some.call(container.children, function (el) { return el.hasAttribute('data-spk4-name'); });
      if (!loose) return;
    }
    Array.prototype.forEach.call(container.querySelectorAll(':scope > .sic-cat'), function (el) { el.remove(); });
    CATS.forEach(function (c) {
      var list = groups[c.id];
      if (!list.length) return;
      var wrap = document.createElement('div');
      wrap.className = 'sic-cat' + (c.id === 'country' ? ' sic-country' : '');
      wrap.setAttribute('data-sic-cat', c.id);
      wrap.setAttribute('data-sic-scope', 'list');
      var open = isOpen('list', c.id);
      var head = document.createElement('button');
      head.type = 'button';
      head.className = 'sic-head';
      head.setAttribute('data-sic-toggle', c.id);
      head.setAttribute('aria-expanded', String(open));
      head.innerHTML = '<span class="sic-ico" aria-hidden="true">' + c.icon + '</span><span class="sic-name">' + esc(c.name) + '</span>' +
        '<span class="sic-count" aria-label="' + list.length + ' instruments">(' + list.length + ')</span><span class="sic-chev" aria-hidden="true">\u25BE</span>';
      var body = document.createElement('div');
      body.className = 'sic-body';
      body.setAttribute('role', 'group');
      body.setAttribute('aria-label', c.name);
      if (!open) body.hidden = true;
      list.forEach(function (it) {
        var src = btns[it.kind + '|' + it.name];
        if (!src) return;
        if (c.id === 'country') {
          var clone = src.cloneNode(true);
          clone.setAttribute('data-sic-clone', '1');
          clone.removeAttribute('data-sic-added');
          body.appendChild(clone);
        } else {
          body.appendChild(src);
        }
      });
      wrap.appendChild(head);
      wrap.appendChild(body);
      container.appendChild(wrap);
    });
    container.setAttribute('data-sic-sig', sig);
  }

  /* Keep cloned Country buttons' pressed state in sync with their originals. */
  function syncClones() {
    document.querySelectorAll('[data-sic-clone]').forEach(function (cl) {
      var kind = cl.getAttribute('data-spk4-kind'), name = cl.getAttribute('data-spk4-name');
      var orig = null;
      document.querySelectorAll('[data-spk4-kind="' + kind + '"][data-spk4-name="' + name.replace(/"/g, '\\"') + '"]:not([data-sic-clone])').forEach(function (o) { if (!orig && o.closest('.spk4-instlist') === cl.closest('.spk4-instlist')) orig = o; });
      if (!orig) return;
      var on = orig.getAttribute('aria-pressed') === 'true';
      cl.setAttribute('aria-pressed', String(on));
      cl.classList.toggle('spk4-on', on);
    });
  }

  /* ---------------- native <select> pickers ---------------- */
  var SELECTORS = '#playVoice, select[data-f="inst"], #spmgMelody, #spmgPad, #spmgBass, #midiVoice, #meVoice, #meArrVoice, #efInstSel, select.ef-d-voice';
  function selectSig(sel) {
    return Array.prototype.map.call(sel.options, function (o) { return o.value || o.textContent; }).sort().join('|');
  }
  function organizeSelect(sel) {
    if (!sel || !sel.options.length) return;
    var sig = selectSig(sel);
    if (sel.getAttribute('data-sic-sig') === sig && sel.querySelector('optgroup[data-sic]')) return;
    var opts = Array.prototype.slice.call(sel.options);
    /* Only regroup selects that are instrument pickers */
    var known = {};
    allVoices().forEach(function (n) { known[n] = 1; });
    var hits = opts.filter(function (o) { return known[o.value] || known[o.textContent]; }).length;
    if (hits < Math.max(1, opts.length * 0.6)) return;
    var value = sel.value;
    var byName = {};
    opts.forEach(function (o) { var n = o.value || o.textContent; if (!(n in byName)) byName[n] = o; });
    var groups = {};
    CATS.forEach(function (c) { groups[c.id] = []; });
    Object.keys(byName).forEach(function (n) {
      var it = { name: n, o: byName[n] };
      if (isCountry(n)) groups.country.push(it); else groups[classify(n, 'voice')].push(it);
    });
    sel.innerHTML = '';
    CATS.forEach(function (c) {
      if (!groups[c.id].length) return;
      var og = document.createElement('optgroup');
      og.label = c.icon + ' ' + c.name + ' (' + groups[c.id].length + ')';
      og.setAttribute('data-sic', c.id);
      groups[c.id].forEach(function (it) {
        if (it.name === '__sparky' && it.o.textContent === '__sparky') it.o.textContent = labelFor('__sparky');
        og.appendChild(it.o);
      });
      sel.appendChild(og);
    });
    if (value) sel.value = value;
    sel.setAttribute('data-sic-sig', selectSig(sel));
  }
  function organizeSelects() {
    document.querySelectorAll(SELECTORS).forEach(function (s) { try { organizeSelect(s); } catch (e) {} });
  }

  /* ---------------- toggle handling ---------------- */
  document.addEventListener('click', function (e) {
    var head = e.target && e.target.closest && e.target.closest('[data-sic-toggle]');
    if (!head) return;
    e.preventDefault();
    e.stopPropagation();
    var cat = head.closest('.sic-cat');
    var scope = cat.getAttribute('data-sic-scope');
    var id = head.getAttribute('data-sic-toggle');
    var body = cat.querySelector('.sic-body');
    var open = head.getAttribute('aria-expanded') !== 'true';
    head.setAttribute('aria-expanded', String(open));
    if (body) body.hidden = !open;
    if (!(scope === 'browser' && currentQuery())) { openState[scope][id] = open; saveOpen(); }
  }, true);

  /* Sound Browser item click. The shell's own handler looks items up among the rail's
     direct children, which now live inside the category drop-downs, so route the click
     to the real instrument button (same selection + audition behaviour as before). */
  document.addEventListener('click', function (e) {
    var it = e.target && e.target.closest && e.target.closest('#sdBrowserBody [data-inst], #sdSounds [data-inst]');
    if (!it) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    var name = it.getAttribute('data-inst'), kind = it.getAttribute('data-kind');
    var rail = railList();
    var src = rail && rail.querySelector('[data-spk4-kind="' + kind + '"][data-spk4-name="' + name.replace(/"/g, '\\"') + '"]:not([data-sic-clone])');
    if (!src) {
      var lists = document.querySelectorAll('.spk4-instlist');
      for (var i = 0; i < lists.length && !src; i++) src = lists[i].querySelector('[data-spk4-kind="' + kind + '"][data-spk4-name="' + name.replace(/"/g, '\\"') + '"]:not([data-sic-clone])');
    }
    var snap = snapshotTrackInsts();
    if (src) src.click();
    else if (kind !== 'kit') {
      var pv = $('playVoice');
      if (pv) { pv.value = name; try { pv.dispatchEvent(new Event('change', { bubbles: true })); } catch (x) {} }
    }
    try { var L = window.galaSparkLab; var c = L && L.ac && L.ac(); if (c) { if (kind === 'kit') { L.setDrumKit(name); L.perfDrum('kick'); } else L.perfKey(60, name); } } catch (x) {}
    restoreTrackInsts(snap);
    var SD = window.galaSparkDeepSpace;
    try { if (SD && SD.renderArrange) SD.renderArrange(); } catch (x) {}
    try { if (SD && SD.renderBrowser) SD.renderBrowser(); if (SD && SD.renderPads) SD.renderPads(); } catch (x) {}
    setTimeout(syncClones, 30);
  }, true);

  /* Single-click = preview only: Spark's instrument buttons also write the picked instrument
     onto the selected layer. Keep every existing track's instrument intact on a preview click. */
  function snapshotTrackInsts() {
    var out = [];
    try { window.galaSparkDeepSpace.rows().forEach(function (r) { if (r.tr) out.push({ tr: r.tr, inst: r.tr.inst }); }); } catch (e) {}
    return out;
  }
  function restoreTrackInsts(snap) {
    if (!snap) return;
    snap.forEach(function (s) { if (s.tr && s.tr.inst !== s.inst) s.tr.inst = s.inst; });
    try { if (window.galaSparkLab.saveProj) window.galaSparkLab.saveProj(); } catch (e) {}
  }
  var pendingPreviewSnap = null;
  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var s = t.closest('.spk4-instlist [data-spk4-name]');
    pendingPreviewSnap = s ? snapshotTrackInsts() : null;
  }, true);
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (!t.closest('.spk4-instlist [data-spk4-name]')) return;
    var snap = pendingPreviewSnap;
    pendingPreviewSnap = null;
    if (!snap) return;
    setTimeout(function () { restoreTrackInsts(snap); try { window.galaSparkDeepSpace.renderArrange(); } catch (x) {} }, 0);
  }, false);

  /* iPhone: the real Drum Pads are the phone Pads view (#sdPadsV); the workspace "Pads & Mixer" window shows the mixer. */
  function showPhonePads() {
    try {
      var W = window.sparkArrangerWorkspaceV1;
      if (document.body.classList.contains('saw-pads') || document.body.classList.contains('saw-play')) { try { if (W && W.close) W.close(); } catch (x) {} }
      document.body.classList.remove('saw-pads', 'saw-play', 'saw-window', 'saw-keys', 'saw-chords');
      var SD = window.galaSparkDeepSpace;
      if (SD && SD.setPhoneView) SD.setPhoneView('pads');
    } catch (e) {}
  }
  function isGuitarName(name) { return /guitar|telecaster|dreadnought|banjo|mandolin|ukulele/i.test(String(name || '')); }
  function visible(el) { if (!el || el.hidden) return false; var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).display !== 'none'; }
  function openMatchingPlayer(kind, name, cat) {
    var W = window.sparkArrangerWorkspaceV1;
    var want = (kind === 'kit' || cat === 'drums') ? 'pads' : (cat === 'guitar' && isGuitarName(name) ? 'guitar' : 'keys');
    try {
      if (want === 'pads' && window.innerWidth > 900 && W && typeof W.close === 'function' && W.current && W.current() === 'guitar') { try { W.close(); } catch (x) {} }
      if (want === 'pads' && window.innerWidth <= 900) showPhonePads();
      else if (W && typeof W.open === 'function') W.open(want);
      if (want === 'pads' && window.innerWidth > 900 && document.body.classList.contains('ssp-dock-collapsed')) {
        try { if (window.sparkStudioPolishV1 && window.sparkStudioPolishV1.setDock) window.sparkStudioPolishV1.setDock(false); } catch (x) {}
        document.body.classList.remove('ssp-dock-collapsed');
      }
    } catch (e) {}
    setTimeout(function () {
      try {
        if (want === 'pads' && window.innerWidth > 900 && document.body.classList.contains('ssp-dock-collapsed')) {
          try { if (window.sparkStudioPolishV1 && window.sparkStudioPolishV1.setDock) window.sparkStudioPolishV1.setDock(false); } catch (x) {}
          document.body.classList.remove('ssp-dock-collapsed');
        }
        if (want === 'pads' && window.innerWidth <= 900) showPhonePads();
        if (want === 'keys') {
          var mk = document.getElementById('sdPlayModeKeys');
          if (mk && mk.getAttribute('aria-pressed') !== 'true') mk.click();
        }
      } catch (e) {}
    }, 600);
    if (want === 'pads' && window.innerWidth > 900) {
      /* studio polish can re-collapse the dock later; keep the Drum Pads open through the settle window */
      [1000, 1500, 2100].forEach(function (ms) {
        setTimeout(function () {
          try {
            if (document.body.classList.contains('ssp-dock-collapsed')) {
              try { if (window.sparkStudioPolishV1 && window.sparkStudioPolishV1.setDock) window.sparkStudioPolishV1.setDock(false); } catch (x) {}
              document.body.classList.remove('ssp-dock-collapsed');
            }
          } catch (e) {}
        }, ms);
      });
    }
    return want;
  }

  /* ---------------- visual overlap fixes ---------------- */
  function fixOverlaps() {
    /* Sound Lab launcher vs "All Spark tools" at the bottom of the desktop Sound Browser:
       dock a Sound Lab button into the browser footer, stacked above All Spark tools, and hide the floating launcher on desktop. */
    try {
      var host = document.getElementById('sparkSoundLab');
      var launch = host && host.shadowRoot && host.shadowRoot.querySelector('.launch');
      var tools = document.getElementById('sdAllTools');
      if (launch && tools && tools.parentNode) {
        if (window.innerWidth > 900) {
          var proxy = document.getElementById('sicSoundLabBtn');
          if (!proxy) {
            proxy = document.createElement('button');
            proxy.type = 'button';
            proxy.id = 'sicSoundLabBtn';
            proxy.className = 'pill sic-lab-btn';
            proxy.textContent = '\u2726 Sound Lab';
            proxy.setAttribute('aria-label', 'Open Sound Lab');
            proxy.addEventListener('click', function () {
              try { if (window.sparkArrangerWorkspaceV1 && window.sparkArrangerWorkspaceV1.open) window.sparkArrangerWorkspaceV1.open('sound'); else launch.click(); } catch (e) { try { launch.click(); } catch (x) {} }
            });
            tools.parentNode.insertBefore(proxy, tools);
          }
          if (proxy.nextSibling !== tools) tools.parentNode.insertBefore(proxy, tools);
          launch.style.setProperty('display', 'none', 'important');
          var body = document.getElementById('sdBrowserBody');
          if (body && body.style.paddingBottom) body.style.paddingBottom = '';
        } else {
          launch.style.removeProperty('display');
        }
      }
    } catch (e) {}
    fixLayersMiniBar();
  }
  /* Desktop Play view: the LAYERS rail sits beside the KEYBOARD info column (#spkKeysZone).
     On narrower laptop windows that column is squeezed, and its text/keyboard art (overflow visible)
     spills over the LAYERS rail ("LAYERS tap to hear one" over "KEYBOARD ... No layers yet").
     Keep the column clipped to its own box, and when it is too narrow to read, fold it away so the
     LAYERS rail, Keyboard / Chord Player and readout sit cleanly side by side. */
  function fixLayersMiniBar() {
    try {
      var rail = document.getElementById('sdLayerRail');
      var zone = document.getElementById('spkKeysZone');
      if (!rail || !zone) return;
      rail.style.overflowX = 'hidden';
      rail.style.minWidth = '0';
      rail.style.boxSizing = 'border-box';
      var hd = rail.querySelector('.sdlr-hd');
      if (hd) { hd.style.whiteSpace = 'normal'; hd.style.overflowWrap = 'anywhere'; }
      rail.querySelectorAll('.sdlr-empty').forEach(function (e) { e.style.overflowWrap = 'anywhere'; e.style.whiteSpace = 'normal'; });
      if (window.innerWidth <= 900) return;
      var rr = rail.getBoundingClientRect();
      if (rr.width < 2 || zone.parentElement !== rail.parentElement) { if (zone.getAttribute('data-sic-folded')) { zone.style.removeProperty('display'); zone.removeAttribute('data-sic-folded'); } return; }
      zone.style.setProperty('overflow', 'hidden', 'important');
      var folded = zone.getAttribute('data-sic-folded') === '1';
      var zw = folded ? 0 : zone.getBoundingClientRect().width;
      if (!folded) {
        var panel = document.getElementById('spkKeysPanel');
        var need = 140;
        if (zw < need) { zone.style.setProperty('display', 'none', 'important'); zone.setAttribute('data-sic-folded', '1'); folded = true; }
        void panel;
      } else {
        /* Re-check: temporarily restore to see whether there is room again. */
        zone.style.removeProperty('display');
        var zw2 = zone.getBoundingClientRect().width;
        if (zw2 >= 140) { zone.removeAttribute('data-sic-folded'); folded = false; }
        else zone.style.setProperty('display', 'none', 'important');
      }
    } catch (e) {}
  }

  /* ---------------- double-click / double-tap: open instrument as a new Arranger track ---------------- */
  var ROLE_FOR_CAT = { keys: 'chords', guitar: 'chords', strings: 'chords', bass: 'bass', synth: 'melody', winds: 'melody', bells: 'arp', drums: 'melody' };
  function targetList() {
    var SD = window.galaSparkDeepSpace, L = window.galaSparkLab;
    if (!SD || !L) return null;
    var kind = SD.viewKind();
    if (kind === 'prod') { var song = SD.song(); return song && Array.isArray(song.tracks) ? { kind: 'prod', list: song.tracks } : null; }
    var t = L.getTracks && L.getTracks();
    return Array.isArray(t) ? { kind: 'jam', list: t } : null;
  }
  var lastAdd = { key: '', at: 0 };
  function addInstrumentTrack(kind, name) {
    var now = Date.now(), key = kind + '|' + name;
    if (lastAdd.key === key && now - lastAdd.at < 600) return null; /* dblclick + double-tap can both fire */
    lastAdd = { key: key, at: now };
    var SD = window.galaSparkDeepSpace, L = window.galaSparkLab;
    var tl = targetList();
    if (!tl) return null;
    if (tl.list.length >= 100) { try { SD.toast('Spark Professional holds up to 100 track layers.'); } catch (e) {} return null; }
    var isKit = kind === 'kit';
    var cat = isKit ? 'drums' : classify(name, 'voice');
    var role = isKit ? 'drums' : (ROLE_FOR_CAT[cat] || 'melody');
    var zero = function () { return Array(16).fill(0); };
    var tr = {
      id: Math.random().toString(36).slice(2, 8),
      inst: name,
      role: role,
      vol: 0.85, mute: false, solo: false,
      drums: isKit ? { kick: zero(), snare: zero(), hat: zero(), clap: zero() } : null,
      events: isKit ? null : [],
      eq: { cut: 20, low: 0, mid: 0, high: 0 },
      fx: { name: 'off', amt: 0.6 },
      label: labelFor(name),
      sdClips: []
    };
    tl.list.push(tr);
    try { if (L.saveProj) L.saveProj(); } catch (e) {}
    try { SD.renderArrange(); if (SD.renderMixer) SD.renderMixer(); } catch (e) {}
    var rows = SD.rows();
    var row = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].tr === tr) row = rows[i];
    var AG = window.sparkArrangerGridV1;
    if (row && AG && AG.selectLayer) {
      var rk = (SD.rowKey ? SD.rowKey(row) : row.kind + ':' + row.idx);
      try { AG.selectLayer(rk, { clearClip: true }); } catch (e) {}
      if (isKit) { try { if (L.setDrumKit) L.setDrumKit(name); } catch (e) {} }
      try { SD.renderArrange(); } catch (e) {}
      setTimeout(function () {
        try {
          var head = document.querySelector('#sdHeads .head[data-row="' + rk + '"], [data-row="' + rk + '"]');
          if (head && head.scrollIntoView) head.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } catch (e) {}
      }, 60);
    }
    /* Load the instrument into the active sound engine */
    try {
      if (!isKit) { var pv = $('playVoice'); if (pv && pv.value !== name) { pv.value = name; pv.dispatchEvent(new Event('change', { bubbles: true })); } }
      else if (L.setDrumKit) L.setDrumKit(name);
    } catch (e) {}
    /* Open the matching playable instrument window right away: Drums -> Drum Pads, Guitars -> Guitar, else Keyboard */
    setTimeout(function () { openMatchingPlayer(kind, name, cat); }, 80);
    try { SD.toast((isKit ? '\uD83E\uDD41 ' : '\uD83C\uDFB5 ') + labelFor(name) + ' added as a new track.'); } catch (e) {}
    setTimeout(function () { try { SD.renderBrowser(); } catch (e) {} syncClones(); }, 30);
    return tr;
  }

  function instFromEvent(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    if (t.closest('[data-sic-toggle]')) return null;
    var b = t.closest('#sdBrowserBody [data-inst], #sdSounds [data-inst]');
    if (b) return { kind: b.getAttribute('data-kind') || 'voice', name: b.getAttribute('data-inst') };
    var s = t.closest('.spk4-instlist [data-spk4-name]');
    if (s) return { kind: s.getAttribute('data-spk4-kind') || 'voice', name: s.getAttribute('data-spk4-name') };
    return null;
  }
  /* iPhone: a single tap on a Sound Browser instrument previews it and Spark then jumps to
     the Play view, so the second tap of a double-tap would land on the Play surface.
     Hold that jump for the double-tap window; a second tap cancels it, a single tap lets it run. */
  var phoneHold = { until: 0, timer: null, deferred: false };
  function phoneHoldActive() { return window.innerWidth <= 900 && Date.now() < phoneHold.until; }
  function hookPhoneHold() {
    var SD = window.galaSparkDeepSpace;
    if (!SD || typeof SD.setPhoneView !== 'function' || SD.setPhoneView.__sicHold) return;
    var o = SD.setPhoneView;
    function w(v) {
      try {
        if (v === 'play' && window.innerWidth <= 900 && SD.app && SD.app.getAttribute('data-pv') === 'sounds' && phoneHoldActive()) {
          phoneHold.deferred = true;
          return;
        }
      } catch (e) {}
      return o.apply(this, arguments);
    }
    w.__sicHold = true;
    SD.setPhoneView = w;
  }
  function startPhoneHold() {
    if (window.innerWidth > 900) return;
    hookPhoneHold();
    phoneHold.until = Date.now() + 480;
    phoneHold.deferred = false;
    clearTimeout(phoneHold.timer);
    phoneHold.timer = setTimeout(function () {
      phoneHold.until = 0;
      if (phoneHold.deferred) {
        phoneHold.deferred = false;
        try { var SD = window.galaSparkDeepSpace; if (SD.app.getAttribute('data-pv') === 'sounds') SD.setPhoneView('play'); } catch (e) {}
      }
    }, 480);
  }
  function endPhoneHold() {
    clearTimeout(phoneHold.timer);
    phoneHold.until = 0;
    phoneHold.deferred = false;
  }
  function dblDetected(k, n) {
    endPhoneHold();
    setTimeout(function () { addInstrumentTrack(k, n); }, 0);
  }

  /* Double-click / double-tap detection on pointerdown: the first click re-renders the
     Sound Browser, so the native dblclick may never fire (its target was replaced).
     Track the instrument under the pointer and the press position instead. */
  var lastPress = { key: '', kind: '', name: '', at: 0, x: 0, y: 0 };
  document.addEventListener('pointerdown', function (e) {
    if (e.button != null && e.button !== 0) return;
    var it = instFromEvent(e);
    var now = Date.now();
    if (!it || !it.name) {
      /* The first tap can re-render / shift the list so the second tap lands on a gap;
         still count it as the second press when it is quick and in the same spot. */
      var tt = e.target;
      var inLists = tt && tt.closest && tt.closest('#sdBrowserBody, #sdSounds, .spk4-instlist');
      var onHead = tt && tt.closest && tt.closest('[data-sic-toggle]');
      void onHead; /* a header that slid under the same spot still counts as the second tap */
      if (inLists && lastPress.key && now - lastPress.at <= 400 && Math.abs(e.clientX - lastPress.x) < 24 && Math.abs(e.clientY - lastPress.y) < 24) {
        var k0 = lastPress.kind, n0 = lastPress.name;
        lastPress = { key: '', kind: '', name: '', at: 0, x: 0, y: 0 };
        dblDetected(k0, n0);
        return;
      }
      lastPress.key = '';
      return;
    }
    var key = it.kind + '|' + it.name;
    /* Match by position, not by name: the first click re-renders the list and may shift rows under the pointer. */
    if (lastPress.key && now - lastPress.at <= 400 && Math.abs(e.clientX - lastPress.x) < 24 && Math.abs(e.clientY - lastPress.y) < 24) {
      var kind = lastPress.kind, name = lastPress.name;
      lastPress = { key: '', kind: '', name: '', at: 0, x: 0, y: 0 };
      dblDetected(kind, name);
    } else {
      lastPress = { key: key, kind: it.kind, name: it.name, at: now, x: e.clientX, y: e.clientY };
      if (e.target && e.target.closest && e.target.closest('#sdSounds [data-inst]')) startPhoneHold();
    }
  }, true);

  /* Discoverability hint on instrument rows */
  var HINT = 'Double-click to add track';
  function addHints() {
    document.querySelectorAll('#sdBrowserBody [data-inst], #sdSounds [data-inst], .spk4-instlist [data-spk4-name]').forEach(function (b) {
      if (b.getAttribute('title') !== HINT) b.setAttribute('title', HINT);
    });
    ['sdBrowserBody', 'sdSounds'].forEach(function (id) {
      var root = $(id); if (!root) return;
      var body = id === 'sdSounds' ? root.querySelector('.bbody') : root;
      if (!body || !body.querySelector('.sic-cat')) return;
      if (!body.querySelector('.sic-hint')) {
        var h = document.createElement('div');
        h.className = 'sic-hint';
        h.textContent = 'Tap to preview \u00B7 double-click / double-tap to add as a track';
        body.insertBefore(h, body.firstChild);
      }
    });
  }

  /* Country clone click -> route to the original button in the same list */
  document.addEventListener('click', function (e) {
    var cl = e.target && e.target.closest && e.target.closest('[data-sic-clone]');
    if (!cl) return;
    var list = cl.closest('.spk4-instlist');
    var kind = cl.getAttribute('data-spk4-kind'), name = cl.getAttribute('data-spk4-name');
    var orig = list && Array.prototype.filter.call(list.querySelectorAll('[data-spk4-kind="' + kind + '"][data-spk4-name="' + name.replace(/"/g, '\\"') + '"]:not([data-sic-clone])'), function () { return true; })[0];
    if (orig) orig.click();
    setTimeout(syncClones, 0);
  }, true);

  /* ---------------- main pass ---------------- */
  var applying = false;
  function apply() {
    if (applying) return;
    applying = true;
    try {
      injectStyles();
      hookBrowser();
      organizeList(railList());
      organizeList(sheetList());
      syncClones();
      organizeSelects();
      addHints();
      fixOverlaps();
      hookPhoneHold();
      paintBrowserIfStale();
    } catch (e) { try { console.warn('[spark-inst-categories]', e); } catch (x) {} }
    applying = false;
  }
  var lastInvSig = '';
  function paintBrowserIfStale() {
    var sig = allVoices().join('|') + '#' + allKits().join('|') + '#' + currentQuery();
    var b = $('sdBrowserBody');
    var needs = (b && browserIsSoundsTab(b) && !b.querySelector('.sic-cat') && !b.querySelector('.sic-empty'));
    if (sig !== lastInvSig || needs) {
      lastInvSig = sig;
      var SD = window.galaSparkDeepSpace;
      if (SD && SD.renderBrowser) SD.renderBrowser(); else paintBrowser();
    }
  }

  var pending = null;
  function schedule() { if (pending || window.galaSparkPlaying) return; pending = setTimeout(function () { pending = null; if (!window.galaSparkPlaying) apply(); }, 80); }

  function boot() {
    apply();
    var mo = new MutationObserver(function () { if (!window.galaSparkPlaying) schedule(); });
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('change', function (e) { if (e.target && e.target.matches && e.target.matches(SELECTORS)) schedule(); }, true);
    document.addEventListener('click', function () { setTimeout(syncClones, 30); }, false);
    var n = 0, iv = setInterval(function () { if (!window.galaSparkPlaying) apply(); if (++n > 40) clearInterval(iv); }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.sparkInstCategoriesV1 = {
    version: VERSION,
    classify: classify,
    categories: CATS.map(function (c) { return { id: c.id, name: c.name }; }),
    inventory: inventory,
    groups: function () { var g = groupItems(inventory()); var o = {}; Object.keys(g).forEach(function (k) { o[k] = g[k].map(function (i) { return i.label; }); }); return o; },
    apply: apply,
    addTrack: function (kind, name) { return addInstrumentTrack(kind, name); },
    preview: function (kind, name) { try { var L = window.galaSparkLab; var c = L && L.ac && L.ac(); if (c) { if (kind === 'kit') { L.setDrumKit(name); L.perfDrum('kick'); } else L.perfKey(60, name); } } catch (e) {} }
  };
})();
